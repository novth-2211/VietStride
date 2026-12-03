// GET /api/sbv → tăng trưởng tín dụng và lãi suất liên ngân hàng từ trang Ngân hàng Nhà nước.
// Trang NHNN chặn máy chủ GitHub ở nước ngoài, nên trang web hỏi qua đây khi bản dữ liệu hằng ngày thiếu phần này.
// Chỉ phục vụ người đã đăng nhập; kết quả được lưu đệm 6 giờ.
import { handle, currentUser, json, fail } from "../../lib/auth.js";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const TTL = 6 * 3600;
const CREDIT = "https://sbv.gov.vn/vi/du-no-tin-dung-doi-voi-nen-kt-dttktt";
const RATE = "https://dttktt.sbv.gov.vn/webcenter/portal/vi/menu/rm/ls/lsttlnh";

async function get(url, ctx) {
  const cache = typeof caches !== "undefined" && caches.default, key = new Request("https://sbv-cache.local/" + encodeURIComponent(url));
  const hit = cache && await cache.match(key);
  if (hit) return hit.text();
  const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "text/html,*/*", "Accept-Language": "vi-VN,vi;q=0.9" }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(String(r.status));
  const text = await r.text();
  if (cache) ctx.waitUntil(cache.put(key, new Response(text, { headers: { "Cache-Control": "max-age=" + TTL } })));
  return text;
}
const plain = h => h.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");

function parseCredit(h) {
  const lab = h.match(/const labels\s*=\s*\[([^\]]*)\]/), tot = h.match(/const tongCong\s*=\s*\[([^\]]*)\]/);
  if (!lab || !tot) return null;
  const L = lab[1].split(",").map(s => s.trim().replace(/^["']|["']$/g, "")), V = tot[1].split(",").map(s => parseFloat(s));
  const out = [];
  for (let i = 0; i < Math.min(L.length, V.length); i++) if (L[i] && isFinite(V[i])) out.push([L[i], V[i]]);
  return out.length ? out : null;
}
function parseRate(h) {
  const t = plain(h), ib = {};
  for (const k of ["Qua đêm", "1 Tuần", "1 Tháng", "3 Tháng"]) {
    const m = t.match(new RegExp(k + "\\s+([0-9]+,[0-9]+)"));
    if (m) ib[k] = parseFloat(m[1].replace(",", "."));
  }
  const d = t.match(/Ngày áp dụng:?\s*([0-9]{2}\/[0-9]{2}\/[0-9]{4})/);
  if (d) ib.d = d[1];
  return Object.keys(ib).length ? ib : null;
}

export const onRequestGet = handle(async (ctx) => {
  const { request, env } = ctx;
  if (!(await currentUser(env, request))) return fail(401, "Chưa đăng nhập.");
  const [c, r] = await Promise.allSettled([get(CREDIT, ctx), get(RATE, ctx)]);
  const credit = c.status === "fulfilled" ? parseCredit(c.value) : null;
  const interbank = r.status === "fulfilled" ? parseRate(r.value) : null;
  const status = {
    sbvCredit: credit ? "ok" : c.status === "rejected" ? "lỗi: " + c.reason.message : "không đọc được bảng",
    sbvRate: interbank ? "ok" : r.status === "rejected" ? "lỗi: " + r.reason.message : "không đọc được bảng",
  };
  return json({ at: Date.now(), credit, interbank, status }, 200, { "Cache-Control": "private, max-age=1800" });
});
