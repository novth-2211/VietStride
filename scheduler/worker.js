/* VietStride: bộ hẹn giờ và bộ thu thập sự kiện (Cloudflare Workers, Cron Triggers, Durable Object SQLite).
   1. Hẹn giờ: lịch chạy của GitHub Actions hay trễ 1–2 giờ hoặc bị bỏ. Đến giờ thì gọi GitHub chạy workflow ngay (workflow_dispatch);
      lịch của GitHub giữ lại làm dự phòng. Cần biến bí mật GH_TOKEN (fine-grained, chỉ repo VietStride, quyền Actions: Read and write).
   2. Thu thập sự kiện (Giai đoạn 2C, store.js): mỗi phút đọc công bố thông tin của HOSE, HNX, UPCoM, đối chiếu VNDirect, Fed, Báo Chính phủ,
      lịch kinh tế; chạy cả ngoài giờ giao dịch, không phụ thuộc việc người dùng mở trang. Tách khỏi workflow cập nhật toàn bộ thị trường.
   Gói miễn phí chỉ có 5 cron cho cả tài khoản: dùng 1 cron mỗi phút, lọc giờ trong mã (jobsAt) cho phần hẹn giờ.
   HTTP (workers.dev) chỉ mở 3 đường dẫn chỉ đọc, số liệu tổng hợp, không có dữ liệu riêng: /health, /stats, /cal. Danh sách sự kiện, hàng chờ cảnh báo
   được Worker đẩy lên trang (/api/events) bằng ALERT_TOKEN (khóa chỉ gửi tới vietstride.pages.dev), trang và máy gửi cảnh báo đọc từ đó. */
import { EventStore } from "./store.js";
export { EventStore };
const REPO = "novth-2211/VietStride";

// Việc gọi GitHub tại một thời điểm (UTC), giữ đúng lịch cũ: ngày thường 00:00–16:45 UTC mỗi 15 phút, cuối tuần 02:00 và 10:00
export function jobsAt(date) {
  const h = date.getUTCHours(), m = date.getUTCMinutes(), dow = date.getUTCDay(); // 0 = Chủ nhật
  const jobs = [];
  if (dow === 0 || dow === 6) {
    if ((h === 2 || h === 10) && m === 0) jobs.push({ wf: "alerts.yml" });           // cuối tuần: tin công bố
    return jobs;
  }
  if (h > 16 || m % 15 !== 0) return jobs;
  if (h <= 8) jobs.push({ wf: "alerts.yml" });                                         // 07:00–15:59 VN: mỗi 15 phút
  else if (h <= 11) { if (m % 30 === 0) jobs.push({ wf: "alerts.yml" }); }             // 16:00–18:59: mỗi 30 phút
  else if (h <= 16) { if (m === 0 || (h === 13 && m === 30)) jobs.push({ wf: "alerts.yml" }); }   // 19:00–23:00: mỗi giờ, thêm 20:30 cho bản tin tối
  if (h === 8 && m === 30) jobs.push({ wf: "pages.yml", inputs: { mode: "full" } });   // 15:30 VN: cập nhật và xuất bản
  if (h === 9 && m === 30) jobs.push({ wf: "pages.yml", inputs: { mode: "retry" } });  // 16:30: chạy lại nếu chưa có phiên hôm nay
  // Khảo sát nguồn 2D (chỉ đọc), đến hết 08/01/2027: ca sáng 08:15, ca chiều 12:45, chốt 21:00 giờ VN; ngày nghỉ lễ do chính công cụ đo bỏ qua
  if (date.toISOString().slice(0, 10) <= "2027-01-08") { const ca = h === 1 && m === 15 ? "sang" : h === 5 && m === 45 ? "chieu" : h === 14 && m === 0 ? "chot" : null; if (ca) jobs.push({ wf: "do-nguon-2d.yml", inputs: { ca } }); }
  return jobs;
}

async function dispatch(env, job) {
  for (let t = 0; t < 3; t++) {
    const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${job.wf}/dispatches`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env.GH_TOKEN}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "vietstride-scheduler" },
      body: JSON.stringify({ ref: "main", inputs: job.inputs || {} }),
    });
    if (r.status === 204) return;
    // 401/403/404/422: token hoặc cấu hình sai, thử lại không giúp gì
    if (r.status < 500 && r.status !== 429) throw new Error(`${job.wf}: GitHub trả ${r.status}`);
    await new Promise((ok) => setTimeout(ok, 5000 * (t + 1)));
  }
  throw new Error(`${job.wf}: GitHub không nhận lệnh sau 3 lần thử`);
}
const store = env => env.EVENTS.get(env.EVENTS.idFromName("vietstride"));

export default {
  async scheduled(controller, env, ctx) {
    const at = new Date(Math.round(controller.scheduledTime / 60000) * 60000);   // cron có thể lệch vài giây
    const jobs = env.GH_TOKEN ? jobsAt(at) : [];
    const [done, ev] = await Promise.all([
      Promise.allSettled(jobs.map((j) => dispatch(env, j))),
      store(env).fetch("https://events/tick?now=" + Date.now()).then(r => r.json()).catch(e => ({ error: String(e.message || e) })),
    ]);
    const bad = done.filter((x) => x.status === "rejected").map((x) => x.reason.message);
    if (jobs.length || bad.length) console.log(`${at.toISOString()}: ${jobs.map((j) => j.wf + (j.inputs ? ":" + (j.inputs.mode || j.inputs.ca) : "")).join(", ")}${bad.length ? "; lỗi: " + bad.join("; ") : ""}`);
    if (ev && (ev.new || ev.error || (ev.err && Object.keys(ev.err).length) || ev.dispatch)) console.log("sự kiện: " + JSON.stringify({ new: ev.new, dup: ev.dup, rev: ev.rev, alerts: ev.alerts, err: ev.err, error: ev.error, dispatch: ev.dispatch }));
    if (bad.length) throw new Error(bad.join("; "));
  },
  async fetch(req, env) {
    const u = new URL(req.url);
    if (req.method !== "GET" || !/^\/(health|stats|cal|daily)$/.test(u.pathname)) return new Response(JSON.stringify({ error: "không có" }), { status: 404, headers: { "Content-Type": "application/json" } });
    const r = await store(env).fetch("https://events" + u.pathname);     // bỏ tham số: đường công khai chỉ trả bản mặc định, có đệm 60 giây
    return new Response(r.body, { status: r.status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=60" } });
  },
};
