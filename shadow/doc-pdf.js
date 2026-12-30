/* VietStride – đọc PDF công bố thông tin, CHẠY SONG SONG (shadow). Không tệp nào của trang hay của Worker gọi tới tệp này.
   PDF → chữ (pdftotext; trang không có lớp chữ thì OCR bằng tesseract tiếng Việt) → trích yếu, các Điều, số liệu có bằng chứng.
   - Cần poppler-utils, tesseract-ocr, tesseract-ocr-vie (miễn phí, chạy tại chỗ, không gửi văn bản đi đâu).
   - Không lưu toàn văn. Dòng trích ra được che số giấy tờ, điện thoại, email trước khi ghi (kho mã công khai).
   - Số đọc bằng OCR luôn gắn nhãn chưa xác minh; không có số nào được tự suy ra.
   node shadow/doc-pdf.js <tệp.pdf> ["tiêu đề tin"] */
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), { execFileSync } = require("child_process");
const { phanLoai, norm } = require("./phan-loai.js");
const VER = "1.1-shadow", MAX_PAGE = 6, DPI = 200;

const run = (cmd, args, ms) => execFileSync(cmd, args, { timeout: ms, maxBuffer: 64e6, stdio: ["ignore", "pipe", "ignore"], env: { ...process.env, OMP_THREAD_LIMIT: "1" } }).toString("utf8");
/* lớp chữ dùng được: đủ dài và có chữ tiếng Việt có dấu (nhiều bản chụp có lớp chữ hỏng, không dấu hoặc toàn ký tự lạ) */
function chuTot(s) {
  const t = String(s || "").replace(/\s+/g, " ").trim(); if (t.length < 80) return false;
  const L = (t.match(/\p{L}/gu) || []).length, V = (t.match(/[ăâđêôơưáàảãạấầẩẫậắằẳẵặéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/giu) || []).length;
  return L / t.length > 0.5 && V / L > 0.08;
}
/* khung chữ ký số nằm trong lớp chữ của trang CHỤP ("Digitally signed by CÔNG TY…", "Ký bởi…"): bỏ đi trước khi xét, nếu không trang chụp bị coi là có chữ và không được OCR */
const boChuKy = s => String(s || "").replace(/(Digitally signed by|Signature Not Verified|Signature valid)[\s\S]{0,900}?(Version:\s*[\d.\s]+|[+-]\d\d'?:?\d\d'?|\d\d:\d\d:\d\d)/g, " ").replace(/^(Ký bởi|Ký ngày|Người ký|Thời gian ký|DN:|OID|Reason:|Location:|Date:|MST:).*$/gmu, " ");
const trangCoChu = s => { const t = boChuKy(s); return chuTot(t) && (t.match(/(?<!\p{L})\p{Ll}{2,}(?!\p{L})/gu) || []).length >= 40; };
function docChu(buf, o = {}) {
  if (!Buffer.isBuffer(buf) || buf.length < 100 || !buf.subarray(0, 1024).includes("%PDF-")) return { loi: "khong-phai-pdf", trang: [] };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cbtt-")), f = path.join(dir, "d.pdf"), t0 = Date.now();
  try {
    fs.writeFileSync(f, buf);
    let n = 0; try { n = +(run("pdfinfo", [f], 20000).match(/^Pages:\s+(\d+)/m) || [])[1] || 0; } catch (e) { return { loi: "pdf-hong-hoac-khoa", trang: [] }; }
    const max = Math.min(n, o.maxPage || MAX_PAGE), trang = [];
    for (let p = 1; p <= max; p++) {
      let s = ""; try { s = run("pdftotext", ["-f", p, "-l", p, "-enc", "UTF-8", f, "-"].map(String), 30000); } catch (e) { /* thử OCR */ }
      if (trangCoChu(s)) { trang.push({ p, cach: "chu", s: boChuKy(s).normalize("NFC") }); continue; }
      if (o.ocr === false) { trang.push({ p, cach: "bo-qua", s: "" }); continue; }
      try {
        const img = path.join(dir, "p" + p); run("pdftoppm", ["-f", p, "-l", p, "-r", o.dpi || DPI, "-gray", "-singlefile", "-png", f, img].map(String), 60000);
        const tsv = run("tesseract", [img + ".png", "-", "-l", "vie", "--psm", "4", "tsv"], 90000), g = tuTsv(tsv); trang.push({ p, cach: "ocr", s: suaDau(g.s.normalize("NFC")), tinCay: g.c });
      } catch (e) { trang.push({ p, cach: "loi-ocr", s: "" }); }
    }
    return { soTrang: n, daDoc: max, cat: n > max, trang, ms: Date.now() - t0 };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
function tuTsv(tsv) {
  const L = new Map(); let c = 0, n = 0;
  for (const r of tsv.split("\n").slice(1)) { const x = r.split("\t"); if (x.length < 12 || x[0] !== "5" || !x[11].trim()) continue; const k = x.slice(1, 5).join("."); L.set(k, (L.get(k) ? L.get(k) + " " : "") + x[11].trim()); c += +x[10]; n++; }
  return { s: [...L.values()].join("\n"), c: n ? Math.round(c / n) : 0 };
}

/* OCR hay nhầm dấu thanh ("cố phiếu", "chuyến nhượng", "Tống Giám đốc"). Chỉ sửa những cụm nghiệp vụ từ 2 tiếng trở lên có cùng chữ cái
   khi bỏ dấu; không đụng tên riêng và chữ số. Bản có lớp chữ không qua bước này. */
const CUM = `cổ phiếu|cổ phần|cổ tức|cổ đông|vốn cổ phần|quyền mua|chào bán|phát hành|riêng lẻ|ra công chúng|hiện hữu|người lao động|vốn chủ sở hữu|vốn điều lệ|vốn góp|góp vốn|thoái vốn|chuyển nhượng|chuyển đổi|trái phiếu|chứng quyền|tổng giám đốc|phó tổng giám đốc|chủ tịch|hội đồng quản trị|ban kiểm soát|kế toán trưởng|bổ nhiệm|miễn nhiệm|từ nhiệm|bãi nhiệm|thay đổi nhân sự|bằng tiền|bằng cổ phiếu|tạm ứng|ngày đăng ký cuối cùng|ngày thanh toán|vay vốn|hạn mức|tín dụng|bảo lãnh|thế chấp|chi nhánh|phòng giao dịch|địa điểm|kế hoạch|kinh doanh|sản xuất|lợi nhuận|doanh thu|báo cáo tài chính|kiểm toán|soát xét|ngoại trừ|cảnh báo|kiểm soát|hạn chế giao dịch|đình chỉ|niêm yết|hủy niêm yết|giải thể|phá sản|xử phạt|vi phạm|hợp đồng|giao dịch|liên quan|người nội bộ|đầu tư|dự án|công ty con|sáp nhập|chào mua công khai|số lượng|giá trị|tỷ lệ|tỷ đồng|triệu đồng|kể từ ngày|thông qua|về việc|quyết nghị|điều chỉnh|sở hữu nước ngoài`.split("|");
const boDau = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D"), KHUNG = CUM.map(c => [boDau(c), c.split(" ")]).sort((a, b) => b[0].length - a[0].length);
const TU_KHUNG = new Map(); for (const [k, w] of KHUNG) { const f = k.split(" ")[0]; if (!TU_KHUNG.has(f)) TU_KHUNG.set(f, []); TU_KHUNG.get(f).push([k.split(" "), w]); }
function suaDau(s) {
  return s.split("\n").map(line => { const P = line.split(/(\p{L}+)/u), I = []; P.forEach((x, i) => { if (i % 2) I.push(i); }); const B = I.map(i => boDau(P[i].normalize("NFC")).toLowerCase());
    for (let a = 0; a < I.length; a++) for (const [k, w] of TU_KHUNG.get(B[a]) || []) {
      if (!k.every((x, j) => B[a + j] === x && (j === 0 || P[I[a + j] - 1] === " "))) continue;
      k.forEach((_, j) => { const o = P[I[a + j]]; P[I[a + j]] = [...w[j]].map((c, n) => { const oc = [...o.normalize("NFC")][n]; return oc && oc !== oc.toLowerCase() ? c.toUpperCase() : c; }).join(""); }); a += k.length - 1; break; }
    return P.join(""); }).join("\n");
}

/* ---------- trích yếu, các Điều ---------- */
const che = s => String(s).replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[email]").replace(/((?:CCCD|CMND|CMTND|căn cước|hộ chiếu|passport|định danh)[^\d\n]{0,40})[A-Z]?\d[\d. ]{6,}/giu, "$1[số giấy tờ]").replace(/(?<![\d.,])(?:\+84|0)(?:[ .-]?\d){9,10}(?!\d)/g, "[số điện thoại]").replace(/(?<![\d.,])\d{12}(?!\d)/g, "[số giấy tờ]");
const gon = s => s.replace(/\s+/g, " ").trim();
/* điều khoản thi hành ("các ông bà… Kế toán trưởng… chịu trách nhiệm") không phải nội dung sự kiện */
const THI_HANH = /(chịu|có) trách nhiệm (thi hành|thực hiện|tổ chức|triển khai)|(nghị quyết|quyết định) này (có|được|sẽ có)? ?hiệu lực|có hiệu lực (thi hành )?(kể )?từ|thi hành (nghị quyết|quyết định)|(nghị quyết|quyết định) này (để )?thi hành|^Điều \d+[^\p{L}]*(điều khoản|tổ chức) (thi hành|thực hiện)/iu;
const UY_QUYEN = /^\W*(thống nhất )?(giao|ủy quyền|uỷ quyền|giao\/ủy quyền|chỉ định người đại|cử người|tổ chức (triển khai|thực hiện))(?!\p{L})(?! dịch)|^\W*triển khai thực hiện/iu;   // "Giao Tổng Giám đốc tổ chức thực hiện…": phân công, không phải sự kiện
const HET = /^(căn cứ|kính gửi|nơi nhận|hội đồng quản trị$|quyết nghị|quyết định:?$|điều \d|\d+\.|chúng tôi|công ty .{3,80} (xin|trân trọng))/iu;
function tachY(s) {
  const D = s.split(/\n/).map(gon).filter(Boolean), out = [], add = (loai, x) => { x = gon(x).replace(/^[\s:.\-–"“(]+|[\s"”)]+$/g, ""); if (x.length > 12 && !out.some(y => y.s === x)) out.push({ loai, s: x.slice(0, 400) }); };
  const noi = (i, first, k = 3) => { let x = first; for (let j = i + 1; j < Math.min(D.length, i + 1 + k); j++) { if (HET.test(D[j]) || /[.;:]$/.test(x)) break; x += " " + D[j]; } return x; };
  /* quy chế, quy định đính kèm cũng đánh số "Điều": chỉ lấy tới trước phần đó */
  const qc = D.findIndex(d => /^Điều\s*\d+\W+(quy định chung|phạm vi điều chỉnh|giải thích (thuật ngữ|từ ngữ)|đối tượng áp dụng)/iu.test(d));
  D.forEach((d, i) => {
    let m;
    if (qc >= 0 && i >= qc) return;
    if ((m = d.match(/^\W*Đảm nhận chức vụ\s*:\s*(.+)$/iu))) add("nhan-su", "Bổ nhiệm " + m[1]);
    if ((m = d.match(/^\W*(?:Không còn đảm nhận chức vụ|Miễn nhiệm chức vụ)\s*:\s*(.+)$/iu))) add("nhan-su", "Miễn nhiệm " + m[1]);
    if ((m = d.match(/^(?:\d{1,2}(?:\.\d)?[.)]|[-+•])\s*((?:Bổ nhiệm|Miễn nhiệm|Bãi nhiệm|Bầu(?!\s+(?:Đoàn|Ban|Chủ tọa|Tổ|Thư ký))|Thôi giữ).+)$/iu))) add("nhan-su", noi(i, m[1], 2));
    if ((m = d.match(/^[(“"]?\s*(?:V\/v|[VW]\s?[\/.]?\s?[v4]\s*(?=:)|Về việc|Trích yếu)\s*[:.]?\s*(.+)$/iu)) && i < 60) add("trich-yeu", noi(i, m[1], 2));
    if ((m = d.match(/^\d?\.?\s*Nội dung (?:thông tin )?(?:được )?công bố(?:[^:]*:\s*(.*)| thông tin\s*)$/iu))) add("noi-dung", noi(i, m[1] || "", 3));
    if ((m = d.match(/^Điều\s*(\d+)\s*[.:\-–]?\s*(.*)$/iu)) && !THI_HANH.test(D.slice(i, i + 5).join(" ").split(/Điều \d+/u).slice(0, 2).join(" ").slice(0, 420))) { const x = noi(i, m[2], 3); if (!UY_QUYEN.test(x)) add("dieu-" + m[1], x); }
  });
  return out.slice(0, 14);
}

/* ---------- số liệu: mỗi số kèm câu gốc; không có câu gốc thì không ghi ---------- */
const so = s => { const t = String(s).trim(); return /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t) ? +t.replace(/\./g, "").replace(",", ".") : /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t) ? +t.replace(/,/g, "") : /^\d+([.,]\d+)?$/.test(t) ? +t.replace(",", ".") : null; };
const N = "(\\d{1,3}(?:[.,]\\d{3})+(?:[.,]\\d+)?|\\d+(?:[.,]\\d+)?)", ngay = (d, m, y) => { d = +d; m = +m; y = +y; const t = new Date(Date.UTC(y, m - 1, d)); return y >= 2000 && y < 2100 && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null; };
const NG = "(\\d{1,2})\\s*(?:/|-|\\.|tháng)\\s*(\\d{1,2})\\s*(?:/|-|\\.|năm)\\s*(\\d{4})";
const TRUONG = [
  ["slDangKyMua", "(?:đăng ký mua|dự kiến mua|số lượng.{0,30}đăng ký mua)[^\\d\\n]{0,50}" + N + "\\s*(?:cổ phiếu|CP|cp)"], ["slDangKyBan", "(?:đăng ký bán|dự kiến bán|số lượng.{0,30}đăng ký bán)[^\\d\\n]{0,50}" + N + "\\s*(?:cổ phiếu|CP|cp)"],
  ["slPhatHanh", "số lượng (?:cổ phiếu|cổ phần|CP) (?:dự kiến )?(?:chào bán|phát hành)(?: thêm)?[^\\d\\n]{0,40}" + N], ["giaPhatHanh", "giá (?:chào bán|phát hành)[^\\d\\n]{0,40}" + N + "\\s*(?:đồng|VND|VNĐ|đ)"],
  ["coTucTienMat", "(?:cổ tức|tạm ứng)[^\\n]{0,80}?" + N + "\\s*%"], ["dongMoiCp", N + "\\s*(?:đồng|VND|VNĐ|đ)\\s*/\\s*(?:01 |1 |một )?(?:cổ phiếu|CP|cp|cổ phần)"],
  ["giaKhoiDiem", "giá khởi điểm[^\\n]{0,30}?" + N + "\\s*(?:đồng|VND|VNĐ)"],
  ["giaTri", "(?:tổng giá trị|giá trị (?:hợp đồng|giao dịch|chuyển nhượng|góp vốn)|hạn mức|số tiền|vốn góp)[^\\d\\n]{0,60}" + N + "\\s*(tỷ|triệu)?\\s*(?:đồng|VND|VNĐ)"],
];
/* "(Bằng chữ: Hai trăm tỷ đồng…)" là bản ghi thứ hai của cùng con số trong văn bản: dùng để bắt lỗi OCR rơi hoặc thừa số 0 */
const CHU_SO = { khong: 0, mot: 1, hai: 2, ba: 3, bon: 4, tu: 4, nam: 5, lam: 5, sau: 6, bay: 7, tam: 8, chin: 9 };
function docSoChu(x) {
  const W = boDau(x.toLowerCase()).replace(/[^a-z ]/g, " ").split(/\s+/).filter(Boolean); let tong = 0, nhom = 0, cs = null, co = false;
  for (const w of W) {
    if (w in CHU_SO) { if (cs != null) return null; cs = CHU_SO[w]; co = true; } else if (w === "muoi") { nhom += (cs == null ? 1 : cs) * 10; cs = null; co = true; } else if (w === "tram") { if (cs == null) return null; nhom += cs * 100; cs = null; }
    else if (w === "linh" || w === "le") continue; else if (["nghin", "ngan", "trieu", "ty", "ti"].includes(w)) { nhom += cs || 0; cs = null; const u = w === "trieu" ? 1e6 : w === "ty" || w === "ti" ? 1e9 : 1e3; if (u === 1e9) tong = (tong + nhom) * 1e9; else tong += nhom * u; nhom = 0; }
    else if (["dong", "viet", "chan", "vnd"].includes(w)) break; else return null;
  }
  return co ? tong + nhom + (cs || 0) : null;
}
function soLieu(s, ocr) {
  const t = gon(s), out = [], put = (k, v, i, len) => { if (v == null || out.some(x => x.k === k && x.v === v)) return; out.push({ k, v, cau: che(t.slice(Math.max(0, i - 40), i + len + 30)), nhan: ocr ? "ocr-chua-xac-minh" : "chu-chua-xac-minh" }); };
  for (const [k, re] of TRUONG) for (const m of t.matchAll(new RegExp(re, "giu"))) { let v = so(m[1]); if (k === "dongMoiCp" && /mệnh giá[^\d]{0,20}$/iu.test(t.slice(Math.max(0, m.index - 30), m.index))) continue; if (v != null && k === "giaTri") v *= m[2] === "tỷ" ? 1e9 : m[2] === "triệu" ? 1e6 : 1; if (k === "coTucTienMat" && !(v > 0 && v <= 500)) continue; 
    const sau = t.slice(m.index + m[0].length), truoc = t.slice(Math.max(0, m.index - 60), m.index + m[0].length);
    if (/^slPhatHanh|^slDangKy/.test(k) && v < 100) continue;                                                      // "6. [99.698": OCR cắt mất phần sau
    if (/^gia(PhatHanh|KhoiDiem)$/.test(k) && !(v >= 1000 && v <= 2e6)) continue;
    if (k === "giaTri" && (/^\s*trở (lên|xuống)/u.test(sau) || /(nếu|từ) [^.;]{0,40}$/iu.test(truoc.slice(0, -m[0].length)) || v < 1e6)) continue;       // ngưỡng trong quy định, không phải giá trị giao dịch
    if (k === "dongMoiCp" && /không (thấp|cao) hơn|khởi điểm|tối thiểu/iu.test(truoc)) continue;
    const c = sau.match(/^[^(]{0,12}\(\s*(?:bằng chữ|viết bằng chữ|b[ằăâ]ng ch[ữưu])?\s*[:;]?\s*([^()]{6,160})\)?/iu), bc = c && k === "giaTri" ? docSoChu(c[1]) : null;
    put(k, v, m.index, m[0].length); if (bc) { const o = out.find(x => x.k === k && x.v === v); if (o) { o.nhan = bc === v ? "khop-bang-chu" : "lech-bang-chu"; if (bc !== v) o.bangChu = bc; } } }
  for (const [k, re] of [["ngayDKCC", "(?:ngày đăng ký cuối cùng|ĐKCC)[^\\d\\n]{0,60}" + NG], ["ngayThanhToan", "(?:ngày thanh toán|thời gian thanh toán)[^\\d\\n]{0,40}" + NG], ["ngayHieuLuc", "(?:hiệu lực(?: thi hành)?(?: kể)?(?: từ)?|(?:nhiệm|vụ|động)[^.\\n]{0,120}kể từ) ngày[^\\d\\n]{0,10}" + NG]])
    for (const m of t.matchAll(new RegExp(re, "giu"))) if (!(k === "ngayHieuLuc" && /^\s*(đến|-|–)/u.test(t.slice(m.index + m[0].length)))) {
      const sau = t.slice(m.index + m[0].length, m.index + m[0].length + 90), truoc = t.slice(Math.max(0, m.index - 110), m.index);
      if (k === "ngayHieuLuc" && /(Luật|Nghị định|Thông tư|Pháp lệnh)[^.;]*$/u.test(truoc)) continue;                 // ngày hiệu lực của luật được viện dẫn
      put(k === "ngayDKCC" && /lấy ý kiến|tham dự|họp/iu.test(m[0] + sau.split(/[.;]/)[0]) ? "ngayDKCCHop" : k, ngay(m[1], m[2], m[3]), m.index, m[0].length); }
  return (out.some(x => x.k === "giaPhatHanh") ? out.filter(x => x.k !== "dongMoiCp") : out).slice(0, 20);
}

/* bản tiếng Anh gửi kèm: đủ chữ nhưng gần như không có dấu tiếng Việt */
const tiengAnh = s => { const t = gon(s), n = (t.match(/\b(the|of|and|company|board|resolution|shares?|directors|information|disclosure)\b/gi) || []).length; return t.length > 200 && n / (t.length / 100) > 1.2 && !chuTot(s); };
/* một tin có nhiều file (bản tiếng Anh, giấy ủy quyền, phụ lục): lấy file đầu tiên tách được trích yếu hoặc Điều; không có thì ghi rõ lý do */
function docTin(bufs, item, o = {}) {
  let best = null, ms = 0;
  for (let i = 0; i < bufs.length; i++) { const r = { ...docVanBan(bufs[i], item, o), file: i }; ms += r.ms; if (!r.loi && r.y.length) return { ...r, ms, soFile: bufs.length }; if (!best || (best.loi && !r.loi)) best = r; }
  return best ? { ...best, loi: best.loi || (best.trangAnh ? "tieng-anh" : "khong-tach-duoc-noi-dung"), ms, soFile: bufs.length } : { v: VER, loi: "khong-co-file", ms: 0, soFile: 0 };
}
/* một văn bản → bản ghi shadow. item: {code, title, pub} */
function docVanBan(buf, item, o = {}) {
  const d = docChu(buf, o), Tv = d.trang.filter(x => !tiengAnh(x.s)), s = Tv.map(x => x.s).join("\n"), ocr = d.trang.some(x => x.cach === "ocr"), Y = tachY(s).map(y => ocr ? { ...y, s: suaDau(y.s) } : y);   // sửa dấu lần nữa sau khi nối dòng: "cỗ⏎tức"
  const truoc = phanLoai(item || {}), sau = phanLoai(item || {}, { trichYeu: Y });
  const tc = d.trang.filter(x => x.cach === "ocr").map(x => x.tinCay);
  return { v: VER, loi: d.loi || (d.trang.length > Tv.length && !chuTot(s) ? "tieng-anh" : chuTot(s) ? null : "khong-doc-duoc-chu"), soTrang: d.soTrang || 0, daDoc: d.daDoc || 0, cat: !!d.cat, cach: d.trang.map(x => x.cach), trangAnh: d.trang.length - Tv.length, tinCayOcr: tc.length ? Math.min(...tc) : null, ms: d.ms || 0,
    y: Y.map(y => ({ loai: y.loai, s: che(y.s) })), so: soLieu(s, ocr), truoc, sau: sau.bangChung ? { ...sau, bangChung: che(sau.bangChung) } : sau };
}
module.exports = { VER, suaDau, docSoChu, trangCoChu, boChuKy, chuTot, docChu, tachY, soLieu, so, che, docVanBan, docTin, tiengAnh, norm };
if (require.main === module) { const [f, title] = process.argv.slice(2); console.log(JSON.stringify(docVanBan(fs.readFileSync(f), { title: title || "" }), null, 1)); }
