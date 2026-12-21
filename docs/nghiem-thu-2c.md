# Báo cáo nghiệm thu Giai đoạn 2C: thu thập sự kiện gần thời gian thực

Ngày lập: 21/12/2026. Bộ thu thập chạy thật từ 10:43 giờ Việt Nam cùng ngày. Số liệu độ trễ và độ phủ dưới đây lấy từ hệ thống đang chạy (`/stats` của Worker), không phải số ước tính.

Phần cuối báo cáo trả lời các mục tồn đọng của 2B mà biên bản nghiệm thu có điều kiện yêu cầu.

## 1. Kết quả so với tiêu chí nghiệm thu

| Tiêu chí | Mục tiêu | Kết quả đo | Đánh giá |
|---|---|---|---|
| Độ trễ công bố → tiếp nhận, HOSE | trung vị ≤ 5 phút, P95 ≤ 15 phút | trung vị **20 giây**, P95 **58 giây** (n = 7) | **Đạt** |
| Độ trễ công bố → tiếp nhận, HNX và UPCoM | như trên | qua VNDirect: trung vị 35 phút, P95 44 phút (n = 6) | **Chưa đạt** (mục 9.1) |
| Độ trễ tiếp nhận → phân loại → tạo cảnh báo | | dưới 1 giây (cùng lần chạy) | Đạt |
| Độ trễ công bố → email (tin cần gửi ngay) | | trung vị 44 giây (n = 1); công bố → tạo cảnh báo với HOSE: trung vị 51 giây, P95 58 giây (n = 4) | Đạt với HOSE |
| Độ phủ so với danh sách của sở | ≥ 95% | HOSE 7/7 = **100%**, bỏ sót 0 (đối chiếu lúc 11:50; n còn nhỏ). HNX chưa đo được | Đạt với HOSE; HNX chưa đo |
| Tỷ lệ cảnh báo trùng | < 1% | 0/5 cảnh báo (**0%**) | Đạt |
| Chạy khi không ai mở trang, cả ngoài giờ giao dịch | bắt buộc | Cloudflare gọi mỗi phút, 24/7 | Đạt |
| Gián đoạn không làm mất tin, không ghi đè lịch sử | bắt buộc | đọc lại từ mốc cuối, đánh dấu tin đến trễ; kiểm thử riêng | Đạt |
| Toàn bộ kiểm thử cũ vẫn đạt | 142/142 | 142 ca cũ đạt; thêm 18 ca, tổng **160/160** | Đạt |
| Không dùng AI trả phí, không đổi công thức chấm điểm | bắt buộc | chỉ dùng quy tắc; không sửa tệp chấm điểm | Đạt |
| Chi phí | không phát sinh | 0 đồng, trong hạn mức miễn phí của Cloudflare và GitHub | Đạt |

**Về con số 1.062 phút của 2B.** Đó không phải độ trễ của nguồn tin. Trước đây tin chỉ được đọc khi chạy lượt cập nhật dữ liệu hằng ngày (chiều), rồi so với giờ đăng. Bộ thu thập mới đọc thẳng nguồn mỗi phút, tách khỏi lượt cập nhật hằng ngày.

## 2. Kiến trúc đã chọn và lý do

```
Cloudflare Cron (mỗi phút) ──► Worker "vietstride-scheduler"
                                  ├─ gọi GitHub Actions theo lịch cũ (phút 0/15/30/45, giữ nguyên lịch trước 2C)
                                  └─ Durable Object EventStore (SQLite)
                                       ├─ đọc nguồn theo mốc đã lưu, ghi sổ sự kiện, phân loại, chống trùng
                                       ├─ lịch kinh tế, số thực tế, kỳ vọng
                                       ├─ đẩy sổ sự kiện về trang: POST vietstride.pages.dev/api/events (ALERT_TOKEN)
                                       └─ có tin cần gửi ngay: gọi alerts.yml (su_kien=1) → email
Trang (đã đăng nhập) và máy gửi email đọc /api/events; máy gửi email báo lại tin đã gửi (/api/events?ack=1)
Công khai trên workers.dev: chỉ /health, /stats, /cal (số tổng hợp, không có khóa, đệm 60 giây)
```

Các phương án đã cân nhắc, tính theo hạn mức miễn phí:

| Phương án | Tần suất khả thi | Lý do không chọn hoặc chọn |
|---|---|---|
| GitHub Actions theo lịch | 5 phút trên giấy; thực tế trễ 5–30 phút, có lúc bỏ lượt | không bảo đảm P95 ≤ 15 phút |
| Pages Functions | chỉ chạy khi có người mở trang | trái yêu cầu chạy khi không ai mở trang |
| Worker thường, lưu vào KV | mỗi phút | KV miễn phí chỉ có 1.000 lượt ghi mỗi ngày, 1.440 lượt chạy đã vượt |
| **Worker + Durable Object SQLite** | **mỗi phút** | **chọn**: 100.000 dòng ghi và 5 triệu dòng đọc mỗi ngày, có truy vấn, chỉ mục và giao dịch |

Cloudflare cho mỗi tài khoản 5 lịch chạy. Hai lịch cũ của bộ hẹn giờ được thay bằng một lịch `* * * * *`. Hàm `jobsAt` lọc phút để giữ đúng lịch gọi GitHub như trước; một ca kiểm thử khóa điều này.

**Khóa bí mật.** ALERT_TOKEN chỉ được gửi tới `vietstride.pages.dev`. Worker không nhận khóa từ bên ngoài, nên các đường trên workers.dev chỉ trả số tổng hợp, không có nội dung sổ sự kiện và không có thao tác ghi. Khóa được nạp vào Worker từ GitHub Secrets ngay trong lượt xuất bản; không ai phải dán khóa.

## 3. Nguồn tin: truy cập, điều khoản, tần suất

| Nguồn | Cách đọc | robots.txt, điều khoản | Tần suất (ngày làm việc 06–23h / còn lại) | Tình trạng |
|---|---|---|---|---|
| HOSE | API JSON `api.hsx.vn` (danh sách tin công bố) | cho phép tất cả | 1 phút / 5 phút | **chạy**, giờ đăng đến từng giây |
| HNX (tin tổ chức niêm yết) | trang danh sách `hnx.vn` | không có robots.txt | 1 / 5 | **lỗi 526**: máy chủ HNX thiếu chứng chỉ trung gian, mọi tên miền con đều vậy, HTTP tự chuyển sang HTTPS |
| HNX tin từ sở, UPCoM | như trên | như trên | 5 / 15 | lỗi 526, cùng nguyên nhân |
| VNDirect | API `api-finfo.vndirect.com.vn` | `Allow: /`; chỉ chặn bot huấn luyện AI | 1 / 5 | **chạy**; nguồn bổ sung, giữ mã tin gốc của HOSE, HNX để đối chiếu |
| Fed | RSS thông cáo báo chí | công khai | 5 / 5 | chạy |
| Báo Chính phủ | RSS "chính sách mới" | robots cho phép | 10 / 30 | chạy |
| Lịch FOMC | `federalreserve.gov/.../fomccalendars.htm` | công khai | 1 lần/ngày | chạy |
| Lịch BEA (GDP, PCE) | `bea.gov/news/schedule` | công khai | 1 lần/ngày | chạy |
| BLS (CPI, việc làm) | lịch `.ics` và API v1 không khóa | API: 25 lượt/ngày mỗi IP | lịch 1 lần/ngày; số thực tế 13:35 và 21:00 UTC | lịch bị **403** với máy; API số thực tế dùng được |
| UBCKNN (`congbothongtin.ssc.gov.vn`) | | | | hết thời gian chờ khi thử, chưa đưa vào |
| Bộ Tài chính | | không có RSS (trang `/rss` là HTML) | | chưa đưa vào |
| Ngân hàng Nhà nước | | tường lửa chặn máy; theo 2B không dò từ IP cục bộ | | chưa đưa vào |
| Census | | 403 | | chưa đưa vào |
| Trang quan hệ nhà đầu tư của doanh nghiệp | | mỗi công ty một kiểu, nhiều trang chặn máy | | chưa đưa vào; tin bắt buộc công bố đã có trên sở |

Mỗi nguồn có bộ ngắt riêng: lỗi thì thử lại sau 1, 2, 5, 15 rồi 60 phút. Trang trả về không đúng cấu trúc thì bị coi là lỗi, không bị hiểu là "không có tin". Nguồn lỗi không làm dừng nguồn khác.

## 4. Sổ sự kiện (Event Registry)

Mỗi sự kiện thật có một bản ghi chính (`ev`) và nhiều nguồn dẫn chứng (`src`).

| Trường yêu cầu | Trường trong sổ |
|---|---|
| Mã sự kiện | `id`: nguồn đầu tiên + mã tin của nguồn, ví dụ `hose:2522971` |
| Mã cổ phiếu, tên công ty, ngành bị ảnh hưởng | `code`, `name`, `sectors` (theo danh mục của trang; tin chính sách: ngành theo từ khóa) |
| Loại sự kiện, tiêu đề | `type`, `title` |
| Nguồn và đường dẫn | `sources[]`: nguồn, mã tin, tiêu đề, đường dẫn, giờ đăng, lúc thấy, cách gắn (mã gốc, tiêu đề) |
| Thời điểm sự kiện | `t.event`: chỉ ghi khi nguồn có, **không suy đoán** |
| Thời điểm nguồn công bố | `t.pub`: giờ của nguồn gốc (sở) nếu có, kèm độ chính xác `s` (giây) hoặc `min` (phút). Không có thì để trống, không tự tạo |
| Thời điểm tiếp nhận, phân loại, tạo cảnh báo, gửi email | `t.ingest`, `t.classify`, `t.alert`, `t.sent` (lấy từ xác nhận của máy gửi email) |
| Thời điểm phát hiện tín hiệu | `t.signal`: có trường, **chưa nối** với bộ tín hiệu (mục 9) |
| Mức quan trọng, chiều tác động | `prio` P1/P2/P3; `dir` tích cực / tiêu cực / trung tính / chưa rõ, tách riêng |
| Trạng thái xác minh | `verify`: `nguon-goc` (sở), `doi-chieu` (sở và nguồn bổ sung khớp), `chua-xac-minh` (mới có nguồn bổ sung) |
| Phiên bản sửa đổi | `ver`, `revs[]` (tiêu đề và giờ các bản trước, không ghi đè) |
| Độ trễ | `latencySec` của từng sự kiện; số tổng hợp ở `/stats` |
| Tin nạp bổ sung, tin đến trễ do gián đoạn | `bf` (lần chạy đầu, đối chiếu cuối ngày), `gap` |

## 5. Phân loại

Chỉ dùng quy tắc, xét theo thứ tự (`scheduler/events.js`, `RULES`): báo cáo tài chính, hợp đồng và trúng thầu, backlog, kế hoạch và điều chỉnh kế hoạch, chính sách (Fed, Chính phủ), cổ tức, giao dịch của cổ đông lớn và người nội bộ, phát hành, pha loãng, M&A, thay đổi lãnh đạo, rủi ro pháp lý (cảnh báo, kiểm soát, đình chỉ, hủy niêm yết, xử phạt, khởi tố), và thủ tục.

- **P1**: báo cáo tài chính, kế hoạch, M&A, pha loãng, lãnh đạo chủ chốt, rủi ro pháp lý nặng, quyết định lãi suất của Fed.
- **P2**: cổ tức, giao dịch cổ đông, hợp đồng, xử phạt, lãnh đạo khác, chính sách có từ khóa ngành.
- **P3**: thủ tục, quản trị, trái phiếu, giao dịch với bên liên quan.

Chiều tác động là trường riêng. Cổ tức, báo cáo tài chính, kế hoạch để "chưa rõ" vì chưa đọc được số. Tin nghiêng tích cực luôn kèm câu "không phải khuyến nghị mua". Phân loại không tạo tín hiệu mua và không đổi điểm cổ phiếu.

## 6. Chống trùng và bản sửa đổi

- **Cùng một tin trên nhiều nguồn.** VNDirect ghi lại đường dẫn gốc (`tintuc-645517`, `hsx.vn/.../2522861`), nên tin VNDirect được gắn vào tin của sở theo mã tin, không đoán. Không có mã gốc thì chỉ gắn khi cùng mã cổ phiếu, khác họ nguồn, cách nhau ≤ 36 giờ và tiêu đề giống ≥ 60%.
- **Không gộp nhầm.** Hai tin của cùng công ty trên cùng một nguồn luôn là hai sự kiện, kể cả khi tiêu đề giống hệt (ví dụ hai nghị quyết HĐQT trong một ngày).
- **Nguồn bổ sung đến trước.** Sự kiện tạo từ VNDirect được ghi "chưa xác minh". Khi tin của sở đến, sự kiện nhận giờ đăng của sở và chuyển sang "đối chiếu".
- **Bản sửa đổi.** Tin có chữ "sửa đổi", "bổ sung", "đính chính", "thay thế" khớp với tin trước thì tăng phiên bản. Chỉ báo lại khi sự kiện là P1. Nguồn tự sửa chữ trong tiêu đề thì tăng phiên bản, không báo lại.
- **Cảnh báo** có khóa (sự kiện, phiên bản). Máy gửi email đánh dấu theo khóa này và theo mã tin VNDirect cũ, nên hai đường không gửi trùng.

## 7. Lịch kinh tế và chênh lệch so với kỳ vọng

- **Chỉ tiêu:** FOMC (biên trên lãi suất mục tiêu), CPI m/m và y/y, CPI lõi m/m, việc làm phi nông nghiệp, tỷ lệ thất nghiệp, GDP, thu nhập và chi tiêu cá nhân (PCE).
- **Giờ công bố:** lưu theo UTC, đổi từ giờ New York có tính giờ mùa hè. FOMC lấy 14:00 ngày họp cuối. Dòng biểu quyết bằng văn bản và họp bất thường bị loại.
- **Lịch hiện có:** FOMC đến hết 2027; GDP quý 3 (lần 3) và PCE tháng 11 lúc 13:30 UTC ngày 23/12/2026 theo lịch BEA. CPI và việc làm chưa có lịch, vì lịch BLS trả 403.
- **Số thực tế:** FOMC đọc từ thông cáo trên RSS của Fed. CPI và việc làm đọc từ API BLS lúc 13:35 và 21:00 UTC.
  - Số đầu tiên là **Actual**. Số khác về sau là **Revised**, lưu riêng, giữ số công bố lần đầu; mỗi phiên bản có giờ ghi.
  - **Previous** là số của kỳ trước trong cùng chuỗi.
- **Kỳ vọng (Consensus):**
  - chỉ nhận khi có tên nguồn và đường dẫn, ghi trước giờ công bố và trước khi có số thực tế; mọi phiên bản đều được giữ;
  - dự báo của công ty chứng khoán chưa xác minh bị từ chối;
  - hệ thống **không tự tạo kỳ vọng**.
- **Surprise** chỉ tính khi có kỳ vọng hợp lệ. Hiện **chưa có nguồn kỳ vọng hợp lệ** miễn phí, nên ô kỳ vọng và chênh lệch để trống, có ghi lý do.
- Lịch hiển thị trên trang Tổng quan ("Sổ sự kiện & lịch kinh tế") và công khai ở `/cal`.

## 8. Số liệu chạy thật

Thời gian đo: từ 10:43 đến 11:51 giờ Việt Nam ngày 21/12/2026. Chỉ tính tin mới; tin nạp bổ sung không vào phép đo (lần chạy đầu nạp 128 tin có sẵn).

### 8.1 Độ trễ (giây)

| Nhóm | n | Công bố → tiếp nhận: trung vị | P95 | Tiếp nhận → phân loại | Phân loại → cảnh báo | Công bố → cảnh báo: trung vị / P95 |
|---|---|---|---|---|---|---|
| HOSE | 7 | 20 | 58 | 0 | 0 | 51 / 58 (n = 4) |
| VNDirect (tin HNX, UPCoM) | 6 | 2.123 | 2.633 | 0 | 0 | 1.793 (n = 1) |
| Tất cả | 13 | 59 | 2.549 | 0 | 0 | 53 / 1.447 (n = 5) |
| P1 | 4 | 51 | 58 | 0 | 0 | 51 / 58 |
| P2 | 2 | 2.033 | 2.249 | 0 | 0 | 1.793 (n = 1) |
| P3 | 7 | 713 | 2.621 | 0 | không cảnh báo | |

Phân loại và tạo cảnh báo chạy ngay trong lần tiếp nhận, nên dưới 1 giây. Độ trễ còn lại nằm ở khoảng cách giữa hai lần đọc (1 phút) và ở nguồn. Với HNX, gần như toàn bộ 30–40 phút là độ trễ của chính VNDirect: lúc 11:03, tin mới nhất trên VNDirect mang giờ 10:31.

Công bố → email (tin cần gửi ngay, giờ gửi do máy gửi email báo lại): n = 1, 44 giây. Các tin P1 còn lại thuộc mã vốn hóa nhỏ, không có trong danh sách theo dõi, nên được dồn vào bản tổng kết theo lịch 15 phút, không gửi ngay.

Tất cả tin trong phép đo có giờ đăng đến từng giây.

### 8.2 Độ phủ

| Nguồn | Tin trên danh sách của sở | Có trong sổ trước lúc đối chiếu | Bỏ sót | Độ phủ |
|---|---|---|---|---|
| HOSE (đối chiếu 11:50, tin đăng trước 11:40) | 7 | 7 | 0 | 100% |
| HNX | chưa kết nối được (lỗi 526) | | | chưa đo |

Đối chiếu chạy mỗi giờ ở phút 50 và chốt ngày lúc 23:40 (HOSE), 23:45 (HNX). Tin bị sót được nạp bù, đánh dấu bổ sung và không vào phép đo độ trễ. Số mẫu của một buổi sáng còn nhỏ; số chốt nhiều ngày xem ở `/stats`.

### 8.3 Cảnh báo

Đã tạo 5 cảnh báo, có 1 email gửi ngay, 4 cảnh báo chờ bản tổng kết. Nghi trùng: 0 (hai cảnh báo khác sự kiện nhưng cùng mã, cách nhau dưới 36 giờ, tiêu đề giống từ 60% trở lên), tức **0%**. Hai nghị quyết HĐQT cùng công ty trong cùng ngày vẫn được tính là hai sự kiện.

### 8.4 Hoạt động của bộ thu thập

Từ 10:43 đến 11:50 có 68 lần chạy liên tiếp, không thiếu phút nào. Thời gian thực trung vị 0,49 giây mỗi lần; không lần nào hỏng cả lượt. 6 lần có lỗi một nguồn (HNX, 526); các nguồn khác vẫn đọc bình thường. Trang `/health` công khai hiển thị tình trạng này.

## 9. Tồn đọng

1. **HNX và UPCoM chưa đạt mục tiêu độ trễ.**
   - Cloudflare từ chối kết nối tới `hnx.vn` với lỗi 526: máy chủ HNX không gửi chứng chỉ trung gian "GlobalSign GCC R3 EV TLS CA 2025". Trình duyệt tự tải bù được chứng chỉ này, Cloudflare thì không. Đã thử HTTP (tự chuyển sang HTTPS) và các tên miền con; tất cả đều lỗi.
   - Tin HNX và UPCoM hiện đến qua VNDirect, trễ khoảng 30 phút so với giờ đăng của HNX.
   - Bộ thu thập vẫn thử HNX trực tiếp mỗi giờ. Khi HNX sửa chứng chỉ, nó tự đọc trực tiếp, và tin VNDirect tự gắn vào tin gốc.
   - Hướng xử lý, cần anh/chị chọn: (a) báo HNX bổ sung chứng chỉ trung gian; (b) viết lớp TLS riêng trong Worker để tự kiểm chứng chuỗi chứng chỉ, khối lượng lớn, phải thử kỹ với giới hạn 10 ms CPU.
2. **Độ phủ HNX** chưa đo độc lập được, vì đối chiếu với VNDirect là so một nguồn với chính nó. Đối chiếu HNX cuối ngày đã sẵn, sẽ chạy khi kết nối được.
3. **Lịch CPI và việc làm** chưa có, vì BLS trả 403 với máy. Census cũng 403. Số thực tế vẫn đọc được qua API BLS.
4. **Chưa có nguồn kỳ vọng hợp lệ miễn phí**, nên chưa tính Surprise. Đường nhập kỳ vọng có nguồn (`/cal/cons`) đã có trong kho nhưng chưa mở ra ngoài.
5. **Số thực tế GDP và PCE** của BEA cần khóa API (miễn phí, phải đăng ký). Hiện chỉ có lịch.
6. **`t.signal`** chưa nối với bộ tín hiệu hằng ngày; việc này nên làm cùng 2D.
7. **UBCKNN, Bộ Tài chính, Ngân hàng Nhà nước, trang quan hệ nhà đầu tư** chưa đưa vào (lý do ở mục 3).
8. **Độ chính xác giờ đăng.** HNX chỉ ghi đến phút (`prec: min`). HOSE và VNDirect ghi đến giây.
9. **Thời gian đo mới vài giờ trong một ngày giao dịch.** Nên xem lại số `/stats` sau 5 ngày làm việc trước khi chốt.

## 10. Chi phí vận hành

Ước tính theo mức chạy thật trong ngày đầu. Giới hạn là của gói miễn phí.

| Hạng mục | Mỗi ngày | Giới hạn miễn phí | Ghi chú |
|---|---|---|---|
| Lượt chạy theo lịch, lượt gọi Worker và Durable Object | khoảng 2.900 (1.440 lịch + 1.440 gọi kho + lượt xem công khai) | 100.000 lượt | |
| Lượt gọi ra nguồn | khoảng 3.000–3.500 | không giới hạn theo ngày; 50 mỗi lần chạy (bộ thu thập tự giữ ≤ 40) | |
| CPU mỗi lần chạy | phần lớn là chờ mạng; thời gian thực trung vị khoảng 0,5 giây | 10 ms CPU | chờ mạng không tính CPU |
| Thời lượng Durable Object | khoảng 1.440 × 0,5 giây × 128 MB ≈ 92 GB-giây | 13.000 GB-giây | |
| Dòng ghi SQLite | khoảng 5–15 nghìn | 100.000 | |
| Dòng đọc SQLite | dưới 1 triệu | 5 triệu | đường công khai đệm 60 giây, bỏ tham số truy vấn |
| Lưu trữ SQLite | vài MB mỗi tháng | 5 GB | nhật ký lần chạy giữ 14 ngày |
| Lượt ghi KV của trang | ≤ 300 (đẩy tối đa mỗi 5 phút khi có thay đổi) + xác nhận email | 1.000 | |
| GitHub Actions gửi email | thêm vài lượt mỗi ngày khi có tin cần gửi ngay | kho công khai: miễn phí | |

Tổng chi phí: **0 đồng**. Gói miễn phí của Cloudflare không có cách tính tiền vượt mức: vượt hạn mức thì yêu cầu bị từ chối, không phát sinh hóa đơn.

## 11. Mã nguồn thay đổi

| Tệp | Nội dung |
|---|---|
| `scheduler/events.js` (mới) | bộ đọc HOSE, HNX, VNDirect, RSS; phân loại; so khớp tin; thống kê độ trễ |
| `scheduler/calendar.js` (mới) | lịch FOMC, BEA, BLS; đổi múi giờ New York; số thực tế, số điều chỉnh; quy tắc kỳ vọng |
| `scheduler/store.js` (mới) | Durable Object `EventStore`: mốc đọc, bộ ngắt, sổ sự kiện, bản sửa đổi, cảnh báo, đẩy về trang, gọi gửi email, đối chiếu mỗi giờ và cuối ngày, `/health`, `/stats`, `/cal` |
| `scheduler/worker.js`, `scheduler/wrangler.toml` | một lịch mỗi phút, giữ lịch GitHub cũ; khai báo Durable Object SQLite |
| `functions/api/events.js` (mới) | nhận sổ sự kiện từ Worker, phục vụ trang đã đăng nhập, nhận xác nhận email |
| `alerts-run.js`, `.github/workflows/alerts.yml` | cảnh báo đọc từ sổ sự kiện; VNDirect chỉ còn là đường dự phòng khi sổ không cập nhật quá 10 phút |
| `.github/workflows/scheduler.yml` | nạp ALERT_TOKEN vào Worker từ GitHub Secrets |
| `app.js`, `index.html` | ô "Sổ sự kiện & lịch kinh tế" trên trang Tổng quan |
| `tests/events.test.js` (mới) | 14 ca kiểm thử 2C |

Không sửa tệp chấm điểm, định giá, tín hiệu hay backtest.

## 12. Bằng chứng kiểm thử

- Lượt kiểm thử cuối trên GitHub Actions: `50726723604`. Kết quả:
  - Node 85/85: 67 ca cũ, 4 ca tồn đọng 2B, 14 ca 2C;
  - gộp giá 18/18; bộ ngắt 27/27; đọc Cục Thống kê 30/30.
  - Tổng **160/160**.
- Các ca 2C dùng mẫu theo cấu trúc trang thật và SQLite trong bộ nhớ (`node:sqlite`). Chúng kiểm tra:
  - bộ đọc và giờ đăng, kể cả giờ HOSE ghi lệch;
  - phân loại 18 tình huống;
  - lần chạy đầu không cảnh báo;
  - tin mới, cảnh báo, gọi gửi một lần;
  - chống trùng hai chiều với VNDirect; không gộp hai nghị quyết;
  - bản sửa đổi;
  - phân trang sau gián đoạn 40 phút (120 tin, 3 trang);
  - bộ ngắt;
  - đối chiếu cuối ngày và mỗi giờ;
  - xác nhận email lặp lại không đổi kết quả;
  - múi giờ và lịch FOMC, BEA;
  - quy tắc kỳ vọng, Surprise, số điều chỉnh;
  - lịch GitHub giữ nguyên.
- Chạy thật cho thấy hai lỗi mà kiểm thử mẫu không bắt được, cả hai đã sửa và có ca kiểm thử:
  - giờ HOSE là giờ Việt Nam ghi như giờ UTC, làm độ trễ âm khoảng 7 giờ;
  - cú pháp sắp xếp của VNDirect phải dùng `~`.
- Vòng gửi email đã chạy thật:
  - Worker gọi `alerts.yml` (lượt `50725038970`);
  - máy gửi email đọc sổ sự kiện và gửi 1 email;
  - máy gửi email báo lại tin đã gửi, Worker ghi thời điểm gửi.

## 13. Trả lời các mục tồn đọng của 2B

| Yêu cầu | Đã làm |
|---|---|
| Bảng 26 lỗi CPI lịch sử | `docs/cpi-lich-su-2b.md`: kỳ, ngày đăng, số cũ, số đúng, nguyên nhân, câu gốc làm bằng chứng. 24 lỗi nằm ngoài cửa sổ 13 kỳ nên chưa từng vào dữ liệu; 12/2025 đã sửa (70,37 → 3,48); 06/2026 từng trống, nay là 4,69 |
| Mọi mô-đun chấm điểm, định giá, tín hiệu, backtest đều qua danh sách cách ly | Ca kiểm thử dò mã nguồn: chỉ `app.js`, `market-brief.js`, `run-signals.js` đọc số vĩ mô hoặc thị trường. Cả ba dừng khi thiếu danh sách cách ly (trang báo "tạm không dùng số vĩ mô"; bản tin bỏ mục vĩ mô; bộ tín hiệu báo lỗi). Backtest nằm trong `run-signals.js` |
| PIT phân biệt dữ liệu đã làm sạch với dữ liệu thật sự có tại từng thời điểm | `dq.js`: `pitAsOf` là số thật sự có tại thời điểm, dùng cho backtest; `pitClean` là số đã sửa nhìn lại; `pitVersions` liệt kê từng phiên bản kèm trạng thái. Có ca kiểm thử |
| Vì sao đường Ngân hàng Nhà nước qua máy chủ trang không có bộ ngắt | Đường này dùng `Get-Src -Own` và được miễn bộ ngắt vì là máy chủ của chính mình, nên lỗi của trang Ngân hàng Nhà nước phía sau bị coi như lỗi tạm và bị gọi lại liên tục. Đã bỏ miễn trừ (chỉ còn miễn lỗi 401 của chính trang). `functions/api/sbv.js` có thêm bộ ngắt cho từng trang con theo loại lỗi (403: 6 giờ; 404: 24 giờ; sai cấu trúc: 3 giờ; 429: theo Retry-After, ít nhất 1 giờ; lỗi khác: 30 phút), chỉ lưu đệm trang đọc được, và đếm cả lượt lỗi khi giãn cách |
| Mọi đường kết nối có giới hạn và xử lý lỗi | Đường dữ liệu hằng ngày: bộ ngắt chung. Đường Ngân hàng Nhà nước: như trên. Bộ thu thập 2C: bộ ngắt riêng từng nguồn, tối đa 40 lượt gọi mỗi lần chạy, hết thời gian chờ 20 giây |
| Không đổi công thức chấm điểm | Không đổi |
| Backlog dữ liệu thiếu trước Giai đoạn 3 | `docs/backlog-du-lieu.md` |
| Tiếp tục theo dõi FRED, liên ngân hàng, lãi suất điều hành, lãi suất huy động, OMO | Bảng theo dõi trong `docs/backlog-du-lieu.md`; tình trạng nguồn ghi trong báo cáo chất lượng dữ liệu hằng ngày |
| Chưa dùng OMO bơm/hút ròng khi chưa đủ dữ liệu đáo hạn | OMO chỉ hiển thị. Ca kiểm thử bảo đảm không có trường ròng nào được tính; ghi chú "đủ lịch sử nhưng chưa tính bơm/hút ròng (chờ đối chiếu số đáo hạn)" |

Chưa triển khai 2D, 2E hay Giai đoạn 3.
