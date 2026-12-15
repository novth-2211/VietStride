# Nghiệm thu Giai đoạn 1 — VietStride

Bản 2, ngày 14/12/2026. Mã nguồn tại commit `4be6979` (sau `ae2028f`).

Báo cáo không chứa giá trị khóa bí mật nào; các khóa chỉ được nhắc bằng tên biến.

Bản 1 (lập lúc ~15:00) có 5 hạng mục NOT TESTED và 1 lỗi bị đề xuất chuyển sang Giai đoạn 2 (mục 1.3c). Theo yêu cầu, lỗi 1.3c đã được sửa trong Giai đoạn 1, đồng thời bổ sung:

- chống ghi đè trước và sau khi xuất bản;
- tự khôi phục bản hợp lệ gần nhất;
- kiểm soát dữ liệu PDF;
- toàn bộ kiểm thử thực tế còn thiếu.

## 1. Bảng nghiệm thu

Mọi bằng chứng là lần chạy GitHub Actions thật trên trang thật (số run ghi kèm), ngày 14/12/2026. Giờ ghi theo UTC; giờ Việt Nam = UTC + 7.

| # | Hạng mục | Kết quả | Bằng chứng | Vấn đề tồn đọng | Mức độ | Giai đoạn |
|---|---|---|---|---|---|---|
| 1.1 | Xuất bản commit `8dc2533` | **PASS** | Run 49212388361. 18/18 kiểm thử ghép giá đạt. Đối chiếu 70 mã khớp. check-data đạt. | — | — | 1 |
| 1.2 | Worker kích hoạt lúc 15:30 | **PASS** | Run 49244724904: `workflow_dispatch`, tạo lúc 08:30:12Z (đúng 15:30), `mode=full`, thành công trong 6 phút 40 giây. Ghi nhận "Phiên cuối 14/12: 843 mã có khớp lệnh (94%)", có dấu đủ dữ liệu cuối ngày. | — | — | 1 |
| 1.3a | Lần chạy 16:30 chỉ bỏ qua khi bản trên trang đủ dữ liệu cuối ngày | **PASS** | Run 49254840860 (Worker, `retry`, 09:30:12Z): "Bản trên trang đủ dữ liệu cuối ngày: 2026-12-14" → `skip`. Lịch dự phòng của GitHub đến trễ (run 49266250837 lúc 10:33Z, 49275849233 lúc 11:28Z) cũng `skip` vì cùng lý do. Dấu `eod` chỉ được ghi sau khi qua cổng cuối ngày (mục 1.3b). | — | — | 1 |
| 1.3b | Cổng cuối ngày áp dụng cho mọi cách kích hoạt (sửa 1.3c bản 1) | **PASS** | Mã: `check-data.js` mục 6, theo `CHECK_MODE`, không theo sự kiện. Tự động: 19 ca, cả 3 sự kiện (schedule, workflow_dispatch, push) đều chặn khi nguồn chưa cập nhật. Thật: run 49249037845 (`push`, 16:01) và 49255477053 (`workflow_dispatch`, 16:39): "Cổng cuối ngày 2026-12-14: đạt (… độ phủ 94%; VN30 30/30)"; HOSE 101%, HNX 89%, UPCOM 87%. | Chưa có ngày nào nguồn thật thiếu dữ liệu sau 15:15 để quan sát lần chặn thật. Trường hợp này đã có 12 ca kiểm thử tự động. | Thấp | 1 (theo dõi) |
| 1.3c | Chế độ chỉ đổi giao diện tách khỏi chế độ cập nhật dữ liệu | **PASS** | Run 49256893886 (`code`): "Chế độ kiểm tra: copy … Cổng cuối ngày: không áp dụng (… đã đối chiếu dữ liệu chép với bản đang xuất bản)", "Giữ dấu đủ dữ liệu cuối ngày 2026-12-14 của bản đang xuất bản". | — | — | 1 |
| 1.4 | Hai lần chạy PDF tồn đọng đầy đủ | **PASS** | **Lần 1**, run 49312549293 (lịch 20:00, 40 phút): 627 báo cáo, 0 lỗi; hàng đợi về 0; tổng 2.989 bản ghi. **Lần 2**, run 49369016096 (lịch 01:00, 13 phút): 214 báo cáo, 0 lỗi; hàng đợi 0; tổng 3.203 bản ghi. Trước đó, run 49259365487 (bấm tay, 40 phút) xử lý 914 báo cáo. Cả ba lần đều qua chống ghi đè và kiểm tra sau xuất bản. | Số báo cáo không tải được PDF cao: 228 ở lần 1, 41 ở lần 2. Số "chờ AI" là 38 và 44. | Thấp | 4 |
| 1.5 | Chạy đồng thời không ghi đè dữ liệu mới bằng dữ liệu cũ | **PASS** | Kiểm tra **trước** deploy: `guard-deploy.js` (PHASE=pre). Tự động: 8 ca, gồm cả xung đột giữa cập nhật giá, xuất bản giao diện và PDF. Thật: run PDF tồn đọng 49256822769 chép dữ liệu lúc trang ở phiên bản `…77053.1`. Trong lúc nó đọc PDF, run giao diện 49256893886 (`conflict_test`, chạy song song ngoài nhóm deploy) xuất bản `…93886.1`. Run PDF bị chặn: "trang đã được xuất bản bởi lần chạy khác trong lúc chạy (mốc gốc 49255477053.1, hiện tại 49256893886.1) … không xuất bản". Trang giữ `…93886.1`. Các workflow cùng nhóm `deploy` vẫn chạy tuần tự. | Lần chạy bị chặn mất công đọc của lần đó (151 báo cáo). Không mất dữ liệu: các báo cáo này được đọc lại ở lần sau. | Thấp | 1 (chấp nhận) |
| 1.6 | Tiếp tục xử lý sau khi bị gián đoạn | **PASS** | Run 49258403572 (`kill_after=240`): "Nhận tín hiệu dừng: lưu tiến độ", "fc-run.js bị dừng sau 240 giây (mã 124)". Tiến độ đã lưu vẫn qua kiểm tra và xuất bản: 2.294 → 2.336 báo cáo đã xử lý. Run 49259365487 tiếp tục từ mốc 2.336 (hàng đợi VN30 808 → 766 → 0), lên 4.059. | — | — | 1 |
| 1.7 | Xuất bản lỗi giữ bản hợp lệ cuối | **PASS** | Bản 1: 4 run lỗi ở bước archive, các bước kiểm tra và xuất bản đều `skipped`. Bản 2: run 49256822769 bị chặn ở bước chống ghi đè, trang giữ nguyên. | — | — | 1 |
| 1.8 | Khôi phục phiên bản hợp lệ gần nhất sau xuất bản | **PASS** | Run 49256561450 (`test_rollback`): xuất bản `…61450.1`, kiểm tra sau xuất bản giả lập không đạt → "Khôi phục bản triển khai trước (1b9786ff…, phiên bản 49255477053.1)" → "Đã khôi phục: trang phục vụ lại phiên bản 49255477053.1". Run báo failure đúng như thiết kế. | Thời gian chờ tối đa 150 giây mỗi chiều | — | 1 |
| 1.9 | Kiểm tra sau xuất bản (đường bình thường) | **PASS** | Các run 49249037845, 49255477053, 49256893886, 49258403572, 49259365487, 49312549293, 49369016096: "Kiểm tra sau xuất bản đạt: trang phục vụ phiên bản …, bảng giá và mã nguồn khớp bản vừa gom". | — | — | 1 |
| 1.10 | Cổng kiểm tra chất lượng sau khi sửa: kiểm thử tự động | **PASS** | 34/34 ca `node --test` và 18/18 ca ghép giá, ở mọi run nêu trên và run tests.yml 49248900542. | — | — | 1 |
| 2.1 | Email, danh sách theo dõi, khóa, dữ liệu cá nhân không lộ ra frontend, API công khai, log, artifact | **PASS** | Như bản 1. Không đăng nhập: các API và `data/a/{fc,sig,bt}` đều trả 401. Artifact: 0. Bản 2 thêm `manifest.pub` công khai, chỉ chứa số run, workflow, chế độ và commit. Tiến độ PDF chỉ đọc bằng khóa (chỉ gửi tới `*.vietstride.pages.dev`). Log mới chỉ in số đếm. | — | — | 1 |
| 2.2 | Log cũ còn chứa dữ liệu cá nhân | **PASS** | Như bản 1: không còn log nào chứa dữ liệu cá nhân. | — | — | 1 |
| 2.3 | Kho mã giữ công khai | **PASS** | Repo vẫn PUBLIC. Các tệp mới không chứa khóa hay email. | — | — | 1 |
| 2.4 | Đổi khóa ALERT_TOKEN | **PASS** | Khóa mới hoạt động. Các run cảnh báo ngày 14–15/12 đều thành công. Bước chống ghi đè đọc được tiến độ PDF bằng khóa mới. | Trên Cloudflare, nên chuyển ALERT_TOKEN từ Text sang Secret | Trung bình | 1 (người dùng tự làm) |
| 3.1 | Kiểm soát dữ liệu PDF: phân biệt đã xác minh, chưa xác minh và lỗi | **PASS** | Run 49369016096: "số dự phóng: 13 đã xác minh, 869 chưa xác minh (không dùng để tính điểm), 144 lỗi". `signals.js` mục 4b và hướng chung chỉ dùng số đã xác minh. Trang ghi nhãn cho từng số. | Gần như toàn bộ số dự phóng là "chưa xác minh", nên tín hiệu nâng/hạ dự phóng lợi nhuận tạm thời gần như không hoạt động (có chủ đích). | Thấp | 4 |
| 3.2 | Chất lượng trích xuất PDF (mẫu 36 báo cáo) | **PASS có điều kiện** | Xem mục 3. Bộ mẫu lưu ở `fc-audit.json`; kiểm thử hồi quy ở `tests/fc-verify.test.js`. | Đúng cả giá trị lẫn bản chất dự phóng: 65%; doanh thu sai 4/10; bỏ sót nhiều | Trung bình (không ảnh hưởng vận hành vì đã chặn sử dụng) | 4 |
| 4.1 | Circuit breaker nhận biết hồi phục | **PASS** | Như bản 1 (mô phỏng `cb-test.ps1`). | Có thể chờ tới 24 giờ | Thấp | 2 |
| 4.2 | Tạm dừng tăng dần theo loại lỗi | Chuyển Giai đoạn 2 | Kế hoạch GĐ2, mục 0.4 và 2.15 | — | Thấp | 2 |
| 4.3 | Cảnh báo dữ liệu cũ rõ ràng | **PASS** | Như bản 1. Tiêu chí độ mới theo tần suất công bố thuộc GĐ2, mục 0.2. | Tiêu chí hiện tại chưa theo tần suất công bố | Thấp | 2 |
| 5 | Lỗi nguồn NHNN, IMF, FRED | Chuyển Giai đoạn 2 | Kế hoạch GĐ2, mục 2.1–2.3 | — | Trung bình | 2 |

### Kết luận

Tất cả hạng mục bảo mật, vận hành, toàn vẹn dữ liệu và khả năng phục hồi quan trọng đều **PASS**, có bằng chứng từ lần chạy thật:

- bảo mật: 2.1–2.4;
- vận hành: 1.1, 1.2, 1.3a–c, 1.4, 1.10;
- toàn vẹn dữ liệu: 1.5, 1.7, 3.1;
- khả năng phục hồi: 1.6, 1.8, 1.9, 4.1.

Các vấn đề còn lại:

- Cần người dùng tự làm: chuyển ALERT_TOKEN trên Cloudflare sang Secret.
- Theo dõi tiếp: lần chặn thật của cổng cuối ngày khi nguồn thật thiếu dữ liệu.
- Chuyển sang giai đoạn sau, đúng phạm vi đã thống nhất: nguồn vĩ mô và breaker sang Giai đoạn 2; chất lượng đọc PDF sang Giai đoạn 4.

**Giai đoạn 1 chính thức đóng** với commit `4be6979`.

Kế hoạch Giai đoạn 2 nằm ở `docs/ke-hoach-giai-doan-2.md`.

## 2. Thay đổi mã nguồn trong bản 2

### 2.1 Cổng chất lượng dữ liệu cuối ngày (sửa mục 1.3c) — `check-data.js`

Trước đây, kiểm tra #6 chỉ áp dụng khi `GITHUB_EVENT_NAME=schedule`, nên lần chạy do Worker gọi (`workflow_dispatch`) lúc 15:30 không bị kiểm tra.

Nay cổng được quyết định bởi **chế độ dữ liệu** (`CHECK_MODE`), không còn phụ thuộc cách kích hoạt.

| Chế độ | Lần chạy | Yêu cầu |
|---|---|---|
| `data` | pages.yml `full`, `refresh`, `retry`: tải dữ liệu thị trường mới, kích hoạt bằng bất kỳ cách nào (lịch, Worker, bấm tay, đẩy code) | Từ 15:15 ngày giao dịch phải qua **cổng cuối ngày** |
| `copy` | pages.yml `code` (chỉ đổi giao diện), fc-backlog.yml (chỉ thêm kết quả đọc PDF) | Dữ liệu chép về phải **trùng phiên** với bản đang xuất bản. Không được tự ghi dấu `eod` mới, chỉ giữ dấu của bản đang xuất bản |

Cổng cuối ngày chặn xuất bản khi gặp bất kỳ dấu hiệu nào sau:

1. Bảng giá chưa có phiên hôm nay.
2. Kho dữ liệu theo thời điểm chưa ghi phiên hôm nay.
3. Bất kỳ chỉ số nào trong VNINDEX, VN30, HNX, UPCOM:
   - điểm cuối không phải hôm nay; hoặc
   - khối lượng phiên hôm nay rỗng hoặc bằng 0; hoặc
   - điểm và khối lượng trùng hệt phiên trước (dấu hiệu lấp số cũ; không áp dụng cho UPCOM).
4. Số mã có khớp lệnh dưới 85% trung vị 5 phiên trước.
   - Xét toàn thị trường **và từng sàn**: HOSE, HNX, UPCOM.
5. Rổ VN30 thiếu từ 3 mã trở lên có giá và khớp lệnh.
6. Phiên cuối không phải ngày giao dịch (luôn kiểm, mọi giờ).

Hai điều kiện ràng buộc dấu `eod` (dấu này khiến lần chạy lại 16:30 tự bỏ qua):

- chỉ lần chạy chế độ `data` qua được cổng mới ghi dấu `eod`;
- lần 16:30 chỉ bỏ qua khi bản đang xuất bản có dấu `eod` của hôm nay.

### 2.2 Chống ghi đè và khôi phục — `guard-deploy.js`

Mỗi workflow xuất bản (pages.yml, fc-backlog.yml) gọi bước này ba lần:

- **base** (đầu job, trước khi chép hoặc tải dữ liệu): ghi lại phiên bản đang xuất bản làm mốc gốc.
  - Định danh phiên bản: `manifest.pub.id`. Với bản cũ chưa có `pub`, dùng thời điểm cập nhật kho.
- **pre** (ngay trước khi xuất bản, tức là kiểm tra **trước** deploy): chặn xuất bản nếu
  - trang đã được một lần chạy khác xuất bản xen giữa (dữ liệu của lần này dựng trên bản cũ hơn); hoặc
  - dữ liệu sắp xuất bản lùi so với bản đang xuất bản, ở bất kỳ chỉ tiêu nào:
    - `lastDate`;
    - `firstDate` (kho bị cụt lịch sử);
    - phiên cuối bảng giá;
    - số tệp kho (giảm quá 3%);
    - số báo cáo PDF đã xử lý;
    - số bản ghi báo cáo;
    - dấu `eod` (mất dấu khi cùng phiên).

  Nếu đạt: ghi phiên bản mới `manifest.pub` = {id, số thứ tự tăng dần, workflow, chế độ, commit, phiên bản trước} và lấy mã bản triển khai đang chạy trên Cloudflare để dùng khi cần khôi phục.
- **post** (sau khi xuất bản):
  - chờ trang phục vụ đúng phiên bản mới;
  - kiểm tra `universe.json` khớp phiên cuối của bản vừa gom;
  - kiểm tra `index.html`, `app.js`, `model.js`, `signals.js` tải được và khớp bản vừa gom.

  Nếu không đạt: gọi Cloudflare Pages API khôi phục bản triển khai trước đó (bản hợp lệ gần nhất), chờ trang trở lại phiên bản cũ, rồi báo lỗi.

Lựa chọn kiểm thử trong pages.yml:

- `test_rollback`: giả lập bước post không đạt.
- `conflict_test`: cho lần chạy nằm ngoài nhóm `deploy`, để chạy song song thật với workflow khác.

### 2.3 Kiểm soát dữ liệu PDF — `fc-verify.js`, `fc-audit.json`

Mỗi số dự phóng (doanh thu, LNTT, LNST, EPS) được gắn một trong ba nhãn:

- **đã xác minh** (`v`): khớp kết luận đối chiếu tay trong bộ mẫu `fc-audit.json`.
- **lỗi** (`x`), một trong các trường hợp:
  - đối chiếu tay thấy sai hoặc là số thực hiện;
  - năm trước năm báo cáo;
  - năm quá xa ngày báo cáo;
  - doanh thu nhỏ hơn lợi nhuận cùng năm;
  - giá trị ngoài khoảng hợp lý.
- **chưa xác minh** (`u`): các số còn lại.

Quy định áp dụng từ bản này:

- Chỉ số **đã xác minh** được dùng để tính điểm, tín hiệu, hướng chung, định giá hay đồng thuận:
  - `fc-parse.revisions`: `e.m` và `e.by` chỉ dựa vào thay đổi giữa hai số đã xác minh;
  - `signals.js` mục 4b: chỉ dùng `e.m` có nhãn `v`.
- Số **chưa xác minh** vẫn được lưu và hiển thị kèm nhãn "chưa xác minh".
- Số **lỗi** không làm mốc so sánh và được hiển thị riêng là "loại N số lỗi".
- Giá mục tiêu đồng thuận lấy từ nguồn khuyến nghị (`recs`), không lấy từ số đọc PDF.
- Việc thu thập và lưu báo cáo PDF vẫn tiếp tục như cũ.
- Thống kê số lượng theo nhãn được ghi vào `fc/rev.json` (`vs`), `fc/stat.json` và dòng trạng thái `status.fc`.

Bộ mẫu 36 báo cáo được giữ làm kiểm thử hồi quy cho Giai đoạn 4 (`tests/fc-verify.test.js`). Mỗi báo cáo có giá trị đúng trong bản gốc (truth), giá trị đã trích lúc kiểm và các số bị bỏ sót.

### 2.4 Kiểm thử tự động (chạy trong pages.yml, fc-backlog.yml trước khi xuất bản và tests.yml)

`node --test tests/*.test.js` gồm 34 ca:

- 19 ca cho cổng dữ liệu:
  - 3 cách kích hoạt (schedule, workflow_dispatch, push), mỗi cách hai trường hợp: dữ liệu đủ và nguồn chưa cập nhật;
  - độ phủ 50% và 90%;
  - một sàn không cập nhật;
  - VN-Index trùng phiên trước;
  - HNX khối lượng 0;
  - VN30 thiếu mã;
  - kho chưa ghi phiên;
  - chạy trước 15:15;
  - phiên cuối là chủ nhật;
  - 3 ca chế độ chép;
  - dữ liệu lùi.
- 8 ca chống ghi đè, gồm xung đột giữa cập nhật giá, xuất bản giao diện và PDF tồn đọng.
- 7 ca nhãn PDF trên bộ mẫu.

Ngoài ra còn 18 ca ghép lịch sử giá (đã có từ trước).

Lần chạy tests.yml 49248900542: 34/34 đạt, 18/18 đạt.

## 3. Chất lượng trích xuất PDF (mẫu 36 báo cáo, đối chiếu tay với bản gốc)

**Mẫu:** VNDirect 14, ACBS 10, SHS 6, BSC 6 (bài web); 13 ngành.

- 30 báo cáo PDF đối chiếu trang 1 và các trang được trích dẫn.
- 6 bài BSC đối chiếu tiêu đề và nội dung trang.

**Đọc thành công và trích xuất chính xác là hai việc khác nhau:**

| Chỉ số | Kết quả |
|---|---|
| Đọc thành công | 36/36 |
| Không có trường nào sai | 33/36 |
| Đủ mọi trường có trong báo cáo | 4/36 |

**Theo trường:**

| Trường | Có trong báo cáo | Đúng | Sai | Thiếu |
|---|---|---|---|---|
| Giá mục tiêu | 35 | 34 | 0 | 1 |
| Khuyến nghị (chỉ tính bản đã đối chiếu trực tiếp) | 31 | 24 | 0 | 7 |
| Giá hiện tại | 28 | 18 | 0 | 10 |
| Số dự phóng | — | 16/20 đúng giá trị | — | — |

Riêng 20 số dự phóng:

- 16 đúng giá trị; trong đó 3 là số thực hiện chứ không phải dự phóng;
- đúng cả giá trị lẫn bản chất dự phóng: **13/20 (65%)**;
- theo chỉ tiêu:
  - doanh thu đúng 6/10;
  - LNST 6/6;
  - EPS 1/1;
- đơn vị: 20/20 đúng.

Các lỗi điển hình (giao Giai đoạn 4) đã ghi trong `fc-audit.json`:

- gán nhầm chỉ tiêu: HSG, KDH;
- lấy kế hoạch công ty làm dự phóng: PLX của ACBS;
- lấy số thực hiện làm dự phóng: HPG, HDB, STB;
- không đọc bảng tài chính;
- không đọc cột trái của VNDirect;
- slug BSC có dấu gạch.

## 4. Hạng mục giao Giai đoạn 4 (đọc PDF)

- Đọc bảng dự phóng trang 1–2, nhận diện cột năm có hậu tố F hoặc E.
- Phân biệt số thực hiện, kế hoạch của công ty và dự phóng của công ty chứng khoán.
- Đọc cột trái báo cáo VNDirect: khuyến nghị gần nhất, giá hiện tại.
- Sửa cách đọc slug BSC dạng `33-900`.
- Xử lý năm tài chính lệch (CTD).
- Giảm số báo cáo không tải được PDF và số báo cáo "chờ AI".
- Mở rộng bộ đối chiếu tay để tăng số dự phóng "đã xác minh". Cân nhắc quy trình xác minh bán tự động: ví dụ coi là đã xác minh khi hai nguồn hoặc hai báo cáo khớp nhau.
- Mỗi lần đổi bộ đọc phải chạy lại hồi quy trên `fc-audit.json`.
