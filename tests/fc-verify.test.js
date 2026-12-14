/* Kiểm thử nhãn xác minh số dự phóng PDF (fc-verify.js) trên bộ mẫu 36 báo cáo đối chiếu tay (fc-audit.json),
   và quy định: chỉ số đã xác minh mới được dùng cho hướng chung / tín hiệu (fc-parse.revisions → e.m).
   Bộ mẫu là kiểm thử hồi quy cho Giai đoạn 4 (đổi bộ đọc PDF thì so lại với truth). Chạy: node --test tests/ */
"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const fs=require("fs"), path=require("path");
const V=require("../fc-verify.js"), F=require("../fc-parse.js");
const AUD=JSON.parse(fs.readFileSync(path.join(__dirname,"..","fc-audit.json"),"utf8"));
const vf=V.verifier(AUD);

test("bộ mẫu đủ 36 báo cáo, 4 CTCK",()=>{
  assert.equal(AUD.r.length,36);
  assert.deepEqual([...new Set(AUD.r.map(r=>r.br))].sort(),["ACBS","BSC","SHS","VNDirect"]);
  assert.equal(new Set(AUD.r.map(r=>r.id)).size,36);
});
test("nhãn khớp kết luận đối chiếu tay",()=>{
  const c={v:0,u:0,x:0};
  for(const r of AUD.r) for(const f of r.fc){
    const rec={id:r.id,d:r.d,fc:r.fc.map(x=>x.slice(0,4))}, [s]=vf(rec,f[0],f[1],f[2]); c[s]++;
    const want=f[4]==="v"?"v":f[4]==="?"?"u":"x";
    assert.equal(s,want,`${r.id} ${f[0]} ${f[1]} ${f[2]}: nhãn ${s}, kết luận ${f[4]}`);
  }
  assert.deepEqual(c,{v:13,u:2,x:7});
});
test("số khác với giá trị đã đối chiếu thì không được coi là đã xác minh",()=>{
  const [s]=vf({id:"acbs:cap-nhat-nlg-mua",d:"2025-11-24",fc:[]},"np",2026,700);
  assert.equal(s,"u");
});
test("quy tắc hợp lý: số năm trước là số thực hiện, doanh thu nhỏ hơn lợi nhuận",()=>{
  assert.equal(vf({id:"z",d:"2026-02-01",fc:[]},"np",2025,100)[0],"x");
  assert.equal(vf({id:"z",d:"2026-02-01",fc:[["np",2026,500,1],["rev",2026,300,1]]},"rev",2026,300)[0],"x");
  assert.equal(vf({id:"z",d:"2026-02-01",fc:[]},"rev",2031,300)[0],"x");
  assert.equal(vf({id:"z",d:"2026-02-01",fc:[]},"eps",2026,3500)[0],"u");
});
test("hướng chung và e.m chỉ dựa vào dự phóng đã xác minh",()=>{
  const recs=[
    {id:"t1",c:"AAA",br:"X",d:"2026-01-10",tp:10,fc:[["np",2026,100,1]]},
    {id:"t2",c:"AAA",br:"X",d:"2026-03-10",tp:10.1,fc:[["np",2026,150,1]]}];
  const E=F.revisions(recs,vf), e=E.find(x=>x.id==="t2");
  assert.ok(e.ch.length===1&&e.ch[0][7]==="u");
  assert.equal(e.m,undefined); assert.notEqual(e.by,"np:2026"); assert.equal(e.dir,0);
  // cùng dữ liệu nhưng cả hai số đã xác minh → được dùng
  const vfAll=()=>["v",""], E2=F.revisions(recs,vfAll), e2=E2.find(x=>x.id==="t2");
  assert.equal(e2.m[7],"v"); assert.equal(e2.by,"np:2026"); assert.equal(e2.dir,1);
});
test("số lỗi không làm mốc so sánh và được ghi riêng",()=>{
  const recs=[
    {id:"k1",c:"BBB",br:"X",d:"2026-01-10",fc:[["rev",2025,2900,1]]},
    {id:"k2",c:"BBB",br:"X",d:"2026-03-10",tp:12,fc:[["rev",2025,3000,1]]}];
  const E=F.revisions(recs,vf);
  assert.ok(E.every(e=>!e.ch.length));
  assert.ok(E.find(e=>e.id==="k1").xs.length===1);
});
test("độ chính xác theo trường trên bộ mẫu (in ra để theo dõi, Giai đoạn 4 so lại)",()=>{
  const acc={};
  for(const r of AUD.r){ const g=AUD.extracted[String(r.n)];
    ["tp","rt","px"].forEach((k,i)=>{ const t=r.truth[k]; if(t===undefined||t==="?") return; const a=acc[k]=acc[k]||{co:0,dung:0,sai:0,thieu:0};
      if(t===null){ return; } a.co++; if(g[i]===null) a.thieu++; else if(g[i]===t) a.dung++; else a.sai++; }); }
  for(const k in acc) console.log(`${k}: có ${acc[k].co}, đúng ${acc[k].dung}, sai ${acc[k].sai}, thiếu ${acc[k].thieu}`);
  assert.equal(acc.tp.sai,0); assert.equal(acc.rt.sai,0); assert.equal(acc.px.sai,0);
});
