# Alle Modelle zusammen laden, je Modell umfärben, speichern, neu öffnen: python3 models.py ordner-mit-kzb ausgabe
import sys,os,io,glob,base64,subprocess
from PIL import Image
from playwright.sync_api import sync_playwright
K,Z=sys.argv[1:3]; os.makedirs(Z,exist_ok=True); D=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); L=sorted(glob.glob(K+'/*.kzb'))
COL=['#b00010','#0a5a2a','#d0a000','#0c2f8f','#e8e8e8','#5a1070','#c04a00','#008090','#202020']
with sync_playwright() as p:
    c=p.chromium.launch_persistent_context(Z+'/profil',executable_path='/usr/bin/google-chrome',viewport={'width':1500,'height':900},accept_downloads=True,args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'])
    err=[]; dl=[]
    def page():
        g=c.new_page(); g.on('pageerror',lambda e:err.append(str(e))); g.on('console',lambda m:m.type in('error','warning') and 'GPU stall' not in m.text and err.append(m.text)); g.on('dialog',lambda d:d.accept()); g.on('download',lambda d:dl.append(d)); g.goto('file://'+D+'/index.html'); return g
    g=page(); g.set_input_files('#pick',L); g.wait_for_selector('#menu button',timeout=60000); g.wait_for_timeout(3000)
    chips=g.locator('#files .chip').all_inner_texts(); print(chips); tiles=[]
    for i,t in enumerate([x for x in chips if not x.endswith('_9')]):
        g.get_by_role('button',name=t,exact=True).click(); g.get_by_role('button',name='Fahrzeuginfo',exact=True).click(); g.click('[data-t=parts]'); names=[g.locator('.pane h2').last.inner_text()]
        g.locator('#allpaint').click(); g.locator('#paint').evaluate("(e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}",COL[i]); g.wait_for_timeout(2100)
        g.fill('#findpart','Scheinwerfer: '); g.locator('.parts button.all').click(); g.wait_for_timeout(2100); g.get_by_role('button',name='Schwarz glänzend').click(); g.fill('#findpart',''); g.wait_for_timeout(300)
        if g.locator('#reset').is_visible(): g.click('#reset')
        g.wait_for_timeout(300)
        im=Image.open(io.BytesIO(base64.b64decode(g.evaluate("document.querySelector('#cv').toDataURL().split(',')[1]")))).convert('RGB'); tiles.append(im.crop((680,150,im.width,im.height)))
        g.click('[data-t=save]'); n=len(dl); g.locator('button.main').click(); g.wait_for_selector('.pane pre',timeout=120000); g.wait_for_timeout(700); print(t,'|',g.locator('.pane .card').first.inner_text().replace('\n',' ')[:260],'|',len(dl)-n,'Dateien |',[x.replace('\n',' ') for x in names])
    g.screenshot(path=Z+'/seite.png'); g.wait_for_timeout(1500); g.close(); g=page(); g.wait_for_selector('#menu button',timeout=60000); g.wait_for_timeout(1500)
    g.get_by_role('button',name=chips[0],exact=True).click(); g.wait_for_timeout(500); g.screenshot(path=Z+'/wieder.png')
    for d in dl: d.save_as(Z+'/'+d.suggested_filename)
    w,h=tiles[0].size; S=Image.new('RGB',(w*3,h*3)); [S.paste(t,(i%3*w,i//3*h)) for i,t in enumerate(tiles)]; S.save(Z+'/alle.png'); print('Fehler',err); c.close()
