"use strict";
const test=require("node:test"), assert=require("node:assert/strict"), fs=require("node:fs"), path=require("node:path"), S=require("../signals.js");
const T=[]; for(let d=Date.parse("2026-01-05");T.length<100;d+=864e5){ const w=new Date(d).getUTCDay(); if(w&&w<6) T.push(new Date(d).toISOString().slice(0,10)); }
const Q="2026-03-31", Q4="2025-03-31", NP={AAA:[200e9,100e9],BBB:[-5e9,50e9],CCC:[20e9,-30e9],DDD:[40e9,100e9]};   // [4 quý đến Q, 4 quý cùng kỳ]
function run(){
  const f=x=>T.map(()=>x), s={}, q={}, fspub={};
  for(const c in NP){ s[c]={o:f(20),h:f(20),l:f(20),c:f(20),ac:f(20),v:f(1e6),val:f(20e9)}; q[c]={np:{[Q]:NP[c][0],[Q4]:NP[c][1]}}; fspub[c]={[Q]:T[97]}; }
  return S.detect(S.build({shards:[{t:T,s}],uni:{stocks:Object.keys(NP).map(c=>({c,f:"HOSE",i:"A"}))},ix:{VNINDEX:{t:T,c:f(1000),o:f(1000)}},q:{s:q},fspub,xf:{T:[]}}),{look:1}).signals;
}
function runSd(dg,kr){   // 5 mã cùng ngành: biên gộp đổi dg, doanh thu nhân kr so với cùng kỳ
  const f=x=>T.map(()=>x), s={}, q={}, fspub={}, L=["SA1","SA2","SA3","SA4","SA5"];
  for(const c of L){ s[c]={o:f(20),h:f(20),l:f(20),c:f(20),ac:f(20),v:f(1e6),val:f(20e9)}; q[c]={rev:{[Q]:1e12*kr,[Q4]:1e12},gm:{[Q]:.2+dg,[Q4]:.2}}; fspub[c]={[Q]:T[97]}; }
  return S.detect(S.build({shards:[{t:T,s}],uni:{stocks:L.map(c=>({c,f:"HOSE",i:"A",i4:"1757"}))},ix:{VNINDEX:{t:T,c:f(1000),o:f(1000)}},q:{s:q},fspub,xf:{T:[]}}),{look:1}).signals.filter(s=>s.t==="sd");
}
test("Tín hiệu Cung cầu ngành: doanh thu và biên gộp là số 4 quý nên tên phải ghi 4 quý gần nhất; mã, chiều, điểm và số không đổi",()=>{
  const [a,...r]=runSd(.03,1.2), [b]=runSd(-.03,.9);
  assert.equal(r.length,0); assert.equal(a.id,"sd|1757|"+Q);
  assert.equal(a.ti,"4 quý gần nhất (đến quý 1/2026): trung vị biên gộp ngành tăng 3,0 điểm %, doanh thu +20% so với cùng kỳ (5/5 doanh nghiệp đã công bố)");
  assert.equal(b.ti,"4 quý gần nhất (đến quý 1/2026): trung vị biên gộp ngành giảm 3,0 điểm %, doanh thu -10% so với cùng kỳ (5/5 doanh nghiệp đã công bố)");
  assert.deepEqual([a.dir,a.sc,a.x],[1,62,{q:Q,mg:.03,mr:.2,up:1,n:5,of:5}]); assert.deepEqual([b.dir,b.sc,b.x],[-1,56,{q:Q,mg:-.03,mr:-.1,up:0,n:5,of:5}]);
  assert.equal(runSd(.01,1.2).length,0,"ngưỡng ±2 điểm % giữ nguyên");
});
test("Tín hiệu lợi nhuận: số là cộng dồn 4 quý nên tên phải ghi 4 quý gần nhất; mã, chiều, điểm và số không đổi",()=>{
  const by=Object.fromEntries(run().map(s=>[s.id,s])), a=by["cat|AAA|lnq|"+Q], b=by["risk|BBB|lo|"+Q], c=by["cat|CCC|lai|"+Q], d=by["cat|DDD|lnq|"+Q];
  assert.equal(a.ti,"Lợi nhuận 4 quý gần nhất (đến quý 1/2026) tăng 100% so với cùng kỳ, xu hướng 4 quý trước +0%");
  assert.equal(d.ti,"Lợi nhuận 4 quý gần nhất (đến quý 1/2026) giảm 60% so với cùng kỳ, xu hướng 4 quý trước +0%");
  assert.equal(b.ti,"Lợi nhuận 4 quý gần nhất (đến quý 1/2026) chuyển sang lỗ -5 tỷ (cùng kỳ lãi 50 tỷ)");
  assert.equal(c.ti,"Lợi nhuận 4 quý gần nhất (đến quý 1/2026) có lãi trở lại 20 tỷ (cùng kỳ -30 tỷ)");
  assert.deepEqual([a.dir,a.sc,a.x],[1,70,{q:Q,g:1,base:0,np:200e9}]); assert.deepEqual([b.dir,b.sc,b.x],[-1,65,{q:Q,np:-5e9,np4:50e9}]); assert.deepEqual([c.dir,c.sc,c.x],[1,55,{q:Q,np:20e9,np4:-30e9}]);
  assert.equal(S.VER,"s2","chỉ đổi tên, không đổi phiên bản quy tắc");
});
test("Tín hiệu cũ trong sổ: đổi tên khi hiển thị, tên mới và tín hiệu khác giữ nguyên",()=>{
  assert.equal(S.relabel("Lợi nhuận quý 3/2026 tăng 91% so với cùng kỳ, xu hướng 4 quý trước +5%"),"Lợi nhuận 4 quý gần nhất (đến quý 3/2026) tăng 91% so với cùng kỳ, xu hướng 4 quý trước +5%");
  assert.equal(S.relabel("Quý 3/2026 chuyển sang lỗ -5 tỷ (cùng kỳ lãi 50 tỷ)"),"Lợi nhuận 4 quý gần nhất (đến quý 3/2026) chuyển sang lỗ -5 tỷ (cùng kỳ lãi 50 tỷ)");
  assert.equal(S.relabel("Quý 3/2026 có lãi trở lại 20 tỷ (cùng kỳ -30 tỷ)"),"Lợi nhuận 4 quý gần nhất (đến quý 3/2026) có lãi trở lại 20 tỷ (cùng kỳ -30 tỷ)");
  assert.equal(S.relabel("Quý 3/2026: trung vị biên gộp ngành tăng 2,4 điểm %, doanh thu +12% so với cùng kỳ (8/10 doanh nghiệp đã công bố)"),"4 quý gần nhất (đến quý 3/2026): trung vị biên gộp ngành tăng 2,4 điểm %, doanh thu +12% so với cùng kỳ (8/10 doanh nghiệp đã công bố)");
  for(const t of ["Quý 3/2026 họp đại hội cổ đông","Cổ tức tiền 500 đ/cp, bằng 3,0% thị giá",...run().map(s=>s.ti),...runSd(.03,1.2).map(s=>s.ti)]) assert.equal(S.relabel(t),t);
  assert.match(fs.readFileSync(path.join(__dirname,"..","run-signals.js"),"utf8"),/recent\.push\(\{\.\.\.s,ti:S\.relabel\(s\.ti\)\}\)/,"danh sách trên trang và email phải dùng tên đã đổi, sổ gốc không sửa");
});
