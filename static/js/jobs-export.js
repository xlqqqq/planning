/* Export the current jobs snapshot, including edits still awaiting autosave. */
(() => {
  async function download(jobs, format) {
    if (!['xlsx', 'markdown'].includes(format)) throw new Error('请选择 Excel 或 Markdown 格式');
    const response = await fetch(`/api/jobs/export/${format}`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jobs }),
      cache: 'no-store',
    });
    if (!response.ok) {
      const detail = await response.json().catch(() => null);
      const error = new Error(detail?.error || '导出失败，请稍后重试。');
      error.status = response.status;
      throw error;
    }
    const file = await response.blob();
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    link.href = url;
    link.download = `简历投递-${today}.${format === 'xlsx' ? 'xlsx' : 'md'}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }

  window.PlanJobsExport = Object.freeze({ download });
})();
