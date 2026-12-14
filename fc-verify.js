/* VietStride: nhãn xác minh cho số dự phóng (doanh thu, LNTT, LNST, EPS) đọc từ báo cáo PDF của CTCK.
   "v" đã xác minh: đối chiếu tay với bản gốc (fc-audit.json) thấy đúng và đúng là dự phóng.
   "x" lỗi: đối chiếu tay thấy sai hoặc là số thực hiện, hoặc vi phạm quy tắc hợp lý (năm trước ngày báo cáo, doanh thu nhỏ hơn lợi nhuận…).
   "u" chưa xác minh: còn lại.
   Quy định (nghiệm thu Giai đoạn 1): chỉ số "v" được dùng để tính điểm, tín hiệu, định giá hay đồng thuận;
   số "u" vẫn lưu và hiển thị kèm nhãn "chưa xác minh"; số "x" không dùng và hiển thị là lỗi. */
(function(root,factory){ const m=factory(); if(typeof module==="object"&&module.exports) module.exports=m; else root.VSFcV=m; })(typeof self!=="undefined"?self:this,function(){
"use strict";
const LABEL={v:"đã xác minh",u:"chưa xác minh",x:"lỗi"};
/* chỉ mục kết luận đối chiếu tay: "id|chỉ tiêu|năm" → [m,y,v,trang,kết luận,ghi chú] */
function index(audit){
  const M=new Map();
  for(const r of (audit&&audit.r)||[]) for(const f of r.fc||[]) M.set(r.id+"|"+f[0]+"|"+f[1],f);
  return M;
}
const same=(a,b)=>Math.abs(a-b)<=Math.max(1e-9,Math.abs(b)*1e-6);
/* quy tắc hợp lý: trả lý do nếu là lỗi, null nếu không phát hiện gì */
function rules(rec,m,y,v){
  const ry=+String(rec&&rec.d||"").slice(0,4);
  if(typeof v!=="number"||!isFinite(v)) return "giá trị không phải số";
  if(!Number.isInteger(y)) return "không rõ năm";
  if(ry&&y<ry) return "số của năm "+y+" (trước năm báo cáo "+ry+") là số thực hiện, không phải dự phóng";
  if(ry&&y>ry+3) return "năm "+y+" quá xa ngày báo cáo";
  if(m==="eps"){ if(Math.abs(v)>100000) return "EPS ngoài khoảng hợp lý"; }
  else if(Math.abs(v)>2e6) return "giá trị quá lớn so với đơn vị tỷ đồng";
  if(m==="rev"){
    if(v<=0) return "doanh thu không dương";
    for(const f of (rec&&rec.fc)||[]) if((f[0]==="np"||f[0]==="pbt")&&f[1]===y&&f[2]>v) return "doanh thu nhỏ hơn lợi nhuận cùng năm";
  }
  return null;
}
/* [nhãn, lý do] cho một số dự phóng của bản ghi rec */
function status(rec,m,y,v,M){
  const a=M&&rec&&M.get(rec.id+"|"+m+"|"+y);
  if(a&&same(a[2],v)){
    if(a[4]==="v") return ["v","đối chiếu với bản gốc"];
    if(a[4]==="x"||a[4]==="a") return ["x",a[5]||"đối chiếu với bản gốc thấy sai"];
  }
  const why=rules(rec,m,y,v);
  return why?["x",why]:["u",""];
}
/* hàm nhãn dùng cho fc-parse.revisions */
function verifier(audit){ const M=index(audit); return (rec,m,y,v)=>status(rec,m,y,v,M); }
/* đếm nhãn trên toàn bộ bản ghi */
function counts(records,vf){
  const c={v:0,u:0,x:0};
  for(const r of records||[]) for(const f of (r&&r.fc)||[]) c[vf(r,f[0],f[1],f[2])[0]]++;
  return c;
}
return {LABEL,index,rules,status,verifier,counts};
});
