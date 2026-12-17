// Fig. 9: the handwriting network writing one phrase, with its prediction for the next pen point drawn
// ahead of the tip. Each step the network outputs a mixture of 2-D Gaussians over the next offset; the
// ellipses are those components at two standard deviations, opacity by weight. data/pen-mdn.json is
// dumped offline from the same model (tools/pen/mdn_dump.py): per step [x, y, penUp, ...components],
// each component [weight, cx, cy, sx, sy, rho] in the phrase's own units.
import { strokePath, still } from './ink.mjs';

const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent?.append(e); return e; };
const STEP_MS = 13, HOLD_S = 3.2;

// a component's 2-sigma ellipse: semi-axes and angle from its covariance
function ellipse([w, cx, cy, sx, sy, r]) {
  const a = sx * sx, b = sy * sy, c = r * sx * sy, m = (a + b) / 2, d = Math.sqrt(((a - b) / 2) ** 2 + c * c);
  return { w, cx, cy, rx: 2 * Math.sqrt(m + d), ry: 2 * Math.sqrt(Math.max(1e-9, m - d)), ang: 0.5 * Math.atan2(2 * c, a - b) * 180 / Math.PI };
}

export function penModel(host) {
  const api = {}; let D = null, svg, g, ink, cur, lifts, tip, k = 1, pad = 10, clock = 0, shown = -1;
  api.load = d => { D = d; api.render(); };   // data/pen-mdn.json, fetched by js/main.mjs at boot
  const X = p => pad + (p - D.x0) * k, Y = p => pad + (p - D.y0) * k;
  function strokesUpTo(n) { // completed strokes and the current one, in page units
    const out = []; let s = [];
    for (let i = 0; i <= n && i < D.steps.length; i++) { const q = D.steps[i]; s.push([X(q[0]), Y(q[1])]); if (q[2]) { out.push(s); s = []; } }
    if (s.length) out.push(s); return out;
  }
  function drawEllipses(parent, step, alpha) {
    for (const c of D.steps[step].slice(3)) {
      if (c[0] < 0.03) continue;
      const e = ellipse(c);
      el('ellipse', { cx: X(e.cx).toFixed(1), cy: Y(e.cy).toFixed(1), rx: Math.max(.6, e.rx * k).toFixed(2), ry: Math.max(.6, e.ry * k).toFixed(2),
        transform: `rotate(${e.ang.toFixed(1)} ${X(e.cx).toFixed(1)} ${Y(e.cy).toFixed(1)})`, 'fill-opacity': (0.08 + 0.22 * c[0]) * alpha, 'stroke-opacity': (0.25 + 0.6 * c[0]) * alpha }, parent);
    }
  }
  // steps where the next point is the start of a new stroke: there the model is least sure
  const liftSteps = () => D.steps.map((q, i) => (i > 0 && D.steps[i - 1][2] ? i : -1)).filter(i => i > 0);
  function frame(n) {
    if (n === shown) return; shown = n;
    const S = strokesUpTo(n);
    ink.textContent = '';
    S.forEach((s, i) => { if (s.length > 1) el('path', { d: strokePath(s, i < S.length - 1 || n >= D.steps.length - 1, 1.9, s.length, 'pencil') }, ink); });
    cur.textContent = '';
    if (n + 1 < D.steps.length) drawEllipses(cur, n + 1, 1);
    lifts.textContent = '';
    for (const i of liftSteps()) if (i <= n + 1) drawEllipses(lifts, i, i === n + 1 ? 0 : 0.55);
    const q = D.steps[Math.min(n, D.steps.length - 1)];
    tip.setAttribute('cx', X(q[0]).toFixed(1)); tip.setAttribute('cy', Y(q[1]).toFixed(1)); tip.setAttribute('opacity', n < D.steps.length - 1 ? 1 : 0);
  }
  api.render = () => {
    if (!D) return;
    const W = Math.round(Math.max(300, Math.min(660, host.clientWidth || 660)));
    k = (W - 2 * pad) / (D.x1 - D.x0); const H = Math.round((D.y1 - D.y0) * k + 2 * pad);
    host.textContent = '';
    svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img',
      'aria-label': 'Figure 9: the words "where next?" written by the handwriting network, with its predicted next-point ellipses: tiny while the pen is on the paper, wider at each pen lift, where the next stroke could start.' }, host);
    lifts = el('g', { class: 'mdn' }, svg); cur = el('g', { class: 'mdn' }, svg); ink = el('g', { class: 'mdn-ink' }, svg);
    tip = el('circle', { r: 2.2, class: 'mdn-tip' }, svg);
    // reduced motion: the finished phrase; otherwise where the clock is (the first point, until it comes into view and runs)
    shown = -1; frame(still ? D.steps.length - 1 : Math.min(D.steps.length - 1, Math.floor(clock * 1000 / STEP_MS)));
  };
  api.tick = dt => {
    if (!D) return;
    const T = D.steps.length * STEP_MS / 1000 + HOLD_S; clock = (clock + dt) % T;
    frame(Math.min(D.steps.length - 1, Math.floor(clock * 1000 / STEP_MS)));
  };
  return api;
}
