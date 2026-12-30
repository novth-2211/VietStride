# Tổng hợp trạng thái Giai đoạn 2

Ngày lập: 29/12/2026, cập nhật 10:15 ngày 30/12/2026. Báo cáo chi tiết: [giám sát 2C](giam-sat-2c-5-ngay.md), [chuyển sàn](nghiem-thu-chuyen-san-hnx-hose.md), [M9-2](nghiem-thu-m9-2.md), [nguồn M1, M7](khao-sat-nguon-du-lieu-m1-m7.md), [2B và 2C](nghiem-thu-lai-2b-2c.md).

## Kết luận nhanh

| Hạng mục | Trạng thái | Còn thiếu |
|---|---|---|
| Chuyển sàn, danh mục, lịch sử giá 299 mã | **PASS** | Theo dõi riêng lô lẻ, vốn hóa, kiểm sau 20 phiên |
| Tên tín hiệu lợi nhuận 4 quý và Cung cầu ngành | **PASS** | – |
| M9-2, cửa sổ 1, 5, 20 phiên | CONDITIONAL PASS | Kiểm ngoài mẫu; làm sạch nhãn |
| M9-2, cửa sổ 60 phiên | FAIL | Không dùng |
| 2B, vĩ mô | CONDITIONAL PASS | Độ trễ NSO; lãi suất NHNN |
| 2C, sự kiện | CONDITIONAL PASS | Tỷ lệ bỏ sót và dòng đọc trọn ngày; nhãn P1; đọc file đính kèm |
| M1A, M1B, M7 | PENDING | Còn 4/5 phiên thường; P95 386 giây so với mức 120; quyền khai thác |
| M3 | PENDING | Chưa bắt đầu, ngoài phạm vi lần này |

Các quyết định trên là của bạn, ngày 30/12/2026.

### Trạng thái công việc của phần 2C, M1 và M7

| Trạng thái | Việc |
|---|---|
| Đã thực hiện | Bản sửa đối chiếu tin; tách bốn nhóm email; điều tra độ trễ phiên 29/12 |
| Đã kiểm thử | 210/210 kiểm thử đạt, gồm 9 cỡ danh sách từ 0 đến 500 tin |
| Đã triển khai | `7d5021b`, 09:38 ngày 30/12. Khôi phục về `1f7b2f6` khi cần |
| Đã kiểm chứng trên dữ liệu thật | 29/12 khớp từng mã tin: HOSE 101/101, UPCoM 60/60 |
| Đang chờ dữ liệu | Bỏ sót trọn ngày và dòng đọc trọn chu kỳ (31/12); 4 phiên khảo sát (đến 05/01/2027) |
| Chưa thực hiện | Đổi chính sách gửi P1 mã nhỏ; đo giờ thư vào hộp thư; 4 lỗi nhỏ của 2C |

## Trả lời 8 câu hỏi

### 1. Dữ liệu sau chuyển sàn đã ổn định chưa?

**Đã ổn định.** 299/299 mã đúng sàn, 0 mã trùng, 0 mã thiếu dữ liệu, lịch sử HNX còn đủ. M2, M4, M5, M6 của 60 phiên trước không đổi. Đối chiếu phiên 29/12: 13 đạt, 1 lưu ý, 0 sai.

### 2. M9-2 đã đủ độ tin cậy để dùng vào nghiên cứu chưa?

**Đủ cho nghiên cứu mô tả, chưa đủ để làm tín hiệu giao dịch.**

- Hai kết quả vững qua mọi cách ghép: rủi ro nặng 5 phiên (−1,45%) và cổ tức 5, 20 phiên (+0,51%, +1,09%), so với nhóm tương đồng.
- **Không loại tin nào có lãi tuyệt đối sau phí** ở mức trung vị.
- 83/91 phép so không có ý nghĩa.
- Toàn bộ là trong mẫu. Sau ngày chốt mới có 2 sự kiện đủ thanh khoản.

### 3. Nguồn nào nên giữ, thay thế hoặc loại bỏ?

| Nguồn | Đề xuất | Lý do |
|---|---|---|
| HOSE | Giữ, nguồn chính | Trễ khoảng 30 giây; 28–29/12 khớp 186/186 mã tin |
| HNX | Giữ | Nguồn gốc của UPCoM; 28–29/12 khớp 178/178 mã tin |
| VNDirect, tin | Giữ làm dự phòng | Trễ 30 phút |
| VNDirect, cuối ngày | Giữ | Đủ mã, khớp nến |
| VNDirect, trong phiên | Chưa dùng | Phiên 29/12: P95 386 giây; 57/85 lần trễ là do trả bản cũ |
| VPS | Không dùng | Cần văn bản đồng ý |
| FRED, `www.imf.org` | Bỏ đường gọi trực tiếp | 0/30; đã có nguồn thay |
| Cổng dữ liệu NHNN | Tìm nguồn thay | 0/30; 5 chuỗi đang trống |
| SSI, DNSE | Cần bạn hỏi | Ứng viên chính cho M1 |

### 4. Hạ tầng miễn phí có đáp ứng được dữ liệu trong phiên không?

**Đáp ứng được việc thu thập, chưa đáp ứng được độ tươi.**

- Một job dài do Cloudflare gọi đọc đều 60 giây một lần. Dung lượng nén khoảng 42 MB một năm **[Ước tính]**.
- Lịch chạy của GitHub không dùng được: mốc 15:30 trễ 38–59 phút.
- Độ trễ nằm ở nguồn (khoảng 70 giây ở trung vị, 190–310 giây ở P95). Thuê máy chủ không sửa được.
- Hạn mức miễn phí có thể bị vượt: ngày 28/12 đã vượt và làm 2C ngừng gần 3 giờ. Sau khi sửa, mức dùng ước tính khoảng 67%, xác nhận sau 07:00 ngày 31/12.

### 5. VietStride nhận thông tin chậm bao lâu so với nguồn gốc?

| Đường đi | Nhận tin, trung vị | Email P1, trung vị |
|---|---|---|
| Từ HOSE | 21 giây | 93 giây |
| UPCoM, đọc thẳng HNX | 8 phút | 10 phút (1 tin) |
| P1 của mã dưới 1.000 tỷ, từ HOSE | Như dòng HOSE | 14 giờ, vì chờ bản tin |
| Qua VNDirect | 30 phút | 47 phút |
| Tất cả | 23 phút | 43 phút |

Giờ email đến hộp thư chưa đo. Số liệu vĩ mô chưa có lần đo thật nào.

### 6. Có bằng chứng cổ phiếu đã chạy trước cảnh báo không?

**Có dấu hiệu ở dữ liệu ngày, chưa có bằng chứng ở mức phút.** Trong 20 phiên trước tin, mã có tin rủi ro nặng giảm 2,65%, mã có tin cổ tức tăng 1,03%; ngày ngẫu nhiên là 0,06%. Với tin rủi ro nặng, phần giảm trước tin lớn hơn phần giảm sau khi có thể giao dịch (−0,44% sau 5 phiên). Kết quả này không chứng minh rò rỉ thông tin.

### 7. Đã đủ điều kiện triển khai M1A, M7 và M3 chưa?

**Chưa.**

- **M1A:** mới có 1/5 phiên, độ trễ chưa đạt 120 giây, chưa rõ quyền khai thác.
- **M7:** mới có 1/5 phiên. Tự doanh chỉ phủ khoảng 67 mã và về sau 18:18; không có số mua bán chủ động toàn thị trường.
- **M3:** chưa có kết quả nào để xét. Nên chờ M1A và M7.

### 8. Rủi ro nào có thể khiến người dùng quyết định sai?

| # | Rủi ro | Mức | Hiện trạng |
|---|---|---|---|
| 1 | Tín hiệu ghi "Lợi nhuận quý" nhưng dùng lợi nhuận 4 quý. Ở 94/391 mã, riêng quý đi ngược chiều | **Cao** | **Đã đổi tên chiều 29/12.** Tín hiệu "Cung cầu ngành" sai tên cùng kiểu cũng đã đổi |
| 2 | Hiểu "vượt nhóm tương đồng" là có lãi. Lệnh theo tin cổ tức vẫn lỗ 0,79% sau 5 phiên | Cao | Đã ghi trong báo cáo |
| 3 | Nhãn P1 sai 44% trong mẫu, 22% nếu bỏ chứng quyền | Trung bình | Chưa sửa |
| 4 | Tin quan trọng nằm trong file đính kèm hoặc tiêu đề chung bị xếp P3 | Trung bình | Chưa có chức năng |
| 5 | Tin đến qua VNDirect chậm 30 phút; giá có thể đã đi | Trung bình | Do nguồn |
| 6 | 70,6% sự kiện thuộc mã kém thanh khoản, ngoài kết luận của M9-2 | Trung bình | Đã tách riêng |
| 7 | So độ rộng HOSE trước và sau 28/12 mà quên có thêm 299 mã | Thấp | Đã có dòng "HOSE cũ" |

## Báo cáo chi tiết theo mẫu chung

### Hiện trạng trước khi thực hiện

Sáng 29/12: 2D được nghiệm thu có điều kiện, chuyển sàn mới có đối chiếu một ngày, 2C ngừng gần 3 giờ trong đêm, khảo sát nguồn vừa bắt đầu phiên thường đầu tiên.

### Vấn đề phát hiện và nguyên nhân gốc

| Vấn đề | Nguyên nhân gốc | Trạng thái |
|---|---|---|
| 2C ngừng gần 3 giờ | Truy vấn quét cả bảng, vượt hạn mức đọc | Đã sửa |
| Bỏ sót tin đính chính, thay thế | `\b` của JavaScript không hiểu chữ có dấu | Đã sửa |
| Lịch nghỉ 2026, 2027 sai | Lập trước khi có thông báo của HOSE | Đã sửa |
| Giờ tin Chính phủ lệch 7 giờ | Nguồn không ghi múi giờ | Đã sửa |
| Tên tín hiệu lợi nhuận sai | Hiểu nhầm định nghĩa mã 52015 | Đã đổi tên |
| Tên tín hiệu "Cung cầu ngành" sai cùng kiểu | Hiểu nhầm định nghĩa mã 52016, 53006 | Đã đổi tên |
| Nhãn sự kiện lẫn | Phân loại chỉ theo từ khóa trong tiêu đề | Chờ duyệt, M9-3 |
| Kế hoạch 2D ghi sai lịch sử nến 1 phút | Lần thử cũ chỉ xem nến đầu tiên | Đã ghi chú |

### Nội dung đã sửa và file thay đổi

| Commit | File | Khôi phục |
|---|---|---|
| `d3b9966`, `e901cf2` | `scheduler/store.js`, `scheduler/events.js`, `tests/events.test.js` | `git revert` |
| `b4e414b` | `tools/m9-audit.js`, `tools/nghiem-thu-san.js`, `.github/workflows/nghiem-thu.yml`, `.github/workflows/tests.yml` | `git revert` |
| `0a2bf18` | `market-brief.js`, `tools/do-nguon-2d.js`, hai file kiểm thử | `git revert` |
| `3a7338e` | `scheduler/events.js`, `tests/events.test.js` | `git revert` |
| `2732993`, `ac5c13c` | `signals.js`, `run-signals.js`, `README.md`, `tests/signals.test.js` | `git revert` |
| `0b39577` | `signals.js`, `README.md`, `tests/signals.test.js` | `git revert` |
| `7d5021b` | `scheduler/store.js`, `tests/events.test.js` | Lấy lại hai tệp từ `1f7b2f6` |

Không đổi công thức chấm điểm, trọng số, ngưỡng, xếp hạng. Không xóa dữ liệu lịch sử. Không phát sinh chi phí.

### Phương pháp kiểm thử, kết quả và bằng chứng

| Kiểm thử | Run | Kết quả |
|---|---|---|
| Toàn bộ kiểm thử | `52473703327` | Đạt |
| Chạy thử 2D | `52473703268` | Đạt |
| Kiểm toàn kho sau chuyển sàn | `52473706615` | 24 đạt, 2 lưu ý, 0 sai |
| Kiểm định M9-2 | `52472185829`, `52473706615` | Lặp lại được |
| Bộ hẹn giờ | `52474172490` | Đạt |

**Code chạy đúng không chứng minh phương pháp đầu tư có hiệu quả.** Các kiểm thử trên chỉ xác nhận số được tính đúng.

### Hạn chế còn tồn tại

- Giá, vốn hóa và phần lớn tin cùng từ VNDirect. Lỗi của chính VNDirect có thể không bị phát hiện.
- Việc đọc nhãn chỉ do một người thực hiện.
- Mới có một phiên thường đo đủ.

### Nhiệm vụ chưa hoàn thành

| Việc | Khi nào | Ai |
|---|---|---|
| Tỷ lệ bỏ sót trọn ngày 30/12 | Sau 00:05 ngày 31/12 | Claude đọc |
| Dòng đọc trọn chu kỳ của 2C | Sau 07:00 ngày 31/12 | Claude đọc |
| Kiểm chuyển sàn sau 20 phiên | Cuối tháng 01/2027 | Claude |
| Khảo sát đủ 5 phiên thường | 05/01/2027 | Tự chạy |
| Độ trễ NSO | Đầu tháng 01/2027 | Tự đo |
| Kiểm M9-2 ngoài mẫu | Từ tháng 02/2027 **[Ước tính]** | Tự tích lũy |

### Đề xuất bước tiếp theo

1. Bạn chọn chính sách gửi cho P1 của mã nhỏ: giữ nguyên, thêm bản tin 20:30, hoặc gửi ngay. Số liệu ở mục 2.5 báo cáo giám sát 2C.
2. Xét M7 và M1A sau ngày 05/01/2027.

M9-3, đọc PDF, phân loại sự kiện, chỉ tiêu tài chính, NHNN, SSI và DNSE có báo cáo riêng, không lặp lại ở đây.

## Lịch sử thay đổi

| Lúc | Thay đổi |
|---|---|
| 29/12, 14:50 | Bản đầu. Chuyển sàn CONDITIONAL PASS, 0/5 phiên khảo sát |
| 30/12, 10:15 | Ghi quyết định nghiệm thu; chuyển sàn và tên tín hiệu lên PASS; cập nhật bản sửa `7d5021b`, 1/5 phiên, số mới của 2C |
