/* Chẩn đoán phép đo M9 bằng ngày ngẫu nhiên KHÔNG có tin (không in kết quả của loại tin nào). Dùng để tìm nguyên nhân placebo 60 phiên lệch và chọn cách ước lượng TRƯỚC khi xem kết quả sự kiện.
   So từng thay đổi một: cách lấy mẫu (cũ: chọn mã rồi chọn ngày; mới: chọn đều cặp mã, phiên) × cách tính (cụm: trung vị các trung vị cụm; cụm-lẻ: như trên nhưng cụm chẵn chọn ngẫu nhiên một trong hai giá trị giữa; sự kiện: trung vị mọi sự kiện).
   Chạy: PART=0..3 DATA_DIR=data node tools/m9-diag.js (mỗi PART một nhóm hạt giống, chạy song song được) */
"use strict";
const E=require("../event-study.js"), MI=require("../market-intel.js"), path=require("path"), {own,liqAt}=MI;
const med=a=>{ const s=a.slice().sort((x,y)=>x-y), n=s.length; return n?(n%2?s[(n-1)/2]:(s[n/2-1]+s[n/2])/2):null; }, avg=a=>a.reduce((x,y)=>x+y,0)/a.length, p2=x=>x==null?"—":(x*100).toFixed(3);
(async()=>{ const part=+(process.env.PART||0), SE=10, t0=Date.now(), {D,XF,from}=await E.loadAll(process.env.DATA_DIR||path.join(__dirname,"../data")), L=E.pairs(D,from), cs=Object.keys(D.px).filter(c=>own(D.px[c]).k.length>=100), T={};
  const add=(h,f,name,x)=>{ const k=[h,f,name].join("|"); (T[k]=T[k]||[]).push(x); };
  if(part===0){ /* không lấy mẫu: mọi cặp. Theo phiên phải bằng 0; theo ngành cho thấy ngành nào hơn thị trường */
    for(const h of [20,60]){ const M=E.measure(D,L.filter((_,i)=>i%3===0).map((x,k)=>E.fake(D,XF,x[0],x[1],k)),XF,null,{sim:false}).filter(x=>x.m[h].st==="ok"&&x.m[h].tt!=null), v=M.map(x=>x.m[h].tt); console.log(`TOAN-BO ${h}: ${v.length} cặp, trung vị ${p2(med(v))}%, bình quân ${p2(avg(v))}% (lệch phải)`);
      const w=M.filter(x=>x.m[h].mt!=null); console.log(`TOAN-BO ${h} tương đồng: ${w.length} cặp (${p2(w.length/M.length)}%), trung vị ${p2(med(w.map(x=>x.m[h].mt)))}%`); const g={}; for(const x of M){ const s=x.e.sec||"không ngành"; (g[s]=g[s]||[]).push(x); }
      for(const [s,z] of Object.entries(g).sort((a,b)=>b[1].length-a[1].length)) console.log(`  NGANH ${h} | ${s} | ${z.length} | so thông thường ${p2(med(z.map(x=>x.m[h].tt)))}% | có đối chứng ${p2(z.filter(x=>x.m[h].mt!=null).length/z.length)}%`); }
  }
  for(let s=0;s<SE;s++){ const seed=1000*part+s*37+11, R=E.rng(seed), old=[], nw=[]; for(let t=0;old.length<4000&&t<240000;t++){ const c=cs[Math.floor(R()*cs.length)], O=own(D.px[c]), p0=60+Math.floor(R()*(O.k.length-61)); if(D.dates[O.k[p0]]<from||!liqAt(O,p0)) continue; old.push(E.fake(D,XF,c,p0,old.length)); }
    for(let k=0;k<4000;k++){ const x=L[Math.floor(R()*L.length)]; nw.push(E.fake(D,XF,x[0],x[1],k)); }
    for(const [nm,Z] of [["mẫu cũ",old],["mẫu mới",nw]]){ const M=E.measure(D,Z,XF,null,{sim:false}); for(const h of E.H) for(const f of ["tt","mt","sec"]){ const X=M.filter(x=>x.m[h].st==="ok"&&x.m[h][f]!=null).map(x=>({e:x.e,v:x.m[h][f]})); if(!X.length) continue;
        const C=E.clusters(X.map(x=>x.e),h), g={}; C.forEach((c,i)=>(g[c]=g[c]||[]).push(X[i].v)); const K=Object.values(g), odd=K.map(v=>{ const q=v.slice().sort((a,b)=>a-b), n=q.length; return n%2?q[(n-1)/2]:q[n/2-(R()<.5?1:0)]; });
        add(h,f,nm+", cụm",E.stat(X,h,s,"cluster",f==="sec"?0:300)); add(h,f,nm+", cụm-lẻ",{med:med(odd)}); add(h,f,nm+", sự kiện",E.stat(X,h,s,null,f==="sec"?0:300));
        if(h>=20&&f==="tt"){ const b={"1":[],"2":[],"3+":[]}; for(const v of K) b[v.length===1?"1":v.length===2?"2":"3+"].push(med(v)); for(const q in b) if(b[q].length>=30) { add(h,f,nm+", chỉ cụm cỡ "+q,{med:med(b[q])}); add(h,f,nm+", tỷ lệ số cụm cỡ "+q,{med:b[q].length/K.length}); } } } } }
  for(const k in T){ const v=T[k].map(x=>x.med), c=T[k].filter(x=>x.ci); console.log(["CD",part,k.replace(/\|/g," | "),v.length+" hạt giống","bình quân "+p2(avg(v))+"%","từ "+p2(Math.min(...v))+" đến "+p2(Math.max(...v)),c.length?"KTC không chứa 0: "+c.filter(x=>x.ci[0]>0||x.ci[1]<0).length+"/"+c.length:""].join(" | ")); }
  console.log(`${Math.round((Date.now()-t0)/1000)} giây`);
})().catch(e=>{ console.error(e); process.exit(1); });
