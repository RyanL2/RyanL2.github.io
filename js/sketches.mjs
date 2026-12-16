// Hand sketches: each function returns the ops for one sketch (README, "Sketches"), so main.mjs plays or drops
// each one with a single line. They are built only from people's strokes (Quick, Draw! lines, circles and
// drawings) and the network's handwriting; every value they show is checkable (README table).
import { word, line, ring, arrow, frame, doodle, wordWidth, pencil, pen } from './ink.mjs';

const W = k => ({ w: k });
const lab = (k, x, y, sc, rot = -0.8) => word(k, x, y, { scale: sc, rot });

// ---- the prediction node, as the section 1 text describes it (paper-c's sketch, faster)
export function pipelineOps(pad, narrow) {
  const sc = narrow ? 0.8 : 0.88, ww = k => wordWidth(k, sc), pd = 10, bh = 34, ops = [];
  const boxed = (k, x, y) => { const w = ww(k) + 2 * pd; ops.push(pencil(frame(x, y - bh / 2, x + w, y + bh / 2)), pencil(lab(k, x + pd, y + 6, sc))); return { x, y, w, r: x + w, t: y - bh / 2, b: y + bh / 2 }; };
  const arr = (a, b) => ops.push(pencil(arrow(a, b, { head: 7, names: ['q2', 'q4', 'q6'] })));
  let H, every;   // every: where "every 100 ms" is written [x, baseline, width], for working beside it (home)
  if (!narrow) {
    const y1 = 30, y2 = 118;
    ops.push(pencil(lab('newest frame', 0, y1 + 6, sc))); const f = ww('newest frame');
    arr([f + 8, y1], [f + 38, y1]);
    const m = boxed('MTR worker', f + 44, y1); arr([m.r + 6, y1], [m.r + 40, y1]);
    const c = boxed('cache (TTL)', m.r + 46, y1);
    const pubX = c.x + c.w / 2 - (ww('publish') + 2 * pd) / 2;
    arr([c.x + c.w / 2, c.b + 6], [c.x + c.w / 2, y2 - bh / 2 - 6]);
    ops.push(pencil(lab('fresh path?', c.x + c.w / 2 + 12, (c.b + y2 - bh / 2) / 2 + 6, sc)));
    const cv = 'constant velocity', cvw = ww(cv), cvx = Math.max(0, pubX - 44 - cvw);
    ops.push(pencil(lab(cv, cvx, y2 + 6, sc))); arr([cvx + cvw + 8, y2], [pubX - 6, y2]);
    const p = boxed('publish', pubX, y2); arr([p.r + 6, y2], [p.r + 40, y2]);
    ops.push(pencil(lab('planner', p.r + 48, y2 + 6, sc)), pencil(lab('every 100 ms', p.x - 2, p.b + 26, sc)));
    every = [p.x - 2, p.b + 26, ww('every 100 ms')];
    H = y2 + 60;
  } else {
    const x = 6, dy = 62; let y = 18;
    ops.push(pencil(lab('newest frame', x, y + 6, sc))); arr([x + 30, y + 12], [x + 30, y + dy - bh / 2 - 6]); y += dy;
    const m = boxed('MTR worker', x, y); arr([x + 30, m.b + 6], [x + 30, y + dy - bh / 2 - 6]); y += dy;
    const c = boxed('cache (TTL)', x, y), dq = dy + 14; arr([x + 30, c.b + 6], [x + 30, y + dq - bh / 2 - 6]);
    ops.push(pencil(lab('fresh path?', x + 42, c.b + 22, sc))); y += dq;
    const p = boxed('publish', x, y), cvx = p.r + 44;
    arr([cvx - 6, y], [p.r + 6, y]); ops.push(pencil(lab('constant velocity', cvx, y + 6, sc)));
    arr([x + 30, p.b + 6], [x + 30, y + dy - 22]); y += dy;
    ops.push(pencil(lab('planner', x, y + 2, sc)), pencil(lab('every 100 ms', x + 84, y + 2, sc)));
    every = [x + 84, y + 2, ww('every 100 ms')];
    H = y + 18;
  }
  pad.style.height = H + 'px';
  return Object.assign([{ note: 'pipeline' }, ...ops], { every, H });
}

// ---- the latest-frame rule: frames queue up while the model runs, only the newest is taken, the rest dropped
export function queueOps(x0, y0, sc = 0.8) {
  const bw = 34, bh = 26, gap = 10, ops = [{ note: 'pipeline' }];   // one block of working with the pipeline sketch
  for (let i = 0; i < 3; i++) {
    const x = x0 + i * (bw + gap);
    ops.push(pencil(frame(x, y0, x + bw, y0 + bh)));
    if (i < 2) ops.push(pencil([line('q3', [x + 5, y0 + 4], [x + bw - 5, y0 + bh - 4], { cap: .6, dur: 90 })[0], line('q9', [x + bw - 5, y0 + 4], [x + 5, y0 + bh - 4], { cap: .6, dur: 90 })[0]]));
  }
  const xn = x0 + 2 * (bw + gap);
  ops.push(pencil(lab('dropped', x0, y0 + bh + 24, sc)), pencil(arrow([xn + bw / 2, y0 + bh + 6], [xn + bw / 2, y0 + bh + 40], { head: 6, names: ['q5', 'q7', 'q11'] })),
    pencil(lab('newest', xn - 8, y0 + bh + 62, sc)));
  return ops;
}

// ---- float32 near 4.8e6 m: the representable values sit 0.5 m apart, so y snaps to the nearest one
export function gridOps(x0, y0, w, sc = 0.8) {
  const n = 5, dx = w / (n - 1), ops = [{ note: 'f32' }];
  ops.push(pencil(line('q3', [x0, y0], [x0 + w, y0 + 1], { cap: 1 })));
  for (let i = 0; i < n; i++) ops.push(pencil(line(['q5', 'q9', 'q10', 'q12', 'q2'][i], [x0 + i * dx, y0 - 7], [x0 + i * dx + .5, y0 + 7], { cap: .4, dur: 70 })));
  ops.push(pencil(lab('0.5 m', x0 + dx + 4, y0 + 30, sc)));
  ops.push(pencil(line('q4', [x0 + dx, y0 + 14], [x0 + 2 * dx, y0 + 14], { cap: .5, dur: 100 })));
  const py = x0 + 2.38 * dx;   // a value between two floats, and where it lands
  ops.push(pencil(ring('circle13', py, y0 - 16, 6, 6)), pencil(arrow([py, y0 - 10], [x0 + 2 * dx + 2, y0 - 2], { head: 5, names: ['q6', 'q8', 'q10'] })));
  return ops;
}

// ---- the peel: a flap lifted at one end, tearing along a seam
export function peelOps(x0, y0, sc = 0.8) {
  const ops = [{ note: 'peel' }], r = 34, cx = x0 + r + 4, cy = y0 + r + 4;
  ops.push(pencil(ring('circle21', cx, cy, 2 * r, 2 * r, -4)));
  const seam = [];   // the seam: short strokes zigzagging across the fruit
  for (let i = 0; i < 6; i++) { const a = -0.9 + i * 0.32, b = a + 0.32, rr = i % 2 ? r * .55 : r * .75; seam.push(line(['q1', 'q4', 'q8', 'q11', 'q13', 'q14'][i], [cx + Math.cos(a) * r * .65, cy + Math.sin(a) * r * .65], [cx + Math.cos(b) * rr, cy + Math.sin(b) * rr], { cap: .4, dur: 70 })[0]); }
  ops.push(pencil(seam));
  ops.push(pencil(arrow([cx + r * .7, cy - r * .7], [cx + r + 30, cy - r - 14], { head: 7, names: ['q2', 'q6', 'q9'] })));
  ops.push(pencil(lab('pull', cx + r + 16, cy - r - 24, sc)), pencil(lab('seam', cx + r + 10, cy + 14, sc)));
  return ops;
}

// ---- the steering replay: the segment is fingerprinted, the fingerprint looks up a sequence optimised offline, which is
// replayed as the steering. One line (fingerprint -> [lookup] -> steer), scaled down to fit maxW, so it stays one line
// high in the margin and clear of the jerk note below it
export function lookupOps(x0, y0, sc = 0.8, maxW = 290) {
  const need = s => wordWidth('fingerprint', s) + wordWidth('lookup', s) + wordWidth('steer', s) + 16 + 2 * 40;
  sc = Math.max(0.56, Math.min(sc, sc * maxW / need(sc)));
  const ops = [{ note: 'replay' }], fw = wordWidth('fingerprint', sc), k = sc / 0.8;
  ops.push(pencil(lab('fingerprint', x0, y0, sc)), pencil(arrow([x0 + fw + 6, y0 - 6 * k], [x0 + fw + 34, y0 - 6 * k], { head: 6, names: ['q3', 'q5', 'q7'] })));
  const lx = x0 + fw + 40, lw = wordWidth('lookup', sc) + 16;
  ops.push(pencil(frame(lx, y0 - 22 * k, lx + lw, y0 + 8 * k)), pencil(lab('lookup', lx + 8, y0, sc)));
  ops.push(pencil(arrow([lx + lw + 6, y0 - 6 * k], [lx + lw + 34, y0 - 6 * k], { head: 6, names: ['q9', 'q10', 'q12'] })), pencil(lab('steer', lx + lw + 40, y0, sc)));
  return ops;
}

// ---- the sensors from above, where the model puts them (data/car.json; README "Sketches")
export function layoutOps(x0, y0, w, sc = 0.72) {
  const k = w / 4.6, X = x => x0 + (x + 1.75) * k, Y = y => y0 + (1.4 - y) * k, ops = [{ note: 'layout' }];
  ops.push(pencil(frame(X(-1.57), Y(1.19), X(2.57), Y(-0.59))));                              // the body, from above
  ops.push(pencil(ring('circle13', X(-0.15), Y(0.30), 12, 12)), pencil(ring('circle21', X(1.25), Y(1.285), 8, 8)), pencil(ring('circle13', X(1.25), Y(-0.685), 8, 8)));
  ops.push(pencil(ring('circle21', X(-1.25), Y(0.6), 7, 7)));   // GNSS antenna, a small ring like the other sensors
  // both mirror lidars labelled (the one network sample of the phrase, written twice: one above the body, one below)
  ops.push(pencil(lab('roof lidar', X(-0.15) + 12, Y(0.30) + 5, sc)), pencil(lab('mirror lidar', X(1.25) - 24, Y(1.285) - 12, sc)),
    pencil(lab('mirror lidar', X(1.25) - 70, Y(-0.685) + 22, sc)), pencil(lab('GNSS', X(-1.25) + 10, Y(0.6) + 5, sc)));
  ops.push(pencil(arrow([X(2.57) + 8, Y(0.30)], [X(2.57) + 36, Y(0.30)], { head: 6, names: ['q2', 'q4', 'q6'] })), pencil(lab('forward', X(2.57) - 6, Y(-0.59) + 26, sc)));
  return ops;
}

// ---- for the road strip: a Quick, Draw! drawing in pencil
export const doodleOps = (name, cx, cy, size) => pencil(doodle(name, cx, cy, size));
