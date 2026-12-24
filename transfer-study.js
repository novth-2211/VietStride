/* VietStride: dữ liệu nghiên cứu đợt chuyển sàn (đầu vào cho Event–Price Reaction Engine, Giai đoạn 2D). Chạy sau archive.ps1, trước cổng chất lượng.
   Ghi thêm vào kho (có trong manifest.files nên lần chạy sau archive.ps1 chép lại):
     a/status-now.json    mã đang bị cảnh báo, kiểm soát, hạn chế, đình chỉ (bản gọn cho trang): [trạng thái, từ ngày, văn bản, ngày công bố, ngày hiệu lực | null, sắp đổi]
     a/status-eff.json    ngày hiệu lực đọc từ nội dung công bố của Sở {id văn bản: ngày | 0 = nội dung không ghi}; mỗi văn bản chỉ hỏi một lần
     a/status.json        trạng thái giao dịch từng mã theo ngày, từ văn bản của Sở (trade-status.js)
     a/xfer/<id>.json     từng mã: 61 phiên trước và 60 phiên sau khi chuyển; giá gốc c, giá điều chỉnh ac, khối lượng v, GTGD khớp lệnh val (triệu đồng),
                          khối lượng thỏa thuận pv; chỉ số tổng hợp theo cửa sổ -60, -20, -5, +1, +5, +20, +60 phiên
     a/xfer/<id>-liq.json thanh khoản theo ngày: HOSE cũ, nhóm chuyển sàn, HOSE sau chuyển giao, HNX còn lại, UPCoM, toàn thị trường; tập mã so sánh nhất quán
   Quy ước:
   - Phiên -1 là phiên cuối ở sàn cũ, phiên +1 là phiên đầu ở sàn mới. Ngày tạm ngừng không phải phiên của mã, không tính vào cửa sổ, không điền 0.
   - Số chưa có thì để null và ghi done:false. Không suy diễn, không điền thay.
   - Phiên +1 chỉ khớp lệnh lô chẵn: ghi cờ restricted; so sánh thanh khoản chỉ dùng khớp lệnh (thỏa thuận để riêng).
   - Hiệu suất tương đối: trừ VN-Index, và trừ trung vị ngành của các mã KHÔNG chuyển sàn (nhóm đối chứng không bị chính sự kiện tác động).
   - Từ ngày chuyển, VN-Index gồm cả nhóm chuyển sàn; vì vậy lưu thêm so sánh với ngành đối chứng.
   Chạy: node transfer-study.js. Chỉ gọi mạng để đọc nội dung văn bản trạng thái chưa đọc (VNDirect news); không đọc được thì để trống, lần sau hỏi lại (VS_OFFLINE=1: không gọi). Kiểm thử: tests/transfer.test.js */
"use strict";
const fs=require("fs"), path=require("path");
const X0=require("./exchange.js"), TS=require("./trade-status.js");
const PRE=61, POST=60, WIN=[["pre60",-60],["pre20",-20],["pre5",-5],["post1",1],["post5",5],["post20",20],["post60",60]];
const num=x=>typeof x==="number"&&isFinite(x);
const med=a=>{ const s=a.filter(num).sort((x,y)=>x-y), n=s.length; return n?(n%2?s[(n-1)/2]:(s[n/2-1]+s[n/2])/2):null; };
const avg=a=>{ const s=a.filter(num); return s.length?s.reduce((p,x)=>p+x,0)/s.length:null; };
const r=(x,d=5)=>num(x)?+x.toFixed(d):null;

/* gộp các tệp a/p/<năm>-<chữ cái>.json thành chuỗi theo ngày; chỉ giữ các ngày từ from */
function series(shards,from){
  const P={}; for(const s of shards) if(s&&s.t&&s.s) for(const c in s.s){ const q=s.s[c], m=P[c]=P[c]||new Map(); s.t.forEach((d,i)=>{ if(d<from) return; const c0=q.c&&q.c[i]; if(!num(c0)) return;
    m.set(d,{c:c0,ac:q.ac&&num(q.ac[i])?q.ac[i]:c0,v:q.v&&num(q.v[i])?q.v[i]:0,val:q.val&&num(q.val[i])?q.val[i]:0,pv:q.pv&&num(q.pv[i])?q.pv[i]:null}); }); }
  return P;
}
/* lịch phiên quanh đợt chuyển sàn: vị trí -61…-1 và +1…+60 */
function calendar(dates,t){
  const pre=dates.filter(d=>d<=t.last).slice(-PRE), post=dates.filter(d=>d>=t.first).slice(0,POST);
  return {off:[...pre.map((_,i)=>i-pre.length),...post.map((_,i)=>i+1)],dates:[...pre,...post],nPre:pre.length,nPost:post.length};
}
/* chỉ số tổng hợp của một chuỗi trên các cửa sổ. rec(k): bản ghi tại vị trí k (−61…−1, 1…60) hoặc null; bench: [tên, hàm lợi nhuận(a,b)] */
function windows(rec,cal,bench){
  const pos=o=>o<0?cal.nPre+o:cal.nPre+o-1, has=o=>{ const p=pos(o); return p>=0&&p<cal.off.length&&cal.off[p]===o; }, out={};
  const px=o=>{ const x=has(o)?rec(pos(o)):null; return x&&x.ac>0?x.ac:null; };
  const base=avg(range(-60,-1).map(o=>{ const x=has(o)?rec(pos(o)):null; return x?x.val:null; }));
  for(const [name,w] of WIN){
    const O=w<0?range(w,-1):range(1,w), a=w<0?w-1:-1, b=w<0?-1:w, R=O.map(o=>has(o)?rec(pos(o)):null), ok=R.filter(Boolean);
    const p0=px(a), p1=px(b), ret=p0&&p1?p1/p0-1:null, dr=[]; for(const o of O){ const q=o===1?-1:o-1, y=px(o), x=px(q); if(x&&y) dr.push(y/x-1); }
    const m=avg(dr), vol=dr.length>=3?Math.sqrt(dr.reduce((s,z)=>s+(z-m)**2,0)/(dr.length-1)):null, val=avg(ok.map(x=>x.val));
    const e=out[name]={done:O.every(has),n:ok.length,nTrade:ok.filter(x=>x.v>0).length,ret:r(ret),vol:r(vol),v:r(avg(ok.map(x=>x.v)),0),val:r(val,2),pv:r(avg(ok.map(x=>x.pv)),0),valR:w>0&&base?r(val==null?null:val/base,3):null};
    for(const [k,f] of bench){ const z=ret==null?null:f(a,b); e[k]=z==null?null:r(ret-z); }
    if(w>0) e.restricted=1;                                                                            // cửa sổ có phiên đầu bị hạn chế phương thức giao dịch
  }
  return out;
}
function range(a,b){ const o=[]; for(let i=a;i<=b;i++) if(i!==0) o.push(i); return o; }

/* D: {dates, P, idx:Map(ngày→VN-Index), uni, XF, status} */
function study(D,t){
  const cal=calendar(D.dates,t), S=new Set(t.codes), info={}; for(const s of D.uni.stocks) info[s.c]=s;
  const at=(c,p)=>{ const m=D.P[c]; return m&&m.get(cal.dates[p])||null; }, pos=o=>o<0?cal.nPre+o:cal.nPre+o-1;
  const two=f=>(a,b)=>{ const x=f(pos(a)), y=f(pos(b)); return x>0&&y>0?y/x-1:null; };
  const ixR=two(p=>D.idx.get(cal.dates[p])), memo={};
  const secR=i=>(a,b)=>{ const k=i+"|"+a+"|"+b; if(k in memo) return memo[k]; const L=[]; for(const s of D.uni.stocks){ if(s.i!==i||S.has(s.c)) continue; const x=at(s.c,pos(a)), y=at(s.c,pos(b)); if(x&&y&&x.ac>0&&y.ac>0&&y.v>0) L.push(y.ac/x.ac-1); } return memo[k]=L.length>=3?med(L):null; };
  const codes={};
  for(const c of t.codes){ const s=info[c]||{}, g=k=>cal.dates.map((_,p)=>{ const x=at(c,p); return x?x[k]:null; }), st=TS.at(D.status,c,t.last);
    codes[c]={i:s.i||null,i4:s.i4||null,st:st?st.st:[],mcap:s.fu&&num(s.fu.mcap)?s.fu.mcap:null,d:{c:g("c"),ac:g("ac"),v:g("v"),val:g("val"),pv:g("pv")},
      w:windows(p=>at(c,p),cal,[["relIx",ixR],["relSec",s.i?secR(s.i):()=>null]])}; }
  /* nhóm: trung vị theo mã, để một vài mã lớn không quyết định kết quả; đối chứng là HOSE cũ và UPCoM trên cùng các phiên */
  const grpOf=L=>{ const W=L.map(c=>codes[c]?codes[c].w:windows(p=>at(c,p),cal,[["relIx",ixR]])), o={n:L.length}; for(const [k] of WIN) o[k]={done:cal.nPre+cal.nPost>0&&W.some(w=>w[k].done),n:W.filter(w=>num(w[k].ret)).length,ret:r(med(W.map(w=>w[k].ret))),relIx:r(med(W.map(w=>w[k].relIx))),vol:r(med(W.map(w=>w[k].vol))),valR:r(med(W.map(w=>w[k].valR)),3)}; return o; };
  const other=f=>D.uni.stocks.filter(s=>!S.has(s.c)&&s.f===f).map(s=>s.c), sec={}; for(const c of t.codes){ const i=codes[c].i||"Chưa phân ngành"; (sec[i]=sec[i]||[]).push(c); }
  return {v:1,id:t.id,type:"chuyen-san",at:D.at,asOf:D.dates[D.dates.length-1],event:{from:t.from,to:t.to,last:t.last,halt:t.halt,first:t.first,full:t.full||null,rules:t.rules||null,legal:t.legal},
    note:"Phiên -1 là phiên cuối ở "+t.from+", +1 là phiên đầu ở "+t.to+"; ngày tạm ngừng không tính là phiên. Phiên +1 chỉ khớp lệnh lô chẵn. val: triệu đồng, chỉ khớp lệnh.",
    off:cal.off,dates:cal.dates,index:cal.dates.map(d=>D.idx.get(d)??null),done:cal.nPost>=POST,codes,
    groups:{chuyen:grpOf(t.codes),hoseCu:grpOf(other("HOSE")),upcom:grpOf(other("UPCOM"))},sectors:Object.fromEntries(Object.entries(sec).map(([i,L])=>[i,grpOf(L)]))};
}
/* thanh khoản theo ngày, tách nhóm. cmp: các mã HOSE cũ và nhóm chuyển sàn có bản ghi đủ ở cả đoạn trước chuyển sàn, không bị đình chỉ: dùng để so trước và sau trên cùng một tập mã */
function liquidity(D,t){
  const cal=calendar(D.dates,t), from=cal.dates[0], to=cal.nPost>=POST?cal.dates[cal.dates.length-1]:"9999", T=D.dates.filter(d=>d>=from&&d<=to), S=new Set(t.codes);
  const K=["hoseCu","chuyen","hose","hnxKhac","upcom","tong"], o={}; for(const k of K) o[k]={val:T.map(()=>0),pval:T.map(()=>0),n:T.map(()=>0)};
  const cmp=[], preD=cal.dates.slice(1,cal.nPre);
  for(const s of D.uni.stocks){ const c=s.c, m=D.P[c]; if(!m) continue; const tr=S.has(c), was=D.XF.floorAt(c,t.last,s.f);
    if((tr||was==="HOSE")&&!TS.blocked(TS.at(D.status,c,t.last))&&preD.length&&preD.every(d=>m.has(d))) cmp.push(c);
    T.forEach((d,i)=>{ const x=m.get(d); if(!x||t.hs.has(d)&&tr&&!(x.v>0)) return; const f=D.XF.floorAt(c,d,s.f), pv=x.pv>0?x.pv*x.c/1000:0;
      const add=k=>{ o[k].val[i]+=x.val; o[k].pval[i]+=pv; if(x.v>0) o[k].n[i]++; };
      add("tong"); if(tr) add("chuyen"); if(f==="HOSE"){ add("hose"); if(!tr) add("hoseCu"); } else if(f==="UPCOM") add("upcom"); else if(!tr) add("hnxKhac"); }); }
  const live=T.map(d=>!t.hs.has(d)), cs=new Set(cmp), cv=T.map((d,i)=>live[i]?[...cs].reduce((p,c)=>{ const x=D.P[c].get(d); return p+(x?x.val:0); },0):null);
  for(const k of K) for(const f of ["val","pval"]) o[k][f]=o[k][f].map(x=>r(x,0));
  o.chuyen.val=o.chuyen.val.map((x,i)=>live[i]||x?x:null); o.chuyen.pval=o.chuyen.pval.map((x,i)=>live[i]||x?x:null); o.chuyen.n=o.chuyen.n.map((x,i)=>live[i]||x?x:null);
  const ph=T.map(d=>d<=t.last?"truoc":d<t.first?"nghi":d===t.first?"phien-dau":"sau"), mean=(k,p)=>r(avg(o[k].val.filter((_,i)=>p.includes(ph[i]))),0);
  return {v:1,id:t.id,at:D.at,asOf:D.dates[D.dates.length-1],unit:"triệu đồng; val: khớp lệnh, pval: thỏa thuận (khối lượng × giá đóng cửa, ước tính)",
    note:"hose = sàn HOSE theo ngày hiệu lực (từ "+t.first+" gồm cả nhóm chuyển sàn). So trước và sau: dùng cmp (cùng một tập mã), hoặc hoseCu và chuyen riêng; không so hose trước với hose sau. Phiên đầu không có thỏa thuận và lô lẻ.",
    t:T,phase:ph,...o,cmp:{n:cmp.length,nChuyen:cmp.filter(c=>S.has(c)).length,codes:cmp,val:cv.map(x=>r(x,0))},
    mean:Object.fromEntries(K.map(k=>[k,{truoc:mean(k,["truoc"]),nghi:k==="chuyen"?null:mean(k,["nghi"]),sau:mean(k,["phien-dau","sau"])}]))};
}
/* đọc ngày hiệu lực của các văn bản chưa hỏi. get(danh sách id) → các dòng tin của VNDirect; E được ghi thêm tại chỗ, lỗi thì dừng, giữ phần đã đọc */
async function readEff(S,E,get){
  const pub={}; for(const c in S) for(const e of S[c]) if(e[2]&&!(e[2] in E)) pub[e[2]]=e[0]; const ids=Object.keys(pub); let n=0;
  for(let i=0;i<ids.length;i+=100){ const part=ids.slice(i,i+100); let L; try{ L=await get(part); }catch(e){ return {asked:ids.length,read:n,err:e.message}; } if(!Array.isArray(L)) return {asked:ids.length,read:n,err:"sai cấu trúc"};
    for(const x of L){ const id=String(x.newsId); if(id in pub){ E[id]=TS.effective(x.newsContent,pub[id])||0; n++; } } }
  return {asked:ids.length,read:n,err:null};
}
module.exports={PRE,POST,WIN,series,calendar,windows,study,liquidity,readEff};

if(require.main===module) (async()=>{
  const DIR=process.env.DATA_DIR||path.join(__dirname,"data"), A=path.join(DIR,"a"), rd=p=>JSON.parse(fs.readFileSync(path.join(A,p),"utf8").replace(/^\uFEFF/,"")), has=p=>fs.existsSync(path.join(A,p));
  const wr=(p,o)=>{ const f=path.join(A,p); fs.mkdirSync(path.dirname(f),{recursive:true}); fs.writeFileSync(f,JSON.stringify(o)); return fs.statSync(f).size; };
  const man=rd("manifest.json"), files=Object.keys(man.files||{}), uni=JSON.parse(fs.readFileSync(path.join(DIR,"universe.json"),"utf8").replace(/^\uFEFF/,""));
  const XF=X0.create({transfers:X0.T},has("floor.json")?rd("floor.json"):{h:X0.H}), at=new Date().toISOString().slice(0,16).replace("T"," ")+"Z";
  const rows=[].concat(...files.filter(f=>/^disc\//.test(f)&&has(f)).map(f=>rd(f).r||[])), status=TS.build(rows,XF);
  /* ngày hiệu lực: tách khỏi ngày công bố */
  const eff=has("status-eff.json")?rd("status-eff.json").e||{}:{};
  if(!process.env.VS_OFFLINE){ const q=await readEff(status,eff,async L=>{ const x=await fetch("https://api-finfo.vndirect.com.vn/v4/news?q=newsId:"+L.join(",")+"&size=200",{headers:{"User-Agent":"Mozilla/5.0 (compatible; VietStride)"},signal:AbortSignal.timeout(30000)}); if(!x.ok) throw new Error("HTTP "+x.status); return (await x.json()).data; });
    if(q.asked) console.log(`Ngày hiệu lực: hỏi ${q.asked} văn bản, đọc được ${q.read}${q.err?"; dừng vì "+q.err:""}`); }
  man.files["status-eff.json"]=wr("status-eff.json",{v:1,at,note:"Ngày hiệu lực ghi trong nội dung công bố của Sở; 0 = nội dung không ghi (HNX, UPCoM chỉ có bản chụp PDF).",e:eff}); const nEff=TS.applyEff(status,eff);
  /* đối chiếu với khớp lệnh thật trong kho */
  const act={}; for(const f of files){ if(!/^p\/202[4-9]/.test(f)||!has(f)) continue; const s=rd(f); for(const c in s.s) if(status[c]&&status[c].some(e=>TS.blocked({st:e[1]}))) s.t.forEach((d,i)=>{ if(s.s[c].v&&s.s[c].v[i]>0) (act[c]=act[c]||[]).push(d); }); }
  for(const c in act) act[c].sort(); const fixed=TS.reconcile(status,(c,d)=>(act[c]||[]).filter(x=>x>d));
  if(fixed.length) console.log(`Trạng thái: ${fixed.length} mã ghi đình chỉ, tạm ngừng nhưng vẫn khớp lệnh, đã bỏ trạng thái này: ${fixed.slice(0,20).join(", ")}`);
  man.files["status.json"]=wr("status.json",{v:1,at,from:"2024-01-01",note:"Trạng thái giao dịch theo văn bản của Sở: [ngày công bố, trạng thái, id, tiêu đề, hủy, ngày hiệu lực]. Không có ngày hiệu lực = nội dung công bố không ghi. Mã không có dòng: chưa thấy văn bản nào từ 01/2024.",s:status});
  const today=man.lastDate, cnt={}, cur={}; for(const c in status){ const x=TS.at(status,c,today); if(x&&(x.st.length||x.next)){ cur[c]=[x.st,x.since,x.id,x.pub,x.eff]; if(x.next) cur[c].push([x.next.st,x.next.pub,x.next.eff]); } if(x) for(const s of x.st) cnt[s]=(cnt[s]||0)+1; }
  man.files["status-now.json"]=wr("status-now.json",{v:1,at,asOf:today,s:cur});                 // bản gọn cho trang: chỉ mã đang mang trạng thái
  console.log(`Trạng thái giao dịch: ${rows.length} công bố, ${Object.keys(status).length} mã có văn bản; hiện tại ${JSON.stringify(cnt)}; ${nEff} văn bản có ngày hiệu lực; trong ${Object.keys(cur).length} mã đang mang trạng thái, ${Object.values(cur).filter(x=>x[4]).length} mã rõ ngày hiệu lực`);
  const ix=rd("ix.json").VNINDEX, idx=new Map(ix.t.map((d,i)=>[d,ix.c[i]])), dates=ix.t.filter(d=>d<=today);
  for(const t of XF.T){ const c0=calendar(dates,t); if(!c0.nPre) continue;
    const f="xfer/"+t.id+".json"; if(has(f)&&c0.nPost>=POST&&rd(f).done){ console.log(`Đợt ${t.id}: đã đủ ${POST} phiên sau chuyển sàn, giữ nguyên`); continue; }
    const y0=c0.dates[0].slice(0,4), P=series(files.filter(q=>/^p\//.test(q)&&q.slice(2,6)>=y0&&has(q)).map(rd),c0.dates[0]), D={dates,P,idx,uni,XF,status,at};
    const s=study(D,t), l=liquidity(D,t); man.files[f]=wr(f,s); man.files["xfer/"+t.id+"-liq.json"]=wr("xfer/"+t.id+"-liq.json",l);
    console.log(`Đợt ${t.id}: ${Object.keys(s.codes).length} mã, ${c0.nPre-1} phiên trước, ${c0.nPost} phiên sau; tập so sánh ${l.cmp.n} mã (${l.cmp.nChuyen} mã chuyển sàn); ${Math.round(man.files[f]/1024)} KB`); }
  (man.status=man.status||{}).xfer="ok: "+at; wr("manifest.json",man);
})().catch(e=>{ console.log("::warning::Trạng thái giao dịch, nghiên cứu chuyển sàn: "+e.message); process.exit(1); });
