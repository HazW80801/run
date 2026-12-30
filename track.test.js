const assert = require('assert'), T = require('./track.js');
const step = 10 / 111194.93; // 10 m north
const near = (a, b, e) => assert(Math.abs(a - b) < e, `${a} != ${b}`);
const r = T.newRun(1000);
for (let i = 0; i <= 100; i++) T.addFix(r, 52 + i * step, 4, 5, 1000 + i * 3000);
near(r.dist, 1000, 2); near(T.avgPace(r, 301000), 300, 1); near(T.currentPace(r, 301000), 300, 1);
assert.equal(T.fmtPace(300), '5:00'); assert.equal(T.fmtTime(3725000), '1:02:05');
assert(!T.addFix(r, 52 + 100.2 * step, 4, 5, 304000), 'jitter');
assert(!T.addFix(r, 52 + 120 * step, 4, 80, 304000), 'poor accuracy');
assert(!T.addFix(r, 53, 4, 5, 304000), 'teleport');
T.pause(r, 301000); assert.equal(T.elapsed(r, 999000), 300000);
assert(!T.addFix(r, 52 + 110 * step, 4, 5, 400000), 'paused');
T.resume(r, 500000); T.addFix(r, 52 + 200 * step, 4, 5, 501000);
near(r.dist, 1000, 2); assert.equal(T.elapsed(r, 510000), 310000);
console.log('track ok');
