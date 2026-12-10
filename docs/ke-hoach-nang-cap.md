# Kế hoạch nâng cấp: từ phân tích sự kiện đã xảy ra sang phát hiện cơ hội sớm

Ngày đánh giá: 03/12/2026. Các nguồn dữ liệu dưới đây đã được gọi thử trực tiếp trong ngày; chỗ nào chưa kiểm chứng có ghi rõ.

## 1. Kiến trúc hiện tại

| Thành phần | Cách chạy | Đánh giá |
|---|---|---|
| Tải dữ liệu (`fetch-data.ps1`) | GitHub Actions, 15:30 các ngày giao dịch và mỗi lần đẩy code; khoảng 15–20 phút mỗi lần | Tốt, giữ lại. Nhưng mỗi lần chạy **ghi đè** toàn bộ `data/`, nên không còn bản cũ để biết số liệu đã thay đổi thế nào. Lịch chạy của GitHub bị trễ: hôm nay lịch 15:30 thực tế chạy lúc 17:51 |
| Lưu trữ | Các tệp JSON tĩnh (15 MB) xuất bản cùng trang | Không có cơ sở dữ liệu lịch sử, không lưu thời điểm hệ thống nhìn thấy dữ liệu, không lưu lịch sử điều chỉnh |
| Phân tích, chấm điểm, định giá, biến dẫn dắt, vĩ mô | Chạy trong trình duyệt (`app.js`, 185 KB), tính lại mỗi lần mở trang | Logic tốt và đã kiểm tra trên dữ liệu thật. Nhưng **chỉ chạy khi có người mở trang**, kết quả không được lưu nên không biết tín hiệu xuất hiện lúc nào |
| Giá trong phiên, khối ngoại, tin tức, BCTC chi tiết | Trình duyệt gọi thẳng VNDirect và VPS | Tốt cho xem, nhưng không ai giám sát khi trang đóng |
| Máy chủ | Cloudflare Pages Functions + KV (`DB`): đăng nhập, đồng bộ danh sách theo dõi, `/api/feed`, `/api/sbv` | Tốt. KV gói miễn phí chỉ cho 1.000 lần ghi mỗi ngày, không dùng được làm kho dữ liệu thị trường |

**Giữ lại và tận dụng:** toàn bộ nguồn dữ liệu, các hàm chỉ báo (MA, RSI, MACD, ATR…), `scoreStock`, `valuation`, `driversOf`, `buildMacro`, cách xếp tầng tin tức, phần đăng nhập. Việc chính là **chuyển phần tính toán thuần ra một module dùng chung** để cả trình duyệt và máy chủ giám sát cùng chạy một logic, không viết lại.

## 2. Các module còn thiếu

| # | Module | Phục vụ yêu cầu |
|---|---|---|
| M1 | Kho dữ liệu theo thời điểm: mỗi bản ghi có ngày dữ liệu, thời điểm công bố và thời điểm hệ thống ghi nhận; lịch sử các lần điều chỉnh | 1, 3, 6 |
| M2 | Bộ giám sát chạy nền trên máy chủ theo lịch (không cần ai mở trang) | 2 |
| M3 | Bộ thu sự kiện: công bố thông tin, BCTC, nghị quyết, khuyến nghị CTCK, tin vĩ mô; chống trùng, phân tầng nguồn | 2 |
| M4 | Kho điều chỉnh dự phóng: lịch sử giá mục tiêu từng CTCK, nâng/hạ, đồng thuận | 3 |
| M5 | Bộ tín hiệu sớm: 10 nhóm tín hiệu, mỗi tín hiệu có quy tắc định lượng và nguồn | 4 |
| M6 | Đánh giá mức đã phản ánh vào giá | 5 |
| M7 | Cổng kích hoạt AI: chỉ gọi AI khi sự kiện vượt ngưỡng, có trần ngân sách tháng | 2 |
| M8 | Sổ tín hiệu và kiểm định: lưu thời điểm phát hiện, đo hiệu quả 1/5/20/60 phiên, có phí giao dịch | 6 |
| M9 | Giao diện "Tín hiệu sớm" và "Hiệu quả tín hiệu" trên trang | 4, 6 |

## 3. Nguồn dữ liệu khả dụng (miễn phí)

| Nhu cầu | Nguồn | Độ sâu / tần suất | Trạng thái |
|---|---|---|---|
| Giá, khối lượng ngày 5 năm | VNDirect | 5 năm, theo ngày | Đang dùng |
| P/E, P/B theo ngày | VNDirect `ratios` (mã 51006, 51012) | 5 năm theo ngày (HPG: 1.177 phiên) | Đã kiểm tra |
| Giá hàng hóa, tỷ giá theo ngày | VNDirect `commodities`, `currencies` | Khoảng 2 năm theo ngày (Brent: 504 điểm); trước đó không có | Đã kiểm tra |
| Chỉ số USD (DXY), lợi suất Mỹ 10 năm theo ngày | Yahoo Finance | Hơn 5 năm | Đang dùng làm dự phòng |
| Lãi suất Fed theo ngày | NY Fed | Nhiều năm | Đang dùng làm dự phòng |
| Lợi suất Mỹ 2 năm | FRED | Theo ngày | FRED chặn máy chủ GitHub; máy chủ Cloudflare chưa thử |
| Giá, khối lượng, 3 bước giá toàn thị trường trong phiên | VPS `getliststockdata` | Thời gian thực | Đang dùng cho bảng điện |
| Khối ngoại | VNDirect `foreigns` | Theo ngày | Đang dùng |
| Công bố thông tin chính thức (tầng S) | VNDirect `news` nhóm `disclosure`: sao lại tin của HOSE, HNX, UPCoM, có loại tin (BCTC, nghị quyết, nhân sự, giao dịch nội bộ, cổ tức, trái phiếu…), giờ công bố đến phút và đường dẫn tới PDF gốc trên HNX/HOSE | Khoảng 175 tin/ngày; lịch sử từ 01/2024 (HPG: 87 tin) | Đã kiểm tra |
| Số liệu BCTC chi tiết | VNDirect `financial_statements` | Nhiều năm | Đang dùng |
| Sự kiện doanh nghiệp (chia cổ tức, phát hành thêm), để tính hệ số điều chỉnh giá | VNDirect `events` | Có ngày công bố, ngày hiệu lực, số lượng | Đã kiểm tra |
| Khuyến nghị và giá mục tiêu từng CTCK | VNDirect `recommendations` | Từ 2019, có tên CTCK và chuyên viên (HPG: 46 báo cáo) | Đã kiểm tra |
| **Dự phóng doanh thu, EPS, lợi nhuận của CTCK** | **Chưa tìm thấy nguồn miễn phí có cấu trúc.** VNDirect không có; API của Vietcap và TCBS không công khai; FiinPro và Vietstock tính phí | — | Cần bạn chọn phương án (mục 6) |
| Tin chính sách, vĩ mô | VNDirect `macro_news` (khoảng 160 tin/tháng), Cục Thống kê, NHNN | Theo ngày | Đang dùng một phần |
| Văn bản pháp luật mới | Cổng Chính phủ (vanban.chinhphu.vn) | — | Chưa kiểm tra |
| Hợp đồng lớn, backlog | Không có dữ liệu có cấu trúc. Chỉ suy ra từ nghị quyết HĐQT, công bố giao dịch và tin doanh nghiệp, cần AI đọc | — | Phụ thuộc AI |
| Cung cầu ngành | Giá hàng hóa + sản lượng ngành trong báo cáo Cục Thống kê | Hằng tháng, chưa đủ cho mọi ngành | Một phần |

**Không tự tạo dữ liệu:** chỗ nào nguồn không cung cấp, hệ thống ghi "không có dữ liệu" và tín hiệu tương ứng không được tính, không ước lượng thay.

## 4. Hạ tầng và chi phí

### Vì sao cần thêm máy chủ chạy nền

GitHub Actions trễ lịch hàng giờ và mỗi lần chạy mất 15–20 phút, nên không theo dõi được trong phiên. Đề xuất thêm một **Cloudflare Worker riêng có lịch chạy (Cron Trigger)**, nằm cùng tài khoản Cloudflare với trang. GitHub Actions vẫn giữ việc tải dữ liệu lớn mỗi ngày.

| Hạng mục | Gói miễn phí | Gói Workers Paid (5 USD/tháng) | Nhu cầu ước tính |
|---|---|---|---|
| Worker | 100.000 lượt/ngày, **10 ms CPU mỗi lần chạy**, tối đa 50 lượt gọi ra ngoài mỗi lần chạy | 10 triệu lượt/tháng, 30 giây CPU mỗi lần, 1.000 lượt gọi ra ngoài | Quét 1.600 mã mỗi phút trong phiên cần hơn 10 ms CPU và nhiều lượt gọi ra ngoài, nên **gói miễn phí không đủ** |
| D1 (SQLite): sự kiện, tín hiệu, khuyến nghị, kiểm định | 5 triệu lượt đọc và 100.000 lượt ghi mỗi ngày | 25 tỷ lượt đọc, 50 triệu lượt ghi mỗi tháng | Vài chục nghìn dòng mỗi ngày |
| R2 (tệp): lịch sử giá, P/E theo ngày, ảnh chụp trong phiên | 10 GB, 1 triệu lượt ghi mỗi tháng | Như gói miễn phí, vượt mức tính thêm | Khoảng 0,5–1 GB |
| GitHub Actions | Repo công khai nên miễn phí | — | Như hiện tại |

Hạn mức trên theo bảng giá Cloudflare tôi biết; cần xem lại trên trang của Cloudflare trước khi nâng gói. **Đề xuất: Workers Paid 5 USD/tháng**, đã gồm cả D1. Token Cloudflare hiện dùng cho GitHub phải được cấp thêm quyền Workers, D1 và R2; bạn tự tạo token mới và tự dán vào secret.

### Chi phí AI (Claude API, giá ngày 03/11/2026, tính trên mỗi 1 triệu token)

| Model | Đầu vào | Đầu ra | Ghi chú |
|---|---|---|---|
| Claude Haiku 5.5 | 0,10 USD | 0,50 USD | Hợp để lọc và phân loại tin |
| Claude Sonnet 5.5 | 2 USD | 10 USD | Phân tích sự kiện |
| Claude Opus 5.5 | 4 USD | 20 USD | Phân tích sâu, mạnh nhất trong ba |

Xử lý theo lô (Batch) được giảm 50% nhưng có độ trễ, nên chỉ dùng cho việc ngoài giờ.

Ước tính theo luồng sự kiện thật (khoảng 175 công bố mỗi ngày):

| Bước | Khối lượng mỗi ngày | Chi phí ước tính mỗi tháng |
|---|---|---|
| Lọc bằng quy tắc, không dùng AI: loại tin ETF, chứng quyền, thủ tục | 175 → khoảng 40–60 tin đáng chú ý | 0 |
| Phân loại và tóm tắt tin bằng Haiku 5.5 (khoảng 2.000 token mỗi tin) | 40–60 tin | Dưới 1 USD |
| Phân tích sâu sự kiện lớn, dùng số liệu có cấu trúc (khoảng 8.000 token vào, 1.500 token ra) | 10–20 sự kiện | Sonnet 5.5: 15–25 USD; Opus 5.5: 30–50 USD |
| Nếu cho AI đọc nguyên PDF BCTC hoặc báo cáo CTCK (30.000–60.000 token mỗi file) | 10–20 file | Thêm 20–70 USD (Sonnet) hoặc gấp đôi (Opus) |

Cổng AI sẽ có **trần ngân sách tháng** do bạn đặt. Vượt trần thì hệ thống chỉ dùng quy tắc, không gọi AI. Kết quả AI được lưu theo mã sự kiện để không phân tích lại. Cần một Anthropic API key; bạn tự nhập vào secret của Cloudflare, không dán vào khung chat.

## 5. Kế hoạch theo giai đoạn

Mỗi giai đoạn kết thúc bằng một bản chạy được và đã kiểm tra, không làm hỏng phần đang chạy.

**Giai đoạn 0. Nền tảng** (không đổi giao diện)
- Tách các hàm tính toán thuần trong `app.js` (chỉ báo, chấm điểm, định giá, biến dẫn dắt, vĩ mô) sang `lib/model.js`, dùng chung cho trình duyệt và máy chủ. Trang phải cho kết quả giống hệt trước khi tách.
- Tạo D1, R2 và Worker `vietstride-monitor`; workflow GitHub triển khai cả Worker.

**Giai đoạn 1. Tối ưu lưu trữ** (Yêu cầu 1; chạy được ở gói miễn phí)
- Lưu theo ngày vào R2, mỗi mã một tệp, nạp lịch sử một lần rồi chỉ thêm phần mới mỗi ngày (không tải lại 5 năm mỗi lần):
  - giá và khối lượng 5 năm, giá gốc và giá điều chỉnh;
  - P/E, P/B theo ngày;
  - hàng hóa, tỷ giá, DXY, lợi suất trong độ sâu nguồn cho phép.
- Dữ liệu tuần, tháng tính từ dữ liệu ngày, không lấy từ nguồn khác.
- Lịch sử điều chỉnh: lưu sự kiện doanh nghiệp (cổ tức, phát hành) kèm hệ số điều chỉnh. Mỗi lần nguồn sửa số liệu cũ thì giữ bản trước, ghi thời điểm sửa.
- Thời điểm công bố thực tế: lấy ngày và giờ của công bố thông tin (BCTC từ 01/2024), cộng thời điểm hệ thống ghi nhận.
- Lợi ích phụ: bước tải hằng ngày nhanh hơn nhiều, trang tải nhẹ hơn.

**Tiến độ (03/12/2026): đã làm giai đoạn 0–1, có điều chỉnh so với kế hoạch**
- `model.js` chứa chỉ báo, thống kê, trọng số, cách định giá theo nhóm ngành và hàm gộp nến. Đã đối chiếu: bảng chấm điểm, bộ lọc tín hiệu và trang phân tích 5 mã cho kết quả giống hệt trước khi tách. Các hàm chấm điểm (`analyse`, `scoreStock`, `valuation`) vẫn ở `app.js` vì đang đọc trực tiếp trạng thái trang. Sẽ chuyển sang `model.js` ở giai đoạn 4, khi bộ tín hiệu chạy ngoài trình duyệt cần đến chúng.
- Chưa tạo D1, R2 và Worker. Việc này cần token Cloudflare có thêm quyền, và R2 phải được bật trong tài khoản. Kho giai đoạn 1 lưu ngay trong bản xuất bản của trang (`data/a/`, `archive.ps1`): mỗi lần chạy đọc lại kho cũ từ trang rồi cộng thêm phần mới. Cách này không tốn phí và không cần token mới. Cloudflare còn giữ mọi bản xuất bản cũ, nên luôn xem lại được kho tại một ngày bất kỳ. Khi làm giai đoạn 2 thì mới chuyển kho sang R2.

- Giai đoạn 3 (làm ngày 03/12/2026): `revisionsOf` và `consensusAt` trong `model.js`, dùng lịch sử khuyến nghị trong kho. Trang có thêm thẻ "Điều chỉnh dự phóng của CTCK" ở Tổng quan và mục cùng tên trong Phân tích mã. Đồng thuận chỉ tính khi có từ 3 CTCK trong 6 tháng, nên với mã có 1–2 CTCK, giá mục tiêu không còn được đưa vào định giá. Dự phóng EPS dùng phương án (a): chỉ giá mục tiêu và khuyến nghị. Hạn chế: nguồn chỉ giữ đủ lịch sử với báo cáo của VNDirect, nên số lần nâng, hạ sẽ đầy đủ dần nhờ kho.

- Giai đoạn 4 (làm ngày 04/12/2026), phần không cần AI: `signals.js` (tính toán thuần, chạy được cả trong trình duyệt lẫn Node) và `run-signals.js` (bước mới trong workflow, sau `archive.ps1`). Mỗi ngày dò toàn thị trường theo 9 nhóm tín hiệu, ghi vào sổ `data/a/sig/<tháng>.json` kèm thời điểm phát hiện, phiên bản quy tắc và mức đã phản ánh vào giá tại lúc phát hiện. Dòng đã ghi không bị sửa. Lần chạy đầu tính lại 22 phiên gần nhất theo đúng dữ liệu có tại từng phiên và đánh dấu `bf=1`, để không lẫn với phát hiện thời gian thực. Nhóm "Chính sách" để chờ AI (giai đoạn 5). Nhóm "Hợp đồng lớn" mới lọc theo tiêu đề công bố, chưa biết quy mô so với doanh thu. Khác kế hoạch: chưa có khối ngoại và lệnh mua chủ động trong kho nên dòng tiền dùng GTGD và vị trí đóng cửa; các hàm chấm điểm vẫn ở `app.js` vì bộ tín hiệu không cần đến. Trang có tab mới "Tín hiệu sớm" và mục tín hiệu 30 ngày trong Phân tích mã. Thử trên kho thật đến 03/12/2026: 30–100 tín hiệu mỗi ngày (nhiều hơn trong mùa báo cáo), chạy dưới 3 giây.

- Giai đoạn 6 (làm ngày 04/12/2026): `backtest.js` chạy lại bộ tín hiệu cho từng phiên từ 02/2022 (mỗi tín hiệu tính một lần, ở phiên đầu tiên phát hiện), vào lệnh ở giá mở cửa phiên kế tiếp, đo sau 1, 5, 20, 60 phiên so với chỉ số ngành tự tính và VN-Index, trừ phí 0,15% mỗi chiều và thuế bán 0,1%. `archive.ps1` lưu thêm VN-Index theo ngày (`a/ix.json`). `run-signals.js` chỉ chạy lại các phiên mới; đổi phiên bản quy tắc thì chạy lại từ đầu. Kết quả ở `a/bt/summary.json` và thẻ "Hiệu quả tín hiệu" trong tab Tín hiệu sớm, kèm khoảng tin cậy 95% khi đủ 100 mẫu. Khác kế hoạch: chỉ số ngành bình quân đều (kho không có số cổ phiếu lưu hành theo thời gian). Lần chạy đầu: 25.894 tín hiệu, 90.338 mẫu đo, chạy dưới 1 phút. Sau 20 phiên, tín hiệu tiêu cực đúng 56–63% (rủi ro mới 63%, khối lượng giảm mạnh 59%); tín hiệu tích cực về dòng tiền, khối lượng đúng 38–41%, tức đuổi theo giá tăng mạnh thường thua ngành. Hạn chế: chỉ có mã đang niêm yết, các mẫu chồng lấn thời gian.

**Giai đoạn 2. Giám sát chủ động** (Yêu cầu 2; cần Workers Paid)
- Trong phiên (9:00–11:30, 13:00–14:45): mỗi phút chụp toàn thị trường từ VPS, tính khối lượng và giá bất thường, dòng tiền theo ngành; lưu nến 5 phút.
- Ngoài giờ: 10–15 phút một lần quét công bố thông tin, BCTC, nghị quyết, khuyến nghị CTCK, tin vĩ mô. Chống trùng theo mã tin, phân tầng S/A/B/C/D, ưu tiên tầng S.
- Kích hoạt bước tải lớn của GitHub bằng API ngay khi hết phiên, thay cho lịch cron bị trễ.
- Thông báo: hiển thị trên trang; nếu bạn muốn nhận qua Telegram hoặc email thì thêm sau.

**Giai đoạn 3. Phân tích điều chỉnh dự phóng** (Yêu cầu 3)
- Nạp toàn bộ khuyến nghị từ 2019, lưu từng lần một CTCK đổi giá mục tiêu hoặc khuyến nghị.
- Xu hướng nâng/hạ trong 30/90 ngày, số CTCK nâng và hạ.
- Đồng thuận chỉ tính khi có ít nhất 3 CTCK trong 6 tháng; ít hơn thì ghi "chưa đủ dữ liệu".
- So kỳ vọng thị trường (giá mục tiêu đồng thuận) với giá hợp lý của hệ thống.
- Dự phóng doanh thu, EPS, lợi nhuận: theo phương án bạn chọn ở mục 6.

**Giai đoạn 4. Bộ tín hiệu sớm và đánh giá mức đã phản ánh vào giá** (Yêu cầu 4, 5)

| Tín hiệu | Cách phát hiện | Dữ liệu |
|---|---|---|
| Dòng tiền bất thường | Giá trị giao dịch, khối ngoại, lệnh mua chủ động so với trung bình 20 phiên (điểm z) | Giá, khối ngoại |
| Khối lượng bất thường | Khối lượng so với trung bình 20 và 60 phiên, kèm biên độ giá | Giá |
| Luân chuyển dòng tiền giữa các ngành | Tỷ trọng giá trị giao dịch và sức mạnh giá của từng ngành thay đổi theo tuần | Giá |
| Thay đổi dự phóng | Nâng/hạ giá mục tiêu, đổi khuyến nghị | Khuyến nghị CTCK |
| Thay đổi chính sách | Tin vĩ mô, NHNN, văn bản pháp luật, ghép với ngành chịu tác động | Tin vĩ mô, AI phân loại |
| Biến động giá nguyên vật liệu | Giá hàng hóa vượt ±1,5 độ lệch chuẩn, ghép với biến dẫn dắt ngành đang có | Hàng hóa |
| Cải thiện cung cầu ngành | Giá bán và sản lượng ngành cùng tăng, tồn kho giảm (khi có số liệu) | Cục Thống kê, BCTC |
| Hợp đồng lớn, backlog | Nghị quyết HĐQT, công bố giao dịch giá trị lớn so với doanh thu | Công bố thông tin, AI |
| Chất xúc tác tăng trưởng | Kết quả quý vượt xu hướng, phát hành, mở rộng công suất, ĐHCĐ | BCTC, công bố thông tin |
| Rủi ro mới phát sinh | Kiểm toán ngoại trừ, chậm nộp BCTC, nội bộ bán ra, cảnh báo/kiểm soát, đòn bẩy tăng | Công bố thông tin, BCTC |

Đánh giá đã phản ánh vào giá hay chưa (không mặc định tin tốt là giá tăng). Kết hợp các yếu tố:
- mức tăng/giảm vượt ngành và VN-Index từ 20 phiên trước khi công bố tới lúc đánh giá;
- khối lượng trước công bố (có rò rỉ thông tin không);
- vị trí định giá trong dải 5 năm;
- khoảng cách tới giá mục tiêu đồng thuận;
- số phiên kể từ khi công bố.

Kết quả xếp vào một trong bốn nhóm: chưa phản ánh, đang phản ánh, đã phản ánh, phản ứng ngược chiều.

**Giai đoạn 5. AI có điều kiện** (Yêu cầu 2)
- AI chỉ được gọi khi đã qua bộ lọc quy tắc, sự kiện thuộc tầng S/A, và thuộc diện cổ phiếu đang theo dõi hoặc vốn hóa đủ lớn.
- Haiku dùng để phân loại tin, model mạnh hơn dùng để phân tích sâu. Mỗi kết quả lưu kèm nguồn và trích dẫn.
- Có trần ngân sách tháng; ngoài giờ thì gom thành lô để giảm 50% chi phí.

**Giai đoạn 6. Kiểm định** (Yêu cầu 6)
- Sổ tín hiệu lưu: thời điểm phát hiện, thời điểm của dữ liệu đã dùng, phiên bản quy tắc, điểm số.
- Giá vào lệnh giả định là **giá mở cửa phiên kế tiếp** sau khi phát hiện, không dùng giá của chính phiên đó.
- Đo lợi nhuận sau 1, 5, 20, 60 phiên, so với VN-Index và chỉ số ngành (tự tính theo vốn hóa từ dữ liệu đã lưu).
- Trừ phí giao dịch 0,15% mỗi chiều (mức có thể chỉnh) và thuế bán 0,1%.
- Tỷ lệ cảnh báo sai: tỷ lệ tín hiệu có lợi nhuận vượt chuẩn âm sau khi trừ phí.
- Kiểm định lùi chỉ chạy với dữ liệu có thời điểm rõ ràng: giá, khối lượng, P/E, khuyến nghị CTCK (từ 2019), công bố thông tin (từ 01/2024). Tín hiệu từ tin báo chí chỉ đo từ ngày bắt đầu lưu.
- Điểm tín hiệu ghi là "điểm", không gọi là xác suất. Chỉ khi một loại tín hiệu có đủ mẫu (ví dụ từ 100 lần trở lên) mới hiệu chỉnh thành tỷ lệ thắng có khoảng tin cậy.
- Thêm trang "Hiệu quả tín hiệu" trên web.

**Thứ tự đề xuất:** 0 → 1 → 3 → 4 (phần không cần AI) → 6 → 2 → 5.
- Giai đoạn 1, 3, 4, 6 chạy được trên gói miễn phí và cho thấy ngay tín hiệu nào có hiệu quả.
- Giai đoạn 2 (giám sát từng phút) và 5 (AI) phát sinh chi phí, nên làm sau khi đã có số liệu kiểm định.

## 6. Cần bạn quyết định

1. **Nâng Cloudflare Workers Paid (5 USD/tháng)** cho giám sát trong phiên (giai đoạn 2). Nếu không nâng: giám sát 15 phút một lần, chỉ theo dõi danh sách theo dõi và nhóm mã lớn.
2. **Dự phóng doanh thu, EPS, lợi nhuận của CTCK** (chưa có nguồn miễn phí có cấu trúc):
   - (a) Chỉ dùng giá mục tiêu và khuyến nghị (miễn phí, có sẵn);
   - (b) Cho AI đọc PDF báo cáo phân tích công khai để trích dự phóng (tốn phí AI, cần duyệt nguồn PDF);
   - (c) Mua dữ liệu (FiinPro, Vietstock).
3. **AI:** dùng hay không, model nào cho phân tích sâu (Sonnet 5.5 hoặc Opus 5.5), và trần ngân sách tháng.
4. **Kênh thông báo:** chỉ trên web, hay thêm Telegram hoặc email.

### Đã chốt ngày 08/12/2026
1. **Workers:** chưa nâng. Việc chạy định kỳ tiếp tục dùng GitHub Actions (miễn phí vì kho mã công khai).
2. **Dự phóng CTCK:** phương án (b) kết hợp (a), chưa mua FiinPro hay Vietstock.
   - Nguồn đầu tiên: VNDirect công khai báo cáo phân tích qua API tin tức (`newsGroup:analytic_report`): 1.947 báo cáo công ty từ 03/2016, mỗi báo cáo có tệp PDF. Các CTCK khác chỉ thêm sau khi xem điều khoản sử dụng của từng trang (robots.txt của SSI, BSC, MBS, Rồng Việt, ACBS, VCBS, SHS cho phép thu thập chung, nhưng báo cáo thường ghi cấm sao chép, phân phối).
   - Chỉ lưu số liệu trích ra (doanh thu, LNST, EPS theo năm tài chính, giá mục tiêu, khuyến nghị, giả định chính) kèm đường dẫn và số trang của PDF gốc để kiểm chứng; không đăng lại tệp PDF.
   - Mỗi PDF xử lý một lần, khóa theo mã tin và mã băm nội dung. Lưu vào kho `data/a/fc/` (chưa có D1 vì token Cloudflare hiện tại không có quyền).
   - Khi chưa có AI: đọc chữ bằng `pdftotext` trên máy chạy GitHub, trích theo mẫu báo cáo của từng CTCK; báo cáo không khớp mẫu được xếp hàng "chờ AI". Khi chọn AI thì cho AI xử lý hàng chờ đó.
   - Earnings Revision Engine: so từng lần CTCK đổi dự phóng cho cùng mã và cùng năm tài chính, xu hướng nâng/hạ 30/90 ngày, đồng thuận dự phóng khi đủ CTCK; đưa vào bộ tín hiệu (nhóm "Thay đổi dự phóng") và kiểm định như các nhóm khác.
3. **AI:** quyết định sau.
4. **Thông báo:** qua email. Loại: cơ hội, rủi ro, dòng tiền bất thường, thay đổi dự phóng, tin tức và chính sách quan trọng (hai loại sau cần AI, trước đó chỉ lọc theo từ khóa và nguồn chính thức).
   - Mỗi cảnh báo có mã, thời điểm phát hiện, nguồn, lý do, độ tin cậy (tỷ lệ đúng lịch sử của nhóm tín hiệu khi đủ 100 mẫu, nếu chưa thì ghi "chưa đủ mẫu"), rủi ro, đường dẫn tới trang Phân tích mã.
   - Phân cấp: Khẩn (gửi ngay), Quan trọng (gộp theo đợt), Theo dõi (chỉ trong bản tổng hợp ngày). Chống trùng theo mã định danh tín hiệu; mỗi mã tối đa một email mỗi đợt; trần số email mỗi ngày.

### Tiến độ ngày 08/12/2026
- **Cảnh báo email:** xong phần mã (`alerts-run.js`, `functions/api/alert.js`, `.github/workflows/alerts.yml`), đã chạy thử không gửi trên máy cho các khung giờ trước phiên, trong phiên, sau phiên. Liên kết `#phan-tich/<MÃ>` mở thẳng mã trên trang. Chờ chủ trang tự đặt secret (README, mục "Cảnh báo qua email") thì mới gửi thật.
- **Báo cáo PDF:** xong nguồn VNDirect (`fc-run.js`, `fc-parse.js`). Thử trên 7 báo cáo thật: 5 báo cáo lấy đúng giá mục tiêu, khuyến nghị và dự phóng LNST/doanh thu từ câu văn; 2 ghi chép gặp nhà đầu tư vào hàng "chờ AI". Phát hiện: bảng số trong PDF bị tách lệch dòng nên không dùng; bảng chỉ đọc được khi có AI. Bộ tín hiệu lên quy tắc `s2` (thêm nâng/hạ dự phóng lợi nhuận và nhãn KQKD so với dự phóng vào nhóm "Thay đổi dự phóng").
- **Còn lại:** bộ đọc danh sách báo cáo cho SSI, BSC, MBS, Rồng Việt, ACBS, VCBS, SHS (mỗi trang một cấu trúc, cần xem điều khoản trước); đồng thuận dự phóng nhiều CTCK khi đủ nguồn; tin chính sách và đánh giá mức ảnh hưởng của tin (chờ quyết định AI).

### Tiến độ ngày 09/12/2026
- **Cảnh báo email:** chủ trang đã đặt secret ở GitHub và Cloudflare; chạy thật lúc 14:49, email đã tới hộp thư.
- **Thêm CTCK** (`fc-src.js`): khảo sát 7 trang. Dùng ACBS (PDF công khai), SHS (API và PDF công khai), BSC (chỉ trang tóm tắt công khai vì PDF phải đăng nhập). Bỏ SSI (ngừng đăng báo cáo trên website từ 09/11/2026), MBS (robots.txt chặn bot AI), Rồng Việt và VCBS (phải đăng nhập).
- **Điều khoản:** ACBS và SHS chỉ cho dùng cá nhân, phi thương mại. Chủ trang chọn ẩn dữ liệu sau đăng nhập: `data/a/fc`, `sig`, `bt` chỉ trả về cho tài khoản đã đăng nhập hoặc máy chạy có `ALERT_TOKEN`.
- **Bộ đọc `f3`:** đọc ô giá mục tiêu bỏ qua câu văn ("giá mục tiêu 1 năm lên…"), giá mục tiêu trong câu có chen năm, khoảng năm "2026F-2027F", "X và Y tỷ" chung đơn vị, "doanh thu và LNST 2027 lần lượt đạt X và Y", năm mở đầu câu ("Năm 2027, … LNST đạt X"), khuyến nghị "Tăng/Giảm tỷ trọng". Thử trên 8 mẫu VNDirect cũ (không đổi) và 8 mẫu ACBS, SHS, BSC (đúng sau khi sửa).
- **Còn lại:** đồng thuận dự phóng nhiều CTCK khi đủ dữ liệu; tin chính sách và đánh giá mức ảnh hưởng (chờ quyết định AI).
- **Sửa hiển thị:** bảng dự phóng CTCK tách mũi tên giá mục tiêu khỏi hướng chung và ghi căn cứ ("theo LNST 2026", "theo giá mục tiêu"); hướng chung xét dự phóng lợi nhuận, giá mục tiêu, khuyến nghị rồi mới tới doanh thu. Bảng tín hiệu sớm thêm giờ phát hiện (giờ VN), giá lúc phát hiện, mức giá đã chạy 20 phiên cạnh điểm.
- **Kiểm định nhãn Mua/Bán** (`scorebt.js`, chạy trong `run-signals.js`): chấm lại cuối mỗi tháng từ 08/2022 với dữ liệu tại thời điểm đó. Chạy thử trên kho ngày 03/12: 51 tháng; sau 6 tháng nhóm Mua + Tích lũy hơn nhóm Giảm tỷ trọng + Bán bình quân 6,4%/tháng chấm (t 2,08), IC 0,118 (t 2,4); định giá là nhóm tiêu chí có ích rõ nhất (IC 0,13, t 4,2), sức khỏe tài chính, tăng trưởng, ngành, dòng tiền chưa thấy tác dụng, vĩ mô ngược chiều; không hiệu quả với bất động sản; nhóm Mua vẫn kém VN-Index sau phí. Độ khớp bản tái dựng với điểm đang dùng: tương quan hạng 0,95, cùng nhãn 65%.
- **Chỉnh trọng số (10/12/2026):** chia hai giai đoạn 08/2022–06/2024 và 09/2024–10/2026. Chỉnh mọi nhóm theo IC của một giai đoạn rồi thử giai đoạn kia thì kém đi (sức khỏe tài chính t 2,6 ở giai đoạn đầu, −1,3 ở giai đoạn sau), nên chỉ đổi nhóm cùng chiều ở cả hai: định giá 20 → 25, vĩ mô 5 → 2, dòng tiền 5 → 3. IC và chênh lệch nhóm điểm từ 60 với nhóm dưới 45 tăng ở cả hai giai đoạn, kỳ hạn 3, 6, 12 tháng. Toàn giai đoạn, 6 tháng: IC 0,118 → 0,125; danh mục giả định nhãn Mua −4,3% → +2,7%; riêng chênh lệch nhãn Mua với nhãn Bán giảm nhẹ 6,4% → 6,0%. Phân tích mã ghi riêng kết quả của nhóm ngành; bất động sản có cảnh báo nhãn chưa hiệu quả.
