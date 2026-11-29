# Tìm kiếm và khả năng tiếp cận

## Tìm kiếm

`/search?q=...&kind=...&page=...` là trang kết quả có thể chia sẻ đường dẫn. `GET /api/search` dùng cùng tham số và trả `{ hits, more }`, yêu cầu phiên đăng nhập đang hoạt động và gửi `Cache-Control: private, no-store`. Mỗi trang tối đa 12 kết quả. Web đợi 350 ms khi gõ và hủy yêu cầu cũ khi từ khóa hoặc bộ lọc thay đổi. Enter chạy ngay. Trang hiển thị trạng thái đang tải, rỗng, mất quyền hoặc thử lại khi có lỗi.

`public.global_search` dùng PostgreSQL full-text search với GIN, xếp hạng theo độ liên quan và hỗ trợ tiền tố. Hàm chuẩn hóa NFC rồi bỏ dấu tiếng Việt, gồm chữ đ. Phạm vi gồm từ vựng, mô tả khóa học, tiêu đề bài học, tiêu đề/chủ đề/phần thân có quyền của truyện/tin, chủ đề luyện Part và tiêu đề đề thi. Tìm theo chủ đề dẫn tới biểu mẫu tạo phiên luyện với Part và chủ đề tương ứng. Đề thi mở đúng thẻ đề đã xuất bản. Bài học yêu cầu ghi danh theo phiên bản. Kết quả không chứa câu hỏi, lựa chọn, đáp án hoặc transcript của đề đang làm.

Kiểm thử truy vấn xác nhận nhánh tìm nội dung bài đọc có thể dùng `search_reading_section` bằng `EXPLAIN` với sequential scan tắt trên fixture. Đây là kiểm tra đường truy cập chỉ mục, không phải benchmark tải production. Hiện hỗ trợ từ hoàn chỉnh và tiền tố. Sửa lỗi chính tả, trigram, ngôn ngữ phát hiện tự động và dịch vụ tìm kiếm riêng chưa được bổ sung.

## Media và giao diện

- Menu di động là disclosure có thể mở bằng Enter và đóng bằng Escape. Link bỏ qua điều hướng đưa focus tới nội dung chính. Kết quả phân trang đưa focus tới tiêu đề kết quả và thông báo số mục qua vùng trạng thái.
- Reader có ba cỡ chữ điều khiển bằng nhóm radio. Cỡ chữ áp dụng cho lần đọc hiện tại. Skeleton và trạng thái lỗi dùng chung trên các route, từng trang có tiêu đề trình duyệt.
- Phần giải thích Practice tiếp tục hiển thị bản chép lời có sẵn sau khi lộ lời giải. Thi hiển thị bản chép lời sau khi kết thúc nếu đề cho phép xem giải thích. Caption hoặc transcript đã có cho bài học được lưu theo `asset_id` trong `toeic.media_accessibility`. Hệ thống phục vụ WebVTT cùng kiểm tra quyền xem media của lesson, và hiển thị transcript dưới dạng văn bản. Metadata được nhập qua quy trình database của người vận hành, với mã ngôn ngữ `en` hoặc `vi`; chuẩn hóa tệp WebVTT UTF-8 bắt đầu bằng `WEBVTT` trước khi nhập. Tài khoản học viên không có quyền ghi trực tiếp. Thiếu dữ liệu nguồn thì giao diện không tự tạo phụ đề.
- Những gì đã kiểm trên Chromium được mô tả bên dưới. Chưa kiểm toàn bộ route bằng trình đọc màn hình hoặc trên Safari/iOS. Chất lượng alt text, caption và transcript phụ thuộc dữ liệu biên tập. Kiểm thử tự động cho lesson media kiểm quyền và dữ liệu, chưa đánh giá đồng bộ phụ đề với âm thanh trên thiết bị thật.

## Kiểm thử lại

`npm run lint`, `npm run typecheck`, `npm run build` và `npm run test:auth` chạy lint, build, migrations PostgreSQL nhúng, quyền và HTTP. Để chạy kiểm thử bàn phím/viewport, trỏ `TOEIC_BROWSER_MODULE` tới module `playwright-core/index.mjs` và đặt `TOEIC_CHROMIUM` nếu Chromium nằm ngoài `/usr/bin/chromium`. HTTP sử dụng tài khoản và dữ liệu fixture cục bộ.

`tests/search-browser.mjs` kiểm luồng ở chiều rộng 320 px, gồm skip link/focus, menu Enter/Escape, debounce, bộ lọc, focus sau phân trang, lỗi/thử lại, kết quả rỗng và đổi cỡ chữ reader bằng phím mũi tên. Kiểm thêm tràn ngang reader ở 768 px và 1280 px.
