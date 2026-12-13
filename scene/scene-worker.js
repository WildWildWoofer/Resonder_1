'use strict';
// Scene Lab: person segmentation + experimental red-region candidates. Not a blood detector.
const W=320,H=240;
function redRegions(pixels,mask,mw,mh,bounds=[0,0,W,H]){
 if(!mask||mw<1||mh<1)return [];
 const flags=new Uint8Array(W*H),seen=new Uint8Array(W*H),out=[];
 const [bx,by,bw,bh]=bounds;
 for(let y=Math.max(1,Math.ceil(by));y<Math.min(H-1,by+bh);y++)for(let x=Math.max(1,Math.ceil(bx));x<Math.min(W-1,bx+bw);x++){
  const i=y*W+x,k=i*4,m=mask[Math.min(mh-1,Math.floor(y*mh/H))*mw+Math.min(mw-1,Math.floor(x*mw/W))];
  if(m<.75)continue;
  const r=pixels[k],g=pixels[k+1],b=pixels[k+2],sum=r+g+b;
  if(r>=45&&r-g>=24&&r-b>=15&&r/(sum||1)>.49&&r/Math.max(g,1)>1.55&&r/Math.max(b,1)>1.28)flags[i]=1;
 }
 for(let i=0;i<flags.length;i++){if(!flags[i]||seen[i])continue;const q=[i];seen[i]=1;let x0=W,y0=H,x1=0,y1=0;
  for(let j=0;j<q.length;j++){const n=q[j],x=n%W,y=Math.floor(n/W);x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const xx=x+dx,yy=y+dy;if(xx<0||xx>=W||yy<0||yy>=H)continue;const v=yy*W+xx;if(flags[v]&&!seen[v]){seen[v]=1;q.push(v)}}}
  if(q.length>=36&&x1-x0>=4&&y1-y0>=4)out.push({box:[x0,y0,x1-x0+1,y1-y0+1],area:q.length});
 }
 return out.sort((a,b)=>b.area-a.area).slice(0,8);
}
function faceGeometry(l){
 if(!l||l.length<468)return null;
 const a=l[10],b=l[9],left=l[103],right=l[332],p=[(.48*a.x+.52*b.x)*W,(.48*a.y+.52*b.y)*H];
 const w=Math.hypot((left.x-right.x)*W,(left.y-right.y)*H);
 const xs=l.slice(0,468).map(v=>v.x*W),ys=l.slice(0,468).map(v=>v.y*H),box=[Math.min(...xs),Math.min(...ys),Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys)];
 if(!p.every(Number.isFinite)||!Number.isFinite(w)||w<18||box[2]<45||box[3]<45||p[0]<0||p[0]>=W||p[1]<0||p[1]>=H)return null;
 return {point:p,box,width:Math.max(25,Math.min(box[2]*.40,w*.65)),height:Math.max(10,Math.min(box[3]*.15,Math.hypot((a.x-b.x)*W,(a.y-b.y)*H)*.48)),nose:[l[1].x*W,l[1].y*H]};
}
function maskBox(mask,mw,mh){let x0=mw,y0=mh,x1=-1,y1=-1,n=0;for(let y=0;y<mh;y++)for(let x=0;x<mw;x++){if(mask[y*mw+x]>=.75){n++;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}}return n>=mw*mh*.005?[x0/mw*W,y0/mh*H,(x1-x0+1)/mw*W,(y1-y0+1)/mh*H]:null}
function matchFace(g,poses){if(!g||poses.length>1)return false;if(!poses.length)return true;const p=poses[0];if(!p.nose||p.nose.visibility<.5)return false;const d=Math.hypot(g.nose[0]-p.nose.x*W,g.nose[1]-p.nose.y*H);return d<Math.max(18,.65*g.box[2]);}
let face=null,pose=null,cv=null,ctx=null,last=-1,lastPose=-Infinity,people=[],poseError='';
async function init(){try{
 importScripts('../rppg/landmark-assets/vision.js');cv=new OffscreenCanvas(W,H);ctx=cv.getContext('2d',{willReadFrequently:true});
 const root=new URL('../rppg/landmark-assets/',self.location.href).href,files=await MPVision.FilesetResolver.forVisionTasks(root+'wasm');
 face=await MPVision.FaceLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:root+'face_landmarker.task',delegate:'CPU'},runningMode:'VIDEO',numFaces:2,minFaceDetectionConfidence:.55,minFacePresenceConfidence:.55,minTrackingConfidence:.55,canvas:new OffscreenCanvas(W,H)});
 self.postMessage({type:'face-ready'});
 try{pose=await MPVision.PoseLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:root+'pose_landmarker_lite.task',delegate:'CPU'},runningMode:'VIDEO',numPoses:2,minPoseDetectionConfidence:.5,minPosePresenceConfidence:.5,minTrackingConfidence:.5,outputSegmentationMasks:true,canvas:new OffscreenCanvas(W,H)});self.postMessage({type:'ready'})}catch(e){poseError=String(e.message||e);self.postMessage({type:'ready',warning:'Body model unavailable: '+poseError})}
 }catch(e){self.postMessage({type:'fatal',reason:String(e.message||e)})}}
function process(q){
 const bm=q.bitmap,a=bm.width/bm.height,dw=a>=W/H?W:H*a,dh=a>=W/H?W/a:H,dx=(W-dw)/2,dy=(H-dh)/2;
 ctx.fillStyle='#000';ctx.fillRect(0,0,W,H);ctx.save();if(q.mirror){ctx.translate(W,0);ctx.scale(-1,1)}ctx.drawImage(bm,dx,dy,dw,dh);ctx.restore();
 const ts=Math.max(last+1,q.t*1000);last=ts;let poseUpdated=false;
 if(pose&&q.t-lastPose>=.32){lastPose=q.t;poseUpdated=true;people=[];
  const pixels=ctx.getImageData(0,0,W,H).data;
  pose.detectForVideo(cv,ts,r=>{for(let i=0;i<(r.landmarks||[]).length;i++){const l=r.landmarks[i],m=r.segmentationMasks?.[i];if(!m)continue;const mask=m.getAsFloat32Array(),box=maskBox(mask,m.width,m.height);if(!box)continue;people.push({box,nose:l[0],red:redRegions(pixels,mask,m.width,m.height,[dx,dy,dw,dh])})}});
 }
 const f=face.detectForVideo(cv,ts).faceLandmarks||[],g=f.length===1?faceGeometry(f[0]):null,geometry=matchFace(g,people)?g:null;
 self.postMessage({type:'frame',id:q.id,t:q.t,poseUpdated,poseT:lastPose,people,faces:f.length,geometry,poseAvailable:!!pose,warning:poseError});
}
if(typeof self!=='undefined'&&typeof importScripts==='function'){self.onmessage=e=>{const q=e.data;if(q.type!=='frame')return;try{if(face)process(q)}catch(err){people=[];self.postMessage({type:'frame',id:q.id,t:q.t,people:[],faces:0,geometry:null,error:String(err.message||err)})}finally{q.bitmap.close()}};init()}
