import { e, icon, image, srcset } from '../components.ts';

export function galleryView(gallery: string[], article?: { title?: unknown }): string {
  const title = article ? 'Hình ảnh hoạt động' : 'Thư viện ảnh CLB';
  const start = article ? 2 : 1;
  return `<section class="article-gallery${article ? '' : ' home-site-gallery'}" data-article-gallery aria-label="${title}">
    <div class="article-gallery-heading">
      <h2>${title}</h2>
      <div class="article-gallery-controls" aria-label="Điều hướng album ảnh" hidden>
        <button type="button" data-gallery-scroll-previous aria-label="Ảnh trước" disabled>${icon('arrow-left')}</button>
        <button type="button" data-gallery-scroll-next aria-label="Ảnh tiếp theo">${icon('arrow-right')}</button>
      </div>
    </div>
    <div class="article-gallery-grid" data-gallery-track tabindex="0" aria-label="Vuốt ngang hoặc dùng nút mũi tên để xem thêm ảnh">
      ${gallery
        .map(
          (url, index) => `<button type="button" data-lightbox="${e(image(url))}" data-gallery-group="${article ? 'activity' : 'site-gallery'}" aria-label="Xem ảnh hoạt động ${index + start}">
            <img src="${e(image(url))}" srcset="${e(srcset(url, 'thumbnail'))}" sizes="(max-width:767px) ${article ? 42 : 78}vw, 260px" data-fallback="Image/act-1.jpg" alt="Ảnh hoạt động ${index + start}: ${e(article?.title || title)}" width="400" height="300" loading="lazy">
          </button>`,
        )
        .join('')}
    </div>
  </section>`;
}
