/* VietStride: chạy bộ tín hiệu sớm sau archive.ps1 và ghi sổ tín hiệu (chỉ thêm, không sửa dòng cũ).
   - data/a/sig/<YYYY-MM>.json: {r:[tín hiệu]} theo tháng PHÁT HIỆN (at), mỗi mã định danh chỉ ghi một lần, kèm thời điểm phát hiện thật.
   - data/a/sig/latest.json: các tín hiệu có ngày dữ liệu trong 30 ngày gần nhất, cho trang đọc nhanh.
   - Thêm các tệp sig vào manifest.json để lần chạy sau archive.ps1 chép lại từ trang đang chạy.
   Chạy: node run-signals.js [số phiên xét lại, mặc định 3] */
"use strict";
const fs=require("fs"), path=require("path");
const S=require("./signals.js");
const A=path.join(__dirname,"data","a");
const rd=p=>{ const f=path.join(A,p); return fs.existsSync(f)?JSON.parse(fs.readFileSync(f,"utf8")):null; };
const wr=(p,o)=>{ const f=path.join(A,p); fs.mkdirSync(path.dirname(f),{recursive:true}); fs.writeFileSync(f,JSON.stringify(o)); return fs.statSync(f).size; };
const now=new Date(), at=now.toISOString().slice(0,16).replace("T"," ")+"Z";
const look=+(process.argv[2]||3);

const man=rd("manifest.json"); if(!man||!man.files) throw new Error("Không có data/a/manifest.json, chạy archive.ps1 trước");
const last=man.lastDate, y=+last.slice(0,4);
const files=Object.keys(man.files);
const shards=files.filter(f=>new RegExp("^p/("+y+"|"+(y-1)+")-").test(f)).map(rd);
const months=[0,1,2].map(k=>{ const d=new Date(Date.UTC(y,+last.slice(5,7)-1-k,1)); return d.toISOString().slice(0,7); });
const disc=months.map(m=>rd("disc/"+m+".json")).filter(Boolean);
const uni=JSON.parse(fs.readFileSync(path.join(__dirname,"data","universe.json"),"utf8"));
const t0=Date.now();
const D=S.build({shards,uni,q:rd("q.json"),recs:rd("recs.json"),ev:rd("ev.json"),disc,mk:rd("mk.json"),fspub:rd("fspub.json")});
const res=S.detect(D,{look});
/* lần chạy đầu (chưa có sổ): tính lại 22 phiên gần nhất theo đúng dữ liệu có tại từng phiên, đánh dấu bf=1 để không lẫn với phát hiện thời gian thực */
const BOOK=/^sig\/\d{4}-\d{2}\.json$/, hasBook=files.some(f=>BOOK.test(f)), runs=[];
if(!hasBook) for(let i=Math.max(0,D.N-22);i<D.N-1;i++) runs.push({res:S.detect(D,{look:1,iNow:i}),bf:1});
runs.push({res,bf:0});
console.log(`Tín hiệu: ${res.n} tại phiên ${res.asOf} (${D.N} phiên, ${Object.keys(D.px).length} mã, ${Date.now()-t0} ms)`);

/* sổ tín hiệu: bỏ trùng theo id trong 3 tháng phát hiện gần nhất */
const seen=new Set(), books={};
for(const f of files.filter(f=>BOOK.test(f)).sort().slice(-3)){ const b=rd(f); if(!b) continue; books[f]=b; for(const s of b.r) seen.add(s.id); }
const key="sig/"+at.slice(0,7)+".json", book=books[key]||rd(key)||{r:[]};
let added=0;
for(const R of runs) for(const s of R.res.signals){ if(seen.has(s.id)) continue; s.at=at; if(R.bf) s.bf=1; book.r.push(s); seen.add(s.id); added++; }
books[key]=book;
for(const f in books) man.files[f]=wr(f,books[f]);

const from=new Date(Date.parse(res.asOf)-30*864e5).toISOString().slice(0,10), recent=[];
for(const f in books) for(const s of books[f].r) if(s.d>=from) recent.push(s);
recent.sort((p,q)=>p.d<q.d?1:p.d>q.d?-1:q.sc-p.sc);
man.files["sig/latest.json"]=wr("sig/latest.json",{updated:at,asOf:res.asOf,ver:S.VER,types:S.TYPES,priced:S.PRICED,r:recent});
man.status=man.status||{}; man.status.sig=`ok: ${added} tín hiệu mới, ${recent.length} tín hiệu trong 30 ngày`;
wr("manifest.json",man);
console.log(`Sổ tín hiệu: thêm ${added}, ${recent.length} tín hiệu trong 30 ngày`);
const cnt={}; for(const s of res.signals) cnt[s.t]=(cnt[s.t]||0)+1; console.log(JSON.stringify(cnt));
