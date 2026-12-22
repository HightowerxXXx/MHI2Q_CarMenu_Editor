# Bedienung im echten Browser prüfen: python3 ui.py v64-ordner original-ordner ausgabe
import sys,os,io,subprocess
from playwright.sync_api import sync_playwright
from PIL import Image
A,O,Z=sys.argv[1:4]; os.makedirs(Z,exist_ok=True); D=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
Image.new('RGBA',(600,300),(255,0,255,128)).save(Z+'/pink.png')
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'])
    g=b.new_page(viewport={'width':1500,'height':900},accept_downloads=True); err=[]
    g.on('pageerror',lambda e:err.append(str(e))); g.on('console',lambda m:m.type=='error' and err.append(m.text))
    g.goto('file://'+D+'/index.html'); g.screenshot(path=Z+'/0.png')
    names=['CARMENU_AU426.kzb','CARMENU_AU426_9.kzb']
    g.set_input_files('#pick',[f'{A}/{n}' for n in names]); g.wait_for_selector('#menu button'); g.wait_for_timeout(1500); g.screenshot(path=Z+'/1.png')
    g.get_by_role('button',name='Umluftautomatik').click(); g.set_input_files('#pickref',O+'/'+names[0]); g.wait_for_timeout(1500); g.screenshot(path=Z+'/2.png')
    g.click('[data-m=new]'); g.get_by_role('button',name='Fahrzeuginfo').click(); g.wait_for_timeout(600)
    r=g.locator('#cv').bounding_box(); g.mouse.click(r['x']+r['width']*.87,r['y']+r['height']*.56); g.wait_for_timeout(150); g.screenshot(path=Z+'/3.png'); print('Teil:',g.locator('.card .name').first.inner_text())
    g.locator('.ctl input[type=color]').first.fill('#d00000'); g.wait_for_timeout(1900)
    g.click('[data-t=menu]')
    with g.expect_file_chooser() as fc: g.get_by_role('button',name='Bild ersetzen').click()
    fc.value.set_files(Z+'/pink.png'); g.wait_for_timeout(700); g.screenshot(path=Z+'/4.png')
    g.click('[data-t=images]'); g.wait_for_timeout(500); g.screenshot(path=Z+'/5.png'); g.click('#all'); g.wait_for_timeout(6000); g.screenshot(path=Z+'/6.png',full_page=True); g.click('#all')
    g.click('[data-t=save]'); dl=[]; g.on('download',lambda d:dl.append(d)); g.locator('button.main').click(); g.wait_for_selector('.pane pre',timeout=90000); g.wait_for_timeout(800); g.screenshot(path=Z+'/7.png')
    sums=g.locator('.pane pre').all_inner_texts()
    for d in dl: d.save_as(Z+'/'+d.suggested_filename); print(subprocess.check_output(['cksum',d.suggested_filename],cwd=Z,text=True).strip(), 'angezeigt:',sums)
    g.set_viewport_size({'width':420,'height':800}); g.wait_for_timeout(500); g.screenshot(path=Z+'/8.png'); print('breit?',g.evaluate('document.documentElement.scrollWidth'))
    print('Fehler:',err); b.close()
