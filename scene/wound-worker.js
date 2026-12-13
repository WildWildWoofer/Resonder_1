'use strict';
// Scene Lab research-only candidate crop classification; no healthy class and no bleeding diagnosis.
let session=null,config=null,canvas=null,ctx=null;
function cropBox(box,w,h){const [x,y,bw,bh]=box;const side=Math.min(w,h,Math.max(32,2.5*Math.max(bw,bh)));return [Math.max(0,Math.min(w-side,x+bw/2-side/2)),Math.max(0,Math.min(h-side,y+bh/2-side/2)),side,side]}
function topClass(values,labels){if(values.length!==labels.length||values.some(x=>!Number.isFinite(x)))throw Error('Unexpected class output');let scores=Array.from(values);const sum=scores.reduce((a,b)=>a+b,0);if(scores.some(v=>v<0||v>1)||Math.abs(sum-1)>.02){const max=Math.max(...scores);scores=scores.map(v=>Math.exp(v-max));const z=scores.reduce((a,b)=>a+b,0);scores=scores.map(v=>v/z)}const i=scores.indexOf(Math.max(...scores));return {label:labels[i],score:scores[i]}}
async function init(){
 try{
  config=await fetch('./yolo-assets/model.json').then(r=>{if(!r.ok)throw Error('Model manifest unavailable');return r.json()});
  if(config.labels.length!==3||!config.labels.every(x=>['wound','burn','contusion'].includes(x)))throw Error('Unexpected model labels');
  importScripts('./yolo-assets/ort.min.js');ort.env.wasm.numThreads=1;ort.env.wasm.wasmPaths=new URL('./yolo-assets/',self.location.href).href;
  session=await ort.InferenceSession.create('./yolo-assets/wound.onnx',{executionProviders:['wasm'],graphOptimizationLevel:'all'});
  canvas=new OffscreenCanvas(config.size,config.size);ctx=canvas.getContext('2d',{willReadFrequently:true});
  const warm=new ort.Tensor('float32',new Float32Array(3*config.size**2),[1,3,config.size,config.size]);const r=await session.run({[session.inputNames[0]]:warm});topClass(Array.from(r[session.outputNames[0]].data),config.labels);self.postMessage({type:'ready'});
 }catch(e){self.postMessage({type:'fatal',reason:String(e.message||e)})}
}
async function classify(q){
 const bm=q.bitmap;try{if(!session)throw Error('YOLO not ready');const a=bm.width/bm.height,dw=a>=4/3?320:240*a,dh=a>=4/3?320/a:240,dx=(320-dw)/2,dy=(240-dh)/2;
 const frame=new OffscreenCanvas(320,240),c=frame.getContext('2d');c.fillStyle='#000';c.fillRect(0,0,320,240);c.save();if(q.mirror){c.translate(320,0);c.scale(-1,1)}c.drawImage(bm,dx,dy,dw,dh);c.restore();
 const out=[],S=config.size,N=S*S;for(const box of q.boxes.slice(0,2)){
  const crop=cropBox(box,320,240);ctx.drawImage(frame,...crop,0,0,S,S);const data=ctx.getImageData(0,0,S,S).data,f=new Float32Array(3*N);for(let i=0;i<N;i++){f[i]=data[4*i]/255;f[i+N]=data[4*i+1]/255;f[i+2*N]=data[4*i+2]/255}
  const results=await session.run({[session.inputNames[0]]:new ort.Tensor('float32',f,[1,3,S,S])});out.push({box,...topClass(Array.from(results[session.outputNames[0]].data),config.labels)})
 }
 self.postMessage({type:'result',id:q.id,t:q.t,regions:out});
 }catch(e){self.postMessage({type:'error',id:q.id,reason:String(e.message||e)})}finally{bm.close()}}
if(typeof self!=='undefined'&&typeof importScripts==='function'){self.onmessage=e=>{if(e.data.type==='frame')classify(e.data)};init()}
