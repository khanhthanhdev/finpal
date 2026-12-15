# Mô hình tài chính — tóm tắt ba kịch bản

File: [financial-model.xlsx](financial-model.xlsx). Ngày lập: 15/12/2026. Đơn vị: **triệu VND**. Số dưới đây đọc lại từ file sau khi LibreOffice tính lại toàn bộ công thức (264 công thức, 0 lỗi).

## Cách tính

- **Lợi ích** = số hồ sơ chạy qua công cụ × giờ RM tiết kiệm mỗi hồ sơ × chi phí một giờ RM.
  - Số hồ sơ chạy qua công cụ năm t = 200.000 khách hàng SME VPBank × tỷ lệ có hồ sơ vốn lưu động × 1 hồ sơ/năm × tỷ lệ áp dụng năm t.
  - Chi phí một giờ RM = 33,23 triệu/tháng × 12 / 1.760 giờ = **0,2266 triệu VND/giờ** (khoảng 226.600 VND).
  - Giờ tiết kiệm là năng lực RM được giải phóng để phục vụ thêm khách hàng, định giá theo chi phí giờ; không phải cắt giảm nhân sự.
- **CapEx** ở năm 0: đội xây dựng bản production, tích hợp hệ thống thật, kiểm định mô hình, đào tạo RM.
- **OpEx** mỗi năm: đội vận hành, hạ tầng, chi phí gọi model theo số hồ sơ, quản trị luật và tham số.
- **NPV** = −CapEx + Σ (lợi ích − OpEx)ₜ / 1,12ᵗ, t = 1..3.
- **ROI** = NPV / giá trị hiện tại của tổng chi phí (CapEx + OpEx). Sheet `NPV_ROI` có thêm ROI đơn giản không chiết khấu.
- **Thu nhập bổ sung** cho ngân hàng: không tính (để 0), vì chưa có nguồn công khai có ngày cho tỷ lệ chuyển đổi khoản vay.

## Tham số theo kịch bản

| Tham số | Thấp | Cơ sở | Cao | Nguồn |
|---|---|---|---|---|
| Khách hàng SME VPBank | 200.000 | 200.000 | 200.000 | VPBank BCTN 2025 (M8) |
| Tỷ lệ có hồ sơ vốn lưu động mỗi năm | 15% | 20,5% | 25% | Cơ sở: FiinGroup 08/2026, 20,5% SME có vay (M1, proxy). Thấp/Cao: Giả định |
| Hồ sơ mục tiêu mỗi năm | 30.000 | 41.000 | 50.000 | Tính |
| Tỷ lệ áp dụng năm 1 / 2 / 3 | 20% / 50% / 80% | 20% / 50% / 80% | 20% / 50% / 80% | Phụ lục B |
| Giờ RM As-Is mỗi hồ sơ | 8 | 8 | 8 | Giả định |
| Giờ RM tiết kiệm mỗi hồ sơ | 2 | 3 | 4 | Giả định (Cơ sở 37,5%, đối chiếu DBS ≥30%, M12) |
| Thu nhập bình quân tháng/nhân viên | 33,23 | 33,23 | 33,23 | VPBank BCTN 2025, thuyết minh BCTC (M8) |
| Giờ mỗi FTE, chiết khấu, thời gian | 1.760; 12%; 3 năm | như Thấp | như Thấp | Phụ lục B |
| Hệ số vượt chi phí (CapEx, OpEx) | 1,25 | 1,00 | 0,90 | Giả định |

## Kết quả

| Chỉ tiêu | Thấp | Cơ sở | Cao |
|---|---:|---:|---:|
| CapEx (năm 0) | 6.200 | 4.960 | 4.464 |
| OpEx năm 1 / 2 / 3 | 4.025 / 4.138 / 4.250 | 3.242 / 3.365 / 3.488 | 2.934 / 3.069 / 3.204 |
| Lợi ích năm 1 / 2 / 3 | 2.719 / 6.797 / 10.875 | 5.574 / 13.934 / 22.294 | 9.063 / 22.657 / 36.251 |
| Tổng giờ RM tiết kiệm trong 3 năm | 90.000 | 184.500 | 300.000 |
| FTE tương đương năm 3 | 27,3 | 55,9 | 90,9 |
| **NPV (12%, 3 năm)** | **−530** | **18.933** | **40.146** |
| **ROI (NPV / PV chi phí)** | **−3,3%** | **145,4%** | **339,9%** |
| ROI đơn giản, không chiết khấu | 9,6% | 177,7% | 397,2% |
| Năm dòng tiền lũy kế (không chiết khấu) dương | 3 | 2 | 1 |

## Đọc kết quả

- **Cơ sở**: dự án hoàn vốn trong năm 2 và tạo NPV khoảng 18,9 tỷ đồng sau 3 năm, tương đương giải phóng khoảng 56 FTE RM ở năm 3.
- **Thấp**: chỉ tiết kiệm 2 giờ mỗi hồ sơ, tập mục tiêu 15% và chi phí vượt 25% thì NPV âm nhẹ (−0,53 tỷ). Dự án phụ thuộc chủ yếu vào số giờ RM thực sự tiết kiệm; đây là số cần đo đầu tiên khi thí điểm.
- **Cao**: hoàn vốn trong năm 1.
- Mô hình thận trọng ở hai chỗ: chi phí giờ dùng thu nhập bình quân toàn ngân hàng (RM thường cao hơn) và không cộng chi phí ngoài thu nhập; không tính thu nhập lãi hay phí từ khoản vay tăng thêm.
- Lợi ích cho khách hàng (doanh thu giữ được, chi phí vốn thấp hơn khi có phương án rẻ hơn hoặc không vay) không được quy ra tiền trong mô hình này.

## Kiểm tra đã làm

- Dựng workbook bằng openpyxl, mọi kết quả là công thức tham chiếu sheet `Assumptions`; tính lại bằng LibreOffice; đọc lại bằng openpyxl `data_only=True`: 264 công thức, 0 lỗi, 0 ô trống.
- Kiểm tay kịch bản Cơ sở năm 1: 41.000 × 20% × 3 giờ = 24.600 giờ; × 0,226568 = 5.573,6 triệu, khớp ô `Benefits!F12`.
