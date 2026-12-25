# Chuyển 299 cổ phiếu từ HNX sang HOSE

Cập nhật 23/12/2026. Lịch và danh sách nằm ở `exchange-transfer.json`. Nếu Sở lùi ngày, chỉ sửa tệp này.

## Lịch

| Ngày | Trạng thái |
|---|---|
| 23/12/2026 | Phiên cuối trên HNX |
| 24 và 25/12/2026 | Tạm ngừng giao dịch để chuyển dữ liệu. HOSE và UPCoM giao dịch bình thường |
| 28/12/2026 | Phiên đầu trên HOSE, biên độ 7%, giá tham chiếu là giá đóng cửa cuối trên HNX, chỉ khớp lệnh lô chẵn, tối đa 500.000 cổ phiếu một lệnh |
| 29/12/2026 | Quy định thông thường của HOSE: thêm thỏa thuận, lô lẻ và lô lớn |

Danh sách 299 mã khớp hoàn toàn giữa ba nguồn: tệp PDF đính kèm thông báo (đăng tại BVSC), trang niêm yết của HNX, và VNDirect.

## Nguồn

- [HOSE: quy định giao dịch với cổ phiếu chuyển sàn](https://www.hsx.vn/vi/tin-tuc/hose-cac-quy-dinh-giao-dich-doi-voi-cac-co-phieu-chuyen-san-tu-hnx-sang-hose/2520516)
- [BVSC: thông báo kế hoạch chuyển niêm yết](https://www.bvsc.com.vn/danhsachbaiviet/thong-bao-ke-hoach-chuyen-niem-yet-co-phieu-tu-hnx-sang-hose/) và [danh sách 299 mã](https://www.bvsc.com.vn/media/afim02dj/danh-s%C3%A1ch-299-m%C3%A3-ch%E1%BB%A9ng-kho%C3%A1n-chuy%E1%BB%83n-t%E1%BB%AB-hnx-sang-hose.pdf)
- [Thời báo Tài chính: tính vào VN-Index từ ngày đầu, các chỉ số HNX dự kiến dừng](https://thoibaotaichinhvietnam.vn/299-ma-co-phieu-du-kien-chuyen-sang-hose-tu-28-12-duoc-tinh-ngay-vao-vn-index-208242.html)
- [HOSE-Index Ground Rules 4.0](https://staticfile.hsx.vn/Uploads/LocalFiles/ef15ff11e799483abd11677ad0443887/20250114_20241230_QD%20747%20HOSE%20Index%20Ground%20Rules.pdf)

## Cách xử lý

**Sàn theo ngày hiệu lực.** `exchange.js` và `exchange.ps1` trả sàn của một mã tại một ngày bất kỳ. Lịch sử HNX không bị ghi đè. `exchange-history.json` có thêm các lần đổi sàn từ năm 2021 (180 mã). Kho ghi nối tiếp vào `data/a/floor.json`.

**Cổng chất lượng.** Ngưỡng độ phủ 85% giữ nguyên, tính trên mã được phép giao dịch. Mã tạm ngừng không tính vào mẫu số. HNX-Index chỉ được miễn cập nhật sau 23/12. Cổng tách ba kiểm tra:

| Kiểm tra | Đo gì | Khi không đạt |
|---|---|---|
| Danh mục | Đủ 299 mã, đúng sàn | Thiếu hơn 10% hoặc sai sàn thì chặn; thiếu ít hơn thì cảnh báo |
| Độ phủ dữ liệu | Mã đủ điều kiện giao dịch có bản ghi của phiên | Dưới 85% ở bất kỳ sàn nào thì chặn |
| Hoạt động khớp lệnh | Số mã có khớp lệnh so với trung vị 5 phiên | HOSE và toàn thị trường dưới 85% thì chặn. HNX, UPCoM, nhóm chuyển sàn dưới 85% thì cảnh báo nếu dữ liệu đủ, dưới 70% thì chặn |

Lý do nới riêng kiểm tra thứ ba: lúc đóng cửa 22/12, HNX chỉ đạt 86% dù dữ liệu đủ. Nhận định trước đây rằng ngưỡng 85% không thể chặn nhầm nhóm này là chưa chắc chắn.

**Trạng thái từng mã.** Mỗi mã trong một phiên thuộc một loại: có khớp lệnh, không ai mua bán, tạm ngừng, đình chỉ, hoặc thiếu dữ liệu. `trade-status.js` đọc trạng thái cảnh báo, kiểm soát, hạn chế, đình chỉ từ tiêu đề văn bản của Sở kể từ 01/2024. Đối chiếu ngày 23/12: 22 mã đang bị đình chỉ đều không có khớp lệnh trong 20 phiên. Trạng thái này không đổi khi mã chuyển sàn.

**Ngày công bố và ngày hiệu lực.** Hai ngày được lưu riêng. Ngày hiệu lực chỉ lấy khi nội dung công bố của Sở ghi "kể từ ngày …": có ở 258 trên 437 văn bản HOSE kể từ 01/2024. HNX và UPCoM chỉ đăng bản chụp PDF nên trang ghi "chưa rõ ngày hiệu lực" và tạm áp dụng từ ngày công bố. Văn bản đã công bố nhưng chưa tới ngày hiệu lực thì trạng thái cũ vẫn áp dụng, trang ghi trước trạng thái sắp đổi.

**Khi danh mục thiếu mã.** Cổng dữ liệu ghi danh sách mã thiếu vào `data/a/cov.json`. Trang và bản tin nêu tên mã thiếu. Chỉ tiêu đếm theo số mã (độ rộng) cần độ phủ từ 85%; chỉ tiêu theo thanh khoản hoặc vốn hóa cần từ 95%. Dưới ngưỡng thì ghi "Không tính", không hiện số. Tín hiệu luân chuyển ngành cũng bỏ qua ngành mất trên 5% thanh khoản do thiếu bản ghi.

**Mã vắng khỏi nguồn.** Hệ thống giữ mã, ghi ngày bắt đầu vắng và cảnh báo. Mã chỉ bị bỏ khi nguồn ghi rõ đã hủy niêm yết. Riêng 299 mã vẫn được giữ trong thời gian chuyển giao, vì hủy niêm yết ở HNX lúc này là thủ tục.

**Phiên đầu.** Ngày 28/12 không có thỏa thuận và lô lẻ là đúng quy định, không phải lỗi. Nếu nguồn ghi có thỏa thuận thì công cụ đối chiếu nêu tên mã. Từ 29/12 kiểm tra theo quy định thường.

**Thanh khoản.** `data/a/xfer/hnx-hose-2026-liq.json` lưu riêng HOSE cũ, nhóm 299 mã, HOSE theo sàn, UPCoM và toàn thị trường, cùng một tập mã cố định để so trước và sau. Trang ghi rõ phần HOSE cũ và phần từ HNX trong 30 ngày sau chuyển sàn.

**Nghiên cứu sự kiện.** Sổ sự kiện có nhóm `hnx-hose-2026` với năm mốc. `data/a/xfer/hnx-hose-2026.json` lưu từng mã 60 phiên trước và 60 phiên sau: giá, khối lượng, thanh khoản, biến động, hiệu suất so với VN-Index và so với ngành. Phiên đầu có cờ hạn chế. Số chưa có thì để trống.

**Hai ngày tạm ngừng.** Khối lượng để trống, không ghi 0. Giá 23/12 được giữ để tính lợi nhuận, không có giá mở cửa nên không vào lệnh được.

**Tín hiệu.** Bình quân khối lượng, độ rộng, dòng tiền ngành và lợi nhuận so với VN-Index bỏ qua mã tạm ngừng. Thông báo thủ tục chuyển sàn không thành tín hiệu rủi ro. Đình chỉ hoặc cảnh báo thật vẫn là rủi ro. Không đổi công thức hay trọng số chấm điểm.

**Sổ sự kiện 2C.** Từ 28/12, nhóm chuyển sàn ưu tiên giờ công bố của HOSE. VNDirect vẫn đối chiếu và dự phòng, HNX vẫn dùng cho UPCoM và lịch sử. `/stats` có mục `transfer` tách trước, trong và sau chuyển sàn.

## Chưa xác nhận được

- Không tìm thấy văn bản gốc của HNX về việc dừng các chỉ số. Thông tin này lấy từ báo chí.
- Bộ quy tắc HOSE-Index 4.0 quy định điều chỉnh hệ số chia khi vốn hóa rổ đổi không do giá, nhưng không nhắc tên VN-Index. Vì vậy chưa có văn bản xác nhận riêng cách điều chỉnh VN-Index cho 299 mã. Trang dùng điểm VN-Index do nguồn công bố, không tự tính.
- Ngày 24/12 VNDirect trả đủ bản ghi của 299 mã, khối lượng 0, đúng với ngày tạm ngừng (kiểm tra buổi sáng, 0 sai lệch). Cách trả dữ liệu ngày 25 và 28/12 chỉ biết khi đến ngày đó.
- Lịch 28/12 được VNX ghi là dự kiến.

## Đối chiếu dữ liệu thật

Workflow "Đối chiếu chuyển sàn" tự chạy khoảng 17:20 các ngày 23, 24, 25, 28 và 29/12. Nó so danh sách chính thức với danh sách niêm yết của HOSE, VNDirect và dữ liệu trên trang, và báo lỗi khi có sai lệch. Mỗi lần chạy có danh sách sai lệch theo mã trong phần tóm tắt và tệp CSV 299 dòng, giữ 90 ngày. Có thể bấm chạy tay với ngày bất kỳ.

## Nếu Sở lùi ngày

Sửa `last`, `halt`, `first` và ngày dừng chỉ số trong `exchange-transfer.json`, rồi xuất bản lại. Trong ngày tạm ngừng mà 299 mã vẫn có khớp lệnh, hệ thống giữ khối lượng thật và cảnh báo.
