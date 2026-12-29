# Kế hoạch Giai đoạn 2D: Market Intelligence (bản 2)

Bản 1 ngày 23/12/2026, bản 2 ngày 25/12/2026. **Chiều 25/12/2026 bản 2 đã được duyệt kèm điều chỉnh**, ghi ở mục 11 và trong từng module. Bước 2 và 3 đã triển khai, xem [báo cáo nghiệm thu](nghiem-thu-2d-buoc-2-3.md).

Giới hạn giữ nguyên: không đổi trọng số chấm điểm, không đăng ký API trả phí, không xóa dữ liệu lịch sử, không đổi kiến trúc lớn khi chưa được duyệt, chưa sang Giai đoạn 3.

## 1. Mục tiêu

1. Tiền đang vào hay ra ở đâu, sau khi loại phần thay đổi do đổi thành phần sàn?
2. Cổ phiếu, ngành nào mạnh hơn thị trường, và thị trường đang ở trạng thái nào?
3. Sau một loại sự kiện, giá phản ứng thế nào sau vài phút, vài giờ, vài phiên, và mẫu có đủ độc lập để nói không?

## 2. Đã có gì trong mã nguồn

Rà soát ngày 24/12/2026. Module nào đã có một phần thì mở rộng hàm cũ, không viết lại.

| Module yêu cầu | Đã có | Còn thiếu | Cách làm |
|---|---|---|---|
| Intraday Market Data | `loadIntra` (nến 1 phút của chỉ số, chỉ trong trình duyệt), bảng điện VPS, `refreshAll` | Không lưu lại, không có dữ liệu trong phiên từng mã | Làm mới M1 |
| Relative Strength | `m6x` và phân hạng `momS` (6 tháng, bỏ tháng gần nhất) đang nằm trong điểm | Các kỳ 5, 20, 60, 120, 250 phiên so với VN-Index và ngành | Thêm M2; giữ nguyên `m6x`, vì nó thuộc công thức điểm |
| Relative Volume | `vr` (cả phiên so với bình quân 20 phiên), `sessionFrac` quy đổi theo thời gian trôi qua | So đúng cùng thời điểm trong ngày. `sessionFrac` giả định khối lượng đều trong phiên, không đúng ở ATO, ATC | Làm M3; giữ `sessionFrac` khi mã chưa đủ lịch sử |
| Sector Rotation | `rotAt` trong `signals.js` (tỷ trọng GTGD 5 phiên so với 60 phiên và hiệu suất vượt trội) | Bảng xếp hạng liên tục cho mọi ngành, vị trí theo thời gian | M4 gọi lại `rotAt`, không tạo tín hiệu trùng |
| Market Breadth | `breadthOf` (tăng, giảm, trần, sàn) | Lịch sử theo phiên | M5 dùng lại, lưu chuỗi ngày |
| Market Regime | `CTX.regime` (VN-Index so với MA200, MA50 so với MA200, 3 tháng, độ rộng) đang nằm trong điểm | Nhãn trạng thái, lịch sử, biến động và thanh khoản | M6 tính riêng, chỉ để mô tả. **Không thay `CTX.regime`** |
| Tỷ trọng thanh khoản theo ngành | `sectorStats` có GTGD ngành hôm nay | Tỷ trọng, so với bình quân, lịch sử | M4 |
| Cổ phiếu vượt MA20, MA50, MA200 | `aggregate` có MA50, MA200 | MA20, theo ngành, lịch sử | M5 |
| Đỉnh, đáy mới | `aggregate` có đỉnh, đáy 52 tuần (gồm cả giá hôm nay, tính bằng giá cao nhất, thấp nhất) | Kỳ 20 phiên, lịch sử, so với đỉnh của các phiên trước | M5 |
| Đóng góp điểm VN-Index | `contributions` (vốn hóa, chưa có free-float và trần tỷ trọng) | Free-float, hệ số chia | M8 |
| Phản ứng giá theo sự kiện | `transfer-study.js` (cửa sổ phiên cho đợt chuyển sàn), `pricedIn` | Mọi loại sự kiện, cửa sổ phút | M9 dùng lại `windows` |

## 3. Nguồn dữ liệu

### 3.1 Kết quả khảo sát đến trưa 25/12/2026

Bộ đo chạy từ 10:01 ngày 24/12, từ máy chủ GitHub, mỗi phút một lần. **Mới có hai phiên, đều thuộc đợt chuyển sàn (299 mã tạm ngừng), chưa có phiên thường nào (0/5).** Các số dưới đây chỉ là tạm thời.

| Dữ liệu | Độ trễ | Độ phủ | Độ ổn định |
|---|---|---|---|
| Khớp lệnh, giá trong phiên (`stock_prices`) | Trung vị 72–75 giây. **38% lần đọc cũ hơn 2 phút, 17% cũ hơn 5 phút** | 100% (1.515 mã) | 1 lần quá giờ chờ trong 379 lần đọc. **24% lần đọc trả bản cũ hơn bản đã nhận trước đó** |
| Khớp lệnh cuối phiên | HOSE đủ lúc 15:06. **40 mã UPCoM chỉ có số sau 18:18, trước 21:00** | 642 mã lúc 15:06, 682 mã lúc 21:00 | Giá trị chỉ tăng 0,01% |
| Thỏa thuận | Có trong phiên với HOSE; đủ trong khoảng 18:18–21:00 | 68 mã lúc 15:06, 81 mã lúc 21:00 | Giá trị tăng 12% sau 18:18 |
| Khối ngoại | Có trong phiên; đổi lúc 18:02 và trong khoảng 18:18–21:00 | 241 mã, sau đó 245 | Giá trị mua tăng 1,8% so với lúc 15:06 |
| Tự doanh | Trong khoảng 18:18–21:00 | 58 mã | Không đổi đến sáng hôm sau |
| Vốn hóa | Sau 21:00, trước 08:15 hôm sau | 1.515 mã | Chưa đủ lần đo |
| Nến 1 phút (`dchart`) | Trung vị 76 giây, P95 137 giây (gồm tối đa 60 giây chờ nến đóng) | 48 mã mẫu trong 4,6 giây | Khối lượng cả phiên khớp số ngày ở 43/43 mã đối chiếu được |
| So với bảng giá VPS, 48 mã, cùng lúc | – | – | Khối lượng VNDirect bằng 98–99% VPS; khối ngoại 99,5% |
| Giao dịch theo ngành | Tính từ khớp lệnh | 19 ngành, không có giá trị nào thiếu ngành | Theo độ ổn định của khớp lệnh |

**Ba điều rút ra**

1. Bản chụp mỗi phút không đủ tin cậy nếu dùng lần đọc mới nhất. Phải giữ bản có giờ mới nhất. Cách này đưa P95 từ khoảng 400 xuống 253 giây (trung vị vẫn 72), **chưa đạt mức 120 giây** nên cần bảng giá VPS bù khi VNDirect trả bản cũ. Độ trễ và độ phủ của VPS trên toàn thị trường chưa đo.
2. Nến 1 phút khớp số cuối ngày, nên lịch sử phút nên lấy từ nến sau phiên. Bản chụp chỉ dùng cho số trong phiên.
3. Dữ liệu dòng tiền nên chốt sau 21:00 và đọc lại sáng hôm sau. Kho hiện tại đọc lại 5 phiên gần nhất mỗi lần chạy nên tự bù phần UPCoM và thỏa thuận về muộn, nhưng trang tối cùng ngày còn thiếu phần này.

### 3.2 Nguồn và độ sâu lịch sử

| Dữ liệu | Nguồn | Lịch sử đã kiểm tra | Ghi chú |
|---|---|---|---|
| Giá, khớp lệnh, thỏa thuận theo ngày | VNDirect `stock_prices` | Có từ trước 06/2018 (1.489 mã ngày 15/06/2018) | Thỏa thuận về muộn, xem bộ đo |
| Khối ngoại | VNDirect `foreigns` | Có ngày 15/06/2020 (1.637 mã), không có ngày 15/06/2018 | Có số ngay trong phiên |
| Tự doanh | VNDirect `proprietary_trading` | Từ 17/05/2022 | 66 đến 112 mã mỗi phiên ở các ngày đã kiểm tra. Chưa biết mã vắng là không giao dịch hay thiếu dữ liệu |
| Vốn hóa | VNDirect `ratios` 51003 | Theo ngày, có từ trước 06/2018 | Khối lượng lưu hành suy ra = vốn hóa / giá chưa điều chỉnh. Cần đối chiếu với văn bản niêm yết bổ sung |
| Free-float | VNDirect `ratios` 57066 | FPT: theo quý, từ 31/12/2022 | **Bản ghi đã mang ngày 31/12/2026 dù chưa tới ngày đó**: đây là ngày kỳ, không phải ngày công bố. Dùng cho quá khứ phải theo ngày hệ thống tiếp nhận |
| Giá, khối lượng trong phiên | VNDirect `dchart` | 1 phút và 5 phút: từ 31/12/2025 (thử FPT, SHS, VGI, VCB). 60 phút: từ 31/12/2021 | **Sửa 29/12/2026:** nến 1 phút chỉ liên tục từ khoảng 29/06/2026; trước đó chỉ còn lẻ hai ngày 31/12/2025 và 31/03/2026. Lần thử cũ chỉ xem nến đầu tiên. Chưa rõ mốc này có trượt dần không; nếu trượt thì mỗi ngày chờ mất một ngày lịch sử |
| Bản chụp toàn thị trường trong phiên | VNDirect `stock_prices` ngày hiện tại | Không có lịch sử, phải tự lưu | **Một lần gọi trả đủ 1.515 mã, 19 KB sau nén, 0,3–0,4 giây** |
| Bảng giá đối chiếu | VPS `getliststockdata` | Không | 200 mã mỗi lần, 184 KB, không nén |
| Ngành | `universe.json` (phân ngành hiện tại) | Không có lịch sử phân ngành | Tính lùi phải ghi "theo phân ngành hiện tại" |

### 3.3 Quyền khai thác

- `robots.txt` của `api-finfo.vndirect.com.vn` cho phép truy cập chung và ghi `search=yes, ai-train=no, use=reference`. Không dùng dữ liệu này để huấn luyện mô hình.
- `dchart-api.vndirect.com.vn` và VPS không có `robots.txt`. Chưa tìm thấy tài liệu hay điều khoản cho phép dùng tự động. **Đây là API nội bộ của công ty chứng khoán, không có cam kết ổn định hay quyền phân phối lại.** Vì vậy trang chỉ nên hiển thị chỉ số tổng hợp, không cung cấp lại dữ liệu phút thô.

### 3.4 Nguồn có tài liệu chính thức

| Nguồn | Có gì | Điều kiện | Chưa rõ |
|---|---|---|---|
| [SSI FastConnect](https://developers.ssi.com.vn/docs/getting-started/first-api-call) | Nến 1 phút trở lên, lịch sử trong phiên 1 năm, luồng trực tiếp | [Tài khoản giao dịch SSI, đăng ký và được duyệt](https://developers.ssi.com.vn/docs/getting-started/terms-and-environments) | Phí, giới hạn số lần gọi, quyền hiển thị lại trên trang |
| [DNSE LightSpeed](https://developers.dnse.com.vn) | Dữ liệu trực tiếp của mã và chỉ số | Đăng ký qua tài khoản DNSE | Phí, giới hạn, quyền hiển thị lại, có đủ nến 1 phút không |

Hai nguồn này là phương án dự phòng. Cần bạn tự mở tài khoản và hỏi về phí, quyền hiển thị lại. Tôi không đăng ký thay.

## 4. Danh sách module

Ký hiệu: `C` giá đóng cửa điều chỉnh, `V` khối lượng khớp lệnh, `G` giá trị khớp lệnh, `t` phiên, `m` phút trong phiên.

### M1. Intraday Market Data

**Tách hai phần:** M1A thu thập và lưu lịch sử; M1B giám sát và cảnh báo trong phiên. M1B chỉ làm sau khi M1A đạt. **Điều kiện bắt đầu M1A:** xong 5 phiên thường và xác nhận được quyền khai thác dữ liệu.

- Hai kho riêng: `quan-sat` (đúng những gì hệ thống nhận được trong phiên, kèm giờ nhận) và `hoan-thien` (nến tải sau phiên). Số bổ sung sau phiên không bao giờ ghi vào `quan-sat`, và mọi phép kiểm định cảnh báo trong phiên chỉ đọc `quan-sat`.
- Bỏ lỡ vài phút thì chênh lệch lũy kế được ghi là "gộp k phút", không gán cho một phút và không dùng để phát hiện đột biến một phút.
- Đổi nguồn VNDirect và VPS: chỉ nối khi cả bốn điều kiện đạt: giờ của nguồn mới muộn hơn; cùng đơn vị cổ phiếu (VPS ghi theo lô 10); cùng phạm vi (khớp lệnh, không gồm thỏa thuận và lô lẻ); số lũy kế không thấp hơn và lệch dưới 1%. Không đạt thì giữ nguồn cũ và ghi khoảng trống.

- **Nội dung:** hai lớp. (1) Trong phiên: mỗi phút một bản chụp giá, khối lượng khớp và thỏa thuận lũy kế của toàn thị trường. (2) Sau phiên: tải nến 1 phút của mọi mã có giao dịch làm số chính thức để lưu.
- **Công thức:** khối lượng phút = lũy kế(m) − lũy kế(m−1). Bản chụp có giờ cũ hơn bản đã nhận thì bỏ. Giờ mới hơn mà số lũy kế giảm thì đánh dấu là nguồn sửa số, không ghi khối lượng âm.
- **Nguồn:** trong phiên: VNDirect `stock_prices`, bù bằng bảng giá VPS khi VNDirect trả bản cũ quá 2 phút. Sau phiên: nến `dchart`.
- **Tần suất:** 1 phút trong phiên. **Lịch sử:** từ ngày bật; bù từ khoảng 29/06/2026 bằng `dchart` (sửa 29/12/2026, bản cũ ghi 31/12/2025).
- **Chi phí:** 0 đồng (mục 5). **Phụ thuộc:** kết quả khảo sát 5 phiên thường.
- **Kiểm thử:** thiếu phút, trùng phút, nguồn trả bản cũ, số lùi, nghỉ trưa, nguồn trả 500, ngày nghỉ.
- **Đạt khi:** có từ 98% số phút khớp lệnh; tổng khối lượng phút lệch khối lượng ngày dưới 1% ở ít nhất 95% mã có giao dịch; trễ P95 dưới 120 giây. **Hiện chưa đạt chỉ với VNDirect (253 giây).**

### M2. Relative Strength 5, 20, 60, 120, 250 phiên

- **Công thức:** `RS_n = (C_t / C_{t−n}) / (B_t / B_{t−n}) − 1`, với B là VN-Index hoặc trung vị ngành không gồm chính mã đó. Thêm phân hạng 0–100 trong nhóm có GTGD bình quân từ 1 tỷ đồng.
- **Nguồn:** kho `a/p`. **Tần suất:** cuối ngày, và theo giá trực tiếp khi mở trang. **Lịch sử:** từ 11/2021; kỳ 250 bắt đầu có số từ khoảng cuối 2022.
- **Quy tắc:** `n` đếm theo phiên của mã, bỏ ngày tạm ngừng; hai mốc của chuẩn so sánh lấy đúng ngày của mã. Thiếu phiên thì để trống.
- **Kiểm thử:** chia tách, tạm ngừng 24–25/12, mã mới niêm yết, đổi nhãn sàn. **Phụ thuộc:** không.
- **Đạt khi:** khớp tính tay ở 20 mã; đổi nhãn sàn không đổi kết quả; điểm tổng hợp không đổi.

### M3. Relative Volume theo cùng thời điểm

- **Công thức:** `RVOL(m) = lũy kế V hôm nay đến phút m / trung vị lũy kế V đến phút m của 20 phiên thường gần nhất`.
- **Cảnh báo chính thức:** chỉ khi đủ 10 phiên cùng thời điểm. `sessionFrac` hoặc RVOL quy đổi theo thời gian chỉ được hiển thị kèm chữ "ước tính", không tạo cảnh báo.
- **Mẫu số bằng 0 hoặc quá nhỏ** (trung vị lũy kế dưới 1.000 cổ phiếu hoặc dưới 50 triệu đồng): không chia, ghi "không đủ nền so sánh"; nếu hôm nay có khớp lệnh đáng kể thì ghi "có giao dịch, bình thường không có".
- **Quy tắc:** cần tối thiểu 10 phiên. Không dùng ngày tạm ngừng và phiên 28/12 làm mẫu nền. Nhóm 299 mã đổi khung giờ khớp lệnh khi sang HOSE nên so theo tỷ lệ thời gian đến khi đủ 10 phiên thường ở sàn mới, có ghi chú. Dưới 1 tỷ đồng mỗi phiên thì không xếp hạng.
- **Nguồn:** M1; nền ban đầu từ `dchart` 5 phút, khoảng 46 KB mỗi mã cho 30 ngày. **Tần suất:** 5 phút. **Lịch sử:** 20 phiên trượt.
- **Phụ thuộc:** M1. **Kiểm thử:** ATO, nghỉ trưa, ATC, thiếu phút.
- **Đạt khi:** cuối phiên bằng `vr` tính theo cùng trung vị, lệch dưới 1%; trung vị RVOL của ngày thường nằm trong 0,8–1,2 ở mọi khung giờ.

### M4. Sector Rotation và tỷ trọng thanh khoản ngành

- **Công thức:** tỷ trọng `S_i = ΣG ngành i / ΣG toàn thị trường`; thay đổi `= S_i(5 phiên) / S_i(60 phiên)`; sức mạnh `= trung vị hiệu suất ngành − VN-Index`. Bốn góc: dẫn dắt, suy yếu, tụt lại, cải thiện, theo sức mạnh 60 phiên và thay đổi 5 phiên của sức mạnh đó.
- **Nguồn:** `a/p`, ngành hiện tại, `foreigns`, `proprietary_trading`. **Tần suất:** cuối ngày; tỷ trọng thêm mỗi 5 phút khi có M1. **Lịch sử:** từ 11/2021 với giá và thanh khoản.
- **Quy tắc:** mẫu số là toàn thị trường, không phải từng sàn, nên đợt chuyển sàn không làm tỷ trọng ngành nhảy. Ngành dưới 5 mã có thanh khoản thì không xếp hạng. Độ phủ theo GTGD dưới 95% thì không tính.
- **Phụ thuộc:** M7 cho khối ngoại, tự doanh. **Kiểm thử:** tổng tỷ trọng bằng 100% kể cả nhóm "chưa phân ngành"; đổi nhãn sàn; mã lớn mất dữ liệu.
- **Đạt khi:** kết quả trùng `rotAt` ở các ngày có tín hiệu; tổng ngành khớp tổng thị trường trong 0,1%.

### M5. Market Breadth, tỷ lệ vượt MA, đỉnh và đáy mới

- **Công thức:** tăng, giảm, đứng giá, trần, sàn; đường A/D lũy kế; `% trên MA_k = số mã C > MA_k / số mã đủ k phiên`, k = 20, 50, 200; đỉnh mới n khi `C_t > max(C của n phiên trước)`, đáy mới tương tự, n = 20 và 250.
- **Nguồn:** `a/p`. **Tần suất:** cuối ngày; tăng, giảm mỗi phút khi có M1. **Lịch sử:** từ 11/2021; MA200 và đỉnh 250 phiên bắt đầu muộn hơn tương ứng.
- **Quy tắc:** hai nhóm: tất cả mã, và mã có GTGD từ 1 tỷ đồng. Lưu thêm chuỗi trên HOSE cũ. Mã không giao dịch không tính là đứng giá.
- **Khác hiện tại:** `aggregate` tính đỉnh bằng giá cao nhất gồm cả hôm nay. Module mới dùng giá đóng cửa so với các phiên trước, và ghi rõ định nghĩa trên trang.
- **Phụ thuộc:** không. **Kiểm thử:** thiếu mã dưới ngưỡng thì để trống; tạm ngừng; mã mới.
- **Đạt khi:** ngày gần nhất khớp `breadthOf`; tính lại lịch sử cho cùng kết quả.

### M6. Market Regime (mô tả)

- **Công thức:** 5 thành phần: VN-Index so với MA200; MA50 so với MA200; % mã trên MA50; biến động 20 phiên so với phân vị 3 năm; thanh khoản 20 phiên so với 60 phiên trên cùng tập mã. Nhãn: tăng, giảm, đi ngang, căng thẳng. Đổi nhãn khi điều kiện giữ 3 phiên liền để tránh nhảy qua lại.
- **Nguồn:** M5, `a/ix.json`. **Tần suất:** cuối ngày. **Lịch sử:** từ khoảng cuối 2022.
- **Cảnh báo căng thẳng sớm:** xét ngay trong phiên t, độc lập với quy tắc 3 phiên và không đổi nhãn: VN-Index giảm từ 3% hoặc từ 3 độ lệch chuẩn; từ 80% mã giảm khi VN-Index giảm từ 1,5%; biến động 5 phiên từ 2,5 lần 60 phiên; từ 40% mã xuống đáy 20 phiên.
- **Quy tắc:** hiển thị cạnh điểm, không đưa vào điểm. Ngưỡng cố định trước khi xem kết quả lịch sử.
- **Phụ thuộc:** M5. **Kiểm thử:** không dùng dữ liệu tương lai (tính tại ngày t bằng dữ liệu cắt ở t cho cùng nhãn).
- **Đạt khi:** `CTX.regime` và điểm mọi mã không đổi trước và sau khi thêm module.

### M7. Kho dòng tiền: khớp lệnh, thỏa thuận, khối ngoại, tự doanh

- **Ba loại số, không bao giờ cộng lẫn nhau** (điều chỉnh tối 25/12, để tránh đếm trùng):

  | Loại | Định nghĩa | Ví dụ: một lệnh khớp 10 tỷ, khối ngoại mua, cá nhân bán |
  |---|---|---|
  | **Giá trị khớp một chiều** (`v1`) | Mỗi giao dịch đếm một lần. Đây là giá trị giao dịch của thị trường, của khớp lệnh và của thỏa thuận | 10 tỷ |
  | **Tổng mua bán hai chiều** (`v2`) | Mua + bán của một nhóm nhà đầu tư. Cộng mọi nhóm thì bằng 2 × `v1` | Khối ngoại 10, cá nhân 10, tổng 20 tỷ |
  | **Mua bán ròng** (`net`) | Mua − bán của một nhóm. Cộng mọi nhóm phải bằng 0 | Khối ngoại +10, cá nhân −10, tổng 0 |

  - Tỷ trọng tham gia của một nhóm = `v2` của nhóm / (2 × `v1` của thị trường). Không chia `v2` cho `v1`: sẽ ra gấp đôi.
  - Phần còn lại, hai chiều = 2 × `v1` − `v2` khối ngoại − `v2` tự doanh. Phần còn lại, ròng = −(`net` khối ngoại + `net` tự doanh). Chỉ tính khi cả ba nguồn về đủ, cùng phạm vi (cùng gồm hoặc cùng không gồm thỏa thuận), và ghi là "phần còn lại (gồm tổ chức trong nước và cá nhân, chưa tách được)". Không gọi là dòng tiền cá nhân trong nước.
  - Tổng thị trường = khớp lệnh + thỏa thuận, đều là `v1`. Khối ngoại, tự doanh đã nằm trong đó, không cộng thêm.
  - Tên cột trong kho và trên trang phải mang loại số (`_v1`, `_v2`, `_net`).
- **Nguồn:** VNDirect. **Tần suất:** sau phiên, đọc lại đến khi số ổn định; thời điểm đọc chốt theo kết quả khảo sát. **Lịch sử:** khớp lệnh, thỏa thuận 11/2021; khối ngoại ít nhất từ 06/2020; tự doanh 05/2022.
- **Ba trạng thái, không gộp:** chưa công bố (trước giờ nguồn thường về đủ), thiếu dữ liệu (quá giờ đó mà nguồn không có), bằng 0 thật (nguồn có bản ghi với giá trị 0).
- **Quy tắc:** mỗi số có giờ tiếp nhận. Tự doanh thiếu mã thì ghi "không có bản ghi", không ghi 0.
- **Phụ thuộc:** khảo sát 5 phiên. **Kiểm thử:** số về hai lần, số bị sửa, phiên đầu không có thỏa thuận; tổng `v2` mọi nhóm bằng 2 × `v1`; tổng `net` mọi nhóm bằng 0; `v2` của một nhóm không vượt 2 × `v1`; nguồn trả số gồm hay không gồm thỏa thuận.
- **Đạt khi:** tổng từng sàn lệch dưới 0,5% so với nguồn thứ hai; thỏa thuận đủ ở ít nhất 95% phiên sau 2 ngày.

### M8. Đóng góp điểm VN-Index

- **Công thức:** `đóng góp_i = (P_i − P_i,trước) × KLLH_i × f_i × c_i / hệ số chia`. Khi chưa có văn bản về `f`, `c` của VN-Index thì dùng vốn hóa và ghi "ước tính".
- **Nguồn:** `ratios` 51003, 57066, quy tắc HOSE-Index. **Tần suất:** cuối ngày. **Lịch sử:** từ ngày có đủ dữ liệu.
- **Phụ thuộc:** cách điều chỉnh hệ số chia ngày 28/12 (**chưa tìm thấy văn bản**).
- **Kiểm thử:** tổng đóng góp so với thay đổi chỉ số; **từng mã và thứ hạng** của 10 mã kéo tăng, 10 mã kéo giảm so với một nguồn độc lập; ngày thêm, bớt mã. Tổng đúng mà thứ hạng sai vẫn là không đạt. **Đạt khi:** lệch trong ±0,3 điểm ở ít nhất 95% phiên, tách riêng phiên 28/12.

### M9. Event–Price Reaction Engine

Xem mục 6. Phương pháp đang dùng: [m9-2](phuong-phap-m9.md), chốt 25/12/2026.

### M10. Hiển thị

- Thêm vào các mục Tổng quan, Thanh khoản, Ngành, Phân tích mã. Mỗi bảng ghi nguồn, giờ dữ liệu, độ phủ, số mẫu.
- **Phụ thuộc:** các module trên. **Đạt khi:** đúng trên máy tính và điện thoại; không cộng vào điểm tổng hợp; thời gian mở trang không tăng quá 10%.

## 5. Khả năng thu thập trong phiên

### 5.1 Dung lượng và số lần gọi

| Hạng mục | Mỗi 1 phút | Mỗi 5 phút | Cơ sở |
|---|---|---|---|
| Lần gọi mỗi phiên, toàn thị trường | khoảng 255 | khoảng 51 | 1 lần gọi trả đủ 1.515 mã |
| Tải về mỗi phiên | khoảng 5 MB | khoảng 1 MB | 19 KB sau nén, đo lúc 09:54 ngày 24/12 |
| Lưu trữ, chỉ ghi mã có thay đổi | khoảng 0,15 MB nén mỗi phiên, khoảng 40 MB mỗi năm, chưa gồm 299 mã đang tạm ngừng | xấp xỉ 1/3 đến 1/2 mức trên (ước tính) | Bộ đo 24 và 25/12 |
| Nến 1 phút sau phiên, mọi mã | khoảng 1.500 lần gọi, tối đa 15 MB, ước tính 2–3 phút | – | 48 mã trong 4,6 giây, khoảng 10 KB mỗi mã thanh khoản cao |

Cùng việc đó qua VPS cần 8 lần gọi mỗi lượt và khoảng 1,4 MB. Qua `dchart` cần một lần gọi cho mỗi mã nên không hợp để đọc mỗi phút, nhưng hợp để tải một lần sau phiên.

### 5.2 Ba phương án

| Phương án | Cách chạy | Tài nguyên | Ưu, nhược |
|---|---|---|---|
| **A. GitHub Actions (đề xuất)** | Hai ca mỗi ngày, như bộ khảo sát đang chạy; cuối ngày gộp vào kho | Kho công khai không tính phút chạy trên máy chủ chuẩn. Không dùng thêm Cloudflare | Không ảnh hưởng 2C. Trang không thấy số phút của máy chủ ngay; khi mở trang, trình duyệt tự đọc bản chụp mới nhất. Máy có thể bị ngắt giữa ca, cần bù bằng `dchart` |
| B. Worker và Durable Object hiện có | Thêm một lần gọi mỗi phút, lưu một khối nén mỗi phút | Khoảng 255 dòng ghi mỗi ngày nếu gộp cả thị trường vào một dòng. Nếu ghi mỗi mã một dòng thì gần 390.000 dòng, vượt mức 100.000 | Có cảnh báo trong phiên. Chạm vào bộ thu thập 2C đang giám sát. Phải đo CPU trước |
| C. Theo danh sách | Chỉ mã theo dõi, mã có sự kiện trong ngày, mã có RVOL hoặc biến động bất thường | Thấp nhất | Mẫu bị chọn lọc, không dùng được cho độ rộng, ngành, RVOL thị trường |

Giới hạn gói miễn phí của Cloudflare đọc ngày 24/12/2026: [100.000 dòng ghi, 5 triệu dòng đọc, 13.000 GB-giây mỗi ngày, 5 GB](https://developers.cloudflare.com/durable-objects/platform/pricing/) cho Durable Object; [50 lần gọi ra ngoài mỗi lượt, 10 ms CPU, 5 cron](https://developers.cloudflare.com/workers/platform/limits/) cho Worker. R2 có [10 GB miễn phí](https://developers.cloudflare.com/r2/pricing/) nhưng trang giá không nói rõ có cần thẻ thanh toán hay không, nên chưa dùng.

**Chi phí thực tế của phương án A: 0 đồng.** Phương án B chỉ làm khi cần cảnh báo trong phiên, sau nghiệm thu 2C và khi bạn duyệt riêng.

**Khi nguồn chặn hoặc chậm:** lùi về 5 phút, rồi về phương án C. Dữ liệu của phương án C phải ghi: "Mẫu gồm mã được chọn vì có sự kiện hoặc biến động, không đại diện cho toàn thị trường. Không dùng để tính độ rộng, tỷ trọng ngành hay tần suất tín hiệu."

## 6. Event–Price Reaction Engine

### 6.1 Ba mốc thời gian

| Mốc | Nghĩa | Dùng để |
|---|---|---|
| `T_pub` | Giờ công bố trên nguồn gốc | Đo thị trường phản ứng thế nào |
| `T_ing` | Giờ hệ thống tiếp nhận | Đo phần đã mất do độ trễ thu thập |
| `T_alert` | Giờ gửi cảnh báo | Đo phần người dùng còn có thể hưởng |

Ba kết quả tính và hiển thị riêng. Tin chỉ có ngày, không có giờ thì không tính cửa sổ phút. Sự kiện trước khi 2C chạy chỉ có `T_pub`; không suy ra `T_ing`, `T_alert`.

### 6.2 Giá mốc

- **Phản ứng thị trường:** giá khớp cuối cùng trước `T_pub`. Chỉ mô tả, không gọi là lợi nhuận.
- **Có thể thực hiện:** giá bình quân theo khối lượng của phút giao dịch đầu tiên **bắt đầu sau** mốc `T_ing` hoặc `T_alert`. Không bao giờ dùng giá trước thời điểm nhận thông tin.
- Mua khi giá trần không có bên bán, hoặc bán khi giá sàn không có bên mua: đánh dấu "không thực hiện được", không tính vào lợi nhuận, nhưng vẫn đếm.
- Trình bày trước và sau phí, thuế; mức phí ghi rõ là giả định.

### 6.3 Cửa sổ

- **Phút:** 5, 15, 30, 60 phút **giao dịch** kể từ giá mốc.
- **Phiên:** 1, 5, 20, 60 phiên của chính mã đó.

| Trường hợp | Xử lý |
|---|---|
| Nghỉ trưa 11:30–13:00 | Đồng hồ dừng. Tin ra trong giờ nghỉ: giá mốc là phút đầu buổi chiều |
| ATO, ATC (HOSE) | Chỉ có một giá khớp. Tin ra trong đợt định kỳ: giá mốc là kết quả của đợt đó nếu còn kịp đặt lệnh, nếu không thì phút liên tục kế tiếp. Cửa sổ kết thúc giữa đợt thì lấy giá của đợt và gắn cờ |
| UPCoM | Khớp liên tục, không có ATO, ATC. Khung giờ để trong cấu hình theo sàn và theo ngày hiệu lực |
| Tin ngoài giờ | Phiên 0 là phiên kế tiếp. Tách khoảng nhảy giá mở cửa khỏi phần sau mở cửa |
| Cửa sổ vượt giờ đóng cửa | Đếm tiếp sang phiên sau, gắn cờ "qua đêm", thống kê riêng |
| Đình chỉ, tạm ngừng | Không tính cửa sổ phút. Cửa sổ phiên đếm từ khi giao dịch lại, gắn cờ |
| Không khớp lệnh trong cửa sổ | Ghi "không có giao dịch", không ghi 0% |
| Phiên 28/12 của 299 mã | Chỉ khớp lệnh lô chẵn, để nhóm riêng |

Khung giờ phải đối chiếu lại với quy chế hiện hành của HOSE và HNX trước khi viết mã.

### 6.4 So sánh

`Phần vượt trội = hiệu suất của mã − hiệu suất chuẩn`, chuẩn lấy đúng cùng phút bắt đầu và kết thúc. Hai chuẩn: VN-Index, và trung vị ngành không gồm mã có cùng sự kiện. Ngành dưới 5 mã có giao dịch trong cửa sổ thì chỉ so với VN-Index.

**Bổ sung sau khi chạy dữ liệu thật (25/12):** VN-Index tính theo vốn hóa và bị vài mã rất lớn kéo. Chọn ngày ngẫu nhiên, không có tin, mã trung vị vẫn kém VN-Index khoảng 5% sau 60 phiên. Vì vậy có thêm chuẩn thứ ba, "cổ phiếu thông thường" (trung vị mọi mã đủ thanh khoản, trừ mã có cùng sự kiện), và ý nghĩa thống kê chỉ xét theo chuẩn này. Phép thử giả dược chạy lại mỗi ngày và hiện cạnh bảng.

### 6.5 Mẫu độc lập

- **Một mẫu độc lập là một cụm**, không phải một mã. Cùng cụm khi: cùng nhóm sự kiện, cùng loại sự kiện trong cùng ngày và cùng ngành, hoặc cùng mã có cửa sổ chồng nhau. 299 mã chuyển sàn là **một** cụm.
- Số mẫu độc lập phụ thuộc cửa sổ: cửa sổ 60 phiên chồng nhau nhiều hơn cửa sổ 5 phút. Vì vậy đếm riêng cho từng cửa sổ.
- Dưới 30 cụm: ghi "chưa đủ dữ liệu", không nêu xu hướng.
- Từ 30 cụm: hiện số cụm, số mã, trung vị, tứ phân vị, tỷ lệ tăng, khoảng tin cậy 95% bằng lấy mẫu lại theo cụm và theo khối thời gian, dùng khoảng rộng hơn. Dưới 20 khối thời gian thì ghi "mẫu còn mỏng".
- Tính hai lần: gồm và không gồm sự kiện chồng lấn. Hai kết quả trái dấu thì ghi "không ổn định".
- So nhiều loại sự kiện và nhiều cửa sổ cùng lúc thì hiệu chỉnh tỷ lệ phát hiện sai (Benjamini–Hochberg, 10%).
- Câu bắt buộc dưới mọi bảng: "Đây là thống kê mô tả quá khứ. Từ 30 mẫu trở lên chỉ đủ để hiển thị, không phải bằng chứng chắc chắn về hiệu quả đầu tư."

### 6.6 Dữ liệu có thể dùng ngay

- Cửa sổ phiên: công bố từ 01/2024 và giá từ 11/2021 đã có trong kho.
- Cửa sổ phút theo `T_pub`: chỉ cần tải nến 1 phút của đúng mã và đúng ngày có tin, khoảng 10 KB mỗi lần. Có thể làm cho sự kiện từ khoảng 29/06/2026 (sửa 29/12/2026).
- Cửa sổ phút theo `T_ing` và `T_alert`: chỉ từ khi 2C chạy (12/2026).

**Kiểm thử:** mỗi dòng ở bảng 6.3 ít nhất một ca; dữ liệu giả không có tác động phải cho kết quả "không khác 0" ở khoảng 95% lần thử; dịch giờ tiếp nhận muộn hơn thì không được dùng giá sớm hơn.
**Đạt khi:** tính tay 30 sự kiện khớp hoàn toàn; không có giá mốc nào trước thời điểm nhận tin; chạy lại cho cùng kết quả.

## 7. Độ phủ và ngày hiệu lực (đã làm 24/12)

- **Thiếu mã:** cổng dữ liệu ghi `a/cov.json`. Chỉ tiêu đếm theo số mã cần độ phủ từ 85%; chỉ tiêu theo thanh khoản hoặc vốn hóa cần từ 95%. Dưới ngưỡng thì trang và bản tin ghi "Không tính", nêu mã thiếu. Áp dụng cho độ rộng, định giá, thanh khoản, đóng góp chỉ số, ngành và tín hiệu luân chuyển ngành. Mọi module mới dùng chung `coverage.js`.
- **Công bố và hiệu lực:** mỗi văn bản có hai ngày riêng. Ngày hiệu lực chỉ lấy khi nội dung công bố của Sở ghi "kể từ ngày …". Có ở 258 trên 437 văn bản HOSE. HNX, UPCoM chỉ đăng bản chụp PDF nên ghi "chưa rõ ngày hiệu lực".
- Phản ứng giá của các quyết định này đo theo **ngày công bố**; quy định giao dịch áp dụng theo **ngày hiệu lực**.

### 7.1 Cập nhật cuối ngày nhiều lần (nghiên cứu, chưa triển khai)

| Lần | Tải gì | Vì sao |
|---|---|---|
| 15:30 | Như hiện nay, ghi **sơ bộ** | HOSE đủ lúc 15:06; UPCoM và thỏa thuận chưa đủ |
| 21:15 | `stock_prices` của phiên hôm nay (1 lần gọi), khối ngoại, tự doanh; tính lại 2D | Ngày 24/12, nguồn bổ sung 40 mã UPCoM, 13 mã thỏa thuận và toàn bộ tự doanh trong khoảng 18:18–21:00 |
| 08:20 hôm sau | Vốn hóa, P/E, P/B của phiên trước; so lại các số lúc 21:15 | Vốn hóa về sau 21:00 |

Hai lần sau không tải lại lịch sử, báo cáo phân tích, vĩ mô hay tin. Cần thêm một chế độ chạy trong `pages.yml` và hai mốc hẹn giờ trong Worker. Chi phí 0 đồng. Chờ đủ 5 phiên thường để chốt giờ; nghiên cứu tiếp trên số liệu khảo sát thực tế, chưa triển khai. Hiện nay lần 15:30 hôm sau tự đọc lại 5 phiên gần nhất nên số cuối cùng vẫn đúng, chỉ chậm một ngày; `mi/obs.json` giữ số đã thấy lúc đầu.

## 8. Thứ tự thực hiện

| Bước | Nội dung | Phụ thuộc | Trạng thái |
|---|---|---|---|
| 1 | Khảo sát nguồn 5 phiên thường và các phiên chuyển sàn | Không | **Đang chạy** từ 24/12 |
| 2 | M2, M5, M6, phần cuối ngày của M4 | Kho hiện có | **Đã triển khai 25/12** |
| 3 | M9, cửa sổ phiên | Kho hiện có | **Đã triển khai 25/12** |
| 4 | M7 | Bước 1 | **Duyệt có điều kiện** tối 25/12: làm sau khi xong khảo sát 5 phiên thường |
| 5 | M1A theo phương án A, bù nến từ 31/12/2025 (xem ghi chú 29/12); sau đó M1B | Bước 1 và quyền khai thác | Duyệt có điều kiện |
| 6 | M3, phần trong phiên của M4 và M5, M9 cửa sổ phút | M1 | Chờ duyệt |
| 7 | M8 | Văn bản về hệ số chia VN-Index | Chờ nguồn |
| 8 | M10 và nghiệm thu | Các bước trên | |

**Lịch khảo sát:** 24, 25 và 28/12 để riêng. Năm phiên thường dự kiến là 29, 30, 31/12/2026 và 04, 05/01/2027. Bộ đo tự chạy đến hết 08/01/2027 để có dự phòng.

## 9. Nghiệm thu chung

- Toàn bộ kiểm thử hồi quy đạt trên GitHub Actions. Điểm và xếp hạng mọi mã không đổi trước và sau 2D.
- Mỗi số trên trang có nguồn, giờ, độ phủ. Thiếu thì để trống và nói rõ.
- Đổi nhãn sàn của 299 mã không làm đổi kết quả của M2 đến M6.
- Chạy 10 phiên liên tiếp không quá 1 phiên phải bù dữ liệu thủ công.

## 10. Rủi ro

- **Phụ thuộc VNDirect.** Giá, khối ngoại, tự doanh, free-float và nến phút đều từ một nhà cung cấp, không có cam kết dịch vụ. VPS chỉ thay được giá và khối ngoại trong phiên.
- **Quyền khai thác** chưa có văn bản (mục 3.3).
- **Phân ngành, free-float** không có lịch sử theo thời điểm biết. Phân ngành hiện tại dùng để tính lùi luôn kèm cảnh báo. Free-float, vốn hóa, ngày hiệu lực chỉ dùng cho quá khứ khi có ngày hệ thống tiếp nhận.
- **Thiên lệch sống sót.** Kho cũ chỉ gồm mã còn trong danh mục. Đã nạp thêm 257 mã từng giao dịch từ 11/2021 nhưng đã rời sàn (`a/gone.json`). Danh sách này đã đối chiếu với danh sách hủy niêm yết của nguồn: 262 mã, chỉ 3 mã không có giá trong kho. Các mã đã rời sàn dùng phân ngành ghi trong `a/mi/sec.json`, sổ ghi phân ngành theo ngày từ 25/12/2026; trước đó không có lịch sử.
- **Dung lượng.** Kho hiện khoảng 179 MB, 379 tệp. Nến phút để ở kho riêng, chỉ đưa số tổng hợp lên trang.

## 11. Quyết định đã duyệt chiều 25/12/2026

Bổ sung tối 25/12: nghiệm thu **có điều kiện** M2, M4 cuối ngày, M5, M6 và M9 cửa sổ phiên; duyệt có điều kiện M7; giữ nguyên điều kiện của M1A, M1B; chưa bật VPS; cửa sổ 60 phiên của M9 không dùng cho chấm điểm và tín hiệu.

| Nội dung | Quyết định |
|---|---|
| Bước 2 và 3 | Triển khai ngay, song song với khảo sát |
| Phương án A cho M1 | Đồng ý, sau khi đủ 5 phiên thường và xác nhận điều kiện khai thác dữ liệu |
| Mẫu độc lập | Đếm theo cụm, từ 30 cụm mới hiển thị |
| Khảo sát VPS toàn thị trường từ 29/12 | Chỉ khi xác nhận được quyền truy cập tự động. **Hiện chưa đạt**, xem bên dưới |
| Phương án B, API trả phí, Giai đoạn 3 | Chưa triển khai |

**Quyền truy cập VPS, kiểm tra ngày 25/12/2026.** [Điều khoản sử dụng của VPS](https://www.vps.com.vn/dieu-khoan-su-dung) yêu cầu có văn bản đồng ý chính thức trước khi sao chép, chuyển giao nội dung trên website. Máy chủ bảng giá không có `robots.txt` và không có tài liệu API công khai hay giới hạn số lần gọi. Vì vậy phần khảo sát toàn thị trường **không bật**. Muốn làm tiếp cần văn bản đồng ý của VPS.