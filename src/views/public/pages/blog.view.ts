import { type Row } from '../../../core/config.ts';
import { type PublicPageModel } from '../../../models/types.ts';
import { e, icon, breadcrumb, card, collectionEnd, empty, postHref } from '../components.ts';

const categories = ['Lời cảm ơn', 'Hành trình học tập', 'Câu chuyện truyền cảm hứng'];

function blogIllustration(): string {
  return `<svg class="blog-hero-art" viewBox="0 0 520 260" role="img" aria-labelledby="blog-art-title">
    <title id="blog-art-title">Phong thư tri ân, sách và mũ tốt nghiệp</title>
    <path d="M6 215c89-51 131 9 222-27s122-93 292-55v127H6Z" fill="currentColor" opacity=".08"/>
    <path d="M24 231c93-49 135 4 225-28s151-69 268-39" fill="none" stroke="currentColor" stroke-width="2" opacity=".2"/>
    <path d="M78 225c-19-35-12-58 10-80 0 25 13 41 7 67m-2 14c5-29 25-47 48-52-8 22-20 42-42 52" fill="#91c99c" opacity=".7"/>
    <g transform="translate(309 154)"><path d="M0 44h157v18H0z" fill="#087b55"/><path d="M9 23h143v22H9z" fill="#9dd67f"/><path d="M17 1h126v23H17z" fill="#fffdf4"/><path d="M1 64h157v13H1z" fill="#075d43"/><path d="M20 23h126" stroke="#dcebd8" stroke-width="2"/></g>
    <g transform="translate(347 66)"><path d="m0 20 68-20 73 20-71 25z" fill="#087b55"/><path d="M27 29v24c24 17 49 17 74 0V29L68 43z" fill="#0b8a5e"/><path d="M139 20v39" stroke="#c69124" stroke-width="3"/><circle cx="139" cy="62" r="5" fill="#e6b849"/></g>
    <g transform="translate(166 132) rotate(-4)"><rect width="150" height="91" rx="10" fill="#f3cf72"/><path d="M0 12 75 65 150 12" fill="#fff1c7"/><rect x="19" y="-39" width="112" height="70" rx="8" fill="#fffdf5"/><path d="m75-17 8 9 12 2-9 8 2 12-11-6-11 6 2-12-9-8 12-2z" fill="none" stroke="#d96c47" stroke-width="3" stroke-linejoin="round"/></g>
    <path d="M112 138c-20-22-31-36-20-49 10-12 22-2 25 6 5-10 17-15 26-6 12 13-4 29-31 49Z" fill="none" stroke="#07845d" stroke-width="3"/>
  </svg>`;
}

function blogShareForm(data: PublicPageModel): string {
  const fields = data.blogValues || { author: '', category: '', title: '', content: '' };
  const ready = Boolean(data.blogForm?.token);

  return `<section class="blog-share" id="chia-se" aria-labelledby="blog-share-title">
    <div class="blog-share-intro">
      <span class="blog-share-icon">${icon('hand-heart')}</span>
      <p class="eyebrow">Lời nhắn từ trái tim</p>
      <h2 id="blog-share-title">Gửi lời tri ân đến Quỹ</h2>
      <p>Bạn là sinh viên đã và đang nhận được sự hỗ trợ từ Quỹ học bổng CLB Golf Đa Phước? Hãy chia sẻ lời cảm ơn, câu chuyện học tập hoặc những thay đổi tích cực trong hành trình của bạn.</p>
      <p class="blog-share-note">Những chia sẻ của bạn sẽ là nguồn cảm hứng cho nhiều bạn trẻ khác.</p>
    </div>
    <form class="blog-share-form" method="post" action="Blog.php#chia-se" data-blog-form>
      <h3>${icon('pencil-simple')} Gửi lời cảm ơn của bạn</h3>
      <input type="hidden" name="started" value="${e(data.blogForm?.started || '')}">
      <input type="hidden" name="token" value="${e(data.blogForm?.token || '')}">
      <div class="blog-honeypot" aria-hidden="true"><label>Trang web của bạn<input name="website" tabindex="-1" autocomplete="off"></label></div>
      ${data.blogSubmitted ? '<p class="blog-form-message success" role="status"><strong>Gửi chia sẻ thành công</strong><br>Cảm ơn bạn đã chia sẻ câu chuyện. Nội dung sẽ được xem xét trước khi đăng tải.</p>' : ''}
      ${data.blogError ? `<p class="blog-form-message error" role="alert">${e(data.blogError)}</p>` : ''}
      ${!ready ? '<p class="blog-form-message error">Tính năng gửi bài hiện chưa sẵn sàng. Vui lòng thử lại sau.</p>' : ''}
      <div class="blog-form-row">
        <label><span class="blog-label-title">Họ và tên <em aria-hidden="true">*</em></span><input name="author" maxlength="80" minlength="2" required autocomplete="name" placeholder="Nhập họ và tên" value="${e(fields.author)}"></label>
        <label><span class="blog-label-title">Loại chia sẻ <em aria-hidden="true">*</em></span><select name="category" required>
          <option value="" ${fields.category ? '' : 'selected'} disabled>Chọn loại chia sẻ</option>
          ${categories.map(category => `<option value="${e(category)}" ${fields.category === category ? 'selected' : ''}>${e(category)}</option>`).join('')}
        </select></label>
      </div>
      <label><span class="blog-label-title">Tiêu đề <em aria-hidden="true">*</em></span><input name="title" maxlength="120" minlength="5" required placeholder="Nhập tiêu đề ngắn gọn, ý nghĩa" value="${e(fields.title)}"></label>
      <label><span class="blog-label-title">Nội dung <em aria-hidden="true">*</em></span><textarea name="content" maxlength="5000" minlength="30" rows="5" required placeholder="Viết lời cảm ơn, câu chuyện hoặc trải nghiệm của bạn...">${e(fields.content)}</textarea><small class="blog-char-count" data-blog-counter aria-live="polite">${[...fields.content].length.toLocaleString('vi-VN')} / 5.000 ký tự</small></label>
      <label class="blog-consent"><input type="checkbox" name="consent" value="1" required ${data.blogValues?.consent === '1' ? 'checked' : ''}><span>Bằng việc gửi bài, bạn đồng ý để CLB xem xét và công khai tên cùng nội dung chia sẻ sau khi bài được duyệt. Email, số điện thoại và thông tin liên hệ cá nhân sẽ không được công khai.</span></label>
      <div class="blog-form-footer"><small>${icon('info')} Bài chia sẻ sẽ được biên tập và đăng tải sau khi được duyệt.</small><button class="button primary" type="submit" ${ready ? '' : 'disabled'}>${icon('arrow-right')} Gửi chia sẻ</button></div>
    </form>
  </section>`;
}

function storyCategory(row: Row): string {
  const role = String(row.role || '');
  return categories.includes(role) ? role : role === 'Cảm nghĩ' ? 'Lời cảm ơn' : 'Lời cảm ơn';
}

export function renderBlogPage(rows: Row[], data: PublicPageModel): string {
  const visibleCategories = [...new Set(rows.map(storyCategory))];

  return `<main id="main-content" class="container listing-main blog-page">
    ${breadcrumb('Blog')}
    <header class="blog-hero">
      <div class="blog-hero-copy"><span class="blog-hero-eyebrow">${icon('pencil-simple')} Góc tri ân</span>
        <h1>Những câu chuyện <span>đồng hành</span></h1>
        <p>Nơi sinh viên gửi lời cảm ơn, chia sẻ hành trình nỗ lực và những giá trị nhận được từ sự đồng hành của Quỹ.</p><span class="blog-hero-rule" aria-hidden="true"></span>
      </div>${blogIllustration()}
    </header>
    ${blogShareForm(data)}
    <section class="blog-list-section" data-collection data-page-size="6" data-result-label="bài viết" aria-label="Danh sách câu chuyện đã được duyệt">
      <nav class="blog-category-tabs" aria-label="Lọc theo loại chia sẻ"><button type="button" class="is-active" data-blog-category="" aria-pressed="true">${icon('squares-four')} Tất cả bài viết</button>${visibleCategories.map(category => `<button type="button" data-blog-category="${e(category)}" aria-pressed="false">${icon(category === 'Lời cảm ơn' ? 'pencil-simple' : category === 'Hành trình học tập' ? 'graduation-cap' : 'hand-heart')} ${e(category)}</button>`).join('')}</nav>
      <div class="collection-toolbar blog-toolbar">
        <label class="search-field"><span class="sr-only">Tìm kiếm bài viết</span>${icon('magnifying-glass')}<input type="search" data-search-input placeholder="Tìm kiếm bài viết..." autocomplete="off"></label>
        <label class="select-field"><span class="sr-only">Năm đăng</span><select data-year-filter><option value="">Tất cả năm</option>${[...new Set(rows.map(row => String(row.date || '').slice(0, 4)).filter(year => /^\d{4}$/.test(year)))].sort().reverse().map(year => `<option>${e(year)}</option>`).join('')}</select></label>
        <label class="select-field"><span class="sr-only">Sắp xếp</span><select data-sort-input><option value="newest">Mới nhất</option><option value="oldest">Cũ nhất</option></select></label>
        <input type="hidden" data-category-filter>
      </div>
      <div class="collection-summary"><span data-result-count aria-live="polite">${rows.length} bài viết</span><button class="text-link" type="button" data-reset-filters hidden>Xóa bộ lọc ${icon('x')}</button></div>
      ${rows.length
        ? `<div class="news-grid blog-story-grid">${rows.map(row => card(row, postHref(row), storyCategory(row), 'blog-story-card')).join('')}</div>${collectionEnd()}`
        : `<div class="blog-empty">${empty('Chưa có câu chuyện nào được chia sẻ', 'Những lời tri ân đầu tiên sẽ sớm xuất hiện tại đây.', 'notebook')}<a class="button secondary" href="#chia-se">Gửi câu chuyện của bạn ${icon('arrow-up-right')}</a></div>`}
    </section>
  </main>`;
}
