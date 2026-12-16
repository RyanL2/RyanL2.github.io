// The placement schematic in section 1: the same ink model of Eve (js/carink.mjs), from a fixed three-quarter
// view, coming apart as the figure scrolls through the screen: rack, sensors and GNSS lift by v2's offsets, the
// compute slides out behind. Draws only on scroll and resize (nothing runs while it is still or off screen).
import { loadCar, carGL } from './carink.mjs';
import { mul, perspective, lookAt } from './hero.mjs';

export async function explode(host, { still = false } = {}) {
  const canvas = host.querySelector('canvas'), gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true });
  if (!gl) throw new Error('no WebGL');
  const car = await loadCar(), draw = carGL(gl, car), api = { e: still ? 1 : 0 };
  const T = [0.3, 0.3, -0.05], eye = [T[0] + 6.2, T[1] + 5.2, T[2] + 2.9];   // front left, a little above; T high enough for the lifted parts
  let W = 1, H = 1, dpr = 1, mvp = null;
  const size = () => {
    const r = canvas.getBoundingClientRect(); dpr = Math.min(2, devicePixelRatio || 1); W = Math.max(1, r.width); H = Math.max(1, r.height);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); gl.viewport(0, 0, canvas.width, canvas.height);
    mvp = mul(perspective(W / H > 1.2 ? 0.62 : 0.8, W / H, 0.5, 100), lookAt(eye, T, [0, 0, 1]));
  };
  const off = e => Object.fromEntries(Object.entries(car.explode).map(([k, d]) => [k, d.map(v => v * e)]));
  api.project = p => {
    const m = mvp, x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    return [(x / w * .5 + .5) * W, (.5 - y / w * .5) * H];
  };
  // what each label points at once the car is fully apart: the middle of the part as drawn. "rack" is the roof rack's
  // frame (rack_frame), not the lidar's mount on it (rack_tower); "mirror lidar" names both mirror lidars: it sits by
  // the one clear of the body in this view (lidar_r) and a second leader reaches the far one (lidar_l)
  const mid = Object.fromEntries(car.parts.map(p => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < p.V.length; i++) { lo[i % 3] = Math.min(lo[i % 3], p.V[i]); hi[i % 3] = Math.max(hi[i % 3], p.V[i]); }
    return [p.name, lo.map((v, k) => (v + hi[k]) / 2)]; }));
  api.labels = () => {
    const o = off(1), at = k => api.project(mid[k].map((v, i) => v + (o[k] || [0, 0, 0])[i]));
    return { 'roof lidar': at('lidar_top'), cameras: at('cameras'), GNSS: at('gnss'), rack: at('rack_frame'), 'mirror lidar': at('lidar_r'), 'mirror lidar 2': at('lidar_l'), compute: at('compute') };
  };
  api.draw = () => {
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const ex = off(api.e);
    draw.fill({ mvp, explode: ex, paper: [0.969, 0.961, 0.937, 1] });
    draw.ink({ mvp, eye, explode: ex, res: [W * dpr, H * dpr], width: 1.15 * dpr, color: [0.11, 0.115, 0.125, 0.9] });
  };
  // where the drawing is once fully apart, in CSS px cells of `cell` (1 = car, fill or ink): the labels keep off it
  api.mask = (cell = 4) => {
    const e0 = api.e; api.e = 1; api.draw();
    const w = canvas.width, h = canvas.height, px = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    api.e = e0; api.draw();
    const cw = Math.ceil(W / cell), ch = Math.ceil(H / cell), grid = new Uint8Array(cw * ch);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3] > 16) grid[Math.floor((h - 1 - y) / dpr / cell) * cw + Math.floor(x / dpr / cell)] = 1;
    // cells covered within rectangle r (CSS px, canvas space); outside the canvas counts as covered
    return r => { let n = 0; for (let y = Math.floor(r[1] / cell); y <= Math.floor(r[3] / cell); y++) for (let x = Math.floor(r[0] / cell); x <= Math.floor(r[2] / cell); x++) n += x < 0 || y < 0 || x >= cw || y >= ch ? 1 : grid[y * cw + x]; return n; };
  };
  // scroll progress: 0 as the figure's top reaches 80% of the screen height, 1 once it is 35% from the top
  api.progress = () => { const r = host.getBoundingClientRect(); return Math.min(1, Math.max(0, (innerHeight * .8 - r.top) / (innerHeight * .45))); };
  size(); api.draw();
  api.resize = () => { size(); api.draw(); };
  return api;
}
