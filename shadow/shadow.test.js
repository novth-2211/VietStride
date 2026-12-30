/* Kiểm thử phần chạy song song (shadow/): bộ phân loại v2, bộ đọc PDF. Không gọi mạng, không cần tesseract. */
"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const R = path.join(__dirname, ".."), P = require("./phan-loai.js"), D = require("./doc-pdf.js"), k = (t, o) => P.phanLoai({ title: t }, o);

test("mẫu đọc tay: không tụt dưới mức đã đạt; P1 không sai, không sót", () => {
  const M = JSON.parse(fs.readFileSync(path.join(R, "shadow", "mau-nhan.json"))); let muc = 0, nhom = 0;
  for (const [, , , t, m, n] of M) { const x = k(t); muc += x.prio === m; nhom += x.nhom === n; assert.equal(x.prio === "P1", m === "P1", t); }
  assert.ok(muc / M.length >= 0.97, "mức " + muc); assert.ok(nhom / M.length >= 0.96, "nhóm " + nhom);
});
test("chứng quyền, trái phiếu thường không vào P1; chậm trả trái phiếu vẫn là P1", () => {
  for (const t of ["Quyết định hủy niêm yết chứng quyền CHPG2601", "Quyết định về việc hủy niêm yết trái phiếu BVB125003", "Nghị quyết HĐQT về phương án phát hành trái phiếu riêng lẻ"]) assert.equal(k(t).prio, "P3", t);
  assert.equal(k("CBTT về việc chậm thanh toán gốc, lãi trái phiếu").prio, "P1");
});
test("diện cảnh báo: nâng mức, hạ mức, duy trì, đưa ra khỏi tách riêng", () => {
  const x = t => { const r = k(t); return [r.nhom, r.prio, r.phu.tinhTrang, r.phu.bac]; };
  assert.deepEqual(x("Quyết định chuyển cổ phiếu từ diện cảnh báo sang diện kiểm soát"), ["rui-ro", "P1", "nang-muc", "kiem-soat"]);
  assert.deepEqual(x("Quyết định chuyển cổ phiếu từ diện kiểm soát sang diện cảnh báo"), ["go-rui-ro", "P2", "ha-muc", "canh-bao"]);
  assert.deepEqual(x("Quyết định đưa cổ phiếu vào diện kiểm soát"), ["rui-ro", "P1", "moi", "kiem-soat"]);
  assert.deepEqual(x("Thông báo giữ nguyên diện cảnh báo"), ["rui-ro", "P2", "duy-tri", "canh-bao"]);
  assert.equal(x("Quyết định đưa cổ phiếu ra khỏi diện cảnh báo")[0], "go-rui-ro");
});
test("phát hành: thu tiền, kết quả, ESOP, cổ phiếu thưởng tách riêng", () => {
  const x = t => { const r = k(t); return r.prio + " " + r.nhom; };
  assert.equal(x("Nghị quyết HĐQT triển khai chào bán cổ phiếu riêng lẻ"), "P1 phat-hanh-cp"); assert.equal(x("Báo cáo kết quả đợt chào bán cổ phiếu ra công chúng"), "P3 phat-hanh-cp");
  assert.equal(x("Thông báo phát hành cổ phiếu để tăng vốn cổ phần từ NVCSH"), "P2 co-tuc"); assert.equal(x("Thông báo phát hành cổ phiếu ESOP"), "P2 esop");
});
test("tiêu đề trống thì cần đọc văn bản; trích yếu nâng được mức, không hạ mức", () => {
  const a = k("Nghị quyết HĐQT số 13 ngày 24/08/2026"); assert.deepEqual([a.nhom, a.canDoc], ["nghi-quyet", true]);
  const b = k("Nghị quyết HĐQT số 13 ngày 24/08/2026", { trichYeu: ["triển khai phương án chào bán cổ phiếu riêng lẻ"] }); assert.deepEqual([b.prio, b.nhom, b.tu, b.canDoc], ["P1", "phat-hanh-cp", "van-ban", false]);
  assert.equal(k("Thông báo thay đổi nhân sự", { trichYeu: ["thay đổi địa điểm chi nhánh"] }).prio, "P2");
  assert.equal(k("Thông báo ngày ĐKCC lấy ý kiến cổ đông bằng văn bản").nhom, "dai-hoi");
});
test("sửa dấu OCR chỉ đụng cụm nghiệp vụ, giữ tên riêng và số", () => {
  assert.equal(D.suaDau("Tống Giám đốc nhận chuyến nhượng 1.250 cố phần của ông Cố Văn Tức"), "Tổng Giám đốc nhận chuyển nhượng 1.250 cổ phần của ông Cố Văn Tức");
});
test("số liệu: đọc đúng dấu chấm nghìn, có câu gốc, ngày sai bị bỏ", () => {
  const s = D.soLieu("Số lượng cổ phiếu chào bán: 25.000.000 cổ phiếu. Giá chào bán: 12.500 đồng/cổ phiếu. Ngày đăng ký cuối cùng: 31/02/2026.", false);
  assert.deepEqual(s.map(x => [x.k, x.v]), [["slPhatHanh", 25000000], ["giaPhatHanh", 12500]]); assert.ok(s.every(x => x.cau && x.nhan === "chu-chua-xac-minh"));
});
test("trang chụp chỉ có khung chữ ký số thì phải OCR", () => {
  const ky = "Digitally signed by CÔNG TY CỔ PHẦN THỬ NGHIỆM ĐÔ THỊ\nDN: C=VN, S=HÀ NỘI, CN=CÔNG TY CỔ PHẦN THỬ NGHIỆM\nReason: I am the author of this document\nDate: 2026.12.23 15:37:46+07'00'\nFoxit PDF Reader Version: 2024.4.0\nCÔNG TY CỔ PHẦN THỬ NGHIỆM ĐÔ THỊ ".repeat(3);
  assert.equal(D.trangCoChu(ky), false); assert.equal(D.trangCoChu(ky + "Điều 1. Thông qua việc chi trả cổ tức bằng tiền cho các cổ đông hiện hữu của công ty theo danh sách chốt tại ngày đăng ký cuối cùng. ".repeat(4)), true);
});
test("bằng chữ: khớp thì xác nhận, lệch thì báo", () => {
  assert.equal(D.docSoChu("Mười sáu tỷ hai trăm năm mươi lăm triệu tám trăm nghìn đồng"), 16255800000); assert.equal(D.docSoChu("Ba nghìn năm trăm tỷ đồng"), 3500e9);
  const g = s => D.soLieu(s, true).find(x => x.k === "giaTri");
  assert.equal(g("Tổng số tiền vay: 200.000.000.000 đồng (Bằng chữ: Hai trăm tỷ đồng chẵn)").nhan, "khop-bang-chu"); const l = g("Tổng số tiền vay: 10.000.000.000 đồng (Bằng chữ: Một trăm tỷ đồng chẵn)"); assert.deepEqual([l.nhan, l.bangChu], ["lech-bang-chu", 100e9]);
});
test("trích yếu là kết quả chào bán thì câu tăng vốn ở Điều sau không nâng lên P1; việc khác nhóm vẫn nâng", () => {
  const y = (...a) => k("Nghị quyết Hội đồng quản trị", { trichYeu: a.map(([loai, s]) => ({ loai, s })) });
  assert.equal(y(["trich-yeu", "thông qua kết quả đợt chào bán thêm cổ phiếu ra công chúng"], ["dieu-3", "Thông qua việc đăng ký tăng Vốn điều lệ"]).prio, "P3");
  assert.equal(y(["trich-yeu", "chấm dứt hoạt động chi nhánh"], ["dieu-2", "Miễn nhiệm chức vụ Tổng Giám đốc đối với ông A"]).prio, "P1");
});
test("che số giấy tờ, điện thoại, email", () => {
  const s = D.che("CCCD số 001099012345, điện thoại 0912 345 678, a.b@c.vn; giá trị 1.250.000.000 đồng"); assert.ok(!/001099|0912|@/.test(s)); assert.ok(s.includes("1.250.000.000"));
});
test("tệp hỏng không làm dừng", () => assert.equal(D.docVanBan(Buffer.from("x".repeat(200)), { title: "Nghị quyết HĐQT số 1" }).loi, "khong-phai-pdf"));
test("shadow: không tệp nào của trang, của Worker, của workflow gọi tới shadow/, trừ lịch chạy thử buổi tối", () => {
  for (const d of [".", "scheduler", "functions/api", ".github/workflows"]) for (const f of fs.readdirSync(path.join(R, d))) if (/\.(js|html|yml|ps1)$/.test(f) && f !== "phan-loai-shadow.yml") assert.ok(!/shadow\/|phan-loai\.js|doc-pdf\.js/.test(fs.readFileSync(path.join(R, d, f), "utf8")), d + "/" + f);
});

test("lỗi lộ ra ở lô 2: Điều thông qua BCTC không phải công bố số liệu, ngày luật không phải ngày hiệu lực", () => {
  const P = require("./phan-loai.js"), D = require("./doc-pdf.js"), nq = { title: "Nghị quyết Hội đồng quản trị" };
  assert.equal(P.phanLoai(nq, { trichYeu: [{ loai: "dieu-1", s: "Thông qua báo cáo tài chính năm 2025" }] }).prio, "P3");
  assert.equal(D.soLieu("Căn cứ Luật Doanh nghiệp số 59/2020/QH14, có hiệu lực ngày 01/01/2021", false).length, 0);
  assert.equal(D.soLieu("Ngày đăng ký cuối cùng để thực hiện quyền lấy ý kiến cổ đông bằng văn bản: ngày 21/12/2026", false)[0].k, "ngayDKCCHop");
  assert.equal(D.soLieu("Quyết định này có hiệu lực kể từ ngày 29/4/2026.", false)[0].k, "ngayHieuLuc");
});

test("lịch chạy thử: chỉ quyền đọc, không dùng secret, không xuất bản, không gửi thư", () => {
  const y = fs.readFileSync(path.join(R, ".github/workflows/phan-loai-shadow.yml"), "utf8"), h = fs.readFileSync(path.join(__dirname, "hang-ngay.mjs"), "utf8");
  assert.ok(/permissions:\s*\n\s*contents: read/.test(y)); assert.ok(!/secrets\.|wrangler|contents: write|alerts-run/.test(y)); assert.ok(!/ALERT_|SMTP|pages\.dev|workers\.dev|vndirect/i.test(h));
});
test("cửa sổ 24 giờ kết thúc lúc 21:30 giờ Việt Nam, không đổi khi lịch chạy trễ", async () => {
  const { cuaSo } = await import("./hang-ngay.mjs"), f = t => cuaSo(Date.parse(t)).map(x => new Date(x).toISOString());
  assert.deepEqual(f("2026-12-30T14:40:00Z"), ["2026-12-29T14:30:00.000Z", "2026-12-30T14:30:00.000Z"]);
  assert.deepEqual(f("2026-12-30T17:55:00Z"), f("2026-12-30T14:40:00Z")); assert.deepEqual(f("2026-12-30T14:00:00Z")[1], "2026-12-29T14:30:00.000Z");
});
test("kết quả công khai: bỏ tên người, giữ chức vụ", async () => {
  const { cheTen } = await import("./hang-ngay.mjs"); assert.equal(cheTen("Bổ nhiệm ông Nguyễn Văn A giữ chức vụ Tổng Giám đốc"), "Bổ nhiệm ông [tên] giữ chức vụ Tổng Giám đốc"); assert.equal(cheTen("Công bố thông tin"), "Công bố thông tin");
});
test("bầu Đoàn chủ tịch, Ban kiểm phiếu của đại hội không phải đổi lãnh đạo; bầu Chủ tịch HĐQT thì vẫn là", () => {
  assert.equal(D.tachY("2. Bầu Đoàn chủ tịch Đại hội tiến hành bầu Đoàn chủ tịch\n3. Bầu Ban Thư ký, Ban Kiểm phiếu").length, 0); assert.equal(D.tachY("2. Bầu ông Nguyễn Văn A giữ chức Chủ tịch HĐQT").length, 1);
});
