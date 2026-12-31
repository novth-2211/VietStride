/* VietStride: cảnh báo qua email, chạy theo lịch của GitHub Actions (.github/workflows/alerts.yml).
   Mỗi lần chạy:
   - Từ 8:00 ngày giao dịch: bản tin sáng (tổng hợp thị trường, nhận định, tín hiệu và tin qua đêm), mỗi ngày một lần.
   - Trong phiên (9:00–14:59): VN-Index biến động mạnh; mã trong danh sách theo dõi, mã đang nắm giữ tăng/giảm mạnh, chạm trần/sàn,
     khối lượng bất thường, vào vùng mua tích lũy, vùng chốt lời, thủng ngưỡng cắt lỗ.
   - Mọi lần chạy: công bố thông tin mới (ưu tiên rủi ro, mã đang theo dõi), báo cáo phân tích mới của CTCK.
     Giai đoạn 2C: công bố thông tin lấy từ sổ sự kiện (/api/events, do bộ thu thập trên Cloudflare đọc HOSE, HNX mỗi phút và đẩy lên);
     bộ thu thập gọi chạy ngay khi có tin P1 hoặc tin của mã theo dõi. Sổ sự kiện không cập nhật quá 10 phút thì quay về cách cũ (VNDirect).
   - Bản tin đầu ngày và bản tổng kết mở đầu bằng phần tổng hợp thị trường (market-brief.js).
   - 20:30 ngày giao dịch: bản tin tối, chỉ gồm tin P1 đang chờ (mã dưới 1.000 tỷ, ngoài danh sách theo dõi); không có tin thì không gửi.
   - Sau phiên, khi trang đã cập nhật dữ liệu ngày: bản tổng kết gồm tín hiệu sớm mới và các mục mức "Theo dõi" dồn trong ngày.
   Phân cấp: 1 Khẩn (gửi ngay), 2 Quan trọng (gửi trong đợt chạy, gộp một email), 3 Theo dõi (chỉ vào bản tổng kết).
   Chống trùng theo khóa của từng cảnh báo (lưu ở KV qua /api/alert); trần MAX_DAY email mỗi ngày (bản tin đầu ngày, tổng kết, bản tin tối không tính).
   Biến môi trường: SITE_URL, ALERT_TOKEN, SMTP_USER, SMTP_PASS (mật khẩu ứng dụng Gmail), ALERT_TO (thiếu thì gửi về SMTP_USER).
   Chạy thử không gửi, không lưu: node alerts-run.js --dry [--at=2026-12-08T10:30] */
"use strict";
const S=require("./signals.js"), VM=require("./model.js"), MB=require("./market-brief.js");
const SITE=(process.env.SITE_URL||"https://vietstride.pages.dev").replace(/\/$/,"");
const VPS="https://bgapidatafeed.vps.com.vn/", VND="https://api-finfo.vndirect.com.vn/v4";
const DRY=process.argv.includes("--dry"), AT=(process.argv.find(a=>a.startsWith("--at="))||"").slice(5);
const MAX_DAY=15, TIER={1:"Khẩn",2:"Quan trọng",3:"Theo dõi"};
const {sma,rsi,atr,num,median}=VM;

/* ---------- thời gian (giờ Việt Nam lưu trong các trường UTC của Date) ---------- */
const vn=AT?new Date(AT+"Z"):new Date(Date.now()+7*3600e3);
const today=vn.toISOString().slice(0,10), hm=vn.getUTCHours()*60+vn.getUTCMinutes(), dow=vn.getUTCDay(), weekday=dow>=1&&dow<=5;
const stamp=vn.toISOString().slice(0,16).replace("T"," ")+" giờ VN";
const minus=(iso,d)=>new Date(Date.parse(iso)-d*864e5).toISOString().slice(0,10);
const sessionFrac=()=>{ const m=hm<9*60?0:hm<=11*60+30?hm-9*60:hm<13*60?150:hm<=14*60+45?150+hm-13*60:255; return Math.max(.05,m/255); };

async function get(url,opt={}){
  for(let t=0;t<3;t++){
    try{ const r=await fetch(url,{...opt,signal:AbortSignal.timeout(30000),headers:{"User-Agent":"Mozilla/5.0",...(opt.headers||{})}});
      if(r.status===404) return null; if(!r.ok) throw new Error(r.status+" "+new URL(url).host); /* không in cả đường dẫn (có thể chứa mã theo dõi) vào log công khai */ return await r.json(); }
    catch(e){ if(t===2) throw e; await new Promise(z=>setTimeout(z,2000*(t+1))); }
  }
}
const pct=(x,d=1)=>x==null||!isFinite(x)?"—":(x>0?"+":"")+(x*100).toFixed(d).replace(".",",")+"%";
const f2=x=>num(x)?String(Math.round(x*100)/100).replace(".",","):"—";
const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const link=code=>SITE+"/#phan-tich/"+encodeURIComponent(code);

(async()=>{
  // khóa chỉ gửi tới trang của mình: SITE_URL trỏ nơi khác thì không dùng khóa
  const ownSite=/^https:\/\/([a-z0-9-]+\.)?vietstride\.pages\.dev$/.test(SITE)||(DRY&&/^http:\/\/localhost(:\d+)?$/.test(SITE));
  if(process.env.ALERT_TOKEN&&!ownSite) throw new Error("SITE_URL không phải trang VietStride: không gửi ALERT_TOKEN");
  const token=process.env.ALERT_TOKEN;
  if(!token&&!DRY){ console.log("Chưa đặt secret ALERT_TOKEN: bỏ qua. Xem README, mục Cảnh báo qua email."); return; }
  const api=token?await get(SITE+"/api/alert",{headers:{Authorization:"Bearer "+token}}):null;
  if(token&&!api) throw new Error("Không đọc được /api/alert: kiểm tra ALERT_TOKEN và ALERT_USER của dự án Pages");
  const watch=(api&&api.watch)||{stars:DRY&&process.env.WATCH?process.env.WATCH.split(","):[],hold:{}};   // chạy thử: WATCH=HPG,FPT
  const st=(api&&api.state)||{};
  st.v=1; st.sent=st.sent||{}; st.queue=st.queue||[]; st.day=st.day||{};
  const day=st.day[today]=st.day[today]||{n:0};
  for(const k in st.sent) if(st.sent[k]<minus(today,20)) delete st.sent[k];
  for(const k in st.day) if(k<minus(today,10)) delete st.day[k];
  st.queue=st.queue.filter(a=>a.at.slice(0,10)>=minus(today,2));

  const [uni,latest,bt,man]=await Promise.all(["data/universe.json","data/a/sig/latest.json","data/a/bt/summary.json","data/a/manifest.json"].map(p=>get(SITE+"/"+p,token?{headers:{Authorization:"Bearer "+token}}:{}).catch(()=>null)));   // sig, bt chỉ mở khi có khóa (lib/auth.js)
  if(!uni) throw new Error("Không đọc được universe.json của trang");
  const INFO={}; for(const s of uni.stocks) INFO[s.c]=s;
  const hold=watch.hold||{}, W=new Set([...(watch.stars||[]),...Object.keys(hold)].filter(c=>INFO[c]));
  const out=[];
  const add=a=>{ if(!a.key) return; a.at=a.at||stamp; out.push(a); };

  /* độ tin cậy theo kết quả kiểm định của nhóm tín hiệu (20 phiên) */
  const conf=(t,dir)=>{ const s=bt&&bt.replay&&bt.replay.type[t+"|"+dir]&&bt.replay.type[t+"|"+dir].h20;
    if(!s||!s.n) return "Nhóm tín hiệu này chưa có kết quả kiểm định.";
    return "Kiểm định "+s.n.toLocaleString("vi-VN")+" lần trong quá khứ: sau 20 phiên đúng hướng "+Math.round(s.hit*100)+"%"+(s.ci?" (khoảng tin cậy 95%: "+Math.round(s.ci[0]*100)+"–"+Math.round(s.ci[1]*100)+"%)":", chưa đủ mẫu để coi là xác suất")+", vượt chuẩn trung vị "+pct(s.med)+" sau phí."; };
  const proven=(t,dir)=>{ const s=bt&&bt.replay&&bt.replay.type[t+"|"+dir]&&bt.replay.type[t+"|"+dir].h20; return !!(s&&s.ci&&s.ci[0]>.5); };

  /* ---------- lịch sử giá của mã theo dõi (data/h-<chữ cái>.json, 260 phiên) ---------- */
  const H={};
  for(const L of [...new Set([...W].map(c=>c[0]))]){ const sh=await get(SITE+"/data/h-"+L+".json").catch(()=>null); if(sh) for(const c of W) if(c[0]===L&&sh[c]) H[c]=sh[c]; }
  const tech=c=>{ const h=H[c]; if(!h||!h.c||h.c.length<60) return null; const n=h.c.length, ma50=sma(h.c,50), ma200=sma(h.c,200), r=rsi(h.c,14), a=atr(h.h,h.l,h.c,14);
    const V=h.v.filter(x=>x!=null).slice(-20), v20=V.reduce((p,x)=>p+(x||0),0)/(V.length||1);   // null: ngày tạm ngừng để chuyển sàn, không phải phiên khối lượng 0
    return {px:h.c[n-1],ma50:ma50[n-1],ma200:ma200[n-1],rsi:r[n-1],atr:a[n-1],v20,hi20:Math.max(...h.h.slice(-20)),lo20:Math.min(...h.l.slice(-20))}; };

  /* ---------- 1. trong phiên: chỉ số và mã theo dõi ---------- */
  let LIVE={}, IDXL=null;
  if(weekday&&hm>=9*60&&hm<15*60){
    try{
      const ix=await get(VPS+"getlistindexdetail/10"); const r=ix&&ix[0];
      if(r&&r.oIndex){ IDXL={v:r.cIndex,ref:r.oIndex,pct:r.cIndex/r.oIndex-1};
        const p=IDXL.pct, lv=Math.abs(p)>=.025?1:Math.abs(p)>=.015?2:0;
        if(lv) add({key:"mkt|"+today+"|"+lv+"|"+Math.sign(p),tier:lv,code:"VN-Index",kind:"Thị trường biến động",
          title:"VN-Index "+(p>0?"tăng":"giảm")+" "+pct(p)+" trong phiên",
          reason:"VN-Index "+f2(IDXL.v)+" điểm, "+pct(p)+" so với tham chiếu "+f2(IDXL.ref)+".",source:"Bảng giá VPS (trực tiếp)",url:null,site:SITE+"/#bang-dien",
          conf:"Dữ liệu giá trực tiếp: đây là biến động đã xảy ra, không phải dự báo.",risk:p<0?"Đà giảm có thể kéo dài nếu thanh khoản tăng mạnh khi giảm; tránh bắt đáy khi chưa có tín hiệu cân bằng.":"Tăng mạnh trong phiên có thể bị chốt lời cuối phiên."}); }
    }catch(e){ console.log("Không đọc được chỉ số trực tiếp: "+e.message); }
    const codes=[...W]; for(let k=0;k<codes.length;k+=100){ try{ const a=await get(VPS+"getliststockdata/"+codes.slice(k,k+100).join(",")); for(const r of a||[]) if(r&&r.sym) LIVE[r.sym]=r; }catch(e){ console.log("Không đọc được giá trực tiếp: "+e.message); } }
    for(const c of W){
      const r=LIVE[c]; if(!r) continue;
      const last=+r.lastPrice, ref=+r.r, ceil=+r.c, flo=+r.f, vol=(+r.lot||0)*10; if(!(last>0&&ref>0)) continue;
      const p=last/ref-1, T=tech(c), held=!!hold[c], nm=c+(held?" (đang nắm giữ)":" (đang theo dõi)");
      if(last>=ceil-1e-9||last<=flo+1e-9) add({key:"wl|"+c+"|"+today+"|band",tier:1,code:c,kind:"Biến động mạnh",title:c+" "+(last>=ceil?"chạm giá trần":"chạm giá sàn")+" "+f2(last),
        reason:nm+" "+pct(p)+" trong phiên, khối lượng "+vol.toLocaleString("vi-VN")+" cp.",source:"Bảng giá VPS (trực tiếp)",url:null,conf:"Dữ liệu giá trực tiếp.",risk:last>=ceil?"Trần có thể mở nếu lực mua dư trần yếu.":"Sàn trắng bên mua thì khó bán ra trong phiên."});
      else if(Math.abs(p)>=.05) add({key:"wl|"+c+"|"+today+"|5|"+Math.sign(p),tier:2,code:c,kind:"Biến động mạnh",title:c+" "+(p>0?"tăng":"giảm")+" "+pct(p),
        reason:nm+" giá "+f2(last)+", "+pct(p)+" so với tham chiếu.",source:"Bảng giá VPS (trực tiếp)",url:null,conf:"Dữ liệu giá trực tiếp.",risk:"Chưa rõ nguyên nhân; kiểm tra tin công bố của mã."});
      if(T&&T.v20>0){ const pace=vol/(T.v20*sessionFrac());
        if(pace>=3&&vol>=50000&&sessionFrac()>=0.15) add({key:"wl|"+c+"|"+today+"|vol",tier:p>0?3:2,code:c,kind:"Khối lượng bất thường",title:c+": khối lượng gấp "+pace.toFixed(1).replace(".",",")+" lần nhịp bình thường",
          reason:nm+" đã khớp "+vol.toLocaleString("vi-VN")+" cp, trong khi bình quân 20 phiên là "+Math.round(T.v20).toLocaleString("vi-VN")+" cp/phiên (tính theo thời gian đã trôi trong phiên). Giá "+pct(p)+".",
          source:"Bảng giá VPS (trực tiếp)",url:null,conf:conf("vol",p>0?1:-1),risk:p>0?"Theo kiểm định, khối lượng tăng mạnh kèm giá tăng thường không kéo dài.":"Khối lượng lớn khi giảm có thể là bán tháo."}); }
      if(T){
        // vùng mua tích lũy: xu hướng tăng (MA50 > MA200), giá về sát MA50 và khối lượng thấp
        if(T.ma50&&T.ma200&&T.ma50>T.ma200&&last>=T.ma50*.99&&last<=T.ma50*1.02&&vol<T.v20*sessionFrac()*1.1&&!st.sent["wl|"+c+"|buy|"+minus(today,1)])
          add({key:"wl|"+c+"|buy|"+today,tier:2,code:c,kind:"Điểm mua tích lũy",title:c+" về vùng hỗ trợ MA50 trong xu hướng tăng",
            reason:"Giá "+f2(last)+" cách MA50 ("+f2(T.ma50)+") "+pct(last/T.ma50-1)+", MA50 trên MA200 ("+f2(T.ma200)+"), khối lượng thấp hơn bình thường: lực bán yếu.",
            source:"Giá VPS, lịch sử giá của trang",url:null,conf:"Quy tắc kỹ thuật, chưa kiểm định riêng.",risk:"Đóng cửa dưới MA50 với khối lượng lớn thì vùng hỗ trợ không còn; đặt cắt lỗ "+f2(T.ma50-2*(T.atr||0))+" (MA50 − 2 ATR)."});
        // vùng chốt lời: RSI cao hoặc chạm giá mục tiêu đồng thuận
        if((T.rsi>=75&&p>0)||(held&&last>=T.hi20*1.0&&T.rsi>=70))
          add({key:"wl|"+c+"|sell|"+today,tier:2,code:c,kind:"Điểm bán",title:c+" vào vùng quá mua, cân nhắc chốt lời",
            reason:"RSI 14 phiên "+Math.round(T.rsi)+", giá "+f2(last)+" so với đỉnh 20 phiên "+f2(T.hi20)+".",source:"Giá VPS, lịch sử giá của trang",url:null,conf:"Quy tắc kỹ thuật, chưa kiểm định riêng.",risk:"Xu hướng mạnh có thể giữ RSI cao nhiều phiên."});
        // cắt lỗ cho mã đang nắm giữ: giá vốn bình quân − 2 ATR
        if(held){ const lots=hold[c]||[], q=lots.reduce((s,x)=>s+(+x.q||0),0), cost=q?lots.reduce((s,x)=>s+(+x.p||0)*(+x.q||0),0)/q:null;
          if(cost&&T.atr){ const stop=cost-2*T.atr; if(last<=stop) add({key:"wl|"+c+"|stop|"+today,tier:1,code:c,kind:"Cắt lỗ",title:c+" thủng ngưỡng cắt lỗ "+f2(stop),
            reason:"Giá "+f2(last)+" ≤ giá vốn bình quân "+f2(cost)+" − 2 × ATR 14 phiên ("+f2(T.atr)+"). Lãi/lỗ "+pct(last/cost-1)+".",source:"Giá VPS, lệnh mua đã lưu trên trang",url:null,
            conf:"Ngưỡng theo quy tắc quản trị rủi ro của trang.",risk:"Bán khi chạm ngưỡng có thể bán đúng đáy ngắn hạn; giữ thì rủi ro lỗ lớn hơn."}); } }
      }
    }
  }

  /* ---------- 2. công bố thông tin mới (sổ sự kiện 2C, dự phòng VNDirect) và báo cáo phân tích mới ---------- */
  const EVF=token?await get(SITE+"/api/events",{headers:{Authorization:"Bearer "+token}}).catch(e=>{ console.log("Không đọc được sổ sự kiện: "+e.message); return null; }):null;
  const tNow=AT?Date.parse(AT+"Z")-7*3600e3:Date.now();
  const evLive=!!(EVF&&EVF.health&&EVF.health.lastTick&&tNow-Date.parse(EVF.health.lastTick)<10*60e3&&EVF.at&&tNow-Date.parse(EVF.at)<65*60e3);
  const vnT=iso=>{ if(!iso) return "không rõ"; const d=new Date(Date.parse(iso)+7*3600e3).toISOString(); return d.slice(11,19)+" "+d.slice(8,10)+"/"+d.slice(5,7); };
  const EVT={"chuyen-san":"Thủ tục chuyển sàn","phap-ly":"Pháp lý, rủi ro","bctc":"Báo cáo tài chính","ke-hoach":"Kế hoạch kinh doanh","pha-loang":"Phát hành, pha loãng","phat-hanh":"Phát hành","co-tuc":"Cổ tức",
    "gd-co-dong":"Giao dịch cổ đông lớn, nội bộ","lanh-dao":"Thay đổi lãnh đạo","hop-dong":"Hợp đồng","backlog":"Giá trị hợp đồng tồn","quan-tri":"Quản trị","chinh-sach":"Chính sách","khac":"Tin công bố"};
  if(evLive){
    const byId=new Map((EVF.items||[]).map(e=>[e.id,e]));
    for(const p of EVF.pending||[]){
      const e=byId.get(p.id); if(!e||(e.code&&!INFO[e.code])) continue;
      const inW=!!(e.code&&W.has(e.code)), liq=!!(e.code&&(INFO[e.code].fu&&INFO[e.code].fu.mcap||0)>=1e12);
      // mức gửi: P1 của mã theo dõi gửi khẩn; P1 của mã vốn hóa lớn, chính sách P1, P2 của mã theo dõi gửi trong đợt; còn lại vào bản tổng kết
      const tier=e.prio==="P1"?(inW?1:(liq||!e.code)?2:3):(e.prio==="P2"&&inW)?2:3;
      const s0=(e.sources||[]).find(s=>s.src!=="vnd")||(e.sources||[])[0]||{};
      add({key:"ev|"+e.id+"|"+p.ver,tier,code:e.code||"Vĩ mô",kind:(EVT[e.type]||"Tin công bố")+" · "+e.prio+(p.ver>1?" · bản sửa đổi":""),title:(e.code?e.code+": ":"")+e.title,
        reason:"Mức quan trọng "+e.prio+"; chiều tác động: "+(e.dirText||"chưa rõ")+". "+(inW?"Mã trong danh sách theo dõi. ":"")+"Công bố "+vnT(e.t&&e.t.pub)+(e.t&&e.t.pubPrecision==="min"?" (nguồn ghi đến phút)":"")+", hệ thống nhận "+vnT(e.t&&e.t.ingest)+".",
        source:(s0.name||"Nguồn gốc")+((e.sources||[]).length>1?" (đối chiếu "+e.sources.length+" nguồn)":""),url:s0.url||null,site:e.code?link(e.code):SITE+"/#tong-quan",
        conf:e.verify==="chua-xac-minh"?"Chỉ có ở nguồn bổ sung, chưa thấy trên trang của sở.":"Nguồn chính thức"+(e.verify==="doi-chieu"?", đã đối chiếu nhiều nguồn":"")+"; phân loại bằng quy tắc, không phải khuyến nghị.",
        risk:e.dir==="tich-cuc"?"Tin nghiêng tích cực không phải tín hiệu mua; mức phản ánh vào giá chưa được đánh giá.":null,
        ev:{eid:e.id,ver:p.ver},vnd:(e.sources||[]).filter(s=>s.src==="vnd").map(s=>s.id)});
    }
    st.news=new Date(tNow+7*3600e3).toISOString().slice(0,19).replace("T"," ");   // giữ mốc của đường dự phòng, tránh gửi lại tin cũ khi phải quay về
  }
  const since=st.news||minus(today,1);
  if(!evLive) try{
    const j=await get(VND+"/news?q=newsGroup:disclosure,rights_disclosure~newsDate:gte:"+since.slice(0,10)+"&size=1000&sort=newsDate:desc,newsTime:desc");
    let mx=since;
    for(const x of (j&&j.data)||[]){
      const t=x.newsDate+" "+(x.newsTime||"00:00:00"); if(t<=since) continue; if(t>mx) mx=t;
      const codes=String(x.tagCodes||"").split(/[,;\s]+/).filter(c=>INFO[c]); if(!codes.length) continue;
      const title=x.newsTitle||"", url=(x.attachments&&x.attachments[0]&&x.attachments[0].url)||x.newsUrl||null;
      const risk=!S.RX_RISK_NO.test(title)&&S.RX_RISK.find(z=>z[0].test(title));
      for(const c of codes){
        const inW=W.has(c), liq=(INFO[c].fu&&INFO[c].fu.mcap||0)>=1e12;
        let tier=0,kind="Tin công bố";
        if(risk){ tier=inW?1:liq?2:3; kind="Rủi ro mới"; }
        else if(inW) tier=/financialstatement|resolutions|dividend|issue|investor_trans_register|meeting/.test(x.newsType||"")?2:3;
        else if(S.RX_DEAL.test(title)&&!S.RX_DEAL_NO.test(title)&&liq){ tier=3; kind="Hợp đồng lớn"; }
        if(!tier) continue;
        add({key:"news|"+x.newsId+"|"+c,tier,code:c,kind,title:c+": "+title.replace(/^[A-Z0-9]+:\s*/,""),reason:(risk?risk[1]+". ":"")+(inW?"Mã trong danh sách theo dõi. ":"")+"Công bố lúc "+t+".",
          source:"Công bố thông tin chính thức ("+(x.newsSource||"sở giao dịch")+")",url,site:link(c),conf:"Nguồn chính thức; mức ảnh hưởng tới giá chưa được AI đánh giá.",risk:risk?"Có thể bị hạn chế giao dịch, giảm thanh khoản.":"Cần đọc văn bản gốc để đánh giá."});
      }
    }
    st.news=mx;
  }catch(e){ console.log("Không đọc được công bố thông tin: "+e.message); }
  try{
    const sinceR=st.rep||minus(today,2);
    const j=await get(VND+"/news?q=newsGroup:analytic_report~newsType:company_report~newsDate:gte:"+sinceR.slice(0,10)+"&size=100&sort=newsDate:desc,newsTime:desc");
    let mx=sinceR;
    for(const x of (j&&j.data)||[]){
      const t=x.newsDate+" "+(x.newsTime||"00:00:00"); if(t<=sinceR) continue; if(t>mx) mx=t;
      for(const c of String(x.tagCodes||"").split(/[,;\s]+/).filter(c=>INFO[c]))
        add({key:"rep|"+x.newsId+"|"+c,tier:W.has(c)?2:3,code:c,kind:"Báo cáo phân tích mới",title:c+": "+(x.newsTitle||"").replace(/^[A-Z0-9]+\s*-\s*/,""),
          reason:"VNDirect phát hành báo cáo lúc "+t+(W.has(c)?". Mã trong danh sách theo dõi.":"."),source:"VNDirect Research",url:(x.attachments&&x.attachments[0]&&x.attachments[0].url)||x.newsUrl,site:link(c),
          conf:"Ý kiến của một CTCK, không phải kết luận của hệ thống.",risk:"Dự phóng của CTCK có thể sai; xem lịch sử nâng hạ dự phóng trên trang."});
    }
    st.rep=mx;
  }catch(e){ console.log("Không đọc được báo cáo phân tích: "+e.message); }

  /* ---------- 3. sau phiên: tín hiệu sớm mới trong sổ ---------- */
  const updVN=latest&&latest.updated?new Date(Date.parse(latest.updated.replace(" ","T").replace("Z",":00Z"))+7*3600e3).toISOString().slice(0,10):null;
  const postReady=(DRY&&process.env.POST==="1")||(weekday&&hm>=15*60+40&&man&&man.lastDate===today&&updVN===today);   // POST=1: chạy thử nhánh sau phiên
  if(postReady&&latest){
    for(const s of latest.r.filter(s=>!s.bf&&s.at&&s.at.slice(0,10)===latest.updated.slice(0,10))){
      if(!s.dir) continue;
      const inW=s.code?W.has(s.code):(s.codes||[]).some(c=>W.has(c)), good=s.dir>0&&proven(s.t,1), bad=s.dir<0&&(inW||proven(s.t,-1)&&s.sc>=60);
      const tier=good||(inW&&s.dir<0&&s.sc>=50)?2:inW||bad||s.sc>=70?3:0;   // tích cực chưa kiểm định: chỉ vào tổng kết if(!tier) continue;
      const T=latest.types[s.t]||{n:s.t}, P=s.p&&s.p.cls?latest.priced[s.p.cls]:null;
      add({key:"sig|"+s.id,tier,code:s.code||s.g,kind:T.n+(s.dir>0?" (tích cực)":" (tiêu cực)"),title:(s.code||s.g)+": "+s.ti,reason:"Điểm "+s.sc+"/100 theo quy tắc"+(P?"; mức đã phản ánh vào giá: "+P.n.toLowerCase():"")+".",
        source:s.src&&s.src.url?"Văn bản gốc":"Kho dữ liệu của trang (giá, công bố, khuyến nghị)",url:s.src&&s.src.url||null,site:s.code?link(s.code):SITE+"/#tin-hieu-som",conf:conf(s.t,s.dir),
        risk:(P?P.d+" ":"")+(s.dir>0&&!proven(s.t,1)?"Nhóm tín hiệu tích cực này chưa chứng minh hiệu quả qua kiểm định.":"")});
    }
  }

  /* ---------- lọc trùng, phân cấp, gửi ---------- */
  const fresh=out.filter(a=>!st.sent[a.key]);
  const trading=weekday&&MB.isTradingDay(today);                 // ngày nghỉ lễ của sở: không gửi bản tin, tổng kết
  // bản tin sáng (gộp cả bản tin trước giờ mở cửa): gửi ở lần chạy đầu tiên từ 8:00; trong giờ này chỉ mục Khẩn gửi riêng, còn lại gộp vào bản tin
  const inBrief=trading&&hm>=8*60&&hm<10*60&&!day.morning;
  const now=fresh.filter(a=>a.tier===1||(a.tier===2&&!inBrief&&day.n<MAX_DAY)).sort((a,b)=>a.tier-b.tier), later=fresh.filter(a=>!now.includes(a));
  for(const a of later) if(!st.queue.some(q=>q.key===a.key)) st.queue.push(a);
  const mails=[];
  if(now.length) mails.push({subject:"["+TIER[Math.min(...now.map(a=>a.tier))]+"] VietStride: "+[...new Set(now.map(a=>a.code))].slice(0,6).join(", ")+" · "+now[0].kind,items:now,count:true});
  /* chạy tay với lựa chọn gửi thử: gửi bản tin đầu ngày (pre) hoặc tổng kết (post) ngay, không đánh dấu đã gửi, không xóa hàng chờ */
  const TEST=process.env.TEST_KIND;
  if(TEST==="morning"||TEST==="pre"){ mails.length=0; mails.push({subject:"",items:brief(),morning:true,test:true}); }
  if(TEST==="post"){ mails.length=0; mails.push({subject:"[Thử] VietStride: tổng kết thị trường "+today.split("-").reverse().join("/"),items:st.queue.concat(fresh).slice(0,40),digest:true,test:true}); }
  if(inBrief&&!TEST) mails.push({subject:"",items:brief(),morning:true});
  if(trading&&!TEST&&!day.digest&&(postReady||hm>=18*60)){   // dữ liệu cuối ngày trễ thì vẫn gửi tổng kết lúc 18:00
    const q=st.queue.slice().sort((a,b)=>a.tier-b.tier).slice(0,40);  /* tối đa 40 mục */ mails.push({subject:"VietStride: tổng kết thị trường "+today.split("-").reverse().join("/"),items:q,digest:true}); }
  // bản tin tối: tin P1 đang chờ, để tin đăng sau tổng kết không phải chờ đến sáng ngày giao dịch sau; tối đa 1 email mỗi ngày
  if(trading&&!TEST&&!day.evening&&hm>=20*60+30){
    const q=st.queue.filter(a=>a.ev&&/ · P1( |$)/.test(a.kind)&&!st.sent[a.key]&&!now.some(n=>n.key===a.key)).slice(0,40);
    if(q.length) mails.push({subject:"VietStride: bản tin tối "+today.split("-").reverse().join("/")+" · "+q.length+" tin quan trọng",items:q,evening:true}); }

  function brief(){
    const L=[];
    if(latest) for(const s of latest.r.filter(s=>s.d>=minus(today,4)&&s.dir&&((s.code&&W.has(s.code))||s.sc>=80)).slice(0,15))
      L.push({tier:3,code:s.code||s.g,kind:(latest.types[s.t]||{n:s.t}).n,title:(s.code||s.g)+": "+s.ti,reason:"Phát hiện ngày "+s.d+", điểm "+s.sc+"/100.",source:"Sổ tín hiệu",site:s.code?link(s.code):SITE+"/#tin-hieu-som",conf:conf(s.t,s.dir),risk:"",at:s.at||""});
    for(const a of later) L.push(a);                                // tin mới qua đêm
    return L.sort((a,b)=>a.tier-b.tier);
  }
  /* phần tổng hợp thị trường ở đầu bản tin đầu ngày và bản tổng kết (market-brief.js) */
  for(const m of mails) if(m.morning||m.digest){
    if(m.morning) m.subject=(m.test?"[Thử] ":"")+"VietStride: bản tin sáng "+today.split("-").reverse().join("/");
    try{ m.mk=await MB.build({kind:m.morning?"morning":"post",uni,get,SITE,W,hold,today});
      if(m.morning){ m.subject=(m.test?"[Thử] ":"")+"Bản tin sáng "+today.split("-").reverse().join("/")+": "+(m.mk.title.charAt(0)+m.mk.title.slice(1).toLowerCase()).replace(/vn-index/ig,"VN-Index"); continue; }
      if(m.mk.head) m.subject+=" · "+m.mk.head; }
    catch(e){ console.log("Không tạo được phần tổng hợp thị trường: "+e.message); }
  }
  const html=m=>{ const rows=m.items.map(a=>`<tr><td style="padding:10px;border-bottom:1px solid #ddd;vertical-align:top">
      <div style="font-size:12px;color:${a.tier===1?"#c62828":a.tier===2?"#e65100":"#555"}"><b>${TIER[a.tier]}</b> · ${esc(a.kind)} · phát hiện ${esc(a.at)}</div>
      <div style="font-size:15px;margin:4px 0"><b>${esc(a.code)}</b> · ${esc(a.title)}</div>
      <div><b>Lý do:</b> ${esc(a.reason)}</div><div><b>Độ tin cậy:</b> ${esc(a.conf)}</div>${a.risk?`<div><b>Rủi ro:</b> ${esc(a.risk)}</div>`:""}
      <div><b>Nguồn:</b> ${a.url?`<a href="${esc(a.url)}">${esc(a.source)}</a>`:esc(a.source)} · <a href="${esc(a.site||link(a.code))}">Xem phân tích chi tiết trên VietStride</a></div></td></tr>`).join("");
    return `<div style="font-family:Arial,sans-serif;font-size:14px;color:#222;max-width:720px">${m.morning?"":`<p>${m.digest?"Tổng kết thị trường sau phiên":m.evening?"Tin quan trọng (P1) công bố sau bản tổng kết":"Cảnh báo mới"}, lúc ${esc(stamp)}.</p>`}${m.mk?m.mk.html:m.morning?"<p>Không tạo được phần tổng hợp thị trường.</p>":""}
      ${m.morning||m.digest?`<div style="font-size:${m.morning?15:13}px;font-weight:bold;color:${m.morning?"#222":"#0b5394"};margin:14px 0 4px;${m.morning?"":"text-transform:uppercase"}">${m.morning?"Tín hiệu và tin của mã theo dõi":"Tín hiệu và tin đáng chú ý"} (${m.items.length} mục)</div>`:""}
      <table style="border-collapse:collapse;width:100%">${rows||'<tr><td>Không có mục nào.</td></tr>'}</table>
      <p style="font-size:12px;color:#777">Điểm tín hiệu là độ mạnh theo quy tắc, không phải xác suất. Đây là thông tin tham khảo, không phải khuyến nghị đầu tư. Email do VietStride gửi tự động.</p></div>`; };
  const text=m=>(m.mk?m.mk.text+"\n== Tín hiệu và tin đáng chú ý ("+m.items.length+" mục) ==\n":"")+(m.items.map(a=>`[${TIER[a.tier]}] ${a.code} · ${a.title}\nPhát hiện: ${a.at}\nLý do: ${a.reason}\nĐộ tin cậy: ${a.conf}\n${a.risk?"Rủi ro: "+a.risk+"\n":""}Nguồn: ${a.source}${a.url?" "+a.url:""}\nChi tiết: ${a.site||link(a.code)}\n`).join("\n")||"Không có mục nào.");

  console.log(`${stamp}: sổ sự kiện ${evLive?"đang chạy":"không dùng (dự phòng VNDirect)"}; ${out.length} cảnh báo, ${fresh.length} mới, gửi ngay ${now.length}, dồn vào tổng kết ${later.length}; ${mails.length} email`);
  if(DRY){ for(const m of mails){ console.log("=== "+m.subject+"\n"+text(m)); } return; }
  const evAck=[];
  if(mails.length){
    if(!process.env.SMTP_USER||!process.env.SMTP_PASS) throw new Error("Chưa đặt secret SMTP_USER, SMTP_PASS");
    const tx=require("nodemailer").createTransport({host:"smtp.gmail.com",port:465,secure:true,auth:{user:process.env.SMTP_USER,pass:process.env.SMTP_PASS}});
    for(const m of mails){
      await tx.sendMail({from:'"VietStride" <'+process.env.SMTP_USER+">",to:process.env.ALERT_TO||process.env.SMTP_USER,subject:m.subject,text:text(m),html:html(m)});
      if(m.test){ console.log("Đã gửi thử: "+(m.morning?"bản tin sáng":m.digest?"tổng kết":"cảnh báo")+", "+m.items.length+" mục"); continue; }
      for(const a of m.items) if(a.key){ st.sent[a.key]=today; if(a.ev){ evAck.push(a.ev); for(const id of a.vnd||[]) st.sent["news|"+id+"|"+a.code]=today; } }
      if(m.count) day.n++;  if(m.morning){ day.morning=1; st.queue=st.queue.filter(q=>!m.items.some(a=>a.key===q.key)); } if(m.digest){ day.digest=1; st.queue=[]; }
      if(m.evening){ day.evening=1; st.queue=st.queue.filter(q=>!m.items.some(a=>a.key===q.key)); }
      console.log("Đã gửi: "+(m.morning?"bản tin sáng":m.digest?"tổng kết":m.evening?"bản tin tối":"cảnh báo")+", "+m.items.length+" mục"); // không in tiêu đề: log của repo công khai
    }
  }
  if(TEST){ console.log("Gửi thử: không lưu trạng thái."); return; }
  if(evAck.length){ const r=await fetch(SITE+"/api/events?ack=1",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({items:evAck,sentAt:new Date().toISOString()})}).catch(e=>({ok:false,status:e.message}));
    console.log(r.ok?"Đã báo sổ sự kiện: "+evAck.length+" cảnh báo đã gửi":"Không báo được sổ sự kiện: "+r.status); }
  const r=await fetch(SITE+"/api/alert",{method:"PUT",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({state:st})});
  if(!r.ok) throw new Error("Không lưu được trạng thái cảnh báo: "+r.status);
})().catch(e=>{ console.error(e); process.exit(1); });
