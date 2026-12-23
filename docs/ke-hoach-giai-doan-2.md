# Kế hoạch Giai đoạn 2 — Chất lượng và độ phủ nguồn dữ liệu

Bản 2, lập ngày 15/12/2026, sau khi Giai đoạn 1 được chấp thuận đóng (xem `docs/nghiem-thu-giai-doan-1.md`).

**Mục tiêu:** mọi chỉ tiêu trên trang đều có:

- nguồn rõ ràng;
- thời điểm công bố (nếu nguồn cung cấp) và thời điểm hệ thống tiếp nhận;
- độ trễ đo được;
- kết quả kiểm tra hợp lệ;
- đối chiếu nguồn thứ hai khi có thể;
- tiêu chí "còn mới" theo tần suất công bố thực tế của chính chỉ tiêu đó;
- lịch sử theo thời điểm thực sự khả dụng, phục vụ kiểm định không nhìn trước (Point-in-Time Backtesting).

## Quy tắc chung

| Quy tắc | Nội dung |
|---|---|
| Thứ tự | Làm 2A trước. Các phần 2B–2F chỉ triển khai sau khi 2A được nghiệm thu. Bên trong 2B–2F làm lần lượt, mỗi phần nghiệm thu riêng. |
| Chi phí | Chỉ dùng nguồn và dịch vụ miễn phí. Nguồn nào cần trả phí thì ghi vào danh sách đề xuất và chờ quyết định, không tự đăng ký. |
| Kho mã | Giữ công khai. Không đưa khóa, dữ liệu cá nhân vào kho mã hay tệp công khai. |
| Kiến trúc | Không thay đổi lớn khi chưa có đánh giá. 2A bổ sung module chạy trong workflow hiện có (GitHub Actions + Cloudflare Pages), dùng lại kho `data/a`, cổng `check-data.js` và `guard-deploy.js`. |
| Không tự tạo số | Nguồn không cung cấp thời điểm công bố thì để trống, không suy đoán. Không nội suy, không điền số thiếu. |
| Tách điểm | Điểm chất lượng dữ liệu độc lập với điểm nghiên cứu cổ phiếu. Bộ chấm điểm (`model.js`, `signals.js`) không đọc điểm chất lượng. |
| Dự phóng PDF | Dự phóng chưa xác minh không được đưa vào bộ chấm điểm (giữ quy tắc từ Giai đoạn 1). |
| Phạm vi | Không mở rộng sang Giai đoạn 3, 4, 5. |
| Bằng chứng | Không đánh dấu PASS nếu chưa có bằng chứng kiểm thử (số run, dòng log, tệp dữ liệu). |

## 2A. Data Quality Engine — Nền tảng quản lý chất lượng dữ liệu

Đang triển khai. Mỗi thành phần ghi rõ phần dùng lại từ Giai đoạn 1 và phần làm mới.

| Thành phần | Dùng lại | Làm mới trong 2A |
|---|---|---|
| **Source Registry** | Danh sách nguồn đang có trong `fetch-data.ps1` và `archive.ps1` | `sources.json`: mỗi chuỗi có mã, tên, nhóm, nguồn chính, nguồn đối chiếu, tần suất, quy tắc lịch công bố, đơn vị, ngưỡng hợp lệ, nguồn có cung cấp thời điểm công bố hay không, miễn phí hay trả phí |
| **Data Provenance** | `macro.src`, `fsrc` (nguồn thay thế), `sstale` và `stale` (đang dùng số cũ), `seen` trong `a/p`, giờ công bố trong `a/disc` | Mỗi chuỗi có nguồn thực tế đã dùng, kỳ dữ liệu, thời điểm tiếp nhận lần đầu, thời điểm công bố (chỉ khi nguồn có: bài đăng NSO, `lastupdated` của World Bank). Sửa lỗi ngày bị đổi sang định dạng Mỹ (MM/dd/yyyy) khi đọc lại JSON. |
| **Freshness Engine** | Dấu "số cũ từ ngày …" của Giai đoạn 1; cổng cuối ngày cho giá | Đánh giá theo tần suất công bố: ngày giao dịch, tuần, tháng (lịch NSO), quý, năm, kỳ WEO. Trạng thái: còn mới / sắp đến hạn / quá hạn / thiếu / chưa xác định kỳ. Mỗi chuỗi lưu thời điểm sẽ thành "quá hạn" để trang tự tính theo giờ hiện tại. |
| **Latency Monitor** | `seen` trong `a/p` (giá), giờ công bố trong `a/disc` | Độ trễ dữ liệu (tiếp nhận − cuối kỳ) và độ trễ tiếp nhận (tiếp nhận − công bố) cho từng chuỗi: trung vị, p95. Đo cho giá cuối ngày, công bố thông tin, vĩ mô. |
| **Data Validation** | Kiểm tra giá trong `check-data.js` | Quy tắc cho từng chuỗi: khoảng hợp lệ, bước nhảy tối đa, ngày tăng dần, không trùng, không có ngày tương lai |
| **Cross-source Validation** | Nguồn thay thế khi FRED lỗi (NY Fed, Yahoo) | Đối chiếu có ngưỡng: Brent, vàng, USD/VND (VNDirect và Yahoo); lãi suất Fed (FRED và NY Fed); lợi suất 10 năm (FRED và Yahoo); tăng trưởng GDP (World Bank và IMF). Nếu hai số thực ra đến từ cùng một nguồn thì ghi "một nguồn", không tính là đã đối chiếu. |
| **Revision History** | `a/rev/<năm>.json` (giá, chỉ số, `mk`) | Lưu các lần nguồn sửa số vĩ mô (tháng, quý, năm, dự báo IMF), cùng định dạng |
| **Circuit Breaker** | Bộ ngắt theo máy chủ trong `fetch-data.ps1` (3 lần hỏng thì dừng 24 giờ) | Tách thành `cb.ps1`. Lùi dần theo loại lỗi: mạng hoặc 5xx dừng 1→3→6→24 giờ; 401/403 dừng 24 giờ; 404 báo lỗi cấu hình, không dừng. Trong thời gian dừng vẫn thăm dò 1 yêu cầu mỗi lần chạy, thành công thì mở lại ngay. Có kiểm thử tự động. |
| **Data Quality Score** | — | Điểm 0–100 cho từng chuỗi (độ mới, hợp lệ, đối chiếu, nguồn gốc, độ tin cậy nguồn), từng nhóm và từng máy chủ nguồn (tỷ lệ chạy thành công 30 lần gần nhất). Lưu ở `a/dq/report.json`, độc lập với điểm cổ phiếu. |
| **Point-in-Time Storage** | `a/p` (có `seen`), `a/q`, `a/fspub`, `a/disc`, `a/mk` | Thêm `seen` (lần đầu hệ thống thấy) cho từng ngày của `a/mk`. Thêm `a/pit/macro.json`: mỗi kỳ của mỗi chuỗi vĩ mô lưu mọi phiên bản `[giá trị, thời điểm thấy]`, để kiểm định biết lúc đó hệ thống thực sự có số nào. Chống lùi: bước chống ghi đè chặn nếu số điểm lưu trữ giảm. |

**Tiêu chí nghiệm thu 2A:**

- Toàn bộ 52 ca kiểm thử của Giai đoạn 1 vẫn đạt: 34 ca Node và 18 ca ghép giá.
- Có kiểm thử tự động cho từng thành phần: Registry, Provenance, Freshness, Latency, Validation, Cross-source, Revision, Breaker, Score, PIT.
- Chạy thật trên GitHub Actions: `a/dq/report.json` có đủ mọi chuỗi trong Registry; `a/pit/macro.json` được ghi và được giữ nguyên qua lần chạy chỉ đổi giao diện và lần chạy PDF tồn đọng.
- Không thay đổi điểm cổ phiếu (bộ chấm điểm không đọc dữ liệu chất lượng) và không làm chậm đáng kể lần cập nhật hằng ngày.
- Chi phí phát sinh: 0 đồng.

## 2B. Macro Intelligence — Dữ liệu kinh tế vĩ mô

| # | Hạng mục | Nguồn chính / đối chiếu (miễn phí) | Tiêu chí đạt |
|---|---|---|---|
| 2B.1 | NHNN: lãi suất điều hành (tái cấp vốn, tái chiết khấu, trần huy động ngắn hạn) | sbv.gov.vn (văn bản điều hành) / thông cáo báo chí NHNN | Có số và ngày hiệu lực của mọi lần điều chỉnh từ 2020; cập nhật ≤ 1 ngày sau thông cáo |
| 2B.2 | NHNN: nghiệp vụ thị trường mở (OMO): khối lượng, lãi suất, kỳ hạn, số trúng thầu | sbv.gov.vn (kết quả đấu thầu OMO hằng ngày) / tin thị trường tiền tệ | Có kết quả mỗi phiên OMO; tính bơm/hút ròng theo ngày, tuần |
| 2B.3 | NHNN: tín phiếu phát hành và đáo hạn | sbv.gov.vn / tổng hợp từ 2B.2 | Lịch đáo hạn tính từ kỳ hạn phát hành; khớp số dư tín phiếu công bố |
| 2B.4 | Lãi suất liên ngân hàng, tỷ giá trung tâm | sbv.gov.vn / HNX, ngân hàng thương mại lớn | ≥ 95% ngày làm việc có số đúng hạn trong 20 ngày |
| 2B.5 | Lãi suất huy động (kỳ hạn 1, 6, 12 tháng) | Biểu lãi suất công khai của nhóm ngân hàng lớn (Vietcombank, BIDV, VietinBank, Agribank) và nhóm tư nhân / tổng hợp từ báo chí | Cập nhật hằng tuần; ghi ngày hiệu lực của biểu |
| 2B.6 | Tín dụng, cung tiền | sbv.gov.vn | Gắn kỳ tháng và ngày công bố; không đánh dấu cũ khi chưa quá hạn |
| 2B.7 | Vĩ mô Việt Nam: CPI, lạm phát cơ bản, IIP, PMI, bán lẻ, xuất nhập khẩu, FDI, giải ngân đầu tư công, GDP | NSO (gso.gov.vn) / Bộ Tài chính, S&P Global (PMI) | Mỗi kỳ có số ≤ 2 ngày sau lịch NSO; lịch sử ≥ 5 năm |
| 2B.8 | IMF (WEO) | IMF DataMapper / World Bank | Lưu theo kỳ WEO, giữ mọi vintage trong PIT; gọi ≤ 1 lần mỗi tuần |
| 2B.9 | FRED (lãi suất Fed, lợi suất 2 và 10 năm, chỉ số USD) | FRED / NY Fed, Treasury, Yahoo | 4/4 chuỗi có số trong 10 lần chạy liên tiếp; lệch đối chiếu ≤ 2 điểm cơ bản |
| 2B.10 | Quyết định lãi suất FOMC trực tiếp | federalreserve.gov (thông cáo, lịch họp) / FRED DFEDTARU, DFEDTARL | Có biên lãi suất mới ≤ 30 phút sau giờ công bố |
| 2B.11 | Lịch công bố dữ liệu kinh tế Mỹ | Lịch BLS, BEA, Fed | Lịch 12 tháng tới; khớp ngày công bố thực tế |

## 2C. Event Intelligence — Công bố thông tin và kỳ vọng thị trường

| # | Hạng mục | Nguồn | Tiêu chí đạt |
|---|---|---|---|
| 2C.1 | Công bố thông tin quan trọng của HOSE, HNX và doanh nghiệp (BCTC, nghị quyết ĐHCĐ/HĐQT, giao dịch nội bộ, quyền, phát hành, thay đổi nhân sự chủ chốt) | hsx.vn, hnx.vn, trang IR doanh nghiệp / `a/disc` hiện có (VNDirect) | **Độ trễ mục tiêu 1–5 phút** khi nguồn cho phép (đọc định kỳ trong giờ giao dịch bằng Worker hiện có). Nguồn không cho phép thì ghi rõ độ trễ thực tế đo được. Khử trùng lặp giữa các nguồn. Lưu cả giờ sở đăng và giờ tiếp nhận. |
| 2C.2 | Phân loại mức quan trọng | Quy tắc theo loại tin và quy mô so với vốn hóa | ≥ 95% tin trong bộ mẫu kiểm tra tay được phân loại đúng |
| 2C.3 | Dữ liệu kỳ vọng thị trường | Đồng thuận công khai miễn phí (lịch kinh tế công khai, khảo sát công bố của các tổ chức). Nguồn trả phí chỉ đề xuất, không tự dùng. | Mỗi chỉ tiêu có: **số dự báo (kỳ vọng), số thực tế, số kỳ trước, số kỳ trước sau điều chỉnh**, nguồn của từng số |
| 2C.4 | Economic Surprise | Tính từ 2C.3: (thực tế − kỳ vọng) / độ lệch chuẩn lịch sử của sai số, gộp có trọng số theo nhóm chỉ tiêu; tính riêng Mỹ và Việt Nam | Có chỉ số theo ngày, kèm phương pháp; tính lại được từ dữ liệu PIT |
| 2C.5 | Lịch sự kiện doanh nghiệp | `a/ev` hiện có / sở | Khớp ngày giao dịch không hưởng quyền với sở |

## 2D. Market Intelligence — Dữ liệu giao dịch và dòng tiền

Kế hoạch chi tiết: [ke-hoach-2d.md](ke-hoach-2d.md).

| # | Hạng mục | Nguồn | Tiêu chí đạt |
|---|---|---|---|
| 2D.1 | Thanh khoản khớp lệnh và thỏa thuận theo mã, theo sàn | Dữ liệu sở / VNDirect (đã có `v`, `pv`, `val` trong `a/p`) | Lệch tổng sàn ≤ 0,5% so với số sở công bố; có thỏa thuận cho ≥ 95% phiên |
| 2D.2 | Giao dịch khối ngoại, tự doanh | Sở / VNDirect | Có số theo phiên, đối chiếu tổng sàn |
| 2D.3 | Đóng góp điểm VN-Index | Tính từ giá, khối lượng lưu hành, free-float, trần tỷ trọng theo quy tắc HOSE. Công thức: đóng góp_i = (P_i − P_i,trước) × KLLH_i × f_i × c_i / hệ số chia | Tổng đóng góp khớp thay đổi VN-Index trong ±0,3 điểm ở ≥ 95% phiên; ghi rõ phương pháp trên trang |

## 2E. Leading Indicators — Dữ liệu dẫn dắt ngành và chính sách

| # | Hạng mục | Nội dung | Tiêu chí đạt |
|---|---|---|---|
| 2E.1 | Nghiên cứu chỉ báo dẫn dắt | **5–8 chỉ báo cho từng ngành trọng điểm**: ngân hàng, bất động sản, thép và vật liệu, chứng khoán, bán lẻ, dầu khí, thủy sản và dệt may (xuất khẩu), điện, xây dựng và đầu tư công. Mỗi chỉ báo có: lý do kinh tế, độ trễ dẫn dắt ước lượng từ dữ liệu lịch sử, nguồn miễn phí, tần suất. | Tài liệu nghiên cứu cho từng ngành; chỉ đưa vào hệ thống chỉ báo có nguồn ổn định và kiểm định PIT không nhìn trước |
| 2E.2 | Thu thập chỉ báo đã chọn | Hiệp hội ngành (VSA, VASEP, VITAS), giá hàng hóa (đã có `mk`), NSO, Bộ Công Thương | Mỗi ngành ≥ 5 chỉ báo cập nhật đúng hạn |
| 2E.3 | Theo dõi chính sách theo vòng đời | Các trạng thái: **đề xuất → dự thảo (lấy ý kiến) → thông qua → ban hành → có hiệu lực → triển khai**. Nguồn: Cổng thông tin Chính phủ, cổng dự thảo, Quốc hội, Công báo, cơ sở dữ liệu văn bản pháp luật. Mỗi văn bản gắn ngành và mã chịu tác động. | Mỗi văn bản có ngày của từng trạng thái (để trống nếu chưa có); không bỏ sót văn bản lớn trong bộ mẫu kiểm tra |
| 2E.4 | Đầu tư công: giải ngân | Bộ Tài chính, NSO | Theo tháng, đúng hạn |
| 2E.5 | Đấu thầu và hợp đồng | Hệ thống mạng đấu thầu quốc gia, công bố thông tin doanh nghiệp. **Đánh giá theo tỷ lệ**: giá trị hợp đồng / doanh thu năm gần nhất, / vốn hóa, / backlog hiện có (khi doanh nghiệp công bố). Không chỉ dùng ngưỡng 500 tỷ đồng. | Mỗi hợp đồng trúng thầu gắn mã có đủ ba tỷ lệ (hoặc ghi rõ thiếu số nào); mức quan trọng xếp theo tỷ lệ |

## 2F. Validation — Kiểm thử tích hợp và nghiệm thu

| # | Hạng mục | Tiêu chí đạt |
|---|---|---|
| 2F.1 | Kiểm thử hồi quy | Toàn bộ kiểm thử Giai đoạn 1 và 2A–2E đạt trên GitHub Actions |
| 2F.2 | Chạy thật 10 ngày giao dịch liên tiếp | Không chỉ tiêu nào bị đánh dấu "quá hạn" trái với quy tắc tần suất; ≥ 95% chuỗi có số đúng hạn |
| 2F.3 | Nguồn gốc dữ liệu | 100% chuỗi có nguồn, thời điểm tiếp nhận, độ trễ; có thời điểm công bố khi nguồn cung cấp |
| 2F.4 | Đối chiếu nhiều nguồn | Chỉ tiêu ở 2B.4, 2B.9, 2D.1, 2D.3 có nguồn thứ hai và lệch trong ngưỡng |
| 2F.5 | Point-in-Time Backtesting | Chạy lại một kiểm định mẫu chỉ dùng dữ liệu khả dụng tại từng thời điểm (theo `seen`, PIT); kết quả khác bản dùng số đã sửa được ghi nhận và giải thích |
| 2F.6 | Breaker | Mở lại đúng hạn cho cả ba loại lỗi, kiểm thử tự động |
| 2F.7 | Không làm hỏng Giai đoạn 1 | Cổng cuối ngày, chống ghi đè, khôi phục vẫn đạt trên lần chạy thật |
| 2F.8 | Báo cáo nghiệm thu | Gồm thay đổi mã nguồn, dữ liệu thực tế, kết quả kiểm thử, chi phí, vấn đề tồn đọng, mức ảnh hưởng tới chức năng hiện có |

## Tiêu chí độ mới theo tần suất công bố (dùng trong Freshness Engine)

Một chỉ tiêu chỉ bị coi là **quá hạn** khi đã qua hạn công bố kỳ kế tiếp (cộng thời gian cho phép) mà hệ thống vẫn chưa có số. Số tháng hoặc quý không đổi trong kỳ thì vẫn là **còn mới**.

| Nhóm | Tần suất | Hạn kỳ kế tiếp | Quá hạn khi |
|---|---|---|---|
| Giá, chỉ số, thanh khoản | phiên | cuối phiên | cổng cuối ngày của Giai đoạn 1 |
| Hàng hóa, tỷ giá, lợi suất, chỉ số USD | ngày làm việc | ngày làm việc kế tiếp | dữ liệu cũ hơn 3 ngày làm việc |
| Lãi suất liên ngân hàng, tỷ giá trung tâm | ngày làm việc | ngày làm việc kế tiếp | cũ hơn 2 ngày làm việc |
| Chuỗi tuần (FRED theo tuần) | tuần | tuần kế tiếp | cũ hơn 10 ngày |
| NSO (báo cáo kinh tế - xã hội, IIP) | tháng | ngày 6 tháng sau | quá ngày 6 + 3 ngày mà chưa có kỳ mới |
| Tín dụng NHNN | tháng (không đều) | + 45 ngày | quá 60 ngày sau cuối kỳ |
| World Bank | năm | cập nhật năm | thiếu năm (hiện tại − 2) |
| IMF WEO | tháng 4 và tháng 10 | kỳ WEO | quá kỳ WEO kế tiếp + 14 ngày mà chưa lấy được |
| FOMC | theo lịch họp | giờ công bố | quá 1 giờ sau giờ công bố (2B.10) |
