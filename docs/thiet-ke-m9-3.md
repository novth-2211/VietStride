# Thiết kế M9-3 (bản nháp 7)

Cập nhật: 31/12/2026, sau khi đo lại trên bộ nhãn 2.3. **Chưa khóa phương pháp, chưa chạy kết quả tin nào, chưa đưa vào website.** m9-2 giữ nguyên.

## 1. Tóm tắt

| Yêu cầu bổ sung của bạn | Kết quả | Mục |
|---|---|---|
| 1. Đo lại cân bằng trên nhãn mới | Đã đo với nhãn 2.3 và vốn hóa 51003. Cả 4 nhóm chính đạt với hệ số phạt 0,25 | 3 |
| 2. Độ nhạy hệ số phạt khác ngành | Đã so 6 mức. Bạn đã chọn **0,25** ngày 30/12/2026 | 3.3 |
| 3. Vốn hóa 51003 theo thời điểm | Đã xác minh: đúng thời điểm, dùng được, kèm danh sách ngoại lệ | 3.4 |
| 4. Tám mã lệch vốn hóa | Đã có kết luận cho cả 8 mã | 3.4 |
| 5. Tin có nhiều nội dung | Đã có quy tắc và số đếm | 2.3 |
| 6. Hủy, đổi phương án sau công bố | Đã có quy tắc và số đếm | 2.4 |
| 7. Chiều dự đoán chỉ là giả thuyết | Đã ghi thành quy tắc | 4 |
| 8. Tiêu chuẩn công nhận ngoài mẫu | Đã viết | 6 |
| 9. Giải thích 5/20 và 0/20 | [Tài liệu riêng](giai-thich-m9-2-5-20-va-0-20.md) | |

**Chưa thể khóa:** nhãn đã sửa thành bản 2.3 sau khi hai nhóm không đạt ở lần chấm mù đầu. Phải chờ kết quả chấm mù lần 2 (mục 2.5).

**Điều cần biết khi khóa:** đề xuất kiểm định ngoài mẫu một lần duy nhất, **36 tháng sau ngày khóa**. Lúc đó cổ tức tiền mặt có đủ dữ liệu để kết luận. Rủi ro mới, cổ phiếu thưởng và phát hành thu tiền **có thể vẫn chưa kết luận được**, vì mỗi tháng có quá ít tin ở mã đủ thanh khoản.

## 2. Nhãn sự kiện

### 2.1 Phiên bản nhãn dùng để đo

- Bộ phân loại: `shadow/phan-loai.js`, phiên bản **2.3-shadow**, commit `471a5f9`, đã khóa.
- Bảng chuyển sang nhóm M9-3: `tools/m9-3-nhan.js`, phiên bản **nhap-4**, đã chốt trước khi bốc mẫu chấm lần 2.
- M9-3 chỉ dùng nhãn từ **tiêu đề**. Nhãn đọc từ PDF chưa dùng, vì ở lần đo mới nhất mức P1 từ PDF còn báo nhầm 8 lần so với 12 lần đúng.
- **Khác bản trước:** công văn, giấy phép của cơ quan quản lý và tin kết quả không còn được tính là tin mới; bộ 2.3 tách tốt hơn phát hành thu tiền với cổ tức, thưởng, ESOP và hoán đổi.
- **Chưa kiểm được:** 2.3 đưa thêm 143 dòng tin vào nhóm phát hành thu tiền. Tôi cố ý không đọc tiêu đề các tin này để giữ mẫu chấm lần 2 còn mù.
- Có phiên bản nhãn mới thì phải đo lại mục 2, 3 và 5 trước khi khóa.

### 2.2 Nhóm và số đếm

Dữ liệu 02/01/2024 – 25/12/2026, 35,7 tháng. "Dùng được" là mã đủ thanh khoản và tin chỉ có một nội dung trọng yếu.

| Mã | Nhóm chính | Lần đầu của chuỗi | Đủ thanh khoản | Dùng được | Cụm mỗi tháng, 5 phiên |
|---|---|---|---|---|---|
| R1 | Rủi ro mới hoặc nâng mức | 755 | 143 | 139 | 3,7 |
| C1 | Cổ tức tiền mặt | 2.634 | 573 | 553 | 15,0 |
| C2 | Cổ tức cổ phiếu, cổ phiếu thưởng | 591 | 346 | 314 | 8,4 |
| D1 | Phát hành thu tiền, kế hoạch | 264 | 154 | 147 | 4,1 |

- **Để riêng, chỉ thăm dò:** ESOP (307 tin dùng được), duy trì diện cũ (76), giải trình khắc phục (254), gỡ hoặc hạ mức (38), kết quả phát hành (582), chủ tịch và tổng giám đốc (204).
- **C2** gộp cổ tức bằng cổ phiếu với cổ phiếu thưởng, vì cả hai đều không thu tiền và chỉ chia nhỏ vốn. Vẫn báo riêng từng loại.
- 275 tin cổ tức của mã thanh khoản không nói rõ loại. Chúng cần đọc PDF; chưa đọc được thì không dùng.

**Lần đầu của chuỗi.** Nghị quyết, giấy phép, ngày chốt của cùng một đợt là một sự kiện. Tin cùng mã, cùng nhóm, cách tin trước không quá số phiên dưới đây thì thuộc chuỗi cũ:

| Nhóm | Số phiên | Lý do |
|---|---|---|
| R1 | 20, và cùng bậc xử lý | Lên bậc nặng hơn luôn là tin mới |
| C1 | 40 | Một đợt thường gồm nghị quyết rồi ngày chốt trong vài tuần. Khoảng cách trên 60 phiên thường là đợt khác |
| C2, D1 | 120 | Thủ tục xin phép kéo dài nhiều tháng |

Các số này chọn theo phân bố khoảng cách giữa các tin, không xem giá.

### 2.3 Tin có nhiều nội dung

Quy tắc định trước, áp dụng theo thứ tự:

1. Xét **cùng mã, cùng phiên phản ứng**: gồm nhiều nội dung trong một tiêu đề và nhiều tin riêng ra cùng phiên.
2. Nội dung trọng yếu gồm: rủi ro, phát hành thu tiền, cổ phiếu thưởng, cổ tức tiền mặt, mua bán sáp nhập, báo cáo tài chính, kế hoạch, lãnh đạo chủ chốt, gỡ cảnh báo.
3. **Có từ hai nhóm trọng yếu trở lên: không đưa vào phép so chính**, vì không biết giá phản ứng với nội dung nào.
4. Phép so phụ: đưa các tin đó trở lại, mỗi tin vào **một** nhóm theo thứ tự ở điểm 2. Kết quả đổi chiều thì không công nhận.
5. Tin trọng yếu ra **sau** đó trong cửa sổ chỉ được đánh dấu, **không** dùng để loại sự kiện. Loại theo việc xảy ra sau là dùng thông tin tương lai.

Mức mất mẫu nhỏ: R1 4/143, C1 20/573, C2 32/346, D1 7/154. Trường hợp hay gặp nhất là trả cổ tức bằng cả tiền và cổ phiếu.

*Hạn chế: số này đếm theo tiêu đề. Nghị quyết đại hội nhiều nội dung cần đọc PDF mới tách được.*

### 2.4 Thay đổi trọng yếu sau công bố đầu tiên

| Loại | Ví dụ | Số tin | Xử lý |
|---|---|---|---|
| Hủy, tạm dừng, không thông qua | HSL tạm dừng chào bán riêng lẻ; VTZ rút hồ sơ chào bán | 40 | **Sự kiện mới, nhóm riêng** |
| Đổi phương án: tỷ lệ, giá, khối lượng | HTN sửa phương án chào bán | 43 | **Sự kiện mới, nhóm riêng** |
| Đổi lịch, gia hạn | VOS đổi ngày chốt cổ tức | 137 | Ghi vào chuỗi, không phải sự kiện mới |
| Đính chính, thay thông báo cũ | ICT đính chính nội dung chi trả cổ tức | 82 | Ghi vào chuỗi, không phải sự kiện mới |

1. Tin hủy **không bao giờ** được tính vào nhóm gốc. "Tạm dừng phát hành" không phải "phát hành".
2. Sự kiện gốc **vẫn giữ** trong mẫu, dù sau đó bị hủy. Bỏ nó đi là dùng thông tin tương lai.
3. Phép so phụ: cắt cửa sổ của sự kiện gốc ở phiên liền trước tin hủy hoặc đổi. Ảnh hưởng nhỏ: 37 thay đổi rơi vào cửa sổ 20 phiên và 14 vào cửa sổ 5 phiên, tính cả đổi lịch và đính chính.
4. Hủy và đổi phương án ở mã thanh khoản mới có 56 tin trong ba năm. **Chỉ mô tả, không kiểm định.**

### 2.5 Điều kiện nhận bộ nhãn

- Dùng **tập kiểm định mù** tạo ở luồng riêng, 100 tin mỗi nhóm chính và 100 tin bị loại.
- Ít nhất **95/100 đúng** ở từng nhóm chính. Lỗi đảo ngược ý nghĩa ở nhóm chính phải bằng 0.
- **11 trong 560 tin của tập này phải bỏ ra khi chấm nhãn M9-3**, vì tôi đã đọc tiêu đề của chúng lúc sửa bảng chuyển. Tôi phát hiện sau khi sửa, chưa xem đáp án nào.
- Không dùng tin trong tập này để chỉnh quy tắc. Nhãn chưa đạt thì sửa, rồi đo trên tập mới.

**Kết quả lần 1** (nhãn 2.2, bảng chuyển nhap-3, đã bỏ 11 tin, chỉ tính tin một nội dung):

| Nhóm | Đúng loại | Tỷ lệ | Khoảng tin cậy 95% | Đảo nghĩa | Tin thật bị sót trong mẫu | Kết luận |
|---|---|---|---|---|---|---|
| R1 | 94/98 | 95,9% | 90–99% | **1** | 1/95 | **Không đạt** |
| C1 | 96/96 | 100% | 96–100% | 0 | 9/104 | Đạt |
| C2 | 95/96 | 99,0% | 94–100% | 0 | 6/97 | Đạt về loại, **chưa đạt về bước** |
| D1 | 47/52 | 90,4% | 79–97% | 0 | 13/63 | **Không đạt**, và mới có 52 tin thay vì 100 |

- **C2:** nếu đòi đúng cả bước (kế hoạch hay kết quả) thì còn 91/96, tức 94,8%. Tiêu chí ban đầu không nói rõ có tính bước hay không. Từ lần chấm sau, **sai bước tính là sai**, vì tin kết quả không phải tin mới. Quy định này thêm sau khi thấy kết quả và chỉ làm tiêu chí chặt hơn.
- **Tin bị sót** không làm sai nhãn nhưng làm mất mẫu, nên từ lần sau báo kèm. Số trên lấy từ mẫu phân tầng, không suy ra tỷ lệ toàn kho.
- Chi tiết: mục 5 của `doi-chieu-kiem-dinh-mu.md`.

**Sau khi sửa (nhãn 2.3, bảng chuyển nhap-4), chạy lại trên chính tập lần 1.** Lỗi của tập này đã được dùng để sửa, nên bảng dưới chỉ cho biết lỗi cũ đã hết, **không phải độ chính xác**. Bảng tính cả tin nhiều nội dung và cả 11 tin nói trên.

| Nhóm | Đúng loại, trước | Đúng loại, sau | Đúng cả bước, sau |
|---|---|---|---|
| R1 | 94/98 | 94/95 | 94/95 |
| C1 | 96/97 | 95/95 | 95/95 |
| C2 | 95/97 | 93/94 | 93/94 |
| D1 | 51/56 | 64/64 | 63/64 |

**Lần 2 đang chờ.** Mẫu mới lấy từ tin chưa dùng, theo `ke-hoach-kiem-dinh-mu-lan-2.md`. Nhóm nào không đủ 100 tin thì ghi cỡ mẫu thật và **không được coi là đạt**. D1 dễ rơi vào trường hợp này nhất vì nguồn tin gần cạn.

## 3. Ghép đối chứng

### 3.1 Công thức mới

`d = bình quân của [(Δln vốn hóa / 1,2)², (Δln thanh khoản / 1,5)², (Δln biến động / 0,3)², (Δđà giá 20 phiên / 0,06)²]`

- Giữ mã có `d ≤ 1`. Xếp theo `d`, cộng **0,25** nếu khác ngành (lý do ở 3.3). Lấy 5 mã; có 3 hoặc 4 thì lấy 3; ít hơn thì không so.
- Mọi đại lượng đo tới phiên liền trước tin. Vốn hóa lấy từ 51003 (mục 3.4).

### 3.2 Kết quả cân bằng

Tiêu chí đặt trước: chênh chuẩn hóa của cả bốn đại lượng không quá 0,10, độ phủ từ 70%. Bảng ghi số lớn nhất trong bốn đại lượng.

| Nhóm | Phạt 0,5, vốn hóa cũ (nháp 2) | Phạt 0,5, vốn hóa 51003 | Phạt 0,25, vốn hóa 51003 | Phủ |
|---|---|---|---|---|
| R1 | 0,096 | **0,112, không đạt** (biến động) | 0,074 | 95% |
| C1 | 0,078 | 0,075 | 0,068 | 98% |
| C2 | 0,029 | 0,031 | 0,026 | 97% |
| D1 | 0,060 | 0,048 | 0,033 | 96% |

*Bảng đo với nhãn 2.1 để chỉ thay một yếu tố mỗi lần. Đo lại với nhãn 2.2 ở mức phạt 0,25: R1, C1, C2 giữ nguyên, D1 là 0,032. Cả bốn nhóm vẫn đạt.*

**Số hiện hành, nhãn 2.3, phạt 0,25, vốn hóa 51003:**

| Nhóm | Số tin | Chênh lớn nhất | Phủ | Lấy mẫu lại, vượt 0,10 |
|---|---|---|---|---|
| R1 | 139 | 0,074 | 95% | 22% |
| C1 | 553 | 0,067 | 98% | 0% |
| C2 | 314 | 0,021 | 96% | 0% |
| D1 | 147 | 0,037 | 96% | 0% |

**Vì sao R1 đổi từ đạt sang không đạt?** Không phải vì 51003 kém. Vốn hóa của chính các mã có tin gần như không đổi: hai cách tính chênh trung vị 0,01–0,03%, chỉ 17 trong 1.169 tin (nhãn 2.2) chênh trên 20%. Nhưng một số mã đối chứng đổi vốn hóa, nên 34% tin R1 đổi ít nhất một đối chứng. R1 chỉ có 143 tin và vốn nằm sát ngưỡng, thay đổi nhỏ là đủ vượt.

**Số nào chắc hơn?** Tôi lấy mẫu lại các tin R1 2.000 lần rồi đếm số lần vượt 0,10:

| Lựa chọn cho R1 | Chênh lớn nhất | Lấy mẫu lại, vượt 0,10 | Phủ R1 |
|---|---|---|---|
| Phạt 0,5, thang nháp 2 | 0,112 | 83% | 95% |
| Phạt 0,5, siết thang biến động 0,3 → 0,25 | 0,097 | 76% | 93% |
| **Phạt 0,25, thang nháp 2** | **0,074** | **23%** | **95%** |

- Siết thang để về 0,097 chỉ là đạt trên giấy: lấy mẫu lại vẫn thường vượt ngưỡng.
- Ba nhóm còn lại vượt ngưỡng không quá 2% số lần, ở mọi lựa chọn trên.
- Lấy mẫu lại có xu hướng đẩy số "lớn nhất" lên, nên dùng cột này để so các lựa chọn, không đọc như xác suất thật.
- "Gỡ hoặc hạ mức" (38 tin) lệch thanh khoản −0,13, không đạt. Nhóm này chỉ thăm dò.

### 3.3 Độ nhạy của hệ số phạt khác ngành

Thang nháp 2, vốn hóa 51003, nhãn 2.1. Với nhãn 2.3, ở mức 0,5 R1 vẫn không đạt (0,11) và ở mức 0,25 vẫn đạt (0,07):

| Hệ số phạt | Chênh lớn nhất: R1 | C1 | C2 | D1 | Phủ thấp nhất | Đối chứng khác ngành, R1 | Độ tản, 20 phiên |
|---|---|---|---|---|---|---|---|
| Chỉ cùng ngành | 0,16 | 0,09 | 0,04 | 0,07 | **53%** | 0% | 8,48% |
| 1 và 2 (giống nhau) | 0,14 | 0,09 | 0,03 | 0,05 | 95% | 39% | 8,77% |
| 0,5 | **0,11** | 0,08 | 0,03 | 0,05 | 95% | 50% | 8,88% |
| **0,25 (đã chọn)** | **0,07** | **0,07** | **0,03** | **0,03** | **95%** | **65%** | **8,90%** |
| Không xét ngành | 0,07 | 0,07 | 0,03 | 0,03 | 95% | 86% | 9,02% |

*Độ tản: khoảng tứ phân vị của kết quả trên ngày ngẫu nhiên không có tin. Càng nhỏ, phép đo càng ít nhiễu.*

- **Chọn 0,25** vì đó là mức phạt lớn nhất trong các mức đã thử mà R1 đạt, không phải chỉnh thang thêm lần nữa. Nhiễu gần như không tăng (8,88% → 8,90%).
- **Cái giá:** đối chứng khác ngành của R1 tăng từ 50% lên 65%. Nếu cả ngành cùng lên hoặc xuống quanh ngày có tin, phép so tách yếu tố ngành kém hơn.
- Phạt 1 và 2 giống hệt nhau vì `d` không quá 1: phạt từ 1 trở lên nghĩa là chỉ lấy khác ngành khi cùng ngành không đủ.
- Trên ngày ngẫu nhiên, mọi mức phạt đều lệch dưới 0,1%, không mức nào tự tạo ra hiệu ứng.
- Phép so phụ bắt buộc: chạy lại với "chỉ cùng ngành" và "không xét ngành".

### 3.4 Vốn hóa

Luồng kiểm toán kết luận 51003 **đúng thời điểm lịch sử**: 638/701 lần chốt quyền đổi số cổ phiếu đúng ngày không hưởng quyền, 3 lần sớm hơn. Chi tiết ở mục 8 của `kiem-toan-chi-tieu-tai-chinh.md`. Quy tắc:

1. Dùng 51003 của phiên liền trước ngày tin.
2. Mã và ngày nằm trong `ngoai-le-von-hoa-51003.csv`: lấy số cổ phiếu trong danh sách nhân giá gốc. Gồm KKC, NAP, TPC, NAF, ACV, MBS, BAF, NVL, SSI. Số của SSI là ước tính. MSB và VBB giữ 51003.
3. Phiên thiếu số: lấy số cổ phiếu của phiên gần nhất có số, không quá 10 phiên trước, nhân giá gốc. Vẫn thiếu thì dùng cách của m9-2.
4. Tin có hai cách tính chênh trên 20% (19 tin: R1 1, C1 6, C2 3, D1 9): chạy thêm một lần không có các tin này.
5. Khóa danh sách ngoại lệ **trước** khi xem kết quả, cùng lúc khóa phương pháp.

Trong mẫu, không tin nào của 4 nhóm chính rơi đúng vào mã và ngày ngoại lệ; danh sách chỉ ảnh hưởng tới mã làm đối chứng. 9 tin dùng số bù vì phiên đó thiếu dữ liệu.

*Hạn chế: VNDirect không ghi ngày sửa số, nên không loại trừ hoàn toàn việc sửa ngược về sau.*

## 4. Giả thuyết chính

| Mã | Phép so | Chiều dự đoán |
|---|---|---|
| R1 | Rủi ro mới, phản ứng 5 phiên | Âm |
| C1a | Cổ tức tiền mặt, 5 phiên | Dương |
| C1b | Cổ tức tiền mặt, 20 phiên | Dương |
| C2 | Cổ tức cổ phiếu, cổ phiếu thưởng, 5 phiên | Dương |
| D1 | Phát hành thu tiền, 5 phiên | Âm |

**Chiều dự đoán chỉ là giả thuyết để kiểm định:**

1. Phép thử luôn **hai phía**. Kết quả ngược chiều cũng được báo cáo như kết quả cùng chiều.
2. Không dùng chiều này để gắn tin tốt, tin xấu, để đặt mức P1–P3, hay để cộng trừ điểm.
3. Ngay cả khi được công nhận, kết quả chỉ nói về trung vị của **nhóm**, không nói về một tin cụ thể.
4. Ngược chiều và có ý nghĩa: ghi "bác bỏ chiều dự đoán". Không đổi giả thuyết rồi công nhận trên cùng dữ liệu.

## 5. Thống kê

**Giữ như m9-2:** trung vị theo sự kiện; khoảng tin cậy rộng hơn trong hai cách; tối thiểu 30 cụm mới nêu số; mã rời sàn vẫn tính; Benjamini–Hochberg 10%, nay chỉ trong 5 phép so chính. **Không dùng cửa sổ 60 phiên để kết luận.**

**Hai loại giả dược, phải đạt trước khi khóa:** ngày ngẫu nhiên (40 hạt giống, quy tắc như m9-2) và dời lịch (200 lần mỗi nhóm, báo nhầm không quá 10%).

Thử trước phép dời lịch với nhãn 2.3 và vốn hóa 51003, hệ số phạt 0,25, 80 lần mỗi nhóm:

| Nhóm | Mức nền, 5 phiên | Báo nhầm, 5 phiên | Mức nền, 20 phiên | Báo nhầm, 20 phiên |
|---|---|---|---|---|
| R1 | −0,16% | 7/80 | **−0,65%** | **10/80 (12,5%)** |
| C1 | −0,01% | 4/80 | −0,01% | 2/80 |
| C2 | −0,01% | 4/80 | −0,05% | 3/80 |
| D1 | −0,03% | 2/80 | −0,10% | 2/80 |

- Cả 5 phép so chính đều dưới 10%. R1 ở 5 phiên cao nhất, 7/80 (8,8%). Với 80 lần thử, con số này còn dao động vài lần mỗi lần đo (bản trước R1 5/80, D1 7/80), nên phải chạy đủ 200 lần trước khi khóa.
- **R1 ở 20 phiên không đạt**, với phạt 0,5 cũng vậy. Mã sắp hoặc vừa bị xử lý vốn đã yếu hơn đối chứng, kể cả ngày không có tin. Vì vậy R1 chỉ kiểm định ở 5 phiên.

## 6. Tiêu chuẩn công nhận ngoài mẫu

### 6.1 Thời điểm

- Chỉ tính tin công bố **sau ngày khóa**. Từ 01/2024 tới ngày khóa là trong mẫu, chỉ để mô tả.
- **Kiểm định đúng một lần, 36 tháng sau ngày khóa**, cả 5 phép so cùng lúc. Không gia hạn. Muốn kéo dài phải lập phiên bản mới.
- Mốc 12 và 24 tháng chỉ báo số sự kiện, trung vị và tình trạng cân bằng, ghi "chưa kiểm định". Không báo khoảng tin cậy, để không ai dừng lúc số đang đẹp.

### 6.2 Điều kiện công nhận: phải đủ cả tám

| | Điều kiện | Ngưỡng |
|---|---|---|
| 1 | Đủ mẫu | Từ 100 cụm và 20 khối thời gian |
| 2 | Có ý nghĩa thống kê | Đạt Benjamini–Hochberg 10% trong 5 phép so |
| 3 | Đúng chiều đã ghi ở mục 4 | Cùng dấu |
| 4 | Lớn hơn mức nền | Mức nền từ phép dời lịch không quá 1/3 kết quả |
| 5 | Không phụ thuộc cách ghép | Cùng dấu ở: chỉ cùng ngành, không xét ngành, cổ phiếu thông thường |
| 6 | Không phụ thuộc cách xử lý tin | Cùng dấu khi đưa lại tin nhiều nội dung, và khi cắt ở tin hủy |
| 7 | Cân bằng trên chính mẫu ngoài | Chênh chuẩn hóa không quá 0,10; độ phủ từ 70% |
| 8 | Nhãn vẫn đúng | Đọc mù 100 tin ngoài mẫu mỗi nhóm, từ 95 tin đúng |

### 6.3 Bốn kết luận có thể có

| Kết luận | Khi nào |
|---|---|
| **Công nhận** | Đủ cả tám điều kiện |
| **Bác bỏ chiều dự đoán** | Có ý nghĩa thống kê nhưng ngược chiều |
| **Không lặp lại** | Không có ý nghĩa, và khoảng tin cậy loại trừ được mức đo trong mẫu |
| **Chưa kết luận** | Mọi trường hợp còn lại |

"Chưa kết luận" không có nghĩa là "không có ảnh hưởng". "Công nhận" không có nghĩa là giao dịch có lãi: điều đó xét riêng ở phần mô phỏng sau chi phí. Đưa vào chấm điểm vẫn cần bạn duyệt riêng.

### 6.4 Sau 36 tháng phát hiện được hiệu ứng cỡ nào **[Ước tính]**

| Phép so | Số cụm sau 36 tháng | Hiệu ứng nhỏ nhất phát hiện được | Mức m9-2 đo trên nhãn cũ | Triển vọng |
|---|---|---|---|---|
| C1a | ~540 | 0,45% | 0,51% | Đủ, không dư nhiều |
| C1b | ~540 | 0,99% | 1,09% | Đủ, không dư nhiều |
| C2 | ~300 | 0,64% | 0,51% | Hơi thiếu |
| D1 | ~150 | 0,96% | 0,13% | Thiếu, trừ khi nhãn sạch cho hiệu ứng lớn hơn hẳn |
| R1 | ~130 | 1,2–2,3% | 1,45% | Không chắc |

- Tính cho 80% khả năng phát hiện, ở mức p 2% là ngưỡng khắt khe nhất của Benjamini–Hochberg với 5 phép so.
- Mức m9-2 của C1 và C2 lấy từ nhóm cổ tức gộp; của D1 từ nhóm pha loãng gộp.
- R1 có khoảng rộng vì giá dao động quanh ngày có tin mạnh gần gấp đôi ngày thường.

**Đính chính bản nháp 1:** bản đó ghi "cổ tức ~20 tháng, rủi ro mới 3–4 năm". Số đó dùng ngưỡng p 5% cho từng phép so và chưa gộp các tin cùng chuỗi. Con số đúng hơn là bảng trên.

## 7. So với m9-2

Đổi từng thứ một để biết khác biệt đến từ đâu: nhãn mới, rồi cách ghép mới, rồi vốn hóa mới. m9-2 vẫn chạy song song. M9-3 thay m9-2 chỉ khi nhãn, cân bằng, giả dược, phép cắt dữ liệu tại 3 ngày và phép tính lại độc lập đều đạt. **Kết quả lớn hay nhỏ không phải là tiêu chí.**

## 8. Trình tự và cổng chặn

| Bước | Việc | Trạng thái |
|---|---|---|
| 1 | Bộ phân loại 2.3; chấm tập kiểm định mù lần 2 | Bộ 2.3 đã khóa. Đang chờ chấm lần 2 |
| 2 | Xác minh 51003 và 8 mã lệch vốn hóa | Xong, đã đưa vào mục 3.4 |
| 3 | Đo lại mục 2, 3 và 5 với nhãn cuối | Đã đo với 2.3. Chỉ đo lại nếu lần 2 buộc phải sửa nhãn |
| 4 | Lập trình M9-3 thành tệp riêng, chạy đủ giả dược | Chưa |
| 5 | **Bạn duyệt**, khóa bằng một commit ghi ngày | Chưa |
| 6 | Chạy kết quả lần đầu | Chưa. **Không chạy trước bước 5** |

**Một điểm cần bạn quyết khi khóa:** mốc kiểm định duy nhất 36 tháng (mục 6.1). Tôi đề xuất mốc này vì ngắn hơn thì cổ tức cũng chưa đủ mẫu.

## 9. Giới hạn

- Nhãn 2.3 chưa được kiểm độc lập. Số đếm có thể đổi sau lần chấm 2.
- Tôi đã lập danh sách 570 tin từng đọc tiêu đề để loại khỏi mẫu lần 2. Một phần dựng lại gần đúng, nên có thể còn sót vài tin mỗi nhóm.
- Thang ghép được chọn trên chính mẫu 2024–2026, nên cân bằng ngoài mẫu có thể kém hơn. Điều kiện 7 kiểm tra điều này. R1 dễ trượt điều kiện này nhất vì ít tin.
- Kết quả m9-2 và hai biến thể ghép (đà giá thang 0,12; không xét ngành) đã được xem ngày 29/12. Các lựa chọn ở đây dựa trên nhãn và giá trước tin, nhưng trong mẫu không thể coi là hoàn toàn chưa biết gì.
- Phần lớn tin rủi ro (81%) thuộc mã kém thanh khoản, nằm ngoài phép đo.
- Phân ngành trước 25/12/2026 không theo thời điểm.

## 10. Trạng thái và bằng chứng

| Trạng thái | Nội dung |
|---|---|
| Đã thực hiện | Bản thiết kế này; `tools/m9-3-nhan.js`; `tools/m9-3-do.js` |
| Đã kiểm thử | 7 kiểm thử nhãn M9-3 và 260 kiểm thử của kho mã đạt |
| Đã kiểm chứng trên dữ liệu thật | Số đếm, cân bằng, độ nhạy hệ số phạt, phép dời lịch, vốn hóa 51003 |
| Đang chờ dữ liệu | Kết quả chấm mù lần 2 |
| Chưa thực hiện | Lập trình, khóa, chạy M9-3 |
| Đã triển khai | Không có gì |

Không công cụ nào ở trên tính lợi nhuận sau tin của sự kiện thật. Chạy lại: `DATA_DIR=... PART=nhan` (mục 2), `can-bang`, `chac`, `von`, `luoi` và `phat` (mục 3), `dich N=80` (mục 5; phạt mặc định 0,25, đổi bằng `HP=`) với `node tools/m9-3-do.js`. Thêm `CAP=` tệp 51003 và `NGOAILE=` danh sách ngoại lệ; thiếu `CAP` thì chạy theo vốn hóa cũ.

## Lịch sử thay đổi

| Bản | Thay đổi |
|---|---|
| Nháp 1, 30/12/2026 sáng | Bản đầu, dùng nhãn nháp theo từ khóa |
| Nháp 2, 30/12/2026 chiều | Dùng nhãn 2.1-shadow. Chỉnh thang vốn hóa 1,5 → 1,2 và đà giá 0,08 → 0,06. Thêm quy tắc tin nhiều nội dung, thay đổi sau công bố, tiêu chuẩn ngoài mẫu. Thay ước tính thời gian ngoài mẫu |
| Nháp 3, 30/12/2026 chiều | Vốn hóa chuyển sang 51003 kèm danh sách ngoại lệ. Đo lại cân bằng và dời lịch. Rút kết luận "phạt 0,5 đạt cả bốn nhóm": với 51003, R1 là 0,112. Đề xuất phạt 0,25, chờ duyệt |
| Nháp 4, 30/12/2026 chiều | Bạn chọn hệ số phạt 0,25 thay 0,5. Mục 5 và 6.4 ghi theo mức 0,25 |
| Nháp 5, 30/12/2026 chiều | Dùng nhãn 2.2-shadow (d8cd1f1) và bảng chuyển nhap-3: thêm trạng thái hủy, rút, tạm ngừng; tách tin đính chính. Đo lại mục 2, 3, 5. Sửa số tin hủy từ 25 thành 37 |
| Nháp 6, 30/12/2026 chiều | Ghi kết quả chấm mù lần 1: C1 đạt, C2 đạt về loại, R1 và D1 không đạt. Từ lần sau tính cả lỗi sai bước |
| Nháp 7, 31/12/2026 | Dùng nhãn 2.3-shadow (471a5f9) và bảng chuyển nhap-4: tin thủ tục không còn là tin mới. Đo lại mục 2, 3, 5 và 6.4 |
