// PNG lesen und schreiben, ohne Umweg über ein Canvas: das würde halbdurchsichtige Pixel verändern.
const CH = { 0: 1, 2: 3, 4: 2, 6: 4 };
const CRC = Uint32Array.from({ length: 256 }, (_, i) => { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = (b, a, e) => { let c = -1; for (let i = a; i < e; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
const SIG = [137, 80, 78, 71, 13, 10, 26, 10];

/** '' wenn das PNG vollständig ist (alle Prüfsummen, IEND am Ende), sonst der Grund */
function checkPng(b) {
  if (SIG.some((x, i) => b[i] !== x)) return 'kein PNG';
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  for (let o = 8; o + 12 <= b.length;) {
    const n = v.getUint32(o), e = o + 12 + n;
    if (e > b.length) return 'PNG abgeschnitten';
    if (crc32(b, o + 4, e - 4) !== v.getUint32(e - 4)) return 'PNG-Prüfsumme falsch';
    if (v.getUint32(o + 4) === 0x49454e44) return e === b.length ? '' : 'Daten hinter dem PNG-Ende';
    o = e;
  }
  return 'PNG-Ende (IEND) fehlt';
}
/** Länge des PNG ab Stelle at, 0 wenn dort keins liegt */
function pngLength(b, at) {
  if (SIG.some((x, i) => b[at + i] !== x)) return 0;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  for (let o = at + 8; o + 12 <= b.length;) { const e = o + 12 + v.getUint32(o); if (e > b.length) return 0; if (v.getUint32(o + 4) === 0x49454e44) return e - at; o = e; }
  return 0;
}
function pngInfo(b) { const v = new DataView(b.buffer, b.byteOffset, b.byteLength); return { w: v.getUint32(16), h: v.getUint32(20), depth: b[24], ct: b[25], lace: b[28] }; }

/** {w, h, ct, px (RGBA, Werte wie gespeichert)} oder null, wenn der Typ hier nicht gelesen wird */
function readPng(b) {
  const { w, h, depth, ct, lace } = pngInfo(b), n = CH[ct];
  if (depth !== 8 || !n || lace) return null;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), parts = [];
  for (let o = 8; o + 12 <= b.length;) { const L = v.getUint32(o), t = v.getUint32(o + 4); if (t === 0x49444154) parts.push(b.subarray(o + 8, o + 8 + L)); if (t === 0x74524e53) return null; o += 12 + L; }
  const z = new Uint8Array(parts.reduce((s, p) => s + p.length, 0)); let at = 0; for (const p of parts) { z.set(p, at); at += p.length; }
  const raw = fflate.unzlibSync(z, { out: new Uint8Array((w * n + 1) * h) }), px = new Uint8Array(w * h * 4), S = w * n;
  let prev = new Uint8Array(S), cur = new Uint8Array(S);
  for (let y = 0, r = 0; y < h; y++) {
    const f = raw[r++];
    for (let i = 0; i < S; i++) {
      const a = i >= n ? cur[i - n] : 0, u = prev[i], c = i >= n ? prev[i - n] : 0;
      let p = 0;
      if (f === 1) p = a; else if (f === 2) p = u; else if (f === 3) p = (a + u) >> 1;
      else if (f === 4) { const q = a + u - c, pa = Math.abs(q - a), pb = Math.abs(q - u), pc = Math.abs(q - c); p = pa <= pb && pa <= pc ? a : pb <= pc ? u : c; }
      cur[i] = raw[r++] + p;
    }
    for (let x = 0, d = y * w * 4, s = 0; x < w; x++, d += 4, s += n) {
      if (n < 3) { px[d] = px[d + 1] = px[d + 2] = cur[s]; px[d + 3] = n === 2 ? cur[s + 1] : 255; } else { px[d] = cur[s]; px[d + 1] = cur[s + 1]; px[d + 2] = cur[s + 2]; px[d + 3] = n === 4 ? cur[s + 3] : 255; }
    }
    [prev, cur] = [cur, prev];
  }
  return { w, h, ct, px };
}
/** RGBA -> PNG im Farbtyp ct (0 grau, 2 RGB, 4 grau+Alpha, 6 RGBA), stark komprimiert */
function writePng(w, h, px, ct, quick) {
  const n = CH[ct], S = w * n, src = new Uint8Array(S * h);
  for (let i = 0, d = 0; i < w * h; i++) {
    const s = 4 * i;
    if (n < 3) { src[d++] = px[s]; if (n === 2) src[d++] = px[s + 3]; } else { src[d++] = px[s]; src[d++] = px[s + 1]; src[d++] = px[s + 2]; if (n === 4) src[d++] = px[s + 3]; }
  }
  const make = (mode) => {
    const out = new Uint8Array((S + 1) * h), best = new Uint8Array(S), t = new Uint8Array(S);
    for (let y = 0; y < h; y++) {
      const o = y * S; let min = Infinity, bf = 0;
      for (const f of mode === 'auto' ? [0, 1, 2, 3, 4] : [mode]) {
        let sum = 0;
        for (let i = 0; i < S; i++) {
          const x = src[o + i], a = i >= n ? src[o + i - n] : 0, u = y ? src[o + i - S] : 0, c = y && i >= n ? src[o + i - S - n] : 0;
          let p = 0;
          if (f === 1) p = a; else if (f === 2) p = u; else if (f === 3) p = (a + u) >> 1;
          else if (f === 4) { const q = a + u - c, pa = Math.abs(q - a), pb = Math.abs(q - u), pc = Math.abs(q - c); p = pa <= pb && pa <= pc ? a : pb <= pc ? u : c; }
          t[i] = x - p; sum += t[i] < 128 ? t[i] : 256 - t[i];
        }
        if (sum < min) { min = sum; bf = f; best.set(t); }
      }
      out[y * (S + 1)] = bf; out.set(best, y * (S + 1) + 1);
    }
    return fflate.zlibSync(out, { level: 9, mem: 12 });
  };
  const z = (quick ? ['auto', 0] : w * h > 600000 ? ['auto', 4] : ['auto', 0, 1, 2, 3, 4]).map(make).reduce((a, b) => (b.length < a.length ? b : a));
  const out = new Uint8Array(8 + 25 + 12 + z.length + 12), v = new DataView(out.buffer);
  out.set(SIG);
  let o = 8;
  const chunk = (type, data) => { v.setUint32(o, data.length); for (let i = 0; i < 4; i++) out[o + 4 + i] = type.charCodeAt(i); out.set(data, o + 8); v.setUint32(o + 8 + data.length, crc32(out, o + 4, o + 8 + data.length)); o += 12 + data.length; };
  const hd = new Uint8Array(13), hv = new DataView(hd.buffer); hv.setUint32(0, w); hv.setUint32(4, h); hd[8] = 8; hd[9] = ct;
  chunk('IHDR', hd); chunk('IDAT', z); chunk('IEND', new Uint8Array(0));
  return out;
}
/** Overlays sind mit eingerechnetem Alpha gespeichert (Farbe <= Alpha). Ausnahme: reine Datenkanäle. */
function isPremultiplied(px) { for (let i = 0; i < px.length; i += 4) if (px[i] > px[i + 3] || px[i + 1] > px[i + 3] || px[i + 2] > px[i + 3]) return false; return true; }
function premultiply(px) { const o = new Uint8Array(px); for (let i = 0; i < o.length; i += 4) { const a = o[i + 3]; for (let c = 0; c < 3; c++) o[i + c] = Math.round((o[i + c] * a) / 255); } return o; }
function unpremultiply(px) { const o = new Uint8Array(px); for (let i = 0; i < o.length; i += 4) { const a = o[i + 3]; if (a) for (let c = 0; c < 3; c++) o[i + c] = Math.min(255, Math.round((o[i + c] * 255) / a)); } return o; }
