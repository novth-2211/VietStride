// Dành cho máy gửi cảnh báo email (alerts-run.js chạy trên GitHub Actions), không dành cho trình duyệt.
// Cần 2 biến bí mật của dự án Pages: ALERT_TOKEN (chuỗi ngẫu nhiên dài, đặt giống secret ALERT_TOKEN của GitHub)
// và ALERT_USER (tên tài khoản trên trang có danh sách theo dõi, lệnh mua dùng để cảnh báo).
// GET /api/alert  → {user, watch:{stars, hold}, state}
// PUT /api/alert {state} → lưu trạng thái chống trùng của máy gửi cảnh báo (tối đa 200 KB)
// Thiếu ALERT_TOKEN thì API này coi như không tồn tại.
import { handle, needDb, readBody, json, fail, sameStr, cleanUser } from "../../lib/auth.js";

function guard(env, request) {
  if (!env.ALERT_TOKEN) throw fail(404, "Không có.");
  needDb(env);
  const h = request.headers.get("Authorization") || "";
  if (!h.startsWith("Bearer ") || !sameStr(h.slice(7), env.ALERT_TOKEN)) throw fail(401, "Sai khóa.");
}

export const onRequestGet = handle(async ({ request, env }) => {
  guard(env, request);
  const u = cleanUser(env.ALERT_USER);
  const data = u ? await env.DB.get("data:" + u, { type: "json" }) : null;
  const d = (data && data.d) || {};
  const state = await env.DB.get("alert:state", { type: "json" });
  return json({ user: u, watch: { stars: Array.isArray(d.stars) ? d.stars : [], hold: d.hold && typeof d.hold === "object" ? d.hold : {} }, state: state || null });
});

export const onRequestPut = handle(async ({ request, env }) => {
  guard(env, request);
  const b = await readBody(request, 200000);
  if (!b || typeof b.state !== "object" || b.state === null) return fail(400, "Dữ liệu không hợp lệ.");
  await env.DB.put("alert:state", JSON.stringify(b.state));
  return json({ ok: true });
});
