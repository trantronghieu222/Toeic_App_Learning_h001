# Mini test và mock test TOEIC

`/exams` hiển thị đề đã xuất bản. Đề mini cấu hình danh sách câu, phần thi và thời lượng. Đề mock phải đủ 200 câu và Parts 1–7, với Listening 100 câu/45 phút và Reading 100 câu/75 phút. Các phiên bản đề có thể dùng bộ câu khác nhau. Lượt mới ghim ID phiên bản đề và từng phiên bản câu.

## Cấu hình

Biên tập ở `/exams/editorial` với phạm vi `test` hoặc `score_table`. Editor tạo mới hoặc sửa bản nháp. Reviewer độc lập duyệt và xuất bản. Muốn thay đổi đề hoặc bảng đã xuất bản, tạo phiên bản mới. Admin có thể ẩn lượt thi theo UUID và lý do. Ẩn lượt thi hoặc lưu trữ đề sẽ khóa route làm bài và kết quả của học viên. Dữ liệu giữ lại cho audit.

Cấu hình đề dùng `mode` (`mini` hoặc `mock`), `sections` (mỗi phần có `section`, `duration_seconds` và tùy chọn `allow_replay`, `allow_seek`, `allow_pause`), và `items` theo thứ tự (mỗi dòng gồm `section` và UUID phiên bản `question`). `score` là UUID phiên bản bảng quy đổi đã xuất bản hoặc `null`. `explain` bật lời giải sau khi kết thúc. `resumeGrace` mặc định là `null` để cho tiếp tục đến deadline, hoặc số giây không hoạt động (30–7200) trước khi lượt thi tự hết hạn.

Bảng quy đổi ghi `effective` (ngày UTC), `publisher`, `source` hoặc URL, `license`, `attribution` và hai mảng `listening`, `reading`, với phần tử thứ 0 là điểm quy đổi cho 0 câu đúng. Bảng phải có đủ tất cả các mức thô và khớp số câu từng phần của đề đã gắn. Hệ thống dùng đúng ID được gắn và kiểm tra thời điểm hiệu lực theo ngày UTC lúc bắt đầu. Nếu bảng thiếu, chưa hiệu lực hoặc không còn hợp lệ lúc chấm, kết quả chỉ có điểm thô. Mọi điểm hiển thị là kết quả luyện tập.

## Lưu, tiếp tục và nộp

| API | Hành vi |
| --- | --- |
| `POST /api/exams` | `{form, requestId}`. Request ID lặp theo cùng người và đề trả cùng attempt. |
| `GET /api/exams/<id>` | Tải trạng thái server và các đáp án đã xác nhận. Câu của phần chưa mở và lời giải được giữ ngoài payload. |
| `POST /api/exams/<id>/answer` | `{position, choice, sequence}`, với `choice:null` để bỏ chọn. Server chỉ chấp nhận sequence mới hơn, hoặc trả lại xác nhận cho yêu cầu trùng. |
| `POST /api/exams/<id>` | `{operation: 'resume'\|'submit'\|'expire'}`. Resume cập nhật hoạt động. Submit và expire chấm dưới cùng khóa attempt và trả kết quả đã lưu khi gọi lặp. |
| `GET /api/exams/<id>/image/<position>` | Cấp ảnh ký khi đúng người, đúng phần và nội dung còn quyền. Chính sách audio dùng luồng Listening hiện có. |

Listening bắt đầu trước nếu đề có cả hai phần. Reading mở khi hết cửa sổ Listening. Timer lấy mốc server và đồng hồ đơn điệu của trình duyệt. Database kiểm tra deadline và cửa sổ từng phần ở mỗi write. Khi nộp hoặc hết giờ, hệ thống chỉ chấm lựa chọn server đã lưu. Trình duyệt giữ lựa chọn chờ xác nhận trong thẻ hiện tại, thử lại khi kết nối và cảnh báo trước khi rời bài.

Lượt hết giờ được chốt ở lần truy cập hoặc ghi tiếp theo. Có RPC dành riêng cho service role `expire_exam_attempts(batch)` để trình lập lịch chốt lượt bỏ mở. Chưa cấu hình lịch chạy tự động trong hạ tầng.

`npm run test:auth` chạy các kiểm thử database và HTTP. `node tests/exams-concurrency.mjs` chạy thêm hai kết nối PostgreSQL 17 thật trong container Docker dùng một lần để tái hiện autosave đến trễ và nộp đồng thời với hết giờ.
