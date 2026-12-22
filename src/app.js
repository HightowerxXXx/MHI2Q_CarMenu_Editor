const $ = (s) => document.querySelector(s);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); for (const [k, v] of Object.entries(props)) if (k.includes('-') || k === 'role') e.setAttribute(k, v); e.append(...kids.flat().filter((x) => x != null && x !== false)); return e; };
const short = (p) => p.split('/').pop(), kb = (n) => (n / 1024).toLocaleString('de-DE', { maximumFractionDigits: 0 }) + ' KB';
// durch Markieren am 3D-Modell bestimmt; unbekannte Teile zeigen ihren Namen aus der Datei
const PARTS = {
  '': { CarLack_Shader: 'Karosserie', CarLack_Shader_darker: 'Leisten am Heck', Scheinwerfer_dunkler: 'Scheinwerfer', Reiling: 'Dachreling, Fensterleisten', Q7_Alu_diffusor: 'Schweller, Lippe vorn und hinten', Chrom: 'Audi-Ringe, Schriftzug', Chrome: 'Grillrahmen, Audi-Ringe', Q7_rim: 'Felgen', Q7_Rubber: 'Reifen',
    Q7_KunstoffMat: 'Grill innen, Radläufe, Scheibenrahmen', Q7_Grillstreben: 'Grillstreben, Nebelleisten', Q7_RearLights: 'Rückleuchten', Singleframe: 'Grillrahmen', Scheinwerfer_Glass: 'Scheinwerferglas', Glass_Sides: 'Seitenscheiben', Glass_Rear: 'Rückleuchtenglas', Glass_front_rear: 'Front- und Heckscheibe', Glass_New: 'Scheiben',
    B9_CarPaintMaterial: 'Karosserie', B9_Plastic: 'Grill innen, Lufteinlässe, Scheibenrahmen', B9_Plastic_darker: 'Radläufe', B9_Alu: 'Grillrahmen, Audi-Ringe, Zierleisten', B9_RearLights: 'Rückleuchten', B9_rim: 'Felgen', B9_Rubber: 'Reifen' },
  AU491: { B9_Plastic_darker: '', B9_Alu: 'Grillrahmen, Audi-Ringe' }, AU492: { B9_Plastic_darker: '', B9_Alu: 'Grillrahmen, Audi-Ringe, Dachreling' }, AU496: { B9_Plastic: 'Grill innen, Radläufe, Scheibenrahmen', B9_Alu: 'Grillrahmen, Audi-Ringe, Dachreling' },
  AU494: { Scheinwerfer_Glass: 'Scheiben', Glass_New: 'Scheinwerferglas' },
  AU495: { B9_Plastic: 'Stoffverdeck', B9_Plastic_darker: 'Grill innen, Lufteinlässe, Scheibenrahmen', AU495_Halbtransparenter_Primer_Mat: 'Streifen oben an der Frontscheibe' },
  AU736: { Q7_Grillmat: 'Grillstreben', Q7_Alu: 'Audi-Ringe, Schriftzug', Reiling: 'Dachreling', Q7_KunstoffMat_x1: 'Säulen zwischen den Seitenscheiben', Chromrand: 'Fensterleisten', Glass_New: 'Seiten- und Heckscheibe', Glass_Front: 'Frontscheibe' } };
const partName = (m) => { const n = short(m); return PARTS[F().fam]?.[n] ?? PARTS[''][n] ?? ''; };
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
let results = [], stage, cur = 0, ref = null, menuId = null, mode = 'new', tab = 'menu', part = null, focusImg = null, yaw = 0, pitch = 0, splitAt = 0.84, flash = 0, imgTarget = null, saved = true;

const F = () => files[cur], M = () => F().model, menuKey = (m) => m.key || m.id, menu = () => M().menus.find((m) => menuKey(m) === menuId) || M().menus[0];
function toast(t, err) { const b = $('#toast'); b.textContent = t; b.className = err ? 'err' : ''; b.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (b.hidden = true), err ? 9000 : 4500); }
const guard = (f) => async (...a) => { try { await f(...a); } catch (e) { console.error(e); toast(e.message || String(e), true); } };

function original(f, path) {
  if (!f.cache.has(path)) { const b = f.k.body(path), im = readPng(b), i = pngInfo(b); f.cache.set(path, im || { w: i.w, h: i.h, ct: i.ct, px: new Uint8Array(i.w * i.h * 4), bad: true }); }
  return f.cache.get(path);
}
const edited = (f, path) => { const e = f.edits.images.get(path), o = pngInfo(f.k.body(path)); return e && e.w === o.w && e.h === o.h ? e : null; };
function open(name, bytes) {
  const k = new Kzb(bytes, name), fam = famOf(name), f = { name, k, fam, edits: setOf(fam), model: new Model(k), cache: new Map() };
  f.label = MODELS[fam] ? MODELS[fam] + ' · ' + name.replace(/^CARMENU_|\.kzb$/g, '') : name;
  f.base = { id: 'a', stamp: () => 0, image: (p) => original(f, p), value: (p, n) => k.floats(p, n) };
  f.look = { id: 'b', stamp: (p) => edited(f, p)?.n || 0, image: (p) => edited(f, p) || original(f, p), value: (p, n) => f.edits.values.get(p + '|' + n) || k.floats(p, n) };
  return f;
}
const load = guard(async (list) => {
  const got = [], again = [], bad = [];
  for (const x of list) try {
    const name = x.name.replace(/\.bak$/, '').replace(/ \(\d+\)(?=\.kzb$)/, ''), bytes = new Uint8Array(await x.arrayBuffer());
    if (files.some((f) => f.name === name)) again.push([name, bytes]); else { const f = open(name, bytes); files.push(f); got.push(f); }
  } catch (e) { console.warn(e); bad.push(x.name + ': ' + e.message); }
  if (got.length) { show(got[0]); await remember(); }
  if (again.length) { for (const [n, b] of again) { const f = files.find((x) => x.name === n); mark.hold = f.edits === mark.s && mark.hold; mark(f.edits); mark.hold = true; takeOver(f, new Kzb(b, n)); if (f.fam !== F().fam) go(f); } mark.hold = false; mark.s = null; saved = false; keep(); render(); } else if (got.some((f) => f.k.files.some((e) => e.wrong))) toast('Diese Datei wurde schon bearbeitet. Besser: Originale laden und die bearbeitete Datei danach dazuziehen, dann werden ihre Änderungen übernommen.', true);
  if (bad.length) toast('Nicht geladen: ' + bad.join(' · '), true);
});
/** eine Datei herausnehmen; mit der letzten Datei eines Modells gehen auch dessen Änderungen */
const removeFile = guard(async (f) => {
  const last = files.filter((x) => x.fam === f.fam).length === 1, n = f.edits.images.size + new Set([...f.edits.values.keys()].map((k) => k.split('|')[0])).size;
  if (last && n && !confirm(`${f.label} entfernen? Deine ${n === 1 ? 'Änderung' : n + ' Änderungen'} an diesem Modell ${n === 1 ? 'geht' : 'gehen'} dabei verloren.`)) return;
  const now = F(); stage.free(f.model); files.splice(files.indexOf(f), 1); if (last) sets.delete(f.fam); results = [];
  cur = Math.max(0, files.indexOf(now === f ? files.find((x) => x.fam === f.fam) || files[0] : now)); yaw = pitch = 0; focusImg = null;
  if (files.length) render(); else { if (ref) { stage.free(ref.model); ref = null; } mode = 'new'; tab = 'menu'; part = null; $('#grid').hidden = true; $('#all').textContent = 'Übersicht'; $('#start').hidden = false; for (const x of ['#app', '#more', '#ref']) $(x).hidden = true; $('#files').replaceChildren(); saved = true; }
  toast(f.label + ' entfernt. Die Datei auf deinem PC bleibt.'); keep(); await remember();
});
/** zu einer anderen Datei wechseln; die Grafikdaten der alten werden frei */
function go(f) { if (stage && files[cur] && files[cur] !== f) stage.free(files[cur].model); cur = Math.max(0, files.indexOf(f)); yaw = pitch = 0; results = results.filter((r) => r.fam === f.fam); }
function show(f) {
  const old = files[cur]; files.sort((a, b) => a.name.replace('.kzb', '').localeCompare(b.name.replace('.kzb', ''))); if (stage && old) cur = files.indexOf(old); go(f);
  if (!stage) { stage = new Stage($('#cv')); menuId = menuKey(M().menus.find((m) => m.id === 'Fahrzeuginfo') || menu()); }
  $('#start').hidden = true; setTimeout(() => $('#menu [aria-current=true]')?.scrollIntoView({ block: 'center' }), 50); for (const x of ['#app', '#more', '#ref']) $(x).hidden = false;
  render();
}
/** Unterschiede einer bearbeiteten kzb zum geladenen Original als eigene Änderungen übernehmen */
function takeOver(f, other) {
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]); let ni = 0, nv = 0, rest = 0;
  for (const e of f.k.files) {
    if (!other.has(e.path)) { rest++; continue; }
    const a = f.k.body(e.path), b = other.body(e.path); if (same(a, b)) continue;
    if (e.type === T_IMAGE) { const im = !checkPng(b) && readPng(b), o = pngInfo(a); if (!im || im.w !== o.w || im.h !== o.h) { rest++; continue; } const x = { ...im, n: ++edits.n }; f.edits.images.set(e.path, x); packed.set(x, b.slice()); ni++; continue; }
    let hit = false;
    if (a.length === b.length) for (const name of f.k.props(e.path).keys()) { const u = f.k.floats(e.path, name), v = other.floats(e.path, name); if (v && !same(u, v) && v.every(Number.isFinite)) { f.edits.values.set(e.path + '|' + name, v); nv++; hit = true; } }
    if (!hit) rest++;
  }
  toast(`Aus ${other.name} übernommen: ${ni} Bilder und ${nv} Werte.` + (rest ? ` ${rest} andere Unterschiede wurden nicht übernommen.` : ''), !!rest);
}
// Originale und Änderungen bleiben in diesem Browser gespeichert (IndexedDB), nichts verlässt den PC
// Der Name der Datenbank bleibt der alte, sonst wären schon gemerkte Dateien weg
const store = (mode, f) => new Promise((ok, no) => { const q = indexedDB.open('mmi-vorschau', 1); q.onupgradeneeded = () => q.result.createObjectStore('s'); q.onerror = () => no(q.error); q.onsuccess = () => { const db = q.result, t = db.transaction('s', mode), x = f(t.objectStore('s')); t.oncomplete = () => { db.close(); ok(x?.result); }; t.onerror = t.onabort = () => { db.close(); no(t.error); }; }; });
let keepOk = true;
const noKeep = (e) => { console.warn(e); if (keepOk) toast('Dieser Browser kann die Dateien nicht merken. Speichere deine Änderungen als kzb, bevor du das Fenster schließt.', true); keepOk = false; };
const remember = () => store('readwrite', (o) => o.put(files.map((f) => ({ name: f.name, bytes: f.k.b })), 'files')).catch(noKeep);
function keep() { clearTimeout(keep.t); keep.t = setTimeout(() => store('readwrite', (o) => o.put({ sets: [...sets].map(([fam, s]) => ({ fam, values: [...s.values], images: [...s.images].map(([p, e]) => [p, { w: e.w, h: e.h, ct: e.ct, px: e.px, png: packed.get(e) }]) })) }, 'edits')).then(() => (saved = true)).catch(noKeep), 500); }
const restore = async () => {
  const f = await store('readonly', (o) => o.get('files')).catch(() => null); if (!f?.length || files.length) return;
  const e = await store('readonly', (o) => o.get('edits')).catch(() => null);
  for (const x of f) files.push(open(x.name, x.bytes));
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
  const o = { ...opts(), mark: part, markAlpha: flash };
  if (mode !== 'old') stage.draw(M(), F().look, menu(), { ...o, clip: mode === 'split' ? [splitAt, 1] : null });
  if (mode !== 'new') { const [m, l, x] = before(); stage.draw(m, l, x, { ...o, clip: mode === 'split' ? [0, splitAt] : null }); }
}
function blink() { clearInterval(blink.t); let n = 6; flash = 0.75; draw(); blink.t = setInterval(() => { flash = --n % 2 ? 0 : 0.75; if (n <= 0) { flash = 0; clearInterval(blink.t); } draw(); }, 280); }

/** Auto so drehen, dass das Teil zu sehen ist (nur wenn es gerade verdeckt ist) */
function face(m) {
  const seen = (y) => stage.count(M(), F().look, menu(), { ...opts(), yaw: y }, m);
  if (seen(yaw) >= 60) return;
  const best = [0, 60, 120, 180, 240, 300].map((d) => [seen(yaw + d), yaw + d]).reduce((a, b) => (b[0] > a[0] ? b : a));
  if (best[0]) yaw = best[1];
}
function render() {
  $('#files').replaceChildren(...files.map((f, i) => el('span', { className: 'file' }, el('button', { className: 'chip', 'aria-pressed': i === cur, textContent: f.label, title: f.name, onclick: () => { go(f); render(); } }), el('button', { className: 'x', textContent: '✕', title: 'Datei entfernen', 'aria-label': f.label + ' entfernen', onclick: () => removeFile(f) }))), ref ? el('button', { className: 'chip', title: 'Vergleichsdatei entfernen', textContent: 'Vorher: ' + ref.label + ' ✕', onclick: () => { stage.free(ref.model); ref = null; render(); } }) : '');
  const nav = $('#menu'), top = nav.scrollTop;
  nav.replaceChildren(...M().menus.map((m) => el('button', { 'aria-current': menuKey(m) === menuKey(menu()), onclick: () => { menuId = menuKey(m); focusImg = null; if (tab !== 'parts') tab = 'menu'; render(); } }, m.label, m.overlays.some((l) => edited(F(), l.image)) ? el('i', { className: 'dot', title: 'geändert' }) : '')));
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
  const card = el('div', { className: 'card' }, el('div', { className: 'name', textContent: title || short(path) }), el('div', { className: 'dim small', textContent: `${short(path)} · ${im.w}×${im.h} Pixel${e ? ' · geändert' : ''}` }), thumb(im, raw),
    el('div', { className: 'row' }, el('button', { textContent: 'Bild ersetzen', onclick: () => { imgTarget = path; $('#pickimg').click(); } }), el('button', { textContent: 'PNG speichern', onclick: () => download(short(path), writePng(im.w, im.h, raw ? im.px : unpremultiply(im.px), im.ct), 'image/png') }),
      o.ct > 2 && el('button', { textContent: 'Leeren', title: 'Bild ganz durchsichtig machen', onclick: () => setImage(path, new Uint8Array(o.w * o.h * 4), o.ct) }), e && el('button', { textContent: 'Zurücknehmen', onclick: () => { mark(); edits.images.delete(path); keep(); render(); } })),
    el('p', { className: 'dim small', style: 'margin:10px 0 0', textContent: 'Zum Bearbeiten: PNG speichern, ändern, wieder hierher ziehen. Größe und Durchsichtigkeit beibehalten.' }));
  dropZone(card, (l) => replaceImage(path, l[0])); return card;
}
function dropZone(e, f) { e.addEventListener('dragover', (v) => { v.preventDefault(); v.stopPropagation(); e.classList.add('over'); }); e.addEventListener('dragleave', () => e.classList.remove('over')); e.addEventListener('drop', (v) => { v.preventDefault(); v.stopPropagation(); e.classList.remove('over'); if (v.dataTransfer.files.length) f([...v.dataTransfer.files]); }); }

function paneMenu() {
  const m = menu(), l = overlaysOf(m, $('#oRhd').checked);
  if (!l.length) return [el('h2', { textContent: m.label }), el('p', { className: 'dim', textContent: 'Hier zeigt das MMI nur das Auto, ohne zusätzliches Bild. Das Aussehen änderst du unter „Autoteile“.' })];
  const seen = new Set(), users = (p) => M().menus.filter((x) => x !== m && x.overlays.some((y) => y.image === p)).map((x) => x.label);
  return [el('h2', { textContent: m.label }), ...l.filter((x) => !seen.has(x.image) && seen.add(x.image)).flatMap((x) => { const u = users(x.image); const ret = /_RET$|Retusche/i.test(x.name); return [imageCard(x.image, ret ? 'Retusche' : x.name.replace(/_overlay/, '').replace(/_/g, ' ')), ret && el('p', { className: 'dim small', textContent: 'Kleine graue Korrekturen von Audi für das silberne Serienauto. Bei einer anderen Wagenfarbe sieht man sie als Flecken: dann „Leeren“ drücken.' }), x.light && imageCard(x.light, 'Lichtmaske'), u.length ? el('p', { className: 'dim small', textContent: 'Wird auch benutzt in: ' + u.join(', ') }) : '']; }).filter(Boolean)];
}
function paneImages() {
  const all = F().k.files.filter((f) => f.type === T_IMAGE).map((f) => f.path);
  if (focusImg && F().k.has(focusImg)) return [el('button', { textContent: '← Alle Bilder', onclick: () => { focusImg = null; render(); }, style: 'margin-bottom:12px' }), imageCard(focusImg)];
  const list = el('div', { className: 'imgs' }), fill = (q) => list.replaceChildren(...all.filter((p) => p.toLowerCase().includes(q.toLowerCase())).map((p) => { const im = F().look.image(p), k = Math.min(1, 256 / Math.max(im.w, im.h)); return el('button', { title: p, onclick: () => { focusImg = p; render(); } }, thumb(k < 1 ? resize(im, Math.max(1, Math.round(im.w * k)), Math.max(1, Math.round(im.h * k))) : im, isRaw(F(), p)), el('span', { className: 'name', textContent: short(p) + (edited(F(), p) ? ' ●' : '') })); }));
  fill(''); return [el('input', { id: 'search', type: 'search', placeholder: 'Bild suchen', 'aria-label': 'Bild suchen', oninput: (e) => fill(e.target.value) }), list];
}

// ---------------------------------------------------------------- Autoteile
const hex = (v) => '#' + v.map((x) => Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16).padStart(2, '0')).join(''), rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
function setValue(path, name, v) { mark(); steps(); edits.values.set(path + '|' + name, v); saved = false; if (mode === 'old') { mode = 'new'; render.head(); } keep(); draw(); }
function colour(path, name, label, main) {
  const v = F().look.value(path, name); if (!v) return null;
  let s = Math.max(...v.slice(0, 3)), c = s ? v.slice(0, 3).map((x) => x / s) : [1, 1, 1];
  const out = el('output'), bar = el('input', { type: 'range', min: 0, max: Math.max(150, Math.ceil(s * 100)), value: s * 100, 'aria-label': label + ' Stärke', oninput: (e) => { s = e.target.value / 100; put(); }, onchange: () => render() });
  const label2 = () => { out.textContent = Math.round(s * 100) + ' %'; bar.value = s * 100; }, put = () => { label2(); setValue(path, name, [...c.map((x) => x * s), ...v.slice(3)]); }; label2();
  return el('div', { className: 'ctl' }, el('span', { textContent: label }), el('input', { type: 'color', value: hex(c), 'aria-label': label + ' Farbe', oninput: (e) => { const n = rgb(e.target.value), m = Math.max(...n); if (m) { c = n.map((x) => x / m); s = Math.max(s, main ? m * 0.5 : 0.25); } else s = 0; put(); }, onchange: () => render() }), bar, out);
}
/** Flächen eines Teils in seiner Textur (ohne Bodenspiegelung, die nutzt ein Material für alles): 1 = dieses Teil, mit 3 Pixeln Rand, soweit dort kein anderes Teil liegt */
function area(mat, w, h) {
  const mo = M(), key = mat + w + 'x' + h; mo.areas ||= new Map(); if (mo.areas.has(key)) return mo.areas.get(key);
  const own = new Uint8Array(w * h), tex = mo.k.link(mat, 'Texture');
  for (const n of mo.car) { const g = mo.mesh(n.mesh); for (const p of g.parts) {
    const id = p.mat === mat ? 1 : p.mat && mo.k.has(p.mat) && mo.k.link(p.mat, 'Texture') === tex ? 2 : 0; if (!id) continue;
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
  mo.areas.set(key, own); return own;
}
/** Bemalung dieses Teils aus der Textur nehmen: zurück aufs Original, mit neutral = true ohne Farbton */
function retouch(mat, neutral) {
  const path = M().k.images(M().k.link(mat, 'Texture'))[0]; if (!path) return;
  const base = original(F(), path), e = edited(F(), path), from = (e || base).px, own = area(mat, base.w, base.h); let px = null;
  for (let i = 0, d = 0; i < own.length; i++, d += 4) {
    if (own[i] !== 1) continue;
    let [a, b, c] = [base.px[d], base.px[d + 1], base.px[d + 2]]; const m = Math.max(a, b, c); if (neutral && m - Math.min(a, b, c) > 12) a = b = c = m;
    if (from[d] !== a || from[d + 1] !== b || from[d + 2] !== c) { px ||= new Uint8Array(from); px[d] = a; px[d + 1] = b; px[d + 2] = c; }
  }
  if (!px) return;
  mark();
  if (px.every((x, i) => x === base.px[i])) edits.images.delete(path); else {
    let ct = base.ct; if (ct === 0 || ct === 4) for (let i = 0; i < px.length; i += 4) if (px[i] !== px[i + 1] || px[i] !== px[i + 2]) { ct = ct ? 6 : 2; break; }
    edits.images.set(path, { w: base.w, h: base.h, px, ct, n: ++edits.n });
  }
  keep(); draw();
}
/** eine Farbe für das ganze Teil: setzt Licht- und Schattenfarbe zusammen, so dass man sie auch sieht */
function paint1(path, c) {
  retouch(path, true);
  // farbiger Glanz würde die neue Farbe verfälschen
  for (const n of ['SpecularColor', 'CubemapColor']) { const v = F().look.value(path, n); if (v) { const m = Math.max(...v.slice(0, 3)); if (m - Math.min(...v.slice(0, 3)) > 0.02) setValue(path, n, [m, m, m, ...v.slice(3)]); } }
  for (const [name, part] of [['Ambient', 0.9], ['Diffuse', 0.5]]) { const v = F().look.value(path, name); if (v) setValue(path, name, [...c.map((x) => x * part), ...v.slice(3)]); }
}
const LOOKS = { 'Schwarz glänzend': { Ambient: 0.03, Diffuse: 0.03, SpecularColor: 0.5, CubemapColor: 0.15 }, 'Schwarz matt': { Ambient: 0.05, Diffuse: 0.04, SpecularColor: 0.04, CubemapColor: 0.01 } };
function scalar(path, name, label, max, step) {
  const v = F().look.value(path, name); if (!v) return null; const out = el('output', { textContent: +v[0].toFixed(2) });
  return el('div', { className: 'ctl' }, el('span', { textContent: label }), el('span'), el('input', { type: 'range', min: 0, max: Math.max(max, v[0]), step, value: v[0], 'aria-label': label, oninput: (e) => { out.textContent = e.target.value; setValue(path, name, [+e.target.value]); } }), out);
}
function paneParts() {
  const list = el('div', { className: 'parts' }, M().materials.map((m) => { const d = F().look.value(m, 'Ambient') || [0, 0, 0], changed = [...edits.values.keys()].some((k) => k.startsWith(m + '|')); return el('button', { 'aria-pressed': m === part, onclick: () => { part = m; face(m); render(); blink(); } }, el('i', { className: 'sw', style: 'background:' + hex(d.slice(0, 3)) }), el('span', {}, partName(m) || short(m), partName(m) ? el('span', { className: 'dim small', textContent: '  ' + short(m) }) : ''), changed ? el('i', { className: 'dot' }) : ''); }));
  const out = []; const m = part && F().k.has(part) && M().materials.includes(part) ? part : null;
  if (!m) out.push(el('p', { className: 'dim', textContent: 'Klick auf eine Stelle am Auto oder wähle ein Teil aus der Liste. Es blinkt dann in der Vorschau.' }));
  else {
    const glass = /GlassShader/.test(m), now = F().look.value(m, 'Ambient') || [0, 0, 0], top = Math.max(...now.slice(0, 3), 0.9);
    out.push(el('div', { className: 'card' }, el('div', { className: 'name', textContent: partName(m) || short(m) }), el('div', { className: 'dim small', textContent: short(m) }),
      !glass && el('div', { className: 'row', style: 'margin:12px 0' }, el('label', { className: 'c big' }, el('input', { type: 'color', id: 'paint', value: hex(now.slice(0, 3).map((x) => x / top)), oninput: (e) => paint1(m, rgb(e.target.value)), onchange: () => render() }), 'Farbe wählen'),
        ...Object.entries(LOOKS).map(([t, l]) => el('button', { textContent: t, onclick: () => { for (const [n, x] of Object.entries(l)) { const v = F().look.value(m, n); if (v) setValue(m, n, [x, x, x, ...v.slice(3)]); } render(); } }))),
      el('div', { className: 'dim small', textContent: 'Feineinstellung' }), !glass && colour(m, 'Diffuse', 'Im Licht', true), !glass && colour(m, 'Ambient', 'Im Schatten', true), colour(m, 'SpecularColor', 'Glanzlicht'), scalar(m, 'SpecularExponent', 'Glanzschärfe', 150, 0.5), colour(m, 'CubemapColor', 'Spiegelung'), glass && scalar(m, 'BlendIntensity', 'Deckkraft', 1, 0.01),
      el('div', { className: 'row', style: 'margin-top:12px' }, el('button', { textContent: 'Teil zeigen', onclick: blink }), [...edits.values.keys()].some((k) => k.startsWith(m + '|')) && el('button', { textContent: 'Zurücknehmen', onclick: () => { mark(); for (const k of [...edits.values.keys()]) if (k.startsWith(m + '|')) edits.values.delete(k); if (!glass) retouch(m, false); keep(); render(); } })),
      (() => { const t = F().k.images(F().k.link(m, 'Texture'))[0]; return !glass && t ? el('p', { className: 'dim small', style: 'margin:12px 0 0' }, 'Textur: ', el('button', { textContent: short(t), onclick: () => { focusImg = t; tab = 'images'; render(); } })) : ''; })()));
  }
  return [...out, el('h2', { textContent: 'Teile' }), list];
}

// ---------------------------------------------------------------- Speichern
const packed = new WeakMap();
function pngs(f, only) { const o = new Map(); for (const [p, e] of only || f.edits.images) { if (!f.k.has(p)) continue; const i = pngInfo(f.k.body(p)); if (i.w !== e.w || i.h !== e.h) { o.skipped = [...(o.skipped || []), short(p)]; continue; } let c = packed.get(e); if (!c) packed.set(e, (c = writePng(e.w, e.h, e.px, e.ct))); o.set(p, c); } return o; }
const save = guard(async (blank) => {
  toast('Datei wird gebaut und geprüft …'); await new Promise((r) => setTimeout(r, 60));
  results = family().map((f) => {
    let im = null;
    if (blank) { im = new Map(); for (const l of f.model.layers) if (l !== f.model.mask) { const o = original(f, l.image); if (o.ct > 2) im.set(l.image, { w: o.w, h: o.h, ct: o.ct, px: new Uint8Array(o.w * o.h * 4) }); } }
    const p = pngs(f, im), r = f.k.build(p, blank ? new Map() : f.edits.values); return { name: f.name, fam: f.fam, blank, ...r, skipped: p.skipped };
  });
  for (const r of results) { download(r.name, r.bytes, 'application/octet-stream'); await new Promise((x) => setTimeout(x, 400)); r.size = r.bytes.length; r.bytes = null; }
  if (!blank) saved = true;
  toast('Gespeichert. Die Dateien liegen im Download-Ordner.'); render();
});
function paneSave() {
  const mine = family(), ni = edits.images.size, parts = new Set([...edits.values.keys()].map((k) => k.split('|')[0])), out = [el('h2', { textContent: 'Neue kzb speichern' + (MODELS[F().fam] ? ' für ' + MODELS[F().fam] : '') })];
  out.push(ni || parts.size ? el('details', { style: 'margin-bottom:14px' }, el('summary', { textContent: `${ni} Bilder und ${parts.size} Teile geändert` }), el('ul', { className: 'log' }, [...edits.images.keys()].map((p) => el('li', { textContent: 'Bild: ' + short(p) })), [...parts].map((p) => el('li', { textContent: 'Teil: ' + (partName(p) || short(p)) })))) : el('p', { className: 'dim', textContent: 'Noch nichts geändert.' }));
  const fix = mine.some((f) => f.k.files.some((e) => e.wrong));
  out.push(el('button', { className: 'main', disabled: !ni && !parts.size && !fix, textContent: mine.length > 1 ? `${mine.length} Dateien speichern` : 'Datei speichern', onclick: () => save(false) }));
  if (mine.length > 1) out.push(el('p', { className: 'dim small', style: 'margin-top:8px', textContent: 'Deine Änderungen kommen in: ' + mine.map((f) => f.name).join(', ') }));
  if (ni || parts.size) out.push(el('p', { style: 'margin-top:10px' }, el('button', { textContent: 'Alle Änderungen verwerfen', onclick: () => { if (!confirm('Alle Änderungen an diesem Modell verwerfen? Danach siehst du wieder das Original. Mit „Rückgängig“ holst du sie zurück, solange das Fenster offen ist.')) return; mark(); edits.images.clear(); edits.values.clear(); results = []; keep(); render(); } })));
  for (const r of results) {
    out.push(el('div', { className: 'card', style: 'margin-top:14px' }, el('div', { className: 'name', textContent: r.name + (r.blank ? ' (ohne Menübilder)' : '') }), el('p', { className: 'small', textContent: `Bilder am alten Platz: ${r.log.filter((l) => l.how === 'ersetzt').length} · angehängt: ${r.log.filter((l) => l.how === 'angehängt').length} · geänderte Werte: ${r.log.filter((l) => l.value).length} · korrigierte Längen: ${r.log.filter((l) => l.how === 'Länge korrigiert').length}` }),
      r.grown > 500000 && el('div', { className: 'warn', textContent: `Die Datei ist ${kb(r.grown)} größer geworden. Teste sie zuerst auf der Bench: Eine große angehängte Textur hat die HMI schon einmal abstürzen lassen.` }),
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
$('#pickref').onchange = guard(async (e) => { const x = e.target.files[0]; e.target.value = ''; if (!x) return; const n = open(x.name, new Uint8Array(await x.arrayBuffer())); if (ref) stage.free(ref.model); ref = n; mode = 'split'; render(); });
$('#pickimg').onchange = (e) => { const x = e.target.files[0]; e.target.value = ''; if (x && imgTarget) replaceImage(imgTarget, x); };
$('#more').onclick = () => $('#pick').click(); $('#ref').onclick = () => $('#pickref').click();
$('#drop').onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#pick').click(); } };
dropZone($('#drop'), load); addEventListener('dragover', (e) => e.preventDefault()); addEventListener('drop', (e) => { e.preventDefault(); const l = [...e.dataTransfer.files].filter((f) => /\.(kzb|bak)$/i.test(f.name)); if (l.length) load(l); });
$('#mode').onclick = (e) => { if (e.target.dataset.m) { mode = e.target.dataset.m; render(); } }; $('#tabs').onclick = (e) => { if (e.target.dataset.t) { tab = e.target.dataset.t; focusImg = null; render(); } };
for (const s of ['#oOverlay', '#oCar', '#oFloor', '#oRhd']) $(s).onchange = render;
$('#undo').onclick = () => step('undo', 'redo'); $('#redo').onclick = () => step('redo', 'undo');
addEventListener('keydown', (e) => { if (!(e.ctrlKey || e.metaKey) || e.target.type === 'search' || !files.length) return; const k = e.key.toLowerCase(); if (k === 'z' && !e.shiftKey) { e.preventDefault(); step('undo', 'redo'); } else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); step('redo', 'undo'); } });
$('#reset').onclick = () => { yaw = pitch = 0; render(); };
$('#shot').onclick = () => { flash = 0; paint(); $('#cv').toBlob((b) => download(menu().label.replace(/[^\wäöüÄÖÜß-]+/g, '_') + '.png', b, 'image/png')); };
$('#all').onclick = async () => {
  const g = $('#grid'); if (!g.hidden) { g.hidden = true; $('#all').textContent = 'Übersicht'; return; }
  g.hidden = false; $('#all').textContent = 'Übersicht schließen'; g.replaceChildren(); const S = M().size, keep = menuId;
  for (const m of M().menus) {
    if (g.hidden) break;
    const [mo, lo, mm] = mode === 'old' ? (menuId = menuKey(m), before()) : [M(), F().look, m]; menuId = keep;
    stage.draw(mo, lo, mm, { ...opts(), yaw: 0, pitch: 0 });
    const x = 0.34, c = el('canvas', { width: 420, height: Math.round((420 * S.h) / (S.w * (1 - x))) }); c.getContext('2d').drawImage($('#cv'), $('#cv').width * x, 0, $('#cv').width * (1 - x), $('#cv').height, 0, 0, c.width, c.height);
    g.append(el('button', { onclick: () => { menuId = menuKey(m); tab = 'menu'; render(); scrollTo({ top: 0, behavior: 'smooth' }); } }, c, el('span', { textContent: m.label }))); await new Promise((r) => setTimeout(r));
  }
  draw();
};
{ let d = null; const c = $('#cv');
  c.onpointerdown = (e) => { d = { x: e.clientX, y: e.clientY, yaw, pitch, moved: false }; c.setPointerCapture(e.pointerId); };
  c.onpointermove = (e) => { if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (Math.abs(dx) + Math.abs(dy) > 5) d.moved = true; if (d.moved) { yaw = d.yaw + dx * 0.4; pitch = Math.max(-25, Math.min(40, d.pitch + dy * 0.12)); $('#reset').hidden = false; draw(); } };
  c.onpointerup = (e) => { if (d && !d.moved) { const r = c.getBoundingClientRect(), S = M().size, hit = stage.pick(M(), F().look, menu(), opts(), ((e.clientX - r.left) / r.width) * S.w, ((e.clientY - r.top) / r.height) * S.h); if (hit) { part = hit; tab = 'parts'; render(); blink(); } else draw(); } d = null; };
  c.onpointercancel = () => (d = null);
  const s = $('#split'), move = (x) => { splitAt = Math.max(0.36, Math.min(1, x)); s.style.left = splitAt * 100 + '%'; draw(); }; let on = false;
  s.onpointerdown = (e) => { on = true; s.setPointerCapture(e.pointerId); }; s.onpointermove = (e) => { if (on) { const r = $('#screen').getBoundingClientRect(); move((e.clientX - r.left) / r.width); } }; s.onpointerup = () => (on = false);
  s.onkeydown = (e) => { if (e.key === 'ArrowLeft') move(splitAt - 0.02); if (e.key === 'ArrowRight') move(splitAt + 0.02); }; }
addEventListener('resize', () => files.length && draw());
addEventListener('beforeunload', (e) => { if (!saved) e.preventDefault(); });
restore().catch((e) => { console.error(e); toast('Die gemerkten Dateien ließen sich nicht laden: ' + e.message, true); });
