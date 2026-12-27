const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');

(async () => {
  const { renderBlogPage } = await import('../src/views/public/pages/blog.view.ts');
  const { publicFrame } = await import('../src/views/public/partials/layout.view.ts');
  const site = { site_name: 'CLB Golf Đa Phước', header_label: 'Quỹ học bổng', header_title: 'CLB GOLF ĐA PHƯỚC' };
  const rows = [
    { id: 'blog-1', kind: 'blog', title: 'Lời cảm ơn từ hành trình học tập', excerpt: 'Một chia sẻ chân thành về nỗ lực học tập.', content: 'Một chia sẻ chân thành.', author: 'Sinh viên kiểm thử', role: 'Lời cảm ơn', date: '2026-11-20', status: 'published' },
    { id: 'blog-2', kind: 'blog', title: 'Kiên trì theo đuổi ước mơ', excerpt: 'Câu chuyện về hành trình học tập.', content: 'Một câu chuyện về học tập.', author: 'Người gửi kiểm thử', role: 'Hành trình học tập', date: '2026-11-18', status: 'published' },
    { id: 'blog-3', kind: 'blog', title: 'Tiếp sức cho chặng đường mới', excerpt: 'Chia sẻ truyền cảm hứng.', content: 'Một câu chuyện truyền cảm hứng.', author: 'Tác giả kiểm thử', role: 'Câu chuyện truyền cảm hứng', date: '2026-11-16', status: 'published' },
  ];
  for (let index = 4; index <= 13; index++) rows.push({ id: `blog-${index}`, kind: 'blog', title: `Câu chuyện kiểm thử ${index}`, excerpt: 'Nội dung kiểm thử danh sách.', content: 'Nội dung kiểm thử.', author: `Người gửi ${index}`, role: 'Lời cảm ơn', date: `2026-10-${String(index).padStart(2, '0')}`, status: 'published' });
  const data = { blogForm: { started: '1760000000000', token: 'a'.repeat(64) } };
  const html = publicFrame('Blog.php', site, 'Những câu chuyện đồng hành · CLB Golf Đa Phước', renderBlogPage(rows, data));
  const browser = await chromium.launch({ executablePath: process.env.UI_CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  try {
    const page = await browser.newPage();
    await page.route('http://localhost/**', async route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/Blog.php') return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html });
      const file = path.join(__dirname, '../public', url.pathname);
      if (fs.existsSync(file) && fs.statSync(file).isFile()) return route.fulfill({ path: file });
      return route.fulfill({ status: 404, body: '' });
    });
    for (const width of [1440, 1024, 768, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('http://localhost/Blog.php', { waitUntil: 'networkidle' });
      assert.equal(await page.locator('h1').innerText(), 'Những câu chuyện đồng hành', `${width}px: Blog heading`);
      assert.equal(await page.locator('.blog-story-card').count(), 13, `${width}px: published stories render`);
      assert.equal(await page.locator('.blog-story-card:not([hidden])').count(), 6, `${width}px: page size is applied`);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${width}px: no horizontal overflow`);
    }
    const previous = page.locator('.pagination-direction').first();
    assert.equal(await previous.innerText(), '‹', 'Previous-page arrow is visible');
    assert.equal(await previous.getAttribute('aria-label'), 'Trang trước', 'Previous-page arrow has an accessible label');
    assert.equal(await page.locator('.pagination-direction').last().innerText(), '›', 'Next-page arrow is visible');
    await page.locator('[data-blog-category="Hành trình học tập"]').click();
    assert.equal(await page.locator('.blog-story-card:not([hidden])').count(), 1, 'Category tab filters stories');
    await page.locator('[data-blog-category=""]').click();
    await page.locator('[data-search-input]').fill('không có kết quả');
    assert.equal(await page.locator('.blog-story-card:not([hidden])').count(), 0, 'Search filters stories');
    await page.locator('[data-search-input]').fill('');
    await page.locator('[name="content"]').fill('Chia sẻ một câu chuyện có đủ độ dài để kiểm tra bộ đếm ký tự.');
    assert.match(await page.locator('[data-blog-counter]').innerText(), /^\d+ \/ 5\.000 ký tự$/);
    assert.equal(await page.locator('[name="consent"]').isChecked(), false, 'Publication consent is explicit');
    console.log('Blog UI passed at 1440, 1024, 768 and 390px; category, search, counter and consent checked.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
