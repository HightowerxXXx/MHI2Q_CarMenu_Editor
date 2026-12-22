import fs from 'node:fs'; import vm from 'node:vm'; import {execFileSync} from 'node:child_process';
const D=new URL('..',import.meta.url).pathname;
const ctx=vm.createContext({console,Uint8Array,Uint32Array,Float32Array,DataView,Map,Set,Math});
vm.runInContext(fs.readFileSync(D+'vendor/fflate.js','utf8')+';'+fs.readFileSync(D+'src/png.js','utf8')+';'+fs.readFileSync(D+'src/kzb.js','utf8')+';globalThis.X={Kzb,readPng,writePng,checkPng,cksum,premultiply,unpremultiply,isPremultiplied}',ctx);
const X=ctx.X; let bad=0; const ok=(c,m)=>{if(!c){bad++;console.log('FEHLER',m)}};
for(const f of process.argv.slice(2)){
  const b=new Uint8Array(fs.readFileSync(f)), k=new X.Kzb(b,f); const cs=execFileSync('cksum',[f]).toString().split(' ')[0];
  ok(String(X.cksum(b))===cs,'cksum'); let ims=0,grow=[];
  const same=k.build(new Map(),new Map()); ok(same.cksum===X.cksum(b)||same.log.length,'unverändert != identisch'); if(same.log.length)console.log('korrigierte Längen:',same.log.length);
  const small=k.files.filter(e=>e.type===10&&e.size<200000); const edit=new Map();
  for(const e of k.files.filter(e=>e.type===10)){ ims++; const png=k.body(e.path); ok(!X.checkPng(png),e.path+X.checkPng(png)); }
  for(const e of small){ const p=X.readPng(k.body(e.path)); ok(p,'lesen '+e.path); if(!p)continue; const q=X.writePng(p.w,p.h,p.px,p.ct); ok(!X.checkPng(q),'crc'); const r=X.readPng(q); let d=0; for(let i=0;i<p.px.length;i++) if(p.px[i]!==r.px[i])d++; ok(!d,'pixel '+e.path); if(q.length>e.room)grow.push(e.path.split('/').pop()+' '+e.room+'->'+q.length); edit.set(e.path,q);}
  const t=Date.now(), r=k.build(edit,new Map()); 
  for(const e of k.files) if(e.type===500){const m=k.mesh(e.path); let s=m.parts.map(p=>p.mat.split('/').pop()+':'+p.idx.length); if(m.parts.some(p=>p.idx.some(i=>i>=m.count)))ok(0,'index '+e.path); if(f.includes('Original')&&!f.includes('_9'))console.log(e.path,m.count,s.join(' '))}
  console.log(f.split('/').slice(-2).join('/'),'Dateien',k.files.length,'Bilder',ims,'neu gepackt',edit.size,'zu groß:',grow.length,grow.slice(0,5),'gewachsen',r.grown);
}
console.log(bad?bad+' Fehler':'alles ok'); process.exit(bad?1:0);
