// Einzelteile prüfen: jedes Modell zerlegen, Teile färben, speichern, zurücklesen: node parts.mjs CARMENU_AU426.kzb …
import fs from 'node:fs'; import vm from 'node:vm';
const D=new URL('..',import.meta.url).pathname;
vm.runInThisContext(['vendor/fflate.js','src/png.js','src/kzb.js','src/scene.js','src/panels.js','src/parts.js'].map(f=>fs.readFileSync(D+f,'utf8')).join('\n;\n')+';globalThis.X={Kzb,Model,split,applyParts,readParts,PANELS,GROUPS}');
const {Kzb,Model,split,applyParts,readParts,GROUPS}=globalThis.X; let bad=0; const ok=(c,m)=>{if(!c){bad++;console.log('FEHLER',m)}}, keys=new Map();
for(const file of process.argv.slice(2)){
  const n=file.match(/AU\d{3}(_9)?/)[0], k=new Kzb(new Uint8Array(fs.readFileSync(file)),n), M=split(new Model(k),n.slice(0,5));
  const same=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
  ok(same(k.restructure([],new Map()).b,k.b),n+': neu aufgebaut, aber nicht bytegleich');
  ok(M.byKey.size===M.items.length,n+': doppelte Teilenamen'); ok(!M.items.some(q=>/\?/.test(q.name)),n+': Teil ohne Namen'); ok([...M.mirrorBy.values()].every(q=>q.src),n+': Spiegelstück ohne Autoteil'); ok(M.items.every(q=>GROUPS.includes(q.group)),n+': Gruppe');
  if(n.endsWith('_9'))ok(keys.get(n.slice(0,5))===[...M.byKey.keys()].sort().join(),n+': andere Teile als '+n.slice(0,5)); keys.set(n,[...M.byKey.keys()].sort().join());
  const run=(name,pick,base=[])=>{
    const vals=new Map(base); M.items.forEach((q,i)=>{const c=pick(q,i); if(c)for(const p of ['Ambient','Diffuse'])if(k.floats(q.mat,p))vals.set(q.key+'|'+p,[...c,1])});
    const r=applyParts(M,vals), b=r.k.build(new Map(),r.values), o=new Kzb(b.bytes,n), back=readParts(M,o); let d=0;
    for(const q of M.items)for(const p of ['Ambient','Diffuse','SpecularColor']){const want=vals.get(q.key+'|'+p)||vals.get(q.mat+'|'+p)||k.floats(q.mat,p); if(!want)continue; const got=back.values.get(q.key+'|'+p)||o.floats(q.mat,p); if(!got||want.some((x,i)=>Math.fround(x)!==got[i]))d++}
    ok(!d,`${n} ${name}: ${d} Werte falsch zurückgelesen`); {const m2=split(new Model(o),n.slice(0,5));const red=[...M.mirrorBy.values()].filter(q=>q.src&&vals.has(q.src.key+'|Ambient'));ok(!red.length||o.files.length>k.files.length||r.values.size,`${n} ${name}: Spiegelbild`);}
    ok(!back.miss.length,`${n} ${name}: Teile nicht wiedergefunden`); split(new Model(o),n.slice(0,5));
    console.log(n,name,'·',M.items.length,'Teile · neue Materialien',r.added,'· größer um',b.bytes.length-k.b.length,'Bytes');
  };
  run('eine Tür',q=>q.name.startsWith('Tür')&&q.side>0&&q.group==='Karosserie'?[.9,0,0]:null);
  run('Scheinwerfer',q=>q.group==='Scheinwerfer'?[0,.8,0]:null);
  const lack=M.items.find(q=>q.name==='Motorhaube').mat; run('Material grün, Haube rot',q=>q.name==='Motorhaube'?[1,0,0]:null,[[lack+'|Ambient',[0,1,0,1]]]);
  run('alles bunt',(q,i)=>[((i*7)%97)/97,((i*13)%89)/89,((i*29)%83)/83]);
}
console.log(bad?bad+' Fehler':'alles ok'); process.exit(bad?1:0);
