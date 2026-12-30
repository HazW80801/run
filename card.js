// Draws a finished run as a 1080x1920 Instagram story. Text stays inside Instagram's safe area (y 250 to 1580).
const W = 1080, H = 1920, HIDE = 200;
// One [ground, ink, route] per weekday, Sunday first, so daily stories don't look the same.
const LOOKS = [
  ['#ff4d1c', '#fff4e6', '#1b0a4a'], ['#1f3dff', '#ffffff', '#ffe600'], ['#ffc400', '#17130a', '#e0003c'],
  ['#e5194b', '#fff1ee', '#ffd84a'], ['#00a878', '#06231b', '#fffbe8'], ['#ff8fc4', '#3a0628', '#d1003f'], ['#6a2cff', '#ffffff', '#5dffc0'],
];
const look = r => LOOKS[new Date(r.id).getDay()];
const project = ([lat, lng]) => {
  const s = Math.sin(lat * Math.PI / 180);
  return [(lng + 180) / 360, .5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)];
};
// The route is public once shared, so everything within 200 m of the start and finish (usually home) is left out.
const publicRoute = r => {
  const all = r.segs.flat(), a = all[0], b = all[all.length - 1], out = [];
  for (const seg of r.segs) {
    let part = [];
    for (const p of seg) {
      if (metres(p, a) > HIDE && metres(p, b) > HIDE) part.push(p);
      else { if (part.length > 1) out.push(part); part = []; }
    }
    if (part.length > 1) out.push(part);
  }
  return out;
};
const loadTile = src => new Promise(done => {
  const i = new Image(), t = setTimeout(() => done(null), 8000);
  i.crossOrigin = 'anonymous';
  i.onload = () => { clearTimeout(t); done(i); };
  i.onerror = () => { clearTimeout(t); done(null); };
  i.src = src;
});

async function drawCard(run, number) {
  const [ground, ink, route] = look(run), cv = document.createElement('canvas'), g = cv.getContext('2d');
  cv.width = W; cv.height = H;
  await document.fonts.load('italic 800 100px Barlow').catch(() => {});
  g.fillStyle = ground; g.fillRect(0, 0, W, H);

  const parts = publicRoute(run).map(s => s.map(project)), pts = parts.flat();
  if (pts.length) {
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const size = Math.min(840 / (x1 - x0 || 1e-9), 550 / (y1 - y0 || 1e-9), 256 * 2 ** 17); // world width in px
    const ox = W / 2 - (x0 + x1) / 2 * size, oy = 765 - (y0 + y1) / 2 * size;
    const z = Math.min(18, Math.round(Math.log2(size / 256))), n = 2 ** z, t = size / n, jobs = [];
    for (let x = Math.floor(-ox / t); x * t + ox < W; x++) for (let y = Math.max(0, Math.floor(-oy / t)); y < n && y * t + oy < 1300; y++) {
      jobs.push(loadTile(`https://tile.openstreetmap.org/${z}/${(x % n + n) % n}/${y}.png`).then(i => i && [i, x * t + ox, y * t + oy]));
    }
    const tiles = (await Promise.all(jobs)).filter(Boolean);
    if (tiles.length) {
      const wash = (mode, colour, alpha = 1) => { g.globalCompositeOperation = mode; g.globalAlpha = alpha; g.fillStyle = colour; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; };
      g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
      tiles.forEach(([i, x, y]) => g.drawImage(i, x, y, t + 1, t + 1));
      wash('saturation', '#808080'); wash('color-burn', '#c8c8c8'); wash('multiply', ground); wash('source-over', ground, .3);
      const fade = g.createLinearGradient(0, 0, 0, H);
      [[0, 'ff'], [.13, 'e6'], [.27, '00'], [.52, '00'], [.63, 'ff'], [1, 'ff']].forEach(([at, a]) => fade.addColorStop(at, ground + a));
      g.fillStyle = fade; g.fillRect(0, 0, W, H);
    }
    const at = p => [p[0] * size + ox, p[1] * size + oy];
    const stroke = (colour, width) => {
      g.strokeStyle = colour; g.lineWidth = width; g.lineCap = g.lineJoin = 'round'; g.beginPath();
      for (const s of parts) {
        const q = s.map(at); g.moveTo(...q[0]);
        for (let i = 1; i < q.length - 1; i++) g.quadraticCurveTo(...q[i], (q[i][0] + q[i + 1][0]) / 2, (q[i][1] + q[i + 1][1]) / 2);
        g.lineTo(...q[q.length - 1]);
      }
      g.stroke();
    };
    stroke(ground, 36); stroke(route, 18);
    if (tiles.length) { g.fillStyle = ink; g.font = '500 20px -apple-system, system-ui, sans-serif'; g.textAlign = 'center'; g.fillText('© OpenStreetMap', W / 2, H - 40); }
  }

  const text = (s, x, y, px, align = 'left') => { g.font = `italic 800 ${px}px Barlow, "Arial Narrow", sans-serif`; g.textAlign = align; g.fillText(s, x, y); };
  const day = new Date(run.id), date = o => day.toLocaleDateString('en-GB', o);
  g.fillStyle = ink;
  text(seriesName(run.id), 68, 350, 150); text(`No. ${number}`, W - 72, 350, 150, 'right');
  text(date({ weekday: 'long', day: 'numeric', month: 'long' }), 72, 418, 52);
  text(day.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit' }), W - 72, 418, 52, 'right');
  const km = (run.dist / 1000).toFixed(2);
  g.font = 'italic 800 100px Barlow, "Arial Narrow", sans-serif';
  const px = Math.min(560, 100 * 770 / g.measureText(km).width);
  text(km, 60, 1390, px); const right = 60 + g.measureText(km).width; text('km', right + 28, 1390, 130);
  [['Time', fmtTime(run.ms), 72], ['Pace /km', fmtPace(avgPace(run, 0)), 600]].forEach(([label, value, x]) => {
    text(value, x, 1524, 124); text(label, x, 1576, 44);
  });
  return cv;
}
