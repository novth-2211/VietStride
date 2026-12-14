/* VietStride: kiểm tra chất lượng dữ liệu trước khi xuất bản (chạy trong pages.yml và fc-backlog.yml, ngay trước khi gom và xuất bản).
   Lỗi nặng → thoát mã 1, workflow dừng, trang đang chạy giữ nguyên bản cũ. Cảnh báo chỉ in ra log.
   So với bản đang xuất bản (đọc công khai từ trang) để không xuất bản dữ liệu cũ hơn hoặc kho bị cụt lịch sử.

   CHECK_MODE quyết định cổng cuối ngày, KHÔNG phụ thuộc cách kích hoạt (lịch GitHub, bộ hẹn giờ Worker, bấm tay, đẩy code):
     data : lần chạy tải dữ liệu thị trường mới (full, refresh, retry). Ngày giao dịch từ 15:15 phải qua cổng cuối ngày (mục 6):
            phiên hôm nay có trong bảng giá, kho và cả 4 chỉ số; chỉ số có khối lượng và thay đổi so với phiên trước;
            số mã có khớp lệnh ≥ 85% trung vị 5 phiên trước (toàn thị trường và từng sàn); rổ VN30 đủ giá.
     copy : lần chạy không tải dữ liệu thị trường (code = chỉ đổi giao diện, fc-backlog = chỉ thêm kết quả đọc PDF):
            dữ liệu chép từ trang phải trùng phiên với bản đang xuất bản; không được ghi dấu đủ dữ liệu cuối ngày mới.
   Dùng: node check-data.js   (biến môi trường: CHECK_MODE, SITE_URL; DATA_DIR và VS_NOW chỉ dùng khi kiểm thử) */
"use strict";
const fs=require("fs"), path=require("path");
const {isTradingDay}=require("./market-brief.js");
const SITE=(process.env.SITE_URL||"https://vietstride.pages.dev").replace(/\/$/,"");
const DIR=process.env.DATA_DIR||"data", MODE=(process.env.CHECK_MODE||"data").toLowerCase(), errs=[], warns=[];
if(!["data","copy"].includes(MODE)){ console.log("::error::CHECK_MODE phải là data hoặc copy, nhận được: "+MODE); process.exit(1); }
const bad=m=>errs.push(m), warn=m=>warns.push(m);
let cov=null;   // độ đủ của phiên cuối (mục 2)
const num=x=>typeof x==="number"&&isFinite(x);
const isoU=t=>new Date((+t+7*3600)*1000).toISOString().slice(0,10);
const NOW=process.env.VS_NOW?Date.parse(process.env.VS_NOW):Date.now();
const vnNow=new Date(NOW+7*3600e3), today=vnNow.toISOString().slice(0,10), hm=vnNow.getUTCHours()*60+vnNow.getUTCMinutes();
const EOD_FROM=15*60+15, COV_MIN=.85;
const med=a=>{ const s=a.slice().sort((x,y)=>x-y); return s.length?s[Math.floor((s.length-1)/2)]:0; };

function load(rel,required=true){
  const p=path.join(DIR,rel);
  if(!fs.existsSync(p)){ if(required) bad("thiếu tệp "+rel); return null; }
  const t=fs.readFileSync(p,"utf8");
  if(!t.trim()){ bad("tệp rỗng "+rel); return null; }
  try{ return JSON.parse(t.replace(/^﻿/,"")); }catch(e){ bad("tệp hỏng (không đọc được JSON) "+rel); return null; }
}
async function live(rel){ try{ const r=await fetch(SITE+"/data/"+rel+"?r="+Date.now(),{signal:AbortSignal.timeout(30000)}); return r.ok?await r.json():null; }catch(e){ return null; } }

(async()=>{
  console.log(`Chế độ kiểm tra: ${MODE}${MODE==="data"?" (tải dữ liệu mới)":" (chép dữ liệu trên trang, chỉ đổi giao diện hoặc kết quả đọc PDF)"}; giờ VN ${today} ${String(Math.floor(hm/60)).padStart(2,"0")}:${String(hm%60).padStart(2,"0")}`);
  /* 1. danh sách mã, lịch phiên, chỉ số */
  const U=load("universe.json");
  let last=null, D=[], st=[];
  const IX={};   // tình trạng phiên cuối của từng chỉ số (dùng cho cổng cuối ngày)
  if(U){
    st=U.stocks||[]; D=U.dates||[];
    if(st.length<1300) bad(`universe.json chỉ có ${st.length} mã (cần từ 1.300)`);
    if(D.length<250) bad(`universe.json chỉ có ${D.length} phiên (cần từ 250)`);
    for(let i=1;i<D.length;i++) if(!(D[i]>D[i-1])){ bad("lịch phiên không tăng dần tại vị trí "+i); break; }
    last=D.length?isoU(D[D.length-1]):null;
    if(last&&last>today) bad("phiên cuối "+last+" nằm sau hôm nay");
    if(last&&!isTradingDay(last)) bad("phiên cuối "+last+" không phải ngày giao dịch (cuối tuần hoặc ngày nghỉ)");
    for(const k of ["VNINDEX","VN30","HNX","UPCOM"]){
      const X=U.indices&&U.indices[k];
      if(!X||!Array.isArray(X.c)){ bad("thiếu chỉ số "+k); continue; }
      if(X.c.length!==D.length) bad(`${k}: ${X.c.length} điểm, lịch có ${D.length} phiên`);
      const tail=X.c.slice(-20); if(!tail.every(x=>num(x)&&x>0)) bad(k+": có giá trị rỗng hoặc ≤ 0 trong 20 phiên cuối");
      const a=X.c[X.c.length-2], b=X.c[X.c.length-1]; if(num(a)&&num(b)&&Math.abs(b/a-1)>.08) bad(`${k}: phiên cuối thay đổi ${((b/a-1)*100).toFixed(1)}%, bất thường`);
      const n=X.c.length, v=Array.isArray(X.v)?X.v:[];
      IX[k]={d:Array.isArray(X.t)&&X.t.length?isoU(X.t[X.t.length-1]):last, c:b, c0:a, v:v[n-1], v0:v[n-2]};
    }
    const codes=new Set(st.map(s=>s.c)); if(codes.size!==st.length) warn(`universe.json có ${st.length-codes.size} mã trùng`);

    /* 2. giá từng mã (data/h-<chữ cái>.json) */
    const shards=fs.readdirSync(DIR).filter(f=>/^h-[A-Z0-9]+\.json$/.test(f));
    if(!shards.length) bad("không có tệp giá h-*.json");
    const floorOf=new Map(st.map(s=>[s.c,s.f])), vn30=new Set(st.filter(s=>s.x==="VN30").map(s=>s.c));
    let n=0, emptyLast=0, jump=0, badArr=0, vn30ok=0;
    const act=[0,0,0,0,0,0], actF={};   // act[k]: số mã có khớp lệnh ở phiên thứ k tính từ cuối (toàn thị trường, từng sàn)
    for(const f of shards){ const S=load(f); if(!S) continue;
      for(const c in S){ const s=S[c]; n++;
        if(!s||!Array.isArray(s.c)||!s.c.length||["o","h","l","v"].some(k=>!Array.isArray(s[k])||s[k].length!==s.c.length)){ badArr++; continue; }
        const fl=floorOf.get(c)||"?", af=actF[fl]=actF[fl]||[0,0,0,0,0,0];
        for(let k=0;k<6;k++){ const v=s.v[s.v.length-1-k]; if(num(v)&&v>0){ act[k]++; af[k]++; } }
        const x=s.c[s.c.length-1], y=s.c[s.c.length-2];
        if(!(num(x)&&x>0)) emptyLast++; else if(num(y)&&y>0&&Math.abs(x/y-1)>.35) jump++;
        if(vn30.has(c)&&num(x)&&x>0&&num(s.v[s.v.length-1])&&s.v[s.v.length-1]>0) vn30ok++;
      } }
    if(n<st.length*.95) bad(`chỉ có giá của ${n}/${st.length} mã`);
    if(badArr>n*.01) bad(`${badArr} chuỗi giá sai cấu trúc`); else if(badArr) warn(`${badArr} chuỗi giá sai cấu trúc`);
    if(emptyLast>n*.02) bad(`${emptyLast} mã thiếu giá phiên cuối`); else if(emptyLast) warn(`${emptyLast} mã thiếu giá phiên cuối`);
    if(jump>n*.02) bad(`${jump} mã thay đổi quá 35% trong phiên cuối, nghi dữ liệu lỗi`); else if(jump) warn(`${jump} mã thay đổi quá 35% (thường do chia tách, phát hành)`);
    // độ đủ của phiên cuối: số mã có khớp lệnh so với trung vị 5 phiên trước (mã nguồn chưa cập nhật bị lấp giá cũ, khối lượng 0)
    const ref=med(act.slice(1));
    cov={n:act[0],ref,r:ref?act[0]/ref:0,fl:{},vn30:{ok:vn30ok,n:vn30.size}};
    for(const fl of ["HOSE","HNX","UPCOM"]){ const a=actF[fl]||[0,0,0,0,0,0], rf=med(a.slice(1)); cov.fl[fl]={n:a[0],ref:rf,r:rf?a[0]/rf:0}; }
    console.log(`Phiên cuối ${last}: ${act[0]} mã có khớp lệnh, trung vị 5 phiên trước ${ref} (${(cov.r*100).toFixed(0)}%); `+
      Object.entries(cov.fl).map(([k,o])=>`${k} ${o.n}/${o.ref} (${(o.r*100).toFixed(0)}%)`).join(", ")+`; VN30 đủ giá ${vn30ok}/${vn30.size}`);
  }

  /* 3. các tệp phụ của trang */
  for(const f of ["w5.json","fq.json","recs.json"]) load(f);
  const M=load("macro.json"); if(M&&!(M.com&&Object.keys(M.com).length)) warn("macro.json thiếu giá hàng hóa, tỷ giá");

  /* 4. kho dữ liệu theo thời điểm */
  const A=load("a/manifest.json");
  if(A){ if(!A.lastDate||!A.firstDate) bad("a/manifest.json thiếu firstDate/lastDate");
    // kho chỉ ghi phiên đã đóng cửa: khi bảng giá có phiên hôm nay (đang giao dịch hoặc vừa đóng), kho được chậm đúng một phiên
    const prevS=D.length>1?isoU(D[D.length-2]):null;
    if(last&&A.lastDate&&A.lastDate!==last&&!(last===today&&A.lastDate===prevS)) bad(`kho dữ liệu đến ${A.lastDate}, bảng giá đến ${last}: lệch nhau`); }

  /* 5. so với bản đang xuất bản */
  const [LU,LA]=await Promise.all([live("universe.json"),live("a/manifest.json")]);
  let l0=null;
  if(!LU||!LA){ if(MODE==="copy") bad("không đọc được bản đang xuất bản để đối chiếu dữ liệu đã chép"); else warn("không đọc được bản đang xuất bản để so sánh"); }
  if(LU&&U){ l0=LU.dates&&LU.dates.length?isoU(LU.dates[LU.dates.length-1]):null;
    if(l0&&last&&last<l0) bad(`dữ liệu mới (đến ${last}) cũ hơn bản đang xuất bản (đến ${l0})`);
    if((U.stocks||[]).length<(LU.stocks||[]).length*.97) bad(`số mã giảm từ ${LU.stocks.length} xuống ${U.stocks.length}`); }
  if(LA&&A){ if(A.firstDate&&LA.firstDate&&A.firstDate>LA.firstDate) bad(`kho bị cụt lịch sử: bắt đầu ${A.firstDate}, bản cũ từ ${LA.firstDate}`);
    if(A.lastDate&&LA.lastDate&&A.lastDate<LA.lastDate) bad(`kho dữ liệu (${A.lastDate}) cũ hơn bản đang xuất bản (${LA.lastDate})`); }
  if(MODE==="copy"){
    if(l0&&last&&last!==l0) bad(`chế độ chép dữ liệu nhưng bảng giá đến ${last}, bản đang xuất bản đến ${l0}`);
    if(LA&&A&&A.lastDate!==LA.lastDate) bad(`chế độ chép dữ liệu nhưng kho đến ${A.lastDate}, bản đang xuất bản đến ${LA.lastDate}`);
  }

  /* 6. cổng cuối ngày: mọi lần tải dữ liệu mới từ 15:15 của ngày giao dịch, bất kể kích hoạt bằng cách nào */
  const eodDue=MODE==="data"&&isTradingDay(today)&&hm>=EOD_FROM;
  const eodErr=[];
  if(eodDue&&U){
    const e=m=>eodErr.push(m);
    if(last!==today) e(`bảng giá mới đến ${last}, chưa có phiên hôm nay ${today} (nguồn chưa cập nhật)`);
    if(A&&A.lastDate!==today) e(`kho dữ liệu đến ${A.lastDate}, chưa ghi phiên hôm nay`);
    for(const k of ["VNINDEX","VN30","HNX","UPCOM"]){ const x=IX[k]; if(!x) continue;
      if(x.d!==today) e(`chỉ số ${k}: điểm cuối ngày ${x.d}, chưa có phiên hôm nay`);
      if(!(num(x.v)&&x.v>0)) e(`chỉ số ${k}: khối lượng phiên hôm nay rỗng hoặc bằng 0`);
      else if(k!=="UPCOM"&&x.c===x.c0&&x.v===x.v0) e(`chỉ số ${k}: phiên hôm nay trùng hệt phiên trước (điểm và khối lượng), nghi lấp số cũ`);
    }
    if(cov){
      if(cov.r<COV_MIN) e(`chỉ ${cov.n} mã có khớp lệnh phiên hôm nay, bằng ${(cov.r*100).toFixed(0)}% trung vị 5 phiên trước (${cov.ref}); cần từ ${COV_MIN*100}%`);
      for(const [fl,o] of Object.entries(cov.fl)) if(o.ref>=20&&o.r<COV_MIN) e(`sàn ${fl}: ${o.n} mã có khớp lệnh, bằng ${(o.r*100).toFixed(0)}% bình thường (${o.ref})`);
      if(cov.vn30.n>=25&&cov.vn30.ok<cov.vn30.n-2) e(`rổ VN30: chỉ ${cov.vn30.ok}/${cov.vn30.n} mã có giá và khớp lệnh phiên hôm nay`);
    }
    for(const m of eodErr) bad("cổng cuối ngày: "+m);
    if(!eodErr.length) console.log(`Cổng cuối ngày ${today}: đạt (phiên hôm nay có trong bảng giá, kho và 4 chỉ số; độ phủ ${(cov.r*100).toFixed(0)}%; VN30 ${cov.vn30.ok}/${cov.vn30.n})`);
    else console.log(`Cổng cuối ngày ${today}: KHÔNG ĐẠT (${eodErr.length} lỗi); lần chạy lại 16:30 sẽ thử lại`);
  } else console.log(MODE==="copy"?"Cổng cuối ngày: không áp dụng (lần chạy không tải dữ liệu thị trường; đã đối chiếu dữ liệu chép với bản đang xuất bản)":
    `Cổng cuối ngày: chưa áp dụng (${isTradingDay(today)?"trước 15:15":"không phải ngày giao dịch"})`);

  for(const w of warns) console.log("Cảnh báo: "+w);
  if(errs.length){ for(const e of errs) console.log("::error::Kiểm tra dữ liệu: "+e); console.log(`Không xuất bản: ${errs.length} lỗi.`); return process.exit(1); }

  /* 7. dấu "đủ dữ liệu cuối ngày" (manifest.eod): lần chạy lại 16:30 bỏ qua khi bản đang xuất bản có dấu này của hôm nay.
     Chỉ lần tải dữ liệu mới qua cổng cuối ngày (mục 6) mới được ghi dấu mới; lần chép dữ liệu chỉ giữ dấu của bản đang xuất bản. */
  if(A){
    const eod=eodDue&&!eodErr.length;
    if(eod) A.eod=today; else if(LA&&LA.eod&&A.lastDate===LA.lastDate) A.eod=LA.eod; else delete A.eod;
    fs.writeFileSync(path.join(DIR,"a","manifest.json"),JSON.stringify(A));
    console.log(eod?`Đủ dữ liệu cuối ngày ${today}: lần chạy lại 16:30 sẽ bỏ qua`:A.eod?`Giữ dấu đủ dữ liệu cuối ngày ${A.eod} của bản đang xuất bản`:`Chưa đánh dấu đủ dữ liệu cuối ngày ${today}`);
  }
  console.log(`Kiểm tra dữ liệu đạt: ${st.length} mã, phiên cuối ${last}, kho ${A&&A.firstDate} → ${A&&A.lastDate}${warns.length?", "+warns.length+" cảnh báo":""}.`);
})().catch(e=>{ console.log("::error::Kiểm tra dữ liệu bị lỗi: "+e.message); process.exit(1); });
