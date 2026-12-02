// POST /api/login  {u, key, remember}  → đặt cookie phiên
import { handle, needDb, readBody, cleanUser, validKey, limited, countFail, hashKey, sameStr, makeToken, sessionCookie, json, fail } from "../../lib/auth.js";

export const onRequestPost = handle(async ({ request, env }) => {
  needDb(env);
  const b = await readBody(request, 2000);
  const u = cleanUser(b.u);
  if (await limited(env, request, u)) return fail(429, "Sai quá nhiều lần. Đợi 15 phút rồi thử lại.");
  const rec = u && validKey(b.key) ? await env.DB.get("user:" + u, { type: "json" }) : null;
  const ok = rec && sameStr(await hashKey(rec.s, b.key), rec.h);
  if (!ok) { await countFail(env, request, u); return fail(401, "Tên đăng nhập hoặc mật khẩu không đúng."); }
  const token = await makeToken(env, u);
  return json({ u }, 200, { "Set-Cookie": sessionCookie(token, !!b.remember) });
});
