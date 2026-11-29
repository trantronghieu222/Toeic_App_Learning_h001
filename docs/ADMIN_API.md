# Quản trị TOEIC Flow

Áp dụng migration `20261128001400_admin.sql` trước khi dùng bản web mới. Các chức năng báo cáo và quản trị nhận JWT của người đăng nhập. Web kiểm tra phiên và vai trò, RPC kiểm tra lại quyền admin đang hoạt động. Bảng nghiệp vụ thuộc schema riêng có RLS. API xuất báo cáo trả CSV UTF-8 có BOM, yêu cầu quyền admin và đặt `Cache-Control: private, no-store`.

| Vai trò | Phạm vi |
| --- | --- |
| Learner | Đọc nội dung trưng bày, gửi báo lỗi cho phiên bản đã xuất bản mà mình có quyền xem |
| Editor | Soạn, cập nhật, xem trước và gửi duyệt bản nháp của mình trong loại nội dung được cấp |
| Reviewer | Duyệt độc lập các phiên bản thuộc phạm vi được cấp. Cần lý do khi duyệt, trả lại hoặc xuất bản |
| Admin | Dashboard, CSV, tài khoản, phân quyền, danh mục, báo lỗi, nguồn, media và audit. Quyền biên tập và duyệt tiếp tục áp dụng theo vai trò và phạm vi như trên |

## Phạm vi thống kê

- `admin_metrics(days, bucket, kind_filter)` chấp nhận 7/30/90 ngày đầy đủ theo giờ Việt Nam, kết thúc trước 00:00 ngày hiện tại. Tuần bắt đầu thứ Hai. Bộ lọc nội dung áp dụng cho hoạt động, tổng tài khoản và đăng ký mới vẫn là số toàn hệ thống.
- Active learner là tài khoản có ít nhất một hoạt động ghi nhận trong kỳ. Phân bổ đếm bài học hoặc bài đọc đã hoàn thành, sự kiện ôn từ, lượt bắt đầu luyện/thi, và nhiệm vụ đã hoàn thành. Từ mới là lần ôn đầu của mỗi tài khoản với từ gốc, các lần sau tính là lượt ôn lại.
- Thời lượng là tổng phút được giao của nhiệm vụ hoàn thành. Đo thời gian học thực tế cần telemetry riêng.
- Completion theo khóa là tỷ lệ ghi danh trong kỳ đã hoàn thành các bài trước mốc chốt. Completion theo Part giới hạn ở phiên luyện chọn Part rõ ràng và trả lời đủ câu trước mốc chốt.
- Chỉ số học tập bỏ hoạt động của nội dung demo. Danh mục biên tập hiển thị nhãn Minh họa cho các phiên bản demo.
- Báo cáo trả nhóm có 0 hoặc tối thiểu 5 tài khoản đóng góp. Khi có nhóm nhỏ trong một bảng tổng hợp, cả nhóm dữ liệu liên quan được ẩn để hạn chế suy ngược qua tổng. Các chỉ số có mẫu số và nhóm bổ sung cũng được kiểm tra. CSV sử dụng cùng kết quả, không có hồ sơ, email hay hoạt động cá nhân.
- `admin_operations(kind_filter)` trả số tồn đọng tại thời điểm tải. Tin cần rà soát nếu thiếu ngày cập nhật/kiểm tra nguồn, quá 90 ngày từ lần kiểm tra hoặc giấy phép hết hạn trong vòng 30 ngày. Hàng đợi media kiểm tra cấu hình bucket, đối tượng trong Storage và hạn dùng. Những chỉ số này phản ánh trạng thái vận hành, độc lập với kỳ thống kê học tập.

## Quản trị nội dung

`/admin/content` dẫn đến trình biên tập theo từng loại, từ duyệt đến xem trước hoặc lưu trữ. Lưu trữ dùng soft archive theo nội dung gốc. Nguồn/giấy phép mới được tạo thành phiên bản riêng, giữ nguyên liên kết lịch sử và chỉ cho gắn giấy phép mới vào bản nháp tương thích. Media có danh mục metadata và kiểm tra trạng thái; upload, preview và thay thế phiên bản trong web hiện áp dụng cho audio Listening. Nhật ký lưu lý do, trạng thái trước/sau và fingerprint các thay đổi nội dung nháp để tránh đưa đáp án hoặc nội dung dài vào nhật ký quản trị.

## Luồng kiểm thử

- PGlite chạy toàn bộ migrations rồi kiểm quyền trực tiếp theo role, nhóm dưới và đạt ngưỡng, biên ngày Việt Nam, nguồn phiên bản, báo lỗi, khóa tài khoản và audit.
- Kiểm thử HTTP dùng build production và Auth/PostgREST test double. Kiểm tra dashboard có trạng thái ẩn dữ liệu, CSV bị từ chối khi thiếu quyền, không chứa dữ liệu cá nhân và vô hiệu hoá công thức từ tiêu đề nội dung.
