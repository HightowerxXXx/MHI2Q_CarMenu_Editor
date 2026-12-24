const $ = (s) => document.querySelector(s);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); for (const [k, v] of Object.entries(props)) if (k.includes('-') || k === 'role') e.setAttribute(k, v); e.append(...kids.flat().filter((x) => x != null && x !== false)); return e; };
const short = (p) => p.split('/').pop(), kb = (n) => (n / 1024).toLocaleString('de-DE', { maximumFractionDigits: 0 }) + ' KB';
const files = [];
// Änderungen gehören zu einem Modell (AU426 und AU426_9 teilen sie), nie zu allen geladenen Dateien
const sets = new Map(), famOf = (name) => name.match(/AU\d{3}/i)?.[0].toUpperCase() || name, setOf = (fam) => sets.get(fam) || sets.set(fam, { images: new Map(), values: new Map() }).get(fam);
const edits = { n: 0, get images() { return F().edits.images; }, get values() { return F().edits.values; } }, family = () => files.filter((f) => f.fam === F().fam);
// Rückgängig je Modell; schnelle Folgen (Regler ziehen) zählen als ein Schritt
const snap = (s) => ({ images: new Map(s.images), values: new Map(s.values) });
function mark(s = F().edits) { const t = performance.now(), more = s === mark.s && (mark.hold || t - mark.t < 400); mark.s = s; mark.t = t; if (more) return; (s.undo ||= []).push(snap(s)); if (s.undo.length > 60) s.undo.shift(); s.redo = []; }
function step(from, to) { const s = F()?.edits; if (!s?.[from]?.length) return; (s[to] ||= []).push(snap(s)); Object.assign(s, s[from].pop()); mark.s = null; saved = false; results = []; keep(); render(); }
function steps() { const s = F().edits; $('#undo').disabled = !s.undo?.length; $('#redo').disabled = !s.redo?.length; }
const MODELS = { AU276: 'Q2', AU426: 'Q5', AU491: 'A4 Limousine', AU492: 'A4 Avant', AU493: 'A5 Sportback', AU494: 'A5 Coupé', AU495: 'A5 Cabrio', AU496: 'A4 allroad', AU736: 'Q7' };
let results = [], stage, cur = 0, ref = null, menuId = null, mode = 'new', tab = 'menu', sel = [], both = true, find = '', focusImg = null, yaw = 0, pitch = 0, splitAt = 0.84, flash = 0, imgTarget = null, saved = true;

const F = () => files[cur], M = () => F().model, menuKey = (m) => m.key || m.id, menu = () => M().menus.find((m) => menuKey(m) === menuId) || M().menus[0];
function toast(t, err) { const b = $('#toast'); b.textContent = t; b.className = err ? 'err' : ''; b.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (b.hidden = true), err ? 9000 : 4500); }
const guard = (f) => async (...a) => { try { await f(...a); } catch (e) { console.error(e); toast(e.message || String(e), true); } };

function original(f, path) {
  if (!f.cache.has(path)) { const b = f.k.body(path), im = readPng(b), i = pngInfo(b); f.cache.set(path, im || { w: i.w, h: i.h, ct: i.ct, px: new Uint8Array(i.w * i.h * 4), bad: true }); }
  return f.cache.get(path);
}
const edited = (f, path) => { const e = f.edits.images.get(path); if (!e) return null; const o = pngInfo(f.k.body(path)); return e && e.w === o.w && e.h === o.h ? e : null; };
function open(name, bytes) {
  const k = new Kzb(bytes, name), fam = famOf(name), f = { name, k, fam, edits: setOf(fam), model: new Model(k), cache: new Map() };
  f.label = MODELS[fam] ? MODELS[fam] + ' · ' + name.replace(/^CARMENU_|\.kzb$/g, '') : name;
  f.base = { show: () => f.showOld, ring: () => (ringOf(f).virtual ? ring3d(f, f.base, 'vorher') : ringOf(f).im), id: 'a', stamp: () => 0, image: (p) => original(f, p), value: (p, n) => k.floats(p, n) };
  f.look = { show: () => f.showNew, ring: (o) => { const im = ringImage(f), r = ringOf(f); return o.markAlpha && o.mark?.size && /photo|3d/.test(ringMode(f)) && r.map ? ringMark(im, r.map, f.model, o.mark, o.markAlpha) : im; }, id: 'b', stamp: (p) => edited(f, p)?.n || f.auto?.get(p)?.n || 0, image: (p) => edited(f, p) || f.auto?.get(p) || original(f, p), value: (p, n, key) => (key && (f.edits.values.get(key + '|' + n) || (f.model.mirrorBy?.has(key) && mirrorValue(f.model, f.edits.values, f.model.mirrorBy.get(key), n)))) || f.edits.values.get(p + '|' + n) || k.floats(p, n) };
  return f;
}
/** JPG-Texturen (Q2) kann nur der Browser lesen, und nur nebenher: vor dem ersten Zeichnen erledigen */
async function jpegs(f) {
  for (const e of f.k.files) if (e.type !== T_IMAGE && f.k.isJpeg(e.path)) {
    const m = await createImageBitmap(new Blob([f.k.body(e.path)], { type: 'image/jpeg' }), { colorSpaceConversion: 'none' }), c = new OffscreenCanvas(m.width, m.height), g = c.getContext('2d'); g.drawImage(m, 0, 0);
    f.cache.set(e.path, { w: m.width, h: m.height, ct: 2, px: new Uint8Array(g.getImageData(0, 0, m.width, m.height).data.buffer), jpeg: true });
  }
  return f;
}
/** Einzelteile erst berechnen, wenn ein Modell gebraucht wird */
const ready = (f) => { if (!f.model.items) split(f.model, f.fam); return f; };
// ---------------------------------------------------------------- Auto im Hauptmenü-Ring
const rings = new Map(), isRing = (name) => /MAINWIZARD_AU\d{3}/i.test(name), noRing = new Map();
/** Ring-Datei des Modells; ohne geladene MAINWIZARD ein leerer Platzhalter, dann entsteht das Bild aus dem 3D-Modell */
function ringOf(f) { const r = rings.get(f.fam), c = RINGS[f.fam]; if (r || !c) return r; if (!noRing.has(f.fam)) noRing.set(f.fam, { virtual: true, fam: f.fam, name: `Ring_${f.fam}.png`, path: '/ring', ok: false, im: { w: c.w, h: c.h, ct: 6, px: new Uint8Array(4 * c.w * c.h) } }); return noRing.get(f.fam); }
function openRing(name, bytes) {
  const k = new Kzb(bytes, name), path = k.files.map((e) => e.path).find((p) => RING_CAR.test(p)), fam = famOf(name); if (!path || !RINGS[fam]) throw new Error('Darin ist kein Auto für ein bekanntes Modell.');
  return { name, k, path, fam, im: readPng(k.body(path)), ok: cksum(k.body(path)) === RINGS[fam].ck };
}
/** neue Ring-Datei aufnehmen; ein eigenes Bild aus einer schon bearbeiteten Datei bleibt als „eigenes Bild“ erhalten */
function addRing(r) {
  const old = rings.get(r.fam), s = setOf(r.fam), keepOwn = (x) => { mark(s); s.images.set(x.path, { w: x.im.w, h: x.im.h, ct: 6, px: x.im.px, n: ++edits.n }); };
  if (old?.ok && !r.ok) { keepOwn(r); return '+Dein eigenes Ring-Bild aus ' + r.name + ' ist übernommen. Umschalten kannst du unter „Hauptmenü: Ring“.'; }
  rings.set(r.fam, r); if (old && !old.ok && r.ok) keepOwn(old);
  return r.ok ? '' : 'Im Ring steckt schon ein eigenes Bild. Zum Umfärben von Audis Foto zusätzlich die originale MAINWIZARD laden (oft als .bak auf der Unit).';
}
function ringMenus() { for (const f of files) { const l = f.model.menus, i = l.findIndex((m) => m.kind === 'ring'); if (i >= 0) l.splice(i, 1); if (ringOf(f)) l.unshift({ id: 'ring', label: 'Hauptmenü: Ring', kind: 'ring', overlays: [] }); if (f.model.dcam && !l.some((m) => m.kind === 'show')) l.unshift({ id: 'show', label: 'Präsentationsbild', kind: 'show', overlays: [] }); else l.sort((a, b) => (b.kind === 'show') - (a.kind === 'show')); } }
/** mittlere Farbe eines Teils in seiner Textur: [Original, jetzt], 0..255 */
function texMean(f, q) {
  const path = f.k.images(f.k.link(q.mat, 'Texture'))[0]; if (!path) return null; const o = original(f, path), e = edited(f, path) || o, D = f.model.cuts.get(q.mesh).data, a = [0, 0, 0], b = [0, 0, 0]; let n = 0; const step = 3 * Math.max(1, Math.floor(q.n / 150));
  for (let i = 0; i < q.tris.length; i += step) { let u = 0, v = 0; for (let j = 0; j < 3; j++) { u += D[8 * q.tris[i + j] + 6] / 3; v += D[8 * q.tris[i + j] + 7] / 3; } const x = Math.min(e.w - 1, Math.max(0, Math.floor(u * e.w))), y = Math.min(e.h - 1, Math.max(0, Math.floor((1 - v) * e.h))), d = 4 * (y * e.w + x); n++; for (let c = 0; c < 3; c++) { a[c] += e.px[d + c]; b[c] += o.px[d + c]; } }
  return [b.map((x) => x / n), a.map((x) => x / n)];
}
/** Zielfarbe eines Teils fürs Foto; null = im Foto unverändert */
function tone(f, q) {
  if (/GlassShader/.test(q.mat)) return null; const g = (n) => f.look.value(q.mat, n, q.key), o = (n) => f.k.floats(q.mat, n), diff = (n) => { const a = g(n), b = o(n); return a && b && a.some((x, i) => i < 3 && Math.abs(x - b[i]) > 0.004); };
  const own = diff('Ambient') || diff('Diffuse'), [t0, t1] = texMean(f, q) || [[110, 110, 110], [110, 110, 110]], tex = t1.some((x, i) => Math.abs(x - t0[i]) > 6); if (!own && !tex) return null;
  const a = (g('Ambient') || [0.8, 0.8, 0.8]).slice(0, 3), top = Math.max(...a, 0.9), sp = g('SpecularColor'), dark = Math.max(...t0) / 100;
  // dunkle Textur (Kunststoff, Reifen) bleibt dunkel wie im 3D-Modell; eine bemalte Textur färbt mit
  const c = (own ? a.map((x) => x / top) : [0.8, 0.8, 0.8]).map((x, i) => Math.min(1, x * Math.min(1, dark) * (tex ? t1[i] / Math.max(...t0, 25) : 1)));
  return { c, gloss: sp ? Math.min(1, Math.max(...sp.slice(0, 3)) * 2) : 0.5 };
}
const ringMode = (f) => (f.edits.images.has(ringOf(f).path) ? 'own' : ringOf(f).virtual || f.edits.values.has('ring|3d') ? '3d' : ringOf(f).ok && !f.edits.values.has('ring|audi') ? 'photo' : 'audi');
const lookId = (f) => JSON.stringify([...f.edits.values].filter(([k]) => !/^(ring|auto)\|/.test(k))) + [...f.edits.images].map(([p, e]) => p + e.n).join();
/** Ring-Bild aus dem 3D-Modell */
function ring3d(f, look, slot) {
  const r = ringOf(f), id = slot === 'vorher' ? slot : lookId(f), w = r.im.w, h = r.im.h, cam = RINGS[r.fam], big = { ...cam, f: cam.f * FINE, c: cam.c.map((x) => x * FINE) }, c = (r.shots ||= {}); if (c[slot]?.id === id) return c[slot].im;
  ready(f); r.map ||= ringMap(f.model, cam, w, h); const im = ringRender(f.model, cam, r.map, stage.ringShot(f.model, look, big, w * FINE, h * FINE), stage.ringShot(f.model, look, big, w * FINE, h * FINE, r.map.floor), w, h); c[slot] = { id, im }; return im;
}
/** weicht der Ring vom Original ab? */
const ringChanged = (f) => { const r = ringOf(f), m = r && ringMode(f); return !!r && (r.virtual ? changedKeys().size > 0 || [...f.edits.images.keys()].some((p) => f.k.has(p)) : m === '3d' || m === 'own' || ringImage(f) !== r.im); };
function ringImage(f) {
  const r = ringOf(f), mode = ringMode(f); if (mode === 'own') return f.edits.images.get(r.path); if (mode === 'audi') return r.im; if (mode === '3d') return ring3d(f, f.look, 'jetzt');
  const id = JSON.stringify([...f.edits.values]) + [...f.edits.images].map(([p, e]) => p + e.n).join(); if (r.id !== id) { r.id = id; ready(f); r.map ||= ringMap(f.model, RINGS[r.fam], r.im.w, r.im.h); const tones = new Map(f.model.items.map((q) => [q, tone(f, q)])); r.out = ringPaint(f.model, r.fam, r.im, r.map, (q) => tones.get(q)); }
  return r.out;
}
function ringPick(f, x, y) { const r = ringOf(f), p = stage.ringPlace(f.model, r.im), u = Math.floor(((x - p.x) / p.s) * FINE), v = Math.floor(((y - p.y) / p.s) * FINE); r.map ||= ringMap(ready(f).model, RINGS[r.fam], r.im.w, r.im.h); const id = u >= 0 && v >= 0 && u < r.map.W && v < r.map.H ? r.map.I[v * r.map.W + u] : 0; return id > 0 ? f.model.items[id - 1] : null; }
function paneRing() {
  const f = F(), r = ringOf(f), mode = ringMode(f), set = (m) => { mark(); if (m !== 'own') edits.images.delete(r.path); edits.values.delete('ring|audi'); edits.values.delete('ring|3d'); if (m === 'audi' && r.ok) edits.values.set('ring|audi', [1]); if (m === '3d') edits.values.set('ring|3d', [1]); saved = false; keep(); render(); };
  const pick = (m, t, d, off) => el('label', { className: 'pickone' + (off ? ' off' : '') }, el('input', { type: 'radio', name: 'ring', checked: mode === m, disabled: !!off, onchange: () => (m === 'own' ? ((imgTarget = r.path), $('#pickimg').click(), render()) : set(m)) }), el('span', {}, el('b', { textContent: t }), el('span', { className: 'dim small', textContent: d })));
  if (r.virtual) return [el('h2', { textContent: 'Hauptmenü: Ring' }), el('div', { className: 'card' }, el('div', { className: 'name', textContent: 'Ring-Bild aus dem 3D-Modell' }), el('div', { className: 'dim small', textContent: `${r.im.w}×${r.im.h} Pixel, hier vergrößert. Folgt automatisch den Farben unter „Autoteile“.` }),
    el('div', { className: 'row', style: 'margin-top:10px' }, el('button', { className: 'main', textContent: 'Ring-Bild als PNG speichern', onclick: () => { const im = ringImage(f); download(r.name, writePng(im.w, im.h, unpremultiply(im.px), 6), 'image/png'); } }))),
    el('div', { className: 'card' }, el('div', { className: 'name', textContent: 'Fertige Ring-Datei für die Unit' }), el('p', { className: 'small', textContent: `Lade einmal deine MAINWIZARD_${r.fam}.kzb dazu (gleicher Ordner auf der Unit). Das Programm merkt sie sich und speichert ab dann bei jeder Änderung CARMENU und Ring zusammen.` }), el('button', { textContent: 'MAINWIZARD laden', onclick: () => $('#pick').click() }))];
  const card = el('div', { className: 'card' }, el('div', { className: 'name', textContent: 'Auto im Hauptmenü-Ring' }), el('div', { className: 'dim small', textContent: `${r.name} · ${r.im.w}×${r.im.h} Pixel, hier vergrößert` }),
    pick('photo', 'Audis Foto in deinen Farben', 'Folgt automatisch den Farben unter „Autoteile“.', !r.ok), pick('3d', 'Aus dem 3D-Modell', 'Dasselbe Auto wie in Drive Select, in deinen Farben. Braucht kein Originalfoto.'), pick('own', 'Eigenes Bild', 'Bild auswählen oder hierher ziehen. Einfarbiger Hintergrund wird entfernt.'), pick('audi', r.ok ? 'Original lassen' : 'Bild aus der Datei lassen', r.ok ? 'Silbernes Serienauto.' : 'So wie es gerade in deiner Datei steckt.'),
    mode === 'own' && el('div', { className: 'row', style: 'margin-top:10px' }, el('button', { textContent: 'Anderes Bild', onclick: () => { imgTarget = r.path; $('#pickimg').click(); } })),
    !r.ok && el('div', { className: 'warn', textContent: 'In dieser Datei steckt nicht mehr Audis Originalfoto. Nimm „Aus dem 3D-Modell“, oder lade zusätzlich die originale MAINWIZARD, auf der Unit meist die Datei mit .bak.' }));
  dropZone(card, (l) => replaceRing(l[0])); return [el('h2', { textContent: 'Hauptmenü: Ring' }), card];
}
const replaceRing = guard(async (file) => { const f = F(), r = ringOf(f), im = ringOwn(await decode(file), r.im); mark(); edits.values.delete('ring|audi'); edits.values.delete('ring|3d'); edits.images.set(r.path, { ...im, n: ++edits.n }); saved = false; keep(); render(); toast(im.solid ? 'Achtung: Der Hintergrund ließ sich nicht entfernen. Nimm ein Bild mit einfarbigem oder durchsichtigem Hintergrund.' : 'Eigenes Bild im Ring eingesetzt.', im.solid); });
const removeRing = guard(async (r) => { const s = setOf(r.fam); mark(s); s.images.delete(r.path); s.values.delete('ring|audi'); s.values.delete('ring|3d'); rings.delete(r.fam); ringMenus(); if (menuId === 'ring') menuId = menuKey(M().menus.find((m) => m.id === 'Fahrzeuginfo') || M().menus[0]); results = []; render(); keep(); await remember(); });

// ---------------------------------------------------------------- Präsentationsbild
const showSet = { bg: 'dunkel', size: 'breit', zoom: 1, tiles: false, title: null, sub: '', image: null };
try { Object.assign(showSet, JSON.parse(localStorage.getItem('mmi-show') || '{}'), { image: null }); if (!SHOW_BG[showSet.bg] || showSet.bg === 'bild') showSet.bg = 'dunkel'; if (!SHOW_SIZE[showSet.size]) showSet.size = 'breit'; } catch { /* ohne Speicher geht es auch */ }
const keepShow = () => { try { const { image, title, ...x } = showSet; localStorage.setItem('mmi-show', JSON.stringify(x)); } catch { /* siehe oben */ } };
const showTitle = (f) => showSet.title ?? 'Audi ' + (MODELS[f.fam] || '');
const showFit = () => { const [, w, h] = SHOW_SIZE[showSet.size], k = Math.min(1, 1040 / w, 760 / h); return [Math.round(w * k), Math.round(h * k)]; };
/** kleine Bilder aus vier Menüs, für die Leiste unten */
function showTiles(f, look) {
  const key = look === f.base ? 'alt' : 'neu', id = key + lookId(f) + [...f.edits.values].filter(([k]) => /^(ring|auto)/.test(k)), t = (f.tiles ||= {}); if (t[key]?.id === id) return t[key].list;
  const S = f.model.size, F = f.model.frame, c = $('#cv'), list = [];
  for (const [mid, x] of [['ring', F.x / S.w], ['ds_comfort', 0.2], ['Lane_Assist', F.x / S.w], ['Umluftautomatik', F.x / S.w]]) {
    const m = f.model.menus.find((q) => q.id === mid); if (!m) continue; if (look === f.look) follow(f, m); stage.draw(f.model, look, m, { ...opts(), overlay: true, car: true, floor: true, yaw: 0, pitch: 0 });
    const ww = Math.min(1 - x, F.w / S.w), p = showCanvas(Math.round(c.width * ww), c.height); p.getContext('2d').drawImage(c, c.width * x, 0, p.width, c.height, 0, 0, p.width, p.height); list.push({ label: { ring: 'Hauptmenü', ds_comfort: 'Drive Select', Umluftautomatik: 'Klima' }[mid] || m.label, canvas: p });
  }
  t[key] = { id, list }; return list;
}
function showPicture(f, look, w, h, o = {}) {
  ready(f); const hood = f.model.items.find((q) => q.name === 'Motorhaube') || f.model.items.find((q) => PAINT(q)), amb = hood && look.value(hood.mat, 'Ambient', hood.key), top = amb ? Math.max(...amb.slice(0, 3), 0.25) : 1;
  return showDraw({ w, h, bg: showSet.bg, image: showSet.image, title: showTitle(f), sub: showSet.sub, tiles: showSet.tiles ? showTiles(f, look) : null, color: amb && amb.slice(0, 3).map((x) => (x / top) * 105) }, (a, b, shift, room) => stage.showShot(f.model, look, a, b, { yaw, pitch, zoom: showSet.zoom, shift, room, mirror: SHOW_BG[showSet.bg].mirror > 0, mark: o.mark, markAlpha: o.markAlpha }));
}
const saveShow = guard(async () => {
  const f = F(), [, w, h] = SHOW_SIZE[showSet.size]; toast('Bild wird gezeichnet …'); await new Promise((r) => setTimeout(r, 40));
  const c = showPicture(f, mode === 'old' ? f.base : f.look, w, h), b = await new Promise((r) => c.toBlob(r, 'image/png')); download(`Praesentation_${(MODELS[f.fam] || f.fam).replace(/\s+/g, '_')}_${w}x${h}.png`, b, 'image/png'); toast('Präsentationsbild gespeichert.'); draw();
});
const SHOW_VIEW = { 'Schräg vorn': [38, 11], Vorn: [0, 9], Seite: [90, 7], 'Schräg hinten': [142, 12], Hinten: [180, 9] };
const turnShow = (k) => ([yaw, pitch] = stage.showView(M(), ...SHOW_VIEW[k]));
function paneShow() {
  const f = F(), set = (k, v) => { showSet[k] = v; keepShow(); draw(); }, text = (k, v, hint) => el('input', { type: 'text', className: 'text', value: v, placeholder: hint, 'aria-label': hint, maxLength: 80, oninput: (e) => set(k, e.target.value) });
  const seg = (list, on, go) => el('div', { className: 'row', style: 'margin:6px 0 14px' }, list.map(([k, t]) => el('button', { className: 'chip', 'aria-pressed': on === k, textContent: t, onclick: () => go(k) })));
  return [el('h2', { textContent: 'Präsentationsbild' }), el('p', { className: 'dim small', textContent: 'Dein Auto groß im Studio, zum Zeigen und Teilen. Zieh es mit der Maus in die richtige Stellung. Die Farben kommen aus „Autoteile“.' }),
    el('b', { textContent: 'Ansicht' }), seg(Object.keys(SHOW_VIEW).map((k) => [k, k]), null, (k) => { turnShow(k); render(); }),
    el('b', { textContent: 'Hintergrund' }), seg(Object.entries(SHOW_BG).map(([k, b]) => [k, b.label]), showSet.bg, (k) => { if (k === 'bild') { $('#pickbg').click(); return; } set('bg', k); render(); }),
    el('b', { textContent: 'Text' }), el('div', { style: 'margin:6px 0 14px' }, text('title', showTitle(f), 'Titel'), text('sub', showSet.sub, 'Zweite Zeile, z. B. Navarrablau, Optikpaket schwarz')),
    el('div', { className: 'ctl' }, el('span', { textContent: 'Autogröße' }), el('span'), el('input', { type: 'range', min: 0.6, max: 1.6, step: 0.02, value: showSet.zoom, 'aria-label': 'Größe des Autos', oninput: (e) => set('zoom', +e.target.value) }), el('span')),
    el('div', { style: 'margin:10px 0 14px' }, el('label', { className: 'c' }, el('input', { type: 'checkbox', id: 'oTiles', checked: showSet.tiles, onchange: (e) => set('tiles', e.target.checked) }), 'Vier Menübilder darunter zeigen')),
    el('b', { textContent: 'Format' }), el('select', { id: 'showsize', className: 'text', style: 'margin:6px 0 14px', 'aria-label': 'Format', onchange: (e) => set('size', e.target.value) }, Object.entries(SHOW_SIZE).map(([k, [t]]) => el('option', { value: k, textContent: t, selected: showSet.size === k }))),
    el('button', { className: 'main', textContent: 'Präsentationsbild speichern', onclick: saveShow })];
}

// ---------------------------------------------------------------- Menübilder folgen den Farben
const autoOn = (f) => !f.edits.values.has('auto|aus');
/** silberne Autoteile in den Bildern dieses Menüs mitfärben; Ergebnisse gelten, bis sich eine Farbe ändert */
function follow(f, m) {
  const id = autoOn(f) ? JSON.stringify([...f.edits.values]) + [...f.edits.images].map(([p, e]) => p + e.n).join() : ''; if (f.autoId !== id) { f.autoId = id; f.auto = new Map(); f.autoDone = new Set(); f.autoSet = null; }
  const key = menuKey(m); if (!id || m.kind === 'ring' || m.kind === 'show' || f.autoDone.has(key)) return; f.autoDone.add(key); ready(f);
  f.autoSet ||= new Set(f.model.items.flatMap((q, i) => (tone(f, q) ? [i + 1] : []))); if (!f.autoSet.size) return;
  const list = m.overlays.filter((l) => autoUse(f.model, l, m) && !edited(f, l.image) && !f.auto.has(l.image) && original(f, l.image).ct >= 2); if (!list.length) return;
  const ids = stage.plain(f.model, f.look, m, true), a = stage.plain(f.model, f.base, m), b = stage.plain(f.model, f.look, m);
  for (const l of list) { const im = menuPaint(f.model, m, l, original(f, l.image), ids, a, b, f.autoSet); if (im) f.auto.set(l.image, { ...im, n: ++edits.n }); }
}
const load = guard(async (list) => {
  let note = ''; const all = list; list = [];
  for (const x of all) { if (!isRing(x.name)) { list.push(x); continue; } try { note = addRing(openRing(x.name.replace(/\.bak$/, '').replace(/ \(\d+\)(?=\.kzb$)/, ''), new Uint8Array(await x.arrayBuffer()))) || note; menuId = 'ring'; } catch (e) { console.warn(e); toast(x.name + ': ' + e.message, true); } }
  if (all.length !== list.length) { ringMenus(); await remember(); }
  const got = [], again = [], bad = [];
  for (const x of list) try {
    const name = x.name.replace(/\.bak$/, '').replace(/ \(\d+\)(?=\.kzb$)/, ''), bytes = new Uint8Array(await x.arrayBuffer());
    if (files.some((f) => f.name === name)) again.push([name, bytes]); else { const f = await jpegs(open(name, bytes)); files.push(f); got.push(f); }
  } catch (e) { console.warn(e); bad.push(x.name + ': ' + e.message); }
  ringMenus(); if (got.length) { show(got[0]); await remember(); }
  if (all.length !== list.length) {
    const fresh = [...rings.values()].filter((r) => all.some((x) => famOf(x.name) === r.fam)), have = fresh.find((r) => files.some((f) => f.fam === r.fam)), lone = fresh.filter((r) => !files.some((f) => f.fam === r.fam));
    if (have && !got.length) { if (F().fam !== have.fam) go(files.find((f) => f.fam === have.fam)); menuId = 'ring'; tab = 'menu'; } if (files.length) render();
    if (lone.length) toast('Für den Ring fehlt noch die passende Datei: ' + lone.map((r) => `CARMENU_${r.fam}.kzb`).join(', '), true); else if (note) toast(note.replace(/^\+/, ''), note[0] !== '+');
  }
  if (again.length) { for (const [n, b] of again) { const f = files.find((x) => x.name === n); mark.hold = f.edits === mark.s && mark.hold; mark(f.edits); mark.hold = true; takeOver(f, new Kzb(b, n)); if (f.fam !== F().fam) go(f); } mark.hold = false; mark.s = null; saved = false; keep(); render(); } else if (got.some((f) => f.k.files.some((e) => e.wrong || /~\d+$/.test(e.path)))) toast('Diese Datei wurde schon bearbeitet. Besser: Originale laden und die bearbeitete Datei danach dazuziehen, dann werden ihre Änderungen übernommen.', true);
  if (bad.length) toast('Nicht geladen: ' + bad.join(' · '), true);
});
/** eine Datei herausnehmen; mit der letzten Datei eines Modells gehen auch dessen Änderungen */
const removeFile = guard(async (f) => {
  const last = files.filter((x) => x.fam === f.fam).length === 1, n = f.edits.images.size + new Set([...f.edits.values.keys()].map((k) => k.split('|')[0])).size;
  if (last && n && !confirm(`${f.label} entfernen? Deine ${n === 1 ? 'Änderung' : n + ' Änderungen'} an diesem Modell ${n === 1 ? 'geht' : 'gehen'} dabei verloren.`)) return;
  const now = F(); stage.free(f.model); files.splice(files.indexOf(f), 1); if (last) { sets.delete(f.fam); rings.delete(f.fam); } results = [];
  cur = Math.max(0, files.indexOf(now === f ? files.find((x) => x.fam === f.fam) || files[0] : now)); yaw = pitch = 0; focusImg = null;
  if (files.length) { ready(F()); render(); } else { if (ref) { stage.free(ref.model); ref = null; } mode = 'new'; tab = 'menu'; sel = []; $('#grid').hidden = true; $('#all').textContent = 'Übersicht'; $('#start').hidden = false; for (const x of ['#app', '#more', '#ref']) $(x).hidden = true; $('#files').replaceChildren(); saved = true; }
  toast(f.label + ' entfernt. Die Datei auf deinem PC bleibt.'); keep(); await remember();
});
/** zu einer anderen Datei wechseln; die Grafikdaten der alten werden frei */
function go(f) { if (stage && files[cur] && files[cur] !== f) stage.free(files[cur].model); cur = Math.max(0, files.indexOf(f)); ready(f); yaw = pitch = 0; results = results.filter((r) => r.fam === f.fam); }
function show(f) {
  const old = files[cur]; files.sort((a, b) => a.name.replace('.kzb', '').localeCompare(b.name.replace('.kzb', ''))); if (stage && old) cur = files.indexOf(old); go(f);
  if (!stage) { stage = new Stage($('#cv')); menuId = menuKey(M().menus.find((m) => m.id === 'Fahrzeuginfo') || menu()); }
  $('#start').hidden = true; setTimeout(() => $('#menu [aria-current=true]')?.scrollIntoView({ block: 'center' }), 50); for (const x of ['#app', '#more', '#ref']) $(x).hidden = false;
  render();
}
/** Unterschiede einer bearbeiteten kzb zum geladenen Original als eigene Änderungen übernehmen */
/** gleiches Bild bis auf winzige Rundungen der Grafikkarte */
const alike = (x, b) => { const q = readPng(b); if (!q || q.px.length !== x.px.length) return false; let n = 0; for (let i = 0; i < x.px.length; i++) n += Math.abs(x.px[i] - q.px[i]); return n / x.px.length < 0.6; };
function takeOver(f, other) {
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]); let ni = 0, nv = 0, rest = 0; const own = readParts(ready(f).model, other), known = own.values.size || own.miss.length;
  for (const e of f.k.files) {
    if (!other.has(e.path)) { rest++; continue; }
    const a = f.k.body(e.path), b = other.body(e.path); if (same(a, b)) continue;
    if (e.type === T_IMAGE) { const im = !checkPng(b) && readPng(b), o = pngInfo(a); if (!im || im.w !== o.w || im.h !== o.h) { rest++; continue; } const x = { ...im, n: ++edits.n }; f.edits.images.set(e.path, x); packed.set(x, b.slice()); ni++; continue; }
    let hit = false;
    if (a.length === b.length) for (const name of f.k.props(e.path).keys()) { const u = f.k.floats(e.path, name), v = other.floats(e.path, name); if (v && !same(u, v) && v.every(Number.isFinite)) { f.edits.values.set(e.path + '|' + name, v); nv++; hit = true; } }
    if (!hit && !(known && e.type === 500)) rest++;
  }
  for (const [key, v] of own.values) { f.edits.values.set(key, v); nv++; }
  // bei Einzelteilen ist die Datei neu nummeriert: mit dem vergleichen, was das Programm selbst daraus bauen würde
  if (known) { rest = own.miss.length; const mine = applyParts(f.model, f.edits.values).k; for (const e of mine.files) if (e.type !== T_IMAGE && e.type !== 1121 && !(other.has(e.path) && same(mine.body(e.path), other.body(e.path)))) rest++; }
  if (own.values.size || nv) { const mine = f.edits.images, fresh = [...mine].filter(([p]) => f.k.has(p) && other.has(p)); for (const [p] of fresh) mine.delete(p); f.autoId = null; for (const m of f.model.menus) follow(f, m); for (const [p, e] of fresh) { const x = f.auto?.get(p); if (x && alike(x, other.body(p))) ni--; else mine.set(p, e); } f.autoId = null; }
  toast(`Aus ${other.name} übernommen: ${ni} Bilder und ${nv} Werte.` + (rest ? ` ${rest} andere Unterschiede wurden nicht übernommen.` : ''), !!rest);
}
// Originale und Änderungen bleiben in diesem Browser gespeichert (IndexedDB), nichts verlässt den PC
// Der Name der Datenbank bleibt der alte, sonst wären schon gemerkte Dateien weg
const store = (mode, f) => new Promise((ok, no) => { const q = indexedDB.open('mmi-vorschau', 1); q.onupgradeneeded = () => q.result.createObjectStore('s'); q.onerror = () => no(q.error); q.onsuccess = () => { const db = q.result, t = db.transaction('s', mode), x = f(t.objectStore('s')); t.oncomplete = () => { db.close(); ok(x?.result); }; t.onerror = t.onabort = () => { db.close(); no(t.error); }; }; });
let keepOk = true;
const noKeep = (e) => { console.warn(e); if (keepOk) toast('Dieser Browser kann die Dateien nicht merken. Speichere deine Änderungen als kzb, bevor du das Fenster schließt.', true); keepOk = false; };
const remember = () => store('readwrite', (o) => o.put([...files, ...rings.values()].map((f) => ({ name: f.name, bytes: f.k.b })), 'files')).catch(noKeep);
function keep() { clearTimeout(keep.t); keep.t = setTimeout(() => store('readwrite', (o) => o.put({ sets: [...sets].map(([fam, s]) => ({ fam, values: [...s.values], images: [...s.images].map(([p, e]) => [p, { w: e.w, h: e.h, ct: e.ct, px: e.px, png: packed.get(e) }]) })) }, 'edits')).then(() => (saved = true)).catch(noKeep), 500); }
const restore = async () => {
  const f = await store('readonly', (o) => o.get('files')).catch(() => null); if (!f?.length || files.length) return;
  const e = await store('readonly', (o) => o.get('edits')).catch(() => null);
  for (const x of f) if (isRing(x.name)) { const r = openRing(x.name, x.bytes); rings.set(r.fam, r); } else files.push(await jpegs(open(x.name, x.bytes)));
  if (!files.length) return; ringMenus();
  // Version 2 hatte nur einen Satz Änderungen: der gehört zum Q5, wenn einer geladen ist
  const all = !e ? [] : e.sets || [{ ...e, fam: (files.find((f) => f.fam === 'AU426') || files[0]).fam }];
  for (const s of all) { const t = setOf(s.fam); for (const [k, v] of s.values) t.values.set(k, v); for (const [p, { png, ...x }] of s.images) { const i = { ...x, n: ++edits.n }; t.images.set(p, i); if (png) packed.set(i, png); } }
  show(files.find((f) => f.edits.images.size || f.edits.values.size) || files[0]); toast('Deine Originale und Änderungen vom letzten Mal sind wieder da.');
};

let queued = false;
function draw() { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; try { paint(); } catch (e) { console.error(e); toast(e.message, true); } }); } }
const opts = () => ({ overlay: $('#oOverlay').checked, car: $('#oCar').checked, floor: $('#oFloor').checked, rhd: $('#oRhd').checked, mask: true, yaw, pitch });
function before() { const f = ref || F(), m = f.model.menus.find((x) => menuKey(x) === menuId); return m ? [f.model, f.base, m] : [M(), F().base, menu()]; }
function paint() {
  const S = M().size, c = $('#cv'), box = $('#screen'); box.style.setProperty('--ar', S.w / S.h);
  const w = Math.min(2048, Math.max(S.w, Math.round(box.clientWidth * (devicePixelRatio || 1)))), h = Math.round((w * S.h) / S.w); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const o = { ...opts(), mark: new Set(chosen().map((q) => q.key)), markAlpha: flash };
  if (menu().kind === 'show') { const [sw, sh] = showFit(); for (const [on, key, look] of [[mode !== 'old', 'showNew', F().look], [mode !== 'new', 'showOld', F().base]]) if (on) { const p = showPicture(F(), look, sw, sh, o); F()[key] = { w: sw, h: sh, px: premultiply(new Uint8Array(p.getContext('2d').getImageData(0, 0, sw, sh).data.buffer)) }; } }
  if (mode !== 'old') follow(F(), menu());
  if (mode !== 'old') stage.draw(M(), F().look, menu(), { ...o, clip: mode === 'split' ? [splitAt, 1] : null });
  if (mode !== 'new') { const [m, l, x] = before(); stage.draw(m, l, x, { ...o, clip: mode === 'split' ? [0, splitAt] : null }); }
}
function blink() { clearInterval(blink.t); let n = 6; flash = 0.75; draw(); blink.t = setInterval(() => { flash = --n % 2 ? 0 : 0.75; if (n <= 0) { flash = 0; clearInterval(blink.t); } draw(); }, 280); }

/** Auto so drehen, dass das Teil zu sehen ist (nur wenn es gerade verdeckt ist) */
function face() {
  const list = chosen(); if (!list.length || /ring|show/.test(menu().kind)) return; const seen = (y) => stage.count(M(), F().look, menu(), { ...opts(), yaw: y }, list);
  if (seen(yaw) >= 40) return;
  const best = [0, 60, 120, 180, 240, 300].map((d) => [seen(yaw + d), yaw + d]).reduce((a, b) => (b[0] > a[0] ? b : a));
  if (best[0]) yaw = best[1];
}
let atShow = false;
function render() {
  // das Präsentationsbild hat seine eigene Stellung, die Menüs beginnen immer in Audis Stellung
  if ((menu().kind === 'show') !== atShow) { atShow = !atShow; if (atShow) turnShow('Schräg vorn'); else yaw = pitch = 0; }
  if (tab === 'images') for (const m of M().menus) follow(F(), m); else follow(F(), menu());
  $('#files').replaceChildren(...files.map((f, i) => el('span', { className: 'file' }, el('button', { className: 'chip', 'aria-pressed': i === cur, textContent: f.label, title: f.name, onclick: () => { go(f); render(); } }), el('button', { className: 'x', textContent: '✕', title: 'Datei entfernen', 'aria-label': f.label + ' entfernen', onclick: () => removeFile(f) }))), ...[...rings.values()].filter((r) => files.some((f) => f.fam === r.fam)).map((r) => el('span', { className: 'file' }, el('button', { className: 'chip', title: r.name, textContent: 'Ring · ' + (MODELS[r.fam] || r.fam), 'aria-pressed': F().fam === r.fam && menuId === 'ring', onclick: () => { if (F().fam !== r.fam) go(files.find((f) => f.fam === r.fam)); menuId = 'ring'; tab = 'menu'; yaw = pitch = 0; render(); $('#menu [aria-current=true]')?.scrollIntoView({ block: 'nearest' }); } }), el('button', { className: 'x', textContent: '✕', title: 'Ring-Datei entfernen', 'aria-label': 'Ring entfernen', onclick: () => removeRing(r) }))), ref ? el('button', { className: 'chip', title: 'Vergleichsdatei entfernen', textContent: 'Vorher: ' + ref.label + ' ✕', onclick: () => { stage.free(ref.model); ref = null; render(); } }) : '');
  const nav = $('#menu'), top = nav.scrollTop;
  nav.replaceChildren(...M().menus.map((m) => el('button', { 'aria-current': menuKey(m) === menuKey(menu()), onclick: () => { menuId = menuKey(m); focusImg = null; if (tab !== 'parts') tab = 'menu'; render(); } }, m.label, (m.kind === 'ring' ? ringChanged(F()) : m.kind !== 'show' && m.overlays.some((l) => edited(F(), l.image))) ? el('i', { className: 'dot', title: 'geändert' }) : '')));
  nav.scrollTop = top;
  render.head(); $('#pane').replaceChildren(...{ menu: paneMenu, parts: paneParts, images: paneImages, save: paneSave }[tab]());
  draw();
}
render.head = () => {
  steps();
  document.querySelectorAll('#mode button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.m === mode));
  document.querySelectorAll('#tabs button').forEach((b) => b.setAttribute('aria-selected', b.dataset.t === tab));
  const sp = mode === 'split'; $('#split').hidden = !sp; $('#split').style.left = splitAt * 100 + '%'; $('#split').setAttribute('aria-valuenow', Math.round(splitAt * 100));
  $('#tagl').hidden = mode === 'new'; $('#tagl').textContent = 'Vorher' + (ref ? ': ' + ref.label : ''); $('#tagr').hidden = !sp; $('#tagr').textContent = 'Geändert';
  $('#reset').hidden = !yaw && !pitch;
};

// ---------------------------------------------------------------- Bilder
const isRaw = (f, path) => { const o = original(f, path); return o.ct === 0 || o.ct === 2 || !isPremultiplied(o.px); };
function thumb(im, raw) { const c = el('canvas', { className: 'pic', width: im.w, height: im.h }); c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(raw ? im.px : unpremultiply(im.px)), im.w, im.h), 0, 0); return c; }
function download(name, data, type) { const a = el('a', { href: URL.createObjectURL(new Blob([data], { type })), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
function setImage(path, px, ct) { mark(); keep(); const o = original(F(), path); edits.images.set(path, { w: o.w, h: o.h, px, ct, n: ++edits.n }); saved = false; render(); }
async function decode(file) {
  const b = new Uint8Array(await file.arrayBuffer());
  if (!checkPng(b)) { const p = readPng(b); if (p) return p; }
  const bmp = await createImageBitmap(file, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).catch(() => { throw new Error('Dieses Bild kann der Browser nicht lesen. Nimm PNG, JPG oder WebP.'); });
  const c = new OffscreenCanvas(bmp.width, bmp.height), g = c.getContext('2d'); g.drawImage(bmp, 0, 0);
  return { w: bmp.width, h: bmp.height, px: new Uint8Array(g.getImageData(0, 0, bmp.width, bmp.height).data.buffer) };
}
const replaceImage = guard(async (path, file) => {
  const o = original(F(), path), raw = isRaw(F(), path); let im = await decode(file), note = '';
  if (o.ct > 2 && im.px.every((v, i) => i % 4 !== 3 || v === 255)) note = ' Achtung: Das Bild hat keinen durchsichtigen Hintergrund und verdeckt das Auto.';
  let px = raw ? im.px : premultiply(im.px);
  if (im.w !== o.w || im.h !== o.h) { note = ` Es wurde von ${im.w}×${im.h} auf ${o.w}×${o.h} angepasst.` + note; px = resize({ ...im, px }, o.w, o.h).px; }
  if (o.ct < 3) for (let i = 3; i < px.length; i += 4) px[i] = 255;
  let ct = o.ct, colour = false;
  if (ct === 0 || ct === 4) for (let i = 0; i < px.length; i += 4) if (Math.abs(px[i] - px[i + 1]) > 2 || Math.abs(px[i] - px[i + 2]) > 2) { colour = true; break; }
  if (colour && !/Cubemap/.test(path)) { ct = ct === 0 ? 2 : 6; if (o.ct === 0) note += ' Das Original ist ein Graubild. Farbe braucht auf der Unit mehr Speicher.'; } else if (colour) for (let i = 0; i < px.length; i += 4) px[i] = px[i + 1] = px[i + 2] = Math.round(px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114);
  setImage(path, px, ct); toast(short(path) + ' ersetzt.' + note);
});
function imageCard(path, title) {
  const f = F(), im = f.look.image(path), raw = isRaw(f, path), e = edited(f, path), o = original(f, path);
  const card = el('div', { className: 'card' }, el('div', { className: 'name', textContent: title || short(path) }), el('div', { className: 'dim small', textContent: `${short(path)} · ${im.w}×${im.h} Pixel${e ? ' · geändert' : f.auto?.has(path) ? ' · folgt deinen Farben' : ''}` }), thumb(im, raw),
    el('div', { className: 'row' }, el('button', { textContent: 'Bild ersetzen', onclick: () => { imgTarget = path; $('#pickimg').click(); } }), el('button', { textContent: 'PNG speichern', onclick: () => download(short(path), writePng(im.w, im.h, raw ? im.px : unpremultiply(im.px), im.ct), 'image/png') }),
      o.ct > 2 && el('button', { textContent: 'Leeren', title: 'Bild ganz durchsichtig machen', onclick: () => setImage(path, new Uint8Array(o.w * o.h * 4), o.ct) }), e && el('button', { textContent: 'Zurücknehmen', onclick: () => { mark(); edits.images.delete(path); keep(); render(); } })),
    el('p', { className: 'dim small', style: 'margin:10px 0 0', textContent: 'Zum Bearbeiten: PNG speichern, ändern, wieder hierher ziehen. Größe und Durchsichtigkeit beibehalten.' }));
  dropZone(card, (l) => replaceImage(path, l[0])); return card;
}
function dropZone(e, f) { e.addEventListener('dragover', (v) => { v.preventDefault(); v.stopPropagation(); e.classList.add('over'); }); e.addEventListener('dragleave', () => e.classList.remove('over')); e.addEventListener('drop', (v) => { v.preventDefault(); v.stopPropagation(); e.classList.remove('over'); if (v.dataTransfer.files.length) f([...v.dataTransfer.files]); }); }

function paneMenu() {
  if (menu().kind === 'ring') return paneRing(); if (menu().kind === 'show') return paneShow();
  const m = menu(), l = overlaysOf(m, $('#oRhd').checked);
  if (!l.length) return [el('h2', { textContent: m.label }), el('p', { className: 'dim', textContent: 'Hier zeigt das MMI nur das Auto, ohne zusätzliches Bild. Das Aussehen änderst du unter „Autoteile“.' })];
  const sw = el('label', { className: 'c', style: 'margin-bottom:12px' }, el('input', { type: 'checkbox', id: 'oAuto', checked: autoOn(F()), onchange: (e) => { mark(); if (e.target.checked) edits.values.delete('auto|aus'); else edits.values.set('auto|aus', [1]); saved = false; keep(); render(); } }), el('span', { textContent: 'Autoteile in den Menübildern folgen meinen Farben' }));
  const seen = new Set(), users = (p) => M().menus.filter((x) => x !== m && x.overlays.some((y) => y.image === p)).map((x) => x.label);
  return [el('h2', { textContent: m.label }), sw, ...l.filter((x) => !seen.has(x.image) && seen.add(x.image)).flatMap((x) => { const u = users(x.image); const ret = /_RET$|Retusche/i.test(x.name); return [imageCard(x.image, ret ? 'Retusche' : x.name.replace(/_overlay/, '').replace(/_/g, ' ')), ret && el('p', { className: 'dim small', textContent: 'Kleine graue Korrekturen von Audi für das silberne Serienauto. Bei einer anderen Wagenfarbe sieht man sie als Flecken: dann „Leeren“ drücken.' }), x.light && imageCard(x.light, 'Lichtmaske'), u.length ? el('p', { className: 'dim small', textContent: 'Wird auch benutzt in: ' + u.join(', ') }) : '']; }).filter(Boolean)];
}
function paneImages() {
  const all = F().k.files.filter((f) => f.type === T_IMAGE).map((f) => f.path);
  if (focusImg && F().k.has(focusImg)) return [el('button', { textContent: '← Alle Bilder', onclick: () => { focusImg = null; render(); }, style: 'margin-bottom:12px' }), imageCard(focusImg)];
  const list = el('div', { className: 'imgs' }), fill = (q) => list.replaceChildren(...all.filter((p) => p.toLowerCase().includes(q.toLowerCase())).map((p) => { const im = F().look.image(p), k = Math.min(1, 256 / Math.max(im.w, im.h)); return el('button', { title: p, onclick: () => { focusImg = p; render(); } }, thumb(k < 1 ? resize(im, Math.max(1, Math.round(im.w * k)), Math.max(1, Math.round(im.h * k))) : im, isRaw(F(), p)), el('span', { className: 'name', textContent: short(p) + (edited(F(), p) ? ' ●' : F().auto?.has(p) ? ' ◐' : '') })); }));
  fill(''); return [el('input', { id: 'search', type: 'search', placeholder: 'Bild suchen', 'aria-label': 'Bild suchen', oninput: (e) => fill(e.target.value) }), list];
}

// ---------------------------------------------------------------- Autoteile
const hex = (v) => '#' + v.map((x) => Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16).padStart(2, '0')).join(''), rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
/** gewählte Teile des aktuellen Modells, auf Wunsch mit dem Gegenstück der anderen Seite */
const picked = () => sel.map((k) => M().byKey.get(k)).filter(Boolean);
const chosen = () => { const l = picked(); return both ? [...new Set(l.flatMap((q) => (q.twin ? [q, q.twin] : [q])))] : l; };
const val = (q, name) => F().look.value(q.mat, name, q.key), isGlass = (q) => /GlassShader/.test(q.mat);
const changedKeys = () => new Set([...edits.values.keys()].map((k) => k.split('|')[0]).filter((k) => k !== 'ring' && k !== 'auto'));
const PAINT = (q) => /\/(CarLack_Shader|B9_CarPaintMaterial)(~\d+)?$/.test(q.mat) && ['Karosserie', 'Spiegel und Griffe'].includes(q.group);
/** Wert für mehrere Teile setzen; to(alter Wert) liefert den neuen */
function setValue(items, name, to) {
  mark(); steps(); for (const q of items) { const v = val(q, name); if (v) edits.values.set(q.key + '|' + name, to(v)); }
  saved = false; if (mode === 'old') { mode = 'new'; render.head(); } keep(); draw();
}
function colour(items, name, label, main) {
  const v = items.map((q) => val(q, name)).find(Boolean); if (!v) return null;
  let s = Math.max(...v.slice(0, 3)), c = s ? v.slice(0, 3).map((x) => x / s) : [1, 1, 1];
  const out = el('output'), bar = el('input', { type: 'range', min: 0, max: Math.max(150, Math.ceil(s * 100)), value: s * 100, 'aria-label': label + ' Stärke', oninput: (e) => { s = e.target.value / 100; put(); }, onchange: () => render() });
  const label2 = () => { out.textContent = Math.round(s * 100) + ' %'; bar.value = s * 100; }, put = () => { label2(); setValue(items, name, (o) => [...c.map((x) => x * s), ...o.slice(3)]); }; label2();
  return el('div', { className: 'ctl' }, el('span', { textContent: label }), el('input', { type: 'color', value: hex(c), 'aria-label': label + ' Farbe', oninput: (e) => { const n = rgb(e.target.value), m = Math.max(...n); if (m) { c = n.map((x) => x / m); s = Math.max(s, main ? m * 0.5 : 0.25); } else s = 0; put(); }, onchange: () => render() }), bar, out);
}
/** Flächen der Teile in ihrer Textur (ohne Bodenspiegelung, die nutzt ein Material für alles): 1 = diese Teile, mit 3 Pixeln Rand, soweit dort kein anderes Teil liegt */
function area(items, tex, w, h) {
  const mo = M(), keys = new Set(items.map((q) => q.key)), id0 = [...keys].sort().join() + tex; if (mo.area?.id === id0) return mo.area.own;
  const own = new Uint8Array(w * h);
  for (const n of mo.car) { const g = mo.mesh(n.mesh); for (const p of g.parts) {
    const id = !p.mat || !mo.k.has(p.mat) || mo.k.link(p.mat, 'Texture') !== tex ? 0 : keys.has(p.key) ? 1 : 2; if (!id) continue;
    for (let i = 0; i < p.idx.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((j) => { const o = 8 * p.idx[i + j]; return [g.data[o + 6] * w - 0.5, (1 - g.data[o + 7]) * h - 0.5]; }), d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
      const x0 = Math.floor(Math.min(a[0], b[0], c[0])), x1 = Math.ceil(Math.max(a[0], b[0], c[0])), y0 = Math.floor(Math.min(a[1], b[1], c[1])), y1 = Math.ceil(Math.max(a[1], b[1], c[1])); if (!d || x1 - x0 > w || y1 - y0 > h) continue;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / d, v = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / d;
        if (u >= -1e-6 && v >= -1e-6 && u + v <= 1.000001) { const q = (((y % h) + h) % h) * w + (((x % w) + w) % w); if (own[q] !== 1) own[q] = id; }
      }
    }
  } }
  for (let k = 0; k < 3; k++) { const add = []; for (let i = 0; i < own.length; i++) if (!own[i] && (own[i - 1] === 1 || own[i + 1] === 1 || own[i - w] === 1 || own[i + w] === 1)) add.push(i); for (const i of add) own[i] = 1; }
  mo.area = { id: id0, own }; return own;
}
/** Bemalung dieser Teile aus der Textur nehmen: zurück aufs Original, mit neutral = true ohne Farbton */
function retouch(items, neutral) {
  for (const tex of new Set(items.map((q) => M().k.link(q.mat, 'Texture')).filter(Boolean))) {
    const path = M().k.images(tex)[0]; if (!path || M().k.isJpeg(path)) continue;
    const base = original(F(), path), e = edited(F(), path); if (!e && base.ct === 0) continue;          // graue Originaltextur: nichts zu tun
    const from = (e || base).px, own = area(items, tex, base.w, base.h); let px = null;
    for (let i = 0, d = 0; i < own.length; i++, d += 4) {
      if (own[i] !== 1) continue;
      let [a, b, c] = [base.px[d], base.px[d + 1], base.px[d + 2]]; const m = Math.max(a, b, c); if (neutral && m - Math.min(a, b, c) > 12) a = b = c = m;
      if (from[d] !== a || from[d + 1] !== b || from[d + 2] !== c) { px ||= new Uint8Array(from); px[d] = a; px[d + 1] = b; px[d + 2] = c; }
    }
    if (!px) continue;
    mark();
    if (px.every((x, i) => x === base.px[i])) edits.images.delete(path); else {
      let ct = base.ct; if (ct === 0 || ct === 4) for (let i = 0; i < px.length; i += 4) if (px[i] !== px[i + 1] || px[i] !== px[i + 2]) { ct = ct ? 6 : 2; break; }
      edits.images.set(path, { w: base.w, h: base.h, px, ct, n: ++edits.n });
    }
  }
  keep(); draw();
}
/** eine Farbe für die Teile: setzt Licht- und Schattenfarbe zusammen, so dass man sie auch sieht */
function paint1(items, c) {
  retouch(items, true);
  // farbiger Glanz würde die neue Farbe verfälschen
  for (const n of ['SpecularColor', 'CubemapColor']) { const l = items.filter((q) => { const v = val(q, n); return v && Math.max(...v.slice(0, 3)) - Math.min(...v.slice(0, 3)) > 0.02; }); if (l.length) setValue(l, n, (v) => { const m = Math.max(...v.slice(0, 3)); return [m, m, m, ...v.slice(3)]; }); }
  for (const [name, part] of [['Ambient', 0.9], ['Diffuse', 0.5]]) setValue(items, name, (v) => [...c.map((x) => x * part), ...v.slice(3)]);
}
function undoParts(items) {
  mark(); const keys = new Set(items.map((q) => q.key)); for (const k of [...edits.values.keys()]) if (keys.has(k.split('|')[0])) edits.values.delete(k);
  // gilt für das ganze Material noch eine Änderung, behalten diese Teile ausdrücklich ihr Original
  for (const q of items) for (const n of F().k.props(q.mat).keys()) if (edits.values.has(q.mat + '|' + n)) edits.values.set(q.key + '|' + n, F().k.floats(q.mat, n));
  retouch(items.filter((q) => !isGlass(q)), false); keep(); render();
}
// Bei kleiner Glanzschärfe (Grillrahmen: 0) läge der Glanz als grauer Schleier über dem ganzen Teil, deshalb setzt die Schnellwahl sie mit hoch
const LOOKS = { 'Schwarz glänzend': { Ambient: 0.03, Diffuse: 0.03, SpecularColor: 0.5, CubemapColor: 0.15 }, 'Schwarz matt': { Ambient: 0.05, Diffuse: 0.04, SpecularColor: 0.04, CubemapColor: 0.01 } };
function scalar(items, name, label, max, step) {
  const v = items.map((q) => val(q, name)).find(Boolean); if (!v) return null; const out = el('output', { textContent: +v[0].toFixed(2) });
  return el('div', { className: 'ctl' }, el('span', { textContent: label }), el('span'), el('input', { type: 'range', min: 0, max: Math.max(max, v[0]), step, value: v[0], 'aria-label': label, oninput: (e) => { out.textContent = e.target.value; setValue(items, name, () => [+e.target.value]); } }), out);
}
/** Teile wählen; add = zur Auswahl dazu oder wieder heraus */
function choose(items, add) {
  const keys = items.map((q) => q.key);
  if (add) { const had = keys.every((k) => sel.includes(k)); sel = had ? sel.filter((k) => !keys.includes(k)) : [...new Set([...sel, ...keys])]; } else sel = keys;
  tab = 'parts'; face(); render(); if (sel.length) blink();
}
const openGroups = new Set();
function paneParts() {
  const all = M().items, own = changedKeys(), isNew = (q) => own.has(q.key) || own.has(q.mat), out = [], base = picked(), items = chosen(), on = new Set(items.map((q) => q.key));
  if (!items.length) out.push(el('p', { className: 'dim', textContent: 'Klick auf eine Stelle am Auto oder wähle ein Teil aus der Liste. Es blinkt dann in der Vorschau. Mit Strg nimmst du weitere Teile dazu.' }));
  else {
    const solid = items.filter((q) => !isGlass(q)), glass = items.filter(isGlass), now = (solid.length && val(solid[0], 'Ambient')) || [0, 0, 0], top = Math.max(...now.slice(0, 3), 0.9), sides = base.some((q) => q.twin);
    const title = base.length === 1 ? (both && base[0].twin ? base[0].name : base[0].label) : `${items.length} Teile gewählt`, tex = [...new Set(solid.map((q) => F().k.images(F().k.link(q.mat, 'Texture'))[0]).filter((t) => t && !F().k.isJpeg(t)))];
    out.push(el('div', { className: 'card' }, el('div', { className: 'name', textContent: title }), el('div', { className: 'dim small', textContent: base.length === 1 ? base[0].group + (both && base[0].twin ? ' · links und rechts' : '') : [...new Set(items.map((q) => q.group))].join(', ') }),
      sides && el('label', { className: 'c', style: 'margin-top:10px' }, el('input', { type: 'checkbox', id: 'both', checked: both, onchange: (e) => { both = e.target.checked; render(); blink(); } }), 'Beide Seiten gleich'),
      solid.length > 0 && el('div', { className: 'row', style: 'margin:12px 0' }, el('label', { className: 'c big' }, el('input', { type: 'color', id: 'paint', value: hex(now.slice(0, 3).map((x) => x / top)), oninput: (e) => paint1(solid, rgb(e.target.value)), onchange: () => render() }), 'Farbe wählen'),
        ...Object.entries(LOOKS).map(([t, l]) => el('button', { textContent: t, onclick: () => { for (const [n, x] of Object.entries(l)) setValue(solid, n, (v) => [x, x, x, ...v.slice(3)]); if (l.SpecularColor > 0.1) setValue(solid, 'SpecularExponent', (v) => [Math.max(v[0], 40)]); render(); } }))),
      solid.some((q) => F().k.images(F().k.link(q.mat, 'Texture')).some((t) => F().k.isJpeg(t))) && el('p', { className: 'dim small', textContent: 'Dieses Teil hat eine farbige JPG-Textur. Sie bleibt, wie sie ist: Du kannst das Teil heller, dunkler oder schwarz machen, aber nicht in jede Farbe umfärben.' }),
      el('div', { className: 'dim small', textContent: 'Feineinstellung' }), colour(solid, 'Diffuse', 'Im Licht', true), colour(solid, 'Ambient', 'Im Schatten', true), colour(items, 'SpecularColor', 'Glanzlicht'), scalar(items, 'SpecularExponent', 'Glanzschärfe', 150, 0.5), colour(items, 'CubemapColor', 'Spiegelung'), scalar(glass, 'BlendIntensity', 'Deckkraft', 1, 0.01),
      el('div', { className: 'row', style: 'margin-top:12px' }, el('button', { textContent: items.length > 1 ? 'Teile zeigen' : 'Teil zeigen', onclick: () => { face(); blink(); } }), items.some(isNew) && el('button', { textContent: 'Zurücknehmen', onclick: () => undoParts(items) }), el('button', { textContent: 'Auswahl aufheben', onclick: () => { sel = []; render(); } })),
      tex.length === 1 ? el('p', { className: 'dim small', style: 'margin:12px 0 0' }, 'Textur: ', el('button', { textContent: short(tex[0]), onclick: () => { focusImg = tex[0]; tab = 'images'; render(); } })) : ''));
  }
  // graue Korrekturbilder fürs silberne Serienauto: bei anderer Farbe alle auf einmal leeren
  const spots = [...new Set(M().menus.flatMap((m) => m.overlays).filter((l) => /_RET$|Retusche/i.test(l.name) && original(F(), l.image).ct > 2 && !edited(F(), l.image)).map((l) => l.image))];
  if (spots.length && all.some((q) => PAINT(q) && isNew(q))) out.push(el('div', { className: 'card' }, el('div', { className: 'name', textContent: 'Graue Flecken auf dem Lack?' }), el('p', { className: 'dim small', textContent: 'Audi legt in manchen Menüs kleine graue Korrekturbilder über das silberne Serienauto. Bei deiner Farbe sieht man sie als Flecken.' }), el('button', { id: 'spots', textContent: spots.length === 1 ? 'Korrekturbild leeren' : `Alle ${spots.length} Korrekturbilder leeren`, onclick: () => { mark(); for (const p of spots) { const o = original(F(), p); edits.images.set(p, { w: o.w, h: o.h, px: new Uint8Array(o.w * o.h * 4), ct: o.ct, n: ++edits.n }); } saved = false; keep(); render(); } })));
  const row = (q) => { const d = val(q, 'Ambient') || [0.5, 0.5, 0.5]; return el('button', { 'aria-pressed': on.has(q.key), onclick: (e) => choose([q], e.ctrlKey || e.metaKey || e.shiftKey) }, el('i', { className: 'sw', style: 'background:' + hex(d.slice(0, 3)) }), el('span', { textContent: q.label }), isNew(q) ? el('i', { className: 'dot', title: 'geändert' }) : ''); };
  const box = el('div', { className: 'parts' }), fill = () => {
    const t = find.trim().toLowerCase();
    if (t) { const hit = all.filter((q) => (q.label + ' ' + q.group).toLowerCase().includes(t)); box.replaceChildren(hit.length > 1 ? el('button', { className: 'all', textContent: `Alle ${hit.length} Treffer wählen`, onclick: () => choose(hit) }) : '', ...hit.map(row), hit.length ? '' : el('p', { className: 'dim', textContent: 'Kein Teil mit diesem Namen.' })); return; }
    box.replaceChildren(el('button', { className: 'all', id: 'allpaint', textContent: 'Ganzer Lack (alle Blechteile, Spiegel, Griffe)', onclick: () => choose(all.filter(PAINT)) }),
      ...GROUPS.filter((g) => all.some((q) => q.group === g)).map((g) => {
        const l = all.filter((q) => q.group === g), d = el('details', { open: openGroups.has(g) || (base.length < 9 && base.some((q) => q.group === g)), ontoggle: () => { if (d.open) { openGroups.add(g); if (!d.dataset.full) { d.dataset.full = 1; d.append(el('button', { className: 'all', textContent: `Alle ${l.length} wählen`, onclick: () => choose(l) }), ...l.map(row)); } } else openGroups.delete(g); } }, el('summary', {}, g, el('span', { className: 'dim small', textContent: '  ' + l.length }), l.some(isNew) ? el('i', { className: 'dot' }) : ''));
        return d;
      }));
  };
  fill(); return [...out, el('h2', { textContent: `Einzelteile (${all.length})` }), el('input', { id: 'findpart', type: 'search', placeholder: 'Teil suchen, z. B. Tür', 'aria-label': 'Teil suchen', value: find, oninput: (e) => { find = e.target.value; fill(); } }), box];
}

// ---------------------------------------------------------------- Speichern
const packed = new WeakMap();
function pngs(f, only) { const o = new Map(); for (const [p, e] of only || f.edits.images) { if (!f.k.has(p)) continue; const i = pngInfo(f.k.body(p)); if (i.w !== e.w || i.h !== e.h) { o.skipped = [...(o.skipped || []), short(p)]; continue; } let c = packed.get(e); if (!c) packed.set(e, (c = writePng(e.w, e.h, e.px, e.ct))); o.set(p, c); } return o; }
const save = guard(async (blank) => {
  const note = async (t) => { toast(t); await new Promise((r) => setTimeout(r, 30)); };
  await note('Datei wird gebaut und geprüft …'); const list = family(); results = [];
  for (const f of list) {
    let im = null; ready(f);
    if (blank) { im = new Map(); for (const l of f.model.layers) if (l !== f.model.mask) { const o = original(f, l.image); if (o.ct > 2) im.set(l.image, { w: o.w, h: o.h, ct: o.ct, px: new Uint8Array(o.w * o.h * 4) }); } }
    if (!blank) for (const m of f.model.menus) follow(f, m);
    const p = pngs(f, im); let i = 0; if (!blank) for (const [path, e] of f.auto) { i++; if (p.has(path)) continue; if (!packed.has(e)) { await note(`${f.label}: Menübild ${i} von ${f.auto.size} …`); packed.set(e, writePng(e.w, e.h, e.px, e.ct, true)); } p.set(path, packed.get(e)); }
    await note(`${f.label}: Datei wird geprüft …`);
    const a = applyParts(ready(f).model, blank ? new Map() : f.edits.values), r = a.k.build(p, a.values); results.push({ name: f.name, fam: f.fam, blank, auto: blank ? 0 : f.auto.size, ...r, grown: r.bytes.length - f.k.b.length, added: a.added, skipped: p.skipped, missing: blank ? [] : [...changedKeys()].filter((k) => k.includes('#') && !f.model.byKey.has(k)) });
  }
  if (!blank && !changedKeys().size && ![...edits.images.keys()].some((p) => F().k.has(p)) && !family().some((f) => f.k.files.some((e) => e.wrong))) results = [];       // nur der Ring ist geändert
  const rg = ringOf(F()), pic = rg && !blank && ringChanged(F()) ? ringImage(F()) : null;
  if (pic && rg.virtual) results.push({ name: rg.name, fam: rg.fam, png: true, bytes: writePng(pic.w, pic.h, unpremultiply(pic.px), 6), log: [], missing: [], added: 0 });
  else if (pic) { const { png, bits } = ringPng(pic, rg.k.file(rg.path).room), r = rg.k.build(new Map([[rg.path, png]]), new Map()); results.push({ name: rg.name, fam: rg.fam, ring: true, bits, ...r, added: 0, missing: [] }); }
  for (const r of results) { download(r.name, r.bytes, r.png ? 'image/png' : 'application/octet-stream'); await new Promise((x) => setTimeout(x, 400)); r.size = r.bytes.length; r.bytes = null; }
  if (!blank) saved = true;
  toast('Gespeichert. Die Dateien liegen im Download-Ordner.'); render();
});
function paneSave() {
  const mine = family(), rg = ringOf(F()), ringNew = ringChanged(F()), ni = edits.images.size, parts = changedKeys(), out = [el('h2', { textContent: 'Neue kzb speichern' + (MODELS[F().fam] ? ' für ' + MODELS[F().fam] : '') })];
  out.push(ni || parts.size ? el('details', { style: 'margin-bottom:14px' }, el('summary', { textContent: `${ni} Bilder und ${parts.size} Teile geändert` }), el('ul', { className: 'log' }, [...edits.images.keys()].map((p) => el('li', { textContent: 'Bild: ' + short(p) })), [...parts].map((p) => el('li', { textContent: p.includes('#') ? 'Teil: ' + (M().byKey.get(p)?.label || short(p)) : 'Material: ' + short(p) })))) : el('p', { className: 'dim', textContent: 'Noch nichts geändert.' }));
  const fix = mine.some((f) => f.k.files.some((e) => e.wrong));
  out.push(el('button', { className: 'main', disabled: !ni && !parts.size && !fix && !ringNew, textContent: mine.length + ringNew > 1 ? `${mine.length + ringNew} Dateien speichern` : 'Datei speichern', onclick: () => save(false) }));
  if (mine.length + ringNew > 1) out.push(el('p', { className: 'dim small', style: 'margin-top:8px', textContent: 'Deine Änderungen kommen in: ' + [...mine, ...(ringNew ? [rg] : [])].map((f) => f.name).join(', ') }));
  if (rg?.virtual) out.push(el('p', { className: 'dim small', style: 'margin-top:8px', textContent: `Das Ring-Bild kommt als PNG dazu. Lade einmal MAINWIZARD_${F().fam}.kzb, dann baut das Programm gleich die fertige Ring-Datei und merkt sie sich.` }));
  if (ni || parts.size) out.push(el('p', { style: 'margin-top:10px' }, el('button', { textContent: 'Alle Änderungen verwerfen', onclick: () => { if (!confirm('Alle Änderungen an diesem Modell verwerfen? Danach siehst du wieder das Original. Mit „Rückgängig“ holst du sie zurück, solange das Fenster offen ist.')) return; mark(); edits.images.clear(); edits.values.clear(); results = []; keep(); render(); } })));
  for (const r of results) {
    if (r.png) { out.push(el('div', { className: 'card', style: 'margin-top:14px' }, el('div', { className: 'name', textContent: r.name }), el('p', { className: 'small', textContent: 'Auto für den Hauptmenü-Ring als Bild mit durchsichtigem Hintergrund. Das ist noch keine Datei für die Unit, dafür einmal die MAINWIZARD dazuladen.' }))); continue; }
    out.push(el('div', { className: 'card', style: 'margin-top:14px' }, el('div', { className: 'name', textContent: r.name + (r.blank ? ' (ohne Menübilder)' : '') }), el('p', { className: 'small', textContent: r.ring ? 'Auto im Hauptmenü-Ring, Bild am alten Platz eingesetzt.' + (r.bits < 8 ? ` Farbabstufungen leicht verringert (${r.bits} Bit), damit es genau hineinpasst.` : '') : (r.auto ? `Menübilder an deine Farben angepasst: ${r.auto} · ` : '') + `Bilder am alten Platz: ${r.log.filter((l) => l.how === 'ersetzt').length} · größer als vorher: ${r.log.filter((l) => l.how === 'größer').length} · geänderte Werte: ${r.log.filter((l) => l.value).length} · neue Materialien: ${r.added} · korrigierte Längen: ${r.log.filter((l) => l.how === 'Länge korrigiert').length}` }),
      r.grown > 500000 && el('div', { className: 'warn', textContent: `Die Datei ist ${kb(r.grown)} größer geworden. Teste sie zuerst auf der Bench: Eine sehr große Textur hat die HMI schon einmal abstürzen lassen.` }),
      r.missing.length > 0 && el('div', { className: 'warn', textContent: 'Diese Teile gibt es in dieser Datei nicht: ' + r.missing.map((k) => k.split('#')[1].replace(/_/g, ' ')).join(', ') }),
      r.skipped && el('div', { className: 'warn', textContent: 'Nicht übernommen, weil die Bildgröße in dieser Datei anders ist: ' + r.skipped.join(', ') }),
      el('div', { className: 'small', textContent: 'Prüfsumme auf der Unit (cksum):' }), el('pre', { textContent: `${r.cksum} ${r.size} ${r.name}` })));
  }
  out.push(el('div', { className: 'card', style: 'margin-top:14px' }, el('div', { className: 'name', textContent: 'Originale' }), el('p', { className: 'dim small', textContent: 'Das Programm merkt sich deine Originale und Änderungen in diesem Browser. Gespeichert wird immer aus dem Original plus Änderungen. Hast du schon eine bearbeitete kzb? Zieh sie ins Fenster, dann werden ihre Änderungen übernommen.' }),
    el('div', { className: 'row' }, el('button', { textContent: 'Aus bearbeiteter kzb übernehmen', onclick: () => $('#pick').click() }), el('button', { textContent: 'Dateien vergessen', onclick: async () => { if (!confirm('Originale und Änderungen aus diesem Browser löschen? Die Dateien auf deinem PC bleiben.')) return; clearTimeout(keep.t); await store('readwrite', (o) => o.clear()); saved = true; location.reload(); } }))));
  out.push(el('p', { className: 'dim small', style: 'margin-top:14px', textContent: 'Vor dem Einspielen: Original auf der Unit sichern, nach dem Kopieren cksum vergleichen, dann sync und stromlos neu starten.' }),
    el('details', {}, el('summary', { textContent: 'Testversion ohne Menübilder' }), el('p', { className: 'dim small', style: 'margin:8px 0', textContent: 'Speichert die Dateien dieses Modells mit durchsichtigen Menübildern, um auf der Unit nur das Auto zu sehen. Deine Änderungen sind darin nicht enthalten.' }), el('button', { textContent: 'Leere Version speichern', onclick: () => save(true) })));
  return out;
}

// ---------------------------------------------------------------- Bedienung
$('#pick').onchange = (e) => { load([...e.target.files]); e.target.value = ''; };
$('#pickref').onchange = guard(async (e) => { const x = e.target.files[0]; e.target.value = ''; if (!x) return; const n = await jpegs(open(x.name, new Uint8Array(await x.arrayBuffer()))); ready(n); if (ref) stage.free(ref.model); ref = n; mode = 'split'; render(); });
$('#pickimg').onchange = (e) => { const x = e.target.files[0]; e.target.value = ''; if (!x || !imgTarget) return; if (RING_CAR.test(imgTarget)) replaceRing(x); else replaceImage(imgTarget, x); };
$('#pickbg').onchange = guard(async (e) => { const x = e.target.files[0]; e.target.value = ''; if (!x) return; showSet.image = await createImageBitmap(x).catch(() => { throw new Error('Dieses Bild kann der Browser nicht lesen. Nimm PNG, JPG oder WebP.'); }); showSet.bg = 'bild'; render(); });
$('#more').onclick = () => $('#pick').click(); $('#ref').onclick = () => $('#pickref').click();
$('#drop').onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#pick').click(); } };
dropZone($('#drop'), load); addEventListener('dragover', (e) => e.preventDefault()); addEventListener('drop', (e) => { e.preventDefault(); const l = [...e.dataTransfer.files].filter((f) => /\.(kzb|bak)$/i.test(f.name)); if (l.length) load(l); });
$('#mode').onclick = (e) => { if (e.target.dataset.m) { mode = e.target.dataset.m; render(); } }; $('#tabs').onclick = (e) => { if (e.target.dataset.t) { tab = e.target.dataset.t; focusImg = null; render(); } };
for (const s of ['#oOverlay', '#oCar', '#oFloor', '#oRhd']) $(s).onchange = render;
$('#undo').onclick = () => step('undo', 'redo'); $('#redo').onclick = () => step('redo', 'undo');
addEventListener('keydown', (e) => { if (!(e.ctrlKey || e.metaKey) || /search|text/.test(e.target.type) || !files.length) return; const k = e.key.toLowerCase(); if (k === 'z' && !e.shiftKey) { e.preventDefault(); step('undo', 'redo'); } else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); step('redo', 'undo'); } });
$('#reset').onclick = () => { if (menu().kind === 'show') turnShow('Schräg vorn'); else yaw = pitch = 0; render(); };
$('#shot').onclick = () => { if (menu().kind === 'show') return saveShow(); flash = 0; paint(); $('#cv').toBlob((b) => download(menu().label.replace(/[^\wäöüÄÖÜß-]+/g, '_') + '.png', b, 'image/png')); };
$('#all').onclick = async () => {
  const g = $('#grid'); if (!g.hidden) { g.hidden = true; $('#all').textContent = 'Übersicht'; return; }
  g.hidden = false; $('#all').textContent = 'Übersicht schließen'; g.replaceChildren(); const S = M().size, keep = menuId;
  for (const m of M().menus) {
    if (g.hidden) break; if (m.kind === 'show') continue;
    const [mo, lo, mm] = mode === 'old' ? (menuId = menuKey(m), before()) : [M(), F().look, m]; menuId = keep; if (mode !== 'old') follow(F(), m);
    stage.draw(mo, lo, mm, { ...opts(), yaw: 0, pitch: 0 });
    const x = 0.34, c = el('canvas', { width: 420, height: Math.round((420 * S.h) / (S.w * (1 - x))) }); c.getContext('2d').drawImage($('#cv'), $('#cv').width * x, 0, $('#cv').width * (1 - x), $('#cv').height, 0, 0, c.width, c.height);
    g.append(el('button', { onclick: () => { menuId = menuKey(m); tab = 'menu'; render(); scrollTo({ top: 0, behavior: 'smooth' }); } }, c, el('span', { textContent: m.label }))); await new Promise((r) => setTimeout(r));
  }
  draw();
};
{ let d = null; const c = $('#cv');
  c.onpointerdown = (e) => { d = { x: e.clientX, y: e.clientY, yaw, pitch, moved: false }; c.setPointerCapture(e.pointerId); };
  c.onpointermove = (e) => { if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (Math.abs(dx) + Math.abs(dy) > 5) d.moved = true; if (d.moved && menu().kind !== 'ring') { yaw = d.yaw + dx * 0.4; pitch = d.pitch + dy * 0.2; const lim = stage.tilt(M(), menu(), yaw); pitch = Math.max(lim[0], Math.min(lim[1], pitch)); $('#reset').hidden = false; draw(); } };
  c.onpointerup = (e) => { if (d && !d.moved) { const r = c.getBoundingClientRect(), S = M().size, at = [((e.clientX - r.left) / r.width) * S.w, ((e.clientY - r.top) / r.height) * S.h], hit = menu().kind === 'show' ? null : menu().kind === 'ring' ? ringPick(F(), ...at) : stage.pick(M(), F().look, menu(), opts(), ...at); if (hit) choose([hit], e.ctrlKey || e.metaKey || e.shiftKey); else draw(); } d = null; };
  c.onpointercancel = () => (d = null);
  const s = $('#split'), move = (x) => { splitAt = Math.max(0.36, Math.min(1, x)); s.style.left = splitAt * 100 + '%'; draw(); }; let on = false;
  s.onpointerdown = (e) => { on = true; s.setPointerCapture(e.pointerId); }; s.onpointermove = (e) => { if (on) { const r = $('#screen').getBoundingClientRect(); move((e.clientX - r.left) / r.width); } }; s.onpointerup = () => (on = false);
  s.onkeydown = (e) => { if (e.key === 'ArrowLeft') move(splitAt - 0.02); if (e.key === 'ArrowRight') move(splitAt + 0.02); }; }
addEventListener('resize', () => files.length && draw());
addEventListener('beforeunload', (e) => { if (!saved) e.preventDefault(); });
restore().catch((e) => { console.error(e); toast('Die gemerkten Dateien ließen sich nicht laden: ' + e.message, true); });
