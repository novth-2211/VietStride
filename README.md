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

1. **Kinh tế vĩ mô**: số liệu thật từ Cục Thống kê (CPI, IIP, bán lẻ, xuất nhập khẩu, đầu tư công, FDI, GDP), Ngân hàng Nhà nước (tín dụng, lãi suất liên ngân hàng), IMF và World Bank (GDP, lạm phát, dự báo), FRED (lãi suất Fed, lợi suất TPCP Mỹ, chỉ số USD), tỷ giá USD/VND; kết hợp 50/50 với chế độ thị trường (VN-Index so với MA50, MA200, độ rộng) và khuếch đại theo beta của mã.
2. **Phân tích ngành**: tăng trưởng lợi nhuận trung vị, sức mạnh giá so với VN-Index, tỷ lệ mã trên MA50 và định giá của ngành. Trung vị ngành chỉ tính trên các mã có thanh khoản từ 0,5 tỷ/phiên. Cộng thêm biến dẫn dắt từng ngành (giá hàng hóa, xuất khẩu, tín dụng…), xem bảng bên dưới.
3. **Tài chính**: sức khỏe, hiệu quả và tăng trưởng theo đặc thù từng nhóm ngành (ngân hàng dùng NIM, nợ xấu, bao phủ nợ xấu, CAR, chi phí tín dụng). Thêm độ bền 5 năm: số quý có lãi, độ ổn định ROE, tăng trưởng kép doanh thu và lợi nhuận.
4. **Định tính**: lợi thế cạnh tranh qua ROE, biên gộp so với ngành, thị phần lợi nhuận trong ngành; quản trị qua cổ tức, phát hành ESOP, tăng vốn, công bố thông tin.
5. **Dự phóng và định giá**: dự phóng EPS và giá trị sổ sách 5 năm, định giá bằng các phương pháp hợp với nhóm ngành (bảng dưới); kèm phân tích kỹ thuật, dòng tiền và tâm lý thị trường.
6. **Rủi ro và phản biện**: biến động, mức sụt giảm lớn nhất, đòn bẩy, chất lượng lợi nhuận; liệt kê luận điểm ủng hộ và phản bác.
7. **Báo cáo tổng hợp**: điểm số, giá trị hợp lý, triển vọng và rủi ro.

## Bộ chấm điểm (100 điểm)

| Tiêu chí | Trọng số |
|---|---|
| Sức khỏe tài chính | 20 |
| Tiềm năng tăng trưởng | 15 |
| Định giá | 25 |
| Lợi thế cạnh tranh | 10 |
| Kinh tế vĩ mô | 2 |
| Triển vọng ngành | 10 |
| Phân tích kỹ thuật | 5 |
| Dòng tiền | 3 |
| Tâm lý thị trường | 2 |
| Kiểm soát rủi ro | 8 |

Trọng số chỉnh ngày 10/12/2026 theo kiểm định nhãn (trước đó định giá 20, vĩ mô 5, dòng tiền 5). Chỉ chỉnh nhóm có kết quả cùng chiều ở cả hai giai đoạn 08/2022–06/2024 và 09/2024–10/2026; chỉnh theo một giai đoạn rồi thử giai đoạn kia thì kết quả kém đi, nên không chỉnh các nhóm khác.

Điểm quy ra khuyến nghị: từ 70 là Mua, 60–69 Tích lũy, 45–59 Trung lập, 35–44 Giảm tỷ trọng, dưới 35 Bán. Tiêu chí thiếu số liệu được tính ở mức trung tính và mã đó được đánh dấu thiếu dữ liệu.

### Kiểm định nhãn Mua/Bán (`scorebt.js`)

Cuối mỗi tháng từ 08/2022, chấm lại điểm cho mọi mã có GTGD bình quân 20 phiên từ 1 tỷ, chỉ với giá đến ngày đó và BCTC đã công bố trước ngày đó (ngày công bố thật trong `fspub.json`; quý cũ thiếu ngày công bố thì lấy độ trễ ở mức chậm 90% của các quý đã biết). Vào lệnh ở giá mở cửa phiên kế tiếp, đo sau 1, 3, 6, 12 tháng, so với bình quân đều mọi mã đủ thanh khoản và với VN-Index. Kết quả: lợi nhuận vượt thị trường theo từng nhãn và 5 nhóm điểm, IC của từng nhóm tiêu chí, theo nhóm ngành, theo trạng thái thị trường, danh mục giả định mua nhãn Mua mỗi tháng. Ghi vào `data/a/bt/score.json` (chỉ mở khi đăng nhập), hiện ở cuối Bộ lọc cổ phiếu và một dòng trong Phân tích mã.

Đây là bản tái dựng: các chỉ tiêu chỉ có số hiện tại (dòng tiền, CAR, quản trị, thị phần, tự do chuyển nhượng, vĩ mô, biến dẫn dắt ngành, giá mục tiêu CTCK) bị bỏ. Trang hiện độ khớp giữa điểm tái dựng tháng gần nhất và điểm đang dùng.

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

Ngoài các phương pháp trên, mọi nhóm đều cộng thêm P/E và P/B trung vị 5 năm của chính mã, và giá mục tiêu đồng thuận của các công ty chứng khoán (trọng số 20%). Đồng thuận lấy báo cáo mới nhất của mỗi CTCK trong 6 tháng và chỉ được tính khi có từ 3 CTCK; ít hơn thì ghi "chưa đủ dữ liệu" và không đưa vào định giá.

**Điều chỉnh dự phóng:** mỗi báo cáo được so với báo cáo trước đó của cùng CTCK cho cùng mã (nâng, hạ hoặc giữ giá mục tiêu; nâng hoặc hạ khuyến nghị). Trang hiện số lần nâng, hạ trong 30 và 90 ngày, giá mục tiêu đồng thuận so với 90 ngày trước, khoảng cách giữa giá hợp lý của mô hình và đồng thuận, cùng danh sách điều chỉnh của toàn thị trường. Nguồn chỉ giữ đủ lịch sử với báo cáo của VNDirect, các CTCK khác thường chỉ còn báo cáo mới nhất; kho của trang lưu mọi báo cáo từ 03/12/2026. Nguồn miễn phí không có dự phóng doanh thu, EPS, lợi nhuận của CTCK. Trọng số được chuẩn hóa lại theo các phương pháp tính được.

Giả định chung: chi phí vốn chủ sở hữu 12–18% theo beta; ROE chuẩn hóa = 60% ROE của mã + 40% ROE trung vị ngành; tăng trưởng ban đầu là trung vị của tăng trưởng lợi nhuận 3 năm, doanh thu 3 năm và lợi nhuận gần nhất (giới hạn −10% đến 15%), giảm dần về 5% vào năm thứ 5. EPS bất thường (vượt 1,6 lần mức ROE chuẩn hóa cho phép) được cắt về mức đó. Giá trị hợp lý được giới hạn trong khoảng 0,4–2 lần giá hiện tại; khi chạm giới hạn, tiềm năng hiển thị dạng "≥" hoặc "≤".


## Nguồn dữ liệu

Chỉ dùng nguồn miễn phí. Các nguồn mất phí (Vietstock DataFeed, FiinPro-X, Trading Economics, PMI của S&P Global, MarineTraffic, gói Vnstock Data) được thay bằng nguồn tương đương dưới đây.

| Dữ liệu | Nguồn | Tần suất |
|---|---|---|
| Giá ngày 5 năm (biểu đồ), giá tuần 5 năm của mọi mã | VNDirect | Mỗi ngày |
| Chỉ số tài chính 20 quý, P/E và P/B cuối tháng 5 năm | VNDirect | Mỗi ngày |
| Báo cáo tài chính chi tiết: kết quả kinh doanh, cân đối kế toán, lưu chuyển tiền tệ, thuyết minh (8 quý, 6 năm) | VNDirect | Khi mở mã |
| Khuyến nghị, giá mục tiêu của khoảng 30 công ty chứng khoán | VNDirect (tổng hợp từ Bloomberg và các CTCK) | Mỗi ngày |
| Giá hàng hóa (thép HRC, quặng sắt, dầu, khí, vàng, cao su, đường, bông, cà phê, đồng, nhôm, ngô, đậu nành), tỷ giá USD/VND, CNY/VND | VNDirect | Mỗi ngày |
| CPI, lạm phát cơ bản, IIP, bán lẻ, xuất nhập khẩu, giải ngân đầu tư công, FDI, thủy sản, vận tải, khách quốc tế, GDP, sản xuất điện | Cục Thống kê (báo cáo hằng tháng) | Mỗi tháng |
| Tăng trưởng tín dụng, lãi suất liên ngân hàng | Ngân hàng Nhà nước (đọc qua máy chủ Cloudflare của trang nếu bị chặn khi tải hằng ngày) | Mỗi tháng / mỗi ngày |
| Lãi suất Fed, lợi suất TPCP Mỹ 2 và 10 năm, chỉ số USD | FRED; khi FRED chặn thì dùng NY Fed và Yahoo Finance | Mỗi tuần |
| GDP, lạm phát và dự báo; lãi suất cho vay, tín dụng/GDP | IMF, World Bank | Mỗi năm |
| Công bố thông tin, tin doanh nghiệp | VNDirect | Khi mở trang |
| Tin báo chí | CafeF, VnExpress (RSS) | Khi mở trang |
| Mức độ bàn luận | Diễn đàn F319 | Khi mở trang |

Cục Thống kê, Ngân hàng Nhà nước và F319 không có API nên trang đọc trực tiếp nội dung web; khi các trang này đổi giao diện, phần số liệu tương ứng có thể tạm thiếu (trang giữ số liệu lần trước và ghi rõ nguồn nào chưa cập nhật được). Chưa có nguồn miễn phí cho doanh thu theo từng mảng kinh doanh, giá urê, quỹ đất bất động sản.

Tin tức trong hồ sơ mỗi mã được xếp theo mức độ tin cậy của nguồn:

| Tầng | Nguồn | Dùng để |
|---|---|---|
| S | Công bố thông tin, báo cáo tài chính (HOSE, HNX, UBCKNN) | Kiểm chứng sự kiện và thời điểm công bố |
| A | Cục Thống kê, Ngân hàng Nhà nước, giá hàng hóa | Dự báo kết quả kinh doanh |
| B | Báo cáo của các công ty chứng khoán | Đánh giá kỳ vọng của thị trường |
| C | VNDirect News, CafeF, VnExpress | Theo dõi tin tức và mức độ lan truyền |
| D | F319 | Chỉ đo tâm lý, không coi là dữ kiện |

## Biến dẫn dắt ngành

| Ngành | Biến đầu vào |
|---|---|
| Ngân hàng | Tăng trưởng tín dụng, lãi suất liên ngân hàng, tỷ giá, CPI |
| Thép | Giá thép HRC, giá quặng sắt, giải ngân đầu tư công |
| Bất động sản | Tín dụng, lãi suất, đầu tư công, FDI |
| Xây dựng, vật liệu | Giải ngân đầu tư công, giá thép |
| Cảng biển, vận tải | Xuất khẩu, nhập khẩu, vận tải hàng hóa |
| Dầu khí | Giá dầu Brent, giá khí |
| Hàng không | Giá dầu (nghịch), khách quốc tế |
| Bán lẻ, tiêu dùng | Bán lẻ hàng hóa và dịch vụ, CPI |
| Công nghệ | Tỷ giá USD/VND, lợi suất TPCP Mỹ |
| Thủy sản | Sản lượng thủy sản, xuất khẩu, tỷ giá |
| Dệt may | Xuất khẩu, giá bông (nghịch), tỷ giá |
| Điện | Sản xuất và phân phối điện, giá khí (nghịch) |
| Phân bón | Giá khí (nghịch), giá ngô |
| Cao su, mía đường, kim loại màu | Giá cao su, đường, đồng, nhôm |
| Khu công nghiệp | FDI, sản xuất công nghiệp |
| Du lịch, khách sạn | Khách quốc tế, bán lẻ |
| Thực phẩm, chăn nuôi | Bán lẻ, giá bột đậu nành và ngô (nghịch) |

Mỗi biến được đổi ra thang 0–100 theo mức thay đổi 3 tháng (giá hàng hóa, tỷ giá) hoặc mức tăng so với cùng kỳ (số liệu thống kê). Điểm biến dẫn dắt chiếm 40% điểm "Triển vọng ngành".

## Cách hoạt động

- `fetch-data.ps1` tải dữ liệu từ các nguồn ở trên: danh sách mã, phân ngành ICB cấp 2 và 4, giá 5 năm mỗi mã (260 phiên gần nhất theo ngày, cả 5 năm theo tuần), 20 quý chỉ số tài chính, P/E và P/B cuối tháng, khuyến nghị CTCK, số liệu vĩ mô và hàng hóa, khoảng 45 chỉ số tài chính của báo cáo quý gần nhất (định giá, tăng trưởng, sức khỏe, hiệu quả, quản trị, riêng ngân hàng có NIM, nợ xấu, CAR), giá tham chiếu/trần/sàn. Kết quả được ghi vào `data/`.
- `archive.ps1` giữ **kho dữ liệu theo thời điểm** trong `data/a/` (xem đầu tệp để biết cấu trúc từng tệp). Mỗi lần chạy, script chép lại kho của lần xuất bản trước từ chính trang, chỉ tải thêm phần mới và ghi lại mọi lần nguồn sửa số liệu cũ. Nếu không đọc được kho cũ thì script dừng, trang không được xuất bản đè. Kho gồm:
  - giá ngày gốc và giá điều chỉnh, khối lượng khớp lệnh và thỏa thuận, giá trị giao dịch, P/E và P/B theo ngày (5 năm, cộng dồn thêm về sau);
  - nến tuần và tháng tính từ dữ liệu ngày;
  - hàng hóa, tỷ giá, chỉ số USD, lợi suất Mỹ 10 năm, lãi suất Fed theo ngày;
  - chỉ số tài chính theo quý cộng dồn;
  - sự kiện doanh nghiệp, khuyến nghị CTCK từ 2019, công bố thông tin chính thức từ 01/2024 kèm giờ công bố;
  - thời điểm công bố BCTC thực tế của từng quý;
  - VN-Index theo ngày;
  - nhật ký điều chỉnh giá và sửa số liệu.

  Mỗi phiên, mỗi quý và mỗi dòng đều ghi thời điểm hệ thống nhận được (`seen`). Nhờ vậy về sau có thể kiểm định mà không dùng dữ liệu chưa công bố tại thời điểm đó.
- `model.js` chứa phần tính toán thuần dùng chung (chỉ báo kỹ thuật, thống kê, trọng số và cách định giá theo nhóm ngành, gộp nến tuần, tháng). Trang dùng qua `window.VSModel`; script kiểm định về sau dùng qua `require`.
- `signals.js` là **bộ tín hiệu sớm**; `run-signals.js` chạy nó mỗi ngày sau `archive.ps1` và ghi sổ tín hiệu `data/a/sig/` (theo tháng phát hiện, chỉ thêm, không sửa; `latest.json` là 30 ngày gần nhất cho trang). Bộ tín hiệu chỉ dùng dữ liệu đã có tại phiên đang xét: giá đến phiên đó; tin, khuyến nghị, sự kiện có ngày không muộn hơn; số liệu quý chỉ khi BCTC đã công bố. Mỗi tín hiệu có hướng của thông tin (tích cực, tiêu cực, chưa rõ), điểm 0–100 (độ mạnh theo quy tắc, chưa hiệu chỉnh, không phải xác suất) và mức đã phản ánh vào giá:

  | Nhóm | Quy tắc chính |
  |---|---|
  | Dòng tiền bất thường | GTGD 5 phiên ≥ 1,8 lần bình quân 60 phiên trước đó, dòng tiền Chaikin 5 phiên ≥ 0,15 cùng chiều giá |
  | Khối lượng bất thường | KL ≥ 3 lần bình quân 20 phiên và ≥ 2 lần bình quân 60 phiên; bứt phá, thủng nền, tăng/giảm mạnh, hoặc đi ngang (chưa rõ hướng) |
  | Luân chuyển ngành | Tỷ trọng GTGD 5 phiên của ngành so với 60 phiên ≥ 1,3 hoặc ≤ 0,7, trung vị giá ngành hơn/kém VN-Index ≥ 1 điểm % |
  | Thay đổi dự phóng | Nâng/hạ giá mục tiêu ≥ 5%, đổi khuyến nghị, hoặc báo cáo mới lệch ≥ 10% so với đồng thuận các CTCK khác |
  | Chính sách | Chờ AI (giai đoạn 5) |
  | Giá nguyên vật liệu | Biến động 20 phiên vượt 1,5 độ lệch chuẩn của chính chuỗi trong một năm, gán cho ngành theo bảng biến dẫn dắt |
  | Cung cầu ngành | Khi đa số doanh nghiệp ngành đã công bố quý: trung vị biên gộp 4 quý gần nhất ±2 điểm % và doanh thu 4 quý cùng chiều |
  | Hợp đồng lớn, backlog | Tiêu đề công bố có ký hợp đồng, trúng thầu, đơn hàng (chưa đánh giá quy mô) |
  | Chất xúc tác | Lợi nhuận 4 quý gần nhất ±30% vượt xu hướng 4 quý, có lãi trở lại, cổ tức tiền ≥ 3% thị giá, nội bộ đăng ký mua ≥ 0,3% cổ phiếu, phát hành thêm |
  | Rủi ro mới | Diện cảnh báo, kiểm soát, đình chỉ, hủy niêm yết; ý kiến kiểm toán; chậm nộp; xử phạt; nội bộ đăng ký bán ≥ 0,3%; lợi nhuận 4 quý gần nhất chuyển lỗ; nợ vay/vốn chủ tăng ≥ 0,5 lần |

  Mức đã phản ánh so lợi nhuận của mã từ 20 phiên trước sự kiện đến phiên phát hiện với trung vị ngành (thiếu ngành thì với VN-Index): ngược chiều thông tin từ 5% là "phản ứng ngược chiều"; cùng chiều từ 15%, hoặc từ 8% khi P/E đã ở 20% cao nhất lịch sử (thấp nhất với tin xấu) hay giá đã sát mục tiêu đồng thuận, là "đã phản ánh"; từ 4%, hoặc khối lượng 5 phiên trước tin ≥ 1,8 lần bình thường, là "đang phản ánh"; còn lại là "chưa phản ánh". Chỉ xét mã có GTGD bình quân từ 1 tỷ đồng/phiên.
- `backtest.js` **kiểm định** bộ tín hiệu: chạy lại `signals.detect` cho từng phiên quá khứ chỉ với dữ liệu có tại phiên đó, vào lệnh giả định ở giá mở cửa phiên kế tiếp, đo đến giá đóng cửa sau 1, 5, 20, 60 phiên. Chuẩn so sánh là chỉ số ngành tự tính (bình quân đều các mã cùng ngành có GTGD ≥ 1 tỷ/phiên; tín hiệu theo ngành thì so với VN-Index trong `a/ix.json`). Kết quả theo hướng = hướng × (lợi nhuận − chuẩn) − phí; phí mặc định 0,15% mỗi chiều cộng thuế bán 0,1% (tín hiệu tiêu cực chỉ tính chiều bán). Cảnh báo sai là kết quả ≤ 0. Tỷ lệ đúng chỉ kèm khoảng tin cậy 95% (Wilson) khi có từ 100 mẫu. Kết quả nằm ở `a/bt/summary.json` (và `a/bt/r-<quy tắc>-<năm>.json` cho từng tín hiệu chạy lại), hiển thị ở thẻ "Hiệu quả tín hiệu". Sổ thời gian thực (dòng không có `bf`) được đo riêng.
- `.github/workflows/pages.yml` chạy `fetch-data.ps1`, `archive.ps1`, `run-signals.js` (tín hiệu và kiểm định), `check-data.js` (kiểm tra chất lượng: đủ mã, đủ phiên, chỉ số không rỗng hay nhảy bất thường, kho không cũ hơn hoặc cụt lịch sử so với bản đang chạy, lần chạy 15:30/16:30 phải có phiên hôm nay; không đạt thì không xuất bản, trang giữ bản cũ) rồi xuất bản trang lên Cloudflare Pages (dự án `vietstride`): mỗi lần đẩy code, mỗi ngày giao dịch lúc 15:30 (chạy lại 16:30, tự bỏ qua nếu kho trên trang đã có phiên hôm nay), hoặc khi bấm **Run workflow** trong tab Actions. Giá và số liệu quý cập nhật tăng dần: lấy dữ liệu đã xuất bản trên trang, mỗi mã chỉ tải khoảng 10 phiên gần nhất rồi ghép vào; mã mới, mã bị nguồn điều chỉnh giá quá khứ, mã có sự kiện quyền (cổ tức, chia tách, thưởng, quyền mua, chuyển đổi) hiệu lực trong 7 ngày thì tải lại đủ 5 năm; mỗi lần chạy còn đối chiếu 1/20 số mã theo vòng (ghép tăng dần so với bản tải đủ, ghi số mã lệch) để sai lệch không tích lũy. Hàm ghép ở `price-merge.ps1`, kiểm thử bằng `powershell -File tests/price-merge.tests.ps1` (chia tách, cổ tức, quyền mua, chuyển sàn, đổi mã, thiếu phiên, trùng phiên, điều chỉnh ngoài 10 phiên, ghép lặp nhiều lần). Số liệu 20 quý dùng lại bản trên trang và chỉ tải lại mã có sự kiện: chỉ số quý gần nhất của mã đổi (BCTC mới, BCTC điều chỉnh) hoặc có công bố BCTC trong 10 ngày; tải lại toàn bộ khi bản trên trang cũ 7 ngày, sang tháng mới hoặc có quý mới. Điểm nghiên cứu, định giá và chỉ số trên trang tính lại từ dữ liệu này khi mở trang. Lần đẩy code không đụng tới các bước lấy và xử lý dữ liệu thì chỉ chép nguyên dữ liệu trên trang rồi xuất bản (khoảng 2 phút). Khi bấm tay có 3 lựa chọn: `full` (mặc định), `refresh` (tải lại toàn bộ 5 năm), `code` (giữ dữ liệu, chỉ đổi mã nguồn). Số liệu vĩ mô tải và xử lý lỗi riêng từng chuỗi (chuỗi này lỗi không bỏ chuỗi khác), mỗi yêu cầu thử tối đa 2 lần, nguồn hay chặn máy chủ GitHub (FRED, IMF, NHNN) chờ tối đa 15 giây; máy chủ lỗi 2 yêu cầu liên tiếp thì bỏ các chuỗi còn lại của nó trong lần chạy, hỏng hoàn toàn 3 lần chạy liên tiếp thì tạm dừng 24 giờ (`macro.json`, trường `health`). Chuỗi lỗi giữ số hợp lệ gần nhất, trang ghi rõ "số cũ từ ngày …". Workflow cần 2 secret: `CLOUDFLARE_API_TOKEN` và `CLOUDFLARE_ACCOUNT_ID`.
- Đăng nhập và đồng bộ chạy bằng Cloudflare Pages Functions (`functions/api/`, mã dùng chung trong `lib/auth.js`) cùng một KV namespace gắn với dự án dưới tên `DB`. Muốn tạo tài khoản phải có mã mời, đặt trong biến bí mật `INVITE_CODE` của dự án.
- Khi mở trang, trình duyệt lấy thêm giá mới nhất, khối ngoại, tin tức, sự kiện và báo cáo tài chính chi tiết trực tiếp từ VNDirect; bảng điện lấy từ VPS. Tin báo chí (RSS) và mức bàn luận F319 đi qua `functions/api/feed.js`; số liệu NHNN khi bản tải hằng ngày bị chặn đi qua `functions/api/sbv.js`. Hai hàm này chỉ phục vụ người đã đăng nhập và lưu đệm kết quả. Dữ liệu cập nhật theo phiên (giờ Việt Nam): trước 9:00 dùng số liệu phiên trước; 9:00–11:30 và 13:00–15:00 tự cập nhật mỗi phút; 11:30–13:00 giữ số liệu phiên sáng; từ 15:00 lấy số liệu cả ngày.
- Mã nguồn trang: `index.html` (giao diện), `model.js` (tính toán thuần), `signals.js` (bộ tín hiệu sớm), `app.js` (xử lý dữ liệu, hiển thị), `functions/` và `lib/` (máy chủ đăng nhập, đồng bộ, tin báo chí, số liệu NHNN).

## Báo cáo phân tích của CTCK (dự phóng)

`fc-run.js` chạy trong `pages.yml` sau `archive.ps1`: lấy danh sách báo cáo công ty của VNDirect (API tin công khai, bản tiếng Việt), tải PDF, tách chữ bằng `pdftotext` (gói `poppler-utils`), rồi dùng `fc-parse.js` để lấy:

- giá hiện tại, giá mục tiêu, giá mục tiêu kỳ trước, khuyến nghị (từ ô thông tin trang đầu hoặc phần tóm tắt);
- dự phóng doanh thu, LNTT, LNST, EPS theo năm tài chính, **chỉ từ câu văn** có năm và đơn vị rõ ràng (ví dụ "dự phóng doanh thu thuần đạt 231.461 tỷ đồng năm 2026"), kèm số trang. Bảng số trong PDF bị `pdftotext` làm lệch dòng nên không đọc bảng;
- nhãn KQKD "[Thấp hơn/Cao hơn/Phù hợp dự phóng]", giả định chính (WACC, P/E hay P/B mục tiêu, phương pháp định giá).

Mỗi báo cáo và mỗi tệp PDF (theo mã băm) chỉ đọc một lần, trừ khi bộ đọc lên phiên bản mới (trường `pv`): khi đó lần chạy sau tải lại đúng các PDF đã đọc bằng phiên bản cũ để đọc lại; báo cáo không lấy được gì được đánh dấu "chờ AI". Workflow hằng ngày chỉ đọc báo cáo mới phát hành trong 7 ngày (tối đa 3 phút); kho tồn đọng từ 2016 do workflow riêng `.github/workflows/fc-backlog.yml` xử lý lúc 20:00 và 01:00 (tối đa 40 phút mỗi lần, bấm tay được) theo thứ tự: báo cáo mới, mã trong danh sách theo dõi, VN30, báo cáo 90 ngày gần nhất, rồi báo cáo lịch sử. Tiến độ lưu định kỳ và khi bị dừng, lần sau chạy tiếp; báo cáo lỗi được thử lại tối đa 3 lần, nguyên nhân ghi trong `idx.json` (trường `err`). Mỗi bản ghi có ngày phát hành, CTCK, mã, kỳ dự phóng (`fy`) và đường dẫn PDF gốc. Kết quả ở `data/a/fc/` (`idx.json` sổ đã xử lý, `r-<năm>.json` bản ghi, `rev.json` các lần thay đổi dự phóng, `stat.json` số đã xử lý, chờ, lỗi, trùng và nguyên nhân lỗi). Không lưu, không đăng lại PDF; trang chỉ hiện số trích ra và đường dẫn tới trang PDF gốc.

Earnings Revision Engine (`revisions` trong `fc-parse.js`) so từng báo cáo với giá trị gần nhất trước đó của cùng CTCK, cùng mã: giá mục tiêu, khuyến nghị, dự phóng từng năm. Hướng ưu tiên dự phóng lợi nhuận năm nay và năm sau (đổi từ 3%), rồi giá mục tiêu (từ 5%), khuyến nghị, nhãn KQKD. Bộ tín hiệu (quy tắc `s2`) đưa các lần nâng, hạ dự phóng lợi nhuận từ 5% và nhãn KQKD vào nhóm "Thay đổi dự phóng"; trang Phân tích mã có khối "Dự phóng của CTCK đọc từ báo cáo phân tích".

Các CTCK khác (`fc-src.js`, khảo sát 12/2026; chỉ lấy phần công khai, không đăng nhập):

| CTCK | Nguồn | Lấy gì |
|---|---|---|
| ACBS | `acbs.com.vn/trung-tam-phan-tich/bao-cao-doanh-nghiep?paged=N` | trang chi tiết có tóm tắt và PDF công khai |
| SHS | API của trang `www.shs.com.vn/api/research-report?type=EQUITY` | tóm tắt và PDF công khai |
| BSC | `www.bsc.com.vn/bao-cao-doanh-nghiep/?post_page=N` | PDF phải đăng nhập nên chỉ đọc trang tóm tắt công khai (mã, khuyến nghị, giá mục tiêu, câu dự phóng; bản ghi có `web=1`) |
| SSI | không dùng | ngừng đăng báo cáo trên website từ 09/11/2026 (chỉ còn trong ứng dụng iBoard Pro) |
| MBS | không dùng | robots.txt chặn bot AI |
| Rồng Việt, VCBS | không dùng | phải đăng nhập mới tải được báo cáo |

Mỗi lần chạy lần lượt từng nguồn một báo cáo (mới trước), báo cáo mới ở trang đầu danh sách được đọc ngay, kho cũ được lật thêm 12 trang mỗi lần (vị trí và hàng chờ lưu ở `idx.json`, mục `src`).

**Chỉ dùng cá nhân.** Điều khoản của ACBS và SHS chỉ cho dùng website cho mục đích cá nhân, phi thương mại, không tạo sản phẩm phái sinh cho công chúng. Vì vậy `data/a/fc`, `data/a/sig`, `data/a/bt` (dự phóng và các tín hiệu dẫn lại dự phóng) chỉ trả về cho tài khoản đã đăng nhập (`functions/data/a/*/_middleware.js`, hàm `privateData` trong `lib/auth.js`); máy chạy (`archive.ps1`, `alerts-run.js`) gửi kèm `Authorization: Bearer <ALERT_TOKEN>`, nên `ALERT_TOKEN` phải có ở cả GitHub và Cloudflare. Nếu sau này mở trang cho công chúng hoặc thu phí, cần xin phép bằng văn bản của các CTCK này.


## Cảnh báo qua email

`alerts-run.js` chạy theo lịch trong `.github/workflows/alerts.yml` (15 phút một lần trong giờ giao dịch, thưa hơn buổi tối và cuối tuần):

- từ 8:00 (lần chạy đầu tiên sau 8:00, lịch GitHub có thể trễ vài phút): bản tin sáng theo kiểu bản tin của CTCK: tiêu đề tóm tắt phiên trước; thông tin đáng chú ý quốc tế (chứng khoán Mỹ, dầu, vàng, DXY, lợi suất Mỹ, lãi suất Fed, tin quốc tế qua đêm từ RSS CafeF) và trong nước (tỷ giá, số liệu Cục Thống kê mới công bố, tin vĩ mô/chứng khoán chọn theo từ khóa); nhận định phiên trước tạo theo quy tắc (diễn biến chỉ số, độ rộng, mã dẫn dắt, ngành, khối ngoại, thanh khoản so với bình quân, vị trí so với MA20/MA50, hỗ trợ/kháng cự 20 phiên); sự kiện hôm nay; mã theo dõi biến động mạnh; cuối bản tin là tín hiệu mạnh hoặc của mã đang theo dõi và tin mới qua đêm (bản tin trước giờ mở cửa 7:45 trước đây đã gộp vào đây);
- trong phiên: VN-Index ±1,5% (±2,5% là Khẩn); mã theo dõi hoặc đang nắm giữ chạm trần/sàn, ±5%, khối lượng gấp 3 lần nhịp bình thường, vào vùng mua tích lũy, vùng quá mua, thủng ngưỡng cắt lỗ (giá vốn − 2 × ATR 14);
- mọi lần chạy: công bố thông tin mới (rủi ro, mã đang theo dõi, mã vốn hóa lớn), báo cáo phân tích mới của CTCK;
- sau phiên (khi trang đã cập nhật dữ liệu ngày, muộn nhất 18:00): bản tổng kết thị trường (chỉ số, thanh khoản so với bình quân 20 phiên, độ rộng, khối ngoại, mã kéo/đè VN-Index, ngành, danh mục theo dõi và lãi/lỗ), sau đó là tín hiệu sớm mới và các mục "Theo dõi" trong ngày. Phần tổng hợp nằm trong `market-brief.js`. Không gửi bản tin sáng và tổng kết vào thứ Bảy, Chủ nhật và ngày nghỉ lễ của sở (danh sách `HOLIDAYS` trong `market-brief.js`; ngày Tết và Giỗ Tổ là ước tính, cần đối chiếu thông báo của HOSE mỗi năm).
- 20:30 ngày giao dịch: bản tin tối, chỉ gồm tin P1 của mã dưới 1.000 tỷ đang chờ; không có tin thì không gửi, tối đa một email mỗi ngày;

Gửi thử: Actions → Cảnh báo qua email → Run workflow, chọn `morning` (bản tin sáng) hoặc `post` (tổng kết); bản thử có chữ [Thử], không ảnh hưởng bản tin thật trong ngày.

Phân cấp Khẩn, Quan trọng (gửi ngay, gộp một email mỗi lần chạy, tối đa 15 email mỗi ngày), Theo dõi (chỉ vào bản tổng kết). Tín hiệu tích cực mà kiểm định chưa chứng minh hiệu quả chỉ vào bản tổng kết. Chống trùng theo khóa từng cảnh báo, lưu ở KV (`alert:state`). Mỗi cảnh báo có mã, thời điểm phát hiện, nguồn, lý do, độ tin cậy (tỷ lệ đúng trong kiểm định nếu đủ mẫu), rủi ro và liên kết `https://vietstride.pages.dev/#phan-tich/<MÃ>`.

Cài đặt (tự nhập các giá trị bí mật, không gửi cho ai):

1. Gmail: bật xác minh 2 bước, tạo **mật khẩu ứng dụng** tại myaccount.google.com/apppasswords.
2. Tự tạo một chuỗi ngẫu nhiên dài làm khóa cảnh báo, ví dụ chạy trong PowerShell: `[guid]::NewGuid().ToString("N") + [guid]::NewGuid().ToString("N")`.
3. GitHub, repo → Settings → Secrets and variables → Actions, thêm: `ALERT_TOKEN` (khóa ở bước 2), `SMTP_USER` (địa chỉ Gmail gửi), `SMTP_PASS` (mật khẩu ứng dụng), `ALERT_TO` (địa chỉ nhận, bỏ trống thì gửi về `SMTP_USER`).
4. Cloudflare, dự án Pages `vietstride` → Settings → Variables and Secrets, thêm biến bí mật `ALERT_TOKEN` (cùng giá trị) và `ALERT_USER` (tên đăng nhập có danh sách theo dõi, lệnh mua), rồi chạy lại workflow xuất bản để hàm `/api/alert` nhận biến.

Thiếu `ALERT_TOKEN` thì workflow cảnh báo tự bỏ qua. Chạy thử không gửi: `node alerts-run.js --dry --at=2026-12-08T10:30`.

## Chạy trên máy

```powershell
./fetch-data.ps1
./archive.ps1 -Codes HPG,FPT,VCB   # thử kho dữ liệu với vài mã; bỏ -Codes để chạy toàn thị trường
node run-signals.js   # cần Node; dò tín hiệu sớm trên kho data/a
python -m http.server 8000
```

Sau đó mở http://localhost:8000.

## Lưu ý

Tín hiệu được tính tự động, chỉ để tham khảo và sàng lọc, không phải lời khuyên đầu tư. Dữ liệu thuộc về VNDirect.

## Bộ hẹn giờ đúng giờ (Cloudflare)

Lịch chạy của GitHub Actions hay trễ 1–2 giờ hoặc bị bỏ (bản tin 8:00 từng đến lúc 8:25, lần xuất bản 15:30 từng chạy lúc 17:20). Worker `scheduler/worker.js` (tên `vietstride-scheduler`) dùng Cron Triggers của Cloudflare: đến giờ thì gọi GitHub chạy ngay `alerts.yml` (cùng lịch như trong tệp đó) và `pages.yml` (15:30 chế độ `full`, 16:30 chế độ `retry`). Lịch của GitHub giữ lại làm dự phòng: lần xuất bản theo lịch của GitHub tự bỏ qua nếu kho trên trang đã có phiên hôm nay; lần cảnh báo chạy trùng không gửi lại tin đã gửi. Gói miễn phí của Cloudflare cho 5 cron mỗi tài khoản; Worker dùng 2.

Cài một lần (bạn tự làm, không dán token vào đâu khác):
1. GitHub → Settings (của tài khoản) → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token: Repository access chọn **Only select repositories** → VietStride; Permissions → Repository → **Actions: Read and write** (để nguyên các quyền khác). Đặt hạn dùng, ví dụ 1 năm, và nhớ gia hạn.
2. Cloudflare → My Profile → API Tokens → sửa token đang dùng cho `CLOUDFLARE_API_TOKEN`: thêm quyền Account → **Workers Scripts: Edit**. Sau đó vào GitHub → Actions → Xuất bản bộ hẹn giờ → Run workflow (hoặc lần đẩy code sửa `scheduler/` tự chạy).
3. Cloudflare → Workers & Pages → `vietstride-scheduler` → Settings → Variables and Secrets → Add: loại **Secret**, tên `GH_TOKEN`, giá trị là token ở bước 1.
4. Kiểm tra: Cloudflare → `vietstride-scheduler` → Logs (hoặc Settings → Trigger Events) xem các lần chạy; GitHub → Actions thấy lần chạy có sự kiện `workflow_dispatch` đúng giờ.

## Bảo mật

- Repo đang **công khai**: mã nguồn và log GitHub Actions ai cũng xem được. Không đưa khóa, mật khẩu, tệp `.env` hay tệp ghi chú chứa khóa vào thư mục dự án; log của `alerts-run.js` không in tiêu đề email hay đường dẫn có mã theo dõi.
- Khóa chỉ nằm trong GitHub Secrets (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `ALERT_TOKEN`, `SMTP_USER`, `SMTP_PASS`, `ALERT_TO`) và biến bí mật của dự án Pages (`ALERT_TOKEN`, `ALERT_USER`, `INVITE_CODE`), của Worker hẹn giờ (`GH_TOKEN`, chỉ quyền chạy workflow của repo này). Workflow không chạy theo pull request nên bản fork không đọc được secret.
- `ALERT_TOKEN` chỉ được gửi tới `*.vietstride.pages.dev`: `alerts-run.js` và `archive.ps1` dừng nếu `SITE_URL` trỏ nơi khác.
- `data/` (dữ liệu tải về, gồm dự phóng trích từ báo cáo CTCK) nằm trong `.gitignore`; trên trang, `data/a/fc`, `sig`, `bt` chỉ mở cho tài khoản đã đăng nhập.
