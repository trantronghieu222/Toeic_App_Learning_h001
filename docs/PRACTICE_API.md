# Luyện TOEIC Listening & Reading Parts 1–7

Mở `/practice` để chọn Part, chủ đề, độ khó (1–5) và số câu (1–30). Chủ đề khớp tên đã biên tập, không phân biệt hoa thường. Nếu ngân hàng có ít hơn số câu yêu cầu, phiên dùng số câu phù hợp và hiển thị số lượng thực tế. Học viên có thể tiếp tục phiên gần đây hoặc mở câu sai đã lưu tại `/practice/review`.

## API học viên

API dùng cookie phiên đã xác minh và trả `Cache-Control: private, no-store`. Khi gửi JSON, dùng origin của ứng dụng.

| Endpoint | Hành vi |
| --- | --- |
| `POST /api/practice` | Nhận `{part, topic?, difficulty?, count, requestId}` và trả ID phiên. Gửi lại cùng request ID và bộ lọc trả cùng phiên. |
| `GET /api/practice/<id>` | Trả các câu đã ghim theo phiên bản, lựa chọn và kết quả riêng của học viên. Câu chưa trả lời có `solution: null`. Lời thoại và chữ của lựa chọn Part 1–2 chỉ hiện sau khi nộp. |
| `POST /api/practice/<id>/answers` | Nhận `{position, choice}`. Server lưu lần trả lời hợp lệ đầu tiên trước khi trả đúng/sai, đáp án và giải thích. Gửi lại trả kết quả đã lưu. |
| `POST /api/practice/<id>/review` | Nhận `{position, word?}`. Sau khi trả lời, bỏ `word` để lưu câu sai, hoặc truyền UUID phiên bản từ đã gắn vào câu để lưu vào sổ từ. Hai thao tác đều chống trùng. |
| `GET /api/practice/<id>/media/<position>/<audio\|image>` | Kiểm tra phiên và vị trí rồi chuyển hướng đến URL Storage ký trong 120 giây. Preview dùng ID phiên bản câu, vị trí 0 và `?preview=1`, với phạm vi biên tập. |

Chế độ luyện hiện tại phản hồi ngay sau từng câu. Phiên ghim các phiên bản đã xuất bản. Bản mới chỉ được dùng cho phiên mới. Khi quyền hoặc tệp của một phiên bản cũ bị thu hồi, giao diện báo câu không khả dụng và giữ response đã ghi.

## Ngân hàng câu hỏi

`/practice/editorial` dành cho editor/reviewer có phạm vi `question`. Editor tạo hoặc sửa bản nháp và gửi duyệt. Reviewer độc lập được xem preview, trả bài kèm lý do hoặc duyệt xuất bản. Tạo phiên bản mới để sửa câu đã xuất bản.

Câu phải có loại, đề bài, chủ đề, kỹ năng, giải thích, nguồn, giấy phép toàn văn, ghi công và đúng một đáp án. Part 2 có ba lựa chọn, các Part còn lại có bốn. Part 1–4 cần audio, Part 1 cần ảnh có văn bản thay thế, Part 6–7 cần đoạn văn trực tiếp hoặc phiên bản passage hợp lệ. Audio và ảnh phải tồn tại trong bucket riêng tư và còn quyền sử dụng. Media và từ gợi ý được liên kết bằng UUID của tài nguyên có sẵn. Nội dung không được gắn nhãn ETS chính thức khi chưa có xác nhận quyền hoặc nguồn.

Kiểm thử dùng tài nguyên và câu hỏi tự biên soạn trong fixture, không thêm bộ đề có bản quyền vào dữ liệu production.
