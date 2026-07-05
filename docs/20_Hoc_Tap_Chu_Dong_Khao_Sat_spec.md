# Đặc tả kỹ thuật: Module Khảo sát & Học tập Chủ động (Dựa trên 20.txt)

## 1. Vấn đề Hiện tại
Nếu AI chỉ quan sát kết quả một cách thụ động, nó sẽ không bao giờ hiểu được **"Tại sao?"** (Why). Việc chỉ ghi nhận (View cao, View thấp) mà không hiểu lý do sẽ khiến hệ thống không thể nhân rộng thành công hoặc thực sự học từ thất bại.

## 2. Cơ chế Học tập Chủ động (Active Inquiry)
Hệ thống được thiết kế để **Chủ động đặt câu hỏi** cho nhân viên tại 3 thời điểm vàng (Milestones):
- **Ngay sau khi đăng bài:** Thu thập vấn đề vận hành, lý do chọn thumbnail, phản ứng đầu tiên của khán giả.
- **Sau 24 giờ:** Thu thập dữ liệu hiệu suất sớm, điểm nhấn nội dung, tín hiệu bất thường.
- **Sau 7 ngày:** So sánh dọc với tập trước, độ trung thành của tệp khán giả, bài học đúc kết.

## 3. Thuật toán Đặt câu hỏi Động (Dynamic Questioning)
Hệ thống không hỏi theo mẫu cố định mà hỏi dựa trên **Bức tranh còn thiếu**:
- Ví dụ 1: Nếu Failure Library đang thiếu dữ liệu về Hook -> Hệ thống ép hỏi: *"3 giây đầu khán giả phản ứng thế nào?"*
- Ví dụ 2: Nếu đang thử nghiệm Công thức mới -> Hệ thống hỏi: *"Nhịp điệu video này có ổn không?"*

## 4. Cấu trúc hóa Ký ức (Structured Memory)
Câu trả lời của nhân viên (text tự do) sẽ được NLP phân tích và lưu thành một bản ghi JSON có cấu trúc:
```json
{
  "bai_hoc": "Cliffhanger tốt nhưng hook yếu",
  "chung_minh": "Comment cao + View thấp",
  "hanh_dong": "Giữ cliffhanger, sửa hook",
  "do_tin_cay": "1 lần"
}
```

## 5. Thang đo Độ Tin Cậy (Confidence Level Matrix)
Không phải mọi bài học đều được áp dụng ngay lập tức thành luật. Hệ thống có cơ chế kiểm chứng chéo:
- Học 1 lần -> Ghi nhận (Chờ đối chứng).
- Học 3 lần -> Bắt đầu tin tưởng (Tăng trọng số).
- Học 5 lần -> Áp dụng thành Rule dự phòng.
- Học 10 lần -> **Biến thành Rule cứng** (Tích hợp vào Bộ Luật Máu).

Đây là Module 11, đảm nhiệm việc chuyển hóa kinh nghiệm thô thành luật bất biến một cách tự động.
