/* Build downloads from the current snapshot, including edits awaiting autosave. */
(() => {
  const COLUMNS = [
    ['company', '公司'], ['position', '岗位'], ['date', '投递日期'],
    ['status', '状态'], ['writtenAt', '笔试时间'], ['interviewAt', '面试时间'],
  ];
  const MAX_EXPORT_BYTES = 10 * 1024 * 1024;
  const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const encoder = new TextEncoder();
  const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
    for (let bit = 0; bit < 8; bit += 1) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
    return value >>> 0;
  });

  function exportRows(jobs) {
    if (!Array.isArray(jobs)) throw new Error('投递记录格式错误');
    if (jobs.length > 1_048_575) throw new Error('投递记录超过 Excel 工作表的行数上限');
    const rows = [COLUMNS.map(([, label]) => label)];
    let size = 0;
    for (const job of jobs) {
      if (!job || typeof job !== 'object' || Array.isArray(job)) throw new Error('投递记录格式错误');
      rows.push(COLUMNS.map(([field]) => {
        let value = job[field];
        if (field === 'position' && !value) value = job.role;
        if (value == null) value = '';
        if (typeof value !== 'string') throw new Error('投递记录的字段必须是文本');
        // JavaScript string length counts the UTF-16 units used by Excel's cell limit.
        if (value.length > 32_767) throw new Error('单个投递字段超过 Excel 支持的 32767 字符，请缩短后导出');
        if (field === 'writtenAt' || field === 'interviewAt') value = value.replace('T', ' ');
        size += encoder.encode(value).length;
        if (size > MAX_EXPORT_BYTES) throw new Error('导出数据过大，请减少单条记录的内容后重试');
        return value;
      }));
    }
    return rows;
  }

  function escapeXml(value) {
    return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function spreadsheetText(value) {
    // Protect literal OOXML escapes, then encode control characters XML cannot contain.
    value = value.replace(/_x[0-9a-fA-F]{4}_/g, match => `_x005F_${match.slice(1)}`);
    value = value.replace(/[\x00-\x08\x0b-\x1f\ufffe\uffff]/g,
      character => `_x${character.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}_`);
    // The Unicode flag keeps valid surrogate pairs (including emoji) intact.
    return escapeXml(value.replace(/[\ud800-\udfff]/gu, '\ufffd'));
  }

  function markdownFile(rows) {
    const cell = value => escapeXml(value)
      .replace(/([\\`*_{}\[\]()|~])/g, '\\$1')
      .replace(/\r\n|\r|\n/g, '<br>');
    const lines = ['# 简历投递记录', '', `共 ${rows.length - 1} 条投递记录`, ''];
    lines.push(`| ${rows[0].join(' | ')} |`, `| ${rows[0].map(() => '---').join(' | ')} |`);
    for (const row of rows.slice(1)) lines.push(`| ${row.map(cell).join(' | ')} |`);
    return new Blob([`${lines.join('\n')}\n`], { type: 'text/markdown;charset=utf-8' });
  }

  function zipFile(parts) {
    const files = [];
    const directory = [];
    let offset = 0;
    let directorySize = 0;
    for (const [path, text] of parts) {
      const name = encoder.encode(path);
      const data = encoder.encode(text);
      let checksum = 0xffffffff;
      for (const byte of data) checksum = (checksum >>> 8) ^ crcTable[(checksum ^ byte) & 0xff];
      checksum = (checksum ^ 0xffffffff) >>> 0;

      // Store each UTF-8 XML file without compression; no library or network is needed.
      const local = new Uint8Array(30 + name.length);
      const localView = new DataView(local.buffer);
      localView.setUint32(0, 0x04034b50, true);
      localView.setUint16(4, 20, true);
      localView.setUint16(6, 0x0800, true);
      localView.setUint16(12, 33, true); // ZIP's earliest date: 1980-01-01.
      localView.setUint32(14, checksum, true);
      localView.setUint32(18, data.length, true);
      localView.setUint32(22, data.length, true);
      localView.setUint16(26, name.length, true);
      local.set(name, 30);
      files.push(local, data);

      const central = new Uint8Array(46 + name.length);
      const centralView = new DataView(central.buffer);
      centralView.setUint32(0, 0x02014b50, true);
      centralView.setUint16(4, 20, true);
      centralView.setUint16(6, 20, true);
      centralView.setUint16(8, 0x0800, true);
      centralView.setUint16(14, 33, true);
      centralView.setUint32(16, checksum, true);
      centralView.setUint32(20, data.length, true);
      centralView.setUint32(24, data.length, true);
      centralView.setUint16(28, name.length, true);
      centralView.setUint32(42, offset, true);
      central.set(name, 46);
      directory.push(central);
      directorySize += central.length;
      offset += local.length + data.length;
    }
    const end = new Uint8Array(22);
    const endView = new DataView(end.buffer);
    endView.setUint32(0, 0x06054b50, true);
    endView.setUint16(8, parts.length, true);
    endView.setUint16(10, parts.length, true);
    endView.setUint32(12, directorySize, true);
    endView.setUint32(16, offset, true);
    return new Blob([...files, ...directory, end], { type: XLSX_TYPE });
  }

  function xlsxFile(rows) {
    const sheetRows = rows.map((row, index) => `<row r="${index + 1}">${row.map((value, column) =>
      `<c r="${String.fromCharCode(65 + column)}${index + 1}" t="inlineStr" s="${index === 0 ? 1 : 0}"><is><t xml:space="preserve">${spreadsheetText(value)}</t></is></c>`
    ).join('')}</row>`).join('');
    const columns = [28, 30, 16, 14, 24, 24].map((width, index) =>
      `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`).join('');
    return zipFile([
      ['[Content_Types].xml', `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
        <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
        <Default Extension="xml" ContentType="application/xml"/>
        <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
        <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
        <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
      </Types>`],
      ['_rels/.rels', `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
      </Relationships>`],
      ['xl/workbook.xml', `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
        <sheets><sheet name="简历投递" sheetId="1" r:id="rId1"/></sheets>
      </workbook>`],
      ['xl/_rels/workbook.xml.rels', `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
        <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
      </Relationships>`],
      ['xl/styles.xml', `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
        <fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
        <fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
        <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
        <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
        <cellXfs count="2"><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="49" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1"/></cellXfs>
        <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
      </styleSheet>`],
      ['xl/worksheets/sheet1.xml', `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
        <dimension ref="A1:F${rows.length}"/>
        <sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
        <cols>${columns}</cols><sheetData>${sheetRows}</sheetData><autoFilter ref="A1:F${rows.length}"/>
      </worksheet>`],
    ]);
  }

  function createFile(jobs, format) {
    if (!['xlsx', 'markdown'].includes(format)) throw new Error('请选择 Excel 或 Markdown 格式');
    const rows = exportRows(jobs);
    return format === 'xlsx' ? xlsxFile(rows) : markdownFile(rows);
  }

  async function download(jobs, format) {
    const file = createFile(jobs, format);
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    link.href = url;
    link.download = `简历投递-${today}.${format === 'xlsx' ? 'xlsx' : 'md'}`;
    try {
      document.body.appendChild(link);
      link.click();
    } finally {
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    }
  }

  window.PlanJobsExport = Object.freeze({ download, createFile });
})();
