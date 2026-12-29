/* VietStride: chạy bộ tín hiệu sớm sau archive.ps1, ghi sổ tín hiệu (chỉ thêm, không sửa dòng cũ) và kiểm định.
   - data/a/sig/<YYYY-MM>.json: {r:[tín hiệu]} theo tháng PHÁT HIỆN (at), mỗi mã định danh chỉ ghi một lần, kèm thời điểm phát hiện thật.
   - data/a/sig/latest.json: các tín hiệu có ngày dữ liệu trong 30 ngày gần nhất, cho trang đọc nhanh.
   - data/a/bt/r-<phiên bản quy tắc>-<năm>.json: kết quả chạy lại bộ tín hiệu cho từng phiên quá khứ (chỉ tính thêm phiên mới;
     đổi phiên bản quy tắc thì chạy lại từ đầu). data/a/bt/summary.json: hiệu quả sau 1, 5, 20, 60 phiên (xem backtest.js).
   - Thêm các tệp này vào manifest.json để lần chạy sau archive.ps1 chép lại từ trang đang chạy.
   - Giai đoạn 2B: chuỗi hàng hóa, tỷ giá (a/mk.json) được bỏ các điểm INVALID, SUSPECT trong a/quarantine.json (do bộ máy chất lượng dữ liệu lập, chạy TRƯỚC
     bước này) trước khi vào bộ tín hiệu và kiểm định; không điền số thay thế. Ghi số tín hiệu trước/sau cách ly vào manifest.status.sigQ.
   Chạy: node run-signals.js [số phiên xét lại, mặc định 3] */
"use strict";
const fs=require("fs"), path=require("path");
const S=require("./signals.js"), B=require("./backtest.js"), SB=require("./scorebt.js"), Q=require("./quarantine.js");
const A=path.join(__dirname,"data","a");
const rd=p=>{ const f=path.join(A,p); return fs.existsSync(f)?JSON.parse(fs.readFileSync(f,"utf8")):null; };
const wr=(p,o)=>{ const f=path.join(A,p); fs.mkdirSync(path.dirname(f),{recursive:true}); fs.writeFileSync(f,JSON.stringify(o)); return fs.statSync(f).size; };
const now=new Date(), at=now.toISOString().slice(0,16).replace("T"," ")+"Z";
const look=+(process.argv[2]||3);
const ms=t=>((Date.now()-t)/1000).toFixed(1)+" giây";

const man=rd("manifest.json"); if(!man||!man.files) throw new Error("Không có data/a/manifest.json, chạy archive.ps1 trước");
const files=Object.keys(man.files);
const uni=JSON.parse(fs.readFileSync(path.join(__dirname,"data","universe.json"),"utf8"));
let t0=Date.now();
/* cách ly: dữ liệu sai đã biết không vào tín hiệu, kiểm định */
const QF=rd("quarantine.json"), mkRaw=rd("mk.json");
// có chuỗi hàng hóa mà không có danh sách cách ly hợp lệ: dừng, không chạy tín hiệu trên dữ liệu chưa kiểm
if(mkRaw&&mkRaw.s&&!(QF&&Array.isArray(QF.pts))) throw new Error("Thiếu data/a/quarantine.json hợp lệ (bước lập danh sách cách ly chưa chạy hoặc lỗi): không dò tín hiệu trên dữ liệu chưa cách ly");
const mkClean=Q.cleanMk(mkRaw,QF);
const nQ=mkRaw&&mkRaw.s?Object.keys(mkRaw.s).reduce((n,k)=>n+mkRaw.s[k].length-mkClean.s[k].length,0):0;
console.log(QF?`Cách ly: bỏ ${nQ} điểm hàng hóa, tỷ giá (INVALID, SUSPECT) khỏi dữ liệu tín hiệu; danh sách lập lúc ${QF.at}`:"Cách ly: chưa có a/quarantine.json, dùng dữ liệu gốc");
const D=S.build({shards:files.filter(f=>/^p\//.test(f)).map(rd),uni,q:rd("q.json"),recs:rd("recs.json"),ev:rd("ev.json"),
  disc:files.filter(f=>/^disc\//.test(f)).map(rd).filter(Boolean),mk:mkClean,fspub:rd("fspub.json"),ix:rd("ix.json"),fcr:rd("fc/rev.json")});
console.log(`Dữ liệu: ${D.N} phiên (${D.dates[0]} đến ${D.dates[D.N-1]}), ${Object.keys(D.px).length} mã, ${D.disc.length} công bố, ${ms(t0)}`);
const res=S.detect(D,{look});
/* lần chạy đầu (chưa có sổ): tính lại 22 phiên gần nhất theo đúng dữ liệu có tại từng phiên, đánh dấu bf=1 để không lẫn với phát hiện thời gian thực */
const BOOK=/^sig\/\d{4}-\d{2}\.json$/, hasBook=files.some(f=>BOOK.test(f)), runs=[];
if(!hasBook) for(let i=Math.max(0,D.N-22);i<D.N-1;i++) runs.push({res:S.detect(D,{look:1,iNow:i}),bf:1});
runs.push({res,bf:0});
console.log(`Tín hiệu: ${res.n} tại phiên ${res.asOf}`);
/* trước/sau cách ly: chạy lại bộ tín hiệu trên dữ liệu gốc chỉ để so, không ghi sổ */
if(nQ){ const Draw=Object.assign({},D,{mk:(mkRaw&&mkRaw.s)||{}}), r0=S.detect(Draw,{look}), ids=new Set(res.signals.map(s=>s.id)), ids0=new Set(r0.signals.map(s=>s.id));
  const only0=[...ids0].filter(i=>!ids.has(i)), only1=[...ids].filter(i=>!ids0.has(i));
  (man.status=man.status||{}).sigQ={at,removed:nQ,before:r0.n,after:res.n,droppedByQuarantine:only0.slice(0,20),addedByQuarantine:only1.slice(0,20)};
  console.log(`Trước/sau cách ly: ${r0.n} → ${res.n} tín hiệu; bỏ ${only0.length}${only0.length?" ("+only0.slice(0,5).join(", ")+")":""}, thêm ${only1.length}`); }

/* ---------- sổ tín hiệu: bỏ trùng theo id trong 3 tháng phát hiện gần nhất ---------- */
const seen=new Set(), books={}, bookFiles=files.filter(f=>BOOK.test(f)).sort();
for(const f of bookFiles.slice(-3)){ const b=rd(f); if(!b) continue; books[f]=b; for(const s of b.r) seen.add(s.id); }
const key="sig/"+at.slice(0,7)+".json", book=books[key]||rd(key)||{r:[]};
let added=0;
for(const R of runs) for(const s of R.res.signals){ if(seen.has(s.id)) continue; s.at=at; if(R.bf) s.bf=1; book.r.push(s); seen.add(s.id); added++; }
books[key]=book;
for(const f in books) man.files[f]=wr(f,books[f]);
const from=new Date(Date.parse(res.asOf)-30*864e5).toISOString().slice(0,10), recent=[];
for(const f in books) for(const s of books[f].r) if(s.d>=from) recent.push({...s,ti:S.relabel(s.ti)});
recent.sort((p,q)=>p.d<q.d?1:p.d>q.d?-1:q.sc-p.sc);
man.files["sig/latest.json"]=wr("sig/latest.json",{updated:at,asOf:res.asOf,ver:S.VER,types:S.TYPES,priced:S.PRICED,r:recent});
man.status=man.status||{}; man.status.sig=`ok: ${added} tín hiệu mới, ${recent.length} tín hiệu trong 30 ngày`;
console.log(`Sổ tín hiệu: thêm ${added}, ${recent.length} tín hiệu trong 30 ngày`);

/* ---------- kiểm định ---------- */
try{
  t0=Date.now();
  const RX=new RegExp("^bt/r-"+S.VER+"-(\\d{4})\\.json$"), years={};
  for(const f of files.filter(f=>RX.test(f))){ const b=rd(f); if(b) years[f.match(RX)[1]]=b.r; }
  for(const f of files.filter(f=>/^bt\/r-/.test(f)&&!RX.test(f))){ delete man.files[f]; try{ fs.unlinkSync(path.join(A,f)); }catch(e){} }   // phiên bản quy tắc cũ
  let rows=[].concat(...Object.values(years)), lastDet=rows.reduce((m,w)=>w[5]>m?w[5]:m,"");
  const i0=lastDet?(D.di[lastDet]??-1)+1:70, ids=new Set(rows.map(w=>w[0]));
  const fresh=i0>0&&i0<D.N?B.replay(D,i0,D.N-1,ids):[];
  for(const w of fresh){ const y=w[5].slice(0,4); (years[y]=years[y]||[]).push(w); }
  for(const y in years) if(fresh.some(w=>w[5].slice(0,4)===y)||!man.files["bt/r-"+S.VER+"-"+y+".json"]) man.files["bt/r-"+S.VER+"-"+y+".json"]=wr("bt/r-"+S.VER+"-"+y+".json",{ver:S.VER,r:years[y]});
  rows=rows.concat(fresh);
  console.log(`Chạy lại: thêm ${fresh.length} tín hiệu từ ${i0<D.N?D.dates[i0]:"—"}, tổng ${rows.length}, ${ms(t0)}`);
  const allBook=[]; for(const f of bookFiles.concat(Object.keys(books))) { const b=books[f]||rd(f); if(b) for(const s of b.r) allBook.push(s); }
  const live=B.liveRows(D,[...new Map(allBook.map(s=>[s.id,s])).values()]);
  const outs=B.outcomes(D,rows), outsL=B.outcomes(D,live);
  const det=rows.map(w=>w[5]).sort();
  man.files["bt/summary.json"]=wr("bt/summary.json",{updated:at,ver:S.VER,asOf:D.dates[D.N-1],H:B.H,cost:B.COST,minN:B.MIN_N,buckets:B.BUCKETS.map(b=>b[2]),
    types:S.TYPES,priced:S.PRICED,
    replay:{n:rows.length,from:det[0]||null,to:det[det.length-1]||null,samples:outs.length,...B.summarize(outs)},
    live:{n:live.length,samples:outsL.length,...B.summarize(outsL)}});
  man.status.bt=`ok: ${rows.length} tín hiệu chạy lại, ${outs.length} mẫu đo; sổ thời gian thực ${live.length} tín hiệu`;
  console.log(`Kiểm định: ${outs.length} mẫu (chạy lại), ${outsL.length} mẫu (sổ thời gian thực), ${ms(t0)}`);
} catch(e){ man.status.bt="lỗi: "+e.message; console.error(e); }

/* ---------- kiểm định nhãn Mua/Bán của điểm tổng hợp (scorebt.js): chấm lại cuối mỗi tháng với dữ liệu có tại thời điểm đó ---------- */
try{
  t0=Date.now();
  const o=SB.run(D);
  man.files["bt/score.json"]=wr("bt/score.json",Object.assign({updated:at,asOf:D.dates[D.N-1]},o));
  man.status.sbt=`ok: ${o.nDates} tháng (${o.from} đến ${o.to})`;
  console.log(`Kiểm định nhãn: ${o.nDates} tháng từ ${o.from}, IC 6 tháng ${o.icTot[126]&&o.icTot[126].m}, ${ms(t0)}`);
} catch(e){ man.status.sbt="lỗi: "+e.message; console.error(e); }

wr("manifest.json",man);
const cnt={}; for(const s of res.signals) cnt[s.t]=(cnt[s.t]||0)+1; console.log(JSON.stringify(cnt));
