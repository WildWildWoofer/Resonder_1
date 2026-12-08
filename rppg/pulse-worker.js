'use strict';
const W=320,H=240,DW=160,DH=120;
function estimate(samples){
 const fs=20,N=400,win=32,regions=3,fail=reason=>({ok:false,reason});
 if(samples.length<2)return fail("Collecting frames");
 const end=samples.at(-1).t,start=end-(N-1)/fs;
 if(samples[0].t>start)return fail("Collecting 20 seconds");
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
 const sd=x=>Math.sqrt(mean(x.map(v=>(v-mean(x))**2)));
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
  const spec=[];
  for(let bpm=40;bpm<=190;bpm++){const omega=2*Math.PI*bpm/60/fs;let re=0,im=0;for(let i=0;i<N;i++){re+=z[i]*Math.cos(omega*i);im+=z[i]*Math.sin(omega*i)}spec.push({bpm,p:re*re+im*im});}
  const peak=spec.reduce((a,b)=>b.p>a.p?b:a),total=spec.reduce((a,b)=>a+b.p,0);
  const concentration=spec.filter(v=>Math.abs(v.bpm-peak.bpm)<=6).reduce((a,b)=>a+b.p,0)/Math.max(total,1e-12);
  const rival=spec.filter(v=>Math.abs(v.bpm-peak.bpm)>9).reduce((a,b)=>Math.max(a,b.p),0);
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
    const powers=[];for(let f=40;f<=190;f++){const w=2*Math.PI*f/60/fs;let re=0,im=0;for(let i=0;i<N;i++){re+=z[i]*Math.cos(w*i);im+=z[i]*Math.sin(w*i)}powers.push({f,p:re*re+im*im});}
    const p=powers.reduce((a,b)=>b.p>a.p?b:a),total=powers.reduce((s,v)=>s+v.p,0),local=powers.filter(v=>Math.abs(v.f-p.f)<=6).reduce((s,v)=>s+v.p,0)/Math.max(total,1e-12);
    if(Math.abs(p.f-bpm)<=5&&local>.45)return fail("Background has matching periodic interference");
   }
  }
 }
 return {ok:true,bpm,regions:best.length,quality:Math.round(mean(best.map(v=>v.concentration))*100),background_checked:bgAvailable,wave:best[0].wave.slice(-160)};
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
let cv,cc,search,sc,detector,face=null,rawFace=null,anchor=null,roi=null,model=null,patches=null,buffer=[],previous=null,lastDetect=-Infinity,lastSeen=-Infinity,lastEstimate=-Infinity,lastPatch=-Infinity,lastT=-Infinity,miss=0,stable=0,confirmed=null,bpm=null,diag='',lastReport=0;
function clearSignal(reason){buffer=[];previous=null;model=null;patches=null;lastPatch=-Infinity;confirmed=null;bpm=null;diag=reason}
function reset(reason='Searching'){face=null;rawFace=null;anchor=null;roi=null;stable=0;miss=0;lastDetect=-Infinity;lastSeen=-Infinity;lastEstimate=-Infinity;lastT=-Infinity;clearSignal(reason)}
function locate(pad,bounds){
 const pw=DW*pad,ph=DH*pad,px=(DW-pw)/2,py=(DH-ph)/2;
 sc.fillStyle='#111';sc.fillRect(0,0,DW,DH);sc.drawImage(cv,px,py,pw,ph);
 const [dx,dy,dw,dh]=bounds,rs=detector.detect(search,2,2).map(r=>[(r[0]-px)*W/pw,(r[1]-py)*H/ph,r[2]*W/pw,r[3]*H/ph]).filter(b=>b[2]>=45&&b[0]>=dx-4&&b[1]>=dy-4&&b[0]+b[2]<=dx+dw+4&&b[1]+b[3]<=dy+dh+4);
 const out=[];for(const b of rs.sort((a,b)=>b[2]*b[3]-a[2]*a[3]))if(!out.some(v=>iou(v,b)>.32))out.push(b);return out
}
function result(t,raw=null,valid=false){return {type:'frame',t,point:roi&&face?[roi[0]+roi[2]/2,roi[1]+roi[3]/2]:null,raw,bpm:valid?bpm:null,valid,reason:diag}}
function process(image,t,bounds,find){
 if(t-lastT>.35&&Number.isFinite(lastT))clearSignal('Frame gap');lastT=t;
 if(t-lastDetect>=.65){
  lastDetect=t;let found=find(1,bounds);if(!found.length)found=find(.72,bounds);
  if(found.length>1){reset('Multiple faces');lastDetect=t;return result(t)}
  if(found.length===1){
   const b=found[0],same=face&&iou(face,b)>.40;
   if(!same){face=b.slice();anchor=null;roi=null;stable=1;clearSignal('Acquiring forehead')}
   else{face=face.map((v,i)=>Math.abs(v-b[i])<Math.max(2,face[2]*.03)?v:v+.30*(b[i]-v));stable++}
   rawFace=b;miss=0;lastSeen=t;
  }else{miss++;if(miss>=2||t-lastSeen>1.4){reset('Searching for face');lastDetect=t;return result(t)}}
 }
 if(!face||stable<2||t-lastSeen>1.4){diag='Searching for face';return result(t)}
 if(anchor){const d=Math.hypot(face[0]-anchor[0],face[1]-anchor[1])/anchor[2],s=Math.abs(Math.log(face[2]/anchor[2]));if(d>.075||s>.09){anchor=null;roi=null;clearSignal('Forehead moved')}}
 if(!anchor){anchor=face.slice();roi=forehead(anchor)}
 // Avoid stale sampling if the raw detector position suddenly moves away from the locked area.
 if(rawFace&&Math.hypot(rawFace[0]-anchor[0],rawFace[1]-anchor[1])/anchor[2]>.18){anchor=null;roi=null;clearSignal('Face moving');return result(t)}
 const m=foreheadSample(image,roi,model);
 if(!m){clearSignal('Forehead signal weak');return result(t)}
 if(!model)model=m.model;
 if(!patches&&t-lastPatch>=.8){lastPatch=t;patches=selectPatches(image,face,bounds)}
 const bg=backgroundRef(image,rawFace||face,patches);
 if(!bg){buffer=[];previous=null;confirmed=null;bpm=null;patches=null;diag='Background unavailable';return result(t,m.raw,false)}
 const lum=m.raw.reduce((s,v)=>s+v,0)/3,norm=m.rgb.map(p=>p.reduce((s,v)=>s+v,0)/3/Math.max(lum,1));
 let motion=0,light=0,bgChange=0;
 if(previous){motion=norm.reduce((s,v,i)=>s+Math.abs(v-previous.norm[i]),0)/3;light=Math.abs(lum-previous.lum)/Math.max(previous.lum,1);bgChange=Math.max(...bg.map((p,i)=>Math.max(...p.map((v,c)=>Math.abs(v-previous.bg[i][c])/Math.max(previous.bg[i][c],10)))));}
 previous={norm,lum,bg};
 if(motion>.10||light>.10||bgChange>.09){clearSignal('Motion or background changed');return result(t,m.raw,false)}
 buffer.push({t,rgb:m.rgb,bg,motion,light,bgChange,clip:m.clip});while(buffer.length&&buffer[0].t<t-24)buffer.shift();
 const duration=t-buffer[0].t;diag='Collecting '+Math.min(20,Math.floor(duration))+'/20 s';
 if(duration>=20&&t-lastEstimate>=1.25){
  lastEstimate=t;const r=estimate(buffer);
  if(!r.ok){bpm=null;confirmed=null;diag=r.reason}
  else if(confirmed!==null&&Math.abs(r.bpm-confirmed)<=5){bpm=r.bpm;confirmed=r.bpm;diag='Signal accepted'}
  else{bpm=null;confirmed=r.bpm;diag='Verifying pulse'}
 }
 if(bpm!==null)diag='Signal accepted';
 return result(t,m.raw,true)
}
if(typeof self!=='undefined'&&typeof importScripts==='function'){
 try{
  self.document={createElement:()=>new OffscreenCanvas(1,1)};
  importScripts('./vendor/objectdetect.js','./vendor/frontalface.js');
  cv=new OffscreenCanvas(W,H);cc=cv.getContext('2d',{willReadFrequently:true});search=new OffscreenCanvas(DW,DH);sc=search.getContext('2d',{willReadFrequently:true});
  detector=new objectdetect.detector(DW,DH,1.18,objectdetect.frontalface);
  self.postMessage({type:'ready'});
  self.onmessage=e=>{const q=e.data;if(q.type==='reset'){reset();return}if(q.type!=='frame')return;
   const bm=q.bitmap;try{
    const a=bm.width/bm.height,dw=a>=W/H?W:H*a,dh=a>=W/H?W/a:H,dx=(W-dw)/2,dy=(H-dh)/2,bounds=[dx,dy,dw,dh];
    cc.fillStyle='#000';cc.fillRect(0,0,W,H);cc.save();if(q.mirror){cc.translate(W,0);cc.scale(-1,1)}cc.drawImage(bm,dx,dy,dw,dh);cc.restore();const pixels=cc.getImageData(0,0,W,H).data;
    self.postMessage({...process(pixels,q.t,bounds,locate),id:q.id});
   }catch(err){reset('Processing error');self.postMessage({type:'frame',id:q.id,t:q.t,point:null,raw:null,bpm:null,valid:false,reason:String(err.message)})}finally{bm.close()}
  };
 }catch(err){self.postMessage({type:'fatal',reason:String(err.message)})}
}
