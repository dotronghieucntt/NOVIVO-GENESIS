# Đặc tả kỹ thuật: Module Activity Trail (Dấu vết Hoạt động) (Dựa trên 22.txt)

## 1. Vấn đề Cốt lõi
Nếu một hệ thống tự động hóa hoàn toàn không có "vết" lưu lại, người quản trị sẽ không thể biết:
- Ai là người đưa ra ý tưởng thành công?
- Kẻ nào đang cung cấp dữ liệu rác làm hỏng model học máy?
- Ai nên được thưởng, ai cần bị sa thải?

## 2. Kiến trúc Theo dõi (Tracking Architecture)

### 2.1. Phân loại Nhóm Đối tượng
- **Nhóm 1 (Founder):** Số lần huấn luyện, số lần phủ quyết AI (Override), hiệu suất của các ý tưởng gốc, mức độ chính xác trong quyết định.
- **Nhóm 2 (Nhóm Ý tưởng/Creative):** Số lượng ý tưởng nạp vào, tỷ lệ chuyển đổi thành video viral, chất lượng quá trình huấn luyện AI.
- **Nhóm 3 (Nhân viên Thực thi):** Log xác nhận tác vụ, log báo lỗi, pattern thời gian làm việc hiệu quả, tỷ lệ lỗi trên đầu việc.

### 2.2. Schema Lưu trữ Log
Mọi thao tác trên hệ thống (Click, Approve, Override, Upload) đều lưu dưới dạng event:
```json
{
  "timestamp": "ISO 8601",
  "actor": "user_id",
  "role": "editor",
  "action": "override_thumbnail",
  "detail": { "universe": "X", "old": "A", "new": "B" },
  "ket_qua_sau_24h": { "view": 1000, "retention": "50%" },
  "danh_gia_hanh_dong": "bad"
}
```

## 3. Cơ chế Đối chiếu Kết quả (Outcome Correlation)
Đây là điểm đắt giá nhất của Module: Dấu vết không chỉ ghi nhận *hành vi*, mà đối chiếu nó với *hệ quả* tương lai.
- Nếu nhân viên A quyết định đổi Thumbnail vào Thứ 2.
- Thứ 4 báo cáo trả về View tụt 40%.
- Hệ thống **tự động liên kết** hai sự kiện này lại với nhau và ghi "Vết đen" vào profile của nhân viên A.

## 4. Cảnh báo Tiên đoán (Predictive Warnings)
Dựa trên lịch sử hành vi (Pattern), nếu nhân viên A có ý định lặp lại hành động từng gây hậu quả xấu, UI (Dashboard) sẽ chặn lại và hiển thị cảnh báo: *"Bạn có lịch sử override thumbnail gây hậu quả xấu 67% - Bạn có chắc muốn tiếp tục?"*.

## 5. Báo cáo Tự động cho Quản lý
Tự động tổng hợp và gửi báo cáo hàng tuần: 
- Ai đang làm tốt (Không cần giám sát).
- Ai đang kéo lùi hệ thống (Dữ liệu chứng minh, không cảm tính).
- Tỷ lệ thành công của Founder so với AI.
