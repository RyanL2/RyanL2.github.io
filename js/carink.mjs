// Eve, WATonomous's Kia Soul with its sensor rack, drawn in ink: v2's model (../v2/models/car.glb) coarsened by
// tools/car_lines.py into data/car.bin. Each part's triangles fill with paper, so the car hides the points and its own
// far side; ink goes on creases (faces more than 50 deg apart), open borders, the model's feature lines, and, every
// frame, on the edges that turn into the silhouette from where the eye is. Lines are screen-space quads, so they keep
// a pen width at any pixel ratio. Used by the hero (inside the lidar frame) and by the exploded figure in section 1.
// Coordinates are the lidar frame's (base_link, metres); `explode` moves parts by v2's offsets.
import { program } from './hero.mjs';

const CREASE = Math.cos(50 * Math.PI / 180);
const FILL_VS = `attribute vec3 aPos; uniform mat4 uMVP; uniform float uShift; uniform vec3 uOff;
void main(){ vec4 p = uMVP * vec4(aPos + uOff, 1.0); p.x += uShift * p.w; gl_Position = p; }`;
const FILL_FS = `precision mediump float; uniform vec4 uCol; void main(){ gl_FragColor = vec4(uCol.rgb * uCol.a, uCol.a); }`;
const LINE_VS = `attribute vec3 aA, aB; attribute vec2 aSE; uniform mat4 uMVP; uniform float uShift, uW; uniform vec3 uOff; uniform vec2 uRes;
void main(){
  vec4 a = uMVP * vec4(aA + uOff, 1.0), b = uMVP * vec4(aB + uOff, 1.0);
  a.x += uShift * a.w; b.x += uShift * b.w;
  vec2 sa = a.xy / a.w * uRes, sb = b.xy / b.w * uRes, d = sb - sa;
  d = length(d) > 1e-4 ? normalize(d) : vec2(1.0, 0.0);
  vec4 p = aSE.y < 0.5 ? a : b;
  p.xy += (vec2(-d.y, d.x) * aSE.x + d * (aSE.y < 0.5 ? -0.5 : 0.5)) * uW / uRes * p.w;
  gl_Position = p;
}`;

// one fetch and parse for the whole page: the hero and the placement schematic share it
let carP = null;
export const loadCar = () => (carP ||= parseCar(new URL('../data/', import.meta.url).href));
async function parseCar(base) {
  const [meta, buf] = await Promise.all([fetch(base + 'car.json').then(r => r.json()), fetch(base + 'car.bin').then(r => r.arrayBuffer())]);
  let o = 0; const parts = [];
  for (const p of meta.parts) {
    const V = new Float32Array(new Int16Array(buf, o, p.nv * 3)).map(v => v / 1000); o += p.nv * 6;
    const T = new Uint16Array(buf.slice(o, o + p.nt * 6)); o += p.nt * 6;
    // face normals and centroids, then every edge with its faces: creases and borders are fixed ink, the rest
    // are silhouette candidates
    const fn = new Float32Array(p.nt * 3), fc = new Float32Array(p.nt * 3), edges = new Map();
    for (let f = 0; f < p.nt; f++) {
      const [a, b, c] = [T[3 * f], T[3 * f + 1], T[3 * f + 2]], A = V.subarray(3 * a, 3 * a + 3), B = V.subarray(3 * b, 3 * b + 3), C = V.subarray(3 * c, 3 * c + 3);
      const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], w = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1;
      fn.set(n.map(x => x / l), 3 * f); fc.set([0, 1, 2].map(k => (A[k] + B[k] + C[k]) / 3), 3 * f);
      for (const [i, j] of [[a, b], [b, c], [c, a]]) { const k = i < j ? i * 65536 + j : j * 65536 + i; const e = edges.get(k); if (e) e.push(f); else edges.set(k, [f]); }
    }
    const crease = [], sil = [];
    for (const [k, fs] of edges) {
      const i = Math.floor(k / 65536), j = k % 65536;
      if (fs.length !== 2) { crease.push(i, j); continue; }
      const [f, g] = fs, d = fn[3 * f] * fn[3 * g] + fn[3 * f + 1] * fn[3 * g + 1] + fn[3 * f + 2] * fn[3 * g + 2];
      if (d < CREASE) crease.push(i, j); else sil.push(i, j, f, g);
    }
    parts.push({ name: p.name, V, T, fn, fc, crease, sil: Int32Array.from(sil) });
  }
  const lines = new Float32Array(new Int16Array(buf, o, meta.nl * 6)).map(v => v / 1000);
  return { parts, lines, anchors: meta.anchors, explode: meta.explode };
}

// quads for a list of segments: 6 vertices each, attributes aA(3) aB(3) aSE(2)
function quads(seg, n) {
  const out = new Float32Array(n * 48);
  for (let s = 0; s < n; s++) {
    const A = seg.subarray(6 * s, 6 * s + 3), B = seg.subarray(6 * s + 3, 6 * s + 6);
    [[-1, 0], [1, 0], [-1, 1], [1, 0], [1, 1], [-1, 1]].forEach(([side, end], v) => out.set([A[0], A[1], A[2], B[0], B[1], B[2], side, end], s * 48 + v * 8));
  }
  return out;
}

export function carGL(gl, car) {
  const F = program(gl, FILL_VS, FILL_FS), L = program(gl, LINE_VS, FILL_FS);
  const buf = data => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return b; };
  const parts = car.parts.map(p => {
    const tri = new Float32Array(p.T.length * 3); p.T.forEach((v, i) => tri.set(p.V.subarray(3 * v, 3 * v + 3), 3 * i));
    const seg = new Float32Array(p.crease.length * 3); p.crease.forEach((v, i) => seg.set(p.V.subarray(3 * v, 3 * v + 3), 3 * i));
    const extra = p.name === 'body' ? car.lines : null;   // the model's own feature lines belong to the body
    const all = extra ? Float32Array.from([...seg, ...extra]) : seg;
    return { ...p, bTri: buf(tri), nTri: p.T.length, bEdge: buf(quads(all, all.length / 6)), nEdge: all.length / 6, bSil: gl.createBuffer() };
  });
  const attrib = (prog, name, size, stride, off) => { const a = gl.getAttribLocation(prog, name); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, size, gl.FLOAT, false, stride, off); return a; };
  const silSeg = new Float32Array(200000);
  return {
    // fill: paper-coloured triangles into the depth buffer, pushed back a little so their own edges win
    fill({ mvp, shift = 0, explode = {}, paper }) {
      gl.useProgram(F); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
      gl.uniformMatrix4fv(gl.getUniformLocation(F, 'uMVP'), false, mvp); gl.uniform1f(gl.getUniformLocation(F, 'uShift'), shift);
      gl.uniform4fv(gl.getUniformLocation(F, 'uCol'), paper);
      for (const p of parts) {
        gl.uniform3fv(gl.getUniformLocation(F, 'uOff'), explode[p.name] || [0, 0, 0]);
        gl.bindBuffer(gl.ARRAY_BUFFER, p.bTri); const a = attrib(F, 'aPos', 3, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, p.nTri * 3); gl.disableVertexAttribArray(a);
      }
      gl.disable(gl.POLYGON_OFFSET_FILL);
    },
    // ink: creases and feature lines, then this frame's silhouette edges
    ink({ mvp, eye, shift = 0, explode = {}, res, width = 1, color }) {
      gl.useProgram(L); gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.depthFunc(gl.LEQUAL);
      const u = k => gl.getUniformLocation(L, k);
      gl.uniformMatrix4fv(u('uMVP'), false, mvp); gl.uniform1f(u('uShift'), shift); gl.uniform2fv(u('uRes'), [res[0] / 2, res[1] / 2]);
      gl.uniform1f(u('uW'), width); gl.uniform4fv(u('uCol'), color);
      const draw = (b, n) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); const a = [attrib(L, 'aA', 3, 32, 0), attrib(L, 'aB', 3, 32, 12), attrib(L, 'aSE', 2, 32, 24)]; gl.drawArrays(gl.TRIANGLES, 0, n * 6); a.forEach(x => gl.disableVertexAttribArray(x)); };
      for (const p of parts) {
        const off = explode[p.name] || [0, 0, 0], ex = eye[0] - off[0], ey = eye[1] - off[1], ez = eye[2] - off[2];
        gl.uniform3fv(u('uOff'), off);
        draw(p.bEdge, p.nEdge);
        const { sil, fn, fc, V } = p; let n = 0;
        for (let i = 0; i < sil.length && n < silSeg.length / 6; i += 4) {
          const f = sil[i + 2], g = sil[i + 3];
          const sf = fn[3 * f] * (ex - fc[3 * f]) + fn[3 * f + 1] * (ey - fc[3 * f + 1]) + fn[3 * f + 2] * (ez - fc[3 * f + 2]);
          const sg = fn[3 * g] * (ex - fc[3 * g]) + fn[3 * g + 1] * (ey - fc[3 * g + 1]) + fn[3 * g + 2] * (ez - fc[3 * g + 2]);
          if ((sf > 0) === (sg > 0)) continue;
          silSeg.set(V.subarray(3 * sil[i], 3 * sil[i] + 3), 6 * n); silSeg.set(V.subarray(3 * sil[i + 1], 3 * sil[i + 1] + 3), 6 * n + 3); n++;
        }
        if (!n) continue;
        gl.bindBuffer(gl.ARRAY_BUFFER, p.bSil); gl.bufferData(gl.ARRAY_BUFFER, quads(silSeg, n), gl.DYNAMIC_DRAW);
        draw(p.bSil, n);
      }
      gl.depthMask(true);
    },
  };
}
