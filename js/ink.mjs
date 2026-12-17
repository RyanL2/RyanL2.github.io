// The pen. Strokes come from real pen trajectories (see README): words and numbers sampled whole from a
// handwriting-synthesis network, circles and lines drawn by people for Quick, Draw!. Each stroke is
// replayed in its original point order, inked as a filled outline by perfect-freehand with pressure
// simulated from velocity, so fast segments thin out.
// Two instruments: grey pencil does the working (arithmetic, sketches, first drafts); red pen comes
// back afterwards only to strike and to give verdicts.
import { getStroke } from '../vendor/perfect-freehand.mjs';

const NS = 'http://www.w3.org/2000/svg';
export const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
let W = null; // { words, shapes }

// ink.json holds integer deltas (prepare.py): words in tenths of a px as x,y pairs, shapes in
// thousandths as x,y,t triples
const undelta = (f, n, q) => { const o = f.slice(); for (let i = 0; i < o.length; i++) { if (i >= n) o[i] += o[i - n]; } return o.map((v, i) => v / q[i % n]); };
export async function loadInk(url) {
  const J = await (await fetch(url)).json(), words = {}, shapes = {};
  for (const k in J.words) words[k] = J.words[k].map(f => undelta(f, 2, [10, 10]));
  for (const k in J.shapes) shapes[k] = undelta(J.shapes[k], 3, [1000, 1000, 1]);
  const doodles = {}; for (const k in J.doodles || {}) doodles[k] = J.doodles[k].map(f => undelta(f, 3, [1000, 1000, 1]));
  W = { words, shapes, doodles };
}
export const hasWord = k => !!W.words[k];

const PEN = { size: 1.9, thinning: 0.4, smoothing: 0.6, streamline: 0.32, simulatePressure: true,
  start: { taper: 3, cap: true }, end: { taper: 9, cap: true } };
const PENCIL = { ...PEN, thinning: 0.3, end: { taper: 5, cap: true } };
const MS_PER_POINT = 4.6;          // the handwriting net emits points at the tablet's fixed rate
const QD_SPEED = 0.55;              // Quick, Draw! strokes keep their own timestamps, slightly sped up
const PENCIL_SPEED = 1.35;          // working is written a little faster than verdicts
const SUP = 0.62;                  // exponents, as a share of the word size
const EM = 22;
const MAX_MS = 2800;                // a whole note or sketch writes in at most this long (play())                      // a word's ascender height at scale 1, px (see prepare.py)

// ---------- stroke builders: each returns [{ pts:[[x,y,t]...] }], t in ms from the op's start
function pause(dist) { return Math.min(130, 35 + dist * 0.7); }

export function word(key, x, y, { scale = 0.8, rot = -1.5 } = {}) {
  const src = W.words[key]; if (!src) throw new Error('no word ' + key);
  const c = Math.cos(rot * Math.PI / 180), s = Math.sin(rot * Math.PI / 180);
  let t = 0, prev = null; const out = [];
  for (const flat of src) {
    const pts = [];
    for (let i = 0; i < flat.length; i += 2) {
      const px = flat[i] * scale, py = flat[i + 1] * scale;
      const X = x + px * c - py * s, Y = y + px * s + py * c;
      if (i === 0 && prev) t += pause(Math.hypot(X - prev[0], Y - prev[1]));
      pts.push([X, Y, t]); t += MS_PER_POINT;
    }
    prev = pts[pts.length - 1]; out.push({ pts, size: 1.85 });
  }
  return out;
}

// width of a word at a scale, for layout
export function wordWidth(key, scale = 0.8) {
  let m = 0; for (const f of W.words[key]) for (let i = 0; i < f.length; i += 2) m = Math.max(m, f[i]);
  return m * scale;
}

function qd(name) { const f = W.shapes[name], p = []; for (let i = 0; i < f.length; i += 3) p.push([f[i], f[i + 1], f[i + 2] * QD_SPEED]); return p; }

// an ellipse-ish loop around a box: a person's circle, stretched to fit
export function ring(name, cx, cy, w, h, rot = -5) {
  const c = Math.cos(rot * Math.PI / 180), s = Math.sin(rot * Math.PI / 180);
  const p = qd(name);
  let xs = p.map(q => q[0]), ys = p.map(q => q[1]);
  const sx = w / (Math.max(...xs) - Math.min(...xs)), sy = h / (Math.max(...ys) - Math.min(...ys));
  return [{ size: 2.1, pts: p.map(([x, y, t]) => { const X = x * sx, Y = y * sy; return [cx + X * c - Y * s, cy + X * s + Y * c, t]; }) }];
}

// a person's line, mapped so its chord runs from a to b; the wobble keeps its shape, capped in size
export function line(name, a, b, { wobble = 1, dur, cap = 2.2, size = 2.1 } = {}) {
  const p = qd(name), [x0, y0] = p[0], [x1, y1] = p[p.length - 1];
  const L0 = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / L0, uy = (y1 - y0) / L0;
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), vx = (b[0] - a[0]) / L, vy = (b[1] - a[1]) / L;
  const T = p[p.length - 1][2] || 1, total = dur ?? Math.min(520, 120 + L * 1.6);
  const k = Math.min(L / L0, cap / Math.max(1e-3, Math.max(...p.map(([x, y]) => Math.abs(-(x - x0) * uy + (y - y0) * ux)))));
  return [{ size, pts: p.map(([x, y, t]) => {
    const along = ((x - x0) * ux + (y - y0) * uy) / L0 * L, off = (-(x - x0) * uy + (y - y0) * ux) * k * wobble;
    return [a[0] + along * vx - off * vy, a[1] + along * vy + off * vx, t / T * total];
  }) }];
}

// a box from four people's lines, drawn one after another
export function frame(x0, y0, x1, y1, { names = ['q1', 'q4', 'q6', 'q8'], size = 1.7 } = {}) {
  const st = [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]].map(([a, b, c, d], i) => line(names[i], [a, b], [c, d], { wobble: .5, cap: 1, size })[0]);
  let t = 0; for (const q of st) { const d = q.pts[0][2]; q.pts = q.pts.map(([x, y, u]) => [x, y, u - d + t]); t = q.pts.at(-1)[2] + 60; }
  return st;
}

// a person's Quick, Draw! drawing (Google, CC BY 4.0), centred at (cx, cy), `size` px across, in its own time
export function doodle(name, cx, cy, size, { size: nib = 1.5 } = {}) {
  const src = W.doodles[name]; if (!src) throw new Error('no doodle ' + name);
  return src.map(f => { const pts = []; for (let i = 0; i < f.length; i += 3) pts.push([cx + f[i] * size, cy + f[i + 1] * size, f[i + 2] * QD_SPEED]); return { pts, size: nib }; });
}

export function arrow(a, b, { head = 9, names = ['line10', 'line20', 'line42'] } = {}) {
  const shaft = line(names[0], a, b);
  const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), t0 = shaft[0].pts.at(-1)[2] + 110;
  const tip = b, h1 = [tip[0] - head * Math.cos(ang - 0.5), tip[1] - head * Math.sin(ang - 0.5)];
  const h2 = [tip[0] - head * Math.cos(ang + 0.45), tip[1] - head * Math.sin(ang + 0.45)];
  const s1 = line(names[1], h1, tip, { dur: 110, wobble: .5 })[0], s2 = line(names[2], tip, h2, { dur: 120, wobble: .5 })[0];
  s1.pts.forEach(q => q[2] += t0); s2.pts.forEach(q => q[2] += t0 + 110 + 60);
  return [...shaft, s1, s2];
}

// ---------- maths: the network has no = < > ≤ ≥ → ° and no superscripts, so those come from
// a small operator bank. Operators are people's Quick, Draw! lines (the degree sign is the network's
// own o, scaled); numbers and words are always sampled whole, never assembled from parts.
const LINES = Array.from({ length: 16 }, (_, i) => 'q' + i);
const pick = (seed, n) => LINES[Math.abs(Math.round(seed)) % n % LINES.length];
// strokes in a local frame (x right along the baseline, y down, origin on the baseline), each op
// returns { strokes, w } with times from 0
function opGlyph(op, x, s, seed) {
  const e = EM * s, L = (n, a, b, o = {}) => line(pick(seed * 7 + n, LINES.length), a, b, { wobble: .35, cap: .7, size: 1.8, ...o })[0];
  const seq = (...st) => { let t = 0; for (const q of st) { const d = q.pts[0][2]; q.pts.forEach(p => p[2] += t - d); t = q.pts.at(-1)[2] + 70; } return st; };
  switch (op) {
    case '=': { const w = .5 * e; return { w, strokes: seq(L(1, [x, -.36 * e], [x + w, -.38 * e]), L(2, [x + .02 * e, -.12 * e], [x + w + .02 * e, -.14 * e])) }; }
    case '<': case '>': case '≤': case '≥': {
      const w = .42 * e, lo = op === '≤' || op === '≥' ? -.18 * e : 0, top = lo - .5 * e, mid = lo - .25 * e;
      const [p, q] = op === '<' || op === '≤' ? [x + w, x] : [x, x + w];
      const st = [L(3, [p, top], [q, mid], { dur: 90 }), L(4, [q, mid], [p, lo], { dur: 90 })];
      if (op === '≤' || op === '≥') st.push(L(5, [x, .02 * e], [x + w, 0]));
      return { w, strokes: seq(...st) };
    }
    case '→': { const w = .8 * e, y = -.25 * e, h = .24 * e;
      return { w, strokes: seq(L(7, [x, y], [x + w, y], { cap: .9 }), L(8, [x + w - h * .95, y - h * .5], [x + w, y], { dur: 90 }), L(9, [x + w, y], [x + w - h * .95, y + h * .45], { dur: 90 })) }; }
    case '×': { const w = .4 * e, c = -.26 * e, h = .2 * e; return { w, strokes: seq(L(12, [x, c - h], [x + w, c + h], { dur: 90 }), L(13, [x + w, c - h], [x, c + h], { dur: 90 })) }; }
    case '°': { const k = s * .42; return { w: wordWidth('o', k) + .05 * e, strokes: word('o', x + .04 * e, -.62 * e, { scale: k, rot: 0 }) }; }
    case '/': { const w = .34 * e; return { w, strokes: seq(L(10, [x + w * .1, .08 * e], [x + w * .9, -.72 * e], { dur: 120 })) }; }
    case '-': { const w = .36 * e; return { w, strokes: seq(L(11, [x + .03 * e, -.26 * e], [x + w, -.28 * e], { dur: 100 })) }; }
    case 'bar': return { w: 0, strokes: [L(6, [x, 0], [x + seed, 0], { cap: 1 })] }; // seed = length here
  }
  throw new Error('no op ' + op);
}

// a line of working: tokens [{w:key}|{op}|{sup:key}|{frac:[num, den]}] laid out left to right on one
// baseline with the phrase's drift. Returns the strokes (one op) and the line's width.
export function formula(tokens, x, y, { scale = 0.8, rot = -1.5, gap = 0.22 } = {}) {
  const e = EM * scale, local = [];
  let cx = 0, t = 0, prev = null;
  const add = (strokes, dx = 0, dy = 0) => {
    if (!strokes.length) return;
    const first = strokes[0].pts[0], lift = prev ? pause(Math.hypot(first[0] + dx - prev[0], first[1] + dy - prev[1])) : 0;
    const t0 = t + lift - first[2];
    for (const q of strokes) { q.pts = q.pts.map(([px, py, pt]) => [px + dx, py + dy, pt + t0]); local.push(q); }
    const last = strokes.at(-1).pts.at(-1); prev = last; t = last[2];
  };
  const put = (tok, at, base = 0, k = 1) => { // returns the token's width
    if (tok.w) { add(word(tok.w, 0, 0, { scale: scale * k, rot: 0 }), at, base); return wordWidth(tok.w, scale * k); }
    if (tok.sup) { add(word(tok.sup, 0, 0, { scale: scale * SUP, rot: 0 }), at + .04 * e, base - .5 * e); return wordWidth(tok.sup, scale * SUP) + .06 * e; }
    if (tok.op) { const g = opGlyph(tok.op, 0, scale * k, Math.round(x * 3 + y * 5 + at)); add(g.strokes, at, base); return g.w; }
    if (tok.frac) {
      const [num, den] = tok.frac, wOf = ts => ts.reduce((s, q) => s + width(q) + gap * e, -gap * e);
      const wn = wOf(num), wd = wOf(den), bw = Math.max(wn, wd) + .3 * e, bar = -.25 * e;
      let a = at + (bw - wn) / 2; for (const q of num) a += put(q, a, bar - .3 * e) + gap * e;
      const g = opGlyph('bar', 0, scale, bw); add(g.strokes, at, bar);
      a = at + (bw - wd) / 2; for (const q of den) a += put(q, a, bar + .95 * e) + gap * e;
      return bw;
    }
    throw new Error('bad token');
  };
  const width = tok => tok.w ? wordWidth(tok.w, scale) : tok.sup ? wordWidth(tok.sup, scale * SUP) + .06 * e
    : tok.op ? opGlyph(tok.op, 0, scale, 0).w : 0;
  for (const tok of tokens) cx += put(tok, cx) + gap * e;
  const c = Math.cos(rot * Math.PI / 180), s = Math.sin(rot * Math.PI / 180);
  for (const q of local) q.pts = q.pts.map(([px, py, pt]) => [x + px * c - py * s, y + px * s + py * c, pt]);
  const out = local; out.w = cx - gap * e; return out;
}

// ---------- notes and instruments
const tag = tool => op => { for (const s of op) if (s.pts) { s.tool = tool; if (tool === 'pencil') s.pts = s.pts.map(([x, y, t]) => [x, y, t / PENCIL_SPEED]); } return op; };
export const pencil = tag('pencil'), pen = tag('pen');
// bounds of some ops, and a shift that keeps them inside [lo, hi] horizontally (a note never leaves its page)
export function bounds(ops) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const op of ops) if (Array.isArray(op)) for (const s of op) for (const [x, y] of s.pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return { x0, y0, x1, y1 };
}
export function keepInside(ops, lo, hi) {
  const b = bounds(ops), dx = b.x1 - b.x0 > hi - lo ? lo - b.x0 : Math.max(lo - b.x0, Math.min(0, hi - b.x1));
  if (dx) for (const op of ops) if (Array.isArray(op)) for (const s of op) s.pts = s.pts.map(([x, y, t]) => [x + dx, y, t]);
  return ops;
}

// ---------- labels: a free spot near what they name (the hero's working, the exploded car)
export const overlap = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
// does segment [a, b] touch rectangle r = [x0, y0, x1, y1]? (sampled: the segments are long, the labels small)
export function crosses(r, [a, b]) {
  for (let i = 0; i <= 24; i++) { const x = a[0] + (b[0] - a[0]) * i / 24, y = a[1] + (b[1] - a[1]) * i / 24; if (x > r[0] && x < r[2] && y > r[1] && y < r[3]) return true; }
  return false;
}
// the rectangle [x0, y0, x1, y1] for a w x h label near the anchor (ax, ay): 16 directions, nearest to `ang` (screen
// radians) first, at growing gaps; the lowest bad(r) wins (0 = clear), then the nearer and better-aimed spot
export function freeSpot(w, h, ax, ay, ang, bad, gaps = [5, 14, 26, 42, 62]) {
  let best = null;
  gaps.forEach((gap, gi) => { for (let i = 0; i < 16; i++) {
    const a = ang + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 8, cx = ax + Math.cos(a) * (w / 2 + gap), cy = ay + Math.sin(a) * (h / 2 + gap);
    const r = [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2], cost = bad(r) * 100 + gi * 4 + i * .5;
    if (!best || cost < best.cost) best = { cost, r, gap };
  } });
  return best;
}
// a pencil leader from a label's rectangle r to just short of its anchor (or none if the label is within `min` px of it)
export function leader(r, ax, ay, name = 'q4', min = 20) {
  const ex = Math.max(r[0], Math.min(ax, r[2])), ey = Math.max(r[1], Math.min(ay, r[3])), l = Math.hypot(ex - ax, ey - ay);
  if (l < Math.max(9, min)) return null;
  const f = k => [ax + (ex - ax) * k / l, ay + (ey - ay) * k / l];
  return line(name, f(l - 4), f(4), { cap: .6, wobble: .4, size: 1.5, dur: 160 });
}

// ---------- rendering
// short strokes (t-crossbars, i-dots) are fast, so simulated pressure would thin them to slivers:
// give them a steady, slightly heavier nib and almost no taper
function outline(pts, last, size = PEN.size, n = 99, tool) {
  const base = tool === 'pencil' ? PENCIL : PEN, short = n < 22, sz = size * (tool === 'pencil' ? .84 : 1);
  // a decimal point is a stroke a pixel or two long: tapers would eat it, so it gets a full round nib
  const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]);
  const dot = short && Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) < 2.5;
  const o = getStroke(pts, dot ? { ...base, size: sz * 1.9, thinning: 0, simulatePressure: false, start: { taper: 0, cap: true }, end: { taper: 0, cap: true }, last }
    : short ? { ...base, size: sz * 1.2, thinning: 0.1, smoothing: 0.45, start: { taper: 0, cap: true }, end: { taper: 1.5, cap: true }, last }
    : { ...base, size: sz, last });
  if (o.length < 3) return '';
  // the outline's points as controls, the midpoints between them as ends. Points are rounded to 0.01 px and written as
  // relative steps (q) from the last end: the same shape as absolute 2-decimal coordinates in about 60% of the gzipped
  // bytes (prerender bakes these into the HTML: most of a post's weight), and no slower to build (the hero re-inks per frame)
  const R = v => Math.round(v * 100), N = v => v / 100;   // integer hundredths; v / 100 prints at most 2 decimals
  let px = R(o[0][0]), py = R(o[0][1]), d = `M${N(px)},${N(py)}q`;
  for (let i = 0; i < o.length; i++) {
    const [x0, y0] = o[i], [x1, y1] = o[(i + 1) % o.length], ex = R((x0 + x1) / 2), ey = R((y0 + y1) / 2);
    d += `${N(R(x0) - px)},${N(R(y0) - py)} ${N(ex - px)},${N(ey - py)} `;
    px = ex; py = ey;
  }
  return d + 'Z';
}

export const strokePath = outline;

export function layer(host) {
  let svg = host.querySelector(':scope > svg.ink');
  if (!svg) { svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'ink'); svg.setAttribute('aria-hidden', 'true'); host.append(svg); }
  return svg;
}

// play a list of ops (each a stroke list) one after another, with a thinking pause between.
// { note: 'name' } starts a new group (one note = one block of working, counted by the checks);
// { wait: ms } pauses. Returns a promise and, on it, cancel() to stop mid-way.
export function play(svg, ops, { gap = 200, instant = still } = {}) {
  const strokes = [], groups = {}; let t = 0, g = null;
  const group = name => { g = groups[name] ||= document.createElementNS(NS, 'g'); g.setAttribute('class', 'note'); g.dataset.note = name; svg.append(g); };
  for (const op of ops) {
    if (op.wait) { t += op.wait; continue; }
    if (op.note) { group(op.note); continue; }
    if (!g) group('note');
    for (const s of op) { const pts = s.pts.map(([x, y, u]) => [x, y, u + t]); pts.size = s.size; pts.tool = s.tool || 'pen'; pts.g = g; pts.label = s.label; strokes.push(pts); }
    t = strokes.at(-1).at(-1)[2] + gap;
  }
  // the more ink a note holds, the faster the pen: a note never takes longer than MAX_MS to write
  if (t > MAX_MS) { const k = MAX_MS / t; for (const s of strokes) for (const q of s) q[2] *= k; t = MAX_MS; }
  const paths = strokes.map(s => { const p = document.createElementNS(NS, 'path'); p.setAttribute('class', s.tool); if (s.label) p.dataset.label = s.label; s.g.append(p); return p; });
  const end = t; let stop = false;
  const draw = (i, s, n, fin) => paths[i].setAttribute('d', outline(s.slice(0, n).map(q => [q[0], q[1]]).concat(fin), !fin.length && n === s.length, s.size, s.length, s.tool));
  if (instant) { strokes.forEach((s, i) => draw(i, s, s.length, [])); const p = Promise.resolve(); p.cancel = () => {}; return p; }
  const pr = new Promise(done => {
    const t0 = performance.now(), drawn = new Array(strokes.length).fill(false);
    const frame = now => {
      if (stop) return done();
      const clock = now - t0;
      strokes.forEach((s, i) => {
        if (drawn[i] || clock < s[0][2]) return;
        let n = s.findIndex(q => q[2] > clock); if (n === -1) n = s.length;
        const tip = [];
        if (n > 0 && n < s.length) { // interpolate the pen tip between samples
          const a = s[n - 1], b = s[n], f = (clock - a[2]) / Math.max(1, b[2] - a[2]);
          tip.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
        }
        draw(i, s, Math.max(1, n), tip);
        if (n === s.length) drawn[i] = true;
      });
      if (clock < end) requestAnimationFrame(frame); else done();
    };
    requestAnimationFrame(frame);
  });
  pr.cancel = () => { stop = true; };
  return pr;
}

// geometry helpers: a rectangle of el relative to host
export function box(el, host) {
  const r = el.getBoundingClientRect(), h = host.getBoundingClientRect();
  return { x: r.left - h.left, y: r.top - h.top, w: r.width, h: r.height, r: r.right - h.left, b: r.bottom - h.top };
}
// the box of a text range inside an element (first match of str; with last, the last line box of it)
export function textBox(el, str, host, { last = false } = {}) {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n; (n = walker.nextNode());) {
    const i = n.data.indexOf(str); if (i < 0) continue;
    const rg = document.createRange(); rg.setStart(n, i); rg.setEnd(n, i + str.length);
    const rs = rg.getClientRects(), r = last && rs.length ? rs[rs.length - 1] : rg.getBoundingClientRect(), h = host.getBoundingClientRect();
    return { x: r.left - h.left, y: r.top - h.top, w: r.width, h: r.height, r: r.right - h.left, b: r.bottom - h.top };
  }
  return box(el, host);
}
