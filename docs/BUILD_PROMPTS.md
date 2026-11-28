# Bộ prompt xây dựng TOEIC E-Learning theo từng phần

Bộ prompt này dùng để triển khai repo `trantronghieu222/Toeic_App_Learning_h001` thành ứng dụng hoàn chỉnh theo từng giai đoạn. Chạy **Prompt 0** trước, sau đó dùng **Prompt 1 → 17** theo thứ tự. Không gửi tất cả prompt cùng lúc cho AI code: hoàn tất, kiểm tra và lưu kết quả mỗi phần rồi mới chuyển phần tiếp theo.

## Quy ước sản phẩm

- Nền tảng web responsive để tự học TOEIC Listening & Reading; không đăng ký thi thật, không cấp chứng chỉ và không đại diện ETS.
- Trọng tâm học tập là từ vựng; truyện ngắn và tin tức tiếng Anh giúp gặp lại từ trong ngữ cảnh. Luyện 7 Part và thi mô phỏng là các chức năng bổ trợ.
- Có các vai trò học viên, biên tập viên/reviewer và admin. Không cho người dùng tự nâng quyền.
- Giữ nhận diện và bố cục của `prototype/index.html`; tái sử dụng màu, khoảng cách, thẻ, điều hướng và phong cách hiển thị đã có. Chuyển prototype thành React có dữ liệu thật, không bê nguyên HTML demo vào production.
- Stack MVP theo khảo sát: Next.js App Router, TypeScript, Supabase Auth, PostgreSQL, Supabase Storage, SQL migrations trong Git, Route Handlers cho nghiệp vụ cần kiểm soát ở server. Không thêm microservices, Redis hay search engine nếu chưa có số đo chứng minh cần thiết.
- Tin tức phải có nguồn/URL, ngày đăng, tác giả hoặc tổ chức phát hành, trạng thái quyền sử dụng và cách ghi công. Không sao chép toàn văn khi giấy phép không cho phép. Nội dung demo phải ghi rõ là minh họa.
- Điểm quy đổi TOEIC chỉ được hiển thị khi có bảng quy đổi được quản lý phiên bản và nguồn. Nếu không có bảng phù hợp, chỉ hiện điểm thô, số đúng/sai/bỏ trống và thống kê theo Part.
- Giữ dữ liệu cá nhân ở mức tối thiểu. Báo cáo admin là số liệu tổng hợp, tránh làm lộ hành vi của từng học viên nếu không cần thiết.

---

## Prompt 0 — Khảo sát repo và lập kế hoạch thực thi

```text
Bạn là kỹ sư phần mềm phụ trách triển khai TOEIC E-Learning trong repository hiện tại.

Trước khi sửa code:
1. Đọc README.md, docs/TOEIC_ELEARNING_SPEC.md, docs/TOEIC_FUNCTIONAL_SPEC.md, docs/TOEIC_TECHNOLOGY_SURVEY.md và prototype/index.html.
2. Kiểm tra cấu trúc repo, nhánh hiện tại, trạng thái git, scripts, dependencies, ứng dụng đã có hay chưa, migrations và cấu hình deploy. Không ghi đè hoặc xóa thay đổi có sẵn.
3. Tóm tắt hiện trạng theo nhóm: đã có, mới là prototype, còn thiếu, rủi ro/giả định.
4. Lập kế hoạch triển khai theo các Prompt 1–17 trong docs/BUILD_PROMPTS.md, nêu phụ thuộc và tiêu chí nghiệm thu ngắn cho mỗi giai đoạn.
5. Xác định chính xác giai đoạn kế tiếp có thể làm mà không cần quyết định nghiệp vụ mới.

Chỉ khảo sát và lập kế hoạch ở lượt này, chưa sửa code. Không tự chọn nhà cung cấp trả phí hoặc tạo tài nguyên cloud. Kết thúc bằng báo cáo ngắn và lệnh/prompt tiếp theo nên chạy.
```

## Prompt 1 — Chốt kiến trúc ứng dụng và hợp đồng kỹ thuật

```text
Dựa trên tài liệu và khảo sát repo, hãy chuẩn bị nền kiến trúc cho MVP TOEIC E-Learning.

Chọn stack mặc định theo docs/TOEIC_TECHNOLOGY_SURVEY.md: Next.js App Router + TypeScript + Supabase Auth/PostgreSQL/Storage. Nếu repo đã có stack đang chạy, giữ stack đó và giải thích mapping tương đương trước khi thay đổi.

Tạo hoặc cập nhật tài liệu kiến trúc gồm: module boundaries, cấu trúc thư mục, luồng xác thực, quy tắc truy cập dữ liệu qua server/client, quy ước API và lỗi, migrations, upload media, logging, môi trường local/test/prod, lựa chọn thư viện UI/charts/forms nếu repo chưa có. Ghi rõ điều chưa biết và không tự bịa quyết định kinh doanh.

Không tạo tài nguyên cloud và không đưa secret thật vào repo. Chưa triển khai toàn bộ tính năng. Kết thúc bằng danh sách file thay đổi, các quyết định đã chọn và tiêu chí nghiệm thu.
```

## Prompt 2 — Dựng nền ứng dụng và hệ thống thiết kế

```text
Triển khai nền ứng dụng theo kiến trúc đã chốt.

- Thiết lập Next.js App Router + TypeScript nếu repo chưa có ứng dụng tương đương.
- Bổ sung scripts phát triển, lint, typecheck, build và quy tắc định dạng nhất quán.
- Tạo cấu trúc module rõ ràng cho auth, learner, vocabulary, reading, courses, practice, exams, admin và shared.
- Chuyển design tokens từ prototype/index.html thành CSS variables: màu, font, spacing, radius, shadow, breakpoint.
- Tạo component dùng chung cho button, input, select, badge, card, progress, modal, toast, empty/loading/error state.
- Tạo layout responsive cơ bản, navigation desktop/mobile và trang lỗi 404/500 phù hợp.
- Chưa dựng dữ liệu giả như dữ liệu thật; nội dung seed phải có nhãn demo.

Đừng viết chức năng business chưa đến giai đoạn. Chạy lint, typecheck và build hiện có, sửa lỗi do phần này gây ra. Báo cáo file thay đổi và cách chạy local.
```

## Prompt 3 — Thiết kế PostgreSQL, migrations và dữ liệu mẫu

```text
Thiết kế và triển khai schema PostgreSQL qua SQL migrations có thể chạy lại có kiểm soát. Tham chiếu mô hình và FR trong docs, không nhét toàn bộ nghiệp vụ vào một bảng JSON.

Bao gồm các nhóm thực thể tối thiểu:
- profiles, role assignments, audit logs;
- courses, modules, lessons, enrollments, lesson progress;
- question bank, choices, passages, media assets, question/content versions;
- test forms, versioned test items, attempts, responses, score table versions;
- vocabulary entries, examples, user review items, review events;
- reading contents, sections, content sources/licenses, comprehension questions, reading progress;
- study plans/tasks, notification preferences/events;
- reports/flags cho nội dung.

Định nghĩa primary/foreign keys, unique constraints, check constraints, indexes, enum/status lifecycle và soft-delete/versioning phù hợp. Mỗi nội dung đã xuất bản phải giữ được version snapshot để kết quả cũ không đổi theo lần sửa sau. Thêm seed data nhỏ, rõ nhãn demo, chỉ chạy trong local/test.

Tạo sơ đồ ERD hoặc tài liệu quan hệ và giải thích lựa chọn. Không chạy migration vào project Supabase production; chỉ hướng dẫn lệnh local. Kiểm tra migration syntax và cập nhật schema docs.
```

## Prompt 4 — Supabase Auth, hồ sơ và phân quyền

```text
Xây chức năng đăng ký, đăng nhập, đăng xuất, xác minh email, quên/đặt lại mật khẩu và quản lý hồ sơ bằng Supabase Auth.

Yêu cầu:
- Role mặc định là learner; không nhận role admin từ form hoặc metadata do client tự gửi.
- Quản trị role chỉ qua thao tác server được phân quyền, ghi audit log.
- Xử lý session server/client đúng cách theo phiên bản thư viện đã cài.
- Bảo vệ route và Route Handler theo role; API kiểm tra quyền và quyền sở hữu tài nguyên ở server.
- Thông báo lỗi dễ hiểu, không tiết lộ email có tồn tại hay không khi luồng cần chống dò tài khoản.
- Thêm trang login/register/forgot/reset và liên kết tới giao diện học.
- Không đưa service-role key hoặc secret vào client bundle.

Tạo unit/integration checks cho quyền learner, editor, reviewer và admin, gồm truy cập trái phép trả 401/403. Kiểm tra migration/RLS tương ứng trong Prompt 5 sau đây.
```

## Prompt 5 — RLS, quyền truy cập và bảo vệ dữ liệu

```text
Rà soát và triển khai Row Level Security cho toàn bộ bảng có dữ liệu người dùng/nội dung.

Ma trận quyền tối thiểu:
- Learner chỉ đọc/cập nhật hồ sơ được phép của mình, tiến độ, attempt, response, review item, reading progress và tùy chọn của mình.
- Nội dung công khai chỉ gồm bản đã publish; draft/review chỉ người có role và phạm vi được cấp mới xem.
- Editor tạo/sửa nội dung trong phạm vi cho phép; reviewer không tự duyệt nội dung của chính mình nếu chính sách yêu cầu độc lập.
- Admin quản lý người dùng và nội dung theo API kiểm soát; thay đổi nhạy cảm ghi audit log.
- Không cho client cập nhật trực tiếp điểm chính thức, role, score table hoặc trạng thái attempt đã submit.

Viết policy SQL rõ ràng, kiểm tra cả truy cập trực tiếp từ client lẫn Route Handlers. Tạo kiểm thử âm tính cho IDOR, sửa role, đọc attempt user khác, đọc draft và truy cập Storage không quyền. Nếu một policy chưa thể chứng minh đúng, mặc định đóng quyền và ghi lại quyết định cần bổ sung.
```

## Prompt 6 — Giao diện chung và trang học viên

```text
Chuyển giao diện learner từ prototype/index.html thành các page/component React responsive. Giữ phong cách TOEIC Flow và ưu tiên học từ vựng như prototype mới nhất.

Làm các route: dashboard, profile, notifications, study plan, courses/lesson overview, results. Gắn dữ liệu backend thật hoặc loading/empty/error state; bỏ số liệu minh họa khi môi trường thật chưa có dữ liệu. Dashboard hiển thị mục tiêu từ mới/ôn tập, lịch học, gợi ý truyện/tin và lối tắt luyện TOEIC.

Yêu cầu: điều hướng hoạt động, trạng thái active, mobile navigation, accessibility labels, bàn phím, responsive desktop/tablet/mobile, bảo vệ route. Không thay đổi nhận diện đã thống nhất. Thêm thao tác tải/refresh lỗi và không giả vờ lưu thành công khi API thất bại.

Kết nối với các API đã có; nếu API chưa tồn tại thì ghi rõ contract cần bổ sung, không tạo dữ liệu production giả. Chụp/ghi lại những luồng đã xác minh trong báo cáo cuối.
```

## Prompt 7 — Hệ thống học và ôn từ vựng

```text
Triển khai module từ vựng, đây là luồng học chính của sản phẩm.

Tính năng:
- Danh sách từ theo chủ đề/trình độ/Part, tìm kiếm và bộ lọc.
- Chi tiết từ: spelling, pronunciation/IPA, audio nếu có, nghĩa, từ loại, ví dụ tiếng Anh và bản dịch, nguồn/version.
- Lưu từ vào sổ cá nhân từ bài học, câu hỏi hoặc bài đọc; thao tác lặp không tạo bản trùng.
- Flashcard hai chiều Anh→Việt và Việt→Anh, tự đánh giá mức độ nhớ, phiên học và kết quả.
- Lịch ôn đến hạn/quá hạn; lịch ôn lặp lại phải được tính ở server hoặc qua domain service có thể kiểm tra, lưu review events để audit.
- Bộ từ sai/chưa nhớ, ghi chú cá nhân, bỏ lưu và thống kê tiến độ.

Không tuyên bố thuật toán khoa học nếu chưa triển khai. Bắt đầu bằng lịch ôn đơn giản, được cấu hình/version hóa và có test biên ngày/múi giờ. Hỗ trợ âm thanh lỗi/không có audio. Cập nhật dashboard và API docs. Thêm tests cho lưu trùng, lịch ôn, quyền sở hữu và timezone.
```

## Prompt 8 — Truyện ngắn và tin tức tiếng Anh

```text
Triển khai thư viện đọc truyện ngắn và tin tức để củng cố từ vựng trong ngữ cảnh.

- Thư viện lọc theo level, topic, thời lượng đọc, nội dung mới/đã đọc.
- Reader có đoạn văn, đánh dấu từ, nghĩa/phát âm/ví dụ, nút lưu từ, tiến độ đọc và câu hỏi hiểu ý chính/chi tiết.
- Lưu progress và quiz result theo content version. Từ lưu tạo Review Item liên kết tới câu và nguồn.
- Mọi bài tin phải lưu publisher/author, URL gốc, ngày đăng, ngày cập nhật, license/usage rights, attribution và trạng thái kiểm duyệt. Chỉ đăng toàn văn nếu giấy phép cho phép; trường hợp khác dùng excerpt hợp lệ hoặc link-out.
- Tin hết hạn/cũ phải có nhãn ngày đăng; không gọi nội dung biên tập mẫu là “tin mới”. Seed/demo phải gắn nhãn rõ.
- Có workflow editor draft → reviewer approve/reject → publish, lưu người duyệt và version.

Thêm kiểm tra XSS cho HTML bài đọc, link an toàn, quyền truy cập draft và accessibility cho reader. Ghi rõ nguồn nội dung demo và không tự thu thập nội dung có bản quyền.
```

## Prompt 9 — Khóa học, bài học và tiến độ

```text
Xây dựng khóa học theo mục tiêu TOEIC, module, lesson và activity.

Hỗ trợ course catalog, level/goal, mô tả, thời lượng, enrollment, thứ tự lesson, điều kiện hoàn thành, bài đọc/video/audio/từ vựng/quiz trong lesson, lưu tiến độ và tiếp tục học. Chỉ publish nội dung đã duyệt. Snapshot course/lesson version cần giữ lịch sử học ổn định.

Tạo CRUD quản trị theo quyền cho course/module/lesson, preview learner trước khi publish, kiểm tra thiếu media/metadata, trạng thái draft/review/published/archived và audit changes. Tối ưu truy vấn danh sách và phân trang.

Tạo dữ liệu mẫu cho luồng local, gắn nhãn demo. Kiểm tra enrollment, quyền truy cập, hoàn thành activity, resume lesson, archive course và media không tồn tại.
```

## Prompt 10 — Ngân hàng câu hỏi và luyện theo TOEIC Part

```text
Triển khai câu hỏi luyện tập cho TOEIC Listening & Reading Parts 1–7.

Hỗ trợ loại câu hỏi, options, đáp án đúng, explanation, difficulty, skill/topic, passage/conversation/audio/image, source/license, tags và version. API tạo practice session theo Part/chủ đề/độ khó/số câu; ghi response và feedback; lưu câu sai/từ mới vào review list theo lựa chọn learner.

Chỉ trả đáp án đúng sau khi người học trả lời hoặc theo chế độ đã cấu hình. Không gửi answer key tới browser trước thời điểm phù hợp. Câu hỏi được xuất bản phải có đủ đáp án, giải thích, metadata và quyền media. Quản trị có preview và versioning.

Không gọi là câu hỏi ETS chính thức nếu không có quyền/nguồn xác nhận. Tạo test cho chọn câu đúng theo Part, snapshot, lưu response, feedback, duplicate save, access control và câu thiếu media.
```

## Prompt 11 — Listening media và phát audio

```text
Hoàn thiện luồng audio Listening trên web và điện thoại.

- Lưu audio trong Supabase Storage bucket phù hợp; metadata có định dạng, dung lượng, checksum, duration, license và version.
- Kiểm tra quyền trước khi cấp signed URL. Không để bucket private bị public do cấu hình mặc định.
- Tối ưu phát trên mobile, mạng chậm, lỗi tải, play/pause, tua theo policy đề bài và không làm mất câu trả lời.
- Với bài thi, triển khai đúng playback rule được cấu hình, không cho phát lại nếu form yêu cầu mô phỏng thực tế.
- Admin upload/preview/replace version; không ghi đè media đang được attempt cũ tham chiếu.

Ghi log lỗi phát audio không chứa thông tin nhạy cảm. Kiểm thử quyền, URL hết hạn, tệp sai định dạng, dung lượng lớn, mạng mất kết nối và playback state.
```

## Prompt 12 — Thi mô phỏng, đồng hồ và chấm điểm

```text
Triển khai mini test và mock test theo cấu trúc TOEIC Listening & Reading được mô tả trong đặc tả. Cấu trúc mỗi test phải cấu hình/version hóa, không hard-code một bộ duy nhất.

Yêu cầu:
- Tạo attempt gắn với immutable test form, question versions, start time, deadline và trạng thái.
- Timer dựa trên thời gian server; autosave mỗi câu với sequence/version để request đến trễ không ghi đè đáp án mới.
- Resume attempt theo policy, cảnh báo trước khi thoát, nộp bài và hết giờ đều đi qua transaction/idempotent server action.
- Chỉ lưu đáp án được xác nhận; tránh mất dữ liệu khi reload/mất mạng.
- Chấm server-side. Quản lý bảng quy đổi điểm theo version, nguồn, ngày hiệu lực, form được áp dụng. Nếu thiếu score table hợp lệ thì chỉ hiện điểm thô/đúng/sai/bỏ trống.
- Kết quả có phân tích Listening/Reading/Part và giải thích sau khi hoàn tất theo cấu hình.
- Nêu rõ đây là kết quả luyện tập, không phải chứng chỉ/điểm ETS.

Viết integration tests cho race conditions, submit trùng, hết giờ cùng lúc nộp, reload/resume, autosave failure, timezone, score table version và attempt đã bị gỡ/ẩn.
```

## Prompt 13 — Kế hoạch học, nhắc học và thông báo

```text
Xây study plan và notification theo mục tiêu của học viên.

- Học viên chọn mục tiêu TOEIC, ngày dự kiến, thời lượng/ngày, ngày học và giờ nhắc, múi giờ.
- Tạo task từ từ cần ôn, bài lesson, bài đọc và luyện Part dựa trên tiến độ; ưu tiên từ vựng làm hoạt động chính.
- Học viên có thể hoàn thành, đổi lịch, bỏ qua; cập nhật trạng thái nguyên tử và phản ánh trên dashboard.
- Notification preferences có bật/tắt theo kênh và loại; không gửi nếu user đã opt-out.
- Tác vụ định kỳ phải chống gửi trùng, xử lý retry và lưu delivery status. Tách provider email để có thể thay đổi.
- Cấu hình scheduler/email bằng environment variables và tài liệu; không gửi email thật trong local/test.

Kiểm tra timezone/DST, duplicate jobs, retry, user opt-out, task đã hoàn thành và task quá hạn. Nếu chưa tích hợp provider thì hiển thị rõ trạng thái cấu hình, không giả lập đã gửi.
```

## Prompt 14 — Dashboard admin và quản trị nội dung

```text
Triển khai khu vực quản trị đầy đủ, tham khảo prototype, gồm admin dashboard, báo cáo, người dùng/role, khóa học/bài học, ngân hàng câu hỏi, truyện, tin tức, media, đề thi, nguồn/license và audit log.

Dashboard thống kê tối thiểu:
- tổng user, active learners theo khoảng thời gian, đăng ký mới, thời gian học, completion;
- từ vựng đã học/đã ôn, truyện và tin đã đọc, lượt luyện/thi;
- xu hướng theo ngày/tuần/tháng, phân bổ hoạt động, completion theo course/Part;
- nội dung chờ duyệt, báo lỗi, media lỗi, bài tin cần cập nhật nguồn/quyền;
- bộ lọc thời gian và loại nội dung, thời điểm dữ liệu đồng bộ, export CSV có quyền.

Báo cáo phải aggregate, ẩn nhóm nhỏ nếu có thể suy luận danh tính. Không đưa danh sách email/user-level activity vào KPI chung. Dữ liệu chưa thật phải có nhãn “minh họa”; khi không có dữ liệu thật hiển thị empty state.

CRUD có form validation, confirm cho hành động phá hủy/khóa, soft delete/archive, versioning, preview, approve/reject có lý do và audit before/after. Role matrix enforced ở server và RLS, không chỉ ẩn nút ở UI. Tạo tests quyền và truy vấn thống kê.
```

## Prompt 15 — Tìm kiếm, tiện ích và hoàn thiện trải nghiệm

```text
Hoàn thiện tìm kiếm toàn cục và tiện ích trải nghiệm.

Tìm trong từ vựng, khóa học, lesson, truyện/tin và nội dung TOEIC đã publish. Dùng PostgreSQL full-text/trigram/index trước; chỉ đề xuất search service riêng nếu benchmark chứng minh cần. Hỗ trợ debounce, phân trang, filter, empty/error state và quyền xem kết quả.

Hoàn thiện responsive, keyboard navigation, focus states, contrast, labels, alt text, captions/transcripts cho media nếu có, cỡ chữ reader và tiếng Việt giao diện. Bảo đảm không nhúng logo/nhận diện ETS, Duolingo hoặc bên thứ ba. Tất cả trang có metadata, loading skeleton, lỗi retry hợp lý và link quay lại.

Kiểm tra các luồng trên màn nhỏ và bàn phím. Ghi các giới hạn accessibility còn tồn tại thay vì khẳng định đạt chuẩn khi chưa xác minh.
```

## Prompt 16 — Bảo mật, hiệu năng và kiểm thử tích hợp

```text
Thực hiện đợt hardening trước MVP trên toàn bộ code đã xây.

- Rà soát authorization server-side, RLS, IDOR, CSRF, XSS, input validation, SQL injection, rate limiting cho auth/submit/report, upload validation, signed URLs, secrets và log redaction.
- Kiểm tra race conditions của response/autosave/submit, transaction boundaries và idempotency.
- Đo các truy vấn dashboard, danh sách câu hỏi, từ vựng và báo cáo; thêm index theo query thật và tránh N+1.
- Viết/chạy unit, integration và end-to-end tests cho các luồng quan trọng: đăng nhập/role, học và ôn từ, đọc bài/lưu từ, luyện câu, thi thử, chấm điểm, admin duyệt nội dung.
- Chạy lint, typecheck, test suite, migration validation và production build. Sửa lỗi do repo gây ra, không bỏ test để xanh giả.
- Tạo checklist test thủ công desktop/mobile và seed data an toàn.

Báo cáo lệnh đã chạy, pass/fail, lỗi còn lại, mức độ nghiêm trọng và rủi ro chưa xử lý. Không tuyên bố bảo mật tuyệt đối.
```

## Prompt 17 — Deploy, CI/CD, quan sát vận hành và bàn giao

```text
Chuẩn bị phát hành MVP theo tài liệu kiến trúc và công nghệ đã chọn.

- Tạo cấu hình môi trường local/staging/production và `.env.example` không chứa secrets.
- Thiết lập GitHub Actions cho lint, typecheck, tests, migration checks và build.
- Viết hướng dẫn tạo Supabase project, áp dụng migration, cấu hình Auth redirect, Storage buckets/policies, email provider, domain và deploy Next.js. Không tự tạo tài nguyên hoặc phát sinh chi phí nếu chưa được yêu cầu.
- Tạo health/readiness checks, error logging, metrics cho API, database, media playback, autosave và submit; không log nội dung riêng tư/answer keys.
- Nêu quy trình backup/restore, migration rollback/safe forward fix, incident và rollback deploy.
- Tạo README: kiến trúc, setup, lệnh, environment variables, role demo local, migrations, seed, tests, deploy, giới hạn MVP.
- Kiểm tra build artifact và các link tài liệu trước khi bàn giao.

Kết thúc bằng release checklist, trạng thái từng hạng mục, những bước cần chủ dự án thực hiện thủ công và link tới tài liệu. Không nói đã deploy nếu chưa có deployment thành công được xác nhận.
```

---

## Prompt tiếp tục sau khi một phần bị ngắt

```text
Tiếp tục đúng giai đoạn đang làm trong docs/BUILD_PROMPTS.md. Trước khi sửa, đọc git status/diff và các file liên quan để giữ nguyên thay đổi có sẵn. Tóm tắt trong 3 dòng: mục tiêu phần này, việc đã hoàn tất, việc còn thiếu. Sau đó hoàn thành các tiêu chí nghiệm thu còn thiếu, chạy kiểm tra phù hợp, cập nhật tài liệu và báo cáo chính xác. Không lặp lại công việc đã xong, không tự chuyển sang giai đoạn kế tiếp.
```

## Prompt rà soát trước khi chuyển giai đoạn

```text
Đối chiếu phần vừa triển khai với prompt và đặc tả liên quan trong docs. Kiểm tra diff, luồng UI, API, schema/RLS, loading/error/empty state và tiêu chí nghiệm thu. Chạy các lệnh kiểm tra phù hợp đã có trong repo. Liệt kê từng tiêu chí là đạt/chưa đạt, sửa lỗi thuộc phạm vi phần này, cập nhật docs. Nếu còn blocker, nêu file, lỗi tái hiện, mức ảnh hưởng và cách gỡ; không tuyên bố hoàn tất khi còn lỗi quan trọng.
```

## Cách chạy bộ prompt

1. Dán Prompt 0 để khảo sát repo và xác nhận thứ tự triển khai thực tế.
2. Dán từng prompt tiếp theo theo thứ tự, mỗi lần chỉ làm một phần.
3. Sau mỗi phần, chạy Prompt rà soát trước khi sang phần sau.
4. Nếu phiên làm việc bị ngắt, dùng Prompt tiếp tục để AI đọc lại tiến độ và tiếp tục đúng chỗ.
5. Dùng Prompt 17 khi các luồng MVP đã tích hợp và Prompt 16 đã xử lý lỗi quan trọng.
