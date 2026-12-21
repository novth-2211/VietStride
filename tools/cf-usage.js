/* Đọc tài nguyên Cloudflare thật đã dùng (GraphQL Analytics API), theo ngày, cho Worker bộ hẹn giờ, Durable Object, KV và Pages Functions.
   Không đoán tên trường: hỏi cấu trúc của từng bộ dữ liệu (introspection) rồi lấy mọi trường số trong sum, max, avg, quantiles.
   Chạy trong GitHub Actions: CLOUDFLARE_API_TOKEN (cần quyền Account Analytics: Read), CLOUDFLARE_ACCOUNT_ID. In ra bảng tóm tắt và ghi cf-usage.json.
   Không in khóa, không in mã tài khoản. */
"use strict";
const fs = require("fs");
const TOKEN = process.env.CLOUDFLARE_API_TOKEN, ACC = process.env.CLOUDFLARE_ACCOUNT_ID, DAYS = +(process.env.DAYS || 7);
const SCRIPT = "vietstride-scheduler";
const DATASETS = ["workersInvocationsAdaptive", "durableObjectsInvocationsAdaptiveGroups", "durableObjectsPeriodicGroups", "durableObjectsSqlStorageGroups",
  "durableObjectsStorageGroups", "kvOperationsAdaptiveGroups", "kvStorageAdaptiveGroups", "pagesFunctionsInvocationsAdaptiveGroups"];

async function gql(query, variables) {
  const r = await fetch("https://api.cloudflare.com/client/v4/graphql", { method: "POST", headers: { Authorization: "Bearer " + TOKEN, "Content-Type": "application/json" }, body: JSON.stringify({ query, variables }) });
  const j = await r.json().catch(() => ({ errors: [{ message: "HTTP " + r.status }] }));
  return j;
}
const unwrap = t => { while (t && (t.kind === "NON_NULL" || t.kind === "LIST")) t = t.ofType; return t; };
const TYPE_Q = `query($n:String!){__type(name:$n){fields{name type{kind name ofType{kind name ofType{kind name ofType{kind name}}}}} inputFields{name type{kind name ofType{kind name}}}}}`;
async function typeOf(name) { const j = await gql(TYPE_Q, { n: name }); return j.data && j.data.__type; }

(async () => {
  if (!TOKEN || !ACC) { console.log("Thiếu CLOUDFLARE_API_TOKEN hoặc CLOUDFLARE_ACCOUNT_ID"); process.exit(1); }
  const out = { at: new Date().toISOString(), days: DAYS, datasets: {} };
  const acc = await typeOf("account");
  if (!acc) { console.log("Không đọc được cấu trúc GraphQL (token thiếu quyền Account Analytics: Read?)"); process.exit(1); }
  const accF = Object.fromEntries(acc.fields.map(f => [f.name, unwrap(f.type).name]));
  const to = new Date(), from = new Date(to - DAYS * 86400e3);
  for (const ds of DATASETS) {
    const tn = accF[ds]; if (!tn) { out.datasets[ds] = { error: "không có bộ dữ liệu này trong tài khoản" }; continue; }
    const t = await typeOf(tn); const F = Object.fromEntries(t.fields.map(f => [f.name, unwrap(f.type).name]));
    // bộ lọc: trường thời gian có sẵn và scriptName nếu có
    const dsField = acc.fields.find(f => f.name === ds);
    const argQ = await gql(`query{__type(name:"account"){fields{name args{name type{kind name ofType{kind name}}}}}}`);
    const filterType = unwrap(((argQ.data.__type.fields.find(f => f.name === ds) || {}).args || []).find(a => a.name === "filter").type).name;
    const ft = await typeOf(filterType), fnames = new Set(ft.inputFields.map(x => x.name));
    const timeKey = ["datetime", "datetimeHour", "date"].find(k => fnames.has(k + "_geq"));
    const filter = {}; if (timeKey === "date") { filter.date_geq = from.toISOString().slice(0, 10); filter.date_leq = to.toISOString().slice(0, 10); } else if (timeKey) { filter[timeKey + "_geq"] = from.toISOString(); filter[timeKey + "_leq"] = to.toISOString(); }
    if (fnames.has("scriptName") && /workers/i.test(ds)) filter.scriptName = SCRIPT;
    const parts = [];
    // Cloudflare giới hạn 30–35 trường mỗi truy vấn: lấy hết sum và max, phân vị chỉ P50 và P99, bỏ avg
    let budget = 26;
    for (const g of ["sum", "max", "quantiles"]) {
      if (!F[g]) continue;
      const gt = await typeOf(F[g]); let nums = gt.fields.filter(f => /^(U?Int|Float|uint|int|float)/i.test(unwrap(f.type).name || "")).map(f => f.name);
      if (g === "quantiles") nums = nums.filter(n => /P(50|99)$/.test(n));
      nums = nums.filter(n => n !== "sampleInterval").slice(0, Math.max(0, budget)); budget -= nums.length;
      if (nums.length) parts.push(`${g}{${nums.join(" ")}}`);
    }
    const dimT = F.dimensions ? await typeOf(F.dimensions) : null, dims = dimT ? dimT.fields.map(f => f.name) : [];
    const dimSel = [process.env.HOURLY ? "datetimeHour" : "date", "scriptName", "actionType"].filter(d => dims.includes(d));
    const q = `query($a:String!,$f:${filterType}){viewer{accounts(filter:{accountTag:$a}){${ds}(limit:2000,filter:$f){${dimSel.length ? "dimensions{" + dimSel.join(" ") + "}" : ""} ${parts.join(" ")}}}}}`;
    const j = await gql(q, { a: ACC, f: filter });
    if (j.errors) { out.datasets[ds] = { error: j.errors.map(e => e.message).join("; ").slice(0, 300) }; continue; }
    out.datasets[ds] = { filter: Object.keys(filter), rows: j.data.viewer.accounts[0][ds] };
  }
  fs.writeFileSync("cf-usage.json", JSON.stringify(out, null, 1));
  // tóm tắt theo ngày
  const lines = ["# Tài nguyên Cloudflare thật, " + DAYS + " ngày đến " + out.at.slice(0, 16) + "Z", ""];
  for (const [ds, v] of Object.entries(out.datasets)) {
    lines.push("## " + ds);
    if (v.error) { lines.push("lỗi: " + v.error, ""); continue; }
    const byDay = {};
    for (const r of v.rows) {
      const d = (r.dimensions && (r.dimensions.date || r.dimensions.datetimeHour)) || "tất cả", k = d + (r.dimensions && r.dimensions.actionType ? " " + r.dimensions.actionType : "") + (r.dimensions && r.dimensions.scriptName ? " " + r.dimensions.scriptName : "");
      const x = byDay[k] = byDay[k] || {};
      for (const g of ["sum", "max", "avg", "quantiles"]) if (r[g]) for (const [f, val] of Object.entries(r[g])) { const key = g + "." + f; x[key] = g === "sum" ? (x[key] || 0) + (+val || 0) : Math.max(x[key] || 0, +val || 0); }
    }
    for (const k of Object.keys(byDay).sort()) lines.push("- " + k + ": " + Object.entries(byDay[k]).filter(([, val]) => val).map(([f, val]) => f + "=" + (Math.round(val * 100) / 100)).join(", "));
    lines.push("");
  }
  const txt = lines.join("\n"); console.log(txt);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, txt + "\n");
})().catch(e => { console.log("lỗi: " + (e && e.message || e)); process.exit(1); });
