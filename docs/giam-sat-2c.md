# Giám sát Giai đoạn 2C (sau nghiệm thu sơ bộ phần kỹ thuật)

Lập ngày 21/12/2026, cập nhật tiếp theo từng ngày giao dịch. Báo cáo trả lời ba nhóm yêu cầu của biên bản nghiệm thu sơ bộ:

1. giám sát 5 ngày giao dịch;
2. nguồn HNX;
3. lịch kinh tế và kỳ vọng.

Chưa triển khai 2D, 2E hay Giai đoạn 3.

## 1. Giám sát

### 1.1 Cách đo (đã triển khai, chạy thật từ 21/12)

**Các mốc thời gian của mỗi sự kiện**, đo riêng từng mốc:

| Mốc | Trường | Cách lấy |
|---|---|---|
| Công bố | `t.pub` | giờ đăng của sở (HOSE đến giây; HNX đến phút); chỉ có nguồn bổ sung thì lấy giờ của nguồn đó, ghi "chưa xác minh" |
| Tiếp nhận | `t.ingest` | lúc bộ thu thập ghi tin |
| Phân loại | `t.classify` | |
| Hiển thị trên website | `t.site` (mới) | lúc sổ sự kiện có tin này được đẩy thành công lên `vietstride.pages.dev/api/events`. Trang Tổng quan tự đọc lại mỗi 5 phút khi đang mở |
| Tạo cảnh báo | `t.alert` | |
| Gửi email | `t.sent` | giờ gửi do máy gửi email báo lại (ghi một lần, xác nhận lặp lại không đổi) |

**Các khoảng thời gian được tính:** công bố → tiếp nhận, tiếp nhận → phân loại, phân loại → cảnh báo, công bố → cảnh báo, tiếp nhận → website, công bố → website, cảnh báo → email, công bố → email. Mỗi khoảng có n, trung vị và P95.

**Các nhóm được tính:** tất cả; theo nguồn; theo mức (P1, P2, P3); theo **nguồn × mức**; theo loại sự kiện.

**Bỏ sót theo nguồn × mức.** Mỗi giờ (phút 50) và lúc chốt ngày (23:40), danh sách của sở được đối chiếu với sổ. Tin chỉ có được nhờ đối chiếu là tin bị sót; chúng được nạp bù và đánh dấu `bfWhy = doi-chieu`. Tỷ lệ bỏ sót bằng số tin bị sót chia cho tổng số tin nhận trực tiếp và tin bị sót của cùng nguồn, cùng mức.

**Tin nạp lịch sử không vào phép đo**, gồm tin của lần chạy đầu, tin của nguồn mới thêm và tin nạp nhờ đối chiếu. Tin đến trễ do gián đoạn vẫn được đo nhưng có cờ `gap`.

**Cảnh báo trùng theo nguồn, theo mức và theo nguồn × mức:** hai cảnh báo khác sự kiện nhưng cùng mã, cách nhau dưới 36 giờ, tiêu đề giống từ 60% trở lên.

**Bảng theo ngày** (`/daily`, công khai): mỗi ngày lúc 00:05 giờ Việt Nam, bộ thu thập chốt số đo của ngày hôm trước (đủ 1.440 phút) và tài nguyên tự đo của ngày đó.

**Tài nguyên.** Có hai nguồn số liệu, không dùng ước tính:

- **Tự đo trong mỗi lần chạy:** số dòng SQLite đọc và ghi (theo con trỏ của Cloudflare), số lượt gọi ra ngoài, thời gian thực.
- **Số của Cloudflare:** quy trình "Tài nguyên Cloudflare" (`.github/workflows/cf-usage.yml`, chạy 00:30 hằng ngày hoặc bấm tay) đọc GraphQL Analytics API cho:
  - Worker: lượt gọi, CPU P50/P99, lỗi;
  - Durable Object: lượt gọi, CPU, thời gian thực, GB-giây, dòng đọc/ghi, dung lượng SQLite;
  - KV: lượt đọc/ghi, dung lượng;
  - Pages Functions.

  Công cụ tự dò cấu trúc dữ liệu (introspection), nên không phải đoán tên trường.

### 1.2 Số đo ngày 21/12 (ngày đầu, 10:43–14:17 giờ Việt Nam)

| Nguồn × mức | n | Công bố → tiếp nhận: trung vị | P95 | Bỏ sót (đối chiếu) | Cảnh báo trùng |
|---|---|---|---|---|---|
| HOSE, tất cả | 19 | 20 giây | 54 giây | 0 | 0 |
| HOSE P1 | 4 | 51 giây | 58 giây | 0/4 | 0/4 |
| HOSE P2 | 2 | 27 giây | 47 giây | | 0/1 |
| HOSE P3 | 13 | 17 giây | 40 giây | | không cảnh báo |
| VNDirect (tin HNX, UPCoM), tất cả | 13 | 41 phút | 2,4 giờ | chưa đo được (HNX chưa kết nối) | 0/1 |
| VNDirect P2 | 6 | 1,7 giờ | 2,2 giờ | | |
| VNDirect P3 | 7 | 33 phút | 2,0 giờ | | |

- **Phân loại và tạo cảnh báo:** dưới 1 giây sau khi tiếp nhận.
- **Cảnh báo → email:** 23 giây. **Công bố → email:** 44 giây (n = 1).
- **Công bố → website:** mốc mới, bắt đầu có số từ các tin sau 14:20; sẽ có trong bảng ngày 22/12.
- **Độ phủ HOSE:** 100% ở các lượt đối chiếu trong ngày.

**Nhận xét:**

- HOSE đạt mục tiêu với khoảng cách lớn: trung vị dưới 1 phút.
- HNX qua VNDirect không đạt và trễ hơn ước tính trong báo cáo nghiệm thu: P95 khoảng 2 giờ, không phải khoảng 44 phút như số buổi sáng. Có tin được VNDirect đăng lại sau khi sở đăng hơn 2 giờ. Vì vậy cần xử lý HNX (mục 2).

### 1.3 Tài nguyên Cloudflare thật

**Đo bằng GraphQL Analytics, 21/12, từ khi chạy (10:43) đến 14:14 giờ Việt Nam:**

| Hạng mục | Thực đo | Quy ra ngày | Hạn mức miễn phí | Ghi chú |
|---|---|---|---|---|
| Lượt gọi Worker | 247 | khoảng 1.700 | 100.000 | |
| CPU mỗi lượt gọi Worker | P50 0,59 ms, P99 2,3 ms, tối đa 2,7 ms | | 10 ms | |
| Lượt gọi Durable Object | 225 | khoảng 1.500 | tính chung trong 100.000 lượt | |
| CPU mỗi lượt gọi Durable Object | P50 13 ms, P99 37 ms | | | Durable Object tính theo thời lượng (GB-giây), không theo giới hạn 10 ms của Worker |
| Thời lượng Durable Object | 547 GB-giây | khoảng 3.750 GB-giây | 13.000 GB-giây | **ước tính cũ 92 GB-giây là sai** (mục 1.4) |
| Dòng SQLite đọc | 86.131 | khoảng 590.000 | 5.000.000 | |
| Dòng SQLite ghi | 2.711 | khoảng 18.600 | 100.000 | |
| Dung lượng SQLite | 0,37 MB | | 5 GB | |
| Lượt gọi Pages Functions | 384 | khoảng 2.600 | tính chung trong 100.000 lượt | |
| Lượt ghi KV (cả trang dùng chung) | 6 đến 45 lượt mỗi giờ | cần theo dõi | 1.000 lượt ghi | xem mục 1.4 |

**Chi phí: 0 đồng.** Gói miễn phí không tính tiền vượt mức; vượt hạn mức thì yêu cầu bị từ chối.

### 1.4 Phát hiện từ số đo thật: bộ hẹn giờ chờ giữ Durable Object hoạt động

Thời gian thực của mỗi lượt gọi Durable Object có trung vị 20,3 giây, trong khi phần việc tự đo chỉ khoảng 0,5 giây. Hai mươi giây khớp với thời gian chờ tối đa `AbortSignal.timeout(20000)` dùng khi gọi ra ngoài. Bộ hẹn giờ đó không được hủy khi yêu cầu xong, nên nó giữ đối tượng hoạt động thêm khoảng 20 giây mỗi phút và làm tăng thời lượng tính phí.

**Đã sửa:** dùng bộ hẹn giờ được hủy ngay khi có phản hồi. Bản sửa xuất bản lúc 14:21.

**Đo lại sau bản sửa:** số của Cloudflare chia theo giờ (giờ UTC):

| Giờ (UTC) | Thời gian thực mỗi lượt gọi Durable Object, trung vị / P99 | Thời lượng (GB-giây) | Dòng đọc | Dòng ghi |
|---|---|---|---|---|
| 04:00–05:00 (trước sửa) | 20,3 giây / 20,8 giây | 156,1 | 22.644 | 388 |
| 05:00–06:00 (trước sửa) | 20,3 giây / 20,7 giây | 156,2 | 20.665 | 184 |
| 06:00–07:00 (trước sửa) | 20,3 giây / 21,2 giây | 156,3 | 21.637 | 383 |
| 07:00–08:00 (sửa lúc 07:21) | 1,3 giây / 20,6 giây | 53,4 | 33.484 | 558 |
| 08:00–08:16 (sau sửa) | 0,36 giây / 1,4 giây | 1,24 | 8.757 | 85 |

Thời lượng giảm từ 156 GB-giây mỗi giờ xuống khoảng 4,7 GB-giây mỗi giờ. Quy ra ngày là khoảng 110 GB-giây, so với khoảng 3.750 trước khi sửa và hạn mức 13.000.

Cũng từ số đo thật: KV (cả trang dùng chung) có tới 45 lượt ghi trong giờ cao nhất. Vì vậy chu kỳ đẩy sổ sự kiện được giữ ở tối đa 5 phút, không rút xuống 3 phút như đã thử, để không chạm hạn mức 1.000 lượt ghi mỗi ngày. Công bố → website vì thế có thể thêm tới 5 phút; tin cần gửi ngay vẫn được đẩy ngay.

Số dòng đọc của giờ 07:00 tăng do lượt đối chiếu mỗi giờ và bảng thống kê; vẫn khoảng 1/7 hạn mức nếu duy trì cả ngày.

### 1.5 Năm ngày giao dịch tới

| Ngày | Việc |
|---|---|
| 22–26/12 | Bộ thu thập chạy liên tục. 00:05 chốt bảng ngày (`/daily`); 00:30 quy trình "Tài nguyên Cloudflare" ghi số của Cloudflare |
| 27/12 hoặc 28/12 | Tổng hợp 5 ngày theo nguồn × mức: trung vị, P95, n, độ phủ, tỷ lệ bỏ sót, cảnh báo trùng, các mốc website và email, tài nguyên thật. Ghi tiếp vào báo cáo này |

Theo dõi riêng những điểm sau:

- tỷ lệ bỏ sót của HOSE vào giờ cao điểm cuối ngày (16–18h, khi doanh nghiệp đăng báo cáo);
- số mẫu P1 và số email (hiện còn ít);
- CPU P99 của Durable Object;
- lượt ghi KV khi ngày có nhiều tin.

## 2. Nguồn HNX

### 2.1 Phương án A: báo HNX sửa chứng chỉ

- Bản nháp thư nằm ở [docs/thu-bao-hnx.md](thu-bao-hnx.md), kèm bằng chứng kiểm tra và cách sửa. Anh/chị tự gửi; hệ thống không gửi.
- Không tự xây lớp TLS, không tắt xác minh chứng chỉ.
- VNDirect giữ làm nguồn dự phòng.
- Bộ thu thập thử HNX trực tiếp mỗi giờ, nên khi HNX sửa xong nó tự đọc lại và tin VNDirect tự gắn vào tin gốc.

### 2.2 Khảo sát nguồn thay thế

Kiểm tra từ máy cục bộ (Việt Nam) và từ máy chủ GitHub Actions (Mỹ, quy trình "Khảo sát nguồn").

| Nguồn | Truy cập | Có tin công bố HNX/UPCoM, giờ đăng | Điều khoản, robots | Đánh giá |
|---|---|---|---|---|
| UBCKNN, hệ thống công bố thông tin (`congbothongtin.ssc.gov.vn`) | không kết nối được từ cả hai nơi | | | không dùng được hiện nay; nên hỏi UBCKNN về kênh dữ liệu chính thức |
| UBCKNN, trang chính (`ssc.gov.vn`) | tải được | tin của Ủy ban, không phải danh sách công bố của doanh nghiệp | | không thay được |
| VSDC (`vsd.vn`, `vsdc.vn`) | `vsd.vn` lỗi chứng chỉ (sai tên miền); `vsdc.vn` chuyển hướng | thông báo quyền, không phải công bố thông tin | | không thay được |
| CafeF | tải được, RSS có | tin thị trường, không phải danh sách công bố; tin HNX rất ít | robots cho phép; dùng lại phải ghi nguồn | không thay được |
| Vietstock | tải được | có mục công bố HNX/UPCoM nhưng danh sách tải bằng mã trang, có phần cần đăng nhập | robots chặn `/export`; trang điều khoản 404 | chưa đủ căn cứ pháp lý để đọc tự động |
| FireAnt | | | robots chặn `/api/` | không dùng |
| `banggia.hnx.vn` | tải được, chứng chỉ đúng | chỉ là bảng giá | | không có tin công bố |
| VNDirect (đang dùng) | tải được | có, giữ mã tin gốc của HNX | robots cho phép | dùng tiếp làm dự phòng; trễ 30 phút đến hơn 2 giờ |

**Kết luận:** chưa có nguồn thay thế nào vừa được phép đọc tự động vừa có danh sách công bố HNX/UPCoM nhanh hơn VNDirect. Hướng thực tế nhất vẫn là HNX sửa chứng chỉ. Hướng thứ hai là xin phép một bên cung cấp dữ liệu, ví dụ Vietstock hoặc một công ty chứng khoán, bằng văn bản.

## 3. Lịch kinh tế và kỳ vọng

### 3.1 Đã triển khai

**Ba loại số, lưu riêng:**

- **Số công bố lần đầu (`actual`):** chỉ ghi khi bắt được trong 6 giờ sau giờ công bố theo lịch. Với BLS chưa có lịch, chỉ ghi khi kỳ mới xuất hiện giữa hai lần đọc.
- **Số điều chỉnh (`revised`, kèm thời điểm).**
- **Số hệ thống tiếp nhận lần đầu (`first`, kèm thời điểm).**

Mỗi phiên bản trong `vers` có nhãn `cong-bo-lan-dau`, `dieu-chinh` hoặc `lan-dau-tiep-nhan`. Hệ thống bắt đầu theo dõi muộn thì `actual` để trống, có ghi chú, và không lấy số đã có thể bị điều chỉnh thay vào. Surprise chỉ tính trên số công bố lần đầu.

**Quyết định ngoài lịch:**

- Thông cáo FOMC của Fed nằm ngoài lịch họp đã công bố thì tạo mục lịch riêng, đánh dấu `unscheduled`, lấy số thực tế từ thông cáo và báo P1 gửi ngay.
- Fed được đọc mỗi 2 phút, trước đây là 5 phút.
- Mỗi thông cáo chỉ được đọc một lần.
- Phía Việt Nam: tin chính sách P1 (lãi suất điều hành, room tín dụng…) trên Báo Chính phủ được báo gửi ngay. Ngân hàng Nhà nước vẫn chưa đọc được trực tiếp (tường lửa).

**BEA API:**

- Mã đọc GDP thực (bảng T10101), PCE và PCE lõi theo tháng (bảng T20807) đã sẵn, có kiểm thử.
- Mã chỉ gọi BEA khi Worker có khóa `BEA_KEY`, trong 6 giờ sau giờ công bố, tối đa mỗi 5 phút.
- Với GDP lần 2 và lần 3: số trùng với lần trước có thể là BEA chưa cập nhật, nên chỉ ghi số trùng sau 2 giờ.
- Tên bảng, dòng và cấu trúc trả về viết theo tài liệu BEA nhưng **chưa thử với khóa thật**. Nếu cấu trúc khác, hệ thống báo lỗi ở `/health` và không đoán.

### 3.2 Phương án đăng ký BEA API miễn phí

- Đăng ký tại `https://apps.bea.gov/API/signup/`: tên, email, đồng ý điều khoản; khóa 36 ký tự được gửi qua email. Trang không ghi giá; đây là đăng ký tự phục vụ.
- Việc tạo tài khoản và nhận khóa là của anh/chị.
- Sau khi có khóa, thêm secret `BEA_KEY` vào kho GitHub (Settings → Secrets → Actions). Lần xuất bản bộ hẹn giờ tiếp theo tự nạp khóa vào Worker (bước đã thêm vào `scheduler.yml`); không ai phải dán khóa vào mã.
- Lần công bố gần nhất để thử là GDP quý 3 (lần 3) và PCE tháng 11, 13:30 UTC ngày 23/12/2026.
- Giới hạn lượt gọi và điều khoản nằm trong tệp PDF của BEA mà công cụ chưa đọc được; cần xem khi đăng ký. Mức gọi của hệ thống rất thấp: vài lượt mỗi lần công bố.

### 3.3 Nguồn Consensus

| Nguồn | Có Consensus? | Truy cập tự động | Kết luận |
|---|---|---|---|
| Trading Economics | có lịch và dự báo, có API trả phí | trang điều khoản trả 404; robots.txt và trang chính chặn máy (403) | không dùng miễn phí; muốn dùng phải mua API và đọc hợp đồng |
| Investing.com | có | chặn máy bằng trang kiểm tra (403) từ cả Việt Nam và Mỹ | không dùng: phải lách kiểm tra chống máy |
| Forex Factory (kể cả tệp JSON `nfs.faireconomy.media`) | có cột "forecast", không ghi rõ ai lập | cả trang và tệp JSON đều chặn máy bằng trang kiểm tra (403); không thấy điều khoản cho phép dùng lại | không dùng |
| Philadelphia Fed, Survey of Professional Forecasters | khảo sát chuyên gia thật, công khai, tải được | miễn phí | hợp lệ, nhưng theo quý và theo năm, không phải kỳ vọng cho từng lần công bố tháng; có thể dùng làm "kỳ vọng dài hạn" có ghi rõ |
| Cleveland Fed Inflation Nowcasting | không: là dự báo bằng mô hình (CPI, CPI lõi, PCE, PCE lõi), cập nhật mỗi ngày làm việc | trang mở được; chưa tìm thấy đường tải dữ liệu | không phải Consensus; nếu dùng phải gắn nhãn "mô hình" và không tính Surprise |
| Atlanta Fed GDPNow | dự báo GDP bằng mô hình | chưa đọc được nội dung | như trên |
| Econoday, Bloomberg, Reuters, WSJ | có | trả phí hoặc cần thỏa thuận | ngoài phạm vi miễn phí |

**Kết luận:** chưa có nguồn Consensus miễn phí nào được phép đọc tự động, nên hệ thống tiếp tục không tính Surprise và không tự tạo Consensus. Có hai hướng hợp lệ:

- **(a)** Anh/chị tự nhập kỳ vọng kèm nguồn và đường dẫn, trước giờ công bố. Kho đã có hàm nhận kỳ vọng với các quy tắc này, nhưng chưa mở ra giao diện.
- **(b)** Mua API của Trading Economics hoặc nhà cung cấp khác. Việc này phát sinh chi phí, cần anh/chị duyệt.

### 3.4 Kỳ vọng lãi suất Fed (CME FedWatch)

- **FedWatch:** trang và API của CME không kết nối được từ cả Việt Nam và Mỹ (máy chủ CME đóng kết nối), nên chưa đọc được điều khoản. FedWatch API là sản phẩm dữ liệu của CME; theo hiểu biết chung là trả phí, nhưng chưa xác minh được trong lần khảo sát này. Không đọc trang FedWatch tự động.
- **Atlanta Fed Market Probability Tracker:** cơ quan nhà nước, miễn phí; robots.txt cho phép trang này. Công cụ tính xác suất từ quyền chọn trên lãi suất SOFR. Dữ liệu trên trang tải bằng mã trang, chưa tìm thấy đường tải tệp. Đây là ứng viên tốt nhất cho kỳ vọng lãi suất từ thị trường; bước tiếp theo là tìm đường tải dữ liệu chính thức hoặc hỏi Atlanta Fed.
- **FRED:** không có giá hợp đồng tương lai lãi suất Fed (đây là dữ liệu của CME), nên không tự tính được xác suất từ nguồn miễn phí.
