// Zeichnet die Fahrzeugmenüs so, wie die HMI es tut: 3D-Modell, Licht, Kamera, Texturen, Overlays und
// ihre Plätze kommen alle aus der geladenen kzb. Die Shader sind den Quelltexten in der kzb nachgebaut.
const rad = Math.PI / 180;
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[4 * c + r] += a[4 * k + r] * b[4 * c + k]; return o; };
/** Lage (Verschiebung · Rz · Ry · Rx · Skalierung) als 4x4, spaltenweise */
function matrix({ s = [1, 1, 1], r = [0, 0, 0], t = [0, 0, 0] }) {
  const [x, y, z] = r.map((a) => a * rad), [cx, cy, cz] = [x, y, z].map(Math.cos), [sx, sy, sz] = [x, y, z].map(Math.sin);
  return new Float32Array([cz * cy * s[0], sz * cy * s[0], -sy * s[0], 0,
    (cz * sy * sx - sz * cx) * s[1], (sz * sy * sx + cz * cx) * s[1], cy * sx * s[1], 0,
    (cz * sy * cx + sz * sx) * s[2], (sz * sy * cx - cz * sx) * s[2], cy * cx * s[2], 0, t[0], t[1], t[2], 1]);
}
const point = (m, p) => [0, 1, 2].map((i) => m[i] * p[0] + m[4 + i] * p[1] + m[8 + i] * p[2] + m[12 + i]);
function rigidInverse(m) {
  const o = new Float32Array(16); o[15] = 1;
  for (let r = 0; r < 3; r++) { for (let c = 0; c < 3; c++) o[4 * c + r] = m[4 * r + c]; o[12 + r] = -(m[4 * r] * m[12] + m[4 * r + 1] * m[13] + m[4 * r + 2] * m[14]); }
  return o;
}
function frustum(l, r, b, t, n, f) { return new Float32Array([2 * n / (r - l), 0, 0, 0, 0, 2 * n / (t - b), 0, 0, (r + l) / (r - l), (t + b) / (t - b), -(f + n) / (f - n), -1, 0, 0, -2 * f * n / (f - n), 0]); }

const LABELS = {
  '0_Default_Position': 'Startseite', Aussenbeleuchtung: 'Außenbeleuchtung', Ambientebeleuchtung: 'Ambientebeleuchtung', AmbientlightWizard: 'Ambientebeleuchtung: Farben', Sitze: 'Sitze',
  Einparkhilfe: 'Einparkhilfe', ACC: 'ACC', Abstandwarner: 'Abstandswarnung', Stauassistenz: 'Stauassistent', Lane_Assist: 'Lane Assist', Audi_Sideassist: 'Side Assist', Audi_Pre_Sense: 'pre sense',
  Nachtsichtassistenz: 'Nachtsicht', Verkehrszeichen: 'Verkehrszeichen', Tempowarnung: 'Tempowarnung', PEA: 'Effizienzassistent', Pausenempfehlung: 'Pausenempfehlung', HUD: 'Head-up-Display',
  Belegung_Lenkradtaste: 'Lenkradtaste', Feedback_Fahrpedal: 'Feedback Fahrpedal', Fahrschulmodus: 'Fahrschulmodus', Umluftautomatik: 'Umluftautomatik', Zuheizer: 'Zuheizer', Fussraumtemperatur: 'Fußraumtemperatur',
  Zentralverriegelung: 'Zentralverriegelung', Garagentoroeffner: 'Garagentoröffner', Garagentor_Anlernen_Scheinwerfer_Links: 'Garagentor: Scheinwerfer links', Garagentor_Anlernen_Audiringe: 'Garagentor: Audi-Ringe',
  Garagentor_Anlernen_Scheinwerfer_Rechts: 'Garagentor: Scheinwerfer rechts', Garagentor_Anlernen_Innenspiegel: 'Garagentor: Innenspiegel', Regensensor: 'Regensensor', Wischerwechsel: 'Wischerwechsel',
  Luftfeder_Radwechsel: 'Radwechsel', Luftfeder_Anhaenger: 'Anhänger', Reifendruckkontrolle: 'Reifendruckkontrolle', Oelstand: 'Ölstand', AdBlue: 'AdBlue', Serviceintervalle: 'Serviceintervalle',
  Fahrzeuginfo: 'Fahrzeuginfo', Anhaengermodus: 'Anhängermodus', Sitzheizung: 'Sitzheizung', Sitzlueftung: 'Sitzlüftung', Datum_Uhrzeit: 'Datum & Uhrzeit', Verbrauchstatistik: 'Verbrauchsstatistik',
};
const norm = (s) => s.toLowerCase().replace(/anlehrnen/g, 'anlernen').replace(/[^a-z0-9]/g, '');

/** Was eine kzb zeigt: Menüs mit Kamerafahrt, Overlays und 3D-Knoten. Alles über Namen und Verweise gefunden. */
class Model {
  constructor(kzb) {
    const k = this.k = kzb, all = k.files.map((f) => f.path);
    const ends = (s) => all.find((p) => p.endsWith(s));
    const controls = ends('/carMenue_controls');
    if (!controls) throw new Error('Kein Fahrzeugmenü in dieser Datei. Gebraucht wird CARMENU_….kzb.');
    this.controls = controls; this.sceneCar = controls.slice(0, controls.lastIndexOf('/'));
    const horizon = ends('/horizon_pivot'), ds = ends('/driveSelect_Controls');
    this.sceneGrid = horizon && horizon.slice(0, horizon.lastIndexOf('/')); this.sceneDrive = ds && ds.slice(0, ds.lastIndexOf('/')); this.driveControls = ds;
    const num = (p, n, d) => (p && k.floats(p, n)?.[0]) ?? d;
    this.size = { w: num(controls, 'car_screenSizeX', 1024), h: num(controls, 'car_screenSizeY', 480) };
    this.frame = { x: num(controls, 'car_portalOffsetX', 375), y: num(controls, 'car_portalOffsetY', 0), w: num(controls, 'car_imageSizeX', 650), h: num(controls, 'car_imageSizeY', 480) };
    this.meshes = new Map();

    // Overlays und ihre Menüs
    // Ambientelicht: je nach Modell drei Zonen (rot Boden, grün Türen, blau Rand) oder vier (dazu Armaturenbrett, Rand im Alphakanal)
    const sh = all.find((p) => /\/Ambientlight_overlay\/Fragment Shader$/.test(p)); this.zones = sh && !/dash/.test(latin1(k.body(sh), 0, k.file(sh).size)) ? 3 : 4;
    const names = [...k.props(controls).keys()], menuNames = new Set(names.filter((n) => !/^(car_|carMenue_)|_left$|_right$|^Transform|^(Scale|Rotate|Translate)[XYZ]$/.test(n)));
    const layers = all.filter((p) => k.file(p).type === T_LAYER && /\/carMenue_complete_offscreen\/overlays\/[^/]+$/.test(p)).map((p, i) => {
      const [, sx, sy, turn, x, y] = k.floats(p, 'LayerRenderTransformation') || [0, 1, 1, 0, 0, 0], str = k.strings(p);
      const image = k.images(k.link(p, 'ImageLayerTexture'))[0], light = k.images(k.link(p, 'AmbientLightTexture'))[0];
      return { path: p, i, name: p.split('/').pop(), image, light, sx, sy, turn, x, y, rhd: /_RHD$/.test(p), menu: str.find((s) => menuNames.has(s)) };
    }).filter((l) => l.image);
    this.mask = layers.find((l) => /WeicheMaske/.test(l.name));
    for (const l of layers) if (!l.menu && /^(ServiceIntervalle|Laptop)/i.test(l.name)) l.menu = 'Serviceintervalle';
    this.layers = layers;
    const clips = all.filter((p) => p.startsWith('/Animation Clips/') && !/_Weight/.test(p)), start = clips.find((p) => /0_Default_Position$/.test(p));
    this.base = start ? k.clip(start) : {};
    const list = [...menuNames].map((id) => {
      const c = clips.find((p) => norm(p.slice(17)) === norm(id)) || clips.find((p) => norm(p.slice(17)).startsWith(norm(id)) && !/RHD$/.test(p));
      const ov = layers.filter((l) => l.menu === id && l !== this.mask);
      return c && { id, label: LABELS[id] || id.replace(/_/g, ' '), clip: c, overlays: ov, kind: 'menu' };
    }).filter((m) => m && (m.overlays.length || /0_Default/.test(m.id)));
    // Serviceintervalle hat zwei Zustände: Auto unten und auf der Hebebühne. Der Grill gehört zum zweiten.
    const si = list.find((m) => m.id === 'Serviceintervalle'), up = clips.find((p) => /ServiceintervalleAnim$/.test(p)), grill = si && si.overlays.filter((l) => /_Gr?ill$/i.test(l.name));
    if (grill?.length) { si.overlays = si.overlays.filter((l) => !grill.includes(l)); if (up) list.push({ ...si, key: 'Serviceintervalle_oben', label: 'Serviceintervalle: angehoben', clip2: up, overlays: [...si.overlays, ...grill] }); }
    const rank = Object.keys(LABELS); list.sort((a, b) => (rank.indexOf(a.id) + 1 || 99) - (rank.indexOf(b.id) + 1 || 99));
    this.menus = list;
    // Drive Select
    if (ds) {
      const dl = all.filter((p) => k.file(p).type === T_LAYER && /\/driveSelect_shift\/overlays(_x1)?\/[^/]+$/.test(p)).map((p) => {
        const [, sx, sy, turn, x, y] = k.floats(p, 'LayerRenderTransformation') || [0, 1, 1, 0, 0, 0];
        return { path: p, name: p.split('/').pop(), image: k.images(k.link(p, 'ImageLayerTexture'))[0], sx, sy, turn, x, y, menu: k.strings(p).find((s) => s.startsWith('driveSelect_mode_')), top: /_x1\//.test(p) };
      }).filter((l) => l.image && !/_rtl$/.test(l.name));
      const shadow = dl.find((l) => /shadow/i.test(l.name));
      for (const [m, label] of [['efficiency', 'Drive Select: Efficiency'], ['comfort', 'Drive Select: Comfort'], ['dynamic', 'Drive Select: Dynamic']].reverse()) {
        const o = dl.filter((l) => l.menu === 'driveSelect_mode_' + m || (l.top && norm(l.name).startsWith(m)));
        o.push(...dl.filter((l) => l.top && /Retusche/i.test(l.name)));
        if (o.length) this.menus.unshift({ id: 'ds_' + m, label, kind: 'drive', overlays: shadow ? [...o.filter((l) => !l.top), { ...shadow, shadow: true }, ...o.filter((l) => l.top)] : o });
      }
      const g = ends('/driveSelect_shift/overlays'), sh = ends('/driveSelect_shift'), ly = ends('/driveSelect_layer');
      const tx = (p) => (p && k.floats(p, 'LayerRenderTransformation')?.[4]) || 0, off = tx(sh) + tx(ly), init = k.floats(g, 'driveSelectInitialPosition') || [398, 194];
      const W = num(ds, 'car_screenSizeX', 1440), H = num(ds, 'car_screenSizeY', 540);
      this.ds = { w: W, cx: W / 2 + off, cy: H / 2 - 88, x: init[0] + off, y: init[1] };        // 88: fester Versatz im Layer der HMI
      const inst = all.filter((p) => p.startsWith(this.sceneDrive + '/') && k.file(p).type === 190 && !/RHD/.test(p))[0];
      this.ds.inst = inst; this.ds.turn = num(inst && inst.slice(0, inst.lastIndexOf('/')), 'gyroCarInitialRotation', 51);
    }
    const inst = (scene) => all.filter((p) => scene && p.startsWith(scene + '/') && k.file(p).type === 190 && !/RHD/.test(p))[0];
    this.car = this.nodes(inst(this.sceneCar)); this.mirror = inst(this.sceneGrid) ? this.nodes(inst(this.sceneGrid)) : [];
    this.carInst = inst(this.sceneCar); this.mirrorInst = inst(this.sceneGrid);
    this.cam = this.camera(this.sceneCar, /masterCam$/); this.dcam = this.sceneDrive && this.camera(this.sceneDrive, /camera$/i, /overlay/);
    this.materials = [...new Set(this.car.flatMap((n) => this.mesh(n.mesh).parts.map((p) => p.mat)))].filter((m) => m && k.has(m) && k.props(m).has('Diffuse'));
    this.eye = this.cam.t;
  }
  camera(scene, re, not = /^$/) {
    const k = this.k, p = k.files.map((f) => f.path).find((x) => x.startsWith(scene + '/') && k.file(x).type === 130 && re.test(x) && !not.test(x));
    return { ...k.srt(p), fov: k.floats(p, 'CameraFov')?.[0] ?? 48.46, near: k.floats(p, 'CameraZNear')?.[0] || 1, far: k.floats(p, 'CameraZFar')?.[0] || 600 };
  }
  /** alle Mesh-Knoten hinter einer Prefab-Instanz, mit ihrer Lage im Prefab */
  nodes(inst) {
    const k = this.k; if (!inst) return [];
    const root = k.ref[k.view(k.ref[k.view(inst).getUint32(0, true)]).getUint32(0, true)], lib = k.ref[k.view(inst).getUint32(0, true)];
    const top = k.has(root) && k.file(root).type !== 2080 ? root : lib, base = top.slice(0, top.lastIndexOf('/'));
    return k.files.filter((f) => f.type === 120 && (f.path === top || f.path.startsWith(top + '/'))).map((f) => {
      let m = matrix({}), p = base;                      // die Instanz bringt die Lage des Wurzelknotens selbst mit
      for (const part of f.path.slice(base.length + 1).split('/')) { p += '/' + part; if (k.has(p) && p !== top) m = mul(m, matrix(k.srt(p))); }
      return { path: f.path, m, mesh: this.meshOf(f.path), bound: k.strings(f.path).some((s) => /ReflectionAdjustment$/.test(s)), ds: k.floats(f.path, 'ReflectionAdjustment_DS') };
    }).filter((n) => n.mesh);
  }
  meshOf(node) { const b = this.k.view(node), p = this.k.ref[b.getUint32(b.byteLength - 4, true)]; return p && this.k.has(p) && this.k.file(p).type === 500 ? p : null; }
  planeOf(node) { const b = this.k.view(node), p = this.k.ref[b.getUint32(b.byteLength - 4, true)]; if (!p || !this.k.has(p) || this.k.file(p).type !== 510) return null; const v = this.k.view(p); return [v.getFloat32(4, true), v.getFloat32(8, true)]; }
  mesh(p) { if (!this.meshes.has(p)) this.meshes.set(p, this.k.mesh(p)); return this.meshes.get(p); }
  /** Zustand eines Menüs: Startwerte plus die Werte des Clips */
  pose(menu) {
    const own = this.k.clip(menu.clip), out = {};
    if (menu.clip2) for (const [n, v] of Object.entries(this.k.clip(menu.clip2))) own[n] = { ...own[n], ...v };
    for (const n of new Set([...Object.keys(this.base), ...Object.keys(own)])) out[n] = { tx: 0, ty: 0, tz: 0, rx: 0, ry: 0, rz: 0, ...this.base[n], ...own[n] };
    return out;
  }
  lights(scene) { const k = this.k; return k.files.filter((f) => f.type === 140 && f.path.startsWith(scene + '/')).slice(0, 2).map((f) => ({ name: f.path.split('/').pop(), pos: k.srt(f.path).t, col: k.floats(f.path, 'PointLightColor')?.slice(0, 3) || [1, 1, 1], att: k.floats(f.path, 'PointLightAttenuation')?.[0] ?? 1 })); }
}

const VS = `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aT;
uniform mat4 uM, uVP; uniform vec3 uEye, uRA, uLP[2], uLC[2], uAmb, uDif, uSpec; uniform float uLA[2], uExp;
out vec3 vN, vR, vA, vS; out vec2 vT;
void main() {
  vec4 w = uM * vec4(aP, 1.0); vec3 V = normalize(w.xyz - uEye), N = normalize(mat3(uM) * aN);
  vN = N; vR = w.xyz - uRA; vA = uAmb; vS = vec3(0.0); vT = vec2(aT.x, 1.0 - aT.y);
  for (int i = 0; i < 2; i++) {
    vec3 L = normalize(uLP[i] - w.xyz), H = normalize(L - V);
    vA += max(0.0, dot(L, N)) * uDif * uLA[i] * uLC[i];
    vS += uSpec * pow(max(0.0, dot(N, H)), uExp) * uLA[i] * uLC[i];
  }
  gl_Position = uVP * w;
}`;
const FS = `#version 300 es
precision highp float;
in vec3 vN, vR, vA, vS; in vec2 vT; uniform int uKind; uniform sampler2D uTex; uniform samplerCube uCube; uniform vec3 uCubeCol; uniform float uBlend; uniform vec4 uMark; out vec4 o;
void main() {
  if (uKind == 3) { o = uMark; return; }
  vec3 c = uKind == 0 ? vec3(0.0) : texture(uTex, vT).rgb;
  float a = 1.0;
  if (uKind != 2) {
    vec3 refl = texture(uCube, reflect(normalize(vR), normalize(vN))).rgb * uCubeCol;
    c = (uKind == 0 ? vec3(0.0) : vA * c) + vS + refl;
    if (uKind == 0) a = uBlend;
  }
  o = vec4(mix(min(c, 1.0), uMark.rgb, uMark.a), max(a, uMark.a));
}`;
const QVS = `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec2 aT; uniform mat4 uM; out vec2 vT; void main() { vT = aT; gl_Position = uM * vec4(aP, 1.0); }`;
const QFS = `#version 300 es
precision mediump float; in vec2 vT; uniform sampler2D uTex, uLight; uniform int uKind; uniform float uGain; uniform vec4 uCol[4]; out vec4 o;
void main() {
  vec4 t = texture(uTex, vT);
  if (uKind == 1) o = vec4(0.0, 0.0, 0.0, t.r) * uGain;
  else if (uKind == 2) { vec4 l = texture(uLight, vT); o = vec4(t.rrr + uCol[0].rgb * l.a * uCol[0].a + uCol[1].rgb * l.b * uCol[1].a + uCol[2].rgb * l.g * uCol[2].a + uCol[3].rgb * l.r * uCol[3].a, t.a); }
  else o = t * uGain;
}`;

class Stage {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: true, preserveDrawingBuffer: true, alpha: false });
    if (!gl) throw new Error('Dieser Browser kann kein WebGL 2. Bitte Chrome, Edge oder Firefox benutzen.');
    this.canvas = canvas; this.car = this.program(VS, FS); this.quad = this.program(QVS, QFS); this.buf = gl.createBuffer();
    this.qvao = gl.createVertexArray(); gl.bindVertexArray(this.qvao); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12); gl.bindVertexArray(null);
    this.none = this.upload(gl.createTexture(), 1, 1, new Uint8Array([0, 0, 0, 255]));
  }
  program(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n.replace('[0]', '')] = gl.getUniformLocation(p, n); }
    return { p, u };
  }
  upload(t, w, h, px, tiled) {
    const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
    if (tiled) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, tiled ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    for (const a of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, a, tiled ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    return t;
  }
  /** Grafikdaten eines Modells; look = {image(path) -> {w,h,px}, value(path, name) -> Zahlen, stamp(path)} */
  free(model) { const gl = this.gl; for (const e of model.gpu?.tex.values() || []) gl.deleteTexture(e.t); for (const m of model.gpu?.mesh.values() || []) { gl.deleteVertexArray(m.vao); m.bufs.forEach((b) => gl.deleteBuffer(b)); } model.gpu = null; }
  tex(model, look, path, tiled = false) {
    if (!path) return this.none;
    const g = model.gpu ||= { tex: new Map(), mesh: new Map() }, key = look.id + path + tiled, st = look.stamp(path);
    let e = g.tex.get(key);
    if (!e || e.st !== st) { const im = look.image(path); e = { st, w: im.w, h: im.h, t: this.upload(e?.t || this.gl.createTexture(), im.w, im.h, im.px, tiled) }; g.tex.set(key, e); }
    return e.t;
  }
  cube(model, look, tex) {
    const gl = this.gl, paths = tex ? model.k.images(tex) : [], g = model.gpu ||= { tex: new Map(), mesh: new Map() }, key = 'cube' + look.id + tex, st = paths.map((p) => look.stamp(p)).join();
    let e = g.tex.get(key);
    if (!e || e.st !== st) {
      const t = e?.t || gl.createTexture(); gl.bindTexture(gl.TEXTURE_CUBE_MAP, t);
      const ims = paths.length === 6 ? paths.map((p) => look.image(p)) : Array(6).fill({ w: 1, h: 1, px: new Uint8Array([0, 0, 0, 255]) }), n = ims[0].w;
      // Reihenfolge in der kzb: oben, unten, vorn, hinten, links, rechts
      [3, 2, 4, 5, 1, 0].forEach((_, i) => { const im = ims[i], face = [2, 3, 4, 5, 1, 0][i]; const px = im.w === n && im.h === n ? im.px : resize(im, n, n).px; gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + face, 0, gl.RGBA8, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, px); });
      for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_CUBE_MAP, a, b);
      e = { st, t }; g.tex.set(key, e);
    }
    return e.t;
  }
  mesh(model, path) {
    const gl = this.gl, g = model.gpu ||= { tex: new Map(), mesh: new Map() };
    if (!g.mesh.has(path)) {
      const m = model.mesh(path), vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(), bufs = [vb, ib];
      gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, m.data, gl.STATIC_DRAW);
      [[0, 3, 0], [1, 3, 12], [2, 2, 24]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 32, o); });
      const all = new Uint32Array(m.parts.reduce((s, p) => s + p.idx.length, 0)); let at = 0;
      const parts = m.parts.map((p) => { all.set(p.idx, at); at += p.idx.length; return { mat: p.mat, n: p.idx.length, off: 4 * (at - p.idx.length) }; });
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, all, gl.STATIC_DRAW); gl.bindVertexArray(null);
      g.mesh.set(path, { vao, bufs, parts });
    }
    return g.mesh.get(path);
  }
  drawNodes(model, look, nodes, place, view, o = {}) {
    const gl = this.gl, { p, u } = this.car, k = model.k;
    gl.useProgram(p); gl.uniformMatrix4fv(u.uVP, false, view.vp); gl.uniform3fv(u.uEye, view.eye);
    const L = [...view.lights]; while (L.length < 2) L.push({ pos: [0, 1, 0], col: [0, 0, 0], att: 0 });
    gl.uniform3fv(u.uLP, L.flatMap((l) => l.pos)); gl.uniform3fv(u.uLC, L.flatMap((l) => l.col)); gl.uniform1i(u.uTex, 0); gl.uniform1i(u.uCube, 1);
    gl.enable(gl.DEPTH_TEST);
    for (const glass of [false, true]) {
      if (glass && !o.ids) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); } else { gl.disable(gl.BLEND); gl.depthMask(true); }
      for (const n of nodes) {
        const m = this.mesh(model, n.mesh); gl.bindVertexArray(m.vao); gl.uniformMatrix4fv(u.uM, false, mul(place, n.m));
        for (const part of m.parts) {
          const mat = part.mat, isGlass = /\/GlassShader\//.test(mat);
          if (isGlass !== glass || (glass && o.solid)) continue;
          if (o.ids) { const id = model.materials.indexOf(mat) + 1; gl.uniform1i(u.uKind, 3); gl.uniform4f(u.uMark, id / 255, 0, 0, 1); } else {
            const val = (nm, d) => look.value(mat, nm) || d, lit = k.props(mat).has('Diffuse');
            gl.uniform1i(u.uKind, isGlass ? 0 : lit ? 1 : 2);
            if (lit) {
              gl.uniform3fv(u.uAmb, val('Ambient', [0, 0, 0]).slice(0, 3)); gl.uniform3fv(u.uDif, val('Diffuse', [1, 1, 1]).slice(0, 3)); gl.uniform3fv(u.uSpec, val('SpecularColor', [0, 0, 0]).slice(0, 3));
              gl.uniform3fv(u.uCubeCol, val('CubemapColor', [0, 0, 0]).slice(0, 3)); gl.uniform1f(u.uExp, val('SpecularExponent', [1])[0]); gl.uniform1f(u.uBlend, val('BlendIntensity', [1])[0]);
              gl.uniform1fv(u.uLA, isGlass ? [val('lightConstant0', [1])[0], val('lightConstant1', [1])[0]] : L.map((l) => l.att));
              gl.uniform3fv(u.uRA, n.bound && view.ra ? view.ra(n, isGlass) : val(isGlass ? 'GlassReflectionAdjustment' : 'ReflectionAdjustment', [0, 0, 0]).slice(0, 3));
            }
            const hit = o.mark === mat; gl.uniform4f(u.uMark, 0.1, 0.95, 1, hit ? o.markAlpha : 0);
            // erst alle Texturen anlegen, dann binden: das Anlegen verstellt die Bindungen
            const t = this.tex(model, look, k.images(k.link(mat, 'Texture'))[0], true), c = this.cube(model, look, k.link(mat, 'TextureCube'));
            gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_CUBE_MAP, c); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
          }
          gl.drawElements(gl.TRIANGLES, part.n, gl.UNSIGNED_INT, part.off);
        }
      }
    }
    gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(null);
  }
  tris(tex, m, verts, { kind = 0, gain = 1, light, cols } = {}) {
    const gl = this.gl, { p, u } = this.quad; gl.useProgram(p); gl.bindVertexArray(this.qvao); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.DYNAMIC_DRAW);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST);
    gl.uniformMatrix4fv(u.uM, false, m); gl.uniform1i(u.uTex, 0); gl.uniform1i(u.uLight, 1); gl.uniform1i(u.uKind, kind); gl.uniform1f(u.uGain, gain); if (cols) gl.uniform4fv(u.uCol, cols.flat());
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, light || this.none); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.drawArrays(gl.TRIANGLES, 0, verts.length / 5); gl.bindVertexArray(null); gl.disable(gl.BLEND);
  }
  plane(w, h) { const x = w / 2, y = h / 2; return [-x, y, 0, 0, 0, -x, -y, 0, 0, 1, x, -y, 0, 1, 1, -x, y, 0, 0, 0, x, -y, 0, 1, 1, x, y, 0, 1, 0]; }
  /** Bild in Bildschirm-Pixeln, Ecke oben links */
  sprite(model, tex, w, h, x, y, opt = {}) {
    const S = model.size, m = mul(new Float32Array([2 / S.w, 0, 0, 0, 0, -2 / S.h, 0, 0, 0, 0, 1, 0, -1, 1, 0, 1]), matrix({ s: [opt.sx ?? 1, opt.sy ?? 1, 1], r: [0, 0, opt.turn || 0], t: [x, y, 0] }));
    this.tris(tex, m, [0, 0, 0, 0, 0, 0, h, 0, 0, 1, w, h, 0, 1, 1, 0, 0, 0, 0, 0, w, h, 0, 1, 1, w, 0, 0, 1, 0], opt);
  }

  /** ein Menü zeichnen; o: {overlay, car, floor, mask, rhd, yaw, pitch, mark, markAlpha, clip:[x0,x1] Anteil der Breite} */
  draw(model, look, menu, o) {
    const gl = this.gl, C = this.canvas, S = model.size;
    if (!o.ids) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, C.width, C.height); }
    gl.enable(gl.SCISSOR_TEST);
    const W = o.ids ? S.w : C.width, H = o.ids ? S.h : C.height, [c0, c1] = o.clip || [0, 1], sc = (x0, x1) => { const a = Math.round(Math.max(c0, x0) * W), b = Math.round(Math.min(c1, x1) * W); gl.scissor(a, 0, Math.max(0, b - a), H); };
    sc(0, 1); gl.clearColor(0, 0, 0, 1); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    (menu.kind === 'drive' ? this.drawDrive : this.drawMenu).call(this, model, look, menu, o, sc);
    gl.disable(gl.SCISSOR_TEST);
  }
  drawMenu(model, look, menu, o, sc) {
    const gl = this.gl, k = model.k, S = model.size, F = model.frame, cam = model.cam, pose = model.pose(menu), at = (n) => { const v = pose[n]; return v ? { r: [v.rx, v.ry, v.rz], t: [v.tx, v.ty, v.tz] } : {}; };
    const hx = Math.tan((cam.fov / 2) * rad) * cam.near, hy = (hx * S.h) / S.w, camM = matrix({ r: cam.r, t: cam.t }), vp = mul(frustum(-hx, hx, -hy, hy, cam.near, cam.far), rigidInverse(camM));
    const obj = at('CarmenueObjects'), turned = o.yaw || o.pitch, place = matrix({ r: [(obj.r?.[0] || 0) + (o.pitch || 0), (obj.r?.[1] || 0) + (o.yaw || 0), obj.r?.[2] || 0], t: obj.t });
    const lights = model.lights(model.sceneCar).map((l) => { const v = pose[l.name]; return { ...l, pos: point(place, v ? [v.tx, v.ty, v.tz] : l.pos), att: v?.att ?? l.att }; });
    const ra = (n, glass) => { const v = at(glass ? 'WindowReflectionAdjustmentNode' : 'ReflectionAdjustmentNode').t || [0, 0, 0]; return v.map((x, i) => x + cam.t[i]); };
    const view = { vp, eye: cam.t, lights, ra }, lift = (p) => { const m = k.srt(p), v = pose[p.split('/').pop()]; return matrix(v ? { ...m, t: [m.t[0], v.ty, m.t[2]] } : m); };
    sc(F.x / S.w, 1);
    const hides = (p) => p && k.strings(p).includes(menu.id);
    if (o.floor && model.sceneGrid && !o.ids) {
      const G = model.sceneGrid, child = (n) => k.files.map((f) => f.path).find((p) => p.startsWith(G + '/') && p.endsWith('/' + n));
      const quad = (p, base, opt) => { const s = p && model.planeOf(p), im = p && k.images(k.link(p, 'Texture'))[0]; if (s && im) this.tris(this.tex(model, look, im), mul(vp, mul(base, matrix(k.srt(p)))), this.plane(...s), { gain: k.floats(p, 'BlendIntensity')?.[0] ?? 1, ...opt }); };
      // Der Horizont neigt sich mit, dreht sich aber nicht mit dem Auto
      quad(child('horizon'), mul(place, matrix({ r: [0, -((obj.r?.[1] || 0) + (o.yaw || 0)), 0] })), {});
      if (o.car && !hides(model.k.files.map((f) => f.path).find((p) => /\/carMenue_complete_offscreen\/carMenue_\w+_FBO$/.test(p)))) {
        this.drawNodes(model, look, model.mirror, mul(place, lift(model.mirrorInst)), { ...view, ra: null, lights: model.lights(G) }); gl.clear(gl.DEPTH_BUFFER_BIT);
      }
      const grid = child('newGrid');
      if (grid) { const m = model.mesh(model.meshOf(grid)), v = []; for (const p of m.parts) for (const i of p.idx) v.push(m.data[8 * i], m.data[8 * i + 1], m.data[8 * i + 2], m.data[8 * i + 6], 1 - m.data[8 * i + 7]); this.tris(this.tex(model, look, k.images(k.link(grid, 'Texture'))[0], true), mul(vp, mul(place, matrix(k.srt(grid)))), v, { gain: k.floats(grid, 'BlendIntensity')?.[0] ?? 1 }); }
      const shadow = child('Shadowplane') || child('Schattenplane'), pole = child('SI_pole');
      if (o.car && shadow && !hides(shadow)) quad(shadow, place, { kind: 1, gain: menu.clip2 ? 0.2 : 1 });
      if (pole && hides(pole)) quad(pole, place, {});
    }
    const fbo = k.files.map((f) => f.path).find((p) => /\/carMenue_complete_offscreen\/carMenue_\w+_FBO$/.test(p));
    if (o.car && !hides(fbo)) { gl.clear(gl.DEPTH_BUFFER_BIT); this.drawNodes(model, look, model.car, mul(place, lift(model.carInst)), view, o); }
    if (o.ids) return;
    const mask = () => { const M = model.mask; if (o.mask && M) { const im = look.image(M.image); this.sprite(model, this.tex(model, look, M.image), F.w, F.h, F.x, F.y, { kind: 1 }); } };
    const list = o.overlay && !turned ? overlaysOf(menu, o.rhd) : [], early = list.filter((l) => !model.mask || l.i < model.mask.i), late = list.filter((l) => !early.includes(l));
    const paint = (l) => {
      const im = look.image(l.image), opt = { sx: l.sx, sy: l.sy, turn: l.turn };
      if (l.light) { opt.kind = 2; opt.light = this.tex(model, look, l.light); opt.cols = (model.zones === 3 ? ['', 'border', 'doors', 'floor'] : ['border', 'dash', 'doors', 'floor']).map((n) => k.floats(l.path, 'AmbientLight_' + n + '_color') || [0, 0, 0, 0]); }
      this.sprite(model, this.tex(model, look, l.image), im.w, im.h, F.x + l.x, F.y + l.y, opt);
    };
    early.forEach(paint); mask(); late.forEach(paint);
  }
  drawDrive(model, look, menu, o) {
    const gl = this.gl, k = model.k, S = model.size, D = model.ds, cam = model.dcam, u = Math.tan((cam.fov / 2) * rad) * cam.near / (D.w / 2);
    const vp = mul(frustum(-D.cx * u, (S.w - D.cx) * u, -(S.h - D.cy) * u, D.cy * u, cam.near, cam.far), rigidInverse(matrix({ r: cam.r, t: cam.t })));
    if (o.floor && !o.ids) { const bg = [...k.by.keys()].find((p) => /\/REF\/grid_/.test(p)); if (bg) this.sprite(model, this.tex(model, { ...look, id: 'boden', image: (p) => cleanFloor(look.image(p)) }, bg), S.w, S.h, 0, 0, {}); }
    const paint = (l) => { const im = look.image(l.image); this.sprite(model, this.tex(model, look, l.image), im.w, im.h, D.x + l.x, D.y + l.y, { kind: l.shadow ? 1 : 0, sx: l.sx, sy: l.sy, turn: l.turn }); };
    const turned = o.yaw || o.pitch, list = o.overlay && !o.ids && !turned ? menu.overlays : [];
    list.filter((l) => !l.top).forEach(paint);
    if (o.car) {
      const eye = model.eye, place = mul(matrix({ r: [o.pitch || 0, D.turn + (o.yaw || 0), 0] }), matrix(k.srt(D.inst)));
      gl.clear(gl.DEPTH_BUFFER_BIT);
      this.drawNodes(model, look, model.car, place, { vp, eye: cam.t, lights: model.lights(model.sceneDrive), ra: (n) => (n.ds || [0, 0, 0]).map((x, i) => x + eye[i]) }, o);
    }
    list.filter((l) => l.top).forEach(paint);
  }
  /** Bild mit Teilenummern statt Farben, für Klick und Sichtbarkeit */
  ids(model, look, menu, o, read) {
    const gl = this.gl, S = model.size;
    if (!this.fb) { this.fb = gl.createFramebuffer(); this.fbt = gl.createTexture(); this.fbd = gl.createRenderbuffer(); }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.fbt); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, S.w, S.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.none); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.none);
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.fbd); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, S.w, S.h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.fbt, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.fbd);
    gl.viewport(0, 0, S.w, S.h); this.draw(model, look, menu, { ...o, clip: null, ids: true });
    const r = read(gl, S); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return r;
  }
  /** Material unter einem Bildpunkt (x, y in Bildschirm-Pixeln) */
  pick(model, look, menu, o, x, y) { return this.ids(model, look, menu, o, (gl, S) => { const px = new Uint8Array(4); gl.readPixels(Math.round(x), Math.round(S.h - 1 - y), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return model.materials[px[0] - 1] || null; }); }
  /** Zahl der sichtbaren Bildpunkte eines Materials; hinter Glas liegende Teile zählen mit */
  count(model, look, menu, o, mat) { const id = model.materials.indexOf(mat) + 1; return this.ids(model, look, menu, { ...o, solid: !/GlassShader/.test(mat) }, (gl, S) => { const px = new Uint8Array(S.w * S.h * 4); gl.readPixels(0, 0, S.w, S.h, gl.RGBA, gl.UNSIGNED_BYTE, px); let n = 0; for (let i = 0; i < px.length; i += 4) if (px[i] === id) n++; return n; }); }
}
/** Links- oder Rechtslenker-Fassung der Overlays */
function overlaysOf(menu, rhd) { const o = menu.overlays; return o.some((l) => l.rhd) ? o.filter((l) => !!l.rhd === !!rhd) : o; }
function resize(im, w, h) {
  const o = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const fx = Math.max(0, Math.min(im.w - 1, ((x + 0.5) * im.w) / w - 0.5)), fy = Math.max(0, Math.min(im.h - 1, ((y + 0.5) * im.h) / h - 0.5)), x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(im.w - 1, x0 + 1), y1 = Math.min(im.h - 1, y0 + 1), a = fx - x0, b = fy - y0;
    for (let c = 0; c < 4; c++) { const p = (X, Y) => im.px[4 * (Y * im.w + X) + c]; o[4 * (y * w + x) + c] = Math.round((p(x0, y0) * (1 - a) + p(x1, y0) * a) * (1 - b) + (p(x0, y1) * (1 - a) + p(x1, y1) * a) * b); }
  }
  return { w, h, px: o };
}
/** Audis Bodenbild trägt links Testtext und Uhrzeit: dort die gespiegelte rechte Seite nehmen */
function cleanFloor(im) {
  const px = new Uint8Array(im.px);
  for (let y = 0; y < im.h; y++) if (y < im.h * 0.1 || y > im.h * 0.9) for (let x = 0; x < im.w * 0.35; x++) px.set(im.px.subarray(4 * (y * im.w + im.w - 1 - x), 4 * (y * im.w + im.w - x)), 4 * (y * im.w + x));
  return { ...im, px };
}
