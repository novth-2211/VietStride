/* Dùng chung cho các API trong functions/api (chạy trên Cloudflare Pages Functions).
   Cần một KV namespace gắn với dự án dưới tên DB và biến bí mật INVITE_CODE (mã mời để tạo tài khoản).

   Lưu trong KV:
     user:<tên>   {s, h, c}      s = muối ngẫu nhiên, h = SHA-256(muối + khóa), c = ngày tạo
     data:<tên>   {rev, at, d}   dữ liệu người dùng (danh sách theo dõi, lệnh mua…)
     cfg:hmac     khóa ký phiên đăng nhập, tự sinh lần đầu
     rl:<…>       đếm số lần đăng nhập sai, tự hết hạn sau 15 phút

   Mật khẩu không bao giờ tới máy chủ: trình duyệt kéo giãn mật khẩu bằng PBKDF2-SHA256 (150.000 vòng, muối theo tên đăng nhập)
   rồi chỉ gửi khóa 256 bit đó lên. Máy chủ băm thêm một lần với muối riêng của từng tài khoản. */

const enc = new TextEncoder();
const COOKIE = "vs";
const SESSION_DAYS = 30;
const RL_MAX = 10, RL_TTL = 900;

export const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
export const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const b64url = buf => b64(buf).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers } });
}
export const fail = (status, msg, extra) => json({ error: msg, ...(extra || {}) }, status);

export function cleanUser(u) {
  u = String(u || "").trim().toLowerCase();
  return /^[a-z0-9._-]{3,32}$/.test(u) ? u : null;
}
export const validKey = k => typeof k === "string" && /^[A-Za-z0-9+/]{43}=$/.test(k);

export function sameStr(a, b) {               // so sánh không lộ thời gian
  a = enc.encode(String(a)); b = enc.encode(String(b));
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a[i] || 0) ^ (b[i] || 0);
  return d === 0;
}

export async function hashKey(saltB64, key) {
  const s = unb64(saltB64), k = enc.encode(key), buf = new Uint8Array(s.length + k.length);
  buf.set(s); buf.set(k, s.length);
  return b64(await crypto.subtle.digest("SHA-256", buf));
}
export const newSalt = () => b64(crypto.getRandomValues(new Uint8Array(16)));

/* ---------- phiên đăng nhập: cookie ký HMAC ---------- */
let hmacKey = null;
async function signer(env) {
  if (hmacKey) return hmacKey;
  let raw = await env.DB.get("cfg:hmac");
  if (!raw) { raw = b64(crypto.getRandomValues(new Uint8Array(32))); await env.DB.put("cfg:hmac", raw); }
  hmacKey = await crypto.subtle.importKey("raw", unb64(raw), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
  return hmacKey;
}
export async function makeToken(env, user, days = SESSION_DAYS) {
  const exp = Math.floor(Date.now() / 1000) + days * 86400, msg = user + "." + exp;
  return msg + "." + await makeSig(env, msg);
}
export async function readToken(env, token) {
  const m = /^([a-z0-9._-]{3,32})\.(\d{10})\.([A-Za-z0-9_-]{43})$/.exec(token || "");
  if (!m || +m[2] < Date.now() / 1000) return null;
  const good = await makeSig(env, m[1] + "." + m[2]);
  return sameStr(good, m[3]) ? m[1] : null;
}
async function makeSig(env, msg) { return b64url(await crypto.subtle.sign("HMAC", await signer(env), enc.encode(msg))); }

export function getCookie(request, name = COOKIE) {
  const h = request.headers.get("Cookie") || "";
  for (const part of h.split(";")) { const i = part.indexOf("="); if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim(); }
  return null;
}
export function sessionCookie(token, remember) {
  return COOKIE + "=" + token + "; Path=/; HttpOnly; Secure; SameSite=Lax" + (remember ? "; Max-Age=" + SESSION_DAYS * 86400 : "");
}
export const clearCookie = () => COOKIE + "=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0";

export async function currentUser(env, request) {
  const u = await readToken(env, getCookie(request));
  if (!u) return null;
  return (await env.DB.get("user:" + u)) ? u : null;   // tài khoản đã bị xóa thì phiên mất hiệu lực
}

/* ---------- chống dò mật khẩu ---------- */
const ipOf = request => request.headers.get("CF-Connecting-IP") || "local";
export async function limited(env, request, user) {
  const keys = ["rl:ip:" + ipOf(request)].concat(user ? ["rl:u:" + user] : []);
  for (const k of keys) if (+(await env.DB.get(k) || 0) >= RL_MAX) return true;
  return false;
}
export async function countFail(env, request, user) {
  const keys = ["rl:ip:" + ipOf(request)].concat(user ? ["rl:u:" + user] : []);
  for (const k of keys) await env.DB.put(k, String(+(await env.DB.get(k) || 0) + 1), { expirationTtl: RL_TTL });
}

/* ---------- kiểm tra yêu cầu ---------- */
export async function readBody(request, max = 600000) {
  if (!/application\/json/i.test(request.headers.get("Content-Type") || "")) throw fail(415, "Yêu cầu phải là JSON.");
  const origin = request.headers.get("Origin");
  if (origin && new URL(origin).host !== new URL(request.url).host) throw fail(403, "Không chấp nhận yêu cầu từ trang khác.");
  const text = await request.text();
  if (text.length > max) throw fail(413, "Dữ liệu quá lớn.");
  try { return JSON.parse(text); } catch (e) { throw fail(400, "Dữ liệu không hợp lệ."); }
}
export function needDb(env) { if (!env.DB) throw fail(503, "Chưa cấu hình nơi lưu dữ liệu (KV).", { setup: false }); }

/* Bọc handler: lỗi ném ra dạng Response thì trả nguyên, lỗi khác thành 500. */
export const handle = fn => async ctx => {
  try { return await fn(ctx); }
  catch (e) { if (e instanceof Response) return e; return fail(500, "Lỗi máy chủ."); }
};

/* ---------- tệp dữ liệu chỉ dành cho tài khoản đã đăng nhập ----------
   Dùng cho data/a/fc (dự phóng trích từ báo cáo CTCK), data/a/sig và data/a/bt (tín hiệu dẫn lại các dự phóng đó):
   điều khoản của ACBS, SHS chỉ cho dùng cá nhân, phi thương mại, nên không để công khai.
   Máy chạy tự động (archive.ps1, alerts-run.js) gửi kèm "Authorization: Bearer <ALERT_TOKEN>". */
export async function privateData({ request, env, next }) {
  const h = request.headers.get("Authorization") || "";
  let ok = !!(env.ALERT_TOKEN && h.startsWith("Bearer ") && sameStr(h.slice(7), env.ALERT_TOKEN));
  if (!ok && env.DB) { try { ok = !!(await currentUser(env, request)); } catch (e) { ok = false; } }
  if (!ok) return fail(401, "Cần đăng nhập.");
  const r = await next(), out = new Response(r.body, r);
  out.headers.set("Cache-Control", "private, no-cache");
  return out;
}
