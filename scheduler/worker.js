/* VietStride: bộ hẹn giờ chạy đúng giờ (Cloudflare Workers, Cron Triggers).
   Lịch chạy của GitHub Actions hay bị trễ 1–2 giờ hoặc bị bỏ. Worker này đến giờ thì gọi GitHub chạy workflow ngay
   (workflow_dispatch), lịch của GitHub giữ lại làm dự phòng.
   Cần biến bí mật GH_TOKEN: token GitHub loại fine-grained, chỉ repo VietStride, quyền Actions: Read and write.
   Giờ trong cron là UTC; giờ Việt Nam = UTC + 7. Gói miễn phí chỉ có 5 cron cho cả tài khoản nên dùng 2 cron,
   rồi lọc theo giờ trong mã này (giống lịch trong .github/workflows/alerts.yml và pages.yml). */
const REPO = "novth-2211/VietStride";

// Việc cần làm tại một thời điểm (UTC). Ngày thường: cron chạy mỗi 15 phút từ 00:00 đến 16:45 UTC.
export function jobsAt(date) {
  const h = date.getUTCHours(), m = date.getUTCMinutes(), dow = date.getUTCDay(); // 0 = Chủ nhật
  const jobs = [];
  if (dow === 0 || dow === 6) {
    if ((h === 2 || h === 10) && m === 0) jobs.push({ wf: "alerts.yml" });           // cuối tuần: tin công bố
    return jobs;
  }
  if (h <= 8) jobs.push({ wf: "alerts.yml" });                                         // 07:00–15:59 VN: mỗi 15 phút
  else if (h <= 11) { if (m % 30 === 0) jobs.push({ wf: "alerts.yml" }); }             // 16:00–18:59: mỗi 30 phút
  else if (h <= 16) { if (m === 0) jobs.push({ wf: "alerts.yml" }); }                  // 19:00–23:00: mỗi giờ
  if (h === 8 && m === 30) jobs.push({ wf: "pages.yml", inputs: { mode: "full" } });   // 15:30 VN: cập nhật và xuất bản
  if (h === 9 && m === 30) jobs.push({ wf: "pages.yml", inputs: { mode: "retry" } });  // 16:30: chạy lại nếu chưa có phiên hôm nay
  return jobs;
}

async function dispatch(env, job) {
  for (let t = 0; t < 3; t++) {
    const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${job.wf}/dispatches`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.GH_TOKEN}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "vietstride-scheduler",
      },
      body: JSON.stringify({ ref: "main", inputs: job.inputs || {} }),
    });
    if (r.status === 204) return;
    // 401/403/404/422: token hoặc cấu hình sai, thử lại không giúp gì
    if (r.status < 500 && r.status !== 429) throw new Error(`${job.wf}: GitHub trả ${r.status}`);
    await new Promise((ok) => setTimeout(ok, 5000 * (t + 1)));
  }
  throw new Error(`${job.wf}: GitHub không nhận lệnh sau 3 lần thử`);
}

export default {
  async scheduled(controller, env, ctx) {
    if (!env.GH_TOKEN) throw new Error("Chưa đặt biến bí mật GH_TOKEN");
    // làm tròn về phút gần nhất: cron có thể kích hoạt lệch vài giây
    const at = new Date(Math.round(controller.scheduledTime / 60000) * 60000);
    const jobs = jobsAt(at);
    const done = await Promise.allSettled(jobs.map((j) => dispatch(env, j)));
    const bad = done.filter((x) => x.status === "rejected").map((x) => x.reason.message);
    console.log(`${at.toISOString()}: ${jobs.map((j) => j.wf + (j.inputs ? ":" + j.inputs.mode : "")).join(", ") || "không có việc"}${bad.length ? "; lỗi: " + bad.join("; ") : ""}`);
    if (bad.length) throw new Error(bad.join("; "));
  },
};
