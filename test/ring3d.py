# Ring-Bild nur aus der CARMENU: python3 ring3d.py ordner-mit-carmenu ordner-mit-mainwizard ausgabe
import sys,os,io,re,base64,subprocess,numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright
K,R,Z=sys.argv[1:4]; os.makedirs(Z,exist_ok=True); D=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); bad=False
def soll(c,t):
    global bad; print('ok ' if c else 'FEHLER',t,flush=True); bad|=not c
with sync_playwright() as p:
    c=p.chromium.launch_persistent_context(Z+'/profil',executable_path='/usr/bin/google-chrome',viewport={'width':1500,'height':900},accept_downloads=True,args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']); err=[]; got=[]
    def page(): g=c.new_page(); g.on('pageerror',lambda e:err.append(str(e))); g.on('dialog',lambda d:d.accept()); g.on('download',lambda d:got.append(d)); g.goto('file://'+D+'/index.html'); return g
    def farbe(g,v): g.click('[data-t=parts]'); g.click('#allpaint'); g.wait_for_timeout(1900); g.locator('#paint').evaluate("(e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}",v); g.wait_for_timeout(400)
    def ring(g): g.locator('#menu button').filter(has_text='Hauptmenü: Ring').click(); g.click('[data-t=menu]'); g.wait_for_timeout(900)
    def shot(g): return np.array(Image.open(io.BytesIO(base64.b64decode(g.evaluate("document.querySelector('#cv').toDataURL().split(',')[1]")))).convert('RGB')).astype(int)
    def save(g,n):
        got.clear(); g.click('[data-t=save]'); g.locator('#pane button.main').click()
        for _ in range(300):
            g.wait_for_timeout(300)
            if len(got)>=n and g.locator('#toast').inner_text().startswith('Gespeichert'): break
        g.wait_for_timeout(700); o={}
        for d in got: d.save_as(f'{Z}/{d.suggested_filename}'); o[d.suggested_filename]=f'{Z}/{d.suggested_filename}'
        return o
    for au in ('AU276','AU426','AU491','AU492','AU493','AU494','AU495','AU496','AU736'):
        g=page(); g.wait_for_timeout(300)
        g.set_input_files('#pick',f'{K}/CARMENU_{au}.kzb'); g.wait_for_selector('#menu button',timeout=60000); g.wait_for_timeout(500); ring(g); a=shot(g); farbe(g,'#0c2f8f'); ring(g); b=shot(g); soll(np.abs(a-b).max()>60,au+' Ring wird blau'); o=save(g,2)
        soll(sorted(o)==[f'CARMENU_{au}.kzb',f'Ring_{au}.png'],au+' gespeichert: '+', '.join(sorted(o))); im=np.array(Image.open(o[f'Ring_{au}.png'])); w,h=im.shape[1],im.shape[0]; soll(im.shape[2]==4 and im[:20,:20,3].max()==0 and im[...,3].max()==255,f'{au} Bild {w}×{h} mit durchsichtigem Grund'); soll((im[int(h*.45):int(h*.6),int(w*.3):int(w*.4),2].astype(int)-im[int(h*.45):int(h*.6),int(w*.3):int(w*.4),0]).mean()>25,au+' Tür blau')
        # MAINWIZARD dazu, auch wenn darin schon ein eigenes Bild steckt
        g.set_input_files('#pick',f'{R}/MAINWIZARD_{au}.kzb'); g.wait_for_timeout(1500); ring(g); g.get_by_text('Aus dem 3D-Modell',exact=True).click(); g.wait_for_timeout(900); d=shot(g); soll(np.abs(d-b).max()<=3,au+' gleiches Bild mit geladener MAINWIZARD'); o=save(g,2)
        n=f'MAINWIZARD_{au}.kzb'; soll(sorted(o)==[f'CARMENU_{au}.kzb',n] and os.path.getsize(o[n])==os.path.getsize(f'{R}/{n}'),f'{au} fertige Ring-Datei, Größe gleich'); t=g.locator('#pane').inner_text(); ck=subprocess.run(['cksum',o[n]],capture_output=True,text=True).stdout.split()[:2]; soll(' '.join(ck) in t,au+' Prüfsumme stimmt')
        g.wait_for_timeout(900); g.close(); g=page(); g.wait_for_selector('#menu button',timeout=60000); g.wait_for_timeout(800); ring(g); soll(np.abs(shot(g)-d).max()<=3,au+' nach Neustart gleich')
        while g.locator('#files .x').count(): g.locator('#files .x').first.click(); g.wait_for_timeout(500)
        g.wait_for_timeout(600); g.close()
    print('Fehler',err); c.close()
sys.exit(bad or bool(err))
