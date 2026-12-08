'use strict';
let model=null,cv=null,ctx=null,lastTime=-1;
async function init(){
 try{
  importScripts('./landmark-assets/vision.js');
  cv=new OffscreenCanvas(320,240);ctx=cv.getContext('2d',{willReadFrequently:true});
  const root=new URL('./landmark-assets/',self.location.href).href;
  const files=await MPVision.FilesetResolver.forVisionTasks(root+'wasm');
  model=await MPVision.FaceLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:root+'face_landmarker.task',delegate:'CPU'},runningMode:'VIDEO',numFaces:1,minFaceDetectionConfidence:.55,minFacePresenceConfidence:.55,minTrackingConfidence:.55,outputFaceBlendshapes:false,outputFacialTransformationMatrixes:false,canvas:new OffscreenCanvas(320,240)});
  self.postMessage({type:'ready'});
 }catch(e){self.postMessage({type:'fatal',reason:String(e.message||e)})}
}
function geometry(l){
 if(!l||l.length<468)return null;
 // Mid-forehead between upper facial oval (10) and glabella (9).
 const a=l[10],b=l[9],left=l[103],right=l[332];
 const p=[(.48*a.x+.52*b.x)*320,(.48*a.y+.52*b.y)*240];
 const w=Math.hypot((left.x-right.x)*320,(left.y-right.y)*240);
 const xs=l.slice(0,468).map(v=>v.x*320),ys=l.slice(0,468).map(v=>v.y*240);
 const box=[Math.min(...xs),Math.min(...ys),Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys)];
 if(!p.every(Number.isFinite)||!Number.isFinite(w)||w<18||box[2]<45||box[3]<45||p[0]<0||p[0]>=320||p[1]<0||p[1]>=240)return null;
 return {point:p,box,width:Math.max(25,Math.min(box[2]*.40,w*.65)),height:Math.max(10,Math.min(box[3]*.15,Math.hypot((a.x-b.x)*320,(a.y-b.y)*240)*.48))};
}
self.onmessage=e=>{
 const q=e.data;if(q.type!=='frame')return;
 const bm=q.bitmap;
 try{
  if(!model)return;
  const a=bm.width/bm.height,dw=a>=4/3?320:240*a,dh=a>=4/3?320/a:240,dx=(320-dw)/2,dy=(240-dh)/2;
  ctx.fillStyle='#000';ctx.fillRect(0,0,320,240);ctx.save();if(q.mirror){ctx.translate(320,0);ctx.scale(-1,1)}ctx.drawImage(bm,dx,dy,dw,dh);ctx.restore();
  const ts=Math.max(lastTime+1,q.t*1000);lastTime=ts;
  const r=model.detectForVideo(cv,ts);const g=geometry(r.faceLandmarks?.[0]);
  self.postMessage({type:'landmark',id:q.id,t:q.t,geometry:g});
 }catch(e){self.postMessage({type:'landmark',id:q.id,t:q.t,geometry:null,error:String(e.message||e)})}finally{bm.close()}
};
init();
