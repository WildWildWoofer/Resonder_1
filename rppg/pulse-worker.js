'use strict';
const W=320,H=240,DW=160,DH=120;
function estimate(samples,seconds=10){
 const fs=20,N=Math.round(seconds*fs),win=32,regions=3,fail=reason=>({ok:false,reason});
 if(samples.length<2)return fail("Collecting frames");
 const end=samples.at(-1).t,start=end-(N-1)/fs;
 if(samples[0].t>start)return fail("Collecting "+seconds+" seconds");
 const actual=samples.filter(v=>v.t>=start);if(actual.length<seconds*14)return fail("Insufficient sample rate");
 const data=Array.from({length:regions},()=>[]);let j=0;
 while(j+1<samples.length&&samples[j+1].t<start)j++;
 let motion=0,lighting=0,clipped=0,bgMotion=0;const bg=[];
 for(let k=0;k<N;k++){
  const t=start+k/fs;while(j+1<samples.length-1&&samples[j+1].t<t)j++;
  const a=samples[j],b=samples[j+1];if(!b||b.t-a.t>.25||t<a.t-1e-6||t>b.t+1e-6)return fail("Frame timing unstable");
  const f=(t-a.t)/(b.t-a.t||1);motion+=Math.max(a.motion,b.motion);lighting+=Math.max(a.light,b.light);clipped+=Math.max(a.clip,b.clip);bgMotion+=Math.max(a.bgChange||0,b.bgChange||0);
  for(let r=0;r<regions;r++)data[r].push(a.rgb[r].map((v,c)=>v+(b.rgb[r][c]-v)*f));
  bg.push(a.bg&&b.bg&&a.bg.length===b.bg.length?a.bg.map((v,p)=>v.map((x,c)=>x+(b.bg[p][c]-x)*f)):null);
 }
 if(motion/N>.035)return fail("Too much image motion");
 if(lighting/N>.025)return fail("Lighting is changing");
 if(clipped/N>.15)return fail("Image too dark or overexposed");if(bgMotion/N>.018)return fail("Background is changing");
 const mean=x=>x.reduce((s,v)=>s+v,0)/x.length;
 const sd=x=>{const m=mean(x);return Math.sqrt(mean(x.map(v=>(v-m)**2)))};
 const band=seconds<12?10:7,rivalBand=seconds<12?15:10;
 function spectrum(z){const out=[];for(let f=40;f<=190;f++){const w=2*Math.PI*f/60/fs,coef=2*Math.cos(w);let a=0,b=0;for(const v of z){const c=v+coef*a-b;b=a;a=c}out.push({bpm:f,p:Math.max(0,a*a+b*b-coef*a*b)})}return out}
 const results=[];
 for(const rgb of data){
  const y=new Float64Array(N),w=new Float64Array(N);
  for(let i=0;i<=N-win;i+=4){
   const segment=rgb.slice(i,i+win),m=[0,1,2].map(c=>mean(segment.map(v=>v[c])));
   if(m.some(v=>v<12||v>245))continue;
   const s1=segment.map(v=>v[1]/m[1]-v[2]/m[2]),s2=segment.map(v=>v[1]/m[1]+v[2]/m[2]-2*v[0]/m[0]);
   const alpha=sd(s1)/Math.max(sd(s2),1e-8);
   const h=s1.map((v,k)=>v+alpha*s2[k]),hm=mean(h);
   for(let k=0;k<win;k++){let q=.5-.5*Math.cos(2*Math.PI*(k+.5)/win);y[i+k]+=(h[k]-hm)*q;w[i+k]+=q;}
  }
  const x=Array.from(y,(v,i)=>v/Math.max(w[i],1e-8)); const xm=mean(x),amp=sd(x);
  if(amp<.000025||amp>.10)continue;
  const z=x.map((v,i)=>(v-xm)*(.5-.5*Math.cos(2*Math.PI*i/(N-1))));
  const spec=spectrum(z);
  const peak=spec.reduce((a,b)=>b.p>a.p?b:a),total=spec.reduce((a,b)=>a+b.p,0);
  const concentration=spec.filter(v=>Math.abs(v.bpm-peak.bpm)<=band).reduce((a,b)=>a+b.p,0)/Math.max(total,1e-12);
  const rival=spec.filter(v=>Math.abs(v.bpm-peak.bpm)>rivalBand).reduce((a,b)=>Math.max(a,b.p),0);
  if(concentration<.43||peak.p/Math.max(rival,1e-12)<2.2||peak.bpm<=41||peak.bpm>=189)continue;
  results.push({bpm:peak.bpm,concentration,wave:x.map(v=>(v-xm)/amp)});
 }
 if(results.length<2)return fail("Weak or inconsistent pulse signal");
 let pairs=[];for(let i=0;i<results.length;i++)for(let k=i+1;k<results.length;k++)if(Math.abs(results[i].bpm-results[k].bpm)<=5)pairs.push([results[i],results[k]]);
 if(!pairs.length)return fail("Pulse regions disagree");
 pairs.sort((a,b)=>b[0].concentration+b[1].concentration-a[0].concentration-a[1].concentration);
 let best=pairs[0];if(results.length===3&&results.every(r=>Math.abs(r.bpm-mean(best.map(v=>v.bpm)))<=5))best=results;
 const bpm=Math.round(mean(best.map(v=>v.bpm)));
 // Reject a plausible pulse when a spatially separate reference contains a strong periodic artefact.
 const bgAvailable=bg.every(v=>v!==null&&v.length>=2&&v.length===bg[0].length);
 if(!bgAvailable&&samples.some(v=>v.bg!==undefined))return fail('Background reference incomplete');
 if(bgAvailable)for(let patch=0;patch<bg[0].length;patch++){
  const series=bg.map(v=>v[patch]);const m=[0,1,2].map(c=>mean(series.map(v=>v[c])));
  if(m.every(v=>v>8)){
   const signals=[series.map(v=>(v[0]/m[0]+v[1]/m[1]+v[2]/m[2])/3-1),series.map(v=>v[1]/m[1]-v[2]/m[2]),series.map(v=>v[1]/m[1]+v[2]/m[2]-2*v[0]/m[0])];
   for(const signal of signals){
    const avg=mean(signal),slope=signal.reduce((s,v,i)=>s+(i-(N-1)/2)*(v-avg),0)/(N*(N*N-1)/12);
    const x=signal.map((v,i)=>v-avg-slope*(i-(N-1)/2));
    if(sd(x)<.00035)continue;
    const z=x.map((v,i)=>v*(.5-.5*Math.cos(2*Math.PI*i/(N-1))));
    const powers=spectrum(z).map(v=>({f:v.bpm,p:v.p}));
    const p=powers.reduce((a,b)=>b.p>a.p?b:a),total=powers.reduce((s,v)=>s+v.p,0),local=powers.filter(v=>Math.abs(v.f-p.f)<=band).reduce((s,v)=>s+v.p,0)/Math.max(total,1e-12);
    if(Math.abs(p.f-bpm)<=5&&local>.45)return fail("Background has matching periodic interference");
   }
  }
 }
 return {ok:true,bpm,regions:best.length,quality:Math.round(mean(best.map(v=>v.concentration))*100),background_checked:bgAvailable,window_seconds:seconds,wave:best[0].wave.slice(-160)};
}
function simulate(bpm,mode="clean"){
 return Array.from({length:540},(_,i)=>{let t=i/25+.003*Math.sin(i*1.4), rgb=Array.from({length:3},(_,r)=>{let p=mode==="flat"?0:Math.sin(2*Math.PI*(mode==="disagree"?[65,112,157][r]:bpm)/60*t+.2*r);return [135*(1+.001*p),105*(1+.004*p),80*(1+.0007*p)].map((v,c)=>v+.02*Math.sin(i*2.13+r+c));});return {t,rgb,motion:mode==="motion"?.1:0,light:0,clip:0};});
}

const median=a=>{const s=a.slice().sort((x,y)=>x-y);return s.length?(s[s.length>>1]+s[(s.length-1)>>1])/2:0};
const mad=(a,m)=>median(a.map(v=>Math.abs(v-m)));
function intersects(a,b){return a[0]<b[0]+b[2]&&a[0]+a[2]>b[0]&&a[1]<b[1]+b[3]&&a[1]+a[3]>b[1]}
function exclusion(b){const [x,y,w,h]=b;return [x-w*.35,y-h*.32,w*1.70,h*2.4]}
function patchRGB(image,r){
 const [x,y,w,h]=r,vals=[];let total=0;
 for(let j=y;j<y+h;j+=3)for(let i=x;i<x+w;i+=3){const k=(j*W+i)*4,p=[image[k],image[k+1],image[k+2]];total++;if(p.every(v=>v>10&&v<245))vals.push(p)}
 if(vals.length<.85*total||vals.length<25)return null;
 const l=vals.map(p=>(p[0]+p[1]+p[2])/3),m=median(l);if(mad(l,m)>18)return null;
 const rgb=[0,1,2].map(c=>vals.reduce((s,p)=>s+p[c],0)/vals.length);return {rgb,score:mad(l,m)};
}
function selectPatches(image,b,extent){
 const [dx,dy,dw,dh]=extent,ex=exclusion(b),size=Math.max(18,Math.min(34,Math.floor(Math.min(dw,dh)*.10))),candidates=[];
 for(let y=Math.ceil(dy)+4;y+size<dy+dh-4;y+=size+8)for(let x=Math.ceil(dx)+4;x+size<dx+dw-4;x+=size+8){
  const r=[x,y,size,size];if(intersects(r,ex))continue;const p=patchRGB(image,r);if(p)candidates.push({r,score:p.score});
 }
 candidates.sort((a,b)=>a.score-b.score);const chosen=[];
 for(const p of candidates){if(chosen.every(q=>Math.hypot(q[0]-p.r[0],q[1]-p.r[1])>=size*2))chosen.push(p.r);if(chosen.length===4)break}
 return chosen.length>=2?chosen:null;
}
function backgroundRef(image,b,patches){
 if(!patches||patches.length<2)return null;const ex=exclusion(b);if(patches.some(r=>intersects(r,ex)))return null;
 const vals=patches.map(r=>patchRGB(image,r));if(vals.some(v=>!v))return null;return vals.map(v=>v.rgb);
}

function iou(a,b){const w=Math.max(0,Math.min(a[0]+a[2],b[0]+b[2])-Math.max(a[0],b[0])),h=Math.max(0,Math.min(a[1]+a[3],b[1]+b[3])-Math.max(a[1],b[1]));return w*h/Math.max(1,a[2]*a[3]+b[2]*b[3]-w*h)}
function forehead(b){const [x,y,w,h]=b;return [Math.round(x+.28*w),Math.round(y+.16*h),Math.round(.44*w),Math.round(.17*h)]}
function foreheadSample(image,r,model){
 const [x,y,w,h]=r;if(x<1||y<1||x+w>=W||y+h>=H||w<25||h<10)return null;
 const cells=[[],[],[]],all=[];let total=0,clipped=0;
 for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){
  const xx=(i+.5-x-w/2)/(w/2),yy=(j+.5-y-h/2)/(h/2);if(xx*xx+yy*yy>1)continue;
  total++;const k=(j*W+i)*4,R=image[k],G=image[k+1],B=image[k+2],s=R+G+B,L=s/3;
  if(L<10||Math.max(R,G,B)>=248){clipped++;continue}
  const p={rgb:[R,G,B],l:L,u:R/s,v:G/s,sat:(Math.max(R,G,B)-Math.min(R,G,B))/Math.max(R,G,B,1),cell:Math.min(2,Math.floor((i-x)*3/w))};all.push(p)
 }
 if(all.length<.65*total)return null;
 const mu=median(all.map(p=>p.u)),mv=median(all.map(p=>p.v)),ml=median(all.map(p=>p.l)),ms=median(all.map(p=>p.sat));
 const du=mad(all.map(p=>p.u),mu),dv=mad(all.map(p=>p.v),mv),dl=mad(all.map(p=>p.l),ml);
 const ref=model||{u:mu,v:mv};
 for(const p of all){if(Math.abs(p.u-mu)>Math.min(.04,Math.max(.012,3*du))||Math.abs(p.v-mv)>Math.min(.035,Math.max(.012,3*dv))||Math.abs(p.u-ref.u)>.035||Math.abs(p.v-ref.v)>.030||Math.abs(p.l-ml)>Math.max(16,3.5*dl)||(p.l>ml+Math.max(18,2.5*dl)&&p.sat<ms*.55))continue;cells[p.cell].push(p)}
 const n=cells.reduce((s,c)=>s+c.length,0);if(n<.62*total||cells.some(c=>c.length<20)||Math.hypot(du,dv)>.035||clipped/total>.20)return null;
 const rgb=cells.map(c=>[0,1,2].map(k=>c.reduce((s,p)=>s+p.rgb[k],0)/c.length));
 return {rgb,raw:[0,1,2].map(k=>rgb.reduce((s,p)=>s+p[k],0)/3),model:ref,coverage:n/total,clip:clipped/total};
}
let cv,cc,buffer=[],previous=null,model=null,patches=null,lastPatch=-Infinity,lastT=-Infinity,lastEstimate=-Infinity,confirmed=null,bpm=null,diag='',lastPoint=null,lastGeometryT=-Infinity,lastAccepted=-Infinity,readingQuality=0,readingWindow=0,lastBpmT=-Infinity;
function clearSignal(reason,retainPatches=false){buffer=[];previous=null;model=null;if(!retainPatches){patches=null;lastPatch=-Infinity}confirmed=null;bpm=null;readingQuality=0;readingWindow=0;lastBpmT=-Infinity;lastAccepted=-Infinity;diag=reason}
function reset(){clearSignal('Searching');lastT=-Infinity;lastEstimate=-Infinity;lastPoint=null;lastGeometryT=-Infinity}
function result(t,point=null,raw=null,valid=false){return {type:'frame',t,point,raw,bpm:valid&&t-lastBpmT<=2?bpm:null,valid,quality:readingQuality,window_seconds:readingWindow,reason:diag}}
function skip(t,reason,p=null,raw=null){if(t-lastAccepted>.25)clearSignal(reason,true);else diag=reason;return result(t,p,raw,false)}
function process(image,t,bounds,g){
 if(t-lastT>.25&&Number.isFinite(lastT))clearSignal('Sampling gap',true);lastT=t;
 if(!g||!g.point||t-g.t>.24||g.t>t+.04){lastPoint=null;return skip(t,'Waiting for fresh landmarks')}
 const p=g.point,fw=Math.round(g.width),fh=Math.round(g.height),roi=[Math.round(p[0]-fw/2),Math.round(p[1]-fh/2),fw,fh];
 let movement=0;if(lastPoint&&g.t!==lastGeometryT)movement=Math.hypot(p[0]-lastPoint[0],p[1]-lastPoint[1])/Math.max(g.box[2],1);
 lastPoint=p;lastGeometryT=g.t;
 if(movement>.025)clearSignal('Forehead moving',true);
 const m=foreheadSample(image,roi,model);
 if(!m)return skip(t,'Forehead pixels rejected',p);
 if(!model)model=m.model;
 if(!patches&&t-lastPatch>=.8){lastPatch=t;patches=selectPatches(image,g.box,bounds)}
 const bg=backgroundRef(image,g.box,patches);
 if(!bg){const retryAt=lastPatch;clearSignal('Background unavailable');lastPatch=retryAt;return result(t,p,m.raw)}
 const lum=m.raw.reduce((s,v)=>s+v,0)/3,norm=m.rgb.map(p=>p.reduce((s,v)=>s+v,0)/3/Math.max(lum,1));
 let motion=0,light=0,bgChange=0;
 if(previous){motion=norm.reduce((s,v,i)=>s+Math.abs(v-previous.norm[i]),0)/3;light=Math.abs(lum-previous.lum)/Math.max(previous.lum,1);bgChange=Math.max(...bg.map((p,i)=>Math.max(...p.map((v,c)=>Math.abs(v-previous.bg[i][c])/Math.max(previous.bg[i][c],10)))))}
 previous={norm,lum,bg};
 if(motion>.10||light>.10||bgChange>.09||movement>.025){clearSignal('Motion or background changed',bgChange<=.09);return result(t,p,m.raw)}
 if(t-lastAccepted>.25&&Number.isFinite(lastAccepted)){buffer=[];confirmed=null;bpm=null;lastBpmT=-Infinity}lastAccepted=t;
 buffer.push({t,rgb:m.rgb,bg,motion:Math.max(motion,movement),light,bgChange,clip:m.clip});while(buffer.length&&buffer[0].t<t-20)buffer.shift();
 const duration=t-buffer[0].t;diag='Collecting '+Math.min(10,Math.floor(duration))+'/10 s';
 if(duration>=10&&t-lastEstimate>=1){
  lastEstimate=t;const r=estimate(buffer,duration>=15?15:10);
  if(!r.ok){bpm=null;confirmed=null;lastBpmT=-Infinity;diag=r.reason}
  else if(confirmed!==null&&Math.abs(r.bpm-confirmed)<=6){bpm=r.bpm;confirmed=r.bpm;lastBpmT=t;readingQuality=r.quality;readingWindow=r.window_seconds;diag='Live pulse estimate'}
  else{bpm=null;confirmed=r.bpm;diag='Verifying pulse'}
 }
 if(bpm!==null&&t-lastBpmT<=2)diag='Live pulse estimate';
 return result(t,p,m.raw,true)
}
if(typeof self!=='undefined'&&typeof importScripts==='function'){
 try{
  cv=new OffscreenCanvas(W,H);cc=cv.getContext('2d',{willReadFrequently:true});self.postMessage({type:'ready'});
  self.onmessage=e=>{const q=e.data;if(q.type==='reset'){reset();return}if(q.type!=='frame')return;
   const bm=q.bitmap;try{
    const a=bm.width/bm.height,dw=a>=W/H?W:H*a,dh=a>=W/H?W/a:H,dx=(W-dw)/2,dy=(H-dh)/2,bounds=[dx,dy,dw,dh];
    cc.fillStyle='#000';cc.fillRect(0,0,W,H);cc.save();if(q.mirror){cc.translate(W,0);cc.scale(-1,1)}cc.drawImage(bm,dx,dy,dw,dh);cc.restore();
    const pixels=cc.getImageData(0,0,W,H).data;self.postMessage({...process(pixels,q.t,bounds,q.geometry),id:q.id});
   }catch(err){reset();self.postMessage({type:'frame',id:q.id,t:q.t,point:null,raw:null,bpm:null,valid:false,reason:String(err.message)})}finally{bm.close()}
  };
 }catch(err){self.postMessage({type:'fatal',reason:String(err.message)})}
}
