# Thư viện đọc TOEIC Flow

`/reading` lọc truyện và tin theo trình độ, chủ đề, số phút và trạng thái. Bộ lọc **Mới trong 7 ngày** dùng ngày đăng tại nguồn đối với tin, ngày xuất bản trên hệ thống đối với truyện, và loại bài demo hoặc đã hết quyền. Phiên bản xuất bản mới nhất hiện trong thư viện. Tiến độ và kết quả của phiên bản cũ vẫn thuộc phiên bản đó.

## Quyền nội dung

- `full` hiển thị toàn văn khi nguồn và quyền cho phép.
- `excerpt` hiển thị trích đoạn được cấp phép. Biểu mẫu và RPC giới hạn trích đoạn ở 1.200 ký tự, đồng thời giữ thông tin giấy phép và ghi công. Người biên tập phải nhập đúng phạm vi được cấp.
- `link_only` lưu thông tin nguồn, ngày đăng/cập nhật và liên kết gốc. Chế độ này không lưu thân bài hoặc câu hỏi trong bản đọc.
- Khi giấy phép hết hạn, thư viện giữ thông tin nguồn và ngày đăng. Reader, RPC và view đọc khóa thân bài. Câu đã lưu vào sổ từ cũng ngừng hiển thị.
- Tin cần nhà xuất bản, tác giả, URL HTTP(S), ngày đăng, ngày cập nhật, loại quyền và ghi công. Nếu bài chưa cập nhật, dùng cùng ngày đăng. Giao diện chặn URL ngoài HTTP(S), URL có thông tin đăng nhập và ký tự điều khiển.
- Phần thân bài, ví dụ và câu hỏi được hiển thị dưới dạng văn bản React. HTML nhập vào được thoát ký tự. Các từ đánh dấu dùng liên kết neo có thể mở bằng bàn phím.

## Biên tập

Mở `/reading/editorial` với role `editor` hoặc `reviewer` đã được cấp phạm vi `story` hoặc `news`. Editor lưu bản nháp rồi gửi duyệt. Reviewer độc lập phê duyệt hoặc trả bản nháp kèm lý do. Reviewer đã phê duyệt mới có thể xuất bản. Mỗi bước ghi sự kiện audit. Bản xuất bản giữ cố định nội dung, người duyệt và phiên bản.

Tách các đoạn bằng một dòng trống. Trường từ đánh dấu nhận JSON như `[{"word":"<UUID phiên bản từ>","section":1,"sentence":"An appointment is near.","term":"appointment"}]`. Câu và cụm từ cần khớp văn bản đoạn. Trường câu hỏi dùng phiên bản có sẵn trong ngân hàng: `[{"id":"<UUID câu hỏi đã xuất bản>","skill":"main_idea"}]`. Dùng `detail` cho câu hỏi chi tiết. Bản này liên kết câu hỏi đã xuất bản, còn giao diện soạn ngân hàng câu hỏi thuộc phần luyện tập.

| RPC | Mục đích |
| --- | --- |
| `reading_library` / `reading_payload` | Đọc metadata theo bộ lọc hoặc ID phiên bản, rồi đọc đoạn, từ và câu hỏi đã được cấp quyền. |
| `record_reading` | Lưu vị trí xa nhất. Hoàn tất cần chọn đoạn cuối. Cập nhật chậm hoặc lặp không làm tụt tiến độ. |
| `answer_reading` | Kiểm tra câu hỏi và lựa chọn đúng phiên bản, lưu lần nộp đầu tiên và trả kết quả. Đáp án và giải thích không xuất hiện trước lần nộp. |
| `save_reading_mark` / `my_reading_word_sources` | Lưu từ qua sổ từ vựng, gắn ID bài và câu chứa từ, đọc lại trích dẫn được phép cho các mục của chủ sở hữu. |
| `reading_editorial` / `reading_edit` / `reading_transition` | Danh sách biên tập theo phạm vi, tạo hoặc sửa bản nháp và quản lý duyệt. |

## Dữ liệu demo

Seed chạy thủ công trên local/test tạo bản nháp **[DEMO] The Office Key** và từ **[DEMO] appointment**. Đây là nội dung tự biên soạn của TOEIC Flow Demo, ghi công trong nguồn và giấy phép `demo-original`. Seed không lấy tin hoặc văn bản từ bên thứ ba, và không tự xuất bản dữ liệu demo.
