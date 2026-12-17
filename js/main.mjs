// Text, links, tables and finished figures are all in the HTML. This file makes the figures live, on every page:
// each block below runs only if its host element is on the page, and each data file loads only where a figure uses it.
// The WebGL pieces (the hero on index.html, the exploded car on blog/mtr-on-eve.html) are imported only by the page that has them.
// the lidar frame turns, figures draw in when they first come into view and keep a slow, purposeful
// motion while on screen, and the pen writes its notes. Nothing runs off screen or in a hidden tab.
// Reduced motion: everything appears finished and still.
// The notes follow the order of real work: grey pencil first (the arithmetic, sketches and first
// drafts), then the red pen (strikes and verdicts). Every pencil number is sourced in the README.
import { loadInk, layer, play, word, ring, line, arrow, formula, pencil, pen, keepInside, box, textBox, wordWidth, still, strokePath, bounds, freeSpot, overlap, crosses, leader } from './ink.mjs';
import { timing, masks, dots, pairs, bowl } from './figures.mjs';
import { penModel } from './penmodel.mjs';
import { pipelineOps, queueOps, gridOps, peelOps, lookupOps, layoutOps, doodleOps } from './sketches.mjs';
import { road, pulses } from './spreads.mjs';
import { board, teaserOps, maskOutline } from './boards.mjs';

const $ = s => document.querySelector(s);
const wait = ms => new Promise(r => setTimeout(r, ms));
// data files resolve from this module, not the page, so pages in a subfolder (blog/) load the same files
const data = f => new URL('../data/' + f, import.meta.url).href;
const json = u => fetch(data(u)).then(r => { if (!r.ok) throw new Error(u); return r.json(); });
const wide = () => innerWidth > 960;
const S = () => (innerWidth < 560 ? 0.86 : 1.0); // pen size
const W = (k, o = {}) => ({ w: k, ...o }), O = op => ({ op });

// ---- the films: native controls; muted autoplay only while in view (never under reduced motion)
for (const v of document.querySelectorAll('.film video')) {
  new IntersectionObserver(es => {
    const on = es.some(e => e.isIntersecting);
    if (on && !still && !v.dataset.user) v.play().catch(() => {}); else if (!on) v.pause();
  }, { threshold: 0.5 }).observe(v);
  v.addEventListener('pause', () => { if (v.matches(':hover, :focus-within')) v.dataset.user = '1'; });
}

const played = []; // { host, build } for re-inking after a resize
async function ink(host, build, { append = false, instant = still } = {}) {
  const svg = layer(host);
  // append: add to what the host already has (a guess, then later its verdict); a resize replays both
  const prev = append && played.find(p => p.host === host);
  if (prev) { const b0 = prev.build; prev.build = () => [...b0(), ...build()]; }
  else { svg.textContent = ''; played.push({ host, build }); }
  await play(svg, build(), { instant });
}
function inView(el, cb, threshold = 0.35) {
  const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); cb(); } }, { threshold });
  io.observe(el);
}
// A figure that draws itself in shows its pre-draw state from boot (hide(); css/paper.css hides the baked, finished copy
// until boot is done), so a reader never sees it finished, then gone, then drawn. Its host carries data-wait until it has
// drawn, so a view transition leaving the page never morphs it half-made. One that morphed in (data-morph, set by the
// head script on pagereveal) is finished already and is not drawn again
const morphed = el => el.hasAttribute('data-morph');
function later(host, fig) { if (still || morphed(host)) return; fig.hide?.(); fig.waiting = true; host.dataset.wait = ''; }
function drawn(host, fig) { fig.waiting = false; delete host.dataset.wait; }
function svgFrame(svg, host) { const b = box(svg, host); return { ...b, k: b.w / svg.viewBox.baseVal.width }; }
// a margin note: on a wide page beside its target line, else in the aside's own gap under the paragraph
function marginY(host, target, str) {
  if (wide() && target) return textBox(target, str, host).b - 5;
  const g = box(host.querySelector('.anchor-gap'), host); return g.y + 24;
}
const strike = (name, x0, x1, y, o) => line(name, [x0 - 5, y + 2.5], [x1 + 6, y - 2.5], { wobble: 2, ...o });

// ---- one clock for the figures that keep moving; it ticks only those on screen
const live = new Set();
let rafId = 0, lastT = 0;
function loop(now) {
  rafId = 0;
  if (document.hidden || !live.size) return;
  const dt = Math.min(0.05, (now - (lastT || now)) / 1000); lastT = now;
  for (const f of live) f.tick(dt);
  rafId = requestAnimationFrame(loop);
}
function animateWhileVisible(el, fig) {
  if (still || !fig.tick) return;
  new IntersectionObserver(es => {
    if (es.some(e => e.isIntersecting) && fig.ready) live.add(fig); else live.delete(fig);
    if (live.size && !rafId) { lastT = 0; rafId = requestAnimationFrame(loop); }
  }, { threshold: 0.2 }).observe(el);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && live.size && !rafId) { lastT = 0; rafId = requestAnimationFrame(loop); } });

// ---- Fig. 2: the pen answers the slider. The pencil's "100 - 16 = 84 ms spare" is about the 16 ms median,
// so it fades whenever the slider leaves 16 ms. Past 100 ms the model misses its deadline, so the red pen
// strikes "84 ms spare" and writes the fallback; dragged back, the verdict comes off.
function fig2Notes(f2, tm) {
  let geo = null, verdict = null, over = false, timer = 0;
  const build = () => {
    const fr = svgFrame(tm.svg, f2), d = tm.deadline, s = S() * (d.narrow ? .72 : .8);
    const x = fr.x + d.x * fr.k + 12, y = fr.y + (d.work + d.pub) / 2 * fr.k + 10;
    const a = formula([W('100 - 16'), O('=')], x, y, { scale: s, rot: -1 });
    const bx = x + a.w + 5, b = formula([W('84 ms spare')], bx, y - 1.5, { scale: s, rot: -1 });
    geo = { bx, bw: wordWidth('84 ms spare', s), y, s, fr, d };
    return keepInside([{ note: 'fig2' }, pencil(a), pencil(b)], fr.x, fr.r);
  };
  const verdictOps = () => {
    const { bx, bw, y, s, fr, d } = geo, vy = fr.y + (d.frame + d.work) / 2 * fr.k + 9;
    return keepInside([{ note: 'fig2-late' }, pen(strike('line43', bx, bx + bw, y - 7)), { wait: 120 },
      pen(word('late, CV goes out', bx - 30, vy, { scale: s, rot: -2 }))], fr.x, fr.r);
  };
  const svg = () => layer(f2);
  const median = () => svg().querySelectorAll('[data-note="fig2"]').forEach(g => { g.style.opacity = +$('#lat').value === 16 ? '' : '.2'; });
  const clear = () => { verdict?.cancel(); verdict = null; svg().querySelectorAll('[data-note="fig2-late"]').forEach(g => g.remove()); };
  const set = (on, instant) => {
    if (on === over || !geo) return; over = on; clear();
    if (on) verdict = play(svg(), verdictOps(), { instant: instant || still });
  };
  // hysteresis and a short debounce, so a hovering thumb doesn't make the pen jitter
  $('#lat').addEventListener('input', e => {
    clearTimeout(timer); const v = +e.target.value; median();
    timer = setTimeout(() => { if (v > 100) set(true); else if (v < 96) set(false); }, 220);
  });
  return { build, redo() { median(); if (over) { over = false; set(true, true); } } };
}

// [intro] the loading screen, first visit in a session only (README, "Additions"). On bare paper the pencil draws Eve's
// footprint and the 4.5 m ring from straight above (0.6 s); the hero's camera then tilts down into its home view while
// the ring's wave front brings the points in, the ink car takes over from the footprint and the type is set (0.75 s).
// The ring stays: it is the first stroke of the hero's working. index.html's head sets data-intro before the first paint
// (never without JS, under reduced motion, on a repeat visit or a deep link); a click, wheel, touch, key or scroll jumps
// to the end. If the hero is not ready when the pencil stops, the sketch holds for up to 1.2 s, then the page goes on.
function intro(plot, heroP, pose, introStrokes) {
  const html = document.documentElement, NS = 'http://www.w3.org/2000/svg';
  try { sessionStorage.setItem('intro', '1'); } catch (e) {}
  let h = null, done = false, pr = null, finish;
  const end = new Promise(r => { finish = (skip) => {
    if (done) return; done = true; pr?.cancel();
    for (const e of ['pointerdown', 'wheel', 'touchstart', 'keydown', 'scroll']) removeEventListener(e, skipNow, true);
    if (skip || html.dataset.intro !== 'out') delete html.dataset.intro; else setTimeout(() => delete html.dataset.intro, 500);
    // the hero goes to its home view before its working is built; the intro's own strokes go in the same frame
    heroP.then(x => x.pose(1), () => {}).finally(() => { svg.remove(); r(); });
  }; });
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'ink'); svg.setAttribute('aria-hidden', 'true');
  const halo = document.createElementNS(NS, 'g'); halo.setAttribute('class', 'halo'); svg.append(halo); plot.append(svg);
  const skipNow = () => finish(true);
  for (const e of ['pointerdown', 'wheel', 'touchstart', 'keydown', 'scroll']) addEventListener(e, skipNow, { capture: true, passive: true });
  if (scrollY > 10 || performance.now() > 1500) { finish(true); return end; }   // scrolled already, or too late to be worth it
  heroP.then(x => { h = x; }, () => {});
  // the plan view the hero's camera starts in (hero.mjs pose, k = 0): the same projection, before the hero has loaded
  const world = introStrokes(), plan = pose(plot.clientWidth, plot.clientHeight, 0).project;
  // the pencil waits (up to 0.6 s) for the hero's shaders to compile, so it is not stalled half-way through a line
  Promise.race([heroP.catch(() => {}), wait(600)]).then(() => { if (!done) sketch(); });
  const sketch = () => (pr = play(svg, world.map(s => [{ size: s.size, tool: 'pencil', pts: s.P.map(q => [...plan(q).slice(0, 2), q[3]]) }]), { gap: 10 })).then(async () => {
    for (let t = 0; !h && t < 1200 && !done; t += 50) await wait(50);   // hold the sketch while the hero loads
    if (done || !h) return finish(true);
    // from here the hero's own frames re-ink the sketch: the camera tilts, the footprint fades as the ink car comes in
    const paths = [...svg.querySelectorAll('g.note path')], halos = paths.map(() => halo.appendChild(document.createElementNS(NS, 'path')));
    let e = 0;
    h.onFrame(project => {
      if (done) return;
      world.forEach((s, i) => {
        const d = strokePath(s.P.map(q => project(q).slice(0, 2)), true, s.size, s.P.length, 'pencil');
        paths[i].setAttribute('d', d); halos[i].setAttribute('d', d);
        if (s.part === 'box') paths[i].style.opacity = halos[i].style.opacity = Math.max(0, 1 - e * 1.6).toFixed(2);
      });
    });
    const t0 = performance.now(), T = 650;
    const step = now => {
      if (done) return;
      const x = Math.min(1, (now - t0) / T); e = x < .5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2;
      if (x > .3) html.dataset.intro = 'out';                                   // the type sets in as the camera lands
      if (x < 1) { h.pose(e); requestAnimationFrame(step); } else finish(false);
    };
    requestAnimationFrame(step);
  });
  return end;
}

async function boot() {
  const has = s => !!$(s);
  // every file here is preloaded in the page's head (tools/check.cjs checks the two lists match)
  const [, M, rowsCsv, seg72, steer, mdn] = await Promise.all([
    has('[data-ink-host], [data-board]') && loadInk(data('ink.json')), has('#fig3') && json('masks.json'), has('#fig5') && fetch(data('paired-costs.csv')).then(r => r.text()),
    has('#bowl, [data-board=blog-comma]') && json('seg72.json'), has('#fig4') && json('steer12.json'), has('#fig9') && json('pen-mdn.json'),
  ]);
  // arriving from another page of the site (the head script added the expect link), wait for the first frame: by then a view
  // transition's pagereveal has marked the figure that morphed in (data-morph). A direct visit has nothing to wait for
  if ($('link[rel=expect]')) await Promise.race([new Promise(r => requestAnimationFrame(r)), wait(100)]);
  const figs = [], redo = [];   // figures to re-draw and notes to re-ink after a resize

  // Fig. 1 (home page only): if WebGL or the data is missing, the still image stays
  const plot = $('#fig1 .plot');
  if (plot) {
    const [{ hero: makeHero, pose }, { heroInk, introStrokes }] = await Promise.all([import('./hero.mjs'), import('./heroink.mjs')]);
    // Fig. 1 working (js/heroink.mjs): why the road points form rings, drawn in the frame's own 3-D space so it
    // turns with the cloud. It starts while the beam's first sweep is still going; while it shows, the typeset
    // "10 m" ring label steps aside (CSS, .sketched)
    // [intro] (below) plays first on a first visit; the ring it draws is the working's own, so the working starts with it
    const introOn = document.documentElement.dataset.intro === 'on' && !still, heroP = makeHero(plot, { still, intro: introOn });
    const introP = introOn ? intro(plot, heroP, pose, introStrokes) : wait(still ? 0 : 200);
    heroP.then(h => introP.then(() => { plot.classList.add('sketched'); heroInk(plot, h, { scale: plot.clientWidth > 900 ? 1 : 0.82, ringDone: introOn }); }))
      .catch(e => console.warn('hero stays a still:', e.message));
    if (introOn) await Promise.race([introP, wait(4000)]);   // [intro] what is below the fold is set up once it has landed
  }

  // Fig. 2
  const f2 = $('#fig2');
  if (f2) {
    const tm = timing(f2.querySelector('[data-fig=timing]'), $('#lat'), $('#lat-out')), n2 = fig2Notes(f2, tm);
    figs.push(tm); redo.push(n2);
    animateWhileVisible(f2, tm);
    inView(f2, async () => {
      tm.ready = true; // the running playhead is its own draw-in
      if (!still) { live.add(tm); if (!rafId) rafId = requestAnimationFrame(loop); }
      await wait(still ? 0 : 400);
      ink(f2, n2.build);
    });
  }

  // float32: the pencil derives the spacing, then the red pen strikes the wrong line and fixes it
  const f32 = $('#f32');
  if (f32) inView(f32, () => ink(f32, () => {
    const g = box(f32.querySelector('[data-gap=derive]'), f32), s = S() * .8, x = g.x + 2;
    const l1 = formula([W('2'), { sup: '22' }, O('≤'), W('4.8e6'), O('<'), W('2#2'), { sup: '23' }], x, g.y + 24, { scale: s, rot: -1 });
    const l2 = formula([{ frac: [[W('2#3'), { sup: '22#2' }], [W('2#4'), { sup: '23#2' }]] }, O('='), W('0.5 m apart')], x + 6, g.y + 66, { scale: s, rot: -1.5 });
    const full = box(f32.querySelector('.wrong'), f32), pre = box(f32.querySelector('pre'), f32), y = full.y + full.h * 0.55;
    return keepInside([{ note: 'f32' }, pencil(l1), pencil(l2), { wait: 350 },
      pen(strike('line12', full.x, full.r, y)), { wait: 180 }, pen(word('subtract first', pre.x + 2, pre.b + 26, { scale: S(), rot: -2.5 }))], 0, f32.clientWidth + 30);
  }), 0.6);

  // Table 1: the top guess's margin over constant velocity
  const t1 = $('#t1-note');
  if (t1) inView(t1, () => ink(t1, () => {
    const y = marginY(t1, $('#t1'), 'MTR, top guess only'), s = S() * .8;
    return [{ note: 't1' }, pencil(formula([W('1.68'), O('-'), W('1.53'), O('='), W('0.15 m')], 2, y, { scale: s }))];
  }), 0.5);

  // Fig. 4: the question a reader asks of an MTR video, answered by the licence
  const rf = $('#replay-film');
  if (rf) inView(rf, () => ink(rf, () => {
    const c = box(rf.querySelector('figcaption'), rf), s = S() * .85, w = wordWidth('on the car?', s);
    return [{ note: 'film' }, pencil(word('on the car?', c.x + 2, c.b + 26, { scale: s, rot: -1.5 })), { wait: 400 },
      pen(word('no', c.x + w + 16, c.b + 27, { scale: S(), rot: -3 }))];
  }), 0.6);

  // Fig. 5 and the fruit
  const f3 = $('#fig3');
  if (f3) {
    const mh = f3.querySelector('[data-fig=masks]'), mk = masks(mh, M);
    figs.push(mk); later(mh, mk);
    animateWhileVisible(f3, mk);
    inView(f3, async () => {
      if (mk.waiting) await mk.drawIn();
      drawn(mh, mk); mk.ready = true;
      if (!still) { live.add(mk); if (!rafId) rafId = requestAnimationFrame(loop); }
    });
  }
  const fruit = $('#fruit-note');
  if (fruit) inView(fruit, () => ink(fruit, () => {
    const y = marginY(fruit, fruit.previousElementSibling, 'mandarin'), s = S(), ww = wordWidth('orange', s * .9);
    return [{ note: 'fruit' }, pencil(word('orange', 2, y, { scale: s * .9, rot: -1.5 })), { wait: 350 },
      pen(strike('line2', 2, 2 + ww, y - 6)), { wait: 120 }, pen(word('mandarin', ww + 20, y + 2, { scale: s * .9, rot: -2.5 }))];
  }), 0.6);

  // blog/comma-controls.html, "Back at the wheel": "controller" struck (the handwritten "replay" beside it was removed at the owner's request)
  const rp = $('#replay-note');
  if (rp) inView(rp, () => ink(rp, () => {
    const y = marginY(rp, rp.previousElementSibling, 'a feedback controller'), s = S() * .9, ww = wordWidth('controller', s);
    return [{ note: 'replay' }, pencil(word('controller', 2, y, { scale: s, rot: -1.5 })), { wait: 350 },
      pen(strike('line43', 2, 2 + ww, y - 7))];
  }), 0.6);
  // Fig. 6 (blog/comma-controls.html Fig. 7): what the replay saved on average, and CEM-MPC against PID on its own four segments
  const f4 = $('#fig4');
  if (f4) {
    const dh = f4.querySelector('[data-fig=dots]'), dp = dots(dh, steer);
    figs.push(dp); later(dh, dp);
    inView(f4, async () => {
      if (dp.waiting) await dp.drawIn();
      drawn(dh, dp);
      await wait(still ? 0 : 250);
      ink(f4, () => {
        const fr = svgFrame(dp.svg, f4), s = S() * .8;
        const c = formula([W('76.3'), O('>'), W('73.5')], 0, 0, { scale: s }), cv = box(dp.marks.cem.val, f4), cy = fr.y + dp.marks.cem.cy * fr.k - 14;
        // on a phone the rows carry their sub-labels inline, so the line goes under the axis (CSS leaves room)
        const narrow = fr.w < 480, ww = wordWidth('worse', S());
        const cx = narrow ? fr.x + 4 : Math.max(fr.x + fr.w * .5, cv.r - c.w - ww - 18), cy2 = narrow ? fr.b + 22 : cy;
        return keepInside([{ note: 'fig6' }, pencil(formula([W('76.3'), O('>'), W('73.5')], cx, cy2, { scale: s })), { wait: 300 },
          pen(word('worse', cx + c.w + 12, cy2 + 1, { scale: S(), rot: -3 }))], 0, f4.clientWidth);
      });
    });
  }

  // Compare the mean change and the largest increase with the original thresholds.
  const rules = $('#rules');
  if (rules) inView(rules, () => ink(rules, () => {
    const [r1, r2] = rules.querySelectorAll('li'), b1 = box(r1, rules), b2 = box(r2, rules), s = S() * .72;
    const c1 = formula([{ frac: [[W('17.58'), O('-'), W('14.24')], [W('17.58#2')]] }, O('='), W('0.19'), O('≥'), W('0.02')], b1.x + 4, b2.y - 4 - .75 * 22 * s, { scale: s }); // the fraction spans -1.45 to +0.75 em: its foot sits just above rule 2, in rule 1's padding
    const c2 = formula([W('+1.08'), O('>'), W('1.0')], b2.x + 18, b2.b - 6, { scale: s * 1.05 });
    return keepInside([{ note: 'rules' }, pencil(c1), { wait: 250 }, pencil(c2)], 0, rules.clientWidth + 20);
  }), 0.9);

  // Fig. 7
  const f5 = $('#fig5');
  if (f5) {
    const rows = rowsCsv.trim().split('\n').slice(1).map(l => l.split(',')).map(([, a, b]) => ({ fixed: +a, wide: +b, d: +b - +a }));
    const ph = f5.querySelector('[data-fig=pairs]'), pr = pairs(ph, rows, $('#pair-out'));
    figs.push(pr); later(ph, pr);
    inView(f5, async () => {
      if (pr.waiting) await pr.drawIn();
      drawn(ph, pr);
      await wait(still ? 0 : 200);
      ink(f5, () => {   // the red pen rings the one segment that broke rule 2; the text and the dashed limit say why
        const fr = svgFrame(pr.svg, f5), px = fr.x + pr.p72.x * fr.k, py = fr.y + pr.p72.y * fr.k;
        const rg = pen(ring('circle21', px, py - 1, 28, 24, -10));
        if (!f5.closest('.home')) return [{ note: 'fig7' }, rg];
        // home, the comma.ai case in the real order: the rules were written first (typeset beside the figure), the scores
        // have just dropped in; the pencil checks segment 72 against rule 2, then the red pen rings it
        const g = box(f5.querySelector('.pen-gap'), f5), s = S() * .8;
        return keepInside([{ note: 'fig7' }, pencil(formula([W('+1.08'), O('>'), W('1.0')], g.x + 4, g.y + 26, { scale: s })), { wait: 250 }, rg], 0, f5.clientWidth);
      });
    });
  }

  // [cost bowl] (Section 4): segment 72's true cost over two adjacent steps and an exact descent down it, computed on the
  // page from its target; it turns slowly while on screen (never under reduced motion), and drags or arrow keys turn it
  const bwf = $('#bowl');
  if (bwf) {
    const bh = bwf.querySelector('[data-fig=bowl]'), bw = bowl(bh, seg72, { drawn: morphed(bh) });
    figs.push(bw); later(bh, bw);
    animateWhileVisible(bwf, bw);
    inView(bwf, () => { drawn(bh, bw); bw.ready = true; bw.start(); if (!still) { live.add(bw); if (!rafId) rafId = requestAnimationFrame(loop); } }, 0.4);
  }

  // About: the ICPC placing as a share of the field
  const aw = $('#awards');
  if (aw) inView(aw, () => ink(aw, () => {
    const dd = aw.querySelector('dd'), s = S() * .8, f = formula([W('20'), O('/'), W('98'), O('='), W('0.20')], 0, 0, { scale: s });
    let t = textBox(dd, '98 teams', aw, { last: true }), x = t.r + 14, y = t.b - 4;
    if (x + f.w > aw.clientWidth) { x = t.x; y = t.b + 20; }
    return [{ note: 'icpc' }, pencil(formula([W('20'), O('/'), W('98'), O('='), W('0.20')], x, y, { scale: s }))];
  }), 0.6);

  // Fig. 9: the pen is a prediction model too (its first point until it comes into view, then it writes)
  const f9 = $('#fig9');
  if (f9) {
    const pm = penModel(f9.querySelector('[data-fig=penmodel]'));
    figs.push(pm); pm.load(mdn);
    animateWhileVisible(f9, pm);
    inView(f9, () => {
      pm.ready = true;
      if (!still) { live.add(pm); if (!rafId) rafId = requestAnimationFrame(loop); }
    }, 0.3);
  }


  // ======== paper-d additions (README, "Additions"). Each [block] is one element: delete it (and its HTML) to drop it.
  // scroll-driven pieces register here; one passive listener updates those near the screen
  const onScroll = [];
  const scrolled = () => { for (const f of onScroll) { const r = f.el.getBoundingClientRect(); if (r.bottom > -200 && r.top < innerHeight + 200) f.fn(); } };
  addEventListener('scroll', () => requestAnimationFrame(scrolled), { passive: true });
  // 0 as el's top reaches a of the screen height, 1 at (a - span); if the page ends before that point can be scrolled
  // to, 1 at the bottom of the page instead, so a figure near the end still finishes
  const progress = (el, a = .85, span = .6) => {
    const r = el.getBoundingClientRect(), start = innerHeight * a;
    const lowest = r.top - (document.documentElement.scrollHeight - innerHeight - scrollY);   // el's top at max scroll
    const end = Math.min(start - 1, Math.max(innerHeight * (a - span), lowest));
    return Math.min(1, Math.max(0, (start - r.top) / (start - end)));
  };
  const at = (el, host) => box(el, host);

  // [pipeline sketch] the prediction node, from paper-c, written fast
  const pipe = $('#pipe .sketch-pad');
  // on home the sketch is the entry's figure, drawn across the column
  const pipeOps = () => {
    const narrow = pipe.clientWidth < 560, ops = pipelineOps(pipe, narrow);
    if (!pipe.closest('.home')) return ops;
    const b = bounds(ops), k = Math.max(1, Math.min(1.22, (pipe.clientWidth - 8) / (b.x1 - Math.min(0, b.x0))));
    for (const op of ops) if (Array.isArray(op)) for (const st of op) st.pts = st.pts.map(([x, y, t]) => [x * k, y * k, t]);
    pipe.style.height = Math.ceil(ops.H * k) + 'px';
    return ops;
  };
  if (pipe) {
    pipeOps(); const pf = {};
    if (morphed(pipe)) ink(pipe, pipeOps, { instant: true });   // it morphed in: written already
    else { later(pipe, pf); inView(pipe, () => ink(pipe, pipeOps).then(() => drawn(pipe, pf)), 0.5); }
  }
  // [frame queue] old frames dropped, the newest taken
  const skq = $('#sk-queue');
  if (skq) inView(skq, () => ink(skq, () => { const g = at(skq.querySelector('.anchor-gap'), skq); return queueOps(g.x + 4, g.y + 10, S() * .8); }), 0.6);
  // [float32 grid] values 0.5 m apart near 4.8e6 m
  const skg = $('#sk-grid');
  if (skg) inView(skg, () => ink(skg, () => { return gridOps(10, 42, Math.min(200, skg.clientWidth - 40), S() * .8); }), 0.8);   // part of the float32 note
  // [peel seam] the flap tearing along a seam
  const skp = $('#sk-peel');
  if (skp) inView(skp, () => ink(skp, () => peelOps(4, 24, S() * .8)), 0.8);
  // [fingerprint, lookup] how the steering replay picks its sequence: in the replay note's aside, under the strike
  const rpl = $('#replay-note');
  if (rpl) inView(rpl, () => wait(still ? 0 : 1400).then(() => ink(rpl, () => lookupOps(2, marginY(rpl, rpl.previousElementSibling, 'a feedback controller') + 50, S() * .78, rpl.clientWidth - 6), { append: true })), 0.6);
  // [sensor layout] the sensors from above, beside the placement schematic
  const sly = $('#sk-layout');
  if (sly) inView(sly, () => ink(sly, () => { const g = at(sly.querySelector('.anchor-gap'), sly); return layoutOps(g.x + 4, g.y + 26, Math.min(250, sly.clientWidth - 16), S() * .72); }), 0.6);

  // [exploded car] the placement schematic, coming apart as it scrolls; labels once it is apart
  const exf = $('#explode');
  if (exf) inView(exf, async () => {
    const { explode } = await import('./explode.mjs');
    const fx = await explode(exf.querySelector('.explode'), { still }).catch(e => { console.warn('no exploded car:', e.message); return null; });
    if (!fx) return;
    let labelled = false;
    const labels = () => {
      // each label at the free spot nearest its part, off the drawing, the other labels and their leaders, inside the
      // figure; the sensors stack up over one point, so those labels start out on alternating sides
      const c = at(exf.querySelector('canvas'), exf), L = fx.labels(), covered = fx.mask(), sc = S() * .78, ops = [{ note: 'explode' }], placed = [], leads = [];
      const side = { 'roof lidar': Math.PI, cameras: 0, rack: Math.PI, GNSS: 0, 'mirror lidar': Math.PI, compute: 0 };
      for (const k of ['roof lidar', 'cameras', 'rack', 'GNSS', 'compute', 'mirror lidar']) {
        const [ax, ay] = L[k], st = word(k, 0, 0, { scale: sc, rot: -1.5 }), b = bounds([st]), w = b.x1 - b.x0, h = b.y1 - b.y0;
        const { r } = freeSpot(w, h, ax, ay, side[k], r => {
          const p = [r[0] - 4, r[1] - 4, r[2] + 4, r[3] + 4];
          return covered(p) + placed.reduce((n, q) => n + overlap(p, q) / 20, 0) + leads.filter(sg => crosses(p, sg)).length * 4;
        }, [8, 18, 30, 46, 64, 86]);
        placed.push(r);
        for (const [px, py] of k === 'mirror lidar' ? [[ax, ay], L['mirror lidar 2']] : [[ax, ay]]) {   // both mirror lidars
          const ld = leader(r, px, py, px === ax ? 'q4' : 'q9');
          if (ld) { leads.push([ld[0].pts[0], ld[0].pts.at(-1)]); ops.push(pencil(ld.map(s => ({ ...s, pts: s.pts.map(([x, y, t]) => [c.x + x, c.y + y, t]) })))); }
        }
        ops.push(pencil(st.map(s => ({ ...s, label: k, pts: s.pts.map(([x, y, t]) => [c.x + r[0] - b.x0 + x, c.y + r[1] - b.y0 + y, t]) }))));
      }
      return ops;
    };
    const update = () => {
      fx.e = still ? 1 : progress(exf.querySelector('.explode'), .8, .45); fx.draw();
      if (!labelled && fx.e > .97) { labelled = true; ink(exf, labels); }
      const lay = exf.querySelector(':scope > svg.ink'); if (lay) lay.style.opacity = fx.e > .97 ? '' : '0';   // labels only once it is apart
    };
    onScroll.push({ el: exf, fn: update }); update();
    addEventListener('resize', () => { fx.resize(); update(); });
  }, 0.05);

  // [road strip] full-bleed schematic: constant velocity against model paths, with Quick, Draw! trees and a light
  const rdf = $('#road');
  if (rdf) {
    const rd = road(rdf.querySelector('[data-fig=road]'));
    figs.push(rd);
    inView(rdf, () => ink(rdf, () => {
      const o = at(rd.svg, rdf), { W, top, bot, xi, iw, narrow } = rd.geo, s = narrow ? 34 : 44, ops = [{ note: 'road' }];
      const trees = narrow ? [.18, .82] : [.06, .2, .4, .78, .9];
      trees.forEach((f, i) => ops.push(doodleOps(i % 2 ? 'tree#2' : 'tree', o.x + W * f, o.y + top - s * .62, s)));
      ops.push(doodleOps('light', o.x + xi - iw / 2 - s * .5, o.y + top - s * .6, s * .9));
      if (!narrow) ops.push(doodleOps('tree', o.x + W * .3, o.y + bot + s * .62, s), doodleOps('tree#2', o.x + W * .86, o.y + bot + s * .62, s));
      const cv = rd.marks.cv, tn = rd.marks.turn, sc = S() * .8;
      ops.push(pencil(word('straight on', o.x + cv.x - 30, o.y + cv.y - 12, { scale: sc, rot: -1.5 })), pencil(word('turns', o.x + tn.x, o.y + tn.y, { scale: sc, rot: -2 })));
      return ops;
    }), 0.3);
  }

  // [radar spread] the exploded module (v2) and two clocks drifting, then locked; drawn as it scrolls
  const raf = $('#radar');
  if (raf) {
    const puh = raf.querySelector('[data-fig=pulses]'), pu = pulses(puh), whole = still || morphed(puh);
    let puInked = false; later(puh, pu);
    const puUpdate = () => {
      pu.set(whole ? 1 : progress(puh, .9, .55));
      if (!puInked && (whole || progress(puh, .9, .55) >= 1)) {
        puInked = true; drawn(puh, pu);
        ink(raf, () => { const o = at(pu.svg, raf), { X, y2, h, fix } = pu.geo, sc = S() * .8;
          const ops = [{ note: 'radar' }, pencil(word('drift', o.x + X(fix * .62), o.y + y2 - h - 12, { scale: sc, rot: -2 })), { wait: 300 }, pencil(word('locked', o.x + X(fix + .2), o.y + y2 - h - 12, { scale: sc, rot: -1.5 }))];
          // home: the red pen rings the first pulse the radar missed (the figure's own dashed pulse)
          if (raf.closest('.home')) { const [m0, m1] = pu.geo.miss[0]; ops.push({ wait: 250 }, pen(ring('circle21', o.x + (m0 + m1) / 2, o.y + y2 - h / 2 + 1, m1 - m0 + 26, h + 16, -6))); }
          return ops; });
      }
    };
    onScroll.push({ el: raf, fn: puUpdate }); puUpdate();
    addEventListener('resize', () => { pu.render(); puUpdate(); });
  }
  // [whiteboard] paper-board: pencil boards on the project pages (js/boards.mjs). Reduced motion: drawn finished at once;
  // otherwise empty at its height until it scrolls into view, then drawn in one sweep (under 3 s)
  // the boards' data: splats' masks; controls' segment 72 (Fig. 4 plots its target and optimum)
  const D = { ...(M && { m1200: maskOutline([...M.both, ...M.gone], M.crop), m1560: maskOutline([...M.both, ...M.new], M.crop) }), seg72 };
  for (const bd of document.querySelectorAll('[data-board]')) {
    const B = board(bd, bd.dataset.board, D);
    figs.push(B);
    if (still) B.draw(); else { B.render('empty'); inView(bd, () => B.draw(), 0.25); }
  }
  // [blog heading] the blog index's title, written by the pen as the page opens; a resize rewrites it finished. Baked for
  // no-JS by tools/prerender.cjs like the figures
  const hand = $('[data-fig=hand]');
  if (hand) {
    const hd = { render(instant = true) {
      const k = innerWidth < 560 ? 2.2 : 3, st = pencil(word('Blog', 0, 0, { scale: k, rot: -2.5 })), b = bounds([st]);
      for (const s of st) { s.size = 2.9; s.pts = s.pts.map(([x, y, t]) => [x - b.x0 + 3, y - b.y0 + 4, t]); }
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), w = Math.ceil(b.x1 - b.x0 + 8), h = Math.ceil(b.y1 - b.y0 + 8);
      svg.setAttribute('class', 'ink'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.setAttribute('width', w); svg.setAttribute('height', h);
      hand.textContent = ''; hand.append(svg);
      return play(svg, [{ note: 'blog' }, st], { instant });
    } };
    figs.push(hd); hd.render(still);
  }
  // ======== paper-figs additions (home): working beside the entries, the closing drawing, drawn links
  // [teasers] home (paper-board): each case's margin holds one small drawing from its project's whiteboard, linking to it
  for (const t of document.querySelectorAll('a.teaser[data-teaser]'))
    inView(t, () => ink(t, () => teaserOps(t.dataset.teaser, t.clientWidth, t.clientHeight - 26)), 0.6);
  // [working] §2: how much of the 900 s the radar was degraded (the entry's 530 of 900 s), beside that line
  const w2 = $('#w2');
  if (w2) inView(w2, () => ink(w2, () => {
    const y = marginY(w2, $('#p2'), '900'), s = S() * .8;
    return [{ note: 'envgo' }, pencil(formula([W('530'), O('/'), W('900'), O('='), W('0.59')], 2, y, { scale: s }))];
  }), 0.6);
  // [working] §3: the share of the flesh at 1560 that was new (Fig. 5's caption: 79% already exposed, 21% new)
  const w3 = $('#w3');
  if (w3) inView(w3, () => ink(w3, () => [{ note: 'new' }, pencil(formula([W('100 - 79'), O('='), W('21')], 2, 24, { scale: S() * .8 }))]), 0.6);
  // [tailpiece] the page closes on the drawing it opened with: the intro's own strokes (Eve's footprint, the centre mark
  // on the roof lidar, the 4.5 m ring), from above, small, beside the contact. No words
  const tail = $('#tail');
  if (tail) {
    const { introStrokes } = await import('./heroink.mjs');
    inView(tail, () => ink(tail, () => {
      const k = innerWidth < 560 ? 12 : 13, cx = 4.6 * k + 6, cy = 62;   // px per metre; the ring's centre
      let t = 0;   // one after another, as the intro writes them (about 0.5 s)
      const st = introStrokes().map(q => { const pts = q.P.map(([x, y, , u]) => [cx + (x + 0.15) * k, cy - (y - 0.30) * k, t + u]); t = pts.at(-1)[2] + 10; return { size: 1.6, tool: 'pencil', pts }; });
      return [{ note: 'tail' }, st];
    }), 0.6);
  }

  // [drawn links] on hover or focus the pencil redraws a project link's underline, a different person's line each time,
  // and ends it in a two-stroke arrowhead where the typeset arrow was: about 150 ms. The text stays typeset. The blog index
  // marks its entry the same way, its title underlined as a reader marks a contents page (no typeset arrow there, no head)
  let nth = 0;
  for (const a of document.querySelectorAll('.home .more a, .shelf .post-title a, .shelf .more a')) {
    const host = a.parentNode; let svg = null;
    const on = () => {
      if (a.classList.contains('drawn')) return;
      a.classList.add('drawn'); svg?.remove();
      svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'lnk'); svg.setAttribute('aria-hidden', 'true'); host.append(svg);
      const hb = host.getBoundingClientRect(), fs = parseFloat(getComputedStyle(a).fontSize), rg = document.createRange(); rg.selectNodeContents(a);
      const rows = [];   // one underline per line of the link
      for (const r of rg.getClientRects()) { if (r.width < 2) continue; const q = rows.find(w => Math.abs(w.b - r.bottom) < 4); if (q) { q.l = Math.min(q.l, r.left); q.r = Math.max(q.r, r.right); } else rows.push({ l: r.left, r: r.right, b: r.bottom }); }
      const T = 105 / rows.length, st = [];
      rows.forEach((w, i) => {
        const y = w.b - hb.top - .14 * fs, [u] = line('q' + ((nth + i * 5) % 16), [w.l - hb.left, y], [w.r - hb.left, y + .5], { wobble: .6, cap: .9, size: 1.6, dur: T });
        u.pts = u.pts.map(([x, yy, t]) => [x, yy, t + i * T]); st.push(u);
        if (i === rows.length - 1 && a.querySelector('.arr')) {   // the head: two short strokes back from the tip
          const tip = [w.r - hb.left, y + .5], hd = .62 * fs;
          const [h1] = line('q' + ((nth + 7) % 16), [tip[0] - hd, tip[1] - hd * .62], tip, { wobble: .4, cap: .5, size: 1.8, dur: 22 });
          const [h2] = line('q' + ((nth + 11) % 16), tip, [tip[0] - hd, tip[1] + hd * .6], { wobble: .4, cap: .5, size: 1.8, dur: 22 });
          h1.pts = h1.pts.map(([x, yy, t]) => [x, yy, t + 106]); h2.pts = h2.pts.map(([x, yy, t]) => [x, yy, t + 130]); st.push(h1, h2);
        }
      });
      nth++;
      for (const q of st) q.tool = 'pencil';
      play(svg, [{ note: 'link' }, st], { gap: 0 });
    };
    const off = () => {
      if (a.matches(':hover') || document.activeElement === a) return;
      a.classList.remove('drawn'); const s = svg; svg = null;
      if (s) { s.querySelectorAll('g').forEach(g => { g.style.opacity = '0'; }); setTimeout(() => s.remove(), still ? 0 : 130); }
    };
    a.addEventListener('pointerenter', on); a.addEventListener('focus', on);
    a.addEventListener('pointerleave', () => setTimeout(off)); a.addEventListener('blur', () => setTimeout(off));
  }
  // ======== end of paper-d additions

  // re-draw at the new width after a resize, then re-ink at the finished state
  let rt; addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => {
      for (const f of figs) { f.render(); if (f.waiting) f.hide?.(); }
      for (const { host, build } of played) { const svg = layer(host); svg.textContent = ''; play(svg, build(), { instant: true }); }
      for (const n of redo) n.redo();
    }, 160);
  });
  document.documentElement.dataset.ready = '1';
}
boot().catch(e => { console.error(e); document.documentElement.dataset.ready = 'error'; });
