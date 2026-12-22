# Chuyển 299 cổ phiếu từ HNX sang HOSE

Cập nhật 22/12/2026. Lịch và danh sách nằm ở `exchange-transfer.json`. Nếu Sở lùi ngày, chỉ sửa tệp này.

## Lịch

| Ngày | Trạng thái |
|---|---|
| 23/12/2026 | Phiên cuối trên HNX |
| 24 và 25/12/2026 | Tạm ngừng giao dịch để chuyển dữ liệu. HOSE và UPCoM giao dịch bình thường |
| 28/12/2026 | Phiên đầu trên HOSE, biên độ 7%, giá tham chiếu là giá đóng cửa cuối trên HNX, chỉ khớp lệnh |

Danh sách 299 mã khớp hoàn toàn giữa ba nguồn: tệp PDF đính kèm thông báo (đăng tại BVSC), trang niêm yết của HNX, và VNDirect.

## Nguồn

- [HOSE: quy định giao dịch với cổ phiếu chuyển sàn](https://www.hsx.vn/vi/tin-tuc/hose-cac-quy-dinh-giao-dich-doi-voi-cac-co-phieu-chuyen-san-tu-hnx-sang-hose/2520516)
- [BVSC: thông báo kế hoạch chuyển niêm yết](https://www.bvsc.com.vn/danhsachbaiviet/thong-bao-ke-hoach-chuyen-niem-yet-co-phieu-tu-hnx-sang-hose/) và [danh sách 299 mã](https://www.bvsc.com.vn/media/afim02dj/danh-s%C3%A1ch-299-m%C3%A3-ch%E1%BB%A9ng-kho%C3%A1n-chuy%E1%BB%83n-t%E1%BB%AB-hnx-sang-hose.pdf)
- [Thời báo Tài chính: tính vào VN-Index từ ngày đầu, các chỉ số HNX dự kiến dừng](https://thoibaotaichinhvietnam.vn/299-ma-co-phieu-du-kien-chuyen-sang-hose-tu-28-12-duoc-tinh-ngay-vao-vn-index-208242.html)
- [HOSE-Index Ground Rules 4.0](https://staticfile.hsx.vn/Uploads/LocalFiles/ef15ff11e799483abd11677ad0443887/20250114_20241230_QD%20747%20HOSE%20Index%20Ground%20Rules.pdf)

## Cách xử lý

**Sàn theo ngày hiệu lực.** `exchange.js` và `exchange.ps1` trả sàn của một mã tại một ngày bất kỳ. Lịch sử HNX không bị ghi đè. `exchange-history.json` có thêm các lần đổi sàn từ năm 2021 (180 mã). Kho ghi nối tiếp vào `data/a/floor.json`.

**Cổng chất lượng.** Ngưỡng độ phủ 85% giữ nguyên, tính trên mã được phép giao dịch. Mã tạm ngừng không tính vào mẫu số. HNX-Index chỉ được miễn cập nhật sau 23/12. Từ 28/12, 299 mã còn phải tự đạt 85% như một nhóm riêng. Đo trên 240 phiên gần nhất, độ phủ thấp nhất của nhóm này là 88,3%, nên ngưỡng không chặn nhầm.

**Hai ngày tạm ngừng.** Khối lượng để trống, không ghi 0. Giá 23/12 được giữ để tính lợi nhuận, không có giá mở cửa nên không vào lệnh được.

**Tín hiệu.** Bình quân khối lượng, độ rộng, dòng tiền ngành và lợi nhuận so với VN-Index bỏ qua mã tạm ngừng. Thông báo thủ tục chuyển sàn không thành tín hiệu rủi ro. Đình chỉ hoặc cảnh báo thật vẫn là rủi ro. Không đổi công thức hay trọng số chấm điểm.

**Sổ sự kiện 2C.** Từ 28/12, nhóm chuyển sàn ưu tiên giờ công bố của HOSE. VNDirect vẫn đối chiếu và dự phòng, HNX vẫn dùng cho UPCoM và lịch sử. `/stats` có mục `transfer` tách trước, trong và sau chuyển sàn.

## Chưa xác nhận được

- Không tìm thấy văn bản gốc của HNX về việc dừng các chỉ số. Thông tin này lấy từ báo chí.
- Bộ quy tắc HOSE-Index 4.0 quy định điều chỉnh hệ số chia khi vốn hóa rổ đổi không do giá, nhưng không nhắc tên VN-Index. Vì vậy chưa có văn bản xác nhận riêng cách điều chỉnh VN-Index cho 299 mã. Trang dùng điểm VN-Index do nguồn công bố, không tự tính.
- Cách VNDirect trả dữ liệu trong ngày 24, 25 và 28/12 chỉ biết khi đến ngày đó. Phần mô phỏng dùng dữ liệu giả lập.
- Lịch 28/12 được VNX ghi là dự kiến.

## Đối chiếu dữ liệu thật

Workflow "Đối chiếu chuyển sàn" tự chạy khoảng 17:20 các ngày 23, 24, 25, 28 và 29/12. Nó so danh sách chính thức với danh sách niêm yết của HOSE, VNDirect và dữ liệu trên trang, và báo lỗi khi có sai lệch. Có thể bấm chạy tay với ngày bất kỳ.

## Nếu Sở lùi ngày

Sửa `last`, `halt`, `first` và ngày dừng chỉ số trong `exchange-transfer.json`, rồi xuất bản lại. Trong ngày tạm ngừng mà 299 mã vẫn có khớp lệnh, hệ thống giữ khối lượng thật và cảnh báo.
