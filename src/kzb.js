// Leser und Schreiber für Kanzi-.kzb (MIB2 High, CARMENU).
// Aufbau: Kopf und Verzeichnis big-endian, Nutzdaten little-endian.
//   0x04 Gesamtlänge · 0x2c Datenbeginn · 0x30 Zahl der Verweise · 0x34 Verzeichnisende · 0x3c Zahl der Hauptordner
//   Ordner:  u32 Länge, Name, u32 Zahl der Unterordner, Unterordner…, u32 Zahl der Dateien, Dateien…
//   Datei:   u32 Offset, u32 Größe, u32 Typ, u32 Flags, Name        (der Datensatz steht VOR dem Namen)
//   Danach Dateien im Wurzelordner und die Namen der eingebauten Eigenschaften.
//   Block:   u32 n, n Bytes Tabelle, dann "Größe" Bytes Inhalt
//   Verweise in den Daten sind 1-basierte Nummern: erst alle Dateien, dann die Eigenschaftsnamen.
const T_IMAGE = 10, T_LAYER = 180, T_NODE = new Set([110, 120, 130, 140, 190]);
const latin1 = (b, a, e) => { let s = ''; for (let i = a; i < e; i++) s += String.fromCharCode(b[i]); return s; };

class Kzb {
  constructor(bytes, name = '') {
    this.b = bytes; this.name = name;
    const dv = this.dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (bytes.length < 64 || latin1(bytes, 0, 4) !== '.KZB') throw new Error('Das ist keine Kanzi-kzb-Datei.');
    this.files = [];
    const u = (p) => dv.getUint32(p);
    const str = (p) => { const n = dv.getUint16(p), q = p + 2 + n; if (q > bytes.length) throw new Error('Verzeichnis beschädigt.'); return [latin1(bytes, p + 2, q), q + ((4 - (q % 4)) % 4)]; };
    const file = (p, base) => {
      const f = { off: u(p), size: u(p + 4), type: u(p + 8), entry: p };
      const [n, q] = str(p + 16);
      f.path = base + '/' + n; this.files.push(f);
      return q;
    };
    const folder = (p, base, depth) => {
      if (depth > 40) throw new Error('Verzeichnis beschädigt.');
      let nm; [nm, p] = str(p + 4);
      const path = base + '/' + nm;
      let n = u(p); p += 4; while (n--) p = folder(p, path, depth + 1);
      n = u(p); p += 4; while (n--) p = file(p, path);
      return p;
    };
    let p = 0x40;
    for (let n = u(0x3c); n--;) p = folder(p, '', 0);
    let n = u(p); p += 4; while (n--) p = file(p, '');
    n = u(p); p += 4;
    const names = [];
    while (n--) { let s; [s, p] = str(p); names.push(s); }
    if (this.files.length + names.length !== u(0x30)) throw new Error('Unbekannter kzb-Aufbau: Die Zahl der Einträge passt nicht.');
    this.dirEnd = p;
    this.ref = [null, ...this.files.map((f) => f.path), ...names.map((s) => '/' + s)];
    this.by = new Map(this.files.map((f) => [f.path, f]));
    this.isProp = new Map();
    this.ref.forEach((s, i) => { if (s && s.startsWith('/PropertyTypeLibrary/')) this.isProp.set(i, s.slice(21)); });
    const order = [...this.files].sort((a, b) => a.off - b.off);
    order.forEach((f, i) => {
      f.at = f.off + 4 + dv.getUint32(f.off, true);
      f.room = (i + 1 < order.length ? order[i + 1].off : bytes.length) - f.at;
      // Ältere Werkzeuge haben Bilder mit zu großer Längenangabe eingetragen: echte PNG-Länge nehmen
      if (f.type === T_IMAGE) { const n = pngLength(bytes, f.at); if (n && n !== f.size) { f.wrong = f.size; f.size = n; } }
      if (f.at + f.size > bytes.length) throw new Error('Block außerhalb der Datei: ' + f.path);
    });
    this.cache = new Map();
  }
  has(p) { return this.by.has(p); }
  file(p) { const f = this.by.get(p); if (!f) throw new Error('Nicht in der kzb: ' + p); return f; }
  body(p) { const f = this.file(p); return this.b.subarray(f.at, f.at + f.size); }
  view(p) { const f = this.file(p); return new DataView(this.b.buffer, this.b.byteOffset + f.at, f.size); }

  /** Eigenschaften eines Blocks: Name -> {at (Dateioffset der Werte), n, u32(i), f32(i)}; je Name der erste Treffer */
  props(path) {
    if (this.cache.has(path)) return this.cache.get(path);
    const f = this.file(path), dv = this.dv, end = f.at + f.size, out = new Map();
    for (let o = f.at; o + 16 <= end;) {
      const L = dv.getUint32(o, true);
      if (L > 16 && L <= 160 && o + L <= end && dv.getUint32(o + 8, true) <= 8 && dv.getUint32(o + 12, true) === 0) {
        const nm = this.isProp.get(dv.getUint32(o + 4, true));
        if (nm) { if (!out.has(nm)) out.set(nm, { at: o + 16, n: (L - 16) >> 2 }); o += L; continue; }
      }
      o++;
    }
    this.cache.set(path, out);
    return out;
  }
  floats(path, name) { const r = this.props(path).get(name); return r ? Array.from({ length: r.n }, (_, i) => this.dv.getFloat32(r.at + 4 * i, true)) : null; }
  uint(path, name) { const r = this.props(path).get(name); return r ? this.dv.getUint32(r.at, true) : 0; }
  link(path, name) { return this.ref[this.uint(path, name)] || null; }
  /** räumliche Lage: Skalierung, Drehung (Grad), Verschiebung */
  srt(path) { const t = this.floats(path, 'Transformation'); return t ? { s: t.slice(1, 4), r: t.slice(4, 7), t: t.slice(7, 10) } : { s: [1, 1, 1], r: [0, 0, 0], t: [0, 0, 0] }; }
  /** Zeichenketten eines Blocks (Länge u16 + Text) */
  strings(path) {
    const b = this.body(path), v = this.view(path), out = [];
    for (let o = 0; o + 2 < b.length; o++) {
      const n = v.getUint16(o, true);
      if (n < 2 || n > 90 || o + 2 + n > b.length) continue;
      let ok = true;
      for (let i = o + 2; i < o + 2 + n; i++) if (b[i] < 32 || b[i] > 126) { ok = false; break; }
      if (ok) { out.push(latin1(b, o + 2, o + 2 + n)); o += 1 + n; }
    }
    return out;
  }
  /** Bild hinter einer Textur (letzter Verweis), Würfeltextur: sechs Bilder +y -y +z -z -x +x */
  images(tex) {
    if (!tex || !this.has(tex)) return [];
    const v = this.view(tex), n = v.byteLength, cube = n >= 44;
    const at = cube ? [20, 24, 28, 32, 36, 40] : [n - 4];
    return at.map((o) => this.ref[v.getUint32(o, true)]).filter((p) => p && this.has(p) && this.file(p).type === T_IMAGE);
  }
  /** Animationsclip: Knoten -> {tx,ty,tz,rx,ry,rz,att}, bei Bewegungen der letzte Schlüssel */
  clip(path) {
    const KEY = { 0: 'tx', 1: 'ty', 2: 'tz', 6: 'rz', 7: 'ry', 8: 'rx', 14: 'att' };
    const v = this.view(path), out = {}, n = v.getUint32(12, true);
    for (let i = 0; i < n; i++) {
      const data = this.ref[v.getUint32(16 + 4 * i, true)];
      if (!data || !this.has(data)) continue;
      const b = this.body(data), d = this.view(data);
      let q = 2 + d.getUint16(0, true); const prop = latin1(b, 2, q); q += (4 - (q % 4)) % 4;
      const e = q + 2 + d.getUint16(q, true), node = latin1(b, q + 2, e).split('/').pop(); q = e + ((4 - (e % 4)) % 4);
      const last = q + 8 + 12 * (d.getUint32(q + 4, true) - 1);
      if (last < q + 8 || last + 12 > b.length) continue;
      const k = KEY[d.getUint32(q, true)];
      if (k && (prop === 'Transformation' || prop === 'PointLightAttenuation')) (out[node] ||= {})[k] = d.getFloat32(last + 8, true);
    }
    return out;
  }
  mesh(path) {
    const v = this.view(path), b = this.body(path), n = v.getUint32(4, true);
    let o = 8, stride = 0; const attrs = [];
    if (n < 1 || n > 12) throw new Error('Mesh nicht verstanden: ' + path);
    for (let i = 0; i < n; i++) {
      o += 2 + v.getUint16(o, true); o += (4 - (o % 4)) % 4;
      const a = { sem: v.getUint32(o, true), type: v.getUint32(o + 4, true), n: v.getUint32(o + 8, true), at: stride };
      if (a.type !== 6) throw new Error('Mesh mit unbekanntem Zahlenformat: ' + path);
      stride += 2 * a.n; attrs.push(a); o += 12;
    }
    const count = v.getUint32(o, true), base = o + 4, data = new Float32Array(count * 8);
    const pick = (s) => attrs.find((a) => a.sem === s), put = (a, k, at) => {
      if (a) for (let i = 0; i < count; i++) for (let c = 0; c < Math.min(k, a.n); c++) data[8 * i + at + c] = half(v.getUint16(base + i * stride + a.at + 2 * c, true));
    };
    put(pick(0), 3, 0); put(pick(1), 3, 3); put(pick(3), 2, 6);
    o = base + count * stride;
    const parts = [];
    for (let k = v.getUint32(o, true), i = (o += 4, 0); i < k; i++) {
      const mat = this.ref[v.getUint32(o, true)], c = v.getUint32(o + 4, true), w = v.getUint32(o + 8, true); o += 12;
      if (o + c * w > b.length) throw new Error('Mesh läuft über seinen Block hinaus: ' + path);
      const idx = new Uint32Array(c);
      for (let j = 0; j < c; j++) idx[j] = w === 2 ? v.getUint16(o + 2 * j, true) : v.getUint32(o + 4 * j, true);
      parts.push({ mat, idx }); o += c * w; o += (4 - (o % 4)) % 4;
    }
    return { data, count, parts };
  }

  /**
   * Neue Datei bauen. images: Map Pfad -> PNG (Uint8Array), values: Map "Pfad|Eigenschaft" -> Zahlen.
   * Bilder kommen an ihren alten Platz; nur was nicht passt, wird ans Dateiende gehängt.
   */
  build(images, values) {
    const log = [], tail = [];
    let len = this.b.length;
    const todo = [];
    for (const [path, png] of images) {
      if (!this.has(path)) continue;
      const why = checkPng(png);
      if (why) throw new Error(path.split('/').pop() + ': ' + why);
      const f = this.file(path), fits = png.length <= f.room;
      if (!fits) { len += (4 - (len % 4)) % 4; todo.push({ f, png, off: len }); len += 4 + png.length; } else todo.push({ f, png });
      log.push({ path, bytes: png.length, before: f.size, how: fits ? 'ersetzt' : 'angehängt' });
    }
    const out = new Uint8Array(len), dv = new DataView(out.buffer);
    out.set(this.b);
    for (const { f, png, off } of todo) {
      if (off === undefined) { out.fill(0, f.at, f.at + Math.min(f.room, Math.max(f.size, png.length))); out.set(png, f.at); } else { dv.setUint32(off, 0); out.set(png, off + 4); dv.setUint32(f.entry, off); }
      dv.setUint32(f.entry + 4, png.length);
    }
    for (const [key, v] of values) {
      const [path, name] = key.split('|'), r = this.has(path) && this.props(path).get(name);
      if (!r) continue;
      v.forEach((x, i) => { if (i < r.n) dv.setFloat32(r.at + 4 * i, x, true); });
      log.push({ path, value: name, how: 'Wert geändert' });
    }
    for (const f of this.files) if (f.wrong && !images.has(f.path)) { dv.setUint32(f.entry + 4, f.size); log.push({ path: f.path, how: 'Länge korrigiert' }); }
    dv.setUint32(4, len);
    // Gegenprobe: neu einlesen, alles Unberührte muss bytegleich sein, jedes PNG vollständig
    const back = new Kzb(out, this.name), touched = new Set([...images.keys()]), vals = new Set([...values.keys()].map((k) => k.split('|')[0]));
    for (const f of back.files) {
      if (f.type === T_IMAGE) { const w = checkPng(back.body(f.path)); if (w && !checkPng(this.body(f.path))) throw new Error('Gegenprobe: ' + f.path + ': ' + w); }
      if (touched.has(f.path) || vals.has(f.path)) continue;
      const a = back.body(f.path), b = this.body(f.path);
      if (a.length !== b.length) throw new Error('Gegenprobe fehlgeschlagen: ' + f.path);
      for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) throw new Error('Gegenprobe fehlgeschlagen: ' + f.path);
    }
    return { bytes: out, log, cksum: cksum(out), grown: len - this.b.length };
  }
}

function half(h) {
  const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, f = h & 1023;
  return e === 0 ? s * f * 2 ** -24 : e === 31 ? 0 : s * (1 + f / 1024) * 2 ** (e - 15);
}
/** Prüfsumme wie der Befehl cksum auf der Unit */
function cksum(b) {
  const T = cksum.t ||= Uint32Array.from({ length: 256 }, (_, i) => { let c = i << 24; for (let k = 0; k < 8; k++) c = c & 0x80000000 ? (c << 1) ^ 0x04c11db7 : c << 1; return c; });
  let c = 0;
  for (let i = 0; i < b.length; i++) c = (c << 8) ^ T[((c >>> 24) ^ b[i]) & 255];
  for (let n = b.length; n; n = Math.floor(n / 256)) c = (c << 8) ^ T[((c >>> 24) ^ n) & 255];
  return ~c >>> 0;
}
