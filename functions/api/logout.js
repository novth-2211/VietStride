// POST /api/logout  → xóa cookie phiên
import { json, clearCookie } from "../../lib/auth.js";

export const onRequestPost = () => json({ ok: true }, 200, { "Set-Cookie": clearCookie() });
