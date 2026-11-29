# Kế hoạch học và nhắc học

Trong `/study-plan`, học viên đặt điểm TOEIC, ngày thi dự kiến, số phút mỗi ngày, ngày học, giờ nhắc và múi giờ IANA. Lưu cài đặt tạo buổi đầu tiên vào ngày học gần nhất. Worker tạo các buổi tiếp theo khi tới ngày địa phương. Mỗi ngày chỉ tạo một lần. Thay đổi cài đặt áp dụng cho các buổi chưa tạo và giữ nhiệm vụ cũ để học viên chủ động đổi lịch.

Hệ thống dành khoảng 40% thời lượng (tối thiểu 3 phút nếu đủ thời gian) cho từ vựng, ưu tiên từ đến hạn trong ngày. Tiếp theo là bài chưa hoàn tất của khóa đã ghi danh, bài đọc chưa xong vừa với thời lượng còn lại, rồi Part ít luyện hoặc có độ chính xác thấp. Khi có dữ liệu phù hợp, độ khó gần nhất với điểm mục tiêu được chọn. Task quá hạn vẫn hiện trên dashboard. Hoàn thành hoặc bỏ qua chốt task đang chờ. Đổi lịch cập nhật ngày trên cùng task. RPC kiểm tra chủ sở hữu, khóa hàng và dùng revision để tránh ghi đè thao tác đến trễ.

## Kênh và múi giờ

Học viên bật riêng kênh trong ứng dụng hoặc email, rồi chọn nhắc hôm nay và/hoặc nhắc nhiệm vụ quá hạn. Mặc định tắt. Nhắc chỉ phát sinh trong ngày học, trong vòng hai giờ kể từ giờ đã chọn, khi vẫn có nhiệm vụ phù hợp. Đã hoàn thành và đã bỏ qua không được đếm.

Ngày và giờ tính theo múi giờ hồ sơ. Với giờ bị bỏ qua khi DST bắt đầu, PostgreSQL dịch sang thời điểm hợp lệ theo khoảng chênh DST. Với giờ lặp lại khi DST kết thúc, dùng lần xuất hiện sau. Khóa duy nhất theo người, kênh, loại và ngày địa phương ngăn phát lại trong ngày.

## Scheduler và email

Worker là `POST /api/jobs/study-reminders`, dùng header `Authorization: Bearer <STUDY_SCHEDULER_SECRET>`. Cấu hình một scheduler gọi mỗi 5 phút với secret ít nhất 32 ký tự. App cần `SUPABASE_URL`, khóa publishable và `SUPABASE_SERVICE_ROLE_KEY` trên server. Route trả số sự kiện đã tạo và trạng thái email. Scheduler chưa được cài vào hạ tầng trong thay đổi này.

Email mặc định tắt. Chỉ bật ở production với URL Supabase HTTPS và các biến:

- `STUDY_EMAIL_ENV=production`
- `STUDY_EMAIL_PROVIDER=resend`
- `REMINDER_RESEND_API_KEY` chứa khóa của Resend
- `STUDY_EMAIL_FROM` chứa địa chỉ gửi đã xác minh

Local/test để trống các biến email. Thông báo trong ứng dụng vẫn hoạt động khi scheduler gọi, nhưng email không được dispatch và giao diện ghi rõ thiếu cấu hình. Worker dùng adapter riêng cho provider, xử lý tối đa năm email mỗi lần gọi. Một worker giữ lease mỗi sự kiện. Server kiểm tra lại opt-out, nhiệm vụ và email đã xác minh trước khi cấp quyền gửi. Thay đổi tùy chọn hủy các email chưa được cấp quyền gửi. Nếu provider đã nhận yêu cầu trước opt-out, hệ thống vẫn ghi nhận kết quả của yêu cầu đang chạy.

Retry tạm thời tối đa bốn lần thử trong cửa sổ hai giờ, với khoảng chờ 1, 2 và 4 phút. Mọi lần thử dùng một idempotency key theo event. Chỉ ghi `sent` khi provider xác nhận. Event hết cửa sổ, lỗi vĩnh viễn hoặc không được dispatch có trạng thái và mã lỗi tương ứng. Provider test sử dụng transport mô phỏng và không gửi email thật.
