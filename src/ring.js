// Auto im Hauptmenü-Ring (MAINWIZARD_….kzb): ein einzelnes Bild. Das 3D-Modell aus der CARMENU liegt deckungsgleich
// darüber und sagt, welcher Bildpunkt zu welchem Teil gehört. So lässt sich Audis Foto in den Farben der Teile umfärben.
const RING_CAR = /\/(car_ref_[^/]+|mw_B9_[^/]+)\.png$/i, FINE = 4;

/** Welches Einzelteil liegt unter welchem (vierfach feineren) Bildpunkt? 0 = keins, sonst Nummer + 1; Spiegelung negativ */
function ringMap(model, cam, w, h) {
  const W = w * FINE, H = h * FINE, I = new Int16Array(W * H), top = matrix(model.k.srt(model.carInst)), { A, T, f, c } = cam, tri = [];
  let floor = 1e9; const box = [1e9, -1e9, 1e9, -1e9];
  for (const [i, q] of model.items.entries()) {
    const m = mul(top, model.car.find((n) => n.mesh === q.mesh).m), D = model.cuts.get(q.mesh).data, P = new Float32Array(q.tris.length * 3);
    q.tris.forEach((v, j) => { const p = point(m, [D[8 * v], D[8 * v + 1], D[8 * v + 2]]); P.set(p, 3 * j); if (p[1] < floor) floor = p[1]; if (p[0] < box[0]) box[0] = p[0]; if (p[0] > box[1]) box[1] = p[0]; if (p[2] < box[2]) box[2] = p[2]; if (p[2] > box[3]) box[3] = p[2]; }); tri.push([i + 1, P]);
  }
  const draw = (flip) => {
    const Z = new Float32Array(W * H), x = [0, 0, 0], y = [0, 0, 0], z = [0, 0, 0];
    for (const [id, P] of tri) for (let t = 0; t < P.length; t += 9) {
      let ok = true;
      for (let k = 0; k < 3; k++) { const a = P[t + 3 * k], b = flip ? 2 * floor - P[t + 3 * k + 1] : P[t + 3 * k + 1], d = P[t + 3 * k + 2], q = A[6] * a + A[7] * b + A[8] * d + T[2]; if (q < 0.1) { ok = false; break; } x[k] = FINE * (c[0] + (f * (A[0] * a + A[1] * b + A[2] * d + T[0])) / q); y[k] = FINE * (c[1] - (f * (A[3] * a + A[4] * b + A[5] * d + T[1])) / q); z[k] = 1 / q; }
      const ar = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0]); if (!ok || Math.abs(ar) < 1e-9) continue;
      const x0 = Math.max(0, Math.floor(Math.min(...x))), x1 = Math.min(W - 1, Math.ceil(Math.max(...x))), y0 = Math.max(0, Math.floor(Math.min(...y))), y1 = Math.min(H - 1, Math.ceil(Math.max(...y)));
      for (let v = y0; v <= y1; v++) for (let u = x0; u <= x1; u++) {
        const b = ((u + 0.5 - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (v + 0.5 - y[0])) / ar, d = ((x[1] - x[0]) * (v + 0.5 - y[0]) - (u + 0.5 - x[0]) * (y[1] - y[0])) / ar; if (b < 0 || d < 0 || b + d > 1) continue;
        const q = z[0] * (1 - b - d) + z[1] * b + z[2] * d, i = v * W + u; if (I[i] > 0 && flip) continue; if (q > Z[i]) { Z[i] = q; I[i] = flip ? -id : id; }
      }
    }
  };
  draw(false); draw(true); return { I, W, H, floor, box };
}
/**
 * Das Foto liegt nicht auf den Bildpunkt genau auf dem Modell. id: Teile um gut zwei Punkte nach außen verlängert, sonst bliebe rund um das
 * Auto ein silberner Saum. trim: Leiste oder Reling in der Nähe eines Punktes (0 = keine). body: nächstes Blechteil entlang der Außenkante.
 */
function ringNear(model, map, im) {
  const { I, W, H } = map, grow = (from, steps, free) => {
    const o = Int16Array.from(from); let edge = []; for (let p = 0; p < o.length; p++) if (o[p] > 0) edge.push(p);
    while (steps-- && edge.length) { const next = []; for (const p of edge) { const x = p % W; for (const q of [x ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) if (q >= 0 && q < o.length && !o[q] && free(q)) { o[q] = o[p]; next.push(q); } } edge = next; }
    return o;
  };
  const alpha = (p) => im.px[4 * (Math.floor(Math.floor(p / W) / FINE) * im.w + Math.floor((p % W) / FINE)) + 3], thin = model.items.map((q) => q.group === 'Leisten und Reling');
  const free = (p) => !I[p] && alpha(p) > 0;
  return { id: grow(I, 10, free), body: grow(I.map((id) => (id > 0 && model.items[id - 1].group === 'Karosserie' ? id : 0)), 60, free), trim: grow(I.map((id) => (id > 0 && thin[id - 1] ? id : 0)), 8, () => true) };
}
/** Auf Audis Foto ist beim Q5 auch die Kunststoffkante lackiert: ohne eigene Farbe folgt sie dem Blech daneben */
const RING_LIKE = { AU426: { 'Unterkante vorn': 'Stoßstange vorn', 'Unterkante Seite': 'Tür vorn', 'Unterkante hinten': 'Stoßstange hinten', 'Unterkante ringsum': 'Stoßstange hinten' } };
/**
 * Foto umfärben. tone(q) -> null oder {c: [r,g,b] Zielfarbe 0..1, gloss: 0..1}. im: Bild mit vormultipliziertem Alpha.
 */
function ringPaint(model, fam, im, map, tone) {
  const like = RING_LIKE[fam] || {}, twin = model.items.map((q) => (like[q.plain] && !tone(q) ? model.items.find((x) => x.plain === like[q.plain] && (!x.side || !q.side || x.side === q.side)) : q) || q), tones = twin.map(tone);
  if (!tones.some(Boolean)) return im;
  const lum = (i) => (im.px[i + 3] ? (0.3 * im.px[i] + 0.59 * im.px[i + 1] + 0.11 * im.px[i + 2]) / im.px[i + 3] : 0);
  // mittlere Helligkeit je Material im Foto = Grundton, um den herum Licht und Schatten erhalten bleiben
  if (!map.ref) {
    const sum = new Map(); for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) { const id = map.I[(y * FINE + 1) * map.W + x * FINE + 1]; if (id > 0) { const m = model.items[id - 1].mat, s = sum.get(m) || sum.set(m, [0, 0]).get(m); s[0] += lum(4 * (y * im.w + x)); s[1]++; } }
    map.ref = model.items.map((q) => { const s = sum.get(q.mat); return Math.max(0.12, s ? s[0] / s[1] : 0.5); });
  }
  const ref = twin.map((q) => map.ref[model.index.get(q.key)]), px = new Uint8Array(im.px), one = [0, 0, 0], N = map.near ||= ringNear(model, map, im), soft = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  // Felge der jeweiligen Achse: der helle Rand im Foto liegt oft schon auf Reifen, Felgenbett oder Bremse des 3D-Modells
  // Beim Außenspiegel genauso: Glas und Gehäuse des Modells verdecken die helle Kante der Kappe
  const wheel = model.items.map((q, n) => { if (tones[n]) return -1; if (/^Spiegel(glas|gehäuse)/.test(q.name)) return model.items.findIndex((x, m) => tones[m] && x.name === 'Spiegelkappe' && x.side === q.side); if (q.group !== 'Räder') return -1; const end = /hinten/.test(q.name) ? 'hinten' : 'vorn'; return model.items.findIndex((x, m) => tones[m] && x.name === 'Felge ' + end && (!x.side || !q.side || x.side === q.side)); });
  for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) {
    const i = 4 * (y * im.w + x), a = im.px[i + 3]; if (!a) continue; const l = lum(i); let hit = 0, r = 0, g = 0, b = 0;
    for (let v = 0; v < FINE; v++) for (let u = 0; u < FINE; u++) {
      const p = (y * FINE + v) * map.W + x * FINE + u; let id = Math.abs(N.id[p]), t = id && tones[id - 1], w = 1;
      // helle Punkte auf einem dunklen Nachbarteil gehören zur Leiste oder Felge daneben
      if (!t && id && !map.I[p] && N.body[p] && tones[N.body[p] - 1] && model.items[id - 1].group === 'Scheiben und Rahmen') { id = N.body[p]; t = tones[id - 1]; w = soft(0.1, 0.25, l); }
      if (!t && id) { const e = N.trim[p], f = wheel[id - 1]; if (e && tones[e - 1]) { id = e; t = tones[e - 1]; w = soft(0.07, 0.2, l); } else if (f >= 0) { id = f + 1; t = tones[f]; w = soft(0.1, 0.24, l); } }
      if (!t || !w) { r += im.px[i]; g += im.px[i + 1]; b += im.px[i + 2]; continue; }
      hit++; const s = (0.8 * l) / ref[id - 1], thin = Math.max(...t.c) < 0.12 ? (model.items[id - 1].group === 'Leisten und Reling' ? 0.3 : 0.6) : 1, shine = (Math.max(0, s - 0.85) * 0.24 + Math.max(0, l - 0.78) * 1.5) * t.gloss * thin, k = Math.min(s, 1.25) ** (t.gloss > 0.3 ? 1.15 : 0.85);
      for (let c = 0; c < 3; c++) one[c] = Math.min(1, t.c[c] * k + shine * (0.45 + 0.55 * t.c[c])) * a * w + im.px[i + c] * (1 - w); r += one[0]; g += one[1]; b += one[2];
    }
    if (hit) { const m = FINE * FINE; px[i] = Math.min(a, Math.round(r / m)); px[i + 1] = Math.min(a, Math.round(g / m)); px[i + 2] = Math.min(a, Math.round(b / m)); }
  }
  return { ...im, px };
}
/**
 * Ring-Bild ganz aus dem 3D-Modell, ohne Audis Foto. car/flip: Ansicht und Spiegelbild in FINE-facher Größe (RGBA, vormultipliziert).
 * Dazu kommen Schatten unter dem Auto und die schwache Spiegelung, wie sie Audis Fotos haben.
 */
function ringRender(model, cam, map, car, flip, w, h) {
  const px = new Uint8Array(4 * w * h), { A, T, f, c } = cam, R = FINE * FINE, dim = model.items.map((q) => (/GlassShader/.test(q.mat) ? (/^(Frontscheibe|Heckscheibe|Scheibe|Seitenscheibe)/.test(q.name) ? 0.5 : 1) : 1)), eye = [0, 1, 2].map((i) => -(A[i] * T[0] + A[3 + i] * T[1] + A[6 + i] * T[2])), [bx0, bx1, bz0, bz1] = map.box;
  // das Foto ist heller und kräftiger ausgeleuchtet als Drive Select
  const lift = Float32Array.from({ length: 256 }, (_, l) => (l ? (1 - (1 - l / 255) ** 1.55) / (l / 255) : 1)), low = new Int16Array(w).fill(-1);
  for (let x = 0; x < w; x++) for (let y = h - 1; y >= 0; y--) if (map.I[(y * FINE + 1) * map.W + x * FINE + 1] > 0) { low[x] = y; break; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0, a = 0, mr = 0, ma = 0, mg = 0, mb = 0;
    for (let v = 0; v < FINE; v++) for (let u = 0; u < FINE; u++) {
      const p = (y * FINE + v) * map.W + x * FINE + u, i = 4 * p, id = map.I[p], top = Math.max(car[i], car[i + 1], car[i + 2]), k = lift[top] * (id > 0 ? dim[id - 1] : 1);
      r += car[i] * k; g += car[i + 1] * k; b += car[i + 2] * k; a += car[i + 3]; mr += flip[i]; mg += flip[i + 1]; mb += flip[i + 2]; ma += flip[i + 3];
    }
    // Schatten: Sehstrahl mit dem Boden schneiden, Abstand zur Grundfläche des Autos messen
    const dx = (x + 0.5 - c[0]) / f, dy = -(y + 0.5 - c[1]) / f, ray = [0, 1, 2].map((i) => A[i] * dx + A[3 + i] * dy + A[6 + i]), t = (map.floor - eye[1]) / ray[1]; let sh = 0;
    if (t > 0) { const X = eye[0] + t * ray[0], Z = eye[2] + t * ray[2], ox = Math.max(bx0 + 0.4 - X, X - bx1 + 0.4, 0), oz = Math.max(bz0 + 0.25 - Z, Z - bz1 + 0.25, 0); sh = Math.max(0, 1 - Math.hypot(ox, oz) / 0.5) ** 1.8; }
    const side = Math.min(1, x / 24, (w - 1 - x) / 24, (h - 1 - y) / 10); sh *= side;      // am Bildrand weich auslaufen
    const fade = low[x] < 0 ? 0 : Math.max(0, 1 - (y - low[x]) / (0.3 * h)) * side, m = (0.13 * fade * (1 - sh)) / R, base = [mr * m, mg * m, mb * m, Math.max(255 * sh, ma * 0.1 * fade * 1 / R)], over = 1 - a / R / 255, i = 4 * (y * w + x);
    [r, g, b, a].forEach((z, e) => (px[i + e] = Math.min(255, Math.round(z / R + base[e] * over)))); for (let e = 0; e < 3; e++) px[i + e] = Math.min(px[i + e], px[i + 3]);
  }
  return { w, h, ct: 6, px };
}
/** PNG für den alten Platz: notfalls feine Farbabstufungen weglassen, bis es passt */
function ringPng(im, room) {
  for (let bits = 8; bits >= 5; bits--) {
    const q = 256 >> bits, px = new Uint8Array(im.px); if (bits < 8) for (let i = 0; i < px.length; i += 4) { const a = px[i + 3]; for (let c = 0; c < 3; c++) px[i + c] = Math.min(a, Math.round(px[i + c] / q) * q); }
    const png = writePng(im.w, im.h, px, im.ct); if (png.length <= room || bits === 5) return { png, bits };
  }
}
/** gewählte Teile im Bild hervorheben */
function ringMark(im, map, model, keys, alpha) {
  const px = new Uint8Array(im.px); for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) { let n = 0; for (const [u, v] of [[0, 0], [2, 0], [0, 2], [2, 2]]) { const id = map.I[(y * FINE + v) * map.W + x * FINE + u]; if (id > 0 && keys.has(model.items[id - 1].key)) n += 0.25; } if (n) { const i = 4 * (y * im.w + x), k = n * alpha; [26, 242, 255, 255].forEach((c, e) => (px[i + e] = Math.round(px[i + e] * (1 - k) + c * k))); } }
  return { ...im, px };
}
/** Eigenes Bild freistellen (wenn es keinen durchsichtigen Grund hat) und an die Stelle des Autos setzen */
function ringOwn(src, orig) {
  const { w, h } = src, px = new Uint8ClampedArray(src.px), solid = px.every((v, i) => i % 4 !== 3 || v > 250); let cut = false;
  if (solid) {
    const at = (x, y) => 4 * (y * w + x), c = [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]].map(([x, y]) => [px[at(x, y)], px[at(x, y) + 1], px[at(x, y) + 2]]), bg = [0, 1, 2].map((e) => c.map((v) => v[e]).sort((a, b) => a - b)[1]);
    const near = (i) => Math.abs(px[i] - bg[0]) + Math.abs(px[i + 1] - bg[1]) + Math.abs(px[i + 2] - bg[2]) < 90, seen = new Uint8Array(w * h), todo = [];
    for (let x = 0; x < w; x++) todo.push(x, (h - 1) * w + x); for (let y = 0; y < h; y++) todo.push(y * w, y * w + w - 1);
    while (todo.length) { const p = todo.pop(); if (seen[p] || !near(4 * p)) continue; seen[p] = 1; const x = p % w; if (x) todo.push(p - 1); if (x < w - 1) todo.push(p + 1); if (p >= w) todo.push(p - w); if (p < w * (h - 1)) todo.push(p + w); }
    let n = 0; for (let p = 0; p < w * h; p++) if (seen[p]) { px[4 * p + 3] = 0; n++; } cut = n > 0.05 * w * h;
  }
  const box = (d, W, H, lim) => { let x0 = W, x1 = -1, y0 = H, y1 = -1; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[4 * (y * W + x) + 3] > lim) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return [x0, y0, x1 + 1, y1 + 1]; };
  const [a0, b0, a1, b1] = box(px, w, h, 40), [o0, p0, o1, p1] = box(orig.px, orig.w, orig.h, 235); if (a1 <= a0) throw new Error('In diesem Bild ist kein Auto zu erkennen.');
  let c = new OffscreenCanvas(w, h); c.getContext('2d').putImageData(new ImageData(px, w, h), 0, 0);
  // in halben Schritten verkleinern, sonst wird es kantig; unten steht das Auto auf derselben Höhe wie im Original
  const s = Math.min((o1 - o0) / (a1 - a0), p1 / (b1 - b0)), tw = Math.round((a1 - a0) * s), th = Math.round((b1 - b0) * s); let [sx, sy, sw, sh] = [a0, b0, a1 - a0, b1 - b0];
  while (sw > 2 * tw) { const d = new OffscreenCanvas(Math.ceil(sw / 2), Math.ceil(sh / 2)), g = d.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, sx, sy, sw, sh, 0, 0, d.width, d.height); c = d; sx = sy = 0; sw = d.width; sh = d.height; }
  const d = new OffscreenCanvas(orig.w, orig.h), g = d.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, sx, sy, sw, sh, Math.round((o0 + o1 - tw) / 2), p1 - th, tw, th);
  return { w: orig.w, h: orig.h, ct: 6, px: premultiply(new Uint8Array(g.getImageData(0, 0, orig.w, orig.h).data.buffer)), solid: solid && !cut };
}
