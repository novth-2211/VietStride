/* VietStride – đọc PDF công bố thông tin, CHẠY SONG SONG (shadow). Không tệp nào của trang hay của Worker gọi tới tệp này.
   PDF → chữ (pdftotext; trang không có lớp chữ thì OCR bằng tesseract tiếng Việt) → trích yếu, các Điều, số liệu có bằng chứng.
   - Cần poppler-utils, tesseract-ocr, tesseract-ocr-vie (miễn phí, chạy tại chỗ, không gửi văn bản đi đâu).
   - Không lưu toàn văn. Dòng trích ra được che số giấy tờ, điện thoại, email trước khi ghi (kho mã công khai).
   - Số đọc bằng OCR luôn gắn nhãn chưa xác minh; không có số nào được tự suy ra.
   node shadow/doc-pdf.js <tệp.pdf> ["tiêu đề tin"] */
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), { execFileSync } = require("child_process");
const { phanLoai, norm } = require("./phan-loai.js");
const VER = "2.1-shadow", MAX_PAGE = 6, DPI = 200, DAU = 4, THEM = 6, QUET = 60, HAN_MS = 120000;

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
    const demTrang = () => { try { return +(run("pdfinfo", [f], 20000).match(/^Pages:\s+(\d+)/m) || [])[1] || 0; } catch (e) { return 0; } };
    /* file ký số nhiều lần ghi nối tiếp nhiều phiên bản; phiên bản cuối hỏng thì mở phiên bản hoàn chỉnh gần nhất trước đó (cùng nội dung, thiếu chữ ký cuối) */
    let n = demTrang(), luiPhienBan = 0; for (let e = buf.lastIndexOf("%%EOF"); !n && luiPhienBan < 8 && (e = buf.lastIndexOf("%%EOF", e - 1)) > 0;) { luiPhienBan++; fs.writeFileSync(f, buf.subarray(0, e + 6)); n = demTrang(); }
    if (!n) return { loi: "pdf-hong-hoac-khoa", trang: [] };
    const trang = [], lop = p => { try { return run("pdftotext", ["-f", p, "-l", p, "-enc", "UTF-8", f, "-"].map(String), 30000); } catch (e) { return ""; } };
    const anh = (p, dpi, them = []) => { const img = path.join(dir, "p" + p + "-" + dpi); run("pdftoppm", ["-f", p, "-l", p, "-r", dpi, "-gray", "-singlefile", "-png", ...them, f, img].map(String), 60000); return img + ".png"; };
    const doc = p => {
      const s = lop(p); if (trangCoChu(s)) return { p, cach: "chu", s: boChuKy(s).normalize("NFC") };
      if (o.ocr === false) return { p, cach: "bo-qua", s: "" };
      try { const g = tuTsv(run("tesseract", [anh(p, o.dpi || DPI), "-", "-l", "vie", "--psm", "4", "tsv"], 90000)); return { p, cach: "ocr", s: suaDau(g.s.normalize("NFC")), tinCay: g.c, dongTinCay: g.d, soMo: g.mo }; } catch (e) { return { p, cach: "loi-ocr", s: "" }; }
    };
    /* tài liệu ngắn: đọc hết. Tài liệu dài: đọc các trang đầu, rồi chỉ xem phần đầu của những trang còn lại (nhanh hơn nhiều) để chọn trang đáng đọc */
    let chon; const max = o.maxPage || MAX_PAGE;
    if (n <= max || o.chonLoc === false) for (let p = 1; p <= Math.min(n, max); p++) trang.push(doc(p));
    else {
      for (let p = 1; p <= Math.min(n, DAU); p++) { trang.push(doc(p)); if (p === 3 && trang.every(x => tiengAnh(x.s))) return { soTrang: n, luiPhienBan, daDoc: 3, trangDaDoc: [1, 2, 3], trangLuot: 0, chonLoc: true, cat: true, trang, ms: Date.now() - t0 }; }   // cả file là bản tiếng Anh: bản tiếng Việt nằm ở file khác
      const D = []; for (let p = DAU + 1; p <= Math.min(n, QUET) && Date.now() - t0 < HAN_MS / 2; p++) {
        let s = lop(p); if (!trangCoChu(s)) { if (o.ocr === false) continue; try { const kt = run("pdfinfo", ["-f", p, "-l", p, f].map(String), 20000).match(/Page\s+\d+ size:\s+([\d.]+) x ([\d.]+)/) || [0, 595, 842], d = 110 / 72, w = Math.round(Math.min(+kt[1], +kt[2]) * d * 1.0), h = Math.round(Math.max(+kt[1], +kt[2]) * d * 0.42);
          s = suaDau(run("tesseract", [anh(p, 110, ["-x", 0, "-y", 0, "-W", w, "-H", h]), "-", "-l", "vie", "--psm", "6"], 30000).normalize("NFC")); } catch (e) { s = ""; } }
        D.push({ p, d: diemTrang(s) }); }
      chon = D.filter(x => x.d > 0).sort((a, b) => b.d - a.d || a.p - b.p).slice(0, o.them || THEM).map(x => x.p).sort((a, b) => a - b);
      for (const p of chon) if (Date.now() - t0 < HAN_MS) trang.push(doc(p));
      trang.quet = D.length;
    }
    return { soTrang: n, luiPhienBan, daDoc: trang.length, trangDaDoc: trang.map(x => x.p), trangLuot: trang.quet || 0, chonLoc: !!chon, cat: trang.length < n, trang, ms: Date.now() - t0 };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
/* điểm của một trang theo tiêu đề và từ khóa ở phần đầu trang. Tài liệu trong phụ lục (điều lệ, quy chế, báo cáo tài chính, sơ yếu lý lịch) bị trừ */
const DIEM = [[/(^|\n)\W*(NGHỊ QUYẾT|QUYẾT ĐỊNH)\W*(\n|$|CỦA|HỘI ĐỒNG|ĐẠI HỘI|V\/v|Về)/u, 6], [/QUYẾT NGHỊ|QUYẾT ĐỊNH\s*:/u, 5], [/(^|\n)\W*Điều\s*1\s*[.:]/u, 5], [/(^|\n)\W*TỜ TRÌNH/u, 3], [/(^|\n)\W*(V\/v|Về việc|Trích yếu)/iu, 2], [/(^|\n)\W*Điều\s*[2-9]\s*[.:]/u, 2],
  [/thông qua|phê duyệt|không thông qua|tạm dừng|hủy bỏ/iu, 1], [/cổ tức|chào bán|phát hành|chuyển nhượng|miễn nhiệm|bổ nhiệm|vay vốn|hợp đồng/iu, 1], [/tỷ lệ (biểu quyết|tán thành)|kết quả (biểu quyết|kiểm phiếu)/iu, 1],
  [/ĐIỀU LỆ|QUY CHẾ|(^|\n)\W*Chương\s+[IVX\d]+|SƠ YẾU LÝ LỊCH|THẺ BIỂU QUYẾT|PHIẾU (BIỂU QUYẾT|BẦU)|GIẤY ỦY QUYỀN|BẢNG CÂN ĐỐI|LƯU CHUYỂN TIỀN TỆ|THUYẾT MINH/u, -6]];
const diemTrang = s => tiengAnh(s) ? 0 : DIEM.reduce((a, [re, d]) => a + (re.test(s) ? d : 0), 0);
function tuTsv(tsv) {
  const L = new Map(), Q = new Map(), mo = []; let c = 0, n = 0;
  for (const r of tsv.split("\n").slice(1)) { const x = r.split("\t"); if (x.length < 12 || x[0] !== "5" || !x[11].trim()) continue; const k = x.slice(1, 5).join("."); L.set(k, (L.get(k) ? L.get(k) + " " : "") + x[11].trim()); const q = +x[10]; Q.set(k, [...(Q.get(k) || []), q]); if (q < 70 && /\d/.test(x[11])) mo.push(x[11].replace(/[^\d.,\/]/g, "")); c += q; n++; }
  return { s: [...L.values()].join("\n"), c: n ? Math.round(c / n) : 0, d: [...Q.values()].map(a => Math.round(a.reduce((x, y) => x + y, 0) / a.length)), mo: mo.filter(x => x.length > 1) };
}

/* OCR hay nhầm dấu thanh ("cố phiếu", "chuyến nhượng", "Tống Giám đốc"). Chỉ sửa những cụm nghiệp vụ từ 2 tiếng trở lên có cùng chữ cái
   khi bỏ dấu; không đụng tên riêng và chữ số. Bản có lớp chữ không qua bước này. */
const CUM = `cổ phiếu|cổ phần|cổ tức|cổ đông|vốn cổ phần|quyền mua|chào bán|phát hành|riêng lẻ|ra công chúng|hiện hữu|người lao động|vốn chủ sở hữu|vốn điều lệ|vốn góp|góp vốn|thoái vốn|chuyển nhượng|chuyển đổi|trái phiếu|chứng quyền|tổng giám đốc|phó tổng giám đốc|chủ tịch|hội đồng quản trị|ban kiểm soát|kế toán trưởng|bổ nhiệm|miễn nhiệm|từ nhiệm|bãi nhiệm|thay đổi nhân sự|bằng tiền|bằng cổ phiếu|tạm ứng|ngày đăng ký cuối cùng|ngày thanh toán|vay vốn|hạn mức|tín dụng|bảo lãnh|thế chấp|chi nhánh|phòng giao dịch|địa điểm|kế hoạch|kinh doanh|sản xuất|lợi nhuận|doanh thu|báo cáo tài chính|kiểm toán|soát xét|ngoại trừ|cảnh báo|kiểm soát|hạn chế giao dịch|đình chỉ|niêm yết|hủy niêm yết|giải thể|phá sản|xử phạt|vi phạm|hợp đồng|giao dịch|liên quan|người nội bộ|đầu tư|dự án|công ty con|sáp nhập|chào mua công khai|số lượng|giá trị|tỷ lệ|tỷ đồng|triệu đồng|kể từ ngày|thông qua|về việc|quyết nghị|điều chỉnh|sở hữu nước ngoài|công bố thông tin|nội dung|công bố|trích yếu|nghị quyết|quyết định|tạm dừng|triển khai|hủy bỏ|thay thế|gia hạn|bất động sản|tài sản|phương án|tờ trình|đại hội đồng cổ đông`.split("|");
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
/* câu dặn dò sau nội dung chính: trách nhiệm, quyền lợi của người được bổ nhiệm, nghĩa vụ tuân thủ */
const DAN_DO = /^.{0,120}(phải tuân thủ|có trách nhiệm (bàn giao|và quyền hạn|tuân thủ))/iu, CHUNG_CHUNG = /(thông qua|thống nhất|quyết nghị|phê duyệt)( thông qua)?( một số| các)? nội dung( cơ bản| chính)?( như)? sau\W*$/iu;
const HET = /^(căn cứ|kính gửi|nơi nhận|hội đồng quản trị$|quyết nghị|quyết định:?$|điều \d|\d+\.|chúng tôi|công ty .{3,80} (xin|trân trọng))/iu;
const KY_TEN = /^\W*(CHỦ TỊCH|TỔNG GIÁM ĐỐC|GIÁM ĐỐC|TM\. ?H)[^\p{Ll}]*$/u;   // dòng chức danh viết hoa đứng riêng: người ký hoặc nơi ban hành, không phải nội dung
const TIEU_DE_VB = /^\W*(NGHỊ QUYẾT|QUYẾT ĐỊNH)(?!\s*:)/u, MO_DAU = /^[(“"\W\d]{0,6}(Về |Thông qua|Phê duyệt|Tạm dừng|Tạm hoãn|Hủy|Không thông qua|Gia hạn|Thay thế|Điều chỉnh|Triển khai|Chấp thuận|Bổ nhiệm|Miễn nhiệm|Chấm dứt|Dừng )/u;
/* vào: chuỗi, hoặc [{p, s, dongTinCay}] để mỗi dòng trích ra biết số trang và độ rõ của OCR */
function tachY(s) {
  const TR = typeof s === "string" ? [{ p: null, s }] : s, D = [], VT = []; for (const t of TR) { let q = 0; t.s.split(/\n/).forEach((d, i) => { const g = gon(d); if (g && !/\.{6,}|…{2,}|(\. ){5,}/.test(g)) { D.push(g); VT.push([t.p, t.dongTinCay ? t.dongTinCay[i] ?? null : null, q++]); } }); }
  let I = 0, VB = false; const out = [], add = (loai, x) => { if (loai === "trich-yeu" || loai === "noi-dung") { const c = x.search(/[\s\-–_.:;"”]+(Căn cứ\s*[:\p{Lu}]|H[ỘO]I\s?[ĐD][ỒÔO]NG\s?QU[ẢÁA]+N|Re\s*:)/u); if (c > 12) x = x.slice(0, c); } x = gon(x).replace(/^[\s:.\-–"“(]+|[\s"”)]+$/g, ""); if (x.length > 12 && !/^(information|content|contents|re|ref)\b/i.test(x) && !out.some(y => y.s === x)) out.push({ loai, s: x.slice(0, 400), ...(VB && loai !== "noi-dung" ? { vb: true } : {}), ...(VT[I] && VT[I][0] ? { trang: VT[I][0] } : {}), ...(VT[I] && VT[I][1] != null ? { tinCay: VT[I][1] } : {}) }); };
  const noi = (i, first, k = 3) => { let x = first; for (let j = i + 1; j < Math.min(D.length, i + 1 + k); j++) { if (HET.test(D[j]) || KY_TEN.test(D[j]) || /[.;:]$/.test(x)) break; x += " " + D[j]; } return x; };
  /* quy chế, quy định đính kèm cũng đánh số "Điều": chỉ lấy tới trước phần đó */
  const qc = D.findIndex(d => /^Điều\s*\d+\W+(quy định chung|phạm vi điều chỉnh|giải thích (thuật ngữ|từ ngữ)|đối tượng áp dụng)/iu.test(d));
  let NGHI = false; const NGAN = Math.max(...TR.map(t => t.p || 1)) <= 6;
  D.forEach((d, i) => {
    let m; I = i; if (/^\W*QUY[ẾÉÈE]T NGHỊ|^\W*QUY[ẾÉÈE]T ĐỊNH\W*:/u.test(d)) NGHI = true;
    /* thông báo tình trạng chứng khoán của Sở: từng diện là một dòng */
    if ((m = d.match(/^\W*(?:\d\W+)?(Cổ phiếu \p{Lu}{3}\p{Lu}?\d? (?:được |bị |tiếp tục )*(?:đưa|giữ nguyên|duy trì|chuyển|ra khỏi).{5,})$/u))) add("muc", noi(i, m[1], 1));
    if ((m = d.match(/^\W*(Diện (?:hạn chế|cảnh báo|kiểm soát|đình chỉ|tạm ngừng).{5,})$/iu)) && /(đồng thời|tiếp tục|vẫn)[^.]{0,40}(theo dõi|thuộc|ở) /iu.test(D.slice(Math.max(0, i - 14), i).join(" "))) add("muc", "Tiếp tục thuộc " + noi(i, m[1], 1));
    /* thông báo, công văn ngắn (không phải nghị quyết) nêu thẳng một rủi ro nặng ở thân bài */
    if (NGAN && !VB && (m = d.match(/khởi tố|bắt tạm giam|không còn đáp ứng (?:đủ )?điều kiện (?:là|về)|trường hợp bị hủy tư cách|mở thủ tục phá sản|mất khả năng thanh toán/iu)) && !/^\W*Căn cứ|Luật|Thông tư|Nghị định/u.test(d)) add("canh-bao", [D[i - 1], d, D[i + 1] || ""].join(" "));
    if ((m = d.match(/^\W*Chức vụ được (bổ nhiệm|bầu)[^:]{0,60}:\s*(.{4,})$/iu))) add("nhan-su", "Bổ nhiệm chức vụ " + m[2]);
    /* lớp chữ PDF xếp sai thứ tự làm rời "Điều 2:" khỏi nội dung: dòng mở đầu bằng "Thông qua…" sau phần Quyết nghị vẫn là một nội dung */
    if (NGHI && VB && /^(Thông qua|Phê duyệt|Chấp thuận) (?!các nội dung|toàn văn|biên bản|dự thảo|quy chế)\p{Ll}.{12,}$/u.test(d)) add("muc", noi(i, d, 2)); if (TIEU_DE_VB.test(d)) VB = true; else if (/^\W*(TỜ TRÌNH|BIÊN BẢN|DỰ THẢO|GIẤY ĐỀ NGHỊ|ĐƠN |CÔNG BỐ THÔNG TIN|PHƯƠNG ÁN|QUY CHẾ|THÔNG BÁO)/u.test(d)) VB = false;   // dòng nằm dưới tiêu đề NGHỊ QUYẾT, QUYẾT ĐỊNH của chính văn bản
    /* tên nghị quyết viết ngay dưới chữ "NGHỊ QUYẾT", không có "V/v": lấy dòng đầu tiên mở bằng động từ quyết định, trước phần "Căn cứ" */
    if (TIEU_DE_VB.test(d)) for (let j = i + 1; j < Math.min(D.length, i + 6) && !/^\W*Căn cứ/iu.test(D[j]); j++) if (MO_DAU.test(D[j]) && !/^\W*V\/v/iu.test(D[j])) { I = j; add("trich-yeu", noi(j, D[j].replace(/^[(“"\W\d]{0,6}(?=\p{L})/u, "").replace(/^Về việc\s*/iu, ""), 2)); I = i; break; }
    if (qc >= 0 && i >= qc) return;
    if ((m = d.match(/^\W*Đảm nhận chức vụ\s*:\s*(.+)$/iu))) add("nhan-su", "Bổ nhiệm " + m[1]);
    if ((m = d.match(/^\W*(?:Không còn đảm nhận chức vụ|Miễn nhiệm chức vụ)\s*:\s*(.+)$/iu))) add("nhan-su", "Miễn nhiệm " + m[1]);
    if ((m = d.match(/^(?:\d{1,2}(?:\.\d)?[.)]|[-+•])\s*((?:Bổ nhiệm|Miễn nhiệm|Bãi nhiệm|Bầu(?!\s+(?:Đoàn|Ban|Chủ tọa|Tổ|Thư ký))|Thôi giữ).+)$/iu))) add("nhan-su", noi(i, m[1], 2));
    if ((m = d.match(/^[(“"]?\s*(?:V\/v|[VW][^\s:]{0,3}\s*(?=:)|(?<=^\()[VW][^\s:\p{L}]{1,3}(?=\s+\p{Lu})|Về việc|Trích yếu)\s*[:.]?\s*(.+)$/iu)) && VT[i][2] < 45 && (VB || (VT[i][0] || 1) <= 4)) add("trich-yeu", noi(i, m[1], 2));
    /* tờ trình kèm biên bản đại hội (trang sau): giữ lại nhưng ghi rõ là tờ trình, không coi là đã thông qua */
    else if (m && VT[i][2] < 12 && /^\W*TỜ TRÌNH/u.test([D[i - 1], D[i - 2]].find(z => /^\W*\p{Lu}{2}/u.test(z || "")) || "") && /kế hoạch|cổ tức|phát hành|chào bán|niêm yết|giải thể|sáp nhập/iu.test(m[1])) add("to-trinh", "Tờ trình về việc " + noi(i, m[1], 2));
    if ((m = d.match(/^\d?\.?\s*Nội dung (?:thông tin )?(?:được )?công bố(?:[^:]*:\s*(.*)| thông tin\s*)$/iu))) add("noi-dung", noi(i, m[1] || "", 3));
    /* nghị quyết đại hội đánh số "2.1. Thông qua…" thay cho "Điều" */
    if ((m = d.match(/^\W*(?:\d{1,2}(?:\.\d{1,2})*|[IVXl]{1,4}(?=[.)]))[.):\s…]+((?:Đại hội (?:đã )?|HĐQT )?(?:Không thông qua|Không chấp thuận|Thông qua|Chấp thuận|Phê duyệt|Tạm dừng|Hủy|Thống nhất)(?!\p{L}).{8,})$/iu)) && !/chương trình (họp|đại hội)|quy chế (làm việc|tổ chức|bầu cử)|chủ tọa|ban kiểm phiếu|toàn văn|biên bản/iu.test(noi(i, m[1], 1))) add("muc", noi(i, m[1], 2));
    /* biên bản họp: "4.1. Tờ trình số… về việc…", kết quả biểu quyết ghi ở dưới. Chỉ ghi thông qua khi đọc được tỷ lệ tán thành từ 65%, không thông qua khi dưới 50%; khoảng giữa để nguyên là tờ trình */
    if ((m = d.match(/^\W*\d{1,2}(?:\.\d{1,2})*[.):\s]+(Tờ trình (?:số )?.{5,})$/iu))) { const nd = noi(i, m[1], 3), sau = D.slice(i + 1, i + 22), het = sau.findIndex(z => /^\W*\d{1,2}(\.\d{1,2})*[.):\s]+Tờ trình/iu.test(z)), tl = (het < 0 ? sau : sau.slice(0, het)).join(" ").match(/(?<!không )tán thành\s*:[^%]{0,90}?(\d{1,3}(?:[.,]\d+)?)\s*%/iu), v = tl ? +tl[1].replace(",", ".") : null;
      add("muc", v != null && v <= 100 && v >= 65 ? "Đại hội biểu quyết thông qua (tán thành " + tl[1] + "%): " + nd : v != null && v < 50 ? "Đại hội không thông qua (tán thành " + tl[1] + "%): " + nd : nd); }
    if ((m = d.replace(/^(Điều\s*[\dIl]+)\s*\/\s*Art\S*\s+[\dIVl]+\s*/iu, "$1").replace(/^Điều\s*[Il|\]](?=\s*[.:])/u, "Điều 1").match(/^Điều\s*(\d+)\s*[.:\-–]?\s*(.*)$/iu)) && !THI_HANH.test(D.slice(i, i + 5).join(" ").split(/Điều \d+/u).slice(0, 2).join(" ").slice(0, 420))) { let x = m[2].trim().length < 3 && D[i + 1] && !HET.test(D[i + 1]) ? noi(i + 1, D[i + 1], 3) : noi(i, m[2], 3); if (CHUNG_CHUNG.test(x)) { const c = i + 1 + D.slice(i, i + 5).findIndex(z => /sau\W*$/iu.test(z)), v = D[c] && !/^Điều \d/iu.test(D[c]) ? noi(c, D[c].replace(/^\W*\d{0,2}[.)]?\s*/u, ""), 3) : ""; if (v) x = v; } if (!UY_QUYEN.test(x) && !DAN_DO.test(x)) add("dieu-" + m[1], x); }
  });
  return out.slice(0, 24);
}

/* ---------- số liệu: mỗi số kèm câu gốc; không có câu gốc thì không ghi ---------- */
const so = s => { const t = String(s).trim(); return /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t) ? +t.replace(/\./g, "").replace(",", ".") : /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t) ? +t.replace(/,/g, "") : /^\d+([.,]\d+)?$/.test(t) ? +t.replace(",", ".") : null; };
const N = "(?<![\\d.,])(\\d{1,3}(?:[.,]\\d{3})+(?:[.,]\\d+)?|\\d+(?:[.,]\\d+)?)", ngay = (d, m, y) => { d = +d; m = +m; y = +y; const t = new Date(Date.UTC(y, m - 1, d)); return y >= 2000 && y < 2100 && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null; };
const NG = "(\\d{1,2})\\s*(?:/|-|\\.|tháng)\\s*(\\d{1,2})\\s*(?:/|-|\\.|năm)\\s*(\\d{4})";
const TRUONG = [
  ["slDangKyMua", "(?:đăng ký mua|dự kiến mua|số lượng.{0,30}đăng ký mua)[^\\d\\n]{0,50}" + N + "\\s*(?:cổ phiếu|CP|cp)"], ["slDangKyBan", "(?:đăng ký bán|dự kiến bán|số lượng.{0,30}đăng ký bán)[^\\d\\n]{0,50}" + N + "\\s*(?:cổ phiếu|CP|cp)"],
  ["slPhatHanh", "(?:tổng )?số(?: lượng)? (?:cổ phiếu|cổ phần|CP|chứng khoán) (?:dự kiến |đã |được )?(?:chào bán|phát hành|phân phối)(?: thêm)?[^\\d\\n]{0,40}" + N], ["giaPhatHanh", "giá (?:chào bán|phát hành)[^\\d\\n]{0,40}" + N + "\\s*(?:đồng|VND|VNĐ|đ)"],
  ["coTucTienMat", "(?:cổ tức|tạm ứng)[^\\n]{0,80}?" + N + "\\s*%"], ["dongMoiCp", N + "\\s*(?:đồng|VND|VNĐ|đ)\\s*/\\s*(?:01 |1 |một )?(?:cổ phiếu|CP|cp|cổ phần)"],
  ["giaKhoiDiem", "giá khởi điểm[^\\n]{0,30}?" + N + "\\s*(?:đồng|VND|VNĐ)"],
  ["giaTri", "(?:tổng giá trị|giá trị (?:hợp đồng|giao dịch|chuyển nhượng|góp vốn)|hạn mức|giới hạn (?:tín dụng|cấp tín dụng|vay tín dụng)|khoản vay|số tiền|vốn góp|tổng mức đầu tư|nhu cầu (?:tín dụng|vốn)|cấp tín dụng|dư nợ|giá trị theo mệnh giá|chi phí kiểm toán)(?:\\([^)\\n]{0,50}\\)|[^\\d\\n]){0,70}" + N + "\\s*(?:(tỷ|triệu|nghìn|ngàn)?\\s*(?:đồng|VND|VNĐ)|(?=\\s*\\([^)]{6,160}đồng))"],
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
/* văn bản song ngữ "60 tỷ đồng/ 60 billion VND": phần tiếng Anh là bản ghi thứ hai. OCR hay rơi chữ số ở một trong hai chỗ; lệch nhau thì không dùng số nào */
const soAnh = sau => { const m = sau.match(/^\s*[\/(]\s*(?:VND\s*)?([\d.,]+)\s*(b[il1]{2,4}[il1]?on|m[il1]{2,4}[il1]?on)/i); if (!m) return null; const v = so(m[1].replace(/[.,]$/, "")); return v == null ? null : v * (/^b/i.test(m[2]) ? 1e9 : 1e6); };
const DV = { tỷ: 1e9, triệu: 1e6, nghìn: 1e3, ngàn: 1e3 };
/* ngữ cảnh của con số: chỉ ghi khi câu chứa nó nói rõ, còn lại là "khong-ro" */
const cauChua = (t, i, len) => { const a = Math.max(t.lastIndexOf(". ", i), t.lastIndexOf("; ", i), i - 260), e = t.slice(i + len).search(/[.;] (?=\p{Lu}|-|\d)/u); return t.slice(a < 0 ? 0 : a, i + len + (e < 0 ? 120 : Math.min(e, 200))); };
function nguCanh(cau, k, viTri) {
  const c = cau.toLowerCase(), truoc = c.slice(0, viTri), cuoi = re => { let p = -1; for (const m of truoc.matchAll(re)) p = m.index; return p; };
  const kh = cuoi(/kế hoạch|dự kiến|tối đa|không quá|không vượt quá|đề nghị cấp|phương án|ước/g), th = cuoi(/thực hiện được|đã (?:thực hiện|thu|bán|phát hành|chi|giải ngân|thanh toán|phân phối)|thực tế|kết quả|thu được/g), o = {};
  o.kyGhi = kh < 0 && th < 0 ? "khong-ro" : kh > th ? "ke-hoach" : "thuc-hien";
  const con = /công ty (con|thành viên)/.test(c), me = /công ty mẹ/.test(c), lk = /công ty liên kết/.test(c); o.chuThe = con + me + lk > 1 ? "khong-ro" : con ? "cong-ty-con" : me ? "cong-ty-me" : lk ? "cong-ty-lien-ket" : "khong-ro";
  if (k === "giaTri" && /vay|tín dụng|hạn mức|bảo lãnh/.test(c)) { const g = c.slice(Math.max(0, viTri - 130), viTri + 10); const hm = /hạn mức|giới hạn/.test(g), kv = /khoản vay|số tiền vay|vay (số tiền|mới|theo món|trung|dài)|giải ngân/.test(g); o.loaiVay = hm && !kv ? "han-muc" : kv && !hm ? "khoan-vay" : "khong-ro"; }
  return o;
}
/* mức dùng được của một con số:
     cao         có bằng chứng thứ hai trong chính văn bản (phần bằng chữ, hoặc số lượng × giá = tổng)
     trung-binh  lấy từ lớp chữ của PDF, chưa có bằng chứng thứ hai
     thap        lấy từ OCR, chưa có bằng chứng thứ hai
     khong-dung  có dấu hiệu sai: lệch bằng chữ, dấu phân cách mơ hồ, chữ số mờ, ngày hoặc giá trị vô lý */
function soLieu(vao, ocr, o = {}) {
  const TR = typeof vao === "string" ? [{ p: null, s: vao, cach: ocr ? "ocr" : "chu" }] : vao, out = [], pub = o.pub ? Date.parse(o.pub) : null;
  for (const tr of TR) {
    /* văn bản đính chính chép lại câu sai cũ: bỏ đoạn "trước đính chính" để không lấy con số đã bị sửa */
    const t = gon(tr.s).replace(/nội dung trước (?:khi )?đính chính.*?(?=nội dung sau (?:khi )?đính chính)/giu, " "), laOcr = tr.cach === "ocr", mo = new Set(tr.soMo || []);
    const put = (k, v, i, len, chu, them = {}) => { if (v == null) return null; const cu = out.find(x => x.k === k && x.v === v); if (cu) return cu; const cc = cauChua(t, i, len), a = Math.max(0, i - 40);
      const x = { k, v, cau: che(t.slice(a, i + len + 30)), trang: tr.p, nhan: laOcr ? "ocr-chua-xac-minh" : "chu-chua-xac-minh", tinCay: laOcr ? "thap" : "trung-binh", canhBao: [], ...them }; if (!/^ngay/.test(k)) Object.assign(x, nguCanh(cc, k, Math.max(0, cc.indexOf(t.slice(i, i + Math.min(len, 40))) + len))); if (chu && mo.has(chu)) x.canhBao.push("chu-so-mo"); out.push(x); return x; };
    for (const [k, re] of TRUONG) for (const m of t.matchAll(new RegExp(re, "giu"))) { let v = so(m[1]); if (k === "dongMoiCp" && /mệnh giá[^\d]{0,20}$/iu.test(t.slice(Math.max(0, m.index - 30), m.index))) continue; const dv = m[2] && m[2].toLowerCase(); if (v != null && k === "giaTri") v *= DV[dv] || 1; if (k === "coTucTienMat" && !(v > 0 && v <= 500)) continue;
      const sau = t.slice(m.index + m[0].length), truoc = t.slice(Math.max(0, m.index - 60), m.index + m[0].length);
      if (k === "slPhatHanh" && /đã phát hành|đang lưu hành/iu.test(m[0]) && /(trước|sau) (thời điểm|khi|đợt) phát hành|đang lưu hành/iu.test(t.slice(Math.max(0, m.index - 90), m.index))) continue;   // tổng số cổ phiếu của công ty, không phải số phát hành trong đợt
      if (/^slPhatHanh|^slDangKy/.test(k) && (/^\s*%/.test(sau) || /không (đăng ký|nộp)/iu.test(truoc))) continue;       // "đã phát hành: 100%"; "không đăng ký mua": không phải số đăng ký
      if (k === "giaTri" && /(đang lưu|lưu hành|vốn điều lệ|tổng tài sản)[^\d]{0,60}$/iu.test(truoc.slice(0, truoc.length - m[1].length - (m[0].length - m[0].lastIndexOf(m[1]) - m[1].length)))) continue;   // quy mô công ty, không phải giá trị giao dịch
      if (k === "coTucTienMat" && (/\*\s*$/.test(truoc.slice(0, truoc.lastIndexOf(m[1]))) || /ví dụ|tạm tính|cổ phiếu (để )?trả cổ tức/iu.test(t.slice(Math.max(0, m.index - 140), m.index + m[0].length)))) continue;
      if (/^slPhatHanh|^slDangKy/.test(k) && v < 100) continue;                                                      // "6. [99.698": OCR cắt mất phần sau
      if (/^gia(PhatHanh|KhoiDiem)$/.test(k) && !(v >= 1000 && v <= 2e6)) continue;
      if (k === "giaTri" && (/^\s*trở (lên|xuống)/u.test(sau) || /(nếu|từ) [^.;]{0,40}$/iu.test(truoc.slice(0, -m[0].length)) || v < 1e6)) continue;       // ngưỡng trong quy định, không phải giá trị giao dịch
      if (k === "dongMoiCp" && (/không (thấp|cao) hơn|khởi điểm|tối thiểu/iu.test(truoc) || (v === 10000 && !/cổ tức|tạm ứng|giá/iu.test(truoc)))) continue;      // 10.000 đồng/cổ phiếu đứng một mình là mệnh giá
      const c = sau.match(/^[^(]{0,12}\(\s*(?:bằng chữ|viết bằng chữ|b[ằăâ]ng ch[ữưu])?\s*[:;]?\s*([^()]{6,160})\)?/iu), bc = c && k === "giaTri" ? docSoChu(c[1]) : null;
      const x = put(k, v, m.index, m[0].length, m[1]); if (!x) continue;
      if (k === "giaTri" && dv && /^\d{1,3},\d{3}$/.test(m[1])) x.canhBao.push("dau-phan-cach-mo-ho");                    // "10,000 tỷ": mười tỷ hay mười nghìn tỷ
      if (k === "giaTri" && v > 1e15) x.canhBao.push("gia-tri-vo-ly");
      if (/[.,]\d{1,2}$|[.,]\d{4,}/.test(m[1]) && !dv && k !== "coTucTienMat" && k !== "dongMoiCp") x.canhBao.push("dau-phan-cach-mo-ho");   // tiền đồng, số cổ phiếu không có phần thập phân
      const an = k === "giaTri" ? soAnh(sau) : null; if (an != null) { if (an === v) x.nhan = "khop-tieng-anh"; else { x.tiengAnh = an; x.canhBao.push("lech-tieng-anh"); } }
      if (bc) { x.nhan = bc === v ? "khop-bang-chu" : "lech-bang-chu"; if (bc !== v) { x.bangChu = bc; x.canhBao.push("lech-bang-chu"); } } }
    for (const [k, re] of [["ngayDKCC", "(?:ngày đăng ký cuối cùng|ĐKCC)[^\\d\\n]{0,60}" + NG], ["ngayThanhToan", "(?:ngày thanh toán|thời gian thanh toán)[^\\d\\n]{0,40}" + NG], ["ngayHieuLuc", "(?:hiệu lực(?: thi hành)?(?: kể)?(?: từ)?|(?:nhiệm|vụ|động)[^.\\n]{0,120}kể từ) ngày[^\\d\\n]{0,10}" + NG]])
      for (const m of t.matchAll(new RegExp(re, "giu"))) if (!(k === "ngayHieuLuc" && /^\s*(đến|-|–)/u.test(t.slice(m.index + m[0].length)))) {
        const sau = t.slice(m.index + m[0].length, m.index + m[0].length + 90), truoc = t.slice(Math.max(0, m.index - 160), m.index);
        if (k === "ngayHieuLuc" && /(Luật|Nghị định|Thông tư|Pháp lệnh|Căn cứ)[^;]*$/u.test(truoc) && !/(Nghị quyết|Quyết định|Hợp đồng) này[^;]*$/iu.test(truoc)) continue;                 // ngày hiệu lực của luật được viện dẫn
        const v = ngay(m[1], m[2], m[3]), x = put(k === "ngayDKCC" && /lấy ý kiến|tham dự|họp/iu.test(m[0] + sau.split(/[.;]/)[0]) ? "ngayDKCCHop" : k, v, m.index, m[0].length); if (x && v && pub) { const d = (Date.parse(v) - pub) / 864e5; if (d < -120 || d > 500) x.canhBao.push("ngay-xa-ngay-cong-bo"); } }
  }
  /* số lượng × giá = tổng: ba con số tự xác nhận lẫn nhau */
  const lay = k => out.filter(x => x.k === k); for (const a of lay("slPhatHanh")) for (const g of [...lay("giaPhatHanh"), { v: 10000 }]) for (const T of lay("giaTri")) if (a.v * g.v === T.v) for (const x of [a, g, T]) if (x.k && x.nhan !== "lech-bang-chu") x.nhan = x.nhan === "khop-bang-chu" ? x.nhan : "khop-phep-nhan";
  for (const x of out) { if (x.canhBao.length) x.tinCay = "khong-dung"; else if (/^khop/.test(x.nhan)) x.tinCay = "cao"; if (!x.canhBao.length) delete x.canhBao; }
  return (out.some(x => x.k === "giaPhatHanh") ? out.filter(x => x.k !== "dongMoiCp") : out).slice(0, 30);
}

/* bản tiếng Anh gửi kèm: đủ chữ nhưng gần như không có dấu tiếng Việt */
const tiengAnh = s => { const t = gon(s), n = (t.match(/\b(the|of|and|company|board|resolution|shares?|directors|information|disclosure)\b/gi) || []).length; return t.length > 200 && n / (t.length / 100) > 1.2 && !chuTot(s); };
/* một tin có nhiều file (bản tiếng Anh, giấy ủy quyền, phụ lục): lấy file đầu tiên tách được trích yếu hoặc Điều; không có thì ghi rõ lý do */
function docTin(bufs, item, o = {}) {
  /* file đầu thường là công văn công bố, nghị quyết nằm ở file sau: chưa rõ việc hoặc chưa rõ trạng thái thì đọc tiếp rồi gộp các dòng trích */
  const R = []; let ms = 0; const chu = []; for (let i = 0; i < bufs.length; i++) { const r = { ...docVanBan(bufs[i], item, { ...o, giuChu: true, url: (o.urls || [])[i] }), file: i }; ms += r.ms; chu.push(r.chu); delete r.chu; r.y.forEach(y => { y.file = i; }); r.so.forEach(x => { x.file = i; }); R.push(r); if (r.sau.tu === "van-ban" && r.sau.doTinCay === "cao" && r.sau.chungCu.loai !== "") break; }
  if (!R.length) return { v: VER, loi: "khong-co-file", ms: 0, soFile: 0, y: [], so: [] };
  const D = R.filter(r => !r.loi && (r.y.length || r.sau.tu === "van-ban")), them = { ms, soFile: bufs.length, fileDaDoc: R.length };
  if (!D.length) { const b = R.find(r => !r.loi) || R[0]; return { ...b, loi: b.loi || (b.trangAnh ? "tieng-anh" : "khong-tach-duoc-noi-dung"), ...them }; }
  if (D.length === 1) return { ...D[0], ...them };
  const y = D.flatMap(r => r.y), sau = phanLoai(item || {}, { trichYeu: y, vanBanDu: D.map(r => chu[r.file]).join("\n") }), so = []; for (const x of D.flatMap(r => r.so)) if (!so.some(z => z.k === x.k && z.v === x.v)) so.push(x);
  const g = sau.tu === "van-ban" ? D.find(r => r.y.some(z => z.s.slice(0, 200) === sau.bangChung)) || D[0] : D[0]; if (sau.chungCu && g.url) sau.chungCu.url = g.url;
  return { ...g, y, so, sau, ...them, soTrang: D.reduce((a, r) => a + r.soTrang, 0) };
}
/* điều lệ, quy chế kèm theo nghị quyết nhắc đủ mọi hình thức phát hành: chỉ tìm bằng chứng ở phần đứng trước bản kèm */
const PHU_LUC = /(^|\n)\W*(ĐIỀU LỆ|QUY CHẾ)\W*(\n|TỔ CHỨC|CÔNG TY|$)|(^|\n)\W*(Chương|CHƯƠNG)\s+[IVX1]+\b|(^|\n)\W*MỤC LỤC/u;
function truocPhuLuc(T) { const i = T.findIndex((x, j) => j > 0 && (x.p > 10 || PHU_LUC.test(x.s))); return (i < 0 ? T : T.slice(0, i)).map(x => x.s).join("\n"); }
/* một văn bản → bản ghi shadow. item: {code, title, pub} */
function docVanBan(buf, item, o = {}) {
  const d = docChu(buf, o), Tv = d.trang.filter(x => !tiengAnh(x.s)), s = Tv.map(x => x.s).join("\n"), ocr = d.trang.some(x => x.cach === "ocr"), Y = tachY(Tv).map(y => ocr ? { ...y, s: suaDau(y.s) } : y);   // sửa dấu lần nữa sau khi nối dòng: "cỗ⏎tức"
  const truoc = phanLoai(item || {}), sau = phanLoai(item || {}, { trichYeu: Y, vanBanDu: truocPhuLuc(Tv), url: o.url });
  const tc = d.trang.filter(x => x.cach === "ocr").map(x => x.tinCay);
  return { v: VER, loi: d.loi || (d.trang.length > Tv.length && !chuTot(s) ? "tieng-anh" : chuTot(s) ? null : "khong-doc-duoc-chu"), soTrang: d.soTrang || 0, daDoc: d.daDoc || 0, trangDaDoc: d.trangDaDoc || [], trangLuot: d.trangLuot || 0, chonLoc: !!d.chonLoc, cat: !!d.cat, luiPhienBan: d.luiPhienBan || 0, url: o.url || null, cach: d.trang.map(x => x.cach), trangAnh: d.trang.length - Tv.length, ...(o.giuChu ? { chu: truocPhuLuc(Tv) } : {}), tinCayOcr: tc.length ? Math.min(...tc) : null, ms: d.ms || 0,
    y: Y.map(y => ({ ...y, s: che(y.s) })), so: soLieu(Tv, ocr, { pub: item && item.pub }), truoc, sau: sau.bangChung ? { ...sau, bangChung: che(sau.bangChung), chungCu: { ...sau.chungCu, cau: che(sau.chungCu.cau) } } : sau };
}
module.exports = { VER, truocPhuLuc, suaDau, docSoChu, trangCoChu, boChuKy, chuTot, docChu, tachY, soLieu, so, che, docVanBan, docTin, tiengAnh, norm };
if (require.main === module) { const [f, title] = process.argv.slice(2); console.log(JSON.stringify(docVanBan(fs.readFileSync(f), { title: title || "" }), null, 1)); }
