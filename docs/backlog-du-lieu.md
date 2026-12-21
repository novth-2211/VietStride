# Backlog dữ liệu lịch sử còn thiếu và nguồn cần theo dõi (trước Giai đoạn 3)

Lập ngày 21/12/2026, theo danh sách cách ly `data/a/quarantine.json` lúc 18/12/2026 08:42Z và trạng thái nguồn của lần chạy 50273569152.

Quy ước cho mọi việc nạp lùi:

- Ghi vào kho theo thời điểm với lý do `nap-lui`, thời điểm thấy là lúc nạp. Truy vấn khả dụng thật (`pitAsOf`) vì thế không dùng được số nạp lùi cho các thời điểm trước đó.
- Không tự điền số. Thiếu nguồn thì để trống (MISSING).

## 1. Kỳ dữ liệu còn thiếu trong cửa sổ đang dùng (MISSING)

| Chuỗi | Kỳ thiếu | Nguyên nhân đã biết | Cách bổ sung | Ưu tiên |
|---|---|---|---|---|
| `nso.core`: lạm phát cơ bản | 2025-12 | Báo cáo tháng 12 chỉ ghi lạm phát cơ bản bình quân cả năm, không có số của tháng | Lấy từ thông cáo CPI riêng của Cục Thống kê, hoặc NHNN; không suy ra từ số bình quân | Trung bình |
| `nso.iip`: IIP | 2026-02, 2026-04, 2026-05 | Câu trong báo cáo khác mẫu (IIP chỉ nêu theo quý, hoặc chỉ nêu so với tháng trước) | Thêm mẫu câu vào `nso-parse.ps1` kèm ca kiểm thử từ văn bản gốc | Cao |
| `nso.exp`, `nso.imp`: xuất, nhập khẩu | 2026-10 | Báo cáo tháng 10 chỉ nêu lũy kế 10 tháng | Mẫu câu mới, hoặc số của Cục Hải quan | Trung bình |
| `nso.pubinv`: giải ngân đầu tư công | 2025-11 đến 2026-09 (11 kỳ) | Báo cáo nêu lũy kế và % kế hoạch, không có tốc độ của tháng so với cùng kỳ | Đổi định nghĩa chuỗi sang lũy kế từ đầu năm so với cùng kỳ (cần phê duyệt vì đổi chỉ tiêu), hoặc lấy số của Bộ Tài chính | Cao |
| `nso.fdi`: FDI thực hiện | 2025-12 | Báo cáo tháng 12 chỉ nêu cả năm | Số cả năm là số đúng cho kỳ 12: thêm mẫu câu | Thấp |

## 2. Lịch sử dài trước cửa sổ 13 báo cáo

| Dữ liệu | Hiện có | Cần cho Giai đoạn 3 | Ghi chú |
|---|---|---|---|
| Các chỉ tiêu của Cục Thống kê (CPI, lạm phát cơ bản, IIP, bán lẻ, xuất nhập khẩu, đầu tư công, FDI) | Từ 11/2025 | Từ 2019 | Đã quét thử 50 báo cáo (11/2022–11/2026) bằng bộ đọc 2B. 26 lỗi CPI của bộ đọc cũ được kê trong `docs/cpi-lich-su-2b.md`. Cần nạp toàn bộ bằng bộ đọc 2B, đối chiếu từng kỳ |
| Tín dụng (NHNN) | Năm hiện tại | Từ 2019 | Trang NHNN chỉ có năm hiện tại; cần lưu từng tháng lâu dài |
| M2 (NHNN) | 12 tháng gần nhất | Từ 2019 | Định nghĩa: số dư cuối tháng (tỷ đồng) |
| Tỷ giá trung tâm, OMO, tín phiếu | Từ 15/12/2026 (`sbvHist`) | Ít nhất 91 ngày liên tục cho OMO | Chưa tính bơm/hút ròng cho tới khi đủ dữ liệu đáo hạn (xem mục 3) |
| Hàng hóa, tỷ giá theo ngày (`a/mk`) | Từ 2019 | Đủ | Đã qua cách ly |
| Lợi suất Mỹ, EFFR, USD rộng | Từ 2019 (FRED, nay qua nguồn gốc) | Đủ | — |

## 3. Nguồn đang lỗi, theo dõi mỗi lần chạy

| Nguồn | Tình trạng 18/12/2026 | Ảnh hưởng | Việc cần làm |
|---|---|---|---|
| FRED (`fred.stlouisfed.org`) | Lỗi mạng từ máy GitHub, bộ ngắt đang dừng (đợt 8) | Không: DFF, DGS2, DGS10, DTWEXBGS lấy từ nguồn gốc cùng định nghĩa | Giữ bộ ngắt; khi hồi phục thì so khớp với nguồn gốc |
| Lãi suất liên ngân hàng (`dttktt.sbv.gov.vn`) | Hết giờ chờ từ cả GitHub lẫn Cloudflare | Chỉ tiêu không có số | Tìm nguồn thay thế hợp lệ (thông cáo NHNN hằng tuần) |
| Lãi suất điều hành (`sbv.gov.vn/lãi-suất1`) | 403 (tường lửa NHNN) | Thông tin | Như trên |
| Lãi suất huy động | Chưa có nguồn | Không có chỉ tiêu | Chọn nguồn (biểu lãi suất công bố của các ngân hàng lớn) |
| Các trang NHNN qua máy chủ trang | Từ 18/12: các trang trả về nội dung không đọc được | Dùng số cũ, có ghi "giữ số cũ từ" | Bản sửa 21/12 chỉ lưu đệm trang đọc được, thêm bộ ngắt 3 giờ và ghi dấu hiệu trang để chẩn đoán |
| OMO | Có khối lượng ngày, chưa có lịch đáo hạn | Chỉ hiển thị | **Không tính bơm/hút ròng** khi chưa đủ dữ liệu đáo hạn đối chiếu được; kiểm thử `sbv.test.js` chặn việc dùng |
| World Bank | Hết giờ chờ xen kẽ | Lãi suất cho vay năm 2023 (số năm) | Giữ số cũ |
