/* Kiểm thử Event Collector, Event Registry, Economic Calendar (scheduler/, Giai đoạn 2C). Không gọi mạng: fetch được giả lập theo
   cấu trúc trang thật của HOSE, HNX, VNDirect, Fed, BEA (lấy mẫu ngày 21/12/2026). Kho SQLite của Durable Object chạy bằng node:sqlite.
   Chạy: node --test tests/ */
"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), path = require("path"), { pathToFileURL } = require("url");
const imp = f => import(pathToFileURL(path.join(__dirname, "..", "scheduler", f)).href);
const { DatabaseSync } = require("node:sqlite");

/* ---------- giả lập ---------- */
function fakeState() {
  const db = new DatabaseSync(":memory:");
  return { storage: { sql: { exec: (q, ...a) => { if (a.length > 100) throw new Error("too many SQL variables"); const st = db.prepare(q); const rows = st.all(...a); return { toArray: () => rows.map(r => ({ ...r })) }; } } } };
}
const T0 = Date.parse("2026-12-21T03:00:00Z");           // 10:00 giờ VN, thứ Hai
const sec = s => Math.floor(s / 1000);
const hoseItem = (id, title, at) => ({ id, catId: 21, code: null, title, publishFrom: sec(at) - 36000, publishTo: 0, postedDate: sec(at) + 25200,   // HOSE ghi giờ VN như giờ UTC
   summary: "", catName: "", relatedName: "" });
const hoseJson = L => JSON.stringify({ data: { list: L, object: null, paging: { total: L.length } }, success: true });
const vnHm = ms => { const d = new Date(ms + 7 * 3600e3); return [d.getUTCDate(), d.getUTCMonth() + 1, d.getUTCFullYear()].map((x, i) => i < 2 ? String(x).padStart(2, "0") : x).join("/") + " " + String(d.getUTCHours()).padStart(2, "0") + ":" + String(d.getUTCMinutes()).padStart(2, "0"); };
const hnxRow = (id, code, title, at) => `<tr>
<td class="tdCenterAlign STT">1</td>
<td class="tdCenterAlign">
${vnHm(at)}
</td>
<td class="tdCenterAlign SYMBOL">
<a href="/cophieu-etfs/chi-tiet-chung-khoan-ny-${code.toLowerCase()}.html">
${code}
</a>
</td>
<td class="tdLeftAlign classbreakword" style="width: 200px ;"><a href="#">C&#244;ng ty cổ phần ${code}</a></td>
<td class="tdLeftAlign classbreakword">
<a href="javascript:;" onclick="return funcViewDetailArticlesByID(${id},0)" class="hrefViewDetail">
${title.replace(/ô/g, "&#244;")}                            </a>
</td>
<td class="tdCenterAlign clssFileAttath"></td>
</tr>`;
const hnxHtml = rows => `<div>Hiển thị <table><thead><tr><th>STT</th></tr></thead><tbody>${rows.join("\n")}</tbody></table><td class="tdCenterAlign STT">Tổng số 140423 bản ghi</td></div>`;
const vndJson = L => JSON.stringify({ data: L.map(x => Object.assign({ newsGroup: "disclosure", newsType: "other", attachments: [] }, x)), currentPage: 1, size: 200 });
const rss = L => `<?xml version="1.0"?><rss version="2.0"><channel><title>x</title>${L.map(x => `<item><title>${x.title}</title><link><![CDATA[${x.link}]]></link><pubDate><![CDATA[${x.pub}]]></pubDate></item>`).join("")}</channel></rss>`;
const UNI = { stocks: [{ c: "MWG", n: "CTCP Đầu tư Thế Giới Di Động", i: "Bán lẻ", f: "HOSE", fu: { mcap: 9e13 } }, { c: "TCB", n: "Techcombank", i: "Ngân hàng", f: "HOSE", fu: { mcap: 2e14 } },
  { c: "CAR", n: "CTCP Tập đoàn Giáo dục Trí Việt", i: "Giáo dục", f: "HNX", fu: { mcap: 5e10 } }, { c: "PRC", n: "CTCP Logistics Portserco", i: "Vận tải", f: "HNX", fu: { mcap: 3e10 } }, { c: "SHS", n: "Chứng khoán Sài Gòn Hà Nội", i: "Chứng khoán", f: "HNX", fu: { mcap: 1.5e13 } }, { c: "PVS", n: "PTSC", i: "Dầu khí", f: "HNX", fu: { mcap: 1.6e13 } }] };

/* nguồn giả: S[nguồn] = hàm(trang, url, body) → văn bản; ghi lại mọi lời gọi */
function net(S) {
  const calls = [];
  const f = async (url, init) => {
    url = String(url); const body = init && init.body ? String(init.body) : ""; calls.push({ url, method: (init && init.method) || "GET", body });
    const page = +((url.match(/pageIndex=(\d+)/) || body.match(/pNumPage=(\d+)/) || url.match(/[?&]page=(\d+)/) || [])[1] || 1);
    let k = null;
    if (/api\.hsx\.vn/.test(url)) k = "hose"; else if (/NextPageTinCPNY_CBTCPH/.test(url)) k = "hnx"; else if (/NextPageTinCPNY$/.test(url)) k = "hnxs";
    else if (/TCPHUpCoM/.test(url)) k = "upcom"; else if (/vndirect/.test(url)) k = "vnd"; else if (/press_all\.xml/.test(url)) k = "fed"; else if (/baochinhphu/.test(url)) k = "gov";
    else if (/universe\.json/.test(url)) return new Response(JSON.stringify(UNI));
    else if (/\/api\/alert$/.test(url)) return new Response(JSON.stringify({ watch: { stars: ["CAR"], hold: {} } }));
    else if (/\/api\/events/.test(url)) return new Response(JSON.stringify({ ok: 1, acks: (S.acks && S.acks()) || [] }));
    else if (/api\.github\.com/.test(url)) return new Response(null, { status: 204 });
    else if (/fomccalendars/.test(url)) return new Response(S.fomcPage || "<html>2026 FOMC Meetings</html>");
    else if (/apps\.bea\.gov\/api/.test(url)) return new Response(S.beaApi ? S.beaApi(url) : "{}");
    else if (/bea\.gov/.test(url)) return new Response(S.beaPage || "<html></html>");
    else if (/federalreserve\.gov\/newsevents/.test(url)) return new Response(S.stmt || "<html></html>");
    else if (/bls\.gov\/schedule/.test(url)) return new Response("Access Denied", { status: 403 });
    else if (/api\.bls\.gov/.test(url)) return new Response(JSON.stringify(S.bls || { status: "REQUEST_SUCCEEDED", Results: { series: [] } }));
    if (!k) return new Response("not found", { status: 404 });
    const v = S[k] ? S[k](page, url, body) : null;
    if (v instanceof Response) return v;
    return new Response(v != null ? v : k === "hose" ? hoseJson([]) : k === "vnd" ? vndJson([]) : k === "fed" || k === "gov" ? rss([]) : hnxHtml([]));
  };
  return { f, calls };
}
async function mk(S, env) {
  const { EventStore } = await imp("store.js");
  const N = net(S); global.fetch = N.f;
  const st = new EventStore(fakeState(), Object.assign({ ALERT_TOKEN: "khoa-thu", GH_TOKEN: "gh-thu" }, env || {}));
  return { st, N };
}
const ev = (st, where, ...a) => st.q("SELECT * FROM ev " + (where || "") + " ORDER BY t_ingest, eid", ...a);

/* ---------- bộ đọc nguồn ---------- */
test("Bộ đọc HOSE, HNX, VNDirect, RSS: mã tin, mã cổ phiếu, giờ công bố của nguồn (không tự tạo)", async () => {
  const E = await imp("events.js");
  const h = E.parseHose(JSON.parse(hoseJson([hoseItem(2522861, "MWG: Nghị quyết HĐQT thông qua việc bảo lãnh khoản vay đối với các công ty con", Date.parse("2026-12-21T03:23:46Z"))])));
  assert.deepEqual([h[0].id, h[0].code, h[0].title.slice(0, 13), h[0].pub, h[0].prec], ["2522861", "MWG", "Nghị quyết HĐ", "2026-12-21T03:23:46Z", "s"]);
  const x = E.parseHnx(hnxHtml([hnxRow(645552, "CAR", "Trần Lê An không còn là cổ đông lớn", Date.parse("2026-12-21T03:07:00Z"))]), "hnx");
  assert.deepEqual([x[0].id, x[0].code, x[0].title, x[0].pub, x[0].prec], ["645552", "CAR", "Trần Lê An không còn là cổ đông lớn", "2026-12-21T03:07:00Z", "min"]);
  assert.equal(E.parseHnx("<html>trang chặn</html>", "hnx"), null, "trang lạ: báo lỗi, không coi là không có tin");
  const v = E.parseVnd(JSON.parse(vndJson([{ newsId: "11012857", tagCodes: "MWG", newsTitle: "MWG: Nghị quyết HĐQT", newsDate: "2026-12-21", newsTime: "10:24:10", newsSource: "HOSE", newsUrl: "https://www.hsx.vn/vi/tin-tuc/mwg-nghi-quyet/2522861" },
    { newsId: "11012858", tagCodes: "TDPC12601", newsTitle: "TDPC12601: Nghị quyết Hội đồng quản trị", newsDate: "2026-12-21", newsTime: "08:27:00", newsSource: "HNX", newsUrl: "https://hnx.vn/vi-vn/m-tin-tuc-hnx/tintuc-645517-1.html" }])));
  assert.deepEqual(v.map(z => z.ref), ["hose:2522861", "hnx:645517"]);
  assert.equal(v[0].pub, "2026-12-21T03:24:10Z");
  const r = E.parseRss(rss([{ title: "Federal Reserve issues FOMC statement", link: "https://www.federalreserve.gov/newsevents/pressreleases/monetary20261210a.htm", pub: "Wed, 10 Dec 2026 19:00:00 GMT" }]), "fed");
  assert.deepEqual([r[0].pub, r[0].code], ["2026-12-10T19:00:00Z", null]);
  assert.equal(E.vnTime("21/12/2026 10:07"), "2026-12-21T03:07:00Z");
});

test("Phân loại: loại sự kiện, P1/P2/P3, chiều tác động tách riêng; tin tích cực không mặc định là tín hiệu mua", async () => {
  const { classify, DIR_TEXT } = await imp("events.js");
  const c = t => { const k = classify({ s: "hnx", title: t }); return [k.type, k.prio, k.dir]; };
  assert.deepEqual(c("Báo cáo tài chính quý 3 năm 2026"), ["bctc", "P1", "chua-ro"]);
  assert.deepEqual(c("Về việc ký hợp đồng cung cấp dịch vụ kiểm toán báo cáo tài chính năm 2026"), ["khac", "P3", "trung-tinh"]);
  assert.deepEqual(c("Quyết định đưa cổ phiếu vào diện cảnh báo"), ["phap-ly", "P1", "tieu-cuc"]);
  assert.deepEqual(c("Quyết định đưa cổ phiếu ra khỏi diện cảnh báo"), ["phap-ly", "P2", "tich-cuc"]);
  assert.deepEqual(c("ACBS Công bố thông tin nhận được Quyết định xử phạt vi phạm hành chính"), ["phap-ly", "P2", "tieu-cuc"]);
  assert.deepEqual(c("Nghị quyết ĐHĐCĐ bất thường thông qua phương án chào bán cổ phiếu riêng lẻ"), ["pha-loang", "P1", "tieu-cuc"]);
  assert.deepEqual(c("Nghị quyết HĐQT thông qua điều chỉnh kế hoạch kinh doanh năm 2026"), ["ke-hoach", "P1", "chua-ro"]);
  assert.deepEqual(c("Thông báo chi trả cổ tức bằng tiền năm 2026"), ["co-tuc", "P2", "chua-ro"], "cổ tức không mặc định tích cực");
  assert.deepEqual(c("Trần Lê An không còn là cổ đông lớn"), ["gd-co-dong", "P2", "tieu-cuc"]);
  assert.deepEqual(c("Lê Minh Khuê - Ủy viên Hội đồng quản trị - đăng ký bán 48.600 CP"), ["gd-co-dong", "P2", "tieu-cuc"]);
  assert.deepEqual(c("Nghị quyết HĐQT về việc tái bổ nhiệm chức danh Tổng giám đốc"), ["lanh-dao", "P2", "chua-ro"]);
  assert.deepEqual(c("Đơn từ nhiệm chức danh Chủ tịch HĐQT"), ["lanh-dao", "P1", "chua-ro"]);
  assert.deepEqual(c("Thông báo trúng thầu gói thầu xây lắp số 5"), ["hop-dong", "P2", "chua-ro"]);
  assert.deepEqual(c("Nghị quyết HĐQT thông qua việc bảo lãnh khoản vay đối với các công ty con"), ["hop-dong", "P3", "trung-tinh"]);
  assert.deepEqual(c("Thông báo về việc giao dịch chứng khoán thay đổi đăng ký niêm yết"), ["phat-hanh", "P3", "trung-tinh"]);
  assert.deepEqual(c("Ngày đăng ký cuối cùng Đại hội đồng cổ đông bất thường năm 2027"), ["quan-tri", "P3", "trung-tinh"]);
  assert.deepEqual(c("Khởi tố vụ án tại công ty"), ["phap-ly", "P1", "tieu-cuc"]);
  const f = classify({ s: "fed", title: "Federal Reserve issues FOMC statement" }); assert.deepEqual([f.type, f.prio], ["chinh-sach", "P1"]);
  const g = classify({ s: "gov", title: "Chính sách mới về lãi suất cho vay nhà ở xã hội" }); assert.deepEqual([g.prio, g.sectors.includes("Ngân hàng")], ["P2", true]);
  assert.match(DIR_TEXT["tich-cuc"], /không phải khuyến nghị mua/);
});

/* ---------- kho sự kiện: thu thập tăng dần, chống trùng, sửa đổi, cảnh báo, độ trễ ---------- */
test("Lần chạy đầu: nạp tin đã có, đánh dấu bổ sung (không cảnh báo, không vào phép đo độ trễ)", async () => {
  const S = { hose: () => hoseJson([hoseItem(100, "TCB: Báo cáo tài chính quý 3/2026", T0 - 3600e3)]), hnx: () => hnxHtml([hnxRow(500, "CAR", "Báo cáo tài chính quý 3/2026", T0 - 7200e3)]) };
  const { st } = await mk(S);
  const o = await st.tick(T0);
  assert.equal(o.new, 2); assert.equal(o.alerts, 0);
  assert.ok(ev(st).every(e => e.bf === 1));
  const s = st.stats(new URLSearchParams("from=2026-12-20T00:00:00Z&to=2026-12-22T00:00:00Z"));
  assert.equal(s.latency["tat-ca"], undefined, "tin bổ sung không vào phép đo");
});

test("Tin mới: ghi thời điểm công bố của nguồn, tiếp nhận, phân loại, tạo cảnh báo; P1 của mã lớn thì đẩy lên trang và gọi gửi ngay", async () => {
  let hose = [hoseItem(100, "TCB: Báo cáo tài chính quý 3/2026", T0 - 3600e3)];
  const { st, N } = await mk({ hose: () => hoseJson(hose) });
  await st.tick(T0);
  hose = [hoseItem(101, "MWG: Báo cáo tài chính hợp nhất quý 4/2026", T0 + 30e3)].concat(hose);
  const o = await st.tick(T0 + 60e3);
  assert.equal(o.new, 1); assert.equal(o.alerts, 1);
  const e = ev(st, "WHERE eid='hose:101'")[0];
  assert.deepEqual([e.type, e.prio, e.t_pub, e.prec, e.bf], ["bctc", "P1", "2026-12-21T03:00:30Z", "s", 0]);
  const lag = e.t_ingest - Date.parse(e.t_pub); assert.ok(lag >= 30000 && lag < 35000, "tiếp nhận = giờ thật trong lần chạy: " + lag);
  assert.ok(e.t_class >= e.t_ingest && e.t_alert >= e.t_class);
  assert.equal(JSON.parse(e.sectors)[0], "Bán lẻ");
  const push = N.calls.filter(c => /\/api\/events/.test(c.url) && c.method === "POST"), gh = N.calls.filter(c => /api\.github\.com/.test(c.url));
  assert.ok(push.length >= 1); assert.equal(gh.length, 1, "gọi GitHub gửi email một lần");
  assert.match(gh[0].body, /"su_kien":"1"/);
  const body = JSON.parse(push[push.length - 1].body);
  assert.ok(body.pending.some(p => p.id === "hose:101"), "hàng chờ cảnh báo có trên trang trước khi gọi gửi");
  assert.ok(N.calls.filter(c => /vietstride\.pages\.dev/.test(c.url)).length && N.calls.every(c => !/khoa-thu/.test(c.url)), "khóa không nằm trong đường dẫn");
  // lần sau trong 2 phút: không gọi lại GitHub; cảnh báo không tạo lại
  const o2 = await st.tick(T0 + 120e3);
  assert.equal(o2.alerts, 0); assert.equal(N.calls.filter(c => /api\.github\.com/.test(c.url)).length, 1);
  const L = st.stats(new URLSearchParams("from=2026-12-21T00:00:00Z&to=2026-12-22T00:00:00Z")).latency;
  assert.ok(Math.abs(L["tat-ca"].pubToIngest.med - 30) < 5); assert.equal(L["tat-ca"].n, 1);
  assert.ok(L["tat-ca"].ingestToClass.med >= 0 && L["tat-ca"].ingestToClass.med < 5);
  assert.ok(L["s:hose"] && L["prio:P1"] && L["type:bctc"]);
});

test("Chống trùng: VNDirect đăng lại tin của sở chỉ thêm nguồn dẫn chứng; hai tin cùng tiêu đề của cùng công ty ở cùng sở là hai sự kiện", async () => {
  let hnx = [], vnd = [];
  const { st } = await mk({ hnx: () => hnxHtml(hnx), vnd: () => vndJson(vnd) });
  await st.tick(T0);
  hnx = [hnxRow(645552, "CAR", "Nghị quyết Hội đồng quản trị", T0 + 10e3), hnxRow(645553, "CAR", "Nghị quyết Hội đồng quản trị", T0 + 20e3)];
  await st.tick(T0 + 60e3);
  assert.equal(ev(st, "WHERE code='CAR'").length, 2, "không gộp nhầm hai nghị quyết khác nhau");
  vnd = [{ newsId: "9001", tagCodes: "CAR", newsTitle: "CAR: Nghị quyết Hội đồng quản trị", newsDate: "2026-12-21", newsTime: "10:01:00", newsSource: "HNX", newsUrl: "https://hnx.vn/vi-vn/m-tin-tuc-hnx/tintuc-645553-1.html" },
    { newsId: "9002", tagCodes: "PRC", newsTitle: "PRC: Nghị quyết Hội đồng quản trị", newsDate: "2026-12-21", newsTime: "10:02:00", newsSource: "HNX", newsUrl: "https://hnx.vn/vi-vn/m-tin-tuc-hnx/tintuc-645560-1.html" }];
  const o = await st.tick(T0 + 5 * 60e3);
  assert.equal(o.dup, 1); assert.equal(o.new, 1);
  const s = st.q("SELECT eid, how FROM src WHERE skey='vnd:9001'")[0]; assert.deepEqual([s.eid, s.how], ["hnx:645553", "ma-goc"]);
  assert.equal(ev(st, "WHERE eid='hnx:645553'")[0].verify, "doi-chieu");
  // tin VNDirect báo trước, tin gốc của sở đến sau: gắn vào cùng sự kiện, giờ công bố lấy theo sở
  const pre = ev(st, "WHERE eid='vnd:9002'")[0]; assert.equal(pre.verify, "chua-xac-minh");
  hnx = [hnxRow(645560, "PRC", "Nghị quyết Hội đồng quản trị", T0 + 100e3)].concat(hnx);
  const o2 = await st.tick(T0 + 6 * 60e3);
  assert.equal(o2.new, 0); assert.equal(o2.dup, 1);
  const e = ev(st, "WHERE eid='vnd:9002'")[0]; assert.deepEqual([e.t_pub, e.verify], ["2026-12-21T03:01:00Z", "doi-chieu"]);
  assert.equal(st.stats(new URLSearchParams("from=2026-12-21T00:00:00Z&to=2026-12-22T00:00:00Z")).alerts.suspectedDuplicates, 0);
});

test("Bản sửa đổi: cùng sự kiện, tăng phiên bản, giữ tiêu đề cũ; chỉ báo lại khi là sự kiện P1", async () => {
  let hnx = [];
  const { st } = await mk({ hnx: () => hnxHtml(hnx) });
  await st.tick(T0);
  hnx = [hnxRow(700, "CAR", "Báo cáo tài chính quý 3 năm 2026", T0 + 5e3)];
  const o1 = await st.tick(T0 + 60e3); assert.equal(o1.alerts, 1, "P1 của mã đang theo dõi");
  hnx = [hnxRow(701, "CAR", "Báo cáo tài chính quý 3 năm 2026 (sửa đổi)", T0 + 65e3)].concat(hnx);
  const o2 = await st.tick(T0 + 120e3);
  assert.equal(o2.new, 0); assert.equal(o2.rev, 1);
  const e = ev(st, "WHERE eid='hnx:700'")[0]; assert.equal(e.ver, 2); assert.match(JSON.parse(e.revs)[0].title, /sửa đổi/);
  assert.equal(st.q("SELECT COUNT(*) n FROM alert WHERE eid='hnx:700'")[0].n, 2, "báo lại bản sửa đổi của tin quan trọng");
  // nguồn đổi chữ trong tiêu đề của chính tin đó: tăng phiên bản, không báo lại
  hnx = [hnxRow(701, "CAR", "Báo cáo tài chính quý 3 năm 2026 (sửa đổi lần 1)", T0 + 65e3), hnxRow(700, "CAR", "Báo cáo tài chính quý 3 năm 2026", T0 + 5e3)];
  await st.tick(T0 + 180e3);
  assert.equal(ev(st, "WHERE eid='hnx:700'")[0].ver, 3);
  assert.equal(st.q("SELECT COUNT(*) n FROM alert WHERE eid='hnx:700'")[0].n, 2);
});

test("Không bỏ sót: phân trang tới khi gặp tin đã biết; sau gián đoạn đọc lại và đánh dấu tin đến trễ do gián đoạn", async () => {
  let hose = [], pagesAsked = [];
  const { st } = await mk({ hose: (p) => { pagesAsked.push(p); return hoseJson(hose.slice((p - 1) * 50, p * 50)); } });
  hose = [hoseItem(1, "TCB: Nghị quyết HĐQT", T0 - 9e5)];
  await st.tick(T0);
  // 120 tin mới trong lúc gián đoạn 40 phút: cần 3 trang
  hose = Array.from({ length: 120 }, (_, i) => hoseItem(1000 - i, "TCB: Thông báo số " + (1000 - i), T0 + 60e3 + (120 - i) * 1000)).concat(hose);
  pagesAsked = [];
  const o = await st.tick(T0 + 40 * 60e3);
  assert.deepEqual(pagesAsked, [1, 2, 3]); assert.equal(o.new, 120);
  assert.ok(ev(st, "WHERE eid LIKE 'hose:9%'").every(e => e.gap === 1 && e.bf === 0), "tin đến trễ do gián đoạn: vẫn là tin mới, có đánh dấu");
  pagesAsked = []; await st.tick(T0 + 41 * 60e3); assert.deepEqual(pagesAsked, [1], "không tin mới: chỉ 1 trang");
});

test("Nguồn lỗi: lùi thời gian thử lại 1-2-5-15-60 phút, nguồn khác vẫn chạy; trang lạ không bị coi là không có tin", async () => {
  const { st } = await mk({ hose: () => new Response("x", { status: 503 }), hnx: () => "<html>Request Rejected</html>" });
  const o = await st.tick(T0);
  assert.match(o.err.hose, /503/); assert.match(o.err.hnx, /không đọc được/);
  const cp = st.get("cp");
  assert.equal(cp.err.hose.until - T0, 60e3);
  await st.tick(T0 + 61e3); assert.equal(st.get("cp").err.hose.until - (T0 + 61e3), 120e3);
  assert.ok(st.health().sources.vnd.last, "nguồn khác vẫn đọc");
});

test("Đối chiếu cuối ngày: tin có trên sở mà kho chưa có được nạp bổ sung, tính độ phủ và tỷ lệ bỏ sót", async () => {
  const day = Date.parse("2026-12-21T16:41:00Z");           // 23:41 giờ VN
  let hose = [hoseItem(1, "TCB: Nghị quyết HĐQT", day - 3600e3)];
  const { st } = await mk({ hose: (p, url) => /startDate=2026-12-21&endDate=2026-12-21/.test(url) && /pageSize=50/.test(url) && st.get("cp", {}).lastTick ? hoseJson(full) : hoseJson(hose) });
  const full = [hoseItem(1, "TCB: Nghị quyết HĐQT", day - 3600e3), hoseItem(2, "MWG: Thông báo giao dịch cổ phiếu của người nội bộ", day - 7200e3)];
  await st.tick(day - 10 * 60e3);
  const o = await st.tick(day);
  assert.deepEqual(o.recon.hose, { total: 2, found: 1, missed: 1 });
  const e = ev(st, "WHERE eid='hose:2'")[0]; assert.equal(e.bf, 1, "tin nạp bổ sung không vào phép đo độ trễ");
  const s = st.stats(new URLSearchParams("from=2026-12-21T00:00:00Z&to=2026-12-22T00:00:00Z"));
  assert.deepEqual([s.coverage.hose.coverage, s.coverage.hose.missRate], [0.5, 0.5]);
});

test("Đối chiếu ngày trên 100 tin: không vượt 100 tham số mỗi truy vấn của Cloudflare, vẫn tìm ra tin sót", async () => {
  const day = Date.parse("2026-12-21T16:41:00Z");           // 23:41 giờ VN
  const all = Array.from({ length: 130 }, (_, i) => hoseItem(1000 + i, `TCB: Nghị quyết HĐQT số ${i}`, day - 3600e3 - i * 60e3));
  let have = all.slice(0, 127);
  const { st } = await mk({ hose: p => hoseJson(have.slice((p - 1) * 50, p * 50)) });
  await st.tick(day - 10 * 60e3); have = all;
  // lượt đọc thường chỉ thấy 50 tin đầu; 3 tin cuối danh sách chỉ đối chiếu mới tìm ra
  const o = await st.tick(day);
  assert.equal(o.err["recon-hose"], undefined);
  assert.deepEqual(o.recon.hose, { total: 130, found: 127, missed: 3 });
  assert.equal(ev(st, "WHERE bfw='doi-chieu'").length, 3);
});

test("Nguồn trả 200 tin một trang (VNDirect): kiểm tra tin đã biết không vượt giới hạn tham số, vẫn đọc trang sau", async () => {
  const pages = [], vnd = Array.from({ length: 210 }, (_, i) => ({ newsId: "V" + i, newsTitle: `CAR: Thông báo số ${i}`, tagCodes: "CAR", newsDate: "2026-12-21", newsTime: "09:00:00", newsSource: "HNX" }));
  const { st } = await mk({ vnd: p => { pages.push(p); return vndJson(vnd.slice((p - 1) * 200, p * 200)); } });
  await st.tick(T0);
  assert.deepEqual(pages, [1, 2]);
});

test("Đối chiếu UPCoM: đọc danh sách tổ chức phát hành UPCoM, nạp tin sót, có trong độ phủ", async () => {
  const day = Date.parse("2026-12-21T16:51:00Z");           // 23:51 giờ VN
  const rows = [hnxRow(1, "PRC", "Nghị quyết HĐQT", day - 3600e3), hnxRow(2, "CAR", "Nghị quyết HĐQT", day - 7200e3)];
  let full = false;
  const { st, N } = await mk({ upcom: (p, url, body) => p > 1 ? hnxHtml([]) : hnxHtml(full && /pFromDate=21\/12\/2026&pToDate=21\/12\/2026/.test(body) ? rows : rows.slice(0, 1)) });
  for (const m of [16, 11, 6]) await st.tick(day - m * 60e3);        // HOSE chốt 23:40, HNX 23:45
  full = true;
  const o = await st.tick(day);
  assert.ok(N.calls.some(c => /NextPageTCPHUpCoM/.test(c.url)));
  assert.equal(o.recon.upcom.total, 2); assert.equal(o.recon.upcom.missed, 1);
  assert.equal(st.stats(new URLSearchParams("from=2026-12-21T00:00:00Z&to=2026-12-22T00:00:00Z")).coverage.upcom.total, 2);
});

/* Ma trận nghiệm thu đối chiếu (30/12/2026): cỡ danh sách quanh các mốc 90, 100, 200 và lỗi giữa chừng. fakeState từ chối truy vấn trên 100 tham số như Cloudflare */
const D41 = Date.parse("2026-12-21T16:41:00Z"), pageOf = (L, p, n) => L.slice((p - 1) * n, p * n);   // 23:41 giờ VN
for (const n of [0, 1, 90, 91, 100, 101, 200, 201, 500]) test(`Đối chiếu HOSE ${n} tin: khớp theo từng mã tin, tìm đúng tin sót ở đầu, giữa và cuối`, async () => {
  const all = Array.from({ length: n }, (_, i) => hoseItem(5000 + i, `TCB: Nghị quyết HĐQT số ${i}`, D41 - 1200e3 - i * 30e3));
  const lose = new Set(n > 2 ? [0, n >> 1, n - 1] : []), first = all.filter((_, i) => !lose.has(i));
  let recon = false;
  const { st } = await mk({ hose: (p, url) => hoseJson(pageOf(recon && /startDate=2026-12-21&endDate=2026-12-21/.test(url) ? all : first, p, 50)) });
  // nạp trước mọi tin trừ các tin cố ý làm sót (đường đọc thường chỉ đọc tối đa 5 trang)
  const { parseHose } = await imp("events.js"); st.ingest(parseHose(JSON.parse(hoseJson(first))) || [], D41 - 700e3, {});
  await st.tick(D41 - 600e3); recon = true;
  const o = await st.tick(D41);
  assert.equal(o.err["recon-hose"], undefined); assert.deepEqual(o.recon.hose, { total: n, found: n - lose.size, missed: lose.size });
  assert.deepEqual(st.q("SELECT eid FROM ev WHERE bfw='doi-chieu' ORDER BY eid").map(x => x.eid), [...lose].map(i => "hose:" + (5000 + i)).sort());
  assert.deepEqual(new Set(st.q("SELECT sid FROM src WHERE s='hose'").map(x => String(x.sid))), new Set(all.map(x => String(x.id))), "tập mã tin trong sổ bằng tập mã tin của sở");
});
for (const n of [0, 1, 90, 91, 100, 101, 200, 201, 500]) test(`VNDirect ${n} tin: đọc đủ trang, không trùng, không thiếu mã tin`, async () => {
  const L = Array.from({ length: n }, (_, i) => ({ newsId: "V" + i, newsTitle: `CAR: Thông báo số ${i}`, tagCodes: "CAR", newsDate: "2026-12-21", newsTime: "09:00:00", newsSource: "HNX" })), pages = [];
  const { st } = await mk({ vnd: p => { pages.push(p); return vndJson(pageOf(L, p, 200)); } });
  const o = await st.tick(T0);
  assert.equal(o.err.vnd, undefined); assert.equal(pages.length, Math.min(3, Math.floor(n / 200) + 1));
  assert.deepEqual(new Set(st.q("SELECT sid FROM src WHERE s='vnd'").map(x => x.sid)), new Set(L.map(x => x.newsId)));
});
test("Đếm mã tin đã có: chia nhóm đúng ở mọi cỡ, mã lặp lại chỉ đếm một lần, một nhóm lỗi thì báo lỗi chứ không trả số thiếu", async () => {
  const { st } = await mk({});
  for (const n of [0, 1, 90, 91, 100, 101, 200, 201, 500]) { st.q("DELETE FROM src"); const K = Array.from({ length: n }, (_, i) => "hose:" + i); for (const k of K) st.q("INSERT INTO src(skey,eid,s,sid) VALUES(?,?,?,?)", k, k, "hose", k);
    assert.equal(st.countSrc(K), n); assert.equal(st.countSrc(K.concat(K, ["hose:khong-co"])), n); }
  const q0 = st.q.bind(st); let k = 0; st.q = (sql, ...a) => { if (/COUNT\(\*\) n FROM src WHERE skey IN/.test(sql) && ++k === 2) throw new Error("kho lỗi"); return q0(sql, ...a); };
  assert.throws(() => st.countSrc(Array.from({ length: 201 }, (_, i) => "hose:" + i)), /kho lỗi/);
});
test("Đối chiếu: tin lặp lại ở hai trang chỉ tính một lần; lỗi ở trang giữa thì giữ số cũ, báo lỗi và lần sau chạy lại đủ", async () => {
  const all = Array.from({ length: 101 }, (_, i) => hoseItem(7000 + i, `TCB: Nghị quyết HĐQT số ${i}`, D41 - 1200e3 - i * 30e3));
  let mode = "cu"; const { parseHose } = await imp("events.js");
  const { st } = await mk({ hose: (p, url) => { if (mode === "cu") return hoseJson(pageOf(all.slice(0, 40), p, 50)); if (!/startDate=2026-12-21/.test(url)) return hoseJson([]);
    if (mode === "loi" && p === 2) return new Response("lỗi", { status: 502 }); return hoseJson(p === 1 ? all.slice(0, 50) : p === 2 ? all.slice(45, 95) : all.slice(90)); } });
  await st.tick(D41 - 600e3); st.ingest(parseHose(JSON.parse(hoseJson(all.slice(40, 100)))), D41 - 500e3, {});
  st.q("INSERT OR REPLACE INTO cov(day,s,total,found,missed,at) VALUES('2026-12-21','hose',40,40,0,1)");
  mode = "loi"; const a = await st.tick(D41); assert.ok(a.err["recon-hose"]); assert.equal(st.q("SELECT total FROM cov WHERE s='hose'")[0].total, 40);
  mode = "du"; const b = await st.tick(D41 + 60e3); assert.deepEqual(b.recon.hose, { total: 101, found: 100, missed: 1 });
  assert.equal(st.q("SELECT COUNT(*) n FROM src WHERE s='hose'")[0].n, 101);
});
test("Đối chiếu: tin đã có từ VNDirect gắn đúng vào tin gốc, không tạo sự kiện thứ hai; bản đính chính, thay thế không bị tính là tin sót", async () => {
  const at = D41 - 3600e3, L = [hoseItem(1, "TCB: Báo cáo tài chính quý 3/2026 hợp nhất", at), hoseItem(2, "TCB: Đính chính Báo cáo tài chính quý 3/2026 hợp nhất", at + 600e3), hoseItem(3, "TCB: Báo cáo tài chính quý 3/2026 hợp nhất (thay thế)", at + 1200e3), hoseItem(4, "MWG: Nghị quyết HĐQT về vay vốn", at)];
  let full = false;
  const { st } = await mk({ hose: p => hoseJson(p > 1 ? [] : full ? L : L.slice(0, 3)), vnd: p => vndJson(p > 1 ? [] : [{ newsId: "V4", newsTitle: "MWG: Nghị quyết HĐQT về vay vốn", tagCodes: "MWG", newsDate: "2026-12-21", newsTime: "22:41:00", newsSource: "HOSE" }]) });
  await st.tick(D41 - 600e3); assert.equal(ev(st, "WHERE code='TCB'").length, 1); assert.equal(ev(st, "WHERE code='TCB'")[0].ver, 3);
  full = true; const o = await st.tick(D41);
  assert.equal(o.recon.hose.total, 4); assert.equal(ev(st, "WHERE code='MWG'").length, 1, "MWG: một sự kiện, hai nguồn");
  assert.equal(st.q("SELECT COUNT(*) n FROM src WHERE eid=(SELECT eid FROM ev WHERE code='MWG')")[0].n, 2); assert.equal(ev(st, "WHERE code='TCB'").length, 1);
});
test("Đối chiếu: nguồn trả trang lạ thì báo lỗi, không ghi độ phủ", async () => {
  let bad = false; const { st } = await mk({ upcom: () => bad ? "<html>Request Rejected</html>" : hnxHtml([hnxRow(1, "PRC", "Nghị quyết HĐQT", D41 - 3600e3)]) });
  for (const m of [6, 1]) await st.tick(D41 + 10 * 60e3 - m * 60e3 - 60e3);
  bad = true; const o = await st.tick(D41 + 10 * 60e3); assert.ok(o.err["recon-upcom"] || o.err.upcom); assert.equal(st.q("SELECT COUNT(*) n FROM cov WHERE s='upcom'")[0].n, 0);
});

test("Gửi email xong: trang báo lại, ghi thời điểm gửi một lần; độ trễ công bố → email", async () => {
  let acks = [];
  const { st } = await mk({ hose: () => hoseJson(hs), acks: () => acks });
  let hs = [];
  await st.tick(T0);
  hs = [hoseItem(5, "TCB: Quyết định đưa cổ phiếu vào diện cảnh báo", T0 + 10e3)];
  await st.tick(T0 + 60e3);
  acks = [{ eid: "hose:5", ver: 1, sentAt: new Date(T0 + 150e3).toISOString() }];
  await st.tick(T0 + 6 * 60e3);
  await st.tick(T0 + 12 * 60e3);                                   // xác nhận lặp lại: không đổi
  const e = ev(st, "WHERE eid='hose:5'")[0]; assert.equal(e.t_sent, T0 + 150e3);
  assert.equal(st.q("SELECT sent FROM alert WHERE eid='hose:5'")[0].sent, T0 + 150e3);
  const s = st.stats(new URLSearchParams("from=2026-12-21T00:00:00Z&to=2026-12-22T00:00:00Z"));
  assert.deepEqual([s.pubToEmail.n, s.pubToEmail.med], [1, 140]);
});

test("Đối chiếu: tin bị sót được nạp bù ở lượt mỗi giờ vẫn tính là bỏ sót khi chốt ngày", async () => {
  const at = Date.parse("2026-12-21T03:50:00Z"), end = Date.parse("2026-12-21T16:41:00Z");
  const full = [hoseItem(1, "TCB: Nghị quyết HĐQT", at - 3600e3), hoseItem(2, "MWG: Báo cáo quản trị", at - 1800e3)];
  const { st } = await mk({ hose: (p, url) => /startDate=2026-12-21&endDate=2026-12-21/.test(url) ? hoseJson(full) : hoseJson(full.slice(0, 1)) });
  await st.tick(at - 5 * 60e3); await st.tick(at);
  const o = await st.tick(end);
  assert.deepEqual(o.recon.hose, { total: 2, found: 1, missed: 1 }, "trước đây lượt chốt ngày luôn báo 0 vì tin đã được nạp bù");
});
test("Hạn mức đọc SQLite: lượt chạy đều đặn không quét hết bảng tin, sự kiện (sự cố 29/12/2026)", async () => {
  const { st } = await mk({ hose: () => hoseJson([hoseItem(9, "TCB: Nghị quyết HĐQT", T0 - 60e3)]) });
  await st.tick(T0); await st.tick(T0 + 60e3);
  const seen = new Set(), ex = st.sql.exec; st.sql.exec = (q, ...a) => { if (/^\s*(SELECT|UPDATE|DELETE)/i.test(q)) seen.add(q); return ex(q, ...a); };
  await st.tick(T0 + 2 * 60e3); st.sql.exec = ex;                          // chưa tới lượt đẩy trang, chưa tới lượt đối chiếu
  const plan = q => ex("EXPLAIN QUERY PLAN " + q, ...Array((q.match(/\?/g) || []).length).fill(null)).toArray().map(r => r.detail).join("; ");
  const bad = [...seen].filter(q => /SCAN (src|ev|s|e)\b/.test(plan(q)));
  const fomc = [...seen].find(q => /fomc statement/.test(q));
  assert.ok(fomc, "phải bắt được truy vấn tìm thông cáo FOMC chạy mỗi phút, nguyên nhân của sự cố"); assert.deepEqual(bad, [], "truy vấn quét cả bảng");
  ex("DROP INDEX src_s"); assert.match(plan(fomc), /SCAN s\b/, "bỏ chỉ mục thì phép kiểm này phải phát hiện được");
  assert.ok(st.get("cp").rows && st.get("cp").rows.d === "2026-12-21", "đếm dòng đọc theo ngày UTC"); assert.equal(st.health().rowsReadToday.limit, 5e6);
});
test("Báo Chính phủ: giờ không ghi múi giờ là giờ Việt Nam; Fed vẫn theo GMT", async () => {
  const { parseRss } = await imp("events.js"), g = p => parseRss(rss([{ title: "x", link: "https://a/1", pub: p }]), "gov")[0].pub;
  assert.equal(g("12/23/2026 9:27:00 PM"), "2026-12-23T14:27:00Z"); assert.equal(g("12/7/2026 12:05:00 AM"), "2026-12-06T17:05:00Z"); assert.equal(g("12/7/2026 12:05:00 PM"), "2026-12-07T05:05:00Z");
  assert.equal(g("Wed, 23 Dec 2026 19:00:00 GMT"), "2026-12-23T19:00:00Z"); assert.equal(g("Wed, 23 Dec 2026 21:27:00 +0700"), "2026-12-23T14:27:00Z"); assert.equal(g("không rõ"), null);
});

/* ---------- lịch kinh tế ---------- */
test("Lịch kinh tế: giờ công bố theo múi giờ New York (có giờ mùa hè), FOMC, BEA", async () => {
  const C = await imp("calendar.js");
  assert.equal(C.etToUtc(2026, 12, 10, 14, 0), "2026-12-10T19:00:00Z");
  assert.equal(C.etToUtc(2026, 7, 29, 14, 0), "2026-07-29T18:00:00Z");
  assert.equal(C.etToUtc(2026, 3, 8, 8, 30), "2026-03-08T12:30:00Z", "ngày đổi giờ mùa hè");
  const f = C.parseFomcCalendar(`<div class="panel-heading"><h4><a id="42828">2026 FOMC Meetings</a></h4></div>
    <div class="row fomc-meeting"><div class="fomc-meeting__month col-xs-5"><strong>January</strong></div><div class="fomc-meeting__date col-xs-4">27-28</div></div>
    <div class="row fomc-meeting"><div class="fomc-meeting__month col-xs-5"><strong>Apr/May</strong></div><div class="fomc-meeting__date col-xs-4">30-1</div></div>
    <div class="row fomc-meeting"><div class="fomc-meeting__month col-xs-5"><strong>August</strong></div><div class="fomc-meeting__date col-xs-4">22 (notation vote)</div></div>
    <div class="row fomc-meeting"><div class="fomc-meeting__month col-xs-5"><strong>December</strong></div><div class="fomc-meeting__date col-xs-4">9-10*</div></div>`);
  assert.deepEqual(f.map(x => [x.cid, x.sched, x.sep]), [["us.fomc:2026-01-28", "2026-01-28T19:00:00Z", false], ["us.fomc:2026-05-01", "2026-05-01T18:00:00Z", false], ["us.fomc:2026-12-10", "2026-12-10T19:00:00Z", true]]);
  const b = C.parseBeaSchedule(`<th>Year 2026</th><tbody><tr class="x"><td class="scheduled-date"><div class="release-date">December 23</div>
    <small class="text-muted">8:30 AM</small></td><td></td><td class="release-title views-field">GDP (Third Estimate), Industries, Corporate Profits, 3rd Quarter 2026</td></tr>
    <tr><td class="scheduled-date"><div class="release-date">December 23</div><small class="text-muted">10:00 AM</small></td><td></td><td class="release-title">Personal Income and Outlays, November 2026        </td></tr>
    <tr><td class="scheduled-date"><div class="release-date">January 9</div><small class="text-muted">8:30 AM</small></td><td></td><td class="release-title">U.S. International Trade in Goods and Services, November 2026</td></tr></tbody>`);
  assert.deepEqual(b.map(x => [x.ind, x.period, x.sched]), [["us.gdp", "2026-Q3", "2026-12-23T13:30:00Z"], ["us.pce", "2026-11", "2026-12-23T15:00:00Z"], ["us.pce.core", "2026-11", "2026-12-23T15:00:00Z"]]);
  assert.deepEqual(C.parseFomcStatement("<p>the Committee decided to raise the target range for the federal funds rate to 4 to 4-1/4 percent.</p>"), { lo: 4, hi: 4.25 });
});

test("Expectation Gap: không tự tạo kỳ vọng; chỉ nhận kỳ vọng có nguồn trước giờ công bố; Surprise chỉ khi có kỳ vọng hợp lệ; lưu số điều chỉnh", async () => {
  const C = await imp("calendar.js");
  const e = { cid: "us.cpi.mom:2026-11", ind: "us.cpi.mom", period: "2026-11", sched: "2026-12-10T13:30:00Z", cons: [], vers: [] };
  C.putActual(e, 0.3, "2026-12-10T13:35:00Z");
  assert.deepEqual([e.actual, e.surprise], [0.3, null]); assert.match(e.surpriseNote, /chưa có nguồn kỳ vọng/);
  const e2 = { cid: "x", sched: "2026-12-10T13:30:00Z", cons: [], vers: [] }, before = Date.parse("2026-12-09T00:00:00Z");
  assert.match(C.addCons(e2, { v: 0.2, src: "CTCK X", url: "https://x" }, before), /CTCK chưa xác minh/);
  assert.match(C.addCons(e2, { v: 0.2, src: "Khảo sát" }, before), /thiếu/);
  assert.equal(C.addCons(e2, { v: 0.2, src: "Khảo sát chuyên gia công khai", url: "https://example.org/khao-sat" }, before), null);
  assert.match(C.addCons(e2, { v: 0.25, src: "Khảo sát", url: "https://example.org" }, Date.parse("2026-12-10T13:31:00Z")), /đã qua giờ công bố/);
  C.putActual(e2, 0.3, "2026-12-10T13:35:00Z");
  assert.equal(e2.surprise, 0.1);
  assert.equal(C.putActual(e2, 0.3, "2026-12-11T00:00:00Z"), false, "số không đổi: không tạo phiên bản");
  C.putActual(e2, 0.2, "2027-01-14T13:35:00Z");
  assert.deepEqual([e2.actual, e2.revised, e2.vers.length], [0.3, 0.2, 2], "số điều chỉnh lưu riêng, giữ số công bố lần đầu");
  const V = C.blsValues(C.blsSeries({ Results: { series: [{ seriesID: "CUSR0000SA0", data: [{ year: "2026", period: "M11", value: "337.196" }, { year: "2026", period: "M10", value: "337.476" }] },
    { seriesID: "CES0000000001", data: [{ year: "2026", period: "M11", value: "160200" }, { year: "2026", period: "M10", value: "160050" }] }] } }));
  assert.deepEqual([V["us.cpi.mom"]["2026-11"], V["us.nfp"]["2026-11"]], [-0.1, 150]);
});

test("Hẹn giờ GitHub giữ đúng lịch cũ khi chuyển sang 1 cron mỗi phút", async () => {
  const { jobsAt } = await imp("worker.js");
  const j = s => jobsAt(new Date(s)).map(x => x.wf + (x.inputs ? ":" + x.inputs.mode : "")).join(",");
  assert.equal(j("2026-12-21T03:15:00Z"), "alerts.yml");
  assert.equal(j("2026-12-21T03:16:00Z"), "", "phút lẻ: không gọi");
  assert.equal(j("2026-12-21T08:30:00Z"), "alerts.yml,pages.yml:full");
  assert.equal(j("2026-12-21T09:30:00Z"), "alerts.yml,pages.yml:retry");
  assert.equal(j("2026-12-21T10:15:00Z"), "");
  assert.equal(j("2026-12-21T13:00:00Z"), "alerts.yml");
  assert.equal(j("2026-12-21T17:00:00Z"), "");
  assert.equal(j("2026-12-19T02:00:00Z"), "alerts.yml"); assert.equal(j("2026-12-19T02:15:00Z"), "");
});

test("Đối chiếu mỗi giờ (phút 50): chỉ tính tin đăng trước đó 10 phút trở lên, không chốt ngày", async () => {
  const at = Date.parse("2026-12-21T03:50:00Z");             // 10:50 giờ VN
  const live = [hoseItem(1, "TCB: Nghị quyết HĐQT", at - 3600e3)];
  const full = [hoseItem(3, "MWG: Thông báo mới đăng", at - 2 * 60e3), hoseItem(2, "MWG: Báo cáo quản trị", at - 1800e3)].concat(live);
  const { st } = await mk({ hose: (p, url) => /startDate=2026-12-21&endDate=2026-12-21/.test(url) ? hoseJson(full) : hoseJson(live) });
  await st.tick(at - 5 * 60e3);
  const o = await st.tick(at);
  assert.deepEqual(o.recon.hose, { total: 2, found: 1, missed: 1 }, "tin đăng 2 phút trước chưa tính");
  assert.equal(st.get("cp").recon && st.get("cp").recon.hose, undefined, "chưa chốt ngày: 23:40 vẫn đối chiếu đủ");
});

/* ---------- giám sát 2C: đo theo nguồn × mức, thời điểm lên trang, bảng ngày, tài nguyên ---------- */
test("Đo theo nguồn × mức: công bố → tiếp nhận → lên trang → cảnh báo → email; bỏ sót theo nguồn và mức từ đối chiếu", async () => {
  let hs = [], acks = [];
  const { st } = await mk({ hose: (p, url) => /startDate=2026-12-21&endDate=2026-12-21/.test(url) ? hoseJson(full) : hoseJson(hs), acks: () => acks });
  let full = [];
  await st.tick(T0);
  hs = [hoseItem(11, "TCB: Báo cáo tài chính quý 4/2026", T0 + 20e3)];
  await st.tick(T0 + 60e3);
  const e = ev(st, "WHERE eid='hose:11'")[0];
  assert.ok(e.t_push >= e.t_ingest, "có thời điểm lên trang");
  acks = [{ eid: "hose:11", ver: 1, sentAt: new Date(T0 + 130e3).toISOString() }];
  await st.tick(T0 + 7 * 60e3);
  // đối chiếu lúc 10:50: một tin P1 của HOSE bị sót
  const at = Date.parse("2026-12-21T03:50:00Z");
  full = [hoseItem(12, "MWG: Nghị quyết HĐQT thông qua phương án chào bán cổ phiếu riêng lẻ", T0 + 90e3), ...hs];
  await st.tick(at);
  assert.equal(ev(st, "WHERE eid='hose:12'")[0].bfw, "doi-chieu");
  const s = st.stats(new URLSearchParams("from=2026-12-21T00:00:00Z&to=2026-12-22T00:00:00Z"));
  const L = s.latency["sp:hose|P1"];
  assert.equal(L.n, 1, "tin nạp nhờ đối chiếu không vào phép đo");
  assert.ok(L.pubToSite.med >= 40 && L.pubToSite.med < 50);
  assert.ok(Math.abs(L.pubToEmail.med - 110) < 1);
  assert.deepEqual(s.missBySourcePrio["hose|P1"], { live: 1, missed: 1, missRate: 0.5 });
  assert.ok(s.alerts.by["sp:hose|P1"].alerts === 1);
});

test("Bảng theo ngày: chốt ngày hôm trước lúc 00:05 giờ VN, có số đo và tài nguyên đã dùng (số lần chạy, dòng SQLite, lượt gọi ra ngoài)", async () => {
  const { st } = await mk({ hose: () => hoseJson([hoseItem(1, "TCB: Nghị quyết HĐQT", T0 - 3600e3)]) });
  await st.tick(T0);
  await st.tick(T0 + 60e3);
  assert.equal(st.q("SELECT COUNT(*) n FROM daily")[0].n, 0);
  const t = st.q("SELECT sub FROM tick ORDER BY at DESC LIMIT 1")[0]; assert.ok(t.sub >= 2, "đếm lượt gọi ra ngoài");
  await st.tick(Date.parse("2026-12-21T17:04:00Z"));     // 00:04 ngày 22 giờ VN: chưa chốt
  assert.equal(st.q("SELECT COUNT(*) n FROM daily")[0].n, 0);
  await st.tick(Date.parse("2026-12-21T17:05:00Z"));     // 00:05: chốt ngày 21
  const d = st.q("SELECT day, data FROM daily")[0]; assert.equal(d.day, "2026-12-21");
  const j = JSON.parse(d.data); assert.equal(j.resources.ticks, 2); assert.ok(j.resources.subrequests >= 4); assert.equal(j.events, 1);
  await st.tick(Date.parse("2026-12-21T17:06:00Z")); assert.equal(st.q("SELECT COUNT(*) n FROM daily")[0].n, 1, "không chốt lại");
});

test("Lịch: số công bố lần đầu, số điều chỉnh, số hệ thống lần đầu tiếp nhận được lưu riêng", async () => {
  const C = await imp("calendar.js");
  const late = { cid: "us.cpi.mom:2026-10", sched: "2026-11-13T13:30:00Z", cons: [], vers: [] };
  C.putActual(late, 0.2, "2026-12-21T04:00:00Z");
  assert.deepEqual([late.actual, late.first.v, late.vers[0].kind], [undefined, 0.2, "lan-dau-tiep-nhan"]);
  assert.match(late.actualNote, /bắt đầu theo dõi sau/);
  C.putActual(late, 0.3, "2026-12-22T00:00:00Z"); assert.deepEqual([late.actual, late.revised, late.vers[1].kind], [undefined, 0.3, "dieu-chinh"]);
  const on = { cid: "x", sched: "2026-12-10T13:30:00Z", cons: [], vers: [] };
  C.putActual(on, 0.3, "2026-12-10T13:35:00Z");
  assert.deepEqual([on.actual, on.actualAt, on.first.at, on.vers[0].kind], [0.3, "2026-12-10T13:30:00Z", "2026-12-10T13:35:00Z", "cong-bo-lan-dau"]);
  const nos = { cid: "y", cons: [], vers: [] };
  C.putActual(nos, 150, "2026-12-05T13:35:00Z", { release: false }); assert.equal(nos.actual, undefined, "không lịch, không chắc là kỳ mới: không coi là số công bố lần đầu");
});

test("Quyết định FOMC ngoài lịch họp: tạo mục lịch riêng có đánh dấu, số thực tế từ thông cáo, báo P1 gửi ngay", async () => {
  const pub = new Date(T0 - 30e3).toUTCString();
  const { st, N } = await mk({ fed: () => rss(fed), stmt: "<p>the Committee decided to lower the target range for the federal funds rate to 3-1/4 to 3-1/2 percent.</p>" });
  let fed = [];
  await st.tick(T0 - 5 * 60e3);
  fed = [{ title: "Federal Reserve issues FOMC statement", link: "https://www.federalreserve.gov/newsevents/pressreleases/monetary20261221a.htm", pub }];
  const o = await st.tick(T0);
  assert.equal(o.alerts, 1);
  const c = JSON.parse(st.q("SELECT data FROM cal WHERE cid='us.fomc:2026-12-20'")[0].data);
  assert.deepEqual([c.unscheduled, c.actual, c.range.lo, c.vers[0].kind], [true, 3.5, 3.25, "cong-bo-lan-dau"]);
  assert.ok(N.calls.some(x => /api\.github\.com/.test(x.url)), "chính sách P1: gọi gửi ngay");
  await st.tick(T0 + 2 * 60e3);
  assert.equal(N.calls.filter(x => /monetary20261221a/.test(x.url)).length, 1, "mỗi thông cáo chỉ đọc một lần");
});

test("BEA API (khi có khóa): đọc GDP, PCE sau giờ công bố; không có khóa thì không gọi", async () => {
  const C = await imp("calendar.js");
  const J = { BEAAPI: { Results: { Data: [
    { LineNumber: "1", LineDescription: "Personal consumption expenditures (PCE)", TimePeriod: "2026M11", DataValue: "0.2" },
    { LineNumber: "25", LineDescription: "PCE excluding food and energy", TimePeriod: "2026M11", DataValue: "0.3" },
    { LineNumber: "1", LineDescription: "Personal consumption expenditures (PCE)", TimePeriod: "2026M10", DataValue: "0.1" }] } } };
  assert.deepEqual(C.parseBeaNipa(J, C.IND["us.pce"].bea.line), { "2026-11": 0.2, "2026-10": 0.1 });
  assert.deepEqual(C.parseBeaNipa(J, C.IND["us.pce.core"].bea.line), { "2026-11": 0.3 });
  assert.throws(() => C.parseBeaNipa({ BEAAPI: { Results: { Error: { APIErrorDescription: "Invalid API UserId" } } } }, /x/), /Invalid API UserId/);
  assert.throws(() => C.parseBeaNipa({ khac: 1 }, /x/), /khác dự kiến/);
  const sched = Date.parse("2026-12-23T13:30:00Z");
  const page = `<th>Year 2026</th><tbody><tr><td><div class="release-date">December 23</div><small class="text-muted">8:30 AM</small></td><td></td><td class="release-title">Personal Income and Outlays, November 2026</td></tr></tbody>`;
  for (const key of [null, "khoa-bea"]) {
    const { st, N } = await mk({ beaPage: page, beaApi: () => JSON.stringify(J) }, key ? { BEA_KEY: key } : {});
    await st.tick(sched - 3600e3);
    await st.tick(sched + 5 * 60e3);
    const calls = N.calls.filter(x => /apps\.bea\.gov\/api/.test(x.url));
    const row = JSON.parse(st.q("SELECT data FROM cal WHERE cid LIKE 'us.pce:2026-11:%'")[0].data), core = JSON.parse(st.q("SELECT data FROM cal WHERE cid LIKE 'us.pce.core:2026-11:%'")[0].data);
    if (!key) { assert.equal(calls.length, 0); assert.equal(row.actual, undefined); }
    else { assert.equal(calls.length, 1); assert.deepEqual([row.actual, core.actual, row.actualAt], [0.2, 0.3, "2026-12-23T13:30:00Z"]); }
  }
});

/* ---------- đợt chuyển sàn HNX → HOSE (exchange-transfer.json) ---------- */
test("Chuyển sàn: thông báo thủ tục của mã trong danh sách không thành P1; rủi ro thật vẫn P1", async () => {
  const { classify } = await imp("events.js");
  const c = (code, title, s = "hnxs") => { const k = classify({ s, code, title, pub: "2026-12-23T03:00:00Z" }); return [k.type, k.prio, k.dir]; };
  assert.deepEqual(c("SHS", "Quyết định hủy niêm yết cổ phiếu do chuyển niêm yết sang HOSE"), ["chuyen-san", "P3", "trung-tinh"]);
  assert.deepEqual(c("SHS", "Thông báo tạm ngừng giao dịch cổ phiếu"), ["chuyen-san", "P2", "chua-ro"]);
  assert.deepEqual(c("SHS", "Quyết định đình chỉ giao dịch cổ phiếu"), ["phap-ly", "P1", "tieu-cuc"]);
  assert.deepEqual(c("SHS", "Quyết định đưa cổ phiếu vào diện kiểm soát"), ["phap-ly", "P1", "tieu-cuc"]);
  assert.deepEqual(c("MWG", "Quyết định hủy niêm yết cổ phiếu", "hose"), ["phap-ly", "P1", "tieu-cuc"]);
  assert.deepEqual(c("SHS", "Báo cáo tài chính quý 4 năm 2026"), ["bctc", "P1", "chua-ro"]);
});

test("Chuyển sàn: đo riêng nhóm mã chuyển, tách trước và sau; sau khi chuyển ưu tiên giờ công bố của HOSE, VNDirect vẫn là nguồn đối chiếu", async () => {
  const T1 = Date.parse("2026-12-23T03:00:00Z"), T2 = Date.parse("2026-12-28T03:00:00Z"); let h = [], n = [], v = [];
  const S = { hose: () => hoseJson(h), hnx: () => hnxHtml(n), vnd: () => vndJson(v) };
  const vd = (id, code, title, ms, src) => { const d = new Date(ms + 7 * 3600e3).toISOString(); return { newsId: id, tagCodes: code, newsTitle: code + ": " + title, newsDate: d.slice(0, 10), newsTime: d.slice(11, 19), newsSource: src, newsUrl: "" }; };
  const { st } = await mk(S);
  await st.tick(T1 - 60 * 60e3);
  n = [hnxRow(700, "SHS", "Báo cáo tài chính quý 4 năm 2026", T1 - 60e3), hnxRow(701, "PVS", "Quyết định hủy niêm yết cổ phiếu để chuyển sang HOSE", T1 - 60e3)];
  for (let i = 0; i <= 10; i++) await st.tick(T1 + i * 60e3);
  await st.tick(T2 - 60 * 60e3); n = [];
  v = [vd("v1", "SHS", "Nghị quyết HĐQT thông qua điều chỉnh kế hoạch kinh doanh năm 2027", T2 - 120e3, "HOSE")];
  for (let i = 0; i <= 10; i++) await st.tick(T2 + i * 60e3);
  h = [hoseItem(900, "SHS: Thông báo trúng thầu gói thầu số 5", T2 + 11 * 60e3)];
  for (let i = 11; i <= 14; i++) await st.tick(T2 + i * 60e3);
  const t = st.stats(new URLSearchParams("from=2026-12-22T00:00:00Z&to=2026-12-29T00:00:00Z")).transfer;
  assert.equal(t.groups.truoc.bySource.hnx, 2); assert.equal(t.groups.truoc.notices, 1); assert.equal(t.groups.truoc.offHome, 0);
  assert.equal(t.groups.sau.bySource.hose, 1); assert.equal(t.groups.sau.onlyVnd, 1); assert.equal(t.groups.sau.offHome, 0);
  assert.ok(t.latency["mv:truoc"].pubToIngest.n >= 1 && t.latency["mvs:sau|hose"].pubToIngest.n === 1);
  assert.equal(ev(st, "WHERE code='PVS' AND t_alert IS NOT NULL").length, 0, "thông báo chuyển sàn không gửi email");
  const g = st.stats(new URLSearchParams()).eventGroups[0];
  assert.deepEqual([g.gid, g.n, g.codes], ["hnx-hose-2026", 299, undefined]); assert.deepEqual([g.events.truoc.thuTuc, g.events.truoc.tinRieng, g.events["phien-dau"].tinRieng], [1, 1, 2]);
  assert.deepEqual(st.view(ev(st, "WHERE code='PVS'")[0]).group, { gid: "hnx-hose-2026", phase: "truoc" });
  st.q("DELETE FROM evg"); st.q("DELETE FROM evm"); st.grpOk = false; st.groups(T2);   // sổ đã có tin từ trước khi có bảng nhóm: gắn lại một lần
  assert.deepEqual(st.groupStats()[0].events, g.events);
  st.q("INSERT INTO src(skey,eid,s,sid,code,title,pub,prec,seen,how,bf) VALUES('hnx:950','hose:900','hnx','950','SHS','x','2026-12-28T02:00:00Z','min',?,'thu',0)", T2);
  st.refreshPub("hose:900"); assert.equal(ev(st, "WHERE eid='hose:900'")[0].t_pub, "2026-12-28T03:11:00Z", "giờ công bố theo HOSE");
});

test("Bản đính chính: nhận ra chữ có dấu ở đầu và cuối từ; không gắn nhầm sang kỳ khác hay phạm vi khác", async () => {
  const M = await imp("events.js"), P = Date.parse("2026-12-24T03:00:00Z");
  // tiêu đề thật của tuần 21–28/12/2026, trước khi sửa không cái nào được nhận ra
  for (const t of ["DCF: Công văn đính chính Báo cáo tài chính riêng năm 2024", "PRC: Đính chính thông tin đã công bố Báo cáo kết quả đợt chào bán cổ phiếu ra công chúng số 30", "STB: Nghị quyết HĐQT về việc thay thế Nghị quyết số 0205.2026.NQ.BOD", "AAA: Điều chỉnh lại thời gian"]) assert.equal(M.REV_RE.test(t), true, t);
  for (const t of ["AAA: Nghị quyết Hội đồng quản trị", "AAA: Báo cáo tài chính quý 3 năm 2026", "AAA: Quyết định điều chỉnh lãi suất"]) assert.equal(M.REV_RE.test(t), false, t);
  const c = (eid, title) => ({ eid, code: "DCF", title, pub: P }), L = [c("a", "Báo cáo tài chính riêng năm 2024"), c("b", "Báo cáo tài chính Hợp nhất năm 2025"), c("c", "Báo cáo tài chính riêng năm 2025"), c("d", "Báo cáo tài chính riêng Quý 3 năm 2026")];
  const rev = t => (M.matchRevision({ code: "DCF", title: t }, L) || {}).eid || null;
  assert.equal(rev("Đính chính Báo cáo tài chính riêng năm 2025"), "c"); assert.equal(rev("Đính chính Báo cáo tài chính Hợp nhất năm 2025"), "b"); assert.equal(rev("Đính chính Báo cáo tài chính riêng Quý III/2026"), "d");
  assert.equal(rev("Đính chính Báo cáo tài chính Hợp nhất năm 2024"), null, "chưa có bản gốc hợp nhất 2024: là sự kiện mới, không gắn nhầm");
});
