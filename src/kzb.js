// Leser und Schreiber für Kanzi-.kzb (MIB2 High, CARMENU).
// Aufbau: Kopf und Verzeichnis big-endian, Nutzdaten little-endian.
//   0x04 Gesamtlänge · 0x2c Datenbeginn · 0x30 Zahl der Verweise · 0x34 Verzeichnisende · 0x3c Zahl der Hauptordner
//   Ordner:  u32 Länge, Name, u32 Zahl der Unterordner, Unterordner…, u32 Zahl der Dateien, Dateien…
//   Datei:   u32 Offset, u32 Größe, u32 Typ, u32 Flags, Name        (der Datensatz steht VOR dem Namen)
//   Danach Dateien im Wurzelordner und die Namen der eingebauten Eigenschaften.
//   Block:   u32 n, n Bytes Tabelle, dann "Größe" Bytes Inhalt
//   Verweise in den Daten sind 1-basierte Nummern: erst alle Dateien, dann die Eigenschaftsnamen.
//   Die Tabelle nennt die Stellen dieser Verweise als Abstände, jeweils ab dem Ende des vorigen Verweises
//   (7 Bit je Byte, höchstes zuerst, je Folgebyte +1 wie bei Git).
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
  isJpeg(p) { const f = this.by.get(p); return !!f && f.size > 4 && this.b[f.at] === 0xff && this.b[f.at + 1] === 0xd8; }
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
    return at.map((o) => this.ref[v.getUint32(o, true)]).filter((p) => p && this.has(p) && (this.file(p).type === T_IMAGE || this.isJpeg(p)));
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

  /** Stellen aller Verweise in einem Block */
  refsIn(f) {
    const b = this.b, out = []; let p = f.off + 4, at = 0; const end = p + this.dv.getUint32(f.off, true);
    while (p < end) { let c = b[p++], v = c & 127; while (c & 128) { c = b[p++]; v = (v + 1) * 128 + (c & 127); } at += v; out.push(at); at += 4; }
    return out;
  }
  /**
   * Datei mit zusätzlichen Materialien neu aufbauen. clones: [{path, from}] Kopie eines vorhandenen Blocks im selben Ordner,
   * meshes: Map Pfad -> {parts: [{mat (Pfad), idx}], extra} neue Aufteilung der Dreiecke und angehängte Ecken (je 8 Zahlen). Alle Verweise werden umnummeriert.
   */
  restructure(clones, meshes) {
    const src = this.dv, u = (p) => src.getUint32(p), al = (q) => q + ((4 - (q % 4)) % 4), head = [], files = [];
    const w32 = (v) => head.push((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255), at = new Map(this.files.map((f) => [f.entry, f])), more = new Map();
    for (const c of clones) { if (this.has(c.path)) throw new Error('Name schon vergeben: ' + c.path); (more.get(c.from) || more.set(c.from, []).get(c.from)).push(c.path); }
    const text = (s) => { head.push(s.length >> 8, s.length & 255); for (let i = 0; i < s.length; i++) head.push(s.charCodeAt(i)); while (head.length % 4) head.push(0); };
    for (let i = 0; i < 0x40; i++) head.push(this.b[i]);
    const file = (f, path) => { files.push({ f, path, at: head.length }); w32(0); w32(f.size); w32(f.type); w32(u(f.entry + 12)); text(path.split('/').pop()); };
    // jede Datei wie im Original, ihre Kopien direkt dahinter
    const fileList = (p) => { const n = u(p), here = head.length; let count = n; p += 4; w32(0); for (let i = 0; i < n; i++) { const f = at.get(p); file(f, f.path); for (const c of more.get(f.path) || []) { file(f, c); count++; } p = al(p + 18 + src.getUint16(p + 16)); } set(here, count); return p; };
    const set = (o, v) => { head[o] = (v >>> 24) & 255; head[o + 1] = (v >>> 16) & 255; head[o + 2] = (v >>> 8) & 255; head[o + 3] = v & 255; };
    const folder = (p) => { const here = head.length, q = p + 4, n = src.getUint16(q); w32(0); text(latin1(this.b, q + 2, q + 2 + n)); p = al(q + 2 + n); let c = u(p); p += 4; w32(c); while (c--) p = folder(p); p = fileList(p); set(here, head.length - here); return p; };
    let p = 0x40; for (let n = u(0x3c); n--;) p = folder(p);
    const root = head.length; p = fileList(p);
    for (; p < this.dirEnd; p++) head.push(this.b[p]);
    const first = Math.min(...this.files.map((f) => f.off)); for (; p < first; p++) head.push(this.b[p]);
    // Nummern: erst alle Dateien in Verzeichnisfolge, dann die Eigenschaftsnamen
    const id = new Map(files.map((x, i) => [x.path, i + 1])), old = this.files.length, plus = files.length - old, turn = this.ref.map((path, i) => (i === 0 ? 0 : i <= old ? id.get(path) : i + plus));
    set(0x30, this.ref.length - 1 + plus); set(0x34, root - 16); set(0x2c, head.length - 0x2c);
    // Blöcke in alter Reihenfolge
    const order = [...files].sort((a, b) => a.f.off - b.f.off || a.at - b.at), blocks = [];
    let len = head.length;
    for (const x of order) {
      const { parts, extra } = (x.path === x.f.path && meshes.get(x.path)) || {}; let body, table;
      if (parts) { const m = this.meshBlock(x.path, parts.map((q) => ({ ...q, mat: id.get(q.mat) })), extra); body = m.body; table = pack(m.refs); if (parts.some((q) => !id.has(q.mat))) throw new Error('Material fehlt: ' + x.path); } else {
        body = this.b.slice(x.f.at, x.f.at + x.f.size); table = this.b.subarray(x.f.off + 4, x.f.at);
        const dv = new DataView(body.buffer); for (const o of this.refsIn(x.f)) dv.setUint32(o, turn[dv.getUint32(o, true)], true);
      }
      set(x.at, len); set(x.at + 4, body.length); blocks.push({ off: len, table, body }); len += 4 + table.length + body.length;
    }
    set(4, len);
    const out = new Uint8Array(len), dv = new DataView(out.buffer); out.set(head);
    for (const b of blocks) { dv.setUint32(b.off, b.table.length, true); out.set(b.table, b.off + 4); out.set(b.body, b.off + 4 + b.table.length); }
    return this.verify(new Kzb(out, this.name), new Map(clones.map((c) => [c.path, c.from])), meshes);
  }
  /** Gegenprobe: gleiche Dateien, gleiche Inhalte, jeder Verweis zeigt auf denselben Namen, kein Dreieck verloren */
  verify(k, clones, meshes) {
    const no = (t) => { throw new Error('Gegenprobe beim Aufteilen: ' + t); };
    if (k.files.length !== this.files.length + clones.size) no('Zahl der Einträge');
    for (const f of k.files) {
      const from = clones.get(f.path) || f.path, g = this.file(from), a = k.body(f.path), b = this.body(from);
      if (f.type !== g.type) no(f.path);
      const ra = k.refsIn(f), names = (z, zf, r) => r.map((o) => z.ref[z.dv.getUint32(zf.at + o, true)]);
      if (meshes.has(f.path)) {
        const x = k.mesh(f.path), y = this.mesh(f.path), add = (meshes.get(f.path).extra?.length || 0) / 8, base = (m) => clones.get(m) || m;
        if (x.count !== y.count + add || x.parts.some((q) => q.idx.some((i) => i >= x.count))) no('Ecken in ' + f.path);
        for (let i = 0; i < y.data.length; i++) if (x.data[i] !== y.data[i]) no('Ecken in ' + f.path);
        // je Material: ohne Schnitt dieselben Dreiecke, mit Schnitt dieselbe Fläche
        const tri = (m, mat) => { const o = []; for (const q of m.parts) if (base(q.mat) === mat) for (let i = 0; i < q.idx.length; i += 3) o.push(q.idx[i] * 2 ** 32 + q.idx[i + 1] * 2 ** 16 + q.idx[i + 2]); return o.sort((u, v) => u - v); };
        const area = (m, mat) => { let z = 0; const d = m.data; for (const q of m.parts) if (base(q.mat) === mat) for (let i = 0; i < q.idx.length; i += 3) { const [g, h, j] = [0, 1, 2].map((e) => 8 * q.idx[i + e]), e = [0, 1, 2].map((e) => d[h + e] - d[g + e]), w = [0, 1, 2].map((e) => d[j + e] - d[g + e]); z += Math.hypot(e[1] * w[2] - e[2] * w[1], e[2] * w[0] - e[0] * w[2], e[0] * w[1] - e[1] * w[0]); } return z; };
        for (const mat of new Set(y.parts.map((q) => q.mat))) { const s = tri(x, mat), t = tri(y, mat); if (s.length === t.length && s.every((v, i) => v === t[i])) continue; const u = area(x, mat), v = area(y, mat); if (!add || Math.abs(u - v) > 0.002 * v) no('Dreiecke in ' + f.path); }
        if (x.parts.some((q) => !y.parts.some((r) => r.mat === base(q.mat)))) no('Materialien in ' + f.path);
        if (names(k, f, ra).join() !== x.parts.map((q) => q.mat).join()) no('Verweise in ' + f.path);
        continue;
      }
      const rb = this.refsIn(g); if (a.length !== b.length || ra.length !== rb.length || ra.some((o, i) => o !== rb[i])) no(f.path);
      const na = names(k, f, ra), nb = names(this, g, rb); if (na.some((x, i) => x !== nb[i])) no('Verweise in ' + f.path);
      const skip = new Set(ra.flatMap((o) => [o, o + 1, o + 2, o + 3])); for (let i = 0; i < a.length; i++) if (a[i] !== b[i] && !skip.has(i)) no(f.path);
    }
    return k;
  }
  /** Inhalt eines Mesh-Blocks mit neuer Dreiecksaufteilung; alte Ecken und Nachspann bleiben bytegleich */
  meshBlock(path, parts, extra = []) {
    const b = this.body(path), v = this.view(path), attrs = []; let o = 8, stride = 0;
    for (let n = v.getUint32(4, true); n--;) { o += 2 + v.getUint16(o, true); o += (4 - (o % 4)) % 4; const a = { sem: v.getUint32(o, true), n: v.getUint32(o + 8, true), at: stride }; attrs.push(a); stride += 2 * a.n; o += 12; }
    const countAt = o, count = v.getUint32(o, true), more = extra.length / 8, vEnd = o + 4 + count * stride; if (stride % 4 && more) throw new Error('Mesh lässt sich nicht erweitern: ' + path);
    o = vEnd; const wide = [];
    let n = v.getUint32(o, true); o += 4; while (n--) { const w = v.getUint32(o + 8, true); wide.push(w); o += 12 + v.getUint32(o + 4, true) * w; o += (4 - (o % 4)) % 4; }
    const w = Math.max(...wide), pad = (x) => x + ((4 - (x % 4)) % 4), start = vEnd + more * stride; if (w === 2 && count + more > 65535) throw new Error('Zu viele Ecken: ' + path);
    let len = start + 4; for (const p of parts) len = pad(len + 12 + p.idx.length * w);
    const body = new Uint8Array(len + b.length - o), dv = new DataView(body.buffer), refs = []; body.set(b.subarray(0, vEnd)); dv.setUint32(countAt, count + more, true);
    const from = { 0: 0, 1: 3, 3: 6 };
    for (let i = 0; i < more; i++) for (const a of attrs) { if (!(a.sem in from)) throw new Error('Mesh lässt sich nicht erweitern: ' + path); for (let c = 0; c < a.n; c++) dv.setUint16(vEnd + i * stride + a.at + 2 * c, toHalf(extra[8 * i + from[a.sem] + c]), true); }
    dv.setUint32(start, parts.length, true); let q = start + 4;
    for (const p of parts) { refs.push(q); dv.setUint32(q, p.mat, true); dv.setUint32(q + 4, p.idx.length, true); dv.setUint32(q + 8, w, true); q += 12; for (const i of p.idx) { if (w === 2) dv.setUint16(q, i, true); else dv.setUint32(q, i, true); q += w; } q = pad(q); }
    body.set(b.subarray(o), len); return { body, refs };
  }

  /**
   * Neue Datei bauen. images: Map Pfad -> PNG (Uint8Array), values: Map "Pfad|Eigenschaft" -> Zahlen.
   * Bilder kommen an ihren alten Platz; nur was nicht passt, wird ans Dateiende gehängt.
   */
  build(images, values) {
    const log = [];
    const todo = [];
    for (const [path, png] of images) {
      if (!this.has(path)) continue;
      const why = checkPng(png);
      if (why) throw new Error(path.split('/').pop() + ': ' + why);
      const f = this.file(path), fits = png.length <= f.room;
      todo.push({ f, png, fits });
      log.push({ path, bytes: png.length, before: f.size, how: fits ? 'ersetzt' : 'größer' });
    }
    // Größere Bilder: alles dahinter rückt auf, damit kein toter Platz in der Datei bleibt. moved(o) = neue Stelle eines Blocks
    const ends = [...new Set(this.files.map((f) => f.off)), this.b.length].sort((a, b) => a - b), cuts = todo.filter((t) => !t.fits).map((t) => { const end = ends.find((o) => o > t.f.off); return { from: t.f.at, end, plus: t.png.length - (end - t.f.at), png: t.png }; }).sort((a, b) => a.end - b.end);
    const moved = (o) => cuts.reduce((s, c) => (o >= c.end ? s + c.plus : s), o), len = moved(this.b.length), out = new Uint8Array(len), dv = new DataView(out.buffer);
    let from = 0; for (const c of [...cuts, null]) { const to = c ? c.from : this.b.length; out.set(this.b.subarray(from, to), cuts.reduce((s, x) => (from >= x.end ? s + x.plus : s), from)); if (c) from = c.end; }
    if (cuts.length) for (const f of this.files) dv.setUint32(f.entry, moved(f.off));
    for (const { f, png, fits } of todo) {
      const at = moved(f.off) + f.at - f.off; if (fits) out.fill(0, at, at + Math.min(f.room, Math.max(f.size, png.length)));
      out.set(png, at); dv.setUint32(f.entry + 4, png.length);
    }
    for (const [key, v] of values) {
      const [path, name] = key.split('|'), r = this.has(path) && this.props(path).get(name);
      if (!r) continue;
      v.forEach((x, i) => { if (i < r.n) dv.setFloat32(moved(this.file(path).off) + r.at - this.file(path).off + 4 * i, x, true); });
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

/** Verweistabelle aus den Stellen bauen, Gegenstück zu refsIn */
function pack(refs) { const out = []; let last = 0; for (const r of refs) { let v = r - last; last = r + 4; const t = [v & 127]; while ((v = Math.floor(v / 128))) t.unshift(128 | (--v & 127)); out.push(...t); } return Uint8Array.from(out); }
function half(h) {
  const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, f = h & 1023;
  return e === 0 ? s * f * 2 ** -24 : e === 31 ? 0 : s * (1 + f / 1024) * 2 ** (e - 15);
}
function toHalf(x) {
  const s = x < 0 || Object.is(x, -0) ? 0x8000 : 0, a = Math.abs(x); if (a >= 65504) return s | 0x7bff; if (a < 2 ** -14) return s | Math.round(a * 2 ** 24);
  let e = Math.floor(Math.log2(a)); if (2 ** e > a) e--; else if (2 ** (e + 1) <= a) e++;
  return s | (((e + 15) << 10) + Math.round((a / 2 ** e - 1) * 1024));
}
/** Prüfsumme wie der Befehl cksum auf der Unit */
function cksum(b) {
  const T = cksum.t ||= Uint32Array.from({ length: 256 }, (_, i) => { let c = i << 24; for (let k = 0; k < 8; k++) c = c & 0x80000000 ? (c << 1) ^ 0x04c11db7 : c << 1; return c; });
  let c = 0;
  for (let i = 0; i < b.length; i++) c = (c << 8) ^ T[((c >>> 24) ^ b[i]) & 255];
  for (let n = b.length; n; n = Math.floor(n / 256)) c = (c << 8) ^ T[((c >>> 24) ^ n) & 255];
  return ~c >>> 0;
}
