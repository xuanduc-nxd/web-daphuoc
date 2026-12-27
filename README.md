# CLB Golf Đa Phước

Website TypeScript/Node.js, CSS và JavaScript thuần. Giao diện nền sáng, menu xanh và ảnh hoạt động được mô tả trong [DESIGN.md](docs/DESIGN.md). Các URL `.php` cũ vẫn hoạt động như tuyến đường tương thích; máy chủ không chạy PHP.

## Dữ liệu

Supabase PostgreSQL lưu nội dung; ảnh mới được tối ưu và lưu trên Cloudinary bằng upload có chữ ký phía máy chủ. Supabase Storage chỉ còn chứa ảnh cũ trong thời gian chuyển đổi.

- posts: Hoạt động, Thông báo, Blog; nháp/xuất bản, album tối đa 20 ảnh cho Hoạt động, ghim và ngày hết hạn cho Thông báo. Khách có thể gửi lời cảm ơn, hành trình học tập hoặc câu chuyện truyền cảm hứng ở Blog mà không cần đăng nhập; người gửi phải đồng ý cho CLB xem xét và công khai tên cùng nội dung nếu bài được duyệt. Bài mới vào danh sách nháp; admin duyệt trước khi công khai.
- members: Ban điều hành, cố vấn và sinh viên. Danh sách sinh viên phân trang 9 hồ sơ mỗi trang, liên kết tới Students.php?id=ID. Tên, trường, ngành học, định hướng và chuyên môn được công khai khi có dữ liệu. Ảnh, ghi chú và nhu cầu hỗ trợ chỉ dành cho admin.
- Trang Ban điều hành hiển thị Ban cố vấn trước, tiếp theo là Ban điều hành khóa hiện tại và các khóa cũ theo năm bắt đầu. Hồ sơ Ban điều hành có thể được phân khóa trong admin; hồ sơ cũ chưa phân khóa sẽ ở nhóm riêng cho đến khi được cập nhật. Project Supabase hiện có cần chạy `database/migrations/supabase-board-terms.sql` trước khi triển khai mã mới.
- Admin có thể nhập chức danh và thứ tự hiển thị của từng thành viên; tên khóa hiện tại được đặt trong Cài đặt. Các khóa cũ được mở theo từng nhiệm kỳ trên trang công khai.
- sponsors, about_sections, settings: tri ân, giới thiệu, thông tin liên hệ và ảnh chính trang chủ.
- admin_users: tài khoản quản trị website, mật khẩu băm bcrypt tương thích với bản PHP cũ, quyền admin/editor. Đây là tài khoản của website, không nằm trong Supabase Auth.

Với project Supabase đã có, chạy `database/migrations/supabase-branding-settings.sql` trong SQL Editor để bổ sung dòng chữ nhỏ, tên lớn ở đầu trang và ảnh nền ban đầu. Ảnh hoạt động tiêu biểu trong mục Về chúng tôi vẫn là trường riêng.

Ảnh nền và ảnh trung tâm của trang chủ và trang Giới thiệu được quản lý riêng trong Admin → Cài đặt → Thông tin website. Với project Supabase đã có, chạy [supabase-home-about-images.sql](database/migrations/supabase-home-about-images.sql) trong SQL Editor trước khi lưu các ảnh mới. Khi nâng cấp, ảnh nền Giới thiệu ban đầu được giữ giống ảnh nền trang chủ đang dùng.

Album trong Admin → Thông tin website lưu tối đa 20 URL ảnh trong `settings.gallery`. Ảnh được tối ưu trên Cloudinary, hiển thị công khai trên trang chủ và hỗ trợ cuộn ngang, mở lớn, nút trước/sau, phím mũi tên và vuốt trên màn hình cảm ứng. Project Supabase hiện có cần chạy [supabase-site-gallery.sql](database/migrations/supabase-site-gallery.sql) một lần trước khi lưu album.

### Video hoạt động qua YouTube

Mỗi bài Hoạt động có thể gắn một video YouTube. Tải video lên YouTube, sau đó dán link video vào biểu mẫu Admin → Bài viết → Hoạt động. Website lưu mã video trong cột `posts.video_uid` và nhúng trình phát trên trang chi tiết. Ảnh hoạt động vẫn dùng album hiện có. Với project Supabase đã có, chạy [supabase-youtube-video.sql](database/migrations/supabase-youtube-video.sql) một lần trong SQL Editor trước khi lưu bài có video. File có thể chạy lại an toàn.

Link `youtube.com/watch`, `youtu.be`, Shorts và Live được chấp nhận. Để trống trường link rồi lưu để gỡ video khỏi bài viết. Việc gỡ link không xóa video trên YouTube. Video phải cho phép nhúng thì trình phát mới hoạt động.

Hero trang chủ dùng ảnh tập thể thật tại public/assets/images/scholarship-group.jpg. Ảnh trang trí cảm ơn ở public/assets/images/foundation-thanks.webp. Nếu dùng video YouTube ở khu vực hoạt động tiêu biểu trên trang chủ, project Supabase hiện có cần chạy [supabase-showcase-video.sql](database/migrations/supabase-showcase-video.sql) một lần trong SQL Editor để thêm cột `settings.showcase_video_url`.
- Các thao tác cập nhật/xóa kiểm tra version để tránh ghi đè thay đổi của người khác.
- JSON hiện có chỉ làm nguồn nhập và bản xem trước chỉ đọc trên máy cá nhân. Website không còn gọi SheetDB. Khi Supabase lỗi, website trả HTTP 503; không âm thầm đọc hoặc ghi sang JSON.

Cấu hình Supabase, Cloudinary và chuyển dữ liệu: [SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md). Triển khai: [DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Chạy cục bộ

Cần Node.js 24.x. Cài các gói và chạy máy chủ cục bộ:

    npm ci

    powershell -File scripts/start-local.ps1

Mở http://127.0.0.1:8000/. Khi chưa có cấu hình Supabase, bản cục bộ chỉ xem được dữ liệu nguồn; không thể đăng nhập/lưu vào JSON. Upload ảnh cần thêm ba biến Cloudinary trong `.env`. Production và Render yêu cầu cả Supabase và Cloudinary. Có thể dùng `npm start` trực tiếp; mặc định máy chủ nghe cổng 10000 hoặc giá trị `PORT`.

## Cấu trúc ứng dụng

- `src/server.ts`: điểm vào HTTP, ánh xạ URL `.php` tương thích và phục vụ tài nguyên tĩnh.
- `src/controllers/`: xử lý request, kiểm tra quyền, gọi model/service và chọn view. Controller công khai chỉ tải dữ liệu rồi chuyển cho view.
- `src/models/`: repository, kết nối Supabase, Cloudinary và dữ liệu nguồn cục bộ.
- `src/views/public/`, `src/views/admin/`: dựng HTML từ dữ liệu đã được controller chuẩn bị; không truy vấn Supabase.
- `src/services/admin.ts`: xác thực quản trị và xử lý ảnh tải lên.
- `src/core/`: cấu hình, phiên đăng nhập, biểu mẫu HTTP và quy tắc nội dung dùng chung.
- `public/`, `data/`, `uploads/`, `scripts/`, `tests/`: tài nguyên tĩnh, dữ liệu nguồn, ảnh cũ, công cụ CLI và kiểm thử.

Dockerfile chạy máy chủ Node trên cổng 10000. Chỉ tài nguyên tĩnh trong `public/` và các tuyến đường đã khai báo được phục vụ qua HTTP.

## Giao diện

Các trang công khai dùng `public/CSS/site.css`, `public/JS/site.js` và `src/views/public/`. Admin dùng thêm `public/admin/admin.css`, `public/admin/admin.js` và `src/views/admin/`. Font Be Vietnam Pro và Phosphor được lưu trong `public/assets/`, có giấy phép.

Danh sách hỗ trợ tìm không dấu, lọc, sắp xếp và phân trang trên các bản ghi đã tải. API Supabase được đọc theo từng trang để không bỏ sót danh sách vượt giới hạn trả về. Blog, Hoạt động và Thông báo đều được quản lý trong admin/posts.php. Bài viết hỗ trợ xem ảnh lớn; admin có xem trước, xác nhận xóa và cảnh báo chưa lưu.

Ảnh mới được giới hạn 10 MB, chuyển sang WebP và thu nhỏ tối đa 2.400 px cho banner/hero, 2.000 px cho bài viết/album, 1.200 px cho thành viên/tài trợ. Giao diện tạo các biến thể responsive 480, 800, 1.200 và 2.000 px với `q_auto`/`f_auto`. Khi thay, gỡ hoặc xóa nội dung, các ảnh do website quản lý trong thư mục `clb-golf` cũng được xóa khỏi Cloudinary. Biểu mẫu Blog chỉ nhận nội dung chữ, giới hạn 3 bài mỗi giờ cho mỗi tên trên cùng địa chỉ mạng và tối đa 30 bài mỗi giờ trên một địa chỉ mạng, và cần chạy [supabase-public-blog.sql](database/migrations/supabase-public-blog.sql) trên project Supabase đã có.

## Kiểm tra

Kiểm thử riêng danh sách và hồ sơ sinh viên (cần Chrome):

    node tests/student-ui.cjs
    node tests/student-navigation.cjs

`student-ui.cjs` kiểm tra dữ liệu dài/thiếu/rỗng và giao diện desktop, mobile, màn hình trung gian. `student-navigation.cjs` tự mở máy chủ local với dữ liệu tạm, kiểm tra Tab/Enter, mở hồ sơ, quay lại và phân trang qua HTTP thật tại 390, 701, 720, 768, 800, 801, 820 và 1440px; tự dừng máy chủ và xóa dữ liệu tạm khi kết thúc. Không thêm dữ liệu mẫu vào `data/team.json`.

    npm run check
    npm run migrate -- --dry-run
    npm run migrate:cloudinary
    npm run test:integration

Kiểm thử tích hợp chạy SQL thật bằng PostgreSQL trong bộ nhớ (PGlite), giả lập Supabase Data API/Storage và Cloudinary Upload API trên localhost, rồi chạy Node trên cổng thử riêng. Không dùng dịch vụ thật hoặc ghi vào data/ và uploads/ của dự án.

    $env:UI_PLAYWRIGHT_MODULE = (Resolve-Path node_modules/playwright-core).Path
    npm run test:integration

Cần Chrome cho phần kiểm tra giao diện. Có thể dùng UI_CHROME_PATH hoặc UI_SCREENSHOT_DIR. Bài kiểm tra gồm schema, quyền truy cập, nhập lặp lại, ảnh, tài khoản, giới hạn đăng nhập, dữ liệu vượt 500 bản ghi, luồng đăng tin, version, CSRF, thu hồi quyền và giao diện desktop/mobile.

Sau khi tạo project vẫn phải kiểm tra kết nối Supabase thật và upload/xóa một ảnh thử trên Cloudinary thật; giả lập không kiểm chứng mạng, API gateway hoặc cấu hình dịch vụ bên ngoài. Thông tin liên hệ và các chương trình tài trợ cần Ban chủ nhiệm xác nhận trước khi công bố.
