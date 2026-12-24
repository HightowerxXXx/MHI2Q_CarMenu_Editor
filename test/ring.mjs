// Ring-Autos prüfen: umfärben, einsetzen, zurücklesen: node ring.mjs ordner-mit-carmenu ordner-mit-mainwizard [ausgabe]
import fs from 'node:fs'; import vm from 'node:vm';
const D=new URL('..',import.meta.url).pathname, [C,R,Z]=process.argv.slice(2);
vm.runInThisContext(['vendor/fflate.js','src/png.js','src/kzb.js','src/scene.js','src/panels.js','src/parts.js','src/ringcams.js','src/ring.js'].map(f=>fs.readFileSync(D+f,'utf8')).join('\n;\n')+';globalThis.X={Kzb,Model,split,readPng,writePng,cksum,RINGS,RING_CAR,ringMap,ringPaint,ringPng}');
const {Kzb,Model,split,readPng,writePng,cksum,RINGS,RING_CAR,ringMap,ringPaint,ringPng}=globalThis.X; let bad=0; const ok=(c,m)=>{if(!c){bad++;console.log('FEHLER',m)}};
for(const n of Object.keys(RINGS)){
  const f=[`${R}/MAINWIZARD_${n}.kzb.bak`,`${R}/MAINWIZARD_${n}.kzb`].find(x=>fs.existsSync(x)); if(!f){console.log(n,'fehlt');continue}
  const k=new Kzb(new Uint8Array(fs.readFileSync(f)),n), p=k.files.map(x=>x.path).find(x=>RING_CAR.test(x)), im=readPng(k.body(p)); ok(cksum(k.body(p))===RINGS[n].ck,n+': nicht das Originalbild');
  const M=split(new Model(new Kzb(new Uint8Array(fs.readFileSync(`${C}/CARMENU_${n}.kzb`)),n)),n), map=ringMap(M,RINGS[n],im.w,im.h);
  // deckungsgleich? Autofläche des Modells gegen den undurchsichtigen Teil des Fotos
  let both=0,car=0; for(let y=0;y<im.h;y++)for(let x=0;x<im.w;x++){if(map.I[(y*4+2)*map.W+x*4+2]>0){car++; if(im.px[4*(y*im.w+x)+3]>200)both++;}} ok(both/car>.97,`${n}: Modell liegt neben dem Foto (${(100*both/car).toFixed(1)} %)`);
  ok(ringPaint(M,n,im,map,()=>null)===im,n+': ohne Farbe muss das Original bleiben');
  const lack=q=>/(CarLack_Shader|CarPaintMaterial)$/.test(q.mat)&&['Karosserie','Spiegel und Griffe'].includes(q.group), out=ringPaint(M,n,im,map,q=>q.name.startsWith('Tür ')||q.name==='Tür'?{c:[1,.75,0],gloss:1}:lack(q)?{c:[.06,.18,.48],gloss:1}:/Felge |Dachreling|Fensterleisten|Grillrahmen/.test(q.name)?{c:[.035,.035,.035],gloss:.6}:null);
  for(let i=0;i<out.px.length;i+=4)if(out.px[i+3]!==im.px[i+3]||Math.max(out.px[i],out.px[i+1],out.px[i+2])>out.px[i+3]){ok(0,n+': Alpha verletzt');break}
  const {png,bits}=ringPng(out,k.file(p).room), r=k.build(new Map([[p,png]]),new Map()), b=new Kzb(r.bytes,n), q=readPng(b.body(p)); ok(r.grown===0,n+': Datei gewachsen'); ok(q.w===im.w&&q.h===im.h&&(bits<8||q.px.every((v,i)=>v===out.px[i])),n+': Bild falsch zurückgelesen');
  if(Z){const px=new Uint8Array(out.px);for(let i=0;i<px.length;i+=4){const a=px[i+3]/255;for(let c=0;c<3;c++)px[i+c]=Math.min(255,px[i+c]+(1-a)*18);px[i+3]=255}fs.writeFileSync(`${Z}/ring_${n}.png`,writePng(im.w,im.h,px,2))}
  console.log(n,`deckungsgleich ${(100*both/car).toFixed(1)} % · ${png.length} von ${k.file(p).room} Bytes · ${bits} Bit`);
}
console.log(bad?bad+' Fehler':'alles ok'); process.exit(bad?1:0);
