// POST /api/register  {u, key, invite, remember}  → tạo tài khoản (cần mã mời INVITE_CODE) và đăng nhập luôn
import { handle, needDb, readBody, cleanUser, validKey, limited, countFail, hashKey, newSalt, sameStr, makeToken, sessionCookie, json, fail } from "../../lib/auth.js";

export const onRequestPost = handle(async ({ request, env }) => {
  needDb(env);
  if (!env.INVITE_CODE) return fail(503, "Chưa đặt mã mời (INVITE_CODE) nên chưa tạo được tài khoản.");
  const b = await readBody(request, 2000);
  if (await limited(env, request)) return fail(429, "Sai quá nhiều lần. Đợi 15 phút rồi thử lại.");
  if (!sameStr(String(b.invite || "").trim(), env.INVITE_CODE)) { await countFail(env, request); return fail(403, "Mã mời không đúng."); }
  const u = cleanUser(b.u);
  if (!u) return fail(400, "Tên đăng nhập dài 3–32 ký tự, chỉ gồm chữ không dấu, số và . _ -");
  if (!validKey(b.key)) return fail(400, "Dữ liệu mật khẩu không hợp lệ.");
  if (await env.DB.get("user:" + u)) return fail(409, "Tên đăng nhập này đã có người dùng.");
  const s = newSalt();
  await env.DB.put("user:" + u, JSON.stringify({ s, h: await hashKey(s, b.key), c: new Date().toISOString() }));
  const token = await makeToken(env, u);
  return json({ u }, 201, { "Set-Cookie": sessionCookie(token, !!b.remember) });
});
