// Sổ sự kiện (Giai đoạn 2C). Bộ thu thập chạy trên Cloudflare Worker (scheduler/store.js) đẩy dữ liệu về đây bằng ALERT_TOKEN
// (khóa chỉ gửi tới trang này); trang và máy gửi cảnh báo đọc từ đây, không gọi thẳng Worker.
// POST /api/events            (máy, Bearer ALERT_TOKEN): {items, pending, stats, health, cal} → lưu KV "ev:feed"; trả {acks} (email đã gửi, 2.000 mục gần nhất; Worker ghi lại không trùng)
// POST /api/events?ack=1      (máy gửi cảnh báo): {items:[{eid,ver}], sentAt} → nối vào "ev:acks" để lần đẩy sau Worker ghi thời điểm gửi
// GET  /api/events            (người đã đăng nhập hoặc máy): bản mới nhất
// KV miễn phí cho 1.000 lần ghi mỗi ngày: Worker chỉ đẩy khi có thay đổi, tối đa mỗi 5 phút (trừ khi có cảnh báo gửi ngay).
import { handle, currentUser, json, fail, sameStr, needDb, readBody } from "../../lib/auth.js";

const machine = (env, request) => {
  const h = request.headers.get("Authorization") || "";
  return !!(env.ALERT_TOKEN && h.startsWith("Bearer ") && sameStr(h.slice(7), env.ALERT_TOKEN));
};

export const onRequestGet = handle(async ({ request, env }) => {
  needDb(env);
  if (!machine(env, request) && !(await currentUser(env, request))) return fail(401, "Chưa đăng nhập.");
  const f = await env.DB.get("ev:feed", { type: "json" });
  return json(f || { items: [], pending: [], stats: null, health: null, at: null }, 200, { "Cache-Control": "private, max-age=30" });
});

export const onRequestPost = handle(async ({ request, env }) => {
  needDb(env);
  if (!machine(env, request)) return fail(401, "Sai khóa.");
  const u = new URL(request.url), b = await readBody(request, 3000000);
  if (!b || typeof b !== "object") return fail(400, "Dữ liệu không hợp lệ.");
  if (u.searchParams.get("ack")) {
    const old = (await env.DB.get("ev:acks", { type: "json" })) || [];
    const add = (Array.isArray(b.items) ? b.items : []).filter(x => x && typeof x.eid === "string").map(x => ({ eid: x.eid, ver: +x.ver || 1, sentAt: b.sentAt || new Date().toISOString() }));
    if (add.length) await env.DB.put("ev:acks", JSON.stringify(old.concat(add).slice(-2000)));
    return json({ ok: add.length });
  }
  const prev = (await env.DB.get("ev:feed", { type: "json" })) || { items: [] };
  // gộp theo mã sự kiện, giữ bản mới nhất; giữ 3 ngày gần nhất, tối đa 1.500 sự kiện
  const M = new Map((prev.items || []).map(x => [x.id, x]));
  for (const x of Array.isArray(b.items) ? b.items : []) if (x && x.id) M.set(x.id, x);
  const cut = Date.now() - 3 * 86400e3;
  const items = [...M.values()].filter(x => Date.parse((x.t && x.t.ingest) || 0) >= cut).sort((a, c) => String(c.t.ingest).localeCompare(String(a.t.ingest))).slice(0, 1500);
  await env.DB.put("ev:feed", JSON.stringify({ at: new Date().toISOString(), items, pending: Array.isArray(b.pending) ? b.pending : [], stats: b.stats || prev.stats || null, health: b.health || null, cal: b.cal || prev.cal || null }));
  const acks = (await env.DB.get("ev:acks", { type: "json" })) || [];
  return json({ ok: items.length, acks });
});
