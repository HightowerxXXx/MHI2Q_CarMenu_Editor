# Kontaktbogen aller Menüs mit Chrome zeichnen: python3 render.py datei.kzb aus.png [ids…]
import sys,os,base64,json,io
from playwright.sync_api import sync_playwright
from PIL import Image,ImageDraw
D=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src=''.join(open(D+'/'+f).read()+'\n;\n' for f in ['vendor/fflate.js','src/png.js','src/kzb.js','src/scene.js'])
html='<canvas id=c width=1024 height=480></canvas><script>'+src.replace('</script','<\\/script')+'''
let M,st,look;function boot(b64){const b=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));const k=new Kzb(b);M=new Model(k);st=new Stage(c);const ch=new Map();look={id:'o',stamp:()=>0,value:(p,n)=>k.floats(p,n),image:(p)=>{if(!ch.has(p))ch.set(p,readPng(k.body(p)));return ch.get(p)}};return M.menus.map(m=>[m.id,m.label,m.overlays.map(l=>l.name+(l.rhd?'*':''))])}
function shot(i,o){st.draw(M,look,M.menus[i],{overlay:true,car:true,floor:true,mask:true,...o});return c.toDataURL('image/png').split(',')[1]}</script>'''
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'])
    g=b.new_page(); g.on('console',lambda m:print('konsole',m.text)); g.on('pageerror',lambda e:print('FEHLER',e)); g.set_content(html)
    menus=g.evaluate('boot',base64.b64encode(open(sys.argv[1],'rb').read()).decode()); print(json.dumps(menus,ensure_ascii=False))
    sel=[i for i,m in enumerate(menus) if len(sys.argv)<4 or m[0] in sys.argv[3:]]
    im=[(menus[i][1],Image.open(io.BytesIO(base64.b64decode(g.evaluate('i=>shot(i,{})',i)))).convert('RGB')) for i in sel]
    b.close()
cols=1 if len(im)<3 else 4; w,h=(1024,480) if cols==1 else (480,225)
S=Image.new('RGB',(cols*w,-(-len(im)//cols)*(h+18)),(60,60,60)); d=ImageDraw.Draw(S)
for n,(t,x) in enumerate(im): X,Y=n%cols*w,n//cols*(h+18); S.paste(x.resize((w,h),Image.LANCZOS),(X,Y+18)); d.text((X+4,Y+3),t,fill='white')
S.save(sys.argv[2])
