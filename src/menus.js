// Menübilder enthalten oft ein Stück silbernes Serienauto (Dach, Türkante, Lichtstreifen). Das 3D-Modell liegt in jedem Menü
// deckungsgleich darüber. Also lässt sich jeder graue Bildpunkt, der auf einem umgefärbten Teil liegt, im selben Verhältnis
// umfärben, in dem sich dort das 3D-Auto verändert. Symbole und Lichtschein sind hier ausgenommen.
const KEEP = /Aussenbeleuchtung_overlay|Ambientlight|Reifendruck|Oelstand|Laptop|ServiceIntervalle_(Vorne|Hinten)|Regensensor_overlay|Fahrschul|Garagentor|Sideassist_overlay/i;
/** nur diese Teile im Bild anfassen; sonst würden Schlüssel, Pfeil oder Wellen mitgefärbt */
const ONLY = [[/Zentralverriegelung/i, /^(Dach|Dachrahmen|Dachspoiler|Seitenteil hinten|C-Säulen-Blende|Tür|Tankdeckel)/], [/Umluft/i, /^(Tür|Schweller|Kotflügel|Seitenteil)/], [/Presense/i, /^(Dach|Heckklappe|Kofferraum)/], [/Anhaenger/i, /^(Dach|Dachrahmen|Dachspoiler)/], [/Verbrauch|Datum/i, /^(Dach|Dachrahmen)/]];
const autoUse = (model, l, menu) => !l.shadow && !l.light && l !== model.mask && !KEEP.test(l.name) && (menu.kind !== 'drive' || l.top);

/**
 * Ein Menübild umfärben. ids: Teilnummer je Bildschirmpunkt, a/b: 3D-Auto vorher und jetzt (RGBA), changed: Nummern der geänderten Teile.
 * Rückgabe null, wenn darin nichts zu tun ist.
 */
function menuPaint(model, menu, l, im, ids, a, b, changed) {
  const S = model.size, F = menu.kind === 'drive' ? model.ds : model.frame, only = ONLY.find(([r]) => r.test(l.name))?.[1], use = new Set([...changed].filter((i) => !only || only.test(model.items[i - 1].name)));
  const near = /HUD|Lenkradtaste/i.test(l.name); if (near && !model.items.some((q) => q.name === 'Spiegelglas')) for (const i of [...use]) if (model.items[i - 1].name === 'Spiegelkappe') use.delete(i);      // sonst würde das Spiegelglas im Foto mitgefärbt
  if (!use.size) return null;
  // mittleres Verhältnis je Teil, falls das 3D-Auto an einem Punkt zu dunkel zum Vergleichen ist
  const mean = new Map(); for (let i = 0; i < ids.length; i += 3) if (use.has(ids[i])) { const m = mean.get(ids[i]) || mean.set(ids[i], [0, 0, 0, 0, 0, 0]).get(ids[i]); for (let c = 0; c < 3; c++) { m[c] += a[4 * i + c]; m[3 + c] += b[4 * i + c]; } }
  const hull = /Adblue/i.test(l.name) ? blueHull(im) : null, px = new Uint8Array(im.px), turn = l.turn ? matrix({ r: [0, 0, l.turn] }) : null, ratio = near ? new Map() : null, kind = near ? model.items.map((q) => (/^(Innenraum|Vordersitz|Rücksitz)/.test(q.name) ? 1 : /^Fensterrahmen/.test(q.name) ? 2 : /^Fensterleisten/.test(q.name) ? 3 : 0)) : null, trim = near ? new Set() : null, open = near ? new Uint8Array(im.w * im.h) : null; let n = 0;
  for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) {
    const d = 4 * (y * im.w + x), al = im.px[d + 3]; if (al < 6) continue; const r = im.px[d], g = im.px[d + 1], v = im.px[d + 2], hi = Math.max(r, g, v); if (hi < 5 || hi - Math.min(r, g, v) > 0.13 * al) continue;
    if (hull && hull(x, y)) continue;
    const ox = (x + 0.5) * l.sx, oy = (y + 0.5) * l.sy, X = Math.floor(F.x + l.x + (turn ? turn[0] * ox + turn[4] * oy : ox)), Y = Math.floor(F.y + l.y + (turn ? turn[1] * ox + turn[5] * oy : oy)); if (X < 0 || Y < 0 || X >= S.w || Y >= S.h) continue;
    let p = Y * S.w + X, id = ids[p];
    // am Rand liegt das Foto manchmal ein, zwei Punkte neben dem Modell
    if (!id) for (const [e, f] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2], [3, 0], [-3, 0], [0, 3], [0, -3]]) { const X2 = X + e, Y2 = Y + f; if (X2 >= 0 && Y2 >= 0 && X2 < S.w && Y2 < S.h && ids[Y2 * S.w + X2]) { p = Y2 * S.w + X2; id = ids[p]; break; } }
    if (near && !use.has(id)) open[y * im.w + x] = id ? kind[id - 1] % 3 : 1;
    if (!use.has(id)) continue; const rk = [1, 1, 1], m = mean.get(id), lum = a[4 * p] + a[4 * p + 1] + a[4 * p + 2], w = Math.min(1, lum / 150); let hit = false;
    for (let c = 0; c < 3; c++) { const far = m && m[c] ? m[3 + c] / m[c] : 1, here = a[4 * p + c] > 3 ? b[4 * p + c] / a[4 * p + c] : far, k = (rk[c] = Math.min(2.2, here * w + far * (1 - w))), o = Math.min(al, Math.round(im.px[d + c] * k)); if (Math.abs(o - px[d + c]) > 1) hit = true; px[d + c] = o; }
    if (hit) { n++; if (near && hi >= 80) { ratio.set(y * im.w + x, rk); if (kind[id - 1] === 3) trim.add(y * im.w + x); } }
  }
  // Ganz nah an der Kamera ist das 3D-Modell angeschnitten: dort die Farbe im Foto bis zur nächsten Kante weiterlaufen lassen.
  // Helle Punkte auf dem dunklen Fensterrahmen gehören zur Leiste, das Foto liegt dort leicht versetzt
  if (near) { const todo = [...ratio.keys()], lum = (p) => im.px[4 * p + 1]; while (todo.length) { const p = todo.pop(), k = ratio.get(p), x = p % im.w; for (const q of [x ? p - 1 : -1, x < im.w - 1 ? p + 1 : -1, p - im.w, p + im.w]) if (q >= 0 && q < open.length && open[q] && !ratio.has(q) && lum(q) >= 80 && (trim.has(p) || (open[q] === 1 && Math.abs(lum(q) - lum(p)) <= 5))) { ratio.set(q, k); if (trim.has(p)) trim.add(q); for (let c = 0; c < 3; c++) px[4 * q + c] = Math.min(im.px[4 * q + 3], Math.round(im.px[4 * q + c] * k[c])); todo.push(q); } } }
  if (n <= 12) return null;
  // aus einem Graubild wird ein Farbbild, sonst ginge die Farbe beim Speichern verloren
  let ct = im.ct; if (ct === 0 || ct === 4) for (let i = 0; i < px.length; i += 4) if (px[i] !== px[i + 1] || px[i] !== px[i + 2]) { ct = ct ? 6 : 2; break; }
  return { w: im.w, h: im.h, ct, px };
}
/** Umriss um alles kräftig Blaue (AdBlue-Kanister samt Etikett und Einfüllstutzen) */
function blueHull(im) {
  const pts = []; for (let y = 0; y < im.h; y++) { let a = -1, b = -1; for (let x = 0; x < im.w; x++) { const d = 4 * (y * im.w + x); if (im.px[d + 3] > 60 && im.px[d + 2] - im.px[d] > 45) { if (a < 0) a = x; b = x; } } if (a >= 0) pts.push([a, y], [b, y]); }
  if (pts.length < 6) return null; pts.sort((p, q) => p[0] - q[0] || p[1] - q[1]); const cr = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]), half1 = (l) => { const h = []; for (const p of l) { while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
  const H = [...half1(pts), ...half1([...pts].reverse())]; return (x, y) => H.every((p, i) => { const q = H[(i + 1) % H.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return cr(p, q, [x, y]) / l > -3; });
}
