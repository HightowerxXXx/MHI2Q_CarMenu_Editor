// Präsentationsbild: das Auto groß im Studio, mit Schatten, Spiegelung, Titel und auf Wunsch einer Reihe Menübilder.
// Das 3D-Auto kommt aus der Grafikkarte (Stage.showShot), alles andere wird hier darum herum gezeichnet.
const SHOW_BG = {
  dunkel: { label: 'Studio dunkel', stops: ['#565c66', '#1d2025', '#0a0b0d'], floor: 'rgba(0,0,0,.55)', text: '#f4f5f6', dim: '#a9afb6', shade: 0.85, mirror: 0.3 },
  hell: { label: 'Studio hell', stops: ['#ffffff', '#d9dce0', '#a7acb3'], floor: 'rgba(120,126,134,.35)', text: '#15171a', dim: '#4c5259', shade: 0.5, mirror: 0.16 },
  lack: { label: 'In Wagenfarbe', floor: 'rgba(0,0,0,.45)', text: '#ffffff', dim: 'rgba(255,255,255,.78)', shade: 0.8, mirror: 0.28 },
  bild: { label: 'Eigenes Bild', text: '#ffffff', dim: 'rgba(255,255,255,.85)', shade: 0.6, mirror: 0.12 },
  leer: { label: 'Durchsichtig', text: '#ffffff', dim: '#d0d4d8', shade: 0.6, mirror: 0 },
};
const SHOW_SIZE = { breit: ['Breitbild 1920 × 1080', 1920, 1080], '4k': ['Breitbild 3840 × 2160', 3840, 2160], quadrat: ['Quadrat 1080 × 1080', 1080, 1080], hoch: ['Hochformat 1080 × 1350', 1080, 1350] };

/** Drive Select ist für ein dunkles Menü ausgeleuchtet: das Auto etwas aufhellen, Schwarz und Weiß bleiben */
const SHOW_LIFT = Float32Array.from({ length: 256 }, (_, l) => (l ? (1 - (1 - l / 255) ** 1.4) / (l / 255) : 1));
const showCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
/** RGBA mit eingerechnetem Alpha auf eine Zeichenfläche bringen */
function showLayer(px, w, h, lift) {
  const d = new Uint8ClampedArray(px.length); for (let i = 0; i < px.length; i += 4) { const a = px[i + 3]; if (!a) continue; if (a === 255) { d[i] = px[i]; d[i + 1] = px[i + 1]; d[i + 2] = px[i + 2]; } else { d[i] = (px[i] * 255) / a; d[i + 1] = (px[i + 1] * 255) / a; d[i + 2] = (px[i + 2] * 255) / a; } d[i + 3] = a; }
  if (lift) for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { const k = lift[Math.max(d[i], d[i + 1], d[i + 2])]; d[i] *= k; d[i + 1] *= k; d[i + 2] *= k; }
  const c = showCanvas(w, h); c.getContext('2d').putImageData(new ImageData(d, w, h), 0, 0); return c;
}
/** o: {w, h, bg, image, title, sub, tiles: [{label, canvas}], color: [r,g,b] 0..255}; shot(w, h, shift, room) liefert Auto, Spiegelbild und Standfläche */
function showDraw(o, shot) {
  const { w, h } = o, B = SHOW_BG[o.bg], c = showCanvas(w, h), g = c.getContext('2d'), u = Math.min(w, h * 1.5) / 1000, strip = o.tiles?.length ? Math.min(h * 0.27, (w / o.tiles.length) * 0.72) : 0, head = o.title || o.sub ? 0.11 * h : 0, H = h - strip, mid = head + (H - head) * 0.54;
  g.imageSmoothingQuality = 'high';
  if (o.bg !== 'leer') {
    const stops = B.stops || [1.5, 0.55, 0.16].map((k, i) => `rgb(${(o.color || [90, 95, 105]).map((x) => Math.round(Math.min(235, (i ? 0 : 26) + x * k))).join()})`), r = g.createRadialGradient(w / 2, mid - 0.08 * H, 0, w / 2, mid, Math.hypot(w, h) * 0.62); stops.forEach((s, i) => r.addColorStop([0, 0.5, 1][i], s)); g.fillStyle = r; g.fillRect(0, 0, w, h);
    if (o.bg === 'bild' && o.image) { const k = Math.max(w / o.image.width, h / o.image.height); g.drawImage(o.image, (w - o.image.width * k) / 2, (h - o.image.height * k) / 2, o.image.width * k, o.image.height * k); }
    if (B.floor) { const f = g.createLinearGradient(0, mid + 0.1 * H, 0, h); f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(1, B.floor); g.fillStyle = f; g.fillRect(0, 0, w, h); }
  }
  const s = shot(w, h, 1 - (2 * mid) / h, (H - head) / h), ys = s.foot.map((p) => p[1]), y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (B.mirror) { const m = showLayer(s.mirror, w, h), k = m.getContext('2d'); k.globalCompositeOperation = 'destination-in'; const f = k.createLinearGradient(0, y0, 0, y1 + 0.16 * H); f.addColorStop(0, `rgba(0,0,0,${B.mirror})`); f.addColorStop(1, 'rgba(0,0,0,0)'); k.fillStyle = f; k.fillRect(0, 0, w, h); g.drawImage(m, 0, 0); }
  // Schatten: Standfläche weich gezeichnet, einmal eng und einmal breit
  for (const [blur, grow, a] of [[46 * u, 1.03, 0.75], [13 * u, 0.97, 1]]) { const mx = s.foot.reduce((q, p) => q + p[0] / 4, 0), my = s.foot.reduce((q, p) => q + p[1] / 4, 0); g.save(); g.shadowColor = `rgba(0,0,0,${B.shade * a})`; g.shadowBlur = blur; g.shadowOffsetX = 4 * w; g.fillStyle = '#000'; g.beginPath(); s.foot.forEach((p) => g.lineTo(mx + (p[0] - mx) * grow - 4 * w, my + (p[1] - my) * grow)); g.fill(); g.restore(); }
  g.drawImage(showLayer(s.car, w, h, SHOW_LIFT), 0, 0);
  const font = (px, weight) => `${weight} ${px}px "Segoe UI",system-ui,-apple-system,Roboto,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const line = (t, y, size, weight, color) => { g.fillStyle = color; let z = size; do { g.font = font(z, weight); z *= 0.94; } while (g.measureText(t).width > w * 0.9 && z > 8); if (o.bg === 'bild' || o.bg === 'leer') { g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 14 * u; } g.fillText(t, w / 2, y); g.shadowBlur = 0; };
  if (o.title) line(o.title, 0.095 * h, 0.062 * h * Math.min(1, w / h / 1.1), 600, B.text); if (o.sub) line(o.sub, (o.title ? 0.14 : 0.08) * h, 0.03 * h * Math.min(1, w / h / 1.1), 400, B.dim);
  if (strip) {
    const n = o.tiles.length, gap = 14 * u, pad = 26 * u, tw = Math.min((w - 2 * pad - (n - 1) * gap) / n, (strip - pad) * 1.354), th = tw / 1.354, x0 = (w - n * tw - (n - 1) * gap) / 2, y = h - pad - th;
    o.tiles.forEach((t, i) => { const x = x0 + i * (tw + gap), r = 7 * u; g.save(); g.beginPath(); g.roundRect(x, y, tw, th, r); g.clip(); g.drawImage(t.canvas, x, y, tw, th); const f = g.createLinearGradient(0, y + th * 0.72, 0, y + th); f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(1, 'rgba(0,0,0,.8)'); g.fillStyle = f; g.fillRect(x, y, tw, th); g.restore(); g.strokeStyle = 'rgba(160,166,174,.55)'; g.lineWidth = Math.max(1, 1.3 * u); g.beginPath(); g.roundRect(x, y, tw, th, r); g.stroke(); g.textAlign = 'left'; g.fillStyle = '#fff'; g.font = font(th * 0.085, 600); g.fillText(t.label, x + th * 0.06, y + th * 0.93); });
  }
  return c;
}
