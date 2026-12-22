#!/usr/bin/env python3
"""Baut aus src/ und vendor/ die eine Datei index.html."""
import os
D = os.path.dirname(os.path.abspath(__file__))
rd = lambda p: open(os.path.join(D, p), encoding='utf-8').read()
js = rd('vendor/fflate.js') + "\n;(()=>{'use strict';\n" + '\n'.join(rd('src/' + f) for f in ('png.js', 'kzb.js', 'scene.js', 'app.js')) + '\n})();'
html = rd('src/index.html').replace('/*CSS*/', rd('src/style.css')).replace('/*JS*/', js.replace('</script', '<\\/script'))
open(os.path.join(D, 'index.html'), 'w', encoding='utf-8', newline='\n').write(html)
print('index.html', len(html.encode()), 'Bytes')
