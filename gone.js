/* VietStride: mã từng giao dịch từ 11/2021 nhưng không còn trong danh mục hiện tại (hủy niêm yết, sáp nhập…). Nạp một lần vào a/gone.json để
   lịch sử độ rộng, tỷ trọng ngành và phản ứng sự kiện không chỉ gồm các mã còn sống tới hôm nay (thiên lệch sống sót).
   Mã rời danh mục sau này vẫn nằm trong kho a/p nên không cần nạp thêm. Nguồn: VNDirect stock_prices (miễn phí, chỉ đọc).
   a/gone.json: {v, at, probe:[ngày đã dò], f:{mã: sàn cuối}, t:[ngày], s:{mã:{o,h,l,c,ac,v,val}}}, cùng cấu trúc tệp a/p. Phân ngành của các mã này không có: để trống.
   Chạy: node gone.js (sau archive.ps1). Đã có tệp thì bỏ qua. Lỗi nguồn thì không ghi tệp thiếu, lần sau làm lại. */
"use strict";
const fs=require("fs"), path=require("path");
const V="https://api-finfo.vndirect.com.vn/v4/stock_prices";
/* các ngày dò: phiên đầu, phiên cuối mỗi quý, phiên cuối */
function probes(dates){ const o=new Set([dates[0],dates[dates.length-1]]); for(let i=1;i<dates.length;i++){ const q=d=>d.slice(0,4)+Math.floor((+d.slice(5,7)-1)/3); if(q(dates[i])!==q(dates[i-1])) o.add(dates[i-1]); } return [...o].sort(); }
function pack(rows,dates){
  const di=new Map(dates.map((d,i)=>[d,i])), s={}, f={}, num=x=>typeof x==="number"&&isFinite(x);
  for(const r of rows.slice().sort((a,b)=>a.date<b.date?-1:1)){ const i=di.get(r.date); if(i==null||!(r.close>0)) continue; f[r.code]=r.floor;
    const q=s[r.code]=s[r.code]||Object.fromEntries(["o","h","l","c","ac","v","val"].map(k=>[k,new Array(dates.length).fill(null)]));
    q.o[i]=r.open>0?r.open:null; q.h[i]=num(r.high)?r.high:null; q.l[i]=num(r.low)?r.low:null; q.c[i]=r.close; q.ac[i]=r.adClose>0?r.adClose:r.close; q.v[i]=num(r.nmVolume)?r.nmVolume:0; q.val[i]=num(r.nmValue)?Math.round(r.nmValue/1e4)/100:0; }
  return {f,s};
}
module.exports={probes,pack};
if(require.main===module) (async()=>{
  const DIR=process.env.DATA_DIR||path.join(__dirname,"data"), A=path.join(DIR,"a"), rd=p=>JSON.parse(fs.readFileSync(path.join(A,p),"utf8").replace(/^\uFEFF/,"")), F=path.join(A,"gone.json");
  if(fs.existsSync(F)){ console.log(`Mã đã rời danh mục: đã có ${Object.keys(rd("gone.json").s).length} mã, không nạp lại`); return; }
  const man=rd("manifest.json"), dates=rd("ix.json").VNINDEX.t.filter(d=>d<=man.lastDate), have=new Set();
  for(const f of Object.keys(man.files)) if(/^p\//.test(f)) for(const c in rd(f).s) have.add(c);
  const get=async q=>{ for(let k=0;;k++) try{ const x=await fetch(V+"?"+q,{headers:{"User-Agent":"Mozilla/5.0 (compatible; VietStride)"},signal:AbortSignal.timeout(40000)}); if(!x.ok) throw new Error("HTTP "+x.status); const j=await x.json(); if(!Array.isArray(j.data)) throw new Error("sai cấu trúc"); return j.data; }catch(e){ if(k>=3) throw e; await new Promise(r=>setTimeout(r,1500*(k+1))); } };
  const each=async(L,f,n)=>{ const q=L.slice(); await Promise.all(Array.from({length:n},async()=>{ while(q.length) await f(q.shift()); })); };
  const P=probes(dates), gone=new Set(); await each(P,async d=>{ for(const r of await get(`q=type:STOCK~date:${d}&size=3000&fields=code`)) if(!have.has(r.code)&&/^[A-Z0-9]{3}$/.test(r.code)) gone.add(r.code); },4);
  const rows=[], L=[...gone].sort(); await each(L,async c=>{ rows.push(...await get(`q=code:${c}~date:gte:${dates[0]}&size=2000&fields=code,date,floor,open,high,low,close,adClose,nmVolume,nmValue`)); },6);
  const o=Object.assign({v:1,at:new Date().toISOString().slice(0,16).replace("T"," ")+"Z",probe:P,t:dates},pack(rows,dates)); fs.writeFileSync(F,JSON.stringify(o));
  man.files["gone.json"]=fs.statSync(F).size; fs.writeFileSync(path.join(A,"manifest.json"),JSON.stringify(man));
  console.log(`Mã đã rời danh mục: dò ${P.length} ngày, thêm ${Object.keys(o.s).length} mã, ${rows.length} dòng, ${Math.round(man.files["gone.json"]/1024)} KB`);
})().catch(e=>{ console.log("::warning::Mã đã rời danh mục: "+e.message); process.exit(1); });
