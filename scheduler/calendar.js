/* VietStride – Economic Calendar và Expectation Gap Database (Giai đoạn 2C): phần thuần logic.
   Mỗi mục lịch: cid = "<chỉ tiêu>:<kỳ>", lịch công bố (UTC, kèm múi giờ gốc của nguồn), Previous, Consensus (chỉ khi có nguồn hợp lệ,
   lưu từng phiên bản kèm thời điểm, chỉ nhận trước giờ công bố), Actual, Surprise (chỉ tính khi có Consensus hợp lệ), Revised.
   Không tự tạo Consensus, không dùng dự phóng CTCK chưa xác minh. Nguồn không cho giờ công bố thì để null. */

export const IND = {
  "us.fomc": { n: "Lãi suất mục tiêu Fed (biên trên)", u: "%", src: "Federal Reserve", tz: "America/New_York" },
  "us.cpi.mom": { n: "CPI Mỹ so với tháng trước (đã điều chỉnh mùa vụ)", u: "%", src: "BLS", tz: "America/New_York", series: "CUSR0000SA0", kind: "mom" },
  "us.cpi.yoy": { n: "CPI Mỹ so với cùng kỳ", u: "%", src: "BLS", tz: "America/New_York", series: "CUUR0000SA0", kind: "yoy" },
  "us.core.mom": { n: "CPI lõi Mỹ so với tháng trước", u: "%", src: "BLS", tz: "America/New_York", series: "CUSR0000SA0L1E", kind: "mom" },
  "us.nfp": { n: "Việc làm phi nông nghiệp Mỹ (thay đổi, nghìn)", u: "nghìn", src: "BLS", tz: "America/New_York", series: "CES0000000001", kind: "diff" },
  "us.ur": { n: "Tỷ lệ thất nghiệp Mỹ", u: "%", src: "BLS", tz: "America/New_York", series: "LNS14000000", kind: "level" },
  // BEA: số thực tế đọc qua BEA API (cần khóa miễn phí BEA_KEY); bảng NIPA và dòng theo mô tả, kiểm tra lại khi có khóa
  "us.gdp": { n: "GDP thực Mỹ (% so với quý trước, năm hóa)", u: "%", src: "BEA", tz: "America/New_York", bea: { table: "T10101", freq: "Q", line: /^Gross domestic product$/i } },
  "us.pce": { n: "Chỉ số giá PCE Mỹ so với tháng trước", u: "%", src: "BEA", tz: "America/New_York", bea: { table: "T20807", freq: "M", line: /^Personal consumption expenditures( \(PCE\))?$/i } },
  "us.pce.core": { n: "PCE lõi Mỹ (trừ lương thực, năng lượng) so với tháng trước", u: "%", src: "BEA", tz: "America/New_York", bea: { table: "T20807", freq: "M", line: /excluding food and energy/i } },
};
const MON = { january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
  jan: 1, feb: 2, mar: 3, apr: 4, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
const iso = ms => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");
/* giờ New York → UTC (giờ mùa hè từ Chủ nhật thứ hai của tháng 3 đến Chủ nhật đầu tiên của tháng 11, 2:00 giờ địa phương) */
export function etToUtc(y, mo, d, h, mi) {
  const nth = (m, k) => { const f = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(); return 1 + ((7 - f) % 7) + 7 * (k - 1); };
  const start = Date.UTC(y, 2, nth(3, 2), 2 + 5), end = Date.UTC(y, 10, nth(11, 1), 2 + 4);
  const asEst = Date.UTC(y, mo - 1, d, h + 5, mi);
  return iso(asEst >= start && asEst < end ? asEst - 3600e3 : asEst);
}
const strip = s => String(s || "").replace(/<[^>]*>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/\s+/g, " ").trim();

/* lịch họp FOMC (federalreserve.gov/monetarypolicy/fomccalendars.htm): thông cáo lúc 14:00 giờ New York ngày cuối cuộc họp */
export function parseFomcCalendar(html) {
  const out = [], H = String(html || "");
  const parts = H.split(/(\d{4}) FOMC Meetings/).slice(1);
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const y = +parts[i], body = parts[i + 1];
    for (const m of body.matchAll(/fomc-meeting__month[^>]*>\s*<strong>([^<]+)<\/strong>[\s\S]*?fomc-meeting__date[^>]*>([^<]+)</g)) {
      if (/notation|unscheduled|conference call/i.test(m[2])) continue;   // biểu quyết bằng văn bản, họp bất thường: không phải kỳ họp theo lịch
      const mons = m[1].trim().toLowerCase().split(/[/-]/).map(x => MON[x.trim()]).filter(Boolean);
      const days = strip(m[2]).replace(/[^\d-]/g, "").split("-").map(Number).filter(Boolean);
      if (!mons.length || !days.length) continue;
      const lastDay = days[days.length - 1], mo = mons.length > 1 && days.length > 1 && lastDay < days[0] ? mons[mons.length - 1] : mons[0];
      const per = y + "-" + String(mo).padStart(2, "0") + "-" + String(lastDay).padStart(2, "0");
      out.push({ cid: "us.fomc:" + per, ind: "us.fomc", period: per, sched: etToUtc(y, mo, lastDay, 14, 0), schedSrc: "federalreserve.gov (lịch FOMC)", sep: /\*/.test(m[2]) });
    }
  }
  return out;
}
/* lịch công bố của BEA (bea.gov/news/schedule): ngày, giờ (giờ New York), tên bản tin */
export function parseBeaSchedule(html) {
  const H = String(html || ""), y = +((H.match(/Year (\d{4})/) || [])[1] || 0), out = [];
  if (!y) return out;
  let prevMo = 0, yy = y;
  for (const row of H.split(/<tr[\s>]/i).slice(1)) {
    const d = (row.match(/release-date">\s*([A-Za-z]+)\s+(\d{1,2})/) || []), t = (row.match(/text-muted">\s*(\d{1,2}):(\d{2})\s*(AM|PM)/i) || []);
    const title = strip((row.match(/release-title[^>]*>([\s\S]*?)<\/td>/i) || [])[1]);
    if (!d[1] || !title) continue;
    const mo = MON[d[1].toLowerCase()]; if (!mo) continue;
    if (prevMo && mo < prevMo) yy++; prevMo = mo;
    let h = t[1] ? +t[1] % 12 + (/pm/i.test(t[3]) ? 12 : 0) : null;
    const ind = /^GDP\b/i.test(title) ? "us.gdp" : /^Personal Income and Outlays/i.test(title) ? "us.pce" : null;
    if (!ind) continue;
    const per = (title.match(/(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})/i) || []);
    const qtr = title.match(/(\d)(?:st|nd|rd|th) Quarter (\d{4})|Q(\d) (\d{4})/i);
    const period = per[1] ? per[2] + "-" + String(MON[per[1].toLowerCase()]).padStart(2, "0") : qtr ? (qtr[2] || qtr[4]) + "-Q" + (qtr[1] || qtr[3]) : yy + "-" + String(mo).padStart(2, "0") + "-" + String(+d[2]).padStart(2, "0");
    for (const i of ind === "us.pce" ? ["us.pce", "us.pce.core"] : [ind])
      out.push({ cid: i + ":" + period + ":" + yy + "-" + String(mo).padStart(2, "0") + "-" + String(+d[2]).padStart(2, "0"), ind: i, period, title,
        sched: h == null ? null : etToUtc(yy, mo, +d[2], h, +t[2]), schedSrc: "bea.gov (lịch công bố)" });
  }
  return out;
}
/* lịch BLS dạng ICS (bls.gov/schedule/news_release/bls.ics), nếu truy cập được */
export function parseBlsIcs(ics) {
  const out = [];
  for (const ev of String(ics || "").split("BEGIN:VEVENT").slice(1)) {
    const sum = ((ev.match(/SUMMARY[^:]*:(.*)/) || [])[1] || "").trim();
    const dt = ev.match(/DTSTART[^:]*:(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})/);
    const ind = /^Consumer Price Index/i.test(sum) ? "us.cpi" : /^Employment Situation/i.test(sum) ? "us.jobs" : null;
    if (!ind || !dt) continue;
    const per = sum.match(/for (January|February|March|April|May|June|July|August|September|October|November|December) (\d{4})/i);
    const period = per ? per[2] + "-" + String(MON[per[1].toLowerCase()]).padStart(2, "0") : null;
    const utc = /DTSTART[^:]*TZID=[^:]*(Eastern|New_York)/i.test(ev) || !/Z\s*$/m.test(ev.match(/DTSTART.*$/m)[0]) ? etToUtc(+dt[1], +dt[2], +dt[3], +dt[4], +dt[5]) : iso(Date.UTC(+dt[1], +dt[2] - 1, +dt[3], +dt[4], +dt[5]));
    const inds = ind === "us.cpi" ? ["us.cpi.mom", "us.cpi.yoy", "us.core.mom"] : ["us.nfp", "us.ur"];
    for (const i of inds) if (period) out.push({ cid: i + ":" + period, ind: i, period, sched: utc, schedSrc: "bls.gov (lịch công bố)" });
  }
  return out;
}
/* số liệu BLS API (api.bls.gov/publicAPI/v1): {series: {id: {"2026-11": giá trị}}} → giá trị chỉ tiêu theo kỳ */
export function blsSeries(j) {
  const S = {};
  for (const s of (j && j.Results && j.Results.series) || []) {
    const m = S[s.seriesID] = {};
    for (const d of s.data || []) if (/^M(0[1-9]|1[0-2])$/.test(d.period) && isFinite(parseFloat(d.value))) m[d.year + "-" + d.period.slice(1)] = parseFloat(d.value);
  }
  return S;
}
const prevPer = (p, k) => { const [y, m] = p.split("-").map(Number), t = new Date(Date.UTC(y, m - 1 - k, 1)); return t.toISOString().slice(0, 7); };
const rnd = (x, d) => Math.round(x * 10 ** d) / 10 ** d;
export function blsValues(S) {
  const out = {};
  for (const [ind, M] of Object.entries(IND)) {
    if (!M.series || !S[M.series]) continue;
    const s = S[M.series], o = out[ind] = {};
    for (const p of Object.keys(s)) {
      const a = s[p], b = s[prevPer(p, M.kind === "yoy" ? 12 : 1)];
      o[p] = M.kind === "level" ? a : b == null ? null : M.kind === "diff" ? rnd(a - b, 0) : rnd((a / b - 1) * 100, 1);
      if (o[p] == null) delete o[p];
    }
  }
  return out;
}
/* biên lãi suất mục tiêu trong thông cáo FOMC: "target range for the federal funds rate at 3-3/4 to 4 percent" */
export function parseFomcStatement(html) {
  const t = strip(html).replace(/½/g, "-1/2").replace(/¼/g, "-1/4").replace(/¾/g, "-3/4");
  const m = t.match(/target range for the federal funds rate (?:at|to) ([\d\-/ ]+?) to ([\d\-/ ]+?) percent/i);
  if (!m) return null;
  const num = s => { const [a, f] = s.trim().split("-"); const [p, q] = (f || "0/1").split("/").map(Number); return +a + (q ? p / q : 0); };
  return { lo: num(m[1]), hi: num(m[2]) };
}
/* ghi số thực tế vào một mục lịch: phiên bản đầu là Actual, các lần sau khác số là Revised; Surprise chỉ khi Consensus có trước giờ công bố */
/* Ba loại số, lưu riêng:
   - first: số hệ thống tiếp nhận lần đầu (luôn có, kèm thời điểm);
   - actual: số công bố lần đầu, chỉ khi bắt được ngay lúc công bố (trong 6 giờ sau giờ công bố theo lịch; không có lịch thì do nơi gọi xác nhận
     là kỳ mới xuất hiện giữa hai lần đọc). Hệ thống bắt đầu theo dõi muộn thì actual để trống, không lấy số đã có thể bị điều chỉnh thay vào;
   - revised: số khác về sau (điều chỉnh), kèm thời điểm. Mọi phiên bản trong vers, không ghi đè. */
const MS6H = 6 * 3600e3;
export function putActual(e, v, at, opt) {
  opt = opt || {};
  e.vers = e.vers || [];
  const last = e.vers.length ? e.vers[e.vers.length - 1].v : null;
  if (last != null && Math.abs(last - v) < 1e-9) return false;
  const t = Date.parse(at), s = e.sched ? Date.parse(e.sched) : null;
  const release = opt.release != null ? !!opt.release : s != null ? t >= s - 5 * 60e3 && t - s <= MS6H : !e.bf;
  let kind;
  if (!e.vers.length) {
    e.first = { v, at };
    if (release) { e.actual = v; e.actualAt = e.sched || opt.pubAt || at; kind = "cong-bo-lan-dau"; }
    else { kind = "lan-dau-tiep-nhan"; e.actualNote = "hệ thống bắt đầu theo dõi sau giờ công bố: không có số công bố lần đầu (số tiếp nhận lần đầu có thể đã được điều chỉnh)"; }
  } else { e.revised = v; e.revisedAt = at; kind = "dieu-chinh"; }
  e.vers.push({ v, at, kind });
  const c = validCons(e);
  e.surprise = c ? rnd(e.actual - c.v, 4) : null;
  e.surpriseNote = c ? "so với kỳ vọng của " + c.src : "chưa có nguồn kỳ vọng hợp lệ: không tính";
  return true;
}
/* kỳ vọng hợp lệ: có nguồn, có đường dẫn, ghi nhận trước giờ công bố (và trước khi hệ thống thấy số thực tế) */
/* BEA API (NIPA, GetData, JSON): {BEAAPI:{Results:{Data:[{LineDescription, TimePeriod:"2026Q3"|"2026M11", DataValue:"4.3"}]}}} → {kỳ: số}.
   Cấu trúc theo tài liệu BEA; chưa thử với khóa thật: cấu trúc khác thì báo lỗi, không đoán. */
export function parseBeaNipa(j, line) {
  const R = j && j.BEAAPI && j.BEAAPI.Results;
  const err = (R && (R.Error || (Array.isArray(R) && R[0] && R[0].Error))) || (j && j.BEAAPI && j.BEAAPI.Error);
  if (err) throw new Error("BEA: " + (err.APIErrorDescription || err.ErrorDetail && err.ErrorDetail.Description || JSON.stringify(err)).slice(0, 160));
  const D = R && (R.Data || (Array.isArray(R) && R[0] && R[0].Data));
  if (!Array.isArray(D)) throw new Error("BEA: cấu trúc trả về khác dự kiến");
  const out = {};
  for (const d of D) {
    if (!line.test(String(d.LineDescription || "").trim())) continue;
    const m = String(d.TimePeriod || "").match(/^(\d{4})(?:Q(\d)|M(\d{2}))$/); if (!m) continue;
    const v = parseFloat(String(d.DataValue || "").replace(/,/g, "")); if (!isFinite(v)) continue;
    out[m[2] ? m[1] + "-Q" + m[2] : m[1] + "-" + m[3]] = v;
  }
  return out;
}
export function validCons(e) {
  const L = (e.cons || []).filter(c => c.src && c.url && isFinite(c.v) && (!e.sched || Date.parse(c.at) < Date.parse(e.sched)) && (!e.actualAt || Date.parse(c.at) < Date.parse(e.actualAt)));
  return L.length ? L[L.length - 1] : null;
}
export function addCons(e, c, now) {
  if (!c || !isFinite(c.v) || !c.src || !c.url) return "thiếu số, nguồn hoặc đường dẫn";
  if (/ctck|chứng khoán|securities/i.test(c.src) && !c.verified) return "dự phóng của CTCK chưa xác minh: không nhận";
  if (e.sched && now >= Date.parse(e.sched)) return "đã qua giờ công bố: không nhận kỳ vọng";
  if (e.actualAt) return "đã có số thực tế: không nhận kỳ vọng";
  (e.cons = e.cons || []).push({ v: +c.v, src: c.src, url: c.url, at: iso(now) });
  return null;
}
