/* Soát sổ sự kiện 2C, chỉ đọc: đúng MỘT lệnh GET /api/events, không ghi gì. Người dùng cho phép dùng khóa một lần ngày 30/12/2026.
   Chỉ in mã tin công khai của sở và số tổng hợp. Không in khóa, danh sách theo dõi, mã cổ phiếu kèm trạng thái gửi. */
"use strict";
const SITE = "https://vietstride.pages.dev", H = 3600e3, vn = t => new Date(t + 7 * H).toISOString();
const q = (a, p) => { a = a.filter(Number.isFinite).sort((x, y) => x - y); if (!a.length) return null; const i = (a.length - 1) * p, l = Math.floor(i); return Math.round(a[l] + (a[Math.ceil(i)] - a[l]) * (i - l)); };
async function soat(F, U, sim, out) {
  const cap = new Map((U.stocks || []).map(s => [s.c, (s.fu && s.fu.mcap) || 0])), T = (e, k) => Date.parse((e.t && e.t[k]) || "") || null, I = F.items || [];
  out("SO", { at: F.at, n: I.length, tu: I.length ? I[I.length - 1].t.ingest : null, cho: (F.pending || []).length });
  // [nguồn, mã tin, giờ đăng, giờ thu nhận, bổ sung (lý do), cách gộp]
  for (const e of I) for (const s of e.sources || []) out("TIN", [s.src, s.id, s.pub, s.seen, e.bf ? e.bfWhy || 1 : 0, s.how || ""]);
  const A = I.filter(e => T(e, "alert") && !e.bf), G = {}, add = (k, e) => (G[k] = G[k] || []).push(e);
  for (const e of A) {
    const at = T(e, "alert"), z = new Date(at + 7 * H), m = z.getUTCHours() * 60 + z.getUTCMinutes(), d = z.getUTCDay();
    const khung = d === 0 || d === 6 ? "cuoi-tuan" : m < 480 ? "truoc-8h" : m < 945 ? "trong-gio" : "sau-1545";
    const g = e.prio === "P1" ? (!e.code || cap.get(e.code) >= 1e12 ? "A" : "B") : "C";
    add(g, e); add(g + "|" + khung, e); add("D|" + (khung === "trong-gio" ? "trong" : "ngoai"), e); add(g + "|" + ((e.sources[0] || {}).src || "?"), e);
  }
  for (const k of Object.keys(G).sort()) { const L = G[k], S = L.filter(e => T(e, "sent")), w = (a, b) => S.map(e => (T(e, b) - T(e, a)) / 1e3), h = w("alert", "sent");
    out("EMAIL", { k, n: L.length, gui: S.length, p50: q(h, .5), p95: q(h, .95), max: q(h, 1), dangGui50: q(w("pub", "sent"), .5), dangGui95: q(w("pub", "sent"), .95), duoi5p: h.filter(x => x <= 300).length, duoi2h: h.filter(x => x > 300 && x <= 7200).length, duoi24h: h.filter(x => x > 7200 && x <= 86400).length, tren24h: h.filter(x => x > 86400).length }); }
  const P = A.filter(e => e.prio === "P1" && e.code);
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const a = P[i], b = P[j], s = sim(a.title, b.title);
    if (a.code === b.code && Math.abs(T(a, "alert") - T(b, "alert")) < 36 * H && s >= .6) out("TRUNG", [a.sources.map(x => x.src + ":" + x.id), b.sources.map(x => x.src + ":" + x.id), Math.round(s * 100)]); }
}
module.exports = { soat };
if (require.main === module) (async () => {
  const { sim } = await import("../scheduler/events.js"), get = async (u, h) => { const r = await fetch(SITE + u, { headers: h || {} }); if (!r.ok) throw new Error(u + " HTTP " + r.status); return r.json(); };
  const U = await get("/data/universe.json"), F = await get("/api/events", { Authorization: "Bearer " + process.env.ALERT_TOKEN });
  await soat(F, U, sim, (k, x) => console.log(k + " " + JSON.stringify(x)));
})().catch(e => { console.error("::error::" + e.message); process.exit(1); });
