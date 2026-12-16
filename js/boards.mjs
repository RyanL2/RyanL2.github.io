// [whiteboards] One pencil board per project page (README, "Whiteboards"): how the project got from its first attempt to its
// result, drawn, not listed. Options that lost are struck in red with a short reason; the result is ringed. Every number
// is a small typeset tag (Plex Mono, grey) that the drawing points at, never handwriting. Sources are in README and
// CHANGES. Each node is a function that draws in its own units at (ox, oy) and scale s; the board lays the nodes out
// in rows at a desktop width and as one column on a phone, joins them with pencil arrows and draws them in one sweep.
// A node that a figure lower on the page settles is a link: hovering or focusing it lights that figure's caption.
import { word, line, ring, arrow, frame, doodle, wordWidth, pencil, pen, play, bounds, still } from './ink.mjs';
import { optimum, costOf } from './figures.mjs';

const NS = 'http://www.w3.org/2000/svg', CH = 6.6, TH = 13, WS = 1.22;   // WS: the board's hand, a little larger than the margin's   // a tag's character width and height at 11 px (Plex Mono)
let qn = 0, wn = 0; const q = () => 'q' + (qn++ % 16);                 // a different person's line for each straight stroke

// ---------- a node's drawing context: local units, mapped to px by (ox, oy, s)
function ctx(ox, oy, s, mini = false) {
  const X = x => ox + x * s, Y = y => oy + y * s, ops = [], tags = [];
  const P = st => { ops.push(pencil(st)); return st; }, R = st => { ops.push(pen(st)); return st; };
  // a free curve through local points, at a hand's speed, with a slight low wobble so it is not a plotter line
  const crv = (pts, { size = 1.6, ms = 2.4, wob = .5 } = {}) => {
    const out = []; let t = 0, prev = null;
    const seed = pts.length * 7.3 + pts[0][0];
    pts.forEach(([x, y], i) => {
      const px = X(x) + Math.sin(i * .9 + seed) * wob, py = Y(y) + Math.cos(i * .7 + seed) * wob;
      if (prev) t += Math.hypot(px - prev[0], py - prev[1]) * ms;
      out.push([px, py, t]); prev = [px, py];
    });
    return [{ pts: out, size }];
  };
  // strokes are labelled (word, ring, strike) so check.cjs can keep a ring off its word and words off each other
  const lab = (st, label) => { if (label === 'word') label += ':' + wn++; for (const z of st) z.label = label; return st; };
  const c = {
    s, ops, tags, X, Y, mini,
    // a sampled word, baseline-left at (x, y); returns its width in local units
    w(key, x, y, { sc = .62, rot = -1.2, red = false } = {}) { (red ? R : P)(lab(word(key, X(x), Y(y), { scale: sc * WS * s, rot }), 'word')); return wordWidth(key, sc * WS); },
    // a word with a ring round its real ink (not a guessed box), so the ring never cuts a letter
    ringed(key, x, y, o = {}, { rot = -4, red = false } = {}) {
      const st = word(key, X(x), Y(y), { scale: (o.sc ?? .62) * WS * s, rot: o.rot ?? -1.2 }); (o.red ? R : P)(lab(st, 'word'));
      const b = bounds([st]), bw = (b.x1 - b.x0) / s, bh = (b.y1 - b.y0) / s;
      c.ring((b.x0 + b.x1) / 2 / s - ox / s, (b.y0 + b.y1) / 2 / s - oy / s, bw * 1.2 + 26, bh * 1.3 + 20, { rot, red });
      return { x0: (b.x0 - ox) / s, y0: (b.y0 - oy) / s, x1: (b.x1 - ox) / s, y1: (b.y1 - oy) / s };
    },
    ww: (key, sc = .62) => wordWidth(key, sc * WS),
    tw: t => t.length * CH / s,   // a tag's width in local units (tags keep their size when the drawing scales)
    curve(pts, o = {}) { return (o.red ? R : P)(crv(pts, o)); },
    // a polyline that keeps its corners: points every 2 units, so the ink's smoothing cannot round them off
    poly(pts, o = {}) { const d = []; pts.forEach((p, i) => { if (!i) return d.push(p); const [a, b] = [pts[i - 1], p], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2)); for (let k = 1; k <= n; k++) d.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); }); return c.curve(d, o); },
    fn(f, x0, x1, o = {}) { const n = Math.max(8, Math.round(Math.abs(x1 - x0) / 3)), pts = []; for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; pts.push([x, f(x)]); } return c.curve(pts, o); },
    line(a, b, { red = false, wobble = .6, size = 1.6, cap = 1.2 } = {}) { return (red ? R : P)(line(q(), [X(a[0]), Y(a[1])], [X(b[0]), Y(b[1])], { wobble, cap, size })); },
    arrow(a, b, { head = 7, red = false } = {}) { return (red ? R : P)(arrow([X(a[0]), Y(a[1])], [X(b[0]), Y(b[1])], { head: head * Math.min(1, s), names: [q(), q(), q()] })); },
    ring(cx, cy, w, h, { rot = -4, red = false } = {}) { return (red ? R : P)(lab(ring('circle21', X(cx), Y(cy), w * s, h * s, rot), 'ring')); },
    small(cx, cy, r) { return P(ring('circle13', X(cx), Y(cy), 2 * r * s, 2 * r * s, 0)); },
    box(x0, y0, x1, y1) { return P(frame(X(x0), Y(y0), X(x1), Y(y1), { names: [q(), q(), q(), q()], size: 1.5 })); },
    dot(x, y, { red = false } = {}) { return (red ? R : P)([{ size: 3.4, pts: [[X(x) - .6, Y(y), 0], [X(x) + .6, Y(y) + .3, 18]] }]); },
    tick(x, y, k = 1.7) { return c.curve([[x, y], [x + 3 * k, y + 4 * k], [x + 10 * k, y - 6 * k]], { size: 1.7, wob: .2 }); },
    // a red strike from a to b (through a word or a drawing)
    strike(a, b) { return R(lab(line(q(), [X(a[0]), Y(a[1])], [X(b[0]), Y(b[1])], { wobble: 1.4, cap: 2, size: 2 }), 'strike')); },
    dash(a, b, { on = 6, off = 5, red = false } = {}) {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, st = [];
      for (let d = 0; d < L - 1; d += on + off) { const e = Math.min(L, d + on); st.push(...crv([[a[0] + ux * d, a[1] + uy * d], [a[0] + ux * e, a[1] + uy * e]], { size: 1.4, wob: .1 })); }
      let t = 0; for (const z of st) { const d = z.pts[0][2]; z.pts = z.pts.map(([x, y, u]) => [x, y, u - d + t]); t = z.pts.at(-1)[2] + 25; }
      return (red ? R : P)(st);
    },
    // parallel hatching inside the quadrilateral strip x0..x1, y0..y1, at 45 deg
    hatch(x0, y0, x1, y1, gap = 6) {
      const st = [];
      for (let k = x0 + y0 + gap; k < x1 + y1; k += gap) {   // the line x + y = k, clipped to the box
        const xa = Math.max(x0, k - y1), xb = Math.min(x1, k - y0);
        if (xb - xa > 1) st.push(...crv([[xa, k - xa], [xb, k - xb]], { size: 1.1, wob: .1 }));
      }
      let t = 0; for (const z of st) { const d = z.pts[0][2]; z.pts = z.pts.map(([x, y, u]) => [x, y, u - d + t]); t = z.pts.at(-1)[2] + 15; }
      return P(st);
    },
    // a typeset tag: text at local (x, y), its vertical middle on y; a: 'l' left edge, 'm' centre, 'r' right edge
    tag(t, x, y, a = 'l', o = {}) { if (!mini) tags.push({ t, x: X(x), y: Y(y), a, ...o }); },
    // tags as lines under each other, at least a tag's height apart at any scale; returns the y after the last
    lines(ts, x, y, a = 'l') { const d = Math.max(16, (TH + 3) / s); ts.forEach((t, i) => c.tag(t, x, y + i * d, a)); return y + ts.length * d; },
    em: k => k / s,   // k px in local units (a gap that must hold at any scale, since tags do not scale)
  };
  return c;
}
const tagBox = g => { const w = g.t.length * CH, x0 = g.a === 'm' ? g.x - w / 2 : g.a === 'r' ? g.x - w : g.x; return [x0, g.y - TH / 2, x0 + w, g.y + TH / 2]; };
function boxOf(c) {
  const b = bounds(c.ops); let [x0, y0, x1, y1] = [b.x0, b.y0, b.x1, b.y1];
  for (const g of c.tags) { const r = tagBox(g); x0 = Math.min(x0, r[0]); y0 = Math.min(y0, r[1]); x1 = Math.max(x1, r[2]); y1 = Math.max(y1, r[3]); }
  return [x0, y0, x1, y1];
}

// ---------- the nodes. Units: about a desktop pixel at s = 1. Sources: README, "Whiteboards"

// §4 comma.ai --------------------------------------------------------------------------------------------------------
// the first attempt: gradient descent through a differentiable stand-in for the simulator; on the real cost every
// step went up (100 -> 525 at lr 0.001, 100 -> 2295 at lr 0.01). A hill, an arrow climbing it, struck
function gradientHill(c) {
  c.w('gradient', 0, 20);
  const f = x => 126 - 70 * Math.exp(-(((x - 82) / 34) ** 2));
  c.fn(f, 0, 164);
  c.arrow([30, 110], [70, 64], { head: 8 });
  c.strike([22, 42], [150, 128]);
  c.w('uphill', 46, 162, { red: true });
  c.tag('100 → 525', 112, 150); c.tag('100 → 2295', 112, 166);
}
// the rollout is a pure function of the simulator's picks (the article's word for its sampled tokens): optimise them
// offline against the real simulator
function tokens(c) {
  let r = 7;
  for (let i = 0; i < 17; i++) { r = (r * 37 + 11) % 97; const h = 14 + (r % 29); c.line([i * 6.5, 96], [i * 6.5 + .3, 96 - h], { wobble: .25, cap: .5, size: 1.4 }); }
  c.w('picks', 0, 126);
  c.tag('400 × 1,024', 0, 146);
  c.lines(['seed fixed: search', 'them offline'], 0, 164);   // why they mattered (writeup, "The pivot")
}
// a wide-first step schedule, tested against two rules written first: one segment went over the limit (seg. 72); its red word, "over the cap", is the original pen sample
function rulesNoShip(c) {
  c.w('rules', 0, 24);
  c.box(0, 34, 110, 92);
  c.tag('1 mean −2%', 8, 52); c.tag('2 max +1.0', 8, 74);
  c.arrow([118, 63], [154, 63], { head: 6 });
  c.dash([160, 48], [232, 48], { on: 4, off: 4 });
  for (const [x, y] of [[166, 70], [176, 80], [186, 64], [196, 86], [206, 72], [216, 82], [226, 66]]) c.dot(x, y);
  c.dot(206, 36);
  c.ring(206, 36, 22, 20, { red: true });
  c.tag('+1.08', 221, 24);
  c.w('over the cap', 132, 124, { red: true, sc: .6 });
}
// "stuck in a local minimum?" -> kicks out of the basin (basin hopping) never beat no kick: struck.
// The answer: not stuck, under-converged (one more descent changed 267 of 400 tokens)
function stuck(c) {
  c.w('stuck?', 0, 18);
  const f = x => 74 + 11 * Math.cos(2 * Math.PI * (x - 22) / 52);
  c.fn(f, 0, 152);
  c.curve([[74, 78], [88, 54], [102, 46], [116, 54], [126, 74]], { size: 1.4 });
  c.arrow([118, 60], [126, 76], { head: 5 });
  c.w('basin hop', 0, 112, { sc: .55 });
  c.strike([-4, 92], [156, 40]);
  c.w('no help', 86, 112, { red: true, sc: .55 });
  c.arrow([8, 124], [8, 146], { head: 6 });
  c.w('under-converged', 18, 150, { sc: .58 });
  c.tag('267 of 400 picks changed', 18, 158 + c.em(10));
}
// how many passes? projected mean cost after 3, 6, 12 and 24 passes: 7.97, 7.72, 7.69, 7.68; six is enough
function enough(c) {
  const ax = 30, by = 112, xs = [52, 94, 136, 178], vs = [7.97, 7.72, 7.69, 7.68], Yv = v => 100 - (v - 7.68) / .29 * 80;
  c.line([ax, 6], [ax, by], { wobble: .4 }); c.line([ax, by], [196, by], { wobble: .4 });
  c.curve(xs.map((x, i) => [x, Yv(vs[i])]), { size: 1, wob: .2 });
  xs.forEach((x, i) => c.dot(x, Yv(vs[i])));
  c.ring(xs[1], Yv(vs[1]) - 1, 24, 22);
  c.w('enough', 104, 66, { sc: .58 });
  ['3', '6', '12', '24'].forEach((t, i) => c.tag(t, xs[i], by + 12, 'm'));
  c.tag('passes', 196, by + 28, 'r');
  c.tag('7.97', ax - 6, Yv(7.97), 'r'); c.tag('7.68', ax - 6, Yv(7.68), 'r');
  c.tag('projected mean cost', ax - 6, -8);
  c.lines(['96 segments,', 'a stratified sample'], ax - 6, by + 46);
}
// the realisation: the model's output is forced, so it never enters the scored cost; what is left is squared tracking
// error plus squared step changes: squares of the trace, so a bowl, whose bottom is one linear solve
function squares(c) {
  const mw = c.w('model', 0, 64, { sc: .58 });
  c.strike([-3, 62], [mw + 4, 48]);
  const d = [-30, 20, -13, 32, -22], x0 = mw + 30, mid = 64, xs = d.map((_, i) => x0 + i * 42);
  c.curve([[x0 - 10, mid + 2], [xs.at(-1) + 26, mid - 2]], { size: 1.5 });
  d.forEach((v, i) => {
    const x = xs[i], yp = mid + 2 - (x - x0 + 10) * 4 / (xs.at(-1) - x0 + 36), yt = yp + v, a = Math.abs(v);
    c.box(x, Math.min(yt, yp), x + a, Math.max(yt, yp));
    c.dot(x, yt);
  });
  c.w('squares', x0 + 56, 132, { sc: .62 });
  c.lines(['a sketch: only', 'squares left, so', 'the cost is convex'], x0 + 56, 152);
}
function bowlNode(c) {
  c.ring(62, 16, 122, 20, { rot: 0 });
  c.fn(x => 86 - 70 * ((x - 62) / 60) ** 2, 2, 122);
  c.dot(62, 82);
  c.w('bowl', 40, 120, { sc: .62 });
}
// the floor of the scoring formula: the closed-form minima, with any value allowed and no rate limit, average 6.880 on the
// 5,000 leaderboard segments (the article's table). It replaced the 6.18 mean over 1,500 random segments (and the
// "mean < 6?" question) when the page became the blog post, which leaves both out
function floor(c) {
  c.w('closed form', 0, 26, { sc: .6 });
  c.arrow([20, 40], [20, 64], { head: 6 });
  const r = c.ringed('floor', 8, 94, { sc: .66 }, { rot: -6 });
  c.tag('6.880', r.x1 + 26, 86);
  c.lines(['mean, 5,000 leaderboard', 'segments; any value,', 'no rate limit'], 0, 128);
}

// §3's figures: one drawing each, in the article's column (boards 'controls-*', drawn like radar's single sketches)
// Fig. 1, the draw: one piece of the line per acceleration, as wide as its probability; the seed's random number is a
// point on it. A small steering change moves the boundaries (the ghost tick is where one was), so the same point lands
// in the next piece. Schematic: nine pieces stand for 1,024, and the widths are made up
function numberLine(c) {
  const L = 380, y1 = 40, y2 = 118, px = 196;
  const cuts = [[0, 18, 48, 112, 212, 274, 314, 340, 362, L], [0, 16, 44, 104, 186, 262, 310, 338, 360, L]];
  [[y1, cuts[0], 3], [y2, cuts[1], 4]].forEach(([y, b, k]) => {
    c.line([0, y], [L, y], { wobble: .3, size: 1.4 });
    b.forEach(x => c.line([x, y - 7], [x + .3, y + 7], { wobble: .1, cap: .3, size: 1.3 }));
    c.hatch(b[k] + 2, y - 6, b[k + 1] - 2, y + 6, 5);   // the piece the point falls in: the pick
  });
  c.dot(px, 6);
  c.dash([px, 12], [px, y2 + 16], { on: 4, off: 4 });
  c.w('seed', px + 12, 12, { sc: .58 });
  c.dash([212, y2 - 13], [212, y2 + 13], { on: 2, off: 2 });   // where that boundary was before the steering change, and its move
  c.arrow([210, y2 - 19], [190, y2 - 19], { head: 4 });
  const sw = c.ww('steering', .58);
  c.w('steering', 40, y2 + 44, { sc: .58 });
  c.arrow([40 + sw + 8, y2 + 34], [182, y2 + 11], { head: 6 });
  c.tag('before', 0, y1 - 18); c.tag('after', 0, y2 - 18);
  c.tag('1,024 pieces, width = probability', 0, y2 + 72);
}
// Fig. 2, coordinate descent on the picks: the run so far (solid), the car's state saved at one step, three nearby
// accelerations tried there, each replayed to the end of the segment (dashed); the one with the lowest cost is kept and
// the search moves on to the next step. Schematic shapes, no real costs
function descent(c) {
  const xk = 128, xe = 320, run = x => 74 - 26 * Math.sin(x / 44) + 6 * Math.sin(x / 13), y0 = run(xk);
  c.fn(run, 0, xk, { size: 1.6 });
  c.dash([xk, 20], [xk, 126], { on: 3, off: 4 });
  [-1, 0, 1].forEach(i => {   // they fan out from 14 apart to 44 apart, so they never cross
    const pts = []; for (let x = xk; x <= xe; x += 3) { const u = (x - xk) / (xe - xk); pts.push([x, y0 + i * (14 + 30 * u) + 4 * u * Math.sin(u * 7 + i)]); }
    dashPoly(c, pts); c.dot(xk, y0 + i * 14);
    if (i === -1) { const [ex, ey] = pts.at(-1); c.ring(ex + 3, ey, 24, 20); c.w('keep', ex + 22, ey + 6, { sc: .58 }); c.tag('lowest cost', ex + 3, ey - 20, 'm'); }
  });
  c.arrow([xk + 3, 144], [xk + 36, 144], { head: 5 });
  c.tag('save the state', xk, 8, 'm');
  c.tag('nearby accelerations', xk - 12, y0 + 30, 'r');
  c.tag('replay the rest', xk + 10, y0 + 58);
  c.tag('next step', xk + 44, 144);
}
// Fig. 4, cheaper to miss: segment 72's target (one dot per 0.1 s) over steps 213 to 247 and its closed-form optimum,
// computed on the page from data/seg72.json (figures.mjs optimum(), the same as the cost bowl's). The tags' costs are
// the whole segment's: following the target exactly, and the optimum (any value, no rate limit)
function miss(c, D) {
  const t = D?.seg72?.target; if (!t) return;
  const p = optimum(t), i0 = 113, i1 = 147, X = i => (i - i0) * 10, Y = v => 30 - v * 400;
  c.dash([X(i0), Y(0)], [X(i1), Y(0)], { on: 7, off: 6 });   // zero; long dashes, so on a phone it is not read as dots
  c.tag('0', X(i1) + 8, Y(0));
  for (let i = i0; i <= i1; i++) c.dot(X(i), Y(t[i]));
  const opt = []; for (let i = i0; i <= i1; i++) opt.push([X(i), Y(p[i])]);
  c.curve(opt, { size: 1.7, ms: 1.6, wob: .2 });
  // step 225, where the target drops furthest in one step: the gap from its dot up to the curve, measured like a drawing
  const gx = X(125), a = Y(p[125]) + 3, b = Y(t[125]) - 4;
  c.line([gx, a], [gx + .2, b], { wobble: .1, cap: .3, size: 1.2 });
  c.line([gx - 3, a], [gx + 3, a], { wobble: 0, cap: .2, size: 1.2 }); c.line([gx - 3, b], [gx + 3, b], { wobble: 0, cap: .2, size: 1.2 });
  c.w('miss', gx - 10 - c.ww('miss', .6), (a + b) / 2 + 6, { sc: .6 });
  // the legend (a key per line: dot, curve, a 0.1 m/s² bar), then the segment and its costs
  const ly = Y(-.3) + 30, d = c.em(20), kx = Math.max(22, c.em(14));
  c.dot(4, ly); c.tag('target, every 0.1 s', kx, ly);
  c.curve([[-4, ly + d + 1], [12, ly + d - 1]], { size: 1.7, wob: .1 }); c.tag('cheapest', kx, ly + d);
  const b0 = ly + d + 14;   // the bar is drawn to the plot's scale, 0.1 m/s² tall
  c.line([4, b0], [4.2, Y(-.1) - Y(0) + b0], { wobble: .1, cap: .3, size: 1.3 }); c.tag('0.1 m/s²', kx, b0 + (Y(-.1) - Y(0)) / 2);
  c.lines(['segment 72, steps 213–247', `whole segment: follow it ${costOf(t, t).toFixed(2)}, cheapest ${costOf(p, t).toFixed(2)}`], 0, b0 + Y(-.1) - Y(0) + c.em(18));
}
// the blog index's cover for the comma.ai post: Fig. 4's segment and curve, over a longer stretch (steps 200 to 275), drawn
// large. The costs are tags computed here as in Fig. 4; the handwriting is the reader's estimate of their ratio, written
// only while it holds (3.66 / 7.41 = 0.49)
function cover(c, D) {
  const t = D?.seg72?.target; if (!t) return;
  const p = optimum(t), [i0, i1] = D.phone ? [110, 150] : [100, 175], X = i => (i - i0) * 7.6, Y = v => 50 - v * 360;   // a phone: the stretch round step 225, so it stays large
  c.dash([X(i0), Y(0)], [X(i1), Y(0)], { on: 7, off: 6 });
  c.tag('0', X(i1) + 8, Y(0));
  for (let i = i0; i <= i1; i++) c.dot(X(i), Y(t[i]));
  const opt = []; for (let i = i0; i <= i1; i++) opt.push([X(i), Y(p[i])]);
  c.curve(opt, { size: 1.8, ms: 1.4, wob: .2 });
  // step 225, as in Fig. 4: the gap from the lowest dot up to the curve
  const gx = X(125), a = Y(p[125]) + 3, b = Y(t[125]) - 4;
  c.line([gx, a], [gx + .2, b], { wobble: .1, cap: .3, size: 1.2 });
  c.line([gx - 3, a], [gx + 3, a], { wobble: 0, cap: .2, size: 1.2 }); c.line([gx - 3, b], [gx + 3, b], { wobble: 0, cap: .2, size: 1.2 });
  c.w('miss', gx - 10 - c.ww('miss', .6), (a + b) / 2 + 6, { sc: .6 });
  // the ledger: a key per line, then the whole segment's cost for each
  const ca = costOf(t, t), cb = costOf(p, t), ly = Y(-.34) + 44, d = c.em(22), kx = Math.max(22, c.em(14)), nx = kx + c.tw('follow the target') + c.em(18);
  c.dot(4, ly); c.tag('follow the target', kx, ly); c.tag(ca.toFixed(2), nx, ly);
  c.curve([[-4, ly + d + 1], [12, ly + d - 1]], { size: 1.8, wob: .1 }); c.tag('cheapest', kx, ly + d); c.tag(cb.toFixed(2), nx, ly + d);
  const bx = nx + c.tw('0.00') + c.em(12);
  if (Math.abs(cb / ca - .5) < .06) {
    c.curve([[bx, ly - 7], [bx + 5, ly - 5], [bx + 6, ly + d / 2 - 3], [bx + 11, ly + d / 2], [bx + 6, ly + d / 2 + 3], [bx + 5, ly + d + 5], [bx, ly + d + 7]], { size: 1.3, wob: .1 });
    c.w('about half', bx + 22, ly + d / 2 + 6, { sc: .62 });
  }
  c.lines([`segment 72, steps ${i0 + 100}–${i1 + 100}`, 'cost over the whole segment'], 0, ly + 2 * d + c.em(8));
}
// the blog index's cover for the MTR post: Table 1 as a drawing. A road user's track over the next 3 s ends at a dot; each
// predictor's endpoint sits at its mean endpoint error from it (to scale, 60 units a metre), inside the dashed 2 m circle
// that counts a miss. Directions and the track's shape are schematic. Constant velocity goes straight on, as on the page.
// The handwriting is the post's caveat: the best of 6 can only be picked once the track is known
function mtrCover(c, D) {
  const u = 60, T = [300, 120], x0 = 92, y0 = 200, at = (r, deg) => [T[0] + r * u * Math.cos(deg * DEG), T[1] + r * u * Math.sin(deg * DEG)];
  c.ops.push(pencil(doodle('car', c.X(48), c.Y(y0 - 4), 76 * c.s, { size: 1.5 })));
  const tr = []; for (let k = 0; k <= 24; k++) { const t = k / 24; tr.push([(1 - t) ** 2 * x0 + 2 * t * (1 - t) * 240 + t * t * T[0], (1 - t) ** 2 * y0 + 2 * t * (1 - t) * y0 + t * t * T[1]]); }
  c.curve(tr, { size: 1.8, ms: 1.6, wob: .2 });
  const cv = [T[0] + Math.sqrt((1.68 * u) ** 2 - (y0 - T[1]) ** 2), y0], top = at(1.53, 10), best = at(.92, -60);
  c.dash([x0 + 6, y0], [cv[0] - 5, y0], { on: 6, off: 5 });
  dashPoly(c, Array.from({ length: 97 }, (_, k) => at(2, k * 3.75)));
  for (const p of [T, cv, top, best]) c.dot(...p);
  for (const p of [best, top, cv]) c.dash(T, p, { on: 2, off: 3 });   // the error is this distance
  const L = ['best of 6, 0.92 m', 'top guess, 1.53 m', 'constant velocity, 1.68 m'], miss = T[1] + 2 * u + c.em(13);
  c.tag('miss: over 2 m', T[0], miss, 'm');
  if (!D?.phone) {   // the names beside the circle, each on a leader from its endpoint
    const lx = T[0] + 2 * u + 24, lead = p => c.line([p[0] + 7, p[1]], [lx - 6, p[1]], { wobble: .3, cap: .5, size: 1.1 });
    [best, top, cv].forEach((p, i) => { lead(p); c.tag(L[i], lx, p[1]); });
    c.w('in hindsight', lx + 2, best[1] + 30, { sc: .6 });
    c.tag('track at 3 s', T[0] - 12, T[1] - 10, 'r');
    c.tag('mean endpoint error, 4,014 samples', 0, miss + c.em(26));
    return;
  }
  // a phone: numbered endpoints and the names under the drawing, where the tags have room
  [best, top, cv].forEach((p, i) => c.tag(String(i + 1), p[0] + c.em(6), p[1] - c.em(9)));
  c.tag('track', T[0] - c.em(4), T[1] - c.em(14), 'r');
  const ly = miss + c.em(30), d = c.em(20);
  L.forEach((t, i) => c.tag(`${i + 1} ${t}`, 0, ly + i * d));
  c.w('in hindsight', c.tw('1 ' + L[0]) + c.em(12), ly + c.em(5), { sc: .6 });
  c.tag('mean endpoint error, 4,014 samples', 0, ly + 3 * d + c.em(8));
}
// Fig. 6, the draw's jerk: in a steady turn the expected acceleration holds still, the draws land around it, and each
// step-to-step change carries two of those errors. Schematic: the offsets are made up; the measured spread is a tag
function jitter(c) {
  const e = [5, -8, 3, 11, -5, -13, 2, 8, -17, 15, -3, 7, -10, 4, -6].map(v => v * 1.8), dx = 22, y0 = 58, k = 8;
  const P = e.map((v, i) => [i * dx + 11, y0 + v]);
  c.line([0, y0], [e.length * dx, y0], { wobble: .2, size: 1.5 });
  c.poly(P, { size: 1.1, wob: .1 });
  P.forEach(([x, y]) => c.dot(x, y));
  for (const [x, y] of [P[k], P[k + 1]]) c.dash([x, y0], [x, y], { on: 2, off: 2 });
  const mx = (P[k][0] + P[k + 1][0]) / 2;
  c.w('jerk', P[k + 1][0] + 28, y0 + 54, { sc: .6 });
  c.arrow([P[k + 1][0] + 24, y0 + 44], [mx + 3, y0 + 4], { head: 6 });
  c.tag('two errors, one change', mx, P[k][1] - 14, 'm');
  const ly = y0 + 92, d = c.em(20), kx = Math.max(22, c.em(14));
  c.dot(4, ly); c.tag('one draw', kx, ly);
  c.line([-4, ly + d], [12, ly + d], { wobble: .1, cap: .3, size: 1.5 }); c.tag('expected (weighted average)', kx, ly + d);
  c.tag('measured spread 0.044 m/s², PID, segment 0', 0, ly + 2 * d + c.em(10));
}

// §1 Eve ----------------------------------------------------------------------------------------------------------
// first live run, parked with no GPS fix: the GPS driver reported an identity pose with zero covariance, so the car
// believed it sat at the origin
function origin(c) {
  c.ops.push(pencil(doodle('car', c.X(44), c.Y(70), 84 * c.s, { size: 1.5 })));
  c.dash([92, 60], [230, 24]);
  c.arrow([230, 24], [240, 21], { head: 7 });
  c.small(256, 18, 9); c.line([242, 18], [270, 18], { wobble: .2, cap: .5 }); c.line([256, 4], [256, 32], { wobble: .2, cap: .5 });
  c.tag('0, 0', 256, 46, 'm');
  c.w('no fix', 14, 128, { sc: .6 });
  c.tag('pose = identity, cov = 0', 108, 72);
}
// the fallback chain: GPS (rejected when its covariance is zero) -> CAN odometry (needs the ignition on) -> assume stopped
function fallback(c) {
  const g = c.tw('GPS') + 4;   // the struck tags' width in local units: the strike and the next label sit clear of it
  c.tag('GPS', 0, 14, 'l', { cls: 'wrong' }); c.strike([-3, 18], [g, 9]); c.tag('cov = 0', g + 16, 14);
  c.arrow([10, 26], [10, 46], { head: 6 });
  c.tag('CAN', 0, 60, 'l', { cls: 'wrong' }); c.strike([-3, 64], [g, 55]); c.w('ignition', g + 22, 66, { sc: .55 });
  c.arrow([10, 76], [10, 100], { head: 6 });
  const r = c.ringed('stopped', 4, 134, { sc: .64 }, { rot: -5 });
  c.tag('MTR runs', r.x1 + 26, 126);
}
// the roof lidar at 9.63 Hz, not 10: the driver assumes 6253.9 packets/s, this unit sends 6030.6 (603 a turn), so a
// cut every 626 packets runs 23 packets (13.7 deg) past a full turn, and that wedge comes twice
const DEG = Math.PI / 180;
function wedge(c) {
  const cx = 70, cy = 70, r = 52, a0 = -30 * DEG, a1 = a0 + 13.7 * DEG;
  c.small(cx, cy, r);
  c.curve([-28, -12, 4, 20].map(a => [cx + (r + 9) * Math.cos((a - 120) * DEG), cy + (r + 9) * Math.sin((a - 120) * DEG)]), { size: 1.3 });   // the spin
  c.arrow([cx + (r + 9) * Math.cos(-104 * DEG), cy + (r + 9) * Math.sin(-104 * DEG)], [cx + (r + 9) * Math.cos(-96 * DEG), cy + (r + 9) * Math.sin(-96 * DEG)], { head: 6 });
  c.line([cx, cy], [cx + r * Math.cos(a0), cy + r * Math.sin(a0)], { wobble: .3 });
  c.line([cx, cy], [cx + r * Math.cos(a1), cy + r * Math.sin(a1)], { wobble: .3 });
  for (let k = .35; k < 1; k += .16) c.line([cx + r * k * Math.cos(a0), cy + r * k * Math.sin(a0)], [cx + r * k * Math.cos(a1), cy + r * k * Math.sin(a1)], { wobble: .1, cap: .3, size: 1.1 });
  c.tag('13.7° twice', cx + r + 8, cy - 30);
  c.tag('cut every 626 pkts', 0, 140, 'l', { cls: 'wrong' }); c.strike([-4, 146], [124, 134]);
  c.tag('sends 6030.6, not 6253.9 pkt/s', 0, 160);
  c.tag('9.63 Hz', cx + r + 8, cy + 6);
}
// the fix: cut at a fixed angle (cut_angle), set so the seam falls directly behind the car
function seam(c) {
  const cx = 64, cy = 66, r = 46;
  c.small(cx, cy, r);
  c.box(cx - 9, cy - 16, cx + 9, cy + 16);                               // the car from above, nose up
  c.arrow([cx, cy - 22], [cx, cy - 38], { head: 5 });
  c.line([cx, cy + 20], [cx + r * Math.cos(92 * DEG), cy + r * Math.sin(92 * DEG)], { wobble: .2 });
  c.ringed('seam', cx + 12, cy + r + 30, { sc: .6 });
  c.tag('cut_angle', cx + r + 10, cy - 14); c.tag('10.00 Hz', cx + r + 10, cy + 4); c.tag('178°, behind', cx + r + 10, cy + 22);
}

// §3 splats -------------------------------------------------------------------------------------------------------
// the simplest prediction first: trace the exposed flesh at frame 1200, carry it to 1560 unchanged. It mostly covers
// the new mask (IoU 0.661, the simulation 0.109): 79% was already exposed, so this strip could not test the simulator
function baseline(c, D) {
  const k = .5, fw = 110, fh = 90, gap = 70;
  const draw = (pl, ox, o = {}) => { if (!pl) return; const pts = pl.map(([x, y]) => [ox + x * k, 8 + y * k]); o.dashed ? dashPoly(c, pts) : c.curve(pts, { size: 1.3, wob: .15 }); };
  c.box(0, 8, fw, 8 + fh); c.box(fw + gap, 8, 2 * fw + gap, 8 + fh);
  draw(D?.m1200, 0);
  c.arrow([fw + 10, 46], [fw + gap - 10, 46], { head: 6 });
  c.w('copy', fw + 14, 36, { sc: .55 });
  draw(D?.m1560, fw + gap); draw(D?.m1200, fw + gap, { dashed: true });
  const yt = 8 + fh + c.em(11);
  c.tag('1200', fw / 2, yt, 'm'); c.tag('1560', fw + gap + fw / 2, yt, 'm');
  c.tag('IoU 0.661 · sim 0.109', fw + gap, yt + Math.max(18, c.em(17)));
  c.tag('79% already exposed', 2 * fw + gap + 14, 34);
  c.w('no test', 2 * fw + gap + 14, 66, { red: true, sc: .62 });
}
function dashPoly(c, pts) {
  const st = []; let acc = 0, on = true, cur = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); cur.push(pts[i]);
    if (acc > (on ? 5 : 4)) { if (on && cur.length > 1) st.push(cur); on = !on; acc = 0; cur = [pts[i]]; }
  }
  for (const p of st) c.curve(p, { size: 1.1, wob: .05 });
}
// the mandarin peel would not separate: across bond stiffness 45 to 4500 the flap and the pith under it moved together;
// stiffness only set how far the grip dragged them (tongue lift 0.004 at 45 to 0.05-0.06 at 315 and up)
function stiffness(c) {
  c.w('stiffness', 0, 18, { sc: .58 });
  c.tag('45 … 4500', 0, 38);
  c.fn(x => 126 - Math.sqrt(Math.max(0, 84 ** 2 - (x - 84) ** 2)) * .62, 8, 160);        // the fruit's top
  c.curve([[92, 74], [112, 64], [130, 50], [140, 34]], { size: 1.8 });                       // the peel lifting ...
  c.curve([[92, 80], [114, 70], [133, 56], [144, 40]], { size: 1.2 });                       // ... the pith stuck under it
  c.arrow([142, 30], [154, 14], { head: 6 });
  c.w('stuck', 18, 132, { sc: .62 });
  c.tag('gap 0', 88, 128);
  c.lines(['only the drag grew:', 'lift 0.004 → 0.06'], 0, 152);   // progress.md l.337-338: tongue lift by stiffness
}
// why: three single-grid artefacts, found in order (the third is the estimate on its own node)
function causes(c) {
  c.tag('1', 0, 14); c.w('grip slides', 14, 20, { sc: .56 }); c.tick(c.ww('grip slides', .56) + 22, 12);
  c.tag('2', 0, 50); c.w('pith broken', 14, 56, { sc: .56 }); c.tick(c.ww('pith broken', .56) + 22, 48);
  c.tag('43% by frame 5', 14, 74);
  c.tag('3', 0, 104); c.w('kernel', 14, 110, { sc: .56 });
}
// the estimate as a picture: a radial cross-section (peel | pith + interface | fruit), the thin layer 0.024 thick; one
// grid kernel spans +-1.5 dx = +-0.042 at dx 0.028, so peel and pith share grid nodes. To scale along the radius
function kernel(c) {
  const u = 820, y0 = 54, y1 = 112, xP = 10, xI = 70, xF = xI + .024 * u, cx = xI + .012 * u, hw = .042 * u, dx = .028 * u;
  c.line([xP, y0], [xP, y1], { wobble: .3 }); c.line([xI, y0], [xI, y1], { wobble: .3 }); c.line([xF, y0], [xF, y1], { wobble: .3 });
  c.line([xP, y1], [xF + 64, y1], { wobble: .3 });
  c.hatch(xI, y0, xF, y1, 5);
  for (let i = -3; i <= 3; i++) c.line([cx + i * dx, y1 + 3], [cx + i * dx, y1 + 10], { wobble: .1, cap: .3, size: 1.2 });   // grid nodes, dx apart
  c.fn(x => 48 - 38 * Math.exp(-(((x - cx) / (hw / 2.1)) ** 2)), cx - hw, cx + hw, { size: 1.5 });
  // the kernel's reach, +-0.042: a span above the bell and its two bounds dashed down through the layers to the axis
  c.line([cx - hw, 2], [cx + hw, 2], { wobble: .2, cap: .4 }); c.line([cx - hw, -4], [cx - hw, 8], { wobble: .1, cap: .3 }); c.line([cx + hw, -4], [cx + hw, 8], { wobble: .1, cap: .3 });
  c.dash([cx - hw, 10], [cx - hw, y1 - 1], { on: 5, off: 3 }); c.dash([cx + hw, 10], [cx + hw, y1 - 1], { on: 5, off: 3 });
  c.w('peel', xP + 5, y0 + 34, { sc: .52 });
  c.tag('±1.5 dx = ±0.042', cx + hw + 8, 2);
  c.w('kernel', cx + hw + 10, 34, { sc: .56 });
  c.tag('dx 0.028', cx + 3 * dx + 8, y1 + 8);
  c.tag('pith + interface 0.024', xP, y1 + 30);
  c.w('shared', xF + 30, y0 + 36, { red: true, sc: .6 });
}
// the fix: the peel on a second grid of its own, coupled to the fruit only by its bonds
function twoGrids(c) {
  const g = (x0, y0, d, n, m) => { for (let i = 0; i <= n; i++) c.line([x0 + i * d, y0], [x0 + i * d, y0 + m * d], { wobble: .15, cap: .3, size: 1.1 }); for (let j = 0; j <= m; j++) c.line([x0, y0 + j * d], [x0 + n * d, y0 + j * d], { wobble: .15, cap: .3, size: 1.1 }); };
  g(0, 0, 14, 5, 2); g(7, 36, 14, 5, 2);
  c.ringed('two grids', 0, 108, { sc: .62 });
}

// Compare lengths in cell units at different resolutions. Schematic spacings, no per-run values.
function strip(c) {
  c.tag('fixed length in world units', 0, 0);
  for (const [i, dx] of [32, 24, 16].entries()) {
    const y = 32 + i * 35;
    c.line([0, y], [5 * dx, y]);
    for (let j = 0; j <= 5; j++) c.line([j * dx, y - 7], [j * dx, y + 7], { cap: .3, wobble: .1 });
    c.line([3.5 * dx, y - 11], [4 * dx, y - 11], { red: true, size: 2.4, cap: .3 });
  }
  c.tag('snap at ~3.5–4 cells', 0, 132);
}

// AV2 ablation, each pair on the same linear scale in metres.
function mapCost(c) {
  c.tag('AV2 · 6 s · best of 6', 0, 0);
  c.tag('remove HD map', 0, 22);
  for (const [y, metric, map, free] of [[56, 'ADE', .95, 1.10], [111, 'FDE', 1.76, 2.25]]) {
    c.line([0, y], [map * 66, y], { size: 2 });
    c.line([map * 66, y], [free * 66, y], { red: true, size: 2 });
    c.dot(0, y); c.dot(map * 66, y); c.dot(free * 66, y, { red: true });
    c.tag('min' + metric + ' ' + map.toFixed(2) + ' → ' + free.toFixed(2) + ' m', 0, y + 19);
  }
}

// §2. The alert has to precede the crest at the bow. Show order only, without implying measured lead time.
function crest(c) {
  c.tag('height at the bow', 0, 0);
  c.fn(x => 78 - 58 * Math.exp(-(((x - 158) / 32) ** 2)), 0, 226);
  c.dash([158, 20], [158, 104]);
  c.dot(158, 20);
  c.arrow([0, 104], [230, 104]);
  c.line([48, 94], [48, 114]);
  c.tag('alert', 48, 131, 'm');
  c.tag('crest', 158, 131, 'm');
  c.tag('time', 230, 131, 'm');
  c.arrow([53, 90], [153, 90], { head: 6 });
  c.tag('alert time < arrival time', 0, 159);
}

// A pulse that comes and goes inside the
// masked window has no level left when the mask lifts, so it is never seen. Illustrative timing, no real trace
function masked(c) {
  const hi = 26, lo = 50, pulse = x => c.poly([[x - 14, lo], [x, lo], [x, hi], [x + 10, hi], [x + 10, lo], [x + 24, lo]], { size: 1.3, wob: .1 });
  [60, 120, 240].forEach(pulse);
  c.dash([180, lo], [180, hi], { on: 3, off: 3 }); c.dash([180, hi], [190, hi], { on: 3, off: 3 }); c.dash([190, hi], [190, lo], { on: 3, off: 3 });   // the missed one
  c.line([46, lo], [256, lo], { wobble: .2, cap: .4, size: 1.1 });
  const m0 = 164, m1 = 210, mb = 100, mt = 82;   // the mask: up while the interrupt is masked
  c.poly([[46, mb], [m0, mb], [m0, mt], [m1, mt], [m1, mb], [270, mb]], { size: 1.4, wob: .15 });
  c.hatch(m0 + 1, mt + 1, m1 - 1, mb - 1, 6);
  c.dash([m0, mt - 4], [m0, 16], { on: 4, off: 4 }); c.dash([m1, mt - 4], [m1, 16], { on: 4, off: 4 });
  c.ring(185, 38, 36, 42, { rot: 0 });
  c.tag('sync pulses', 38, 38, 'r'); c.tag('mask', 38, 91, 'r');   // right-aligned: the traces start clear of them at any scale
  c.w('masked', m0 + 2, 124, { sc: .56 });
  c.tag('missed while masked', m1 + 6, 10);
  c.lines(['level-triggered interrupt', 'sync dropped after 2 to 5 h'], 46, 150);
}

// ---------- the boards: rows on a desktop (a pencil arrow joins neighbours; a long sweep joins the rows), one column on
// a phone. link: the element whose caption lights when the node is hovered or focused
const BOARDS = {
  controls: {
    rows: [['grad', 'tok', 'rules', 'stuck'], ['enough', 'sq', 'bowl', 'floor']],
    nodes: {
      grad: { f: gradientHill, label: 'Gradient descent through a differentiable stand-in: struck, the real cost went uphill' },
      tok: { f: tokens, label: 'Picks: with the seed fixed, the run is set by the simulator’s 400 picks' },
      rules: { f: rulesNoShip, link: '#fig5', label: 'Two rules written first; one segment went over the limit: see Fig. 3' },
      stuck: { f: stuck, label: 'Stuck? Basin hopping did not help; the search was under-converged' },
      enough: { f: enough, label: 'Projected mean against search passes: six is enough' },
      sq: { f: squares, link: '#bowl', label: 'The model is not in the scored cost; what is left is squares: see Fig. 5' },
      bowl: { f: bowlNode, link: '#bowl', label: 'Squares make a bowl: see Fig. 5' },
      floor: { f: floor, link: '#bowl', label: 'Closed form: the floor, a 6.880 mean over the 5,000 leaderboard segments; see Fig. 5' },
    },
    s: 1, sPhone: 1.06,
  },
  'controls-line': { rows: [['line']], nodes: { line: { f: numberLine, label: 'The seed’s point on a line cut into one piece per acceleration' } }, s: 1.5, sPhone: 1.06 },
  'controls-descent': { rows: [['descent']], nodes: { descent: { f: descent, label: 'Coordinate descent on the picks' } }, s: 1.5, sPhone: 1.06 },
  'controls-miss': { rows: [['miss']], nodes: { miss: { f: miss, label: 'Segment 72: the target and the cheapest curve' } }, s: 1.5, sPhone: 1.06 },
  'controls-jitter': { rows: [['jitter']], nodes: { jitter: { f: jitter, label: 'Draws around the expected acceleration' } }, s: 1.5, sPhone: 1.06 },
  'blog-comma': { rows: [['cover']], nodes: { cover: { f: cover, label: 'Segment 72: the target and the cheapest curve' } }, s: 1.5, sPhone: 1.06, phoneW: 500 },
  'blog-mtr': { rows: [['mtr']], nodes: { mtr: { f: mtrCover, label: 'Endpoint error at 3 s: best of 6, top guess, constant velocity' } }, s: 1.5, sPhone: 1.06, phoneW: 500 },
  eve: {
    rows: [['origin', 'fallback', 'wedge', 'seam', 'map']], split: [2, 4],
    nodes: {
      origin: { f: origin, label: 'No GPS fix: the car believed it sat at the origin' },
      fallback: { f: fallback, label: 'Fallback: GPS rejected at zero covariance, CAN odometry needs the ignition, so assume stopped' },
      wedge: { f: wedge, label: 'The roof lidar at 9.63 Hz with a repeated 13.7 degree wedge: cutting by packet count' },
      seam: { f: seam, label: 'Cut at a fixed angle: 10.00 Hz, the seam directly behind the car' },
      map: { f: mapCost, link: '#map-test', label: 'Argoverse 2 validation with and without an HD map. Red marks the extra error without a map.' },
    },
    s: 1, sPhone: 1.06,
  },
  splats: {
    rows: [['base', 'stiff', 'causes'], ['kernel', 'grids', 'strip']],
    nodes: {
      base: { f: baseline, link: '#fig3', label: 'Carry the 1200 mask forward: it mostly covers 1560, so no test of the simulator; see Fig. 5' },
      stiff: { f: stiffness, label: 'Stiffness 45 to 4500 only changed how far the grip dragged the flap (lift 0.004 to 0.06); the flap and the pith stayed stuck together' },
      causes: { f: causes, label: 'Found in order: the grip slides, the pith is pre-broken, the kernel' },
      kernel: { f: kernel, label: 'One grid kernel is wider than pith and interface: shared grid nodes' },
      grids: { f: twoGrids, link: '#s3-fix', label: 'Two grids: the peel on its own grid; see the text beside Fig. 5' },
      strip: { f: strip, link: '#spacing', label: 'The strip still snaps at the same cell count across three schematic grid spacings.' },
    },
    s: 1, sPhone: 1.06,
  },
  // radar: two boards, each beside its own section (September sync, November waves)
  radar: {
    rows: [['masked']],
    nodes: { masked: { f: masked, link: '#radar', label: 'The level-triggered interrupt missed a pulse that came and went while it was masked: see the drawing below' } },
    s: 1.5, sPhone: 1.06,
  },
  'radar-crest': {
    rows: [['crest']],
    nodes: { crest: { f: crest, link: '#crest-test', label: 'Score a warning against the time the crest reaches the bow. Schematic, no measured time scale.' } },
    s: 1.5, sPhone: 1.06,
  },
};

// ---------- layout
function draw(f, ox, oy, s, D, mini) { const c = ctx(ox, oy, s, mini); f(c, D); return c; }
function layout(name, W, D) {
  const B = BOARDS[name], phone = W < (B.phoneW ?? 640), placed = [], arrows = [];   // phoneW: a board narrower than 640 at desktop
  const dry = id => { const c = draw(B.nodes[id].f, 0, 0, 1, D); return boxOf(c); };
  if (!phone) {
    // Fixed-size tags need more room than a scaled-down desktop sketch on tablets.
    const compact = W < 894;
    // Keep Eve's odometry pair together. A fifth diagram on that line crowds the lidar labels.
    const rows = compact || name === 'eve' ? B.rows.flatMap(row => {
      if (row.length <= 2) return [row];
      return [row.slice(0, 2), row.slice(2)];
    }) : B.rows;
    const s0 = (compact ? 1 : Math.min(1.05, W / 1000)) * B.s, rowGap = 56;
    let top = 6;
    rows.forEach((row, ri) => {
      const Wi = W - 16;   // a margin, so a wobble or a strike never leaves the board
      // measured in px at the scale used: tags keep their size as the drawing shrinks, so shrink and measure again
      let s = s0, bx, gap;
      for (let k = 0; k < 30; k++) {
        bx = row.map(id => boxOf(draw(B.nodes[id].f, 0, 0, s, D)));
        const sum = bx.reduce((a, b) => a + b[2] - b[0], 0); gap = (Wi - sum) / (row.length - 1 || 1);
        if (gap >= 43.5 || row.length < 2 && sum <= Wi) break;
        s *= (Wi - 44 * (row.length - 1)) / sum;
      }
      gap = Math.max(44, Math.min(gap, row.length > 3 ? 110 : 90));
      const total = bx.reduce((a, b) => a + b[2] - b[0], 0) + gap * (row.length - 1);
      let x = (W - total) / 2;   // centred, so at least 8 px in from each edge
      const hs = bx.map(b => b[3] - b[1]), rh = Math.max(...hs);
      row.forEach((id, i) => {
        const b = bx[i], ox = x - b[0], oy = top + (rh - hs[i]) / 2 - b[1];
        const c = draw(B.nodes[id].f, ox, oy, s, D);
        placed.push({ id, c, box: boxOf(c), row: ri });
        x += b[2] - b[0] + gap;
      });
      top += rh + rowGap;
    });
    // Route connectors through the gap between whole rows, clear of taller neighbours.
    const midGap = row => (Math.max(...placed.filter(p => p.row === row).map(p => p.box[3])) +
      Math.min(...placed.filter(p => p.row === row + 1).map(p => p.box[1]))) / 2;
    // neighbours in a row: an arrow between them, at the middle of the lower box's top half
    for (let i = 1; i < placed.length; i++) {
      const a = placed[i - 1], b = placed[i];
      if (a.row === b.row) {
        if (B.split?.includes(B.rows[0].indexOf(b.id))) { const xm = (a.box[2] + b.box[0]) / 2; arrows.push(pencil(line(q(), [xm, a.box[1] + 4], [xm + 1, Math.max(a.box[3], b.box[3]) - 4], { wobble: .5, cap: 1, size: 1.2 }))); continue; }
        const y = (Math.max(a.box[1], b.box[1]) + Math.min(a.box[3], b.box[3])) / 2;
        arrows.push(pencil(arrow([a.box[2] + 8, y], [b.box[0] - 8, y], { head: 7, names: [q(), q(), q()] })));
      } else if (B.split?.includes(B.rows[0].indexOf(b.id))) {
        // Eve's two independent investigations should never be connected by an arrow.
        const y = midGap(a.row);
        arrows.push(pencil(line(q(), [16, y], [W - 16, y + 1], { wobble: .5, cap: 1, size: 1.2 })));
      } else {   // the sweep from the end of one row to the start of the next
        // down from the row's last node, left along the gap between the rows, then down onto the next row's first node
        const x0 = (a.box[0] + a.box[2]) / 2, y0 = a.box[3] + 6, xb = b.box[0] + 26, yb = b.box[1] - 6, ym = compact ? midGap(a.row) : (y0 + yb) / 2, pts = [];
        const P = [[x0, y0], [x0, ym - 10], [x0 - 4, ym - 2], [x0 - 30, ym], [(x0 + xb) / 2, ym + 1], [xb + 30, ym], [xb + 4, ym + 2], [xb, ym + 10], [xb, yb - 4]];
        for (let i2 = 0; i2 < P.length - 1; i2++) for (let t = 0; t < 1; t += .1) pts.push([P[i2][0] + (P[i2 + 1][0] - P[i2][0]) * t, P[i2][1] + (P[i2 + 1][1] - P[i2][1]) * t]);
        const sm = pts.map((p, i2) => { const a2 = pts[Math.max(0, i2 - 3)], b2 = pts[Math.min(pts.length - 1, i2 + 3)]; return [(a2[0] + p[0] + b2[0]) / 3, (a2[1] + p[1] + b2[1]) / 3]; });
        const c = ctx(0, 0, 1); c.curve(sm, { size: 1.3, ms: 1.2 }); c.arrow(sm.at(-3), [xb, yb], { head: 7 });
        arrows.push(...c.ops);
      }
    }
    return { W, H: Math.ceil(top - rowGap + 10), placed, arrows };
  }
  // a phone: one column in path order, a short arrow down between nodes (a node may lay itself out for it: D.phone)
  D = { ...D, phone: true };
  const ids = B.rows.flat(); let top = 4;
  ids.forEach((id, i) => {
    // tags keep their size as the drawing scales, so fit the scale to the drawn width, not the unit box
    const b = dry(id); let s = Math.min(B.sPhone, (W - 6) / (b[2] - b[0]));
    for (let k = 0; k < 4; k++) { const r = boxOf(draw(B.nodes[id].f, 0, 0, s, D)); if (r[2] - r[0] <= W - 4) break; s *= (W - 6) / (r[2] - r[0]); }
    if (i) {
      const prev = placed.at(-1);
      if (B.split?.includes(B.rows[0].indexOf(id))) { arrows.push(pencil(line(q(), [8, top + 4], [W - 8, top + 6], { wobble: .5, cap: 1, size: 1.2 }))); top += 24; }
      else { arrows.push(pencil(arrow([W / 2, prev.box[3] + 6], [W / 2, prev.box[3] + 28], { head: 6, names: [q(), q(), q()] }))); top = prev.box[3] + 36; }
    }
    const r0 = boxOf(draw(B.nodes[id].f, 0, 0, s, D)), c = draw(B.nodes[id].f, (W - r0[2] - r0[0]) / 2, top - r0[1], s, D);
    placed.push({ id, c, box: boxOf(c) });
    top = placed.at(-1).box[3] + 4;
  });
  return { W, H: Math.ceil(top + 8), placed, arrows };
}

// play()'s clock, so each tag shows as its node is drawn (MAX_MS and the pencil's speed are ink.mjs's)
function starts(ops, gap) {
  let t = 0, cur = null; const at = {};
  for (const op of ops) {
    if (op.wait) { t += op.wait; continue; }
    if (op.note) { cur = op.note; continue; }
    if (cur && !(cur in at)) at[cur] = t;
    t = Math.max(...op.flatMap(s => s.pts.map(p => p[2]))) + t + gap;
  }
  const k = t > 2800 ? 2800 / t : 1;
  for (const n in at) at[n] *= k;
  return at;
}

// ---------- the board on the page: the host is the figure's [data-fig=board] div, baked by tools/prerender.cjs
export function board(host, name, D) {
  const api = { drawn: false, svg: null };
  const fig = host.closest('figure');
  api.render = (mode = api.drawn ? 'instant' : 'empty') => {
    qn = 0;
    const W = Math.round(host.clientWidth || 1000), L = layout(name, W, D), B = BOARDS[name];
    host.textContent = '';
    host.classList.toggle('phone', W < (B.phoneW ?? 640));
    const svg = api.svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'ink'); svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('viewBox', `0 0 ${W} ${L.H}`); svg.setAttribute('width', W); svg.setAttribute('height', L.H);
    host.append(svg);
    const ops = [];
    for (const p of L.placed) ops.push({ note: 'b-' + p.id }, ...p.c.ops);
    ops.push({ note: 'b-arrows' }, ...L.arrows);
    const at = starts(ops, 40), pct = (v, of) => (100 * v / of).toFixed(3) + '%';
    for (const p of L.placed) {
      for (const g of p.c.tags) {
        const e = document.createElement('span'); e.className = 'btag' + (g.cls ? ' ' + g.cls : ''); e.textContent = g.t;
        const r = tagBox(g); e.style.left = pct(r[0], W); e.style.top = pct(r[1], L.H);
        if (mode === 'animate') { e.style.opacity = '0'; e.style.transitionDelay = Math.round(at['b-' + p.id] + 150) + 'ms'; }
        else if (mode === 'empty') e.style.opacity = '0';
        host.append(e);
      }
      const n = B.nodes[p.id];
      if (n.link) {   // the node is a link to the figure that settles it; hovering or focusing lights that caption
        const a = document.createElement('a'), [x0, y0, x1, y1] = p.box;
        a.className = 'bnode'; a.href = n.link; a.setAttribute('aria-label', n.label);
        a.style.left = pct(x0 - 6, W); a.style.top = pct(y0 - 6, L.H); a.style.width = pct(x1 - x0 + 12, W); a.style.height = pct(y1 - y0 + 12, L.H);
        a.dataset.node = 'b-' + p.id;
        host.append(a);
      }
    }
    if (mode === 'empty') return Promise.resolve();
    const pr = play(svg, ops, { gap: 40, instant: mode === 'instant' || still });
    if (mode === 'animate') requestAnimationFrame(() => host.querySelectorAll('.btag').forEach(e => { e.style.opacity = ''; }));
    api.drawn = true;
    return pr;
  };
  api.draw = () => api.render(still ? 'instant' : 'animate');
  // hover and focus: light the node's pencil and the settling figure's caption (or the element itself)
  const lit = (a, on) => {
    if (!a?.classList.contains('bnode')) return;
    host.querySelector(`svg.ink g[data-note="${a.dataset.node}"]`)?.classList.toggle('on', on);
    const t = document.querySelector(a.getAttribute('href'));
    (t?.matches('figure') ? t.querySelector('figcaption') : t)?.classList.toggle('lit', on);
  };
  host.addEventListener('pointerover', e => lit(e.target, true)); host.addEventListener('pointerout', e => lit(e.target, false));
  host.addEventListener('focusin', e => lit(e.target, true)); host.addEventListener('focusout', e => lit(e.target, false));
  api.label = () => fig;
  return api;
}

// ---------- home: a small drawing from the eve and splats boards, in its case's margin, linking to that board
const TEASERS = { eve: origin, splats: kernel };   // radar's repeated its stat, controls' was too small to read
export function teaserOps(name, w, h) {
  const f = TEASERS[name], b = boxOf(draw(f, 0, 0, 1, null, true)), s = Math.min(1, (w - 4) / (b[2] - b[0]), (h - 4) / (b[3] - b[1]));
  const c = draw(f, 2 - b[0] * s, 2 - b[1] * s, s, null, true);
  return [{ note: 'teaser-' + name }, ...c.ops];
}

// ---------- the flesh masks' outlines for §3's board (data/masks.json runs): marching squares on the crop, longest loop
export function maskOutline(runs, [, , cw, chh]) {
  const g = Array.from({ length: chh + 2 }, () => new Uint8Array(cw + 2));
  for (const [x, y, n] of runs) for (let i = 0; i < n; i++) g[y + 1][x + 1 + i] = 1;
  const seg = new Map(), key = (x, y) => x + ',' + y, add = (a, b) => { (seg.get(key(...a)) || seg.set(key(...a), []).get(key(...a))).push(b); (seg.get(key(...b)) || seg.set(key(...b), []).get(key(...b))).push(a); };
  for (let y = 0; y < chh + 1; y++) for (let x = 0; x < cw + 1; x++) {
    const v = g[y][x] | g[y][x + 1] << 1 | g[y + 1][x + 1] << 2 | g[y + 1][x] << 3;
    const T = [x + .5, y], Rr = [x + 1, y + .5], Bt = [x + .5, y + 1], Lf = [x, y + .5];
    const E = { 1: [[Lf, T]], 2: [[T, Rr]], 3: [[Lf, Rr]], 4: [[Rr, Bt]], 5: [[Lf, T], [Rr, Bt]], 6: [[T, Bt]], 7: [[Lf, Bt]], 8: [[Bt, Lf]], 9: [[Bt, T]], 10: [[T, Rr], [Bt, Lf]], 11: [[Bt, Rr]], 12: [[Rr, Lf]], 13: [[Rr, T]], 14: [[T, Lf]] }[v];
    if (E) for (const [a, b] of E) add(a, b);
  }
  const seen = new Set(); let best = [];
  for (const k0 of seg.keys()) {
    if (seen.has(k0)) continue;
    const loop = []; let cur = k0, prev = null;
    while (cur && !seen.has(cur)) { seen.add(cur); const [x, y] = cur.split(',').map(Number); loop.push([x - 1, y - 1]); const nx = seg.get(cur).map(p => key(...p)).find(k => k !== prev && !seen.has(k)); prev = cur; cur = nx; }
    if (loop.length > best.length) best = loop;
  }
  // every 3rd point, smoothed, closed
  const pts = best.filter((_, i) => i % 3 === 0), n = pts.length;
  const sm = pts.map((p, i) => { const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n]; return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4]; });
  return [...sm, sm[0]];
}
