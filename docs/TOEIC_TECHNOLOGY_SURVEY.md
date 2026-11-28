# Khảo sát công nghệ TOEIC E-Learning

## Hiện trạng và phạm vi

Repo có đặc tả FR-01 đến FR-15 và prototype HTML/CSS/JavaScript dùng dữ liệu minh họa. Bản MVP là web TOEIC Listening & Reading cho học viên, biên tập viên và quản trị viên. Giữ prototype làm mẫu giao diện và chuyển từng luồng sang ứng dụng có xác thực và dữ liệu thật. Chưa có dự báo tải hoặc ngân sách hạ tầng.

## So sánh phương án

| Phương án | Ưu điểm | Đánh đổi |
|---|---|---|
| Next.js + Supabase | Một repo TypeScript, có PostgreSQL, xác thực và lưu media được quản lý | Cần kiểm tra quyền tại API và RLS, theo dõi giới hạn dịch vụ |
| React/Vite + NestJS + PostgreSQL | API độc lập, phù hợp khi cần nhiều ứng dụng khách hoặc nhóm backend riêng | Thêm dịch vụ triển khai và tích hợp xác thực, media, lịch chạy |
| Laravel + PostgreSQL | Phù hợp nếu đội đã quen PHP, có thể triển khai web và nghiệp vụ cùng nhau | Cần chọn cách tích hợp UI và dịch vụ media |

**Đề xuất MVP:** Next.js App Router + TypeScript + Supabase Auth, PostgreSQL và Storage. Tổ chức nghiệp vụ theo mô-đun trong một ứng dụng. Dùng SQL migration trong Git và Route Handlers cho các thao tác có nghiệp vụ. Dùng CSS variables để chuyển token từ prototype, component React dùng chung cho form, bảng và câu hỏi.

## Ánh xạ chức năng

| Đặc tả | Công nghệ và cách áp dụng |
|---|---|
| FR-01, FR-02, FR-14 | Supabase Auth cho phiên và xác minh email. PostgreSQL lưu hồ sơ, vai trò, nhật ký. API kiểm tra quyền và quyền sở hữu. RLS bảo vệ dữ liệu được truy cập từ client. |
| FR-03, FR-05 | PostgreSQL lưu khóa, bài, đăng ký và tiến độ. Tìm kiếm theo bộ lọc và chỉ mục trước. Storage lưu ảnh và audio, dùng URL ký cho nội dung hạn chế quyền. |
| FR-04, FR-06, FR-09, FR-10 | API tạo lượt làm theo phiên bản đề/câu hỏi. Máy chủ chốt hạn nộp. API lưu mỗi câu theo khóa duy nhất và thứ tự cập nhật để yêu cầu đến trễ không ghi đè lựa chọn mới. |
| FR-07, FR-12 | PostgreSQL lưu ngày ôn và nhiệm vụ. Bắt đầu với quy tắc dựa trên ngày đến hạn, lịch học và độ chính xác theo Part. |
| FR-08 | Form biên tập và duyệt nội dung. Kiểm tra nguồn, quyền sử dụng và media trước khi xuất bản. Bản đã xuất bản được tham chiếu theo phiên bản. |
| FR-11, FR-15 | Chấm ở máy chủ. SQL tổng hợp kết quả theo Part, biểu đồ và CSV. Hiện điểm thô nếu thiếu bảng quy đổi đã hiệu chuẩn. |
| FR-13 | Tác vụ định kỳ và dịch vụ email giao dịch. Lưu tùy chọn, múi giờ và khóa chống gửi trùng. |

## Quyết định kỹ thuật cần xác nhận sớm

- **Thi thử:** chỉ gửi câu hỏi và lựa chọn trước khi nộp. Nộp bài, chốt trạng thái và tạo kết quả trong một giao dịch. Máy chủ xử lý cùng một hạn nộp khi người học nộp hoặc tác vụ định kỳ chốt bài.
- **Media:** thử phát audio trên điện thoại và mạng chậm. Đo chi phí lưu trữ và băng thông dựa trên thời lượng audio, dung lượng trung bình và lượt phát. Kiểm tra quyền trước khi phát URL có thời hạn.
- **Vận hành:** tách môi trường thử và thật. Tự động kiểm tra kiểu dữ liệu, lint và build bằng GitHub Actions. Ghi log lỗi API, lỗi tải audio, tỷ lệ lưu câu thất bại và độ trễ khi nộp. Xác nhận khả năng phục hồi bản sao lưu.
- **Năng lực:** số lượt thi đồng thời quan trọng hơn tổng số tài khoản. Đo tải cho luồng nhiều học viên lưu câu và nộp gần cùng thời điểm trước khi chọn gói dịch vụ. Dự toán riêng ứng dụng, database, email và băng thông media.

## Trình tự triển khai

1. Dựng ứng dụng, chuyển bộ giao diện cơ sở, tạo schema và phân quyền.
2. Hoàn thành một luồng từ biên tập câu hỏi Part 5 đến học viên luyện và xem lời giải.
3. Thử luồng Listening có audio, sau đó triển khai thi mô phỏng, tự lưu, khôi phục khi tải lại và chấm điểm.
4. Thêm từ vựng, lộ trình, nhắc học và báo cáo quản trị.

Hoãn Redis, microservices và công cụ tìm kiếm riêng đến khi có số đo cho thấy PostgreSQL hoặc mô-đun hiện tại không đáp ứng. SCORM được xem xét riêng nếu dự án bổ sung yêu cầu nhập gói Storyline. TypeUI có thể hỗ trợ giai đoạn thiết kế giao diện.

## Nguồn chính thức

- [Next.js Route Handlers](https://nextjs.org/docs/app/getting-started/route-handlers)
- [Supabase Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Supabase Storage](https://supabase.com/docs/guides/storage/serving/downloads)
- [NestJS Modules](https://docs.nestjs.com/modules)
