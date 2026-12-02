# VietStride · Sổ tín hiệu chứng khoán

Bảng lọc và phân tích hơn 1.500 cổ phiếu trên HOSE, HNX và UPCoM, gồm 5 tab:

| Tab | Nội dung |
|---|---|
| Tổng quan thị trường | Biểu đồ VN-Index, VN30, HNX, UPCoM (nến ngày và trong ngày), định giá P/E, P/B, ROE theo nhóm, thanh khoản 60 phiên, top biến động, cổ phiếu đạt nhiều tiêu chí, nhóm dẫn dắt, tổng quan ngành, khối ngoại mua/bán ròng, nhận định tự động, tin tức, sự kiện doanh nghiệp |
| Bảng điện tử | 3 bước giá mua/bán, khớp lệnh, khối ngoại; tự làm mới 10 giây trong giờ giao dịch (nguồn VPS) |
| Danh sách theo dõi | Các mã gắn ★ (chọn Mua để ghi giá, khối lượng và theo dõi lãi lỗ, hoặc chỉ Theo dõi) cùng khuyến nghị, tiêu chí, tín hiệu, mức cắt lỗ/mục tiêu, tin tức và sự kiện của danh mục |
| Bộ lọc tín hiệu | Lọc theo cả 3 sàn, VN30, từng sàn hoặc danh sách theo dõi: mã có tín hiệu mua (phá nền, giao cắt vàng, MACD, về hỗ trợ MA50…) và tín hiệu xấu cần cân nhắc cắt lỗ |
| Bộ lọc cổ phiếu | Lọc toàn thị trường theo sàn hoặc rổ VN30, ngành, thanh khoản, khuyến nghị |
| Phân tích mã | Hồ sơ từng mã với biểu đồ, chấm điểm, kế hoạch giá, vị thế đang giữ, so sánh với các mã cùng ngành (xếp hạng và trung vị ngành) |

Mỗi người dùng đăng nhập bằng tên đăng nhập và mật khẩu. Danh sách theo dõi, lệnh mua, mã xem gần đây và phong cách chấm điểm được lưu theo tài khoản trên máy chủ nên mở trên máy nào cũng thấy như nhau. Trình duyệt chỉ gửi lên khóa đã kéo giãn bằng PBKDF2, không gửi mật khẩu gốc.

Mỗi mã được chấm điểm theo 5 phương pháp đầu tư:

| Phương pháp | Căn cứ |
|---|---|
| Xu hướng | Giá so với MA50, MA50 so với MA200, giao cắt vàng/tử thần |
| Động lượng | RSI 14, MACD (12, 26, 9) |
| Định giá | Giá trị Graham √(22,5 × EPS × BVPS), P/E, P/B |
| Chất lượng | ROE, ROA theo báo cáo quý gần nhất |
| Phá nền | Hộp Darvas 20 phiên, khối lượng so với trung bình 20 phiên |

Ba phong cách (Cân bằng, Đầu tư giá trị, Kỹ thuật) đặt trọng số khác nhau cho 5 phương pháp. Điểm tổng hợp từ −1 đến +1 được quy ra 5 mức: Mua, Tích lũy, Trung lập, Giảm tỷ trọng, Bán.

## Cách hoạt động

- `fetch-data.ps1` tải từ API công khai của VNDirect: danh sách mã, phân ngành ICB, khoảng 260 phiên giá mỗi mã, chỉ số cơ bản, giá tham chiếu/trần/sàn. Kết quả được ghi vào `data/`.
- `.github/workflows/pages.yml` chạy script này rồi xuất bản trang lên Cloudflare Pages (dự án `vietstride`): mỗi lần đẩy code, mỗi ngày giao dịch lúc 15:30, hoặc khi bấm **Run workflow** trong tab Actions. Workflow cần 2 secret: `CLOUDFLARE_API_TOKEN` và `CLOUDFLARE_ACCOUNT_ID`.
- Đăng nhập và đồng bộ chạy bằng Cloudflare Pages Functions (`functions/api/`, mã dùng chung trong `lib/auth.js`) cùng một KV namespace gắn với dự án dưới tên `DB`. Muốn tạo tài khoản phải có mã mời, đặt trong biến bí mật `INVITE_CODE` của dự án. Khi chưa gắn KV, trang dùng chế độ cũ: một mật khẩu chung, dữ liệu chỉ lưu trên trình duyệt.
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
