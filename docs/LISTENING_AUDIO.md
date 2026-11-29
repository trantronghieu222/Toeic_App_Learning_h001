# Audio Listening

## Storage và phiên bản

Migration `20261128001100_listening_audio.sql` tạo bucket riêng tư `toeic-listening`, đặt giới hạn 20 MiB và chặn chuyển bucket sang public. Các route chỉ dùng service-role key trên server sau khi xác thực và kiểm tra phạm vi. Bucket nhận MP3 và WAV PCM. Server đọc định dạng từ bytes, tính SHA-256 và thời lượng, giới hạn 45 phút, rồi ghi nguồn, giấy phép và ghi công.

Admin quản lý tại `/admin/listening`. Mỗi lần tải lên tạo một UUID và object mới với `upsert: false`. Chọn phiên bản trước nếu tải bản thay thế. Tệp cũ giữ nguyên và vẫn được tham chiếu bởi câu hỏi, đề hoặc lượt thi đã ghim. Để dùng tệp thay thế, gắn UUID mới vào bản nháp câu hỏi rồi duyệt xuất bản một phiên bản mới. Khi upload bị gián đoạn ở bước metadata, kiểm tra danh sách rồi mới thử lại. Object có trạng thái ghi mơ hồ được giữ để tránh xóa một phiên bản có thể đã ghi thành công.

## Phát và chính sách

- **Luyện tập và preview:** người dùng bấm tải rồi phát. Trình phát hỗ trợ play/pause, tua và tải lại để lấy URL ký mới khi URL hết hạn hoặc kết nối gián đoạn. Khi chính sách cho phép tua, trình phát giữ vị trí nghe để khôi phục sau lỗi. URL ký có hạn 120 giây.
- **Lượt thi cho phát lại:** dùng `allow_replay`, `allow_seek` và `allow_pause` từ phiên bản đề đã ghim. GET của clip có kiểm tra chủ sở hữu lượt thi, trạng thái, hạn, vị trí Listening, quyền dùng và sự tồn tại của object.
- **Lượt thi phát một lần:** không có nút tạm dừng, tua hoặc phát lại. Tải audio bằng POST, sau khi mở được tệp từ Storage thì server cấp quyền tải một lần theo cặp lượt thi và tài nguyên audio. Các câu dùng chung clip dùng chung một lượt. URL ký chỉ dùng giữa server và Storage. Browser tải clip vào bộ nhớ trước khi phát để ổn định hơn trên mobile. Nếu mạng mất sau khi server đã cấp lượt, hệ thống giữ lượt đã dùng. Cơ chế giới hạn phát trong ứng dụng và cấp tệp qua server, không ngăn việc ghi âm trên thiết bị.
- **Đáp án Listening:** lưu độc lập với audio. Nếu mất mạng, lựa chọn chưa lưu được giữ trong `sessionStorage` của thẻ trình duyệt để thử lại. Database kiểm tra phiên bản response và hạn trả lời. Việc tải lại audio không gỡ biểu mẫu trả lời.

`/exams` mở mini test và mock test. Các lượt thi tạo mới dùng timer, cửa sổ Listening/Reading và API autosave trong [luồng thi mô phỏng](EXAMS_API.md). Các lượt Listening hiện có tiếp tục dùng giao diện tương thích.

## API và log

`POST /api/admin/listening` nhận multipart có `audio`, `publisher`, `rights`, `credit` và tùy chọn `previous`. `GET /api/admin/listening/<asset>` cấp URL preview cho admin. Phiên nghe của lượt thi dùng `GET /api/exams/<attempt>/listening/<position>` khi được phát lại, hoặc POST cùng đường dẫn cho chế độ phát một lần. `POST /api/exams/<attempt>/listening` nhận `position`, `choice`, `revision` để lưu lựa chọn.

`POST /api/audio-events` chỉ ghi nhóm nguồn và mã lỗi thuộc danh sách cố định. Log ứng dụng không ghi URL, token, định danh tài khoản, nội dung đáp án hay tên tệp.
