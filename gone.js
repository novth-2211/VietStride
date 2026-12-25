/* VietStride: mã từng giao dịch từ 11/2021 nhưng không còn trong danh mục hiện tại (hủy niêm yết, sáp nhập…). Nạp một lần vào a/gone.json để
   lịch sử độ rộng, tỷ trọng ngành và phản ứng sự kiện không chỉ gồm các mã còn sống tới hôm nay (thiên lệch sống sót).
   Mã rời danh mục sau này vẫn nằm trong kho a/p nên không cần nạp thêm. Nguồn: VNDirect stock_prices (miễn phí, chỉ đọc).
   a/gone.json: {v, at, probe:[ngày đã dò], f:{mã: sàn cuối}, t:[ngày], s:{mã:{o,c,ac,v,val}}}, cùng cấu trúc tệp a/p, bỏ giá cao và thấp. Phân ngành: a/mi/sec.json (sổ phân ngành, ghi mỗi ngày).
   Chạy: node gone.js (sau archive.ps1). Đã có tệp thì chỉ đối chiếu với danh sách hủy niêm yết chính thức và nạp phần thiếu. Lỗi nguồn thì không ghi tệp thiếu, lần sau làm lại. */
"use strict";
const fs=require("fs"), path=require("path");
const V="https://api-finfo.vndirect.com.vn/v4/stock_prices";
/* các ngày dò: phiên đầu, phiên cuối mỗi quý, phiên cuối */
function probes(dates){ const o=new Set([dates[0],dates[dates.length-1]]); for(let i=1;i<dates.length;i++){ const q=d=>d.slice(0,4)+Math.floor((+d.slice(5,7)-1)/3); if(q(dates[i])!==q(dates[i-1])) o.add(dates[i-1]); } return [...o].sort(); }
function pack(rows,dates){
  const di=new Map(dates.map((d,i)=>[d,i])), s={}, f={}, num=x=>typeof x==="number"&&isFinite(x);
  for(const r of rows.slice().sort((a,b)=>a.date<b.date?-1:1)){ const i=di.get(r.date); if(i==null||!(r.close>0)) continue; f[r.code]=r.floor;
    const q=s[r.code]=s[r.code]||Object.fromEntries(["o","c","ac","v","val"].map(k=>[k,new Array(dates.length).fill(null)]));
    q.o[i]=r.open>0?r.open:null; q.c[i]=r.close; q.ac[i]=r.adClose>0?r.adClose:r.close; q.v[i]=num(r.nmVolume)?r.nmVolume:0; q.val[i]=num(r.nmValue)?Math.round(r.nmValue/1e4)/100:0; }
  return {f,s};
}
/* sổ phân ngành: mỗi mã một danh sách [ngày thấy lần đầu, ngành]; chỉ thêm dòng khi nguồn đổi ngành. Trước ngày đầu sổ không biết phân ngành cũ */
function secLog(old,groups,day){ const o=old||{v:1,note:"Phân ngành theo ngày hệ thống ghi nhận. Trước ngày đầu tiên của mỗi mã: không có dữ liệu lịch sử, đang dùng phân ngành ghi nhận lần đầu.",n:[],c:{}}; let ch=0;
  for(const g of groups) for(const x of String(g.codeList||"").split(",")){ const c=x.trim(), n=String(g.vietnameseName||"").trim(); if(!/^[A-Z0-9]{3}$/.test(c)||!n) continue; let i=o.n.indexOf(n); if(i<0) i=o.n.push(n)-1; const L=o.c[c]=o.c[c]||[]; if(!L.length||L[L.length-1][1]!==i){ if(L.length&&L[L.length-1][0]===day) L[L.length-1][1]=i; else L.push([day,i]); ch++; } } o.last=day; o.ch=ch; return o; }
module.exports={probes,pack,secLog};
if(require.main===module) (async()=>{
  const DIR=process.env.DATA_DIR||path.join(__dirname,"data"), A=path.join(DIR,"a"), rd=p=>JSON.parse(fs.readFileSync(path.join(A,p),"utf8").replace(/^\uFEFF/,"")), F=path.join(A,"gone.json"), day=new Date(Date.now()+7*36e5).toISOString().slice(0,10);
  const man=rd("manifest.json"), dates=rd("ix.json").VNINDEX.t.filter(d=>d<=man.lastDate), have=new Set(), API=V.replace("/stock_prices",""), wr=(p,o)=>{ const f=path.join(A,p); fs.mkdirSync(path.dirname(f),{recursive:true}); fs.writeFileSync(f,JSON.stringify(o)); man.files[p]=fs.statSync(f).size; fs.writeFileSync(path.join(A,"manifest.json"),JSON.stringify(man)); };
  const get=async u=>{ for(let k=0;;k++) try{ const x=await fetch(u,{headers:{"User-Agent":"Mozilla/5.0 (compatible; VietStride)"},signal:AbortSignal.timeout(40000)}); if(!x.ok) throw new Error("HTTP "+x.status); const j=await x.json(); if(!Array.isArray(j.data)) throw new Error("sai cấu trúc"); return j.data; }catch(e){ if(k>=3) throw e; await new Promise(r=>setTimeout(r,1500*(k+1))); } };
  const each=async(L,f,n)=>{ const q=L.slice(); await Promise.all(Array.from({length:n},async()=>{ while(q.length) await f(q.shift()); })); };
  try{ const g=await get(API+"/industry_classification?q=industryLevel:2&size=100"); if(g.length<10) throw new Error("chỉ có "+g.length+" ngành"); const s=secLog(fs.existsSync(path.join(A,"mi/sec.json"))?rd("mi/sec.json"):null,g,day); wr("mi/sec.json",s); console.log(`Sổ phân ngành: ${Object.keys(s.c).length} mã, ${s.n.length} ngành, ${s.ch} thay đổi hôm nay`); }catch(e){ console.log("::warning::Sổ phân ngành: "+e.message); }
  for(const f of Object.keys(man.files)) if(/^p\//.test(f)) for(const c in rd(f).s) have.add(c);
  const price=async(c,rows)=>rows.push(...await get(V+`?q=code:${c}~date:gte:${dates[0]}&size=2000&fields=code,date,floor,open,close,adClose,nmVolume,nmValue`));
  let o; if(fs.existsSync(F)) o=rd("gone.json"); else {
    const P=probes(dates), gone=new Set(), rows=[]; await each(P,async d=>{ for(const r of await get(V+`?q=type:STOCK~date:${d}&size=3000&fields=code`)) if(!have.has(r.code)&&/^[A-Z0-9]{3}$/.test(r.code)) gone.add(r.code); },4);
    await each([...gone].sort(),c=>price(c,rows),6); o=Object.assign({v:1,at:new Date().toISOString().slice(0,16).replace("T"," ")+"Z",probe:P,t:dates},pack(rows,dates)); console.log(`Mã đã rời danh mục: dò ${P.length} ngày, thêm ${Object.keys(o.s).length} mã, ${rows.length} dòng`); }
  /* đối chiếu với danh sách hủy niêm yết chính thức của nguồn từ phiên đầu kho; mã còn thiếu mà có giá thì nạp thêm */
  const L=await get(API+`/stocks?q=type:STOCK~status:delisted~delistedDate:gte:${dates[0]}&size=3000&fields=code,floor,delistedDate`), seen=new Set((o.official&&o.official.noPrice)||[]), miss=[...new Set(L.map(x=>x.code))].filter(c=>/^[A-Z0-9]{3}$/.test(c)&&!have.has(c)&&!o.s[c]&&!seen.has(c)), rows=[]; await each(miss,c=>price(c,rows),6);
  const z=pack(rows,o.t); Object.assign(o.f,z.f); Object.assign(o.s,z.s); for(const c of miss) if(!z.s[c]) seen.add(c); o.official={at:day,n:L.length,inArchive:L.filter(x=>have.has(x.code)).length,inGone:L.filter(x=>o.s[x.code]).length,added:Object.keys(z.s),noPrice:[...seen]}; wr("gone.json",o);
  console.log(`Danh sách hủy niêm yết của nguồn: ${L.length} mã; ${o.official.inGone} trong gone.json, ${o.official.inArchive} trong kho chính, vừa thêm ${o.official.added.length} (${o.official.added}), không có giá ${o.official.noPrice.length} (${o.official.noPrice}); tổng ${Object.keys(o.s).length} mã, ${Math.round(man.files["gone.json"]/1024)} KB`);
})().catch(e=>{ console.log("::warning::Mã đã rời danh mục: "+e.message); process.exit(1); });
