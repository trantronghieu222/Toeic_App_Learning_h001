# Khóa học TOEIC

Danh mục `/courses` phân trang 24 mục, lọc theo trình độ và điểm mục tiêu. Danh mục hiển thị phiên bản xuất bản mới nhất còn khả dụng của mỗi khóa. **Khóa học của tôi** tìm theo lượt ghi danh, kể cả khóa đã lưu trữ. Mỗi lượt ghi danh ghim một phiên bản khóa và các ID module, bài, hoạt động thuộc bản đó.

## Học và tiếp tục

- Đề cương của khóa đã xuất bản hiển thị trước ghi danh. Nội dung bài và tệp riêng tư cần ghi danh đúng phiên bản.
- Thứ tự module, bài và hoạt động theo thứ tự trong bản đã xuất bản. Nút **Tiếp tục học** chọn bài chưa hoàn thành có hoạt động gần nhất, hoặc bài chưa hoàn thành đầu tiên theo thứ tự. Học viên cũng có thể mở bài khác trong đề cương.
- Bài hoàn thành khi tất cả hoạt động bắt buộc hoàn thành. Nếu không có hoạt động bắt buộc, dùng toàn bộ hoạt động. Bài chỉ có nội dung giới thiệu dùng thao tác xác nhận đã đọc.
- Đoạn văn dùng xác nhận thủ công. Audio/video bật xác nhận sau sự kiện phát hết trên trình phát, còn server kiểm tra tệp riêng tư vẫn tồn tại và có quyền dùng. Bài đọc liên kết cần có trạng thái đã đọc xong, hoạt động từ vựng cần có từ trong sổ, và quiz cần trả lời đúng. Quiz bài học cho phép thử lại.
- Lưu trữ ẩn khóa khỏi danh mục và chặn ghi danh mới. Lượt ghi danh cũ vẫn giữ lịch sử và tiếp tục học trên bản đã ghim khi phiên bản còn quyền dùng. Thu hồi phiên bản hoặc hết quyền dùng vẫn chặn nội dung.

## Quản trị

`/courses/editorial` có biểu mẫu thêm, sửa, xóa khỏi bản nháp và sắp xếp module, lesson, activity. Editor cần phạm vi `course`; reviewer có cùng phạm vi, phải khác tác giả và có thể trả bài kèm lý do hoặc duyệt và xuất bản. Admin có thể lưu trữ khóa kèm lý do. Preview dùng giao diện bài học thật với thao tác ghi tiến độ bị vô hiệu hóa. Xuất bản kiểm tra metadata, bài trống, media có thật trong bucket riêng tư và quyền dùng của tài liệu tham chiếu.

Hoạt động media cần UUID trong `toeic.media_assets` và object đã tải vào bucket riêng tư. Hoạt động nội dung nhận UUID bản đã xuất bản của bài đọc, từ hoặc câu hỏi. Biểu mẫu liên kết các tài nguyên có sẵn. Audit lưu người thao tác, trạng thái và snapshot thay đổi, còn chỉnh sửa khóa đã xuất bản bắt đầu bằng phiên bản mới.

| API | Hành vi |
| --- | --- |
| `course_catalog`, `course_outline`, `course_lesson` | Đọc danh mục, đề cương và bài theo quyền. |
| `enroll_course` | Ghi danh theo phiên bản. Gọi lặp giữ một bản ghi. |
| `record_course_lesson` | Bắt đầu hoặc hoàn thành hoạt động, kiểm tra điều kiện rồi tính lại tiến độ trong cùng giao dịch. |
| `GET /api/courses/<version>/media/<activity>` | Kiểm tra đăng nhập và ghi danh hoặc quyền preview. Trả 307 tới URL ký trong 120 giây nếu tệp khả dụng, hoặc 404 khi thiếu tệp/quyền nội dung. |
| `course_editorial`, `course_draft`, `course_checks` | Danh sách phân trang, snapshot bản nháp và lỗi cần xử lý. |
| `save_course_draft`, `course_transition`, `archive_content` | Cập nhật bản nháp, duyệt độc lập hoặc lưu trữ kèm audit. |

## Demo local

Chạy `supabase/seeds/demo.sql` trên local/test để tạo bản nháp **[DEMO] TOEIC Office English**. Nội dung tiếng Anh do TOEIC Flow tự biên soạn. Demo có hai bài, gồm một hoạt động đọc bắt buộc và một bài xác nhận đã đọc. Seed không tạo tài khoản hoặc tệp media.

Sau khi tạo hai tài khoản local đã xác minh và cấp role/phạm vi `course` tương ứng, gán bản nháp demo cho UUID editor trong SQL local. Sau đó đăng nhập editor để gửi duyệt, đăng nhập reviewer để xuất bản, rồi đăng nhập learner để ghi danh và tiếp tục học.

```sql
update toeic.content_versions
set author_id = '<editor UUID>'
where id = 'ee000000-0000-4000-8000-000000000042'
  and status = 'draft' and author_id is null;
```
