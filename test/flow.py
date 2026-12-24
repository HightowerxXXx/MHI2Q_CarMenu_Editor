# Originale laden, bearbeitete kzb übernehmen, Farbe ändern, neu öffnen, speichern: python3 flow.py original-ordner bearbeitet-ordner ausgabe
import sys,os,io,base64,subprocess,numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright
O,V,Z=sys.argv[1:4]; os.makedirs(Z,exist_ok=True); D=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); N=['CARMENU_AU426.kzb','CARMENU_AU426_9.kzb']
with sync_playwright() as p:
    c=p.chromium.launch_persistent_context(Z+'/profil',executable_path='/usr/bin/google-chrome',viewport={'width':1500,'height':900},accept_downloads=True,args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'])
    err=[]
    def page():
        g=c.new_page(); g.on('pageerror',lambda e:err.append(str(e))); g.on('console',lambda m:m.type in('error','warning') and 'GPU stall' not in m.text and err.append(m.text)); g.on('dialog',lambda d:d.accept()); g.goto('file://'+D+'/index.html'); return g
    def shot(g): g.wait_for_timeout(400); return np.array(Image.open(io.BytesIO(base64.b64decode(g.evaluate("document.querySelector('#cv').toDataURL().split(',')[1]")))).convert('RGB')).astype(int)
    g=page(); g.set_input_files('#pick',[O+'/'+n for n in N]); g.wait_for_selector('#menu button'); a=shot(g)
    g.set_input_files('#pick',[V+'/'+n for n in N]); g.wait_for_timeout(2500); print(g.locator('#toast').inner_text()); b=shot(g); print('v64 übernommen, Bild geändert:',(np.abs(a-b).max(2)>8).sum())
    g.click('[data-t=parts]')
    for i,name in enumerate(['Tür vorn links','Motorhaube','Scheinwerferglas links','Felge vorn links','Heckklappe','Audi-Ringe vorn']):
        g.fill('#findpart',name); g.locator('.parts button',has_text=name).last.click(); g.wait_for_timeout(2000)
        if not g.locator('#paint').count(): continue
        x=shot(g); g.locator('#paint').evaluate("e=>{e.value='#ff2000';e.dispatchEvent(new Event('input',{bubbles:true}))}"); y=shot(g); print('  ',g.locator('.card .name').first.inner_text(),(np.abs(x-y).max(2)>8).sum())
        if i==0: g.screenshot(path=Z+'/farbe.png')
        g.locator('#paint').dispatch_event('change'); g.get_by_role('button',name='Zurücknehmen').click()
    g.fill('#findpart','')
    # Zurücknehmen heißt Original: v64 neu übernehmen, dann Karosserie rot
    if g.locator('#reset').is_visible(): g.click('#reset')
    g.set_input_files('#pick',[V+'/'+n for n in N]); g.wait_for_timeout(2500)
    for i,(c1,t1) in enumerate([('#b00010','rot'),('#f0f0f0','weiss'),('#0a5a2a','gruen'),('#0c2f8f','blau')]):
        g.locator('#allpaint').click(); g.locator('#paint').evaluate("(e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))}",c1); g.wait_for_timeout(2100); Image.fromarray(shot(g).astype('uint8')).crop((700,180,1062,480)).save(f'{Z}/{t1}.png')
    g.locator('#allpaint').click(); g.locator('#paint').evaluate("e=>{e.value='#b00010';e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}"); g.wait_for_timeout(2500); x=shot(g); g.wait_for_timeout(1500); g.close()
    g=page(); g.wait_for_selector('#menu button'); g.wait_for_timeout(1500); y=shot(g); print('nach Neustart gleich:',(np.abs(x-y).max(2)>8).sum(),'Abweichungen'); g.click('[data-m=split]'); g.wait_for_timeout(600); g.screenshot(path=Z+'/neu.png')
    g.click('[data-t=save]'); dl=[]; g.on('download',lambda d:dl.append(d)); g.locator('button.main').click(); g.wait_for_selector('.pane pre',timeout=120000); g.wait_for_timeout(1000); g.screenshot(path=Z+'/speichern.png',full_page=True); print(g.locator('.pane .card').first.inner_text())
    for d in dl: d.save_as(Z+'/'+d.suggested_filename); print(subprocess.check_output(['cksum',d.suggested_filename],cwd=Z,text=True).strip())
    print('Fehler',err); c.close()
