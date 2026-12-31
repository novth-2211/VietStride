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

/* ---------- trạng thái quyết định, từ phủ định ---------- */
const TT = require("./trang-thai.js"), qd = (t, o) => { const r = k(t, o); return [r.nhom, r.quyetDinh]; };
test("ba câu mẫu của người dùng: tạm dừng, hủy, không thông qua không bị đảo nghĩa", () => {
  const a = k("Nghị quyết HĐQT về việc tạm dừng phát hành cổ phiếu riêng lẻ"), b = k("Nghị quyết HĐQT hủy phương án đầu tư dự án Khu đô thị A"), c = k("Đại hội đồng cổ đông không thông qua chia cổ tức năm 2025");
  assert.deepEqual([a.nhom, a.quyetDinh, a.chieuThayDoi], ["phat-hanh-cp", "tam-dung", "dung"]); assert.match(a.hienThi, /^Tạm dừng: /);
  assert.deepEqual([b.nhom, b.quyetDinh, b.chieuThayDoi], ["dau-tu-von", "huy-bo", "huy"]); assert.match(b.hienThi, /^Hủy bỏ: /);
  assert.deepEqual([c.nhom, c.quyetDinh], ["co-tuc", "khong-thong-qua"]); assert.match(c.hienThi, /^Không thông qua: /);
});
test("đủ các trạng thái", () => {
  for (const [t, x] of [["Tờ trình ĐHĐCĐ về phương án chào bán cổ phiếu riêng lẻ", "de-xuat"], ["Nghị quyết HĐQT thông qua phương án chào bán cổ phiếu riêng lẻ", "thong-qua"], ["HĐQT không chấp thuận phương án chào bán cổ phiếu riêng lẻ", "khong-thong-qua"],
    ["Nghị quyết HĐQT tạm hoãn chào bán cổ phiếu ra công chúng", "tam-dung"], ["Nghị quyết HĐQT hủy bỏ phương án chào bán cổ phiếu ra công chúng", "huy-bo"], ["Nghị quyết HĐQT gia hạn thời gian phân phối cổ phiếu cho cổ đông hiện hữu", "gia-han"],
    ["Nghị quyết HĐQT thay thế Nghị quyết số 12 về phương án chào bán cổ phiếu ra công chúng", "thay-the"], ["Nghị quyết HĐQT hủy Nghị quyết số 09 và thông qua việc chuyển nhượng cổ phần tại CTCP B", "thay-the"],
    ["Nghị quyết HĐQT điều chỉnh tăng kế hoạch lợi nhuận năm 2026", "dieu-chinh-tang"], ["Nghị quyết HĐQT điều chỉnh giảm kế hoạch lợi nhuận năm 2026", "dieu-chinh-giam"], ["Nghị quyết HĐQT điều chỉnh kế hoạch lợi nhuận từ 500 tỷ xuống 320 tỷ", "dieu-chinh-giam"],
    ["Nghị quyết HĐQT điều chỉnh kế hoạch kinh doanh năm 2026", "dieu-chinh"], ["Báo cáo kết quả chào bán cổ phiếu ra công chúng", "hoan-thanh"], ["Phương án chào bán cổ phiếu ra công chúng", "chua-xac-dinh"], ["Giải trình chênh lệch lợi nhuận quý 3", "khong-ap-dung"]]) assert.equal(k(t).quyetDinh, x, t);
});
test("phủ định khó: phủ định của việc hủy, việc không làm, phủ định chỉ thuộc một vế", () => {
  const a = k("Nghị quyết HĐQT không thông qua việc hủy phương án phát hành cổ phiếu riêng lẻ"); assert.deepEqual([a.quyetDinh, a.ve], ["khong-thong-qua", "huy-bo"]); assert.match(a.hienThi, /^Không thông qua việc hủy bỏ/);
  const b = k("Nghị quyết HĐQT về việc không tạm dừng phương án phát hành cổ phiếu riêng lẻ"); assert.notEqual(b.quyetDinh, "tam-dung"); assert.match(b.hienThi, /không tạm dừng/);
  const c = k("Nghị quyết HĐQT thông qua việc không chia cổ tức năm 2025"); assert.equal(c.khongThucHien, true); assert.match(c.hienThi, /^Không thực hiện/); assert.doesNotMatch(c.hienThi, /^Thông qua/);
  assert.deepEqual(qd("Nghị quyết ĐHĐCĐ không thông qua phương án phát hành cổ phiếu riêng lẻ và chia cổ tức"), ["phat-hanh-cp", "khong-thong-qua"]);
  assert.deepEqual(qd("Nghị quyết HĐQT tạm dừng vay vốn tại ngân hàng và thông qua phương án chào bán cổ phiếu riêng lẻ"), ["phat-hanh-cp", "thong-qua"]);
  assert.equal(k("Tờ trình phát hành cổ phiếu riêng lẻ chưa được Đại hội thông qua").quyetDinh === "thong-qua", false);
});
test("chữ hủy, không, chưa, ngừng thuộc tên sự kiện hay tên người thì không phải trạng thái", () => {
  for (const t of ["Quyết định hủy niêm yết cổ phiếu ABC", "Thông báo giao dịch cổ phiếu của người nội bộ Nguyễn Thanh Thủy", "Báo cáo về ngày không còn là cổ đông lớn", "Quyết định tạm ngừng giao dịch cổ phiếu ABC", "Nghị quyết HĐQT về phương án xử lý số cổ phiếu chưa phân phối hết"]) assert.ok(!["huy-bo", "tam-dung", "khong-thong-qua"].includes(k(t).quyetDinh) && !k(t).khongThucHien, t);
});
test("mức P không nói tin tốt hay xấu; việc bị dừng, hủy, bác thì không gán chiều", () => {
  for (const t of ["Nghị quyết HĐQT tạm dừng chào bán cổ phiếu riêng lẻ", "Nghị quyết HĐQT hủy phương án chào bán cổ phiếu riêng lẻ"]) assert.deepEqual([k(t).prio, k(t).dir], ["P1", "chua-ro"], t);
  assert.ok(!/tốt|xấu|tích cực|tiêu cực/i.test(Object.values(TT.NHAN).join())); assert.ok(!/tốt|xấu|tích cực|tiêu cực/i.test(k("Nghị quyết HĐQT chào bán cổ phiếu riêng lẻ").hienThi));
});
test("đủ tám phần trong kết quả, có bằng chứng gốc", () => {
  const r = P.phanLoai({ title: "Nghị quyết HĐQT gia hạn hợp đồng thuê tàu", url: "https://a/1" }); for (const f of ["taiSan", "nhom", "buoc", "quyetDinh", "chieuThayDoi", "prio", "doTinCay"]) assert.ok(r[f], f);
  assert.deepEqual([r.chungCu.nguon, r.chungCu.cum, r.chungCu.url], ["tieu-de", "gia hạn", "https://a/1"]); assert.equal(k("Thông báo số 5").doTinCay, "thap");
});
/* ---------- năm trường hợp lỗi đã gặp trên văn bản thật; câu chữ lấy từ văn bản, tên người đã bỏ ---------- */
const NQ = "Nghị quyết Hội đồng quản trị", doc = (title, ...pages) => { const Y = D.tachY(pages.map((s, i) => ({ p: i + 1, s }))); return P.phanLoai({ title }, { trichYeu: Y }); };
test("C69: tạm dừng chào bán riêng lẻ", () => {
  const r = doc(NQ, "2. Nội dung thông tin công bố: Công ty công bố thông tin Nghị quyết Hội đồng quản trị số 21/2026/NQ-HĐQT ngày 05/12/2026 về việc Tạm dừng\nviệc triển khai Phương án chào bán cổ phiếu riêng lẻ năm 2026", "NGHỊ QUYẾT\nCăn cứ:\nĐiều 1. Thông qua việc tạm dừng triển khai phương án\nĐiều 2. Hội đồng quản trị báo cáo Đại hội đồng cổ đông xem xét các nội dung liên quan đến Phương án chào bán cổ phiếu riêng lẻ");
  assert.deepEqual([r.nhom, r.quyetDinh, r.prio, r.dir], ["phat-hanh-cp", "tam-dung", "P1", "chua-ro"]); assert.equal(r.chungCu.trang, 1);
});
test("CSC: vay vốn; báo cáo tài chính và kế hoạch đi kèm chỉ là hồ sơ vay", () => {
  const r = doc(NQ, "(V/v: Vay vốn, sử dụng tài sản làm biện pháp bảo đảm tại Ngân hàng TMCP Đầu tư và Phát triển Việt Nam)\nCăn cứ Luật Doanh nghiệp\nĐiều 1. Thông qua báo cáo tài chính năm 2025\nĐiều 2. Thông qua Kế hoạch kinh doanh giai đoạn 2026-2027 với các chỉ tiêu chính\nĐiều 3. Thông qua việc vay vốn, bảo lãnh tại Ngân hàng");
  assert.deepEqual([r.nhom, r.prio, r.quyetDinh], ["vay-von", "P3", "thong-qua"]);
  assert.deepEqual([k("Nghị quyết HĐQT thông qua Đề xuất kế hoạch kinh doanh và phương án vay vốn năm 2026-2027 tại Ngân hàng TMCP Công thương").nhom, k("Nghị quyết HĐQT thông qua kế hoạch kinh doanh năm 2027").nhom], ["vay-von", "ke-hoach"]);
});
test("HMR: lấy ý kiến cổ đông; nhân sự trong đó mới là đề xuất", () => {
  const r = doc(NQ, "V/v: thực hiện lấy ý kiến cổ đông bằng văn bản năm 2026\nCăn cứ Điều lệ\nĐiều 2. Thông qua các tài liệu liên quan đến miễn nhiệm và bầu bổ sung Thành viên Hội đồng quản trị");
  assert.deepEqual([r.nhom, r.prio], ["dai-hoi", "P3"]); assert.equal(r.suKien.find(x => x.nhom === "nhan-su").quyetDinh, "de-xuat");
});
test("PTD: đại hội thông qua chuyển nhượng tài sản", () => {
  const r = doc("Nghị quyết Đại hội đồng cổ đông bất thường lần 2 năm 2026", "Điều 1. Thông qua Tờ trình số 10/2026/TTr-HĐQT ngày 19 tháng 11 năm 2026 thông qua phương án chuyển nhượng tài sản của Công ty");
  assert.deepEqual([r.nhom, r.prio, r.quyetDinh], ["dau-tu-von", "P2", "thong-qua"]);
});
test("G36: bầu Đoàn chủ tịch đại hội không phải đổi Chủ tịch HĐQT", () => {
  const r = doc("Biên bản họp, Nghị quyết Đại hội đồng cổ đông bất thường", "2. Bầu Đoàn chủ tịch\nĐại hội tiến hành bầu Đoàn chủ tịch để điều hành Đại hội.\n3. Bầu Ban Thư ký, Ban Kiểm phiếu\nĐiều 1. Thông qua tờ trình tổng mức đầu tư Dự án nhà ở cao tầng"); assert.notEqual(r.nhom, "lanh-dao"); assert.notEqual(r.prio, "P1");
});
test("DPS: vừa đình chỉ mới vừa duy trì hạn chế là tin mới", () => {
  const r = k("Quyết định đưa vào đình chỉ giao dịch, Quyết định duy trì hạn chế giao dịch và Thông báo trạng thái chứng khoán của cổ phiếu DPS"); assert.deepEqual([r.prio, r.phu.tinhTrang, r.phu.bac], ["P1", "moi", "dinh-chi"]);
});
/* ---------- số liệu ---------- */
test("đơn vị, dấu phân cách, kế hoạch và thực hiện, công ty con, hạn mức và khoản vay", () => {
  const g = (s, x = "giaTri") => D.soLieu(s, true).find(y => y.k === x);
  assert.equal(g("Hạn mức tín dụng: 130.000 triệu đồng").v, 130e9); assert.equal(g("Khoản vay 1,5 tỷ đồng").v, 1.5e9); assert.equal(g("Số tiền 250.000 nghìn đồng").v, 250e6);
  assert.deepEqual([g("Tổng giá trị 10,000 tỷ đồng").tinCay, g("Số tiền vay: 10.000.000.000 đồng (Bằng chữ: Một trăm tỷ đồng)").tinCay, g("Số tiền vay: 100.000.000.000 đồng (Bằng chữ: Một trăm tỷ đồng)").tinCay, g("Số tiền vay: 100.000.000.000 đồng").tinCay], ["khong-dung", "khong-dung", "cao", "thap"]);
  assert.deepEqual([g("Hạn mức tín dụng: 130.000 triệu đồng").loaiVay, g("Khoản vay 1,5 tỷ đồng").loaiVay], ["han-muc", "khoan-vay"]);
  assert.deepEqual([g("Tổng giá trị dự kiến: 75.000.000.000 đồng").kyGhi, g("Tổng giá trị đã giải ngân số tiền 75.000.000.000 đồng").kyGhi, g("Tổng giá trị 75.000.000.000 đồng").kyGhi], ["ke-hoach", "thuc-hien", "khong-ro"]);
  assert.equal(g("Công ty con được vay số tiền 75.000.000.000 đồng").chuThe, "cong-ty-con");
  const S = D.soLieu("Số lượng cổ phiếu chào bán: 6.000.000 cổ phiếu. Giá chào bán: 12.500 đồng/cổ phiếu. Tổng giá trị: 75.000.000.000 đồng.", true); assert.ok(S.length === 3 && S.every(x => x.nhan === "khop-phep-nhan" && x.tinCay === "cao"));
});
test("số mang trang; ngày quá xa ngày công bố và chữ số mờ thì không dùng", () => {
  const S = D.soLieu([{ p: 4, cach: "ocr", s: "Nghị quyết này có hiệu lực kể từ ngày 05/12/2016. Tổng giá trị 75.000.000.000 đồng", soMo: ["75.000.000.000"] }], true, { pub: "2026-12-05" });
  assert.deepEqual(S.map(x => [x.k, x.trang, x.tinCay, x.canhBao[0]]), [["giaTri", 4, "khong-dung", "chu-so-mo"], ["ngayHieuLuc", 4, "khong-dung", "ngay-xa-ngay-cong-bo"]]);
});
test("nghị quyết ghi 'thông qua nội dung như sau': lấy nội dung ở dòng kế tiếp; câu dặn dò, tuân thủ không phải sự kiện", () => {
  const f = s => P.phanLoai({ title: "Nghị quyết HĐQT số 407 ngày 28/12/2026" }, { trichYeu: D.tachY(s) });
  const x = f("NGHỊ QUYẾT\nQUYẾT NGHỊ\nĐiều 1. Hội đồng quản trị Tổng công ty thông qua nội dung như sau:\nThống nhất thông qua Phương án phát hành cổ phiếu để tăng vốn điều lệ từ\nnguồn vốn chủ sở hữu của Công ty:\nĐiều 2. Nghị quyết có hiệu lực kể từ ngày ký."); assert.deepEqual([x.nhom, x.quyetDinh, x.prio], ["co-tuc", "thong-qua", "P2"]);
  assert.ok(!D.tachY("Điều 1. Chấp thuận Công ty tham gia hệ thống giao dịch các-bon.\nĐiều 2. Công ty phải tuân thủ quy chế của Sở Giao dịch Chứng khoán.").some(y => y.loai === "dieu-2"));
});
test("giao xây dựng kế hoạch chưa phải là kế hoạch; giao dịch với người liên quan không phải giao dịch cổ phiếu của người nội bộ", () => {
  assert.notEqual(k("Thống nhất giao Ban Tổng Giám đốc xây dựng kế hoạch sản xuất kinh doanh năm 2027").nhom, "ke-hoach");
  assert.notEqual(k("Nghị quyết về giao dịch với người có liên quan năm 2027; phương án phát hành cổ phiếu tăng vốn").nhom, "noi-bo");
});
test("PDF ký số nhiều lần mà phiên bản cuối hỏng: mở phiên bản trước", t => {
  try { require("child_process").execFileSync("pdfinfo", ["-v"], { stdio: "ignore" }); } catch (e) { return t.skip("máy không có poppler"); }
  let s = "%PDF-1.4\n"; const O = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>", "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>"], X = [];
  O.forEach((o, i) => { X.push(s.length); s += `${i + 1} 0 obj\n${o}\nendobj\n`; }); const at = s.length;
  s += `xref\n0 4\n0000000000 65535 f \n${X.map(x => String(x).padStart(10, "0") + " 00000 n \n").join("")}trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n${at}\n%%EOF\n`;
  const hong = s + `1 0 obj\nnull\nendobj\nxref\n1 1\n${String(s.length).padStart(10, "0")} 00000 n \ntrailer\n<< /Size 4 /Root 1 0 R /Prev ${at} >>\nstartxref\n${s.length + 22}\n%%EOF\n`;
  const r = D.docChu(Buffer.from(hong, "latin1"), { ocr: false }); assert.equal(r.soTrang, 1); assert.equal(r.luiPhienBan, 1);
});
test("cổ phiếu người lao động, cổ đông không mua: không được đọc thành công ty không thực hiện", () => {
  for (const t of ["Thông qua phương án xử lý cổ phiếu người lao động không thực hiện mua trong đợt phát hành ESOP", "Nghị quyết HĐQT phương án xử lý cổ phiếu cổ đông hiện hữu không đăng ký mua"]) { const x = k(t); assert.equal(x.khongThucHien, false, t); assert.equal(x.quyetDinh, "thong-qua", t); }
  assert.equal(k("Nghị quyết HĐQT thông qua việc không mua cổ phiếu quỹ").khongThucHien, true);
});
test("trích yếu dừng trước phần Căn cứ; trạng thái không lấy từ chữ 'sửa đổi' của luật; quyết định đính kèm thì ghi là đã thông qua", () => {
  const y = D.tachY("NGHỊ QUYẾT\nV/v: Thông qua chuyển nhượng toàn bộ cổ phần tại công ty liên kết\n- Căn cứ Luật Doanh nghiệp (sửa đổi bởi Luật số 76/2025/QH15);"); assert.ok(!/Căn cứ/.test(y[0].s));
  const f = s => P.phanLoai({ title: "Thay đổi nhân sự" }, { trichYeu: D.tachY(s) }).quyetDinh;
  assert.equal(f("QUYẾT ĐỊNH\nV/v: Thôi giữ chức vụ Giám đốc Công ty"), "thong-qua"); assert.equal(f("ĐƠN TỪ NHIỆM\nV/v: Thôi giữ chức vụ Giám đốc Công ty"), "chua-xac-dinh");
  assert.ok(D.tachY("NGHỊ QUYẾT CỦA HỘI ĐỒNG QUẢN TRỊ\n(W% Thông qua và ban hành Quy chế công bố thông tin)").some(z => /Quy chế công bố/.test(z.s)));
});
test("biên bản họp: trạng thái của tờ trình lấy theo tỷ lệ tán thành ghi trong biên bản, không có tỷ lệ thì vẫn là đề xuất", () => {
  const f = tl => { const y = D.tachY("BIÊN BẢN HỌP\n4.1. Tờ trình số 367/TTr-HĐQT ngày 25/11/2026 về việc chi trả cổ tức\nbằng tiền năm 2025.\n" + (tl ? `Tán thành: 103.434.640 cổ phần, chiếm ${tl} % tổng số cổ phần\nKhông tán thành: 0 cổ phần, chiếm 0 %` : "Đại hội thảo luận.")); const x = P.phanLoai({ title: "Nghị quyết Đại hội đồng cổ đông bất thường năm 2026" }, { trichYeu: y }); return [x.nhom, x.quyetDinh]; };
  assert.deepEqual(f("100"), ["co-tuc", "thong-qua"]); assert.deepEqual(f("31,5"), ["co-tuc", "khong-thong-qua"]); assert.deepEqual(f("55"), ["co-tuc", "de-xuat"]); assert.deepEqual(f(""), ["co-tuc", "de-xuat"]);
});
test("'thông qua đề xuất' là đã thông qua; 'thông qua đề xuất đại hội' vẫn là đề xuất", () => {
  assert.equal(k("Nghị quyết HĐQT thông qua đề xuất kế hoạch kinh doanh và phương án vay vốn tại Ngân hàng").quyetDinh, "thong-qua");
  assert.equal(k("Nghị quyết HĐQT thông qua việc đề xuất đại hội đồng cổ đông chia cổ tức").quyetDinh, "de-xuat");
});
test("lỗi gặp ở lần đo 30/12: theo đề xuất, để thông qua, chuyển sàn, giao xây dựng kế hoạch, kiểm toán", () => {
  const f = (t, s) => P.phanLoai({ title: t }, { trichYeu: D.tachY(s) }), NQ = "Nghị quyết Hội đồng quản trị";
  assert.equal(k("Nghị quyết HĐQT về việc chấp thuận ký kết hợp đồng theo đề xuất của Giám đốc tại Tờ trình số 527").quyetDinh, "thong-qua");
  assert.equal(k("Thông báo ngày ĐKCC lấy ý kiến cổ đông bằng văn bản để thông qua Nghị quyết ĐHĐCĐ").quyetDinh, "de-xuat");
  let x = f(NQ, "NGHỊ QUYẾT\nĐiều 1. Thông qua việc triển khai đăng ký niêm yết cổ phiếu tại HOSE.\nĐiều 2. Thông qua việc hủy đăng ký giao dịch cổ phiếu trên sàn UPCoM."); assert.notEqual(x.prio, "P1"); assert.notEqual(x.quyetDinh, "huy-bo");
  assert.equal(f(NQ, "NGHỊ QUYẾT\nĐiều 1. Hủy đăng ký giao dịch cổ phiếu do công ty không còn là công ty đại chúng.").prio, "P1");
  assert.notEqual(f(NQ, "NGHỊ QUYẾT\nĐiều 2: Thông qua giao Ban Điều hành triển khai thực hiện đảm bảo chỉ tiêu tài chính Đại hội đồng cổ đông thường niên đã thông qua và Xây dựng kế hoạch kinh doanh năm 2027.").nhom, "ke-hoach");
  assert.equal(f(NQ, "NGHỊ QUYẾT\nV/v: Phê duyệt đơn vị kiểm toán Báo cáo tài chính năm 2026").nhom, "kiem-toan");
  assert.equal(k("Đính chính Báo cáo tình hình QTCT bán niên năm 2026").nhom, "quan-tri"); assert.equal(k("Báo cáo thay đổi sở hữu của cổ đông Nguyễn Văn A").nhom, "co-dong-lon");
});
test("thông báo tình trạng chứng khoán: ra khỏi một diện nhưng vẫn ở diện khác thì không được hiện là đã ra khỏi", () => {
  const x = P.phanLoai({ title: "Thông báo về tình trạng chứng khoán của cổ phiếu" }, { trichYeu: D.tachY("1. Cổ phiếu ABC được đưa ra khỏi diện cảnh báo kể từ ngày 21/8/2026\n2. Cổ phiếu ABC giữ nguyên diện cảnh báo như sau:") }); assert.deepEqual([x.nhom, x.prio, x.phu.tinhTrang], ["rui-ro", "P2", "duy-tri"]);
});
test("rủi ro nặng nêu trong thân công văn ngắn được lấy ra; mục lục và điều luật viện dẫn thì không", () => {
  const f = s => P.phanLoai({ title: "Công bố thông tin bất thường" }, { trichYeu: D.tachY([{ p: 1, s }]) });
  assert.equal(f("Công ty được biết Cơ quan Cảnh sát Điều tra đã\ntiến hành khởi tố bị can đối với ông Nguyễn Văn A.").prio, "P1"); assert.notEqual(f("Căn cứ Luật Chứng khoán quy định trường hợp bị hủy tư cách công ty đại chúng").prio, "P1");
  assert.equal(D.tachY("ĐIỀU LỆ\nĐiều 5. Việc bầu, bổ nhiệm thành viên................ 23").length, 0);
});
test("số liệu: không lấy số không đăng ký mua, tỷ lệ phần trăm, vốn đang lưu hành, phép tính ví dụ; lấy nhu cầu tín dụng và số chỉ có phần bằng chữ", () => {
  const g = s => D.soLieu(s, true).map(x => [x.k, x.v]);
  assert.deepEqual(g("Số lượng cổ phiếu cổ đông hiện hữu không đăng ký mua, không nộp tiền mua: 174.915 cổ phiếu."), []); assert.deepEqual(g("tổng số cổ phiếu đã phát hành: 100%."), []);
  assert.deepEqual(g("Tổng giá trị cổ phiếu đang lưu hành: 181.558.680.000 đồng"), []); assert.deepEqual(g("Ví dụ: số cổ phiếu trả cổ tức được nhận tạm tính là 555*9% = 49,95"), []);
  assert.deepEqual(g("Tổng nhu cầu tín dụng: 580.411.442.000 VNĐ"), [["giaTri", 580411442000]]);
  const x = D.soLieu("Giá trị phần vốn góp chuyển nhượng: 920.000.000 (Chín trăm hai mươi triệu đồng)", true)[0]; assert.deepEqual([x.v, x.tinCay], [920e6, "cao"]);
});
test("kế hoạch chỉ là mục đích vay vốn thì không thành tin kế hoạch; kế hoạch quý là P2; hồ sơ dự án là đầu tư", () => {
  const f = s => P.phanLoai({ title: "Nghị quyết HĐQT số 124 ngày 05/11/2026" }, { trichYeu: [{ loai: "dieu-1", s, vb: true }] });
  let r = f("Thông qua chủ trương huy động vốn trung - dài hạn nước ngoài để phục vụ kế hoạch sản xuất kinh doanh của Công ty"); assert.notEqual(r.nhom, "ke-hoach"); assert.notEqual(r.prio, "P1");
  assert.equal(f("Phê duyệt chủ trương huy động khoản vay hợp vốn nước ngoài").nhom, "vay-von");
  r = f("Thông qua kết quả thực hiện kế hoạch SXKD quý III năm 2026; Kế hoạch SXKD quý IV năm 2026"); assert.deepEqual([r.nhom, r.prio], ["ke-hoach", "P2"]);
  assert.equal(f("Thông qua điều chỉnh kế hoạch sản xuất kinh doanh năm 2026").prio, "P1");
  assert.equal(f("Thông qua Báo cáo nghiên cứu khả thi (FS) Dự án Đầu tư xây dựng Nhà máy làm cơ sở trình Đại hội đồng cổ đông bất thường").nhom, "dau-tu-von");
  assert.equal(f("thông qua giao dịch mua bán ngoại tệ giao ngay giữa ngân hàng A và ngân hàng B").nhom, "lien-quan");
});
test("tờ trình kèm biên bản đại hội: lấy ra nhưng ghi là đề xuất; tài liệu họp gửi trước thì không nâng mức", () => {
  const y = D.tachY([{ p: 1, s: "BIÊN BẢN HỌP" }, { p: 40, s: "Tp. Hồ Chí Minh, ngày 18 tháng 12 năm 2026\nTỜ TRÌNH\nVề việc thông qua điều chỉnh kế hoạch SXKD năm 2026\n- Căn cứ Luật doanh nghiệp" }]);
  assert.equal(y.length, 1); assert.equal(y[0].loai, "to-trinh");
  const r = P.phanLoai({ title: "Biên bản họp, Nghị quyết ĐHĐCĐ bất thường năm 2026" }, { trichYeu: y }); assert.equal(r.prio, "P1"); assert.equal(r.quyetDinh, "de-xuat");
  assert.notEqual(P.phanLoai({ title: "Nghị quyết HĐQT thông qua tài liệu họp ĐHĐCĐ" }, { trichYeu: y }).prio, "P1");
});
test("số liệu song ngữ: bản tiếng Anh khớp thì tin cậy cao, lệch thì không dùng; đính chính chỉ lấy câu đã sửa", () => {
  let x = D.soLieu("Hạn mức bảo lãnh tối đa: 6 tỷ đồng/ 60 billion VND;", true)[0]; assert.equal(x.tinCay, "khong-dung"); assert.deepEqual(x.canhBao, ["lech-tieng-anh"]); assert.equal(x.tiengAnh, 60e9);
  x = D.soLieu("Hạn mức vay vốn: 30 tỷ đồng/ 30 billion VND;", true)[0]; assert.deepEqual([x.v, x.tinCay, x.nhan], [30e9, "cao", "khop-tieng-anh"]);
  const y = D.soLieu("- Nội dung trước đính chính: tổng số cổ phiếu đã phân phối là 150.846.890.000 cổ phiếu - Nội dung sau đính chính: tổng số cổ phiếu đã phân phối là 15.084.689 cổ phiếu", true).filter(z => z.k === "slPhatHanh"); assert.deepEqual(y.map(z => z.v), [15084689]);
  assert.equal(D.soLieu("Giới hạn vay tín dụng tối đa: 4.263.000.000.000 VND (Bằng chữ: Bốn nghìn hai trăm sáu mươi ba tỷ đồng)", true)[0].tinCay, "cao");
});

/* ---------- 2.3: lỗi đảo nghĩa của kiểm định mù lần 1 và các câu cùng kiểu ---------- */
const dn = t => { const r = P.phanLoai({ title: t, code: "XYZ" }); return [r.nhom, r.phu.tinhTrang || "-", r.quyetDinh]; }, moi = (B, f = dn) => { for (const [t, ...x] of B) assert.deepEqual(f(t), x, t); };
test("cưỡng chế: áp dụng là rủi ro mới; chấm dứt, thu hồi, không còn là gỡ rủi ro; tiếp tục là duy trì (lỗi PXM)", () => moi([
  ["Quyết định áp dụng biện pháp cưỡng chế thi hành quyết định hành chính thuế", "rui-ro", "moi", "thong-qua"], ["Quyết định cưỡng chế bằng biện pháp ngừng sử dụng hóa đơn", "rui-ro", "moi", "thong-qua"],
  ["Quyết định về việc chấm dứt hiệu lực Quyết định cưỡng chế thi hành quyết định hành chính về quản lý thuế", "go-rui-ro", "ra-khoi", "thong-qua"], ["Quyết định chấm dứt việc cưỡng chế bằng biện pháp ngừng sử dụng hóa đơn", "go-rui-ro", "ra-khoi", "thong-qua"],
  ["Quyết định thu hồi quyết định cưỡng chế số 123", "go-rui-ro", "ra-khoi", "thong-qua"], ["Thông báo về việc không còn bị cưỡng chế thuế", "go-rui-ro", "ra-khoi", "thong-qua"], ["Quyết định gỡ bỏ phong tỏa tài khoản", "go-rui-ro", "ra-khoi", "thong-qua"],
  ["Quyết định tiếp tục áp dụng cưỡng chế thuế", "rui-ro", "duy-tri", "thong-qua"]]));
test("diện cảnh báo, kiểm soát: vào, ra, hủy quyết định, bị bác, giữ nguyên, nặng hơn, nhẹ hơn", () => moi([
  ["Quyết định đưa cổ phiếu ABC vào diện cảnh báo", "rui-ro", "moi", "thong-qua"], ["Quyết định đưa cổ phiếu ABC ra khỏi diện cảnh báo", "go-rui-ro", "ra-khoi", "thong-qua"], ["Quyết định hủy bỏ quyết định đưa cổ phiếu ABC vào diện cảnh báo", "go-rui-ro", "ra-khoi", "thong-qua"],
  ["Thông báo chưa đủ điều kiện đưa cổ phiếu ABC ra khỏi diện cảnh báo", "rui-ro", "duy-tri", "thong-qua"], ["Quyết định không chấp thuận đưa cổ phiếu ra khỏi diện kiểm soát", "rui-ro", "duy-tri", "khong-thong-qua"], ["Quyết định giữ nguyên diện cảnh báo đối với cổ phiếu ABC", "rui-ro", "duy-tri", "thong-qua"],
  ["Quyết định chuyển cổ phiếu ABC từ diện cảnh báo sang diện kiểm soát", "rui-ro", "nang-muc", "thong-qua"], ["Quyết định chuyển cổ phiếu ABC từ diện hạn chế giao dịch xuống diện kiểm soát", "go-rui-ro", "ha-muc", "thong-qua"], ["Quyết định chuyển cổ phiếu ABC từ diện đình chỉ giao dịch sang diện hạn chế giao dịch", "go-rui-ro", "ha-muc", "thong-qua"]]));
const dt = t => { const r = P.phanLoai({ title: t, code: "XYZ" }); return [r.quyetDinh, r.doiTuong || "-", r.prio]; };
test("chữ 'thông qua' đứng trước không che mất hủy, dừng, rút, chấm dứt (lỗi VTD, SCI)", () => moi([
  ["Nghị quyết HĐQT thông qua việc phát hành cổ phiếu riêng lẻ", "thong-qua", "-", "P1"], ["Nghị quyết HĐQT thông qua việc hủy phát hành cổ phiếu riêng lẻ", "huy-bo", "phuong-an", "P1"], ["Nghị quyết HĐQT thông qua việc tạm dừng chào bán cổ phiếu ra công chúng", "tam-dung", "phuong-an", "P1"],
  ["Nghị quyết HĐQT thông qua việc xin dừng xem xét hồ sơ đăng ký chào bán thêm cổ phiếu ra công chúng", "tam-dung", "ho-so", "P1"], ["Công văn đề nghị dừng xem xét Hồ sơ đăng ký chào bán cổ phiếu ra công chúng", "tam-dung", "ho-so", "P1"], ["Thông qua việc đề nghị UBCKNN tạm ngừng thẩm định hồ sơ chào bán cổ phiếu riêng lẻ", "tam-dung", "ho-so", "P1"],
  ["Nghị quyết HĐQT thông qua việc rút hồ sơ đăng ký chào bán cổ phiếu ra công chúng", "huy-bo", "ho-so", "P1"], ["Nghị quyết HĐQT thông qua việc chấm dứt triển khai phương án chào bán cổ phiếu riêng lẻ", "huy-bo", "phuong-an", "P1"], ["Nghị quyết HĐQT thông qua việc không tiếp tục thực hiện phương án chào bán cổ phiếu riêng lẻ", "huy-bo", "phuong-an", "P1"],
  ["Nghị quyết HĐQT không thông qua phương án chào bán cổ phiếu riêng lẻ", "khong-thong-qua", "phuong-an", "P1"]], dt));
test("hủy ngày chốt khác hủy cả phương án; điều chỉnh tăng khác điều chỉnh giảm", () => moi([
  ["Thông báo hủy ngày đăng ký cuối cùng thực hiện quyền mua cổ phiếu chào bán thêm", "huy-bo", "ngay-chot", "P2"], ["Nghị quyết HĐQT hủy toàn bộ phương án chào bán thêm cổ phiếu cho cổ đông hiện hữu", "huy-bo", "phuong-an", "P1"], ["Thông báo hủy ngày đăng ký cuối cùng trả cổ tức bằng tiền", "huy-bo", "ngay-chot", "P3"], ["Nghị quyết HĐQT hủy chi trả cổ tức năm 2025 bằng tiền", "huy-bo", "phuong-an", "P2"],
  ["Nghị quyết HĐQT điều chỉnh tỷ lệ cổ tức bằng tiền từ 10% lên 15%", "dieu-chinh-tang", "phuong-an", "P2"], ["Nghị quyết HĐQT điều chỉnh tỷ lệ cổ tức bằng tiền từ 15% xuống 10%", "dieu-chinh-giam", "phuong-an", "P2"], ["Nghị quyết HĐQT điều chỉnh giảm số lượng cổ phiếu chào bán riêng lẻ", "dieu-chinh-giam", "phuong-an", "P1"]], dt));
test("VTD trong văn bản: trích yếu nói 'triển khai hồ sơ' nhưng mục I là xin dừng xem xét hồ sơ", () => {
  const s = "NGHỊ QUYẾT\n(V/v: Kế hoạch triển khai hồ sơ đăng ký chào bán thêm cổ phiếu ra công chúng\ncho cổ đông hiện hữu)\nNGHỊ QUYẾT\nI. Thông qua việc xin dừng xem xét hồ sơ đăng ký chào bán thêm cổ phiếu ra công\nchúng của Công ty theo Giấy đăng ký chào bán\n2. Thông qua việc triển khai nộp bộ hồ sơ đăng ký chào bán thêm cổ phiếu ra công\nchúng ngay sau khi cập nhật hồ sơ.";
  const x = P.phanLoai({ title: "Nghị quyết Hội đồng quản trị" }, { trichYeu: D.tachY(s) }); assert.deepEqual([x.nhom, x.quyetDinh, x.prio, x.dir], ["phat-hanh-cp", "tam-dung", "P1", "chua-ro"]);
});
/* ---------- 2.3: phát hành có thu tiền hay không ---------- */
test("mười ba hình thức tăng vốn, góp vốn được tách riêng (gồm lỗi PHP, BT1, CCL)", () => moi([
  ["Nghị quyết HĐQT chào bán cổ phiếu riêng lẻ cho nhà đầu tư chuyên nghiệp", "phat-hanh-cp", "co", "quyet-dinh"], ["Nghị quyết HĐQT triển khai chào bán cổ phiếu ra công chúng", "phat-hanh-cp", "co", "quyet-dinh"], ["Nghị quyết HĐQT chào bán cổ phiếu cho cổ đông hiện hữu", "phat-hanh-cp", "co", "quyet-dinh"],
  ["Thông báo thực hiện quyền mua cổ phiếu phát hành thêm", "phat-hanh-cp", "co", "quyet-dinh"], ["Nghị quyết HĐQT phát hành trái phiếu chuyển đổi", "phat-hanh-cp", "co", "quyet-dinh"], ["Thông báo phát hành cổ phiếu trả cổ tức năm 2025", "co-tuc", "co-phieu", "quyet-dinh"],
  ["Thông báo phát hành cổ phiếu tăng vốn từ nguồn vốn chủ sở hữu", "co-tuc", "co-phieu-thuong", "quyet-dinh"], ["Nghị quyết HĐQT phát hành cổ phiếu theo chương trình ESOP", "esop", "-", "quyet-dinh"], ["Nghị quyết HĐQT phát hành cổ phiếu hoán đổi nợ", "phat-hanh-cp", "khong", "quyet-dinh"],
  ["Nghị quyết HĐQT về việc góp vốn vào Công ty TNHH X", "dau-tu-von", "-", "quyet-dinh"], ["Nghị quyết HĐQT đăng ký mua cổ phần phát hành thêm của công ty con", "dau-tu-von", "-", "quyet-dinh"], ["Thông báo chào bán cổ phiếu của Công ty X do Tổng công ty sở hữu", "dau-tu-von", "-", "quyet-dinh"],
  ["Người nội bộ đăng ký mua tiếp cổ phiếu chưa phân phối hết trong đợt chào bán", "noi-bo", "-", "quyet-dinh"], ["Báo cáo kết quả chào bán cổ phiếu riêng lẻ", "phat-hanh-cp", "co", "ket-qua"], ["Báo cáo tiến độ sử dụng vốn thu được từ đợt chào bán", "su-dung-von", "-", "su-dung-von"],
  ["Nghị quyết HĐQT tăng vốn điều lệ, sửa đổi điều lệ công ty sau phát hành cổ phiếu trả cổ tức", "co-tuc", "co-phieu", "ket-qua"]], t => { const r = P.phanLoai({ title: t, code: "XYZ" }); return [r.nhom, r.phu.thuTien || r.phu.loai || "-", r.buoc]; }));
test("tiêu đề chỉ ghi 'tăng vốn': giữ khong-ro và báo cần đọc; văn bản có bằng chứng thì kết luận, bằng chứng trái nhau thì không ép", () => {
  const it = { title: "Nghị quyết HĐQT về việc tăng vốn điều lệ" }, f = v => P.phanLoai(it, { trichYeu: [], vanBanDu: v }), a = P.phanLoai(it); assert.deepEqual([a.phu.thuTien, a.canDoc, a.lyDo], ["khong-ro", true, "thieu-hinh-thuc"]);
  let x = f("Giá chào bán: 12.000 đồng/cổ phiếu. Phương án sử dụng số tiền thu được từ đợt chào bán. Tỷ lệ thực hiện quyền mua 2:1."); assert.deepEqual([x.nhom, x.phu.thuTien, x.prio, x.chungCu.dau.length >= 3], ["phat-hanh-cp", "co", "P1", true]);
  x = f("Phát hành cổ phiếu tăng vốn cổ phần từ nguồn vốn chủ sở hữu. Mệnh giá phát hành: 10.000 đồng/cổ phần."); assert.deepEqual([x.nhom, x.phu.loai], ["co-tuc", "co-phieu-thuong"]);
  x = f("Giới hạn vay không vượt 10% vốn chủ sở hữu."); assert.equal(x.phu.thuTien, "khong-ro");
  x = f("Tăng vốn từ nguồn vốn chủ sở hữu. Giá phát hành: 12.000 đồng."); assert.deepEqual([x.phu.thuTien, x.phu.mauThuan], ["khong-ro", true]);
  assert.equal(f("Công ty kính báo.").canDoc, true);
});
/* ---------- 2.3: không áp dụng khác chưa xác định ---------- */
test("văn bản không có tiến trình ghi 'khong-ap-dung'; thiếu thông tin vẫn là 'chua-xac-dinh'; suy từ loại văn bản thì ghi rõ", () => {
  for (const t of ["Giải trình chênh lệch lợi nhuận quý 3", "Báo cáo tài chính quý 3 năm 2025", "Báo cáo tình hình quản trị công ty năm 2025", "Công văn của UBCKNN về tài liệu báo cáo phát hành cổ phiếu trả cổ tức"]) assert.equal(k(t).quyetDinh, "khong-ap-dung", t);
  const a = k("Thông báo ngày ĐKCC trả cổ tức bằng tiền"); assert.equal(a.quyetDinh, "thong-qua"); assert.ok(a.suyTu); assert.notEqual(a.doTinCay, "cao"); assert.ok(!k("Nghị quyết HĐQT thông qua chi trả cổ tức bằng tiền").suyTu);
  assert.equal(k("Phương án chào bán cổ phiếu ra công chúng").quyetDinh, "chua-xac-dinh");
  assert.deepEqual([k("Đính chính Nghị quyết HĐQT về việc chào bán cổ phiếu riêng lẻ").quyetDinh, k("Đính chính Nghị quyết HĐQT về việc chào bán cổ phiếu riêng lẻ").buoc], ["dieu-chinh", "thu-tuc"]);
  assert.equal(k("Hủy tư cách công ty đại chúng theo công văn của Ủy ban Chứng khoán Nhà nước").buoc, "quyet-dinh");
});
test("đọc văn bản: 'Điều I', dòng song ngữ, chức danh người ký viết hoa không thành nội dung", () => {
  assert.match(D.tachY("Điều I. Thông qua việc gia hạn thời gian tổ chức Đại hội đồng cổ đông thường niên")[0].s, /gia hạn/); assert.match(D.tachY("Điều 1/ Article I:\nChuyển nhượng quyền thuê đất và tài sản gắn liền với đất")[0].s, /^Chuyển nhượng/);
  assert.ok(!/CHỦ TỊCH/.test(D.tachY("QUYẾT ĐỊNH\n(V/v: Bổ nhiệm nhân sự\nCHỦ TỊCH HĐQT CÔNG TY CỔ PHẦN A)")[0]?.s || ""));
});
test("bằng chứng hình thức phát hành không lấy từ bản điều lệ kèm theo", () => {
  const t = D.truocPhuLuc([{ s: "NGHỊ QUYẾT\nĐiều 1. Thông qua tăng vốn điều lệ" }, { s: "Điều 3. Thông qua Điều lệ sửa đổi đính kèm" }, { s: "ĐIỀU LỆ\nCÔNG TY CỔ PHẦN A" }, { s: "Công ty được chào bán cổ phiếu riêng lẻ" }]); assert.ok(/đính kèm/.test(t) && !/chào bán/.test(t));
});
