/* VietStride: chống ghi đè dữ liệu và khôi phục bản hợp lệ gần nhất khi xuất bản lên Cloudflare Pages.
   Mỗi workflow xuất bản (pages.yml, fc-backlog.yml) gọi 3 lần:
     PHASE=base : đầu job, trước khi chép hoặc tải dữ liệu: ghi lại phiên bản đang xuất bản (mốc gốc của lần chạy).
     PHASE=pre  : ngay trước khi xuất bản (sau check-data.js và bước gom _site):
                  - phiên bản trên trang phải vẫn là mốc gốc: nếu lần chạy khác đã xuất bản trong lúc này thì dừng,
                    vì dữ liệu của lần này dựng trên bản cũ hơn (chống ghi đè dữ liệu mới bằng dữ liệu cũ);
                  - dữ liệu sắp xuất bản không được lùi so với bản đang xuất bản: lastDate, firstDate, phiên cuối bảng giá,
                    số tệp kho, số báo cáo PDF đã xử lý và số bản ghi báo cáo;
                  - ghi phiên bản mới (manifest.pub: id, n tăng dần, lần chạy, commit) và mã bản triển khai đang chạy (để khôi phục).
     PHASE=post : sau khi xuất bản: chờ trang phục vụ đúng phiên bản mới, kiểm tra tệp chính đọc được và khớp bản vừa gom.
                  Không đạt (hoặc FORCE_ROLLBACK=1 khi kiểm thử) → khôi phục bản triển khai trước đó qua Cloudflare API,
                  chờ trang trở lại phiên bản cũ rồi báo lỗi.
   Biến môi trường: SITE_URL, SITE_DIR (_site), ALERT_TOKEN (đọc tiến độ PDF), CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID, PROJECT,
   RUN_MODE (ghi vào phiên bản), FORCE_ROLLBACK; GitHub đặt GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT, GITHUB_WORKFLOW, GITHUB_SHA, RUNNER_TEMP. */
"use strict";
const fs=require("fs"), path=require("path");
const SITE=(process.env.SITE_URL||"https://vietstride.pages.dev").replace(/\/$/,"");
const SITE_DIR=process.env.SITE_DIR||"_site";
const TMP=process.env.RUNNER_TEMP||require("os").tmpdir();
const BASE_F=path.join(TMP,"vs-base.json"), PRE_F=path.join(TMP,"vs-pre.json");
const isoU=t=>new Date((+t+7*3600)*1000).toISOString().slice(0,10);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

/* định danh phiên bản: manifest.pub.id; bản cũ chưa có pub thì dùng thời điểm cập nhật kho */
const idOf=m=>m?(m.pub&&m.pub.id?m.pub.id:"cu:"+(m.updated||"?")):null;
/* tiến độ PDF lớn nhất giữa hai chế độ (hằng ngày, tồn đọng) */
function fcOf(stat){
  if(!stat) return null; let done=0, records=0;
  for(const k of ["daily","backlog"]){ const t=stat[k]&&stat[k].total; if(t){ done=Math.max(done,t.done||0); records=Math.max(records,t.records||0); } }
  return {done,records};
}
/* ảnh chụp các chỉ số phiên bản từ manifest, universe, fc/stat */
function snap(man,uni,stat){
  if(!man) return null;
  return {id:idOf(man),n:man.pub&&man.pub.n||0,updated:man.updated||null,lastDate:man.lastDate||null,firstDate:man.firstDate||null,eod:man.eod||null,
    files:man.files?Object.keys(man.files).length:0,pit:man.pit&&typeof man.pit.points==="number"?man.pit.points:null,uLast:uni&&uni.dates&&uni.dates.length?isoU(uni.dates[uni.dates.length-1]):null,fc:fcOf(stat)};
}
/* so sánh: base = lúc bắt đầu, live = trên trang lúc sắp xuất bản, next = bản sắp xuất bản. Trả danh sách lỗi. */
function compare(base,live,next){
  const E=[];
  if(!next) return ["không đọc được dữ liệu sắp xuất bản"];
  if(!live) return ["không đọc được phiên bản đang xuất bản, không thể bảo đảm không ghi đè"];
  if(base&&base.id!==live.id) E.push(`trang đã được xuất bản bởi lần chạy khác trong lúc chạy (mốc gốc ${base.id}, hiện tại ${live.id}); dữ liệu của lần này dựng trên bản cũ hơn nên không xuất bản`);
  if(live.lastDate&&next.lastDate&&next.lastDate<live.lastDate) E.push(`kho dữ liệu lùi: ${next.lastDate} < ${live.lastDate}`);
  if(live.firstDate&&next.firstDate&&next.firstDate>live.firstDate) E.push(`kho bị cụt lịch sử: bắt đầu ${next.firstDate}, bản đang xuất bản từ ${live.firstDate}`);
  if(live.uLast&&next.uLast&&next.uLast<live.uLast) E.push(`bảng giá lùi: phiên cuối ${next.uLast} < ${live.uLast}`);
  if(live.files&&next.files<live.files*.97) E.push(`số tệp kho giảm từ ${live.files} xuống ${next.files}`);
  if(live.fc&&next.fc){
    if(next.fc.done<live.fc.done) E.push(`tiến độ xử lý PDF lùi: ${next.fc.done} < ${live.fc.done} báo cáo đã xử lý`);
    if(next.fc.records<live.fc.records) E.push(`số bản ghi báo cáo giảm: ${next.fc.records} < ${live.fc.records}`);
  }
  if(live.pit!=null&&(next.pit==null||next.pit<live.pit)) E.push(`kho theo thời điểm vĩ mô (a/pit) giảm: ${next.pit==null?"không có":next.pit} < ${live.pit} phiên bản`);
  if(live.eod&&next.lastDate===live.lastDate&&next.eod!==live.eod) E.push(`mất dấu đủ dữ liệu cuối ngày ${live.eod} của bản đang xuất bản`);
  return E;
}

async function get(rel,auth){
  const h={}; if(auth){ if(!/^https:\/\/([a-z0-9-]+\.)*vietstride\.pages\.dev$/.test(SITE)) return null; if(!process.env.ALERT_TOKEN) return null; h.Authorization="Bearer "+process.env.ALERT_TOKEN; }
  try{ const r=await fetch(SITE+"/"+rel+(rel.includes("?")?"&":"?")+"r="+Date.now(),{headers:h,cache:"no-store",signal:AbortSignal.timeout(30000)}); return r.ok?r:null; }catch(e){ return null; }
}
/* so kho theo thời điểm theo định danh: mỗi chuỗi, kỳ, phiên bản của bản đang xuất bản phải còn nguyên (giá trị, thời điểm thấy) */
function pitDiff(oldPit,newPit){
  const E=[]; if(!oldPit||!oldPit.s) return E; if(!newPit||!newPit.s) return ["không có kho theo thời điểm trong bản sắp xuất bản"];
  const eq=(a,b)=>a===b||(typeof a==="number"&&typeof b==="number"&&Math.abs(a-b)<=1e-9*Math.max(1,Math.abs(a)));
  for(const [id,P] of Object.entries(oldPit.s)){ const N=newPit.s[id]; if(!N){ E.push("mất chuỗi "+id); continue; }
    for(const [per,V] of Object.entries(P)){ const W=N[per]; if(!W){ E.push(`mất kỳ ${id} ${per}`); continue; }
      if(W.length<V.length){ E.push(`giảm phiên bản ${id} ${per}`); continue; }
      for(let i=0;i<V.length;i++) if(!eq(V[i][0],W[i][0])||V[i][1]!==W[i][1]){ E.push(`phiên bản ${i+1} của ${id} ${per} bị sửa`); break; } } }
  return E;
}
const getJ=async(rel,auth)=>{ const r=await get(rel,auth); try{ return r?await r.json():null; }catch(e){ return null; } };
async function liveSnap(){
  const [m,u,s]=await Promise.all([getJ("data/a/manifest.json"),getJ("data/universe.json"),getJ("data/a/fc/stat.json",true)]);
  return snap(m,u,s);
}
const rd=f=>{ try{ return JSON.parse(fs.readFileSync(f,"utf8").replace(/^﻿/,"")); }catch(e){ return null; } };

/* Cloudflare Pages API: bản triển khai đang chạy ở production, khôi phục */
async function cf(p,method="GET"){
  const acc=process.env.CLOUDFLARE_ACCOUNT_ID, tok=process.env.CLOUDFLARE_API_TOKEN, prj=process.env.PROJECT||"vietstride";
  if(!acc||!tok) throw new Error("thiếu CLOUDFLARE_ACCOUNT_ID hoặc CLOUDFLARE_API_TOKEN");
  const r=await fetch(`https://api.cloudflare.com/client/v4/accounts/${acc}/pages/projects/${prj}${p}`,{method,headers:{Authorization:"Bearer "+tok,"Content-Type":"application/json"},signal:AbortSignal.timeout(60000)});
  const j=await r.json().catch(()=>({})); if(!r.ok||j.success===false) throw new Error(`Cloudflare API ${method} ${p}: HTTP ${r.status} ${JSON.stringify(j.errors||[]).slice(0,300)}`);
  return j.result;
}
const out=(k,v)=>{ if(process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT,`${k}=${v}\n`); };
const fail=m=>{ console.log("::error::Chống ghi đè: "+m); process.exitCode=1; };

async function base(){
  const L=await liveSnap();
  if(!L) return fail("không đọc được phiên bản đang xuất bản lúc bắt đầu");
  fs.writeFileSync(BASE_F,JSON.stringify(L));
  console.log(`Mốc gốc: phiên bản ${L.id} (số ${L.n}), kho đến ${L.lastDate}, bảng giá đến ${L.uLast}, PDF đã xử lý ${L.fc?L.fc.done:"?"}, ${L.files} tệp kho`);
}
async function pre(){
  const B=rd(BASE_F); if(!B) return fail("không có mốc gốc (bước PHASE=base chưa chạy)");
  const L=await liveSnap();
  const mf=path.join(SITE_DIR,"data","a","manifest.json"), man=rd(mf);
  const N=snap(man,rd(path.join(SITE_DIR,"data","universe.json")),rd(path.join(SITE_DIR,"data","a","fc","stat.json")));
  console.log(`Trên trang: ${L&&L.id} (số ${L&&L.n}), kho đến ${L&&L.lastDate}, bảng giá đến ${L&&L.uLast}, PDF ${L&&L.fc?L.fc.done+"/"+L.fc.records:"?"}`);
  console.log(`Sắp xuất bản: kho đến ${N&&N.lastDate}, bảng giá đến ${N&&N.uLast}, PDF ${N&&N.fc?N.fc.done+"/"+N.fc.records:"?"}, ${N&&N.files} tệp kho`);
  if(L&&!L.fc) console.log("Cảnh báo: không đọc được tiến độ PDF trên trang (thiếu khóa đọc), bỏ qua so sánh tiến độ PDF");
  const E=compare(B,L,N);
  /* Giai đoạn 2B: kho theo thời điểm so theo định danh bản ghi (chuỗi, kỳ, từng phiên bản), không chỉ theo tổng số điểm */
  if(L&&L.pit!=null){ const lp=await getJ("data/a/pit/macro.json"), np=rd(path.join(SITE_DIR,"data","a","pit","macro.json"));
    if(!lp) E.push("không đọc được kho theo thời điểm (a/pit/macro.json) trên trang để so theo định danh bản ghi");
    else{ const D=pitDiff(lp,np); if(D.length) E.push(`kho theo thời điểm mất hoặc bị sửa ${D.length} bản ghi cũ: ${D.slice(0,5).join("; ")}`);
      else console.log("Kho theo thời điểm: mọi bản ghi trên trang còn nguyên trong bản sắp xuất bản (so theo chuỗi, kỳ, phiên bản)"); } }
  if(E.length){ for(const e of E) fail(e); console.log("Không xuất bản: trang giữ nguyên phiên bản "+(L&&L.id)); return; }
  const id=`${process.env.GITHUB_RUN_ID||"local"}.${process.env.GITHUB_RUN_ATTEMPT||1}`;
  man.pub={id,n:(L.n||0)+1,at:new Date().toISOString(),wf:process.env.GITHUB_WORKFLOW||"",mode:process.env.RUN_MODE||"",sha:(process.env.GITHUB_SHA||"").slice(0,7),prev:L.id};
  fs.writeFileSync(mf,JSON.stringify(man));
  let dep=null;
  try{ const p=await cf(""); dep=p&&p.canonical_deployment&&p.canonical_deployment.id||null; }catch(e){ console.log("Cảnh báo: không lấy được bản triển khai đang chạy ("+e.message+"); nếu kiểm tra sau xuất bản lỗi sẽ không tự khôi phục được"); }
  fs.writeFileSync(PRE_F,JSON.stringify({id,prevId:L.id,prevN:L.n,dep}));
  out("pub",id); if(dep) out("prev_deploy",dep);
  console.log(`Đạt: không ghi đè, không lùi dữ liệu. Phiên bản mới ${id} (số ${man.pub.n}); bản triển khai để khôi phục: ${dep||"không có"}`);
}
async function waitFor(want,sec){
  for(let t=0;t<sec;t+=5){ const m=await getJ("data/a/manifest.json"); if(m&&idOf(m)===want) return m; await sleep(5000); }
  return null;
}
async function post(){
  const P=rd(PRE_F); if(!P) return fail("không có thông tin bước PHASE=pre");
  const E=[];
  const m=await waitFor(P.id,150);
  if(!m) E.push(`sau 150 giây trang vẫn chưa phục vụ phiên bản ${P.id}`);
  else{
    const lu=await getJ("data/universe.json"), nu=rd(path.join(SITE_DIR,"data","universe.json"));
    const ld=lu&&lu.dates&&lu.dates.length?isoU(lu.dates[lu.dates.length-1]):null, nd=nu&&nu.dates&&nu.dates.length?isoU(nu.dates[nu.dates.length-1]):null;
    if(!lu) E.push("không đọc được data/universe.json trên trang"); else if(ld!==nd) E.push(`bảng giá trên trang đến ${ld}, bản vừa xuất bản đến ${nd}`);
    /* tên miền chính có thể phục vụ tệp tĩnh mới chậm hơn manifest vài chục giây: so lại tối đa 180 giây rồi mới kết luận */
    let FE=[];
    for(let t=0;t<=180;t+=15){
      FE=[];
      for(const f of ["index.html","app.js","model.js","signals.js","quarantine.js"]){
        const r=await get(f); if(!r){ FE.push("không tải được "+f); continue; }
        if(f!=="index.html"){ const a=await r.text(), b=fs.readFileSync(path.join(SITE_DIR,f),"utf8"); if(a.length!==b.length) FE.push(`${f} trên trang (${a.length} ký tự) khác bản vừa gom (${b.length})`); }
      }
      if(!FE.length){ if(t) console.log(`Mã nguồn trên trang khớp bản vừa gom sau ${t} giây`); break; }
      if(t<180){ console.log(`Chờ tên miền chính phục vụ mã nguồn mới (${FE.join("; ")})…`); await sleep(15000); }
    }
    E.push(...FE);
  }
  if(process.env.FORCE_ROLLBACK==="1") E.push("FORCE_ROLLBACK=1: giả lập kiểm tra sau xuất bản không đạt (kiểm thử khôi phục)");
  if(!E.length){ console.log(`Kiểm tra sau xuất bản đạt: trang phục vụ phiên bản ${P.id}, bảng giá và mã nguồn khớp bản vừa gom`); return; }
  for(const e of E) fail(e);
  if(!P.dep) return fail("không có mã bản triển khai trước để khôi phục; cần khôi phục tay trong Cloudflare Pages");
  console.log(`Khôi phục bản triển khai trước (${P.dep}, phiên bản ${P.prevId})…`);
  try{ await cf(`/deployments/${P.dep}/rollback`,"POST"); }catch(e){ return fail("khôi phục lỗi: "+e.message); }
  const back=await waitFor(P.prevId,150);
  if(back) console.log(`Đã khôi phục: trang phục vụ lại phiên bản ${P.prevId} (kho đến ${back.lastDate})`);
  else fail(`đã gửi lệnh khôi phục nhưng sau 150 giây trang chưa trở lại phiên bản ${P.prevId}`);
}

if(require.main===module){
  const ph=process.env.PHASE;
  (ph==="base"?base():ph==="pre"?pre():ph==="post"?post():Promise.resolve(fail("PHASE phải là base, pre hoặc post")))
    .catch(e=>fail("lỗi: "+(e&&e.message||e)));
}
module.exports={compare,snap,idOf,fcOf,pitDiff};
