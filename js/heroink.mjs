// Fig. 1's pencil, anchored in the lidar frame's own 3-D space, so it turns with the cloud when the camera
// drifts or the reader drags. The working is the real geometry (README, "Fig. 1"): the roof lidar sits
// h = 2.11 m above the road at (-0.15, 0.30) in this frame, its lowest beam points 25 deg down, so it meets
// flat road on a circle of r = h / tan 25 = 4.5 m round the sensor.
// World strokes (the height, the ring, the radius, the beam, a level tick) are people's Quick, Draw! lines and
// circle lifted into 3-D; the labels are the network's handwriting, drawn flat to the screen at 3-D anchor
// points. Every frame the hero hands over its projection; strokes are re-inked from the projected points,
// written on in order, and an in-plane stroke fades as it turns edge-on to the reader.
import { line, ring, formula, strokePath, still, freeSpot, overlap, crosses, leader } from './ink.mjs';

const NS = 'http://www.w3.org/2000/svg';
const GROUND = -1.76, SENSOR = [-0.15, 0.30, 0.35], H = SENSOR[2] - GROUND;   // 2.11 m
const R = H / Math.tan(25 * Math.PI / 180);                                     // 4.525 m
const U = 50;                        // 2-D units per metre when a person's line is lifted into 3-D
const GAP = 200;                     // ms between strokes of different ops, as in play()
const MAX_MS = 3000;                 // the whole working writes in at most this long
const W = (k) => ({ w: k }), O = (op) => ({ op });
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// a person's line (ink.line, laid along the x axis) mapped onto the 3-D segment a->b, its wobble along `side`
function line3(name, a, b, side, o = {}) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * U;
  const [st] = line(name, [0, 0], [L, 0], { cap: 1.5, ...o });
  return { ...st, P: st.pts.map(([x, y, t]) => [0, 1, 2].map(k => a[k] + (b[k] - a[k]) * x / L + side[k] * y / U).concat(t)) };
}

// the 4.5 m ring on the road, a person's circle: the hero's working and the intro share this one stroke
function ring3() {
  const [rs] = ring('circle13', 0, 0, 2 * R * U, 2 * R * U, 0);
  return { ...rs, P: rs.pts.map(([x, y, t]) => [SENSOR[0] + x / U, SENSOR[1] + y / U, GROUND, t]), fade: 'ground' };
}
// the intro's plan sketch (js/main.mjs, [intro]): Eve's footprint (the hero's, -0.9 to 3.3 m by 1.8 m) as four
// construction lines run past the corners, a centre mark on the roof lidar, then the ring round it. Times are fixed
// here, in ms, so it writes fast.
export function introStrokes() {
  const z = GROUND, o = 0.35, retime = (st, t0, ms) => { const T = st.P.at(-1)[3] || 1; return { ...st, P: st.P.map(q => [q[0], q[1], q[2], t0 + q[3] / T * ms]) }; };
  const L = (n, a, b) => { const d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d); return line3(n, a, b, [-d[1] / l, d[0] / l, 0], { cap: .5, wobble: .7 }); };
  const box = [L('q1', [-0.9 - o, -0.9, z], [3.3 + o, -0.9, z]), L('q4', [3.3, -0.9 - o, z], [3.3, 0.9 + o, z]),
    L('q6', [3.3 + o, 0.9, z], [-0.9 - o, 0.9, z]), L('q8', [-0.9, 0.9 + o, z], [-0.9, -0.9 - o, z])];
  const [sx, sy] = SENSOR, c = 0.45, mark = [L('q10', [sx - c, sy, z], [sx + c, sy, z]), L('q9', [sx, sy + c, z], [sx, sy - c, z])];   // a centre mark on the roof lidar
  return [...box.map(st => ({ ...retime(st, 0, 55), part: 'box' })), ...mark.map(st => ({ ...retime(st, 0, 30), part: 'box' })), { ...retime(ring3(), 30, 270), part: 'ring' }];
}

// labels keep clear of the car, the type over the figure, the pencil's lines, the plot's edges and each other
const inside = (q, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > q[1]) !== (yj > q[1]) && q[0] < (xj - xi) * (q[1] - yi) / (yj - yi) + xi) c = !c; } return c; };
function hull(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = q => { const h = []; for (const x of q) { while (h.length > 1 && cr(h.at(-2), h.at(-1), x) <= 0) h.pop(); h.push(x); } h.pop(); return h; };
  return [...half(p), ...half(p.slice().reverse())];
}
export function heroInk(plot, h, { scale = 1, ringDone = false } = {}) {
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'ink'); svg.setAttribute('aria-hidden', 'true');
  const halo = document.createElementNS(NS, 'g'); halo.setAttribute('class', 'halo');
  const g = document.createElementNS(NS, 'g'); g.setAttribute('class', 'note'); g.dataset.note = 'hero';
  svg.append(halo, g); plot.append(svg);
  let strokes = null, t0 = 0;

  // built on the first frame: the triangle stands 50 deg off the opening view, on whichever side lands further from
  // the car (so the beam crosses open road, not the car), and the drift turns it slowly
  function build(project, eye, target) {
    const camAz = Math.atan2(eye[1] - target[1], eye[0] - target[0]);
    const foot = [SENSOR[0], SENSOR[1], GROUND], CAR = [1.2, 0];
    const at = az => [foot[0] + R * Math.cos(az), foot[1] + R * Math.sin(az), GROUND];
    const side = [camAz + 0.87, camAz - 0.87].sort((a, b) => { const A = at(a), B = at(b); return Math.hypot(B[0] - CAR[0], B[1] - CAR[1]) - Math.hypot(A[0] - CAR[0], A[1] - CAR[1]); })[0];
    const dir = [Math.cos(side), Math.sin(side), 0], land = at(side);
    const nrm = [-dir[1], dir[0], 0], up = [0, 0, 1];
    const lvl = [SENSOR[0] + 1.2 * dir[0], SENSOR[1] + 1.2 * dir[1], SENSOR[2]];
    const mid = (a, b, f = .5) => a.map((v, k) => v + (b[k] - v) * f);
    // the top of the VLP-32C's fan: its highest beam points 15 deg up (README, Fig. 1: -25 to +15 deg)
    const top15 = [0, 1, 2].map(k => SENSOR[k] + 3.6 * (Math.cos(15 * Math.PI / 180) * dir[k] + Math.sin(15 * Math.PI / 180) * up[k]));
    // the wall to the left, measured in this frame: 5,320 returns 0.4 to 2.3 m up along x = 1 to 12 m, median
    // y = 5.82 m, so 5.5 m from the roof lidar's line (README, "Fig. 1, the wall"); a dimension line on the road
    // at x = 8 m, clear of the triangle, with end ticks
    const WALL = 5.82, wx = 8.0, a0 = [wx, SENSOR[1], GROUND], a1 = [wx, WALL, GROUND];
    const P2 = p => project(p).slice(0, 2);

    // labels: lines of working [tokens, x, y, scale] at a 3-D anchor, kept at a free spot near it (solve(), below),
    // preferring the screen direction ang(P2); `lead` adds a pencil leader, re-drawn each frame from label to anchor
    const labs = [];
    // `fade`: the label fades with the strokes it names ('plane': the triangle, 'ground': the road), so turning the view
    // never leaves a label without its lines
    const label = (rows, anchor, ang, name, { lead = false, gaps = [5, 14, 26, 42, 62], fade = 'plane' } = {}) => {
      const st = rows[0].pts ? rows : rows.flatMap(([tok, x, y, k]) => formula(tok, x, y, { scale: k, rot: 0 }));   // lines of working, or ready strokes
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const s of st) for (const [x, y] of s.pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const L = { name, anchor, ang, gaps, b: [x0, y0, x1, y1], dx: 0, dy: 0, tx: 0, ty: 0 }; labs.push(L);
      const out = st.map(s => ({ ...s, lab: L, label: name, fade }));
      if (lead) out.unshift({ ...line('q4', [0, 0], [40, 0], { cap: .6, wobble: .4, size: 1.5, dur: 160 })[0], lead: L, fade });   // its timing; the shape is leader()'s
      return out;
    };
    const towards = (a, b) => P2 => { const [x0, y0] = P2(a), [x1, y1] = P2(b); return Math.atan2(y1 - y0, x1 - x0); };
    const right = project(land)[0] > project(SENSOR)[0];   // the triangle's side, as it projects in the opening view

    // most constrained first: the sensor's callout sits over open road away from the triangle, with a leader
    const callout = label([[[W('roof lidar')], 0, 0, scale * .8], [[W('h'), O('='), W('2.11 m')], 0, 30 * scale, scale * .9]],
      [-0.15, 0.30, 0.55], () => (right ? -2.4 : -0.75), 'roof lidar', { lead: true, gaps: [26, 40, 56, 76] });
    const deg25 = label([[[W('25'), O('°')], 0, 0, scale * .72]], mid(SENSOR, land, 0.3), towards(SENSOR, mid(lvl, land, 0.25)), '25');
    const rlab = label([[[W('r'), O('='), W('h#2'), O('/'), W('tan 25'), O('°')], 0, 0, scale], [[O('='), W('4.5 m')], 18 * scale, 28 * scale, scale]], land, towards(foot, land), 'r');
    const deg15 = label([[[W('+15'), O('°')], 0, 0, scale * .72]], top15, towards(SENSOR, top15), '+15');
    const dim = label([[[W('5.5 m')], 0, 0, scale * .8]], mid(a0, a1), P2 => towards(a1, a0)(P2) - Math.PI / 2, '5.5 m', { fade: 'ground' });
    const wall = label([[[W('wall')], 0, 0, scale * .72]], a1, towards(a0, a1), 'wall', { fade: 'ground' });

    // each label's spot, kept clear of the car, the type over the figure, the pencil's lines, the plot's edges and the
    // other labels. With `all` every label is placed afresh; otherwise only one whose spot has gone bad as the view
    // turned moves (the frames then ease it there), so the labels stay put while they can
    const rp = ring3().P.filter((q, i, P) => i % Math.ceil(P.length / 32) === 0).map(q => q.slice(0, 3));   // the ring, as 32 chords
    const lines = [[SENSOR, foot], [foot, land], [SENSOR, land], [SENSOR, lvl], [SENSOR, top15], [a0, a1]], chords = rp.slice(1).map((q, i) => [rp[i], q]);
    const solve = (project, all) => {
      const P2 = p => project(p).slice(0, 2), pr = plot.getBoundingClientRect(), Wp = pr.width, Hp = pr.height;
      const car = hull([-0.95, 3.35].flatMap(x => [-1.0, 1.0].flatMap(y => [GROUND, 0.25].map(z => P2([x, y, z])))).concat([P2([-0.15, 0.3, 0.6])]));
      const type = [...document.querySelectorAll('.masthead .intro > *, .hero figcaption')].map(el => { const r = el.getBoundingClientRect(); return [r.left - pr.left - 18, r.top - pr.top - 10, r.right - pr.left + 18, r.bottom - pr.top + 10]; });
      const segs = lines.map(([a, b]) => [P2(a), P2(b)]), ringSegs = chords.map(([a, b]) => [P2(a), P2(b)]), placed = [];
      for (const L of labs) {
        const [ax, ay] = P2(L.anchor), w = L.b[2] - L.b[0], hh = L.b[3] - L.b[1];
        const bad = (r, m = 5) => {
          const pad = [r[0] - m, r[1] - m, r[2] + m, r[3] + m];
          let n = 0;
          for (let u = 0; u <= 4; u++) for (let v = 0; v <= 2; v++) if (inside([pad[0] + (pad[2] - pad[0]) * u / 4, pad[1] + (pad[3] - pad[1]) * v / 2], car)) n += 1;
          for (const q of [...type, ...placed]) n += overlap(pad, q) / 40;
          for (const sg of segs) if (crosses(pad, sg)) n += 2;
          for (const sg of ringSegs) if (crosses(r, sg)) n += .3;   // crossing the ring is a lesser fault (the r label sits on it)
          return n + (w * hh - overlap(r, [8, 8, Wp - 8, Hp - 8])) / 20;
        };
        const at = () => [ax + L.tx + L.b[0], ay + L.ty + L.b[1], ax + L.tx + L.b[2], ay + L.ty + L.b[3]];
        // hysteresis: while the view moves, a label leaves its spot only for a real fault (over 1: a line through it, the car
        // or another label under it; not the ring under r or a corner past the edge), for a spot at most half as bad, and
        // only when that holds on two checks running (about 0.7 s), so near-equal spots can't trade places every check.
        // Placing afresh and reduced motion (each turn a jump) move at once.
        const now = all ? Infinity : bad(at()), calm = !all && !still;
        let next = null;
        // a move picks a spot that is also clear by a wider margin, so the next few degrees of turn don't spoil it again
        if (now > (calm ? 1 : 0)) { const { r } = freeSpot(w, hh, ax, ay, L.ang(P2), calm ? q => bad(q) + bad(q, 16) : bad, L.gaps); if (bad(r) < (calm ? now / 2 : now)) next = r; }
        L.strikes = next ? (L.strikes || 0) + 1 : 0;
        if (next && (!calm || L.strikes >= 2)) { L.tx = next[0] - L.b[0] - ax; L.ty = next[1] - L.b[1] - ay; L.strikes = 0; }
        const r = at(); placed.push([r[0] - 4, r[1] - 4, r[2] + 4, r[3] + 4]);
        if (all) { L.dx = L.tx; L.dy = L.ty; }
      }
    };
    solve(project, true); svg.labs = labs;   // tools/check.cjs reads the labels' offsets as the view turns

    // ops in writing order; each is a list of strokes with times from 0
    const ops = [];
    ops.push([{ ...line3('q7', SENSOR, foot, nrm, { cap: .8 }), fade: 'plane' }]);                          // h, down to the road
    ops.push([{ ...ring3(), done: ringDone }]);                                                              // the ring on the road (the intro may have drawn it)
    ops.push([{ ...line3('q3', foot, land, up, { cap: 1.2 }), fade: 'plane' }]);                            // r, along the road
    ops.push([{ ...line3('q11', SENSOR, land, nrm, { cap: .8 }), fade: 'plane' }]);                         // the lowest beam
    ops.push([{ ...line3('q5', SENSOR, lvl, up, { cap: .5, wobble: .5 }), fade: 'plane' }]);                // level, for the angle
    ops.push(callout, deg25, rlab);
    // the check, in red after the working: where this frame's innermost ring really lies, 4.35 to 4.50 m out (README,
    // "Fig. 1": the lidar's 2.4 deg of pitch and the road's shape spread it), a bracket across the radius, then a tick
    const on = (d, l) => [foot[0] + d * dir[0] + l * nrm[0], foot[1] + d * dir[1] + l * nrm[1], GROUND];
    const red = st => ({ ...st, tool: 'pen', fade: 'ground' });
    ops.push([red(line3('q13', on(4.35, -.3), on(4.35, .45), dir, { cap: .3, dur: 80 }))], [red(line3('q14', on(4.50, -.3), on(4.50, .45), dir, { cap: .3, dur: 80 }))],
      [red(line3('q15', on(4.35, .45), on(4.50, .45), nrm, { cap: .2, dur: 50 }))]);
    const [t1] = line('q0', [0, 0], [6, 7], { cap: .4, wobble: .4, size: 2, dur: 70 }), [t2] = line('q12', [6, 7], [19, -9], { cap: .5, wobble: .4, size: 2, dur: 110 });
    t2.pts = t2.pts.map(([x, y, t]) => [x, y, t + 90]);
    ops.push(label([t1, t2].map(red), on(4.42, .9), towards(on(4.42, 0), on(4.42, 1)), 'check', { gaps: [4, 10, 18, 28], fade: 'ground' }).map(red));
    ops.push([{ ...line3('q2', SENSOR, top15, nrm, { cap: .6 }), fade: 'plane' }], deg15);
    ops.push([{ ...line3('q12', a0, a1, [1, 0, 0], { cap: .6, wobble: .5 }), fade: 'ground' }]);
    ops.push([{ ...line3('q9', [wx - .35, SENSOR[1], GROUND], [wx + .35, SENSOR[1], GROUND], [0, 1, 0], { cap: .3, dur: 90 }), fade: 'ground' },
      { ...line3('q10', [wx - .35, WALL, GROUND], [wx + .35, WALL, GROUND], [0, 1, 0], { cap: .3, dur: 90 }), fade: 'ground' }]);
    ops.push(dim, wall);
    // one clock: each op starts GAP after the previous one ends; pencil writes 1.35x faster than the pen (ink.mjs)
    let t = 0; const out = [];
    for (const op of ops) {
      if (op[0].done) { for (const s of op) { s.T = s.P.map(() => -1); out.push(s); } continue; }
      for (const s of op) { s.T = (s.P ? s.P.map(q => q[3]) : s.pts.map(q => q[2])).map(u => u / 1.35 + t); out.push(s); }
      t = Math.max(...op.map(s => s.T.at(-1))) + GAP;
    }
    if (t > MAX_MS) for (const s of out) s.T = s.T.map(u => u < 0 ? u : u * MAX_MS / t);   // a lot of working writes faster: 3 s in all
    for (const s of out) {
      s.ink = document.createElementNS(NS, 'path'); s.ink.setAttribute('class', s.tool || 'pencil'); g.append(s.ink);
      if (s.label) s.ink.dataset.label = s.label;   // tools/check.cjs: labels must not overlap each other or the car
      s.halo = document.createElementNS(NS, 'path'); halo.append(s.halo);
    }
    return { out, nrm, labs, solve };
  }

  let geo = null, frames = 0, last = 0;
  h.onFrame((project, eye, target) => {
    if (!geo) { geo = build(project, eye, target); strokes = geo.out; t0 = performance.now(); }
    else if (++frames % 20 === 0 || still) geo.solve(project, false);   // the view has turned: re-place any label whose spot went bad
    // a label glides to a new spot on a critically damped spring (the smooth-damp step, 0.35 s): it starts and stops
    // without a jolt; between moves it rides rigidly with its anchor
    const tn = performance.now(), dt = Math.min(.05, (tn - (last || tn)) / 1000), wd = 2 / .35, x = wd * dt, e = 1 / (1 + x + .48 * x * x + .235 * x * x * x); last = tn;
    for (const L of geo.labs) {
      [L.ax, L.ay] = project(L.anchor);
      for (const [d, t, v] of [['dx', 'tx', 'vx'], ['dy', 'ty', 'vy']]) {
        if (still) { L[d] = L[t]; L[v] = 0; continue; }
        const c = L[d] - L[t], k = ((L[v] || 0) + wd * c) * dt; L[v] = ((L[v] || 0) - wd * k) * e; L[d] = L[t] + (c + k) * e;
      }
    }
    const clock = still ? Infinity : performance.now() - t0;
    const v = target.map((x, k) => x - eye[k]), vl = Math.hypot(...v), vn = v.map(x => x / vl);
    const vis = { plane: Math.abs(vn[0] * geo.nrm[0] + vn[1] * geo.nrm[1]), ground: Math.abs(vn[2]) };
    for (const s of strokes) {
      const T = s.T;
      if (clock < T[0]) { s.ink.setAttribute('d', ''); s.halo.setAttribute('d', ''); continue; }
      let n = T.findIndex(u => u > clock); if (n === -1) n = T.length;
      let pts;
      if (s.P) {
        pts = s.P.slice(0, Math.max(1, n)).map(q => project(q));
        if (pts.some(p => p[2] <= 0)) { s.ink.setAttribute('d', ''); s.halo.setAttribute('d', ''); continue; }
      } else {
        const L = s.lab || s.lead, [ax, ay, aw] = project(L.anchor);
        // the leader hides only when its label's spot is right at the anchor, not while the label glides past it
        const at = (x, y) => [ax + x + L.b[0], ay + y + L.b[1], ax + x + L.b[2], ay + y + L.b[3]];
        const ld = s.lead && leader(at(L.dx, L.dy), ax, ay, 'q4', leader(at(L.tx, L.ty), ax, ay) ? 9 : 20);
        if (aw <= 0 || (s.lead && !ld)) { s.ink.setAttribute('d', ''); s.halo.setAttribute('d', ''); continue; }
        pts = (ld ? ld[0].pts : s.pts.map(([x, y]) => [ax + L.dx + x, ay + L.dy + y])).slice(0, Math.max(1, n));
      }
      const d = strokePath(pts.map(p => [p[0], p[1]]), n === T.length, s.size, T.length, s.tool || 'pencil');
      const a = s.fade ? smooth(0.12, 0.32, vis[s.fade]).toFixed(2) : '1';
      s.ink.setAttribute('d', d); s.halo.setAttribute('d', d); s.ink.style.opacity = s.halo.style.opacity = a;
    }
  });
  return svg;
}
