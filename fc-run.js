/* VietStride: thu thập báo cáo phân tích PDF của CTCK, trích dự phóng (fc-parse.js), tính thay đổi dự phóng.
   Chạy trên GitHub Actions sau archive.ps1, trước run-signals.js; cần pdftotext (gói poppler-utils).
   Nguồn: VNDirect (API tin công khai, nhóm analytic_report, loại company_report, bản tiếng Việt);
   ACBS, SHS, BSC (phần công khai trên trang của CTCK, xem fc-src.js). Mỗi lần chạy lần lượt từng nguồn một báo cáo, mới trước.
   Lưu trong data/a/fc/ và ghi vào manifest.json để archive.ps1 chép lại ở lần chạy sau:
   - idx.json: {v, last, ids:{"<nguồn>:<id>":[trạng thái, mã băm PDF]}, src:{acbs|shs|bsc:{pg, done, q}}}:
     mỗi báo cáo, mỗi tệp PDF chỉ xử lý một lần; pg = trang danh sách cũ sẽ lật tiếp, q = hàng chờ chưa xử lý.
     Trạng thái: ok (lấy được số), ai (không khớp mẫu, chờ AI), note (ghi chép gặp gỡ, không có dự phóng),
     nopdf (không tải được PDF, chỉ đọc phần tóm tắt), dup (trùng tệp đã đọc), en (bản tiếng Anh, bỏ qua), nocode.
   - r-<năm>.json: {r:[bản ghi của fc-parse.js]} theo năm phát hành. Bản ghi có web=1: chỉ đọc trang tóm tắt công khai (BSC).
   - rev.json: {upd, ver, n, e:[sự kiện thay đổi dự phóng]} cho trang và bộ tín hiệu (nhóm "Thay đổi dự phóng").
   Không lưu và không đăng lại PDF; chỉ lưu số trích ra kèm đường dẫn và số trang trong tệp gốc để kiểm chứng.
   - stat.json: thống kê đã xử lý, chờ, lỗi, trùng, nguyên nhân lỗi, hàng đợi theo mức ưu tiên (riêng cho từng chế độ).
   Chạy: FC_MODE=daily|backlog node fc-run.js [số báo cáo tối đa mỗi lần, mặc định 120] */
"use strict";
const fs=require("fs"), path=require("path"), os=require("os"), crypto=require("crypto"), {execFileSync}=require("child_process");
const F=require("./fc-parse.js"), S=require("./fc-src.js"), V=require("./fc-verify.js");
// nhãn xác minh số dự phóng (fc-verify.js): bộ mẫu đối chiếu tay fc-audit.json + quy tắc hợp lý
const VF=V.verifier(JSON.parse(fs.readFileSync(path.join(__dirname,"fc-audit.json"),"utf8")));
const A=path.join(__dirname,"data","a");
const rd=p=>{ const f=path.join(A,p); return fs.existsSync(f)?JSON.parse(fs.readFileSync(f,"utf8")):null; };
const wr=(p,o)=>{ const f=path.join(A,p); fs.mkdirSync(path.dirname(f),{recursive:true}); fs.writeFileSync(f,JSON.stringify(o)); return fs.statSync(f).size; };
// BUDGET: số phút tối đa cho mỗi lần chạy (biến FC_BUDGET_MIN, mặc định 11). Thứ tự ưu tiên và chế độ chạy: xem phần cuối tệp.
const MAX=+(process.argv[2]||120), BUDGET=(+process.env.FC_BUDGET_MIN||11)*60e3, t0=Date.now();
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

/* ---------- các CTCK khác (fc-src.js): đọc trang danh sách, xếp hàng chờ, mỗi lần chạy lật thêm vài trang cũ ---------- */
async function getText(url){
  for(let t=0;t<2;t++){
    try{ const r=await fetch(url,{headers:HDR,signal:AbortSignal.timeout(60000)}); if(r.ok) return await r.text(); if(r.status===404) return null; }
    catch(e){}
    await sleep(3000);
  }
  return null;
}
const BACKPAGES=12;                                                   // số trang cũ lật thêm mỗi lần chạy (mỗi nguồn)
async function listOther(src,st,codes,known){
  const out=[], add=L=>{ for(const x of L) if(!known(x.key)&&!out.some(o=>o.key===x.key)) out.push(x); };
  if(src===S.SHS){                                                    // API: vài trăm báo cáo, đọc hết mỗi lần
    for(let p=1,pc=1;p<=pc&&p<=20;p++){ const t=await getText(src.page(p)); let j=null; try{ j=JSON.parse(t); }catch(e){} if(!j) break;
      const r=src.list(j,codes); add(r.items); pc=r.pages; await sleep(700); }
    return out;
  }
  let p=1;                                                            // báo cáo mới: từ trang 1 tới trang đã đọc hết
  for(;p<=8;p++){ const h=await getText(src.page(p)); const L=h?src.list(h,codes):[]; if(!L.length) break; const n0=out.length; add(L); if(out.length===n0) break; await sleep(700); }
  if(!st.done&&(st.q||[]).length<60){                                 // báo cáo cũ: lật tiếp từ chỗ dừng lần trước
    let q=Math.max(st.pg||1,p+1);
    for(let i=0;i<BACKPAGES;i++,q++){ const h=await getText(src.page(q)); const L=h?src.list(h,codes):[]; if(!h) break; if(!L.length){ st.done=true; break; } add(L); await sleep(700); }
    st.pg=q;
  }
  return out;
}

/* ---------- chế độ chạy ----------
   FC_MODE=daily (mặc định, trong workflow cập nhật hằng ngày): chỉ báo cáo mới phát hành trong NEW_DAYS ngày, không lật trang cũ,
     không đọc lại bằng bộ đọc mới: không làm chậm lần xuất bản hằng ngày.
   FC_MODE=backlog (workflow fc-backlog.yml): xử lý hàng đợi tồn đọng theo thứ tự ưu tiên
     0 báo cáo mới → 1 mã trong danh sách theo dõi của người dùng → 2 VN30 → 3 phát hành trong 90 ngày → 4 báo cáo lịch sử,
     cùng mức thì mới trước; lưu tiến độ định kỳ (CHECK_EVERY báo cáo) và khi bị dừng (SIGTERM, SIGINT), lần sau chạy tiếp từ đó.
   Chống trùng: mỗi khóa báo cáo xử lý một lần (idx.ids), mỗi tệp PDF một lần (mã băm), workflow chạy nối tiếp (nhóm deploy).
   Lỗi: ghi nguyên nhân vào idx.err, thử lại ở lần sau, quá MAX_TRY lần thì đánh dấu "err" và thống kê riêng.
   Thống kê: fc/stat.json {upd, mode, run:{…}, total:{đã xử lý theo trạng thái, chờ, lỗi, trùng}, queue:{theo mức ưu tiên}, reasons}. */
const MODE=process.env.FC_MODE==="backlog"?"backlog":"daily";
const NEW_DAYS=7, RECENT_DAYS=90, CHECK_EVERY=20, MAX_TRY=3;
const today=new Date(Date.now()+7*36e5).toISOString().slice(0,10);
const TIER=["mới phát hành","danh sách theo dõi","VN30",`${RECENT_DAYS} ngày gần nhất`,"lịch sử"];

/* danh sách theo dõi (sao và danh mục nắm giữ) từ /api/alert: khóa chỉ gửi tới trang VietStride */
async function watchlist(){
  const SITE=(process.env.SITE_URL||"https://vietstride.pages.dev").replace(/\/$/,""), tok=process.env.ALERT_TOKEN;
  if(!tok) return new Set();
  if(!/^https:\/\/([a-z0-9-]+\.)?vietstride\.pages\.dev$/.test(SITE)){ console.log("SITE_URL không phải trang VietStride: không gửi ALERT_TOKEN, bỏ mức ưu tiên danh sách theo dõi"); return new Set(); }
  try{
    const r=await fetch(SITE+"/api/alert",{headers:{...HDR,Authorization:"Bearer "+tok},signal:AbortSignal.timeout(20000)});
    if(!r.ok) throw new Error("mã "+r.status);
    const j=await r.json(), w=(j&&j.watch)||{};
    return new Set([...(w.stars||[]),...Object.keys(w.hold||{})].map(c=>String(c).toUpperCase()));
  }catch(e){ console.log("Không đọc được danh sách theo dõi ("+e.message+")"); return new Set(); }
}

(async()=>{
  const man=rd("manifest.json"); if(!man||!man.files) throw new Error("Không có data/a/manifest.json, chạy archive.ps1 trước");
  man.status=man.status||{};
  let tool=true; try{ execFileSync("pdftotext",["-v"],{stdio:"ignore"}); }catch(e){ tool=false; console.log("Không có pdftotext: chỉ đọc phần tóm tắt, PDF để lần sau"); }
  const idx=rd("fc/idx.json")||{v:1,ids:{}}; idx.src=idx.src||{}; idx.err=idx.err||{};
  const years={};
  for(const f of Object.keys(man.files).filter(f=>/^fc\/r-\d{4}\.json$/.test(f))) years[f.slice(5,9)]=((rd(f)||{}).r)||[];
  const uni=JSON.parse(fs.readFileSync(path.join(__dirname,"data","universe.json"),"utf8"));
  const codes=new Set(uni.stocks.map(s=>s.c)), vn30=new Set(uni.stocks.filter(s=>s.x==="VN30").map(s=>s.c));
  const watch=MODE==="backlog"?await watchlist():new Set();
  const hashes=new Set(Object.values(idx.ids).map(v=>v[1]).filter(Boolean));
  const known=k=>!!idx.ids[k];
  const newFrom=minus(today,NEW_DAYS), recentFrom=minus(today,RECENT_DAYS);
  const tierOf=x=>x.d>=newFrom?0:watch.has(x.code)?1:vn30.has(x.code)?2:x.d>=recentFrom?3:4;

  /* hàng chờ của từng nguồn: {key,u,d,t,code,en,pdfs,abs,tp,rt} */
  const Q={}, BR={vnd:VNDS.br};
  const since=MODE==="daily"?minus(today,NEW_DAYS+3):idx.last?minus(idx.last,45):"2016-01-01";
  const vlist=await VNDS.list(since);
  Q.vnd=vlist.filter(x=>!known("vnd:"+x.newsId)).map(x=>{ const tags=Array.isArray(x.tagCodes)?x.tagCodes:String(x.tagCodes||"").split(",");
    return {key:"vnd:"+x.newsId,d:x.newsDate,t:strip(x.newsTitle),code:(tags[0]||"").trim(),en:!!(x.locale&&x.locale!=="VN"),pdfs:VNDS.urls(x),abs:strip(x.newsContent),u:null}; });
  console.log(`VNDirect: ${vlist.length} báo cáo từ ${since}, ${Q.vnd.length} chưa xử lý`);
  for(const src of [S.ACBS,S.SHS,S.BSC]){
    const st=idx.src[src.key]=idx.src[src.key]||{}; BR[src.key]=src.br;
    // hằng ngày: chỉ đọc trang danh sách mới, không lật trang cũ (giữ nguyên chỗ dừng cho lần chạy tồn đọng)
    const st2=MODE==="daily"?{...st,done:true}:st;
    let L=[]; try{ L=await listOther(src,st2,codes,known); }catch(e){ console.log(src.br+": lỗi đọc danh sách "+e.message); }
    const q=new Map((st.q||[]).map(x=>[x.key,x])); for(const x of L) q.set(x.key,x);
    Q[src.key]=[...q.values()].filter(x=>!known(x.key));
    console.log(`${src.br}: ${L.length} báo cáo mới trong danh sách, ${Q[src.key].length} chờ xử lý`+(st.done?"":`, đã lật tới trang ${st.pg||1}`));
  }
  const SRC={acbs:S.ACBS,shs:S.SHS,bsc:S.BSC};
  const keyOf=x=>x.key.split(":")[0];

  /* hàng đợi chung theo mức ưu tiên; cùng mức thì mới trước, xen kẽ nguồn để không nguồn nào chiếm hết thời gian */
  const all0=[]; for(const k in Q) for(const x of Q[k]) all0.push(x);
  const seen=new Set(), queue=[];
  for(const x of all0){ if(seen.has(x.key)) continue; seen.add(x.key); x.tier=tierOf(x); queue.push(x); }
  const rr={}; queue.sort((a,b)=>a.tier-b.tier||(a.d<b.d?1:a.d>b.d?-1:0));
  for(const x of queue){ const g=x.tier+"|"+x.d+"|"+keyOf(x); x.rr=rr[g]=(rr[g]||0)+1; }
  queue.sort((a,b)=>a.tier-b.tier||(a.d<b.d?1:a.d>b.d?-1:0)||a.rr-b.rr);
  const inScope=x=>MODE==="backlog"||x.tier===0;
  const qCount=L=>{ const o=[0,0,0,0,0]; for(const x of L) o[x.tier]++; return o; };
  console.log(`Chế độ ${MODE}: hàng đợi `+qCount(queue).map((c,i)=>TIER[i]+" "+c).join(", "));

  const cnt={ok:0,ai:0,note:0,nopdf:0,dup:0,skip:0,err:0}, per={}; let n=0;
  const touched=new Set(), done=new Set(), later=[];
  const put=rec=>{ const y=rec.d.slice(0,4), L=years[y]=years[y]||[], i=L.findIndex(r=>r.id===rec.id); if(i>=0) L[i]=rec; else L.push(rec); touched.add(y); };
  const fin=rec=>{ rec.fy=[...new Set((rec.fc||[]).map(f=>f[1]))].sort(); return rec; };   // kỳ dự phóng (các năm có số)
  async function one(k,x){
    if(x.en){ idx.ids[x.key]=["en"]; cnt.skip++; return; }
    if(!x.code||!codes.has(x.code)||!x.d){ idx.ids[x.key]=["nocode"]; cnt.skip++; return; }
    n++; per[k]=(per[k]||0)+1;
    let pdfs=x.pdfs||[], abs=x.abs||"";
    if(SRC[k]&&SRC[k].detail){ const h=await getText(x.u); if(!h){ n--; per[k]--; return "later"; } const dt=SRC[k].detail(h); pdfs=dt.pdfs; abs=dt.abs||abs; await sleep(500); }
    const meta={id:x.key,code:x.code,br:BR[k],d:x.d,t:x.t,u:x.u||null,tp:x.tp,rt:x.rt};
    let buf=null;
    if(tool) for(const u of pdfs){ buf=await getPDF(u); if(buf){ meta.u=u; break; } await sleep(400); }
    let rec;
    if(buf){
      const h=crypto.createHash("sha1").update(buf).digest("hex").slice(0,12);
      if(hashes.has(h)){ idx.ids[x.key]=["dup",h]; cnt.dup++; return; }
      hashes.add(h);
      const {lay,pl}=pdfText(buf); rec=fin(F.parse(meta,lay,pl,abs)); rec.h=h; idx.ids[x.key]=[rec.st,h];
    } else if(SRC[k]&&SRC[k].web){                                    // chỉ có trang tóm tắt công khai (BSC)
      rec=fin(F.parse(meta,"",abs,abs)); rec.web=1; idx.ids[x.key]=[rec.st];
    } else {
      if(!tool&&pdfs.length){ n--; per[k]--; return "later"; }        // chưa có công cụ: để lần sau
      meta.u=pdfs[0]||x.u||null; rec=fin(F.parse(meta,"","",abs)); rec.nopdf=1;
      idx.ids[x.key]=["nopdf"]; if(rec.st!=="ok") rec.st="nopdf";
    }
    cnt[rec.st]=(cnt[rec.st]||0)+1; put(rec); delete idx.err[x.key];
    await sleep(800);
  }

  /* lưu tiến độ: bản ghi các năm đã đổi, chỉ mục, hàng chờ còn lại, thống kê, manifest */
  let saving=false;
  function save(final){
    if(saving) return; saving=true;
    try{
      const rest=queue.filter(x=>!known(x.key));   // gồm cả báo cáo lỗi chưa quá MAX_TRY lần và báo cáo để lần sau
      for(const k in SRC){
        const keep=new Map((idx.src[k].q||[]).map(x=>[x.key,x]));
        for(const x of [...later,...rest]) if(keyOf(x)===k) keep.set(x.key,x);
        idx.src[k].q=[...keep.values()].filter(x=>!known(x.key)).map(x=>{ const o={...x}; delete o.tier; delete o.rr; if(o.abs&&o.abs.length>4000) o.abs=o.abs.slice(0,4000); return o; });
      }
      idx.upd=at;
      for(const y of touched) man.files["fc/r-"+y+".json"]=wr("fc/r-"+y+".json",{r:years[y].sort((a,b)=>a.d<b.d?-1:1)});
      touched.clear();
      man.files["fc/idx.json"]=wr("fc/idx.json",idx);
      const recs=Object.values(years).flat();
      const vs=V.counts(recs,VF);
      if(final){ const E=F.revisions(recs,VF); man.files["fc/rev.json"]=wr("fc/rev.json",{upd:at,ver:F.VER,n:recs.length,vs,e:E}); stat.nrev=E.length; }
      const st={}; for(const v of Object.values(idx.ids)) st[v[0]]=(st[v[0]]||0)+1;
      const reasons={}; for(const v of Object.values(idx.err)) reasons[v[1]]=(reasons[v[1]]||0)+1;
      const pend=rest;
      const S2={upd:at,mode:MODE,final:!!final,run:{n,...cnt,sec:Math.round((Date.now()-t0)/1000)},
        total:{done:Object.keys(idx.ids).length,byStatus:st,pending:pend.length,errors:Object.keys(idx.err).length,dup:st.dup||0,records:recs.length,vs},
        queue:Object.fromEntries(qCount(pend).map((c,i)=>[TIER[i],c])),reasons:Object.entries(reasons).sort((a,b)=>b[1]-a[1]).slice(0,15)};
      const old=rd("fc/stat.json")||{}; man.files["fc/stat.json"]=wr("fc/stat.json",{...(old.daily||old.backlog?old:{}),[MODE]:S2});   // hằng ngày chỉ thấy báo cáo mới, tồn đọng thấy cả kho: lưu riêng
      const byBr=Object.entries(recs.reduce((o,r)=>(o[r.br]=(o[r.br]||0)+1,o),{})).map(([b,c])=>b+" "+c).join(", ");
      man.status.fc=`ok (${MODE}${final?"":", đang chạy"}): ${n} báo cáo lần này (`+Object.entries(per).filter(e=>e[1]).map(([k,c])=>BR[k]+" "+c).concat([""]).join(", ")+`${cnt.ok} đọc được, ${cnt.ai} chờ AI, ${cnt.note} ghi chép, ${cnt.nopdf} không tải được PDF, ${cnt.dup} trùng, ${cnt.err} lỗi); `+
        `tổng ${recs.length} báo cáo (${byBr})`+(stat.nrev!=null?`, ${stat.nrev} lần thay đổi dự phóng`:"")+`; số dự phóng: ${vs.v} đã xác minh, ${vs.u} chưa xác minh (không dùng để tính điểm), ${vs.x} lỗi; còn ${pend.length} chờ, ${S2.total.errors} lỗi`;
      wr("manifest.json",man);
    } finally { saving=false; }
  }
  const stat={};
  let stop=false;
  for(const sig of ["SIGTERM","SIGINT"]) process.on(sig,()=>{ if(stop) return; stop=true; console.log("Nhận tín hiệu dừng: lưu tiến độ"); try{ save(false); }catch(e){ console.error(e); } process.exit(0); });

  /* xử lý theo thứ tự ưu tiên tới khi đủ số hoặc hết giờ */
  let since0=n;
  for(const x of queue){
    if(stop||n>=MAX||Date.now()-t0>BUDGET) break;
    if(!inScope(x)||known(x.key)) continue;
    const k=keyOf(x);
    try{ if(await one(k,x)==="later") later.push(x); }
    catch(e){
      const why=String(e&&e.message||e).replace(/https?:\/\/\S+/g,"").slice(0,80).trim()||"lỗi không rõ";
      const o=idx.err[x.key]||[0,"",""]; idx.err[x.key]=[o[0]+1,why,at];
      if(o[0]+1>=MAX_TRY){ idx.ids[x.key]=["err"]; } cnt.err++;
      console.log(`${BR[k]} ${x.key}: ${why}`);
    }
    done.add(x.key);
    if(n-since0>=CHECK_EVERY){ save(false); since0=n; }
  }

  /* bộ đọc đổi phiên bản: tải lại và đọc lại các PDF đã đọc bằng phiên bản cũ (chỉ ở chế độ tồn đọng) */
  let redo=0;
  if(MODE==="backlog"){
    const byId=new Map(vlist.map(x=>["vnd:"+x.newsId,x]));
    for(const y of Object.keys(years).sort().reverse()) for(const [i,r] of years[y].entries()){
      if(stop||r.pv===F.VER||!r.u||r.nopdf||r.web||n+redo>=MAX*2||Date.now()-t0>BUDGET) continue;
      const buf=await getPDF(r.u); if(!buf) continue;
      const {lay,pl}=pdfText(buf), x=byId.get(r.id);
      const rec=fin(F.parse({id:r.id,code:r.c,br:r.br,d:r.d,t:r.t,u:r.u},lay,pl,x?strip(x.newsContent):"")); rec.h=r.h;
      years[y][i]=rec; idx.ids[r.id]=[rec.st,r.h]; touched.add(y); redo++;
      if(redo%CHECK_EVERY===0) save(false);
      await sleep(800);
    }
    if(redo) console.log(`Đọc lại ${redo} báo cáo bằng bộ đọc ${F.VER}`);
  }
  // mốc VNDirect chỉ tiến khi đã xử lý hết danh sách tính từ mốc cũ (chế độ tồn đọng)
  if(MODE==="backlog"&&vlist.length&&!vlist.some(x=>!known("vnd:"+x.newsId))) idx.last=vlist.reduce((m,x)=>x.newsDate>m?x.newsDate:m,idx.last||"");
  save(true);
  console.log(man.status.fc+` (${((Date.now()-t0)/1000).toFixed(0)} giây)`);
  const sf=rd("fc/stat.json")[MODE]; console.log("Hàng đợi còn lại: "+Object.entries(sf.queue).map(([k,v])=>k+" "+v).join(", ")+(sf.reasons.length?"; nguyên nhân lỗi: "+sf.reasons.map(([k,v])=>k+" ("+v+")").join(", "):""));
})().catch(e=>{
  console.error(e);
  try{ const man=rd("manifest.json"); if(man){ man.status=man.status||{}; man.status.fc="lỗi: "+e.message; wr("manifest.json",man); } }catch(_){}
  process.exit(1);
});
