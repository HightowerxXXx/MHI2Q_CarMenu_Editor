# Ändert jeder Regler sofort das Bild? python3 live.py datei.kzb
import sys,os,io,base64
import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright
D=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'])
    g=b.new_page(viewport={'width':1300,'height':800}); err=[]; g.on('pageerror',lambda e:err.append(str(e)))
    g.goto('file://'+D+'/index.html'); g.set_input_files('#pick',sys.argv[1]); g.wait_for_selector('#menu button')
    def shot(): g.wait_for_timeout(250); return np.array(Image.open(io.BytesIO(base64.b64decode(g.evaluate("document.querySelector('#cv').toDataURL().split(',')[1]")))).convert('RGB')).astype(int)
    for view in sys.argv[2:] or ['Fahrzeuginfo','Side Assist']:
        g.get_by_role('button',name=view,exact=True).click(); g.click('[data-t=parts]'); names=['Tür vorn links','Motorhaube','Scheinwerferglas links','Reifen vorn links','Grillrahmen']
        for n in names:
            g.fill('#findpart',n); g.locator('.parts button',has_text=n).last.click(); g.wait_for_timeout(2100); name=g.locator('.card .name').first.inner_text(); out=[]
            for j in range(g.locator('.ctl input').count()):
                e=g.locator('.ctl input').nth(j); lab=e.get_attribute('aria-label'); old=e.input_value(); a=shot()
                new='#ff0000' if e.get_attribute('type')=='color' else str(float(e.get_attribute('max')) if float(old)<float(e.get_attribute('max'))/2 else 0)
                e.evaluate("(e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))}",new); d=np.abs(shot()-a).max(axis=2)
                out.append(f'{lab}: {(d>8).sum()}px/max{d.max()}'); e.evaluate("(e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))}",old)
            print(view,'|',name,'|',' · '.join(out),flush=True)
    print('Fehler',err); b.close()
