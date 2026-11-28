# Kiến trúc nền tảng TOEIC E-Learning

**Mã tài liệu:** TOEIC-ARCH-001  
**Phiên bản:** 0.1 — đề xuất MVP  
**Ngày:** 28/11/2026  
**Trạng thái:** Nền kiến trúc; chưa triển khai ứng dụng hay tạo tài nguyên cloud  
**Căn cứ:** `README.md`, `docs/TOEIC_ELEARNING_SPEC.md`, `docs/TOEIC_FUNCTIONAL_SPEC.md`, `docs/TOEIC_TECHNOLOGY_SURVEY.md`, `docs/BUILD_PROMPTS.md`, `prototype/index.html`

## 1. Mục đích và phạm vi

Tài liệu xác định ranh giới module, cách tổ chức ứng dụng và các quy tắc kỹ thuật nền cho MVP web TOEIC Listening & Reading. Đây là modular monolith: một ứng dụng Next.js có các module nghiệp vụ tách biệt, dùng Supabase cho Auth, PostgreSQL và Storage. Chưa tạo database schema, migrations, ứng dụng, project Supabase hay dịch vụ triển khai trong giai đoạn này.

Sản phẩm ưu tiên học và ôn từ vựng; truyện ngắn và tin tức tiếng Anh giúp người học gặp từ trong ngữ cảnh. Khóa học, luyện theo Part 1–7, thi mô phỏng, dashboard và quản trị là các module liên kết theo đặc tả. Sản phẩm không tổ chức thi thật, không cấp chứng chỉ và không đại diện ETS.

## 2. Khảo sát hiện trạng repository

Tại nhánh mặc định `main`, repository có README, tài liệu mô hình/chức năng/công nghệ, bộ prompt và prototype HTML/CSS/JavaScript. Prototype có màn học viên, từ vựng, truyện, tin, luyện tập, thi thử và quản trị; dữ liệu và tương tác là minh họa.

Chưa có mã ứng dụng Next.js hoặc stack tương đương, `package.json`, dependencies, migrations, cấu hình Supabase, workflow CI hay cấu hình deploy. Vì vậy chưa có stack đang chạy cần giữ lại. Workspace thực thi hiện tại không phải bản clone Git của repository; không có trạng thái hoặc nhánh local để đọc.

## 3. Quyết định kiến trúc

| ID | Quyết định | Lý do / trạng thái |
|---|---|---|
| D-01 | Next.js App Router + TypeScript | Stack mặc định trong khảo sát công nghệ; chưa có ứng dụng hiện hữu. Dùng TypeScript strict khi khởi tạo. |
| D-02 | Supabase Auth + PostgreSQL + Storage | Dùng chung danh tính, database quan hệ và media; database schema được quản lý bằng SQL migration trong Git. |
| D-03 | Modular monolith | Một web app và Route Handlers cho nghiệp vụ; giảm phần vận hành trong MVP, giữ ranh giới module để có thể tách sau khi có số đo tải. |
| D-04 | Supabase SSR clients | Dùng `@supabase/ssr` với client riêng cho browser và server; client server lấy session qua cookies. Tên file làm mới session phải theo convention của phiên bản Next.js được cài. |
| D-05 | RLS là lớp bảo vệ dữ liệu bắt buộc | Mọi bảng có thể truy cập qua Data API bật RLS và có kiểm tra quyền đọc/ghi. Kiểm tra vai trò ở server không thay thế RLS. |
| D-06 | CSS Modules + CSS variables; không dùng UI kit ở MVP | Chuyển token và phong cách từ prototype; dùng HTML semantic và component nội bộ để kiểm soát độ tương đồng giao diện. |
| D-07 | React Hook Form + Zod cho form phức tạp; Zod cho validation đầu vào | Dùng schema chung cho form và API. Form đơn giản có thể dùng HTML/server action nếu không cần state phức tạp. |
| D-08 | Recharts cho biểu đồ dashboard | Thư viện chart dùng component React; số liệu vẫn phải lấy từ API/SQL tổng hợp, không tạo chart bằng dữ liệu giả trong môi trường thật. |
| D-09 | Vitest + React Testing Library + Playwright; pgTAP cho RLS/database | Unit/component, luồng trình duyệt và policy SQL cần kiểm tra theo đúng lớp. Các dependency sẽ được chốt phiên bản tương thích lúc khởi tạo ứng dụng. |
| D-10 | Pino cho log server dạng JSON | Gắn request ID và cấp độ log; không ghi bí mật, answer key, password, access token hoặc dữ liệu định danh không cần thiết. |
| D-11 | Gói Supabase Free chỉ là đích phát triển/demo ban đầu | Người dùng đã hỏi về phương án miễn phí. Không coi free tier là cam kết production/uptime/backup. Chưa chọn hosting production. |

Không chốt nhà cung cấp trả phí, giới hạn quy mô, SMTP, nguồn tin, điều khoản sử dụng nội dung, hay quy trình chấm điểm thay cho chủ sản phẩm.

## 4. Sơ đồ hệ thống

```mermaid
flowchart TD
  Browser["Trình duyệt: Server/Client Components"] --> NextApp["Next.js: pages, Server Actions, Route Handlers"]
  NextApp --> SupabaseAuth["Supabase Auth: session và identity"]
  NextApp --> SupabaseData["Supabase PostgreSQL: nghiệp vụ và RLS"]
  NextApp --> SupabaseStorage["Supabase Storage: media theo quyền"]
  SupabaseAuth --> SupabaseData
```

Quy tắc chính: client gửi yêu cầu có session; lớp server xác thực và kiểm tra quyền nghiệp vụ; RLS áp dụng quyền sở hữu/vai trò tại database. Bản ghi bài làm tham chiếu version câu hỏi/đề đã chốt. Media hạn chế quyền được tải bằng signed URL sau khi kiểm tra quyền.

## 5. Ranh giới module

| Module | Trách nhiệm | Dữ liệu thuộc module | Phụ thuộc chính |
|---|---|---|---|
| `auth` | Đăng ký/đăng nhập, xác minh, reset, session | Supabase Auth identity, callback | Supabase Auth |
| `profiles` | Hồ sơ, mục tiêu, locale và timezone | Profile, role assignments | `auth` |
| `catalog` | Danh mục khóa học đã xuất bản | Course, Module, Lesson metadata | `profiles`, `content` |
| `courses` | Enrollment, lesson activity, tiến độ | Enrollment, lesson progress, activity progress | `catalog`, `content` |
| `vocabulary` | Từ điển, sổ từ, flashcard, lịch ôn | Vocabulary, review item/event | `profiles`, `content` |
| `reading` | Truyện/tin, reader, quiz hiểu bài | Reading content/version, source/license, progress | `vocabulary`, `content` |
| `question-bank` | Câu, lựa chọn, passage, media, version, duyệt | Question/option/passage versions | `content`, `media`, `audit` |
| `practice` | Phiên luyện theo Part, response, feedback | Practice session/response | `question-bank`, `vocabulary` |
| `exams` | Test form, attempt, autosave, submit, scoring | Test form/item versions, attempt/response, score table | `question-bank`, `media`, `analytics` |
| `study-plan` | Nhiệm vụ và gợi ý học | Study plan/task | `profiles`, `vocabulary`, `courses`, `analytics` |
| `notifications` | Tùy chọn và giao nhận thông báo | Preferences, notification/delivery events | `profiles`, `study-plan` |
| `admin` | Quản lý người dùng/nội dung, review/publish | Dùng các domain repositories, không sở hữu bảng thay thế | Roles, content modules, audit |
| `analytics` | Báo cáo tổng hợp và KPI | Aggregates/views, refresh timestamp | Courses, reading, vocabulary, practice, exams |
| `shared` | UI, validation primitives, API errors, logging | Không giữ nghiệp vụ đặc thù | Không phụ thuộc module feature |

Một module không truy cập trực tiếp bảng riêng của module khác ngoài query/service contract đã thống nhất. Domain logic quan trọng nằm trong service/use-case phía server; component React chỉ điều khiển giao diện và gửi yêu cầu.

## 6. Cấu trúc thư mục đề xuất

```text
.
├── src/
│   ├── app/
│   │   ├── (public)/                 # landing, catalog công khai
│   │   ├── (auth)/                   # sign-in, sign-up, reset, callback
│   │   ├── (learner)/                # dashboard, vocabulary, reading, courses, exams
│   │   ├── (admin)/admin/            # dashboard và quản trị
│   │   ├── api/v1/                   # Route Handlers theo hợp đồng API
│   │   ├── layout.tsx
│   │   ├── loading.tsx
│   │   ├── error.tsx
│   │   └── not-found.tsx
│   ├── features/
│   │   ├── auth/ profiles/ catalog/ courses/
│   │   ├── vocabulary/ reading/ question-bank/ practice/
│   │   ├── exams/ study-plan/ notifications/ analytics/ admin/
│   │   └── <module>/{components,schemas,services,repositories,types}.ts
│   ├── components/
│   │   ├── ui/                       # component nội bộ, không gắn nghiệp vụ
│   │   └── layout/                   # sidebar, topbar, mobile navigation
│   ├── lib/
│   │   ├── supabase/{browser,server}.ts
│   │   ├── api/{errors,response,pagination}.ts
│   │   ├── security/{authorize,roles}.ts
│   │   └── observability/logger.ts
│   └── styles/{tokens,globals}.css
├── supabase/
│   ├── config.toml
│   ├── migrations/
│   ├── tests/                        # pgTAP policy/schema tests
│   └── seed.sql                      # dữ liệu local/demo, không phải production
├── public/                           # asset công khai không nhạy cảm
├── e2e/                              # Playwright
├── .env.example
├── next.config.ts
├── package.json
└── README.md
```

Cấu trúc route group không tạo URL segment. Feature module có thể bắt đầu gọn hơn mẫu trên; chỉ tách `repositories/services` khi có nhiều thao tác/domain logic. Không tạo thư mục cho kiến trúc chưa cần, không để component gọi `service_role`.

## 7. Quy tắc server/client và truy cập dữ liệu

### Mặc định

- App Router dùng Server Components cho trang đọc dữ liệu, metadata, catalog và dashboard cần session.
- Client Components chỉ cho tương tác cần state trình duyệt: flashcard flip, audio player, timer display, editor, form nhiều bước, biểu đồ tương tác. Giữ vùng `use client` nhỏ.
- Không fetch API nội bộ từ Server Component nếu có thể gọi service/repository phía server trực tiếp; tránh thêm vòng HTTP không cần thiết.
- Client Components chỉ gọi browser Supabase client khi có nhu cầu rõ và query được RLS bảo vệ. Các mutation nghiệp vụ quan trọng đi qua Server Action hoặc Route Handler đã xác thực, validate và kiểm tra quyền.
- Route Handler là bề mặt API ổn định cho autosave/submit, upload token, tích hợp ngoài, thao tác cần idempotency và client API.
- Mọi truy vấn theo user phải tạo Supabase server client theo request/session; không giữ client có cookie người dùng trong singleton global.
- Response user-specific không được dùng cache công khai. Khi cache nội dung đã xuất bản, tách khỏi dữ liệu cá nhân và có quy tắc invalidation rõ.

### Supabase API key

- Browser và client public dùng `NEXT_PUBLIC_SUPABASE_URL` cùng `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Publishable key được xem là công khai; quyền dữ liệu đến từ Auth + grants + RLS, không phải từ việc giấu key.
- Không khai báo secret key với prefix `NEXT_PUBLIC_`, không commit key vào Git, không đưa key vào log hoặc client bundle.
- Ưu tiên request theo user JWT để RLS vẫn áp dụng. Không cần secret key thì không tạo/dùng secret key.
- Nếu một tác vụ hệ thống thật sự cần `SUPABASE_SECRET_KEY`, chỉ chạy trong code server-only có kiểm tra quyền độc lập, giới hạn phạm vi và audit. Secret key có quyền elevated/bypass RLS nên không được dùng như cách né policy.
- Dùng key naming hiện hành của Supabase (`publishable`/`secret`) khi khởi tạo mới; tránh hard-code legacy key format.

### RLS và quyền

- Bật RLS trên mọi bảng trong schema được API expose; grants và policies được quản lý cùng migration.
- Policy theo operation `select/insert/update/delete`, kiểm tra chủ sở hữu, status nội dung và role đã cấp.
- Vai trò tối thiểu: `learner`, `editor`, `reviewer`, `admin` theo mô hình kiểm duyệt. Hệ thống không nhận role từ form đăng ký hoặc `user_metadata` do người dùng chỉnh được.
- Tách vai trò khỏi profile tự sửa; chỉ luồng admin server được ủy quyền mới cập nhật role, có audit.
- Hiding nút/route trong UI không phải kiểm soát quyền. Server Action, Route Handler và RLS đều phải kiểm tra.
- Có test cho quyền được phép và bị từ chối đối với `anon` và `authenticated`, gồm truy cập chéo user và draft.

## 8. Luồng xác thực

1. Người dùng đăng ký/đăng nhập qua Supabase Auth; hệ thống tạo/cập nhật profile theo identity ID.
2. Role mặc định là `learner`; callback xác minh/reset chỉ xử lý token của Supabase Auth, không tin `returnTo` tùy ý.
3. Supabase SSR server client đọc session từ cookie để xử lý request phía server. Browser client dùng cùng session cookie protocol.
4. Proxy/middleware convention của phiên bản Next đang dùng làm mới token. Server đọc claims đã xác thực theo thư viện được khuyến nghị; không chỉ tin object user được gửi từ browser.
5. Route/layout có thể redirect trải nghiệm người chưa đăng nhập; mỗi mutation/API tiếp tục authorization ở server và RLS.
6. Khi sign-out/reset/expired session, xóa hoặc refresh cookie theo Supabase Auth và đưa người dùng về route phù hợp.

Không ghi access/refresh token ra log. Không đưa session vào URL. Chưa chọn OAuth provider, email sender, SMTP hoặc chính sách MFA.

## 9. API và xử lý lỗi

API nghiệp vụ thuộc `/api/v1`. Server Actions dùng cho form nội bộ có thể tiến hóa cùng UI; nghiệp vụ công khai/tích hợp vẫn có Route Handler với contract nhất quán.

### Quy ước request

- JSON UTF-8 cho API; validate body, params, query và file metadata bằng schema Zod ở server.
- Danh sách lớn có cursor pagination; giới hạn page size phía server.
- Mutation nhạy cảm validate user/session/role/ownership trước side effect.
- `Idempotency-Key` hoặc khóa phiên/version cho create/submit quan trọng. Autosave response mang `attemptId`, `questionVersionId`, `clientSequence`/revision để request cũ không ghi đè lựa chọn mới.
- Chấm điểm, trạng thái Attempt, role và published version được tính/chốt ở server, không nhận kết luận từ client.

### Response và lỗi

Thành công:

```json
{ "data": {}, "meta": { "requestId": "..." } }
```

Lỗi:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Dữ liệu chưa hợp lệ.",
    "fields": {},
    "requestId": "..."
  }
}
```

Dùng HTTP status nhất quán: `400/422` validation, `401` chưa đăng nhập, `403` không đủ quyền, `404` không tồn tại/không khả dụng, `409` conflict hoặc version mismatch, `429` rate limit, `500` lỗi ngoài dự kiến. Không trả stack trace, SQL, token hay answer key trong lỗi. Client hiển thị thông báo thân thiện và mã request để hỗ trợ.

## 10. Database, versioning và migration

- PostgreSQL là nguồn dữ liệu chính. Mỗi thay đổi schema, enum, function, grants, RLS policy, index và storage policy có migration SQL được version hóa trong `supabase/migrations/`.
- Local database được reset/rebuild từ migration; seed chỉ chứa dữ liệu demo có nhãn rõ và không có người dùng/credential thật.
- Không sửa schema production thủ công trong Dashboard. Nếu cần điều chỉnh, tạo migration, thử trên local/test, review, rồi mới apply theo quy trình môi trường.
- Question, answer, test form, score table, reading content và media relationship dùng version/snapshot để Attempt cũ tái lập được.
- Attempt submit/chấm cần transaction và tính idempotent; không sửa Response sau submit ngoài luồng regrade có quyền/audit.
- RLS tests đặt trong `supabase/tests/`; kiểm tra access/deny theo role, owner, status. Migrations được chạy lại từ database rỗng và validate trên Supabase local trước.
- Bảng analytics nên bắt đầu bằng SQL query/view có giới hạn; không dựng warehouse hoặc cache service trước khi có số đo.

Quyết định bảng cụ thể, enum/status chính thức, các constraint và chỉ số thuộc Prompt 3 sau khi xử lý trùng lặp tài liệu nghiệp vụ.

## 11. Upload và phát media

- Media lưu trong Supabase Storage; PostgreSQL lưu metadata và liên kết version: `storage_path`, MIME, size, checksum, duration nếu áp dụng, source/license, visibility, uploader, trạng thái duyệt.
- Private bucket là mặc định. Public asset chỉ dùng với tài nguyên đã xác định quyền công khai. Quyền đối tượng Storage cần policy riêng, không chỉ dựa vào page access.
- Server kiểm tra quyền upload/replace/publish. Validate MIME/type và size phía server; giới hạn dung lượng và loại tệp cụ thể cần chốt trước khi triển khai upload.
- Với nội dung hạn chế, cấp signed URL ngắn hạn sau khi kiểm tra quyền; không dùng URL không hết hạn để chia sẻ media private.
- Không ghi đè object đang được Attempt/version cũ tham chiếu; tạo object/version mới.
- Audio lesson/Listening cần xử lý lỗi tải, mạng chậm và policy phát lại. Video dung lượng lớn, CDN và streaming adaptive phụ thuộc ngân sách/quy mô; chưa chốt nhà cung cấp hoặc format.
- Nội dung tin lưu nguồn/URL/ngày/quyền dùng/ghi công. Nếu không được phép dùng toàn văn, chỉ giữ đoạn trích hợp lệ và link về nguồn.

## 12. Logging, audit và vận hành

- Pino xuất JSON trên server; trường chuẩn gồm `timestamp`, `level`, `requestId`, `route`, `durationMs`, `status`, `actorId` dạng nội bộ khi cần.
- Log application dùng để chẩn đoán lỗi; `audit_logs` lưu hành động quản trị/nghiệp vụ nhạy cảm, actor, entity/version, thời điểm, reason và before/after đã lọc dữ liệu.
- Không ghi mật khẩu, Auth token, secret key, session cookie, câu trả lời kèm answer key, toàn văn nội dung riêng tư hoặc dữ liệu hồ sơ không cần thiết.
- Ghi lỗi API, autosave/submit, phát media, notification jobs và thời điểm refresh analytics. Không thu thêm tracking hành vi ngoài nhu cầu đã chốt.
- Metrics admin aggregate; không hiển thị nhóm quá nhỏ có nguy cơ nhận dạng. Ngưỡng nhóm cần chủ sản phẩm/chính sách riêng xác định trước khi bật báo cáo user-level.

## 13. Thư viện nền đề xuất

| Nhu cầu | Chọn | Phạm vi |
|---|---|---|
| UI | React/Next primitives + component nội bộ, CSS Modules và CSS variables | Bảo toàn style prototype; chưa thêm UI kit lớn. |
| Form + validation | React Hook Form + Zod (`@hookform/resolvers`) | Form admin phức tạp; server vẫn validate Zod/contract. Form nhỏ có thể native. |
| Dashboard chart | Recharts | Chart learner/admin; có bảng/số liệu thay thế để hỗ trợ accessibility. |
| Test | Vitest, React Testing Library, Playwright, Supabase pgTAP | Chọn scope test theo module; chưa tạo test code trong tài liệu kiến trúc. |
| Logging | Pino | Structured server log; client log không gửi PII. |
| Database typing | Supabase generated TypeScript types | Sinh từ schema/migrations; không dùng type tự viết để thay validation runtime. |

Phiên bản cụ thể được xác nhận ở Prompt 2 sau khi khởi tạo `package.json`, kiểm tra tương thích Next/React, lockfile và security advisories. Chưa có dependency nào được cài ở bước kiến trúc.

## 14. Môi trường và secrets

| Môi trường | Mục đích | Database/Auth/Storage | Dữ liệu |
|---|---|---|---|
| Local | Phát triển cá nhân | Supabase CLI local stack | Seed demo, reset được |
| Test/CI | Kiểm tra migrations, RLS, API và browser flow | Supabase local riêng cho job, không kết nối project thật | Fixture ngẫu nhiên, không PII |
| Staging | Xác minh release và callback/email/media | Project Supabase riêng khi được tạo sau | Dữ liệu demo/synthetic |
| Production | Phục vụ người học | Project Supabase riêng, backup/monitoring theo mức dịch vụ được chủ sở hữu chọn | Dữ liệu thật có policy retention |

- Commit `.env.example` với tên biến và placeholder, không có secret thực. `.env.local` và biến CI/host nằm ngoài Git.
- Dùng `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` cho client; secret key nếu thực sự cần dùng server-only `SUPABASE_URL`, `SUPABASE_SECRET_KEY`.
- Local/test/staging/prod không chia sẻ cùng project, callback URL, bucket hoặc key. Không dùng dữ liệu prod để làm test.
- Repo hiện chưa chọn hosting. Render Free là ứng viên cho demo theo trao đổi trước, không phải quyết định production; không tạo service trong bước này. Supabase Free dùng để phát triển/demo, không bảo đảm uptime, backup hay media capacity production.
- Chưa chọn scheduler/cron, transactional email provider, domain, analytics provider hoặc chiến lược backup production.

## 15. Quyết định nghiệp vụ còn bỏ ngỏ

Không tự giả định hoặc triển khai các mục sau trong nền kiến trúc:

1. Nhóm học viên chính: cá nhân, trường học hay doanh nghiệp; giảng viên/lớp có thuộc MVP không.
2. Danh sách vai trò chính thức: đặc tả mô hình nêu learner/editor/admin; quy trình chức năng dùng reviewer/content manager. Cần xác định reviewer là role độc lập hay quyền được gán cho editor.
3. Nguồn, giấy phép, thời hạn cập nhật và quy trình kiểm duyệt tin tiếng Anh; nguồn audio/image/question và quyền sử dụng.
4. Score table nào được duyệt, bộ đề áp dụng và ai chịu trách nhiệm hiệu chuẩn.
5. Cơ chế notification/email, SMTP/domain, consent và lịch gửi.
6. Số người dùng/thi đồng thời, media volume, latency target, ngân sách và môi trường production.
7. Chính sách retention/xóa/xuất dữ liệu, audit retention, privacy-group threshold và quy trình hỗ trợ user.
8. Hạn mức file upload, format/audio streaming, retry/resume policy, CDN và chi phí băng thông.

## 16. Sai khác tài liệu cần xử lý trước Prompt 3

- `docs/TOEIC_FUNCTIONAL_SPEC.md` có hai heading cùng tên `FR-16` và mô tả nội dung trùng nhau.
- Bảng mô hình dữ liệu trong cùng tài liệu lặp `Reading Content`, `Content Source / License` và `Reading Progress`.
- `docs/TOEIC_TECHNOLOGY_SURVEY.md` ánh xạ FR-01 đến FR-15, chưa phản ánh FR-16 và trọng tâm mới về từ vựng/đọc.
- Đặc tả mô hình và đặc tả chức năng có thể khác cách gọi vai trò hoặc thứ tự ưu tiên. Giữ yêu cầu mới nhất của chủ sản phẩm, nhưng chuẩn hóa văn bản trước khi khóa schema.

Tài liệu này ghi nhận các điểm trên, không sửa đặc tả nghiệp vụ. Trước khi thiết kế database ở Prompt 3, cần thống nhất ID chức năng duy nhất, role matrix và entity list.

## 17. Các bước triển khai kế tiếp

| Prompt | Phạm vi | Phụ thuộc/tiêu chí ra |
|---|---|---|
| 1 | Tài liệu kiến trúc này | Chọn module, luồng truy cập, migration, logging, environment; không tạo cloud |
| 2 | Khởi tạo Next.js và UI foundation | Dùng các thư viện ở mục 13; prototype là reference; ứng dụng build được |
| 3 | Schema và migrations | Chỉ bắt đầu sau khi xử lý các sai khác ở mục 16; RLS/versions được thiết kế từ đầu |
| 4–5 | Auth, roles, RLS | Không dùng role phía client làm kiểm soát bảo mật; có test allow/deny |
| 6–15 | Các module learner/admin | Mỗi module dùng service/API và dữ liệu thật; không giả thành công khi API lỗi |
| 16 | Hardening và tích hợp | Chạy test, lint, typecheck, migration và build |
| 17 | Deploy và bàn giao | Chỉ tạo resources sau quyết định hosting/chi phí và hướng dẫn của chủ dự án |

### Tiêu chí nghiệm thu cho nền kiến trúc

- Repo được xác định là prototype-only; không tự nhận đã có Next.js/backend.
- Stack, module boundaries, folder proposal, auth, access, API/error contract, migrations, media, logging, environments và library choices được mô tả.
- Supabase secret key không được đưa vào browser; RLS và role checks được xác định thành lớp bảo vệ bắt buộc.
- Giới hạn free/demo và các quyết định chưa biết được tách rõ khỏi quyết định kỹ thuật.
- Duplicate FR-16/entity và ánh xạ FR-15 được ghi nhận để xử lý trước schema.
- Không có tài nguyên cloud, secrets thật, mã app hay migration nào được tạo trong Prompt 1.

## Nguồn kỹ thuật chính thức

- [Next.js App Router](https://nextjs.org/docs/app)
- [Next.js Server and Client Components](https://nextjs.org/docs/app/getting-started/server-and-client-components)
- [Supabase SSR client cho Next.js](https://supabase.com/docs/guides/auth/server-side/creating-a-client?framework=nextjs&queryGroups=framework&router=app)
- [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys)
- [Supabase Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Supabase local database migrations](https://supabase.com/docs/guides/local-development/database-migrations)
- [Supabase local development workflow](https://supabase.com/docs/guides/local-development/cli-workflows)
- [React Hook Form](https://react-hook-form.com/docs/useform) · [Zod](https://zod.dev/) · [Recharts](https://recharts.org/)
