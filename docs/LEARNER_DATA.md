# Dữ liệu giao diện học viên

Các trang yêu cầu phiên đã xác minh và dùng Supabase client theo phiên ở server. Các truy vấn đọc đi qua view có RLS. Hồ sơ dùng cùng RPC với luồng Auth hiện có. UI hiện giới hạn 20 thông báo/lượt làm, 30 khóa hoặc nhiệm vụ.

| Trang | Nguồn hiện có | Hợp đồng cần bổ sung |
| --- | --- | --- |
| Tổng quan | `my_account`, `vocabulary_stats`, `study_plans`/`study_tasks`, truyện và tin trong `reading_library` | Mục tiêu từ mới hằng ngày cần cấu hình riêng. Số từ đến hạn và số đã ôn trong ngày lấy từ API từ vựng. Gợi ý truyện và tin dẫn tới reader theo phiên bản. |
| Hồ sơ | `my_account` và `save_my_profile` | Đọc hồ sơ sau khi xác thực. RPC lưu trả lỗi hoặc xác nhận từ database. |
| Thông báo | `notification_events` và `notification_preferences` | Prompt 13 cần trả tiêu đề, nội dung và đường dẫn đích của thông báo. Thao tác đánh dấu đã đọc cần kiểm tra quyền sở hữu và hỗ trợ gọi lặp. |
| Kế hoạch học | View kế hoạch hiện hành và nhiệm vụ | Prompt 13 cần thao tác tạo kế hoạch và cập nhật trạng thái nhiệm vụ theo quyền chủ sở hữu. |
| Khóa học và bài học | `course_catalog`, `course_outline` và `course_lesson` | Đã có ghi danh, tiến độ hoạt động và tiếp tục học theo phiên bản qua các RPC khóa học. |
| Kết quả | `my_attempts` và `attempt_results` | Prompt 10–12 cần các luồng luyện tập, thi và chấm điểm để sinh dữ liệu. Chi tiết kết quả theo câu cần kiểm tra quyền chủ sở hữu và chỉ trả lời giải khi được phép. |

Khi hợp đồng chưa có, giao diện hiển thị dữ liệu đọc sẵn có hoặc trạng thái tương ứng. Kết quả thi hiển thị điểm ước tính chỉ khi database có giá trị.

Xem [API từ vựng](VOCABULARY_API.md) để tích hợp dữ liệu học và ôn từ vào các trang học viên.

Xem [API đọc tiếng Anh](READING_API.md) để tích hợp reader và quy trình biên tập.

Xem [API khóa học](COURSES_API.md) để tích hợp ghi danh, tiến độ và preview.
