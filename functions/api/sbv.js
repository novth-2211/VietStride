// GET /api/sbv[?parts=credit,rate,central,omo,bills,policy,m2] → số liệu từ trang Ngân hàng Nhà nước (sbv.gov.vn, dttktt.sbv.gov.vn).
// Trang NHNN có tường lửa chặn máy chủ GitHub ở nước ngoài và chặn khi gửi nhiều yêu cầu liền nhau, nên:
//   - máy tải dữ liệu (fetch-data.ps1) và trang web hỏi qua đây; chỉ phục vụ người đã đăng nhập hoặc máy chạy có ALERT_TOKEN;
//   - các trang NHNN được tải lần lượt, cách nhau 1,5 giây, lưu đệm 1–6 giờ (không dội nguồn).
// Chỉ đọc số do NHNN công bố; không tự tạo ngày áp dụng hay số liệu khi trang không có.
import { handle, currentUser, json, fail, sameStr } from "../../lib/auth.js";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const PAGES = {
  // trang Lãi suất của NHNN có cả bảng liên ngân hàng (ib) và lãi suất quy định (policy): cùng một địa chỉ, chỉ tải một lần
  ib: { url: "https://sbv.gov.vn/l%C3%A3i-su%E1%BA%A5t1", ttl: 3 * 3600 },
  credit: { url: "https://sbv.gov.vn/vi/du-no-tin-dung-doi-voi-nen-kt-dttktt", ttl: 6 * 3600 },
  rate: { url: "https://dttktt.sbv.gov.vn/webcenter/portal/vi/menu/rm/ls/lsttlnh", ttl: 3 * 3600 },
  central: { url: "https://sbv.gov.vn/t%E1%BB%B7-gi%C3%A1", ttl: 3600 },
  omo: { url: "https://sbv.gov.vn/vi/nghi%E1%BB%87p-v%E1%BB%A5-th%E1%BB%8B-tr%C6%B0%E1%BB%9Dng-m%E1%BB%9F", ttl: 3600 },
  bills: { url: "https://sbv.gov.vn/vi/thong-tin-chao-ban-tin-phieu-nhnn", ttl: 3600 },
  policy: { url: "https://sbv.gov.vn/l%C3%A3i-su%E1%BA%A5t1", ttl: 6 * 3600 },
  m2: { url: "https://sbv.gov.vn/vi/t%E1%BB%95ng-ph%C6%B0%C6%A1ng-ti%E1%BB%87n-thanh-to%C3%A1n-v%C3%A0-ti%E1%BB%81n-g%E1%BB%ADi-c%E1%BB%A7a-kh%C3%A1ch-h%C3%A0ng-t%E1%BA%A1i-tctd", ttl: 6 * 3600 },
};
const DEFAULT = ["credit", "rate"];   // trang web (khi bản dữ liệu hằng ngày thiếu) chỉ cần 2 phần này
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* Bộ ngắt theo từng trang NHNN (Giai đoạn 2B, bổ sung): lỗi được ghi vào bộ đệm của Cloudflare với thời hạn theo loại lỗi;
   trong thời hạn đó mọi yêu cầu (máy chạy dữ liệu hay trình duyệt người dùng) đều trả lỗi đã ghi, không gửi thêm yêu cầu tới NHNN.
   Thời hạn: 401/403 (tường lửa) 6 giờ, 404 24 giờ, trang lạ không đọc được 3 giờ, 429 theo Retry-After (tối thiểu 1 giờ), 5xx và hết giờ chờ 30 phút.
   Chỉ lưu đệm trang đã đọc được bảng. */
export function errClass(msg) {
  const m = String(msg || "");
  if (/\b40[13]\b|tường lửa/.test(m)) return "403";
  if (/không đọc được bảng/.test(m)) return "layout";
  if (/\b404\b/.test(m)) return "404";
  if (/\b429\b/.test(m)) return "429";
  if (/\b5\d\d\b/.test(m)) return "5xx";
  if (/timeout|timed out|aborted/i.test(m)) return "timeout";
  return "net";
}
export function pauseSec(cls, retryAfter) {
  if (cls === "429") return Math.max(3600, +retryAfter || 0);
  return { "403": 6 * 3600, "404": 24 * 3600, layout: 3 * 3600, "5xx": 1800, timeout: 1800, net: 1800 }[cls] || 1800;
}
/* trang trả về 200 nhưng bộ đọc không nhận ra (trang chặn, trang thử thách, đổi giao diện): không lưu đệm, ghi dấu hiệu để chẩn đoán */
export function pageSig(text) {
  const s = String(text || ""), ti = (s.match(/<title[^>]*>([^<]{0,80})/i) || [])[1];
  return "trang lạ: " + (ti ? "tiêu đề \"" + ti.trim() + "\", " : "") + s.length + " ký tự";
}
async function get(p, ctx, parse, memo) {
  if (memo && memo.has(p.url)) { const v = parse(memo.get(p.url)); if (v) return { v, cached: true }; }   // phần khác trong cùng yêu cầu vừa tải trang này
  const cache = typeof caches !== "undefined" && caches.default, key = new Request("https://sbv-cache.local/" + encodeURIComponent(p.url));
  const ekey = new Request("https://sbv-cache.local/err/" + encodeURIComponent(p.url));
  const hit = cache && await cache.match(key);
  if (hit) { const tx = await hit.text(), v = parse(tx); if (v && memo) memo.set(p.url, tx); if (v) return { v, cached: true }; }   // bản đệm cũ không đọc được thì bỏ qua, tải lại
  const eh = cache && await cache.match(ekey);
  if (eh) { const o = await eh.json(); throw new Error(o.msg + " (bộ ngắt: không gọi lại NHNN tới " + o.until + ")"); }
  let msg = null, ra = null;
  try {
    const r = await fetch(p.url, { headers: { "User-Agent": UA, Accept: "text/html,*/*", "Accept-Language": "vi-VN,vi;q=0.9" }, signal: AbortSignal.timeout(12000) });
    if (!r.ok) { msg = "HTTP " + r.status + (r.statusText ? " (" + r.statusText + ")" : ""); ra = r.headers.get("Retry-After"); }
    else {
      const text = await r.text();
      if (/This page can't be displayed/.test(text)) msg = "HTTP 403 (tường lửa NHNN)";
      else {
        const v = parse(text);
        if (v && memo) memo.set(p.url, text);
        if (v) { if (cache) ctx.waitUntil(cache.put(key, new Response(text, { headers: { "Cache-Control": "max-age=" + p.ttl } }))); return { v, cached: false }; }
        msg = "không đọc được bảng (" + pageSig(text) + ")";
      }
    }
  } catch (e) { msg = e.message || String(e); }
  const sec = pauseSec(errClass(msg), ra), until = new Date(Date.now() + sec * 1000).toISOString().slice(0, 16) + "Z";
  if (cache) ctx.waitUntil(cache.put(ekey, new Response(JSON.stringify({ msg, until }), { headers: { "Cache-Control": "max-age=" + sec, "Content-Type": "application/json" } })));
  throw new Error(msg);
}
export const plain = h => h.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ")
  .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ");
const vn = s => parseFloat(String(s).replace(/\./g, "").replace(",", "."));   // 2.084,72 → 2084.72
const iso = s => { const m = String(s || "").match(/(\d{2})\/(\d{2})\/(\d{4})/); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };

export function parseCredit(h) {
  const lab = h.match(/const labels\s*=\s*\[([^\]]*)\]/), tot = h.match(/const tongCong\s*=\s*\[([^\]]*)\]/);
  if (!lab || !tot) return null;
  const L = lab[1].split(",").map(s => s.trim().replace(/^["']|["']$/g, "")), V = tot[1].split(",").map(s => parseFloat(s));
  const out = [];
  for (let i = 0; i < Math.min(L.length, V.length); i++) if (L[i] && isFinite(V[i])) out.push([L[i], V[i]]);
  return out.length ? out : null;
}
export function parseRate(h) {
  const t = plain(h), ib = {};
  for (const k of ["Qua đêm", "1 Tuần", "2 Tuần", "1 Tháng", "3 Tháng", "6 Tháng", "9 Tháng"]) {
    const m = t.match(new RegExp(k + "\\s+([0-9]+,[0-9]+)"));
    if (m) ib[k] = parseFloat(m[1].replace(",", "."));
  }
  const d = t.match(/Ngày áp dụng:?\s*([0-9]{2}\/[0-9]{2}\/[0-9]{4})/);
  if (d) ib.d = d[1];
  return Object.keys(ib).filter(k => k !== "d").length ? ib : null;
}
/* lãi suất bình quân liên ngân hàng trên trang Lãi suất (sbv.gov.vn): bảng "Thời hạn | Lãi suất BQ liên Ngân hàng (% năm) | Doanh số (Tỷ đồng)".
   Neo vào tiêu đề cột vì cụm "Lãi suất thị trường liên ngân hàng" còn nằm trong thực đơn. Lãi suất có thể là số nguyên ("9", không có dấu phẩy).
   Không có ngày áp dụng thì không nhận: không tự gán ngày. */
export function parseIb(h) {
  const t = plain(h), i = t.search(/Lãi suất BQ liên ngân hàng/i);
  if (i < 0) return null;
  const DAY = /Ngày áp dụng\s*:?\s*(\d{2}\/\d{2}\/\d{4})/g, before = [...t.slice(Math.max(0, i - 300), i).matchAll(DAY)].pop();
  const d = iso((before || [...t.slice(i, i + 1500).matchAll(DAY)][0] || [])[1]);
  if (!d) return null;
  const seg = t.slice(i, i + 1500), r = {}, vol = {};
  for (const k of ["Qua đêm", "1 Tuần", "2 Tuần", "1 Tháng", "3 Tháng", "6 Tháng", "9 Tháng"]) {
    const m = seg.match(new RegExp("(?:^|[^0-9])" + k + "\\s+(\\d{1,2}(?:,\\d+)?)(?!\\s+(?:Tuần|Tháng))(?:\\s+(\\d[\\d.]*(?:,\\d+)?))?(?=\\s|$)", "i"));
    if (m) { r[k] = vn(m[1]); if (m[2]) vol[k] = vn(m[2]); }
  }
  return Object.keys(r).length ? { d, r, vol, volUnit: "tỷ đồng" } : null;
}
/* tỷ giá trung tâm: "áp dụng cho ngày 15/12/2026 ... 1 Đô la Mỹ = 25.701 VND ... Số văn bản 518/TB-NHNN Ngày ban hành 15/12/2026" */
export function parseCentral(h) {
  const t = plain(h);
  const d = t.match(/áp dụng cho ngày\s*(\d{2}\/\d{2}\/\d{4})/), v = t.match(/1 Đô la Mỹ\s*=\s*([\d.]+(?:,\d+)?)\s*VN[DĐ]/);
  if (!d || !v) return null;
  const doc = t.match(/Số văn bản\s*([0-9A-Za-zĐđ\/\-.]+)/), pub = t.match(/Ngày ban hành\s*(\d{2}\/\d{2}\/\d{4})/);
  return { d: iso(d[1]), v: vn(v[1]), doc: doc ? doc[1] : null, pub: pub ? iso(pub[1]) : null };
}
/* nghiệp vụ thị trường mở: bảng của ngày gần nhất; Mua kỳ hạn = bơm tiền, Bán hẳn = phát hành tín phiếu (hút tiền) */
export function parseOmo(h) {
  const t = plain(h);
  const m = t.match(/Ngày (\d{1,2}) tháng (\d{1,2}) năm (\d{4}) Loại hình giao dịch([\s\S]*?)Tổng cộng\s*([\d.]+(?:,\d+)?)?/);
  if (!m) return null;
  const d = `${m[3]}-${String(m[2]).padStart(2, "0")}-${String(m[1]).padStart(2, "0")}`, seg = m[4], rows = [];
  const types = [...seg.matchAll(/(Mua kỳ hạn|Bán hẳn|Mua hẳn|Bán kỳ hạn)/g)].map(x => [x.index, x[1]]);
  for (const r of seg.matchAll(/Kỳ hạn (\d+) ngày (\d+)\s*\/\s*(\d+) ([\d.]+(?:,\d+)?) ([\d.]+(?:,\d+)?)/g)) {
    let type = null; for (const [i, n] of types) if (i < r.index) type = n;
    rows.push({ type, tenor: +r[1], bid: +r[2], win: +r[3], vol: vn(r[4]), rate: vn(r[5]) });
  }
  if (!rows.length && !/Không có giao dịch|không phát sinh/i.test(seg)) return null;
  return { d, rows, total: m[5] ? vn(m[5]) : null, unit: "tỷ đồng" };
}
/* thông tin chào bán tín phiếu NHNN (thông báo gần nhất; khối lượng, lãi suất chỉ có khi NHNN công bố) */
export function parseBills(h) {
  const t = plain(h);
  const f = re => { const m = t.match(re); return m ? m[1].trim() : null; };
  const auction = f(/Ngày đấu thầu:\s*(\d{2}\/\d{2}\/\d{4})/);
  if (!auction) return null;
  const vol = f(/Khối lượng Tín phiếu NHNN phát hành \(theo mệnh giá\):\s*([\d.]+)/), rate = f(/Lãi suất phát hành \(nếu công bố\):\s*([\d,]+)\s*%/);
  return { auction: iso(auction), issue: iso(f(/Ngày phát hành:\s*(\d{2}\/\d{2}\/\d{4})/)), maturity: iso(f(/Ngày đến hạn thanh toán của GTCG:\s*(\d{2}\/\d{2}\/\d{4})/)),
    tenor: (m => m ? +m : null)(f(/Kỳ hạn Tín phiếu NHNN:\s*(\d+)\s*Ngày/)), vol: vol ? vn(vol) / 1e9 : null, volUnit: "tỷ đồng (trang ghi VNĐ theo mệnh giá)", rate: rate ? vn(rate) : null, kind: "chào bán" };
}
/* lãi suất NHNN quy định (tái cấp vốn, tái chiết khấu, cho vay qua đêm): chỉ nhận khi đọc được đủ tên và số */
export function parsePolicy(h) {
  const t = plain(h), o = {};
  for (const [k, re] of [["refi", /tái cấp vốn[^0-9]{0,80}?([\d]+,?[\d]*)\s*%/i], ["disc", /tái chiết khấu[^0-9]{0,80}?([\d]+,?[\d]*)\s*%/i],
    ["on", /cho vay qua đêm[^0-9]{0,160}?([\d]+,?[\d]*)\s*%/i]]) { const m = t.match(re); if (m) o[k] = vn(m[1]); }
  const d = t.match(/(?:hiệu lực|áp dụng)[^0-9]{0,30}(\d{2}\/\d{2}\/\d{4})/i); if (d) o.d = iso(d[1]);
  return Object.keys(o).filter(k => k !== "d").length ? o : null;
}
/* tổng phương tiện thanh toán: trang dùng biểu đồ như trang tín dụng (const labels = [...], const <tên> = [...]) */
export function parseM2(h) {
  const lab = h.match(/const labels\s*=\s*\[([^\]]*)\]/); if (!lab) return null;
  const L = lab[1].split(",").map(s => s.trim().replace(/^["']|["']$/g, "")).filter(Boolean), S = {};
  for (const m of h.matchAll(/const ([A-Za-z_]\w*)\s*=\s*\[([-\d.,\s]+)\]/g)) { const v = m[2].split(",").map(s => parseFloat(s)); if (v.length === L.length && v.every(isFinite)) S[m[1]] = v; }
  return Object.keys(S).length ? { labels: L, series: S } : null;
}
const PARSE = { ib: parseIb, credit: parseCredit, rate: parseRate, central: parseCentral, omo: parseOmo, bills: parseBills, policy: parsePolicy, m2: parseM2 };

export const onRequestGet = handle(async (ctx) => {
  const { request, env } = ctx;
  const h = request.headers.get("Authorization") || "";
  const machine = !!(env.ALERT_TOKEN && h.startsWith("Bearer ") && sameStr(h.slice(7), env.ALERT_TOKEN));
  if (!machine && !(await currentUser(env, request))) return fail(401, "Chưa đăng nhập.");
  const want = (new URL(request.url).searchParams.get("parts") || DEFAULT.join(",")).split(",").filter(p => PAGES[p]);
  const out = { at: Date.now(), colo: (request.cf && request.cf.colo) || null, status: {} };
  let n = 0; const memo = new Map();
  for (const p of want) {
    try {
      if (n) await sleep(3000);            // đã gửi yêu cầu tới NHNN trước đó: giãn cách (tường lửa NHNN chặn khi nhiều yêu cầu liền nhau)
      const r = await get(PAGES[p], ctx, PARSE[p], memo); if (!r.cached) n++;
      out[p] = r.v; out.status[p] = "ok";
    } catch (e) { out[p] = null; out.status[p] = "lỗi: " + e.message; if (!/bộ ngắt/.test(e.message)) n++; }   // đã gửi yêu cầu (dù lỗi): lần sau vẫn giãn cách
  }
  // tương thích trang cũ (app.js đọc credit, interbank, status.sbvCredit/sbvRate)
  if (want.includes("rate")) out.interbank = out.rate;
  out.status.sbvCredit = out.status.credit; out.status.sbvRate = out.status.rate;
  return json(out, 200, { "Cache-Control": "private, max-age=1800" });
});
