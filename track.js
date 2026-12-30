// Pure run maths. Points are [lat, lng, epochMs]; a run holds one segment per un-paused stretch.
const metres = (a, b) => {
  const r = Math.PI / 180, dLat = (b[0] - a[0]) * r, dLng = (b[1] - a[1]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLng / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h));
};
const newRun = now => ({ id: now, dist: 0, ms: 0, since: now, segs: [[]] });
const elapsed = (run, now) => run.ms + (run.since ? Math.max(0, now - run.since) : 0);
const pause = (run, now) => { run.ms = elapsed(run, now); run.since = null; };
const resume = (run, now) => { run.since = now; run.segs.push([]); };
// Returns true when the fix was kept.
const addFix = (run, lat, lng, accuracy, t) => {
  if (!run.since || accuracy > 30 || t < run.since - 2000) return false;
  const seg = run.segs[run.segs.length - 1], last = seg[seg.length - 1], p = [+lat.toFixed(6), +lng.toFixed(6), t];
  if (last) {
    const d = metres(last, p), dt = (t - last[2]) / 1000;
    if (dt <= 0 || d < Math.max(5, accuracy / 2) || d / dt > 12) return false; // GPS jitter or an impossible jump
    run.dist += d;
  }
  seg.push(p);
  return true;
};
// Seconds per km over the last 30 s, or null when not moving.
const currentPace = (run, now) => {
  const seg = run.segs[run.segs.length - 1].filter(p => p[2] >= now - 30000);
  if (!run.since || seg.length < 2) return null;
  let d = 0;
  for (let i = 1; i < seg.length; i++) d += metres(seg[i - 1], seg[i]);
  return d < 10 ? null : (now - seg[0][2]) / d;
};
const fmtTime = ms => {
  const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, z = n => String(n).padStart(2, '0');
  return h ? `${h}:${z(m)}:${z(s % 60)}` : `${m}:${z(s % 60)}`;
};
const fmtPace = secPerKm => secPerKm && secPerKm < 3600 ? fmtTime(Math.round(secPerKm) * 1000) : '–:––';
const avgPace = (run, now) => run.dist > 20 ? elapsed(run, now) / run.dist : null;
// "5am run", from the start time rounded to the nearest hour, so 4:50 and 5:20 are the same series.
const seriesName = id => {
  const d = new Date(id), h = Math.floor((d.getHours() * 60 + d.getMinutes() + 30) / 60) % 24;
  return `${h % 12 || 12}${h < 12 ? 'am' : 'pm'} run`;
};
// Which one of its series this run is. Accidental starts under 100 m don't count.
const seriesNumber = (run, runs) => 1 + runs.filter(r => r.id < run.id && r.dist >= 100 && seriesName(r.id) === seriesName(run.id)).length;
if (typeof module !== 'undefined') module.exports = { metres, newRun, elapsed, pause, resume, addFix, currentPace, fmtTime, fmtPace, avgPace, seriesName, seriesNumber };
