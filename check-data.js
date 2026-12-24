/* VietStride: kiểm tra chất lượng dữ liệu trước khi xuất bản (chạy trong pages.yml và fc-backlog.yml, ngay trước khi gom và xuất bản).
   Lỗi nặng → thoát mã 1, workflow dừng, trang đang chạy giữ nguyên bản cũ. Cảnh báo chỉ in ra log.
   So với bản đang xuất bản (đọc công khai từ trang) để không xuất bản dữ liệu cũ hơn hoặc kho bị cụt lịch sử.

   CHECK_MODE quyết định cổng cuối ngày, KHÔNG phụ thuộc cách kích hoạt (lịch GitHub, bộ hẹn giờ Worker, bấm tay, đẩy code):
     data : lần chạy tải dữ liệu thị trường mới (full, refresh, retry). Ngày giao dịch từ 15:15 phải qua cổng cuối ngày (mục 6):
            phiên hôm nay có trong bảng giá, kho và cả 4 chỉ số; chỉ số có khối lượng và thay đổi so với phiên trước;
            số mã có khớp lệnh ≥ 85% trung vị 5 phiên trước (toàn thị trường và từng sàn); rổ VN30 đủ giá.
            Đợt chuyển sàn (exchange-transfer.json): mã tạm ngừng để chuyển sàn không tính vào độ phủ của ngày đó; độ phủ tính theo sàn đang
            áp dụng và theo các phiên mã thật sự được giao dịch; chỉ số đã dừng theo thông báo chính thức thì không đòi điểm mới.
            Ba kiểm tra tách riêng (ngưỡng 85% giữ nguyên):
            (a) danh mục: đủ mã trong danh sách chuyển sàn; mã vắng khỏi nguồn chỉ là "vắng", không phải đã hủy niêm yết;
            (b) độ phủ dữ liệu: mã đủ điều kiện giao dịch (không tạm ngừng, không đình chỉ) có bản ghi phiên hôm nay ≥ 85%, theo từng sàn;
            (c) hoạt động khớp lệnh: HOSE và toàn thị trường ≥ 85% trung vị 5 phiên. HNX, UPCoM, nhóm chuyển sàn có nhiều mã ít giao dịch: dưới 85%
                chỉ cảnh báo khi (b) đạt, dưới 70% vẫn chặn. Kho chưa có phiên hôm nay (không phân biệt được không giao dịch với thiếu dữ liệu): chặn từ 85%.
     copy : lần chạy không tải dữ liệu thị trường (code = chỉ đổi giao diện, fc-backlog = chỉ thêm kết quả đọc PDF):
            dữ liệu chép từ trang phải trùng phiên với bản đang xuất bản; không được ghi dấu đủ dữ liệu cuối ngày mới.
   Dùng: node check-data.js   (biến môi trường: CHECK_MODE, SITE_URL; DATA_DIR và VS_NOW chỉ dùng khi kiểm thử) */
"use strict";
const fs=require("fs"), path=require("path");
const {isTradingDay}=require("./market-brief.js");
const TS=require("./trade-status.js"), X0=require("./exchange.js"), XF=process.env.VS_XFER?X0.create(JSON.parse(fs.readFileSync(process.env.VS_XFER,"utf8")),null):X0;   // VS_XFER chỉ dùng khi kiểm thử
const SITE=(process.env.SITE_URL||"https://vietstride.pages.dev").replace(/\/$/,"");
const DIR=process.env.DATA_DIR||"data", MODE=(process.env.CHECK_MODE||"data").toLowerCase(), errs=[], warns=[];
if(!["data","copy"].includes(MODE)){ console.log("::error::CHECK_MODE phải là data hoặc copy, nhận được: "+MODE); process.exit(1); }
const bad=m=>errs.push(m), warn=m=>warns.push(m);
let cov=null;   // độ đủ của phiên cuối (mục 2)
const lostC=[];   // mã thiếu dữ liệu phiên cuối (mục 2b)
const num=x=>typeof x==="number"&&isFinite(x);
const isoU=t=>new Date((+t+7*3600)*1000).toISOString().slice(0,10);
const NOW=process.env.VS_NOW?Date.parse(process.env.VS_NOW):Date.now();
const vnNow=new Date(NOW+7*3600e3), today=vnNow.toISOString().slice(0,10), hm=vnNow.getUTCHours()*60+vnNow.getUTCMinutes();
const EOD_FROM=15*60+15, COV_MIN=.85, ACT_MIN=.70;   // ACT_MIN: 241 phiên năm 2026, thấp nhất HNX 88%, UPCoM 86%, HOSE 95%
const THIN=new Set(["HNX","UPCOM","nhóm mã chuyển sàn"]);
/* khối lượng khớp lệnh của phiên d trong kho a/p (0 = có phiên, không ai mua bán; không có khóa = nguồn không có bản ghi); null: kho chưa có phiên đó */
function recOf(d){
  const P=path.join(DIR,"a","p"), M=new Map(); if(!d||!fs.existsSync(P)) return null; let seen=false;
  for(const f of fs.readdirSync(P)){ if(!f.startsWith(d.slice(0,4)+"-")||!f.endsWith(".json")) continue; let j; try{ j=JSON.parse(fs.readFileSync(path.join(P,f),"utf8").replace(/^\uFEFF/,"")); }catch(e){ continue; }
    const i=(j.t||[]).indexOf(d); if(i<0) continue; for(const c in j.s||{}){ const v=j.s[c].v&&j.s[c].v[i]; if(num(v)){ M.set(c,v); seen=true; } } }
  return seen?M:null;
}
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
      if(last&&!XF.indexOn(k,last)){   // chỉ số đã dừng chính thức: chỉ yêu cầu lịch sử không bị ghi thêm sau ngày dừng
        if(!X||!Array.isArray(X.t)||!X.t.length) warn(`chỉ số ${k} đã dừng và không còn lịch sử trong bảng giá`);
        else if(!XF.indexOn(k,isoU(X.t[X.t.length-1]))) bad(`chỉ số ${k} đã dừng nhưng vẫn có điểm ngày ${isoU(X.t[X.t.length-1])}`);
        else console.log(`Chỉ số ${k}: đã dừng theo thông báo chính thức, lịch sử đến ${isoU(X.t[X.t.length-1])}`);
        continue; }
      if(!X||!Array.isArray(X.c)){ bad("thiếu chỉ số "+k); continue; }
      if(X.c.length!==D.length) bad(`${k}: ${X.c.length} điểm, lịch có ${D.length} phiên`);
      const tail=X.c.slice(-20); if(!tail.every(x=>num(x)&&x>0)) bad(k+": có giá trị rỗng hoặc ≤ 0 trong 20 phiên cuối");
      const a=X.c[X.c.length-2], b=X.c[X.c.length-1]; if(num(a)&&num(b)&&Math.abs(b/a-1)>.08) bad(`${k}: phiên cuối thay đổi ${((b/a-1)*100).toFixed(1)}%, bất thường`);
      const n=X.c.length, v=Array.isArray(X.v)?X.v:[];
      IX[k]={d:Array.isArray(X.t)&&X.t.length?isoU(X.t[X.t.length-1]):last, c:b, c0:a, v:v[n-1], v0:v[n-2]};
    }
    const codes=new Set(st.map(s=>s.c)); if(codes.size!==st.length) warn(`universe.json có ${st.length-codes.size} mã trùng (một mã ở hai sàn?): độ phủ chỉ tính một lần`);
    /* 1a. mã vắng khỏi danh sách của nguồn: vẫn giữ, chưa kết luận hủy niêm yết khi chưa có bằng chứng */
    const away=st.filter(s=>s.ms); if(away.length) warn(`danh mục: ${away.length} mã vắng khỏi danh sách của nguồn, chưa có bằng chứng hủy niêm yết nên vẫn giữ: ${away.slice(0,10).map(s=>s.c+" (từ "+s.ms+")").join(", ")}`);
    /* 1b. đợt chuyển sàn: sàn trong bảng giá phải theo lịch chính thức; nguồn chậm, sớm hoặc thiếu mã thì cảnh báo */
    for(const t of XF.T){ if(!last||last<t.halt[0]) continue;
      const cur=new Map(st.map(s=>[s.c,s])), miss=t.codes.filter(c=>!cur.has(c)), wrong=t.codes.filter(c=>cur.has(c)&&XF.effective(c,cur.get(c).f,last).st);
      const late=t.codes.filter(c=>cur.has(c)&&cur.get(c).fs===t.from), early=t.codes.filter(c=>cur.has(c)&&cur.get(c).fs===t.to);
      console.log(`Chuyển sàn ${t.from} → ${t.to}: ${t.codes.length} mã, ${last<t.first?"đang tạm ngừng để chuyển":"đã chuyển từ "+t.first}; nguồn báo chậm ${late.length}, báo sớm ${early.length}, thiếu ${miss.length}`);
      if(wrong.length) bad(`${wrong.length} mã chuyển sàn đang mang sai sàn ở phiên ${last}: ${wrong.slice(0,10).join(", ")}`);
      if(late.length>t.codes.length/2) warn(`quá nửa số mã chuyển sàn (${late.length}) vẫn được nguồn báo ở ${t.from}: kiểm tra lịch chuyển sàn có bị lùi không (sửa exchange-transfer.json)`);
      if(last<=t.halt[t.halt.length-1]&&early.length>t.codes.length/2) warn(`nguồn đã báo ${early.length} mã ở ${t.to} trước ngày ${t.first}: kiểm tra lịch chuyển sàn`);
      console.log(`Danh mục chuyển sàn: ${t.codes.length-miss.length}/${t.codes.length} mã có trong bảng giá (kiểm tra riêng, không phụ thuộc mã có khớp lệnh hay không)`);
      const recent=(Date.parse(last)-Date.parse(t.first))/864e5<=30;
      if(recent&&miss.length>t.codes.length*.1) bad(`thiếu ${miss.length}/${t.codes.length} mã chuyển sàn trong danh sách mã: ${miss.slice(0,10).join(", ")}`); else if(recent&&miss.length) warn(`thiếu ${miss.length} mã chuyển sàn trong danh sách mã: ${miss.slice(0,10).join(", ")}`);
    }

    /* 2. giá từng mã (data/h-<chữ cái>.json) */
    const shards=fs.readdirSync(DIR).filter(f=>/^h-[A-Z0-9]+\.json$/.test(f));
    if(!shards.length) bad("không có tệp giá h-*.json");
    const floorOf=new Map(st.map(s=>[s.c,s.f])), vn30=new Set(st.filter(s=>s.x==="VN30").map(s=>s.c));
    let n=0, emptyLast=0, jump=0, badArr=0, vn30ok=0;
    const act=[0,0,0,0,0,0], actF={};   // act[k]: số mã có khớp lệnh ở phiên thứ k tính từ cuối (toàn thị trường, từng sàn)
    /* mã tạm ngừng để chuyển sàn: ngày ngừng không phải phiên của mã đó, nên lùi thêm để so với các phiên mã thật sự được giao dịch */
    const iso6=D.slice(-20).map(isoU), nL=iso6.length; let halted=0, haltVol=0;
    const recs=recOf(last), sf=path.join(DIR,"a","status.json"), SX=fs.existsSync(sf)?(load("a/status.json")||{}).s||{}:{};
    const cls={}, lost=[], add=(g,k)=>{ const o=cls[g]=cls[g]||{}; o[k]=(o[k]||0)+1; };
    const seenC=new Set(), classify=(c,v,grp)=>{ const s=TS.session({rec:recs?recs.get(c):null,v,halted:XF.halted(c,last),status:TS.at(SX,c,last)}); for(const g of grp) add(g,s); if(s==="lech"||s==="thieu") lostC.push(c), lost.push(c+(s==="lech"?" (nguồn có khớp lệnh, bảng giá chưa có)":" (không có bản ghi)")); };
    const actX=[0,0,0,0,0,0]; let nX=0;   // riêng nhóm mã đã chuyển sàn, để thiếu cả nhóm không bị sàn mới che khuất
    for(const f of shards){ const S=load(f); if(!S) continue;
      for(const c in S){ const s=S[c]; n++;
        seenC.add(c); if(!s||!Array.isArray(s.c)||!s.c.length||["o","h","l","v"].some(k=>!Array.isArray(s[k])||s[k].length!==s.c.length)){ badArr++; continue; }
        const fl=floorOf.get(c)||"?", af=actF[fl]=actF[fl]||[0,0,0,0,0,0], tr=XF.find(c), moved=tr&&last>=tr.first; if(moved) nX++;
        if(recs&&fl!=="?") classify(c,s.v[s.v.length-1],["tất cả",fl,...(tr?["nhóm mã chuyển sàn"]:[])]);
        if(tr&&XF.halted(c,last)){ halted++; if(s.v[s.v.length-1]>0) haltVol++; }
        else for(let k=0,b=0;k<6;b++){ if(b>=nL) break; if(tr&&XF.halted(c,iso6[nL-1-b])) continue;
          const v=s.v[s.v.length-1-b]; if(num(v)&&v>0){ act[k]++; af[k]++; if(moved) actX[k]++; } k++; }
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
    if(nX){ const rf=med(actX.slice(1)); cov.fl["nhóm mã chuyển sàn"]={n:actX[0],ref:rf,r:rf?actX[0]/rf:0}; }
    if(recs){ for(const s of st) if(!seenC.has(s.c)) classify(s.c,null,["tất cả",s.f,...(XF.find(s.c)?["nhóm mã chuyển sàn"]:[])]);
      cov.data={}; for(const g in cls){ const o=cls[g], ok=(o.khop||0)+(o["khong-khop"]||0), el=ok+(o.lech||0)+(o.thieu||0); cov.data[g]={ok,el,r:el?ok/el:1};
        console.log(`Phân loại phiên ${last}, ${g==="UPCOM"?"UPCoM":g}: ${o.khop||0} có khớp lệnh, ${o["khong-khop"]||0} không ai mua bán, ${o["tam-ngung"]||0} tạm ngừng, ${o["dinh-chi"]||0} đình chỉ, ${(o.lech||0)+(o.thieu||0)} thiếu dữ liệu; độ phủ mã đủ điều kiện ${ok}/${el} (${(cov.data[g].r*100).toFixed(0)}%)`); }
      if(lost.length) warn(`${lost.length} mã thiếu dữ liệu phiên ${last}: ${lost.slice(0,15).join(", ")}`);
    } else console.log(`Kho chưa có khối lượng phiên ${last}: chưa phân biệt được không giao dịch với thiếu dữ liệu, dùng ngưỡng chặt 85% cho mọi sàn`);
    if(halted) console.log(`Tạm ngừng để chuyển sàn ngày ${last}: ${halted} mã, không tính vào độ phủ`);
    if(haltVol>halted*.1) warn(`${haltVol} mã trong danh sách tạm ngừng vẫn có khớp lệnh ngày ${last}: kiểm tra lịch chuyển sàn`);
    console.log(`Phiên cuối ${last}: ${act[0]} mã có khớp lệnh, trung vị 5 phiên trước ${ref} (${(cov.r*100).toFixed(0)}%); `+
      Object.entries(cov.fl).map(([k,o])=>`${k} ${o.n}/${o.ref} (${(o.r*100).toFixed(0)}%)`).join(", ")+`; VN30 đủ giá ${vn30ok}/${vn30.size}`);
  }

  /* 2b. danh sách mã thiếu, để trang và bản tin bỏ các chỉ tiêu bị ảnh hưởng (coverage.js) */
  if(U&&last){ const have=new Set(st.map(s=>s.c)), C={v:1,d:last,away:st.filter(s=>s.ms).map(s=>s.c),gone:XF.T.filter(t=>last>=t.halt[0]&&(Date.parse(last)-Date.parse(t.first))/864e5<=30).flatMap(t=>t.codes.filter(c=>!have.has(c))),lost:lostC,g:cov&&cov.data||null};
    if(fs.existsSync(path.join(DIR,"a"))) fs.writeFileSync(path.join(DIR,"a","cov.json"),JSON.stringify(C)); console.log(`Mã thiếu: ${C.away.length} vắng khỏi nguồn, ${C.gone.length} thiếu trong danh sách chuyển sàn, ${C.lost.length} thiếu dữ liệu phiên ${last}`); }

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
      for(const [g,o] of Object.entries(cov.data||{})) if(o.el>=20&&o.r<COV_MIN) e(`độ phủ dữ liệu ${g}: ${o.ok}/${o.el} mã đủ điều kiện giao dịch có bản ghi phiên hôm nay (${(o.r*100).toFixed(0)}%); cần từ ${COV_MIN*100}%`);
      for(const [fl,o] of Object.entries(cov.fl)){ if(!(o.ref>=20&&o.r<COV_MIN)) continue; const d=cov.data&&cov.data[fl], m=`sàn ${fl}: ${o.n} mã có khớp lệnh, bằng ${(o.r*100).toFixed(0)}% bình thường (${o.ref})`;
        if(THIN.has(fl)&&d&&d.r>=COV_MIN&&o.r>=ACT_MIN) warn(m+`; dữ liệu đủ ${d.ok}/${d.el} mã nên đây là phiên ít giao dịch, không phải thiếu dữ liệu`); else e(m); }
      if(cov.vn30.n>=25&&cov.vn30.ok<cov.vn30.n-2) e(`rổ VN30: chỉ ${cov.vn30.ok}/${cov.vn30.n} mã có giá và khớp lệnh phiên hôm nay`);
    }
    for(const m of eodErr) bad("cổng cuối ngày: "+m);
    if(!eodErr.length) console.log(`Cổng cuối ngày ${today}: đạt (phiên hôm nay có trong bảng giá, kho và ${Object.keys(IX).length} chỉ số đang tính; độ phủ ${(cov.r*100).toFixed(0)}%; VN30 ${cov.vn30.ok}/${cov.vn30.n})`);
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
