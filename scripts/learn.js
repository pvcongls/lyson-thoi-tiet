/* Tự học nguyên lý xuất tàu từ thực tế.
   - Đọc lịch tàu Ban Quản lý cảng tỉnh Quảng Ngãi (cangsaky.com.vn): chuyến nào "Đã xuất cảng".
   - Lấy lại gió, sóng đã xảy ra (dự báo ngắn hạn lưu trữ của Open-Meteo) cho cùng những ngày đó.
   - Hồi quy logistic để tìm hệ số: gió sáng, gió chiều, gió đêm trước, sóng, hướng gió mùa Đông Bắc. */
'use strict';
const P=require('./parse.js');
const BASE='https://cangsaky.com.vn';
const ROUTES={sk:[15,'15,16'],ls:[16,'15,16'],db:[17,'17,18']};
/* Chốt đúng tuyến: chỉ nhận chuyến có điểm đi, điểm đến đúng như sau; chuyến khác (nếu cảng đổi mã tuyến) bị bỏ */
const ROUTE_OK={sk:x=>/Sa Kỳ/i.test(x.from)&&/Lý Sơn|Bến Đình/i.test(x.to),ls:x=>/Lý Sơn|Bến Đình/i.test(x.from)&&/Sa Kỳ/i.test(x.to),db:x=>/Đảo Bé|Bắc/i.test(x.from+' '+x.to)&&/Lý Sơn|Bến Đình|Đảo Lớn|An Hải|An Vĩnh/i.test(x.from+' '+x.to)};
const BUA={'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36','Accept-Language':'vi-VN,vi;q=0.9'};
const dmy=d=>d.slice(8)+'/'+d.slice(5,7)+'/'+d.slice(0,4);

async function portTrips(dates){
 const r0=await fetch(BASE+'/',{headers:BUA,signal:AbortSignal.timeout(30000)});
 if(!r0.ok)throw new Error('cangsaky '+r0.status);
 const html=await r0.text();
 const tok=(html.match(/fill_lich=1&all_route=[\d,]+&check_security=(\w+)/)||[])[1];
 if(!tok)throw new Error('không đọc được mã trang lịch tàu');
 const ck=(r0.headers.getSetCookie?r0.headers.getSetCookie():[]).map(c=>c.split(';')[0]).join('; ');
 const out={};
 for(const d of dates){
  const o={};
  for(const k in ROUTES){const [id,all]=ROUTES[k];
   const r=await fetch(BASE+'/index.php?language=vi&nv=muave&op=main&fill_lich=1&all_route='+all+'&check_security='+tok,{method:'POST',signal:AbortSignal.timeout(30000),
    headers:{...BUA,'Content-Type':'application/x-www-form-urlencoded; charset=UTF-8','X-Requested-With':'XMLHttpRequest','Referer':BASE+'/',...(ck?{Cookie:ck}:{})},body:'date='+encodeURIComponent(dmy(d))+'&route_id='+id});
   if(!r.ok)throw new Error('cangsaky lịch '+r.status);
   const j=await r.json().catch(()=>null);if(!j||j.status!=='success')throw new Error('cangsaky trả về không đúng dạng');
   const got=P.parseTrips(j.data||'');o[k]=got.filter(x=>!x.from||ROUTE_OK[k](x));if(got.length!==o[k].length)console.warn('Bỏ',got.length-o[k].length,'chuyến không đúng tuyến',k,dmy(d));
   await new Promise(s=>setTimeout(s,400));
  }
  out[d]=o;
 }
 return out;
}

/* Mã một ngày: 4 = có chuyến sáng, 2 = trưa, 1 = chiều; 0 = không chuyến nào xuất cảng */
function dayCode(sk){const h=t=>+t.slice(0,2)+(+t.slice(3,5))/60;const g=sk.filter(x=>x.st==='gone').map(x=>h(x.t));return (g.some(t=>t<=10.5)?4:0)+(g.some(t=>t>10.5&&t<13)?2:0)+(g.some(t=>t>=13)?1:0)}
function setCode(S,date,c){const i=Math.round((Date.parse(date)-Date.parse(S.start))/864e5);if(i<0)return;while(S.code.length<i)S.code+='-';S.code=S.code.slice(0,i)+String(c)+S.code.slice(i+1)}
function codes(S){const o={};for(let i=0;i<S.code.length;i++){const c=S.code[i];if(c==='-')continue;o[new Date(Date.parse(S.start)+i*864e5).toISOString().slice(0,10)]=+c}return o}

/* Đặc trưng thời tiết một ngày, đúng như lúc rút nguyên lý */
function features(W,M,dates){
 const T=W[0].hourly.time,by={};T.forEach((t,i)=>{(by[t.slice(0,10)]=by[t.slice(0,10)]||[]).push(i)});
 const MT=M?M[0].hourly.time:[],mby={};MT.forEach((t,i)=>{(mby[t.slice(0,10)]=mby[t.slice(0,10)]||[]).push(i)});
 const win=(ix,TT,a,b)=>ix.filter(i=>{const h=+TT[i].slice(11,13);return h>=a&&h<=b});
 const mmax=(arrs,ii)=>{let m=null;for(const a of arrs)for(const i of ii){const v=a&&a[i];if(v!=null)m=Math.max(m??0,v)}return m};
 const avg=(ii)=>{const e=mmax(W.map(p=>p.hourly.wind_speed_10m_ecmwf_ifs025),ii),g=mmax(W.map(p=>p.hourly.wind_speed_10m_gfs_global),ii),c=mmax(W.map(p=>p.hourly.wind_speed_10m_icon_global),ii);
  const v=[e,g,c==null?null:c*1.236].filter(x=>x!=null);return v.length?v.reduce((s,x)=>s+x,0)/v.length:null};
 const out={};
 for(const d of dates){const ix=by[d];if(!ix)continue;const pd=new Date(Date.parse(d)-864e5).toISOString().slice(0,10);
  const wM=avg(win(ix,T,6,9)),wA=avg(win(ix,T,13,16)),wN=avg(win(ix,T,0,5)),wE=by[pd]?avg(win(by[pd],T,17,23)):null;
  const mi=mby[d]||[];const hs=Math.max(mmax(M?M.map(p=>p.hourly.wave_height):[],win(mi,MT,6,9))??0,mmax(M?M.map(p=>p.hourly.wave_height):[],win(mi,MT,13,16))??0)||null;
  const dirs=win(ix,T,6,9).map(i=>W[0].hourly.wind_direction_10m_ecmwf_ifs025[i]).filter(x=>x!=null);
  const dir=dirs.length?(Math.atan2(dirs.reduce((s,x)=>s+Math.sin(x*Math.PI/180),0),dirs.reduce((s,x)=>s+Math.cos(x*Math.PI/180),0))*180/Math.PI+360)%360:null;
  if(wM==null||wA==null||hs==null)continue;
  out[d]=[wM,wA,Math.max(wN??wM,wE??wN??wM),hs,dir==null?.6:Math.max(0,Math.cos((dir-345)*Math.PI/180))];
 }
 return out;
}

function fit(X,y,lam=.003,it=60){
 const n=X.length,p=X[0].length,mu=[],sd=[];
 for(let j=0;j<p;j++){const c=X.map(r=>r[j]),m=c.reduce((s,v)=>s+v,0)/n;mu.push(m);sd.push(Math.sqrt(c.reduce((s,v)=>s+(v-m)**2,0)/n)||1)}
 const Z=X.map(r=>[1,...r.map((v,j)=>(v-mu[j])/sd[j])]);let w=Array(p+1).fill(0);
 for(let k=0;k<it;k++){const g=Array(p+1).fill(0),H=Array.from({length:p+1},()=>Array(p+1).fill(0));
  for(let i=0;i<n;i++){const q=1/(1+Math.exp(-Z[i].reduce((s,v,j)=>s+v*w[j],0)));for(let j=0;j<=p;j++){g[j]+=(q-y[i])*Z[i][j];for(let l=0;l<=p;l++)H[j][l]+=q*(1-q)*Z[i][j]*Z[i][l]}}
  for(let j=1;j<=p;j++){g[j]+=lam*n*w[j];H[j][j]+=lam*n}
  const A=H.map((r,i)=>[...r,g[i]]),m=p+1;
  for(let i=0;i<m;i++){let mx=i;for(let r=i+1;r<m;r++)if(Math.abs(A[r][i])>Math.abs(A[mx][i]))mx=r;[A[i],A[mx]]=[A[mx],A[i]];for(let r=0;r<m;r++){if(r===i)continue;const f=A[r][i]/A[i][i];for(let c=i;c<=m;c++)A[r][c]-=f*A[i][c]}}
  w=w.map((v,j)=>v-A[j][m]/A[j][j])}
 const b=w.slice(1).map((v,j)=>v/sd[j]);return {b0:w[0]-b.reduce((s,v,j)=>s+v*mu[j],0),b};
}
const pr=(m,x)=>1/(1+Math.exp(-(m.b0+m.b.reduce((s,v,j)=>s+v*x[j],0))));

/* Học lại hệ số; trả về null nếu chưa đủ dữ liệu */
async function relearn(S,get){
 const C=codes(S);const ds=Object.keys(C).sort();if(ds.length<200)return null;
 const from=new Date(Date.parse(ds[0])-864e5).toISOString().slice(0,10),to=ds[ds.length-1];
 const q='latitude=15.30,15.40&longitude=109.03,109.20&start_date='+from+'&end_date='+to+'&timezone=Asia%2FHo_Chi_Minh&wind_speed_unit=ms';
 const W=await get('https://historical-forecast-api.open-meteo.com/v1/forecast?'+q+'&hourly=wind_speed_10m,wind_direction_10m&models=ecmwf_ifs025,gfs_global,icon_global');
 const M=await get('https://marine-api.open-meteo.com/v1/marine?'+q+'&hourly=wave_height');
 const F=features(W,M,ds);const use=ds.filter(d=>F[d]);
 const X=use.map(d=>F[d]),y=use.map(d=>C[d]>0?1:0);const nc=y.filter(v=>!v).length;
 if(use.length<200||nc<15)return null;
 // kiểm tra chéo 10 phần để biết độ chính xác thật
 const P=Array(use.length);for(let f=0;f<10;f++){const tr=[],te=[];use.forEach((d,i)=>(i%10===f?te:tr).push(i));const m=fit(tr.map(i=>X[i]),tr.map(i=>y[i]));for(const i of te)P[i]=pr(m,X[i])}
 let ok=0,hard=0,hok=0,caught=0;use.forEach((d,i)=>{const r=(P[i]>=.5)===(y[i]===1);ok+=r;if(X[i][0]>=8){hard++;hok+=r}if(!y[i]&&P[i]<.5)caught++});
 const m=fit(X,y);
 return {b0:+m.b0.toFixed(4),wM:+m.b[0].toFixed(4),wA:+m.b[1].toFixed(4),wP:+m.b[2].toFixed(4),hs:+m.b[3].toFixed(4),ne:+m.b[4].toFixed(4),
  n:use.length,cancel:nc,from:use[0],to:use[use.length-1],acc:+(ok/use.length).toFixed(3),hardN:hard,hardAcc:hard?+(hok/hard).toFixed(3):null,caught,at:new Date().toISOString()};
}

module.exports={portTrips,dayCode,setCode,codes,features,fit,relearn};
