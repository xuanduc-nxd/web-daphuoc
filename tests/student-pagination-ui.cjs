const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');

(async () => {
  const { renderStudentsPage } = await import('../src/views/public/pages/students.view.ts');
  const { publicFrame } = await import('../src/views/public/partials/layout.view.ts');
  const site = { site_name: 'CLB Golf Đa Phước', header_label: 'Quỹ học bổng', header_title: 'CLB GOLF ĐA PHƯỚC' };
  const students = Array.from({ length: 25 }, (_, index) => ({
    id: `pagination-${index + 1}`,
    name: `Sinh viên ${index + 1}`,
    school: 'Trường kiểm thử',
    major: 'Ngành kiểm thử',
    direction: 'Hồ sơ dùng để kiểm tra giao diện phân trang.',
    expertise: 'Kiểm thử',
  }));
  let html = '';
  const browser = await chromium.launch({ executablePath: process.env.UI_CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  try {
    const page = await browser.newPage();
    await page.route('http://localhost/**', async route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/Students.php') return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html });
      const file = path.join(__dirname, '../public', url.pathname);
      if (fs.existsSync(file) && fs.statSync(file).isFile()) return route.fulfill({ path: file });
      return route.fulfill({ status: 404, body: '' });
    });
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      for (const pageNumber of [1, 3]) {
        html = publicFrame('Students.php', site, 'Hỗ trợ sinh viên · CLB Golf Đa Phước', renderStudentsPage(students.slice((pageNumber - 1) * 9, pageNumber * 9), pageNumber, '', students.length));
        await page.goto('http://localhost/Students.php', { waitUntil: 'networkidle' });
        const previous = page.locator('.student-pagination [aria-label="Trang trước"]');
        const next = page.locator('.student-pagination [aria-label="Trang sau"]');
        assert.equal(await previous.innerText(), '‹', `${width}px page ${pageNumber}: previous arrow visible`);
        assert.equal(await next.innerText(), '›', `${width}px page ${pageNumber}: next arrow visible`);
        assert.equal(await previous.isVisible(), true, `${width}px page ${pageNumber}: previous control visible`);
        assert.equal(await next.isVisible(), true, `${width}px page ${pageNumber}: next control visible`);
      }
    }
    console.log('Student pagination arrows passed on pages 1 and 3 at desktop and mobile widths.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
