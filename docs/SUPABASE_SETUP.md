# Tạo Supabase cho website CLB

## 1. Tạo project

Vào [Supabase Dashboard](https://supabase.com/dashboard), tạo một project riêng cho website, có thể đặt tên clb-golf-da-phuoc. Gói Free phù hợp để phát triển và chạy thử. Chọn khu vực gần nơi chạy Node.js; lưu mật khẩu database trong nơi quản lý mật khẩu của bạn.

Mật khẩu database, secret key và mật khẩu đăng nhập admin website là ba giá trị khác nhau.

## 2. Tạo bảng và Storage

Mở SQL Editor → New query. Sao chép **toàn bộ** [supabase-setup.sql](../database/supabase-setup.sql), từ `begin;` đến `commit;`, rồi Run. Nếu đang bôi chọn một đoạn SQL trong editor, bỏ vùng chọn trước khi Run; chạy riêng dòng bắt đầu bằng `id text ...` sẽ báo lỗi cú pháp vì thiếu câu lệnh `create table (...)`.

Nếu project đã chạy website trước đây, chạy lại toàn bộ SQL này trước khi triển khai mã mới. Các lệnh `add column if not exists` bổ sung album ảnh, ghim/hết hạn thông báo, định hướng, nhu cầu hỗ trợ và lĩnh vực chuyên môn của sinh viên vào bảng hiện có mà không xóa bài hoặc hồ sơ.

Để quản lý riêng ảnh nền và ảnh trung tâm của trang chủ và trang Giới thiệu trên project đã có, chạy [supabase-home-about-images.sql](../database/migrations/supabase-home-about-images.sql) trong SQL Editor. Lệnh giữ nguyên ảnh nền trang chủ và sao chép ảnh đó sang ảnh nền Giới thiệu khi nâng cấp lần đầu.

Để bật biểu mẫu gửi cảm nghĩ/lời cảm ơn trên Blog cho project đã có, chỉ cần chạy [supabase-public-blog.sql](../database/migrations/supabase-public-blog.sql) trong SQL Editor. File tạo bảng giới hạn số lần gửi và hàm riêng cho máy chủ; bài khách gửi được lưu trong `posts` với trạng thái `draft`. Sau đó vào `/admin/posts.php?kind=blog` để xem và chọn “Hiện” hoặc mở bài để sửa trước khi xuất bản. Nếu chạy lại toàn bộ `database/supabase-setup.sql`, phần SQL này đã được bao gồm.

Nếu trang tạo bài báo bảng `posts` thiếu cột `gallery`, `pinned` hoặc `expires_on`, có thể chạy riêng [supabase-posts-columns.sql](../database/migrations/supabase-posts-columns.sql) trong SQL Editor. File này cũng thêm cột `video_uid`. Nếu chỉ cần gắn video YouTube trên project đã có, chạy [supabase-youtube-video.sql](../database/migrations/supabase-youtube-video.sql). Sau đó dùng `npm run check-supabase` để xác nhận các cột.

Để cập nhật riêng hồ sơ sinh viên trên project hiện có, chạy [supabase-student-fields.sql](../database/migrations/supabase-student-fields.sql) trong SQL Editor. Lệnh bổ sung các cột `direction`, `support_needs` và `expertise` còn thiếu, giữ nguyên hồ sơ hiện có. Sau đó chạy `npm run check-supabase` để xác nhận.

Để dùng album nhiều ảnh trong Admin → Thông tin website, chạy [supabase-site-gallery.sql](../database/migrations/supabase-site-gallery.sql) một lần trong SQL Editor. File thêm `settings.gallery`, giới hạn tối đa 20 URL ảnh và có thể chạy lại an toàn.

SQL tạo:

| Bảng | Nội dung |
| --- | --- |
| posts | Hoạt động, Thông báo và Blog |
| members | Ban điều hành/cố vấn, sinh viên |
| sponsors | Danh sách tri ân |
| about_sections | Tôn chỉ, phạm vi, mục tiêu, phương thức |
| settings | Thông tin website, liên hệ và ảnh trang chủ |
| admin_users | Tài khoản quản trị website |
| admin_login_attempts | Giới hạn thử đăng nhập |
| public_blog_submission_attempts | Giới hạn gửi Blog công khai |

Bucket site-media công khai chỉ còn dùng để nhập và giữ ảnh cũ trong thời gian chuyển đổi. Ảnh quản trị tải lên mới được lưu trên Cloudinary, không ghi thêm vào Supabase Storage.

Các bảng bật RLS và chỉ cấp quyền cho service_role. Người xem truy cập nội dung qua Node.js; trình duyệt không nhận secret key. Phân quyền admin/editor được kiểm tra trên máy chủ trước mỗi request quản trị. Bảng site_data cũ được giữ nguyên nếu đã tồn tại.

Website dùng phiên đăng nhập Node.js và mật khẩu băm bcrypt trong admin_users. Hash bcrypt từ bản PHP cũ vẫn dùng được; không cần tạo user trong mục Authentication của Supabase cho phiên bản này.

## 3. Cấu hình trên máy

Nếu chưa có .env, sao chép .env.example thành .env; nếu đã có, sửa file hiện có:

    if (!(Test-Path .env)) { Copy-Item .env.example .env }

Điền SUPABASE_URL và SUPABASE_SECRET_KEY trong .env. URL có dạng https://PROJECT_REF.supabase.co, không thêm /rest/v1. Lấy URL trong Connect hoặc Integrations → Data API; lấy secret key ở Settings → API Keys. Dùng key bắt đầu bằng sb_secret_, chỉ đặt phía máy chủ. Không gửi key trong chat hoặc đưa vào Git.

Tạo Cloudinary product environment rồi điền `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` và `CLOUDINARY_API_SECRET`. API secret chỉ được đặt trong `.env` cục bộ và Environment của Render; không đưa vào JavaScript trình duyệt, Git hoặc nội dung trao đổi.

Giữ APP_ENV=development trên máy cá nhân. Khi triển khai đặt APP_ENV=production và APP_PREVIEW_MODE=false trong Environment của Render.

Khi chưa có cả hai giá trị Supabase, website trên máy chỉ xem dữ liệu nguồn. Không có ghi JSON hoặc đăng nhập mặc định. Khi đã cấu hình, website dùng Supabase và báo lỗi nếu không kết nối được.

## 4. Nhập dữ liệu và ảnh hiện có

Kiểm tra trước; bước này không gọi API hoặc thay đổi file:

    npm run migrate -- --dry-run

Sau khi kiểm tra số lượng và ảnh nguồn, nhập:

    npm run migrate -- --apply
    npm run check-supabase

Script giữ id của Blog local và các hồ sơ. Bài SheetDB có id mới theo loại, đồng thời lưu legacy_id để các liên kết cũ vẫn được tìm đúng. Blog trong bản sao Sheets trước đây không được trang Blog hiện tại sử dụng; những bài này được nhập làm bản nháp để Ban chủ nhiệm xem lại trước khi xuất bản.

Ảnh có đường dẫn media.php?file=... hoặc uploads/... được tải từ thư mục uploads hiện tại lên Storage và đổi URL trong bản ghi nhập. Ảnh Cloudinary/ảnh bên ngoài giữ nguyên URL. File gốc không bị chỉnh sửa hoặc xóa.

Có thể dùng --source-dir và --uploads-dir để chỉ định nguồn sao lưu khác. Script dừng nếu thiếu ảnh hoặc JSON không hợp lệ. Chạy lại sẽ bỏ qua bản ghi đã có cùng id, giữ các chỉnh sửa trong database và không ghi đè ảnh cùng tên. Nếu nhập bị gián đoạn, kiểm tra lỗi rồi chạy lại; các request nhập theo lô không phải một transaction cho toàn bộ dữ liệu.

Sau khi dữ liệu đã nằm trên Supabase, kiểm tra số ảnh cũ cần chuyển:

    npm run migrate:cloudinary

Sau khi đã sao lưu database và Storage, thực hiện chuyển URL:

    npm run migrate:cloudinary -- --apply

Script tải ảnh cũ từ bucket `site-media`, tối ưu chúng trên Cloudinary và cập nhật các trường ảnh/album bằng kiểm tra version. Ảnh nguồn Supabase không bị xóa tự động. Đối chiếu toàn bộ trang và sao lưu trước khi xóa chúng thủ công.

Nếu bản đã triển khai có dữ liệu mới hơn file local, hãy xuất dữ liệu mới nhất trước. Script này không tự đọc bảng site_data cũ hoặc Google Sheets đang hoạt động.

## 5. Tạo tài khoản quản trị

Trên Windows, chạy:

    powershell -File scripts/create-admin.ps1 -Username admin -Name "Ban chủ nhiệm"

Bạn sẽ nhập mật khẩu kín, ít nhất 12 ký tự, tối đa 72 byte. Script chỉ tạo tài khoản mới; không ghi đè tài khoản đã có. Không có mật khẩu mặc định.

Tạo tài khoản biên tập khi cần:

    powershell -File scripts/create-admin.ps1 -Username bientap -Name "Biên tập CLB" -Role editor

Admin được quản lý mọi mục. Editor được quản lý bài viết và thành viên, không được đổi cài đặt, giới thiệu và tài trợ. Để thu hồi quyền, đặt disabled=true trong admin_users; phiên của tài khoản sẽ bị từ chối ở request tiếp theo. Thay đổi tài khoản hoặc mật khẩu làm tăng version và yêu cầu đăng nhập lại; quyền mới được áp dụng sau khi đăng nhập.

Trên Linux/macOS có thể đặt ADMIN_SETUP_PASSWORD tạm trong môi trường tiến trình rồi chạy `npm run create-admin -- --username admin`; không ghi mật khẩu trong lệnh hoặc .env.

## 6. Kiểm tra trước khi đưa lên web

Mở website cục bộ và đăng nhập /admin/login.php. Đăng một bài nháp ở từng loại, kiểm tra danh sách/chi tiết chưa hiển thị nháp, xuất bản rồi kiểm tra trang chủ và đúng mục nội dung. Thử tải ảnh mới, sửa hồ sơ và cập nhật liên hệ.

Mở cùng bài trên hai cửa sổ, lưu ở cửa sổ thứ nhất rồi lưu cửa sổ thứ hai. Lần lưu thứ hai phải yêu cầu tải lại nội dung; thay đổi đã lưu không bị ghi đè.

Sau deploy, xác nhận dữ liệu và ảnh vẫn còn. Không xóa nguồn cũ cho đến khi đã đối chiếu project thật và có bản sao dự phòng.

## Giới hạn và tài liệu

Supabase Free có 500 MB database, 1 GB Storage và giới hạn băng thông; project ít hoạt động có thể tạm dừng. Free không có backup tự động. Backup database của gói trả phí cũng không chứa file Storage; ảnh cần được sao lưu riêng.

- [Data API](https://supabase.com/docs/guides/api)
- [Secret key phía máy chủ](https://supabase.com/docs/guides/getting-started/api-keys)
- [Quyền truy cập và RLS](https://supabase.com/docs/guides/api/securing-your-api)
- [Giá và hạn mức](https://supabase.com/pricing)
- [Sao lưu database](https://supabase.com/docs/guides/platform/backups)
