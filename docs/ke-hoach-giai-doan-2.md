# Kế hoạch Giai đoạn 2 — Hoàn thiện chất lượng nguồn dữ liệu

Lập ngày 14/12/2026, sau nghiệm thu Giai đoạn 1 (xem `docs/nghiem-thu-giai-doan-1.md`).

**Mục tiêu:** mọi chỉ tiêu trên trang đều có

- nguồn rõ ràng;
- thời điểm công bố và thời điểm tiếp nhận;
- độ trễ đo được;
- được đối chiếu ít nhất 2 nguồn khi có thể;
- tiêu chí "còn mới" theo đúng tần suất công bố thực tế của chỉ tiêu đó.

**Ngoài phạm vi:** đọc báo cáo PDF (Giai đoạn 4).

## 0. Nguyên tắc chung (áp dụng cho mọi hạng mục bên dưới)

### 0.1 Siêu dữ liệu bắt buộc cho mỗi điểm dữ liệu

| Trường | Ý nghĩa |
|---|---|
| `src` | nguồn chính (máy chủ, đường dẫn API) |
| `pubAt` | thời điểm nguồn công bố (theo nguồn; không có thì để trống, không đoán) |
| `getAt` | thời điểm hệ thống tiếp nhận |
| `per` | kỳ của số liệu (ngày, tháng, quý, năm, cuộc họp) |
| `lag` | `getAt − pubAt` (độ trễ tiếp nhận) và `getAt − cuối kỳ` (độ trễ dữ liệu) |
| `chk` | kết quả đối chiếu: `khớp`, `lệch x%`, `một nguồn` |

Lưu vào `macro.json` / `data/a/*` theo từng chuỗi. Trang hiển thị cùng giá trị.

### 0.2 Tiêu chí độ mới theo tần suất công bố

Thay tiêu chí "đổi hằng ngày" bằng hạn công bố thực tế. Một chỉ tiêu chỉ bị coi là **cũ** khi đã quá hạn công bố kỳ kế tiếp mà vẫn chưa có số. Không coi là cũ khi số tháng hoặc quý chưa đổi trong kỳ.

| Nhóm | Tần suất | Hạn kỳ kế tiếp (tính từ cuối kỳ) | Cũ khi |
|---|---|---|---|
| Giá, chỉ số, thanh khoản | phiên | cuối phiên + 1 giờ | quá 1 phiên giao dịch |
| Tỷ giá, lãi suất liên ngân hàng (NHNN) | ngày làm việc | + 1 ngày làm việc | quá 2 ngày làm việc |
| Lợi suất TPCP Mỹ, DXY, hàng hóa | ngày làm việc (Mỹ) | + 1 ngày | quá 2 ngày làm việc Mỹ |
| Lãi suất FOMC | theo lịch họp | ngay sau họp (≤ 30 phút) | quá 1 giờ sau giờ công bố của cuộc họp |
| CPI, PMI, IIP, bán lẻ, XNK, FDI Việt Nam (GSO) | tháng | ngày 6 tháng sau (theo lịch GSO) | quá lịch công bố + 2 ngày |
| Tín dụng, cung tiền (NHNN) | tháng (công bố không đều) | + 45 ngày | quá 60 ngày |
| GDP Việt Nam | quý | ngày 6 tháng đầu quý sau | quá lịch + 3 ngày |
| Dữ liệu Mỹ (CPI, NFP, GDP, PCE…) | theo lịch BLS/BEA | giờ công bố trong lịch | quá 1 giờ sau giờ công bố |
| IMF WEO | 2 lần/năm (4, 10) | theo kỳ WEO | quá kỳ WEO kế tiếp + 7 ngày |
| Báo cáo tài chính doanh nghiệp | quý | hạn nộp BCTC (20/30/45 ngày) | quá hạn nộp + 5 ngày |

- Dấu "số cũ từ dd/mm" trên trang (đã có ở Giai đoạn 1) đổi sang dùng bảng này.
- Chuỗi tháng hoặc quý chưa đến hạn hiển thị "kỳ T/MM, kỳ sau dự kiến dd/mm", không tô đỏ.

### 0.3 Đối chiếu nhiều nguồn

- Mỗi chỉ tiêu quan trọng có nguồn chính và ít nhất một nguồn đối chiếu.
- Lệch quá ngưỡng thì giữ số nguồn chính, ghi `chk: lệch`, báo trong `status`. Lệch liên tiếp 3 lần thì đưa vào danh sách cần xem.

### 0.4 Circuit breaker thông minh hơn (thay cho dừng cố định 24 giờ)

- **Lùi dần theo loại lỗi:**
  - timeout hoặc 5xx: dừng 1 giờ → 3 giờ → 6 giờ → 24 giờ;
  - 401/403 (bị chặn): dừng 24 giờ;
  - 404 (đổi đường dẫn): báo lỗi cấu hình, không dừng.
- **Thăm dò hồi phục:** trong thời gian dừng, mỗi lần chạy gọi thử một yêu cầu rẻ nhất; thành công thì mở lại ngay.
- Ghi `reason` và `nextTry` vào `health`. Trang hiển thị "tự thử lại lúc …".
- Kiểm thử tự động từ `cb-test.ps1` chạy trong pages.yml.

## 1. Danh sách hạng mục

| # | Hạng mục | Nguồn chính / đối chiếu | Việc cần làm | Tiêu chí đạt |
|---|---|---|---|---|
| 2.1 | **NHNN** (tỷ giá trung tâm, lãi suất liên ngân hàng, tín dụng, cung tiền) | sbv.gov.vn / ngân hàng thương mại lớn (tỷ giá), HNX (lãi suất) | Xác định nguyên nhân 403 "No server" (chặn theo IP máy chạy GitHub hay đổi trang). Timeout lãi suất: tăng thời gian chờ riêng và lùi dần. Nguồn dự phòng là thông cáo NHNN. Tín dụng gắn kỳ tháng và ngày công bố. | 20 ngày làm việc liên tiếp: tỷ giá và lãi suất ≥ 95% số ngày có số mới đúng hạn; tín dụng không bị đánh dấu cũ khi chưa quá hạn |
| 2.2 | **IMF** | IMF DataMapper/SDMX API / World Bank (GDP, lạm phát) | Chuyển sang API hiện hành, đặt User-Agent rõ ràng, lưu đệm theo kỳ WEO (không gọi hằng ngày) | Không gọi quá 1 lần/tuần; số khớp WEO hiện hành |
| 2.3 | **FRED** (DFF, DGS2, DGS10, DTWEXBGS) | FRED / NY Fed, Treasury, Yahoo | Ép HTTP/1.1 để tránh lỗi curl 92. Đối chiếu DGS10 với Treasury. | 4/4 chuỗi có số trong 10 lần chạy liên tiếp; lệch đối chiếu ≤ 2 bp |
| 2.4 | **Quyết định lãi suất FOMC trực tiếp** | federalreserve.gov (thông cáo, lịch họp) / FRED DFEDTARU-DFEDTARL | Đọc lịch họp năm, sau giờ công bố (14:00 ET) đọc thông cáo lấy biên lãi suất mục tiêu. Ghi `pubAt` theo thông cáo. | Có số mới ≤ 30 phút sau công bố ở 100% cuộc họp trong kỳ kiểm |
| 2.5 | **Lịch công bố dữ liệu kinh tế Mỹ** | Lịch BLS, BEA, Fed (trang lịch chính thức) | Dựng lịch năm (CPI, NFP, PCE, GDP, FOMC, bán lẻ) để tính hạn độ mới và hiển thị "sắp công bố" | Lịch đầy đủ 12 tháng tới; khớp ngày công bố thực tế |
| 2.6 | **Dữ liệu vĩ mô Việt Nam** | GSO (gso.gov.vn: CPI, IIP, PMI, bán lẻ, XNK, FDI, GDP) / Bộ Tài chính, S&P Global (PMI) | Chuỗi tháng và quý có kỳ, ngày công bố, ngày tiếp nhận. Lịch GSO (ngày 6 hằng tháng). | Mỗi kỳ có số ≤ 2 ngày sau lịch; lịch sử ≥ 5 năm |
| 2.7 | **Công bố thông tin HOSE, HNX và doanh nghiệp** | hsx.vn, hnx.vn, trang IR doanh nghiệp / VNDirect `disc` (đang dùng) | Đọc tin công bố của sở (BCTC, nghị quyết, giao dịch nội bộ, quyền), ghép với `disc` hiện có, khử trùng lặp. Lưu thời điểm sở đăng và thời điểm tiếp nhận. | ≥ 95% tin của sở có trong kho trong 30 phút; đo độ trễ trung vị |
| 2.8 | **Dữ liệu dẫn dắt từng ngành** | Hiệp hội ngành (VSA thép, VASEP thủy sản, VINATEX), giá hàng hóa (đã có `mk`), số liệu giao thông vận tải | Bảng chỉ tiêu dẫn dắt cho từng nhóm ngành `DRV` (sản lượng, giá bán, giá đầu vào), có tần suất và hạn | Mỗi ngành trong `DRV` có ≥ 1 chỉ tiêu dẫn dắt cập nhật đúng hạn |
| 2.9 | **Đầu tư công, đấu thầu, chính sách** | Bộ Tài chính (giải ngân đầu tư công), muasamcong.mpi.gov.vn (đấu thầu), văn bản pháp luật (vbpl/Công báo) | Giải ngân theo tháng; gói thầu lớn gắn mã trúng thầu (xây dựng, vật liệu); văn bản chính sách gắn nhóm ngành chịu tác động | Giải ngân theo tháng đúng hạn; gói thầu ≥ 500 tỷ có trong 1 ngày |
| 2.10 | **Thanh khoản khớp lệnh và thỏa thuận** | Dữ liệu sở / VNDirect | Tách giá trị khớp lệnh và thỏa thuận theo mã và sàn. Đối chiếu tổng sàn với số sở công bố. | Lệch tổng sàn ≤ 0,5%; có thỏa thuận cho ≥ 95% phiên |
| 2.11 | **Đóng góp điểm VN-Index** | Tính từ giá, khối lượng lưu hành, free-float, trần tỷ trọng (quy tắc HOSE) / số công bố của sở hoặc công ty chứng khoán | Công thức: đóng góp_i = (P_i − P_i,trước) × KLLH_i × f_i × c_i / hệ số chia. Ghi rõ phương pháp trên trang. | Tổng đóng góp khớp thay đổi VN-Index trong ±0,3 điểm ở ≥ 95% phiên |
| 2.12 | **Đo độ trễ dữ liệu** | Từ `pubAt`, `getAt` (mục 0.1) | Bảng độ trễ theo chuỗi (trung vị, p95) trong `status`; cảnh báo khi vượt hạn | Có số đo cho 100% chuỗi; báo cáo tuần |
| 2.13 | **Lưu thời điểm công bố và tiếp nhận** | — | Thêm `pubAt`, `getAt` vào kho dữ liệu theo thời điểm (`data/a`); không ghi đè lịch sử khi nguồn sửa số (đã có `rev` cho giá, mở rộng sang vĩ mô) | 100% bản ghi mới có hai trường; không mất bản cũ khi nguồn sửa |
| 2.14 | **Kiểm chứng, đối chiếu nhiều nguồn** | Mục 0.3 | Bộ đối chiếu chạy hằng ngày cho tỷ giá, lãi suất, lợi suất, giá hàng hóa, chỉ số, thanh khoản | Báo cáo lệch hằng ngày; mọi lệch quá ngưỡng có ghi chú |
| 2.15 | **Circuit breaker lùi dần** | Mục 0.4 | — | Mở lại ≤ 1 lần chạy sau khi nguồn hồi phục (kiểm thử tự động) |

## 2. Thứ tự thực hiện đề xuất

1. **Nền tảng** (mục 0.1, 0.2, 2.12, 2.13, 2.15): siêu dữ liệu, tiêu chí độ mới theo tần suất, đo độ trễ, breaker.
2. **Sửa nguồn hỏng:** NHNN (2.1), IMF (2.2), FRED (2.3).
3. **Nguồn Mỹ theo sự kiện:** lịch công bố (2.5), FOMC (2.4).
4. **Việt Nam:** vĩ mô GSO (2.6), công bố thông tin sở (2.7), thanh khoản khớp lệnh và thỏa thuận (2.10), đóng góp điểm (2.11).
5. **Mở rộng:** ngành dẫn dắt (2.8), đầu tư công, đấu thầu, chính sách (2.9), đối chiếu nhiều nguồn (2.14).

## 3. Tiêu chí đóng Giai đoạn 2

- 10 ngày giao dịch liên tiếp:
  - không chỉ tiêu nào bị đánh dấu cũ trái với tiêu chí ở mục 0.2;
  - ≥ 95% chuỗi có số đúng hạn.
- 100% chuỗi có `src`, `pubAt` (khi nguồn cung cấp), `getAt`, độ trễ.
- Các chỉ tiêu ở mục 2.1–2.3, 2.10, 2.11 có đối chiếu nguồn thứ hai và lệch trong ngưỡng.
- FOMC: có số ≤ 30 phút sau công bố ở cuộc họp gần nhất trong kỳ kiểm (hoặc kiểm bằng dữ liệu lịch sử nếu không có cuộc họp).
- Breaker: kiểm thử tự động mở lại đúng hạn cho cả ba loại lỗi.
- Không làm hỏng các cổng của Giai đoạn 1 (cổng cuối ngày, chống ghi đè, khôi phục): toàn bộ kiểm thử tự động vẫn đạt.
