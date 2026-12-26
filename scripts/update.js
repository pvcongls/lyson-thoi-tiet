/* Bộ cập nhật tự động – chạy 30 phút/lần trên GitHub Actions.
   Lấy dữ liệu mô hình + bản tin chính thức + tin tạm dừng tuyến, tính xác suất,
   ghi site/data/latest.json, lưu lịch sử, gửi cảnh báo Telegram khi tình hình thay đổi. */
'use strict';
const fs=require('fs'),path=require('path');
const M=require('../site/model.js');
const P=require('./parse.js');
const LRN=require('./learn.js');
const pdfParse=require('pdf-parse/lib/pdf-parse.js');

const ROOT=path.join(__dirname,'..'),OUT=path.join(ROOT,'site','data'),ST=path.join(ROOT,'state');
const ENV=process.env,now=Date.now();
const UA={'User-Agent':'Mozilla/5.0 (DORI Ly Son weather bot; +https://dori.com.vn)'};
const log=(...a)=>console.log(new Date().toISOString(),...a);
const errors=[];

async function get(url,opt={},kind='json',tries=3){
 for(let k=1;k<=tries;k++){
  try{const r=await fetch(url,{...opt,headers:{...UA,...(opt.headers||{})},signal:AbortSignal.timeout(45000)});
   if(r.status===404)return null;
   if(!r.ok){const e=new Error('HTTP '+r.status);e.status=r.status;throw e}
   return kind==='json'?await r.json():kind==='buf'?Buffer.from(await r.arrayBuffer()):await r.text();
  }catch(e){if(k===tries)throw new Error(url.split('?')[0]+': '+e.message);
   /* 429 = nguồn đang quá tải: chờ lâu hơn rồi thử lại */
   await new Promise(s=>setTimeout(s,e.status===429?20000*k:3000*k))}
 }
}
const safe=async(name,fn)=>{try{return await fn()}catch(e){errors.push(name+': '+e.message);log('LỖI',name,e.message);return null}};
const readJ=(f,d)=>{try{return JSON.parse(fs.readFileSync(f,'utf8'))}catch(e){return d}};
/* Ngưỡng do trang quản trị chỉnh (site/config.json), để tin Telegram, bảng số liệu khớp với trang */
M.setConfig(require('../site/cfg.js').resolve(readJ(path.join(__dirname,'..','site','config.json'),{})));
const addDays=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*864e5).toISOString().slice(0,10);
const vnNow=new Date(now+7*36e5),today=M.vnToday(now),hourVN=vnNow.getUTCHours();

async function official(){
 const O={byDate:{},obs:null},src={};
 const merge=(date,c,why)=>{if(!date)return;const o=O.byDate[date]||(O.byDate[date]={wind:null,gust:null,hs:null,hsLow:null,stop:false,src:[]});
  for(const k of ['wind','gust','hs','hsLow','windA','gustA','hsA'])if(c[k]!=null)o[k]=Math.max(o[k]??0,c[k]);o.src.push(why)};

 // 1) Bản tin thời tiết biển 24h (nchmf)
 src.sea24h=await safe('Bản tin biển 24h',async()=>{
  const html=await get('https://www.nchmf.gov.vn/kttv/vi-VN/1/thoi-tiet-bien-24h-s12h3-15.html',{},'text');
  const r=P.parseSea24h(html);if(!r.ok)throw new Error(r.reason||'không đọc được số liệu');
  if(r.date&&r.date>=addDays(today,-1)){
   merge(r.date,{wind:r.wind,gust:r.gust,hs:r.hs,hsLow:r.hsLow},'Bản tin biển 24h');
   const L=r.later;if(L){if(L.night)merge(addDays(r.date,1),{wind:L.wind,gust:L.gust,hs:L.hs,hsLow:L.hsLow},'Bản tin biển 24h (từ '+L.when+' '+r.date.slice(8)+'/'+r.date.slice(5,7)+')');
    else merge(r.date,{windA:L.wind,gustA:L.gust,hsA:L.hs},'Bản tin biển 24h (từ '+L.when+')')}
  }
  return {...r,url:'https://www.nchmf.gov.vn/kttv/vi-VN/1/thoi-tiet-bien-24h-s12h3-15.html'};
 });

 // 2) Tin dự báo gió mạnh, sóng lớn (nchmf, phát 04h/10h/16h khi có gió mạnh). Đọc bản HTML; dự phòng bằng PDF.
 src.warning=await safe('Tin gió mạnh sóng lớn',async()=>{
  let url='https://www.nchmf.gov.vn/kttv/vi-VN/1/tin-du-bao-gio-manh-song-lon-va-mua-dong-tren-bien-post55675.html';
  const home=await get('https://www.nchmf.gov.vn/kttv/',{},'text').catch(()=>null);
  if(home){const m=home.match(/href="([^"]*tin-du-bao-gio-manh-song-lon[^"]*)"/i);if(m)url=new URL(m[1],'https://www.nchmf.gov.vn/').href}
  const html=await get(url,{},'text');let r=P.parseWarningHtml(html,+today.slice(0,4));r.url=url;
  const pdf=(html.match(/https?:\/\/kttv\.gov\.vn\/+upload\/thoitiet\/[^"'\s]+\.pdf/i)||[])[0];r.pdf=pdf||null;
  if((!r.ok||!r.issued)&&pdf){const buf=await get(pdf,{},'buf',2);if(buf){const w=P.parseWarning((await pdfParse(buf)).text,null);r={...w,url:pdf,byDate:{},fromPdf:true};if(w.ok)r.byDate[today]={wind:w.wind,gust:w.gust,hs:w.hs,hsLow:w.hsLow}}}
  const iss=r.issued?Date.parse(r.issued):now;
  if(now-iss>30*36e5)return {...r,ok:false,note:'Tin gần nhất đã cũ ('+new Date(iss).toISOString()+'), không dùng.'};
  for(const d in r.byDate)merge(d,r.byDate[d],'Tin gió mạnh sóng lớn');
  if(r.obsLySon)O.obs={...r.obsLySon,t:iss};
  if(r.storm&&r.affectsQN)for(const d in r.byDate){O.byDate[d].stop=true;O.byDate[d].why='Bão/áp thấp nhiệt đới ảnh hưởng vùng biển Quảng Ngãi'}
  if(!r.affectsQN)r.note='Tin hiện hành không có gió mạnh, sóng lớn ở vùng biển Quảng Ngãi.';
  return r;
 });

 // 3) Tin báo chí về tạm dừng / hoạt động trở lại tuyến Sa Kỳ – Lý Sơn
 src.news=await safe('Tin tạm dừng tuyến',async()=>{
  const q=['"Sa Kỳ" "Lý Sơn" tạm dừng','"Sa Kỳ" "Lý Sơn" hoạt động trở lại','"Lý Sơn" tàu xuất bến','"vùng biển" "Lý Sơn" gió cấp','"Khí tượng Thủy văn Quảng Ngãi" biển'];
  let xml='';for(const s of q)xml+=(await get('https://news.google.com/rss/search?q='+encodeURIComponent(s+' when:2d')+'&hl=vi&gl=VN&ceid=VN:vi',{},'text').catch(()=>''))||'';
  const r=P.parseNews(xml,now);
  if(r.local){const d=r.local;merge(today,d,'Đài KTTV Quảng Ngãi (qua báo chí): '+d.title.slice(0,90))}
  if(r.stop){const o=O.byDate[today]||(O.byDate[today]={wind:null,gust:null,hs:null,src:[]});o.stop=true;o.why='Báo chí đưa tin tạm dừng tuyến: '+r.lastStop.title;o.src.push('Báo chí')}
  return r;
 });
 // 4) Dự báo hằng ngày của Đài KTTV tỉnh Quảng Ngãi (qua baoquangngai.vn), có riêng đặc khu Lý Sơn
 src.qn=await safe('Đài KTTV Quảng Ngãi',async()=>{
  const B='https://baoquangngai.vn';
  const j=await get(B+'/api/post/list?page=1&limit=40&category_id=9');
  const L=((j&&j.data)||[]).filter(x=>/^Thời tiết ngày\s*\d{1,2}\/\d{1,2}/i.test((x.name||'').normalize('NFC'))).slice(0,2);
  if(!L.length)throw new Error('chưa thấy bài dự báo');
  const out=[];
  for(const x of L){const html=await get(B+'/'+x.namerewrite+'-'+x.id+'.html',{},'text');if(!html)continue;
   let y=+today.slice(0,4);const mo=+((x.name.match(/\/(\d{1,2})/)||[])[1]||0);if(mo===1&&today.slice(5,7)==='12')y++;if(mo===12&&today.slice(5,7)==='01')y--;
   const r=P.parseQNDaily(html,x.name.normalize('NFC'),y);r.url=B+'/'+x.namerewrite+'-'+x.id+'.html';r.title=x.name;r.published=x.published_at;out.push(r);
   if(r.ok&&r.date>=today)merge(r.date,{wind:r.wind,gust:r.gust},'Đài KTTV Quảng Ngãi')}
  const ok=out.filter(r=>r.ok).sort((a,b)=>a.date<b.date?1:-1);
  if(!ok.length)throw new Error('không đọc được đoạn Lý Sơn');
  return {ok:true,items:ok};
 });
 return {O,src};
}

/* Lưu số liệu để thống kê lâu dài: luôn ghi tệp CSV trong state/so-lieu/ (mở được bằng Excel, Google Trang tính);
   nếu có bí mật SHEET_HOOK (địa chỉ Apps Script) thì ghi thẳng vào Google Trang tính */
async function sheetLog(D,DT,off,trips,H){
 const t=new Date(now+7*36e5),stamp=t.toISOString().slice(0,16).replace('T',' '),mi=t.getUTCMinutes();
 const r1=x=>x==null||isNaN(x)?'':Math.round(x*10)/10,pc=x=>x==null?'':Math.round(x*100);
 const tables=[];const dl=D.L.daily;const O=off.O||{byDate:{}};
 if(mi<30){const all=hourVN===5||hourVN===17;const rows=DT.slice(0,all?DT.length:3).map(d=>{
   const s=d.vs.find(x=>x.v.id==='vrsb'),h=d.vs.find(x=>x.v.id==='hc3'),b=d.vs.find(x=>x.v.id==='vrsi'),st=M.dayStatus(s),o=O.byDate[d.date]||{};
   return [stamp,d.date,d.k,pc(s.p),pc(s.sl[0].p),pc(s.sl[1].p),st.s,(s.why||[]).join('; '),pc(h.sl[0].p),pc(h.sl[1].p),pc(b.p),
    M.bft(d.wind)??'',M.bft(d.windHi)??'',r1(d.wind),r1(dl.wind_gusts_10m_max?dl.wind_gusts_10m_max[d.di]:null),d.hs?r1(d.hs[1]):'',
    r1(dl.precipitation_sum[d.di]),dl.precipitation_probability_max[d.di]??'',r1(dl.temperature_2m_min[d.di]),r1(dl.temperature_2m_max[d.di]),
    o.wind??'',o.gust??'',o.hs??'',(o.src||[]).join('; ')]});
  tables.push({sheet:'Dự báo',mode:'append',header:['Lần cập nhật','Ngày','Còn mấy ngày','Tàu khách (%)','Chuyến sáng (%)','Chuyến chiều (%)','Trạng thái','Lý do','Tàu hàng vào bờ, sáng (%)','Tàu hàng ra đảo (%)','Cano Đảo Bé (%)','Gió (cấp)','Gió mạnh nhất (cấp)','Gió (m/s)','Giật lớn nhất (m/s)','Sóng cao nhất (m)','Mưa (mm)','Khả năng mưa (%)','Nhiệt độ thấp (°C)','Nhiệt độ cao (°C)','Bản tin: gió (cấp)','Bản tin: giật (cấp)','Bản tin: sóng (m)','Nguồn bản tin'],rows})}
 const PW=c=>c==null?'':c===0?'Nghỉ cả ngày':(c&4)&&(c&1)?'Chạy sáng và chiều':(c&4)?'Chỉ chạy sáng':(c&1)?'Chỉ chạy chiều':'Chỉ chạy trưa',PWD=PW;
 const src=off.src||{},B=[];
 const a=src.sea24h;if(a&&a.ok&&a.date)B.push([a.date+'|Bản tin biển 24h',a.date,'Bản tin biển 24h (Trung tâm Dự báo)',a.wind??'',a.gust??'',a.hsLow??'',a.hs??'',(a.text||'').slice(0,500),'',stamp,a.url||'']);
 const w=src.warning;if(w&&w.ok)for(const [d,c] of Object.entries(w.byDate||{}))B.push([d+'|Tin gió mạnh sóng lớn',d,'Tin gió mạnh, sóng lớn (Trung tâm Dự báo)',c.wind??'',c.gust??'',c.hsLow??'',c.hs??'',(w.text||'').slice(0,500),w.issued?new Date(Date.parse(w.issued)+7*36e5).toISOString().slice(0,16).replace('T',' '):'',stamp,w.url||'']);
 const q=src.qn;if(q&&q.ok)for(const r of q.items)B.push([r.date+'|Đài KTTV Quảng Ngãi',r.date,'Đài KTTV Quảng Ngãi (Lý Sơn)',r.wind??'',r.gust??'','','',r.text||'',r.published||'',stamp,r.url||'']);
 if(O.obs)B.push([today+'|Trạm Lý Sơn đo được',today,'Gió đo được tại Lý Sơn',O.obs.wind??'',O.obs.gust??'','','','','',stamp,'']);
 if(B.length)tables.push({sheet:'Bản tin',mode:'upsert',header:['Khóa','Ngày','Nguồn','Gió (cấp)','Giật (cấp)','Sóng thấp (m)','Sóng cao (m)','Nội dung','Phát lúc','Cập nhật lúc','Liên kết'],rows:B});
 /* Sổ từng chuyến tàu (state/trip-log.json): ghế trống lúc đầu thấy, sát giờ chạy, lần cuối; chuyến bị đổi/bỏ; tạm ngưng bán vì thời tiết */
 const DIR={sk:'Sa Kỳ đi Lý Sơn',ls:'Lý Sơn về Sa Kỳ',db:'Lý Sơn ra Đảo Bé'},STW={gone:'Đã xuất cảng',cancel:'Hủy',open:'Còn vé',hold:'Chưa mở bán (cảnh báo thời tiết)'};
 const TLF=path.join(ST,'trip-log.json'),TL=readJ(TLF,{});
 if(trips){for(const [d,o] of Object.entries(trips)){const seen=new Set();
   for(const k of Object.keys(DIR))for(const x of (o&&o[k])||[]){const key=d+'|'+k+'|'+x.t+'|'+(x.ship||'');seen.add(key);
    const dep=Date.parse(d+'T'+x.t+':00+07:00'),r=TL[key]||(TL[key]={date:d,dir:k,t:x.t,ship:x.ship||'',firstSeen:stamp,seatFirst:x.seat??null});
    r.lastSeen=stamp;r.seatLast=x.seat??null;r.status=x.st;r.removed=null;if(x.seat!=null)r.seatMax=Math.max(r.seatMax??0,x.seat);
    if(x.st==='hold')r.held=true;if(x.st==='gone'&&!r.goneSeen)r.goneSeen=stamp;
    if(now<=dep&&x.seat!=null&&x.st!=='hold'){r.seatBeforeDep=x.seat;r.beforeDepAt=stamp;r.minBeforeDep=Math.round((dep-now)/6e4)}}
   for(const [key,r] of Object.entries(TL))if(r.date===d&&!seen.has(key)&&!r.removed)r.removed=stamp}
  for(const key of Object.keys(TL))if(TL[key].date<addDays(today,-400))delete TL[key];
  fs.writeFileSync(TLF,JSON.stringify(TL))}
 const T=Object.entries(TL).filter(([,r])=>r.date>=addDays(today,-3)).map(([key,r])=>{const dep=Date.parse(r.date+'T'+r.t+':00+07:00');
  const real=r.goneSeen?'Đã xuất cảng':r.removed?'Cảng đã bỏ/đổi chuyến này':now>dep+90*6e4?(r.held?'Không chạy (chưa mở bán vì thời tiết)':'Không thấy xuất cảng'):'';
  return [key,r.date,DIR[r.dir],r.t,r.ship,STW[r.status]||r.status||'',r.seatFirst??'',r.seatBeforeDep??'',r.minBeforeDep!=null?r.minBeforeDep:'',r.seatLast??'',r.seatMax??'',
   r.seatMax!=null&&r.seatBeforeDep!=null?r.seatMax-r.seatBeforeDep:'',r.held?'Có':'',r.firstSeen,r.lastSeen,r.removed||'',r.goneSeen||'',real]});
 if(T.length)tables.push({sheet:'Chuyến tàu',mode:'upsert',header:['Khóa','Ngày','Chiều đi','Giờ chạy','Tàu','Trạng thái trên trang cảng','Ghế trống lúc đầu thấy','Ghế trống sát giờ chạy','Đo trước giờ chạy (phút)','Ghế trống lần cuối thấy','Ghế trống nhiều nhất từng thấy','Vé đã bán (ước, đến sát giờ)','Từng tạm ngưng bán vì thời tiết','Lần đầu thấy','Lần cuối thấy','Bị bỏ/đổi lúc','Thấy xuất cảng lúc','Thực tế'],rows:T});
 /* Thời tiết từng ngày: ghi đè cả ngày, bản cuối ngày là bản sát thực tế nhất */
 {const d0=DT[0];if(d0){const s=d0.vs.find(x=>x.v.id==='vrsb'),o=O.byDate[d0.date]||{},q=src.qn&&src.qn.ok?src.qn.items.find(r=>r.date===d0.date):null;const pc0=H[d0.date]&&H[d0.date].port;
  tables.push({sheet:'Thời tiết theo ngày',mode:'upsert',header:['Ngày','Gió (cấp)','Gió mạnh nhất (cấp)','Giật lớn nhất (m/s)','Sóng cao nhất (m)','Mưa (mm)','Nhiệt độ thấp (°C)','Nhiệt độ cao (°C)','Bản tin: gió (cấp)','Bản tin: sóng (m)','Đài KTTV Quảng Ngãi: gió ban ngày (cấp)','Gió thực đo ở Lý Sơn (cấp)','Khả năng có tàu (%) lần cuối','Thực tế ở cảng','Cập nhật lúc'],
   rows:[[d0.date,M.bft(d0.wind)??'',M.bft(d0.windHi)??'',r1(dl.wind_gusts_10m_max?dl.wind_gusts_10m_max[d0.di]:null),d0.hs?r1(d0.hs[1]):'',r1(dl.precipitation_sum[d0.di]),r1(dl.temperature_2m_min[d0.di]),r1(dl.temperature_2m_max[d0.di]),o.wind??'',o.hs??'',q?q.wind:'',O.obs?O.obs.wind:'',pc(s&&s.p),PWD(pc0),stamp]]})}}

 const K=Object.keys(H).filter(d=>d>=addDays(today,-21)&&d<=today).sort().map(d=>{const h=H[d]||{};return [d,pc(h.dm1_evening?.vrsb),pc(h.d0_morning?.vrsb),PW(h.port),h.actual?.tau||'',h.official?.wind??'',stamp]});
 if(K.length)tables.push({sheet:'Kiểm chứng',mode:'upsert',header:['Ngày','Dự báo lúc 17h hôm trước (%)','Dự báo lúc 5h cùng ngày (%)','Thực tế ở cảng','Bà con ghi lại','Bản tin: gió (cấp)','Cập nhật lúc'],rows:K});
 if(!tables.length)return;
 const dir=path.join(ST,'so-lieu');fs.mkdirSync(dir,{recursive:true});
 const cv=v=>{v=v==null?'':String(v);return /[",\n;]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
 const line=r=>r.map(cv).join(',');
 for(const tb of tables){
  if(tb.mode==='append'){const f=path.join(dir,tb.sheet.replace(/\s+/g,'-')+'-'+today.slice(0,7)+'.csv');
   if(!fs.existsSync(f))fs.writeFileSync(f,'\ufeff'+line(tb.header)+'\n');fs.appendFileSync(f,tb.rows.map(line).join('\n')+'\n')}
  else{const f=path.join(dir,tb.sheet.replace(/\s+/g,'-')+'.csv');const m=new Map();
   if(fs.existsSync(f))for(const [i,l] of fs.readFileSync(f,'utf8').replace(/^\ufeff/,'').split('\n').entries())if(i>0&&l)m.set(csvRows(l)[0][0],l);
   for(const r of tb.rows)m.set(String(r[0]),line(r));
   fs.writeFileSync(f,'\ufeff'+line(tb.header)+'\n'+[...m.entries()].sort((a,b)=>a[0]<b[0]?-1:1).map(x=>x[1]).join('\n')+'\n')}}
 if(!ENV.SHEET_HOOK)return;
 const r=await fetch(ENV.SHEET_HOOK,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({tables}),redirect:'follow',signal:AbortSignal.timeout(60000)});
 if(!r.ok)throw new Error('HTTP '+r.status);const tx=await r.text();if(!/"ok":true/.test(tx))throw new Error(tx.slice(0,120));
 log('Đã ghi Trang tính:',tables.map(x=>x.sheet+' '+x.rows.length).join(', '));
}

/* Sổ thực tế: người dùng gửi qua biểu mẫu Google, dữ liệu nằm trong Google Trang tính */
const SHEET_CSV=ENV.SHEET_CSV||'';
function csvRows(t){const rows=[];let r=[],c='',q=false;for(let i=0;i<t.length;i++){const ch=t[i];if(q){if(ch==='"'){if(t[i+1]==='"'){c+='"';i++}else q=false}else c+=ch}else if(ch==='"')q=true;else if(ch===','){r.push(c);c=''}else if(ch==='\n'){r.push(c);rows.push(r);r=[];c=''}else if(ch!=='\r')c+=ch}if(c||r.length){r.push(c);rows.push(r)}return rows}
async function reports(){
 if(!SHEET_CSV)return null;
 const t=await get(SHEET_CSV,{},'text');if(!t||/<html/i.test(t.slice(0,200)))throw new Error('Trang tính chưa mở quyền xem bằng đường liên kết');
 const rows=csvRows(t).slice(1).map(r=>{try{const j=JSON.parse(r[1]);return {...j,at:r[0]}}catch(e){return null}}).filter(x=>x&&x.d&&x.type!=='gopy');
 const byDate={};for(const x of rows){const o=byDate[x.d]||(byDate[x.d]={n:0,tau:{},gio:{},song:{},mua:{}});o.n++;for(const k of ['tau','gio','song','mua'])if(x[k])o[k][x[k]]=(o[k][x[k]]||0)+1}
 for(const d in byDate){const o=byDate[d];for(const k of ['tau','gio','song','mua']){const e=Object.entries(o[k]).sort((a,b)=>b[1]-a[1]);o[k]=e.length?e[0][0]:null}}
 return {byDate,recent:rows.slice(-60).reverse().map(x=>({d:x.d,tau:x.tau,gio:x.gio,song:x.song,mua:x.mua,noi:x.noi||null,note:(x.note||'').slice(0,200),at:x.at}))};
}

const setOut=(k,v)=>{if(ENV.GITHUB_OUTPUT)fs.appendFileSync(ENV.GITHUB_OUTPUT,k+'='+v+'\n')};
async function main(){
 fs.mkdirSync(OUT,{recursive:true});fs.mkdirSync(ST,{recursive:true});
 const U=M.urls({omKey:ENV.OM_KEY||''});
 const dTr=[addDays(today,-1),today,addDays(today,1),addDays(today,2)];
 const [f,m,e,dm,sea,trips,w,off,rep]=await Promise.all([
  safe('Dự báo điểm',()=>get(U.forecast,{},'json',4)),safe('Sóng biển',()=>get(U.marine)),safe('Tổ hợp gió',()=>get(U.ensemble)),safe('Các mô hình gió',()=>get(U.models,{},'json',4)),
  safe('Thủy triều, nhiệt độ nước',()=>get(U.sea)),safe('Lịch tàu cảng',()=>LRN.portTrips(dTr)),
  ENV.WINDY_KEY?safe('Windy API',()=>M.windyFetch(ENV.WINDY_KEY,(u,o)=>fetch(u,{...o,signal:AbortSignal.timeout(45000)}))):null,
  official(),safe('Sổ thực tế',reports)]);
 if(!f){
  /* Nguồn tạm hỏng: giữ nguyên trang đang chạy, không đăng bản mới, không báo lỗi */
  log('Tạm bỏ qua lần này, giữ trang cũ:',errors.join('; '));setOut('ok','false');return}

 // Lịch tàu thật và lịch sử xuất cảng
 const TS=readJ(path.join(ST,'trips.json'),{start:'2025-12-02',code:'',days:{}});
 if(trips){off.O.trips={};for(const d in trips){off.O.trips[d]=trips[d];
   if(d<today||(d===today&&hourVN>=17)){LRN.setCode(TS,d,LRN.dayCode(trips[d].sk));TS.days[d]=trips[d]}}
  for(const d of Object.keys(TS.days))if(d<addDays(today,-60))delete TS.days[d];
  fs.writeFileSync(path.join(ST,'trips.json'),JSON.stringify(TS))}
 // Tự học lại hệ số mỗi tuần (Chủ nhật, 3h sáng) hoặc khi chưa có
 let coef=readJ(path.join(ST,'coef.json'),null);
 if(!coef||(vnNow.getUTCDay()===0&&hourVN===3&&Date.parse(coef.at||0)<now-5*864e5)||ENV.FORCE_LEARN){
  const c=await safe('Tự học nguyên lý',()=>LRN.relearn(TS,u=>get(u,{},'json',2)));
  if(c){coef=c;fs.writeFileSync(path.join(ST,'coef.json'),JSON.stringify(c,null,1));log('Đã học lại:',JSON.stringify(c))}}
 if(coef)off.O.coef=coef;
 const D=M.build(f,m,e,w,dm,sea),DT=M.dayTable(D,M.DEF_V,off.O,now);
 const summary=DT.map(d=>({date:d.date,wind:d.wind,v:Object.fromEntries(d.vs.map(r=>[r.v.id,{p:r.p,why:r.why,slots:r.sl.map(s=>({n:s.n,p:s.p}))}]))}));
 const C=LRN.codes(TS);const port=Object.fromEntries(Object.keys(C).sort().slice(-30).map(d=>[d,C[d]]));
 const latest={generatedAt:new Date(now).toISOString(),raw:{f,m,e,w,dm,sea},official:off,summary,errors,
  trips:trips?{at:new Date(now).toISOString(),byDate:trips}:null,port,coef:coef||null,
  telegram:ENV.TELEGRAM_URL||null};
 fs.writeFileSync(path.join(OUT,'latest.json'),JSON.stringify(latest));

 // Lịch sử để kiểm chứng và hiệu chỉnh: lưu dự báo cho từng ngày ở các mốc 5h sáng cùng ngày và 17h hôm trước
 const H=readJ(path.join(ST,'history.json'),{});
 const tag=hourVN>=4&&hourVN<7?'d0_morning':hourVN>=16&&hourVN<19?'dm1_evening':null;
 if(tag)summary.slice(0,2).forEach((s,k)=>{if((tag==='d0_morning'&&k===0)||(tag==='dm1_evening'&&k===1)){const h=H[s.date]||(H[s.date]={});h[tag]=Object.fromEntries(Object.entries(s.v).map(([id,x])=>[id,x.p]));h[tag+'_sl']=s.v.vrsb.slots.map(x=>x.p)}});
 const tdy=H[today]||(H[today]={});tdy.official=off.O.byDate[today]||null;if(off.O.byDate[today]?.stop)tdy.newsStop=true;
 if(rep&&rep.byDate)for(const d in rep.byDate){const h=H[d]||(H[d]={});h.actual=rep.byDate[d]}
 for(const d in port){if(d<addDays(today,-21))continue;const h=H[d]||(H[d]={});h.port=port[d]}
 if(rep)fs.writeFileSync(path.join(OUT,'reports.json'),JSON.stringify(rep.recent));
 for(const d of Object.keys(H))if(d<addDays(today,-400))delete H[d];
 fs.writeFileSync(path.join(ST,'history.json'),JSON.stringify(H,null,1));
 fs.writeFileSync(path.join(OUT,'history.json'),JSON.stringify(H));

 latest.narrative=M.narrative(D,DT,off.O,off.src);fs.writeFileSync(path.join(OUT,'latest.json'),JSON.stringify(latest));
 await safe('Ghi Trang tính',()=>sheetLog(D,DT,off,trips,H));
 await notify(summary,off,latest.narrative);
 setOut('ok','true');
 log('Xong.',summary.slice(0,2).map(s=>s.date+' VR-SB '+Math.round((s.v.vrsb.p??0)*100)+'%').join(' | '),errors.length?'Lỗi: '+errors.join('; '):'');
}

async function notify(summary,off,narr=[]){
 const tok=ENV.TELEGRAM_TOKEN,chat=ENV.TELEGRAM_CHAT_ID;
 const S=readJ(path.join(ST,'state.json'),{});
 const dst=s=>M.dayStatus({p:s.v.vrsb.p,sl:s.v.vrsb.slots}).k;
  const cur={d0:summary[0]&&summary[0].date+':'+dst(summary[0]),d1:summary[1]&&summary[1].date+':'+dst(summary[1]),news:!!off.src.news?.stop};
  const msgs=[];
 const wd=x=>x&&x.split(':')[1];const stt=s=>M.dayStatus({p:s.v.vrsb.p,sl:s.v.vrsb.slots}).t;
 if(S.d0&&S.d0.split(':')[0]===cur.d0.split(':')[0]&&wd(S.d0)!==wd(cur.d0))msgs.push('Hôm nay chuyển sang: '+stt(summary[0]));
 if(S.d1&&S.d1.split(':')[0]===cur.d1.split(':')[0]&&wd(S.d1)!==wd(cur.d1))msgs.push('Ngày mai chuyển sang: '+stt(summary[1]));
 if(S.news!==undefined&&S.news!==cur.news)msgs.push(cur.news?'Có tin tạm dừng tuyến: '+off.src.news.lastStop.title:'Có tin tuyến hoạt động trở lại');
 const brief=(hourVN===5||hourVN===17)&&S.brief!==today+hourVN;
 if(brief){msgs.push('Thời tiết biển Lý Sơn – bản tin '+(hourVN===5?'sáng':'chiều'));S.brief=today+hourVN}
 Object.assign(S,cur);fs.writeFileSync(path.join(ST,'state.json'),JSON.stringify(S,null,1));
 if(!msgs.length||!tok||!chat)return;
 const o=off.src;const offl=[o.sea24h&&o.sea24h.ok?`Bản tin biển QTrị–QNgãi: gió cấp ${o.sea24h.wind??'–'}${o.sea24h.gust?', giật '+o.sea24h.gust:''}, sóng ${o.sea24h.hs??'–'} m`:null,
  o.warning&&o.warning.ok?(o.warning.affectsQN?'Tin gió mạnh sóng lớn: '+Object.entries(o.warning.byDate||{}).map(([d,c])=>`${d.slice(8)}/${d.slice(5,7)} cấp ${c.wind??'–'}, giật ${c.gust??'–'}, sóng ${c.hs??'–'} m`).join('; '):'Tin gió mạnh sóng lớn: không có vùng biển Quảng Ngãi'):null].filter(Boolean);
 const text=[msgs.join('\n'),'',...narr,'',...offl,'',ENV.SITE_URL||''].join('\n').trim();
 await safe('Telegram',()=>get(`https://api.telegram.org/bot${tok}/sendMessage`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:chat,text,disable_web_page_preview:true})}));
}

main().catch(e=>{console.error(e);process.exit(1)});
