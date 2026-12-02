// GET /api/data → {rev, at, d}
// PUT /api/data {base, d} → lưu nếu base trùng bản trên máy chủ, nếu không trả 409 kèm bản mới nhất để trình duyệt tải lại
import { handle, needDb, readBody, currentUser, json, fail } from "../../lib/auth.js";

const EMPTY = { rev: 0, at: null, d: null };

async function who(env, request) {
  needDb(env);
  const u = await currentUser(env, request);
  if (!u) throw fail(401, "Phiên đăng nhập đã hết hạn.");
  return u;
}

export const onRequestGet = handle(async ({ request, env }) => {
  const u = await who(env, request);
  return json((await env.DB.get("data:" + u, { type: "json" })) || EMPTY);
});

export const onRequestPut = handle(async ({ request, env }) => {
  const u = await who(env, request);
  const b = await readBody(request);
  if (!b || typeof b.d !== "object" || b.d === null || Array.isArray(b.d)) return fail(400, "Dữ liệu không hợp lệ.");
  const cur = (await env.DB.get("data:" + u, { type: "json" })) || EMPTY;
  if (+b.base !== cur.rev) return json(cur, 409);
  const next = { rev: cur.rev + 1, at: new Date().toISOString(), d: b.d };
  await env.DB.put("data:" + u, JSON.stringify(next));
  return json({ rev: next.rev, at: next.at });
});
