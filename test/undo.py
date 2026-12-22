# Datei entfernen und Rückgängig prüfen: python3 undo.py ordner-mit-originalen bearbeitete.kzb ausgabe
import sys,os,io,base64,numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright
K,V,Z=sys.argv[1:4]; os.makedirs(Z,exist_ok=True); D=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def soll(c,t): print('ok ' if c else 'FEHLER',t); soll.bad|=not c
soll.bad=False
with sync_playwright() as p:
    c=p.chromium.launch_persistent_context(Z+'/profil',executable_path='/usr/bin/google-chrome',viewport={'width':1500,'height':900},args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'])
    err=[]; frage=[]; antwort=[True]
    def page():
        g=c.new_page(); g.on('pageerror',lambda e:err.append(str(e))); g.on('console',lambda m:m.type=='error' and err.append(m.text)); g.on('dialog',lambda d:(frage.append(d.message),d.accept() if antwort[0] else d.dismiss())); g.goto('file://'+D+'/index.html'); return g
    def shot(): g.wait_for_timeout(350); return np.array(Image.open(io.BytesIO(base64.b64decode(g.evaluate("document.querySelector('#cv').toDataURL().split(',')[1]")))).convert('RGB')).astype(int)
    diff=lambda a,b:int((np.abs(a-b).max(2)>8).sum()); chips=lambda:g.locator('#files .chip').all_inner_texts()
    def farbe(v): g.click('[data-t=parts]'); g.locator('.parts button',has_text='Karosserie').click(); g.wait_for_timeout(2100); g.locator('#paint').evaluate("(e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}",v); g.wait_for_timeout(600)
    g=page(); g.set_input_files('#pick',[f'{K}/CARMENU_{x}.kzb' for x in ('AU276','AU426','AU426_9')]); g.wait_for_selector('#menu button'); g.wait_for_timeout(800)
    a=shot(); farbe('#b00010'); b=shot(); farbe('#0a5a2a'); d=shot(); soll(diff(a,b)>2000 and diff(b,d)>2000,'zwei Farben gesetzt')
    g.click('#undo'); soll(diff(shot(),b)==0,'1x Rückgängig = Rot'); g.keyboard.press('Control+z'); soll(diff(shot(),a)==0,'Strg+Z = Original'); soll(g.locator('#undo').is_disabled(),'nichts mehr rückgängig'); g.click('#redo'); g.keyboard.press('Control+y'); soll(diff(shot(),d)==0,'2x Wiederholen = Grün')
    antwort[0]=False; g.get_by_role('button',name='Q2 · AU276 entfernen').click(); g.wait_for_timeout(300); soll(len(chips())==3 and len(frage)==1,'Nachfrage, bei Nein bleibt alles: '+frage[-1])
    antwort[0]=True; g.get_by_role('button',name='Q2 · AU276 entfernen').click(); g.wait_for_timeout(900); soll(chips()==['Q5 · AU426','Q5 · AU426_9'],'Q2 weg'); g.screenshot(path=Z+'/entfernt.png')
    n=len(frage); farbe('#0c2f8f'); x=shot(); g.get_by_role('button',name='Q5 · AU426_9 entfernen').click(); g.wait_for_timeout(900); soll(len(frage)==n and diff(shot(),x)==0,'_9 weg ohne Nachfrage, Farbe bleibt')
    g.set_input_files('#pick',V); g.wait_for_timeout(2500); y=shot(); soll(diff(x,y)>500,'bearbeitete kzb übernommen'); g.click('#undo'); g.wait_for_timeout(500); soll(diff(shot(),x)==0,'Übernahme rückgängig in einem Schritt')
    g.wait_for_timeout(1200); g.close(); g=page(); g.wait_for_selector('#menu button'); g.wait_for_timeout(1000); soll(chips()==['Q5 · AU426'],'nach Neustart nur Q5')
    g.get_by_role('button',name='Q5 · AU426 entfernen').click(); g.wait_for_timeout(1200); soll(g.locator('#start').is_visible() and not g.locator('#app').is_visible(),'letzte Datei weg = Startseite'); g.screenshot(path=Z+'/start.png')
    g.set_input_files('#pick',K+'/CARMENU_AU276.kzb'); g.wait_for_selector('#menu button'); g.wait_for_timeout(1000); soll(chips()==['Q2 · AU276'] and diff(shot(),a)==0,'Q2 neu geladen, wieder Original')
    g.wait_for_timeout(800); g.get_by_role('button',name='Q2 · AU276 entfernen').click(); g.wait_for_timeout(1000); g.close(); g=page(); g.wait_for_timeout(1200); soll(g.locator('#start').is_visible(),'Neustart ohne Dateien = Startseite')
    print('Fehler',err); c.close()
sys.exit(soll.bad or bool(err))
