# Präsentationsbild: python3 show.py ordner-mit-carmenu ausgabe
import sys,os,io,base64,numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright
K,Z=sys.argv[1:3]; os.makedirs(Z,exist_ok=True); D=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); bad=False
def soll(c,t):
    global bad; print('ok ' if c else 'FEHLER',t,flush=True); bad|=not c
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']); err=[]
    for au in ('AU276','AU426','AU491','AU492','AU493','AU494','AU495','AU496','AU736'):
        g=b.new_context(viewport={'width':1500,'height':900},accept_downloads=True).new_page(); g.on('pageerror',lambda e:err.append(str(e))); g.on('console',lambda m:m.type=='error' and err.append(m.text)); g.goto('file://'+D+'/index.html'); g.set_input_files('#pick',f'{K}/CARMENU_{au}.kzb'); g.wait_for_selector('#menu button',timeout=60000); g.wait_for_timeout(500)
        shot=lambda:np.array(Image.open(io.BytesIO(base64.b64decode(g.evaluate("document.querySelector('#cv').toDataURL().split(',')[1]")))).convert('RGB')).astype(int); menu=lambda t:(g.locator('#menu button').filter(has_text=t).click(),g.wait_for_timeout(1000)); diff=lambda x,y:int((np.abs(x-y).max(2)>8).sum())
        def save(name):
            with g.expect_download(timeout=90000) as d: g.get_by_role('button',name='Präsentationsbild speichern').click()
            f=f'{Z}/{au}_{name}.png'; d.value.save_as(f); return np.array(Image.open(f).convert('RGBA'))
        info=shot(); soll(g.locator('#menu button').filter(has_text='Suche').count()==1,au+' Menü heißt Suche'); menu('Präsentationsbild'); a=shot()
        g.click('[data-t=parts]'); g.click('#allpaint'); g.wait_for_timeout(2300); g.locator('#paint').evaluate("(e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}",'#a01018'); g.wait_for_timeout(900); r=shot(); soll(diff(a,r)>5000,au+' Farbe sofort im Bild')
        g.click('[data-t=menu]'); x=g.locator('#cv').bounding_box(); g.mouse.move(x['x']+x['width']*.7,x['y']+200); g.mouse.down(); g.mouse.move(x['x']+x['width']*.8,x['y']+190,steps=3); g.mouse.up(); g.wait_for_timeout(900); soll(diff(r,shot())>5000,au+' mit der Maus gedreht')
        g.get_by_label('Titel').fill('Mein Auto'); g.get_by_label('Zweite Zeile').fill('Testfarbe'); g.get_by_role('button',name='Schräg vorn').click(); g.wait_for_timeout(500)
        m=save('breit'); soll(m.shape[:2]==(1080,1920) and m[...,3].min()==255,au+' Breitbild'); g.get_by_role('button',name='Durchsichtig').click(); t=save('leer'); al=t[int(1080*.17):,:,3]; ys,xs=np.where(al>250); soll(t[600,5,3]==0 and xs.min()>40 and xs.max()<1880 and ys.max()+int(1080*.17)<1072 and np.ptp(xs)>900,f'{au} ganzes Auto im Bild: x {xs.min()}–{xs.max()}, unten {ys.max()+int(1080*.17)}')
        g.check('#oTiles'); g.get_by_role('button',name='In Wagenfarbe').click(); g.select_option('#showsize','quadrat'); q=save('quadrat'); soll(q.shape[:2]==(1080,1080),au+' Quadrat mit Menübildern')
        menu('Fahrzeuginfo'); soll(g.locator('#reset').is_hidden(),au+' andere Menüs wieder in Grundstellung'); g.click('#undo'); g.wait_for_timeout(600); soll(diff(shot(),info)==0,au+' Rückgängig = Original')
        if au=='AU426': menu('Präsentationsbild'); g.select_option('#showsize','4k'); soll(save('4k').shape[:2]==(2160,3840),au+' 4K')
        g.context.close()
    print('Fehler',err); b.close()
sys.exit(bad or bool(err))
