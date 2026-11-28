# Đặc tả mô hình hệ thống học TOEIC trực tuyến

- **Tên dự án:** TOEIC App Learning
- **Phiên bản:** 1.0 — 28/11/2026
- **Trạng thái:** Đề xuất cho MVP
- **Phạm vi đầu tiên:** TOEIC Listening & Reading, nền tảng web responsive

## 1. Tóm tắt sản phẩm

TOEIC App Learning là hệ thống tự học giúp người học xác định trình độ, học kiến thức nền, luyện theo từng Part, ôn câu sai và làm đề mô phỏng. Hệ thống lưu lịch sử học, phân tích điểm mạnh/yếu theo kỹ năng và gợi ý bước tiếp theo.

Mô hình kết hợp: (1) khóa học theo trình độ/mục tiêu với bài học ngắn, video hoặc bài đọc, từ vựng và ngữ pháp; (2) luyện tập thích ứng theo Part/chủ đề/độ khó; (3) thi mô phỏng có đồng hồ và báo cáo; (4) bảng điều khiển tiến độ học.

Hệ thống không phải đơn vị tổ chức thi TOEIC. Điểm trong sản phẩm là kết quả học tập hoặc điểm ước tính, không phải điểm chứng chỉ ETS.

## 2. Căn cứ tham khảo

TOEIC Listening & Reading có hai phần, mỗi phần 100 câu: Listening 45 phút và Reading 75 phút. Listening gồm Part 1–4; Reading gồm Part 5–7. Thời lượng làm bài là 120 phút; thời gian tại điểm thi khoảng 2,5 giờ khi tính thủ tục. [ETS: TOEIC Listening and Reading Test](https://www.ets.org/toeic/about/listening-reading.html)

| Nền tảng tham khảo | Mẫu hình đáng học | Áp dụng |
|---|---|---|
| ETS Official Learning and Preparation Course | Ba mô-đun từ cơ bản đến nâng cao, tình huống công sở, bài tập tương tác, báo cáo tự động, chỉ ra điểm mạnh/yếu. [ETS Preparation Materials](https://www.ets.org/toeic/test-takers/prepare.html) | Chia khóa học theo trình độ, dùng ngữ cảnh công việc, đánh giá cuối chặng. |
| ETS TOEIC Test App | Học đa thiết bị, câu hỏi và giải thích, bài thi thử, bảng điều khiển thời gian học/kết quả, nhắc học. [ETS Global TOEIC Test App](https://www.etsglobal.org/nc/en/content/toeic-test-application) | Đồng bộ tiến độ, có luyện từng phần và đề đủ thời gian; nhãn rõ “điểm ước tính”. |
| YBM ETS TOEIC BOOKS | Audio điều chỉnh tốc độ/lặp lại, chấm đề, chẩn đoán kỹ năng, từ vựng, bộ đếm giờ theo phần. [Google Play: ETS TOEIC BOOKS](https://play.google.com/store/apps/details?id=com.YBMSisa.ETSbook) | Player nghe tiện dụng, giữ lịch sử bài làm và luyện từ/câu sai. |
| TOEIC Test Pro | Nhà phát hành công bố lộ trình cá nhân, câu hỏi theo kỹ năng, lịch ôn và phân tích theo Part. Ứng dụng ghi rõ không được ETS chứng thực. [Google Play listing](https://play.google.com/store/apps/details?id=com.youredu.newtoeic) | Lấy cảm hứng từ cá nhân hóa và analytics, nhưng chỉ dùng nội dung tự tạo hoặc được cấp phép. |

**Nguyên tắc:** theo sát cấu trúc bài thi, giải thích mỗi câu, gợi ý bước học tiếp theo, đồng bộ đa thiết bị, phân biệt điểm luyện tập và điểm chính thức. Không sao chép câu hỏi, logo, audio, sách hoặc nội dung có bản quyền khi chưa được cấp phép.

## 3. Mục tiêu và phạm vi

### MVP

- Đăng ký/đăng nhập, đặt mục tiêu điểm và ngày dự thi dự kiến.
- Bài đánh giá đầu vào ngắn và kế hoạch học ban đầu.
- Khóa học nền tảng, luyện tập theo Part 1–7, danh sách câu sai/từ vựng.
- Đề luyện theo Part và bài thi mô phỏng L&R.
- Kết quả, thời gian, độ chính xác theo Part, xu hướng tiến bộ.
- Quản trị viên quản lý người dùng, khóa học, câu hỏi, media và đề thi.

### Ngoài MVP

Speaking & Writing; lớp trực tiếp; thu phí/cửa hàng khóa học; chấm nói bằng AI; ứng dụng native; cấp chứng chỉ hoặc tuyên bố kết quả tương đương ETS. Ưu tiên web responsive để kiểm chứng luồng học trước.

## 4. Vai trò người dùng

| Vai trò | Quyền chính |
|---|---|
| Khách | Xem giới thiệu, danh mục khóa học và nội dung mẫu công khai. |
| Học viên | Quản lý mục tiêu, học bài, luyện tập, làm bài thi, xem dữ liệu cá nhân. |
| Biên tập nội dung | Tạo/sửa khóa học, lesson, câu hỏi, lời giải và đề; gửi duyệt. |
| Quản trị viên | Quản lý user/role, duyệt và xuất bản nội dung, xem báo cáo tổng quan, cấu hình. |

Dùng phân quyền tối thiểu cần thiết. Biên tập viên không tự duyệt nội dung của mình trong quy trình xuất bản chuẩn.

## 5. Hành trình học viên

1. Khám phá hệ thống và cấu trúc TOEIC L&R.
2. Tạo tài khoản; nhập trình độ tự đánh giá, mục tiêu điểm, ngày thi và thời lượng học/ngày.
3. Làm placement test ngắn; kết quả chỉ là tham chiếu ban đầu.
4. Nhận kế hoạch dựa trên mục tiêu, điểm đầu vào và thời gian sẵn có.
5. Học bài ngắn, làm bài luyện, xem giải thích và lưu câu hỏi cần ôn.
6. Ôn câu sai/từ vựng đến hạn.
7. Làm bài luyện từng phần hoặc đề mô phỏng.
8. Xem báo cáo theo Part và nhóm kiến thức; điều chỉnh kế hoạch.

## 6. Yêu cầu chức năng

### FR-01 — Tài khoản và hồ sơ
- Đăng ký, đăng nhập, đăng xuất, đặt lại mật khẩu, xác minh email.
- Hồ sơ gồm tên hiển thị, mục tiêu điểm, ngày thi, thời lượng học/ngày và ngôn ngữ.
- Hỗ trợ xem trước với khách; cần tài khoản để lưu tiến độ.
- Có quy trình yêu cầu xuất/xóa dữ liệu theo chính sách.

### FR-02 — Danh mục khóa học
- Khóa học có cấp độ, mục tiêu gợi ý, thời lượng dự kiến, mô tả, trạng thái.
- Cấu trúc Course → Module → Lesson → Learning Activity.
- Lesson hỗ trợ văn bản, hình ảnh, audio/video, từ vựng, ngữ pháp và bài luyện.
- Lưu tiến độ/vị trí học gần nhất; tiếp tục từ lần trước.
- Trạng thái nội dung: nháp → chờ duyệt → xuất bản → lưu trữ.

### FR-03 — Luyện theo kỹ năng và Part
- Lọc theo Listening/Reading, Part 1–7, chủ đề, mức độ, loại câu, trạng thái.
- Luyện tập có thể phản hồi sau mỗi câu hoặc sau khi nộp.
- Listening hỗ trợ phát/lặp/tua theo cấu hình nội dung; Reading hỗ trợ passage đơn hoặc nhiều đoạn.
- Mỗi phản hồi gồm đáp án, lời giải, tag kỹ năng và tùy chọn lưu ôn tập.
- Quyền nghe lại/hiện transcript tuân theo giấy phép nội dung.

### FR-04 — Ôn tập
- Tự đưa câu sai vào danh sách ôn; người học có thể thêm/bỏ thủ công.
- Từ vựng gồm nghĩa, từ loại, ví dụ, ghi chú và audio nếu được cấp quyền.
- Lịch ôn dùng spaced repetition, ví dụ SM-2 hoặc quy tắc theo độ đúng và ngày ôn.
- Có phiên “ôn hôm nay”; lịch sử không mất khi câu hỏi được sửa.

### FR-05 — Đề thi và đồng hồ
- Ba chế độ: luyện từng câu; luyện theo Part với giờ tùy chọn; thi mô phỏng.
- Đề TOEIC L&R mặc định: Listening 100 câu/45 phút; Reading 100 câu/75 phút.
- Điều hướng câu, đánh dấu xem lại, tự lưu lựa chọn, nộp khi hết giờ.
- Có thể khóa tua/phát lại ở Listening theo cấu hình mô phỏng.
- Khi mất mạng, lưu tạm các lựa chọn và đồng bộ khi kết nối lại.
- Phiên đề/câu hỏi được gắn version để tái dựng kết quả cũ.
- Có xử lý rõ khi hết giờ, đóng tab hoặc xác nhận nộp.

### FR-06 — Chấm điểm và báo cáo
- Hiển thị đúng/sai/bỏ trống, thời gian, thời gian trung bình/câu và độ chính xác từng Part.
- Lưu xu hướng điểm qua các đề đã hoàn thành.
- Chỉ tính điểm TOEIC ước tính khi đề có bảng quy đổi đã hiệu chuẩn; nếu chưa có, chỉ báo cáo điểm thô/phần trăm đúng.
- Nhãn điểm ước tính luôn nêu rõ đây là kết quả luyện tập, không phải điểm chính thức.
- Khuyến nghị dựa trên dữ liệu, ví dụ “Part 5 — giới từ: 42% đúng trong 3 phiên gần nhất”.

### FR-07 — Kế hoạch học cá nhân
- Dựa trên mục tiêu, ngày thi, thời lượng học/ngày, placement và lịch sử.
- Ưu tiên nội dung nền chưa học, kỹ năng yếu, câu ôn đến hạn, rồi đến câu mới.
- Người học có thể đổi thứ tự hoặc bỏ qua; lưu mọi chỉnh sửa.
- Nêu lý do của từng khuyến nghị; điều chỉnh lại khi mục tiêu/ngày thi thay đổi.

### FR-08 — Quản trị nội dung
- CRUD khóa học/module/lesson/media/tag/question/option/passage/test form.
- Nhập câu hỏi hàng loạt qua CSV/JSON, báo lỗi theo dòng/câu.
- Duyệt, xem trước, xuất bản, lên lịch, hủy xuất bản và lưu trữ.
- Audit log lưu người sửa, thời gian, phiên bản trước/sau.
- Kiểm tra trước xuất bản: đáp án, media, giải thích, Part/type, quyền sử dụng.
- Chỉ admin được phân quyền mới gán role quản trị.

### FR-09 — Thông báo
- Email hoặc web push khi người dùng bật.
- Cho tùy chỉnh giờ/tần suất, giờ yên lặng và hủy đăng ký.
- Không gửi tiếp thị nếu chưa có đồng ý phù hợp.

### FR-10 — Báo cáo vận hành
- Số user hoạt động, hoàn thành khóa học, lượt làm đề, câu có tỷ lệ sai bất thường.
- Báo cáo tổng hợp; dữ liệu bài làm cá nhân chỉ mở cho vai trò được phân quyền.
- Không dùng kết quả luyện tập để cấp chứng chỉ hoặc quyết định tuyển dụng.

## 7. Mô hình nội dung

Mỗi câu hỏi cần có: Part 1–7; kỹ năng Listening/Reading; dạng câu; mức khó nội bộ 1–5; topic tags; stem; lựa chọn; đáp án; giải thích; tài nguyên ảnh/audio/transcript/passage; trạng thái; phiên bản; nguồn và quyền sử dụng.

Các dạng câu tiêu biểu: photograph, question-response, conversation, talk, incomplete sentence, text completion, single passage, multiple passage. Mức khó nội bộ chỉ dùng điều hướng, không đồng nhất band ETS.

Hoạt động trong lesson có thể là video/bài đọc, thẻ từ, mini lesson, bài luyện, quiz hoặc liên kết tới đề. Quy tắc hoàn tất cấu hình được: xem nội dung, đạt điểm tối thiểu, hoặc cả hai.

## 8. Mô hình dữ liệu khái niệm

~~~mermaid
erDiagram
    USER ||--o{ ENROLLMENT : joins
    COURSE ||--o{ ENROLLMENT : includes
    COURSE ||--|{ MODULE : contains
    MODULE ||--|{ LESSON : contains
    LESSON ||--o{ ACTIVITY : has
    QUESTION ||--o{ ANSWER_OPTION : offers
    PASSAGE ||--o{ QUESTION : contextualizes
    TEST_FORM ||--|{ TEST_ITEM : contains
    QUESTION ||--o{ TEST_ITEM : reused_as
    USER ||--o{ ATTEMPT : starts
    TEST_FORM ||--o{ ATTEMPT : used_by
    ATTEMPT ||--|{ RESPONSE : records
    QUESTION ||--o{ RESPONSE : answered_in
    USER ||--o{ REVIEW_ITEM : reviews
    QUESTION ||--o{ REVIEW_ITEM : scheduled
~~~

| Thực thể | Dữ liệu chính |
|---|---|
| User | id, email, password hash/identity provider, display name, role, status, created_at |
| LearnerProfile | user_id, target_score, exam_date, daily_minutes, self_assessed_level, locale |
| Course / Module / Lesson / Activity | cấp độ, thứ tự, nội dung, media, loại hoạt động, điều kiện hoàn tất |
| MediaAsset | storage key, mime type, duration, checksum, license_ref, access policy |
| Question / AnswerOption | Part, skill, type, difficulty, stem, explanation, option, correct flag, version, rights_ref |
| Passage | văn bản/media, dạng passage, version |
| TestForm / TestItem | mode, duration, scoring table version, version, thứ tự câu, section |
| Attempt | user, test form version, mode, started/submitted time, status, raw score, estimated score |
| Response | attempt, question version, selected option, correctness, answered_at, time_spent_ms |
| Enrollment / LessonProgress | user, course, status, percent, last lesson, updated_at |
| ReviewItem | user, question/word, due_at, interval, ease_factor, repetitions, state |
| StudyPlan / PlanTask | mục tiêu, lý do đề xuất, hạn, trạng thái |
| AuditLog | actor, action, entity, before/after, created_at |

**Ràng buộc:** Response phải tham chiếu phiên bản câu hỏi đã làm. Câu trắc nghiệm đã xuất bản có đúng một đáp án đúng, trừ dạng nhiều đáp án. Attempt có trạng thái in_progress/submitted/timed_out/abandoned. Email chuẩn hóa và duy nhất. Chính sách xóa tài khoản phải quy định cascade hoặc ẩn danh hóa.

## 9. Kiến trúc logic

MVP nên dùng modular monolith để giảm chi phí vận hành, sau này tách dịch vụ theo tải.

- **Frontend responsive:** trang công khai, khu vực học, lesson player, giao diện thi, dashboard và trang admin.
- **Backend API:** identity, catalog, question bank, attempts, scoring, analytics, study plan, notifications, admin.
- **Relational database:** tài khoản, nội dung, câu hỏi, bài làm, tiến độ.
- **Object storage + CDN:** audio, ảnh, video; truy cập có phân quyền.
- **Background jobs:** email, nhắc học, tổng hợp analytics, xử lý media và nhập nội dung.
- **Cache tùy tải:** dùng cho danh mục/cấu hình, không phải nguồn dữ liệu chính của bài làm.
- **Observability:** log có cấu trúc, lỗi, latency, jobs và audit.

### API sơ bộ

Dùng REST JSON, prefix /api/v1, phân trang danh sách lớn.

| Method | Endpoint | Mục đích |
|---|---|---|
| POST | /auth/register | Tạo tài khoản |
| GET | /catalog/courses | Tìm khóa học đã xuất bản |
| GET | /courses/{courseId} | Xem module/bài học |
| POST | /placement-attempts | Bắt đầu đánh giá đầu vào |
| GET | /practice/questions | Lấy câu theo bộ lọc |
| POST | /attempts | Tạo bài làm |
| PUT | /attempts/{attemptId}/responses/{questionId} | Lưu/tự lưu câu trả lời |
| POST | /attempts/{attemptId}/submit | Nộp và chấm bài |
| GET | /attempts/{attemptId}/report | Xem báo cáo |
| GET | /me/dashboard | Xem tiến độ và nội dung hôm nay |
| GET/POST/DELETE | /me/review-items | Quản lý danh sách ôn |
| CRUD | /admin/courses, /questions, /test-forms | Quản trị nội dung |

API bài làm phải xác nhận quyền sở hữu attempt. Nộp bài dùng idempotency để tránh chấm/lưu lặp.

## 10. Yêu cầu phi chức năng

- Responsive trên desktop/tablet/mobile; hỗ trợ bàn phím trong bài thi.
- Mục tiêu ban đầu: trang danh mục/báo cáo tải khoảng 2 giây; lưu đáp án trong 1 giây trên mạng ổn định. Cần kiểm chứng sau khi chọn hạ tầng.
- Đồng hồ dùng thời gian máy chủ đồng bộ; cảnh báo rõ khi API gián đoạn.
- Backup cơ sở dữ liệu; media có checksum; job nền retry an toàn.
- HTTPS, hash mật khẩu phù hợp, RBAC, rate limit đăng nhập, chống CSRF/XSS/SQL injection, kiểm tra upload, secrets ngoài mã nguồn.
- Thu thập dữ liệu tối thiểu, có chính sách lưu/xóa, hạn chế dữ liệu nhận diện trong log.
- Tương phản đủ, focus rõ, label cho điều khiển, audio player dùng bàn phím; không truyền đạt trạng thái chỉ bằng màu.
- Lưu nguồn/giấy phép media và câu hỏi; truy vết và gỡ nội dung có vấn đề.

## 11. Chỉ số sản phẩm

- Activation: hoàn tất placement hoặc buổi luyện đầu.
- Learning: ngày học/tuần, phút học, lesson hoàn tất, câu luyện.
- Improvement: thay đổi độ chính xác và điểm ước tính qua các đề tương đương.
- Retention: quay lại sau 7/30 ngày; hoàn thành kế hoạch.
- Content quality: câu bị báo lỗi, câu có giải thích, thời gian xử lý phản hồi.
- Reliability: autosave thành công, lỗi nộp bài, độ trễ tải câu/audio.

Không tối ưu streak/thông báo bằng cách gây áp lực người học.

## 12. Tiêu chí nghiệm thu MVP

1. Học viên đăng ký, đặt mục tiêu và mở lại tiến độ đã lưu.
2. Admin tạo khóa học; nội dung chỉ xuất bản sau duyệt.
3. Học viên luyện được Part 1–7, xem đáp án/giải thích và danh sách câu sai.
4. Đề mô phỏng có cấu trúc/timing cấu hình; đáp án tự lưu trong điều kiện mạng bình thường.
5. Nộp/hết giờ tạo báo cáo đúng/sai/bỏ trống, thời gian và độ chính xác theo Part.
6. Dashboard có tiến độ, lịch sử bài làm và khuyến nghị dựa trên dữ liệu.
7. Điểm luyện tập được ghi rõ, không giả lập chứng chỉ ETS.
8. Học viên không xem dữ liệu người khác; thao tác admin được ghi audit log.

## 13. Lộ trình phát triển

| Giai đoạn | Phạm vi |
|---|---|
| 0 — Chốt sản phẩm | Chọn stack, nhóm người học, nội dung/quyền, quy tắc điểm ước tính và luồng thiết kế. |
| 1 — MVP học/luyện | Tài khoản, khóa học, lesson, Part 1–7, câu sai, dashboard, quản trị nội dung. |
| 2 — Thi thử | Đề phiên bản hóa, đồng hồ, autosave, nộp bài, báo cáo theo Part, hiệu chuẩn điểm. |
| 3 — Cá nhân hóa | Placement, kế hoạch học, spaced repetition, nhắc học tùy chọn, xu hướng. |
| 4 — Mở rộng | Lớp/giảng viên, Speaking & Writing, native app, nội dung ngoại tuyến sau khi xác thực nhu cầu. |

## 14. Quyết định cần chốt trước khi triển khai

- Người học là cá nhân công khai hay học viên thuộc một trường/doanh nghiệp?
- Có cần giảng viên/lớp học trong bản đầu?
- Miễn phí nội bộ hay dự kiến thu phí về sau?
- Nội dung do nhóm tự biên soạn, mua quyền hay nhập từ tài liệu được cấp phép?
- Stack và nơi triển khai.
- Có cần Google/Microsoft SSO, tích hợp LMS hoặc SCORM?
- Ai chịu trách nhiệm kiểm chuẩn bảng quy đổi điểm ước tính?

## Nguồn tham khảo

1. ETS, [About the TOEIC Listening and Reading Test](https://www.ets.org/toeic/about/listening-reading.html)
2. ETS, [TOEIC Test Preparation Materials](https://www.ets.org/toeic/test-takers/prepare.html)
3. ETS Global, [Discover the TOEIC Test App](https://www.etsglobal.org/nc/en/content/toeic-test-application)
4. YBM, [ETS TOEIC BOOKS app listing](https://play.google.com/store/apps/details?id=com.YBMSisa.ETSbook)
5. TOEIC Test Pro publisher, [Google Play listing](https://play.google.com/store/apps/details?id=com.youredu.newtoeic) — tham khảo tính năng công khai; listing nêu rõ ứng dụng không được ETS chứng thực.
