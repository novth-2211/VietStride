/* VietStride – Event Registry (Giai đoạn 2C): Durable Object dùng SQLite của Cloudflare (gói miễn phí).
   Worker gọi /tick mỗi phút (Cron Trigger), không phụ thuộc việc người dùng mở trang, chạy cả ngoài giờ giao dịch.
   Mỗi lần: đọc các nguồn đến hạn (thu thập tăng dần, dừng phân trang khi gặp tin đã biết), ghi tin mới, gộp tin trùng giữa các nguồn,
   phát hiện bản sửa đổi, phân loại, tạo cảnh báo, gọi GitHub gửi email khi có tin P1 hoặc tin của mã đang theo dõi.
   Chống bỏ sót: chồng lấn ngày, phân trang tới khi gặp tin đã biết; sau thời gian gián đoạn thì đọc lại từ ngày của lần chạy cuối;
   đối chiếu cuối ngày với toàn bộ danh sách của từng sở (tin thiếu được nạp, đánh dấu bổ sung, tính vào tỷ lệ bỏ sót).
   Không ghi đè lịch sử: bản ghi nguồn chỉ thêm; sự kiện đổi tiêu đề thì tăng phiên bản và giữ tiêu đề cũ trong revs. */
import { parseHose, parseHnx, parseVnd, parseRss, classify, matchEvent, matchRevision, tokens, latencyStats, vnDay, VN, ORIGIN, SRC_NAME, DIR_TEXT, REV_RE, cohort, homeExch, GROUPS, groupOf } from "./events.js";
import { parseFomcCalendar, parseBeaSchedule, parseBlsIcs, blsSeries, blsValues, parseFomcStatement, putActual, addCons, parseBeaNipa, IND } from "./calendar.js";

export const SITE = "https://vietstride.pages.dev";
const UA = "Mozilla/5.0 (compatible; VietStride-EventCollector/1.0; +https://vietstride.pages.dev)";
const MIN = 60e3;
const isoS = ms => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");
const ddmmyyyy = ms => { const d = new Date(ms + VN); return String(d.getUTCDate()).padStart(2, "0") + "/" + String(d.getUTCMonth() + 1).padStart(2, "0") + "/" + d.getUTCFullYear(); };
const b = v => v === undefined ? null : typeof v === "boolean" ? (v ? 1 : 0) : v;

/* nguồn tin doanh nghiệp, chính sách: chu kỳ đọc (ban ngày 06:00–23:00 giờ VN / ban đêm, cuối tuần) */
export const SOURCES = {
  hose: { day: 1, night: 5, url: (now, from) => `https://api.hsx.vn/n/api/v1/1/news/securitiesType/1?pageIndex=%P&pageSize=50&startDate=${vnDay(from)}&endDate=${vnDay(now)}`, parse: (t) => parseHose(JSON.parse(t)), pages: 5 },
  hnx: { day: 1, night: 5, post: "/ModuleArticles/ArticlesCPEtfs/NextPageTinCPNY_CBTCPH", parse: t => parseHnx(t, "hnx"), pages: 5 },
  hnxs: { day: 5, night: 15, post: "/ModuleArticles/ArticlesCPEtfs/NextPageTinCPNY", parse: t => parseHnx(t, "hnxs"), pages: 2 },
  upcom: { day: 5, night: 15, post: "/ModuleArticles/ArticlesCPEtfs/NextPageTCPHUpCoM", parse: t => parseHnx(t, "upcom"), pages: 2 },
  // VNDirect: nguồn bổ sung, giữ mã tin và giờ đăng gốc của HNX, HOSE. Đọc mỗi phút ban ngày vì máy chủ HNX thiếu chứng chỉ trung gian
  // (Cloudflare báo lỗi 526, không đọc trực tiếp được); khi HNX đọc được trở lại, tin VNDirect tự gắn vào tin gốc theo mã tin.
  vnd: { day: 1, night: 5, url: (now, from) => `https://api-finfo.vndirect.com.vn/v4/news?q=newsGroup:disclosure,rights_disclosure~newsDate:gte:${vnDay(from)}&size=200&page=%P&sort=newsDate:desc~newsTime:desc`, parse: t => parseVnd(JSON.parse(t)), pages: 3 },
  // Fed 2 phút: bắt cả quyết định ngoài lịch họp (thông cáo FOMC bất thường, lãi suất chiết khấu)
  fed: { day: 2, night: 2, url: () => "https://www.federalreserve.gov/feeds/press_all.xml", parse: t => parseRss(t, "fed"), pages: 1 },
  gov: { day: 10, night: 30, url: () => "https://baochinhphu.vn/chinh-sach-moi.rss", parse: t => parseRss(t, "gov"), pages: 1 },
};
const hnxBody = (page, from, to) => `pNumPage=${page}&pAction=${from ? 1 : 0}&pNhomTin=&pTieuDeTin=&pMaChungKhoan=&pFromDate=${from || ""}&pToDate=${to || ""}&pOrderBy=&pNumRecord=50`;

export class EventStore {
  constructor(state, env) {
    this.state = state; this.env = env; this.sql = state.storage.sql;
    for (const q of [
      "CREATE TABLE IF NOT EXISTS ev(eid TEXT PRIMARY KEY, code TEXT, title TEXT, type TEXT, prio TEXT, dir TEXT, rule TEXT, sectors TEXT, verify TEXT, t_event TEXT, t_pub TEXT, prec TEXT, t_ingest INTEGER, t_class INTEGER, t_signal INTEGER, t_alert INTEGER, t_sent INTEGER, ver INTEGER, bf INTEGER, gap INTEGER, s0 TEXT, revs TEXT, day TEXT, upd INTEGER)",
      "CREATE INDEX IF NOT EXISTS ev_upd ON ev(upd)",
      "CREATE INDEX IF NOT EXISTS ev_code ON ev(code, t_ingest)",
      "CREATE INDEX IF NOT EXISTS ev_day ON ev(day)",
      "CREATE TABLE IF NOT EXISTS src(skey TEXT PRIMARY KEY, eid TEXT, s TEXT, sid TEXT, code TEXT, title TEXT, url TEXT, pub TEXT, prec TEXT, seen INTEGER, ref TEXT, how TEXT, bf INTEGER)",
      "CREATE INDEX IF NOT EXISTS src_eid ON src(eid)",
      "CREATE INDEX IF NOT EXISTS src_ref ON src(ref)",
      // tìm thông cáo FOMC chạy mỗi phút: không có chỉ mục này thì đọc hết bảng src (28/12/2026: vượt 5 triệu dòng đọc/ngày, Cloudflare ngừng kho 05:06–07:44 ngày 29/12)
      "CREATE INDEX IF NOT EXISTS src_s ON src(s, seen)",
      "CREATE TABLE IF NOT EXISTS alert(eid TEXT, ver INTEGER, at INTEGER, why TEXT, sent INTEGER, disp INTEGER, PRIMARY KEY(eid, ver))",
      "CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY, v TEXT)",
      "CREATE TABLE IF NOT EXISTS cov(day TEXT, s TEXT, total INTEGER, found INTEGER, missed INTEGER, at INTEGER, PRIMARY KEY(day, s))",
      "CREATE TABLE IF NOT EXISTS cal(cid TEXT PRIMARY KEY, data TEXT)",
      "CREATE TABLE IF NOT EXISTS tick(at INTEGER PRIMARY KEY, ms INTEGER, n INTEGER, err TEXT)",
      "CREATE TABLE IF NOT EXISTS daily(day TEXT PRIMARY KEY, data TEXT, at INTEGER)",
      "CREATE TABLE IF NOT EXISTS evg(gid TEXT PRIMARY KEY, data TEXT, upd INTEGER)",                              // nhóm sự kiện (đợt chuyển sàn)
      "CREATE TABLE IF NOT EXISTS evm(gid TEXT, eid TEXT, phase TEXT, PRIMARY KEY(gid, eid))",                    // tin của mã thuộc nhóm, theo giai đoạn
    ]) this.q(q);
    // cột thêm sau 2C: thời điểm lên trang (t_push), lý do nạp bổ sung (bfw); số dòng đọc/ghi và số lượt gọi ra ngoài của mỗi lần chạy
    for (const [t, c] of [["ev", "t_push INTEGER"], ["ev", "bfw TEXT"], ["tick", "rr INTEGER"], ["tick", "rw INTEGER"], ["tick", "sub INTEGER"]])
      try { this.q(`ALTER TABLE ${t} ADD COLUMN ${c}`); } catch (e) { /* đã có */ }
  }
  clock() { return this.clockFn ? this.clockFn() : Date.now(); }   // giờ thật trong lần chạy (kiểm thử: giờ giả lập + thời gian đã trôi)
  // tự đo tài nguyên thật: số dòng SQLite đọc/ghi (theo con trỏ của Cloudflare) và số lượt gọi ra ngoài trong mỗi lần chạy
  q(sql, ...a) { const c = this.sql.exec(sql, ...a.map(b)), r = c.toArray(); if (this.meter) { this.meter.rr += c.rowsRead || 0; this.meter.rw += c.rowsWritten || 0; } return r; }
  // đếm các mã tin đã có trong sổ, chia nhóm 90: Cloudflare chỉ cho 100 tham số mỗi truy vấn (29/12/2026: ngày 101 tin HOSE làm hỏng đối chiếu từ 18:50)
  countSrc(keys) { const K = [...new Set(keys)]; let n = 0; for (let i = 0; i < K.length; i += 90) { const g = K.slice(i, i + 90); n += this.q(`SELECT COUNT(*) n FROM src WHERE skey IN (${g.map(() => "?").join(",")})`, ...g)[0].n; } return n; }
  // gọi ra ngoài có hạn chờ; bộ hẹn giờ được hủy ngay khi có phản hồi. (AbortSignal.timeout để lại bộ hẹn giờ treo tới hết hạn,
  // giữ Durable Object hoạt động thêm khoảng 20 giây sau mỗi lần chạy: Cloudflare đo thời gian thực trung vị 20 giây mỗi lần gọi.)
  f(url, init) {
    if (this.meter) this.meter.sub++;
    const ms = (init && init.timeout) || 15000, ac = new AbortController(), t = setTimeout(() => ac.abort(new Error("hết thời gian chờ " + ms / 1000 + " giây")), ms);
    return fetch(url, Object.assign({}, init, { signal: ac.signal })).finally(() => clearTimeout(t));
  }
  get(k, d) { const r = this.q("SELECT v FROM kv WHERE k=?", k); return r.length ? JSON.parse(r[0].v) : d; }
  put(k, v) { this.q("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v", k, JSON.stringify(v)); }

  async fetch(req) {
    const u = new URL(req.url), p = u.pathname;
    try {
      if (p === "/tick") return J(await this.tick(+u.searchParams.get("now") || Date.now()));
      if (p === "/push") return J(await this.push(Date.now(), this.get("cp", {}), true));
      // đường công khai: giữ kết quả 60 giây trong bộ nhớ để lượt gọi dồn dập không tốn lượt đọc SQLite (hạn mức miễn phí 5 triệu dòng/ngày)
      const memo = (k, f) => { this.mc = this.mc || {}; const c = this.mc[k]; if (c && Date.now() - c.at < 60e3) return c.v; const v = f(); this.mc[k] = { at: Date.now(), v }; return v; };
      if (p === "/health") return J(memo("health", () => this.health()));
      if (p === "/events") return J(this.events(u.searchParams));
      if (p === "/alerts/pending") return J(this.pending());
      if (p === "/alerts/ack" && req.method === "POST") return J(this.ack(await req.json()));
      if (p === "/stats") { const k = u.search; if (!this.sc || this.sc.k !== k || Date.now() - this.sc.at > 60e3) this.sc = { k, at: Date.now(), v: this.stats(u.searchParams) }; return J(this.sc.v); }
      if (p === "/daily") return J(memo("daily", () => ({ days: this.q("SELECT day, data FROM daily ORDER BY day DESC LIMIT 60").map(r => Object.assign({ day: r.day }, JSON.parse(r.data))) })));
      if (p === "/cal") return J(memo("cal", () => ({ ind: IND, items: this.q("SELECT data FROM cal").map(r => JSON.parse(r.data)).sort((a, b) => String(a.sched || a.actualAt || "").localeCompare(String(b.sched || b.actualAt || ""))) })));
      if (p === "/cal/cons" && req.method === "POST") return J(this.cons(await req.json(), Date.now()));
      return J({ error: "không có đường dẫn này" }, 404);
    } catch (e) { return J({ error: String(e && e.message || e) }, 500); }
  }

  /* ---------- một lần chạy ---------- */
  async tick(now) {
    try { return await this.tick0(now); }
    catch (e) {                                                            // lỗi làm hỏng cả lần chạy: ghi lại để xem qua /health
      const cp = this.get("cp", {}); cp.lastErr = { at: isoS(now), msg: String((e && e.stack) || e).slice(0, 600) }; this.put("cp", cp);
      this.q("INSERT OR REPLACE INTO tick(at,ms,n,err) VALUES(?,?,?,?)", now, 0, 0, JSON.stringify({ fatal: cp.lastErr.msg.slice(0, 200) }));
      throw e;
    }
  }
  async tick0(now) {
    const t0 = Date.now(); this.clockFn = () => now + (Date.now() - t0); this.meter = { rr: 0, rw: 0, sub: 0 };
    if (!this.get("fix-hose-tz")) {                                        // sửa một lần: giờ HOSE đã lưu trước khi biết lệch 7 giờ
      this.q("UPDATE src SET pub=strftime('%Y-%m-%dT%H:%M:%SZ', pub, '-7 hours') WHERE s='hose' AND pub IS NOT NULL");
      this.q("UPDATE ev SET t_pub=(SELECT pub FROM src WHERE src.eid=ev.eid AND s='hose' ORDER BY seen LIMIT 1) WHERE EXISTS(SELECT 1 FROM src WHERE src.eid=ev.eid AND s='hose')");
      this.put("fix-hose-tz", now);
    }
    try { this.groups(now); } catch (e) { console.log("nhóm sự kiện: " + e.message); }
    const cp = this.get("cp", { started: now, last: {}, err: {}, lastTick: null, n: 0 });
    const first = !cp.lastTick, hourVN = new Date(now + VN).getUTCHours(), dow = new Date(now + VN).getUTCDay();
    const dayMode = hourVN >= 6 && hourVN < 23 && dow >= 1 && dow <= 5;
    const out = { at: isoS(now), new: 0, dup: 0, rev: 0, alerts: 0, src: {}, err: {} };
    let budget = 40;   // số yêu cầu ra ngoài tối đa mỗi lần (gói miễn phí: 50)
    await this.refreshUni(now, out).catch(e => { out.err.uni = String(e.message || e); });
    const due = Object.entries(SOURCES).filter(([s, S]) => {
      const e = cp.err[s]; if (e && e.until > now) return false;
      const iv = (dayMode ? S.day : S.night) * MIN, last = cp.last[s] || 0;
      return now - last >= iv - 5e3;
    });
    const res = await Promise.all(due.map(async ([s, S]) => {
      const from = Math.max(cp.last[s] ? cp.last[s] - 24 * 3600e3 : now - 24 * 3600e3, now - 7 * 86400e3);   // chồng lấn 1 ngày; gián đoạn dài thì đọc lại tới 7 ngày
      const got = []; let err = null, pages = 0;
      try {
        for (let pg = 1; pg <= S.pages && budget > 0; pg++) {
          budget--; pages++;
          const t = await this.pull(s, S, pg, now, from);
          const L = S.parse(t);
          if (!L) throw new Error("không đọc được nội dung (đổi giao diện hoặc bị chặn)");
          got.push(...L);
          if (L.length < (s === "vnd" ? 200 : 50)) break;
          const known = this.countSrc(L.map(x => x.s + ":" + x.id));
          if (known > 0) break;                                           // đã chạm vùng tin đã biết: không cần trang sau
        }
      } catch (e) { err = String(e.message || e); }
      return { s, got, err, pages };
    }));
    for (const r of res) {
      if (r.err && !r.got.length) {
        const e = cp.err[r.s] || { n: 0 }; e.n++; e.msg = r.err; e.until = now + [1, 2, 5, 15, 60][Math.min(e.n - 1, 4)] * MIN; e.since = e.since || now; cp.err[r.s] = e; out.err[r.s] = r.err; continue;
      }
      const gapFrom = cp.last[r.s] || null, gap = gapFrom && now - gapFrom > 3 * (dayMode ? SOURCES[r.s].day : SOURCES[r.s].night) * MIN;
      delete cp.err[r.s]; cp.last[r.s] = now;
      const c = this.ingest(r.got, now, { bf: first || !gapFrom, bfWhy: first ? "lan-chay-dau" : !gapFrom ? "nguon-moi" : null, gap: gap ? gapFrom : null });
      out.src[r.s] = { items: r.got.length, pages: r.pages, ...c };
      out.new += c.new; out.dup += c.dup; out.rev += c.rev; out.alerts += c.alerts;
    }
    if (budget > 6) await this.calendar(now, cp, out, () => budget-- > 0).catch(e => { out.err.cal = String(e.message || e); });
    if (budget > 10) await this.reconcile(now, cp, out, n => (budget -= n) >= 0).catch(e => { out.err.recon = String(e.message || e); });
    cp.lastTick = now; cp.n = (cp.n || 0) + 1; this.put("cp", cp);
    try { this.daily(now, cp); } catch (e) { out.err.daily = String(e.message || e); }
    this.q("DELETE FROM tick WHERE at < ?", now - 14 * 86400e3);
    this.q("UPDATE alert SET sent=0 WHERE sent IS NULL AND at < ?", now - 3 * 86400e3);   // quá 3 ngày chưa gửi (tin xếp vào tổng kết mà không có tổng kết): hết hạn, không gửi
    // cảnh báo gửi ngay chưa gọi GitHub (hoặc đã gọi quá 15 phút mà chưa gửi được): đẩy lên trang trước rồi gọi gửi
    const need = this.urgent(now).filter(x => !x.disp || now - x.disp > 15 * MIN);
    out.push = await this.push(now, cp, need.length > 0).catch(e => "lỗi: " + (e.message || e));
    out.dispatch = need.length ? await this.maybeDispatch(now, cp, need).catch(e => "lỗi: " + (e.message || e)) : null;
    this.put("cp", cp);
    const M = this.meter; this.meter = null;
    // dòng đọc cộng dồn theo ngày UTC (hạn mức miễn phí 5 triệu, đặt lại lúc 07:00 giờ VN): xem ở /health để biết trước khi chạm trần
    const ud = isoS(now).slice(0, 10); cp.rows = cp.rows && cp.rows.d === ud ? { d: ud, n: cp.rows.n + M.rr } : { d: ud, n: M.rr, prev: cp.rows ? { d: cp.rows.d, n: cp.rows.n } : null }; this.put("cp", cp);
    this.q("INSERT OR REPLACE INTO tick(at,ms,n,err,rr,rw,sub) VALUES(?,?,?,?,?,?,?)", now, Date.now() - t0, out.new, Object.keys(out.err).length ? JSON.stringify(out.err) : null, M.rr, M.rw + 1, M.sub);
    out.meter = M;
    return out;
  }
  /* nhóm sự kiện: ghi lại khi lịch trong exchange-transfer.json đổi; gắn một lần các tin đã có từ trước khi có bảng này */
  groups(now) {
    if (this.grpOk) return;
    for (const g of GROUPS) {
      const data = JSON.stringify(g), old = this.q("SELECT data FROM evg WHERE gid=?", g.gid)[0];
      if (old && old.data === data) continue;
      this.q("DELETE FROM evm WHERE gid=?", g.gid);
      for (const e of this.q("SELECT eid, code, t_pub, t_ingest FROM ev WHERE code IS NOT NULL AND t_ingest >= ?", Date.parse(g.start) - 86400e3)) this.member(e.eid, e.code, Date.parse(e.t_pub || "") || e.t_ingest);
      this.q("INSERT OR REPLACE INTO evg(gid,data,upd) VALUES(?,?,?)", g.gid, data, now);
    }
    this.grpOk = true;
  }
  member(eid, code, ms) { const m = groupOf(code, ms); if (m) this.q("INSERT OR IGNORE INTO evm(gid,eid,phase) VALUES(?,?,?)", m.gid, eid, m.phase); }
  groupStats() {
    return this.q("SELECT gid, data FROM evg").map(r => { const g = JSON.parse(r.data), ph = {}; delete g.codes;
      for (const x of this.q("SELECT m.phase p, e.type='chuyen-san' c, e.prio, COUNT(*) n FROM evm m JOIN ev e ON e.eid=m.eid WHERE m.gid=? GROUP BY m.phase, c, e.prio", r.gid)) { const o = ph[x.p] = ph[x.p] || { thuTuc: 0, tinRieng: 0, prio: {} }; o[x.c ? "thuTuc" : "tinRieng"] += x.n; o.prio[x.prio] = (o.prio[x.prio] || 0) + x.n; }
      return Object.assign(g, { events: ph }); });
  }
  async pull(s, S, pg, now, from) {
    const init = { headers: { "User-Agent": UA, Accept: "*/*" }, timeout: 15000 };
    let url;
    if (S.post) { url = "https://www.hnx.vn" + S.post; Object.assign(init, { method: "POST", body: hnxBody(pg), headers: { ...init.headers, "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8", "X-Requested-With": "XMLHttpRequest" } }); }
    else url = S.url(now, from).replace("%P", pg);
    const r = await this.f(url, init);
    if (!r.ok) throw new Error("HTTP " + r.status);
    return await r.text();
  }

  /* ---------- ghi tin: tin mới, tin trùng nguồn khác, bản sửa đổi ---------- */
  ingest(items, now, opt) {
    const c = { new: 0, dup: 0, rev: 0, alerts: 0, same: 0 };
    const uni = this.get("uni", { m: {} }).m, watch = new Set(this.get("watch", { codes: [] }).codes);
    items = items.slice().sort((a, b) => String(a.pub || "").localeCompare(String(b.pub || "")));
    for (const it of items) {
      const skey = it.s + ":" + it.id, old = this.q("SELECT * FROM src WHERE skey=?", skey)[0];
      if (old) {
        if (old.title !== it.title && it.title) {                      // nguồn sửa tiêu đề của chính tin đó
          this.q("UPDATE src SET title=? WHERE skey=?", it.title, skey);
          c.rev += this.revise(old.eid, it, now, "nguon-sua-tieu-de", uni, watch, c) ? 1 : 0;
        } else c.same++;
        continue;
      }
      const tIngest = this.clock();
      const bf = opt.bf || (opt.bfBefore && it.pub && Date.parse(it.pub) < opt.bfBefore) ? 1 : 0;
      // 1) liên kết chính xác: VNDirect ghi mã tin gốc của sở; hoặc tin của sở đã được VNDirect báo trước
      let exact = null;
      if (it.ref) { const r = this.q("SELECT eid FROM src WHERE skey=?", it.ref)[0]; if (r) exact = r.eid; }
      if (!exact && ORIGIN.has(it.s)) { const r = this.q("SELECT eid FROM src WHERE ref=?", skey)[0]; if (r) exact = r.eid; }
      const p = Date.parse(it.pub || "") || now;
      const cands = this.q("SELECT eid, code, title, t_pub, t_ingest FROM ev WHERE code IS ? AND t_ingest > ?", it.code || null, Math.min(p, now) - 7 * 86400e3)
        .map(e => ({ eid: e.eid, code: e.code, title: e.title, tk: tokens(e.title), pub: Date.parse(e.t_pub || "") || e.t_ingest,
          srcs: new Set(this.q("SELECT s FROM src WHERE eid=?", e.eid).map(x => x.s === "hnxs" || x.s === "upcom" ? "hnx" : x.s)) }));
      const near = cands.filter(e => Math.abs(e.pub - p) <= 36 * 3600e3);
      const m = matchEvent(it, near, exact);
      if (m) {                                                            // cùng sự kiện, nguồn khác
        this.addSrc(skey, m.eid, it, now, m.how, bf);
        this.refreshPub(m.eid);
        c.dup++; continue;
      }
      const rv = ORIGIN.has(it.s) && matchRevision(it, cands);
      if (rv) {                                                           // bản sửa đổi, đính chính của sự kiện đã có
        this.addSrc(skey, rv.eid, it, now, "sua-doi", bf);
        c.rev += this.revise(rv.eid, it, now, "tin-sua-doi", uni, watch, c) ? 1 : 0; continue;
      }
      const k = classify(it), tCls = this.clock(), u = it.code && uni[it.code];
      const sectors = k.sectors.length ? k.sectors : u && u[1] ? [u[1]] : [];
      this.q("INSERT INTO ev(eid,code,title,type,prio,dir,rule,sectors,verify,t_event,t_pub,prec,t_ingest,t_class,ver,bf,gap,s0,revs,day,upd) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        skey, it.code || null, it.title, k.type, k.prio, k.dir, k.rule, JSON.stringify(sectors), ORIGIN.has(it.s) ? "nguon-goc" : "chua-xac-minh",
        null, ORIGIN.has(it.s) ? it.pub : null, it.prec, tIngest, Math.max(tCls, tIngest), 1, bf, opt.gap ? 1 : 0, it.s, "[]", vnDay(now), now);
      if (bf) this.q("UPDATE ev SET bfw=? WHERE eid=?", opt.bfWhy || "bo-sung", skey);
      this.addSrc(skey, skey, it, now, "moi", bf);
      if (!ORIGIN.has(it.s) && it.pub) this.q("UPDATE ev SET t_pub=? WHERE eid=?", it.pub, skey);   // chỉ có nguồn bổ sung: dùng giờ của nguồn đó, ghi rõ chưa xác minh
      if (it.code) this.member(skey, it.code, Date.parse(it.pub || "") || tIngest);
      c.new++;
      if (!bf && this.wantAlert(k, it.code, uni, watch)) { this.alert(skey, 1, this.clock(), "moi"); c.alerts++; }
    }
    return c;
  }
  addSrc(skey, eid, it, now, how, bf) {
    this.q("INSERT OR IGNORE INTO src(skey,eid,s,sid,code,title,url,pub,prec,seen,ref,how,bf) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
      skey, eid, it.s, it.id, it.code || null, it.title, it.url || null, it.pub || null, it.prec || null, now, it.ref || null, how, bf);
    this.q("UPDATE ev SET upd=? WHERE eid=?", now, eid);
  }
  /* giờ công bố của sự kiện = giờ sớm nhất của các nguồn gốc (sở, cơ quan ban hành); xác minh theo số nguồn */
  refreshPub(eid) {
    const S = this.q("SELECT s, pub, prec FROM src WHERE eid=?", eid), O = S.filter(x => ORIGIN.has(x.s) && x.pub).sort((a, b) => a.pub.localeCompare(b.pub));
    // mã đã chuyển sang HOSE: giờ công bố theo HOSE nếu HOSE có tin, HNX chỉ còn là nguồn đối chiếu
    const code = O.length > 1 ? (this.q("SELECT code FROM ev WHERE eid=?", eid)[0] || {}).code : null;
    if (code && cohort(code, Date.parse(O[0].pub)) === "sau") { const i = O.findIndex(x => x.s === "hose"); if (i > 0) O.unshift(O.splice(i, 1)[0]); }
    const verify = O.length && S.length > 1 ? "doi-chieu" : O.length ? "nguon-goc" : "chua-xac-minh";
    if (O.length) this.q("UPDATE ev SET t_pub=?, prec=?, verify=? WHERE eid=?", O[0].pub, O[0].prec, verify, eid);
    else this.q("UPDATE ev SET verify=? WHERE eid=?", verify, eid);
  }
  revise(eid, it, now, why, uni, watch, c) {
    const e = this.q("SELECT * FROM ev WHERE eid=?", eid)[0]; if (!e) return false;
    const revs = JSON.parse(e.revs || "[]"), ver = (e.ver || 1) + 1;
    revs.push({ v: ver, at: isoS(now), title: it.title, s: it.s, why });
    this.q("UPDATE ev SET ver=?, revs=?, upd=? WHERE eid=?", ver, JSON.stringify(revs), now, eid);
    // chỉ báo lại khi là bản sửa đổi của sự kiện quan trọng (thông tin mới đáng kể); đổi chữ nhỏ ở tiêu đề thì không báo
    const k = classify(it), big = why === "tin-sua-doi" ? REV_RE.test(it.title) : false;
    if (big && (e.prio === "P1" || k.prio === "P1") && this.wantAlert({ prio: "P1", type: e.type }, e.code, uni, watch)) { this.alert(eid, ver, now, why); c.alerts++; }
    return true;
  }
  wantAlert(k, code, uni, watch) {
    if (k.type === "chinh-sach") return k.prio !== "P3";
    if (k.type === "chuyen-san") return k.prio !== "P3" && watch.has(code);   // thủ tục chuyển sàn của 299 mã: không gửi hàng loạt, chỉ báo mã đang theo dõi khi tiêu đề chưa rõ lý do
    if (!code || !uni[code]) return false;                       // chỉ mã cổ phiếu trong danh mục (bỏ trái phiếu, chứng quyền, ETF)
    return k.prio === "P1" || (k.prio === "P2" && watch.has(code)) || (k.prio === "P2" && (uni[code][3] || 0) >= 1e12);
  }
  alert(eid, ver, now, why) {
    this.q("INSERT OR IGNORE INTO alert(eid,ver,at,why,sent) VALUES(?,?,?,?,NULL)", eid, ver, now, why);
    this.q("UPDATE ev SET t_alert=COALESCE(t_alert, ?), upd=? WHERE eid=?", now, now, eid);
  }

  /* ---------- gửi: gọi GitHub chạy alerts.yml (gửi email) khi có cảnh báo P1 hoặc mã đang theo dõi chưa gửi ---------- */
  urgent(now) {
    const watch = new Set(this.get("watch", { codes: [] }).codes), uni = this.get("uni", { m: {} }).m, big = c => !!(c && uni[c] && (uni[c][3] || 0) >= 1e12);
    const P = this.q("SELECT a.eid, a.ver, a.at, a.disp, e.prio, e.code FROM alert a JOIN ev e ON e.eid=a.eid WHERE a.sent IS NULL AND a.at > ?", now - 6 * 3600e3);
    // gửi ngay: mã đang theo dõi, hoặc tin P1 của mã vốn hóa từ 1.000 tỷ, hoặc chính sách P1; còn lại chờ lượt chạy 15 phút (vào bản tổng kết)
    return P.filter(x => watch.has(x.code) || (x.prio === "P1" && (big(x.code) || !x.code)));
  }
  /* đẩy sự kiện thay đổi, hàng chờ cảnh báo, thống kê lên trang (KV của Pages): khi có thay đổi, tối đa mỗi 5 phút; có cảnh báo gửi ngay thì đẩy luôn.
     Nhận lại danh sách email đã gửi (acks) để ghi thời điểm gửi. ALERT_TOKEN chỉ gửi tới vietstride.pages.dev. */
  async push(now, cp, force) {
    if (!this.env.ALERT_TOKEN) return null;
    const last = cp.lastPush || 0;
    const changed = this.q("SELECT * FROM ev WHERE upd > ? AND t_ingest > ? ORDER BY upd LIMIT 800", last, now - 3 * 86400e3);
    const hasPending = this.q("SELECT COUNT(*) n FROM alert WHERE sent IS NULL")[0].n > 0;
    // đẩy khi: có cảnh báo gửi ngay; hoặc có thay đổi / còn cảnh báo chờ (để nhận xác nhận đã gửi) và đã quá 5 phút; hoặc quá 60 phút.
    // KV miễn phí 1.000 lượt ghi/ngày dùng chung cả trang; đo thật 21/12: tới 45 lượt ghi/giờ lúc cao điểm, nên giữ 5 phút (tối đa 12 lượt/giờ cho sổ sự kiện)
    if (!force && now - last < 60 * MIN && (now - last < 5 * MIN || (!changed.length && !hasPending))) return null;
    const statsDue = !cp.lastStats || now - cp.lastStats > 30 * MIN;
    const body = { items: changed.map(e => this.view(e)), pending: this.pending().items.map(x => ({ id: x.id, ver: x.ver, why: x.why, alertAt: x.alertAt })), health: this.health() };
    if (statsDue) { body.stats = this.stats(new URLSearchParams()); body.cal = this.q("SELECT data FROM cal").map(r => JSON.parse(r.data)).filter(e => !e.bf && Math.abs(Date.parse(e.sched || e.actualAt || 0) - now) < 45 * 86400e3); }
    const r = await this.f(SITE + "/api/events", { method: "POST", headers: { Authorization: "Bearer " + this.env.ALERT_TOKEN, "Content-Type": "application/json" }, body: JSON.stringify(body), timeout: 20000 });
    if (!r.ok) throw new Error("trang trả " + r.status);
    const j = await r.json();
    cp.lastPush = now; if (statsDue) cp.lastStats = now;
    // thời điểm sự kiện có trên trang (người dùng đã đăng nhập đọc được qua /api/events): ghi lần đầu, không ghi đè
    const tp = this.clock();
    for (let i = 0; i < changed.length; i += 90) { const ids = changed.slice(i, i + 90).map(e => e.eid); this.q(`UPDATE ev SET t_push=COALESCE(t_push, ?) WHERE eid IN (${ids.map(() => "?").join(",")})`, tp, ...ids); }
    let n = 0;
    for (const x of (j && j.acks) || []) n += this.ack({ items: [x], sentAt: x.sentAt }, now).ok;
    return { items: changed.length, acks: n, stats: statsDue };
  }
  async maybeDispatch(now, cp, urgent) {
    if (!this.env.GH_TOKEN) return null;
    if (cp.lastDispatch && now - cp.lastDispatch < MIN) return "chờ (vừa gọi lúc " + isoS(cp.lastDispatch) + ")";
    const r = await this.f("https://api.github.com/repos/novth-2211/VietStride/actions/workflows/alerts.yml/dispatches", {
      method: "POST", headers: { Authorization: "Bearer " + this.env.GH_TOKEN, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "vietstride-events" },
      body: JSON.stringify({ ref: "main", inputs: { su_kien: "1" } }) });
    if (r.status !== 204) throw new Error("GitHub trả " + r.status);
    cp.lastDispatch = now;
    for (const x of urgent) this.q("UPDATE alert SET disp=? WHERE eid=? AND ver=?", now, x.eid, x.ver);
    return "đã gọi gửi " + urgent.length + " cảnh báo";
  }
  pending() {
    const R = this.q("SELECT a.eid, a.ver, a.at, a.why, e.* FROM alert a JOIN ev e ON e.eid=a.eid WHERE a.sent IS NULL ORDER BY a.at DESC LIMIT 300");
    return { items: R.map(r => this.view(r, { ver: r.ver, why: r.why, alertAt: isoS(r.at) })) };
  }
  ack(body, now) {
    const at = Date.parse(body && body.sentAt) || now || Date.now(); let n = 0;
    for (const x of (body && body.items) || []) {
      const done = this.q("UPDATE alert SET sent=? WHERE eid=? AND ver=? AND sent IS NULL RETURNING eid", at, x.eid, x.ver || 1).length;   // xác nhận lặp lại không đổi gì
      if (done) { n++; this.q("UPDATE ev SET t_sent=COALESCE(t_sent, ?), upd=? WHERE eid=?", at, now || Date.now(), x.eid); }
    }
    return { ok: n };
  }

  /* ---------- đọc ---------- */
  view(e, extra) {
    const S = this.q("SELECT s, sid, title, url, pub, prec, seen, how, ref FROM src WHERE eid=? ORDER BY seen", e.eid);
    const uni = this.get("uni", { m: {} }).m, u = e.code && uni[e.code];
    const t = x => x == null ? null : isoS(x);
    return Object.assign({ id: e.eid, code: e.code, name: u ? u[0] : null, sectors: JSON.parse(e.sectors || "[]"), type: e.type, prio: e.prio, dir: e.dir, dirText: DIR_TEXT[e.dir],
      title: e.title, verify: e.verify, ver: e.ver, revs: JSON.parse(e.revs || "[]"),
      t: { event: e.t_event, pub: e.t_pub, pubPrecision: e.prec, ingest: t(e.t_ingest), classify: t(e.t_class), site: t(e.t_push), signal: t(e.t_signal), alert: t(e.t_alert), sent: t(e.t_sent) },
      latencySec: { pubToIngest: e.t_pub ? Math.round((e.t_ingest - Date.parse(e.t_pub)) / 1000) : null, pubToAlert: e.t_pub && e.t_alert ? Math.round((e.t_alert - Date.parse(e.t_pub)) / 1000) : null },
      bf: e.bf, bfWhy: e.bfw || null, gap: e.gap, group: groupOf(e.code, Date.parse(e.t_pub || "") || e.t_ingest),
      sources: S.map(x => ({ src: x.s, name: SRC_NAME[x.s], id: x.sid, title: x.title, url: x.url, pub: x.pub, seen: t(x.seen), how: x.how })) }, extra || {});
  }
  events(sp) {
    const since = Date.parse(sp.get("since") || "") || Date.now() - 86400e3, lim = Math.min(+sp.get("limit") || 200, 1000);
    const w = ["t_ingest >= ?"], a = [since];
    if (sp.get("prio")) { w.push("prio = ?"); a.push(sp.get("prio")); }
    if (sp.get("code")) { w.push("code = ?"); a.push(sp.get("code").toUpperCase()); }
    if (sp.get("ids")) { const ids = sp.get("ids").split(",").slice(0, 100); w.length = 0; a.length = 0; w.push(`eid IN (${ids.map(() => "?").join(",")})`); a.push(...ids); }
    return { items: this.q(`SELECT * FROM ev WHERE ${w.join(" AND ")} ORDER BY t_ingest DESC LIMIT ${lim}`, ...a).map(e => this.view(e)) };
  }
  health() {
    const cp = this.get("cp", {}), T = this.q("SELECT at, ms, n, err FROM tick ORDER BY at DESC LIMIT 1440");
    const day = T.filter(t => t.at > Date.now() - 86400e3);
    return { lastTick: cp.lastTick ? isoS(cp.lastTick) : null, lastErr: cp.lastErr || null, ticks24h: day.length, errTicks24h: day.filter(t => t.err).length, msMedian24h: day.length ? day.map(t => t.ms).sort((a, b) => a - b)[Math.floor(day.length / 2)] : null,
      sources: Object.fromEntries(Object.keys(SOURCES).map(s => [s, { last: cp.last && cp.last[s] ? isoS(cp.last[s]) : null, err: cp.err && cp.err[s] ? { n: cp.err[s].n, msg: cp.err[s].msg, since: cp.err[s].since ? isoS(cp.err[s].since) : null, until: isoS(cp.err[s].until) } : null }])),
      rowsReadToday: cp.rows ? Object.assign({ limit: 5e6 }, cp.rows) : null, universe: (this.get("uni", {}).at) || null, events: this.q("SELECT COUNT(*) n FROM ev")[0].n, pendingAlerts: this.q("SELECT COUNT(*) n FROM alert WHERE sent IS NULL")[0].n };
  }
  stats(sp) {
    const from = Date.parse(sp.get("from") || "") || Date.now() - 7 * 86400e3, to = Date.parse(sp.get("to") || "") || Date.now();
    const E = this.q("SELECT eid, s0, type, prio, t_pub, prec, t_ingest, t_class, t_alert, t_sent, t_push, bf, bfw, gap, code, title FROM ev WHERE t_ingest BETWEEN ? AND ?", from, to);
    const fam = s => s === "hnxs" || s === "upcom" ? "hnx" : s;
    const rows = E.map(e => ({ s: e.s0, sp: e.s0 + "|" + e.prio, type: e.type, prio: e.prio, prec: e.prec, pub: Date.parse(e.t_pub || "") || null, ingest: e.t_ingest, cls: e.t_class, push: e.t_push, alert: e.t_alert, sent: e.t_sent, bf: e.bf }));
    const lat = latencyStats(rows, ["s", "prio", "sp", "type"]);
    // bỏ sót theo nguồn và mức: tin chỉ có được nhờ đối chiếu với danh sách của sở, so với tin cùng nguồn, cùng mức đã nhận trực tiếp
    const miss = {};
    for (const e of E) {
      if (e.bf && e.bfw !== "doi-chieu") continue;
      const k = fam(e.s0) + "|" + e.prio, x = miss[k] = miss[k] || { live: 0, missed: 0 };
      if (e.bfw === "doi-chieu") x.missed++; else x.live++;
    }
    for (const x of Object.values(miss)) x.missRate = Math.round(x.missed / (x.live + x.missed) * 10000) / 10000;
    const sentRows = rows.filter(r => !r.bf && r.pub && r.sent), sentSec = sentRows.map(r => (r.sent - r.pub) / 1000).sort((a, b) => a - b);
    const cov = this.q("SELECT * FROM cov WHERE day BETWEEN ? AND ? ORDER BY day", vnDay(from), vnDay(to));
    const cs = {}; for (const c of cov) { const x = cs[c.s] = cs[c.s] || { total: 0, found: 0, missed: 0, days: 0 }; x.total += c.total; x.found += c.found; x.missed += c.missed; x.days++; }
    for (const x of Object.values(cs)) { x.coverage = x.total ? Math.round(x.found / x.total * 10000) / 10000 : null; x.missRate = x.total ? Math.round(x.missed / x.total * 10000) / 10000 : null; }
    // cảnh báo trùng: hai sự kiện đã báo của cùng mã, cùng nội dung (tiêu đề giống ≥ 0,6) trong 36 giờ, đáng lẽ phải gộp
    const A = this.q("SELECT e.eid, e.code, e.title, e.t_alert, e.s0, e.prio FROM ev e WHERE e.t_alert BETWEEN ? AND ? AND e.bf=0", from, to);
    let dupA = 0; const dupBy = {};
    for (let i = 0; i < A.length; i++) {
      let d = 0; for (let j = 0; j < i; j++) if (A[i].code && A[i].code === A[j].code && Math.abs(A[i].t_alert - A[j].t_alert) < 36 * 3600e3 && this.simT(A[i].title, A[j].title) >= 0.6) { d = 1; break; }
      dupA += d;
      for (const k of ["s:" + A[i].s0, "prio:" + A[i].prio, "sp:" + A[i].s0 + "|" + A[i].prio]) { const x = dupBy[k] = dupBy[k] || { alerts: 0, dup: 0 }; x.alerts++; x.dup += d; }
    }
    for (const x of Object.values(dupBy)) x.dupRate = Math.round(x.dup / x.alerts * 10000) / 10000;
    /* Đợt chuyển sàn: đo riêng nhóm mã chuyển, tách trước / trong / sau khi chuyển. onlyVnd: tin chỉ VNDirect có (sở chưa thấy);
       firstVnd: VNDirect thấy trước; offHome: tin của sở có trước tiên không phải ở sở đang phụ trách mã (nguồn chuyển chậm). */
    const uniM = this.get("uni", { m: {} }).m, mv = {}, R2 = [];
    E.forEach((e, i) => {
      const at = Date.parse(e.t_pub || "") || e.t_ingest, k = cohort(e.code, at); if (!k) return;
      const x = mv[k] = mv[k] || { events: 0, live: 0, missed: 0, firstVnd: 0, onlyVnd: 0, offHome: 0, notices: 0, bySource: {} };
      x.events++; if (e.type === "chuyen-san") x.notices++;
      if (e.bfw === "doi-chieu") x.missed++;
      if (e.bf) return;
      x.live++; x.bySource[e.s0] = (x.bySource[e.s0] || 0) + 1;
      const home = homeExch(e.code, at, uniM[e.code] && uniM[e.code][2]);
      if (e.s0 === "vnd") { x.firstVnd++; if (!this.q("SELECT 1 x FROM src WHERE eid=? AND s<>? LIMIT 1", e.eid, "vnd").length) x.onlyVnd++; }
      else if (home && fam(e.s0) !== home) x.offHome++;
      R2.push(Object.assign({ mv: k, mvs: k + "|" + e.s0, mvp: k + "|" + e.prio }, rows[i]));
    });
    const mvLat = latencyStats(R2, ["mv", "mvs", "mvp"]); delete mvLat["tat-ca"];
    const sentAlerts = this.q("SELECT COUNT(*) n FROM alert WHERE sent BETWEEN ? AND ?", from, to)[0].n;
    const q = (a, p) => a.length ? Math.round(a[Math.min(a.length - 1, Math.floor((a.length - 1) * p + 0.5))] * 10) / 10 : null;
    return { from: isoS(from), to: isoS(to), events: E.length, backfill: E.filter(e => e.bf).length, gapEvents: E.filter(e => e.gap).length, latency: lat,
      pubToEmail: { n: sentSec.length, med: q(sentSec, .5), p95: q(sentSec, .95) }, coverage: cs, missBySourcePrio: miss, alerts: { created: A.length, sent: sentAlerts, suspectedDuplicates: dupA, dupRate: A.length ? Math.round(dupA / A.length * 10000) / 10000 : null, by: dupBy },
      transfer: { groups: mv, latency: mvLat }, eventGroups: this.groupStats(),
      uptime: this.health() };
  }
  /* bảng theo ngày (giờ VN): số liệu đo của ngày và tài nguyên thật đã dùng (từ nhật ký lần chạy); chốt ngày hôm trước từ 00:05 (đủ 1.440 phút) */
  daily(now, cp) {
    const vn = new Date(now + VN), hm = vn.getUTCHours() * 60 + vn.getUTCMinutes();
    if (hm < 5) return;
    const day = vnDay(now - 86400e3);
    if (cp.daily === day) return;
    const from = Date.parse(day + "T00:00:00+07:00"), to = from + 86400e3 - 1;
    if ((cp.started || now) > to) { cp.daily = day; return; }
    const s = this.stats(new URLSearchParams("from=" + isoS(from) + "&to=" + isoS(to))); delete s.uptime; delete s.eventGroups;
    const T = this.q("SELECT ms, err, rr, rw, sub FROM tick WHERE at BETWEEN ? AND ?", from, to), ms = T.map(t => t.ms).sort((a, b) => a - b);
    const sum = k => T.reduce((a, t) => a + (t[k] || 0), 0);
    s.resources = { ticks: T.length, expectedTicks: 1440, errTicks: T.filter(t => t.err).length, wallMsMedian: ms.length ? ms[Math.floor(ms.length / 2)] : null, wallMsP95: ms.length ? ms[Math.min(ms.length - 1, Math.floor(ms.length * .95))] : null,
      sqlRowsRead: sum("rr"), sqlRowsWritten: sum("rw"), subrequests: sum("sub"), metered: T.filter(t => t.rr != null).length,
      sqlRows: { ev: this.q("SELECT COUNT(*) n FROM ev")[0].n, src: this.q("SELECT COUNT(*) n FROM src")[0].n, tick: this.q("SELECT COUNT(*) n FROM tick")[0].n } };
    this.q("INSERT OR REPLACE INTO daily(day, data, at) VALUES(?,?,?)", day, JSON.stringify(s), now);
    cp.daily = day;
  }
  simT(a, b) { const A = tokens(a), B = tokens(b); let n = 0; for (const w of A) if (B.has(w)) n++; return A.size + B.size - n ? n / (A.size + B.size - n) : 0; }

  /* ---------- danh mục mã, danh sách theo dõi (đọc từ trang bằng khóa máy chạy; khóa chỉ gửi tới vietstride.pages.dev) ---------- */
  async refreshUni(now, out) {
    if (!this.env.ALERT_TOKEN) return;
    const U = this.get("uni", { at: null, m: {} });
    if (!U.at || now - Date.parse(U.at) > 12 * 3600e3) {
      const r = await this.f(SITE + "/data/universe.json", { headers: { Authorization: "Bearer " + this.env.ALERT_TOKEN }, timeout: 20000 });
      if (r.ok) { const j = await r.json(), m = {}; for (const s of j.stocks || []) m[s.c] = [s.n || null, s.i || null, s.f || null, (s.fu && s.fu.mcap) || 0]; this.put("uni", { at: isoS(now), m }); out.uni = Object.keys(m).length; }
    }
    const W = this.get("watch", { at: null, codes: [] });
    if (!W.at || now - Date.parse(W.at) > 30 * MIN) {
      const r = await this.f(SITE + "/api/alert", { headers: { Authorization: "Bearer " + this.env.ALERT_TOKEN }, timeout: 20000 });
      if (r.ok) { const j = await r.json(), w = (j && j.watch) || {}; this.put("watch", { at: isoS(now), codes: [...new Set([...(w.stars || []), ...Object.keys(w.hold || {})])] }); }
    }
  }

  /* ---------- đối chiếu độ phủ cuối ngày (23:40 giờ VN cho HOSE, 23:45 cho HNX, 23:50 cho UPCoM): đọc toàn bộ danh sách của ngày ---------- */
  async reconcile(now, cp, out, take) {
    const vn = new Date(now + VN), hm = vn.getUTCHours() * 60 + vn.getUTCMinutes(), day = vnDay(now);
    cp.recon = cp.recon || {};
    for (const [s, at, mm] of [["hose", 23 * 60 + 40, 50], ["hnx", 23 * 60 + 45, 50], ["upcom", 23 * 60 + 50, 55]]) {
      // đối chiếu chốt ngày lúc 23:40-23:45; thêm một lần mỗi giờ (phút 50, UPCoM phút 55 để không dồn lượt gọi) cho tin đăng trước đó 10 phút trở lên, để có độ phủ trong ngày
      const hourly = vn.getUTCMinutes() === mm && hm < at, hk = day + "T" + vn.getUTCHours();
      cp.reconH = cp.reconH || {};
      if (hourly ? cp.reconH[s] === hk : (hm < at || cp.recon[s] === day)) continue;
      if (hourly) { if (!take(10)) return; cp.reconH[s] = hk; }
      cp.reconTry = cp.reconTry || {};
      const tr = cp.reconTry[s] && cp.reconTry[s].day === day ? cp.reconTry[s] : { day, n: 0 };
      if (!hourly && tr.n >= 3) continue;                                  // nguồn lỗi: thử tối đa 3 lần mỗi ngày, không làm hỏng nguồn khác
      if (!hourly) { if (!take(20)) return; tr.n++; cp.reconTry[s] = tr; }
      try {
      const all = [];
      for (let pg = 1; pg <= 20; pg++) {
        let t;
        if (s === "hose") t = await (await this.f(`https://api.hsx.vn/n/api/v1/1/news/securitiesType/1?pageIndex=${pg}&pageSize=50&startDate=${day}&endDate=${day}`, { headers: { "User-Agent": UA }, timeout: 15000 })).text();
        else t = await (await this.f("https://www.hnx.vn" + SOURCES[s].post, { method: "POST", headers: { "User-Agent": UA, "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8", "X-Requested-With": "XMLHttpRequest" }, body: hnxBody(pg, ddmmyyyy(now), ddmmyyyy(now)), timeout: 15000 })).text();
        const L = SOURCES[s].parse(t); if (!L) throw new Error(s + ": không đọc được danh sách đối chiếu");
        all.push(...L.filter(x => x.pub && vnDay(Date.parse(x.pub)) === day && (!hourly || Date.parse(x.pub) < now - 10 * MIN)));
        if (L.length < 50) break;
      }
      const ids = [...new Set(all.map(x => s + ":" + x.id))];
      const miss = all.filter(x => !this.q("SELECT 1 FROM src WHERE skey=?", s + ":" + x.id).length);
      if (miss.length) this.ingest(miss, now, { bf: true, bfWhy: "doi-chieu" });          // nạp tin bị sót, đánh dấu bổ sung (không vào phép đo độ trễ)
      // tin bị sót đã được lượt đối chiếu trước trong ngày nạp bù vẫn phải tính là bỏ sót, nếu không lượt chốt ngày luôn báo 0
      cp.lost = cp.lost || {}; const L0 = cp.lost[s] && cp.lost[s].day === day ? cp.lost[s].ids : [], L1 = [...new Set(L0.concat(miss.map(x => s + ":" + x.id)))], lost = L1.length; cp.lost[s] = { day, ids: L1 };
      this.q("INSERT OR REPLACE INTO cov(day,s,total,found,missed,at) VALUES(?,?,?,?,?,?)", day, s, ids.length, ids.length - lost, lost, now);
      if (!hourly) cp.recon[s] = day;
      out.recon = Object.assign(out.recon || {}, { [s]: { total: ids.length, found: ids.length - lost, missed: lost } });
      } catch (e) { out.err["recon-" + s] = String(e.message || e); }
    }
  }

  /* ---------- lịch kinh tế ---------- */
  async calendar(now, cp, out, take) {
    const C = cp.cal = cp.cal || {}, get = async (url, opt) => { if (!take()) throw new Error("hết lượt gọi"); const r = await this.f(url, Object.assign({ headers: { "User-Agent": UA }, timeout: 20000 }, opt || {})); if (!r.ok) throw new Error(new URL(url).host + " HTTP " + r.status); return r; };
    const due = (k, h) => !C[k] || now - C[k].at > h * 3600e3 ? (C[k] = { at: now }, true) : false;
    const save = e => this.q("INSERT INTO cal(cid,data) VALUES(?,?) ON CONFLICT(cid) DO UPDATE SET data=excluded.data", e.cid, JSON.stringify(e));
    const load = cid => { const r = this.q("SELECT data FROM cal WHERE cid=?", cid)[0]; return r ? JSON.parse(r.data) : null; };
    const merge = x => { const e = load(x.cid) || { cid: x.cid, ind: x.ind, period: x.period, cons: [], vers: [] }; if (e.sched && x.sched && e.sched !== x.sched) (e.schedHist = e.schedHist || []).push({ sched: e.sched, at: isoS(now) }); Object.assign(e, x, { cons: e.cons, vers: e.vers }); save(e); };
    const tryDo = async (k, h, f) => { if (!due(k, h)) return; try { await f(); C[k].ok = 1; } catch (e) { C[k].err = String(e.message || e); out.err["cal." + k] = C[k].err; } };
    await tryDo("fomc", 24, async () => { const L = parseFomcCalendar(await (await get("https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm")).text()); if (!L.length) throw new Error("không đọc được lịch FOMC"); L.forEach(merge);
      // bỏ kỳ không còn trên lịch (ví dụ dòng biểu quyết bằng văn bản đọc nhầm trước đây) nếu chưa có số thực tế
      const keep = new Set(L.map(x => x.cid)), y0 = Math.min(...L.map(x => +x.period.slice(0, 4)));
      for (const r of this.q("SELECT cid, data FROM cal WHERE cid LIKE 'us.fomc:%'")) { const e = JSON.parse(r.data); if (!keep.has(r.cid) && +e.period.slice(0, 4) >= y0 && e.actual == null) this.q("DELETE FROM cal WHERE cid=?", r.cid); } });
    await tryDo("bea", 24, async () => { parseBeaSchedule(await (await get("https://www.bea.gov/news/schedule")).text()).forEach(merge); });
    await tryDo("blsics", 24, async () => { parseBlsIcs(await (await get("https://www.bls.gov/schedule/news_release/bls.ics")).text()).forEach(merge); });
    // số thực tế của BLS: gọi ít (API không khóa chỉ cho 25 lượt mỗi ngày): 13:35 và 21:00 UTC ngày thường
    const h = new Date(now).getUTCHours(), mi = new Date(now).getUTCMinutes();
    const blsSlot = (h === 13 && mi >= 35) || h === 21 ? "bls" + vnDay(now) + (h === 21 ? "b" : "a") : null;
    if (blsSlot && !C[blsSlot]) await tryDo(blsSlot, 9999, async () => {
      const j = await (await get("https://api.bls.gov/publicAPI/v1/timeseries/data/", { method: "POST", headers: { "User-Agent": UA, "Content-Type": "application/json" }, body: JSON.stringify({ seriesid: Object.values(IND).filter(x => x.series).map(x => x.series) }) })).json();
      if (j.status !== "REQUEST_SUCCEEDED") throw new Error("BLS: " + (j.message || []).join("; "));
      const V = blsValues(blsSeries(j)), seen = C.blsLast = C.blsLast || {};
      for (const [ind, M] of Object.entries(V)) for (const [per, v] of Object.entries(M)) {
        const cid = ind + ":" + per; const e = load(cid) || { cid, ind, period: per, sched: null, schedSrc: null, cons: [], vers: [] };
        if (!e.vers.length && Object.keys(M).sort().pop() !== per) e.bf = 1;           // kỳ cũ nạp lần đầu: không coi là công bố mới
        const prevP = Object.keys(M).filter(p => p < per).sort().pop(); if (e.prev == null && prevP) e.prev = M[prevP];
        // chưa có lịch BLS: chỉ coi là số công bố lần đầu khi kỳ này mới xuất hiện so với lần đọc trước (lần đọc đầu tiên thì không)
        const isNew = seen[ind] != null && per > seen[ind];
        if (putActual(e, v, isoS(now), e.sched ? {} : { release: isNew })) save(e);
      }
      for (const [ind, M] of Object.entries(V)) seen[ind] = Object.keys(M).sort().pop();
    });
    // số thực tế FOMC: thông cáo mới trong RSS của Fed (đã ghi vào kho sự kiện)
    const st = this.q("SELECT s.url, s.pub FROM src s WHERE s.s='fed' AND s.seen > ? AND lower(s.title) LIKE '%fomc statement%'", now - 3 * 86400e3);
    for (const k of Object.keys(C)) if (k.startsWith("stmt:") && now - C[k].at > 7 * 86400e3) delete C[k];
    for (const x of st) {
      const per = x.pub ? new Date(Date.parse(x.pub) - 5 * 3600e3).toISOString().slice(0, 10) : null; if (!per) continue;
      let e = load("us.fomc:" + per); if (e && e.actual != null) continue;
      const key = "stmt:" + x.url; if (C[key]) continue;                 // mỗi thông cáo chỉ đọc một lần
      C[key] = { at: now };
      try {
        const r = parseFomcStatement(await (await get(x.url)).text()); if (!r) continue;   // thông cáo không phải quyết định lãi suất
        // quyết định ngoài lịch họp đã công bố: tạo mục lịch riêng, giờ công bố là giờ thông cáo
        if (!e) e = { cid: "us.fomc:" + per, ind: "us.fomc", period: per, sched: x.pub, schedSrc: "thông cáo của Fed, ngoài lịch họp đã công bố", unscheduled: true, cons: [], vers: [] };
        const pv = this.q("SELECT data FROM cal WHERE cid LIKE 'us.fomc:%' AND cid < ? ORDER BY cid DESC", e.cid).map(z => JSON.parse(z.data)).find(z => z.actual != null || (z.first && z.first.v != null));
        if (pv) e.prev = pv.actual != null ? pv.actual : pv.first.v;
        e.range = r; putActual(e, r.hi, x.pub, { release: true }); e.actualSrc = x.url; save(e);
      } catch (err) { out.err["cal.fomcStmt"] = String(err.message || err); }
    }
    // BEA: số thực tế GDP, PCE qua BEA API khi có khóa; chỉ trong 6 giờ sau giờ công bố, mỗi 5 phút, tối đa 2 lượt gọi mỗi lần chạy
    if (this.env.BEA_KEY) {
      const due2 = this.q("SELECT data FROM cal WHERE cid LIKE 'us.gdp:%' OR cid LIKE 'us.pce%'").map(r => JSON.parse(r.data))
        .filter(e => e.sched && e.actual == null && !e.first && now >= Date.parse(e.sched) + 2 * MIN && now - Date.parse(e.sched) <= 6 * 3600e3);
      const tables = [...new Set(due2.map(e => IND[e.ind].bea.table + "|" + IND[e.ind].bea.freq))].slice(0, 2);
      for (const tf of tables) {
        if (C["bea:" + tf] && now - C["bea:" + tf].at < 5 * MIN) continue;
        C["bea:" + tf] = { at: now };
        try {
          const [table, freq] = tf.split("|"), y = new Date(now).getUTCFullYear();
          const j = await (await get(`https://apps.bea.gov/api/data/?UserID=${encodeURIComponent(this.env.BEA_KEY)}&method=GetData&datasetname=NIPA&TableName=${table}&Frequency=${freq}&Year=${y - 1},${y}&ResultFormat=JSON`)).json();
          for (const e of due2.filter(e => IND[e.ind].bea.table === table)) {
            const v = parseBeaNipa(j, IND[e.ind].bea.line)[e.period]; if (v == null) continue;
            // GDP lần 2, lần 3: số trùng với lần trước có thể là BEA chưa cập nhật; chờ tới 2 giờ sau giờ công bố mới ghi số trùng
            const prior = this.q("SELECT data FROM cal WHERE cid LIKE ? AND cid < ? ORDER BY cid DESC LIMIT 1", e.ind + ":" + e.period + ":%", e.cid).map(z => JSON.parse(z.data))[0];
            if (prior && prior.actual === v && now - Date.parse(e.sched) < 2 * 3600e3) continue;
            if (prior && e.prev == null) e.prev = prior.actual;
            putActual(e, v, isoS(now)); e.actualSrc = "apps.bea.gov (NIPA " + table + ")"; save(e);
          }
        } catch (err) { out.err["cal.bea"] = String(err.message || err); }
      }
    }
  }
  cons(body, now) {
    const r = this.q("SELECT data FROM cal WHERE cid=?", body && body.cid)[0]; if (!r) return { error: "không có mục lịch " + (body && body.cid) };
    const e = JSON.parse(r.data), err = addCons(e, body, now); if (err) return { error: err };
    this.q("UPDATE cal SET data=? WHERE cid=?", JSON.stringify(e), e.cid); return { ok: 1, cons: e.cons };
  }
}
const J = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
