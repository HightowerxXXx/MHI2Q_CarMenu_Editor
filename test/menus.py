# Menübilder folgen den Farben: python3 menus.py ordner-mit-originalen ausgabe [AU276,AU426,…]
import sys,os,io,re,base64,time,numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright
K,Z=sys.argv[1:3]; os.makedirs(Z,exist_ok=True); D=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AU=(sys.argv[3] if len(sys.argv)>3 else 'AU276,AU426,AU491,AU492,AU493,AU494,AU495,AU496,AU736').split(',')
bad=False
def soll(c,t):
    global bad; print('ok ' if c else 'FEHLER',t,flush=True); bad|=not c
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']); err=[]
    def page(f):
        g=b.new_context(viewport={'width':1500,'height':900},accept_downloads=True).new_page(); g.on('pageerror',lambda e:err.append(str(e))); g.goto('file://'+D+'/index.html'); g.set_input_files('#pick',f); g.wait_for_selector('#menu button',timeout=60000); return g
    def shot(g,m): g.locator('#menu button').filter(has_text=re.compile('^'+m+'$')).click(); g.wait_for_timeout(350); return np.array(Image.open(io.BytesIO(base64.b64decode(g.evaluate("document.querySelector('#cv').toDataURL().split(',')[1]")))).convert('RGB')).astype(int)
    mehr=lambda h,m:(np.abs(shot(h,m)-neu[m]).max(2)>12).mean()<0.0005
    for au in AU:
        src=f'{K}/CARMENU_{au}.kzb'; g=page(src); M=['Head-up-Display','Lenkradtaste','Lane Assist','ACC','Umluftautomatik','Ambientebeleuchtung: Farben','Fahrzeuginfo','pre sense','Side Assist','Wischerwechsel']; alt={m:shot(g,m) for m in M}
        g.click('[data-t=parts]'); g.click('#allpaint'); g.wait_for_timeout(1500); g.locator('#paint').evaluate("(e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}",'#0c2f8f')
        neu={m:shot(g,m) for m in M}; blau=lambda a,m:int(((a[...,2]>a[...,0]+25)&(np.abs(alt[m]-a).max(2)>8)).sum()); soll(all(blau(neu[m],m)>40 for m in M),f'{au} Menüs blau '+str([blau(neu[m],m) for m in M]))
        g.click('[data-t=menu]'); g.uncheck('#oAuto'); aus=shot(g,'Head-up-Display'); soll(np.abs(aus-neu['Head-up-Display']).max()>20,'Schalter aus ändert das Bild'); g.check('#oAuto'); soll(np.abs(shot(g,'Lane Assist')-neu['Lane Assist']).max()<=2,'Schalter wieder an')
        g.click('[data-t=save]'); t=time.time()
        with g.expect_download(timeout=120000) as d: g.locator('#pane button.main').click()
        out=f'{Z}/{d.value.suggested_filename}'; d.value.save_as(out); g.wait_for_function("document.querySelector('#toast').textContent.startsWith('Gespeichert')",timeout=60000); g.wait_for_timeout(300); x=g.locator('#pane .card').first.inner_text(); print('   ',round(time.time()-t,1),'s',os.path.getsize(src),'->',os.path.getsize(out),x.replace('\n',' | ')[:300])
        n=int(re.search(r'angepasst: (\d+)',x).group(1)); soll(n>5,f'{n} Menübilder angepasst')
        h=page(out); soll(all(mehr(h,m) for m in M),'gespeicherte Datei sieht genauso aus'); h.context.close()
        h=page(src); h.set_input_files('#pick',out); h.wait_for_function("/übernommen: /.test(document.querySelector('#toast').textContent)",timeout=60000); s=h.locator('#toast').inner_text(); soll(' 0 Bilder' in s and 'andere Unterschiede' not in s,'zurück übernommen: '+s); soll(all(mehr(h,m) for m in M),'nach dem Übernehmen gleich'); h.context.close(); g.context.close()
    print('Fehler',err); b.close()
sys.exit(bad or bool(err))
