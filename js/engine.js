/* Small WebGL2 renderer for the Sakhir Adventure Park model.
   Static geometry is merged into a few buffers; every vertex carries a
   group id so a slide can fade, highlight or hide parts of the model. */
'use strict';

const M4 = {
  persp(fovy, asp, n, f) {
    const t = 1 / Math.tan(fovy / 2), nf = 1 / (n - f);
    return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) * nf, -1, 0, 0, 2 * f * n * nf, 0]);
  },
  lookAt(e, c, u) {
    let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2];
    let l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
    let xx = u[1] * zz - u[2] * zy, xy = u[2] * zx - u[0] * zz, xz = u[0] * zy - u[1] * zx;
    l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return new Float32Array([xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0,
      -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1]);
  },
  mul(a, b) {
    const o = new Float32Array(16);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s;
    }
    return o;
  },
  inv(m) {
    const a = m, o = new Float32Array(16);
    const b00 = a[0] * a[5] - a[1] * a[4], b01 = a[0] * a[6] - a[2] * a[4], b02 = a[0] * a[7] - a[3] * a[4];
    const b03 = a[1] * a[6] - a[2] * a[5], b04 = a[1] * a[7] - a[3] * a[5], b05 = a[2] * a[7] - a[3] * a[6];
    const b06 = a[8] * a[13] - a[9] * a[12], b07 = a[8] * a[14] - a[10] * a[12], b08 = a[8] * a[15] - a[11] * a[12];
    const b09 = a[9] * a[14] - a[10] * a[13], b10 = a[9] * a[15] - a[11] * a[13], b11 = a[10] * a[15] - a[11] * a[14];
    const d = 1 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
    o[0] = (a[5] * b11 - a[6] * b10 + a[7] * b09) * d; o[1] = (a[2] * b10 - a[1] * b11 - a[3] * b09) * d;
    o[2] = (a[13] * b05 - a[14] * b04 + a[15] * b03) * d; o[3] = (a[10] * b04 - a[9] * b05 - a[11] * b03) * d;
    o[4] = (a[6] * b08 - a[4] * b11 - a[7] * b07) * d; o[5] = (a[0] * b11 - a[2] * b08 + a[3] * b07) * d;
    o[6] = (a[14] * b02 - a[12] * b05 - a[15] * b01) * d; o[7] = (a[8] * b05 - a[10] * b02 + a[11] * b01) * d;
    o[8] = (a[4] * b10 - a[5] * b08 + a[7] * b06) * d; o[9] = (a[1] * b08 - a[0] * b10 - a[3] * b06) * d;
    o[10] = (a[12] * b04 - a[13] * b02 + a[15] * b00) * d; o[11] = (a[9] * b02 - a[8] * b04 - a[11] * b00) * d;
    o[12] = (a[5] * b07 - a[4] * b09 - a[6] * b06) * d; o[13] = (a[0] * b09 - a[1] * b07 + a[2] * b06) * d;
    o[14] = (a[13] * b01 - a[12] * b03 - a[14] * b00) * d; o[15] = (a[8] * b03 - a[9] * b01 + a[10] * b00) * d;
    return o;
  },
  frame(p, t, u) { // model matrix from position, forward (t) and up (u)
    let sx = u[1] * t[2] - u[2] * t[1], sy = u[2] * t[0] - u[0] * t[2], sz = u[0] * t[1] - u[1] * t[0];
    const l = Math.hypot(sx, sy, sz) || 1; sx /= l; sy /= l; sz /= l;
    const ux = t[1] * sz - t[2] * sy, uy = t[2] * sx - t[0] * sz, uz = t[0] * sy - t[1] * sx;
    return new Float32Array([sx, sy, sz, 0, ux, uy, uz, 0, t[0], t[1], t[2], 0, p[0], p[1], p[2], 1]);
  },
};

/* Geometry builder: flat-shaded triangles with colour and group. */
class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.g = []; }
  get count() { return this.p.length / 3; }
  tri(a, b, c, col, grp, nrm, inPt) {
    let n = nrm;
    if (inPt) {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (nx * (a[0] - inPt[0]) + ny * (a[1] - inPt[1]) + nz * (a[2] - inPt[2]) < 0) { const t = b; b = c; c = t; }
    }
    if (!n) {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1;
      n = [nx / l, ny / l, nz / l];
    }
    for (const v of [a, b, c]) { this.p.push(v[0], v[1], v[2]); this.c.push(col[0], col[1], col[2]); this.g.push(grp); }
    for (let i = 0; i < 3; i++) this.n.push(n[0], n[1], n[2]);
  }
  triN(a, b, c, na, nb, nc, col, grp) { // smooth normals
    for (const [v, n] of [[a, na], [b, nb], [c, nc]]) {
      this.p.push(v[0], v[1], v[2]); this.n.push(n[0], n[1], n[2]); this.c.push(col[0], col[1], col[2]); this.g.push(grp);
    }
  }
  quad(a, b, c, d, col, grp, nrm, inPt) { this.tri(a, b, c, col, grp, nrm, inPt); this.tri(a, c, d, col, grp, nrm, inPt); }
  box(cx, cy, cz, sx, sy, sz, col, grp, rotY = 0, colTop) {
    const c = Math.cos(rotY), s = Math.sin(rotY);
    const P = (x, y, z) => [cx + x * c - z * s, cy + y, cz + x * s + z * c];
    const hx = sx / 2, hz = sz / 2;
    const v = [P(-hx, 0, -hz), P(hx, 0, -hz), P(hx, 0, hz), P(-hx, 0, hz), P(-hx, sy, -hz), P(hx, sy, -hz), P(hx, sy, hz), P(-hx, sy, hz)];
    const C = [cx, cy + sy / 2, cz];
    this.quad(v[4], v[7], v[6], v[5], colTop || col, grp, null, C);
    this.quad(v[0], v[1], v[5], v[4], col, grp, null, C); this.quad(v[1], v[2], v[6], v[5], col, grp, null, C);
    this.quad(v[2], v[3], v[7], v[6], col, grp, null, C); this.quad(v[3], v[0], v[4], v[7], col, grp, null, C);
  }
  // prism between two points with square-ish section (w across, h along 'up')
  beam(a, b, w, h, col, grp, upHint = [0, 1, 0]) {
    let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]; const L = Math.hypot(tx, ty, tz); if (L < 1e-6) return;
    tx /= L; ty /= L; tz /= L;
    let u = upHint; if (Math.abs(tx * u[0] + ty * u[1] + tz * u[2]) > 0.95) u = [1, 0, 0];
    let sx = ty * u[2] - tz * u[1], sy = tz * u[0] - tx * u[2], sz = tx * u[1] - ty * u[0]; let l = Math.hypot(sx, sy, sz); sx /= l; sy /= l; sz /= l;
    const ux = sy * tz - sz * ty, uy = sz * tx - sx * tz, uz = sx * ty - sy * tx;
    const o = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [sx * i * w / 2 + ux * j * h / 2, sy * i * w / 2 + uy * j * h / 2, sz * i * w / 2 + uz * j * h / 2]);
    const A = o.map(d => [a[0] + d[0], a[1] + d[1], a[2] + d[2]]), B = o.map(d => [b[0] + d[0], b[1] + d[1], b[2] + d[2]]);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(A[i], A[j], B[j], B[i], col, grp); }
  }
  // tube along a polyline with per-point frames (smooth shading)
  tube(pts, sides, rad, col, grp, frames) {
    const ring = [];
    for (let i = 0; i < pts.length; i++) {
      const [s, u] = frames[i]; const r = [];
      for (let k = 0; k < sides; k++) {
        const a = k / sides * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        const n = [s[0] * ca + u[0] * sa, s[1] * ca + u[1] * sa, s[2] * ca + u[2] * sa];
        r.push([[pts[i][0] + n[0] * rad, pts[i][1] + n[1] * rad, pts[i][2] + n[2] * rad], n]);
      }
      ring.push(r);
    }
    for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < sides; k++) {
      const k2 = (k + 1) % sides, a = ring[i][k], b = ring[i][k2], c = ring[i + 1][k2], d = ring[i + 1][k];
      this.triN(a[0], d[0], c[0], a[1], d[1], c[1], col, grp); this.triN(a[0], c[0], b[0], a[1], c[1], b[1], col, grp);
    }
  }
  cyl(x, y0, z, y1, rad, sides, col, grp) {
    for (let k = 0; k < sides; k++) {
      const a0 = k / sides * Math.PI * 2, a1 = (k + 1) / sides * Math.PI * 2;
      const p0 = [x + rad * Math.cos(a0), y0, z + rad * Math.sin(a0)], p1 = [x + rad * Math.cos(a1), y0, z + rad * Math.sin(a1)];
      const n0 = [Math.cos(a0), 0, Math.sin(a0)], n1 = [Math.cos(a1), 0, Math.sin(a1)];
      const q0 = [p0[0], y1, p0[2]], q1 = [p1[0], y1, p1[2]];
      this.triN(p0, q0, q1, n0, n0, n1, col, grp); this.triN(p0, q1, p1, n0, n1, n1, col, grp);
    }
  }
}

const VS = `#version 300 es
in vec3 aP; in vec3 aN; in vec3 aC; in float aG;
uniform mat4 uVP; uniform mat4 uM; uniform vec4 uGrp[20]; uniform vec4 uGrp2[20];
out vec3 vN; out vec3 vC; out vec3 vW; out float vA; out float vH; out float vD; out float vG;
void main(){
  int g = int(aG + 0.5);
  vec4 st = uGrp[g]; vec4 st2 = uGrp2[g];
  vec3 p = aP; p.y += st.z;
  vec4 w = uM * vec4(p, 1.0);
  vW = w.xyz; vN = mat3(uM) * aN; vC = aC; vA = st.x; vH = st.y; vD = st2.x; vG = st2.y;
  gl_Position = uVP * w;
  if (st.w < 0.001) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const FS = `#version 300 es
precision highp float;
in vec3 vN; in vec3 vC; in vec3 vW; in float vA; in float vH; in float vD; in float vG;
uniform vec3 uEye; uniform vec3 uSun; uniform float uTime; uniform vec3 uHi; uniform float uFog; uniform float uWarm;
out vec4 o;
void main(){
  vec3 n = normalize(vN); if (dot(n, uEye - vW) < 0.0) n = -n;
  float dif = max(dot(n, uSun), 0.0);
  float hemi = 0.5 + 0.5 * n.y;
  vec3 sky = vec3(0.62, 0.74, 0.92), grd = vec3(0.86, 0.80, 0.70);
  vec3 amb = mix(grd, sky, hemi) * 0.56;
  vec3 v = normalize(uEye - vW);
  float spec = pow(max(dot(reflect(-uSun, n), v), 0.0), 40.0) * 0.25;
  vec3 sunC = mix(vec3(1.0, 0.95, 0.86), vec3(1.0, 0.70, 0.45), uWarm);
  vec3 col = vC * (amb * mix(vec3(1.0), vec3(0.85, 0.78, 0.85), uWarm) + dif * sunC * 0.78) + spec * sunC;
  float alpha = vA;
  if (vG > 0.0) { // insulated blue glazing: sky reflection + fresnel
    vec3 rd = reflect(-v, n);
    vec3 skyR = mix(mix(vec3(0.80, 0.85, 0.92), vec3(0.98, 0.78, 0.6), uWarm), mix(vec3(0.25, 0.45, 0.82), vec3(0.35, 0.35, 0.62), uWarm), clamp(rd.y * 1.6, 0.0, 1.0));
    float fr = 0.18 + 0.82 * pow(1.0 - max(dot(n, v), 0.0), 3.0);
    col = mix(col, skyR, vG * fr * 0.75);
    alpha = mix(vA, 1.0, vG * fr * 0.55);
  }
  float pulse = 0.65 + 0.35 * sin(uTime * 3.2);
  col = mix(col, uHi * (0.75 + 0.45 * dif), clamp(vH, 0.0, 1.0) * 0.72 * pulse + clamp(vH, 0.0, 1.0) * 0.12);
  col = mix(col, col * 0.28 + vec3(0.05, 0.08, 0.2), clamp(vD, 0.0, 1.0));
  float d = length(uEye - vW);
  float f = 1.0 - exp(-d * uFog);
  col = mix(col, mix(vec3(0.78, 0.84, 0.92), vec3(0.95, 0.76, 0.6), uWarm), f * 0.8);
  if (vA < 0.01) discard;
  o = vec4(col, alpha);
}`;
const SKY_VS = `#version 300 es
in vec2 aP; out vec2 vP; void main(){ vP = aP; gl_Position = vec4(aP, 0.9999, 1.0); }`;
const SKY_FS = `#version 300 es
precision highp float; in vec2 vP; uniform mat4 uIVP; uniform vec3 uSun; uniform float uWarm; out vec4 o;
void main(){
  vec4 a = uIVP * vec4(vP, -1.0, 1.0); vec4 b = uIVP * vec4(vP, 1.0, 1.0);
  vec3 d = normalize(b.xyz / b.w - a.xyz / a.w);
  float h = d.y;
  vec3 top = mix(vec3(0.24, 0.45, 0.82), vec3(0.30, 0.38, 0.70), uWarm), hor = mix(vec3(0.82, 0.86, 0.92), vec3(0.99, 0.74, 0.52), uWarm), low = mix(vec3(0.80, 0.76, 0.68), vec3(0.62, 0.50, 0.45), uWarm);
  vec3 c = h > 0.0 ? mix(hor, top, pow(clamp(h, 0.0, 1.0), 0.55)) : mix(hor, low, clamp(-h * 4.0, 0.0, 1.0));
  float s = max(dot(d, uSun), 0.0);
  c += vec3(1.0, 0.85, 0.6) * (pow(s, 600.0) * 2.5 + pow(s, 12.0) * 0.18);
  o = vec4(c, 1.0);
}`;

class Renderer {
  constructor(canvas) {
    this.cv = canvas;
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL2 not available');
    this.gl = gl;
    this.prog = this.mk(VS, FS); this.sky = this.mk(SKY_VS, SKY_FS);
    this.layers = []; this.dyn = [];
    this.grp = new Float32Array(80); this.grp2 = new Float32Array(80);
    for (let i = 0; i < 20; i++) { this.grp[i * 4] = 1; this.grp[i * 4 + 3] = 1; }
    this.sun = norm([-0.45, 0.78, 0.43]); this.hi = [0.96, 0.71, 0.18]; this.fog = 0.0011;
    const sb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, sb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    this.skyVao = gl.createVertexArray(); gl.bindVertexArray(this.skyVao);
    const loc = gl.getAttribLocation(this.sky, 'aP'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    this.U = {}; for (const n of ['uVP', 'uM', 'uGrp', 'uGrp2', 'uEye', 'uSun', 'uTime', 'uHi', 'uFog', 'uWarm']) this.U[n] = gl.getUniformLocation(this.prog, n);
    this.SU = { uIVP: gl.getUniformLocation(this.sky, 'uIVP'), uSun: gl.getUniformLocation(this.sky, 'uSun'), uWarm: gl.getUniformLocation(this.sky, 'uWarm') }; this.warm = 0;
    this.I4 = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  }
  mk(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
      gl.attachShader(p, sh);
    }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  }
  upload(geo) {
    const gl = this.gl, vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const put = (name, arr, size) => {
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
      const l = gl.getAttribLocation(this.prog, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 0, 0);
    };
    put('aP', geo.p, 3); put('aN', geo.n, 3); put('aC', geo.c, 3); put('aG', geo.g, 1);
    gl.bindVertexArray(null);
    return { vao, n: geo.count };
  }
  addLayer(geo, transparent = false) { const l = this.upload(geo); l.tr = transparent; this.layers.push(l); return l; }
  render(cam, time, dynDraws) {
    const gl = this.gl, w = this.cv.width, h = this.cv.height;
    gl.viewport(0, 0, w, h); gl.depthMask(true); gl.clearColor(0.8, 0.85, 0.92, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const P = M4.persp(cam.fov, w / h, 0.5, 4000); P[8] = -(cam.sx || 0); P[9] = -(cam.sy || 0); const V = M4.lookAt(cam.eye, cam.target, cam.up || [0, 1, 0]);
    const VP = M4.mul(P, V); this.VP = VP; this.W = w; this.H = h;
    gl.disable(gl.DEPTH_TEST); gl.useProgram(this.sky);
    gl.uniformMatrix4fv(this.SU.uIVP, false, M4.inv(VP)); gl.uniform3fv(this.SU.uSun, this.sun); gl.uniform1f(this.SU.uWarm, this.warm);
    gl.bindVertexArray(this.skyVao); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    gl.useProgram(this.prog);
    gl.uniformMatrix4fv(this.U.uVP, false, VP); gl.uniform4fv(this.U.uGrp, this.grp); gl.uniform4fv(this.U.uGrp2, this.grp2);
    gl.uniform3fv(this.U.uEye, cam.eye); gl.uniform3fv(this.U.uSun, this.sun); gl.uniform1f(this.U.uTime, time);
    gl.uniform3fv(this.U.uHi, this.hi); gl.uniform1f(this.U.uFog, this.fog); gl.uniform1f(this.U.uWarm, this.warm);
    gl.disable(gl.BLEND); gl.depthMask(true);
    gl.uniformMatrix4fv(this.U.uM, false, this.I4);
    for (const l of this.layers) if (!l.tr) { gl.bindVertexArray(l.vao); gl.drawArrays(gl.TRIANGLES, 0, l.n); }
    for (const d of dynDraws) { gl.uniformMatrix4fv(this.U.uM, false, d.m); gl.bindVertexArray(d.layer.vao); gl.drawArrays(gl.TRIANGLES, 0, d.layer.n); }
    gl.uniformMatrix4fv(this.U.uM, false, this.I4);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    for (const face of [gl.FRONT, gl.BACK]) {
      gl.cullFace(face);
      for (const l of this.layers) if (l.tr) { gl.bindVertexArray(l.vao); gl.drawArrays(gl.TRIANGLES, 0, l.n); }
    }
    gl.disable(gl.CULL_FACE); gl.depthMask(true);
  }
  project(p) { // world -> css pixels; null when behind camera
    const m = this.VP; const x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13];
    const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; if (w < 0.5) return null;
    const dpr = this.W / this.cv.clientWidth;
    return [(x / w * 0.5 + 0.5) * this.W / dpr, (1 - (y / w * 0.5 + 0.5)) * this.H / dpr];
  }
}
function norm(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
function hex(h) { return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255]; }
