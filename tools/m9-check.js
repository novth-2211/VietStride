/* Đối chiếu độc lập phép tính M9: KHÔNG dùng hàm nào của event-study.js, market-intel.js, signals.js. Đọc thẳng kho giá và tệp thô data/m9-raw.json (event-study.js ghi khi VERIFY=1).
   1. Từng sự kiện (N mẫu cách đều): tính lại phản ứng, trung vị cổ phiếu thông thường, trung vị nhóm đối chứng, giá mua, giá bán, lãi trước và sau chi phí, vượt trội so với từng đối chứng.
   2. Từng loại tin: tính lại trung vị, số cụm, số khối thời gian; khoảng tin cậy bằng bộ sinh số và cách viết khác; cờ Benjamini–Hochberg.
   Chạy: DATA_DIR=data node tools/m9-check.js */
"use strict";
const fs=require("fs"), path=require("path"), DIR=process.env.DATA_DIR||path.join(__dirname,"../data"), rd=f=>JSON.parse(fs.readFileSync(path.join(DIR,f),"utf8").replace(/^\uFEFF/,"")), t0=Date.now();
const man=rd("a/manifest.json"), raw=rd("m9-raw.json"), out=rd("a/mi/react.json"), cfg=JSON.parse(fs.readFileSync(path.join(__dirname,"../exchange-transfer.json"),"utf8").replace(/^\uFEFF/,""));
const median=a=>{ const s=[...a].sort((x,y)=>x-y), m=s.length>>1; return s.length%2?s[m]:(s[m-1]+s[m])/2; };
/* kho giá: mã → ngày → dòng; ngày ngừng chuyển sàn không phải phiên của mã */
const halt=new Map(); for(const t of cfg.transfers) for(const c of t.codes) halt.set(c,new Set(t.halt||[]));
const book=new Map(), cal=new Set(); const put=(T,S)=>{ for(const c in S){ const r=S[c]; let B=book.get(c); if(!B) book.set(c,B=new Map()); T.forEach((d,k)=>{ if(!(r.c[k]>0)) return; const f=r.ac&&r.ac[k]?r.ac[k]/r.c[k]:1; B.set(d,{o:r.o[k]>0?r.o[k]*f:null,c:r.c[k]*f,v:r.v[k]||0,val:r.val[k]||0}); }); } };
for(const f of Object.keys(man.files)) if(/^p\//.test(f)){ const x=rd("a/"+f); x.t.forEach(d=>cal.add(d)); put(x.t,x.s); } const g=rd("a/gone.json"); g.t.forEach(d=>cal.add(d)); put(g.t,g.s);
const days=[...cal].sort(), at=new Map(days.map((d,i)=>[d,i])), S=new Map(); for(const [c,B] of book){ const h=halt.get(c); S.set(c,[...B].filter(([d,x])=>!(h&&h.has(d)&&!(x.v>0))).sort((a,b)=>a[0]<b[0]?-1:1).map(([d,x])=>Object.assign({d},x))); }
const idxOf=(L,d)=>L.findIndex(x=>x.d===d), avg60=(L,j)=>{ const P=L.slice(Math.max(0,j-60),j); return P.length>=20?P.reduce((s,x)=>s+x.val,0)/P.length:0; }, lastTo=(L,d)=>{ let p=null; for(const x of L){ if(x.d>d) break; p=x.c; } return p; };
const bad=[], near=(a,b,t=2e-9)=>a===b||(typeof a==="number"&&typeof b==="number"&&Math.abs(a-b)<=t), say=(w,...x)=>bad.push([w,...x]); let n=0;

/* ---------- 1. từng sự kiện ---------- */
const same=new Map(); for(const e of raw){ const k=e.key+"|"+e.i; if(!same.has(k)) same.set(k,new Set()); same.get(k).add(e.c); }
const pool=raw.filter(e=>e.m[5].st==="ok"&&!e.m[5].left&&e.gd[5]&&e.gd[5].st==="ok"&&e.gd[5].mt), N=60;
const costOf=(L,j)=>{ const m=median(L.slice(j-20,j).map(x=>x.val)); return m>=50000?.001:m>=10000?.002:.005; };
for(let z=0;z<N;z++){ const e=pool[Math.floor(z*pool.length/N)], L=S.get(e.c), a=L[e.p0-1], b=L[e.p0+4], q=e.m[5], r=b.c/a.c-1; n++; if(!near(r,q.r)) say("phản ứng",e.c,e.d,r,q.r);
  /* đối chứng tương đồng: lấy 5 (hoặc 3) mã đầu trong danh sách, giá gần nhất tại hai ngày */
  const K=e.ctl.length>=5?5:e.ctl.length>=3?3:0; if(K){ n++; const v=e.ctl.slice(0,K).map(c=>lastTo(S.get(c),b.d)/lastTo(S.get(c),a.d)-1); if(!near(r-median(v),q.mt)) say("tương đồng",e.c,e.d,r-median(v),q.mt); }
  if(z%3===0){ n++; const v=[]; for(const [c,M] of S){ if(same.get(e.key+"|"+e.i).has(c)) continue; const j=idxOf(M,a.d); if(j<20||avg60(M,j)<1000) continue; v.push(lastTo(M,b.d)/M[j].c-1); } if(!near(r-median(v),q.tt)) say("thông thường",e.c,e.d,r-median(v),q.tt,v.length); }
  /* mô phỏng */
  const s=e.gd[5], i=L.findIndex(x=>x.d>e.rec[0]||(x.d===e.rec[0]&&e.rec[1]<"09:00:00")), sell=idxOf(L,days[s.b]); n+=3; if(L[i].d!==days[s.a]) say("phiên mua",e.c,e.d,L[i].d,days[s.a]); if(sell<i+4||(!s.late&&sell!==i+4)) say("phiên bán",e.c,e.d);
  const c=costOf(L,i), gr=L[sell].c/L[i].o-1, net=(L[sell].c*(1-c)*(1-.0025/(1-c)))/(L[i].o*(1+c+.0015))-1; if(!near(gr,s.g)||!near(net,s.r,1e-9)) say("lãi",e.c,e.d,gr,s.g,net,s.r); }

/* ---------- 2. thống kê ---------- */
/* gom cụm bằng duyệt đồ thị thay vì hợp nhất tập */
function comps(E,h){ const adj=E.map(()=>[]), by={}, me={}; E.forEach((e,i)=>{ const k=e.i+"|"+(e.sec||"#"+e.c); if(by[k]!=null){ adj[i].push(by[k]); adj[by[k]].push(i); } else by[k]=i; (me[e.c]=me[e.c]||[]).push(i); }); for(const c in me){ const L=me[c].sort((x,y)=>E[x].p0-E[y].p0); for(let k=1;k<L.length;k++) if(E[L[k]].p0-E[L[k-1]].p0<h){ adj[L[k]].push(L[k-1]); adj[L[k-1]].push(L[k]); } }
  const id=new Array(E.length).fill(-1); let k=0; for(let i=0;i<E.length;i++){ if(id[i]>=0) continue; const st=[i]; id[i]=k; while(st.length) for(const j of adj[st.pop()]) if(id[j]<0){ id[j]=k; st.push(j); } k++; } return id; }
let X=123456789; const rnd=()=>{ X^=X<<13; X^=X>>>17; X^=X<<5; return (X>>>0)/4294967296; };
function ci(v,g){ const G={}; g.forEach((k,i)=>(G[k]=G[k]||[]).push(v[i])); const L=Object.values(G), o=[]; for(let b=0;b<300;b++){ const s=[]; for(let k=0;k<L.length;k++) for(const x of L[Math.floor(rnd()*L.length)]) s.push(x); o.push(median(s)); } o.sort((x,y)=>x-y); return [o[7],o[292]]; }
let st=0, worst=0; const P=[];
for(const key in out.rows){ const E=raw.filter(e=>e.key===key); if(!E.length||key==="chuyen-san") continue;
  const cmp=(name,F,h,u,med)=>{ const id=comps(F.map(x=>x.e),h), cl=new Set(id).size; n+=2; st++; if(F.length!==u.n||cl!==u.cl) say("số mẫu, cụm",name,F.length,u.n,cl,u.cl); if(cl<30){ if(med!=null) say("nêu kết quả khi dưới 30 cụm",name); return; } const T=Math.max(h,5), v=F.map(x=>x.v), first={}; F.forEach((x,i)=>first[id[i]]=Math.min(first[id[i]]??1e9,x.e.i)); const nb=new Set(Object.values(first).map(x=>Math.floor(x/T))).size; if(nb!==u.nb) say("khối",name,nb,u.nb); if(!near(median(v),med,5.1e-5)) say("trung vị",name,median(v),med); return {v,id,bl:F.map(x=>Math.floor(x.e.i/T))}; };
  for(const h of [1,5,20,60]){ const u=out.rows[key].m[h], F=E.filter(e=>e.m[h].st==="ok"&&e.m[h].mt!=null).map(e=>({e,v:e.m[h].mt})), z=cmp(key+" "+h,F,h,u,u.med); if(u.p!=null) P.push(u); if(z&&h===5){ const a=ci(z.v,z.id), b=ci(z.v,z.bl), w=b[1]-b[0]>a[1]-a[0]?b:a, W=u.ci[1]-u.ci[0], d=Math.max(Math.abs(w[0]-u.ci[0]),Math.abs(w[1]-u.ci[1]))/(W||1); n++; worst=Math.max(worst,d); if(d>.35) say("khoảng tin cậy",key,w,u.ci); } }
  for(const k of ["gd","tn"]) for(const h of [5,20,60]){ const u=out.rows[key][k][h]; if(u.mt.p!=null) P.push(u.mt); if(k==="gd") cmp(key+" mô phỏng "+h,E.filter(e=>e.gd[h]&&e.gd[h].st==="ok"&&e.gd[h].mt).map(e=>({e,v:e.gd[h].mt[1]})),h,Object.assign({},u,{n:u.n}),u.mt.med); } }
P.sort((a,b)=>a.p-b.p); let k=0; P.forEach((u,i)=>{ if(u.p<=.1*(i+1)/P.length) k=i+1; }); const sig=P.filter(u=>u.sig).length; n++; if(k!==sig||P.length!==out.tests) say("Benjamini–Hochberg",k,sig,P.length,out.tests);
console.log(`Đối chiếu độc lập (${out.method.id}): ${N} sự kiện mẫu, ${st} nhóm thống kê, ${n} phép so, sai lệch ${bad.length}; mép khoảng tin cậy lệch nhiều nhất ${(worst*100).toFixed(0)}% bề rộng (do lấy mẫu lại ngẫu nhiên); ${Math.round((Date.now()-t0)/1000)} giây`); for(const b of bad.slice(0,15)) console.log("  "+JSON.stringify(b)); if(bad.length) process.exitCode=1;
