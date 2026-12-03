// GET /api/feed            → tin tổng hợp từ báo chí (CafeF, VnExpress) qua RSS
// GET /api/feed?code=FPT&kw=FPT,Viễn thông FPT → tin báo chí nhắc tới mã + mức độ bàn luận trên diễn đàn F319
// Chỉ phục vụ người đã đăng nhập; kết quả được lưu đệm 10 phút để không gọi nguồn quá nhiều.
import { handle, needDb, currentUser, json, fail } from "../../lib/auth.js";

const RSS = [
  ["CafeF", "https://cafef.vn/thi-truong-chung-khoan.rss"],
  ["CafeF", "https://cafef.vn/doanh-nghiep.rss"],
  ["CafeF", "https://cafef.vn/vi-mo-dau-tu.rss"],
  ["CafeF", "https://cafef.vn/tai-chinh-ngan-hang.rss"],
  ["CafeF", "https://cafef.vn/bat-dong-san.rss"],
  ["VnExpress", "https://vnexpress.net/rss/kinh-doanh.rss"],
];
const F319 = ["https://f319.com/forums/thi-truong-chung-khoan.3/", "https://f319.com/forums/thi-truong-chung-khoan.3/page-2", "https://f319.com/forums/thi-truong-chung-khoan.3/page-3"];
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const TTL = 600;

async function cached(url, ctx) {
  const cache = typeof caches !== "undefined" && caches.default, key = new Request("https://feed-cache.local/" + encodeURIComponent(url));
  if (!cache) { const r = await fetch(url); if (!r.ok) throw new Error(url + " " + r.status); return r.text(); }
  const hit = await cache.match(key);
  if (hit) return hit.text();
  const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "*/*" }, cf: { cacheTtl: TTL } });
  if (!r.ok) throw new Error(url + " " + r.status);
  const text = await r.text();
  ctx.waitUntil(cache.put(key, new Response(text, { headers: { "Cache-Control": "max-age=" + TTL } })));
  return text;
}
const decode = s => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]+>/g, " ")
  .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/\s+/g, " ").trim();
const tag = (x, t) => { const m = x.match(new RegExp("<" + t + "[^>]*>([\\s\\S]*?)</" + t + ">")); return m ? m[1] : ""; };
const okUrl = u => /^https:\/\/[a-z0-9.-]+\//i.test(u) ? u : null;

function parseRss(xml, src) {
  const out = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const x = m[1], t = decode(tag(x, "title")), u = okUrl(decode(tag(x, "link"))), d = Date.parse(decode(tag(x, "pubDate")));
    if (t && u) out.push({ t, u, d: isFinite(d) ? d : null, ab: decode(tag(x, "description")).slice(0, 300), src });
  }
  return out;
}
function parseF319(html) {
  const out = [];
  for (const m of html.matchAll(/<a href="(threads\/[^"]+)"[^>]*class="PreviewTooltip"[^>]*>([\s\S]*?)<\/a>/g)) out.push({ t: decode(m[2]), u: "https://f319.com/" + m[1] });
  if (!out.length) for (const m of html.matchAll(/<a href="(threads\/[^"]+)"[^>]*>([^<]{6,200})<\/a>/g)) out.push({ t: decode(m[2]), u: "https://f319.com/" + m[1] });
  return out;
}
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const onRequestGet = handle(async (ctx) => {
  const { request, env } = ctx;
  needDb(env);
  if (!(await currentUser(env, request))) return fail(401, "Chưa đăng nhập.");
  const q = new URL(request.url).searchParams;
  const code = (q.get("code") || "").toUpperCase();
  if (code && !/^[A-Z0-9]{3,10}$/.test(code)) return fail(400, "Mã không hợp lệ.");
  const kws = (q.get("kw") || "").split(",").map(s => s.trim()).filter(s => s.length >= 3 && s.length <= 40 && /^[\p{L}\p{N} .&-]+$/u.test(s)).slice(0, 3);
  const res = await Promise.allSettled(RSS.map(([src, u]) => cached(u, ctx).then(x => parseRss(x, src))));
  let rss = [], seen = new Set();
  res.forEach(r => { if (r.status === "fulfilled") for (const it of r.value) if (!seen.has(it.u)) { seen.add(it.u); rss.push(it); } });
  const status = { rss: res.filter(r => r.status === "fulfilled").length + "/" + RSS.length };
  if (code) {
    const re = new RegExp("(^|[^\\p{L}\\p{N}])(" + [code, ...kws].map(esc).join("|") + ")(?=$|[^\\p{L}\\p{N}])", "iu");
    rss = rss.filter(it => re.test(it.t) || re.test(it.ab));
  }
  rss.sort((a, b) => (b.d || 0) - (a.d || 0));
  let f319 = null;
  if (code) {
    const fr = await Promise.allSettled(F319.map(u => cached(u, ctx).then(parseF319)));
    const threads = []; fr.forEach(r => { if (r.status === "fulfilled") threads.push(...r.value); });
    status.f319 = fr.filter(r => r.status === "fulfilled").length + "/" + F319.length;
    if (threads.length) {
      const re = new RegExp("(^|[^A-Z0-9])" + code + "(?=$|[^A-Z0-9])", "i");
      const hit = threads.filter(x => re.test(x.t));
      f319 = { total: threads.length, n: hit.length, items: hit.slice(0, 8) };
    }
  }
  return json({ at: Date.now(), status, rss: rss.slice(0, code ? 20 : 40), f319 }, 200, { "Cache-Control": "private, max-age=300" });
});
