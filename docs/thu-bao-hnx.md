# Bản nháp: thư báo lỗi chứng chỉ trung gian của hnx.vn

Bản nháp để anh/chị tự gửi qua kênh hỗ trợ hoặc góp ý của HNX. Hệ thống không tự gửi. Số liệu kiểm tra lấy ngày 21/12/2026.

---

**Tiêu đề:** Máy chủ hnx.vn không gửi chứng chỉ trung gian (chuỗi chứng chỉ TLS chưa đầy đủ)

Kính gửi Sở Giao dịch Chứng khoán Hà Nội,

Tôi là người dùng thường xuyên của trang công bố thông tin trên hnx.vn. Từ ngày 21/12/2026, các chương trình đọc trang qua HTTPS mà không tự tải bù chứng chỉ thì không kết nối được tới hnx.vn. Ví dụ: Cloudflare (báo lỗi 526), OpenSSL, Node.js, Python requests và nhiều ứng dụng di động. Trình duyệt máy tính vẫn mở được vì tự tải chứng chỉ thiếu theo địa chỉ AIA.

**Kết quả kiểm tra** (`openssl s_client -connect www.hnx.vn:443 -servername www.hnx.vn`):

- Máy chủ chỉ gửi một chứng chỉ, chứng chỉ của tên miền:
  - Chủ thể: `CN=www.hnx.vn, O=HANOI STOCK EXCHANGE`
  - Bên cấp: `CN=GlobalSign GCC R3 EV TLS CA 2025, O=GlobalSign nv-sa, C=BE`
- Không có chứng chỉ trung gian "GlobalSign GCC R3 EV TLS CA 2025" trong chuỗi.
- Kết quả xác minh: `Verify return code: 21 (unable to verify the first certificate)`.
- Lỗi tương tự trên `hnx.vn`, `ir.hnx.vn`, `static.hnx.vn`, `cdn.hnx.vn`, `api.hnx.vn`, `ezsearch.hnx.vn` và `hnxindex.hnx.vn`. Tên miền `banggia.hnx.vn` và `owa.hnx.vn` gửi đủ chuỗi và xác minh bình thường.
- Truy cập qua HTTP đều được chuyển sang HTTPS, nên không có đường thay thế.

**Đề nghị:** cấu hình máy chủ (hoặc thiết bị cân bằng tải) gửi kèm chứng chỉ trung gian "GlobalSign GCC R3 EV TLS CA 2025" sau chứng chỉ của tên miền. GlobalSign cung cấp chứng chỉ này trên trang kho chứng chỉ của họ. Sau khi sửa, có thể kiểm tra lại bằng lệnh trên (kết quả mong đợi `Verify return code: 0 (ok)`) hoặc bằng công cụ SSL Labs.

Xin cảm ơn.

[Họ tên, thông tin liên hệ của anh/chị]

---

Ghi chú cho anh/chị: khi HNX sửa xong, bộ thu thập tự đọc lại hnx.vn trực tiếp, vì nó vẫn thử mỗi giờ, và không cần thay đổi gì. Trong thời gian chờ, tin HNX và UPCoM vẫn đến qua VNDirect.
