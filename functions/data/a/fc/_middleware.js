// Chỉ tài khoản đã đăng nhập hoặc máy chạy có ALERT_TOKEN mới đọc được (xem privateData trong lib/auth.js).
import { privateData } from "../../../../lib/auth.js";
export const onRequest = privateData;
