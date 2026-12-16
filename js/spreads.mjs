// The two full-bleed spreads (README, "Spreads"). Each draws an SVG across the page width; the ones that move
// take a scroll progress p in [0, 1] (set(p)), and reduced motion shows their last state. Ink notes on them are
// played by main.mjs into the spread's own ink layer.
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent?.append(e); return e; };
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const C = { ink: () => css('--ink') || '#1b1c1f', grey: () => css('--grey') || '#62605a', rule: () => css('--rule') || '#d8d4ca', data: () => css('--data') || '#2a4f8f', pen: () => css('--pen') || '#b3261e' };
const svgFor = (host, W, H, label) => { host.textContent = ''; return el('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': label }, host); };

// ---- a road from above, made up: lanes, an intersection, cars with a straight constant-velocity guess (grey,
// dashed) and model paths (blue) that may bend into the side road. Positions are for the pen notes.
export function road(host) {
  const api = { marks: {} };
  api.render = () => {
    const W = host.clientWidth || 1200, narrow = W < 700, H = narrow ? 300 : 280, lane = narrow ? 26 : 30;
    const yc = H / 2, top = yc - 2 * lane, bot = yc + 2 * lane, xi = W * (narrow ? .62 : .64), iw = 2 * lane;
    const svg = api.svg = svgFor(host, W, H, 'Schematic, not real data: a road from above with four lanes and a side road. Each car has a grey dashed straight line, its constant-velocity guess, and one or more blue lines, model paths; one car approaching the side road has three blue paths, one straight on and two turning.');
    const g = el('g', {}, svg);
    // kerbs and the side road
    for (const y of [top, bot]) { el('line', { x1: 0, x2: xi - iw / 2, y1: y, y2: y, stroke: C.ink(), 'stroke-width': 1.1 }, g); el('line', { x1: xi + iw / 2, x2: W, y1: y, y2: y, stroke: C.ink(), 'stroke-width': 1.1 }, g); }
    for (const x of [xi - iw / 2, xi + iw / 2]) { el('line', { x1: x, x2: x, y1: 0, y2: top, stroke: C.ink(), 'stroke-width': 1.1 }, g); el('line', { x1: x, x2: x, y1: bot, y2: H, stroke: C.ink(), 'stroke-width': 1.1 }, g); }
    el('line', { x1: 0, x2: xi - iw / 2, y1: yc, y2: yc, stroke: C.grey(), 'stroke-width': .9 }, g); el('line', { x1: xi + iw / 2, x2: W, y1: yc, y2: yc, stroke: C.grey(), 'stroke-width': .9 }, g);
    for (const y of [yc - lane, yc + lane]) for (const [a, b] of [[0, xi - iw / 2], [xi + iw / 2, W]]) el('line', { x1: a, x2: b, y1: y, y2: y, stroke: C.rule(), 'stroke-width': 1, 'stroke-dasharray': '10 12' }, g);
    // cars: [x, lane centre y, heading +1 east / -1 west, speed px per 3 s, paths]
    const cars = [
      { x: W * .1, y: yc + lane / 2, dir: 1, v: W * .17, ego: true },
      { x: W * .34, y: yc + lane * 1.5, dir: 1, v: W * .2 },
      { x: W * .5, y: yc + lane / 2, dir: 1, v: W * .12, turn: true },
      { x: W * .82, y: yc - lane / 2, dir: -1, v: W * .16 },
      { x: W * .92, y: yc - lane * 1.5, dir: -1, v: W * .1 },
    ];
    const cl = narrow ? 30 : 36, cw = lane * .58;
    api.paths = [];
    for (const c of cars) {
      const front = c.x + c.dir * cl / 2, gq = el('g', {}, g);
      el('rect', { x: c.x - cl / 2, y: c.y - cw / 2, width: cl, height: cw, rx: 4, fill: c.ego ? C.ink() : 'var(--paper)', stroke: C.ink(), 'stroke-width': 1.1 }, gq);
      if (c.ego) continue;
      const cv = el('line', { x1: front + c.dir * 4, x2: front + c.dir * c.v, y1: c.y, y2: c.y, stroke: C.grey(), 'stroke-width': 1.3, 'stroke-dasharray': '5 5' }, gq);
      const blue = d => { const p = el('path', { d, fill: 'none', stroke: C.data(), 'stroke-width': 1.6, opacity: .85 }, gq); api.paths.push(p); return p; };
      if (c.turn) {
        const x1 = xi - lane / 2, r = lane * 1.1;
        blue(`M${front + 4} ${c.y + 3} L${front + c.v * 1.15} ${c.y + 3}`);
        blue(`M${front + 4} ${c.y - 2} L${x1 - r} ${c.y - 2} Q${x1} ${c.y - 2} ${x1} ${c.y + r} L${x1} ${H}`);             // right, into the side road
        blue(`M${front + 4} ${c.y - 6} L${xi - r} ${c.y - 6} Q${xi + lane / 2} ${c.y - 6} ${xi + lane / 2} ${top - r} L${xi + lane / 2} 0`);   // left, across
        api.marks.turn = { x: x1 + 8, y: c.y + r + 30 }; api.marks.cv = { x: front + c.v * .55, y: c.y };
      } else blue(`M${front + c.dir * 4} ${c.y - 3} Q${front + c.dir * c.v * .5} ${c.y - 3} ${front + c.dir * c.v * .95} ${c.y - 3 - c.dir * lane * .25}`);
      api.cvLines = [...(api.cvLines || []), cv];
    }
    api.geo = { W, H, top, bot, xi, iw, lane, narrow };
  };
  api.render();
  return api;
}

// ---- two pulse trains: the time server's (grey, regular) and the radar's (blue). Before the fix the radar misses
// pulses and each of its edges lands later than the server's, by more every pulse (dotted guides drop from each server
// edge; a red bar measures the gap); after it, every pulse is seen and the edges sit on the guides. Illustrative
// timing with the drift exaggerated, not a real trace.
export function pulses(host) {
  const api = {};
  api.render = () => {
    // bleed (home): the trains run edge to edge and the row labels sit above them, at the text's left edge
    const bleed = !!host.closest('.bleed'), tx = bleed ? Math.max(4, (document.querySelector('.home .entry .main')?.getBoundingClientRect().left ?? 4) - host.getBoundingClientRect().left) : 4;
    const W = Math.max(300, host.clientWidth || 800), narrow = W < 700, H = narrow ? 230 : 214, L = narrow || bleed ? 4 : 96, R = W - 4, y1 = 64, y2 = 142, h = 26;
    const n = narrow ? 9 : 16, kfix = Math.round(n * .56), fix = (kfix + .15) / n, missed = narrow ? [2] : [3, 6];
    const svg = api.svg = svgFor(host, W, H, 'Illustrative timing, drift exaggerated: the grey pulse train is regular. Before the fix the blue radar train misses some pulses and each of its pulses starts later than the grey one above it, by more each time; after the fix every pulse is seen and the blue edges line up with the grey ones.');
    const X = t => L + t * (R - L), P = 1 / n, pw = P * .3;
    const ts = Array.from({ length: n }, (_, k) => (k + .25) * P);
    const off = k => k < kfix ? P * .5 * Math.pow((k + 1) / kfix, 1.25) : 0;   // up to half a period behind, then none
    const train = (edges, y, col, extra = {}) => { let d = `M${X(0)} ${y}`; for (const t of edges) d += `H${X(t).toFixed(1)}V${y - h}H${X(t + pw).toFixed(1)}V${y}`; d += `H${R}`; return el('path', { d, fill: 'none', stroke: col, 'stroke-width': 1.5, ...extra }, svg); };
    const blueTs = ts.map((t, k) => t + off(k)), seen = blueTs.filter((_, k) => !missed.includes(k));
    // guides from each server edge down past the radar's row, and the gap to the radar's edge
    ts.forEach((t, k) => {
      el('line', { x1: X(t), x2: X(t), y1: y1 - h, y2: y2 + 8, stroke: C.grey(), 'stroke-width': .8, 'stroke-dasharray': '2 3', opacity: .7 }, svg);
      if (missed.includes(k)) {
        el('rect', { x: X(blueTs[k]), y: y2 - h, width: X(pw) - X(0), height: h, fill: 'none', stroke: C.data(), 'stroke-width': .9, 'stroke-dasharray': '3 3', opacity: .6 }, svg);
        const m = el('text', { x: X(blueTs[k] + pw / 2), y: y2 + 22, 'font-size': 13, fill: C.grey(), 'text-anchor': 'middle' }, svg); m.textContent = 'missed';
      } else if (off(k) > 0) el('line', { x1: X(t), x2: X(blueTs[k]), y1: y2 + 6, y2: y2 + 6, stroke: C.pen(), 'stroke-width': 3 }, svg);
    });
    train(ts, y1, C.grey()); api.blue = train(seen, y2, C.data());
    el('line', { x1: X(fix), x2: X(fix), y1: 10, y2: H - 22, stroke: C.ink(), 'stroke-width': 1, 'stroke-dasharray': '6 4' }, svg);
    const t = (x, y, str, a = 'start', o = {}) => { const e = el('text', { x, y, 'font-size': 14, fill: C.grey(), 'text-anchor': a, ...o }, svg); e.textContent = str; };
    if (narrow || bleed) { t(tx, y1 - h - 8, 'time server'); t(tx, y2 - h - 8, 'radar'); }
    else { t(L - 12, y1 - 6, 'time server', 'end', { fill: C.ink() }); t(L - 12, y2 - 6, 'radar', 'end', { fill: C.ink() }); }
    t(X(fix) - 10, H - 26, 'before the fix', 'end'); t(X(fix) + 10, H - 26, 'after the fix');
    t(R - 4, H - 4, 'illustrative timing, drift exaggerated', 'end', { 'font-size': 12.5 });
    api.geo = { X, y1, y2, h, fix, W, miss: missed.map(k => [X(blueTs[k]), X(blueTs[k] + pw)]) };   // the missed pulses' left and right edges
    const clip = el('clipPath', { id: 'pulse-clip' }, el('defs', {}, svg)), r = el('rect', { x: 0, y: 0, width: W, height: H }, clip);
    const parts = [...svg.children].filter(c => c.tagName !== 'defs');
    // the reveal clips while it runs; once whole, no clip (so the finished figure is plain, and baked as such)
    api.set = p => { p = Math.min(1, Math.max(0, p)); r.setAttribute('width', (W * p).toFixed(1)); for (const c of parts) if (p < 1) c.setAttribute('clip-path', 'url(#pulse-clip)'); else c.removeAttribute('clip-path'); };
  };
  api.render();
  return api;
}
