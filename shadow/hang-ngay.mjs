/* Chạy thử hằng ngày (shadow): lấy tin 24 giờ của HOSE, HNX, UPCoM, chấm bằng bộ đang chạy và bộ mới, ghi cạnh nhau.
   Không gửi cảnh báo, không ghi vào hệ thống thật, không dùng secret. PDF chỉ đọc cho tin HNX, UPCoM có tiêu đề không đủ nghĩa.
   node shadow/hang-ngay.mjs <thư mục ra>    biến: GIOI_HAN_PDF (số tin, mặc định 60), PHUT_PDF (mặc định 25) */
import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module"; import { pathToFileURL } from "node:url";
import * as E from "../scheduler/events.js";
const rq = createRequire(import.meta.url), P = rq("./phan-loai.js"), D = rq("./doc-pdf.js");
const UA = "Mozilla/5.0 (compatible; VietStride)", H = 3600e3, DAY = 24 * H, VN = 7 * H, TRANG = 10, nghi = ms => new Promise(r => setTimeout(r, ms));

/* mốc 21:30 giờ Việt Nam gần nhất đã qua: GitHub chạy trễ vẫn ra cùng một cửa sổ, không trùng và không hở giữa hai ngày */
export function cuaSo(now) { const d = Math.floor((now + VN) / DAY) * DAY - VN + 21.5 * H, den = d <= now ? d : d - DAY; return [den - DAY, den]; }
/* kết quả nằm ở kho công khai: bỏ tên người sau "ông", "bà"; tin giao dịch nội bộ, cổ đông lớn thì chỉ để link */
export const cheTen = t => String(t || "").replace(/(^|[^\p{L}])([Ôô]ng|ÔNG|[Bb]à|BÀ)(?:\s*[:/]?\s+\p{Lu}\p{L}*){2,}/gu, "$1$2 [tên]");
const ngayVN = t => new Date(t + VN).toISOString().slice(0, 10);

async function tai(url, o = {}, ms = 30000, max = 25e6) {
  let loi; for (let i = 0; i < 3; i++) { try {
    const r = await fetch(url, { ...o, headers: { "User-Agent": UA, ...(o.headers || {}) }, signal: AbortSignal.timeout(ms) });
    if (!r.ok) throw new Error("HTTP " + r.status); if (+r.headers.get("content-length") > max) { loi = new Error("file qua lon"); break; }
    const b = Buffer.from(await r.arrayBuffer()); if (b.length > max) throw new Error("file qua lon"); return b;
  } catch (e) { loi = e; await nghi(1500 * (i + 1)); } } throw loi;
}
const NGUON = { hnx: "NextPageTinCPNY_CBTCPH", upcom: "NextPageTCPHUpCoM", hnxs: "NextPageTinCPNY" };
async function layNguon(s, tu, den) {
  const L = [], kq = { nguon: s, loi: null, cat: false };
  try { for (let p = 1; ; p++) {
    const M = s === "hose" ? E.parseHose(JSON.parse(await tai(`https://api.hsx.vn/n/api/v1/1/news/securitiesType/1?pageIndex=${p}&pageSize=50&startDate=${ngayVN(tu)}&endDate=${ngayVN(den)}`)))
      : E.parseHnx((await tai("https://www.hnx.vn/ModuleArticles/ArticlesCPEtfs/" + NGUON[s], { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8", "X-Requested-With": "XMLHttpRequest" },
        body: `pNumPage=${p}&pAction=0&pNhomTin=&pTieuDeTin=&pMaChungKhoan=&pFromDate=&pToDate=&pOrderBy=&pNumRecord=50` })).toString("utf8"), s);
    if (!M) throw new Error("khong doc duoc danh sach"); const moi = M.filter(x => !L.some(y => y.id === x.id)); L.push(...moi);
    if (!moi.length || (s === "hose" ? M.length < 50 : M.every(x => Date.parse(x.pub) < tu))) break; if (p === TRANG) { kq.cat = true; break; }
  } } catch (e) { kq.loi = String(e.message || e).slice(0, 120); }
  const T = L.filter(x => { const t = Date.parse(x.pub); return t >= tu && t < den && !/Số liệu Quản lý/i.test(x.title); }); return { ...kq, so: T.length, T };
}
async function docPdf(x) {
  const h = (await tai(`https://www.hnx.vn/vi-vn/m-tin-tuc-hnx/tintuc-${x.id}-1.html`)).toString("utf8");
  const U = [...new Set([...h.matchAll(/href="(https:\/\/owa\.hnx\.vn\/[^"]+\.pdf)"/gi)].map(m => m[1].replace(/&amp;/g, "&")))].slice(0, 2), F = []; let loi = U.length ? null : "khong-co-file";
  for (const u of U) { let v; try { v = encodeURI(decodeURI(u)); } catch { v = encodeURI(u); } try { F.push(await tai(v, {}, 100000)); } catch (e) { loi = "khong-tai-duoc: " + String(e.message).slice(0, 60); } }
  return F.length ? D.docTin(F, x) : { loi, ms: 0, sau: null };
}

async function chay(ra) {
  const [tu, den] = cuaSo(Date.now()), ngay = ngayVN(den), N = await Promise.all(["hose", ...Object.keys(NGUON)].map(s => layNguon(s, tu, den)));
  const X = [...new Map(N.flatMap(n => n.T).map(x => [(x.s === "hose" ? "hose:" : "hnx:") + x.id, x])).values()];
  const R = X.map(x => { const c = E.classify(x), m = P.phanLoai(x); return { ngay, s: x.s, id: x.id, code: x.code, pub: x.pub, url: x.url, title: ["noi-bo", "co-dong-lon"].includes(m.nhom) ? "(giao dịch nội bộ hoặc cổ đông lớn, xem link)" : cheTen(x.title), x, cu: { prio: c.prio, type: c.type }, tieuDe: m, moi: { prio: m.prio, nhom: m.nhom, buoc: m.buoc, tu: "tieu-de" }, pdf: null }; });
  const han = Date.now() + (+process.env.PHUT_PDF || 25) * 60e3, Q = R.filter(r => r.s !== "hose" && r.tieuDe.canDoc), max = +(process.env.GIOI_HAN_PDF ?? 60); let da = 0;
  const w = async () => { for (let r; (r = Q.shift());) { if (da >= max || Date.now() > han) { r.pdf = { loi: "het-han-muc" }; continue; } da++; let k; try { k = await docPdf(r.x); } catch (e) { k = { loi: String(e.message || e).slice(0, 100) }; }
    r.pdf = { loi: k.loi, ms: k.ms, v: k.v, cach: k.cach, tinCay: k.tinCayOcr, y: (k.y || []).map(y => ({ ...y, s: cheTen(y.s) })), so: k.so }; if (k.sau && k.sau.tu === "van-ban") r.moi = { prio: k.sau.prio, nhom: k.sau.nhom, buoc: k.sau.buoc, tu: "van-ban", bangChung: cheTen(k.sau.bangChung) }; } };
  await Promise.all([w(), w(), w()]);
  const dem = f => R.filter(f).length, co = R.filter(r => r.pdf), doc = co.filter(r => !r.pdf.loi && r.pdf.y && r.pdf.y.length), lech = R.filter(r => r.cu.prio !== r.moi.prio), HOSE = dem(r => r.s === "hose" && r.tieuDe.canDoc);
  const tt = { ngay, tu: new Date(tu).toISOString(), den: new Date(den).toISOString(), ban: { phanLoai: P.VER, docPdf: D.VER }, nguon: N.map(({ T, ...n }) => n), tong: R.length, p1Cu: dem(r => r.cu.prio === "P1"), p1Moi: dem(r => r.moi.prio === "P1"), p1Chung: dem(r => r.cu.prio === "P1" && r.moi.prio === "P1"), lechMuc: lech.length, pdfCan: co.length, pdfDoc: doc.length, hoseChuaCoPdf: HOSE };
  fs.mkdirSync(ra, { recursive: true }); fs.writeFileSync(path.join(ra, "ket-qua.jsonl"), R.map(({ x, ...r }) => JSON.stringify(r)).join("\n") + "\n"); fs.writeFileSync(path.join(ra, "tom-tat.json"), JSON.stringify(tt, null, 1));
  const o = s => String(s ?? "").replace(/[|\r\n<>`\[\]]/g, " ").slice(0, 160), g = { P1: 0, P2: 1, P3: 2 }, hang = r => `| ${o(r.code)} | ${o(r.title)} | ${r.cu.prio} | ${r.moi.prio} ${r.moi.nhom} | ${r.moi.tu === "van-ban" ? "PDF: " + o(r.moi.bangChung) : "tiêu đề"} | [tin](${r.url}) |`;
  const L1 = lech.filter(r => r.cu.prio === "P1" || r.moi.prio === "P1").sort((a, b) => g[a.moi.prio] - g[b.moi.prio]);
  const md = [`# Chạy thử bộ phân loại, ${ngay}`, "", `Tin đăng trong 24 giờ đến 21:30 ngày ${ngay}. Đây là so sánh hai bộ, chưa phải độ đúng: cần người đọc chấm.`, "", "| Nguồn | Số tin | Ghi chú |", "|---|---|---|", ...tt.nguon.map(n => `| ${n.nguon} | ${n.so} | ${n.loi ? "LỖI: " + o(n.loi) : n.cat ? "danh sách bị cắt" : ""} |`), "",
    `- Tổng ${tt.tong} tin, khác mức ${tt.lechMuc}.`, `- P1: bộ cũ ${tt.p1Cu}, bộ mới ${tt.p1Moi}, trùng nhau ${tt.p1Chung}.`, `- PDF: cần đọc ${tt.pdfCan}, lấy được nội dung ${tt.pdfDoc}. HOSE có ${HOSE} tin cần đọc nhưng chưa có nguồn PDF.`, "", `## Khác nhau ở P1 (${L1.length})`, "", "| Mã | Tiêu đề | Cũ | Mới | Căn cứ | Link |", "|---|---|---|---|---|---|", ...L1.map(hang), ""].join("\n");
  fs.writeFileSync(path.join(ra, "bao-cao.md"), md); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
  console.log(JSON.stringify(tt)); for (const r of lech) console.log("LECH", r.s, r.id, r.code, r.cu.prio, "->", r.moi.prio, r.moi.nhom, r.moi.tu); for (const r of co) console.log("PDF", r.id, r.code, r.pdf.loi || "ok", (r.pdf.ms || 0) + "ms");
  /* đủ để đọc lại và chấm tay từ log, không phải tải artifact */
  for (const r of R) if (r.pdf || r.cu.prio === "P1" || r.moi.prio === "P1") console.log("CHAM", JSON.stringify([r.s, r.id, r.code, r.title, r.cu.prio, r.moi.prio, r.moi.nhom, r.moi.tu, ((r.pdf && r.pdf.y) || []).slice(0, 5).map(y => y.loai + ": " + y.s.slice(0, 220))]));
  if (tt.nguon.some(n => n.loi)) { console.error("Có nguồn lỗi, kết quả hôm nay thiếu"); process.exitCode = 1; }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await chay(process.argv[2] || "ra");
