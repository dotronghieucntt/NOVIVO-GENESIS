# Đặc tả kỹ thuật: Module Nhân khẩu học Tâm lý (Dựa trên 27.txt)

## 1. Vấn đề Cốt lõi
Nếu 9 Module trước giải quyết bài toán "Làm nội dung gì", "Làm thế nào", và "Cho mục đích gì", thì Module Nhân khẩu học (Demographics & Psychographics) trả lời câu hỏi **"Làm cho ai xem?"**. Thiếu đi chân dung khán giả (Persona), hệ thống sẽ bắn thông điệp một cách mù quáng.

## 2. Kiến trúc Hồ sơ Khán giả 4 Tầng
Hệ thống không chỉ lưu tuổi và giới tính mà phân tích khán giả theo chiều dọc 4 lớp:
- **Tầng 1 - Dữ liệu cứng (Nhân khẩu cơ bản):** Tuổi, Giới tính, Địa lý, Thu nhập, Thiết bị, Khung giờ online.
- **Tầng 2 - Tâm lý học (Động lực nội tại):** Nỗi sợ sâu kín, Khao khát, Lòng tự tôn, Mặc cảm. (Đây là công tắc kích hoạt sự đồng cảm).
- **Tầng 3 - Hành vi học (Thói quen số):** Bối cảnh xem (Toilet, trên giường), Thói quen tương tác (Hay chửi thề, hay tag bạn bè, xem thụ động).
- **Tầng 4 - Văn hóa & Subculture (Sự thuộc về):** Reference (ngôn ngữ mạng), Meme, Idol, Kẻ thù chung, Giá trị thẩm mỹ.

## 3. Ánh xạ Độc lập theo Vũ trụ (Universe Mapping)
Khán giả không đồng nhất trên toàn hệ thống. Mỗi Universe sở hữu một tệp Audience Profile riêng biệt:
- *Ví dụ Universe A (Minimalism):* Nữ 25-45, thích sự sạch sẽ để bù đắp sự hỗn loạn thực tế, xem một mình ban đêm.
- *Ví dụ Universe B (Dark Science):* Nam 16-28, thích chứng tỏ bản thân, hiểu inside jokes khoa học, hay tag bạn bè.

## 4. Luồng Tác động Chéo (Cross-Module Impact)
Hồ sơ Nhân khẩu học là bộ lọc (Filter) áp dụng lên tất cả các hành động sinh kịch bản của Agent:
- **Hệ thống Cảm xúc:** Thiết kế cường độ cảm xúc phù hợp với độ tuổi.
- **Kỹ Xảo:** Điều chỉnh pacing (nhanh/chậm), kích thước Text, độ giật cục của Transition dựa trên sức chịu đựng của não bộ khán giả đích.
- **Sự kiện Thực tế:** Lọc bỏ các trend mà tệp văn hóa của khán giả không hiểu (hoặc ghét).

## 5. Cơ chế Thu thập Data Thông minh
- **Nhập liệu từ Founder:** Founder có thể dùng văn phong đời thường kể với Chatbot về khán giả. Bot sẽ tự Parse thành JSON có cấu trúc.
- **Machine Learning (Tự động):** Quét comment pattern, tỷ lệ click theo giờ, thiết bị phát để tinh chỉnh chân dung liên tục mà không cần con người cập nhật.
