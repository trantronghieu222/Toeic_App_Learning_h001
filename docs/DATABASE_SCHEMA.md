# Schema PostgreSQL của TOEIC Flow

Thiết kế dựa trên [kiến trúc MVP](ARCHITECTURE.md) và [đặc tả chức năng](TOEIC_FUNCTIONAL_SPEC.md). Hai mục FR-16 và các dòng thực thể đọc bị lặp trong đặc tả được ánh xạ vào cùng một module đọc. Mã FR bên dưới theo đặc tả chức năng chi tiết.

## Quan hệ chính

| Phạm vi | Quan hệ và ràng buộc |
|---|---|
| FR-01, 02, 14 | `auth.users → profiles → role_assignments`. Một profile có thể có nhiều vai trò. Quyền theo phạm vi và thủ tục cấp quyền thuộc bước Auth/RLS. `audit_logs` chỉ thêm bản ghi và cho phép JSONB chứa trường thay đổi phục vụ audit. |
| FR-03, 05 | `content_versions → course_versions → course_modules → lessons → lesson_activities`. Enrollment ghim bản khóa học. FK kép buộc bài trong `lesson_progress` thuộc chính bản mà học viên ghi danh. |
| FR-06, 08 | `question_versions → choices`, tùy chọn ghim `passage_versions`. Chỉ mục có điều kiện giới hạn một đáp án đúng. Xuất bản yêu cầu ít nhất hai lựa chọn và một đáp án đúng. |
| FR-04, 09–11 | `test_forms → test_sections → test_items → question_versions`. `attempts` ghim form và mode, còn `responses` phải khớp cả vị trí lẫn phiên bản câu hỏi và lựa chọn. `score_table_versions → score_bands` lưu quy đổi theo phần. `attempt_results` lưu một điểm chốt cho mỗi lượt. |
| FR-07 | `vocabulary_entries → vocabulary_examples`. `review_items` thuộc học viên và trỏ tới đúng một phiên bản từ hoặc câu hỏi. Unique constraints chống lưu trùng. `review_events` ghi lịch sử và khóa chống lặp. |
| FR-16 | `reading_contents → reading_sections / reading_questions / reading_words`. `reading_progress` ghim phiên bản và đoạn đã đọc. `reading_responses` chỉ chấp nhận lựa chọn từ câu đã gắn với bài. |
| FR-08, 15, 16 | `content_sources → content_licenses → media_assets` và `version_media`. Phiên bản bài đọc, đoạn văn, câu hỏi và bảng điểm có FK tới quyền dùng. `content_reports` trỏ tới một bản nội dung hoặc một asset và có hàng đợi theo trạng thái. |
| FR-12, 13 | `profiles → study_plans → study_tasks` và `notification_preferences → notification_events`. Mỗi học viên có tối đa một kế hoạch đang dùng. Khóa theo học viên, kênh và sự kiện chống lên lịch thông báo trùng. |

Dùng UUID cho thực thể, khóa ghép cho quan hệ theo vị trí hoặc quyền sở hữu, `timestamptz` cho thời điểm và `date` cho lịch học theo ngày. Nội dung, đáp án và tiến độ nằm trong bảng quan hệ riêng.

## Vòng đời và snapshot

- `content` là danh tính lâu dài theo loại và slug. `content_versions` có số revision duy nhất trong từng nội dung. Schema dùng chung header phiên bản, còn từng loại có bảng payload riêng với FK kiểm tra đúng loại.
- Revision bắt đầu ở `draft`, qua `in_review` rồi mới `published`. Xuất bản cần hai profile khác nhau cho tác giả và người duyệt. Trả bản về nháp được hỗ trợ. Kiểm tra người dùng có quyền duyệt thuộc lớp dịch vụ sau này.
- Sau xuất bản, trigger chặn sửa hoặc xóa header và các bảng con, kể cả thêm đáp án, đoạn đọc hoặc câu vào đề cũ. Các thao tác với payload khóa dòng phiên bản để phối hợp với thao tác xuất bản. Thay nội dung bằng revision mới. Gỡ revision bằng `withdrawn_at` một chiều và ẩn toàn bộ nội dung bằng `archived_at`. Các bản ghi lịch sử giữ nguyên FK.
- Nguồn, giấy phép và metadata media là bản ghi chỉ thêm. Cập nhật quyền hoặc thay file bằng bản ghi mới và khóa object mới. Dịch vụ phát media phải kiểm tra quyền hiện hành trước khi cấp URL. Tin cần URL, ngày đăng và ngày rà soát. `link_only` không có đoạn văn trong DB, còn độ dài trích đoạn cần biên tập viên kiểm tra.
- Đề full mock kiểm tra đủ 100 câu mỗi phần, đủ 7 Part và thời lượng 45/75 phút. Trả lời chỉ được ghi khi lượt còn mở và chưa qua hạn. Revision cũ không ghi đè revision mới. Chốt lượt và tạo kết quả trong một giao dịch ở lớp chấm điểm. Hiệu chuẩn thang điểm, công thức chấm, timeout job và regrade thuộc các bước nghiệp vụ sau.
- Phần luyện tập có thể tạo form snapshot dành riêng cho lượt ở lớp dịch vụ sau này. Contract phải kiểm tra quyền sử dụng, phân biệt form nội bộ với đề công khai và xử lý việc lưu lựa chọn khi có nhiều thiết bị.

## Quyền truy cập ở giai đoạn schema

Schema `toeic` nằm ngoài danh sách schema Data API trong cấu hình local. Migration thu hồi quyền `PUBLIC`, `anon` và `authenticated`. Auth user do Supabase quản lý. Bước Auth/RLS sẽ quy định đồng bộ profile, đưa các bảng hoặc view cần thiết ra API, cấp grants và kiểm thử policies theo thao tác. Answer keys và audit cần giữ riêng tư. Schema hiện chưa nối ứng dụng hoặc cấp quyền người học.

## Chạy trên Supabase local

Cần Supabase CLI, Docker và `psql`. Chạy từ thư mục gốc trong một local stack dành cho dự án.

```bash
supabase start
supabase db reset --local
psql 'postgresql://postgres:postgres@127.0.0.1:54322/postgres' -v ON_ERROR_STOP=1 -f supabase/seeds/demo.sql
```

`db reset --local` dựng lại database cục bộ và xóa dữ liệu cục bộ hiện có. CLI áp dụng migrations theo timestamp và theo dõi lịch sử. Mỗi migration dùng một transaction. Muốn thay đổi schema đã áp dụng, thêm migration mới. Seed bị tắt tự động trong `config.toml`. Lệnh `psql` ở trên nạp thủ công hai bản nháp có nhãn `[DEMO]`, một từ và một truyện ngắn. Có thể chạy lại seed trên cùng database mà không tạo bản ghi trùng.

Đã chạy toàn bộ SQL bằng PostgreSQL nhúng PGlite với mô phỏng tối thiểu bảng `auth.users` và hai role Supabase. Kiểm tra bao gồm chạy lặp seed, phụ thuộc khi xuất bản, chặn sửa/xóa snapshot và quyền truy cập schema. Việc khởi động Supabase CLI với Docker, tích hợp Auth/Storage và kiểm tra RLS đầy đủ thuộc môi trường tiếp theo.

## Tài khoản và quyền truy cập (FR-01, FR-02)

Migration `20261128000500_auth.sql` tạo hồ sơ và quyền learner trong cùng giao dịch tạo auth.users, đồng thời bổ sung tài khoản đã có. Trigger chỉ lấy tên hiển thị từ metadata. Các bảng profiles, role_assignments và audit_logs bật RLS mặc định từ chối và thuộc schema riêng. Danh sách role được đọc từ PostgreSQL mỗi lần kiểm tra quyền. Trường self_assessment lưu mô tả trình độ tùy chọn.

| Điểm truy cập | Điều kiện |
|---|---|
| GET /api/profile | Phiên đã xác minh, tài khoản hoạt động. Tham số id nếu có phải là chính chủ. |
| my_account, save_my_profile | RPC authenticated giới hạn bản ghi bằng auth.uid() và suspended_at. |
| POST /api/admin/roles | Admin đang hoạt động. Body JSON gồm target (UUID), role (editor/reviewer/admin), enabled (boolean), reason. |
| manage_account_role | Chỉ service_role gọi được. Handler truyền actor đã xác minh. RPC kiểm tra lại quyền admin, cấm tự đổi quyền, ghi audit cùng giao dịch khi có thay đổi. |

Admin đầu tiên cần được người vận hành được ủy quyền khởi tạo qua quy trình quản trị database. Hệ thống không tự cấp quyền này cho tài khoản đầu tiên. RLS cho các module học tập sẽ được bổ sung cùng các API tương ứng.

### Chạy local

Dùng Node.js 22 trở lên, Docker và Supabase CLI. Từ thư mục gốc:

```sh
npm ci
supabase start
supabase migration up --local
cp -n .env.example .env.local
```

Điền URL, publishable/anon key và service-role key của **local** từ `supabase status` vào các biến tương ứng. Các biến trong file mẫu chỉ được đọc trên server. Chạy `npm run dev`, mở http://localhost:3000/register. Dùng hộp thư local theo URL Mailpit trong `supabase status` để xác minh email, sau đó thử đăng nhập, lưu hồ sơ, đăng xuất, yêu cầu đặt lại mật khẩu và đăng nhập lại bằng mật khẩu mới. Cấu hình template email sử dụng SiteURL, TokenHash và bước xác nhận bằng POST. Cần giữ SiteURL trùng origin của ứng dụng.

Kiểm tra tự động bằng `npm run lint`, `npm run typecheck`, `npm run build`, sau đó `npm run test:auth`. Bộ kiểm thử dùng PostgreSQL nhúng và Next.js production server với Auth/PostgREST mô phỏng qua HTTP.

## RLS và phạm vi nội dung

Migration `20261128000600_rls.sql` bật RLS trên toàn bộ 42 bảng trong schema toeic. PostgREST dùng view `security_invoker` trong public và RPC có tham số giới hạn. Schema toeic không nằm trong danh sách schema REST. GRANT theo cột giới hạn trường được sửa; policy lọc bản ghi; RPC nghiệp vụ kiểm tra lại actor từ phiên. Route GET /api/attempts/[id] lọc cả ID và chủ sở hữu với JWT của người gọi. ID không tồn tại hoặc thuộc tài khoản khác cùng trả 404.

| Dữ liệu | Quyền hiện tại |
|---|---|
| Hồ sơ, role, audit | RPC chính chủ và RPC quản trị của FR-01/02. Bảng gốc đóng. |
| Tiến độ, lịch ôn, thông báo | Chỉ chủ sở hữu hoạt động đọc. Cho phép sửa tiến độ bài học, vị trí đọc, ghi chú/trạng thái lưu trữ mục ôn và tùy chọn thông báo. Khóa sở hữu, lịch gửi, sự kiện, kết quả và lịch sử do server quản lý. |
| Lượt thi, phản hồi, kết quả | Đọc theo chủ lượt thi. save_response khóa lượt thi, suy ra phiên bản câu hỏi và dùng trigger kiểm tra thời hạn, trạng thái và revision. Các trường điểm, thời điểm bắt đầu và trạng thái nộp đóng ghi trực tiếp. |
| Danh mục, khóa học, bài đọc, từ vựng | Phiên bản đã xuất bản, đã đến giờ, chưa thu hồi, nội dung chưa lưu trữ và quyền sử dụng còn hạn. Draft/review chỉ hiện khi role editor/reviewer và scope loại nội dung cùng khớp. |
| Biên tập | Admin dùng set_editorial_scope cấp/thu hồi phạm vi theo loại. save_word tạo/sửa từ vựng nháp của chính tác giả. transition_revision kiểm tra phạm vi, trạng thái và tác giả độc lập trước xuất bản. Admin dùng archive_content để lưu trữ; scope, xuất bản và lưu trữ đều có audit cùng giao dịch. |
| Ngân hàng đề, đáp án, bảng quy đổi, giấy phép, media, báo cáo nội dung | Bảng gốc đóng. Chưa cấp API đọc payload đề/đáp án, sửa bảng điểm hay vận hành hàng đợi báo cáo. Các loại nội dung ngoài từ vựng chưa có API sửa payload đã kiểm định. |
| Storage | Giả định project dành riêng cho TOEIC. Migration dừng nếu có bucket public hoặc thiếu RLS; restrictive policy chặn các thao tác của anon/authenticated dù có policy cho phép khác. Chờ quy tắc bucket, quyền sở hữu file và cấp URL có hạn trước khi mở đọc/ghi. Người vận hành cần duy trì bucket private. |

Các quyền chưa mở gồm tạo attempt, ghi điểm, khởi tạo tiến độ và review item. Các module tương ứng cần xác định quy tắc thời gian, enrollment và liên kết phiên bản rồi bổ sung RPC giao dịch. Phạm vi hiện tại là loại nội dung; nếu cần phân vùng theo tổ chức/khóa học phải bổ sung khóa phân vùng và test trước khi cấp scope.

Kiểm tra cục bộ bằng `supabase migration up --local` trên project local riêng, rồi `npm run build && npm run test:auth`. Bộ SQL test thực thi migrations và đổi role SQL trên PGlite; Storage dùng fixture hai bảng và policy permissive để kiểm tra restrictive policy. Bộ HTTP chạy Next production với Auth/PostgREST mô phỏng. Chưa kiểm chứng đường tải file hoặc signed URL qua Storage service thật.
