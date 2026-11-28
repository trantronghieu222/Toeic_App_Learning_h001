# API từ vựng

Các trang `/vocabulary`, `/vocabulary/[id]`, `/vocabulary/notebook` và `/vocabulary/review` yêu cầu phiên người dùng đã xác minh. Các RPC dưới đây chạy bằng phiên Supabase của tài khoản đang đăng nhập. Các RPC sửa sổ từ tự lấy chủ sở hữu từ `auth.uid()`.

| RPC | Đầu vào | Kết quả |
| --- | --- | --- |
| `vocabulary_catalog` | `term` (tối đa 100 ký tự), `topic_filter` (tên chủ đề, không phân biệt hoa thường), `level_filter` (A1–C2), `part_filter` (1–7), `page_offset`, tùy chọn `word_id` hoặc cặp `source_type` và `source_id` | Tối đa 25 dòng theo thứ tự từ và ID. Khi không chỉ định từ hoặc nguồn, trả bản xuất bản mới nhất còn khả dụng của mỗi mục. UI dùng 24 dòng và lấy dòng thứ 25 để xác định trang sau. |
| `save_vocabulary` | `target` (phiên bản từ), tùy chọn `source_type` và `source_id` | ID mục ôn. Lặp lại thao tác cho cùng từ giữ nguyên mục, ghi chú, lịch và lịch sử. Bỏ lưu rồi lưu lại sẽ kích hoạt lại mục. Lưu phiên bản mới hơn cập nhật nội dung của mục, còn các lượt đánh giá vẫn ghim phiên bản đã ôn. |
| `update_vocabulary_item` | `target` (ID mục), `new_note` (tối đa 1.000 ký tự) hoặc `remove_item=true` | Cập nhật ghi chú hoặc bỏ lưu mềm. |
| `vocabulary_notebook` | `mode` là `all`, `due`, `overdue` hoặc `forgotten`, cùng `page_offset` | Các mục của chủ sở hữu theo hạn ôn, kèm đánh giá gần nhất. Bộ chưa nhớ gồm mức 0–1 của lần ôn gần nhất. |
| `rate_vocabulary` | `target` (ID mục), `word_version`, `grade` (0–3), `request_id` và `session_id` (UUID) | `rating`, `due_at`, `schedule_version`. Gọi lại cùng yêu cầu trả kết quả đã lưu. Một mục chỉ được đánh giá một lần trong mỗi phiên. Hàng dữ liệu được khóa trong giao dịch để kiểm tra hạn và cập nhật lịch cùng sự kiện. |
| `vocabulary_stats` | Phiên hiện tại | `saved`, `due`, `reviewed_today` (số từ phân biệt đã ôn kể từ nửa đêm địa phương) và `remembered` (mức 2–3 ở lượt gần nhất trong sổ đang dùng). |

Mã SQL `42501` báo không có quyền, `P0002` báo mục hoặc nguồn không khả dụng, `22023` báo dữ liệu đánh giá không hợp lệ và `23505` báo thẻ chưa đến hạn, phiên bản thẻ đã đổi hoặc yêu cầu đánh giá mâu thuẫn.

## Nguồn và âm thanh

Gắn từ vào bài học qua `toeic.lesson_words` với ID bài học, vào câu hỏi qua `toeic.question_words` với ID phiên bản câu hỏi, hoặc vào bài đọc qua `toeic.reading_words` với ID phiên bản bài đọc. Tạo các liên kết này trước khi xuất bản. Trang bài học đã dùng các liên kết để mở chi tiết từ kèm ngữ cảnh. Màn câu hỏi và màn đọc có thể dùng lại đường dẫn `/vocabulary/<word-version>?source=<lesson|question|reading>&from=<source-id>`. RPC xác minh nguồn đã xuất bản, đang khả dụng và thực sự chứa từ trước khi lưu xuất xứ vào `toeic.vocabulary_sources`.

Gắn nguồn cho từ qua `vocabulary_entries.license_id`, với quyền sử dụng toàn văn và thông tin ghi công. Ví dụ và bản dịch nằm trong `vocabulary_examples`. Để phát âm, gắn tệp riêng tư qua `version_media` với `usage='pronunciation'`, MIME audio và giấy phép phù hợp. `GET /api/vocabulary/<word-version>/audio` kiểm tra phiên và quyền nội dung, rồi trả 307 tới URL Storage ký trong 120 giây. Route cần `SUPABASE_SERVICE_ROLE_KEY` trên server. 404 nghĩa là không có audio hợp lệ, 502 là lỗi kết nối hoặc ký URL, và 503 là thiếu cấu hình server. Trình phát hiển thị IPA và thông báo khi tệp không phát được.

## Lịch và phiên ôn

Lịch v1 trong `toeic.vocabulary_schedule` dùng các khoảng 1, 24, 72 và 168 giờ theo mức Quên, Khó nhớ, Nhớ và Rất dễ. Server cộng số giờ thực vào thời điểm đánh giá. Mục đến hạn khi hạn nhỏ hơn hoặc bằng thời điểm hiện tại, và quá hạn nếu hạn nằm trước nửa đêm ngày hiện tại theo múi giờ hồ sơ. Khi đổi lịch, thêm một phiên bản mới đủ bốn mức qua migration. Các sự kiện trước đó giữ nguyên phiên bản lịch và thời điểm đến hạn đã tính.

Phiên trên giao diện có tối đa 20 thẻ đến hạn, cùng chiều Anh → Việt hoặc Việt → Anh cho cả phiên. Mỗi lượt đã xác nhận được lưu ngay và gắn ID phiên. Tổng kết xuất hiện sau thẻ cuối. Tải lại trang sẽ tạo phiên mới từ các mục còn đến hạn.
