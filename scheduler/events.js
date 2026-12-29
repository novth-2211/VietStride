/* VietStride – Event Collector (Giai đoạn 2C): phần thuần logic, không gọi mạng, không lưu trữ (kiểm thử bằng node --test).
   - Bộ đọc từng nguồn: HOSE (API JSON của hsx.vn), HNX và UPCoM (trang tin của hnx.vn), VNDirect (đối chiếu), Fed (RSS), Báo Chính phủ (RSS).
   - Bộ phân loại theo quy tắc: loại sự kiện, mức quan trọng P1/P2/P3, chiều tác động tách riêng (không mặc định tin tốt là tín hiệu mua).
   - Chống trùng: một sự kiện đăng lại ở nhiều nguồn chỉ tạo một bản ghi chính; không gộp hai tin khác nhau của cùng một nguồn.
   - Đo độ trễ: công bố → tiếp nhận → phân loại → tạo cảnh báo; tin nạp bổ sung (bf) không vào phép đo.
   Thời điểm luôn lưu dạng ISO UTC. Nguồn không cho thời điểm công bố thì để null (không tự tạo). */

import XF from "../exchange.js";   // lịch và danh sách mã chuyển sàn (exchange-transfer.json)

export const VN = 7 * 3600e3;
const iso = ms => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");
export const vnDay = ms => new Date(ms + VN).toISOString().slice(0, 10);
const ent = s => String(s || "").replace(/&#(\d+);/g, (_, d) => String.fromCharCode(+d)).replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
  .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&nbsp;/g, " ");
export const clean = s => ent(String(s || "").replace(/<!\[CDATA\[|\]\]>/g, "").replace(/<[^>]*>/g, " ")).normalize("NFC").replace(/\s+/g, " ").trim();
/* "21/12/2026 10:07" (giờ Việt Nam) → ISO UTC */
export function vnTime(s) {
  const m = String(s || "").match(/(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (!m) return null;
  return iso(Date.UTC(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)) - VN);
}

/* ---------- bộ đọc nguồn ---------- */
/* HOSE: api.hsx.vn/n/api/v1/1/news/securitiesType/<loại>; postedDate là giây Unix (giờ đăng trên trang HOSE) */
export function parseHose(j) {
  const L = j && j.data && Array.isArray(j.data.list) ? j.data.list : null;
  if (!L) return null;
  return L.map(x => {
    const t = clean(x.title), m = t.match(/^([A-Z0-9]{3,12})\s*:\s*(.*)$/);
    // postedDate của HOSE là giờ Việt Nam ghi như giờ UTC (tin đăng 11:02 giờ VN mang giá trị 11:02Z): trừ 7 giờ để ra thời điểm thật
    return { s: "hose", id: String(x.id), code: m ? m[1] : null, title: m ? m[2] : t, pub: x.postedDate ? iso(x.postedDate * 1000 - 7 * 3600e3) : null, prec: "s",
      url: "https://www.hsx.vn/vi/tin-tuc/x/" + x.id, cat: x.catId };
  });
}
/* HNX: bảng HTML của /ModuleArticles/ArticlesCPEtfs/NextPage...; giờ đăng đến phút */
export function parseHnx(html, s) {
  if (!/funcViewDetailArticlesByID|Tổng số|<table/i.test(String(html || ""))) return null;
  const out = [];
  for (const tr of String(html).split(/<tr[\s>]/i).slice(1)) {
    const id = (tr.match(/funcViewDetailArticlesByID\((\d+)/) || [])[1]; if (!id) continue;
    const td = tr.split(/<td[\s>]/i).slice(1).map(c => clean("<x " + c));
    const t = td.find(c => /^\d{1,2}\/\d{1,2}\/\d{4}\s+\d{1,2}:\d{2}/.test(c));
    const codeCell = (tr.match(/class="[^"]*SYMBOL[^"]*"[^>]*>([\s\S]*?)<\/td>/i) || [])[1];
    const titleA = [...tr.matchAll(/funcViewDetailArticlesByID\(\d+[^>]*>([\s\S]*?)<\/a>/gi)].map(m => clean(m[1])).filter(Boolean).pop() || "";
    out.push({ s, id, code: codeCell ? clean(codeCell) || null : null, title: titleA, pub: vnTime(t), prec: "min",
      url: "https://www.hnx.vn/vi-vn/m-tin-tuc-hnx/tintuc-" + id + "-1.html" });
  }
  return out;
}
/* VNDirect (nguồn bổ sung, đối chiếu): newsUrl giữ mã tin gốc của HOSE (…/<id>) và HNX (tintuc-<id>) */
export function parseVnd(j) {
  if (!j || !Array.isArray(j.data)) return null;
  return j.data.map(x => {
    const u = String(x.newsUrl || ""), hn = u.match(/tintuc-(\d+)/), ho = /hsx\.vn/.test(u) && u.match(/\/(\d{5,})(?:[/?#]|$)/);
    const code = String(x.tagCodes || "").split(/[,;\s]+/).filter(Boolean)[0] || null;
    return { s: "vnd", id: String(x.newsId), code, title: clean(x.newsTitle).replace(/^[A-Z0-9]{3,12}\s*:\s*/, ""),
      pub: x.newsDate ? iso(Date.parse(x.newsDate + "T" + (x.newsTime || "00:00:00") + "Z") - VN) : null, prec: x.newsTime ? "s" : "d",
      url: (x.attachments && x.attachments[0] && x.attachments[0].url) || u || null, via: x.newsSource || null,
      ref: hn ? "hnx:" + hn[1] : ho ? "hose:" + ho[1] : null };
  });
}
/* Báo Chính phủ ghi giờ Việt Nam không kèm múi giờ ("12/23/2026 9:27:00 PM"); đọc thẳng bằng Date.parse sẽ thành giờ UTC, lệch 7 giờ về tương lai */
export const rssTime = s => { const m = String(s || "").match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i); if (!m) return Date.parse(s);
  const h = m[7] ? (+m[4] % 12) + (/pm/i.test(m[7]) ? 12 : 0) : +m[4]; return Date.UTC(+m[3], +m[1] - 1, +m[2], h, +m[5], +(m[6] || 0)) - VN; };
/* RSS 2.0 (Fed, Báo Chính phủ) */
export function parseRss(xml, s) {
  if (!/<rss|<channel/i.test(String(xml || ""))) return null;
  return [...String(xml).matchAll(/<item>([\s\S]*?)<\/item>/gi)].map(m => {
    const g = k => clean((m[1].match(new RegExp("<" + k + "[^>]*>([\\s\\S]*?)<\\/" + k + ">", "i")) || [])[1]);
    const link = g("link"), pd = rssTime(g("pubDate"));
    return { s, id: link || g("guid"), code: null, title: g("title"), pub: isFinite(pd) ? iso(pd) : null, prec: "s", url: link || null };
  }).filter(x => x.id && x.title);
}

/* ---------- phân loại theo quy tắc (không dùng AI) ---------- */
const R = (re, type, prio, dir, rule) => ({ re, type, prio, dir, rule });
/* thứ tự quan trọng: quy tắc đầu tiên khớp được dùng. prio là mức quan trọng; dir là chiều tác động, độc lập với prio */
const RULES = [
  R(/(đưa ra khỏi|ra khỏi diện|chấm dứt|dỡ bỏ|hủy bỏ|huỷ bỏ).{0,40}(cảnh báo|kiểm soát|hạn chế giao dịch|tạm ngừng|đình chỉ)/, "phap-ly", "P2", "tich-cuc", "go-han-che"),
  R(/hủy niêm yết|huỷ niêm yết|hủy đăng ký giao dịch|huỷ đăng ký giao dịch|đình chỉ giao dịch|tạm ngừng giao dịch|diện (bị )?(cảnh báo|kiểm soát|hạn chế giao dịch)|kiểm soát đặc biệt|khởi tố|bị bắt|cưỡng chế|phá sản|giải thể|mất khả năng thanh toán|chậm (thanh )?toán|không thanh toán|ý kiến (kiểm toán )?ngoại trừ|từ chối đưa ra ý kiến|không đưa ra ý kiến/, "phap-ly", "P1", "tieu-cuc", "rui-ro-nang"),
  R(/xử phạt|vi phạm hành chính|truy thu|điều tra|bản án|tòa án|toà án|kê biên|thanh tra/, "phap-ly", "P2", "tieu-cuc", "xu-phat"),
  R(/giải trình.{0,60}(lợi nhuận|kết quả kinh doanh|biến động)|chênh lệch.{0,30}lợi nhuận/, "bctc", "P2", "chua-ro", "giai-trinh"),
  R(/(ký|lựa chọn|chấp thuận).{0,40}(kiểm toán|soát xét)|hợp đồng (cung cấp dịch vụ )?kiểm toán/, "khac", "P3", "trung-tinh", "chon-kiem-toan"),
  R(/báo cáo tài chính|bctc|báo cáo kết quả kinh doanh|kết quả kinh doanh (quý|năm|6 tháng)/, "bctc", "P1", "chua-ro", "bctc"),
  R(/(điều chỉnh|thay đổi|sửa đổi).{0,30}kế hoạch|kế hoạch (kinh doanh|lợi nhuận|sản xuất kinh doanh)|chỉ tiêu (lợi nhuận|doanh thu)/, "ke-hoach", "P1", "chua-ro", "ke-hoach"),
  R(/chào mua công khai|thoái (hết )?vốn|thâu tóm|sáp nhập|hợp nhất|mua lại (cổ phần|công ty|doanh nghiệp)|chuyển nhượng (toàn bộ )?(cổ phần|vốn góp|dự án)/, "gd-co-dong", "P1", "chua-ro", "m-a"),
  R(/chào bán.{0,40}(riêng lẻ|ra công chúng|cổ đông hiện hữu)|phát hành.{0,40}(riêng lẻ|ra công chúng|cổ đông hiện hữu|esop|người lao động|chương trình lựa chọn)|chuyển đổi trái phiếu (thành|sang) cổ phiếu|phát hành.{0,30}tăng vốn/, "pha-loang", "P1", "tieu-cuc", "pha-loang"),
  R(/cổ tức|chia thưởng|cổ phiếu thưởng|tạm ứng.{0,20}(cổ tức|lợi nhuận)/, "co-tuc", "P2", "chua-ro", "co-tuc"),
  R(/(cổ đông lớn|người nội bộ|người có liên quan|thành viên hđqt|ủy viên hội đồng quản trị|ủy viên hđqt|tổng giám đốc|chủ tịch).{0,80}(đăng ký|kết quả|giao dịch|mua|bán)|(trở thành|không còn là) cổ đông lớn|báo cáo sở hữu|thay đổi sở hữu|đăng ký (mua|bán).{0,30}(cp|cổ phiếu)/, "gd-co-dong", "P2", null, "gd-co-dong"),
  R(/(từ nhiệm|miễn nhiệm|bãi nhiệm|đơn từ chức|thôi giữ).{0,60}(chủ tịch|tổng giám đốc|giám đốc điều hành|ceo)|(chủ tịch|tổng giám đốc|ceo).{0,40}(từ nhiệm|miễn nhiệm|bãi nhiệm|từ chức)/, "lanh-dao", "P1", "chua-ro", "lanh-dao-chu-chot"),
  R(/bổ nhiệm|miễn nhiệm|bãi nhiệm|từ nhiệm|từ chức|thay đổi nhân sự|bầu (bổ sung )?(thành viên|chủ tịch)|kế toán trưởng|người phụ trách quản trị/, "lanh-dao", "P2", "chua-ro", "lanh-dao"),
  R(/backlog|giá trị hợp đồng (còn lại|chưa thực hiện|tồn)|đơn hàng (tồn|chưa giao)/, "backlog", "P2", "chua-ro", "backlog"),
  R(/trúng thầu|hợp đồng (kinh tế|thi công|xây lắp|mua bán|cung cấp|tổng thầu|epc)|ký (kết )?hợp đồng|thỏa thuận hợp tác|biên bản ghi nhớ|mou/, "hop-dong", "P2", "chua-ro", "hop-dong"),
  R(/giao dịch với (người có liên quan|bên liên quan)|hợp đồng.{0,40}(người|bên) (có )?liên quan|bảo lãnh (khoản vay|nghĩa vụ)|vay vốn|hạn mức tín dụng|thế chấp/, "hop-dong", "P3", "trung-tinh", "giao-dich-lien-quan"),
  R(/kết quả (phát hành|chào bán)|niêm yết bổ sung|đăng ký giao dịch bổ sung|thay đổi đăng ký (niêm yết|giao dịch)|tăng vốn điều lệ|giấy chứng nhận đăng ký doanh nghiệp|thay đổi số lượng cổ phiếu/, "phat-hanh", "P3", "trung-tinh", "thu-tuc-phat-hanh"),
  R(/trái phiếu|thanh toán (gốc|lãi)|mua lại trước hạn/, "phat-hanh", "P3", "trung-tinh", "trai-phieu"),
  R(/đại hội đồng cổ đông|đhđcđ|lấy ý kiến cổ đông|nghị quyết hội đồng quản trị|nghị quyết hđqt|điều lệ|quy chế|báo cáo quản trị|danh sách cổ đông|ngày đăng ký cuối cùng/, "quan-tri", "P3", "trung-tinh", "quan-tri"),
];
/* chính sách (Fed, Chính phủ, Bộ Tài chính, NHNN): theo nguồn và từ khóa */
const POLICY_P1 = /fomc statement|federal reserve issues fomc|discount rate|monetary policy|lãi suất điều hành|nghị quyết.{0,40}(lãi suất|tín dụng)|thuế (đối ứng|quan|suất)|room tín dụng|hạn mức tăng trưởng tín dụng/i;
const POLICY_KEY = /lãi suất|tín dụng|tỷ giá|thuế|chứng khoán|thị trường vốn|trái phiếu|bất động sản|đầu tư công|giải ngân|xuất khẩu|nhập khẩu|ngân hàng|ngân sách|giá điện|giá xăng|năng lượng|fomc|interest rate|balance sheet|bank|inflation/i;
const SECTOR_OF_POLICY = [[/lãi suất|tín dụng|ngân hàng|bank|fomc|interest/i, "Ngân hàng"], [/bất động sản|nhà ở|đất đai/i, "Bất động sản"], [/chứng khoán|thị trường vốn|trái phiếu/i, "Chứng khoán"],
  [/đầu tư công|giải ngân|hạ tầng|cao tốc/i, "Xây dựng, vật liệu"], [/xuất khẩu|nhập khẩu|thuế quan|thuế đối ứng/i, "Xuất khẩu"], [/giá điện|năng lượng|xăng|dầu/i, "Năng lượng"]];

export function classify(item) {
  const t = String(item.title || "").normalize("NFC").toLowerCase();
  if (item.s === "fed" || item.s === "gov") {
    const p1 = POLICY_P1.test(t), key = POLICY_KEY.test(t);
    return { type: "chinh-sach", prio: p1 ? "P1" : key ? "P2" : "P3", dir: "chua-ro", rule: p1 ? "chinh-sach-chu-chot" : key ? "chinh-sach-lien-quan" : "chinh-sach-khac",
      sectors: SECTOR_OF_POLICY.filter(([re]) => re.test(t)).map(x => x[1]) };
  }
  /* Thông báo thủ tục chuyển sàn của mã trong danh sách chính thức (hủy niêm yết ở HNX, tạm ngừng để chuyển, niêm yết ở HOSE) không phải
     rủi ro pháp lý của doanh nghiệp. Nói rõ chuyển sàn: P3. Không nêu lý do: P2, ghi quy tắc riêng để người đọc kiểm tra văn bản.
     Đình chỉ, kiểm soát, cảnh báo, vi phạm… vẫn đi theo các quy tắc rủi ro bên dưới. */
  if (item.code) {
    const n = XF.notice(item.code, item.title, item.pub ? vnDay(Date.parse(item.pub)) : null);
    if (n) return { type: "chuyen-san", prio: n === "ro" ? "P3" : "P2", dir: n === "ro" ? "trung-tinh" : "chua-ro", rule: n === "ro" ? "chuyen-san" : "chuyen-san-can-doc", sectors: [] };
  }
  for (const r of RULES) if (r.re.test(t)) {
    let dir = r.dir;
    if (dir === null) dir = /đăng ký bán|đã bán|kết quả (giao dịch )?bán|không còn là cổ đông lớn|thoái vốn/.test(t) ? "tieu-cuc" : /đăng ký mua|đã mua|kết quả (giao dịch )?mua|trở thành cổ đông lớn/.test(t) ? "tich-cuc" : "chua-ro";
    return { type: r.type, prio: r.prio, dir, rule: r.rule, sectors: [] };
  }
  return { type: "khac", prio: "P3", dir: "chua-ro", rule: "khac", sectors: [] };
}
/* chiều tác động chỉ mô tả, không phải khuyến nghị: cảnh báo luôn ghi rõ điều này */
export const DIR_TEXT = { "tich-cuc": "nghiêng tích cực (không phải khuyến nghị mua)", "tieu-cuc": "nghiêng tiêu cực", "trung-tinh": "trung tính", "chua-ro": "chưa rõ chiều tác động" };

/* nhóm đo riêng cho đợt chuyển sàn: "truoc" | "nghi" | "sau" theo ngày công bố (giờ VN); "" nếu mã không thuộc đợt chuyển */
/* Nhóm sự kiện: một đợt chuyển sàn là MỘT sự kiện có nhiều mốc, tách khỏi tin riêng của từng mã. Tin của mã trong nhóm được gắn vào nhóm
   kèm giai đoạn (truoc, nghi, phien-dau, sau) đến hết khoảng 60 phiên sau chuyển sàn, để nghiên cứu phản ứng giá (Giai đoạn 2D) tách được tin riêng khỏi việc đổi sàn. */
export const GROUPS = XF.T.map(t => ({ gid: t.id, type: "chuyen-san", name: `Chuyển ${t.codes.length} cổ phiếu ${t.from} sang ${t.to}`, from: t.from, to: t.to, n: t.codes.length,
  start: t.noticeFrom, end: new Date(Date.parse(t.first) + 100 * 86400e3).toISOString().slice(0, 10), rules: t.rules || null, legal: t.legal, src: t.src, study: `data/a/xfer/${t.id}.json`,
  milestones: [{ d: t.last, k: "phien-cuoi", text: "Phiên cuối trên " + t.from }, ...t.halt.map(d => ({ d, k: "tam-ngung", text: "Tạm ngừng giao dịch để chuyển sàn" })),
    { d: t.first, k: "phien-dau", restricted: true, text: `Phiên đầu trên ${t.to}, chỉ khớp lệnh lô chẵn` }, ...(t.full ? [{ d: t.full, k: "quy-dinh-thuong", text: "Áp dụng quy định giao dịch thông thường, có thỏa thuận và lô lẻ" }] : [])], codes: t.codes }));
export const groupOf = (code, ms) => { const t = code && XF.find(code); if (!t) return null; const d = vnDay(ms), g = GROUPS.find(x => x.gid === t.id);
  return d >= g.start && d <= g.end ? { gid: g.gid, phase: d === t.first ? "phien-dau" : XF.period(code, d) } : null; };
export const cohort = (code, ms) => code ? XF.period(code, vnDay(ms)) : "";
/* sở phụ trách công bố của một mã tại một ngày, để biết nguồn nào phải có tin trước */
export const homeExch = (code, ms, floor) => { const f = XF.floorAt(code, vnDay(ms), floor); return f === "HOSE" ? "hose" : f ? "hnx" : null; };

/* ---------- chống trùng ---------- */
const STOP = new Set("của và về việc các cho với theo tại năm ngày số thông báo công bố thông tin ctcp công ty cổ phần tổng tập đoàn the of a an to on for in".split(" "));
/* ranh giới từ viết bằng \p{L}: \b của JavaScript chỉ hiểu chữ không dấu, nên "đính chính", "điều chỉnh lại", "thay thế" trước đây không bao giờ khớp */
export const REV_RE = /(?<![\p{L}\p{N}])(sửa đổi|đính chính|điều chỉnh lại|bổ sung thông tin|thay thế|cập nhật|đính kèm lại|công bố lại)(?![\p{L}\p{N}])|\((sửa đổi|bổ sung|đính chính|thay thế|lần \d)\)/iu;
/* kỳ và phạm vi của văn bản: đính chính BCTC riêng 2025 không phải bản sửa của BCTC hợp nhất 2025 hay BCTC riêng 2024, dù tiêu đề giống nhau trên 60% */
const ROMAN = { i: "1", ii: "2", iii: "3", iv: "4" };
export function scope(title) {
  const t = String(title || "").normalize("NFC").toLowerCase(), q = (t.match(/quý\s*(iv|i{1,3}|[1-4])(?![\p{L}\p{N}])/u) || [])[1];
  return [[...new Set(t.match(/(?<!\d)20\d\d(?!\d)/g) || [])].sort().join(), q ? ROMAN[q] || q : "", /bán niên|6 tháng/.test(t) ? "bn" : "", /hợp nhất/.test(t) ? "hn" : /riêng|công ty mẹ/.test(t) ? "r" : ""].join("|");
}
export function tokens(title) {
  return new Set(String(title || "").normalize("NFC").toLowerCase().replace(REV_RE, " ").replace(/[^\p{L}\p{N}]+/gu, " ").split(" ").filter(w => w && !STOP.has(w)));
}
export function sim(a, b) {
  const A = a instanceof Set ? a : tokens(a), B = b instanceof Set ? b : tokens(b);
  if (!A.size || !B.size) return 0;
  let n = 0; for (const w of A) if (B.has(w)) n++;
  return n / (A.size + B.size - n);
}
/* nguồn gốc (sở giao dịch, cơ quan ban hành) và nguồn bổ sung */
export const ORIGIN = new Set(["hose", "hnx", "hnxs", "upcom", "fed", "gov"]);
export const SRC_NAME = { hose: "HOSE", hnx: "HNX (tổ chức phát hành)", hnxs: "HNX (tin từ sở)", upcom: "HNX (UPCoM)", vnd: "VNDirect", fed: "Federal Reserve", gov: "Báo Chính phủ" };
const exch = s => (s === "hnxs" || s === "upcom") ? "hnx" : s;
/* chọn sự kiện đã có để gắn tin mới (khác nguồn) vào; trả về null nếu là sự kiện mới.
   cands: [{eid, code, title, pub(ms), srcs:Set("hose"|"hnx"|...)}] trong 36 giờ quanh tin mới */
export function matchEvent(item, cands, exactEid) {
  if (exactEid) return { eid: exactEid, how: "ma-goc" };
  const p = Date.parse(item.pub || "") || null, tk = tokens(item.title);
  let best = null;
  for (const c of cands) {
    if ((c.code || null) !== (item.code || null)) continue;
    if (c.srcs.has(exch(item.s)) || c.srcs.has(item.s)) continue;            // cùng nguồn: hai tin khác nhau, không gộp
    const dt = p && c.pub ? Math.abs(p - c.pub) : 0;
    if (dt > 36 * 3600e3) continue;
    const sc = sim(tk, c.tk || tokens(c.title));
    if (sc < 0.6) continue;
    if (!best || sc > best.sc + 1e-9 || (Math.abs(sc - best.sc) < 1e-9 && dt < best.dt)) best = { eid: c.eid, sc, dt };
  }
  return best ? { eid: best.eid, how: "tieu-de", sc: Math.round(best.sc * 100) / 100 } : null;
}
/* tin sửa đổi của một sự kiện đã có (cùng mã, cùng nguồn sở, tiêu đề giống sau khi bỏ chữ "sửa đổi"…) */
export function matchRevision(item, cands) {
  if (!REV_RE.test(item.title || "")) return null;
  const tk = tokens(item.title), sp = scope(item.title); let best = null;
  for (const c of cands) {
    if (!item.code || c.code !== item.code || scope(c.title) !== sp) continue;
    const sc = sim(tk, c.tk || tokens(c.title));
    if (sc >= 0.6 && (!best || sc > best.sc)) best = { eid: c.eid, sc };
  }
  return best;
}

/* ---------- đo độ trễ ---------- */
export function quant(a, q) {
  if (!a.length) return null;
  const s = a.slice().sort((x, y) => x - y), i = (s.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i);
  return s[lo] + (s[hi] - s[lo]) * (i - lo);
}
const r1 = x => x == null ? null : Math.round(x * 10) / 10;
/* rows: [{s (nguồn đầu tiên), type, prio, pub, prec, ingest, cls, alert, bf}] (ms). Bỏ tin nạp bổ sung (bf) và tin không có giờ công bố.
   Kết quả tính bằng giây; giờ công bố chỉ đến phút (HNX) được ghi riêng số mẫu để biết sai số tối đa 59 giây. */
export function latencyStats(rows, by) {
  const groups = {};
  for (const r of rows) {
    if (r.bf) continue;
    const ks = ["tat-ca"]; if (by) for (const f of by) ks.push(f + ":" + r[f]);
    for (const k of ks) (groups[k] = groups[k] || []).push(r);
  }
  const out = {};
  for (const [k, L] of Object.entries(groups)) {
    const d = (a, b) => L.filter(r => r[a] != null && r[b] != null).map(r => (r[b] - r[a]) / 1000);
    const st = a => ({ n: a.length, med: r1(quant(a, .5)), p95: r1(quant(a, .95)) });
    out[k] = { n: L.length, minutePrecision: L.filter(r => r.prec === "min").length,
      pubToIngest: st(d("pub", "ingest")), ingestToClass: st(d("ingest", "cls")), classToAlert: st(d("cls", "alert")), pubToAlert: st(d("pub", "alert")),
      ingestToSite: st(d("ingest", "push")), pubToSite: st(d("pub", "push")), alertToEmail: st(d("alert", "sent")), pubToEmail: st(d("pub", "sent")) };
  }
  return out;
}
