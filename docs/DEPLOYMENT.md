# Triển khai Render + Vercel + Supabase + Cloudinary

Chuẩn bị project và dữ liệu theo [SUPABASE_SETUP.md](SUPABASE_SETUP.md) trước khi công bố.

Trước khi triển khai trang Ban điều hành theo khóa, chạy `database/migrations/supabase-board-terms.sql` trên project Supabase hiện có. Script thêm trường nhiệm kỳ, chức danh, tên khóa hiện tại và xếp ba hồ sơ đã được xác nhận vào khóa hiện tại. Sau đó quản trị viên có thể nhập chức danh, thứ tự hiển thị và tên khóa trong admin.

Trước khi triển khai phiên bản có album Hoạt động, ghim/hết hạn Thông báo và các trường hồ sơ Sinh viên mới, chạy lại toàn bộ `database/supabase-setup.sql` hoặc riêng `database/migrations/supabase-student-fields.sql` trên project Supabase hiện tại. SQL bổ sung cột mới và giữ dữ liệu cũ. Sau đó mới deploy mã Node.js mới.

Để nhận bài gửi công khai trên Blog, chạy thêm `database/migrations/supabase-public-blog.sql` trên project hiện có trước khi deploy. Nếu vừa chạy lại toàn bộ `database/supabase-setup.sql` thì đã có phần này. Kiểm tra một bài gửi thử ở `/admin/posts.php?kind=blog`: bài phải ở trạng thái nháp cho đến khi quản trị viên duyệt.

Trước khi dùng album ảnh trong Thông tin website, chạy `database/migrations/supabase-site-gallery.sql` trên project Supabase hiện có. Để quản lý ảnh nền và ảnh trung tâm riêng cho trang chủ và Giới thiệu, chạy thêm `database/migrations/supabase-home-about-images.sql`. Sau khi deploy, tải ảnh thử, kiểm tra ảnh đúng trang và kiểm tra album trên điện thoại.

## Kiến trúc

### Bản Vercel chạy backend trực tiếp

Để trống Root Directory cho bản chạy trực tiếp. Dùng Node.js 24.x, chạy `npm ci --include=dev` rồi `npm run build`. esbuild đóng gói `src/app.ts` và các thư viện vào `dist/server/app.mjs`. Vercel phục vụ tài nguyên từ `public/` và chuyển các yêu cầu còn lại vào `api/index.mjs`. Không đặt dist trong public. Máy local vẫn chạy `npm run dev`.

Giữ bản thử ở trạng thái Staged, xác minh log build, phiên bản Node thực tế, GET /healthz, trang chủ, đăng nhập và tải ảnh trước khi chuyển tên miền. Với bản proxy cũ, giữ Root Directory là `vercel-proxy` và không loại thư mục đó trong .vercelignore.

Chạy `npm run check` và `npm run test:integration`. Để kiểm tra riêng điểm vào Vercel trong PowerShell, chạy `$env:TEST_VERCEL_ENTRY='1'; npm run test:integration` rồi `Remove-Item Env:TEST_VERCEL_ENTRY`. Bài kiểm thử dùng máy chủ HTTP cục bộ, không mô phỏng hạ tầng định tuyến của Vercel.

Giữ nguyên Root Directory hiện tại cho đến khi đã xử lý upload lớn và kiểm tra bản Preview. Không đưa khóa Production vào môi trường thử nghiệm.

### Giai đoạn 2 — Phiên dùng chung

Với Supabase đã có bảng admin_users, sau khi được duyệt hãy chạy [migration phiên](../database/migrations/supabase-admin-sessions.sql) trước khi bật tính năng. Dự án mới đã có phần này trong database/supabase-setup.sql. Kiểm tra trên môi trường thử riêng trước khi áp dụng cho dữ liệu thật.

Vercel tự dùng Supabase khi VERCEL=1. Ngoài Vercel, đặt APP_SESSION_STORE=supabase để bật, nếu không sẽ dùng file như cũ. Khi chuyển kho phiên, quản trị viên cần đăng nhập lại. Lỗi kết nối kho phiên dùng chung trả về 503, không chuyển sang file. Chạy hai chế độ kiểm thử tích hợp lần lượt vì cùng sử dụng thư mục upload tạm.

Phiên trước đăng nhập hết hạn sau 15 phút không hoạt động, phiên quản trị sau 60 phút. Mỗi lần tạo phiên mới dọn tối đa 100 phiên hết hạn. Chỉ backend được phép gọi hàm admin_session. Khi cần quay lại, chuyển lưu lượng về phiên bản Render cũ và giữ nguyên bảng mới. Không xóa bảng trong lúc còn ứng dụng sử dụng. Kiểm tra lại đăng nhập, phân quyền và đăng xuất sau khi chuyển.

### Giai đoạn 2.1 — Giới hạn và kiểm tra phiên Supabase

Với database hiện có, áp dụng [migration phiên](../database/migrations/supabase-admin-sessions.sql) nếu chưa có bảng admin_sessions, sau đó áp dụng [migration giới hạn phiên](../database/migrations/supabase-session-hardening.sql). Database mới chỉ cần bản setup mới nhất. Không chạy lại migration phiên cũ sau bước 2.1 vì nó thay thế hàm admin_session. Triển khai SQL và backend tương ứng cùng đợt vì định dạng phản hồi RPC đã thay đổi. Kiểm tra trên môi trường thử trước, chỉ thay đổi database thật khi được duyệt.

RPC kiểm tra phiên cùng trạng thái và phiên bản tài khoản. Phiên quản trị tối đa 24 giờ. Khi không đổi dữ liệu, thời điểm hoạt động chỉ được ghi sau mỗi 5 phút có yêu cầu. Vì vậy mốc hết hạn 60 phút tính từ lần ghi cuối có thể sớm hơn gần 5 phút so với thao tác cuối. Phiên trước đăng nhập có hạn 15 phút. Giới hạn tạo phiên ẩn danh theo cửa sổ 15 phút là 30 phiên mỗi IP và 1.000 phiên toàn hệ thống. Các giới hạn dùng chung này chỉ áp dụng cho kho Supabase.

Nếu cần quay lại hệ thống Render dùng file, chuyển lưu lượng về bản cũ và giữ nguyên bảng. Nếu quay về backend dùng Supabase của Task 2, dừng lưu lượng quản trị trước khi khôi phục hàm bằng migration phiên cũ và triển khai mã tương ứng. Kiểm tra đăng nhập lại, quyền truy cập và đăng xuất.

### Giai đoạn 3 — Tải ảnh trực tiếp lên Cloudinary

Khi VERCEL=1, các biểu mẫu quản trị tải ảnh từ trình duyệt lên Cloudinary. Local và Render giữ luồng cũ trừ khi đặt APP_DIRECT_UPLOAD=1 trước khi khởi động. Không cần migration mới cho ảnh. Vercel cần CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY và CLOUDINARY_API_SECRET ở backend. Trình duyệt nhận API key công khai cùng chữ ký theo ảnh, không nhận API secret. Không bật preset tải ảnh không ký.

1. Sau khi kiểm tra phiên, quyền và token CSRF, POST /admin/upload.php cấp chữ ký cho từng ảnh. Phiếu xác nhận của ứng dụng có hạn 30 phút và chỉ dùng cho phiên cùng trường ảnh đã đăng ký.
2. Trình duyệt gửi tối đa ba ảnh đồng thời vào Cloudinary với kiểu authenticated, mã tài nguyên bắt đầu bằng clb-golf/pending/. Chỉ chấp nhận JPEG, PNG, GIF, WebP tối đa 10 MiB mỗi ảnh. Biểu mẫu gửi về máy chủ chỉ chứa nội dung và phiếu.
3. Backend dùng API rename với đích mới do máy chủ tạo, kiểm tra phản hồi Cloudinary và lưu URL phân phối WebP có giới hạn kích thước. Kho Cloudinary giữ bản gốc, khác luồng cũ chuyển đổi ngay lúc tải lên. Theo dõi dung lượng gốc và biến thể.
4. Khi biểu mẫu không hợp lệ, ứng dụng dọn ảnh tạm còn lại. Nếu mất mạng, đóng tab hoặc hết thời gian xử lý, có thể còn ảnh tạm. Định kỳ kiểm tra tài nguyên authenticated có public ID bắt đầu bằng clb-golf/pending/ và đã tạo trên 24 giờ. Xác minh trước khi xóa, không xóa theo tên thư mục hiển thị.

Trước khi chuyển website thật, dùng Preview với tài khoản thử để kiểm tra ký, tải ảnh gần 10 MiB, lưu album nhiều ảnh, đặt bìa, xem URL WebP, thay thế và xóa. Kiểm tra Cloudinary cho phép chuyển từ authenticated sang upload và phân phối các biến thể. Nếu gặp lỗi trên Preview, giữ website hiện tại chạy qua Render. Không đổi Root Directory của dự án đang phục vụ người dùng trong lúc thử.

### Giai đoạn 4 — Hạn mức tải ảnh và bộ nhớ đệm

Trên database cũ, sau migration phiên 2.1 và trước khi bật upload trực tiếp, cần áp dụng [hạn mức cấp chữ ký](../database/migrations/supabase-upload-limits.sql) khi được duyệt. Database mới đã có SQL này trong setup. Mỗi tài khoản nhận tối đa 60 chữ ký trong 15 phút. Mỗi lần cấp tính một lượt ngay cả khi tải thất bại. HTTP 429 báo hết hạn mức, 503 báo không xác nhận được hạn mức. Không cấp chữ ký nếu RPC lỗi. Quay lại luồng tải qua máy chủ cũ không cần xóa bảng hoặc hàm.

Khi cập nhật CSS, JS, font và ảnh có tham số v, đổi phiên bản trong các layout và tệp CSS liên quan. HTML giữ no-store. Xác minh lại chính sách tài nguyên Report-Only và header cache bằng DevTools trên Preview trước khi chuyển tên miền.

### Hệ thống đang vận hành

Render chạy toàn bộ website TypeScript/Node.js, kết nối Supabase cho dữ liệu và Cloudinary cho ảnh. Vercel chỉ làm điểm vào công khai, chuyển tiếp đường dẫn sang Render bằng external rewrite. Dùng project Vercel có Root Directory là `vercel-proxy`; không chọn thư mục gốc của repository. Các secret chỉ đặt ở Render, không đặt trên Vercel.

## 1. Render

Tạo Web Service từ repository GitHub này, chọn nhánh chứa bản triển khai, Runtime `Docker`, Root Directory là thư mục gốc. Service dùng Node.js 24 qua Dockerfile và lắng nghe cổng 10000. Trong Render → Environment đặt:

| Biến | Giá trị |
| --- | --- |
| APP_ENV | production |
| APP_PREVIEW_MODE | false |
| SUPABASE_URL | URL project Supabase |
| PUBLIC_SITE_URL | Địa chỉ công khai dùng cho thẻ chia sẻ bài viết và ảnh bìa. Mặc định là https://web-daphuoc.vercel.app. |
| SUPABASE_SECRET_KEY | Secret key dùng riêng cho backend Node.js |
| CLOUDINARY_CLOUD_NAME | Cloud name trong Cloudinary Console |
| CLOUDINARY_API_KEY | API key của Cloudinary |
| CLOUDINARY_API_SECRET | API secret, chỉ dùng phía máy chủ |

Để bật banner tối đa 5 ảnh trên Trang chủ và Giới thiệu trong cơ sở dữ liệu hiện có, chạy `database/migrations/supabase-banner-slides.sql` một lần trong Supabase SQL Editor trước khi lưu ảnh từ admin. Không cần chạy lại với cơ sở dữ liệu mới tạo từ `database/supabase-setup.sql`.

Không cần SHEETDB_API_LINK, ADMIN_PASSWORD, ADMIN_PASSWORD_HASH hoặc APP_DATA_DIR. Các biến cũ có thể gỡ sau khi chuyển dữ liệu và kiểm thử thành công.

Không đưa .env/secret key vào Git. Docker loại .env khỏi image; máy chủ Node chỉ phục vụ tài nguyên tĩnh trong `public/` và các URL đã khai báo. `src/`, `data/`, `uploads/`, `scripts/` và `tests/` không thể truy cập trực tiếp qua HTTP. Các script khởi tạo chỉ chạy từ CLI.

Database nằm trên Supabase; ảnh mới được tối ưu WebP và lưu trên Cloudinary. Website không dùng filesystem tạm của Render hoặc Supabase Storage để lưu ảnh mới. APP_UPLOAD_DIR chỉ còn dùng khi nhập/đọc ảnh local cũ.

Sau khi sao lưu, kiểm tra trước ảnh Supabase cần chuyển bằng `npm run migrate:cloudinary`; thêm `-- --apply` để tải ảnh lên Cloudinary và cập nhật URL trong database. Script không tự xóa ảnh nguồn Supabase, giúp có thể đối chiếu và quay lại nếu cần.

Phiên đăng nhập được lưu trong `.runtime/sessions` trên ổ đĩa của tiến trình Node. Khi Render khởi động lại hoặc chuyển instance, admin cần đăng nhập lại. Render Free có chế độ ngủ khi ít truy cập. Supabase Free có giới hạn dung lượng, băng thông và có thể tạm dừng project ít hoạt động. Chọn gói phù hợp nếu cần truy cập liên tục; tham khảo [Render Free](https://render.com/docs/free) và [Supabase pricing](https://supabase.com/pricing).

Sau khi Render báo deploy thành công, mở URL `https://<service>.onrender.com/` và kiểm tra trang chủ, `Activities.php`, `Notifications.php`, `admin/login.php` trước khi cấu hình Vercel.

## 2. Vercel

Tạo Project từ repository `xuanduc-nxd/web-daphuoc`, nhánh `main`. Chọn **Root Directory: `vercel-proxy`** và Framework Preset `Other`.

File `vercel-proxy/vercel.json` đã đặt đích chuyển tiếp là `https://web-daphuoc.onrender.com`. Không cần biến môi trường trên Vercel. Nếu đã tạo `RENDER_ORIGIN` trong project Vercel, có thể xóa biến này sau khi deploy thành công; nó không chứa bí mật.

Deploy rồi mở URL `.vercel.app` của project. Kiểm tra đăng nhập admin, lưu bài nháp, ảnh tải lên, liên kết chi tiết và tìm kiếm trong danh sách bài qua URL Vercel. Nếu cần tên miền riêng, gắn tên miền vào **Vercel Project** sau khi các kiểm tra này đạt. Nếu URL Render thay đổi, cập nhật hai `destination` trong `vercel-proxy/vercel.json` và đẩy lại lên GitHub.

## Trước khi công bố

- Chạy `npm run check-supabase`; xác nhận settings/main và tài khoản admin đã có.
- Đăng nhập, tạo một bài nháp, kiểm tra nháp không xuất hiện công khai, xuất bản/ẩn/xóa bài thử.
- Upload một ảnh thử, xác nhận URL thuộc `res.cloudinary.com`, có biến thể responsive và vẫn còn sau khi deploy lại.
- Kiểm tra cập nhật điện thoại/email trong admin phản ánh ở chân trang và Liên hệ.
- Xác nhận editor bị chặn khỏi cài đặt, giới thiệu và tài trợ; admin có thể quản lý các mục này.
- Đối chiếu số lượng bản ghi và các liên kết bài viết trước/sau khi chuyển dữ liệu.
- Ban chủ nhiệm xác nhận thông tin liên hệ, mạng xã hội và nội dung tài trợ trước khi công bố.

## Tên miền

Gắn tên miền công khai vào Vercel Project → Settings → Domains, đặt DNS theo giá trị Vercel cung cấp rồi xác minh. Giữ URL `onrender.com` làm upstream cho Vercel. Supabase tiếp tục dùng URL project mặc định; không cần add-on tên miền riêng cho API.

Kiểm tra cả trang chủ, các trang nội dung, admin, ảnh và HTTPS qua tên miền. [Tài liệu Domains của Vercel](https://vercel.com/docs/domains).

## Sao lưu

Lưu bản sao riêng cho database Supabase và thư viện ảnh Cloudinary. Backup database không bao gồm file ảnh. Không xóa ảnh Supabase Storage, data/ hoặc uploads/ cũ cho đến khi đã đối chiếu dữ liệu, xác nhận Cloudinary trên website thật và có bản sao dự phòng.

Nếu project từng dùng bảng site_data JSONB cũ, SQL mới giữ nguyên bảng đó. Script nhập hiện lấy nguồn từ file local; cần xuất dữ liệu mới nhất từ site_data riêng trước khi nhập nếu trên server có dữ liệu mới hơn bản local.
