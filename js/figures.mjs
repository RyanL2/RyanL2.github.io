// Figures 2 and 5 to 8, and the cost bowl. Each builder renders its finished state into an <svg> at the host's real
// width (so text stays at reading size on a phone) and returns { render(), drawIn() }; some also
// have tick(dt), which main.mjs calls every frame while the figure is on screen.
import { line, strokePath, freeSpot, overlap, crosses, still } from './ink.mjs';
const NS = 'http://www.w3.org/2000/svg';
const css = getComputedStyle(document.documentElement);
const C = k => css.getPropertyValue('--' + k).trim();
function el(tag, attrs = {}, parent) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, typeof attrs[k] === 'number' ? +attrs[k].toFixed(2) : attrs[k]);
  if (parent) parent.append(e);
  return e;
}
function text(parent, x, y, str, attrs = {}) { const t = el('text', { x, y, fill: C('grey'), ...attrs }, parent); t.textContent = str; return t; }
function svgFor(host, w, h, label) {
  host.textContent = '';
  const svg = el('svg', { viewBox: `0 0 ${w} ${h}`, width: w, height: h }, host);
  if (label) { svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', label); } else svg.setAttribute('aria-hidden', 'true');
  return svg;
}
const width = host => Math.round(Math.max(300, Math.min(660, host.clientWidth || 660)));
const wait = ms => new Promise(r => setTimeout(r, ms));
const mono = n => ({ 'font-size': n, class: 'm' });
// reveal by a clip rectangle sweeping along x: for things that happen in time or index order
function sweepClip(svg, ms) {
  const w = svg.viewBox.baseVal.width, h = svg.viewBox.baseVal.height;
  const id = 'c' + Math.random().toString(36).slice(2, 8);
  const defs = el('defs', {}, svg), cp = el('clipPath', { id }, defs), r = el('rect', { x: -40, y: -60, width: 0, height: h + 120 }, cp);
  const g = el('g', { 'clip-path': `url(#${id})` });
  [...svg.childNodes].filter(n => n !== defs).forEach(n => g.append(n)); svg.append(g);
  return new Promise(done => {
    const t0 = performance.now();
    const f = now => { const k = Math.max(0, Math.min(1, (now - t0) / ms)), e = 1 - (1 - k) ** 2; r.setAttribute('width', (w + 80) * e); k < 1 ? requestAnimationFrame(f) : (g.removeAttribute('clip-path'), done()); };
    requestAnimationFrame(f);
  });
}

// ---------- Fig. 2: planner cycles, worker, publish. While in view it runs: a playhead walks
// the 500 ms at a tenth of real speed, frames arrive, the worker's bars grow, outputs go out.
export function timing(host, input, out) {
  const api = { t: 500 }; let parts = [], head, headLab, X;
  function sim(lat) {
    // a free worker takes the newest frame that has arrived and not been done
    const jobs = []; let free = 0, last = -1;
    for (;;) {
      let f = Math.min(4, Math.floor(free / 100 + 1e-9)); if (f <= last) f = last + 1;
      if (f > 4) break;
      const start = Math.max(free, f * 100); if (start >= 500) break;
      jobs.push({ f, start, end: start + lat }); last = f; free = start + lat;
    }
    const done = Object.fromEntries(jobs.map(j => [j.f, j.end]));
    const pub = [0, 1, 2, 3, 4].map(f => ({ f, t: f * 100 + 100, model: done[f] !== undefined && done[f] <= f * 100 + 100 }));
    const skipped = [0, 1, 2, 3, 4].filter(f => !jobs.some(j => j.f === f));
    return { jobs, pub, skipped };
  }
  function summary(lat) {
    const { pub, skipped } = sim(lat), cv = pub.filter(p => !p.model).length;
    let s = cv === 5 ? 'all five cycles publish constant velocity' : cv ? `${cv} of five cycles publish constant velocity` : 'all five cycles publish the model’s paths';
    if (skipped.length) s += `; frame${skipped.length > 1 ? 's' : ''} ${skipped.join(' and ')} ${skipped.length > 1 ? 'are' : 'is'} never run`;
    return s + '.';
  }
  api.render = () => {
    const lat = +input.value, W = width(host), narrow = W < 480, fs = narrow ? 11.5 : 12.5;
    const L = narrow ? 72 : 112, R = 22, H = narrow ? 206 : 220;
    const x = X = t => L + t / 500 * (W - L - R);
    const rows = { frame: 40, work: 96, pub: 152 }, axis = H - 28;
    const svg = api.svg = svgFor(host, W, H, `Figure 2: with a model time of ${lat} ms, ` + summary(lat));
    const { jobs, pub, skipped } = sim(lat), g = el('g', {}, svg); parts = [];
    [[narrow ? 'Frames' : 'Frames in', rows.frame], [narrow ? 'Worker' : 'Model worker', rows.work], [narrow ? 'Output' : 'Published', rows.pub]]
      .forEach(([s, y]) => text(g, 0, y + 4, s, { 'font-size': narrow ? 14 : 15, fill: C('ink') }));
    for (let t = 100; t <= 500; t += 100) el('line', { x1: x(t), x2: x(t), y1: rows.frame - 14, y2: axis, stroke: C('rule'), 'stroke-width': 1 }, g);
    el('line', { x1: x(0), x2: x(500), y1: axis, y2: axis, stroke: C('ink'), 'stroke-width': .8 }, g);
    for (let t = 0; t <= 500; t += 100) { el('line', { x1: x(t), x2: x(t), y1: axis, y2: axis + 4, stroke: C('ink'), 'stroke-width': .8 }, g); text(g, x(t), axis + 18, t ? `${t}` : '0 ms', { ...mono(fs - .5), 'text-anchor': 'middle' }); }
    for (let f = 0; f < 5; f++) {
      const sk = skipped.includes(f), gg = el('g', {}, g);
      el('circle', { cx: x(f * 100), cy: rows.frame, r: 3.4, fill: sk ? C('paper') : C('ink'), stroke: C('ink'), 'stroke-width': 1 }, gg);
      text(gg, x(f * 100) + 7, rows.frame + 4, `f${f}`, mono(fs));
      parts.push({ el: gg, t: f * 100 });
    }
    for (const j of jobs) {
      const x0 = x(j.start), x1 = Math.min(x(j.end), x(500)), gg = el('g', {}, g);
      const r = el('rect', { x: x0, y: rows.work - 8, width: Math.max(1.5, x1 - x0), height: 16, fill: C('data'), 'fill-opacity': .14, stroke: C('data'), 'stroke-width': 1 }, gg);
      const inside = x1 - x0 > 24, lx = inside ? x0 + 5 : Math.min(x1 + 4, W - 16);
      text(gg, lx, rows.work + 4, `f${j.f}`, { ...mono(fs), fill: C('data') });
      parts.push({ el: gg, t: j.start, bar: r, x0, x1, t0: j.start, t1: Math.min(500, j.end) });
    }
    for (const p of pub) {
      const cx = x(p.t), gg = el('g', {}, g);
      if (p.model) el('circle', { cx, cy: rows.pub, r: 4, fill: C('data') }, gg);
      else el('circle', { cx, cy: rows.pub, r: 3.6, fill: C('paper'), stroke: C('grey'), 'stroke-width': 1.2 }, gg);
      text(gg, cx - 7, rows.pub + 4, p.model ? (narrow ? 'M' : 'model') : 'CV', { ...mono(fs), 'text-anchor': 'end', fill: p.model ? C('data') : C('grey') });
      parts.push({ el: gg, t: p.t - 0.01 });
    }
    head = el('line', { x1: 0, x2: 0, y1: rows.frame - 18, y2: axis, stroke: C('pen'), 'stroke-width': 1, opacity: 0 }, g);
    headLab = text(g, 0, rows.frame - 22, '', { ...mono(11), fill: C('pen'), 'text-anchor': 'middle', opacity: 0 });
    api.deadline = { x: x(100), pub: rows.pub, work: rows.work, frame: rows.frame, narrow };
    out.innerHTML = `<span class="num">${lat} ms</span>: ${summary(lat)}`;
    api.show(api.t);
  };
  api.show = t => {
    api.t = t;
    for (const p of parts) {
      p.el.style.opacity = t >= p.t ? 1 : 0;
      if (p.bar) p.bar.setAttribute('width', Math.max(1.5, Math.min(p.x1, X(Math.max(p.t0, Math.min(t, p.t1)))) - p.x0));
    }
    const on = t < 500 ? 1 : 0;
    head.setAttribute('x1', X(t)); head.setAttribute('x2', X(t)); head.setAttribute('opacity', on);
    headLab.setAttribute('x', X(t)); headLab.textContent = `${Math.round(t)} ms`; headLab.setAttribute('opacity', on);
  };
  // ongoing: 500 ms of planner time every 5 s, then a pause on the finished picture
  let clock = 0;
  api.tick = dt => { clock = (clock + dt) % 6.6; api.show(Math.min(500, clock * 100)); };
  input.addEventListener('input', api.render);
  api.render();
  api.drawIn = () => sweepClip(api.svg, 900);
  return api;
}

// ---------- Fig. 5: masks. While in view it steps between the two frames and the overlay.
export function masks(host, M) {
  const api = {}; let state = 0, clock = 0, label;
  const states = [['both frames', 1, 1, 1], ['frame 1200', 1, 1, 0], ['frame 1560', 1, 0, 1]];
  api.render = () => {
    const step = M.step, [, , cw, ch] = M.crop;
    const svg = api.svg = svgFor(host, cw, ch, 'Figure 5: exposed-flesh masks at frames 1200 and 1560. Most of the flesh exposed at 1560 was already exposed at 1200; two bands along the edges are new.');
    svg.removeAttribute('width'); svg.removeAttribute('height'); svg.style.width = Math.min(400, width(host)) + 'px';
    const path = runs => runs.map(([c, r, n]) => `M${c * step} ${r * step}h${n * step}v${step}h${-n * step}z`).join('');
    el('rect', { x: 0, y: 0, width: cw, height: ch, fill: 'none', stroke: C('rule'), 'stroke-width': .6 }, svg);
    api.gone = el('path', { d: path(M.gone), fill: '#d3cfc5' }, svg);
    api.both = el('path', { d: path(M.both), fill: C('data-tint') }, svg);
    api.neu = el('path', { d: path(M.new), fill: C('data') }, svg);
    for (const p of [api.gone, api.both, api.neu]) p.style.transition = 'opacity .8s ease';
    label = text(svg, 7, ch - 7, '', { ...mono(8), fill: C('grey') });
    api.set(state);
  };
  api.set = k => {
    state = k; const [lab, b, g, n] = states[k];
    api.both.style.opacity = b; api.gone.style.opacity = g; api.neu.style.opacity = n; label.textContent = lab;
  };
  api.tick = dt => { clock += dt; const k = Math.floor(clock / 2.8) % 3; if (k !== state) api.set(k); };
  api.render();
  api.drawIn = async () => {
    const ps = [api.both, api.gone, api.neu];
    ps.forEach(p => { p.style.opacity = 0; });
    for (const p of ps) { await wait(30); p.style.opacity = 1; await wait(620); }
  };
  return api;
}

// ---------- Fig. 6: cost, log scale. Top: leaderboard-scale results, each on its own segments.
// Below: the 12 steering-replay segments, one row each, PID (open) to replay (filled).
export function dots(host, S) {
  const top3 = [
    { v: 6.18, lab: '6.18', name: 'Lower bound of the cost', sub: '1,500 random segments', hollow: true },
    { v: 6.88, lab: '6.880', name: 'Direct optimum', sub: 'three-way tie for #1, 5,000 segments' },
    { v: 76.3, lab: '76.3', name: 'Online CEM-MPC', sub: '4 segments; PID scored 73.5 there', hollow: true, key: 'cem' },
  ];
  const n = S.pid.length, mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  const api = { marks: {} };
  api.render = () => {
    const W = width(host), narrow = W < 520, rh = narrow ? 48 : 40, top = 8, sr = 15;
    const LW = narrow ? 0 : 250, ax0 = narrow ? 4 : LW + 14, ax1 = W - 52;
    const y12 = top + 3 * rh + (narrow ? 46 : 30), yMean = y12 + n * sr + 26, H = yMean + 44;
    const lo = Math.log(3), hi = Math.log(120), x = v => ax0 + (Math.log(v) - lo) / (hi - lo) * (ax1 - ax0);
    api.geo = { x, y12, sr, n, W };   // for the pen's guess (sketches.mjs)
    const svg = api.svg = svgFor(host, W, H, 'Figure 6: total cost on a log scale, lower is better. Lower bound 6.18; direct optimum 6.880, a three-way tie for first; online CEM-MPC 76.3. On 12 segments, PID averages 68.5 and the replayed steering 39.9, with quiet segments between 4 and 17 and half of them above 50.');
    const g = el('g', {}, svg), axisY = H - 22;
    for (const v of [5, 10, 20, 50, 100]) {
      el('line', { x1: x(v), x2: x(v), y1: narrow ? axisY - 6 : top, y2: axisY, stroke: C('rule'), 'stroke-width': .8 }, g);
      text(g, x(v), axisY + 15, v, { ...mono(12), 'text-anchor': 'middle' });
    }
    api.rows = top3.map((p, i) => {
      const gx = el('g', {}, g), cy = top + i * rh + (narrow ? 34 : 22), ty = narrow ? cy - 14 : cy - 1;
      const a = text(gx, 0, ty, p.name, { 'font-size': 15.5, fill: C('ink') });
      if (narrow) { const t = el('tspan', { dx: 8, 'font-size': 13, fill: C('grey') }, a); t.textContent = p.sub; }
      else text(gx, 0, ty + 16, p.sub, { 'font-size': 13 });
      el('line', { x1: ax0, x2: x(p.v), y1: cy, y2: cy, stroke: C('rule'), 'stroke-width': 1 }, gx);
      el('circle', { cx: x(p.v), cy, r: 4.4, fill: p.hollow ? C('paper') : C('data'), stroke: C('data'), 'stroke-width': 1.3 }, gx);
      const val = text(gx, x(p.v) + 9, cy + 4.5, p.lab, { ...mono(13), fill: C('ink') });
      if (p.key) api.marks[p.key] = { name: a, val, cx: x(p.v), cy };
      return gx;
    });
    // the 12
    const gl = el('g', {}, g), hy = narrow ? y12 - 14 : y12 + 4;
    text(gl, 0, hy, 'Steering only, 12 segments', { 'font-size': 15.5, fill: C('ink') });
    if (!narrow) { text(gl, 0, hy + 16, 'optimised offline per segment,', { 'font-size': 13 }); text(gl, 0, hy + 32, 'replayed, simulator untouched', { 'font-size': 13 }); }
    api.segs = S.pid.map((p, i) => {
      const cy = y12 + i * sr, gx = el('g', {}, gl);
      const ln = el('line', { x1: x(p), x2: x(p), y1: cy, y2: cy, stroke: C('data'), 'stroke-width': 1, opacity: .45 }, gx);
      el('circle', { cx: x(p), cy, r: 3, fill: C('paper'), stroke: C('grey'), 'stroke-width': 1 }, gx);
      const d = el('circle', { cx: x(S.replay[i]), cy, r: 3.2, fill: C('data') }, gx);
      ln.setAttribute('x2', x(S.replay[i]).toFixed(2));
      return { ln, d, from: x(p), to: x(S.replay[i]) };
    });
    const mp = mean(S.pid), mr = mean(S.replay), gm = el('g', {}, g);
    el('line', { x1: x(mr), x2: x(mp), y1: yMean, y2: yMean, stroke: C('ink'), 'stroke-width': 1 }, gm);
    el('circle', { cx: x(mp), cy: yMean, r: 4.6, fill: C('paper'), stroke: C('ink'), 'stroke-width': 1.3 }, gm);
    el('circle', { cx: x(mr), cy: yMean, r: 4.8, fill: C('data') }, gm);
    text(gm, x(mp) + 9, yMean + 4.5, `${mp.toFixed(1)} PID`, { ...mono(13), fill: C('ink') });
    const lr = text(gm, x(mr) - 9, yMean + 4.5, `replay ${mr.toFixed(1)}`, { ...mono(13), fill: C('ink'), 'text-anchor': 'end' });
    if (!narrow) text(gm, 0, yMean + 4.5, 'Mean of the 12', { 'font-size': 15.5, fill: C('ink') });
    api.marks.honest = { val: lr, cx: x(mr), cy: yMean };
    api.mean = gm;
  };
  api.render();
  api.drawIn = async () => {
    api.rows.forEach(r => { r.style.opacity = 0; r.style.transition = 'opacity .45s'; });
    api.mean.style.opacity = 0; api.mean.style.transition = 'opacity .5s';
    api.segs.forEach(s => { s.d.setAttribute('cx', s.from); s.ln.setAttribute('x2', s.from); });
    for (const k of [2, 1, 0]) { await wait(20); api.rows[k].style.opacity = 1; await wait(200); }
    // each segment slides from what PID scored to what steering alone reached
    await new Promise(done => {
      const t0 = performance.now();
      const f = now => {
        let all = true;
        api.segs.forEach((s, i) => {
          const k = Math.max(0, Math.min(1, (now - t0 - i * 90) / 900)), e = 1 - (1 - k) ** 3; if (k < 1) all = false;
          const cx = s.from + (s.to - s.from) * e; s.d.setAttribute('cx', cx); s.ln.setAttribute('x2', cx);
        });
        all ? done() : requestAnimationFrame(f);
      };
      requestAnimationFrame(f);
    });
    api.mean.style.opacity = 1; await wait(400);
  };
  return api;
}

// ---------- Fig. 7: 100 paired runs
export function pairs(host, rows, readout) {
  const api = {}; let sel = 72, X, marks = [], cursor, geo;
  const f = v => v.toFixed(4);
  const show = i => {
    sel = i; const r = rows[i];
    cursor.setAttribute('x1', X(i)); cursor.setAttribute('x2', X(i)); cursor.setAttribute('opacity', 1);
    const s = (r.d >= 0 ? '+' : '−') + f(Math.abs(r.d));
    readout.innerHTML = `Segment ${String(i).padStart(2, '0')}: <span class="num">${f(r.fixed)} &rarr; ${f(r.wide)}</span> (<span class="num">${s}</span>)`;
  };
  api.render = () => {
    const W = width(host), narrow = W < 480, L = 36, R = narrow ? 8 : 72, top = 16, bot = 188, H = 232, lo = -3, hi = 1.5;
    X = i => L + (i + 0.5) / 100 * (W - L - R);
    const y = d => top + (hi - Math.max(lo, Math.min(hi, d))) / (hi - lo) * (bot - top);
    const svg = api.svg = svgFor(host, W, H), g = el('g', {}, svg);
    for (const v of [-3, -2, -1, 0, 1]) {
      el('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: v === 0 ? C('ink') : C('rule'), 'stroke-width': v === 0 ? .8 : .6 }, g);
      text(g, L - 7, y(v) + 4, v > 0 ? `+${v}` : `${v}`.replace('-', '−'), { ...mono(12), 'text-anchor': 'end' });
    }
    el('line', { x1: L, x2: W - R, y1: y(1), y2: y(1), stroke: C('pen'), 'stroke-width': 1, 'stroke-dasharray': '4 3' }, g);
    const lx = narrow ? W - R : W - R + 7, la = narrow ? 'end' : 'start', ld = narrow ? -6 : 4;
    text(g, lx, y(1) + ld, 'cap', { 'font-size': 14, fill: C('pen'), 'text-anchor': la });
    if (!narrow) { text(g, lx, y(0) + 4, 'no change', { 'font-size': 14, 'text-anchor': la }); text(g, lx, y(-2.4), 'better', { 'font-size': 14 }); }
    for (const i of [0, 20, 40, 60, 80, 99]) text(g, X(i), bot + 24, String(i), { ...mono(12), 'text-anchor': 'middle' });
    text(g, W - R, H - 1, 'segment', { 'font-size': 13.5, 'text-anchor': 'end' });
    marks = rows.map((r, i) => {
      const d = r.d, m = el('g', {}, g), cx = +X(i).toFixed(2), cy = +y(d).toFixed(2);
      if (i === 72) el('circle', { cx, cy, r: 3.8, fill: C('pen') }, m);
      else if (d < lo) el('path', { d: `M${cx - 2.6} ${cy - 1}l2.6 4.5l2.6 -4.5z`, fill: C('data') }, m);
      else if (d < 0) el('circle', { cx, cy, r: 2.6, fill: C('data') }, m);
      else el('circle', { cx, cy, r: 2.5, fill: C('paper'), stroke: C('data'), 'stroke-width': 1.1 }, m);
      return m;
    });
    cursor = el('line', { x1: 0, x2: 0, y1: top - 8, y2: bot + 8, stroke: C('grey'), 'stroke-width': .7, opacity: 0 }, g);
    geo = { W, L, R }; api.p72 = { x: X(72), y: y(rows[72].d) };
  };
  host.addEventListener('pointermove', e => {
    const b = api.svg.getBoundingClientRect(), u = e.clientX - b.left;
    const i = Math.round((u - geo.L) / (geo.W - geo.L - geo.R) * 100 - 0.5);
    show(i >= 0 && i < 100 ? i : 72);
  });
  host.addEventListener('pointerleave', () => show(72));
  host.addEventListener('keydown', e => {
    const k = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: -10, ArrowUp: 10, Home: -100, End: 100 }[e.key];
    if (k === undefined) return; e.preventDefault(); show(Math.max(0, Math.min(99, sel + k)));
  });
  host.addEventListener('focus', () => show(sel));
  api.render();
  api.drawIn = async () => {
    marks.forEach(m => { m.style.opacity = 0; m.style.transform = 'translateY(-9px)'; m.style.transition = 'opacity .25s, transform .3s ease-in'; });   // the scores drop in
    for (let i = 0; i < 100; i++) { marks[i].style.opacity = 1; marks[i].style.transform = ''; show(i); if (i % 4 === 3) await wait(26); }
    // the reading cursor walks back to the one that broke the rule
    for (let i = 99; i >= 72; i--) { show(i); await wait(22); }
  };
  return api;
}

// ---------- comma.ai's cost, exactly (tinyphysics.py compute_cost, scored window steps 100 to 499, N = 400):
// J(p) = 50 * 100 * mean((p - target)^2) + 100 * mean((diff(p) / 0.1)^2) = A * sum((p - target)^2) + B * sum(diff(p)^2)
const A = 5000 / 400, B = 10000 / 399;
const decode = t => -5 + 10 * t / 1023;   // the model's 1,024 output bins, linspace(-5, 5, 1024)
const costOf = (p, tau) => p.reduce((s, v, i) => s + A * (v - tau[i]) ** 2 + (i ? B * (v - p[i - 1]) ** 2 : 0), 0);
// the minimiser: (A I + B L) p = A target, L the path Laplacian (tridiagonal), by the Thomas algorithm
function optimum(tau) {
  const n = tau.length, c = new Float64Array(n), d = new Float64Array(n), p = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const diag = A + B * (i === 0 || i === n - 1 ? 1 : 2), m = diag - (i ? -B * c[i - 1] : 0);
    c[i] = -B / m; d[i] = (A * tau[i] - (i ? -B * d[i - 1] : 0)) / m;
  }
  for (let i = n - 1; i >= 0; i--) p[i] = d[i] - (i < n - 1 ? c[i] * p[i + 1] : 0);
  return [...p];
}

// ---------- Cost bowl (Section 4): segment 72's true cost over steps 224 and 225 (k0, k0 + 1 in the scored window) with
// the other 398 steps held at the optimum p*. There J = J* + e'Me exactly, e = (a, b) - p*, M = [[A + 2B, -B], [-B, A + 2B]]:
// a paraboloid whose level sets are ellipses along the diagonals (eigenvalue A + B along (1, 1), A + 3B along (1, -1)).
// Drawn axonometric over a square patch round the minimum, ruled along both steps, its level sets dashed on the floor below;
// it turns slowly and can be dragged. The pencil is exact steepest descent from the target: each step runs along minus the gradient g = 2Me
// to the lowest point on that line, t = g'g / (2 g'Mg). Every iterate's cost is also recomputed from all 400 steps.
export function bowl(host, S, { k0 = 124 } = {}) {
  const api = {}, ps = optimum(S.target), Jmin = costOf(ps, S.target), m = A + 2 * B;
  const c = [ps[k0], ps[k0 + 1]], tg = [S.target[k0], S.target[k0 + 1]];
  const q = ([x, y]) => m * (x * x + y * y) - 2 * B * x * y;   // J - J* in the slice
  const full = e => { const p = ps.slice(); p[k0] += e[0]; p[k0 + 1] += e[1]; return costOf(p, S.target); };
  const path = [[tg[0] - c[0], tg[1] - c[1]]];
  while (q(path.at(-1)) > 1e-7 && path.length < 20) {
    const [x, y] = path.at(-1), g = [2 * (m * x - B * y), 2 * (m * y - B * x)], Mg = [m * g[0] - B * g[1], m * g[1] - B * g[0]];
    const t = (g[0] ** 2 + g[1] ** 2) / (2 * (g[0] * Mg[0] + g[1] * Mg[1]));
    path.push([x - t * g[0], y - t * g[1]]);
  }
  const J = path.map(full);
  J.forEach((v, i) => { if (Math.abs(v - Jmin - q(path[i])) > 1e-9) console.error(`cost bowl: step ${i}, the slice formula is off compute_cost by ${v - Jmin - q(path[i])}`); });
  api.values = { Jmin, J, within: J.findIndex(v => v - Jmin < 1e-3), center: c, target: tg, step: k0 + 100 };

  // drawing: the surface over a square patch |e| <= D round the minimum (a choice of drawing domain), in plan units u = e / D,
  // both steps to one scale so the level sets' tilt is true. Height z = K (J - J*) is the drawing's own scale, kept low enough
  // for EL that from every yaw the inside of the bowl, the pencil and both dots are in view (no fold hides them; scanned
  // numerically for D = 0.1, K = 0.45, EL = 38 deg), so they can be drawn over the surface. The floor sits FZ below the minimum.
  // The surface is ruled every 0.025 m/s² in each step (on the tick values) and painted far cell to near cell in paper, which
  // hides what lies behind it; orthographic
  const LEVELS = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6], D = 0.1, K = 0.45, FZ = 0.45, EL = 38 * Math.PI / 180, YAW0 = -2.1;   // home view: the target on the left, a little towards the back
  const ell = (L, k, n) => { const f = k / n * 2 * Math.PI, r = Math.sqrt(L / (m - B * Math.sin(2 * f))); return [r * Math.cos(f), r * Math.sin(f)]; };
  const H = e => K * q(e);
  const rule = ax => { const v0 = Math.ceil((c[ax] - D) / .025) * .025 - c[ax]; return [-D, ...Array.from({ length: 9 }, (_, i) => v0 + i * .025).filter(v => v > -D + .006 && v < D - .006), D]; };
  const gx = rule(0), gy = rule(1), seg = (a, b) => { const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .0125)); return Array.from({ length: n }, (_, k) => [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); };
  const cells = [];
  for (let i = 0; i + 1 < gx.length; i++) for (let j = 0; j + 1 < gy.length; j++) {
    const v = [[gx[i], gy[j]], [gx[i + 1], gy[j]], [gx[i + 1], gy[j + 1]], [gx[i], gy[j + 1]]], sides = v.map((a, k) => [...seg(a, v[(k + 1) % 4]), v[(k + 1) % 4]]);
    const onRim = [j === 0, i + 2 === gx.length, j + 2 === gy.length, i === 0];
    cells.push({ mid: [(gx[i] + gx[i + 1]) / 2, (gy[j] + gy[j + 1]) / 2], out: sides.flatMap(s => s.slice(1)), rim: sides.filter((s, k) => onRim[k]) });
  }
  const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
  const hiC = [D, -D], loC = [D, D];   // the surface rises most at (D, -D) and (-D, D), least at (D, D) and (-D, -D)
  let yaw = YAW0, user = false, rock = 0, t0 = still ? -Infinity : null, dirty = true, frames = 0, solvedAt = null;
  let s, ox, oy, W, Ht, svg, P = {}, strokes = [], labs = [], ticks = [];
  const proj = (e, z, w = yaw) => {
    const u1 = e[0] / D, u2 = e[1] / D, cw = Math.cos(w), sw = Math.sin(w), dep = u1 * sw + u2 * cw;
    return [ox + s * (u1 * cw - u2 * sw), oy - s * (z * Math.cos(EL) + dep * Math.sin(EL)), dep];
  };
  const pathD = pts => pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('');
  const corners = [[-D, -D], [D, -D], [D, D], [-D, D]];
  const tw = (t, k) => t.getComputedTextLength() || k;   // a text's width, or a guess before layout

  api.render = () => {
    W = width(host); const narrow = W < 480; Ht = Math.round(W * (narrow ? 0.86 : 0.6));
    svg = api.svg = svgFor(host, W, Ht, `Cost bowl: segment 72's exact cost over the lateral acceleration at steps ${k0 + 100} and ${k0 + 101}, every other step held at its optimum. Drawn over a square ${2 * D} m/s² on a side centred on the minimum, ${Jmin.toFixed(2)}; the square's corners rise ${q(loC).toFixed(2)} and ${q(hiC).toFixed(2)} above it, and its level sets are ellipses. A pencil path starts at the target, cost ${J[0].toFixed(2)}, and runs down the bowl by exact steepest descent: ${J[1].toFixed(3)} after one step, ${J[2].toFixed(3)} after two, then on to the minimum. Drag or use the arrow keys to turn it.`);
    // one scale for every yaw, so the drawing never zooms as it turns
    const mx = narrow ? 30 : 58, mt = 8, mb = narrow ? 50 : 54, rim = cells.flatMap(cl => cl.rim.flat());
    let xr = 0, hi = -Infinity, lo = Infinity;
    for (let k = 0; k < 72; k++) {
      const w = k / 72 * 2 * Math.PI, cw = Math.cos(w), sw = Math.sin(w);
      for (const [e, z] of [...corners.map(e => [e, -FZ]), ...rim.map(e => [e, H(e)])]) {
        const u1 = e[0] / D, u2 = e[1] / D, up = z * Math.cos(EL) + (u1 * sw + u2 * cw) * Math.sin(EL);
        xr = Math.max(xr, Math.abs(u1 * cw - u2 * sw)); hi = Math.max(hi, up); lo = Math.min(lo, up);
      }
    }
    s = Math.min((W - 2 * mx) / (2 * xr), (Ht - mt - mb) / (hi - lo)); ox = W / 2; oy = mt + s * hi + ((Ht - mt - mb) - s * (hi - lo)) / 2;
    const g = el('g', {}, svg), mk = (tag, a) => el(tag, a, g);
    P.floor = mk('path', { fill: 'none', stroke: C('rule'), 'stroke-width': 1 });
    P.floorRings = LEVELS.map(() => mk('path', { fill: 'none', stroke: C('data'), 'stroke-width': .7, opacity: .4, 'stroke-dasharray': '3 3' }));
    P.ticks = mk('path', { stroke: C('ink'), 'stroke-width': .8 });
    P.shadow = mk('g', { opacity: .32 });
    // the surface: one slot per cell, filled far to near each frame; the far wall (rising away from the reader) is hatched
    const hatch = el('pattern', { id: 'bowl-hatch', patternUnits: 'userSpaceOnUse', width: 3.5, height: 3.5, patternTransform: 'rotate(55)' }, el('defs', {}, svg));
    el('rect', { width: 3.5, height: 3.5, fill: C('paper') }, hatch); el('path', { d: 'M0 0V3.5', stroke: C('grey'), 'stroke-width': .5, opacity: .5 }, hatch);
    const surf = mk('g', { 'stroke-linejoin': 'round' }), gridC = mix(C('data'), C('paper'), .5);
    P.cells = cells.map(() => [el('path', { stroke: gridC, 'stroke-width': .6 }, surf), el('path', { fill: 'none', stroke: C('data'), 'stroke-width': 1.2 }, surf)]);
    P.drop = mk('path', { stroke: C('grey'), 'stroke-width': .8, 'stroke-dasharray': '3 3' });   // a hidden line, dashed, drawn over the surface
    P.foot = mk('circle', { r: 1.8, fill: C('data'), opacity: .6 });
    P.pencil = mk('g');
    P.min = mk('circle', { r: 3.4, fill: C('data') });
    P.start = mk('circle', { r: 3.2, fill: C('paper'), stroke: C('ink'), 'stroke-width': 1.1 });
    P.leads = mk('path', { stroke: C('grey'), 'stroke-width': .7 });
    // floor ticks every 0.1 m/s², on whichever two edges face the reader
    ticks = [0, 1].flatMap(ax => {
      const out = [];
      for (let v = Math.ceil((c[ax] - D) * 10 - 1e-9) / 10; v <= c[ax] + D + 1e-9; v += 0.1) {
        const t = text(g, 0, 0, Math.abs(v) < 1e-9 ? '0' : v.toFixed(1).replace('-', '−'), mono(11));
        out.push({ ax, e: v - c[ax], t, w: tw(t, 26) });
      }
      const t = text(g, 0, 0, `step ${k0 + 100 + ax}${ax ? '' : ', m/s²'}`, { 'font-size': 13 });
      out.push({ ax, title: true, t, w: tw(t, ax ? 52 : 86) });
      return out;
    });
    // the pencil: a person's line along each step in the plan, its wobble kept in the plan, then lifted onto the surface;
    // its shadow on the floor. Steps shorter than 1.5 px are not drawn (by then the cost is within 1e-5 of the minimum)
    const px = s / D, names = ['q3', 'q7', 'q11', 'q5', 'q9'];
    strokes = []; let T = 0;
    for (let i = 0; i + 1 < path.length; i++) {
      const a = path[i], b = path[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]) * px; if (len < 1.5) break;
      const dir = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], nrm = [-dir[1], dir[0]];   // e per px
      const [st] = line(names[i % 5], [0, 0], [len, 0], { cap: 1.2, wobble: .7, dur: 260 + len * 6 });
      const E = st.pts.map(([x, y, t]) => [a[0] + dir[0] * x + nrm[0] * y, a[1] + dir[1] * x + nrm[1] * y, T + t]);
      T = E.at(-1)[2] + 160;
      strokes.push({ E, el: el('path', { class: 'pencil', fill: C('pencil'), 'fill-opacity': .92 }, P.pencil), sh: el('path', { class: 'pencil', fill: C('pencil') }, P.shadow) });
    }
    // labels: typeset, each at the free spot nearest its anchor, clear of the pencil, the dots, the drop line, the ticks
    // and each other (rings are a lesser fault); a thin leader when it stands off
    const lab = (key, str, num, fill = C('ink')) => {
      const t = text(g, 0, 0, str, str ? { 'font-size': 13, fill } : { ...mono(11), fill });
      if (num) { const n = el('tspan', { ...mono(11), dx: str ? 5 : 0 }, t); n.textContent = num; }
      return { key, t, w: tw(t, 7 * ((str + num).length)), h: 12, dx: 0, dy: 0, tx: null, ty: null };
    };
    labs = [lab('min', '', `min ${Jmin.toFixed(2)}`), lab('target', 'target', J[0].toFixed(2)), lab('hi', '', `+${q(hiC).toFixed(2)}`, C('data')), lab('lo', '', `+${q(loC).toFixed(2)}`, C('data'))];
    solvedAt = null; dirty = true; draw();
  };

  function draw() {
    const z0 = e => proj(e, -FZ);
    P.floor.setAttribute('d', pathD(corners.map(z0)) + 'Z');
    P.floorRings.forEach((p, i) => p.setAttribute('d', pathD(Array.from({ length: 97 }, (_, k) => z0(ell(LEVELS[i], k, 96))))));
    // the surface, far cell to near cell (painter's order is exact for a height field seen from above); hatched: the far
    // wall (slope away from the reader above 0.3) and any near wall steep enough to show its outside
    const segs = [], sw = Math.sin(yaw), cw = Math.cos(yaw);
    cells.map(cl => [cl, proj(cl.mid, 0)[2]]).sort((a, b) => b[1] - a[1]).forEach(([cl], k) => {
      const pts = cl.out.map(e => proj(e, H(e))), [x, y] = cl.mid, slope = 2 * K * D * ((m * x - B * y) * sw + (m * y - B * x) * cw);
      P.cells[k][0].setAttribute('d', pathD(pts) + 'Z'); P.cells[k][0].setAttribute('fill', slope > .3 || slope < -Math.tan(EL) ? 'url(#bowl-hatch)' : C('paper'));
      P.cells[k][1].setAttribute('d', cl.rim.map(s => pathD(s.map(e => proj(e, H(e))))).join(''));
      for (let n = 2; n < pts.length; n += 2) segs.push([pts[n - 2], pts[n]]);
    });
    const pm = proj([0, 0], 0), pf = z0([0, 0]), p0 = proj(path[0], H(path[0]));
    P.drop.setAttribute('d', `M${pm[0]} ${pm[1]}L${pf[0]} ${pf[1]}`); P.foot.setAttribute('cx', pf[0]); P.foot.setAttribute('cy', pf[1]);
    P.min.setAttribute('cx', pm[0]); P.min.setAttribute('cy', pm[1]); P.start.setAttribute('cx', p0[0]); P.start.setAttribute('cy', p0[1]);
    // the pencil, written on from api.start()
    const clock = t0 === null ? -1 : performance.now() - t0, pen = [];
    for (const st of strokes) {
      const n = st.E.filter(q => q[2] <= clock).length, fin = n === st.E.length;
      const on = st.E.slice(0, n).map(e => proj(e, H(e))), sh = st.E.slice(0, n).map(z0);
      st.el.setAttribute('d', n > 1 ? strokePath(on.map(p => [p[0], p[1]]), fin, 2, st.E.length, 'pencil') : '');
      st.sh.setAttribute('d', n > 1 ? strokePath(sh.map(p => [p[0], p[1]]), fin, 1.6, st.E.length, 'pencil') : '');
      for (let k = 4; k < on.length; k += 4) pen.push([on[k - 4], on[k]], [sh[k - 4], sh[k]]);
      if (on.length > 1) pen.push([on.at(-2) || on[0], on.at(-1)]);
    }
    api.done = t0 !== null && strokes.every(st => st.E.at(-1)[2] <= clock);
    // floor ticks on the two edges nearest the reader, labels pushed outwards; each axis title then moves out until it is
    // clear of every tick label (and stays inside the figure)
    const placed = [], titles = []; let dt = '';
    const put = (tk, x, y, anchor) => {
      const lo = anchor === 'start' ? 2 : anchor === 'end' ? 2 + tk.w : 2 + tk.w / 2;
      x = Math.max(lo, Math.min(W - 2 - tk.w + (lo - 2), x)); y = Math.min(Ht - 4, y);
      tk.t.setAttribute('x', x.toFixed(1)); tk.t.setAttribute('y', y.toFixed(1)); tk.t.setAttribute('text-anchor', anchor);
      const x0 = anchor === 'start' ? x : anchor === 'end' ? x - tk.w : x - tk.w / 2;
      return tk.title ? [x0 - 3, y - 15, x0 + tk.w + 3, y + 5] : [x0 - 2, y - 12, x0 + tk.w + 2, y + 4];   // 13 px and 11 px type
    };
    for (const ax of [0, 1]) {
      const edge = [-D, D].map(v => { const mid = ax ? [v, 0] : [0, v]; return { v, y: z0(mid)[1], mid }; }).sort((a, b) => b.y - a.y)[0];
      const pc = z0([0, 0]), pmid = z0(edge.mid); let ux = pmid[0] - pc[0], uy = pmid[1] - pc[1]; const l = Math.hypot(ux, uy) || 1; ux /= l; uy /= l;
      const anchor = ux > .35 ? 'start' : ux < -.35 ? 'end' : 'middle';
      for (const tk of ticks.filter(t => t.ax === ax)) {
        if (tk.title) { titles.push({ tk, at: pmid, ux, uy, anchor }); continue; }
        const [x, y] = z0(ax ? [edge.v, tk.e] : [tk.e, edge.v]);
        dt += `M${x.toFixed(1)} ${y.toFixed(1)}l${(ux * 5).toFixed(1)} ${(uy * 5).toFixed(1)}`;
        placed.push(put(tk, x + ux * 9, y + uy * 9 + 4, anchor));
      }
    }
    for (const { tk, at, ux, uy, anchor } of titles) {
      let r = null;   // outwards first; if the figure's edge stops it, below the edge instead
      for (const [vx, vy, an] of [[ux, uy, anchor], [ux * .4, 1, 'middle'], [0, 1, 'middle']]) {
        const l = Math.hypot(vx, vy);
        for (let off = 18; off < 90 && !r; off += 4) { const c = put(tk, at[0] + vx / l * off, at[1] + vy / l * off + 4, an); if (!placed.some(q => overlap(c, q) > 0)) r = c; }
        if (r) break;
      }
      placed.push(r || put(tk, at[0] + ux * 18, at[1] + uy * 18 + 4, anchor));
    }
    P.ticks.setAttribute('d', dt);
    // labels: re-placed when the view has turned a little, or a spot has gone bad; they ease to the new spot
    const back = C => { const a = proj(C, H(C)), b = proj([-C[0], -C[1]], H(C)); return a[2] > b[2] ? a : b; };   // of each pair, the corner further back
    const anchors = { min: pm, target: p0, hi: back(hiC), lo: back(loC) };
    const away = Math.atan2(pm[1] - p0[1], pm[0] - p0[0]), out = a => Math.atan2(a[1] - pm[1], a[0] - pm[0]);
    const ang = { min: away, target: away + Math.PI, hi: out(anchors.hi), lo: out(anchors.lo) };
    const lines = [...pen, [pm, pf]], dots = [pm, p0];
    const bad = r => {
      const pad = [r[0] - 4, r[1] - 4, r[2] + 4, r[3] + 4];
      let n = ((r[2] - r[0]) * (r[3] - r[1]) - overlap(r, [2, 2, W - 2, Ht - 2])) / 10;
      for (const q of placed) n += overlap(pad, q) / 4;
      for (const sg of lines) if (crosses(pad, sg)) n += 20;   // the pencil and the drop line come first, rings are a lesser fault
      for (const d of dots) if (d[0] > pad[0] - 5 && d[0] < pad[2] + 5 && d[1] > pad[1] - 5 && d[1] < pad[3] + 5) n += 20;   // the dots, with their radius
      for (const sg of segs) if (crosses(r, sg)) n += .25;
      return n;
    };
    const solve = solvedAt === null || Math.abs(yaw - solvedAt) > 0.06 || (++frames % 15 === 0);
    let dl = '';
    for (const L of labs) {
      const [ax, ay] = anchors[L.key], rect = (dx, dy) => [ax + dx, ay + dy - L.h / 2, ax + dx + L.w, ay + dy + L.h / 2];
      if (solve) {
        const now = L.tx === null ? Infinity : bad(rect(L.tx, L.ty));
        if (now > 0) {
          const { r } = freeSpot(L.w, L.h, ax, ay, ang[L.key], bad, [6, 14, 26, 42, 60]);
          if (bad(r) < now) { L.tx = r[0] - ax; L.ty = r[1] + L.h / 2 - ay; }
        }
      }
      if (L.dx === 0 && L.dy === 0 || still || solvedAt === null) { L.dx = L.tx; L.dy = L.ty; }
      else { L.dx += (L.tx - L.dx) * .15; L.dy += (L.ty - L.dy) * .15; }
      const r = rect(L.dx, L.dy); placed.push([r[0] - 3, r[1] - 3, r[2] + 3, r[3] + 3]);
      L.t.setAttribute('x', r[0].toFixed(1)); L.t.setAttribute('y', (r[3] - 2).toFixed(1));
      const ex = Math.max(r[0], Math.min(ax, r[2])), ey = Math.max(r[1], Math.min(ay, r[3])), d = Math.hypot(ex - ax, ey - ay);
      if (d > 12) { const k = (d - 4) / d; dl += `M${ex.toFixed(1)} ${ey.toFixed(1)}L${(ex + (ax - ex) * k).toFixed(1)} ${(ey + (ay - ey) * k).toFixed(1)}`; }
    }
    if (solve) solvedAt = yaw;
    api.easing = labs.some(L => Math.abs(L.tx - L.dx) + Math.abs(L.ty - L.dy) > .3);
    P.leads.setAttribute('d', dl);
  }

  api.start = () => { if (t0 === null) { t0 = performance.now(); dirty = true; } if (still) draw(); };
  api.tick = dt => {
    if (!user) { rock += dt; yaw = YAW0 + 0.4 * Math.sin(rock * 2 * Math.PI / 26); dirty = true; }
    if (dirty || !api.done || api.easing) draw();
    dirty = false;
  };
  const turn = d => { user = true; yaw += d; draw(); };
  host.tabIndex = 0;
  host.addEventListener('keydown', e => { const d = { ArrowLeft: -0.17, ArrowRight: 0.17 }[e.key]; if (d) { e.preventDefault(); turn(d); } });
  let drag = null;
  host.addEventListener('pointerdown', e => { drag = e.clientX; host.setPointerCapture(e.pointerId); });
  host.addEventListener('pointermove', e => { if (drag === null) return; turn((e.clientX - drag) * 0.01); drag = e.clientX; });
  for (const k of ['pointerup', 'pointercancel']) host.addEventListener(k, () => { drag = null; });
  api.render();
  return api;
}

// ---------- Fig. 8: segment 72, step by step. Both searches' costs are recomputed from their 400 tokens and the segment's
// target (seg72.json); each step carries its tracking term and the jerk of the change into it. The line is the running
// total of wide-first minus fixed; the ticks are the 245 positions where the two token sequences differ.
export function trace(host, S) {
  const api = {}, per = toks => { const p = toks.map(decode); return p.map((v, i) => A * (v - S.target[i]) ** 2 + (i ? B * (v - p[i - 1]) ** 2 : 0)); };
  const pf = per(S.fixed), pw = per(S.wide); let run = 0;
  const cum = pw.map((v, i) => (run += v - pf[i])), n = cum.length;
  api.totals = [costOf(S.fixed.map(decode), S.target), costOf(S.wide.map(decode), S.target)];   // 7.7689, 8.8485
  api.render = () => {
    const W = width(host), narrow = W < 480, L = 36, R = narrow ? 8 : 80, H = narrow ? 204 : 190, top = 12, bot = 132, lo = -0.1, hi = 1.4;
    const x = i => L + i / (n - 1) * (W - L - R), y = v => top + (hi - v) / (hi - lo) * (bot - top), dz = 158;
    api.geo = { W, L, R, dz, x, n };
    const svg = api.svg = svgFor(host, W, H, 'Figure 8: segment 72, the running total of wide-first minus fixed cost over the 400 steps. It climbs through the whole window, never more than 0.05 in one step, and ends at +1.08, above the +1.0 cap; below it, a tick at each of the 245 positions where the two token sequences differ.');
    for (const v of [0, 0.5, 1]) {
      el('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: v === 1 ? C('pen') : v ? C('rule') : C('ink'), 'stroke-width': v === 1 ? 1 : v ? .6 : .8, ...(v === 1 ? { 'stroke-dasharray': '4 3' } : {}) }, svg);
      text(svg, L - 7, y(v) + 4, v ? `+${v}` : '0', { ...mono(12), 'text-anchor': 'end' });
    }
    text(svg, L + 4, y(1) - 5, 'cap', { 'font-size': 14, fill: C('pen') });
    el('path', { d: cum.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(''), fill: 'none', stroke: C('data'), 'stroke-width': 1.4, 'stroke-linejoin': 'round' }, svg);
    el('circle', { cx: x(n - 1), cy: y(cum[n - 1]), r: 3.4, fill: C('data') }, svg);
    text(svg, x(n - 1) + (narrow ? -6 : 7), y(cum[n - 1]) + (narrow ? 16 : 4), `+${cum[n - 1].toFixed(2)}`, { ...mono(12), fill: C('ink'), 'text-anchor': narrow ? 'end' : 'start' });
    let d = ''; S.wide.forEach((v, i) => { if (v !== S.fixed[i]) d += `M${x(i).toFixed(1)} ${dz - 5}V${dz + 5}`; });
    el('path', { d, stroke: C('grey'), 'stroke-width': .8, fill: 'none' }, svg);
    if (!narrow) text(svg, W - R + 7, dz + 4, 'differ', { 'font-size': 14 });
    for (const i of [0, 100, 200, 300, 399]) text(svg, x(i), H - (narrow ? 22 : 4), i, { ...mono(12), 'text-anchor': 'middle' });
    text(svg, narrow ? L : W - R + 18, narrow ? H - 2 : H - 4, narrow ? 'step · ticks: tokens differ' : 'step', { 'font-size': 13 });
  };
  api.render();
  api.drawIn = () => sweepClip(api.svg, 1800);
  return api;
}
