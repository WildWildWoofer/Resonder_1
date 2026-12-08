// Kokoro neural voice; all inference occurs in this worker.
let model=null, loading=null, latest=0, queued=null, running=false;
const send=(type,extra={})=>self.postMessage({type,...extra});
async function load(){
 if(model)return model;
 if(loading)return loading;
 loading=(async()=>{
  const {KokoroTTS}=await import('https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/+esm');
  const tts=await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX',{dtype:'q8',device:'wasm',progress_callback:p=>{if(p.status==='progress'&&Number.isFinite(p.progress))send('progress',{percent:Math.round(p.progress)})}});
  // Warm-up includes the selected voice asset; no user text leaves this worker for inference.
  await tts.generate('Ready.',{voice:'af_heart',speed:1.0});
  model=tts;send('ready');return model;
 })();
 try{return await loading}catch(e){loading=null;throw e}
}
function chunks(text){
 const sentences=text.match(/[^.!?]+(?:[.!?]+(?=\s|$)|$)|\S+/g)||[text];
 return sentences.flatMap(s=>{const parts=s.trim().split(/\s+/);const out=[];let line='';for(const word of parts){if(line.length+word.length>180&&line){out.push(line);line=''}line+=(line?' ':'')+word}if(line)out.push(line);return out}).filter(Boolean);
}
async function drain(){if(running)return;running=true;try{while(queued){const job=queued;queued=null;try{const tts=await load();if(job.id!==latest)continue;for(const part of chunks(job.text)){if(job.id!==latest)break;const raw=await tts.generate(part,{voice:'af_heart',speed:1.0});if(job.id!==latest)break;const pcm=new Float32Array(raw.audio);self.postMessage({type:'chunk',id:job.id,pcm,rate:raw.sampling_rate},[pcm.buffer])}if(job.id===latest)send('done',{id:job.id})}catch(e){if(job.id===latest)send('error',{id:job.id,message:String(e.message||e)})}}}finally{running=false;if(queued)drain()}}
self.onmessage=e=>{const m=e.data;if(m.type==='load'){load().catch(e=>send('error',{message:String(e.message||e)}));return}if(m.type==='cancel'){latest=m.id;queued=null;return}if(m.type==='speak'){latest=m.id;queued={id:m.id,text:String(m.text)};drain()}};
