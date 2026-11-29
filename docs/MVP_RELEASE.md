# Phát hành MVP TOEIC Flow

## Môi trường

Dùng Next.js trên Node.js 24 LTS và một Supabase project cho mỗi môi trường hosted. Cấu hình dưới đây chạy được trên host hỗ trợ Node. Nền tảng hosting, tên miền, email sender và gói dịch vụ do chủ dự án chọn. Quy trình CI đóng gói build và không triển khai.

| Môi trường | App | Supabase | Dữ liệu và email |
| --- | --- | --- | --- |
| Local | `npm run dev`, origin `http://localhost:3000` | Supabase CLI và Docker | Fixture và demo tự biên soạn, hộp thư local |
| CI | Build production với API fixture cục bộ | PostgreSQL 17, Auth/Storage mô phỏng | Fixture, email nhắc học tắt |
| Staging | Node, origin HTTPS riêng | Project staging riêng | Dữ liệu tổng hợp, SMTP test với người nhận do chủ dự án kiểm soát |
| Production | Node, origin HTTPS chính thức | Project production riêng | Nội dung được duyệt, SMTP xác minh, email nhắc học theo opt-in |

### Biến môi trường

| Biến | Giá trị |
| --- | --- |
| `APP_ENV` | `local`, `staging` hoặc `production`. Mặc định `local`. Đặt tường minh ở host. |
| `APP_ORIGIN` | Origin chính xác của app, không có path. HTTPS bắt buộc cho readiness hosted. |
| `SUPABASE_URL` | API URL của project tương ứng, HTTPS trên host. |
| `SUPABASE_PUBLISHABLE_KEY` | Publishable key của project, dùng cho Auth và RPC theo phiên. |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret key hoặc legacy service role key của project, chỉ server. Dùng để ký media, tác vụ quản trị và scheduler. |
| `STUDY_SCHEDULER_SECRET` | Secret ngẫu nhiên tối thiểu 32 ký tự. Để trống nếu chưa bật scheduler. |
| `STUDY_EMAIL_ENV`, `STUDY_EMAIL_PROVIDER` | `production` và `resend` khi bật email nhắc học production. Để trống ở local/staging. |
| `REMINDER_RESEND_API_KEY`, `STUDY_EMAIL_FROM` | API key Resend và địa chỉ gửi đã xác minh. Để trống nếu tắt email nhắc học. |
| `PORT` | Cổng Node nếu nền tảng yêu cầu. Next mặc định 3000. |

Chỉ đưa các giá trị thật vào secret store của host hoặc `.env.local` cho local. Dùng [.env.example](../.env.example) làm mẫu. Hai biến `NEXT_PUBLIC_SUPABASE_*` cũ vẫn có fallback tương đương cho URL và publishable key. Không đặt service key dưới tiền tố `NEXT_PUBLIC_`.

## Local và seed

1. Cài Node, npm, Docker và Supabase CLI. Chạy `npm ci`, `supabase start` và `supabase db reset` từ repo. Điền keys local theo `supabase status`.
2. Chạy `npm run dev`. Dùng origin cùng giá trị `APP_ORIGIN`. Đăng ký tài khoản `.example.test` và nhận link xác minh ở hộp thư local.
3. Để nạp bản nháp demo, chạy `psql 'postgresql://postgres:postgres@127.0.0.1:54322/postgres' -v ON_ERROR_STOP=1 -f supabase/seeds/demo.sql` chỉ trên local. Seed tự động tắt. Theo quy trình editor và reviewer để xuất bản demo.
4. Dùng `curl -fsS http://localhost:3000/api/health/live` và `curl -fsS http://localhost:3000/api/health/ready` để kiểm tra app và DB.

### Vai trò demo local

Tạo bốn identity riêng bằng Auth. Chép UUID của chúng từ bảng Auth local. Dùng SQL editor **local** để gán `admin` cho tài khoản quản trị, `editor` và `reviewer` cho hai tài khoản khác nhau qua `toeic.role_assignments(profile_id, role)`. Sau đó admin cấp phạm vi trong giao diện hoặc dùng `toeic.editorial_scopes(profile_id, kind)`. Learner nhận role mặc định khi tạo Auth identity. Account đầu tiên ở hosted cần chủ dự án ghi nhận và bootstrap quản trị có kiểm soát. [Ma trận quyền và audit](ADMIN_API.md)

## Supabase staging và production

1. Chủ dự án tạo hai project độc lập và chọn region, retention và gói theo yêu cầu. Lưu project ref từng môi trường. Kiểm tra API chỉ expose schema cần dùng và không expose `toeic`.
2. Xác thực CLI trên máy vận hành. Chạy `supabase link --project-ref <project-ref>`, `supabase migration list` rồi `supabase db push --dry-run` với môi trường đích đã kiểm tra. Sau khi có bản sao lưu và duyệt thay đổi, chạy `supabase db push` từ đúng commit. Kiểm tra lại migration list và readiness.
3. Trong Auth URL Configuration, đặt Site URL bằng origin chính thức của môi trường và thêm redirect URL chính xác `https://<host>/auth/confirm` nếu quy trình nhà cung cấp dùng allowlist. Cài template [xác minh](../supabase/templates/confirmation.html) và [khôi phục](../supabase/templates/recovery.html). Chúng dùng `.SiteURL` và `.TokenHash`. Chạy đăng ký, xác minh, quên mật khẩu và đăng xuất trên staging. Không đưa token hoặc query callback vào log.
4. Kiểm tra migration tạo bucket riêng tư `toeic-listening`. Xác minh `public=false`, tệp MP3/WAV tối đa 20 MiB và policy Storage từ migrations. Bucket riêng bổ sung cũng cần policy và quyền media đúng. Kiểm tra learner không liệt kê hoặc đọc thẳng object, API chỉ ký sau kiểm quyền, URL hết hạn, và upload tạo version riêng. [Quyền Storage và vòng đời audio](LISTENING_AUDIO.md)
5. Cấu hình SMTP **Auth** trong Supabase bằng sender/domain đã xác minh, SPF/DKIM theo nhà cung cấp. Thử trên tài khoản nội bộ trước. Email **nhắc học** dùng Resend riêng, opt-in, scheduler gọi `POST /api/jobs/study-reminders` bằng bearer secret. Để scheduler và gửi thật tắt cho tới khi phê duyệt. [Hàng đợi và retry](STUDY_REMINDERS.md)

## Build, deploy và domain

1. Checkout SHA đã qua CI. Chạy `npm ci && npm run build` trên Node 24. `bash scripts/package-release.sh /tmp/toeic-mvp.tar.gz` đóng gói output Next và manifest dependencies. Dùng thư mục release sạch, chạy `npm ci --omit=dev` từ lockfile sau khi giải nén rồi `npm run start -- --hostname 0.0.0.0`. Gói không kèm node_modules, file env hoặc cache build.
2. Inject biến runtime. Đặt health check của host vào `/api/health/live` để quản lý tiến trình và `/api/health/ready` để chuyển traffic. Kiểm tra host hỗ trợ request upload theo giới hạn ứng dụng và proxy giữ Host, giao thức HTTPS. Với reverse proxy, đặt `APP_ORIGIN` thành origin browser sử dụng.
3. Thêm domain vào host đã chọn, cập nhật DNS theo bản ghi host yêu cầu và bật TLS. Cập nhật Site URL, redirect allowlist và `APP_ORIGIN` của đúng project khi domain ổn định.
4. Smoke staging bằng HTTPS thật. Kiểm tra auth, quyền admin, lưu từ, thi/nộp, ký media, email test và trạng thái 503 khi dependency lỗi. Sau khi chủ dự án duyệt, lặp quy trình cho production và ghi lại SHA, migration version, thời điểm chuyển traffic và kết quả.

## Health và telemetry

| Tín hiệu | Cách dùng |
| --- | --- |
| `GET /api/health/live` | 200 nếu tiến trình HTTP trả lời. Không truy cập Auth hay database. |
| `GET /api/health/ready` | 200 khi app có cấu hình cần thiết và PostgREST đọc được marker `mvp-17`. 503 khi thiếu cấu hình, chưa migrate, timeout 2,5 giây hoặc lỗi. JSON chỉ có trạng thái. |
| `api.request` | Đếm theo operation/status và đo độ trễ của các API đã gắn nhãn. 409 ở autosave gồm xung đột revision. |
| `db.rpc` / `storage.request` | Kết quả và thời lượng RPC tìm kiếm, tạo phiên, autosave, submit, readiness và ký media. |
| `media.playback` / `web.unhandled` | Lượt bắt đầu phát và lỗi theo nguồn, cùng lỗi framework ở dạng tín hiệu chung. Player báo mỗi mã một lần trong vòng đời của component. |

JSON logs đi stdout/stderr để host thu gom. Chỉ khai thác nhãn hữu hạn, status và thời lượng. App không ghi email, ID học viên/lượt thi, URL/headers, signed URL, token, nội dung bài hay đáp án trong các sự kiện này. Thiết lập lọc của access logs/collector riêng vì nền tảng có thể tự ghi path/query hoặc stack. Readiness không xác minh SMTP, quyền learner/admin, media playback hoặc scheduler. Cấu hình collector và alert cho 5xx, readiness 503, độ trễ p95, lỗi ký/phát media và lỗi autosave/submit sau khi có host.

## Backup, khôi phục và incident

- Trước release, ghi commit, migration version và thời điểm backup. Dùng backup/PITR của gói đã chọn hoặc bản dump được mã hóa trong nơi lưu hạn chế quyền. Lưu đối tượng Storage bằng quy trình riêng vì dump PostgreSQL chỉ có metadata. Tài liệu hóa RPO/RTO với chủ dự án và thử khôi phục vào project cô lập trước khi release.
- Sau restore, kiểm tra Auth identities và role, RLS, migration history, số lượng đối tượng Storage/checksum, dữ liệu chấm và đường dẫn media. Không tái dùng secret hoặc SMTP production trong môi trường diễn tập.
- Ưu tiên migration tương thích ngược và safe forward fix. Giữ cột/RPC cũ trong thời gian rollback, backfill rồi chuyển caller ở release sau. Nếu migration hỏng, dừng rollout, kiểm tra trạng thái và áp migration sửa mới đã thử trên bản khôi phục. Restore chỉ khi cần, có phê duyệt và đánh giá mất ghi sau thời điểm backup.
- Incident cần ghi thời điểm, SHA, môi trường, ảnh hưởng và người điều phối. Khi cần, tạm dừng scheduler, thu hồi/rotate key bị ảnh hưởng, giữ log đã lọc và chuyển traffic về build đã biết tốt nếu tương thích schema. Xác minh health và luồng đăng nhập, học, thi và media sau rollback. Ghi nguyên nhân, hành động và người phụ trách sau sự cố.

## Release checklist

| Hạng mục | Trạng thái bàn giao |
| --- | --- |
| Mẫu env và hướng dẫn local/staging/production | Có trong repo, giá trị hosted do chủ dự án cấp |
| CI lint, typecheck, unit, integration, browser, migration và build | Có workflow, kết quả GitHub Actions cần xem trên PR |
| Health, telemetry và đóng gói build | Có mã và kịch bản kiểm thử local |
| Supabase projects, Auth redirect, Storage, SMTP, DNS và host | Chủ dự án thực hiện và xác minh staging trước |
| Backup/restore, migration forward fix, incident và deploy rollback | Có runbook, chờ diễn tập tại staging |
| Production deploy | Chưa thực hiện |

[Báo cáo hardening và checklist thiết bị](MVP_HARDENING.md) · [Báo cáo tìm kiếm và accessibility](SEARCH_ACCESSIBILITY.md)
