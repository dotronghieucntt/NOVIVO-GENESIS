# Đặc tả kỹ thuật: Phân biệt Thư viện vs Quy tắc
> **Nguồn:** 3.txt | **Vị trí:** Hạ tầng — Thiết kế kiến trúc Prompt

---

## 1. Sự khác biệt Cốt lõi

Cả hai module đều "bảo" Agent cần biết gì, nhưng **bản chất khác nhau hoàn toàn**:

| | Thư viện (Library) | Quy tắc (Rules) |
|--|---|---|
| **Bản chất** | Kho dữ liệu tham khảo | Luật bất biến |
| **Câu hỏi** | "Cái này đã tồn tại" | "Cái này bắt buộc phải làm" |
| **Cách truy vấn** | RAG — chỉ lấy phần liên quan | Nạp toàn bộ — không lọc, không bỏ sót |
| **Vị trí trong Prompt** | User message | System prompt |
| **Thay đổi theo** | Từng Universe | Toàn hệ thống |
| **Ai cập nhật** | Agent tự cập nhật sau mỗi tập | Chỉ Founder mới được sửa |
| **Nếu thiếu** | Kịch bản thiếu bối cảnh | Kịch bản **vi phạm luật** |

---

## 2. Nội dung từng Module

### Thư viện — "Cái này đã xảy ra"
- Lore các tập đã ra
- Nhân vật, địa điểm, vật phẩm đã xuất hiện
- Style/tone đã được huấn luyện
- Metrics từng tập (view, retention, drop point)

### Quy tắc — "Cái này bắt buộc"
- Hook 3 giây đầu (âm thanh giật mình, hình ảnh phóng to, câu hỏi shock)
- Dead air = 0 millisecond
- Không có khung hình đứng im quá 2.5 giây
- Cấu trúc output bắt buộc là JSON

---

## 3. Luồng Gọi API khi có 2 Module Tách biệt

```
System Prompt  = QUY TẮC (toàn bộ, nạp cứng)
     +
User Message   = THƯ VIỆN (chỉ phần liên quan, RAG kéo về)
     +
               = Sinh kịch bản
```

> **Lý do thiết kế:** Quy tắc phải luôn có mặt trong mọi lệnh gọi AI. Thư viện thay đổi theo từng tập, từng Universe — không thể nạp cố định.

---

## 4. Liên kết Module

```
Thư viện (Module 2)
  ← Agent ghi vào   sau khi sinh mỗi kịch bản
  → Agent đọc từ    (RAG) trước khi sinh kịch bản
  → Qdrant          lưu embeddings + metadata filter theo Universe

Quy tắc (Module 1)
  ← Founder cập nhật qua Chatbot Huấn luyện
  → System Prompt   nạp cứng vào mỗi lệnh gọi API
  → KHÔNG đi qua RAG
```
