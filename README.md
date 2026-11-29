# TOEIC Flow

Ứng dụng web luyện TOEIC Listening & Reading, ưu tiên từ vựng, đọc tiếng Anh và luyện theo Part. Next.js App Router phục vụ giao diện và API. Supabase cung cấp Auth, PostgreSQL với RLS và Storage riêng tư. Điểm số là kết quả luyện tập. [Kiến trúc](docs/ARCHITECTURE.md) · [Đặc tả](docs/TOEIC_FUNCTIONAL_SPEC.md) · [Prototype](prototype/index.html)

## Học từ vựng

Học viên có thể học toàn bộ kho, hoặc chọn bộ từ theo chủ đề trong `/vocabulary`. Phiên học có ba chế độ gồm lật thẻ hai chiều, học với câu ví dụ đã xuất bản và chọn nghĩa tiếng Việt. Kết quả chọn đáp án hiển thị trong phiên. Lưu từ vào sổ cá nhân để đưa vào lịch ôn có ghi nhận tiến độ.

Danh mục khóa học, thư viện đọc và kho đề cũ chuyển về kho từ vựng. Dữ liệu cũ vẫn được lưu trong cơ sở dữ liệu để phục vụ lịch sử và quản trị.

## Chạy local

Cần Node.js 24 LTS, npm, Docker và Supabase CLI. Lấy URL và keys local từ `supabase status` rồi điền vào `.env.local`. Không commit file này.

```bash
npm ci
cp .env.example .env.local
supabase start
supabase db reset
npm run dev
```

Mở http://localhost:3000. Dùng link xác minh trong hộp thư local mà `supabase status` hiển thị. `supabase db reset` xóa database local và nạp các migration trong Git. Seed demo là tùy chọn và cần chạy riêng. [Cấu hình local và seed](docs/MVP_RELEASE.md#local-và-seed)

| Vai trò | Dùng thử local |
| --- | --- |
| Learner | Đăng ký xác minh, học từ, lưu sổ từ và ôn theo lịch |
| Editor | Soạn và gửi duyệt nội dung trong phạm vi được cấp |
| Reviewer | Duyệt nội dung trong phạm vi được cấp bằng tài khoản khác editor |
| Admin | Quản lý tài khoản, nội dung, nguồn, media và báo cáo tổng hợp |

[Thiết lập vai trò demo và phân quyền](docs/MVP_RELEASE.md#vai-trò-demo-local)

## Lệnh

```bash
npm run lint
npm run typecheck
npm run build
npm run test:auth
node --conditions react-server --test tests/security-request.mjs tests/ops-telemetry.mjs
node tests/exams-concurrency.mjs
bash scripts/package-release.sh /tmp/toeic-mvp.tar.gz
bash scripts/smoke-release.sh /tmp/toeic-mvp.tar.gz
```

Chạy build trước suite HTTP. Suite PostgreSQL 17 dùng container Docker tạm. GitHub Actions chạy kiểm tra trên nhánh chính và PR rồi tải gói build nếu mọi bước đều qua. [Workflow](.github/workflows/ci.yml)

## Deploy và vận hành

Thiết lập riêng local, staging và production. Đặt `APP_ENV`, `APP_ORIGIN`, `SUPABASE_URL` và key phù hợp vào cấu hình runtime. Key service role, SMTP và scheduler thuộc secret store. [Danh sách biến môi trường](docs/MVP_RELEASE.md#biến-môi-trường)

Áp dụng migration lên staging và xác minh Auth, Storage và smoke test trước khi phát hành. Host chạy Next.js cần hỗ trợ Node và POST upload đến giới hạn của app. [Hướng dẫn Supabase, deploy, domain và rollback](docs/MVP_RELEASE.md)

## Giới hạn MVP

Full-text search hỗ trợ tiền tố và dấu tiếng Việt. Media, phụ đề, nội dung và bảng quy đổi phụ thuộc dữ liệu được duyệt và quyền sử dụng. Báo cáo ẩn nhóm nhỏ. Email nhắc học cần cấu hình riêng. Luồng thiết bị thật, SMTP và Storage cần xác minh tại staging. [Hardening](docs/MVP_HARDENING.md) · [Accessibility](docs/SEARCH_ACCESSIBILITY.md) · [Checklist phát hành](docs/MVP_RELEASE.md#release-checklist)
