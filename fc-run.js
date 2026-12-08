/* VietStride: thu thập báo cáo phân tích PDF của CTCK, trích dự phóng (fc-parse.js), tính thay đổi dự phóng.
   Chạy trên GitHub Actions sau archive.ps1, trước run-signals.js; cần pdftotext (gói poppler-utils).
   Nguồn: VNDirect (API tin công khai, nhóm analytic_report, loại company_report, bản tiếng Việt).
   Lưu trong data/a/fc/ và ghi vào manifest.json để archive.ps1 chép lại ở lần chạy sau:
   - idx.json: {v, last, ids:{"vnd:<id>":[trạng thái, mã băm PDF]}}: mỗi báo cáo, mỗi tệp PDF chỉ xử lý một lần.
     Trạng thái: ok (lấy được số), ai (không khớp mẫu, chờ AI), note (ghi chép gặp gỡ, không có dự phóng),
     nopdf (không tải được PDF, chỉ đọc phần tóm tắt), dup (trùng tệp đã đọc), en (bản tiếng Anh, bỏ qua), nocode.
   - r-<năm>.json: {r:[bản ghi của fc-parse.js]} theo năm phát hành.
   - rev.json: {upd, ver, n, e:[sự kiện thay đổi dự phóng]} cho trang và bộ tín hiệu (nhóm "Thay đổi dự phóng").
   Không lưu và không đăng lại PDF; chỉ lưu số trích ra kèm đường dẫn và số trang trong tệp gốc để kiểm chứng.
   Chạy: node fc-run.js [số báo cáo tối đa mỗi lần, mặc định 120] */
"use strict";
const fs=require("fs"), path=require("path"), os=require("os"), crypto=require("crypto"), {execFileSync}=require("child_process");
const F=require("./fc-parse.js");
const A=path.join(__dirname,"data","a");
const rd=p=>{ const f=path.join(A,p); return fs.existsSync(f)?JSON.parse(fs.readFileSync(f,"utf8")):null; };
const wr=(p,o)=>{ const f=path.join(A,p); fs.mkdirSync(path.dirname(f),{recursive:true}); fs.writeFileSync(f,JSON.stringify(o)); return fs.statSync(f).size; };
const MAX=+(process.argv[2]||120), BUDGET=9*60e3, t0=Date.now();
const at=new Date().toISOString().slice(0,16).replace("T"," ")+"Z";
const VND="https://api-finfo.vndirect.com.vn/v4";
const HDR={"User-Agent":"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const minus=(iso,d)=>new Date(Date.parse(iso)-d*864e5).toISOString().slice(0,10);
const strip=h=>String(h||"").replace(/<[^>]+>/g," ").replace(/&nbsp;/g," ").replace(/&amp;/g,"&").replace(/&#(\d+);/g,(_,n)=>String.fromCharCode(+n)).replace(/\s+/g," ").trim();

async function getJSON(url){
  for(let t=0;t<3;t++){
    try{ const r=await fetch(url,{headers:HDR,signal:AbortSignal.timeout(90000)}); if(r.ok) return await r.json(); if(r.status===404) return null; throw new Error(r.status+" "+url); }
    catch(e){ if(t===2) throw e; await sleep(3000*(t+1)); }
  }
}
async function getPDF(url){
  try{
    const r=await fetch(url,{headers:HDR,signal:AbortSignal.timeout(60000)}); if(!r.ok) return null;
    const b=Buffer.from(await r.arrayBuffer());
    return b.length>1000&&b.length<40e6&&b.subarray(0,5).toString()==="%PDF-"?b:null;
  }catch(e){ return null; }
}
function pdfText(buf){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"fc-")), f=path.join(dir,"r.pdf"); fs.writeFileSync(f,buf);
  const run=args=>{ try{ return execFileSync("pdftotext",[...args,"-enc","UTF-8",f,"-"],{timeout:90000,maxBuffer:128e6,stdio:["ignore","pipe","ignore"]}).toString("utf8"); }catch(e){ return ""; } };
  const lay=run(["-layout","-l","2"]), pl=run([]);
  fs.rmSync(dir,{recursive:true,force:true});
  return {lay,pl};
}

/* ---------- nguồn VNDirect ---------- */
const VNDS={
  br:"VNDirect",
  async list(since){
    const out=[];
    for(let page=1;page<=20;page++){
      const j=await getJSON(`${VND}/news?q=newsGroup:analytic_report~newsType:company_report~newsDate:gte:${since}&sort=newsDate:desc,newsTime:desc&size=200&page=${page}`);
      const d=(j&&j.data)||[]; out.push(...d);
      if(d.length<200) break; await sleep(1000);
    }
    return out;
  },
  /* tệp đính kèm hay hỏng; phần nội dung thường có đường dẫn thay thế trên cùng trang */
  urls(x){
    const u=[]; for(const a of x.attachments||[]) if(a&&a.url) u.push(a.url);
    for(const m of String(x.newsContent||"").matchAll(/https?:\/\/(?:www\.)?vndirect\.com\.vn\/[^"'\s<>]+?\.pdf/gi)) u.push(m[0]);
    for(const a of x.attachments||[]) if(a&&a.name&&/\.pdf$/i.test(a.name)) u.push("https://www.vndirect.com.vn/"+a.name);
    return [...new Set(u)];
  }
};

(async()=>{
  const man=rd("manifest.json"); if(!man||!man.files) throw new Error("Không có data/a/manifest.json, chạy archive.ps1 trước");
  man.status=man.status||{};
  let tool=true; try{ execFileSync("pdftotext",["-v"],{stdio:"ignore"}); }catch(e){ tool=false; console.log("Không có pdftotext: chỉ đọc phần tóm tắt, PDF để lần sau"); }
  const idx=rd("fc/idx.json")||{v:1,ids:{}};
  const years={};
  for(const f of Object.keys(man.files).filter(f=>/^fc\/r-\d{4}\.json$/.test(f))) years[f.slice(5,9)]=((rd(f)||{}).r)||[];
  const uni=JSON.parse(fs.readFileSync(path.join(__dirname,"data","universe.json"),"utf8"));
  const codes=new Set(uni.stocks.map(s=>s.c));
  const hashes=new Set(Object.values(idx.ids).map(v=>v[1]).filter(Boolean));

  const since=idx.last?minus(idx.last,45):"2016-01-01";
  const list=await VNDS.list(since);
  const todo=list.filter(x=>!idx.ids["vnd:"+x.newsId]);
  console.log(`VNDirect: ${list.length} báo cáo từ ${since}, ${todo.length} chưa xử lý`);
  const cnt={ok:0,ai:0,note:0,nopdf:0,dup:0,skip:0}; let n=0, done=true;
  const touched=new Set();
  for(const x of todo){
    if(n>=MAX||Date.now()-t0>BUDGET){ done=false; break; }
    const key="vnd:"+x.newsId, tags=Array.isArray(x.tagCodes)?x.tagCodes:String(x.tagCodes||"").split(","), code=(tags[0]||"").trim();
    if(x.locale&&x.locale!=="VN"){ idx.ids[key]=["en"]; cnt.skip++; continue; }
    if(!codes.has(code)){ idx.ids[key]=["nocode"]; cnt.skip++; continue; }
    n++;
    const meta={id:key,code,br:VNDS.br,d:x.newsDate,t:strip(x.newsTitle),u:null}, abs=strip(x.newsContent);
    let buf=null;
    if(tool) for(const u of VNDS.urls(x)){ buf=await getPDF(u); if(buf){ meta.u=u; break; } await sleep(400); }
    let rec;
    if(buf){
      const h=crypto.createHash("sha1").update(buf).digest("hex").slice(0,12);
      if(hashes.has(h)){ idx.ids[key]=["dup",h]; cnt.dup++; continue; }
      hashes.add(h);
      const {lay,pl}=pdfText(buf); rec=F.parse(meta,lay,pl,abs); rec.h=h; idx.ids[key]=[rec.st,h];
    } else {
      if(!tool) continue;                                            // chưa có công cụ: để lần sau
      meta.u=VNDS.urls(x)[0]||null; rec=F.parse(meta,"","",abs); rec.nopdf=1;
      idx.ids[key]=["nopdf"]; if(rec.st!=="ok") rec.st="nopdf";
    }
    cnt[rec.st]=(cnt[rec.st]||0)+1;
    const y=rec.d.slice(0,4), L=years[y]=years[y]||[], i=L.findIndex(r=>r.id===rec.id);
    if(i>=0) L[i]=rec; else L.push(rec); touched.add(y);
    await sleep(800);
  }
  /* bộ đọc đổi phiên bản: tải lại và đọc lại các PDF đã đọc bằng phiên bản cũ (trong phần thời gian còn lại) */
  const byId=new Map(list.map(x=>["vnd:"+x.newsId,x])); let redo=0;
  for(const y of Object.keys(years).sort().reverse()) for(const [i,r] of years[y].entries()){
    if(r.pv===F.VER||!r.u||r.nopdf||n+redo>=MAX*2||Date.now()-t0>BUDGET) continue;
    const buf=await getPDF(r.u); if(!buf) continue;
    const {lay,pl}=pdfText(buf), x=byId.get(r.id);
    const rec=F.parse({id:r.id,code:r.c,br:r.br,d:r.d,t:r.t,u:r.u},lay,pl,x?strip(x.newsContent):""); rec.h=r.h;
    years[y][i]=rec; idx.ids[r.id]=[rec.st,r.h]; touched.add(y); redo++;
    await sleep(800);
  }
  if(redo) console.log(`Đọc lại ${redo} báo cáo bằng bộ đọc ${F.VER}`);
  if(done&&list.length) idx.last=list.reduce((m,x)=>x.newsDate>m?x.newsDate:m,idx.last||"");
  idx.upd=at;

  for(const y of touched) man.files["fc/r-"+y+".json"]=wr("fc/r-"+y+".json",{r:years[y].sort((a,b)=>a.d<b.d?-1:1)});
  man.files["fc/idx.json"]=wr("fc/idx.json",idx);
  const all=Object.values(years).flat(), E=F.revisions(all);
  man.files["fc/rev.json"]=wr("fc/rev.json",{upd:at,ver:F.VER,n:all.length,e:E});
  const left=list.filter(x=>!idx.ids["vnd:"+x.newsId]).length;
  man.status.fc=`ok: ${n} báo cáo mới (${cnt.ok} đọc được, ${cnt.ai} chờ AI, ${cnt.note} ghi chép, ${cnt.nopdf} không tải được PDF, ${cnt.dup} trùng); `+
    `tổng ${all.length} báo cáo, ${E.length} lần thay đổi dự phóng`+(left?`; còn ${left} báo cáo chờ lần chạy sau`:"");
  wr("manifest.json",man);
  console.log(man.status.fc+` (${((Date.now()-t0)/1000).toFixed(0)} giây)`);
})().catch(e=>{
  console.error(e);
  try{ const man=rd("manifest.json"); if(man){ man.status=man.status||{}; man.status.fc="lỗi: "+e.message; wr("manifest.json",man); } }catch(_){}
  process.exit(1);
});
