# Bộ học liệu TOEIC Flow 01

- 285 từ công sở thuộc 12 chủ đề. Nghĩa tiếng Việt do TOEIC Flow biên soạn. Phát âm IPA rộng được chuyển từ dữ liệu CMUdict tiếng Anh Mỹ, bản [7479086](https://github.com/cmusphinx/cmudict/tree/74790861f652b15e4ac49015a90074ad62a27690). Xem [giấy phép CMUdict](./CMUDICT-LICENSE).
- 6 khóa, mỗi khóa gồm 2 mô-đun và 8 bài có hoạt động đọc và từ vựng.
- 100 câu Reading tự biên soạn cho Parts 5–7, chia 30/16/54. Bài Reading 75 phút và ba mini test dùng cùng ngân hàng.
- Khi có đủ audio, gói thêm 20 câu tự biên soạn cho Parts 2–4, một mini Listening và một mini hỗn hợp. Audio dùng giọng tổng hợp Flite. Part 1 và đề Listening & Reading 200 câu chưa thuộc gói.
- [ETS Sample Tests](https://www.ets.org/toeic/test-takers/prepare.html) để học viên tham khảo. Ngân hàng trong gói là nội dung luyện tập tự biên soạn, chỉ chấm điểm thô.

## Nhập dữ liệu

Chạy test `node --test tests/auth-foundation.mjs`. Để chuẩn bị audio, cài FFmpeg có Flite và MP3 rồi chạy `node scripts/upload-foundation-audio.mjs /tmp/foundation-audio.json` từ thư mục gốc. Truyền `TOEIC_ORIGIN`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `TOEIC_ADMIN_EMAIL` và `TOEIC_ADMIN_PASSWORD` qua môi trường. Giữ manifest theo từng môi trường để có thể tiếp tục upload khi gián đoạn.

Chạy `python3 scripts/generate-foundation-sql.py --reviewer UUID --audio-manifest /tmp/foundation-audio.json > /tmp/foundation.sql` với UUID của admin đang phụ trách duyệt. Có thể bỏ `--audio-manifest` để tạo riêng gói Reading. Chạy SQL đã tạo trên dự án đã áp dụng migrations. Bản nhập là một transaction có audit log, kiểm tra quyền và bảo vệ snapshot. Chạy lại sau khi nhập thành công sẽ dừng. Những thay đổi sau khi phát hành cần dùng phiên bản nội dung mới.
