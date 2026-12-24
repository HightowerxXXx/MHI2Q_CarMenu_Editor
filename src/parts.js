// Zerlegt das 3D-Modell in Einzelteile. Erst nach zusammenhängenden Flächen; das Blech hängt am Stück und wird
// zusätzlich an den Fugen geschnitten, die in Audis Textur eingezeichnet sind (Linien und Namen: panels.js).

/** Punkte p (u, v in 0..1) auf einer der Linien? */
function onLine(lines, u, v, tol) {
  for (const L of lines) for (let i = 0; i + 1 < L.length; i++) {
    const [ax, ay] = L[i], dx = L[i + 1][0] - ax, dy = L[i + 1][1] - ay, n = dx * dx + dy * dy, t = n ? Math.max(0, Math.min(1, ((u - ax) * dx + (v - ay) * dy) / n)) : 0;
    if (Math.hypot(u - ax - t * dx, v - ay - t * dy) < tol) return true;
  }
  return false;
}
/** Dreiecke entlang der Linien teilen. Gibt die neuen Dreiecke und die Daten der neuen Ecken zurück. */
function cutAlong(data, count, idx, lines) {
  const EPS = 2e-4, D = Array.from(data), n0 = count; let n = count, tri = []; for (let i = 0; i < idx.length; i += 3) tri.push([idx[i], idx[i + 1], idx[i + 2]]);
  const U = (i) => D[8 * i + 6], V = (i) => 1 - D[8 * i + 7];
  // neue Ecken gleich so runden, wie sie später in der Datei stehen
  const add = (list) => { const q = Array(8).fill(0); for (const [i, w] of list) for (let c = 0; c < 8; c++) q[c] += w * D[8 * i + c]; const l = Math.hypot(q[3], q[4], q[5]) || 1; for (const c of [3, 4, 5]) q[c] /= l; for (const c of q) D.push(half(toHalf(c))); return n++; };
  const area = (a, b, c) => (U(b) - U(a)) * (V(c) - V(a)) - (U(c) - U(a)) * (V(b) - V(a));
  for (const L of lines) {
    // Knickpunkte der Linie als Ecken einsetzen
    for (const [x, y] of L) {
      const next = [], made = new Map();
      for (const t of tri) {
        const [a, b, c] = t, A = area(a, b, c); if (Math.abs(A) < 1e-12) { next.push(t); continue; }
        const w = ((U(b) - x) * (V(c) - y) - (U(c) - x) * (V(b) - y)) / A, q = ((U(c) - x) * (V(a) - y) - (U(a) - x) * (V(c) - y)) / A, r = 1 - w - q;
        const far = (i, j) => Math.abs((U(j) - U(i)) * (V(i) - y) - (U(i) - x) * (V(j) - V(i))) / (Math.hypot(U(j) - U(i), V(j) - V(i)) || 1);
        if (w <= 0 || q <= 0 || r <= 0 || far(a, b) < EPS || far(b, c) < EPS || far(c, a) < EPS) { next.push(t); continue; }
        const m = add([[a, w], [b, q], [c, r]]); next.push([a, b, m], [b, c, m], [c, a, m]);
      }
      tri = next;
    }
    for (let s = 0; s + 1 < L.length; s++) {
      const [ax, ay] = L[s], [bx, by] = L[s + 1], len = Math.hypot(bx - ax, by - ay); if (!len) continue;
      const side = (i) => ((bx - ax) * (V(i) - ay) - (by - ay) * (U(i) - ax)) / len, mid = new Map();
      const cut = (i, j) => {
        const key = i < j ? i * 4194304 + j : j * 4194304 + i; if (mid.has(key)) return mid.get(key);
        let r = -1; const [p, q] = i < j ? [i, j] : [j, i], a = side(p), b = side(q);
        if (Math.abs(a) > EPS && Math.abs(b) > EPS && a * b < 0) { const t = a / (a - b), x = U(p) + t * (U(q) - U(p)), y = V(p) + t * (V(q) - V(p)), o = ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / len; if (o > -EPS && o < len + EPS) r = add([[p, 1 - t], [q, t]]); }
        mid.set(key, r); return r;
      };
      const next = [], x0 = Math.min(ax, bx) - EPS, x1 = Math.max(ax, bx) + EPS, y0 = Math.min(ay, by) - EPS, y1 = Math.max(ay, by) + EPS;
      for (const t of tri) {
        const u = t.map(U), v = t.map(V); if (Math.max(...u) < x0 || Math.min(...u) > x1 || Math.max(...v) < y0 || Math.min(...v) > y1) { next.push(t); continue; }
        const m = [cut(t[0], t[1]), cut(t[1], t[2]), cut(t[2], t[0])], k = m.filter((x) => x >= 0).length;
        if (!k) { next.push(t); continue; }
        if (k === 1) { const i = m.findIndex((x) => x >= 0), [a, b, c] = [t[i], t[(i + 1) % 3], t[(i + 2) % 3]]; next.push([a, m[i], c], [m[i], b, c]); continue; }
        const i = m.findIndex((x) => x < 0), a = t[i], b = t[(i + 1) % 3], c = t[(i + 2) % 3], p = m[(i + 1) % 3], q = m[(i + 2) % 3];       // Kante a-b bleibt ganz
        next.push([p, c, q], [a, b, p], [a, p, q]);
      }
      tri = next;
    }
  }
  return { tri, extra: new Float32Array(D.slice(8 * n0)), data: new Float32Array(D), count: n };
}
/** zusammenhängende Stücke; uv: Texturnähte trennen, lines: Schnittlinien trennen */
function pieces(data, count, tri, uv, lines) {
  const id = new Map(), w = new Int32Array(count).fill(-1), D = data;
  const pt = (i) => { if (w[i] < 0) { const k = D[8 * i] + ',' + D[8 * i + 1] + ',' + D[8 * i + 2] + (uv ? ',' + D[8 * i + 6] + ',' + D[8 * i + 7] : ''); if (!id.has(k)) id.set(k, id.size); w[i] = id.get(k); } return w[i]; };
  const par = tri.map((_, i) => i), find = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
  if (!lines) { const at = new Map(); tri.forEach((t, i) => t.forEach((v) => { const p = pt(v); if (at.has(p)) par[find(i)] = find(at.get(p)); else at.set(p, i); })); } else {
    const edge = new Map(), U = (i) => D[8 * i + 6], V = (i) => 1 - D[8 * i + 7], on = new Map(), hit = (i) => { if (!on.has(i)) on.set(i, onLine(lines, U(i), V(i), 5e-4)); return on.get(i); };
    tri.forEach((t, i) => { for (let e = 0; e < 3; e++) { const a = t[e], b = t[(e + 1) % 3], p = pt(a), q = pt(b), k = p < q ? p * 4194304 + q : q * 4194304 + p; if (hit(a) && hit(b) && onLine(lines, (U(a) + U(b)) / 2, (V(a) + V(b)) / 2, 5e-4)) continue; if (edge.has(k)) par[find(i)] = find(edge.get(k)); else edge.set(k, i); } });
  }
  const out = new Map(); tri.forEach((t, i) => { const r = find(i); (out.get(r) || out.set(r, []).get(r)).push(t); });
  return [...out.values()].sort((a, b) => b.length - a.length);
}
/** Blech einer Karosserie: Stücke mit Namen aus panels.js; alles ohne eigenen Punkt gehört zum Nachbarn */
function sheets(data, count, idx, panel, islands) {
  const lines = panel.lines.map((l) => l.map(([x, y]) => [x / 1e4, y / 1e4])), cut = cutAlong(data, count, idx, lines), D = cut.data, all = [], warn = [];
  const U = (i) => D[8 * i + 6], V = (i) => 1 - D[8 * i + 7], pos = (i) => D[8 * i] + ',' + D[8 * i + 1] + ',' + D[8 * i + 2];
  const seeds = panel.seeds.map(([n, x, y]) => ({ n, x: x / 1e4, y: y / 1e4, hit: 0 }));
  const inside = (t, x, y) => { const [a, b, c] = t, s = (p, q) => (U(q) - U(p)) * (y - V(p)) - (x - U(p)) * (V(q) - V(p)), k = [s(a, b), s(b, c), s(c, a)]; return Math.abs(k[0] + k[1] + k[2]) > 1e-9 && (k.every((z) => z >= 0) || k.every((z) => z <= 0)); };
  for (const whole of pieces(D, cut.count, cut.tri, false, null)) {
    const sub = pieces(D, cut.count, whole, true, lines).map((t) => ({ t, name: null }));
    for (const p of sub) for (const s of seeds) if (p.t.some((t) => inside(t, s.x, s.y))) { s.hit++; if (p.name && p.name !== s.n) warn.push(p.name + ' = ' + s.n); p.name ||= s.n; }
    // ganze Texturbereiche (Scheinwerfer, die am Blech hängen)
    for (const p of sub) if (!p.name && panel.boxes?.length) { let u = 0, v = 0; for (const t of p.t) for (const i of t) { u += U(i); v += V(i); } u *= 1e4 / (3 * p.t.length); v *= 1e4 / (3 * p.t.length); const b = panel.boxes.find(([, x0, y0, x1, y1]) => u > x0 && u < x1 && v > y0 && v < y1); if (b) p.name = b[0]; }
    // große Stücke ohne Fugen: an den Texturnähten in Flächen teilen
    if (islands && whole.length > islands) for (const p of sub) if (p.t.length >= 40) p.name = '#' + all.length + '.' + sub.indexOf(p);
    if (!sub.some((p) => p.name)) { all.push({ name: null, t: whole }); continue; }
    const side = (p) => { let z = 0; for (const t of p.t) for (const i of t) z += D[8 * i + 2]; return z > 0 ? 1 : -1; };
    for (const p of sub) if (p.name) { p.side = p.name.endsWith('*') ? side(p) : 0; p.name = p.name.replace('*', ''); }
    // namenlose Reste: zum Stück mit den meisten gemeinsamen Kanten
    const key = (a, b) => { const p = pos(a), q = pos(b); return p < q ? p + '|' + q : q + '|' + p; }, owner = new Map(); sub.forEach((p, i) => p.t.forEach((t) => { for (let e = 0; e < 3; e++) { const k = key(t[e], t[(e + 1) % 3]); (owner.get(k) || owner.set(k, new Set()).get(k)).add(i); } }));
    for (let again = true; again;) {
      again = false;
      for (const [i, p] of sub.entries()) if (!p.name) {
        const c = new Map(); for (const t of p.t) for (let e = 0; e < 3; e++) { const a = t[e], b = t[(e + 1) % 3], l = Math.hypot(D[8 * a] - D[8 * b], D[8 * a + 1] - D[8 * b + 1], D[8 * a + 2] - D[8 * b + 2]) + 1e-6; for (const j of owner.get(key(a, b))) if (j !== i && sub[j].name) c.set(j, (c.get(j) || 0) + l); }
        if (c.size) { const j = [...c].sort((x, y) => y[1] - x[1])[0][0]; p.name = sub[j].name; p.side = sub[j].side; p.via = j; again = true; }
      }
    }
    const by = new Map(); for (const p of sub) { const k = (p.name || '?') + (p.side || 0); if (!by.has(k)) { const q = { name: islands ? null : p.name, side: p.side || 0, t: [], cut: cut.extra.length > 0 }; by.set(k, q); all.push(q); } by.get(k).t.push(...p.t); }
  }
  return { list: all, extra: cut.extra, data: D, count: cut.count, warn, missed: seeds.filter((s) => !s.hit).map((s) => s.n) };
}

const GROUPS = ['Karosserie', 'Spiegel und Griffe', 'Scheinwerfer', 'Rückleuchten', 'Grill und Front', 'Leisten und Reling', 'Scheiben und Rahmen', 'Heck und Schriftzüge', 'Räder', 'Unterkante und Radläufe', 'Innenraum', 'Sonstiges'];
/** Name und Gruppe aus Material und Lage: l 0 vorn … 100 hinten, h 0 unten … 100 oben, w 50 Mitte … 100 außen */
function describe(p, two) {
  const { mat, n } = p, [l0, h0] = p.lo, [l1, h1] = p.hi, l = (l0 + l1) / 2, h = (h0 + h1) / 2, one = p.side !== 0, w0 = p.w0, w1 = p.w1, is = (re) => re.test(mat), end = l < 50 ? 'vorn' : 'hinten', H = h1 - h0;
  const G = (g, name, num) => ({ group: GROUPS[g], name, num });
  if (is(/Interior/)) return one && n > 1500 && l < 65 ? G(10, 'Vordersitz') : !one && n > 200 && h0 > 80 && l < 50 ? G(10, 'Innenspiegel') : !one && n > 200 && l > 45 && l < 60 && h1 < 60 && l1 - l0 < 10 ? G(10, 'Mittelkonsole') : G(10, 'Innenraum', 1);
  if (is(/_rim|Rubber/)) return l1 - l0 < 3 ? G(8, 'Radschraube ' + end, 1) : l1 - l0 < 9.5 ? G(8, 'Bremsscheibe ' + end) : is(/Rubber/) ? G(8, 'Reifen ' + end) : n > 500 ? G(8, 'Felge ' + end) : G(8, 'Felgenbett ' + end);
  if (is(/GlassShader|Halbtransp/)) {
    if (is(/Halbtransp/)) return G(6, 'Streifen oben an der Frontscheibe');
    if (one && l1 < 20) return G(2, 'Scheinwerferglas'); if (one && l0 > 85) return G(3, 'Rückleuchtenglas');
    if (!one) return G(6, l < 50 ? 'Frontscheibe' : 'Heckscheibe');
    return G(6, l < 38 ? 'Dreieckscheibe vorn' : l < 52 ? (two ? 'Scheibe Tür' : 'Scheibe Tür vorn') : l < 68 && !two ? 'Scheibe Tür hinten' : 'Seitenscheibe hinten');
  }
  if (is(/RearLight/)) return !one && h0 > 85 ? G(3, 'Dritte Bremsleuchte') : h1 < 45 ? G(3, 'Leuchte im Stoßfänger hinten') : n > 75 ? G(3, 'Rückleuchte') : G(3, 'Rückleuchte: Streifen', 1);
  if (one && l0 >= 36 && l1 <= 42 && h0 >= 63 && h1 < 80 && w0 >= 86 && n < 40) return G(1, 'Spiegelglas');
  if (one && w1 >= 97 && l0 > 30 && l1 < 45 && h0 > 55) return is(/Lack|Paint/) ? G(1, 'Spiegelkappe') : G(1, 'Spiegelgehäuse');
  if (one && w0 >= 90 && w1 <= 97 && l0 > 45 && l1 < 80 && h0 > 52 && h1 < 67 && n > 60) return G(1, two ? 'Türgriff' : l < 63 ? 'Türgriff vorn' : 'Türgriff hinten');
  if (l0 >= 93 && l1 <= 98 && h0 >= 68 && h1 < 80 && w1 < 80) return G(7, n > 100 ? 'Heckwischer' : 'Heckwischer: Kappe');
  if (h0 >= 94 && l0 > 65) return G(0, 'Dachantenne'); if (h0 > 90 && one && l0 > 44) return G(5, 'Dachreling');
  if (l0 >= 95 && h0 > 55 && !one && p.a >= 44 && p.b <= 56) return G(7, 'Audi-Ringe hinten');
  if (l0 >= 95 && one && h0 > 45 && h1 < 60 && w1 < 82) return G(7, 'Schriftzug hinten', 1);
  if (l1 <= 4 && !one && p.a >= 41 && p.b <= 59 && h1 - h0 > 4) return n > 200 ? G(4, 'Audi-Ringe vorn') : G(4, 'Träger der Ringe', 1);
  if (one && l1 <= 18 && h0 >= 41 && h1 <= 63 && w0 >= 69) return G(2, 'Scheinwerfer: Teil', 1);
  if (one && l1 <= 10 && h1 <= 39 && w0 >= 69) return n > 60 ? G(4, 'Lufteinlass vorn', 1) : G(4, 'Lufteinlass vorn: Strebe', 1);
  if (l1 <= 5) return h0 < 20 && h1 <= 26 ? G(4, 'Frontlippe', 1) : H > 14 && n > 250 ? G(4, 'Grillrahmen') : H > 14 && w1 > 65 ? G(4, 'Grill: Rückwand', 1) : H <= 4 ? G(4, 'Grill: Querstrebe', 1) : p.b - p.a < 5 ? G(4, 'Grill: Längsstrebe', 1) : G(4, 'Grill: Teil', 1);
  if (l1 <= 13 && h1 <= 30) return G(4, 'Frontschürze', 1); if (l1 <= 14) return G(4, 'Front: Einfassung', 1);
  if (h0 >= 60 && h1 >= 85 && l0 < 50 && l1 < 50 && !one) return G(6, 'Rahmen Frontscheibe'); if (h0 >= 64 && l0 > 70 && !one && H > 10) return G(6, 'Rahmen Heckscheibe');
  if (h0 >= 60 && H > 10) return is(/Reiling|Alu|Chrom/) ? G(5, 'Fensterleisten') : !one && l1 - l0 > 50 ? G(6, 'Scheibenrahmen und Säulen') : is(/Verdeck/) ? G(0, 'Stoffverdeck') : l1 - l0 < 7 ? G(6, l < 60 ? 'B-Säule' : 'C-Säule') : G(6, 'Fensterrahmen und Säulen');
  if (l0 > 80 && h0 > 80) return G(0, 'Unterseite Dachspoiler'); if (one && l0 > 25 && l1 < 75 && h1 < 30) return G(5, 'Schwellerleiste');
  if (l0 > 88 && h1 < 48) return is(/Alu/) ? G(7, 'Diffusor') : G(5, 'Leiste am Heck', 1); if (l0 > 88 && !one && h1 - h0 < 9) return G(7, 'Griffleiste Heckklappe', 1);
  if (is(/Kunst|Plastic/) && h1 < 60) return G(9, 'Unterkante ' + (l1 < 34 ? 'vorn' : l0 > 66 ? 'hinten' : l1 - l0 > 60 ? 'ringsum' : 'Seite'), 1);
  return G(11, is(/Lack|Paint/) ? 'Lackteil' : is(/Kunst|Plastic/) ? 'Kunststoffteil' : 'Teil', 1);
}
const ascii = (s) => s.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue').replace(/ß/g, 'ss').replace(/[^A-Za-z0-9]+/g, '_');
/**
 * Alle Einzelteile eines Modells. Ergänzt model.items [{key, mat, mesh, name, group, side, twin, tris, cut}] und
 * ersetzt die Zeichenteile der Auto-Meshes. Die Datei selbst ändert sich dadurch nicht.
 */
function split(model, fam) {
  const items = [], out = new Map(), panel = PANELS[fam] || { lines: [], seeds: [] }, lo = [1e9, 1e9, 1e9], hi = lo.map((x) => -x), seen = new Set();
  for (const node of model.car) {
    if (seen.has(node.mesh)) continue; seen.add(node.mesh);
    const m = model.mesh(node.mesh), clusters = []; let extra = [], total = m.count, D = m.data;
    for (const p of m.parts) {
      const paint = /\/(CarLack_Shader|B9_CarPaintMaterial)(~\d+)?$/.test(p.mat || ''), plain = { lines: /Kunst|Plastic/.test(p.mat || '') ? panel.trim || [] : [], seeds: [] };
      const r = sheets(m.data, m.count, p.idx, paint ? panel : plain, paint ? 0 : /Interior/.test(p.mat) ? 5000 : /Kunst|Plastic/.test(p.mat) ? 450 : 0), shift = total - m.count;
      if (r.extra.length) { extra.push(r.extra); total += r.extra.length / 8; }
      const move = (i) => (i >= m.count ? i + shift : i), list = r.list.map((q) => ({ mat: p.mat, mesh: node.mesh, fix: q.name, side: q.side, cut: !!q.cut, tris: Uint32Array.from(q.t.flat(), move) }));
      clusters.push({ mat: p.mat, idx: p.idx, list, cut: r.extra.length > 0 }); items.push(...list);
    }
    if (extra.length) { const all = new Float32Array(total * 8); all.set(m.data); let at = m.count * 8; for (const e of extra) { all.set(e, at); at += e.length; } D = all; }
    for (const c of clusters) for (const q of c.list) {
      const a = [1e9, 1e9, 1e9], b = a.map((x) => -x); for (const i of q.tris) { const v = point(node.m, [D[8 * i], D[8 * i + 1], D[8 * i + 2]]); for (let k = 0; k < 3; k++) { if (v[k] < a[k]) a[k] = v[k]; if (v[k] > b[k]) b[k] = v[k]; } }
      q.min = a; q.max = b; for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], a[k]); hi[k] = Math.max(hi[k], b[k]); }
    }
    out.set(node.mesh, { data: D, count: total, base: m.count, clusters });
  }
  // Lage in Prozent; +z ist die linke Fahrzeugseite
  const pc = (v, k) => (100 * (v - lo[k])) / (hi[k] - lo[k]);
  for (const q of items) {
    const a = pc(q.min[2], 2), b = pc(q.max[2], 2); q.lo = [pc(q.min[0], 0), pc(q.min[1], 1)]; q.hi = [pc(q.max[0], 0), pc(q.max[1], 1)]; q.a = a; q.b = b; q.n = q.tris.length / 3;
    if (q.fix == null) q.side = a >= 49 ? 1 : b <= 51 ? -1 : 0; const [x, y] = q.side < 0 ? [100 - b, 100 - a] : [a, b]; q.w0 = x; q.w1 = y;
  }
  const two = items.some((q) => q.fix === 'Tür'), dup = new Map();
  for (const q of items) { const d = q.fix ? { group: /^Schein/.test(q.fix) ? 'Scheinwerfer' : /^Rück/.test(q.fix) ? 'Rückleuchten' : 'Karosserie', name: q.fix } : describe(q, two); q.group = d.group; q.plain = d.name; const k = d.name + '|' + q.side; (dup.get(k) || dup.set(k, []).get(k)).push(q); }
  for (const list of dup.values()) {
    // gleiche Reihenfolge links und rechts, damit Zwillinge dieselbe Nummer tragen
    if (/Querstrebe/.test(list[0].plain)) list.sort((x, y) => y.lo[1] - x.lo[1] || y.n - x.n); else list.sort((x, y) => (x.fix ? 0 : Math.round(y.n / 4) - Math.round(x.n / 4)) || Math.round(x.lo[0]) - Math.round(y.lo[0]) || y.lo[1] - x.lo[1] || y.w0 - x.w0);
    list.forEach((q, i) => { q.name = q.plain + (list.length > 1 ? ' ' + (i + 1) : ''); });
  }
  const names = new Map(); for (const q of items) { q.label = q.name + (q.side > 0 ? ' links' : q.side < 0 ? ' rechts' : ''); q.key = q.mat + '#' + ascii(q.label); names.set(q.name + '|' + q.side, q); }
  for (const q of items) { const t = q.side && names.get(q.name + '|' + -q.side); q.twin = t && t.mat === q.mat ? t : null; }
  items.sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || a.name.localeCompare(b.name, 'de', { numeric: true }) || b.side - a.side);
  model.items = items; model.index = new Map(items.map((q, i) => [q.key, i])); model.byKey = new Map(items.map((q) => [q.key, q])); model.cuts = out;
  for (const [path, c] of out) model.meshes.set(path, { data: c.data, count: c.count, parts: c.clusters.flatMap((x) => x.list.map((q) => ({ mat: x.mat, key: q.key, idx: q.tris }))) });
  reflection(model, panel);
  return model;
}

/** Das gespiegelte Auto im Boden ist ein eigenes, gröberes Modell. Jedes Stück davon bekommt das Autoteil, das an derselben Stelle sitzt. */
function reflection(model, panel) {
  model.mirrorBy = new Map(); let no = 0; if (!model.items.length) return;
  const k = model.k, top = (inst) => (inst ? matrix(k.srt(inst)) : matrix({})), box = (list) => { const a = [1e9, 1e9, 1e9], b = a.map((x) => -x); for (const [, c] of list) for (let e = 0; e < 3; e++) { a[e] = Math.min(a[e], c[e]); b[e] = Math.max(b[e], c[e]); } return [a, b]; };
  const mids = (D, tris, m) => { const o = []; for (let i = 0; i < tris.length; i += 3) o.push(point(m, [0, 1, 2].map((e) => (D[8 * tris[i] + e] + D[8 * tris[i + 1] + e] + D[8 * tris[i + 2] + e]) / 3))); return o; };
  // Mittelpunkte aller sichtbaren Autodreiecke, nach Lage in Fächer sortiert
  const car = []; for (const n of model.car) { const m = mul(top(model.carInst), n.m), c = model.cuts.get(n.mesh); for (const x of c.clusters) for (const q of x.list) if (q.group !== 'Innenraum' && !/GlassShader/.test(q.mat)) for (const v of mids(c.data, q.tris, m)) car.push([q, v]); }
  const [ca, cb] = box(car), N = 24, cell = new Map(), slot = (v, e) => Math.max(0, Math.min(N - 1, Math.floor(v * N))), norm = (v, a, b) => v.map((x, e) => (x - a[e]) / (b[e] - a[e] || 1));
  for (const [q, v] of car) { const w = norm(v, ca, cb), id = slot(w[0]) * N * N + slot(w[1]) * N + slot(w[2]); (cell.get(id) || cell.set(id, []).get(id)).push([q, w]); }
  const near = (w) => { let best = null, d = 1e9; const c = w.map(slot); for (let r = 0; r < 4 && (!best || r < 2); r++) for (let x = c[0] - r; x <= c[0] + r; x++) for (let y = c[1] - r; y <= c[1] + r; y++) for (let z = c[2] - r; z <= c[2] + r; z++) { if (Math.max(Math.abs(x - c[0]), Math.abs(y - c[1]), Math.abs(z - c[2])) !== r) continue; for (const [q, v] of cell.get(x * N * N + y * N + z) || []) { const e = (v[0] - w[0]) ** 2 * 5 + (v[1] - w[1]) ** 2 + (v[2] - w[2]) ** 2 * 1.5; if (e < d) { d = e; best = q; } } } return best; };
  for (const n of model.mirror) {
    if (model.cuts.has(n.mesh)) continue;
    const m = model.mesh(n.mesh), M = mul(top(model.mirrorInst), n.m), clusters = [], extra = []; let total = m.count, done = 0; const [ma, mb] = box(m.parts.flatMap((p) => mids(m.data, p.idx, M)).map((v) => [0, v]));
    for (const p of m.parts) {
      const lines = panel.lines.map((l) => l.map(([x, y]) => [x / 1e4, y / 1e4])), r = cutAlong(m.data, m.count, p.idx, lines), shift = total - m.count, move = (i) => (i >= m.count ? i + shift : i), by = new Map(); if (r.extra.length) { extra.push(r.extra); total += r.extra.length / 8; }
      for (const t of pieces(r.data, r.count, r.tri, true, lines)) {
        // jedes Dreieck sucht sein Autoteil; ist sich ein Stück fast einig, gehört es ganz dazu
        const got = mids(r.data, t.flat(), M).map((v) => { const w = norm(v, ma, mb); w[1] = 1 - w[1]; return near(w); }), vote = new Map(); for (const q of got) vote.set(q, (vote.get(q) || 0) + 1);
        const [top, n1] = [...vote].sort((a, b) => b[1] - a[1])[0]; t.forEach((x, i) => { const q = n1 >= 0.7 * t.length || t.length < 12 ? top : got[i]; (by.get(q) || by.set(q, []).get(q)).push(x); });
      }
      clusters.push({ mat: p.mat, idx: p.idx, mirror: true, list: [...by].map(([src, t]) => ({ mat: p.mat, mesh: n.mesh, src, cut: r.extra.length > 0, tris: Uint32Array.from(t.flat(), move), n: t.length })) });
    }
    let D = m.data; if (extra.length) { D = new Float32Array(total * 8); D.set(m.data); done = m.count * 8; for (const e of extra) { D.set(e, done); done += e.length; } }
    for (const c of clusters) for (const q of c.list) { q.key = 'Boden#' + ++no; model.mirrorBy.set(q.key, q); }
    model.cuts.set(n.mesh, { data: D, count: total, base: m.count, clusters });
    model.meshes.set(n.mesh, { data: D, count: total, parts: clusters.flatMap((c) => c.list.map((q) => ({ mat: c.mat, key: q.key, idx: q.tris }))) });
  }
}
/** Farbe eines Stücks im Spiegelbild: folgt dem Autoteil, im selben Verhältnis wie bei Audis Original. null = unverändert */
function mirrorValue(model, values, q, name) {
  const s = q.src; if (!s || !/^(Ambient|Diffuse|SpecularColor|CubemapColor)$/.test(name)) return null;
  const v = values.get(s.key + '|' + name) || values.get(s.mat + '|' + name); if (!v) return null;
  const top = (m) => Math.max(...(model.k.floats(m, name) || [0]).slice(0, 3)), a = top(q.mat), b = top(s.mat), own = model.k.floats(q.mat, name); if (!own) return null;
  return [...v.slice(0, 3).map((x) => x * (s.mat === q.mat || !b ? 1 : a / b)), ...own.slice(3)];
}

/**
 * Änderungen an Einzelteilen in eine echte Datei umsetzen. values: "Material|Wert" gilt fürs ganze Material,
 * "Material#Teil|Wert" nur für ein Teil. Teile mit gleichem Aussehen teilen sich ein neues Material (Name~1, ~2 …).
 * Rückgabe: {k (neue Kzb), values (nur noch Material|Wert), added}
 */
function applyParts(model, values) {
  const k = model.k, out = new Map(), own = new Map(), clones = [], meshes = new Map();
  for (const [key, v] of values) { const [path, name] = key.split('|'); if (path.includes('#')) { if (model.byKey.has(path)) (own.get(path) || own.set(path, new Map()).get(path)).set(name, v); } else if (k.has(path)) out.set(key, v); }
  for (const q of model.mirrorBy.values()) for (const name of ['Ambient', 'Diffuse', 'SpecularColor', 'CubemapColor']) { const v = mirrorValue(model, values, q, name); if (v) (own.get(q.key) || own.set(q.key, new Map()).get(q.key)).set(name, v); }
  const mats = new Map(); for (const q of [...model.items, ...model.mirrorBy.values()]) (mats.get(q.mat) || mats.set(q.mat, []).get(q.mat)).push(q);
  const target = new Map(), names = new Set(k.files.map((f) => f.path));
  for (const [mat, list] of mats) {
    if (!list.some((q) => own.has(q.key))) continue;
    const base = (n) => values.get(mat + '|' + n) || k.floats(mat, n), looks = new Map();
    for (const q of list) { const o = [...(own.get(q.key) || [])].filter(([n, v]) => { const b = base(n); return b && v.some((x, i) => Math.fround(x) !== Math.fround(b[i])); }).sort((a, b) => (a[0] < b[0] ? -1 : 1)), id = JSON.stringify(o.map(([n, v]) => [n, v.map(Math.fround)])); if (!looks.has(id)) looks.set(id, { set: o, list: [], n: 0 }); const e = looks.get(id); e.list.push(q); e.n += q.n; }
    // unveränderte Teile behalten das alte Material; sind alle geändert, bekommt es die größte Gruppe
    const keep = looks.get('[]') || [...looks.values()].sort((a, b) => b.n - a.n)[0]; let no = 1;
    for (const e of looks.values()) {
      let to = mat; if (e !== keep) { const stem = mat.replace(/~\d+$/, ''); while (names.has(stem + '~' + no)) no++; to = stem + '~' + no; names.add(to); clones.push({ path: to, from: mat }); for (const n of k.props(mat).keys()) if (values.has(mat + '|' + n)) out.set(to + '|' + n, values.get(mat + '|' + n)); }
      for (const [n, v] of e.set) out.set(to + '|' + n, v); for (const q of e.list) target.set(q, to);
    }
  }
  if (!clones.length) return { k, values: out, added: 0 };
  for (const [path, c] of model.cuts) {
    if (!c.clusters.some((x) => x.list.some((q) => target.has(q) && target.get(q) !== q.mat))) continue;
    const parts = []; let cut = false;
    for (const x of c.clusters) {
      const to = (q) => target.get(q) || q.mat, sets = new Set(x.list.map(to)); if (sets.size === 1 && sets.has(x.mat)) { parts.push({ mat: x.mat, idx: x.idx }); continue; }
      // Schnitte nur übernehmen, wenn sie wirklich zwei verschiedene Farben trennen
      const need = new Set(x.list.filter((q) => q.cut).map(to)).size > 1;
      if (need) { cut = true; for (const m of sets) parts.push({ mat: m, idx: Uint32Array.from(x.list.filter((q) => to(q) === m).flatMap((q) => [...q.tris])) }); continue; }
      const id = (a, b, d) => a * 2 ** 32 + b * 2 ** 16 + d, at = new Map(); let whole = null;
      for (const q of x.list) { if (q.cut) { whole = to(q); continue; } for (let i = 0; i < q.tris.length; i += 3) at.set(id(q.tris[i], q.tris[i + 1], q.tris[i + 2]), to(q)); }
      const by = new Map(); for (let i = 0; i < x.idx.length; i += 3) { const m = at.get(id(x.idx[i], x.idx[i + 1], x.idx[i + 2])) || whole || x.mat; (by.get(m) || by.set(m, []).get(m)).push(x.idx[i], x.idx[i + 1], x.idx[i + 2]); }
      for (const [m, idx] of by) parts.push({ mat: m, idx });
    }
    meshes.set(path, { parts, extra: cut ? c.data.subarray(8 * c.base) : [] });
  }
  return { k: k.restructure(clones, meshes), values: out, added: clones.length };
}
/** Welche Teilefarben stecken in einer schon bearbeiteten Datei? Zuordnung über die Dreiecke. */
function readParts(model, other) {
  const out = new Map(), miss = [];
  for (const [path, c] of model.cuts) {
    if (!other.has(path) || c.clusters[0]?.mirror) continue; /* das Spiegelbild folgt von selbst */ const m = other.mesh(path); if (!m.parts.some((p) => /~\d+$/.test(p.mat))) continue;
    const id = (a, b, d) => a * 2 ** 32 + b * 2 ** 16 + d, at = new Map(); for (const p of m.parts) for (let i = 0; i < p.idx.length; i += 3) at.set(id(p.idx[i], p.idx[i + 1], p.idx[i + 2]), p.mat);
    // Ecken ab c.base heißen in der Datei nur dann gleich, wenn sie von derselben Schnittliste stammen
    for (const x of c.clusters) for (const q of x.list) {
      const votes = new Map(); let n = 0; for (let i = 0; i < q.tris.length; i += 3) { const v = at.get(id(q.tris[i], q.tris[i + 1], q.tris[i + 2])); if (v) { votes.set(v, (votes.get(v) || 0) + 1); n++; } }
      if (!n) { miss.push(q); continue; } const mat = [...votes].sort((a, b) => b[1] - a[1])[0][0];
      if (mat === q.mat) continue; for (const name of model.k.props(q.mat).keys()) { const a = other.floats(q.mat, name), b = other.floats(mat, name); if (a && b && a.some((v, i) => v !== b[i])) out.set(q.key + '|' + name, b); }
    }
  }
  return { values: out, miss };
}
