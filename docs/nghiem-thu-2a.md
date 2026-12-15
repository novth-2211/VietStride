# Nghiệm thu Giai đoạn 2A — Data Quality Engine

Ngày 15/12/2026. Kế hoạch: `docs/ke-hoach-giai-doan-2.md`, mục 2A.

**Commit:**

- `74ae2c2`: bộ máy chất lượng dữ liệu.
- `89ffa75`: sửa lỗi do chính 2A phát hiện trên dữ liệu thật.

**Kết luận:** 10/10 thành phần **PASS**. Mỗi thành phần có kiểm thử tự động và có bằng chứng từ lần chạy thật trên GitHub Actions. Một số thành phần còn hạn chế về độ phủ dữ liệu, do nguồn bị chặn hoặc do mới chạy lần đầu; các hạn chế này ghi ở mục 5.

Chưa triển khai phần nào của 2B–2F.

## 1. Thay đổi mã nguồn

| Tệp | Nội dung | Dùng lại từ Giai đoạn 1 |
|---|---|---|
| `sources.json` (mới) | **Source Registry:** 51 chuỗi, 7 nhóm, 10 máy chủ nguồn (đều miễn phí), 6 cặp đối chiếu. Mỗi chuỗi có nguồn, máy chủ, nguồn đối chiếu, quy tắc độ mới theo tần suất công bố, ngưỡng hợp lệ, cờ "nguồn có giờ công bố". | Danh sách nguồn trong `fetch-data.ps1`, `archive.ps1` |
| `dq.js` (mới) | Provenance, Freshness, Latency, Validation, Cross-source, Revision History cho vĩ mô, Data Quality Score, Point-in-Time cho vĩ mô. Ghi `a/dq/report.json`, `a/dq/state.json`, `a/pit/macro.json` và thêm vào `a/rev/<năm>.json`. | Kho `data/a` và cơ chế chép lại kho của `archive.ps1`; sổ sửa số `a/rev`; lịch nghỉ HOSE (`market-brief.js`) |
| `cb.ps1` (mới) | **Circuit Breaker** tách khỏi `fetch-data.ps1`. Lùi dần theo loại lỗi: lỗi mạng dừng 1→3→6→24 giờ; 401/403 dừng 24 giờ; 404 báo lỗi cấu hình. Khi đang dừng, mỗi lần chạy vẫn thăm dò 1 yêu cầu. Kèm hàm chuẩn hóa ngày. | Bộ ngắt theo máy chủ của Giai đoạn 1 |
| `fetch-data.ps1` | Dùng `cb.ps1`. Thêm thời điểm công bố NSO (`date_gmt` của bài đăng) và ngày cập nhật của World Bank (`lastupdated`). Sửa lỗi ngày bị ghi theo định dạng Mỹ. Bỏ nến Yahoo chưa chốt phiên. | — |
| `archive.ps1` | `a/mk.json` thêm `seen` (lần đầu hệ thống thấy từng ngày). Thêm `a/xc.json`: Yahoo BZ=F, GC=F, VND=X, chỉ dùng để đối chiếu, tách riêng để không lọt vào tín hiệu. | `a/mk`, sổ `a/rev` |
| `guard-deploy.js` | Chặn xuất bản nếu kho theo thời điểm vĩ mô (`manifest.pit.points`) giảm hoặc mất | Bước chống ghi đè của Giai đoạn 1 |
| `app.js` | Thêm một câu "Chất lượng dữ liệu …/100, quá hạn …, lệch giữa hai nguồn …" vào ghi chú vĩ mô. Chỉ hiển thị, không dùng trong chấm điểm. | — |
| `.github/workflows/pages.yml` | Bước "Đánh giá chất lượng dữ liệu" chạy trước cổng `check-data.js`; lần chạy chỉ đổi giao diện giữ nguyên. Thêm bước kiểm thử bộ ngắt. | — |
| `tests.yml`, `fc-backlog.yml` | Kiểm tra cú pháp và chạy kiểm thử mới | — |
| `tests/dq.test.js` (mới) | 13 ca kiểm thử | — |
| `tests/cb.tests.ps1` (mới) | 22 ca kiểm thử | — |

Không thay đổi kiến trúc:

- vẫn là GitHub Actions + Cloudflare Pages;
- dữ liệu mới nằm trong kho `data/a` sẵn có và được `archive.ps1` tự chép lại vì có trong `manifest.files`;
- không thêm dịch vụ hay cơ sở dữ liệu.

## 2. Kết quả kiểm thử

| Bộ | Kết quả | Run |
|---|---|---|
| Hồi quy Giai đoạn 1: 34 ca Node (cổng cuối ngày, chống ghi đè, nhãn PDF) và 18 ca ghép giá = **52 ca** | **52/52 đạt** | 49449686768 (nhánh), 49449802196, 49450945027, 49451089812, 49451927091, 49452936753 |
| 2A, Node: 13 ca. Registry; kỳ dữ liệu; Provenance; Freshness (2 ca); Validation; Cross-source; PIT và Revision; Latency; Score; Score độc lập với điểm cổ phiếu; chạy thật trên thư mục giả lập (ghi kho, chạy lại, chế độ chỉ đổi giao diện, kho hỏng thì dừng); chống lùi kho khi xuất bản | **13/13 đạt** | như trên |
| 2A, PowerShell: bộ ngắt nguồn và chuẩn hóa ngày, 22 ca | **22/22 đạt** | như trên |

## 3. Nghiệm thu từng thành phần (dữ liệu thật)

| Thành phần | Kết quả | Bằng chứng |
|---|---|---|
| Source Registry | **PASS** | `a/dq/report.json` có đủ 51/51 chuỗi trong Registry (run 49449802196). 10/10 máy chủ miễn phí. |
| Data Provenance | **PASS** | Mỗi chuỗi có các trường `src` (nguồn thực dùng), `per`/`last`, `okAt`, `firstSeen`, `pubAt`, `usingOld`. Ví dụ: lãi suất Fed ghi nguồn thực là NY Fed (FRED đang lỗi); CPI kỳ 2026-11 có `pubAt` 2026-12-03T02:00:33Z do NSO cung cấp. FRED, IMF và VNDirect không có giờ công bố nên `pubAt` để trống, không tự tạo. Lỗi định dạng ngày Mỹ đã sửa: trước sửa "12/15/2026 07:41:30", nay "2026-12-15T07:41:30Z". |
| Freshness Engine | **PASS** | Run 49449802196: 51 chuỗi gồm 39 còn mới, 10 thiếu (nguồn bị chặn), 2 quá hạn. CPI, IIP và các chỉ tiêu tháng khác của NSO kỳ 2026-11 là "còn mới", kỳ 12 dự kiến công bố ngày 06/01/2027. Không chỉ tiêu tháng hay quý nào bị đánh dấu cũ chỉ vì không đổi hằng ngày. 2 chuỗi quá hạn là IIP điện và IIP khai khoáng: bộ đọc không lấy được số kỳ 11 nên số mới nhất là kỳ 10, đúng là đã quá hạn. |
| Latency Monitor | **PASS** (cơ chế); số đo vĩ mô đang tích lũy | Giá cuối ngày: trung vị 1,9 giờ, p95 2,6 giờ sau 15:00 (7 phiên). Công bố thông tin: trung vị 1.067 phút (khoảng 18 giờ), p95 8.665 phút (1.279 tin), vì kho đọc công bố mỗi ngày một lần. Đây là mốc xuất phát cho mục tiêu 1–5 phút của 2C. Hàng hóa: 2 điểm. Vĩ mô: chưa có số đo, phải chờ kỳ công bố mới đầu tiên sau lần nạp (CPI tháng 12, khoảng 06/01/2027). |
| Data Validation | **PASS** | Phát hiện 3 lỗi thật: **CPI báo cáo quý IV/2025 đọc ra 70,37%** (bộ đọc NSO đọc sai); **thép HRC ngày 22/09/2026 = 6,7** trong khi các tuần quanh đó khoảng 480 (số sai từ nguồn VNDirect); **IIP điện, khai khoáng kỳ 11 không đọc được số**. Có thêm cảnh báo bước nhảy trên CPI và HRC. |
| Cross-source Validation | **PASS** (độ phủ hạn chế) | Brent: lệch trung vị 0% (ngưỡng 3%). Vàng: 0,7% (ngưỡng 3%). USD/VND: 0,25% (ngưỡng 2%). Cả ba đều khớp. Lãi suất Fed và lợi suất 10 năm ghi "một nguồn", vì FRED đang lỗi và số đang dùng chính là nguồn đối chiếu, nên không tính là đã đối chiếu. GDP (World Bank và IMF) ghi "thiếu" vì IMF đang chặn (403). |
| Revision History | **PASS** | Run 49451927091 ghi 1 lần sửa: chỉ số USD ngày 15/12 từ 105,9 thành 106 vào `a/pit` và `a/rev/2026.json`. Kiểm tra cho thấy đây là nến Yahoo chưa chốt phiên lọt vào chuỗi vĩ mô khi FRED lỗi. Đã sửa ở commit `89ffa75`; run 49452936753 không còn ghi sửa số. Kho vẫn giữ nguyên bản ghi cũ, vì đó đúng là số hệ thống đã thấy lúc đó. |
| Circuit Breaker | **PASS** | 22 ca kiểm thử. Trên lần chạy thật: phân loại đúng IMF và sbv.gov.vn là "bị chặn (401/403)", dừng 24 giờ; FRED và dttktt.sbv.gov.vn là "lỗi mạng", dừng 6 giờ ở lần hỏng thứ 4. Trong thời gian dừng có gửi 1 yêu cầu thăm dò (IMF trả 403). Thời điểm ghi theo ISO. |
| Data Quality Score | **PASS** | Điểm chung 71/100 trên 51 chuỗi. Theo nhóm: giá và công bố thông tin 92; hàng hóa và tỷ giá 92; Mỹ 62; IMF 0; World Bank 92; NSO 84; NHNN 0. Theo máy chủ: VNDirect, NY Fed, Yahoo, World Bank, NSO 100%; FRED, IMF, NHNN 0% (2 lần chạy). Kiểm thử xác nhận `model.js`, `signals.js`, `run-signals.js`, `backtest.js`, `scorebt.js` không đọc dữ liệu chất lượng. |
| Point-in-Time Storage | **PASS** | Lần đầu ghi 21 chuỗi, 622 kỳ (run 49449802196). Giữ nguyên 622 điểm qua lần chạy chỉ đổi giao diện (49450945027) và lần chạy PDF tồn đọng (49451089812). Ghi tiếp lên 623 rồi 624 điểm (49451927091, 49452936753). `a/mk` có thêm `seen`. Bước chống ghi đè có kiểm tra kho không giảm. |

## 4. Chi phí và tài nguyên

- **Chi phí: 0 đồng.** Không dùng dịch vụ trả phí. GitHub Actions miễn phí cho kho công khai; Cloudflare Pages dùng gói miễn phí; mọi nguồn dữ liệu đều miễn phí.
- **Thời gian chạy thêm:** bước chất lượng dữ liệu dưới 1 giây; các bước kiểm thử khoảng 4 giây. Lần cập nhật đầy đủ mất 6–7 phút, như trước.
- **Yêu cầu mạng thêm:** 3 yêu cầu Yahoo mỗi lần cập nhật kho (chuỗi đối chiếu). Khi nguồn đang tạm dừng, mỗi lần chạy chỉ gửi 1 yêu cầu thăm dò.
- **Dung lượng kho thêm:** khoảng 70 KB (`pit/macro.json` 32 KB, `dq/report.json` 36 KB, `dq/state.json` 2 KB).

## 5. Vấn đề tồn đọng

| # | Vấn đề | Mức độ | Hướng xử lý |
|---|---|---|---|
| 1 | IMF (403), NHNN (403 và hết giờ chờ), FRED (curl 92) vẫn hỏng: 10 chuỗi chưa có số; đối chiếu lãi suất Fed, lợi suất 10 năm, GDP chưa thực hiện được | Trung bình | 2B.1–2B.9 |
| 2 | CPI quý IV/2025 đọc sai (70,37%); IIP điện và khai khoáng kỳ 11 không đọc được | Trung bình | 2B.7 (sửa bộ đọc NSO). 2A chỉ phát hiện. Số sai nằm trong lịch sử; trang hiện dùng kỳ mới nhất (3,14%) nên không hiển thị số sai. |
| 3 | HRC 22/09/2026 = 6,7 (số sai từ nguồn) vẫn nằm trong chuỗi mà tín hiệu đọc. 2A chỉ đánh dấu, chưa loại số sai khỏi dữ liệu dùng để chấm điểm, vì việc đó thay đổi đầu vào chấm điểm. | Trung bình | Đề xuất 2B: số không qua kiểm tra hợp lệ thì cách ly khỏi bộ chấm điểm. Cần anh/chị duyệt vì ảnh hưởng tới điểm. |
| 4 | Bộ ngắt tính số lần hỏng theo lần chạy. Hai lần chạy cách nhau 15 phút đã đẩy FRED và NHNN từ dừng 6 giờ lên 24 giờ. Thăm dò vẫn chạy mỗi lần nên mở lại ngay khi nguồn hồi phục, nhưng mức dừng tăng nhanh hơn dự kiến khi bấm chạy tay liên tiếp. | Thấp | 2B: chỉ tăng mức dừng khi lần hỏng trước đã quá hạn dừng |
| 5 | Độ trễ vĩ mô chưa có số đo; độ trễ hàng hóa mới có 2 điểm | Thấp | Tự tích lũy, đánh giá ở 2F |
| 6 | Độ trễ công bố thông tin trung vị khoảng 18 giờ, xa mục tiêu 1–5 phút | Theo kế hoạch | 2C.1 |
| 7 | Câu "Chất lượng dữ liệu" trên trang chưa được xem trực tiếp, vì trình duyệt kiểm tra đã hết phiên đăng nhập. Đã chạy đúng đoạn mã hiển thị trên dữ liệu thật và ra: "Chất lượng dữ liệu: 71/100 trên 51 chuỗi (…; quá hạn: IIP sản xuất và phân phối điện, IIP khai khoáng; chưa có số: 10 chuỗi)." | Thấp | Anh/chị đăng nhập để xem, hoặc kiểm ở 2F |

## 6. Mức ảnh hưởng tới chức năng hiện có

| Chức năng | Ảnh hưởng |
|---|---|
| Chấm điểm cổ phiếu, tín hiệu sớm, kiểm định | **Không đổi.** Không đọc dữ liệu chất lượng (có kiểm thử). Chuỗi đối chiếu nằm ở `a/xc.json`, tách khỏi `a/mk.json`, để tín hiệu không đọc thêm chuỗi mới. `a/mk.json` chỉ thêm trường `seen`; `signals.js` chỉ đọc `s`. |
| Cổng cuối ngày, chống ghi đè, khôi phục (Giai đoạn 1) | **Giữ nguyên**, 52/52 ca hồi quy đạt. Thêm một điều kiện chặn: kho theo thời điểm không được giảm. |
| Cập nhật hằng ngày | Bước chất lượng dữ liệu không chặn xuất bản khi gặp lỗi thường (chỉ cảnh báo). Chỉ dừng khi kho theo thời điểm đã có mà không đọc được hoặc bị giảm, để không ghi đè mất lịch sử. |
| Hiển thị vĩ mô | Thêm một câu trong ghi chú. Ngày các bài NSO hiển thị đúng dạng (trước đây bị đổi sang định dạng Mỹ). |
| Chạy PDF tồn đọng | Không chạy bước chất lượng dữ liệu; kho được chép lại nguyên vẹn (run 49451089812). |

## 7. Đề nghị

1. **Nghiệm thu 2A.**
2. **Chọn phần làm tiếp:** đề xuất bắt đầu 2B (sửa nguồn NHNN, IMF, FRED và bộ đọc NSO), vì đây là phần kéo điểm chất lượng xuống nhiều nhất.
3. **Quyết định vấn đề 3:** có cách ly số không qua kiểm tra hợp lệ khỏi bộ chấm điểm hay không.
