// Fig. 1: one merged lidar frame from Eve, drawn in WebGL as ink on paper.
// sweep.bin: int16 little-endian x,y,z in centimetres, base_link (x forward, y left, z up,
// origin 1.76 m above the road). A beam keeps going round; returns it has just passed
// darken and swell, then settle. The camera drifts slowly round the car. Everything stops
// when the figure is off screen or the tab is hidden; reduced motion draws one still frame.
// First visit only, the camera starts straight above the ring (pose k = 0) for the intro (js/main.mjs, [intro]).
import { loadCar, carGL } from './carink.mjs';
const GROUND = -1.76, TAU = Math.PI * 2;
const TARGET = [1.2, 0, GROUND + 0.6];       // look at the middle of the car
const FIRST_TURN = 2.4, TURN = 7;             // s: the opening sweep, then one turn every 7 s

const VS = `
attribute vec3 aPos; attribute float aAz;
uniform mat4 uMVP; uniform float uShift, uBeam, uReveal, uPx, uFresh, uFog, uRange, uWave;
varying float vA; varying vec3 vCol;
void main() {
  vec4 p = uMVP * vec4(aPos, 1.0);
  p.x += uShift * p.w;
  gl_Position = p;
  float lag = mod(uBeam - aAz, 6.2831853);
  float h = aPos.z + 1.76, r = length(aPos.xy);
  float seen = step(lag, uReveal) * step(r, uRange);
  float fresh = uFresh * exp(-lag * 1.6) + uWave * exp(-(uRange - r) * 0.4);
  float up = smoothstep(0.25, 2.2, h);
  float near = clamp((r - 2.5) / 10.0, 0.25, 1.0);
  float fog = 1.0 - 0.85 * smoothstep(uFog, uFog + 40.0, p.w);
  vA = seen * fog * near * (mix(0.55, 0.85, up) + 0.45 * fresh);
  vCol = mix(mix(vec3(0.42, 0.53, 0.72), vec3(0.15, 0.27, 0.50), up), vec3(0.08, 0.17, 0.38), fresh);
  gl_PointSize = clamp(uPx * (0.085 + 0.05 * up + 0.07 * fresh) / p.w, 1.2, 6.0);
}`;
const FS = `
precision mediump float;
varying float vA; varying vec3 vCol;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = vA * smoothstep(0.5, 0.3, d);
  if (a < 0.004) discard;
  gl_FragColor = vec4(vCol * a, a);
}`;
const LVS = `attribute vec3 aPos; uniform mat4 uMVP; uniform float uShift;
void main(){ vec4 p = uMVP * vec4(aPos, 1.0); p.x += uShift * p.w; gl_Position = p; }`;
const LFS = `precision mediump float; uniform vec4 uCol; void main(){ gl_FragColor = vec4(uCol.rgb * uCol.a, uCol.a); }`;

function shader(gl, type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
export function program(gl, vs, fs) {
  const p = gl.createProgram(); gl.attachShader(p, shader(gl, gl.VERTEX_SHADER, vs)); gl.attachShader(p, shader(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p;
}
export function mul(a, b) { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; } return o; }
export function perspective(fovy, asp, n, f) { const t = 1 / Math.tan(fovy / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); }
export function lookAt(e, c, u) {
  const sub = (a, b) => a.map((v, i) => v - b[i]), nrm = a => { const l = Math.hypot(...a); return a.map(v => v / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const z = nrm(sub(e, c)), x = nrm(cross(u, z)), y = cross(z, x);
  return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]);
}

// The camera. k = 1 is the home view, drifting with t (s) and the reader's drag; k = 0 is the intro's plan view,
// straight down on the 4.5 m ring with the car pointing up, the ring half the plot's short side across.
export function pose(W, H, k = 1, t = 0, view = { yaw: 0, pitch: 0 }) {
  const wide = W > 960, mix = (a, b) => a + (b - a) * k;
  // Match the CSS breakpoint. On tall screens fit both views inside the space beside the copy.
  const frame = wide ? Math.min(H, W * .68) : Math.min(W, H);
  const dist = mix(9.05 * H / (Math.tan(0.31) * frame), wide ? 34 * H / frame : (W / H < 0.9 ? 30 : 36));
  const shift = wide ? Math.max(.32, 440 / W) : 0;
  const camAz = mix(Math.PI, 3.55 + t * 0.028 + view.yaw);   // about 3.7 min per lap
  const el = mix(1.5, Math.max(0.12, Math.min(1.35, 0.5 + 0.04 * Math.sin(t * 0.21) + view.pitch)));
  const target = [mix(-0.15, TARGET[0]), mix(0.30, TARGET[1]), mix(GROUND, TARGET[2])];
  const eye = [target[0] + dist * Math.cos(el) * Math.cos(camAz), target[1] + dist * Math.cos(el) * Math.sin(camAz), target[2] + dist * Math.sin(el)];
  const m = mul(perspective(0.62, W / H, 0.5, 200), lookAt(eye, target, [0, 0, 1]));
  const project = p => {
    const x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    return [((x / w + shift) * 0.5 + 0.5) * W, (0.5 - y / w * 0.5) * H, w];
  };
  return { camAz, dist, shift, eye, target, mvp: m, project };
}

export async function hero(plot, { still = false, intro = false } = {}) {
  const canvas = plot.querySelector('canvas');
  const gl = canvas.getContext('webgl', { antialias: true, premultipliedAlpha: true, alpha: true });
  if (!gl) throw new Error('no WebGL');
  const raw = new Int16Array(await (await fetch('data/sweep.bin')).arrayBuffer());
  const n = raw.length / 3, pos = new Float32Array(n * 3), az = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = raw[3 * i] / 100, y = raw[3 * i + 1] / 100, z = raw[3 * i + 2] / 100;
    pos.set([x, y, z], 3 * i); az[i] = (Math.atan2(y, x) + TAU) % TAU;
  }
  const P = program(gl, VS, FS), L = program(gl, LVS, LFS);
  const buf = (data) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return b; };
  const bPos = buf(pos), bAz = buf(az);
  // hairlines: the car's footprint, range rings at 10 and 20 m, and the beam
  const ringPts = r => Array.from({ length: 128 }, (_, k) => [r * Math.cos(k / 128 * TAU), r * Math.sin(k / 128 * TAU), GROUND]).flat();
  const car = [[-0.9, -0.9], [3.3, -0.9], [3.3, 0.9], [-0.9, 0.9]].map(([x, y]) => [x, y, GROUND]).flat();
  const bCar = buf(new Float32Array(car)), bR10 = buf(new Float32Array(ringPts(10))), bR20 = buf(new Float32Array(ringPts(20)));
  const bBeam = gl.createBuffer();
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST);

  const labels = plot.querySelectorAll('.range span');
  const view = { yaw: 0, pitch: 0 };               // the reader's drag, added to the drift
  let W = 1, H = 1, dpr = 1, cam = null;
  let k = intro ? 0 : 1, c0 = 0, range = intro ? 3 : 1e4, wave = intro ? 1 : 0;   // the intro's pose, set by main.mjs; c0: the clock at its hand-off
  const hooks = [];                                 // called after every draw with (project, eye): the pen's 3D notes
  let inkCar = null;                                // carGL, lazy: loaded after the opening sweep has started
  function size() {
    const r = canvas.getBoundingClientRect(); dpr = Math.min(2, devicePixelRatio || 1);
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
  }
  function lines(b, count, mode, col) {
    gl.useProgram(L);
    gl.uniformMatrix4fv(gl.getUniformLocation(L, 'uMVP'), false, cam.mvp); gl.uniform1f(gl.getUniformLocation(L, 'uShift'), cam.shift);
    gl.uniform4fv(gl.getUniformLocation(L, 'uCol'), col);
    const a = gl.getAttribLocation(L, 'aPos'); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 3, gl.FLOAT, false, 0, 0);
    gl.drawArrays(mode, 0, count);
  }
  let frames = 0;
  function draw(t, beam, reveal, freshOn) {
    cam = pose(W, H, k, t, view); plot.dataset.frames = ++frames;
    const { mvp, shift, eye, camAz, project } = cam;
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    // Eve in ink (js/carink.mjs), once loaded: paper first, so the points behind the car are hidden
    if (inkCar) { inkCar.fill({ mvp, shift, paper: [0.969, 0.961, 0.937, 1] }); gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.depthFunc(gl.LEQUAL); }
    const ringA = Math.min(1, reveal / TAU) * 0.35, front = r => Math.min(1, Math.max(0, (range - r + 3) / 3));   // the intro's wave front passes each ring
    lines(bR10, 128, gl.LINE_LOOP, [0.38, 0.37, 0.35, ringA * front(10)]); lines(bR20, 128, gl.LINE_LOOP, [0.38, 0.37, 0.35, ringA * 0.8 * front(20)]);
    if (freshOn) {
      gl.bindBuffer(gl.ARRAY_BUFFER, bBeam);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, GROUND, 40 * Math.cos(beam), 40 * Math.sin(beam), GROUND]), gl.DYNAMIC_DRAW);
      lines(bBeam, 2, gl.LINES, [0.38, 0.37, 0.35, 0.45 * freshOn]);
    }
    gl.useProgram(P);
    const u = k => gl.getUniformLocation(P, k);
    gl.uniformMatrix4fv(u('uMVP'), false, mvp); gl.uniform1f(u('uShift'), shift); gl.uniform1f(u('uBeam'), beam);
    gl.uniform1f(u('uReveal'), reveal); gl.uniform1f(u('uFresh'), freshOn); gl.uniform1f(u('uRange'), range); gl.uniform1f(u('uWave'), wave);
    gl.uniform1f(u('uPx'), H * dpr / (2 * Math.tan(0.31))); gl.uniform1f(u('uFog'), cam.dist + 5);
    const aP = gl.getAttribLocation(P, 'aPos'), aA = gl.getAttribLocation(P, 'aAz');
    gl.bindBuffer(gl.ARRAY_BUFFER, bPos); gl.enableVertexAttribArray(aP); gl.vertexAttribPointer(aP, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, bAz); gl.enableVertexAttribArray(aA); gl.vertexAttribPointer(aA, 1, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.POINTS, 0, n);
    gl.disableVertexAttribArray(aA);
    if (inkCar) inkCar.ink({ mvp, eye, shift, res: [W * dpr, H * dpr], width: 0.9 * dpr, color: [0.11, 0.115, 0.125, Math.min(1, reveal / TAU) * 0.8 * k] });
    else if (k === 1) lines(bCar, 4, gl.LINE_LOOP, [0.1, 0.11, 0.12, Math.min(1, reveal / TAU)]);   // the footprint, until the car loads
    gl.disable(gl.DEPTH_TEST); gl.depthMask(true);
    // range labels sit on the ring point nearest the reader
    [10].forEach((r, i) => {
      const [x, y] = project([r * Math.cos(camAz), r * Math.sin(camAz), GROUND]);
      labels[i].style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; labels[i].style.opacity = ringA * front(r) ? 1 : 0;
    });
    for (const f of hooks) f(project, eye, cam.target);
  }

  size();
  setTimeout(() => loadCar().then(c => { inkCar = carGL(gl, c); if (still) still1(); plot.dataset.car = '1'; }).catch(e => console.warn('car stays a footprint:', e.message)), still || intro ? 0 : 1200);
  let clock = 0, last = 0, running = false, visible = true, raf = 0;
  const beamAt = c => c < FIRST_TURN ? TAU * (1 - (1 - c / FIRST_TURN) ** 2) : TAU + (c - FIRST_TURN) / TURN * TAU;
  const frame = now => {
    raf = 0; if (!running) return;
    clock += Math.min(0.05, (now - (last || now)) / 1000); last = now;
    drawNow();
    raf = requestAnimationFrame(frame);
  };
  const setRunning = on => {
    if (still) return;
    running = on && visible && !document.hidden;
    if (running && !raf) { last = 0; raf = requestAnimationFrame(frame); }
  };
  const still1 = () => draw(0, 0, TAU * 2, 0);
  const drawNow = () => {
    if (k < 1) draw(0, 0, TAU * 2, 0);              // the intro: no beam, the points come in behind its wave front
    else if (c0) draw(clock - c0, beamAt(clock), TAU * 2, Math.min(1, (clock - c0) / 0.8));   // after it, the beam fades in
    else { const b = beamAt(clock); draw(clock, b, b, 1); }
  };
  plot.classList.add('live');
  if (still) still1();
  new IntersectionObserver(es => { visible = es.some(e => e.isIntersecting); setRunning(true); }, { threshold: 0.05 }).observe(plot);
  document.addEventListener('visibilitychange', () => setRunning(true));

  // drag (or arrow keys) to look round; the pen notes belong to the home view, so they step aside
  const reset = plot.querySelector('.reset');
  const moved = () => { plot.classList.add('rotated'); reset.hidden = false; if (still) draw(0, 0, TAU * 2, 0); };
  let drag = null;
  canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, id: e.pointerId, decided: e.pointerType !== 'touch' }; });
  canvas.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.decided) { if (Math.abs(dx) + Math.abs(dy) < 8) return; if (Math.abs(dy) > Math.abs(dx)) { drag = null; return; } drag.decided = true; }
    canvas.setPointerCapture(drag.id);
    view.yaw -= dx * 0.006; view.pitch += dy * 0.004; drag.x = e.clientX; drag.y = e.clientY; moved();
  });
  const end = () => { drag = null; };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('keydown', e => {
    const d = { ArrowLeft: [0.08, 0], ArrowRight: [-0.08, 0], ArrowUp: [0, 0.06], ArrowDown: [0, -0.06] }[e.key];
    if (!d) return; e.preventDefault(); view.yaw += d[0]; view.pitch += d[1]; moved();
  });
  reset.addEventListener('click', () => { view.yaw = 0; view.pitch = 0; plot.classList.remove('rotated'); reset.hidden = true; if (still) still1(); canvas.focus(); });
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { size(); if (still) still1(); }, 100); });

  return {
    // the pen's 3D notes draw from here: f(project, eye, target) after every frame (and now, once, if still)
    onFrame(f) { hooks.push(f); if (still) still1(); else drawNow(); },
    // the intro's camera and wave front, 0 to 1 (js/main.mjs, [intro]); at 1 the hero carries on from its home view
    pose(v) {
      if (k === 1) return;
      k = Math.min(1, v); range = k < 1 ? 3 + 47 * k ** 1.6 : 1e4; wave = 1 - k ** 3;
      if (k === 1) c0 = clock = FIRST_TURN;
    },
  };
}
