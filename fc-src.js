/* VietStride: đọc trang danh sách và trang chi tiết báo cáo phân tích của các CTCK có trang công khai (ngoài VNDirect).
   Thuần, không tải mạng: fc-run.js tải trang rồi gọi các hàm ở đây; trình duyệt dùng để kiểm tra bằng trang đã lưu.
   Phạm vi đã khảo sát (12/2026), chỉ lấy phần công khai, không đăng nhập, không vượt rào:
   - ACBS  acbs.com.vn/trung-tam-phan-tich/bao-cao-doanh-nghiep?paged=N: trang chi tiết có phần tóm tắt và đường dẫn PDF công khai.
   - SHS   www.shs.com.vn/api/research-report?type=EQUITY: API công khai của trang, có tóm tắt và PDF công khai.
   - BSC   www.bsc.com.vn/bao-cao-doanh-nghiep/?post_page=N: PDF phải đăng nhập nên chỉ đọc trang tóm tắt công khai
           (mã, khuyến nghị, giá mục tiêu trong tiêu đề, các câu dự phóng). BSC viết số kiểu tiếng Anh (24,600; 1.46x).
   Không dùng: SSI (ngừng đăng báo cáo trên website từ 09/11/2026), MBS (robots.txt chặn bot AI),
   Rồng Việt và VCBS (phải đăng nhập mới tải được báo cáo).
   Điều khoản của ACBS và SHS chỉ cho dùng cá nhân, phi thương mại: dữ liệu trích ra chỉ mở cho tài khoản đã đăng nhập
   (functions/data/a/fc, sig, bt). */
(function(root,factory){ const m=factory(); if(typeof module==="object"&&module.exports) module.exports=m; else root.VSSrc=m; })(typeof self!=="undefined"?self:this,function(){
"use strict";

/* ---------- HTML thành chữ ---------- */
const NAMED={nbsp:" ",amp:"&",quot:'"',apos:"'",lt:"<",gt:">",ndash:"–",mdash:"—",hellip:"…",rsquo:"’",lsquo:"‘",rdquo:"”",ldquo:"“",laquo:"«",raquo:"»",deg:"°",times:"×"};
{ const acc={grave:[192,200,204,210,217,0],acute:[193,201,205,211,218,221],circ:[194,202,0,212,0,0],tilde:[195,0,0,213,0,0]};
  "AEIOUY".split("").forEach((L,i)=>{ for(const k in acc) if(acc[k][i]){ NAMED[L+k]=String.fromCharCode(acc[k][i]); NAMED[L.toLowerCase()+k]=String.fromCharCode(acc[k][i]+32); } }); }
const ent=s=>String(s||"").replace(/&#x([0-9a-f]+);/gi,(_,h)=>String.fromCodePoint(parseInt(h,16))).replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(+n))
  .replace(/&([a-z]+);/gi,(m,n)=>NAMED[n]!=null?NAMED[n]:m);
/* đoạn văn, dòng trong danh sách thành dòng riêng; thẻ khác bỏ */
function text(html){
  return ent(String(html||"").replace(/<(script|style|svg)[\s\S]*?<\/\1>/gi," ").replace(/<br\s*\/?>/gi,"\n").replace(/<\/(p|li|h\d|div|tr)>/gi,"\n").replace(/<[^>]+>/g," "))
    .replace(/\r/g,"").replace(/[ \t ​]+/g," ").replace(/ ?\n ?/g,"\n").replace(/\n{2,}/g,"\n").trim();
}
const ddmmyyyy=s=>{ const m=/(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s||""); return m?m[3]+"-"+m[2].padStart(2,"0")+"-"+m[1].padStart(2,"0"):null; };
/* ngày giờ UTC của API thành ngày theo giờ Việt Nam */
const vnDate=iso=>{ const t=Date.parse(iso); return isFinite(t)?new Date(t+7*36e5).toISOString().slice(0,10):null; };
/* nội dung khung class="the_content" (ACBS, BSC) */
function content(html){
  const i=html.search(/class="the_content[\s"]/); if(i<0) return "";
  const a=html.indexOf(">",i)+1, b=html.indexOf("</div>",a);
  return text(html.slice(a,b<0?undefined:b));
}
/* mã cổ phiếu: chữ in hoa 3 ký tự có trong danh sách mã, tìm trong tiêu đề (ưu tiên đầu tiêu đề) */
function codeIn(s,codes){
  for(const m of String(s||"").toUpperCase().matchAll(/(?:^|[^A-Z0-9])([A-Z][A-Z0-9]{2})(?![A-Z0-9])/g)) if(codes.has(m[1])) return m[1];
  return null;
}
/* số kiểu tiếng Anh (24,600; 1.46x; 42,121) sang kiểu Việt (24.600; 1,46x; 42.121) để bộ đọc dự phóng dùng chung */
const swapNum=s=>String(s||"").replace(/\d[\d.,]*\d/g,m=>m.replace(/[.,]/g,c=>c==="."?",":"."));

/* ---------- ACBS ---------- */
const ACBS={
  key:"acbs", br:"ACBS",
  page:p=>"https://acbs.com.vn/trung-tam-phan-tich/bao-cao-doanh-nghiep"+(p>1?"?paged="+p:""),
  /* mỗi bài: ảnh, ngày giờ, tiêu đề, đoạn mở đầu; trùng đường dẫn nên gom theo đường dẫn */
  list(html,codes){
    const out=[], seen=new Set();
    const re=/<a href="(https:\/\/acbs\.com\.vn\/trung-tam-phan-tich\/chi-tiet\/[^"]+)" class="mt-3 block[^"]*">\s*<p[^>]*>([\s\S]*?)<\/p>/g;
    let m, last=0;
    while((m=re.exec(html))){
      const u=m[1]; if(seen.has(u)) continue; seen.add(u);
      const ds=html.slice(Math.max(last,m.index-1500),m.index).match(/\d{1,2}\/\d{1,2}\/\d{4}/g), d=ds?ddmmyyyy(ds[ds.length-1]):null; last=m.index;
      const t=text(m[2]), slug=u.split("/").pop();
      out.push({key:"acbs:"+slug,u,d,t,code:codeIn(t,codes)||codeIn(slug.replace(/[-_]/g," "),codes)});
    }
    return out;
  },
  /* trang chi tiết: đường dẫn PDF (acbsmedia) và phần tóm tắt */
  detail(html){
    const pdf=(html.match(/href="(https:\/\/acbs\.com\.vn\/acbsmedia\/[^"]+?\.pdf)"/i)||[])[1]||null;
    return {pdfs:pdf?[pdf]:[],abs:content(html)};
  }
};

/* ---------- SHS (API công khai của trang) ---------- */
const SHS={
  key:"shs", br:"SHS",
  page:(p,size=100)=>"https://www.shs.com.vn/api/research-report?type=EQUITY&page="+p+"&pageSize="+size,
  list(j,codes){
    const out=[];
    for(const x of (j&&j.data)||[]){
      const t=text(x.Title).replace(/\n/g," "), sym=String(x.Symbols||"").split(/[,;\s]+/)[0].toUpperCase();
      const code=codes.has(sym)?sym:codeIn((t.match(/^\s*([A-Za-z0-9]{3})\s*[-–:|]/)||[])[1]||"",codes)||codeIn(t,codes);
      const pdf=x.Link&&x.Link.url&&/\.pdf(\?|$)/i.test(x.Link.url)?x.Link.url:null;
      out.push({key:"shs:"+x.id,u:"https://www.shs.com.vn/bao-cao-phan-tich/"+x.Slug,d:vnDate(x.PublishedDate),t,code,
        en:/anh|english/i.test(x.Language||""),pdfs:pdf?[pdf]:[],abs:text(x.Summary)});
    }
    return {items:out,pages:(j&&j.meta&&j.meta.pagination&&j.meta.pagination.pageCount)||1};
  }
};

/* ---------- BSC (chỉ trang tóm tắt công khai) ---------- */
const BSC={
  key:"bsc", br:"BSC", web:true,
  page:p=>"https://www.bsc.com.vn/bao-cao-doanh-nghiep/"+(p>1?"?post_page="+p:""),
  /* thẻ báo cáo: mã, nhãn khuyến nghị, ngày, tiêu đề "X-Stock | MBB 24,600 +33%: ..." */
  list(html,codes){
    const out=[];
    for(const blk of html.split('class="content-bao-cao-phan-tich relative').slice(1)){
      const a=/<a href="(https:\/\/www\.bsc\.com\.vn\/bao-cao\/(\d+)-[^"]*)"\s*class="[^"]*bsc_report-title"\s*data-id="\d+">\s*([\s\S]*?)<\/a>/.exec(blk); if(!a) continue;
      const t=text(a[3]).replace(/\n/g," "), tag=(blk.match(/tong-quan\/([a-z0-9]+)"/i)||[])[1];
      const rt=text((blk.match(/whitespace-nowrap"[^>]*>([^<]*)</)||[])[1]||"");
      const tm=/\|\s*([A-Z0-9]{3})\s+([\d,]+)\s+[+-]?\d/.exec(t);
      const tp=tm?+tm[2].replace(/,/g,"")/1000:null;
      const code=(tag&&codes.has(tag.toUpperCase())?tag.toUpperCase():null)||codeIn(t,codes);
      out.push({key:"bsc:"+a[2],u:a[1].replace(/\/?$/,"/"),d:ddmmyyyy(blk),t,code,rt,tp:tp>=1&&tp<=5000?tp:null});
    }
    return out;
  },
  detail(html){ return {pdfs:[],abs:swapNum(content(html))}; }
};

return {text,ent,content,codeIn,swapNum,ddmmyyyy,vnDate,ACBS,SHS,BSC};
});
