# Báo cáo hardening trước MVP

## Phát hiện và phạm vi rà soát

| Mức độ | Kết quả |
| --- | --- |
| Cao · đã xử lý | RPC ghi đáp án cũ có thể ghi lượt thi có quản lý bên ngoài luồng autosave trả trạng thái. DB vẫn có trigger giới hạn section. Đường ghi thấp đã đổi thành hàm nội bộ, lượt thi legacy vẫn dùng giao diện cũ và lượt thi có quản lý bắt buộc qua RPC có kiểm tra revision. |
| Trung bình · đã xử lý | POST JSON từng đọc toàn bộ body. Giới hạn mới 8 KiB tính theo byte đã đọc, kể cả khi thiếu Content-Length. Route multipart yêu cầu Origin cùng nguồn, kiểm tra số lượng tệp và giữ giới hạn dung lượng, định dạng, thời lượng và SHA-256. POST cookie từ trình duyệt khác site bị từ chối. |
| Trung bình · đã xử lý | Tạo mới phiên luyện và lượt thi có thể gọi lặp bằng khóa mới. PostgreSQL giới hạn theo tài khoản bằng khóa hàng, 15 phiên luyện, 12 lượt thi và 12 lần nộp đang mở trong một phút. Retry tạo phiên với cùng khóa và nộp lượt đã đóng giữ tính idempotent. Báo lỗi tối đa 10 lần trong 24 giờ dưới advisory lock. Auth có cấu hình GoTrue cho gửi email, đăng nhập/đăng ký và OTP. |
| Trung bình · đã xử lý | Giấy phép bảng điểm hết hạn có thể làm bước chấm lỗi. Chấm bỏ cấu hình quy đổi không còn hiệu lực và có thể lưu điểm thô. |
| Trung bình · tồn tại | GoTrue địa chỉ IP thực, SMTP, proxy chuyển Origin, giới hạn chống abuse phân tán, access log và phân quyền trên môi trường triển khai còn cần xác minh trên staging. Rate limit DB tính thao tác thành công trong giao dịch. Yêu cầu bị lỗi và bị rollback, autosave và đọc dữ liệu nằm ngoài quota này. |
| Trung bình · tồn tại | Signed URL đã cấp còn hiệu lực đến hết TTL khi quyền thay đổi sau khi ký. DB kiểm tra quyền trước khi ký. Storage thực, thu hồi quyền giữa phiên, và phát trên thiết bị thật chưa được kiểm trong môi trường này. Một lỗi mạng không xác định sau upload có thể để lại đối tượng riêng tư cần đối soát. |
| Thấp · tồn tại | CSP chặn framing, object và form gửi ra ngoài. CSP theo nonce cho script, kiểm tra cấu hình TLS/HSTS ở edge, quét toàn bộ lịch sử Git và kiểm thử tải đồng thời chưa nằm trong đợt kiểm này. |

Rà soát các điểm vào route, Server Action và RPC theo phiên, vai trò và sở hữu. RLS và quyền thực thi vẫn được kiểm tại DB. Tài liệu đọc và nội dung do người dùng cung cấp được render dưới dạng văn bản React, link nguồn dùng hàm kiểm tra giao thức. RPC nhận tham số có kiểu và không ghép chuỗi truy vấn từ dữ liệu nhập. Các log ứng dụng về media ghi mã lỗi và nguồn trong danh sách cho phép. Chính sách giữ log ở hạ tầng cần cấu hình riêng. Đặt `APP_ORIGIN` thành origin HTTPS công khai khi triển khai sau reverse proxy.

## Số đo PostgreSQL 17 cục bộ

Lệnh `bash tests/benchmark-mvp.sh`. Dữ liệu tổng hợp gồm 8.000 hồ sơ học viên, 8.000 từ, 6.000 câu hỏi và 8.000 lượt đọc, trong đó 200 lượt thuộc kỳ báo cáo. Bảng ghi `Execution Time` từ `EXPLAIN (ANALYZE, BUFFERS)` một lần trước/sau trên cùng fixture. Dữ liệu cache và sai số khởi động có thể ảnh hưởng. Kết quả dùng để xác minh đường truy vấn, không phải SLA production.

| Truy vấn | Trước | Sau |
| --- | ---: | ---: |
| Dashboard học viên, `vocabulary_stats` | 6,693 ms | 6,424 ms |
| Danh mục từ theo level/topic | 67,111 ms | 62,381 ms |
| Hàng đợi câu hỏi biên tập | 1.550,817 ms | 18,037 ms |
| Báo cáo admin 30 ngày | 24,450 ms | 17,678 ms |
| Điều kiện khoảng ngày hoàn thành bài đọc | 0,928 ms | 0,084 ms |
| Điều kiện Part, topic, độ khó | 0,625 ms | 0,069 ms |

Hàng đợi câu hỏi tính quyền theo phạm vi một lần, giới hạn trang trước khi lấy trường nội dung. Kế hoạch truy vấn xác nhận chỉ mục ngày hoàn thành bài đọc và chỉ mục Part/chủ đề/độ khó. Số đo từ vựng thay đổi ít trên fixture; danh mục lọc có biểu thức `lower(topic)` khớp chỉ mục mới. Phần báo cáo vẫn tính lịch sử ôn để nhận diện lần đầu học từ, cần đo với phân bố sự kiện thực khi staging có dữ liệu đã ẩn danh.

## Checklist thủ công

Dùng Supabase local hoặc staging cô lập. `supabase/config.toml` tắt seed tự động. Chỉ nạp `supabase/seeds/demo.sql` trên local/test; dùng tài khoản thuộc `.example.test`, các câu tự biên soạn và tệp tự tạo. Không dùng dữ liệu thật, mật khẩu thật, khóa production hoặc tài liệu thi thiếu quyền. Benchmark luôn mở database Docker dùng một lần và không đọc cấu hình remote.

- [ ] Desktop và mobile. Đăng nhập đúng/sai, xác minh email, đổi mật khẩu và đăng xuất. Dùng learner, editor, reviewer và admin riêng. Thử mở URL của người học khác và URL quản trị.
- [ ] Desktop và mobile. Tra từ, lưu một từ nhiều lần, ôn đúng/sai và kiểm tra lịch. Đọc bài, lưu từ trong ngữ cảnh rồi tải lại và kiểm tra tiến độ.
- [ ] Desktop và mobile. Luyện Part, nghe audio, kiểm tra lúc nào lời giải xuất hiện. Chuyển mạng hoặc tắt mạng khi lưu và phục hồi.
- [ ] Desktop hai tab. Đổi đáp án cùng câu, kiểm tra revision, nộp lặp và nộp khi hết giờ. Đối chiếu điểm thô, bảng quy đổi và báo cáo không có dữ liệu cá nhân.
- [ ] Desktop. Editor gửi duyệt, reviewer độc lập duyệt, admin kiểm audit. Thử báo lỗi nhiều lần, tệp sai loại và tệp quá lớn. Kiểm tra URL ký hết hạn trong Storage thật.
- [ ] Mobile Safari/Chrome. Kiểm tra bàn phím, focus, captions, màn xoay và thao tác audio trên thiết bị thật.

## Lệnh kiểm chứng

| Lệnh | Kết quả |
| --- | --- |
| `npm run lint`, `npm run typecheck`, `npm run build` | Kiểm tra mã, kiểu dữ liệu và production build |
| `node --conditions react-server --test tests/security-request.mjs` | 2 unit test kiểm tra Origin, Fetch Metadata, JSON chunked và giới hạn byte |
| `TOEIC_BROWSER_MODULE=/path/to/playwright-core/index.mjs npm run test:auth` | Suite PostgreSQL nhúng, HTTP và Chromium với Auth/PostgREST fixture |
| `node tests/exams-concurrency.mjs` | PostgreSQL 17 thật, kiểm migration từ rỗng và hai kết nối chạy autosave/nộp đồng thời |
| `bash tests/benchmark-mvp.sh` | PostgreSQL 17 thật, dựng baseline từ migration rồi áp migration hardening và so truy vấn |
| `npm audit --omit=dev` | Registry báo 0 advisory trong cây phụ thuộc production tại thời điểm chạy |
| `git diff --check` và `git grep -IlE` tìm mẫu private key, GitHub token, AWS key, Supabase secret | Kiểm tra whitespace và 0 tệp tracked khớp mẫu trong lần quét |

Bài test DB bao gồm lịch ôn, tiến độ đọc/lưu từ, quyền truy cập, luyện Part, chấm thi và duyệt nội dung. HTTP chạy build production với fixture thay dịch vụ Supabase. Chromium kiểm đăng nhập đúng/sai và các thao tác tìm kiếm/reader trên màn nhỏ. Checklist thiết bị thật và kiểm thử toàn tuyến Supabase staging là phần xác minh riêng.
