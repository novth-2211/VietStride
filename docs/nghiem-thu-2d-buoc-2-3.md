# Báo cáo nghiệm thu Giai đoạn 2D, bước 2 và 3

Ngày lập: 25/12/2026. Phạm vi: M2 (sức mạnh tương đối), M4 phần cuối ngày (luân chuyển ngành), M5 (độ rộng), M6 (trạng thái thị trường), M9 cửa sổ phiên (phản ứng giá sau sự kiện). Số liệu tính đến phiên 24/12/2026.

## 1. Kết quả so với yêu cầu

| Yêu cầu | Kết quả | Đánh giá |
|---|---|---|
| Cắt dữ liệu tại ngày t, so với kết quả tính trên toàn bộ dữ liệu | M2, M4, M5, M6: 14 ngày, 23.358 giá trị, **0 sai khác**. M9: 3 ngày, 398.621 kết quả, **0 sai khác** | Đạt |
| Không vào lệnh mô phỏng trước khi nhận tin | 0 trường hợp | Đạt |
| Tính lại độc lập | 30 mẫu tính lại bằng công cụ khác: 0 lệch. 5 mẫu (HAG, VGI, PTB, DGW, DMX) so giá với API của VNDirect: khớp. Làm trên lần chạy 51744101107, trước khi đổi giá trị cụm sang trung vị; thay đổi đó không chạm tới kết quả từng tin | Đạt |
| Thử giả dược (ngày ngẫu nhiên, không có tin) | Trên trang thật, sai lệch so với cổ phiếu thông thường là 0,00% / −0,02% / +0,12% / +0,78% ở 1 / 5 / 20 / 60 phiên. Khoảng tin cậy ở 60 phiên là [+0,02%; +1,39%], **không chứa 0** | Đạt ở 1, 5, 20 phiên. **Chưa đạt ở 60 phiên** |
| Thống kê chỉ hiện từ 30 cụm độc lập | Đúng trên trang và trong tệp số liệu | Đạt |
| Tách phản ứng thị trường và giao dịch mô phỏng | Hai bảng riêng, có giải thích riêng | Đạt |
| Cảnh báo căng thẳng sớm độc lập với quy tắc 3 phiên | Có, không đổi nhãn đã xác nhận | Đạt |
| Đánh dấu mã đình chỉ chưa rõ ngày hiệu lực | Có, theo từng loại tin | Đạt |
| Xử lý thiên lệch sống sót | Nạp thêm 257 mã đã rời danh mục (158.514 dòng giá) | Đạt một phần, xem mục 6 |
| Không đổi công thức, trọng số, xếp hạng | `app.js`, `model.js`, `signals.js`, `scorebt.js`, `backtest.js`, `run-signals.js` không có thay đổi nào | Đạt |
| Chi phí | 0 đồng | Đạt |

## 2. Công thức thực tế

Nguồn: `market-intel.js` và `event-study.js`. Mọi cửa sổ đếm theo phiên của từng mã, bỏ ngày tạm ngừng để chuyển sàn. "Đủ thanh khoản" nghĩa là giá trị giao dịch bình quân 60 phiên trước đó từ 1 tỷ đồng, với ít nhất 20 phiên.

### M2. Sức mạnh tương đối (5, 20, 60, 120, 250 phiên)

- So với VN-Index: `(P[t]/P[t−n]) / (I[t]/I[t−n]) − 1`.
- So với ngành: `(P[t]/P[t−n]) / (1 + trung vị lợi nhuận các mã khác cùng ngành) − 1`, cần từ 5 mã đủ thanh khoản.
- Hạng 0–100: vị trí trong nhóm mã đủ thanh khoản, cần từ 30 mã.
- Để trống khi thiếu lịch sử hoặc mã khớp lệnh dưới một nửa số phiên.

### M4. Luân chuyển ngành, cuối ngày

- Tỷ trọng = giá trị giao dịch của ngành / toàn thị trường. "5 / 60 phiên" = tỷ trọng 5 phiên gần nhất / tỷ trọng 60 phiên trước đó.
- `x` = trung vị của (lợi nhuận 60 phiên của mã − lợi nhuận 60 phiên của VN-Index). `y = x(t) − x(t−5)`.
- Dẫn dắt: x ≥ 0, y ≥ 0. Đang suy yếu: x ≥ 0, y < 0. Đang cải thiện: x < 0, y ≥ 0. Tụt lại: x < 0, y < 0.
- Ngành dưới 5 mã đủ thanh khoản không xếp hạng. Ngành thiếu dữ liệu quá 5% thanh khoản thì không tính.

### M5. Độ rộng

- Tăng, giảm, đứng giá: so giá đóng cửa với phiên trước của mã. Mã không khớp lệnh không tính là đứng giá.
- Tỷ lệ trên MA20, MA50, MA200. Đỉnh, đáy mới 20 và 250 phiên: so giá đóng cửa với các phiên **trước**, không gồm phiên hiện tại.
- Độ phủ dưới 85% thì để trống tỷ lệ.

### M6. Trạng thái thị trường

Xét theo thứ tự, nhãn chỉ đổi khi điều kiện giữ 3 phiên liền:

| Nhãn | Điều kiện |
|---|---|
| Căng thẳng | Biến động 20 phiên cao từ mức 90% của 750 phiên gần nhất, và (VN-Index dưới MA50 hoặc dưới 30% mã trên MA50) |
| Tăng | VN-Index trên MA200, MA50 trên MA200, từ 50% mã trên MA50 |
| Giảm | VN-Index dưới MA200, MA50 dưới MA200, dưới 50% mã trên MA50 |
| Đi ngang | Còn lại |

Cảnh báo sớm, xét ngay trong phiên, chỉ cần một điều kiện: VN-Index giảm từ 3% hoặc từ 3 độ lệch chuẩn; từ 80% mã giảm khi VN-Index giảm từ 1,5%; biến động 5 phiên từ 2,5 lần 60 phiên; từ 40% mã xuống đáy 20 phiên. Các ngưỡng đặt trước khi xem kết quả lịch sử, không dò tìm.

### M9. Phản ứng giá sau sự kiện

- **Phản ứng thị trường** = giá đóng cửa phiên thứ h / giá đóng cửa ngay trước tin − 1, trừ chuẩn so sánh cùng thời gian. Đây không phải lợi nhuận có thể đạt được.
- **Giao dịch mô phỏng:** nhận tin 35 phút sau giờ công bố (giả định), mua ở giá mở cửa phiên kế tiếp, bán ở giá đóng cửa phiên thứ h. Phí 0,15% mỗi chiều, thuế bán 0,1%, trượt giá 0,1% / 0,2% / 0,5% mỗi chiều theo thanh khoản. Lệnh 100 triệu đồng, không quá 5% thanh khoản một phiên.
- **Không giao dịch được**, đếm riêng: thanh khoản quá thấp, không có giao dịch, mở cửa ở giá trần, kẹt giá sàn quá 10 phiên. Không có kết quả 1 phiên vì cổ phiếu chỉ bán được từ T+2.
- **Cụm độc lập:** gộp các tin cùng loại nếu cùng phiên và cùng ngành, hoặc cùng mã với cửa sổ chồng nhau, hoặc cùng một đợt chuyển sàn. Giá trị của cụm là trung vị.
- **Khoảng tin cậy 95%:** lấy mẫu lại theo cụm và theo khối thời gian, dùng khoảng rộng hơn. Nhiều phép so cùng lúc được hiệu chỉnh Benjamini–Hochberg 10%.
- Không dùng chữ VWAP cho bất kỳ giá nào.

**Thêm một chuẩn so sánh ngoài kế hoạch.** Lần chạy đầu, mọi loại tin đều có vẻ kém VN-Index khoảng 5% sau 60 phiên. Ngày ngẫu nhiên không có tin cũng cho −4,95%, vì VN-Index bị vài mã rất lớn kéo. Vì vậy kết luận thống kê chỉ dựa trên "cổ phiếu thông thường": trung vị mọi mã đủ thanh khoản, trừ mã có cùng sự kiện.

## 3. Kết quả chính

**Thị trường phiên 24/12:** trạng thái Giảm (63 phiên). 109 mã tăng, 439 mã giảm (bản chạy thử lúc 14:08 là 108 và 435; nguồn đã bổ sung vài mã trước lần xuất bản). Khoảng 15% mã trên MA20 và MA50, 16% trên MA200. Có cảnh báo sớm "nhiều mã xuống đáy 20 phiên" (120/235 mã).

**Phản ứng giá**, 184.272 công bố từ 01/2024 gộp thành 42.769 sự kiện, so với cổ phiếu thông thường:

| Loại tin | 1 phiên | 5 phiên | 20 phiên | 60 phiên | Mô phỏng 5 phiên, sau chi phí |
|---|---|---|---|---|---|
| Rủi ro nặng | **−0,47%** | **−1,55%** | **−1,98%** | −4,54% (mẫu mỏng) | −1,92% |
| Cổ tức, cổ phiếu thưởng | **+0,22%** | **+0,71%** | **+1,11%** | +1,63% (mẫu mỏng) | −0,48% |
| Công bố báo cáo tài chính | 0,00% | **−0,27%** | **−0,44%** | −0,17% | −1,31% |
| Giải trình biến động lợi nhuận | **+0,15%** | +0,04% | +0,09% | −0,32% | −1,29% |

Chữ đậm là khác biệt rõ sau hiệu chỉnh. Các loại tin còn lại chưa phân biệt được với cổ phiếu thông thường, trừ "Gỡ cảnh báo, kiểm soát, hạn chế" ở 5 phiên (+1,68%, chỉ 32 cụm, mẫu còn mỏng).

**Không loại tin nào cho kết quả mô phỏng 5 phiên cao hơn cổ phiếu thông thường sau chi phí.** Cột mô phỏng đã trừ chi phí một vòng mua bán, từ 0,6% đến 1,4% tùy thanh khoản, còn chuẩn so sánh thì không. Vì vậy phần lớn mức âm có thể chỉ là chi phí, và mức +0,71% của tin cổ tức không đủ bù.

## 4. Kiểm thử và bằng chứng GitHub Actions

| Lần chạy | Nội dung | Kết quả |
|---|---|---|
| [51745276372](https://github.com/novth-2211/VietStride/actions/runs/51745276372) | Toàn bộ kiểm thử trên đúng bản đã đưa lên `main` (46eea43) | Đạt |
| [51745276260](https://github.com/novth-2211/VietStride/actions/runs/51745276260) | Chạy thử trên dữ liệu thật, bản 46eea43 | Đạt |
| [51744755793](https://github.com/novth-2211/VietStride/actions/runs/51744755793) | Toàn bộ kiểm thử, bản 3c38ce0 | 167/167 |
| [51744755752](https://github.com/novth-2211/VietStride/actions/runs/51744755752) | Chạy thật: cắt dữ liệu, giả dược, giờ vào lệnh. Kết quả cắt dữ liệu và giờ vào lệnh ở mục 1 lấy từ đây | Đạt |
| [51745538504](https://github.com/novth-2211/VietStride/actions/runs/51745538504) | Xuất bản đầy đủ lên trang | Đạt; bước 2D chạy 57 giây, cổng chất lượng đạt |

Kiểm thử mới nằm ở `tests/market-intel.test.js`: cắt dữ liệu (kèm phép thử cố ý chèn lỗi để chắc rằng nó bắt được), chia tách, thiếu lịch sử, tạm ngừng và đổi sàn, mã thiếu dữ liệu, xác nhận 3 phiên và cảnh báo sớm, giờ công bố trước, trong và sau phiên, nhận tin muộn, giá trần, giá sàn, thanh khoản thấp, gộp cụm, độ phủ của khoảng tin cậy.

## 5. Giao diện và độ phủ

![Tổng quan](anh-2d/tong-quan.jpg)
![Phản ứng giá](anh-2d/phan-ung-gia.jpg)
![Sức mạnh tương đối](anh-2d/suc-manh-tuong-doi.jpg)
![Điện thoại](anh-2d/dien-thoai.jpg)

Ảnh chụp từ bản xem thử trên máy với số liệu của lần chạy thử, không phải từ trang đang chạy: trang cần đăng nhập. Các tệp số liệu và mã nguồn trên trang thật đã được kiểm tra riêng. Trên điện thoại, bảng phải vuốt ngang để xem hết cột.

| Dữ liệu | Độ phủ |
|---|---|
| Phiên | 1.278 phiên, từ 09/11/2021 |
| Mã trong lịch sử độ rộng | 1.775, gồm 257 mã đã rời danh mục |
| Độ phủ theo phiên | Thấp nhất 98,47%; phiên 24/12 là 99,92% |
| Sức mạnh tương đối | 797 mã |
| Trạng thái thị trường | Có nhãn cho 1.004 phiên; 274 phiên đầu chưa đủ lịch sử |
| Công bố thông tin | Từ 02/01/2024 |

## 6. Hạn chế còn tồn tại

1. **Phân ngành là phân ngành hiện tại**, kể cả khi tính lùi. Trang có cảnh báo. 257 mã đã rời danh mục không có phân ngành.
2. **Thiên lệch sống sót chưa hết hẳn.** Các mã đã rời danh mục được tìm bằng cách dò phiên đầu kho, phiên cuối mỗi quý và phiên mới nhất, nên mã chỉ giao dịch trong vài tuần có thể bị sót.
3. **Kết quả 60 phiên chưa đáng tin.** Phép đo tự lệch +0,78% dù không có tin, và chỉ có tối đa 13 khối thời gian không chồng nhau. Trang ghi "mẫu còn mỏng", không gọi là khác biệt rõ, và nêu mức lệch cạnh bảng. Mức +1,63% của tin cổ tức ở 60 phiên vì thế phải đọc thận trọng.
4. **Phần lớn ngày hiệu lực đình chỉ chưa xác minh được:** 318/343 tin rủi ro nặng của mã đang bị đình chỉ.
5. **Độ trễ 35 phút là giả định.** Kết quả theo giờ hệ thống thực nhận chưa đủ mẫu vì kho chỉ có giờ này từ 12/2026. Giờ gửi cảnh báo chưa được lưu theo từng tin.
6. **Giá trần, sàn quá khứ là ước tính** từ giá tham chiếu; kho không lưu giá trần, sàn thật.
7. **Số lúc 15:30 là sơ bộ.** Nguồn còn bổ sung UPCoM và thỏa thuận đến tối. Trang ghi "sơ bộ"; tệp `mi/obs.json` giữ số tính lần đầu. Cập nhật thêm sau 21:00 mới ở mức nghiên cứu ([kế hoạch, mục 7.1](ke-hoach-2d.md)).
8. **7 ngành không xếp hạng ở phiên 24/12** vì dưới 5 mã đủ thanh khoản và đang giao dịch; 299 mã HNX đang tạm ngừng để chuyển sàn.
9. **"Chuyển sàn" và "Đơn hàng còn lại" có 0 sự kiện** trong kho công bố nên không hiện trong bảng. Đợt chuyển sàn được theo dõi riêng.
10. **Lỗi có sẵn, chưa sửa:** câu nhận xét cũ về tỷ lệ mã trên MA50 trên trang chưa áp dụng ngưỡng độ phủ.

## 7. Phần chưa triển khai

- **M1:** chờ đủ 5 phiên thường (29, 30, 31/12, 04 và 05/01) và xác nhận quyền khai thác dữ liệu.
- **Khảo sát VPS toàn thị trường: không bật.** [Điều khoản của VPS](https://www.vps.com.vn/dieu-khoan-su-dung) yêu cầu có văn bản đồng ý trước khi sao chép, chuyển giao nội dung. Cũng không tìm thấy giới hạn số lần gọi được công bố.
- Phương án B, API trả phí, Giai đoạn 3: chưa triển khai.
