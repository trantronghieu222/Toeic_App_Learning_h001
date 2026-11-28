# Đặc tả chức năng hệ thống TOEIC E-Learning

**Mã tài liệu:** TOEIC-FS-001  
**Phiên bản:** 1.0  
**Ngày:** 28/11/2026  
**Phạm vi:** Website học và luyện thi TOEIC Listening & Reading  
**Đối tượng đọc:** Chủ sản phẩm, thiết kế, phát triển, kiểm thử, quản trị nội dung

## 1. Mục đích tài liệu

Tài liệu này mô tả cách từng chức năng của hệ thống TOEIC E-Learning cần hoạt động để nhóm sản phẩm có thể thiết kế giao diện, xây dựng dữ liệu/API và nghiệm thu. Mỗi chức năng gồm vai trò tham gia, điều kiện, dữ liệu vào/ra, luồng chính, quy tắc nghiệp vụ, xử lý ngoại lệ và tiêu chí nghiệm thu.

Sản phẩm ở giai đoạn đầu là nền tảng tự học TOEIC Listening & Reading (L&R), chạy trên trình duyệt và thích ứng với điện thoại. Hệ thống phục vụ học tập, luyện tập và thi mô phỏng; không đăng ký thi thật, không cấp chứng chỉ và không đại diện ETS.

## 2. Căn cứ định dạng và tham khảo sản phẩm

TOEIC L&R có 200 câu trắc nghiệm: Listening 100 câu trong 45 phút, gồm Part 1–4; Reading 100 câu trong 75 phút, gồm Part 5–7. Thời lượng làm bài là 120 phút. Thông tin định dạng được đối chiếu với [ETS](https://www.ets.org/toeic/about/listening-reading.html).

Đặc tả tham khảo các mẫu sản phẩm công khai từ [khóa học TOEIC của ETS](https://www.ets.org/toeic/test-takers/prepare.html), [TOEIC Test App của ETS Global](https://www.etsglobal.org/nc/en/content/toeic-test-application), [ứng dụng ETS TOEIC BOOKS của YBM](https://play.google.com/store/apps/details?id=com.YBMSisa.ETSbook) và [TOEIC Test Pro](https://play.google.com/store/apps/details?id=com.youredu.newtoeic). Các điểm áp dụng gồm: học theo cấp độ, tình huống công sở, giải thích đáp án, bài thi có giờ, lịch ôn, phân tích theo Part và đồng bộ tiến độ. Chỉ sử dụng nội dung do hệ thống tự biên soạn hoặc đã được cấp phép.

## 3. Thuật ngữ và vai trò

### 3.1 Thuật ngữ

- **Part:** một trong bảy dạng phần của bài thi TOEIC L&R.
- **Question Bank:** kho câu hỏi đã được phân loại, kiểm duyệt và phiên bản hóa.
- **Attempt:** một lượt làm bài của học viên.
- **Test Form:** một đề thi đã chốt danh sách và thứ tự câu hỏi.
- **Điểm thô:** số câu đúng hoặc phần trăm đúng.
- **Điểm ước tính:** dải điểm tham khảo được quy đổi từ đề đã hiệu chuẩn; không phải điểm ETS.
- **Lesson Progress:** trạng thái học của một học viên trên một bài học.
- **Review Item:** câu hỏi hoặc từ vựng được lên lịch ôn lại.

### 3.2 Vai trò

| Vai trò | Quyền |
|---|---|
| Khách | Xem giới thiệu, danh mục và nội dung mẫu công khai. |
| Học viên | Học, luyện tập, làm đề, lưu câu sai, xem tiến độ của chính mình. |
| Biên tập viên | Tạo và sửa nội dung; gửi nội dung để duyệt; không tự xuất bản nội dung của mình. |
| Quản trị viên | Quản lý tài khoản/role, duyệt nội dung, cấu hình đề, xem báo cáo tổng hợp và nhật ký. |

## 4. Quy tắc dùng chung

1. Mọi dữ liệu học tập gắn với user đã đăng nhập; API phải kiểm tra quyền sở hữu bản ghi.
2. Câu hỏi và đề được lưu theo version. Cập nhật câu không làm thay đổi kết quả của Attempt cũ.
3. Câu hỏi đã xuất bản phải có Part, loại câu, đáp án, giải thích, nguồn/quyền sử dụng và trạng thái hợp lệ.
4. Giao diện phân biệt rõ: luyện tập, bài kiểm tra có giờ, thi mô phỏng; luôn ghi rõ trạng thái điểm ước tính.
5. Thao tác lưu câu trả lời và nộp bài phải chống ghi lặp khi trình duyệt gửi lại yêu cầu.
6. Lỗi mạng phải thông báo trạng thái đồng bộ; không báo “đã lưu” trước khi dữ liệu được xác nhận hoặc được ghi vào bộ lưu cục bộ an toàn.
7. Giao diện hỗ trợ bàn phím, focus nhìn thấy được và không dùng màu sắc làm dấu hiệu duy nhất.

## 5. Đặc tả chức năng

### FR-01 — Đăng ký, đăng nhập và phiên truy cập

**Mục tiêu:** tạo tài khoản an toàn để lưu khóa học, lượt làm bài và kế hoạch cá nhân.

**Tác nhân:** khách, học viên.  
**Điều kiện trước:** email chưa được dùng; hệ thống gửi email hoạt động nếu bật xác minh.  
**Dữ liệu vào:** tên hiển thị, email, mật khẩu; hoặc thông tin từ nhà cung cấp đăng nhập nếu SSO được bật.  
**Dữ liệu ra:** user, phiên đăng nhập, trạng thái xác minh email.

**Luồng chính:**
1. Người dùng mở form đăng ký, nhập email, tên và mật khẩu.
2. Hệ thống chuẩn hóa email, kiểm tra định dạng và chính sách mật khẩu.
3. Hệ thống tạo tài khoản ở trạng thái chưa xác minh nếu có xác minh email.
4. Hệ thống gửi liên kết xác minh; người dùng mở liên kết còn hạn.
5. Hệ thống xác minh tài khoản và tạo phiên hoặc đưa về màn hình đăng nhập.
6. Khi đăng nhập, hệ thống kiểm tra thông tin xác thực, trạng thái tài khoản và cấp phiên có thời hạn.

**Quy tắc và ngoại lệ:**
- Email không phân biệt chữ hoa/chữ thường và phải duy nhất.
- Mật khẩu được băm bằng thuật toán phù hợp; không lưu mật khẩu dạng rõ.
- Sai thông tin nhiều lần sẽ kích hoạt rate limit và thông báo chung, không tiết lộ email có tồn tại hay không.
- Liên kết hết hạn có thể yêu cầu gửi lại; liên kết đã dùng không dùng lại được.
- Tài khoản bị khóa không tạo phiên.
- Đăng xuất thu hồi phiên hiện tại; “đăng xuất khỏi mọi thiết bị” thu hồi toàn bộ phiên.

**Tiêu chí nghiệm thu:**
- Given email mới hợp lệ, when đăng ký, then tài khoản được tạo và email xác minh được gửi nếu cấu hình bật.
- Given email đã tồn tại, when đăng ký, then hệ thống từ chối tạo trùng và không lộ dữ liệu nhạy cảm.
- Given thông tin sai, when đăng nhập vượt ngưỡng, then rate limit áp dụng.
- Given tài khoản đã khóa, when đăng nhập, then không tạo phiên và hiển thị thông báo phù hợp.

### FR-02 — Hồ sơ học viên và mục tiêu

**Mục tiêu:** lưu mục tiêu để cá nhân hóa kế hoạch và dashboard.

**Tác nhân:** học viên.  
**Điều kiện trước:** đã đăng nhập.  
**Dữ liệu vào:** trình độ tự đánh giá, mục tiêu điểm, ngày thi dự kiến, số phút học mỗi ngày, múi giờ/ngôn ngữ.  
**Dữ liệu ra:** Learner Profile và kế hoạch được tạo/cập nhật.

**Luồng chính:**
1. Học viên vào trang thiết lập mục tiêu.
2. Hệ thống tải hồ sơ hiện có; hồ sơ mới được yêu cầu hoàn thành trước khi tạo kế hoạch.
3. Học viên nhập hoặc điều chỉnh các trường.
4. Hệ thống kiểm tra miền giá trị và lưu hồ sơ.
5. Hệ thống cập nhật kế hoạch học nếu ngày thi, mục tiêu hoặc thời lượng học thay đổi.
6. Dashboard hiển thị mục tiêu, ngày thi và tiến độ.

**Quy tắc và ngoại lệ:**
- Điểm mục tiêu phải thuộc thang tham khảo 10–990 và bước hợp lệ 5 điểm; có thể để trống.
- Ngày thi không bắt buộc; nếu có phải là ngày hiện tại hoặc trong tương lai.
- Thời lượng học/ngày cho phép 5–300 phút.
- Thay đổi mục tiêu không xóa lịch sử bài làm.
- Hồ sơ chỉ chính chủ và admin hỗ trợ được phân quyền mới xem/sửa.

**Tiêu chí nghiệm thu:**
- Given học viên đã đăng nhập, when lưu mục tiêu hợp lệ, then hồ sơ được lưu và hiển thị lại sau khi tải trang.
- Given giá trị ngoài miền hợp lệ, when lưu, then hệ thống báo lỗi tại trường tương ứng và không lưu dữ liệu sai.
- Given cập nhật mục tiêu, when dashboard mở lại, then kế hoạch có phiên bản mới và lịch sử cũ vẫn còn.

### FR-03 — Danh mục khóa học và tìm kiếm

**Mục tiêu:** giúp học viên tìm khóa học phù hợp với trình độ và mục tiêu.

**Tác nhân:** khách, học viên.  
**Dữ liệu vào:** từ khóa, cấp độ, kỹ năng, Part, trạng thái đăng ký, sắp xếp.  
**Dữ liệu ra:** danh sách khóa học đã xuất bản, metadata và phân trang.

**Luồng chính:**
1. Người dùng mở danh mục khóa học.
2. Hệ thống chỉ truy vấn khóa học đã xuất bản và đang khả dụng.
3. Người dùng tìm theo từ khóa hoặc bộ lọc.
4. Hệ thống trả danh sách phù hợp kèm cấp độ, mô tả, thời lượng, kỹ năng và tiến độ cá nhân.
5. Người dùng mở trang chi tiết, xem modules, yêu cầu và nội dung mẫu.
6. Học viên chọn bắt đầu/tiếp tục; khách được yêu cầu đăng nhập nếu cần lưu tiến độ.

**Quy tắc và ngoại lệ:**
- Kết quả phân trang, thứ tự ổn định khi chuyển trang.
- Bộ lọc có thể kết hợp; bộ lọc rỗng không áp điều kiện.
- Khóa lưu trữ hoặc nháp không xuất hiện với học viên.
- Không tìm thấy kết quả thì hiện trạng thái rỗng và gợi ý xóa bộ lọc.
- Dữ liệu tiến độ chỉ thêm cho chính học viên hiện tại.

**Tiêu chí nghiệm thu:**
- Given khóa học ở trạng thái nháp, when học viên tìm kiếm, then khóa không xuất hiện.
- Given bộ lọc Part 5 và cấp độ, when áp dụng, then mỗi kết quả khớp cả hai tiêu chí.
- Given danh mục rỗng, then người dùng nhìn thấy trạng thái rỗng có hướng dẫn.

### FR-04 — Đánh giá trình độ đầu vào

**Mục tiêu:** ước lượng mức hiện tại để sắp thứ tự nội dung học, không cấp điểm chứng chỉ.

**Tác nhân:** học viên.  
**Điều kiện trước:** đã đăng nhập; bài placement đang mở.  
**Dữ liệu vào:** câu trả lời, thời gian, lựa chọn bắt đầu/bỏ qua.  
**Dữ liệu ra:** điểm thô, kết quả theo kỹ năng/Part, nhóm nội dung gợi ý.

**Luồng chính:**
1. Học viên đọc hướng dẫn và chọn bắt đầu.
2. Hệ thống tạo Placement Attempt với bộ câu hỏi/version đã chốt.
3. Học viên trả lời; lựa chọn được lưu sau mỗi câu.
4. Học viên nộp hoặc hết thời gian nếu bài có giờ.
5. Hệ thống chấm và tạo báo cáo theo Part/kỹ năng.
6. Hệ thống đưa ra gợi ý khóa học ban đầu; học viên có thể làm lại sau khoảng nghỉ hoặc bỏ qua.

**Quy tắc và ngoại lệ:**
- Placement không tính vào xu hướng điểm thi thử nếu không được cấu hình rõ.
- Không hiển thị điểm ước tính TOEIC trừ khi bài placement đã được hiệu chuẩn cho mục tiêu đó.
- Mất kết nối giữ lựa chọn cục bộ; khi kết nối lại phải báo đồng bộ thành công/thất bại.
- Một bài chỉ tạo một kết quả cuối; submit idempotent.

**Tiêu chí nghiệm thu:**
- Given placement attempt hợp lệ, when nộp, then hệ thống chấm theo đúng version câu hỏi.
- Given học viên chưa làm placement, then dashboard vẫn hoạt động và cho phép tự chọn khóa.
- Given kết quả placement, then giao diện ghi rõ đây là đánh giá tham khảo.

### FR-05 — Học khóa học, lesson và lưu tiến độ

**Mục tiêu:** cho phép học viên học nội dung có cấu trúc và quay lại đúng vị trí.

**Tác nhân:** học viên, khách xem thử.  
**Điều kiện trước:** khóa học/bài học đã xuất bản; học viên có quyền truy cập.  
**Dữ liệu vào:** mở lesson, thao tác video/audio, hoàn thành activity, trả lời quiz nhúng.  
**Dữ liệu ra:** Lesson Progress, vị trí tiếp tục, trạng thái hoàn thành.

**Luồng chính:**
1. Học viên mở khóa học và chọn module/lesson.
2. Hệ thống tải nội dung đúng version, quyền truy cập và tài nguyên media.
3. Người học xem/nghe/đọc và thực hiện các activity.
4. Hệ thống tự lưu vị trí media định kỳ và trạng thái activity.
5. Khi đạt completion rule, lesson chuyển thành hoàn thành.
6. Hệ thống cập nhật phần trăm module/khóa học và đề xuất lesson kế tiếp.

**Quy tắc và ngoại lệ:**
- Completion rule cấu hình theo lesson: xem nội dung, hoàn thành activity, đạt ngưỡng quiz hoặc kết hợp.
- Tiến độ video không được tính khi tab không hoạt động nếu cấu hình nội dung yêu cầu theo dõi thời gian học.
- Tải media lỗi có nút thử lại; người học vẫn xem được phần văn bản nếu có.
- Mỗi user/course/lesson có một tiến độ hiện hành; lịch sử hoàn thành có thể giữ nhiều lần.
- Khách chỉ xem nội dung preview, không ghi tiến độ.

**Tiêu chí nghiệm thu:**
- Given học viên xem một phần lesson rồi thoát, when mở lại, then lesson mở gần vị trí cuối đã lưu.
- Given chưa đạt completion rule, then lesson không được đánh dấu hoàn thành.
- Given đạt completion rule, then module và khóa học cập nhật tiến độ nhất quán.

### FR-06 — Luyện câu hỏi theo Part

**Mục tiêu:** luyện độc lập một kỹ năng, dạng câu hoặc nhóm kiến thức.

**Tác nhân:** học viên.  
**Điều kiện trước:** có câu hỏi đã duyệt và còn khả dụng.  
**Dữ liệu vào:** Part, độ khó, chủ đề, số câu, trạng thái câu hỏi, tùy chọn phản hồi.  
**Dữ liệu ra:** Practice Attempt, câu trả lời, phản hồi, lịch sử luyện.

**Luồng chính:**
1. Học viên chọn Listening/Reading, Part, bộ lọc và số câu.
2. Hệ thống lấy câu đủ tiêu chí, tránh câu không còn quyền sử dụng.
3. Học viên nghe/đọc, chọn đáp án và chuyển câu.
4. Theo cấu hình, hệ thống phản hồi sau từng câu hoặc sau khi kết thúc.
5. Học viên xem đáp án, giải thích, transcript nếu được phép và nhóm kỹ năng.
6. Hệ thống lưu kết quả, thời gian, câu sai và cập nhật analytics.

**Quy tắc và ngoại lệ:**
- Không lặp lại câu vừa làm trong cùng phiên trừ khi người học bật ôn lại.
- Với câu dùng chung passage/audio, hệ thống không tách passage khỏi các câu phụ thuộc.
- Nếu số câu đạt bộ lọc ít hơn yêu cầu, hiển thị số câu thực tế trước khi bắt đầu.
- Gửi phản hồi câu hỏi lỗi tạo report cho admin nhưng không sửa đáp án trực tiếp.
- Câu bị gỡ trong lúc phiên đang chạy vẫn giữ snapshot ở attempt đang mở nếu quyền cho phép; nếu cần gỡ khẩn cấp, attempt bị dừng và thông báo lý do.

**Tiêu chí nghiệm thu:**
- Given chọn Part 3, then chỉ trả câu Part 3 và các câu gắn conversation tương ứng.
- Given chọn phản hồi sau câu, when trả lời, then hiện đúng/sai và giải thích sau khi xác nhận.
- Given phiên hoàn tất, then lịch sử hiển thị số câu, accuracy và thời gian.

### FR-07 — Từ vựng và danh sách ôn tập

**Mục tiêu:** giúp học viên quay lại câu sai và từ vựng vào thời điểm phù hợp.

**Tác nhân:** học viên.  
**Dữ liệu vào:** thêm/bỏ câu, lưu từ, đánh giá mức nhớ, ghi chú.  
**Dữ liệu ra:** Review Item, lịch đến hạn, trạng thái đã nhớ/chưa nhớ.

**Luồng chính:**
1. Từ kết quả luyện hoặc lesson, học viên chọn “Lưu để ôn”.
2. Hệ thống tạo Review Item gắn với user và version câu/từ.
3. Trang Ôn tập hiển thị mục đến hạn, quá hạn, đã nhớ và bộ lọc.
4. Học viên trả lời lại hoặc tự đánh giá từ vựng.
5. Hệ thống cập nhật lịch ôn dựa trên đúng/sai và độ nhớ.
6. Dashboard đưa số mục đến hạn vào nhiệm vụ hôm nay.

**Quy tắc và ngoại lệ:**
- Câu sai có thể tự thêm theo tùy chọn học viên; không tạo bản trùng cho cùng user và version.
- Xóa khỏi Review không xóa lịch sử câu trả lời.
- Nếu nội dung gốc bị gỡ, item hiển thị “nội dung không còn khả dụng” và cho phép xóa khỏi danh sách.
- Lịch ôn hiển thị theo múi giờ user.
- Người học có thể sửa nghĩa/ghi chú cá nhân, không sửa nội dung gốc.

**Tiêu chí nghiệm thu:**
- Given một câu sai, when chọn lưu ôn, then câu xuất hiện trong danh sách cá nhân.
- Given ôn đúng/sai, then ngày ôn tiếp theo được cập nhật theo thuật toán.
- Given một câu đã có trong danh sách, when lưu lại, then không tạo mục trùng.

### FR-08 — Quản lý ngân hàng câu hỏi và nội dung

**Mục tiêu:** đảm bảo nội dung có cấu trúc, kiểm duyệt và truy nguyên quyền sử dụng.

**Tác nhân:** biên tập viên, quản trị viên.  
**Điều kiện trước:** tài khoản có quyền nội dung.  
**Dữ liệu vào:** stem, Part, skill, type, options, key, explanation, passage/media, tags, source/license.  
**Dữ liệu ra:** Question version, trạng thái duyệt, audit log.

**Luồng chính:**
1. Biên tập viên tạo câu hoặc nhập hàng loạt CSV/JSON.
2. Hệ thống kiểm tra schema, media, đáp án, Part/type và nguồn quyền.
3. Nội dung ở trạng thái nháp; biên tập viên xem trước trong giao diện như học viên.
4. Biên tập viên gửi duyệt.
5. Người duyệt kiểm tra chất lượng, bản quyền và lời giải; chấp thuận hoặc trả về kèm lý do.
6. Khi xuất bản, hệ thống tạo immutable version mới và đưa câu vào bộ lọc/đề phù hợp.
7. Mọi chỉnh sửa tiếp theo tạo version mới; có thể hủy xuất bản khẩn cấp.

**Quy tắc và ngoại lệ:**
- Trắc nghiệm đơn phải có đúng một đáp án đúng; multiple-select phải khai báo rõ.
- Passage/audio/image được tham chiếu bằng asset ID và kiểm tra quyền truy cập.
- CSV lỗi phải báo số dòng, trường và nguyên nhân; không nhập một phần âm thầm.
- Biên tập viên không phê duyệt nội dung do chính mình tạo/sửa.
- Xóa mềm; không xóa vật lý nếu đã được dùng trong Attempt.
- Ghi nguồn/license/expiry; hết quyền sử dụng sẽ chặn tạo phiên mới và phát cảnh báo admin.

**Tiêu chí nghiệm thu:**
- Given câu thiếu đáp án hoặc nguồn quyền, when gửi duyệt, then hệ thống chặn và chỉ rõ lỗi.
- Given nội dung được duyệt, when xuất bản, then version mới có thể chọn trong bài luyện.
- Given câu đã dùng trong Attempt, when sửa câu, then Attempt cũ vẫn dùng version trước.
- Given import có một dòng lỗi, then báo lỗi theo dòng và không bỏ qua im lặng.

### FR-09 — Tạo đề, cấu hình bài thi và xuất bản

**Mục tiêu:** cho admin/biên tập viên cấu hình đề luyện và đề mô phỏng nhất quán.

**Tác nhân:** biên tập viên, admin.  
**Dữ liệu vào:** tên đề, mode, sections, câu hỏi/version, thứ tự, thời lượng, quy tắc nghe lại, bảng quy đổi điểm.  
**Dữ liệu ra:** Test Form version, trạng thái, blueprint và preview.

**Luồng chính:**
1. Biên tập viên tạo đề thủ công hoặc theo blueprint.
2. Hệ thống kiểm tra số lượng câu, Part, section, media, trùng lặp và quyền.
3. Biên tập viên xem thử đề dưới vai trò học viên.
4. Admin duyệt cấu hình và xuất bản.
5. Hệ thống khóa version đề và phân phối cho học viên.
6. Khi chỉnh sửa, tạo version mới; đề cũ vẫn tồn tại nếu có Attempt.

**Quy tắc và ngoại lệ:**
- Blueprint mô phỏng TOEIC L&R mặc định có 100 câu Listening/45 phút và 100 câu Reading/75 phút.
- Có thể tạo đề ngắn nếu ghi rõ “luyện tập”, không gắn nhãn thi mô phỏng đầy đủ.
- Không dùng câu hỏi thiếu quyền hoặc đã hết hạn license.
- Randomization chỉ được dùng nếu logic passage/audio và bảng điểm còn hợp lệ.
- Score table version phải gắn vào Test Form để kết quả tái lập.

**Tiêu chí nghiệm thu:**
- Given đề mô phỏng thiếu Part hoặc số câu, then không thể xuất bản.
- Given đề đủ điều kiện, then preview hiển thị đúng section, timer và thứ tự.
- Given đề đã có Attempt, when tạo sửa đổi, then hệ thống tạo version khác, không ghi đè version cũ.

### FR-10 — Thi mô phỏng, đồng hồ và tự lưu

**Mục tiêu:** mô phỏng thời lượng và quy tắc làm bài có cấu hình, tránh mất câu trả lời.

**Tác nhân:** học viên.  
**Điều kiện trước:** đề đã xuất bản, học viên đủ quyền, chưa có Attempt đang mở cùng đề nếu giới hạn.  
**Dữ liệu vào:** lựa chọn đáp án, điều hướng, đánh dấu xem lại, yêu cầu nộp.  
**Dữ liệu ra:** Attempt và Response, trạng thái timer, kết quả nộp.

**Luồng chính:**
1. Học viên xem hướng dẫn, thời lượng, số câu và xác nhận bắt đầu.
2. Backend tạo Attempt, lưu started_at và end_at theo giờ máy chủ.
3. Giao diện tải section/câu; trạng thái câu: chưa trả lời, đã trả lời, đánh dấu xem lại.
4. Mỗi lựa chọn được gửi tự động; UI hiển thị trạng thái lưu.
5. Học viên chuyển phần theo quy tắc đề; timer luôn đồng bộ với end_at.
6. Học viên xem tổng quan, nộp bài; hoặc hệ thống tự nộp khi hết giờ.
7. Backend khóa Attempt, chấm một lần và chuyển tới báo cáo.

**Quy tắc và ngoại lệ:**
- Timer dựa trên giờ máy chủ, không tăng lại khi refresh.
- Autosave gửi theo từng câu và có idempotency key/version.
- Nếu mạng mất, câu trả lời được đánh dấu “chưa đồng bộ”; có nút thử lại và không tự báo đã lưu.
- Mất mạng kéo dài không dừng đồng hồ mô phỏng; hướng dẫn trước bài phải nói rõ điều này.
- Hết giờ, backend nhận trạng thái timed_out và chấm các câu đã đồng bộ; câu còn cục bộ không được khẳng định là đã nhận.
- Chính sách resume theo mode: luyện tập được tiếp tục; thi mô phỏng full có thể tiếp tục trong thời hạn cấu hình.
- Rời trang có cảnh báo; không thể sửa Response sau khi Attempt đã submitted.

**Tiêu chí nghiệm thu:**
- Given Attempt đang chạy, when refresh, then thời gian còn lại không bị đặt lại.
- Given trả lời câu và mạng ổn định, then trạng thái “đã lưu” chỉ hiện sau xác nhận server.
- Given bấm nộp hai lần, then chỉ có một kết quả chốt.
- Given hết giờ, then Attempt tự khóa và chuyển trạng thái timed_out.
- Given Attempt đã nộp, when gửi sửa Response, then backend từ chối.

### FR-11 — Chấm điểm và báo cáo học tập

**Mục tiêu:** chuyển bài làm thành phản hồi rõ ràng và hành động học tiếp theo.

**Tác nhân:** học viên; admin xem báo cáo tổng hợp.  
**Dữ liệu vào:** Response đã chốt, đáp án đúng version, thời gian, cấu hình điểm.  
**Dữ liệu ra:** điểm thô, tỷ lệ đúng, phân tích Part/type, điểm ước tính nếu đủ chuẩn.

**Luồng chính:**
1. Hệ thống chấm Response theo answer key của question version.
2. Hệ thống tính correct/incorrect/omitted, accuracy, thời gian tổng và trung bình.
3. Hệ thống phân nhóm kết quả theo Listening/Reading, Part, topic và question type.
4. Nếu Test Form gắn score table hợp lệ, hệ thống tính dải điểm ước tính.
5. Báo cáo chỉ ra nhóm mạnh/yếu và đề xuất bài học/luyện phù hợp.
6. Học viên có thể mở review từng câu và quay lại câu sai.

**Quy tắc và ngoại lệ:**
- Điểm thô phải tái lập từ Response và answer key version.
- Không tính điểm ước tính nếu chưa có score table đã hiệu chuẩn cho bộ đề.
- Hiển thị điểm ước tính là dải hoặc giá trị tham khảo; không dùng nhãn “official score”.
- Nếu admin sửa đáp án vì lỗi sau khi có Attempt, cần quy trình regrade có audit log và thông báo.
- Báo cáo cá nhân chỉ chính chủ và vai trò hỗ trợ được phân quyền xem được.
- Câu bị bỏ trống được phân biệt với câu sai.

**Tiêu chí nghiệm thu:**
- Given số câu đúng/sai/bỏ trống, then báo cáo tổng và từng Part cộng đúng bằng tổng câu.
- Given đề không có score table, then không hiển thị điểm TOEIC quy đổi.
- Given Attempt hoàn tất, then người học xem lại được lựa chọn và lời giải version đã làm.
- Given regrade được cấp quyền, then lịch sử điểm cũ/mới và người thực hiện được ghi nhận.

### FR-12 — Dashboard, kế hoạch học và gợi ý

**Mục tiêu:** biến kết quả học thành danh sách hành động khả thi mỗi ngày.

**Tác nhân:** học viên.  
**Dữ liệu vào:** mục tiêu hồ sơ, tiến độ lesson, analytics, Review Item, lịch sử bài thi.  
**Dữ liệu ra:** kế hoạch tuần/ngày, nhiệm vụ hôm nay, tiến độ và lý do gợi ý.

**Luồng chính:**
1. Dashboard tổng hợp mục tiêu, ngày thi, tiến độ, thời gian học, điểm/accuracy gần đây và mục ôn đến hạn.
2. Bộ lập kế hoạch tạo nhiệm vụ theo quỹ phút học.
3. Ưu tiên: ôn đến hạn; lesson bắt buộc chưa học; nhóm kỹ năng yếu; luyện mới.
4. Mỗi nhiệm vụ cho biết thời lượng và lý do được đề xuất.
5. Học viên hoàn thành, bỏ qua, đổi thứ tự hoặc điều chỉnh thời lượng.
6. Hệ thống ghi lại lựa chọn và tạo lại kế hoạch khi mục tiêu/thời gian thay đổi.

**Quy tắc và ngoại lệ:**
- Gợi ý phải dựa trên dữ liệu có sẵn, không tuyên bố dự đoán điểm chắc chắn.
- Nếu chưa có đủ dữ liệu, dùng lộ trình mặc định theo khóa học và nói rõ đây là kế hoạch khởi đầu.
- Kế hoạch không được tự xóa task do user đã đánh dấu hoàn thành.
- Mục tiêu quá gần so với ngày thi không tạo cam kết không thực tế; thông báo cần học viên điều chỉnh.
- Học viên có thể tắt cá nhân hóa và dùng danh mục thủ công.

**Tiêu chí nghiệm thu:**
- Given Review Item đến hạn, then dashboard hiển thị nhiệm vụ ôn.
- Given chưa có lịch sử học, then dashboard có kế hoạch bắt đầu mặc định.
- Given học viên đổi ngày thi, then lịch tương lai được tính lại, task đã hoàn thành vẫn còn.
- Given khuyến nghị, then có lý do dễ hiểu như accuracy theo Part và số phiên tham chiếu.

### FR-13 — Thông báo và nhắc học

**Mục tiêu:** nhắc học theo lựa chọn của người dùng, không gây spam.

**Tác nhân:** học viên; dịch vụ gửi email/web push.  
**Dữ liệu vào:** kênh, thời gian, múi giờ, tần suất, trạng thái opt-in.  
**Dữ liệu ra:** notification, delivery status, lịch gửi.

**Luồng chính:**
1. Học viên bật email hoặc push và chọn khung giờ/tần suất.
2. Hệ thống xác minh kênh và lưu consent.
3. Job nền tìm user có nhắc đến hạn, kiểm tra giờ yên lặng và trạng thái opt-in.
4. Hệ thống gửi nội dung ngắn có liên kết quay lại task.
5. Kết quả gửi được ghi nhận; dashboard không phụ thuộc vào việc email gửi thành công.
6. Học viên tắt nhắc hoặc hủy đăng ký; thay đổi có hiệu lực ngay.

**Quy tắc và ngoại lệ:**
- Mặc định không bật thông báo tiếp thị.
- Giới hạn tần suất, không gửi trùng cùng task trong một chu kỳ.
- Lỗi nhà cung cấp được retry có giới hạn; email không hợp lệ sẽ ngừng retry.
- Múi giờ lấy từ hồ sơ; giờ yên lặng được tôn trọng.
- Lưu timestamp, kênh, trạng thái consent và lịch sử gửi tối thiểu cần thiết.

**Tiêu chí nghiệm thu:**
- Given opt-in tắt, then không gửi nhắc học.
- Given giờ yên lặng, then job trì hoãn tới khung phù hợp.
- Given user hủy đăng ký, then thông báo tiếp theo không được gửi.
- Given nhà cung cấp lỗi tạm thời, then retry không tạo tin nhắn trùng.

### FR-14 — Quản lý người dùng, phân quyền và kiểm duyệt

**Mục tiêu:** vận hành nội dung và tài khoản có kiểm soát.

**Tác nhân:** admin, biên tập viên.  
**Dữ liệu vào:** user search, role/status, quyết định duyệt, lý do khóa/gỡ.  
**Dữ liệu ra:** cập nhật role/status, trạng thái duyệt, audit record.

**Luồng chính:**
1. Admin tìm user bằng email/ID và xem dữ liệu tối thiểu cần hỗ trợ.
2. Admin thay đổi trạng thái hoặc role nếu có quyền phù hợp.
3. Với nội dung, reviewer xem version, preview và nguồn quyền.
4. Reviewer approve/reject kèm lý do.
5. Hệ thống ghi actor, timestamp, entity, before/after vào AuditLog.
6. Nếu khóa user hoặc gỡ nội dung, hệ thống thông báo ảnh hưởng tới phiên đang mở nếu có.

**Quy tắc và ngoại lệ:**
- Mặc định không cấp role admin khi đăng ký.
- Có thể yêu cầu xác nhận bổ sung cho cấp/gỡ admin.
- Biên tập viên chỉ quản lý nội dung thuộc phạm vi được cấp.
- Admin không được sửa lịch sử câu trả lời của user trực tiếp.
- Hành động khóa/gỡ cần lý do; dữ liệu không bị xóa vật lý.
- Nhật ký admin chỉ đọc bởi vai trò được phân quyền, không thể sửa qua UI.

**Tiêu chí nghiệm thu:**
- Given user thường, when gọi API admin, then trả 403.
- Given biên tập viên duyệt nội dung của chính mình, then hệ thống từ chối hoặc yêu cầu reviewer khác.
- Given admin thay đổi role, then AuditLog lưu actor và giá trị trước/sau.
- Given nội dung bị gỡ, then không xuất hiện trong phiên mới.

### FR-15 — Báo cáo quản trị và chất lượng nội dung

**Mục tiêu:** cho admin thấy sức khỏe vận hành và lỗi nội dung mà không lộ quá nhiều dữ liệu cá nhân.

**Tác nhân:** admin, content manager được cấp quyền.  
**Dữ liệu vào:** khoảng thời gian, khóa học, Part, trạng thái nội dung.  
**Dữ liệu ra:** metrics tổng hợp, danh sách câu cần xem xét.

**Luồng chính:**
1. Admin chọn thời gian và bộ lọc.
2. Hệ thống tổng hợp lượt học, completion, attempts, accuracy và media lỗi.
3. Hệ thống đánh dấu câu có tỷ lệ sai/skip bất thường hoặc bị report.
4. Admin mở chi tiết câu và xem dữ liệu tổng hợp đủ ngưỡng.
5. Admin tạo task kiểm tra nội dung hoặc gỡ câu nếu cần.
6. Mọi hành động quản trị tiếp theo được ghi audit.

**Quy tắc và ngoại lệ:**
- Chỉ hiển thị nhóm dữ liệu có đủ số lượng để tránh suy ra danh tính từ nhóm nhỏ.
- Không dùng báo cáo kết quả luyện tập để đánh giá tuyển dụng/chứng chỉ.
- Có thể lọc theo nội dung, nhưng không tải danh sách email học viên nếu không có quyền.
- Analytics trễ phải hiển thị thời điểm cập nhật gần nhất.
- Export CSV cần ghi người xuất và thời điểm; loại bỏ dữ liệu cá nhân không cần thiết.

**Tiêu chí nghiệm thu:**
- Given admin lọc theo tháng/Part, then số liệu phản ánh đúng khoảng thời gian và bộ lọc.
- Given nhóm dữ liệu quá nhỏ, then không hiển thị dữ liệu có thể nhận diện học viên.
- Given export báo cáo, then file chứa đúng bộ lọc và không thêm trường nhạy cảm ngoài quyền.



### FR-16 — Học từ vựng qua truyện ngắn và tin tức tiếng Anh

**Mục tiêu:** đặt việc tích lũy và ôn từ vựng làm hoạt động học chính; giúp học viên gặp lại từ trong ngữ cảnh truyện ngắn và bài tin tiếng Anh theo trình độ.

**Tác nhân:** học viên, biên tập viên nội dung, reviewer.

**Dữ liệu vào:** trình độ CEFR/TOEIC, chủ đề, thời lượng đọc, bài đọc đã chọn, từ được lưu, câu trả lời câu hỏi hiểu bài.

**Dữ liệu ra:** tiến độ đọc, từ vựng cá nhân, lịch ôn, kết quả hiểu bài, lịch sử nội dung đã đọc.

**Luồng chính:**
1. Dashboard ưu tiên mục tiêu từ mới, số từ đến hạn ôn và nút bắt đầu phiên học từ vựng.
2. Học viên mở thư viện truyện ngắn hoặc tin tức, lọc theo cấp độ, chủ đề, thời lượng và trạng thái đã đọc.
3. Hệ thống hiển thị bài đọc có cấp độ, thời lượng ước tính, số từ mới, nguồn/tác giả và ngày xuất bản khi áp dụng.
4. Trong lúc đọc, học viên mở nghĩa, ví dụ hoặc phát âm của từ; chọn lưu để thêm từ vào Review Item cá nhân.
5. Sau bài đọc, học viên trả lời câu hỏi hiểu ý chính/chi tiết và nhận giải thích.
6. Hệ thống lưu trạng thái đọc, kết quả câu hỏi, từ đã lưu và đưa từ đến hạn vào lịch ôn/dashboard.
7. Học viên có thể tiếp tục bài đọc sau hoặc mở danh sách từ vựng đã lưu để ôn bằng flashcard.

**Quy tắc và ngoại lệ:**
- Trải nghiệm từ vựng là nội dung chính; truyện và tin tức là ngữ cảnh đọc để củng cố từ, không thay thế luồng ôn tập.
- Nội dung có nhãn trình độ, chủ đề, thời lượng, ngôn ngữ, trạng thái xuất bản và phiên bản.
- Tin tức phải lưu nguồn, tác giả/tổ chức phát hành, ngày đăng, URL gốc, quyền sử dụng và ngày rà soát. Chỉ nhập toàn văn khi giấy phép cho phép; nếu không, hiển thị phần trích dẫn được phép và liên kết rõ tới bài gốc.
- Không trình bày nội dung mẫu hoặc nội dung tổng hợp như tin tức mới có thật. Bản demo phải gắn nhãn minh họa.
- Từ đã lưu gắn với user và phiên bản nội dung; thao tác lưu lặp không tạo bản trùng.
- Nội dung bị gỡ không làm mất lịch sử học; bài đọc cần thông báo không còn khả dụng và giữ bản snapshot nếu chính sách quyền cho phép.
- Câu hỏi đọc hiểu cần đáp án, giải thích và nguồn/phiên bản; không tính điểm TOEIC chính thức.
- Cho phép tiếp cận bằng bàn phím, điều chỉnh cỡ chữ và tương phản; không bắt buộc màu sắc để phân biệt đúng/sai.

**Tiêu chí nghiệm thu:**
- Given học viên mở dashboard, then mục tiêu học từ và số từ đến hạn được hiển thị trước nội dung luyện đề.
- Given học viên lọc truyện/tin theo trình độ và chủ đề, then danh sách chỉ gồm nội dung phù hợp bộ lọc.
- Given học viên lưu một từ trong bài đọc, then từ xuất hiện trong danh sách ôn cùng nghĩa, ví dụ và liên kết nguồn/ngữ cảnh.
- Given học viên lưu lặp cùng từ và version, then hệ thống cập nhật một Review Item hiện có.
- Given một tin được xuất bản, then trang chi tiết hiển thị nguồn, ngày đăng, URL và trạng thái quyền sử dụng.
- Given học viên hoàn thành câu hỏi hiểu bài, then hệ thống lưu lựa chọn và giải thích mà không gán đây là điểm thi TOEIC chính thức.

### FR-16 — Học từ vựng qua truyện ngắn và tin tức tiếng Anh

**Mục tiêu:** đặt việc tích lũy và ôn từ vựng làm hoạt động học chính; giúp học viên gặp lại từ trong ngữ cảnh truyện ngắn và bài tin tiếng Anh theo trình độ.

**Tác nhân:** học viên, biên tập viên nội dung, reviewer.

**Dữ liệu vào:** trình độ CEFR/TOEIC, chủ đề, thời lượng đọc, bài đọc đã chọn, từ được lưu, câu trả lời câu hỏi hiểu bài.

**Dữ liệu ra:** tiến độ đọc, từ vựng cá nhân, lịch ôn, kết quả hiểu bài, lịch sử nội dung đã đọc.

**Luồng chính:**
1. Dashboard ưu tiên mục tiêu từ mới, số từ đến hạn ôn và nút bắt đầu phiên học từ vựng.
2. Học viên mở thư viện truyện ngắn hoặc tin tức, lọc theo cấp độ, chủ đề, thời lượng và trạng thái đã đọc.
3. Hệ thống hiển thị bài đọc có cấp độ, thời lượng ước tính, số từ mới, nguồn/tác giả và ngày xuất bản khi áp dụng.
4. Trong lúc đọc, học viên mở nghĩa, ví dụ hoặc phát âm của từ; chọn lưu để thêm từ vào Review Item cá nhân.
5. Sau bài đọc, học viên trả lời câu hỏi hiểu ý chính/chi tiết và nhận giải thích.
6. Hệ thống lưu trạng thái đọc, kết quả câu hỏi, từ đã lưu và đưa từ đến hạn vào lịch ôn/dashboard.
7. Học viên có thể tiếp tục bài đọc sau hoặc mở danh sách từ vựng đã lưu để ôn bằng flashcard.

**Quy tắc và ngoại lệ:**
- Trải nghiệm từ vựng là nội dung chính; truyện và tin tức là ngữ cảnh đọc để củng cố từ.
- Nội dung có nhãn trình độ, chủ đề, thời lượng, ngôn ngữ, trạng thái xuất bản và phiên bản.
- Tin tức phải lưu nguồn, tác giả/tổ chức phát hành, ngày đăng, URL gốc, quyền sử dụng và ngày rà soát. Chỉ nhập toàn văn khi giấy phép cho phép; nếu không, hiển thị phần trích dẫn được phép và liên kết rõ tới bài gốc.
- Không trình bày nội dung mẫu hoặc nội dung tổng hợp như tin tức mới có thật. Bản demo phải gắn nhãn minh họa.
- Từ đã lưu gắn với user và phiên bản nội dung; thao tác lưu lặp không tạo bản trùng.
- Nội dung bị gỡ không làm mất lịch sử học; bài đọc cần thông báo không còn khả dụng và giữ snapshot nếu chính sách quyền cho phép.
- Câu hỏi đọc hiểu cần đáp án, giải thích và nguồn/phiên bản; không tính điểm TOEIC chính thức.
- Hỗ trợ bàn phím, điều chỉnh cỡ chữ và tương phản; không dùng màu sắc làm cách duy nhất để phân biệt đúng/sai.

**Tiêu chí nghiệm thu:**
- Given học viên mở dashboard, then mục tiêu học từ và số từ đến hạn được hiển thị trước nội dung luyện đề.
- Given học viên lọc truyện/tin theo trình độ và chủ đề, then danh sách chỉ gồm nội dung phù hợp bộ lọc.
- Given học viên lưu một từ trong bài đọc, then từ xuất hiện trong danh sách ôn cùng nghĩa, ví dụ và liên kết nguồn/ngữ cảnh.
- Given học viên lưu lặp cùng từ và version, then hệ thống cập nhật một Review Item hiện có.
- Given một tin được xuất bản, then trang chi tiết hiển thị nguồn, ngày đăng, URL và trạng thái quyền sử dụng.
- Given học viên hoàn thành câu hỏi hiểu bài, then hệ thống lưu lựa chọn và giải thích mà không gán đây là điểm thi TOEIC chính thức.

## 6. Quy tắc chấm điểm và đề thi

1. Bảng quy đổi điểm phải là version độc lập, có nguồn, người duyệt, ngày hiệu lực và bộ đề áp dụng.
2. Không suy ra điểm chứng chỉ chỉ từ phần trăm đúng chung cho mọi đề.
3. Nếu đề chưa hiệu chuẩn, báo cáo điểm thô, đúng/sai/bỏ trống và độ chính xác theo Part.
4. Mọi đề thi full phải khai báo rõ số câu, thời gian, section, chính sách audio và khả năng tiếp tục.
5. Hết giờ chỉ chấm câu trả lời đã nhận và xác nhận lưu thành công trên server.

## 7. Mô hình dữ liệu và quan hệ

| Thực thể | Quan hệ chính | Trường trọng yếu |
|---|---|---|
| User | một user có một learner profile; user tạo nhiều attempt/enrollment/review item | id, email, role, status |
| Course | course có nhiều module; được user đăng ký | id, title, level, status, version |
| Module / Lesson / Activity | module chứa lesson; lesson có activities | id, order, content, completion rule |
| Question / Option / Passage | question có options; có thể gắn passage và media | id, part, skill, type, difficulty, version |
| Media Asset | được lesson/question/passage tham chiếu | id, storage key, checksum, license ref |
| Test Form / Test Item | form chứa các question version có thứ tự | id, mode, duration, score table version |
| Attempt / Response | user bắt đầu attempt; attempt có responses | id, user, form version, status, timestamps |
| Enrollment / Lesson Progress | ghi tiến độ theo user và course | user id, course id, lesson id, percent |
| Review Item | user lên lịch ôn câu hoặc từ | user id, content version, due date, interval |
| Reading Content | truyện/tin có nhiều đoạn, từ vựng và câu hỏi hiểu bài | type, level, topic, version, status |
| Content Source / License | xác định xuất xứ và quyền của bài đọc/media | publisher, author, URL, published date, license, attribution |
| Reading Progress | user lưu tiến độ và kết quả đọc theo version | user id, content version, progress, quiz result, timestamps |
| Reading Content | truyện/tin có nhiều đoạn, từ vựng và câu hỏi hiểu bài | type, level, topic, version, status |
| Content Source / License | xác định xuất xứ và quyền của bài đọc/media | publisher, author, URL, published date, license, attribution |
| Reading Progress | user lưu tiến độ và kết quả đọc theo version | user id, content version, progress, quiz result, timestamps |
| Study Plan / Task | plan có nhiều task có trạng thái | user id, source signal, due date, status |
| Audit Log | ghi thao tác nhạy cảm của admin/editor | actor id, action, entity, before/after |

### Trạng thái Attempt

- in_progress: đang làm.
- submitted: học viên đã nộp.
- timed_out: hệ thống tự nộp khi hết giờ.
- abandoned: phiên bị bỏ theo chính sách hoặc hết hạn.

Không chuyển trạng thái submitted/timed_out trở lại in_progress.

## 8. Yêu cầu phi chức năng và quyền dữ liệu

- **Bảo mật:** HTTPS, RBAC, rate limit, hash mật khẩu, chống CSRF/XSS/SQL injection, kiểm tra upload và lưu secrets ngoài mã nguồn.
- **Riêng tư:** chỉ thu thập dữ liệu cần; hỗ trợ yêu cầu xuất/xóa; hạn chế thông tin định danh trong log.
- **Độ tin cậy:** autosave có xác nhận; timer theo giờ máy chủ; backup database; media có checksum.
- **Khả năng tiếp cận:** tương phản, focus, điều khiển bàn phím, transcript/caption khi nội dung có, trạng thái không chỉ dựa màu.
- **Hiệu năng mục tiêu:** dashboard/danh mục khoảng 2 giây ở tải thường; autosave trong 1 giây khi mạng ổn định; mục tiêu cần xác nhận sau khi chọn hạ tầng.
- **Bản quyền:** lưu nguồn và điều khoản cho nội dung; hết license chặn sử dụng ở phiên mới; cho phép gỡ và truy nguyên các đề bị ảnh hưởng.

## 9. Tiêu chí nghiệm thu tổng thể MVP

1. Học viên đăng ký, đăng nhập, đặt mục tiêu và xem dashboard cá nhân.
2. Học viên học lesson, tiến độ được lưu và tiếp tục được sau khi quay lại.
3. Học viên luyện đủ Part 1–7, xem đáp án/giải thích và ôn câu sai.
4. Admin tạo/sửa/duyệt câu hỏi, khóa học và Test Form; các thay đổi có version.
5. Bài thi mô phỏng sử dụng đúng timer, autosave, tự nộp hết giờ và chống sửa sau nộp.
6. Báo cáo hiển thị đúng/sai/bỏ trống, thời gian và phân tích theo Part.
7. Điểm ước tính chỉ có khi đề đã hiệu chuẩn và luôn được gắn nhãn tham khảo.
8. Phân quyền chặn truy cập chéo giữa học viên; thao tác nhạy cảm được audit.
9. Học viên có thể tắt thông báo; hệ thống tôn trọng opt-in, múi giờ và giờ yên lặng.
10. Admin xem được metrics tổng hợp mà không mặc định lộ dữ liệu cá nhân.

## 10. Ngoài phạm vi bản đầu và quyết định cần chốt

- TOEIC Speaking & Writing, chấm phát âm AI, lớp học trực tuyến và mobile native.
- Thu phí, mua bán khóa học, coupon và chứng chỉ hoàn thành có xác minh.
- Đối tượng chính là cá nhân công khai hay học viên thuộc tổ chức.
- Stack/hạ tầng, nhà cung cấp SSO, nguồn nội dung được cấp phép và quy trình kiểm chuẩn score table.
- Có cần giảng viên, lớp học, giao bài và quản lý học viên trong MVP hay giai đoạn sau.

## 11. Nguồn tham khảo

1. ETS, [About the TOEIC Listening and Reading Test](https://www.ets.org/toeic/about/listening-reading.html)
2. ETS, [TOEIC Test Preparation Materials](https://www.ets.org/toeic/test-takers/prepare.html)
3. ETS Global, [Discover the TOEIC Test App](https://www.etsglobal.org/nc/en/content/toeic-test-application)
4. YBM, [ETS TOEIC BOOKS app listing](https://play.google.com/store/apps/details?id=com.YBMSisa.ETSbook)
5. TOEIC Test Pro, [Google Play listing](https://play.google.com/store/apps/details?id=com.youredu.newtoeic) — tính năng theo mô tả nhà phát hành; listing nêu ứng dụng không được ETS chứng thực.

