/* Kiểm thử bộ đọc trang NHNN (functions/api/sbv.js, Giai đoạn 2B) bằng đoạn HTML rút gọn theo cấu trúc trang thật (15/12/2026). Không gọi mạng. */
"use strict";
const test=require("node:test"), assert=require("node:assert/strict"), path=require("path"), {pathToFileURL}=require("url");
const load=()=>import(pathToFileURL(path.join(__dirname,"..","functions","api","sbv.js")).href);

test("Tỷ giá trung tâm: ngày áp dụng, giá trị, số văn bản, ngày ban hành (chỉ có ngày)", async ()=>{
  const S=await load();
  const h=`<div>Tỷ giá trung tâm của đồng Việt Nam với đô la Mỹ áp dụng cho ngày 15/12/2026 như sau:</div><style>.bi01-title{margin:0}</style>
    <table><tr><td>Tỷ giá</td><td>1 Đô la Mỹ = 25.701 VND</td></tr><tr><td>Số văn bản</td><td>518/TB-NHNN</td></tr><tr><td>Ngày ban hành</td><td>15/12/2026</td></tr></table>`;
  assert.deepEqual(S.parseCentral(h),{d:"2026-12-15",v:25701,doc:"518/TB-NHNN",pub:"2026-12-15"});
  assert.equal(S.parseCentral("<p>This page can't be displayed</p>"),null);
});
test("Thị trường mở: từng kỳ hạn (thành viên, khối lượng tỷ đồng, lãi suất), tổng cộng", async ()=>{
  const S=await load();
  const h=`<p>Ngày 14 tháng 12 năm 2026</p><table><tr><th>Loại hình giao dịch</th><th>Số thành viên tham gia/trúng thầu</th><th>Khối lượng trúng thầu (Tỷ đồng)</th><th>Lãi suất trúng thầu (%/năm)</th></tr>
    <tr><td>Mua kỳ hạn</td></tr><tr><td>- Kỳ hạn 7 ngày</td><td>2/2</td><td>2.084,72</td><td>4,5</td></tr><tr><td>- Kỳ hạn 14 ngày</td><td>1/1</td><td>1.995,52</td><td>4,5</td></tr>
    <tr><td>- Kỳ hạn 28 ngày</td><td>7/7</td><td>6.386,10</td><td>4,5</td></tr><tr><td>- Kỳ hạn 91 ngày</td><td>4/4</td><td>5.075,45</td><td>4,5</td></tr><tr><td>Tổng cộng</td><td></td><td>15.541,79</td></tr></table>`;
  const o=S.parseOmo(h);
  assert.equal(o.d,"2026-12-14"); assert.equal(o.total,15541.79); assert.equal(o.rows.length,4);
  assert.deepEqual(o.rows[0],{type:"Mua kỳ hạn",tenor:7,bid:2,win:2,vol:2084.72,rate:4.5});
  assert.ok(Math.abs(o.rows.reduce((s,r)=>s+r.vol,0)-o.total)<0.01,"tổng các kỳ hạn bằng dòng tổng cộng");
});
test("Tín phiếu: thông báo chào bán; khối lượng, lãi suất để trống khi NHNN không công bố", async ()=>{
  const S=await load();
  const h=`<p>Ngày đấu thầu: &nbsp; 16/07/2025 &nbsp; Phương thức đấu thầu: &nbsp; Đấu thầu lãi suất &nbsp; Khối lượng Tín phiếu NHNN phát hành (theo mệnh giá): &nbsp; (nếu công bố) (VNĐ) &nbsp;
    Kỳ hạn Tín phiếu NHNN: &nbsp; 7 Ngày &nbsp; Ngày phát hành: &nbsp; 16/07/2025 &nbsp; Ngày đến hạn thanh toán của GTCG: &nbsp; 23/07/2025 &nbsp; Lãi suất phát hành (nếu công bố): Thời gian nhận đơn</p>`;
  const b=S.parseBills(h);
  assert.equal(b.auction,"2025-07-16"); assert.equal(b.issue,"2025-07-16"); assert.equal(b.maturity,"2025-07-23"); assert.equal(b.tenor,7);
  assert.equal(b.vol,null); assert.equal(b.rate,null);
});
test("Tín dụng, liên ngân hàng: giữ cách đọc của 2A", async ()=>{
  const S=await load();
  assert.deepEqual(S.parseCredit(`<script>const labels = ["T9/2026","T10/2026"]; const tongCong = [11.2, 12.1];</script>`),[["T9/2026",11.2],["T10/2026",12.1]]);
  const r=S.parseRate(`<p>Ngày áp dụng: 11/12/2026</p><table><tr><td>Qua đêm</td><td>4,50</td></tr><tr><td>1 Tuần</td><td>4,70</td></tr></table>`);
  assert.equal(r["Qua đêm"],4.5); assert.equal(r["1 Tuần"],4.7); assert.equal(r.d,"11/12/2026");
});

test("Bộ ngắt từng trang NHNN trong máy chủ trang: phân loại lỗi, thời hạn không gọi lại theo loại lỗi", async ()=>{
  const S=await load();
  assert.equal(S.errClass("HTTP 403 (tường lửa NHNN)"),"403"); assert.equal(S.errClass("HTTP 401"),"403");
  assert.equal(S.errClass("HTTP 404 (Not Found)"),"404"); assert.equal(S.errClass("HTTP 429"),"429");
  assert.equal(S.errClass("HTTP 503"),"5xx"); assert.equal(S.errClass("The operation was aborted due to timeout"),"timeout");
  assert.equal(S.errClass("fetch failed"),"net"); assert.equal(S.errClass("không đọc được bảng (trang lạ: 512 ký tự)"),"layout"); assert.equal(S.pauseSec("layout"),3*3600);
  assert.equal(S.pageSig("<html><title>Request Rejected</title>x</html>"),"trang lạ: tiêu đề \"Request Rejected\", 45 ký tự");
  assert.equal(S.pauseSec("403"),6*3600); assert.equal(S.pauseSec("404"),24*3600); assert.equal(S.pauseSec("timeout"),1800);
  assert.equal(S.pauseSec("429","7200"),7200); assert.equal(S.pauseSec("429","10"),3600,"429 tối thiểu 1 giờ");
});

test("Thị trường mở chỉ hiển thị: không tính bơm/hút ròng, không đưa vào điểm vĩ mô hay tín hiệu", ()=>{
  const fs=require("fs"), R=f=>fs.readFileSync(path.join(__dirname,"..",f),"utf8");
  const app=R("app.js");
  assert.match(app,/inf\("Thị trường mở \(ngày gần nhất\)"/,"chỉ là dòng thông tin (inf)");
  assert.doesNotMatch(app,/add\("[^"]*",\s*"Thị trường mở/,"không là chỉ tiêu tính điểm");
  for(const f of ["app.js","signals.js","model.js","market-brief.js","fetch-data.ps1"]) assert.doesNotMatch(R(f),/omo\w*\.(net|inject|drain|mature|due)\b|omoNet|netInject/i,f);
});
