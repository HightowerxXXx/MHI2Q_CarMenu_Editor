#!/usr/bin/env python3
"""Baut aus src/ und vendor/ die eine Datei index.html."""
import os
D = os.path.dirname(os.path.abspath(__file__))
rd = lambda p: open(os.path.join(D, p), encoding='utf-8').read()
js = rd('vendor/fflate.js') + "\n;(()=>{'use strict';\n" + '\n'.join(rd('src/' + f) for f in ('png.js', 'kzb.js', 'scene.js', 'panels.js', 'parts.js', 'ringcams.js', 'ring.js', 'menus.js', 'show.js', 'app.js')) + '\n})();'
html = rd('src/index.html').replace('/*CSS*/', rd('src/style.css')).replace('/*JS*/', js.replace('</script', '<\\/script'))
note = """<!--
MMI CarMenu Editor. Copyright (c) 2026 HightowerxXXx, https://github.com/HightowerxXXx/MHI2Q_CarMenu_Editor
Kostenlos für private Nutzung, Verkauf nicht erlaubt. / Free for noncommercial use, not for sale.
Lizenz / License: PolyForm Noncommercial 1.0.0, https://polyformproject.org/licenses/noncommercial/1.0.0

Enthält / contains fflate:
""" + rd('vendor/fflate.LICENSE').strip() + "\n-->\n"
html = html.replace('<!doctype html>\n', '<!doctype html>\n' + note, 1)
assert note in html
open(os.path.join(D, 'index.html'), 'w', encoding='utf-8', newline='\n').write(html)
print('index.html', len(html.encode()), 'Bytes')
