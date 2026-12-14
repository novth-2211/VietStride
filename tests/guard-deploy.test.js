/* Kiểm thử logic chống ghi đè (guard-deploy.js: compare). Xung đột giữa các workflow: cập nhật giá (pages full),
   xuất bản giao diện (pages code) và đọc PDF tồn đọng (fc-backlog) đều đi qua cùng hàm so sánh trước khi xuất bản.
   Chạy: node --test tests/ */
"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const {compare,snap,idOf}=require("../guard-deploy.js");

const S=(o={})=>({id:"100.1",n:5,lastDate:"2026-12-14",firstDate:"2021-01-04",uLast:"2026-12-14",files:900,eod:"2026-12-14",fc:{done:2300,records:1424},...o});

test("không có gì thay đổi trên trang, dữ liệu không lùi: đạt",()=>{
  assert.deepEqual(compare(S(),S(),S({fc:{done:2400,records:1500}})),[]);
});
test("cập nhật giá chạy xong trước khi lần chạy PDF tồn đọng xuất bản: chặn lần PDF (dựng trên bản cũ)",()=>{
  // fc-backlog chép dữ liệu lúc trang là 100.1 (kho đến 12/12); trong lúc đọc PDF, pages full xuất bản 101.1 (kho đến 14/12)
  const base=S({id:"100.1",lastDate:"2026-12-12",uLast:"2026-12-12",eod:null}), live=S({id:"101.1",n:6}), next=S({lastDate:"2026-12-12",uLast:"2026-12-12",eod:null,fc:{done:2400,records:1500}});
  const E=compare(base,live,next);
  assert.ok(E.some(e=>/lần chạy khác/.test(e)),E.join("\n"));
  assert.ok(E.some(e=>/kho dữ liệu lùi/.test(e)));
  assert.ok(E.some(e=>/bảng giá lùi/.test(e)));
});
test("xuất bản giao diện sau khi PDF tồn đọng đã xuất bản: chặn (sẽ mất tiến độ PDF)",()=>{
  const base=S({id:"100.1"}), live=S({id:"102.1",n:6,fc:{done:2500,records:1600}}), next=S({fc:{done:2300,records:1424}});
  const E=compare(base,live,next);
  assert.ok(E.some(e=>/lần chạy khác/.test(e)));
  assert.ok(E.some(e=>/tiến độ xử lý PDF lùi/.test(e)));
  assert.ok(E.some(e=>/số bản ghi báo cáo giảm/.test(e)));
});
test("kho bị cụt lịch sử hoặc mất tệp: chặn",()=>{
  assert.ok(compare(S(),S(),S({firstDate:"2023-01-03"})).some(e=>/cụt lịch sử/.test(e)));
  assert.ok(compare(S(),S(),S({files:500})).some(e=>/số tệp kho giảm/.test(e)));
});
test("mất dấu đủ dữ liệu cuối ngày khi cùng phiên: chặn",()=>{
  assert.ok(compare(S(),S(),S({eod:null})).some(e=>/mất dấu đủ dữ liệu cuối ngày/.test(e)));
});
test("phiên mới hơn: đạt dù dấu eod cũ khác",()=>{
  assert.deepEqual(compare(S({eod:"2026-12-11",lastDate:"2026-12-11",uLast:"2026-12-11"}),S({eod:"2026-12-11",lastDate:"2026-12-11",uLast:"2026-12-11"}),S({eod:"2026-12-14"})),[]);
});
test("không đọc được trang lúc sắp xuất bản: chặn",()=>{
  assert.ok(compare(S(),null,S()).length>0);
});
test("định danh phiên bản: có pub thì dùng pub.id, bản cũ dùng thời điểm cập nhật",()=>{
  assert.equal(idOf({pub:{id:"7.1"},updated:"x"}),"7.1");
  assert.equal(idOf({updated:"2026-12-14 08:34Z"}),"cu:2026-12-14 08:34Z");
  const s=snap({updated:"u",lastDate:"2026-12-14",firstDate:"2021-01-04",files:{a:1,b:2}},{dates:[Date.parse("2026-12-14T00:00:00Z")/1000-7*3600]},{daily:{total:{done:5,records:3}},backlog:{total:{done:9,records:7}}});
  assert.equal(s.uLast,"2026-12-14"); assert.deepEqual(s.fc,{done:9,records:7}); assert.equal(s.files,2);
});
