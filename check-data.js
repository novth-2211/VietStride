/* VietStride: kiểm tra chất lượng dữ liệu trước khi xuất bản (chạy trong pages.yml, sau khi tải và cập nhật kho).
   Lỗi nặng → thoát mã 1, workflow dừng, trang đang chạy giữ nguyên bản cũ. Cảnh báo chỉ in ra log.
   So với bản đang xuất bản (đọc công khai từ trang) để không xuất bản dữ liệu cũ hơn hoặc kho bị cụt lịch sử.
   Dùng: node check-data.js   (biến môi trường: SITE_URL, GITHUB_EVENT_NAME do GitHub Actions đặt) */
"use strict";
const fs=require("fs"), path=require("path");
const {isTradingDay}=require("./market-brief.js");
const SITE=(process.env.SITE_URL||"https://vietstride.pages.dev").replace(/\/$/,"");
const DIR="data", errs=[], warns=[];
const bad=m=>errs.push(m), warn=m=>warns.push(m);
let cov=null;   // độ đủ của phiên cuối (mục 2)
const num=x=>typeof x==="number"&&isFinite(x);
const isoU=t=>new Date((+t+7*3600)*1000).toISOString().slice(0,10);
const vnNow=new Date(Date.now()+7*3600e3), today=vnNow.toISOString().slice(0,10), hm=vnNow.getUTCHours()*60+vnNow.getUTCMinutes();

function load(rel,required=true){
  const p=path.join(DIR,rel);
  if(!fs.existsSync(p)){ if(required) bad("thiếu tệp "+rel); return null; }
  const t=fs.readFileSync(p,"utf8");
  if(!t.trim()){ bad("tệp rỗng "+rel); return null; }
  try{ return JSON.parse(t.replace(/^﻿/,"")); }catch(e){ bad("tệp hỏng (không đọc được JSON) "+rel); return null; }
}
async function live(rel){ try{ const r=await fetch(SITE+"/data/"+rel,{signal:AbortSignal.timeout(30000)}); return r.ok?await r.json():null; }catch(e){ return null; } }

(async()=>{
  /* 1. danh sách mã, lịch phiên, chỉ số */
  const U=load("universe.json");
  let last=null;
  if(U){
    const st=U.stocks||[], D=U.dates||[];
    if(st.length<1300) bad(`universe.json chỉ có ${st.length} mã (cần từ 1.300)`);
    if(D.length<250) bad(`universe.json chỉ có ${D.length} phiên (cần từ 250)`);
    for(let i=1;i<D.length;i++) if(!(D[i]>D[i-1])){ bad("lịch phiên không tăng dần tại vị trí "+i); break; }
    last=D.length?isoU(D[D.length-1]):null;
    if(last&&last>today) bad("phiên cuối "+last+" nằm sau hôm nay");
    for(const k of ["VNINDEX","VN30","HNX","UPCOM"]){
      const X=U.indices&&U.indices[k];
      if(!X||!Array.isArray(X.c)){ bad("thiếu chỉ số "+k); continue; }
      if(X.c.length!==D.length) bad(`${k}: ${X.c.length} điểm, lịch có ${D.length} phiên`);
      const tail=X.c.slice(-20); if(!tail.every(x=>num(x)&&x>0)) bad(k+": có giá trị rỗng hoặc ≤ 0 trong 20 phiên cuối");
      const a=X.c[X.c.length-2], b=X.c[X.c.length-1]; if(num(a)&&num(b)&&Math.abs(b/a-1)>.08) bad(`${k}: phiên cuối thay đổi ${((b/a-1)*100).toFixed(1)}%, bất thường`);
    }
    const codes=new Set(st.map(s=>s.c)); if(codes.size!==st.length) warn(`universe.json có ${st.length-codes.size} mã trùng`);

    /* 2. giá từng mã (data/h-<chữ cái>.json) */
    const shards=fs.readdirSync(DIR).filter(f=>/^h-[A-Z0-9]+\.json$/.test(f));
    if(!shards.length) bad("không có tệp giá h-*.json");
    let n=0, emptyLast=0, jump=0, badArr=0; const act=[0,0,0,0,0,0];   // act[k]: số mã có khớp lệnh ở phiên thứ k tính từ cuối
    for(const f of shards){ const S=load(f); if(!S) continue;
      for(const c in S){ const s=S[c]; n++;
        if(!s||!Array.isArray(s.c)||!s.c.length||["o","h","l","v"].some(k=>!Array.isArray(s[k])||s[k].length!==s.c.length)){ badArr++; continue; }
        for(let k=0;k<6;k++){ const v=s.v[s.v.length-1-k]; if(num(v)&&v>0) act[k]++; }
        const x=s.c[s.c.length-1], y=s.c[s.c.length-2];
        if(!(num(x)&&x>0)) emptyLast++; else if(num(y)&&y>0&&Math.abs(x/y-1)>.35) jump++;
      } }
    if(n<st.length*.95) bad(`chỉ có giá của ${n}/${st.length} mã`);
    if(badArr>n*.01) bad(`${badArr} chuỗi giá sai cấu trúc`); else if(badArr) warn(`${badArr} chuỗi giá sai cấu trúc`);
    if(emptyLast>n*.02) bad(`${emptyLast} mã thiếu giá phiên cuối`); else if(emptyLast) warn(`${emptyLast} mã thiếu giá phiên cuối`);
    if(jump>n*.02) bad(`${jump} mã thay đổi quá 35% trong phiên cuối, nghi dữ liệu lỗi`); else if(jump) warn(`${jump} mã thay đổi quá 35% (thường do chia tách, phát hành)`);
    // độ đủ của phiên cuối: số mã có khớp lệnh so với trung vị 5 phiên trước (mã nguồn chưa cập nhật bị lấp giá cũ, khối lượng 0)
    const ref=act.slice(1).sort((a,b)=>a-b)[2]||0; cov={n:act[0],ref,r:ref?act[0]/ref:0};
    console.log(`Phiên cuối ${last}: ${act[0]} mã có khớp lệnh, trung vị 5 phiên trước ${ref} (${(cov.r*100).toFixed(0)}%)`);
  }

  /* 3. các tệp phụ của trang */
  for(const f of ["w5.json","fq.json","recs.json"]) load(f);
  const M=load("macro.json"); if(M&&!(M.com&&Object.keys(M.com).length)) warn("macro.json thiếu giá hàng hóa, tỷ giá");

  /* 4. kho dữ liệu theo thời điểm */
  const A=load("a/manifest.json");
  if(A){ if(!A.lastDate||!A.firstDate) bad("a/manifest.json thiếu firstDate/lastDate");
    // kho chỉ ghi phiên đã đóng cửa: khi bảng giá có phiên hôm nay (đang giao dịch hoặc vừa đóng), kho được chậm đúng một phiên
    const prevS=U&&U.dates&&U.dates.length>1?isoU(U.dates[U.dates.length-2]):null;
    if(last&&A.lastDate&&A.lastDate!==last&&!(last===today&&A.lastDate===prevS)) bad(`kho dữ liệu đến ${A.lastDate}, bảng giá đến ${last}: lệch nhau`); }

  /* 5. so với bản đang xuất bản */
  const [LU,LA]=await Promise.all([live("universe.json"),live("a/manifest.json")]);
  if(!LU||!LA) warn("không đọc được bản đang xuất bản để so sánh");
  if(LU&&U){ const l0=LU.dates&&LU.dates.length?isoU(LU.dates[LU.dates.length-1]):null;
    if(l0&&last&&last<l0) bad(`dữ liệu mới (đến ${last}) cũ hơn bản đang xuất bản (đến ${l0})`);
    if((U.stocks||[]).length<(LU.stocks||[]).length*.97) bad(`số mã giảm từ ${LU.stocks.length} xuống ${U.stocks.length}`); }
  if(LA&&A){ if(A.firstDate&&LA.firstDate&&A.firstDate>LA.firstDate) bad(`kho bị cụt lịch sử: bắt đầu ${A.firstDate}, bản cũ từ ${LA.firstDate}`);
    if(A.lastDate&&LA.lastDate&&A.lastDate<LA.lastDate) bad(`kho dữ liệu (${A.lastDate}) cũ hơn bản đang xuất bản (${LA.lastDate})`); }

  /* 6. lần chạy theo lịch sau giờ đóng cửa của ngày giao dịch phải có phiên hôm nay */
  if(process.env.GITHUB_EVENT_NAME==="schedule"&&isTradingDay(today)&&hm>=15*60+15&&last&&last!==today)
    bad(`lần chạy theo lịch ngày ${today} nhưng dữ liệu mới đến ${last} (nguồn chưa cập nhật phiên hôm nay); lần chạy sau sẽ thử lại`);

  for(const w of warns) console.log("Cảnh báo: "+w);
  if(errs.length){ for(const e of errs) console.log("::error::Kiểm tra dữ liệu: "+e); console.log(`Không xuất bản: ${errs.length} lỗi.`); return process.exit(1); }

  /* 7. dấu "đủ dữ liệu cuối ngày" (manifest.eod): lần chạy lại 16:30 chỉ bỏ qua khi bản đang xuất bản có dấu này của hôm nay.
     Điều kiện: sau 15:10 của ngày giao dịch, bảng giá và kho đều có phiên hôm nay, số mã có khớp lệnh ≥ 85% trung vị 5 phiên trước. */
  if(A){
    const eod=isTradingDay(today)&&hm>=15*60+10&&last===today&&A.lastDate===today&&cov&&cov.r>=.85;
    if(eod) A.eod=today; else if(LA&&LA.eod&&A.lastDate===LA.lastDate) A.eod=LA.eod; else delete A.eod;
    fs.writeFileSync(path.join(DIR,"a","manifest.json"),JSON.stringify(A));
    console.log(eod?`Đủ dữ liệu cuối ngày ${today}: lần chạy lại 16:30 sẽ bỏ qua`:`Chưa đánh dấu đủ dữ liệu cuối ngày ${today}`+(last===today&&cov?` (phiên hôm nay có ${(cov.r*100).toFixed(0)}% số mã khớp lệnh so với bình thường)`:""));
  }
  console.log(`Kiểm tra dữ liệu đạt: ${U.stocks.length} mã, phiên cuối ${last}, kho ${A.firstDate} → ${A.lastDate}${warns.length?", "+warns.length+" cảnh báo":""}.`);
})().catch(e=>{ console.log("::error::Kiểm tra dữ liệu bị lỗi: "+e.message); process.exit(1); });
