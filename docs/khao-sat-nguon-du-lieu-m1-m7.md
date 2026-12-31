# Khảo sát nguồn dữ liệu cho M1 và M7

Ngày lập: 29/12/2026, cập nhật 07:30 ngày 31/12/2026. **Kết quả tạm thời.**

**M1A, M1B, M3, M7: PENDING** (bạn quyết định ngày 30/12/2026). Đủ 2/5 phiên thường. Còn 31/12/2026, 04 và 05/01/2027.

**Cả hai phiên đều không đạt mức P95 120 giây:** 29/12 là 386 giây, 30/12 là 384 giây. Nguyên nhân chính là VNDirect, không phải cách đo. Nếu luôn giữ bản mới nhất, P95 của cả hai phiên vẫn là 252 giây. Chi tiết ở mục 7.1b và 7.1c.

Ký hiệu: **[Đo]** số đo được; **[Ước tính]** số suy ra; **[Giả định]** chưa có bằng chứng.

## 1. Hiện trạng trước khi thực hiện

- Khảo sát chạy ba ca mỗi ngày giao dịch (08:15, 12:45, 21:00) đến 08/01/2027.
- Báo cáo chỉ có P50 và P95. Kế hoạch 2D ghi nến 1 phút có từ 31/12/2025.

## 2. Vấn đề phát hiện

1. **VNDirect trả bản cũ xen bản mới.** Sáng 29/12, 20 trên 135 lần đọc có khối lượng lũy kế thấp hơn lần trước, mỗi lần tới hàng trăm mã.
2. **Lịch sử nến 1 phút ngắn hơn đã ghi.** Chuỗi liên tục chỉ có từ khoảng 29/06/2026. Trước đó chỉ còn lẻ hai ngày 31/12/2025 và 31/03/2026.
3. **Lịch nghỉ thiếu hai ngày của 2027**, có thể làm sai việc nhận phiên thường.
4. **Lịch chạy của GitHub không giữ giờ**, xem mục 7.4.

## 3. Nguyên nhân gốc

- **Bản cũ xen bản mới [Giả định]:** nhiều máy chủ hoặc bộ nhớ đệm của VNDirect cập nhật lệch nhau. Không kiểm chứng được từ bên ngoài.
- **Nhận định sai về lịch sử nến:** lần thử trước chỉ xem nến đầu tiên của chuỗi, không đếm từng ngày. Đầu chuỗi đúng là 31/12/2025, nhưng ở giữa trống.
- **Lịch nghỉ:** xem báo cáo chuyển sàn, mục 3.

## 4. Nội dung đã sửa

- Báo cáo khảo sát có thêm P99 của độ trễ, thời gian tải và nến.
- Lịch giao dịch dùng để nhận phiên thường đã khớp thông báo của HOSE. Năm phiên còn lại đều là ngày giao dịch; 01/01/2027 nghỉ.

## 5. Danh sách file thay đổi

| File | Commit | Nội dung |
|---|---|---|
| `tools/do-nguon-2d.js` | `0a2bf18` | Thêm P99 |
| `tests/do-nguon-2d.test.js` | `0a2bf18` | Kiểm thử P99 và số cột bảng |
| `market-brief.js` | `0a2bf18` | Lịch nghỉ |

## 6. Phương pháp kiểm thử

- **Bảng giá:** mỗi phút đọc toàn thị trường. Độ trễ = giờ đọc trừ giờ khớp mới nhất thấy trong bản đó.
- **Đối chiếu:** 48 mã, khoảng 5 phút một lần, so với bảng giá VPS.
- **Nến:** 6 mã, khoảng 5 phút một lần. Sau phiên so tổng khối lượng nến với khối lượng ngày của 48 mã.
- **Sau phiên:** đọc 15 phút một lần từ 14:50 đến 18:30, thêm lúc 21:00 và 08:30 sáng sau.
- Bảng 7.1 chỉ tính khớp lệnh liên tục và bỏ 5 phút đầu buổi chiều. Số gốc theo ngày (75 / 386 / 3.536) tính cả ATC và không bỏ lần nào; mục 7.1b dùng cách này.

## 7. Kết quả và số liệu thực tế

### 7.1 Độ trễ và độ ổn định trong phiên [Đo]

| Chỉ tiêu | 28/12 sáng | 28/12 chiều | 29/12 sáng |
|---|---|---|---|
| Loại phiên | Đặc biệt | Đặc biệt | Thường |
| Đọc bảng giá thành công | 156/157 | 127/128 | 157/157 |
| Độ phủ mã | 100% | 100% | 99,93% (thiếu KPF, đã hủy niêm yết) |
| Mã trùng | 0 | 0 | 0 |
| Trễ bản đọc, P50 / P95 / P99 (giây) | 74 / 433 / 536 | 71 / 489 / – | 74 / 373 / 494 |
| Trễ nếu giữ bản mới nhất | 73 / 194 / 252 | 71 / 309 / 320 | 73 / 253 / 294 |
| Phút có trễ dưới 120 giây | 74% | 60% | 70% |
| Thời gian tải, P50 / P95 / P99 (ms) | 566 / 1.499 / 1.977 | 587 / 1.961 / 3.374 | 617 / 1.709 / 2.327 |
| Lần đọc có khối lượng lùi | 21/134 | 11/84 | 20/135 |
| Lần đọc không có gì mới | 38/134 | 30/84 | 50/135 |
| Nến 1 phút, trễ P50 / P95 / P99 (giây) | 75 / 196 / 413 | 72 / 103 / 194 | 75 / 136 / 383 |

- **Mức yêu cầu 120 giây ở P95: chưa đạt**, kể cả khi giữ bản mới nhất.
- **Nến** của mã thanh khoản tốt (FPT, HPG, SSI) ổn định: P99 dưới 80 giây. Phần trễ dài là của VGI, mã ít giao dịch.

**Tách ba loại độ trễ:**

| Loại | Số đo |
|---|---|
| Nhà cung cấp | Khoảng 70 giây ở P50, 190–310 giây ở P95 (sau khi giữ bản mới nhất) |
| Thu thập (tải về) | 0,6 giây ở P50, 1,5–2 giây ở P95 |
| Xử lý nội bộ | Chưa đo. Module chưa có |

Gần như toàn bộ độ trễ nằm ở nhà cung cấp. Tăng tốc phía ta không giúp được.

### 7.1b Điều tra độ trễ phiên 29/12 [Đo]

240 lần đọc trong giờ khớp lệnh (khớp liên tục và ATC). Có **85 lần trễ trên 120 giây**. Danh sách đầy đủ kèm số gốc: [do-tre-bat-thuong-phien-29122026.csv](do-tre-bat-thuong-phien-29122026.csv).

| Nguyên nhân | Số lần | Trễ lớn nhất | Giải thích |
|---|---|---|---|
| Nguồn trả bản cũ sau khi đã trả bản mới | 57 | 628 giây (không kể một lần 5.576 giây lúc 13:03) | Khối lượng lũy kế tụt lại, ví dụ TNG từ 45.500 về 42.100 lúc 09:25 |
| Nguồn chưa cập nhật | 26 | 374 giây | Không có bản nào mới hơn để dùng |
| Nghỉ trưa bị tính vào độ trễ | 2 | 5.456 giây | 13:00 và 13:01, giờ khớp cuối vẫn là 11:30 |

| Cách tính, đủ 240 lần đọc | P50 | P95 | P99 | Lâu nhất | Số lần trên 120 giây |
|---|---|---|---|---|---|
| **Số gốc, dùng để nghiệm thu** | 75 | **386** | 3.536 | 5.576 | 85 |
| Tính lại từ 13:00 cho các lần dính nghỉ trưa | 75 | 374 | 495 | 628 | 83 |
| Luôn giữ bản mới nhất | 74 | 252 | 268 | 374 | 58 |

Trả lời từng điểm bạn yêu cầu kiểm tra:

| Điểm kiểm tra | Kết quả |
|---|---|
| Nghỉ trưa | Đẩy P99 lên 3.536 giây (3 lần đọc 13:00–13:03). Gần như không đổi P95 |
| Khác biệt giữa sáng và chiều | Không đáng kể: P50 74 và 86 giây (khớp liên tục); cả hai buổi đều vượt 120 giây ở P95 |
| Thời điểm khớp cuối | Nguồn ghi giờ khớp theo từng đợt, bước cập nhật P50 120 giây, dài nhất 420 giây |
| Bản cũ xen bản mới | Nguyên nhân lớn nhất: 57/85 lần |
| Mã ít thanh khoản | Không ảnh hưởng: phép đo lấy giờ khớp mới nhất của cả thị trường. Riêng nến của mã ít giao dịch thì có |
| Độ trễ thật của nguồn | Có. Khi trễ trên 120 giây, khối lượng VNDirect chỉ bằng 96,5% của VPS; khi dưới 120 giây là 99,6% |
| Múi giờ, cách đo | Không lệch múi giờ (trễ nhỏ nhất 12 giây). Cách đo có một điểm chưa tốt: tính cả nghỉ trưa |

Không loại lần đọc nào. Công cụ đo giữ nguyên để năm phiên so được với nhau.

### 7.1c Phiên 30/12 so với 29/12 [Đo]

| Chỉ tiêu | 29/12 | 30/12 |
|---|---|---|
| Lần đọc trong giờ khớp lệnh | 240 | 239 (1 lần lỗi) |
| **Số gốc, P50 / P95 / P99 (giây)** | 75 / **386** / 3.536 | 84 / **384** / 5.530 |
| Tính lại từ 13:00, P95 / P99 | 374 / 495 | 383 / 492 |
| Luôn giữ bản mới nhất, P95 / P99 | 252 / 268 | 252 / 324 |
| Số lần trễ trên 120 giây | 85 | 105 |
| Do nguồn trả bản cũ | 57 | 64 |
| Do nguồn chưa cập nhật | 26 | 39 |
| Do nghỉ trưa bị tính vào | 2 | 2 |
| Nến khớp khối lượng ngày | 48/48 mã | 48/48 mã |

Hai phiên cho kết quả gần như nhau, nên độ trễ là đặc điểm lặp lại của nguồn. P99 ngày 30/12 cao hơn vì có 5 lần đọc từ 13:00 đến 13:05 dính mốc 11:30, trong đó 3 lần là bản cũ. Danh sách 105 lần: [do-tre-bat-thuong-phien-30122026.csv](do-tre-bat-thuong-phien-30122026.csv).

### 7.2 Độ chính xác so với nguồn khác [Đo]

| Phép so | 28/12 | 29/12 sáng |
|---|---|---|
| Khối lượng khớp, VNDirect / VPS, trung vị | 98,0–98,3% | 98,5% |
| Khối ngoại, VNDirect / VPS, trung vị | 99,6–99,8% | 99,8% |
| Tổng nến 1 phút so với khối lượng ngày, lệch dưới 1% | 48/48 mã | Chưa có |

Khối lượng VNDirect thấp hơn vì trễ hơn, không phải vì thiếu: cuối phiên hai nguồn bằng nhau.

### 7.3 Số sau phiên về lúc nào [Đo, phiên 28/12]

| Dữ liệu | Về đủ |
|---|---|
| Giá, khối lượng khớp | Trước 15:05 |
| Khối ngoại | Đổi thêm lúc 18:02 và một lần nữa trước 08:30 sáng sau |
| Thỏa thuận | 63 mã lúc 15:05, 76 mã lúc 21:00 |
| Tự doanh | 0 mã lúc 18:18, 67 mã lúc 21:00 |
| Vốn hóa | 0 mã lúc 21:00, 1.515 mã lúc 08:30 sáng sau |

**Với M7:** không được chốt dòng tiền ở lần xuất bản 16:30. Tự doanh chỉ phủ khoảng 67 mã một phiên.

### 7.4 Hạ tầng [Đo]

| Hạng mục | Kết quả |
|---|---|
| Hàng đợi GitHub Actions (228 job) | P50 7 giây, P95 19 giây, lâu nhất 22 giây |
| Lịch chạy của GitHub | Mốc 15:30 bắt đầu trễ 38–59 phút; lịch cảnh báo chỉ chạy khoảng 36% số mốc |
| Bộ hẹn giờ Cloudflare gọi GitHub | Lệch vài giây so với phút định trước |
| Một job đọc mỗi phút | Khoảng cách hai lần đọc: P50 60 giây, P95 61–62, dài nhất 120 |
| Cloudflare ngày 28/12 | 1.439 lượt gọi Worker, 13.042 dòng ghi, 5,08 triệu dòng đọc (**vượt hạn mức 5 triệu**, đã sửa) |

**Dung lượng, theo cách lưu chỉ mã có thay đổi** (28/12: 837 KB, nén còn 170 KB):

| Thời gian | Nén [Ước tính] | Chưa nén [Ước tính] |
|---|---|---|
| 1 tháng (21 phiên) | 3,6 MB | 18 MB |
| 6 tháng (124 phiên) | 21 MB | 104 MB |
| 12 tháng (248 phiên) | 42 MB | 208 MB |

Lưu nến 1 phút đủ mở, cao, thấp, đóng cho cả thị trường nặng hơn: khoảng 10 KB một mã một phiên khi chưa nén, tối đa khoảng 15 MB một phiên **[Ước tính]**.

**Kết luận về hạ tầng:** thu thập mỗi phút là làm được trên hạ tầng miễn phí, với điều kiện gọi bằng Cloudflare và chạy một job dài mỗi buổi. Hạn chế: job hỏng giữa buổi thì mất đoạn đó, không có cam kết dịch vụ, và không bù được độ trễ của nguồn.

### 7.5 Dữ liệu nào có ở đâu

| Dữ liệu | VNDirect | VPS (chưa có quyền) | Nguồn có tài liệu chính thức |
|---|---|---|---|
| Nến 1 phút | Có, từ khoảng 29/06/2026 | – | SSI FastConnect: có, 1 năm lịch sử |
| Giá, khối lượng, giá trị | Có | Có | SSI, DNSE |
| Mua, bán chủ động | Chưa thấy | Chưa thấy; chỉ có bên của lệnh khớp cuối | Chưa rõ |
| Khối ngoại trong phiên | Có | Có | SSI, chưa kiểm |
| Tự doanh | Sau phiên, khoảng 67 mã | – | Chưa rõ |
| Dòng tiền ngành | Tính từ giá trị và phân ngành | – | – |
| Độ sâu lệnh | Chưa thấy | 3 bước giá mỗi bên | Chưa rõ |

### 7.6 Điều kiện sử dụng

| Nguồn | Tự động đọc | Hiển thị trên trang | Chi phí | Đánh giá |
|---|---|---|---|---|
| VNDirect `api-finfo` | `robots.txt` cho phép; cấm dùng huấn luyện AI | Chỉ nên hiển thị số tổng hợp | 0 đồng | Giữ cho cuối ngày |
| VNDirect `dchart` | Không có tài liệu, không có `robots.txt` | Chưa có quyền rõ ràng | 0 đồng | Chỉ khảo sát |
| VPS | Điều khoản yêu cầu có văn bản đồng ý | Không | 0 đồng | **Không bật** |
| SSI FastConnect | Có tài liệu, cần tài khoản được duyệt | Chưa rõ | Chưa rõ | Ứng viên chính |
| DNSE LightSpeed | Có tài liệu, cần tài khoản | Chưa rõ | Chưa rõ | Ứng viên dự phòng |

Giới hạn số lần gọi của VNDirect không được công bố. Khảo sát chưa bị chặn lần nào ở mức một lần mỗi phút.

### 7.7 Trạng thái theo module

| Module | Trạng thái | Lý do |
|---|---|---|
| M1A, thu thập trong phiên | PENDING | Chưa đủ phiên; bảng giá VNDirect không đạt 120 giây; chưa có quyền khai thác rõ ràng |
| M1B, cảnh báo trong phiên | PENDING | Chờ M1A |
| M7, dòng tiền | PENDING | Chưa đủ phiên; số về muộn, tự doanh phủ hẹp |

## 8. Bằng chứng có thể kiểm tra lại

- Khảo sát: run `52200804503`, `52233963028`, `52310218859` (28/12), `52423525968` (sáng 29/12). Ca chiều 29/12 là run `52458824759`. Tổng hợp là run `52663883015`.
- Mọi lần đọc được lưu trong artifact 90 ngày, tức đến cuối tháng 3/2027.

## 9. Hạn chế còn tồn tại

- Một buổi sáng phiên thường không đại diện cho 5 phiên. Phiên 28/12 thanh khoản khác thường.
- Độ trễ đo theo giờ khớp mới nhất của cả thị trường. Từng mã có thể trễ hơn.
- Chưa có nguồn thứ ba để phân xử khi VNDirect và VPS lệch nhau.
- Chưa chứng minh lịch sử nến trượt dần. Mốc 29/06 cách hôm nay đúng 6 tháng nên **có thể** mỗi ngày mất thêm một ngày cũ.

## 10. Nhiệm vụ chưa hoàn thành

| Việc | Khi nào |
|---|---|
| Đủ 5 phiên thường | Hết 05/01/2027, hệ thống tự đo |
| Tổng hợp và kết luận M1, M7 | Từ 06/01/2027 |
| Kiểm mốc đầu của lịch sử nến có trượt không | Đọc lại sau vài phiên |

## 11. Đề xuất bước tiếp theo

1. Để khảo sát chạy tiếp, không đổi gì.
2. **Bạn hỏi SSI và DNSE** về phí, giới hạn số lần gọi và quyền hiển thị lại trên trang công khai. Tôi không đăng ký thay. Đây là việc quyết định M1 có làm được hay không.
3. **Kiến trúc nếu sau này được duyệt:** Cloudflare gọi đúng giờ → một job dài mỗi buổi đọc mỗi phút, luôn giữ bản mới nhất → lưu phần thay đổi → sau phiên thay bằng nến chính thức. Trang chỉ hiển thị số tổng hợp kèm giờ dữ liệu.
4. Nếu lịch sử nến trượt thật, cân nhắc lưu nến của riêng những ngày có tin quan trọng. Việc này thuộc M1A nên cần bạn duyệt và cần rõ quyền khai thác trước.

## Lịch sử thay đổi

| Lúc | Thay đổi |
|---|---|
| 29/12, 14:45 | Bản đầu, 0/5 phiên thường, chỉ có số buổi sáng |
| 30/12, 09:40 | Đủ 1/5 phiên, thêm số trọn phiên 29/12; nến khớp khối lượng ngày 48/48 mã |
| 30/12, 10:00 | Ghi quyết định PENDING. Điều tra 85 lần đọc trễ, thêm mục 7.1b và tệp CSV |
| 31/12, 07:30 | Đủ 2/5 phiên. Thêm phiên 30/12 (mục 7.1c, tệp CSV), tổng hợp ở run `52869743893` |
