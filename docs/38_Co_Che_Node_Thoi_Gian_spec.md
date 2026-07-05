# Đặc tả kỹ thuật: Cơ chế Node Thời Gian (Dựa trên 38.txt)

## 1. Bản chất Timeline Đa chiều
Timeline của Universe không phải là một đường thẳng tuyến tính, mà là một **Đồ thị dạng Cây (Graph Network)**. Mỗi sự kiện là một Node (điểm nút). Các Node kết nối tạo thành mạng lưới cốt truyện sống động, có khả năng sinh sôi vô hạn.

## 2. Cấu trúc của 1 Node
Mỗi Node trên cơ sở dữ liệu sẽ chứa 4 metadata:
- **Tên/Định danh sự kiện:** (VD: "Cuộc Nổi Dậy Đầu Tiên").
- **Trạng thái:** (Đã xảy ra / Tiềm năng / Đang xử lý).
- **Cảm xúc chủ đạo:** Gắn với module Cảm xúc.
- **Hệ quả (Outputs):** Chứa các liên kết tới các nhánh mới.

## 3. Phân loại 5 dạng Node
1. **Node Gốc (Root):** Sự kiện khai sinh Vũ trụ. Chỉ có 1 Node duy nhất.
2. **Node Chính (Main):** Các sự kiện bản lề, bắt buộc xảy ra để đẩy Dòng thời gian sang giai đoạn mới.
3. **Node Phụ (Filler/Sub):** Các tập bổ sung chiều sâu nhân vật, lore, không ảnh hưởng lớn mạch chính.
4. **Node Tiềm năng (Potential):** Các kịch bản dự thảo do Agent tự gen ra tương lai, đợi Founder duyệt.
5. **Node Phân nhánh (Branch/Decision):** Điểm ngoặt cốt truyện nơi có nhiều lựa chọn hướng đi (Đàm phán vs Chiến tranh).

## 4. Cơ chế Vòng lặp Sinh vô hạn (Infinite Spawning)
- Sau khi 1 Node Chính hoàn thành (video được đăng), Agent phân tích hệ quả của nó.
- Agent tự động sinh ra 2-3 **Node Tiềm năng** mới cho tương lai.
- Founder (hoặc hệ thống) chọn 1 hướng. Hướng đó trở thành Node Chính tiếp theo.
- Rule bắt buộc: Mọi xung đột kết thúc phải tạo mầm mống cho xung đột mới (Cán cân quyền lực chuyển dịch). Câu chuyện không bao giờ "Happy Ending" hoàn toàn.

## 5. UI/UX Quản trị Timeline
Dashboard hiển thị một Node Tree trực quan:
- Nhìn rõ lịch sử các Node đã qua.
- Thấy rõ điểm "Phân nhánh" sắp tới.
- Cung cấp tính năng dự đoán: AI tính toán tỷ lệ % (VD: Hướng A Chiến tranh: 40% khả năng xảy ra dựa trên dữ liệu tâm lý hiện tại).
- Kéo thả để sắp xếp lại độ ưu tiên các Node phụ.

## 6. Lợi ích Tối thượng
Thiết kế này giải quyết triệt để bệnh "bí ý tưởng". Content Creator không cần phải vắt óc nghĩ tập tiếp theo làm gì; hệ thống sẽ đưa ra 3 phương án logic nhất dựa trên các sự kiện trước đó, tuân thủ chặt chẽ DNA của Vũ trụ.
