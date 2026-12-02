// GET /api/me  → {u} nếu đã đăng nhập, 401 nếu chưa, 503 nếu chưa cấu hình KV (trang dùng chế độ cũ)
import { handle, needDb, currentUser, json, fail } from "../../lib/auth.js";

export const onRequestGet = handle(async ({ request, env }) => {
  needDb(env);
  const u = await currentUser(env, request);
  return u ? json({ u, invite: !!env.INVITE_CODE }) : fail(401, "Chưa đăng nhập.", { invite: !!env.INVITE_CODE });
});
