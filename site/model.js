/* Tính khả năng có tàu Sa Kỳ – Lý Sơn – dùng chung cho trang web và bộ cập nhật tự động.
   Nguyên tắc: GIÓ là tiêu chí chính (quy định: cấm tàu khi gió từ cấp 6); sóng chỉ xét khi quá cao. */
(function(){
const LYSON={lat:15.38,lon:109.12}, SAKY={lat:15.205,lon:108.935};
const MPTS=[{n:'Giữa tuyến',lat:15.30,lon:109.03},{n:'Đông Lý Sơn',lat:15.40,lon:109.25},{n:'Vùng biển QTrị–QNgãi',lat:16.10,lon:108.75}];
const BF=[0.3,1.6,3.4,5.5,8.0,10.8,13.9,17.2,20.8,24.5,28.5,32.7];
const bft=v=>{if(v==null)return null;let i=0;while(i<BF.length&&v>=BF[i])i++;return i};
const lvMs=l=>l<=0?0:BF[Math.min(l,12)-1];
const DEF_V=[
 {id:'vrsb',n:'Tàu khách',wind:6,gust:9,hs:3.0},
 {id:'hc3',n:'Tàu hàng',wind:6,gust:9,hs:3.5},
 {id:'vrsi',n:'Tàu ra Đảo Bé',wind:6,gust:8,hs:2.0}];
const OFF_BIGWAVE=3.5, OFF_BIGWAVE_CAP=.3, P_MAX=.97;
/* Khung giờ theo lịch tàu: chuyến sáng xuất bến 7h30–8h (xét gió từ 6h đến 10h),
   chuyến chiều muộn nhất 15h, cập bến khoảng 16h (xét gió từ 12h đến 16h) */
const SLOTS=[{n:'Sáng',a:6,b:10},{n:'Chiều',a:12,b:16}], DAY={a:6,b:16};
/* Trọng số mô hình: ECMWF (mô hình Windy hiển thị mặc định) được tin hơn */
const DET=[['ecmwf_ifs',3],['ecmwf_ifs025',1],['icon_global',1],['gfs_global',1],['gem_global',1],['jma_gsm',1],['ukmo_global_deterministic_10km',1]];
const TZ='Asia/Ho_Chi_Minh', DAYS=14;
const tms=t=>new Date(t+':00+07:00').getTime();
const vnToday=(now=Date.now())=>new Date(now+7*36e5).toISOString().slice(0,10);
const phi=z=>{const t=1/(1+.2316419*Math.abs(z)),d=.3989423*Math.exp(-z*z/2),p=d*t*(.3193815+t*(-.3565638+t*(1.781478+t*(-1.821256+t*1.330274))));return z>0?1-p:p};
const qtl=(a,q)=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y),i=(s.length-1)*q,l=Math.floor(i);return s[l]+(s[Math.min(l+1,s.length-1)]-s[l])*(i-l)};

function urls(o={}){
 const host=k=>o.omKey?'https://customer-'+k+'.open-meteo.com':'https://'+k+'.open-meteo.com';
 const base=n=>'&timezone='+encodeURIComponent(TZ)+'&forecast_days='+n+'&wind_speed_unit=ms'+(o.omKey?'&apikey='+encodeURIComponent(o.omKey):'');
 return {
  forecast:host('api')+'/v1/forecast?latitude='+LYSON.lat+','+SAKY.lat+'&longitude='+LYSON.lon+','+SAKY.lon+'&hourly=temperature_2m,relative_humidity_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,et0_fao_evapotranspiration,shortwave_radiation_sum'+base(16),
  models:host('api')+'/v1/forecast?latitude=15.40&longitude=109.20&hourly=wind_speed_10m,wind_gusts_10m&models='+DET.map(x=>x[0]).join(',')+base(14),
  marine:host('marine-api')+'/v1/marine?latitude='+MPTS.map(p=>p.lat).join(',')+'&longitude='+MPTS.map(p=>p.lon).join(',')+'&hourly=wave_height&models=ecmwf_wam025,ncep_gfswave025,meteofrance_wave'+base(10),
  ensemble:host('ensemble-api')+'/v1/ensemble?latitude=15.30,15.55&longitude=109.03,109.35&hourly=wind_speed_10m,wind_gusts_10m&models=ecmwf_ifs025,gfs025'+base(15)};
}

/* Windy Point Forecast API (khóa trả phí, giữ bí mật trên máy chủ) */
async function windyFetch(key,fetchFn){
 const post=(model,params)=>fetchFn('https://api.windy.com/api/point-forecast/v2',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({lat:15.40,lon:109.20,model,parameters:params,levels:['surface'],key})}).then(r=>{if(!r.ok)throw new Error('Windy '+r.status);return r.json()});
 const [wv,ec]=await Promise.all([post('gfsWave',['waves']),post('ecmwf',['wind','windGust']).catch(()=>post('gfs',['wind','windGust']))]);
 const k=ts=>new Date(ts+7*36e5).toISOString().slice(0,13)+':00';
 const out={wave:{},wind:{},gust:{}};
 (wv.ts||[]).forEach((t,i)=>{const v=wv['waves_height-surface']?.[i];if(v!=null)out.wave[k(t)]=v});
 (ec.ts||[]).forEach((t,i)=>{const u=ec['wind_u-surface']?.[i],v=ec['wind_v-surface']?.[i],g=ec['gust-surface']?.[i];if(u!=null)out.wind[k(t)]=Math.hypot(u,v);if(g!=null)out.gust[k(t)]=g});
 return out;
}

function build(f,m,e,w,dm){
 const F=Array.isArray(f)?f:[f], L=F[0];
 const T=L.hourly.time, N=T.length, idx={};T.forEach((t,i)=>idx[t]=i);
 const arr=()=>Array(N).fill(null);
 /* Sóng: lớn nhất giữa điểm giữa tuyến và phía Đông Lý Sơn */
 const waves={};
 if(m){(Array.isArray(m)?m:[m]).forEach((loc,pi)=>{if(pi>1)return;for(const k in loc.hourly){if(!k.startsWith('wave_height'))continue;const mod=k.slice(12)||'best';const a=loc.hourly[k];if(!a||a.every(v=>v==null))continue;
   loc.hourly.time.forEach((t,j)=>{const i=idx[t];if(i==null||a[j]==null)return;waves[mod]=waves[mod]||arr();waves[mod][i]=Math.max(waves[mod][i]??0,a[j])})}})}
 if(w&&w.wave)for(const t in w.wave){const i=idx[t];if(i==null)continue;waves.windy=waves.windy||arr();waves.windy[i]=w.wave[t]}
 /* Tổ hợp gió: giữ từng kịch bản riêng (lớn nhất của 2 điểm) để tính đúng "trong ngày có lúc đạt cấp 6" */
 const mem=[];
 const E=e?(Array.isArray(e)?e:[e]).filter(x=>x&&x.hourly):[];
 if(E.length){const ks=Object.keys(E[0].hourly).filter(k=>k.startsWith('wind_speed_10m'));
  for(const k of ks){const gk=k.replace('wind_speed_10m','wind_gusts_10m');const s=arr(),g=arr();
   E[0].hourly.time.forEach((t,j)=>{const i=idx[t];if(i==null)return;let a=null,b=null;for(const x of E){const v=x.hourly[k]?.[j],u=x.hourly[gk]?.[j];if(v!=null)a=a==null?v:Math.max(a,v);if(u!=null)b=b==null?u:Math.max(b,u)}s[i]=a;g[i]=b});
   if(s.some(v=>v!=null))mem.push({w:k.includes('ecmwf')?2:1,s,g})}}
 /* Mô hình đơn (ECMWF HRES, ICON, GFS...) và Windy */
 const det=[];
 if(dm&&dm.hourly){for(const [mod,wt] of DET){const a=dm.hourly['wind_speed_10m_'+mod];if(!a)continue;const ga=dm.hourly['wind_gusts_10m_'+mod];const s=arr(),g=arr();
   dm.hourly.time.forEach((t,j)=>{const i=idx[t];if(i==null)return;s[i]=a[j];g[i]=ga?ga[j]:null});if(s.some(v=>v!=null))det.push({mod,w:wt,s,g})}}
 if(w&&w.wind&&Object.keys(w.wind).length){const s=arr(),g=arr();for(const t in w.wind){const i=idx[t];if(i!=null){s[i]=w.wind[t];g[i]=w.gust[t]??null}}det.push({mod:'windy',w:3,s,g})}
 /* Gió đại diện từng giờ (trung vị tổ hợp, hoặc dự báo thường) để vẽ biểu đồ */
 const med=arr(),p90=arr(),gmed=arr(),ec=arr();
 for(let i=0;i<N;i++){const v=mem.map(x=>x.s[i]).filter(x=>x!=null),g=mem.map(x=>x.g[i]).filter(x=>x!=null);
  med[i]=v.length?qtl(v,.5):L.hourly.wind_speed_10m[i];p90[i]=v.length?qtl(v,.9):null;gmed[i]=g.length?qtl(g,.5):L.hourly.wind_gusts_10m[i];
  const h=det.find(x=>x.mod==='ecmwf_ifs')||det[0];ec[i]=h?h.s[i]:null}
 return {T,N,L,S:F[1]||null,waves,mem,det,wind:{med,p90,gmed,ec}};
}

/* Khả năng tàu chạy trong một khung giờ [a,b] của ngày date */
function windowProb(D,date,a,b,v,O,now=Date.now()){
 const ix=D.T.map((t,i)=>t.slice(0,10)===date&&+t.slice(11,13)>=a&&+t.slice(11,13)<=b?i:-1).filter(i=>i>=0);
 if(!ix.length)return null;
 const lead=Math.max(0,(tms(D.T[ix[0]])-now)/864e5);
 const tw=lvMs(v.wind),tg=lvMs(v.gust);
 const mx=(s)=>{let m=null;for(const i of ix)if(s[i]!=null)m=m==null?s[i]:Math.max(m,s[i]);return m};
 /* 1. Gió – tổ hợp nhiều kịch bản */
 let ew=0,eo=0;for(const x of D.mem){const s=mx(x.s);if(s==null)continue;const g=mx(x.g);ew+=x.w;if(s<tw&&(g==null||g<tg))eo+=x.w}
 const pEns=ew?eo/ew:null;
 /* 2. Gió – các mô hình đơn, cộng sai số tăng theo số ngày */
 let dw=0,dp=0;const sd=1.3+.12*lead;
 for(const x of D.det){const s=mx(x.s);if(s==null)continue;const g=mx(x.g);let q=phi((tw-s)/sd);if(g!=null)q=Math.min(q,phi((tg-g)/(sd*1.3)));dw+=x.w;dp+=x.w*q}
 const pDet=dw?dp/dw:null;
 let pw=pEns!=null&&pDet!=null?(pEns+pDet)/2:pEns??pDet;
 if(pw==null){const s=mx(D.L.hourly.wind_speed_10m);if(s!=null)pw=phi((tw-s)/sd)}
 /* 3. Sóng – chỉ xét khi quá cao */
 let ph=null;const wk=Object.keys(D.waves);
 if(wk.length){let n=0,t=0;for(const k of wk){const h=mx(D.waves[k]);if(h==null)continue;n++;t+=phi((v.hs-h)/Math.max(.25,h*(.12+.02*lead)))}if(n)ph=t/n}
 let p=pw==null?ph:ph==null?pw:Math.min(pw,ph);
 const why=[];
 if(p!=null&&pw!=null&&(ph==null||pw<=ph))why.push('gió');else if(p!=null)why.push('sóng');
 const o=O&&O.byDate&&O.byDate[date];
 if(o&&p!=null){
  if(o.stop){p=0;why.unshift(o.why||'có lệnh cấm tàu')}
  else if(o.wind!=null&&o.wind>=v.wind){p=Math.min(p,.05);why.unshift('bản tin chính thức: gió cấp '+o.wind)}
  else if(o.hsLow!=null&&o.hsLow>=OFF_BIGWAVE){p=Math.min(p,OFF_BIGWAVE_CAP);why.unshift('bản tin chính thức: sóng '+o.hsLow+'–'+o.hs+' m')}}
 const ob=O&&O.obs;
 if(ob&&p!=null){const t0=tms(D.T[ix[0]]),t1=tms(D.T[ix[ix.length-1]]);if(t1>=ob.t-36e5&&t0<=ob.t+6*36e5&&ob.wind!=null&&ob.wind>=v.wind){p=Math.min(p,.05);why.unshift('trạm Lý Sơn đo gió cấp '+ob.wind)}}
 if(p!=null)p=Math.min(p,P_MAX);
 return {p,pw,ph,pEns,pDet,why};
}

/* Gió đại diện của một ngày: gộp tất cả kịch bản (một nửa trọng số cho tổ hợp, một nửa cho các mô hình đơn) */
function dayWind(D,date,a,b){
 const ix=D.T.map((t,i)=>t.slice(0,10)===date&&+t.slice(11,13)>=a&&+t.slice(11,13)<=b?i:-1).filter(i=>i>=0);
 const mx=s=>{let m=null;for(const i of ix)if(s[i]!=null)m=m==null?s[i]:Math.max(m,s[i]);return m};
 const pts=[];let we=0,wd=0;
 for(const x of D.mem){const v=mx(x.s);if(v!=null){pts.push([v,x.w,'e']);we+=x.w}}
 for(const x of D.det){const v=mx(x.s);if(v!=null){pts.push([v,x.w,'d']);wd+=x.w}}
 if(!pts.length){const v=mx(D.L.hourly.wind_speed_10m);return v==null?null:{med:v,lo:v,hi:v}}
 const W=pts.map(([v,w,k])=>[v,k==='e'?(wd?.5:1)*w/we:(we?.5:1)*w/wd]).sort((x,y)=>x[0]-y[0]);
 const q=p=>{let c=0;for(const [v,w] of W){c+=w;if(c>=p)return v}return W[W.length-1][0]};
 return {med:q(.5),lo:q(.15),hi:q(.85)};
}

/* Bảng theo ngày */
function dayTable(D,V,O,now=Date.now()){
 const td=vnToday(now);
 const dates=[...new Set(D.T.map(t=>t.slice(0,10)))].filter(d=>d>=td).slice(0,DAYS);
 return dates.map((date,k)=>{
  let vs=V.map(v=>{const sl=SLOTS.map(s=>({n:s.n,...(windowProb(D,date,s.a,s.b,v,O,now)||{p:null,why:[]})}));
   const ps=sl.map(x=>x.p).filter(x=>x!=null);const best=ps.length?Math.max(...ps):null;
   const why=(sl.find(x=>x.p===Math.min(...ps))||{why:[]}).why;
   return {v,p:best,why,sl}});
  /* Tàu hàng và tàu ra Đảo Bé không thể chạy khi tàu khách đã nghỉ */
  const ref=vs.find(x=>x.v.id==='vrsb');
  if(ref)vs=vs.map(x=>{if(x===ref)return x;const sl=x.sl.map((s,j)=>({...s,p:s.p==null?null:Math.min(s.p,ref.sl[j].p??1)}));const ps=sl.map(y=>y.p).filter(y=>y!=null);return {...x,sl,p:ps.length?Math.max(...ps):null}});
  const hi=D.T.map((t,i)=>t.slice(0,10)===date?i:-1).filter(i=>i>=0);
  const dhi=hi.filter(i=>{const h=+D.T[i].slice(11,13);return h>=DAY.a&&h<=DAY.b});
  const hs=dhi.flatMap(i=>Object.keys(D.waves).map(m=>D.waves[m][i])).filter(x=>x!=null);
  const dw=dayWind(D,date,DAY.a,DAY.b);
  return {date,k,vs,hi,di:D.L.daily.time.indexOf(date),far:k>=7,
   wind:dw&&dw.med,windLo:dw&&dw.lo,windHi:dw&&dw.hi,
   hs:hs.length?[Math.min(...hs),Math.max(...hs)]:null};
 });
}

/* Chữ cho người dùng */
const WINDWORD=l=>l==null?'':l<=3?'gió nhẹ':l<=4?'gió vừa':l===5?'gió khá mạnh':l===6?'gió mạnh':'gió rất mạnh';
const STATUS=p=>p==null?{k:'n',t:'Chưa rõ'}:p>=.7?{k:'g',t:'CÓ TÀU'}:p>=.4?{k:'w',t:'CÓ THỂ NGHỈ'}:{k:'s',t:'TÀU NGHỈ'};
/* Trạng thái của cả ngày dựa trên chuyến sáng và chuyến chiều */
function dayStatus(r){
 const a=STATUS(r.sl[0].p),b=STATUS(r.sl[1].p);
 if(a.k==='g'&&b.k==='g')return {k:'g',t:'CÓ TÀU',s:'có tàu'};
 if(a.k==='s'&&b.k==='s')return {k:'s',t:'TÀU NGHỈ',s:'nghỉ'};
 if(a.k==='g'&&b.k==='s')return {k:'w',t:'CHỈ CÓ TÀU SÁNG',s:'chỉ có chuyến sáng'};
 if(a.k==='s'&&b.k==='g')return {k:'w',t:'CHỈ CÓ TÀU CHIỀU',s:'chỉ có chuyến chiều'};
 if(a.k==='n'&&b.k!=='n')return dayStatus({sl:[r.sl[1],r.sl[1]]});
 return {k:'w',t:'CÓ THỂ NGHỈ',s:'có thể nghỉ'};
}
const dn=d=>{const x=new Date(d+'T12:00:00Z');return ['Chủ nhật','Thứ 2','Thứ 3','Thứ 4','Thứ 5','Thứ 6','Thứ 7'][x.getUTCDay()]+' '+x.getUTCDate()+'/'+(x.getUTCMonth()+1)};

function narrative(D,DT,O,src){
 const g=(d,id)=>d.vs.find(x=>x.v.id===id);
 const lines=[];
 if(src&&src.warning&&src.warning.storm&&src.warning.affectsQN)lines.push('Có bão hoặc áp thấp nhiệt đới ảnh hưởng vùng biển Quảng Ngãi. Tàu thuyền không ra khơi.');
 DT.slice(0,2).forEach((d,k)=>{const s=g(d,'vrsb');const st=dayStatus(s);const lv=bft(d.wind);
  let t=(k?'Ngày mai':'Hôm nay')+': '+(st.k==='g'?'tàu khách chạy bình thường':st.k==='s'?'tàu khách nhiều khả năng nghỉ':'tàu khách '+st.s)+'.';
  const r0=s.why&&s.why[0];if(st.k!=='g'&&r0&&r0!=='gió'&&r0!=='sóng')t+=' Lý do: '+r0+'.';
  else if(st.k!=='g'&&r0==='sóng')t+=' Lý do: sóng lớn.';
  if(lv!=null)t+=' Gió mạnh nhất ban ngày khoảng cấp '+lv+'.';
  lines.push(t)});
 const bad=DT.filter(d=>d.k>=2&&g(d,'vrsb').p!=null&&g(d,'vrsb').p<.4);
 if(bad.length){const f=bad[0];const run=[];for(const x of DT){if(x.date<f.date)continue;const q=g(x,'vrsb').p;if(q!=null&&q<.4)run.push(x.date);else break}
  lines.push('Sắp có đợt gió mạnh: '+(run.length>1?'từ '+dn(run[0])+' đến '+dn(run[run.length-1]):dn(f.date))+' tàu nhiều khả năng nghỉ. Nên đi lại, chở hàng trước '+dn(f.date)+'.');}
 return lines;
}

const api={narrative,dayStatus,dayWind,STATUS,WINDWORD,dn,OFF_BIGWAVE,P_MAX,LYSON,SAKY,MPTS,BF,bft,lvMs,DEF_V,SLOTS,DAY,DET,TZ,DAYS,tms,vnToday,phi,qtl,urls,windyFetch,build,windowProb,dayTable};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
if(typeof globalThis!=='undefined')globalThis.LysonModel=api;
})();
