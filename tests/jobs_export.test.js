const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { test } = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../static/js/jobs-export.js'), 'utf8');
function loadExporter() {
  const events = [];
  const context = {
    window: {}, Blob, TextEncoder,
    fetch() { throw new Error('Downloads must not access the network'); },
    document: {
      createElement(tag) {
        assert.equal(tag, 'a');
        return { click() { events.push({ type: 'click', filename: this.download, href: this.href }); }, remove() { events.push({ type: 'remove' }); } };
      },
      body: { appendChild() { events.push({ type: 'append' }); } },
    },
    URL: { createObjectURL(file) { events.push({ type: 'file', file }); return 'blob:local-download'; }, revokeObjectURL(url) { events.push({ type: 'revoke', url }); } },
    setTimeout(callback) { events.push({ type: 'cleanup', callback }); },
  };
  vm.runInNewContext(source, context);
  return { ...context.window.PlanJobsExport, events };
}

const jobs = [
  { company: '=HYPERLINK("https://example.com") 中文😀 & <公司> | \\ *重点*\n第二行', position: '研发 [岗位] `代码`', date: '2026-09-15', status: '一面', writtenAt: '2026-09-16T09:30', interviewAt: '2026-09-17T14:00' },
  { company: '旧记录', role: '历史岗位' },
  { company: '+SUM(1,2)', position: '@字面值', status: '-123' },
];

async function readWorkbook(file) {
  assert.equal(file.type, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  const python = spawnSync('python3', ['-c', `
import io, json, sys
from zipfile import ZipFile, ZIP_STORED
from xml.etree import ElementTree
with ZipFile(io.BytesIO(sys.stdin.buffer.read())) as workbook:
    assert workbook.testzip() is None, 'ZIP checksum mismatch'
    assert len(workbook.namelist()) == 6
    for entry in workbook.infolist():
        assert entry.compress_type == ZIP_STORED
        assert entry.flag_bits & 0x800
        ElementTree.fromstring(workbook.read(entry))
    sheet = ElementTree.fromstring(workbook.read('xl/worksheets/sheet1.xml'))
namespace = {'s': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
assert not sheet.findall('.//s:f', namespace), 'Formula cells are forbidden'
assert all(cell.attrib['t'] == 'inlineStr' for cell in sheet.findall('.//s:c', namespace))
assert sheet.find('.//s:pane', namespace).attrib['topLeftCell'] == 'A2'
rows = [[cell.find('s:is/s:t', namespace).text or '' for cell in row] for row in sheet.findall('s:sheetData/s:row', namespace)]
assert sheet.find('s:autoFilter', namespace).attrib['ref'] == 'A1:F' + str(len(rows))
print(json.dumps(rows, ensure_ascii=False))
`], { input: Buffer.from(await file.arrayBuffer()), maxBuffer: 8 * 1024 * 1024 });
  assert.equal(python.status, 0, python.stderr.toString());
  return JSON.parse(python.stdout.toString());
}

test('XLSX is a valid ZIP/XML workbook and keeps Chinese, emoji, all six fields, and formula-like text', async () => {
  const { createFile } = loadExporter();
  const before = JSON.stringify(jobs);
  assert.deepEqual(await readWorkbook(createFile(jobs, 'xlsx')), [
    ['公司', '岗位', '投递日期', '状态', '笔试时间', '面试时间'],
    [jobs[0].company, jobs[0].position, '2026-09-15', '一面', '2026-09-16 09:30', '2026-09-17 14:00'],
    ['旧记录', '历史岗位', '', '', '', ''],
    ['+SUM(1,2)', '@字面值', '', '-123', '', ''],
  ]);
  assert.equal(JSON.stringify(jobs), before);
});

test('XLSX escapes XML controls and literal OOXML escapes while retaining emoji and whitespace', async () => {
  const { createFile } = loadExporter();
  const rows = await readWorkbook(createFile([{ company: ' 😀\t\n\x00\r_x0000_\ud800\ufffe ' }], 'xlsx'));
  assert.equal(rows[1][0], ' 😀\t\n_x0000__x000D__x005F_x0000_\ufffd_xFFFE_ ');
});

test('Markdown escapes user HTML and table syntax and includes schedule columns', async () => {
  const file = loadExporter().createFile(jobs, 'markdown');
  assert.equal(file.type, 'text/markdown;charset=utf-8');
  const text = await file.text();
  assert.ok(text.includes('共 3 条投递记录'));
  assert.ok(text.includes('中文😀 &amp; &lt;公司&gt; \\| \\\\ \\*重点\\*<br>第二行'));
  assert.ok(text.includes('研发 \\[岗位\\] \\`代码\\`'));
  assert.ok(text.includes('2026-09-16 09:30 | 2026-09-17 14:00'));
  assert.ok(text.includes('| 旧记录 | 历史岗位 |'));
});

test('Empty records download with headers in both formats', async () => {
  const { createFile } = loadExporter();
  assert.deepEqual(await readWorkbook(createFile([], 'xlsx')), [['公司', '岗位', '投递日期', '状态', '笔试时间', '面试时间']]);
  assert.match(await createFile([], 'markdown').text(), /共 0 条投递记录/);
});

test('All records survive ZIP byte offsets and lengths beyond ASCII and small file sizes', async () => {
  const input = Array.from({ length: 250 }, (_, index) => ({ company: `${index}号公司😀`, position: `研发第${index}岗` }));
  const rows = await readWorkbook(loadExporter().createFile(input, 'xlsx'));
  assert.equal(rows.length, 251);
  input.forEach((job, index) => assert.deepEqual(rows[index + 1], [job.company, job.position, '', '', '', '']));
});

test('Invalid records and excessive fields reject the entire export without silently dropping data', () => {
  const { createFile } = loadExporter();
  assert.throws(() => createFile([], 'csv'), /请选择 Excel 或 Markdown/);
  for (const input of [null, {}, [null], [[]], new Array(1), [{ company: 1 }]]) {
    assert.throws(() => createFile(input, 'xlsx'), /投递记录/);
  }
  const limit = '😀'.repeat(16383) + 'a';
  assert.ok(createFile([{ company: limit }], 'xlsx').size > 0);
  assert.throws(() => createFile([{ company: limit + 'b' }], 'xlsx'), /32767/);
  assert.throws(() => createFile(new Array(1_048_576), 'xlsx'), /行数上限/);
  assert.throws(() => createFile(Array.from({ length: 321 }, () => ({ company: 'a'.repeat(32767) })), 'xlsx'), /导出数据过大/);
});

test('Downloads click synchronously from the user action and return a Promise without fetching', async () => {
  for (const format of ['xlsx', 'markdown']) {
    const { download, events } = loadExporter();
    const result = download(jobs, format);
    assert.equal(typeof result.then, 'function');
    const clicked = events.find(event => event.type === 'click');
    assert.ok(clicked, 'Click must happen before leaving the user action');
    assert.match(clicked.filename, format === 'xlsx' ? /^简历投递-\d{4}-\d{2}-\d{2}\.xlsx$/ : /^简历投递-\d{4}-\d{2}-\d{2}\.md$/);
    assert.equal(clicked.href, 'blob:local-download');
    await result;
    events.find(event => event.type === 'cleanup').callback();
    assert.equal(events.at(-1).type, 'revoke');
  }
});
