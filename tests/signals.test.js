"use strict";
const test=require("node:test"), assert=require("node:assert/strict"), fs=require("node:fs"), path=require("node:path"), S=require("../signals.js");
const T=[]; for(let d=Date.parse("2026-01-05");T.length<100;d+=864e5){ const w=new Date(d).getUTCDay(); if(w&&w<6) T.push(new Date(d).toISOString().slice(0,10)); }
const Q="2026-03-31", Q4="2025-03-31", NP={AAA:[200e9,100e9],BBB:[-5e9,50e9],CCC:[20e9,-30e9],DDD:[40e9,100e9]};   // [4 quý đến Q, 4 quý cùng kỳ]
function run(){
  const f=x=>T.map(()=>x), s={}, q={}, fspub={};
  for(const c in NP){ s[c]={o:f(20),h:f(20),l:f(20),c:f(20),ac:f(20),v:f(1e6),val:f(20e9)}; q[c]={np:{[Q]:NP[c][0],[Q4]:NP[c][1]}}; fspub[c]={[Q]:"2026-04-28"}; }
  return S.detect(S.build({shards:[{t:T,s}],uni:{stocks:Object.keys(NP).map(c=>({c,f:"HOSE",i:"A"}))},ix:{VNINDEX:{t:T,c:f(1000),o:f(1000)}},q:{s:q},fspub,xf:{T:[]}}),{look:60}).signals;
}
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
  for(const t of ["Quý 3/2026: trung vị biên gộp ngành tăng 1,2 điểm %","Cổ tức tiền 500 đ/cp, bằng 3,0% thị giá",...run().map(s=>s.ti)]) assert.equal(S.relabel(t),t);
  assert.match(fs.readFileSync(path.join(__dirname,"..","run-signals.js"),"utf8"),/recent\.push\(\{\.\.\.s,ti:S\.relabel\(s\.ti\)\}\)/,"danh sách trên trang và email phải dùng tên đã đổi, sổ gốc không sửa");
});
