# VietStride · Sổ tín hiệu chứng khoán

Bảng lọc và phân tích hơn 1.500 cổ phiếu trên HOSE, HNX và UPCoM, gồm 5 tab:

| Tab | Nội dung |
|---|---|
| Tổng quan thị trường | Biểu đồ VN-Index, VN30, HNX, UPCoM (nến ngày và trong ngày), định giá P/E, P/B, ROE theo nhóm, thanh khoản 60 phiên, top biến động, cổ phiếu đạt nhiều tiêu chí, nhóm dẫn dắt, tổng quan ngành, khối ngoại mua/bán ròng, nhận định tự động, tin tức, sự kiện doanh nghiệp |
| Bảng điện tử | 3 bước giá mua/bán, khớp lệnh, khối ngoại; tự làm mới 10 giây trong giờ giao dịch (nguồn VPS) |
| Danh sách theo dõi | Các mã gắn ★ (chọn Mua để ghi giá, khối lượng và theo dõi lãi lỗ, hoặc chỉ Theo dõi) cùng khuyến nghị, điểm số, số phương pháp đạt, tín hiệu, mức cắt lỗ/mục tiêu, tin tức và sự kiện của danh mục |
| Bộ lọc tín hiệu | Lọc theo cả 3 sàn, VN30, từng sàn hoặc danh sách theo dõi: mã có tín hiệu mua (phá nền, giao cắt vàng, MACD, về hỗ trợ MA50…) và tín hiệu xấu cần cân nhắc cắt lỗ |
| Bộ lọc cổ phiếu | Lọc toàn thị trường theo sàn hoặc rổ VN30, ngành, thanh khoản, khuyến nghị; xếp theo điểm, số phương pháp đạt, tiềm năng so với giá hợp lý |
| Phân tích mã | Hồ sơ từng mã với biểu đồ, báo cáo nghiên cứu theo 7 bước, giá trị hợp lý, dự phóng 5 năm, rủi ro và phản biện, kế hoạch giá, vị thế đang giữ, so sánh với các mã cùng ngành |

Mỗi người dùng đăng nhập bằng tên đăng nhập và mật khẩu. Danh sách theo dõi, lệnh mua và mã xem gần đây được lưu theo tài khoản trên máy chủ nên mở trên máy nào cũng thấy như nhau. Trình duyệt chỉ gửi lên khóa đã kéo giãn bằng PBKDF2, không gửi mật khẩu gốc.

## Quy trình nghiên cứu

Mỗi mã đi qua quy trình từ trên xuống, kết hợp phân tích doanh nghiệp từ dưới lên:

1. **Kinh tế vĩ mô**: chưa có nguồn số liệu lãi suất, lạm phát, tỷ giá, nên đo gián tiếp qua xu hướng VN-Index (so với MA50, MA200, 3 tháng), độ rộng thị trường và beta của mã.
2. **Phân tích ngành**: tăng trưởng lợi nhuận trung vị, sức mạnh giá so với VN-Index, tỷ lệ mã trên MA50 và định giá của ngành. Trung vị ngành chỉ tính trên các mã có thanh khoản từ 0,5 tỷ/phiên.
3. **Tài chính**: sức khỏe, hiệu quả và tăng trưởng theo đặc thù từng nhóm ngành (ngân hàng dùng NIM, nợ xấu, bao phủ nợ xấu, CAR, chi phí tín dụng).
4. **Định tính**: lợi thế cạnh tranh qua ROE, biên gộp so với ngành, thị phần lợi nhuận trong ngành; quản trị qua cổ tức, phát hành ESOP, tăng vốn, công bố thông tin.
5. **Dự phóng và định giá**: dự phóng EPS và giá trị sổ sách 5 năm, định giá bằng các phương pháp hợp với nhóm ngành (bảng dưới); kèm phân tích kỹ thuật, dòng tiền và tâm lý thị trường.
6. **Rủi ro và phản biện**: biến động, mức sụt giảm lớn nhất, đòn bẩy, chất lượng lợi nhuận; liệt kê luận điểm ủng hộ và phản bác.
7. **Báo cáo tổng hợp**: điểm số, giá trị hợp lý, triển vọng và rủi ro.

## Bộ chấm điểm (100 điểm)

| Tiêu chí | Trọng số |
|---|---|
| Sức khỏe tài chính | 20 |
| Tiềm năng tăng trưởng | 15 |
| Định giá | 20 |
| Lợi thế cạnh tranh | 10 |
| Kinh tế vĩ mô | 5 |
| Triển vọng ngành | 10 |
| Phân tích kỹ thuật | 5 |
| Dòng tiền | 5 |
| Tâm lý thị trường | 2 |
| Kiểm soát rủi ro | 8 |

Điểm quy ra khuyến nghị: từ 70 là Mua, 60–69 Tích lũy, 45–59 Trung lập, 35–44 Giảm tỷ trọng, dưới 35 Bán. Tiêu chí thiếu số liệu được tính ở mức trung tính và mã đó được đánh dấu thiếu dữ liệu.

Mỗi mã còn được kiểm tra theo 10 phương pháp đầu tư: Value (Graham), Quality (Buffett), Growth (Fisher), GARP (Lynch), CANSLIM (O'Neil), Magic Formula (Greenblatt), Momentum (Driehaus), Wyckoff, Quantitative (Simons) và Global Macro (Dalio). Số phương pháp đạt hiển thị dạng x/10.

## Định giá theo nhóm ngành

| Nhóm | Phương pháp (tỷ trọng) |
|---|---|
| Ngân hàng | P/B hợp lý theo ROE (Gordon) 50%, P/B ngành điều chỉnh theo ROE 50% |
| Chứng khoán, dịch vụ tài chính | P/B ngành × ROE 50%, P/E ngành 30%, P/B hợp lý theo ROE 20% |
| Bảo hiểm | P/B ngành × ROE 40%, P/E ngành 40%, chiết khấu cổ tức 20% |
| Bất động sản | P/B ngành × ROE 60%, P/E trên lợi nhuận chuẩn hóa 40% |
| Tiện ích, viễn thông | Chiết khấu cổ tức 40%, P/E ngành 30%, DCF lợi nhuận 5 năm 30% |
| Tăng trưởng, tiêu dùng, công nghệ | DCF lợi nhuận 5 năm 40%, PEG (Lynch) 30%, P/E ngành 30% |
| Chu kỳ (nguyên vật liệu, công nghiệp, năng lượng) | P/B ngành × ROE 40%, P/E trên lợi nhuận chuẩn hóa 40%, DCF 20% |
| Khác | P/E ngành 40%, P/B ngành × ROE 30%, DCF 30% |

Giả định chung: chi phí vốn chủ sở hữu 12–18% theo beta; ROE chuẩn hóa = 60% ROE của mã + 40% ROE trung vị ngành; tăng trưởng ban đầu là trung vị của tăng trưởng lợi nhuận 3 năm, doanh thu 3 năm và lợi nhuận gần nhất (giới hạn −10% đến 15%), giảm dần về 5% vào năm thứ 5. EPS bất thường (vượt 1,6 lần mức ROE chuẩn hóa cho phép) được cắt về mức đó. Giá trị hợp lý được giới hạn trong khoảng 0,4–2 lần giá hiện tại; khi chạm giới hạn, tiềm năng hiển thị dạng "≥" hoặc "≤".

## Cách hoạt động

- `fetch-data.ps1` tải từ API công khai của VNDirect: danh sách mã, phân ngành ICB, khoảng 260 phiên giá mỗi mã, khoảng 45 chỉ số tài chính của báo cáo quý gần nhất (định giá, tăng trưởng, sức khỏe, hiệu quả, quản trị, riêng ngân hàng có NIM, nợ xấu, CAR), giá tham chiếu/trần/sàn. Kết quả được ghi vào `data/`.
- `.github/workflows/pages.yml` chạy script này rồi xuất bản trang lên Cloudflare Pages (dự án `vietstride`): mỗi lần đẩy code, mỗi ngày giao dịch lúc 15:30, hoặc khi bấm **Run workflow** trong tab Actions. Workflow cần 2 secret: `CLOUDFLARE_API_TOKEN` và `CLOUDFLARE_ACCOUNT_ID`.
- Đăng nhập và đồng bộ chạy bằng Cloudflare Pages Functions (`functions/api/`, mã dùng chung trong `lib/auth.js`) cùng một KV namespace gắn với dự án dưới tên `DB`. Muốn tạo tài khoản phải có mã mời, đặt trong biến bí mật `INVITE_CODE` của dự án.
- Khi mở trang, trình duyệt lấy thêm giá mới nhất, khối ngoại, tin tức và sự kiện trực tiếp từ VNDirect; bảng điện lấy từ VPS. Dữ liệu cập nhật theo phiên (giờ Việt Nam): trước 9:00 dùng số liệu phiên trước; 9:00–11:30 và 13:00–15:00 tự cập nhật mỗi phút; 11:30–13:00 giữ số liệu phiên sáng; từ 15:00 lấy số liệu cả ngày.
- Mã nguồn trang: `index.html` (giao diện), `app.js` (xử lý dữ liệu), `functions/` và `lib/` (máy chủ đăng nhập, đồng bộ).

## Chạy trên máy

```powershell
./fetch-data.ps1
python -m http.server 8000
```

Sau đó mở http://localhost:8000.

## Lưu ý

Tín hiệu được tính tự động, chỉ để tham khảo và sàng lọc, không phải lời khuyên đầu tư. Dữ liệu thuộc về VNDirect.
