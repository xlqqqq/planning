"""Validate actual download packages, escaping, and private API behavior."""
import io
import unittest
from unittest.mock import patch
from xml.etree import ElementTree
from zipfile import ZipFile

import app as plan


class JobsExportTests(unittest.TestCase):
    def setUp(self):
        self.production = patch.object(plan, 'is_production', return_value=False)
        self.auth = patch.object(plan, 'is_supabase_auth_enabled', return_value=False)
        self.production.start()
        self.auth.start()
        self.addCleanup(self.production.stop)
        self.addCleanup(self.auth.stop)
        plan.RATE_LIMIT_BUCKETS.clear()
        self.client = plan.app.test_client()
        self.jobs = [{
            'company': '=HYPERLINK("https://example.com") 中文 & <公司> | \\ *重点*\n第二行',
            'position': '研发 [岗位] `代码`', 'date': '2026-09-09', 'status': '一面',
            'writtenAt': '2026-09-10T09:30', 'interviewAt': '2026-09-11T14:00',
        }, {'company': '旧记录', 'role': '历史岗位'}]

    def export(self, export_format, jobs=None):
        return self.client.post(f'/api/jobs/export/{export_format}', json={'jobs': self.jobs if jobs is None else jobs})

    def sheet_rows(self, response):
        with ZipFile(io.BytesIO(response.data)) as workbook:
            self.assertIsNone(workbook.testzip())
            for name in workbook.namelist():
                ElementTree.fromstring(workbook.read(name))
            self.assertIn('[Content_Types].xml', workbook.namelist())
            self.assertIn('xl/workbook.xml', workbook.namelist())
            sheet = ElementTree.fromstring(workbook.read('xl/worksheets/sheet1.xml'))
        namespace = {'s': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
        self.assertEqual(sheet.findall('.//s:f', namespace), [])
        for cell in sheet.findall('.//s:c', namespace):
            self.assertEqual(cell.attrib['t'], 'inlineStr')
        return [[cell.find('s:is/s:t', namespace).text or '' for cell in row]
                for row in sheet.findall('s:sheetData/s:row', namespace)]

    def test_xlsx_is_readable_package_with_all_fields_and_literal_formula_text(self):
        response = self.export('xlsx')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.mimetype, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        self.assertEqual(self.sheet_rows(response), [
            ['公司', '岗位', '投递日期', '状态', '笔试时间', '面试时间'],
            [self.jobs[0]['company'], self.jobs[0]['position'], '2026-09-09', '一面', '2026-09-10 09:30', '2026-09-11 14:00'],
            ['旧记录', '历史岗位', '', '', '', ''],
        ])
        self.assertIn('attachment;', response.headers['Content-Disposition'])
        self.assertIn('no-store', response.headers['Cache-Control'])

    def test_xlsx_escapes_xml_control_characters_and_ooxml_escape_literals(self):
        response = self.export('xlsx', [{'company': '测试\x00\r_x0000_\ud800'}])
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.sheet_rows(response)[1][0], '测试_x0000__x000D__x005F_x0000_\ufffd')

    def test_markdown_keeps_all_fields_and_escapes_user_markup(self):
        response = self.export('markdown')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.mimetype, 'text/markdown')
        markdown = response.data.decode('utf-8')
        self.assertIn('共 2 条投递记录', markdown)
        self.assertIn('中文 &amp; &lt;公司&gt; \\| \\\\ \\*重点\\*<br>第二行', markdown)
        self.assertIn('研发 \\[岗位\\] \\`代码\\`', markdown)
        self.assertIn('2026-09-10 09:30 | 2026-09-11 14:00', markdown)
        self.assertIn('| 旧记录 | 历史岗位 |', markdown)
        self.assertNotIn('<公司>', markdown)

    def test_empty_exports_still_include_column_headers(self):
        xlsx = self.export('xlsx', [])
        self.assertEqual(len(self.sheet_rows(xlsx)), 1)
        markdown = self.export('markdown', []).data.decode('utf-8')
        self.assertIn('共 0 条投递记录', markdown)
        self.assertIn('| 公司 | 岗位 | 投递日期 | 状态 | 笔试时间 | 面试时间 |', markdown)

    def test_export_only_uses_submitted_snapshot_without_reading_or_saving_state(self):
        with patch.object(plan, 'read_local_state') as read, patch.object(plan, 'write_local_state') as write:
            self.assertEqual(self.export('xlsx').status_code, 200)
            read.assert_not_called()
            write.assert_not_called()

    def test_invalid_formats_payloads_and_excel_field_limits(self):
        self.assertEqual(self.export('csv').status_code, 400)
        self.assertEqual(self.client.post('/api/jobs/export/xlsx', data='jobs=[]').status_code, 415)
        for data in ('{', '[]', '{}', '{"jobs":{}}', '{"jobs":[null]}', '{"jobs":[{"company":[]}]}'):
            with self.subTest(data=data):
                self.assertEqual(self.client.post('/api/jobs/export/xlsx', data=data, content_type='application/json').status_code, 400)
        self.assertEqual(self.export('xlsx', [{'company': 'a' * 32768}]).status_code, 400)
        with patch.object(plan, 'MAX_JOBS_EXPORT_BYTES', 8):
            self.assertEqual(self.export('xlsx').status_code, 413)

    def test_authenticated_deployment_requires_verified_user(self):
        with patch.object(plan, 'is_supabase_auth_enabled', return_value=True), patch.object(plan, 'verified_session_user', return_value=None):
            self.assertEqual(self.export('xlsx').status_code, 401)

    def test_export_rate_limit_applies_to_both_formats(self):
        for _ in range(30):
            self.assertEqual(self.export('markdown', []).status_code, 200)
        response = self.export('xlsx', [])
        self.assertEqual(response.status_code, 429)
        self.assertIn('Retry-After', response.headers)


if __name__ == '__main__':
    unittest.main()
