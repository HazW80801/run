const $ = id => document.getElementById(id);
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const RUN = /^run:\d+$/;
let run = read('active'), story = null, wake = null, watch = null, me = null, follow = true, gpsMsg = 'Finding GPS…', warn = '';

// A phone that died mid-run should not count the hours it was off.
if (run?.since) {
  const pts = run.segs.flat(), last = Math.max(run.since, pts.length ? pts[pts.length - 1][2] : 0);
  if (Date.now() - last > 300000) pause(run, last);
}

const map = L.map('map', { zoomControl: false }).setView([20, 0], 2);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, crossOrigin: true, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
const line = L.polyline([], { color: '#c93400', weight: 6 }).addTo(map);
const dot = L.circleMarker([0, 0], { radius: 9, color: '#fff', weight: 3, fillColor: '#0a66ff', fillOpacity: 1 });
map.on('dragstart', () => { follow = false; render(); });

const drawLine = r => line.setLatLngs(r ? r.segs.filter(s => s.length).map(s => s.map(p => [p[0], p[1]])) : []);
const centre = () => { if (me) map.setView(me, Math.max(map.getZoom(), 16)); };
const save = () => {
  try { localStorage.setItem('active', JSON.stringify(run)); warn = ''; return true; }
  // shortcut: localStorage holds roughly 50 long runs, move to IndexedDB if that fills up
  catch { warn = 'Phone storage for runs is full. Delete an old run after this one.'; return false; }
};

function render() {
  const r = run, now = Date.now(), live = !!run?.since, paused = !!run && !live;
  const v = { km: ((r?.dist || 0) / 1000).toFixed(2), time: fmtTime(r ? elapsed(r, now) : 0), pace: fmtPace(r && currentPace(r, now)), avg: fmtPace(r && avgPace(r, now)) };
  document.querySelectorAll('[data-v]').forEach(e => { e.textContent = v[e.dataset.v]; });
  const show = { start: !run, history: !run, lockBtn: live, pause: live, resume: paused, finish: paused, centre: !follow && !!me };
  for (const id in show) $(id).hidden = !show[id];
  const msg = gpsMsg || warn || (live && !wake ? 'Keep the screen on yourself: set Auto-Lock to Never in Settings.' : '');
  $('note').textContent = msg; $('note').hidden = !msg;
}

let lastFix = 0;
function onFix({ coords: c, timestamp }) {
  me = [c.latitude, c.longitude]; lastFix = Date.now();
  gpsMsg = c.accuracy > 30 ? `Weak GPS (±${Math.round(c.accuracy)} m). Wait under open sky.` : '';
  if (run && addFix(run, c.latitude, c.longitude, c.accuracy, timestamp)) { save(); drawLine(run); }
  dot.setLatLng(me).addTo(map); if (follow) centre();
  render();
}
function onGpsError(e) {
  gpsMsg = e.code === 1 ? 'Location is blocked. Settings > Privacy & Security > Location Services > Safari Websites: allow it, with Precise Location on.' : 'No GPS signal yet…';
  render();
}
function startWatch() {
  if (!navigator.geolocation) { gpsMsg = 'This browser has no GPS access.'; return; }
  if (watch !== null) navigator.geolocation.clearWatch(watch);
  watch = navigator.geolocation.watchPosition(onFix, onGpsError, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
}
async function keepAwake() {
  if (!run?.since || wake || document.visibilityState !== 'visible') return;
  try {
    wake = await navigator.wakeLock.request('screen');
    wake.addEventListener('release', () => { wake = null; });
    if (!run?.since) wake.release(); // paused while the request was in flight
  } catch { wake = null; }
  render();
}

$('start').onclick = () => { run = newRun(Date.now()); follow = true; save(); drawLine(run); centre(); startWatch(); keepAwake(); render(); };
$('pause').onclick = () => { pause(run, Date.now()); save(); wake?.release(); render(); };
$('resume').onclick = () => { resume(run, Date.now()); save(); startWatch(); keepAwake(); render(); };
$('finish').onclick = () => {
  const done = run;
  // Free the active copy first so the same run is never stored twice; put it back if saving fails.
  localStorage.removeItem('active');
  try { localStorage.setItem('run:' + done.id, JSON.stringify(done)); } catch { save(); warn = 'Could not save: storage is full.'; return render(); }
  run = null; follow = true; drawLine(null); render(); openStory(done);
};
$('centre').onclick = () => { follow = true; centre(); render(); };

async function openStory(r) {
  const mine = story = { file: null };
  $('art').hidden = true; $('making').hidden = false; $('making').textContent = 'Making your story…'; $('share').disabled = true; $('story').hidden = false;
  try {
    const cv = await drawCard(r, seriesNumber(r, savedRuns())), blob = await new Promise(ok => cv.toBlob(ok, 'image/png'));
    if (story !== mine) return; // closed, or another run opened, while drawing
    mine.file = new File([blob], 'run.png', { type: 'image/png' });
    mine.url = URL.createObjectURL(blob);
    $('art').src = mine.url; $('art').alt = `Run story: ${(r.dist / 1000).toFixed(2)} km in ${fmtTime(r.ms)}`;
    $('art').hidden = false; $('making').hidden = true; $('share').disabled = false;
  } catch { if (story === mine) $('making').textContent = 'Could not make the story. Your run is saved in My runs.'; }
}
$('share').onclick = async () => {
  const { file, url } = story;
  if (navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file] }).catch(() => {}); // cancelled
  Object.assign(document.createElement('a'), { href: url, download: 'run.png' }).click();
};
$('close').onclick = () => { if (story?.url) URL.revokeObjectURL(story.url); story = null; $('story').hidden = true; };

const savedRuns = () => Object.keys(localStorage).filter(k => RUN.test(k)).map(read).filter(Boolean).sort((a, b) => b.id - a.id);
function list() {
  const runs = savedRuns();
  $('list').replaceChildren(...runs.map(r => {
    const li = document.createElement('li'), b = document.createElement('button'), s = document.createElement('span'), del = document.createElement('button');
    const day = new Date(r.id).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
    b.textContent = `${(r.dist / 1000).toFixed(2)} km`; s.textContent = `${day} · ${fmtTime(r.ms)} · ${fmtPace(avgPace(r, 0))} /km`; b.append(s);
    b.onclick = () => openStory(r);
    del.className = 'del'; del.textContent = 'Delete';
    del.onclick = () => { if (confirm(`Delete the ${day} run? This cannot be undone.`)) { localStorage.removeItem('run:' + r.id); list(); } };
    li.append(b, del); return li;
  }));
  if (!runs.length) $('list').textContent = 'No runs yet.';
}
$('history').onclick = () => { list(); $('runs').hidden = false; };
$('back').onclick = () => { $('runs').hidden = true; };

let hold;
const letGo = () => { clearTimeout(hold); $('unlock').classList.remove('held'); };
$('lockBtn').onclick = () => { $('lock').hidden = false; };
$('unlock').onpointerdown = () => { $('unlock').classList.add('held'); hold = setTimeout(() => { letGo(); $('lock').hidden = true; }, 800); };
$('unlock').onpointerup = $('unlock').onpointercancel = $('unlock').onpointerleave = letGo;

document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { startWatch(); keepAwake(); } });
setInterval(() => {
  if (run?.since && lastFix && Date.now() - lastFix > 30000) gpsMsg = 'GPS signal lost. Distance will catch up when it returns.';
  render();
}, 1000);
navigator.storage?.persist?.();
// Show a new version at once, but never reload during a run or over an open story.
if (navigator.serviceWorker?.controller) navigator.serviceWorker.addEventListener('controllerchange', () => { if (!run && !story) location.reload(); });
navigator.serviceWorker?.register('sw.js');
drawLine(run); startWatch(); keepAwake(); render();
