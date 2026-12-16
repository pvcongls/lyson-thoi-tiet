/* Mô hình tính xác suất xuất tàu – dùng chung cho trang web và bộ cập nhật tự động */
(function(){
const LYSON={lat:15.38,lon:109.12}, SAKY={lat:15.205,lon:108.935};
const MPTS=[{n:'Giữa tuyến',lat:15.30,lon:109.03},{n:'Đông Lý Sơn',lat:15.40,lon:109.25},{n:'Vùng biển QTrị–QNgãi',lat:16.10,lon:108.75}];
const BF=[0.3,1.6,3.4,5.5,8.0,10.8,13.9,17.2,20.8,24.5,28.5,32.7];
const bft=v=>{let i=0;while(i<BF.length&&v>=BF[i])i++;return i};
const lvMs=l=>l<=0?0:BF[Math.min(l,12)-1];
const DEF_V=[
 {id:'vrsb',n:'Tàu khách cao tốc (VR-SB)',wind:6,gust:9,hs:3.0,src:'Gió cấp 6 = quy định: Sở Xây dựng Quảng Ngãi cấm tàu khách Sa Kỳ – Lý Sơn và Đảo Lớn – Đảo Bé khi có gió cấp 6 trở lên theo bản tin Đài KTTV Quảng Ngãi; Cảng vụ Hàng hải không cho rời cảng khi gió trên cấp 5. Thực tế dưới cấp 6 tàu gần như luôn được xuất bến; chỉ dừng khi sóng quá cao hoặc bão gần Lý Sơn. Sóng 3,0 m trên tuyến và giật cấp 9 là ngưỡng "trường hợp đặc biệt" tạm đặt, chỉnh theo bảng kiểm chứng.'},
 {id:'hc3',n:'Tàu hàng / tàu biển hạn chế III',wind:6,gust:9,hs:3.5,src:'Gió cấp 6 = quy định của Cảng vụ Hàng hải Quảng Ngãi cho mọi tàu tuyến Sa Kỳ – Lý Sơn. Sóng 3,5 m và giật cấp 9 là ngưỡng trường hợp đặc biệt tạm đặt.'},
 {id:'vrsi',n:'Tàu Đảo Lớn – Đảo Bé',wind:6,gust:8,hs:2.0,src:'Gió cấp 6 = quy định của Sở Xây dựng Quảng Ngãi (áp dụng chung cho tuyến Đảo Lớn – Đảo Bé). Tàu nhỏ hơn nên ngưỡng sóng 2,0 m và giật cấp 8 tạm đặt thấp hơn, cần đối chiếu thực tế.'}];
const OFF_BIGWAVE=3.5, OFF_BIGWAVE_CAP=.3;
const P_MAX=.97; /* luôn chừa 3% cho sự cố, lịch tàu, quyết định tại cảng */
const SLOTS=[{n:'Sáng',a:6,b:10},{n:'Chiều',a:12,b:16}];
const TZ='Asia/Ho_Chi_Minh', DAYS=7;
const tms=t=>new Date(t+':00+07:00').getTime();
const vnToday=(now=Date.now())=>new Date(now+7*36e5).toISOString().slice(0,10);
const phi=z=>{const t=1/(1+.2316419*Math.abs(z)),d=.3989423*Math.exp(-z*z/2),p=d*t*(.3193815+t*(-.3565638+t*(1.781478+t*(-1.821256+t*1.330274))));return z>0?1-p:p};
const qtl=(a,q)=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y),i=(s.length-1)*q,l=Math.floor(i);return s[l]+(s[Math.min(l+1,s.length-1)]-s[l])*(i-l)};

function urls(o={}){
 const host=k=>o.omKey?'https://customer-'+k+'.open-meteo.com':'https://'+k+'.open-meteo.com';
 const base='&timezone='+encodeURIComponent(TZ)+'&forecast_days='+DAYS+'&wind_speed_unit=ms'+(o.omKey?'&apikey='+encodeURIComponent(o.omKey):'');
 return {
  forecast:host('api')+'/v1/forecast?latitude='+LYSON.lat+','+SAKY.lat+'&longitude='+LYSON.lon+','+SAKY.lon+'&hourly=temperature_2m,relative_humidity_2m,precipitation_probability,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_gusts_10m,wind_direction_10m,visibility,et0_fao_evapotranspiration,shortwave_radiation&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,et0_fao_evapotranspiration,shortwave_radiation_sum'+base,
  marine:host('marine-api')+'/v1/marine?latitude='+MPTS.map(p=>p.lat).join(',')+'&longitude='+MPTS.map(p=>p.lon).join(',')+'&hourly=wave_height,wave_direction,wave_period,swell_wave_height&models=ecmwf_wam025,ncep_gfswave025,meteofrance_wave'+base,
  ensemble:host('ensemble-api')+'/v1/ensemble?latitude=15.30,15.55&longitude=109.03,109.35&hourly=wind_speed_10m,wind_gusts_10m&models=ecmwf_ifs025,gfs025'+base};
}

/* Windy Point Forecast API: trả về {wave,wind,gust} theo khóa giờ 'YYYY-MM-DDTHH:00' (giờ VN) */
async function windyFetch(key,fetchFn){
 const post=(model,params)=>fetchFn('https://api.windy.com/api/point-forecast/v2',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({lat:15.30,lon:109.03,model,parameters:params,levels:['surface'],key})}).then(r=>{if(!r.ok)throw new Error('Windy '+r.status);return r.json()});
 const [wv,wd]=await Promise.all([post('gfsWave',['waves']),post('gfs',['wind','windGust'])]);
 const k=ts=>new Date(ts+7*36e5).toISOString().slice(0,13)+':00';
 const out={wave:{},wind:{},gust:{}};
 (wv.ts||[]).forEach((t,i)=>{const v=wv['waves_height-surface']?.[i];if(v!=null)out.wave[k(t)]=v});
 (wd.ts||[]).forEach((t,i)=>{const u=wd['wind_u-surface']?.[i],v=wd['wind_v-surface']?.[i],g=wd['gust-surface']?.[i];if(u!=null)out.wind[k(t)]=Math.hypot(u,v);if(g!=null)out.gust[k(t)]=g});
 return out;
}

function build(f,m,e,w){
 const F=Array.isArray(f)?f:[f], L=F[0];
 const T=L.hourly.time, N=T.length, idx={};T.forEach((t,i)=>idx[t]=i);
 const waves={};
 if(m){const M=Array.isArray(m)?m:[m];
  M.forEach((loc,pi)=>{for(const k in loc.hourly){if(!k.startsWith('wave_height'))continue;const mod=k.slice(11).replace(/^_/,'')||'best';const arr=loc.hourly[k];if(!arr||arr.every(v=>v==null))continue;
   loc.hourly.time.forEach((t,j)=>{const i=idx[t];if(i==null||arr[j]==null)return;
    if(pi<2){waves[mod]=waves[mod]||Array(N).fill(null);waves[mod][i]=Math.max(waves[mod][i]??0,arr[j])}
    else{const z='zone_'+mod;waves[z]=waves[z]||Array(N).fill(null);waves[z][i]=arr[j]}})}})}
 if(w&&w.wave)for(const t in w.wave){const i=idx[t];if(i==null)continue;waves.windy_gfsWave=waves.windy_gfsWave||Array(N).fill(null);waves.windy_gfsWave[i]=w.wave[t]}
 const ens={spd:Array.from({length:N},()=>[]),gst:Array.from({length:N},()=>[])};
 /* Tổ hợp gió tại 2 điểm (tuyến tàu + vùng biển ngoài Lý Sơn): lấy giá trị lớn hơn theo từng thành viên,
    vì bản tin chính thức nói về cả vùng biển Quảng Ngãi chứ không riêng tuyến tàu */
 const E=e?(Array.isArray(e)?e:[e]).filter(x=>x&&x.hourly):[];
 if(E.length){const keys=Object.keys(E[0].hourly).filter(k=>k!=='time');
  for(const k of keys){const tg=k.startsWith('wind_speed_10m')?'spd':k.startsWith('wind_gusts_10m')?'gst':null;if(!tg)continue;
   E[0].hourly.time.forEach((t,j)=>{const i=idx[t];if(i==null)return;let v=null;for(const x of E){const a=x.hourly[k];if(a&&a[j]!=null)v=v==null?a[j]:Math.max(v,a[j])}if(v!=null)ens[tg][i].push(v)})}}
 return {T,N,L,S:F[1]||null,waves,ens};
}

/* O = dữ liệu chính thức tự động: {byDate:{'YYYY-MM-DD':{wind,gust,hs,stop,why}}, obs:{wind,gust,t}} */
function hourProb(D,i,v,O,now=Date.now()){
 const ti=tms(D.T[i]),lead=Math.max(0,(ti-now)/36e5);
 const tw=lvMs(v.wind),tg=lvMs(v.gust);
 let pw;const sp=D.ens.spd[i],gs=D.ens.gst[i];
 if(sp.length>=10){const ps=sp.filter(x=>x<tw).length/sp.length;
  const pg=gs.length>=10?gs.filter(x=>x<tg).length/gs.length:sp.filter(x=>x*1.4<tg).length/sp.length;pw=Math.min(ps,pg)}
 else{const s=D.L.hourly.wind_speed_10m[i],g=D.L.hourly.wind_gusts_10m[i];if(s==null)pw=null;else{const sd=1.5+.02*lead;pw=Math.min(phi((tw-s)/sd),phi((tg-(g??s*1.4))/(sd*1.3)))}}
 const vals=Object.keys(D.waves).filter(k=>!k.startsWith('zone_')).map(k=>D.waves[k][i]).filter(x=>x!=null);
 let ph=null;if(vals.length)ph=vals.reduce((a,x)=>a+phi((v.hs-x)/Math.max(.15,x*(.12+.0025*lead))),0)/vals.length;
 let p=pw==null?ph:ph==null?pw:Math.min(pw,ph);if(p!=null)p=Math.min(p,P_MAX);const why=[];
 const o=O&&O.byDate&&O.byDate[D.T[i].slice(0,10)];
 if(o&&p!=null){
  if(o.stop){p=0;why.push(o.why||'có lệnh cấm / tin tạm dừng tuyến')}
  else{/* Quy định ở Quảng Ngãi dựa trên GIÓ trong bản tin chính thức: cấm khi gió từ cấp 6
      (Cảng vụ: không rời cảng khi gió trên cấp 5). Sóng trong bản tin là của cả vùng (gồm ngoài khơi)
      nên chỉ hiển thị; sóng trên tuyến lấy từ mô hình sóng tại tuyến. */
   if(o.wind!=null&&o.wind>=v.wind){p=Math.min(p,.05);why.push('bản tin chính thức có gió cấp '+o.wind+' (quy định cấm từ cấp '+v.wind+')')}
   else if(o.hsLow!=null&&o.hsLow>=OFF_BIGWAVE){p=Math.min(p,OFF_BIGWAVE_CAP);why.push('gió dưới cấp '+v.wind+' nhưng bản tin có sóng '+o.hsLow+'–'+o.hs+' m (trường hợp đặc biệt)')}}}
 const ob=O&&O.obs;
 if(ob&&p!=null&&ti>=ob.t-36e5&&ti<=ob.t+6*36e5&&((ob.wind!=null&&ob.wind>=v.wind)||(ob.gust!=null&&ob.gust>=v.gust))){p=Math.min(p,.05);why.push('trạm Lý Sơn đo được gió vượt ngưỡng')}
 return {p,pw,ph,why};
}

function dayTable(D,V,O,now=Date.now()){
 const td=vnToday(now);
 const dates=[...new Set(D.T.map(t=>t.slice(0,10)))].filter(d=>d>=td).slice(0,DAYS);
 return dates.map(date=>{
  const vs=V.map(v=>{const sl=SLOTS.map(s=>{let mn=null;const why=new Set();D.T.forEach((t,i)=>{if(t.slice(0,10)!==date)return;const h=+t.slice(11,13);if(h<s.a||h>s.b)return;const r=hourProb(D,i,v,O,now);if(r.p!=null)mn=mn==null?r.p:Math.min(mn,r.p);r.why.forEach(x=>why.add(x))});return {n:s.n,p:mn,why:[...why]}});
   const ps=sl.map(x=>x.p).filter(x=>x!=null);return {v,sl,p:ps.length?Math.max(...ps):null}});
  const hi=D.T.map((t,i)=>t.slice(0,10)===date?i:-1).filter(i=>i>=0);
  return {date,vs,hi,di:D.L.daily.time.indexOf(date)};
 });
}

/* Nhận định bằng lời: căn cứ quy định + bản tin chính thức + mô hình */
function narrative(D,DT,O,src){
 const pc=p=>p==null?'–':Math.round(p*100)+'%';
 const dn=d=>{const x=new Date(d+'T12:00:00Z');return ['CN','Thứ 2','Thứ 3','Thứ 4','Thứ 5','Thứ 6','Thứ 7'][x.getUTCDay()]+' '+x.getUTCDate()+'/'+(x.getUTCMonth()+1)};
 const g=(d,id)=>d.vs.find(x=>x.v.id===id);
 const lines=[];
 DT.slice(0,2).forEach((d,k)=>{const s=g(d,'vrsb'),o=O&&O.byDate&&O.byDate[d.date];
  const ix=d.hi.filter(i=>{const h=+D.T[i].slice(11,13);return h>=6&&h<=16});
  const med=ix.map(i=>qtl(D.ens.spd[i],.5)).filter(x=>x!=null),wv=ix.flatMap(i=>Object.keys(D.waves).filter(m=>!m.startsWith('zone_')).map(m=>D.waves[m][i])).filter(x=>x!=null);
  const wmax=med.length?Math.max(...med):null,hs=wv.length?[Math.min(...wv),Math.max(...wv)]:null;
  let t=(k?'Ngày mai':'Hôm nay')+' ('+dn(d.date)+'): ';
  if(o&&o.stop)t+='KHÔNG chạy tàu – '+(o.why||'có lệnh cấm / tin tạm dừng')+'.';
  else{
   t+=s.p>=.7?'tàu khách nhiều khả năng chạy':s.p>=.4?'tàu khách có thể chạy nhưng không chắc':'tàu khách nhiều khả năng dừng';
   t+=' ('+pc(s.p)+'; sáng '+pc(s.sl[0].p)+', chiều '+pc(s.sl[1].p)+').';
   if(o&&o.wind!=null)t+=' Bản tin chính thức: gió cấp '+o.wind+(o.gust?', giật '+o.gust:'')+(o.wind>=6?' – đạt mức cấm theo quy định.':' – dưới mức cấm (cấp 6), tàu thường vẫn xuất bến.');
   if(wmax!=null)t+=' Mô hình: gió mạnh nhất ban ngày khoảng cấp '+bft(wmax)+(hs?', sóng trên tuyến '+hs[0].toFixed(1).replace('.',',')+'–'+hs[1].toFixed(1).replace('.',',')+' m':'')+'.';
   const b=g(d,'vrsi');if(b&&b.p!=null&&b.p<.4&&s.p>=.4)t+=' Tàu nhỏ ra Đảo Bé khó chạy ('+pc(b.p)+').';
  }
  lines.push(t);
 });
 const bad=DT.map(d=>({d,p:g(d,'vrsb').p})).filter(x=>x.p!=null&&x.p<.4);
 const ahead=bad.filter(x=>x.d.date>DT[Math.min(1,DT.length-1)].date);
 if(ahead.length){const f=ahead[0].d.date,run=[];for(const x of DT){if(x.date<f)continue;const q=g(x,'vrsb').p;if(q!=null&&q<.4)run.push(x.date);else break}
  lines.push('Chú ý: '+(run.length>1?'từ '+dn(run[0])+' đến '+dn(run[run.length-1]):dn(f))+' khả năng cao biển động, tàu dừng. Nên chuyển hàng, đi lại trước '+dn(f)+'.');}
 if(src&&src.warning&&src.warning.storm&&src.warning.affectsQN)lines.unshift('CẢNH BÁO: bão/áp thấp nhiệt đới ảnh hưởng vùng biển Quảng Ngãi.');
 return lines;
}
const api={narrative,OFF_BIGWAVE,LYSON,SAKY,MPTS,BF,bft,lvMs,DEF_V,SLOTS,TZ,DAYS,tms,vnToday,phi,qtl,urls,windyFetch,build,hourProb,dayTable};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
if(typeof globalThis!=='undefined')globalThis.LysonModel=api;
})();
/* Mô hình tính xác suất xuất tàu – dùng chung cho trang web và bộ cập nhật tự động */
(function(){
const LYSON={lat:15.38,lon:109.12}, SAKY={lat:15.205,lon:108.935};
const MPTS=[{n:'Giữa tuyến',lat:15.30,lon:109.03},{n:'Đông Lý Sơn',lat:15.40,lon:109.25},{n:'Vùng biển QTrị–QNgãi',lat:16.10,lon:108.75}];
const BF=[0.3,1.6,3.4,5.5,8.0,10.8,13.9,17.2,20.8,24.5,28.5,32.7];
const bft=v=>{let i=0;while(i<BF.length&&v>=BF[i])i++;return i};
const lvMs=l=>l<=0?0:BF[Math.min(l,12)-1];
const DEF_V=[
 {id:'vrsb',n:'Tàu khách cao tốc (VR-SB)',wind:6,gust:9,hs:3.0,src:'Gió cấp 6 = quy định: Sở Xây dựng Quảng Ngãi cấm tàu khách Sa Kỳ – Lý Sơn và Đảo Lớn – Đảo Bé khi có gió cấp 6 trở lên theo bản tin Đài KTTV Quảng Ngãi; Cảng vụ Hàng hải không cho rời cảng khi gió trên cấp 5. Thực tế dưới cấp 6 tàu gần như luôn được xuất bến; chỉ dừng khi sóng quá cao hoặc bão gần Lý Sơn. Sóng 3,0 m trên tuyến và giật cấp 9 là ngưỡng "trường hợp đặc biệt" tạm đặt, chỉnh theo bảng kiểm chứng.'},
 {id:'hc3',n:'Tàu hàng / tàu biển hạn chế III',wind:6,gust:9,hs:3.5,src:'Gió cấp 6 = quy định của Cảng vụ Hàng hải Quảng Ngãi cho mọi tàu tuyến Sa Kỳ – Lý Sơn. Sóng 3,5 m và giật cấp 9 là ngưỡng trường hợp đặc biệt tạm đặt.'},
 {id:'vrsi',n:'Tàu Đảo Lớn – Đảo Bé',wind:6,gust:8,hs:2.0,src:'Gió cấp 6 = quy định của Sở Xây dựng Quảng Ngãi (áp dụng chung cho tuyến Đảo Lớn – Đảo Bé). Tàu nhỏ hơn nên ngưỡng sóng 2,0 m và giật cấp 8 tạm đặt thấp hơn, cần đối chiếu thực tế.'}];
const OFF_BIGWAVE=3.5, OFF_BIGWAVE_CAP=.3;
const SLOTS=[{n:'Sáng',a:6,b:10},{n:'Chiều',a:12,b:16}];
const TZ='Asia/Ho_Chi_Minh', DAYS=7;
const tms=t=>new Date(t+':00+07:00').getTime();
const vnToday=(now=Date.now())=>new Date(now+7*36e5).toISOString().slice(0,10);
const phi=z=>{const t=1/(1+.2316419*Math.abs(z)),d=.3989423*Math.exp(-z*z/2),p=d*t*(.3193815+t*(-.3565638+t*(1.781478+t*(-1.821256+t*1.330274))));return z>0?1-p:p};
const qtl=(a,q)=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y),i=(s.length-1)*q,l=Math.floor(i);return s[l]+(s[Math.min(l+1,s.length-1)]-s[l])*(i-l)};

function urls(o={}){
 const host=k=>o.omKey?'https://customer-'+k+'.open-meteo.com':'https://'+k+'.open-meteo.com';
 const base='&timezone='+encodeURIComponent(TZ)+'&forecast_days='+DAYS+'&wind_speed_unit=ms'+(o.omKey?'&apikey='+encodeURIComponent(o.omKey):'');
 return {
  forecast:host('api')+'/v1/forecast?latitude='+LYSON.lat+','+SAKY.lat+'&longitude='+LYSON.lon+','+SAKY.lon+'&hourly=temperature_2m,relative_humidity_2m,precipitation_probability,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_gusts_10m,wind_direction_10m,visibility,et0_fao_evapotranspiration,shortwave_radiation&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,et0_fao_evapotranspiration,shortwave_radiation_sum'+base,
  marine:host('marine-api')+'/v1/marine?latitude='+MPTS.map(p=>p.lat).join(',')+'&longitude='+MPTS.map(p=>p.lon).join(',')+'&hourly=wave_height,wave_direction,wave_period,swell_wave_height&models=ecmwf_wam025,ncep_gfswave025,meteofrance_wave'+base,
  ensemble:host('ensemble-api')+'/v1/ensemble?latitude=15.30,15.55&longitude=109.03,109.35&hourly=wind_speed_10m,wind_gusts_10m&models=ecmwf_ifs025,gfs025'+base};
}

/* Windy Point Forecast API: trả về {wave,wind,gust} theo khóa giờ 'YYYY-MM-DDTHH:00' (giờ VN) */
async function windyFetch(key,fetchFn){
 const post=(model,params)=>fetchFn('https://api.windy.com/api/point-forecast/v2',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({lat:15.30,lon:109.03,model,parameters:params,levels:['surface'],key})}).then(r=>{if(!r.ok)throw new Error('Windy '+r.status);return r.json()});
 const [wv,wd]=await Promise.all([post('gfsWave',['waves']),post('gfs',['wind','windGust'])]);
 const k=ts=>new Date(ts+7*36e5).toISOString().slice(0,13)+':00';
 const out={wave:{},wind:{},gust:{}};
 (wv.ts||[]).forEach((t,i)=>{const v=wv['waves_height-surface']?.[i];if(v!=null)out.wave[k(t)]=v});
 (wd.ts||[]).forEach((t,i)=>{const u=wd['wind_u-surface']?.[i],v=wd['wind_v-surface']?.[i],g=wd['gust-surface']?.[i];if(u!=null)out.wind[k(t)]=Math.hypot(u,v);if(g!=null)out.gust[k(t)]=g});
 return out;
}

function build(f,m,e,w){
 const F=Array.isArray(f)?f:[f], L=F[0];
 const T=L.hourly.time, N=T.length, idx={};T.forEach((t,i)=>idx[t]=i);
 const waves={};
 if(m){const M=Array.isArray(m)?m:[m];
  M.forEach((loc,pi)=>{for(const k in loc.hourly){if(!k.startsWith('wave_height'))continue;const mod=k.slice(11).replace(/^_/,'')||'best';const arr=loc.hourly[k];if(!arr||arr.every(v=>v==null))continue;
   loc.hourly.time.forEach((t,j)=>{const i=idx[t];if(i==null||arr[j]==null)return;
    if(pi<2){waves[mod]=waves[mod]||Array(N).fill(null);waves[mod][i]=Math.max(waves[mod][i]??0,arr[j])}
    else{const z='zone_'+mod;waves[z]=waves[z]||Array(N).fill(null);waves[z][i]=arr[j]}})}})}
 if(w&&w.wave)for(const t in w.wave){const i=idx[t];if(i==null)continue;waves.windy_gfsWave=waves.windy_gfsWave||Array(N).fill(null);waves.windy_gfsWave[i]=w.wave[t]}
 const ens={spd:Array.from({length:N},()=>[]),gst:Array.from({length:N},()=>[])};
 /* Tổ hợp gió tại 2 điểm (tuyến tàu + vùng biển ngoài Lý Sơn): lấy giá trị lớn hơn theo từng thành viên,
    vì bản tin chính thức nói về cả vùng biển Quảng Ngãi chứ không riêng tuyến tàu */
 const E=e?(Array.isArray(e)?e:[e]).filter(x=>x&&x.hourly):[];
 if(E.length){const keys=Object.keys(E[0].hourly).filter(k=>k!=='time');
  for(const k of keys){const tg=k.startsWith('wind_speed_10m')?'spd':k.startsWith('wind_gusts_10m')?'gst':null;if(!tg)continue;
   E[0].hourly.time.forEach((t,j)=>{const i=idx[t];if(i==null)return;let v=null;for(const x of E){const a=x.hourly[k];if(a&&a[j]!=null)v=v==null?a[j]:Math.max(v,a[j])}if(v!=null)ens[tg][i].push(v)})}}
 return {T,N,L,S:F[1]||null,waves,ens};
}

/* O = dữ liệu chính thức tự động: {byDate:{'YYYY-MM-DD':{wind,gust,hs,stop,why}}, obs:{wind,gust,t}} */
function hourProb(D,i,v,O,now=Date.now()){
 const ti=tms(D.T[i]),lead=Math.max(0,(ti-now)/36e5);
 const tw=lvMs(v.wind),tg=lvMs(v.gust);
 let pw;const sp=D.ens.spd[i],gs=D.ens.gst[i];
 if(sp.length>=10){const ps=sp.filter(x=>x<tw).length/sp.length;
  const pg=gs.length>=10?gs.filter(x=>x<tg).length/gs.length:sp.filter(x=>x*1.4<tg).length/sp.length;pw=Math.min(ps,pg)}
 else{const s=D.L.hourly.wind_speed_10m[i],g=D.L.hourly.wind_gusts_10m[i];if(s==null)pw=null;else{const sd=1.5+.02*lead;pw=Math.min(phi((tw-s)/sd),phi((tg-(g??s*1.4))/(sd*1.3)))}}
 const vals=Object.keys(D.waves).filter(k=>!k.startsWith('zone_')).map(k=>D.waves[k][i]).filter(x=>x!=null);
 let ph=null;if(vals.length)ph=vals.reduce((a,x)=>a+phi((v.hs-x)/Math.max(.15,x*(.12+.0025*lead))),0)/vals.length;
 let p=pw==null?ph:ph==null?pw:Math.min(pw,ph);const why=[];
 const o=O&&O.byDate&&O.byDate[D.T[i].slice(0,10)];
 if(o&&p!=null){
  if(o.stop){p=0;why.push(o.why||'có lệnh cấm / tin tạm dừng tuyến')}
  else{/* Quy định ở Quảng Ngãi dựa trên GIÓ trong bản tin chính thức: cấm khi gió từ cấp 6
      (Cảng vụ: không rời cảng khi gió trên cấp 5). Sóng trong bản tin là của cả vùng (gồm ngoài khơi)
      nên chỉ hiển thị; sóng trên tuyến lấy từ mô hình sóng tại tuyến. */
   if(o.wind!=null&&o.wind>=v.wind){p=Math.min(p,.05);why.push('bản tin chính thức có gió cấp '+o.wind+' (quy định cấm từ cấp '+v.wind+')')}
   else if(o.hsLow!=null&&o.hsLow>=OFF_BIGWAVE){p=Math.min(p,OFF_BIGWAVE_CAP);why.push('gió dưới cấp '+v.wind+' nhưng bản tin có sóng '+o.hsLow+'–'+o.hs+' m (trường hợp đặc biệt)')}}}
 const ob=O&&O.obs;
 if(ob&&p!=null&&ti>=ob.t-36e5&&ti<=ob.t+6*36e5&&((ob.wind!=null&&ob.wind>=v.wind)||(ob.gust!=null&&ob.gust>=v.gust))){p=Math.min(p,.05);why.push('trạm Lý Sơn đo được gió vượt ngưỡng')}
 return {p,pw,ph,why};
}

function dayTable(D,V,O,now=Date.now()){
 const td=vnToday(now);
 const dates=[...new Set(D.T.map(t=>t.slice(0,10)))].filter(d=>d>=td).slice(0,DAYS);
 return dates.map(date=>{
  const vs=V.map(v=>{const sl=SLOTS.map(s=>{let mn=null;const why=new Set();D.T.forEach((t,i)=>{if(t.slice(0,10)!==date)return;const h=+t.slice(11,13);if(h<s.a||h>s.b)return;const r=hourProb(D,i,v,O,now);if(r.p!=null)mn=mn==null?r.p:Math.min(mn,r.p);r.why.forEach(x=>why.add(x))});return {n:s.n,p:mn,why:[...why]}});
   const ps=sl.map(x=>x.p).filter(x=>x!=null);return {v,sl,p:ps.length?Math.max(...ps):null}});
  const hi=D.T.map((t,i)=>t.slice(0,10)===date?i:-1).filter(i=>i>=0);
  return {date,vs,hi,di:D.L.daily.time.indexOf(date)};
 });
}

/* Nhận định bằng lời: căn cứ quy định + bản tin chính thức + mô hình */
function narrative(D,DT,O,src){
 const pc=p=>p==null?'–':Math.round(p*100)+'%';
 const dn=d=>{const x=new Date(d+'T12:00:00Z');return ['CN','Thứ 2','Thứ 3','Thứ 4','Thứ 5','Thứ 6','Thứ 7'][x.getUTCDay()]+' '+x.getUTCDate()+'/'+(x.getUTCMonth()+1)};
 const g=(d,id)=>d.vs.find(x=>x.v.id===id);
 const lines=[];
 DT.slice(0,2).forEach((d,k)=>{const s=g(d,'vrsb'),o=O&&O.byDate&&O.byDate[d.date];
  const ix=d.hi.filter(i=>{const h=+D.T[i].slice(11,13);return h>=6&&h<=16});
  const med=ix.map(i=>qtl(D.ens.spd[i],.5)).filter(x=>x!=null),wv=ix.flatMap(i=>Object.keys(D.waves).filter(m=>!m.startsWith('zone_')).map(m=>D.waves[m][i])).filter(x=>x!=null);
  const wmax=med.length?Math.max(...med):null,hs=wv.length?[Math.min(...wv),Math.max(...wv)]:null;
  let t=(k?'Ngày mai':'Hôm nay')+' ('+dn(d.date)+'): ';
  if(o&&o.stop)t+='KHÔNG chạy tàu – '+(o.why||'có lệnh cấm / tin tạm dừng')+'.';
  else{
   t+=s.p>=.7?'tàu khách nhiều khả năng chạy':s.p>=.4?'tàu khách có thể chạy nhưng không chắc':'tàu khách nhiều khả năng dừng';
   t+=' ('+pc(s.p)+'; sáng '+pc(s.sl[0].p)+', chiều '+pc(s.sl[1].p)+').';
   if(o&&o.wind!=null)t+=' Bản tin chính thức: gió cấp '+o.wind+(o.gust?', giật '+o.gust:'')+(o.wind>=6?' – đạt mức cấm theo quy định.':' – dưới mức cấm (cấp 6), tàu thường vẫn xuất bến.');
   if(wmax!=null)t+=' Mô hình: gió mạnh nhất ban ngày khoảng cấp '+bft(wmax)+(hs?', sóng trên tuyến '+hs[0].toFixed(1).replace('.',',')+'–'+hs[1].toFixed(1).replace('.',',')+' m':'')+'.';
   const b=g(d,'vrsi');if(b&&b.p!=null&&b.p<.4&&s.p>=.4)t+=' Tàu nhỏ ra Đảo Bé khó chạy ('+pc(b.p)+').';
  }
  lines.push(t);
 });
 const bad=DT.map(d=>({d,p:g(d,'vrsb').p})).filter(x=>x.p!=null&&x.p<.4);
 const ahead=bad.filter(x=>x.d.date>DT[Math.min(1,DT.length-1)].date);
 if(ahead.length){const f=ahead[0].d.date,run=[];for(const x of DT){if(x.date<f)continue;const q=g(x,'vrsb').p;if(q!=null&&q<.4)run.push(x.date);else break}
  lines.push('Chú ý: '+(run.length>1?'từ '+dn(run[0])+' đến '+dn(run[run.length-1]):dn(f))+' khả năng cao biển động, tàu dừng. Nên chuyển hàng, đi lại trước '+dn(f)+'.');}
 if(src&&src.warning&&src.warning.storm&&src.warning.affectsQN)lines.unshift('CẢNH BÁO: bão/áp thấp nhiệt đới ảnh hưởng vùng biển Quảng Ngãi.');
 return lines;
}
const api={narrative,OFF_BIGWAVE,LYSON,SAKY,MPTS,BF,bft,lvMs,DEF_V,SLOTS,TZ,DAYS,tms,vnToday,phi,qtl,urls,windyFetch,build,hourProb,dayTable};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
if(typeof globalThis!=='undefined')globalThis.LysonModel=api;
})();
