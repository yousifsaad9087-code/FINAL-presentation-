/* Procedural model of Sakhir Adventure Park built from the project data.
   x = east, z = south, y = up (m). Plan angle a: x = r cos a, z = r sin a
   (0 = east, 90 = south, 180 = west, 270 = north). */
'use strict';

const G = { GROUND: 0, ROAD: 1, BLDG: 2, GLASS: 3, BALC: 4, FRAME: 5, CLAD: 6, DRUM: 7, COL: 8, TIE: 9, TRACK: 10, SUP: 11,
  TRAIN: 12, PV: 13, SHADE: 14, CARS: 15, HPLANE: 16, Z1: 17, Z2: 18, Z3: 19 };

const DATA = {
  domeR: 40, domeH: 35, drumH: 11, Rs: (40 * 40 + 24 * 24) / 48, Cy: 11 - 24 + 0, // sphere centre fixed below
  ringIn: 69.9, ringOut: 82.5, roof: 11, floor1: 5, balcony: 6,
  zones: [
    { name: 'Zone 1', a0: 55, a1: 125, rows: [46, 49, 54, 56, 62, 64], g: G.Z1 },
    { name: 'Zone 2', a0: -40, a1: 40, rows: [54, 57, 63, 65, 69, 72], g: G.Z2 },
    { name: 'Zone 3', a0: 187.5, a1: 262.5, rows: [50, 53, 58, 61, 67, 67], g: G.Z3 },
  ],
  rowR: [[118, 123.5], [123.5, 129], [135, 140.5], [140.5, 146], [152, 157.5], [157.5, 163]],
};
DATA.Cy = -10.333;

const RAD = Math.PI / 180;
const PP = (a, r, y) => [r * Math.cos(a * RAD), y, r * Math.sin(a * RAD)];
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const C = {
  sand: hex('D8C29E'), plaza: hex('F0ECE4'), plaza2: hex('E6E0D5'), domeFloor: hex('AEB9CC'), grass: hex('8DA95B'),
  asphalt: hex('3E4249'), park: hex('5A5F67'), line: hex('EDEDED'),
  wall: hex('ECE7DE'), wall2: hex('E1DBD0'), roof: hex('C7CAD0'), glass: hex('2D67AE'), glassIn: hex('6E9FD3'),
  slab: hex('D6D2CA'), rail: hex('A9CBEA'), steel: hex('E6EAF0'), frame: hex('8EA9D4'), node: hex('5F7DB3'), clad: hex('3F77C2'), sky: hex('6E9BD1'),
  drum: hex('4A82C8'), conc: hex('B9BDC5'), tie: hex('59616F'), trk: hex('F5B62E'), spine: hex('F07D3A'), sup: hex('8D99AC'),
  blue: hex('2A4FD6'), yel: hex('F5B62E'), dark: hex('23272F'), pv: hex('1A2A4C'), pvFrame: hex('CDD2D9'), shade: hex('F3F3F1'),
  trunk: hex('8A6B4A'), frond: hex('4F7E39'), plant: hex('AEB3BB'), hp: hex('F07D3A'),
};

function buildScene(R) {
  const op = new Geo(), tr = new Geo();
  const rnd = rng(7);

  /* ---------- ground, roads, landscape ---------- */
  disc(op, 0, 1600, -0.05, C.sand, G.GROUND, 72);
  annulus(op, 0, 100, 0.01, C.plaza2, G.GROUND, 0, 360, 96);
  annulus(op, 84, 99, 0.03, C.grass, G.GROUND, 0, 360, 96);
  for (let a = 0; a < 360; a += 7.5) annulus(op, DATA.domeR, DATA.ringIn, 0.03, (a / 7.5) % 2 ? C.plaza : C.plaza2, G.GROUND, a, a + 7.5, 2);
  disc(op, 0, DATA.domeR, 0.035, C.domeFloor, G.GROUND, 64);
  for (const a of [90, 0, 180]) { // paved approaches through the lawn
    const w = a === 90 ? 30 : 16; const c = Math.cos(a * RAD), s = Math.sin(a * RAD);
    op.box(c * 91.5, 0.02, s * 91.5, Math.abs(c) > 0.5 ? 17 : w, 0.03, Math.abs(c) > 0.5 ? w : 17, C.plaza, G.GROUND);
  }
  annulus(op, 100, 112, 0.05, C.asphalt, G.ROAD, 0, 360, 128);
  for (let a = 0; a < 360; a += 4.5) { // dashed centre line
    const p0 = PP(a, 106, 0.08), p1 = PP(a + 1.6, 106, 0.08); op.beam(p0, p1, 0.22, 0.02, C.line, G.ROAD);
  }

  /* ---------- parking zones, canopies, PV, cars ---------- */
  const tilt = Math.tan(26 * RAD);
  const parkingStats = { bays: 0, pv: 0 };
  for (const Z of DATA.zones) {
    annulus(op, 112, 169, 0.045, C.park, Z.g, Z.a0, Z.a1, 40);
    Z.rows.forEach((count, ri) => {
      const [r0, r1] = DATA.rowR[ri], rc = (r0 + r1) / 2;
      const arc = rc * (Z.a1 - Z.a0) * RAD, nL = 2 + Math.floor(arc / 100), segs = nL - 1;
      const free = arc - nL * 6 - count * 2.7, gap = free / segs;
      let placed = 0, s = 0;
      for (let k = 0; k < segs; k++) {
        const n = Math.round(count * (k + 1) / segs) - Math.round(count * k / segs);
        s += 6 + gap / 2;
        for (let b = 0; b < n; b++) {
          const sm = s + b * 2.7 + 1.35, am = Z.a0 + sm / rc / RAD, da = 1.3 / rc / RAD;
          bay(op, r0, r1, am, da, ri < 4, Z.g);
          placed++;
        }
        s += n * 2.7 + gap / 2;
      }
      parkingStats.bays += placed; if (ri < 4) parkingStats.pv += placed;
    });
  }
  function bay(g, r0, r1, am, da, pv, zg) {
    // stall lines
    const l0 = PP(am - da, r0 + 0.2, 0.07), l1 = PP(am - da, r1 - 0.2, 0.07);
    g.beam(l0, l1, 0.12, 0.02, C.line, zg);
    // canopy: plane tilted 26 deg, falling towards the south (+z)
    const ctr = PP(am, (r0 + r1) / 2, 0), hc = 3.5;
    const corner = (a, r) => { const p = PP(a, r, 0); p[1] = Math.min(5.2, Math.max(2.3, hc - tilt * (p[2] - ctr[2]))); return p; };
    const ins = 0.12, ri0 = r0 + ins, ri1 = r1 - ins, a0 = am - da * 0.96, a1 = am + da * 0.96;
    const q = [corner(a0, ri0), corner(a1, ri0), corner(a1, ri1), corner(a0, ri1)];
    const up = (p, d) => [p[0], p[1] + d, p[2]];
    g.quad(q[0], q[1], q[2], q[3], pv ? C.pvFrame : C.shade, pv ? G.PV : G.SHADE);
    if (pv) { // four 550 W modules
      for (let m = 0; m < 4; m++) {
        const t0 = m / 4 + 0.012, t1 = (m + 1) / 4 - 0.012;
        const L = (u, v) => { // bilinear on canopy
          const a = [q[0][0] + (q[1][0] - q[0][0]) * v, q[0][1] + (q[1][1] - q[0][1]) * v, q[0][2] + (q[1][2] - q[0][2]) * v];
          const b = [q[3][0] + (q[2][0] - q[3][0]) * v, q[3][1] + (q[2][1] - q[3][1]) * v, q[3][2] + (q[2][2] - q[3][2]) * v];
          return up([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u], 0.06);
        };
        g.quad(L(t0, 0.04), L(t0, 0.96), L(t1, 0.96), L(t1, 0.04), C.pv, G.PV);
      }
    }
    const ch = Math.min(q[0][1], q[1][1], q[2][1], q[3][1]);
    g.box(ctr[0], 0, ctr[2], 0.18, ch, 0.18, C.pvFrame, G.SHADE);
    if (rnd() < 0.62) { // parked car, nose towards the aisle
      const cols = ['F2F2F0', 'C9CDD2', '2B2E33', '8A9099', 'B23A2E', '2F4F86', 'D9CFBF', 'F2F2F0', '4A4F57'];
      const col = hex(cols[Math.floor(rnd() * cols.length)]);
      const rot = Math.atan2(-Math.cos(am * RAD), Math.sin(am * RAD));
      g.box(ctr[0], 0.22, ctr[2], 1.82, 0.72, 4.4, col, G.CARS, rot);
      const k = 0.25; const off = PP(am, (r0 + r1) / 2 + (rnd() < 0.5 ? -k : k), 0);
      g.box(off[0], 0.94, off[2], 1.62, 0.52, 2.2, hex('2E3B4E'), G.CARS, rot, col);
    }
  }

  /* ---------- palms ---------- */
  const palm = (x, z, h) => {
    op.cyl(x, 0, z, h, 0.22, 6, C.trunk, G.CARS);
    for (let k = 0; k < 7; k++) {
      const a = k / 7 * Math.PI * 2 + rnd(), L = 3.2, dx = Math.cos(a), dz = Math.sin(a);
      const t = [x, h, z], m = [x + dx * L * 0.6, h + 0.6, z + dz * L * 0.6], e = [x + dx * L, h - 1.1, z + dz * L];
      const sx = -dz * 0.55, sz = dx * 0.55;
      op.tri(t, [m[0] + sx, m[1], m[2] + sz], [m[0] - sx, m[1], m[2] - sz], C.frond, G.CARS);
      op.tri([m[0] + sx, m[1], m[2] + sz], e, [m[0] - sx, m[1], m[2] - sz], C.frond, G.CARS);
    }
  };
  for (let a = 0; a < 360; a += 6) {
    if (Math.abs(((a - 90 + 540) % 360) - 180) < 12 || Math.abs(((a + 540) % 360) - 180) < 8 || Math.abs(((a - 180 + 540) % 360) - 180) < 8) continue;
    const p = PP(a + 3, 92.5, 0); palm(p[0], p[2], 6.5 + rnd() * 2);
  }
  for (const Z of DATA.zones) for (let a = Z.a0 + 3; a < Z.a1; a += 7) { const p = PP(a, 173, 0); palm(p[0], p[2], 6 + rnd() * 2); }

  /* ---------- ring building ---------- */
  const Ri = DATA.ringIn, Ro = DATA.ringOut, H = DATA.roof, N = 144;
  const inSector = (a, c, w) => Math.abs(((a - c + 540) % 360) - 180) < w;
  for (let i = 0; i < N; i++) {
    const a0 = i * 360 / N, a1 = (i + 1) * 360 / N, am = (a0 + a1) / 2;
    const out = [0, 6, 0], inn = PP(am, Ro + 20, 6);
    // outer wall incl. parapet
    tr.quad(PP(a0, Ro, 0), PP(a1, Ro, 0), PP(a1, Ro, H + 1.2), PP(a0, Ro, H + 1.2), i % 2 ? C.wall : C.wall2, G.BLDG, null, out);
    tr.quad(PP(a0, Ro - 0.35, H), PP(a1, Ro - 0.35, H), PP(a1, Ro - 0.35, H + 1.2), PP(a0, Ro - 0.35, H + 1.2), C.wall2, G.BLDG, null, PP(am, Ro + 5, H));
    tr.quad(PP(a0, Ro - 0.35, H + 1.2), PP(a1, Ro - 0.35, H + 1.2), PP(a1, Ro, H + 1.2), PP(a0, Ro, H + 1.2), C.wall, G.BLDG, null, PP(am, Ro, H));
    // inner wall facing the circulation ring
    tr.quad(PP(a0, Ri, 0), PP(a1, Ri, 0), PP(a1, Ri, H + 0.6), PP(a0, Ri, H + 0.6), C.wall2, G.BLDG, null, inn);
    tr.quad(PP(a0, Ri, H + 0.6), PP(a1, Ri, H + 0.6), PP(a1, Ri + 0.3, H + 0.6), PP(a0, Ri + 0.3, H + 0.6), C.wall, G.BLDG, null, PP(am, Ri, 0));
    tr.quad(PP(a0, Ri + 0.3, H), PP(a1, Ri + 0.3, H), PP(a1, Ri + 0.3, H + 0.6), PP(a0, Ri + 0.3, H + 0.6), C.wall, G.BLDG, null, PP(am, Ri, H));
    // roof slab
    tr.quad(PP(a0, Ri + 0.3, H), PP(a1, Ri + 0.3, H), PP(a1, Ro - 0.35, H), PP(a0, Ro - 0.35, H), C.roof, G.BLDG, null, PP(am, (Ri + Ro) / 2, 0));
    // façade glazing
    const south = am > 0 && am < 180, north = am > 235 && am < 305;
    const gq = (r, y0, y1, ref) => tr.quad(PP(a0, r, y0), PP(a1, r, y0), PP(a1, r, y1), PP(a0, r, y1), C.glass, G.GLASS, null, ref);
    if (inSector(am, 90, 26) || inSector(am, 0, 17)) gq(Ro + 0.08, 0.3, 10.4, out);
    else {
      if (!north) gq(Ro + 0.08, 0.9, 3.9, out);
      if (south) gq(Ro + 0.08, 6.1, 9.5, out);
      if (north && i % 6 === 0) gq(Ro + 0.08, 7.5, 9.5, out);
    }
    if (!(am > 250 && am < 290)) tr.quad(PP(a0, Ri - 0.08, 0.4), PP(a1, Ri - 0.08, 0.4), PP(a1, Ri - 0.08, 4.2), PP(a0, Ri - 0.08, 4.2), C.glassIn, G.GLASS, null, inn);
    if (south) tr.quad(PP(a0, Ri - 0.08, 5.6), PP(a1, Ri - 0.08, 5.6), PP(a1, Ri - 0.08, 9.6), PP(a0, Ri - 0.08, 9.6), C.glassIn, G.GLASS, null, inn);
    // façade fins
    if (i % 2 === 0) { const p = PP(a0, Ro + 0.3, 0); tr.box(p[0], 0, p[2], 0.6, H + 1.2, 0.16, C.wall, G.BLDG, Math.atan2(-Math.cos(a0 * RAD), Math.sin(a0 * RAD)) + Math.PI / 2); }
    // balcony at +5.000, west exit -> south -> east entrance
    if (south) {
      const y = DATA.floor1, rb = Ri - DATA.balcony;
      op.quad(PP(a0, rb, y), PP(a1, rb, y), PP(a1, Ri, y), PP(a0, Ri, y), C.slab, G.BALC);
      op.quad(PP(a0, rb, y - 0.35), PP(a1, rb, y - 0.35), PP(a1, Ri, y - 0.35), PP(a0, Ri, y - 0.35), C.slab, G.BALC);
      op.quad(PP(a0, rb, y - 0.35), PP(a1, rb, y - 0.35), PP(a1, rb, y), PP(a0, rb, y), C.wall2, G.BALC);
      tr.quad(PP(a0, rb + 0.05, y), PP(a1, rb + 0.05, y), PP(a1, rb + 0.05, y + 1.1), PP(a0, rb + 0.05, y + 1.1), C.rail, G.BALC, null, [0, 3, 0]);
      op.beam(PP(a0, rb + 0.05, y + 1.12), PP(a1, rb + 0.05, y + 1.12), 0.08, 0.06, C.steel, G.BALC);
      if (i % 3 === 0) { const c = PP(a0, rb + 0.6, 0); op.cyl(c[0], 0, c[2], y - 0.35, 0.25, 8, C.conc, G.BALC); }
    }
  }
  // lobbies
  const lobby = (a, w, d, h) => {
    const rot = Math.atan2(-Math.cos(a * RAD), Math.sin(a * RAD)), c = PP(a, Ro + d / 2 - 0.5, 0);
    tr.box(c[0], 0, c[2], w, h, d, C.glass, G.GLASS, rot);
    const c2 = PP(a, Ro + d / 2 + 0.8, 0); tr.box(c2[0], h, c2[2], w + 3, 0.7, d + 3.5, C.wall, G.BLDG, rot);
    for (const s of [-1, 1]) { const p = PP(a + s * (w / 2 + 0.8) / (Ro + d) / RAD, Ro + d + 2.2, 0); op.box(p[0], 0, p[2], 0.45, h, 0.45, C.wall, G.BLDG); }
  };
  lobby(90, 23.5, 10, 9.0); lobby(0, 14, 12.5, 8.0);

  /* ---------- dome: columns, ring beam, drum glazing ---------- */
  const T = window.TRACK, nT = T.p.length / 3;
  const cross = []; // where the coaster passes through the drum
  for (let i = 0; i < nT; i++) {
    const j = (i + 1) % nT, r0 = Math.hypot(T.p[i * 3], T.p[i * 3 + 2]), r1 = Math.hypot(T.p[j * 3], T.p[j * 3 + 2]);
    if ((r0 - 40) * (r1 - 40) < 0) cross.push(((Math.atan2(T.p[i * 3 + 2], T.p[i * 3]) / RAD) + 360) % 360);
  }
  for (let k = 0; k < 16; k++) {
    const a = k * 22.5, p = PP(a, 40, 0);
    op.box(p[0], 0, p[2], 1.2, 11, 1.2, C.conc, G.COL, a * RAD);
    const ta = PP(a, 40.6, 11.45), tb = PP(a, 69.9, 11.45);
    op.beam(ta, tb, 0.3, 0.9, C.tie, G.TIE);
    const b0 = a, b1 = a + 22.5, portal = cross.some(c => c > b0 && c < b1);
    for (let m = 0; m < 4; m++) {
      const g0 = b0 + 0.9 + m * (20.7 / 4), g1 = g0 + 20.7 / 4;
      tr.quad(PP(g0, 39.7, portal ? 9.3 : 0.2), PP(g1, 39.7, portal ? 9.3 : 0.2), PP(g1, 39.7, 10.2), PP(g0, 39.7, 10.2), C.drum, G.DRUM, null, [0, 5, 0]);
      if (m) { const mp = PP(g0, 39.75, 0); op.box(mp[0], portal ? 9.3 : 0, mp[2], 0.14, portal ? 0.9 : 10.2, 0.2, C.steel, G.COL, g0 * RAD); }
    }
    if (portal) { op.beam(PP(a + 1, 39.75, 9.2), PP(a + 21.5, 39.75, 9.2), 0.3, 0.4, C.conc, G.COL); }
  }
  for (let k = 0; k < 64; k++) op.beam(PP(k * 5.625, 40, 10.6), PP((k + 1) * 5.625, 40, 10.6), 1.0, 0.9, C.conc, G.COL);

  /* ---------- dome: triangulated frame and cladding ---------- */
  const Rs = DATA.Rs, Cy = DATA.Cy, tMax = Math.asin(40 / Rs), tTop = Math.asin(3.5 / Rs);
  const counts = [48, 48, 48, 48, 40, 40, 32, 32, 24, 16, 12];
  const rings = counts.map((n, k) => {
    const th = tMax - k * (tMax - tTop) / (counts.length - 1), ph0 = (k % 2) * Math.PI / n;
    const pts = []; for (let j = 0; j < n; j++) { const ph = ph0 + j * 2 * Math.PI / n; pts.push({ ph, p: [Rs * Math.sin(th) * Math.cos(ph), Cy + Rs * Math.cos(th), Rs * Math.sin(th) * Math.sin(ph)] }); }
    return pts;
  });
  const edges = new Map(), addE = (a, b, ka, kb) => { const key = ka < kb ? ka + '|' + kb : kb + '|' + ka; if (!edges.has(key)) edges.set(key, [a, b]); };
  const tris = [];
  rings.forEach((ring, k) => ring.forEach((n, j) => addE(n.p, ring[(j + 1) % ring.length].p, k + ':' + j, k + ':' + ((j + 1) % ring.length))));
  for (let k = 0; k < rings.length - 1; k++) {
    const A = rings[k], B = rings[k + 1], nA = A.length, nB = B.length;
    let j0 = 0; while (j0 < nB - 1 && B[j0].ph < A[0].ph) j0++;
    const angA = i => A[0].ph + i * 2 * Math.PI / nA, angB = j => B[j0].ph + j * 2 * Math.PI / nB + (B[j0].ph < A[0].ph ? 2 * Math.PI : 0);
    let i = 0, j = 0;
    while (i < nA || j < nB) {
      const ia = i % nA, ib = (j + j0) % nB;
      if (j >= nB || (i < nA && angA(i + 1) < angB(j + 1))) {
        const i2 = (i + 1) % nA; tris.push([A[ia].p, A[i2].p, B[ib].p, k]); addE(A[i2].p, B[ib].p, k + ':' + i2, (k + 1) + ':' + ib); i++;
      } else {
        const jb2 = (j + 1 + j0) % nB; tris.push([A[ia].p, B[jb2].p, B[ib].p, k]); addE(A[ia].p, B[jb2].p, k + ':' + ia, (k + 1) + ':' + jb2); j++;
      }
      addE(A[i % nA].p, B[(j + j0) % nB].p, k + ':' + (i % nA), (k + 1) + ':' + ((j + j0) % nB));
    }
  }
  const sc = [0, Cy, 0];
  for (const [a, b] of edges.values()) {
    const m = [(a[0] + b[0]) / 2 - sc[0], (a[1] + b[1]) / 2 - sc[1], (a[2] + b[2]) / 2 - sc[2]];
    op.beam(a, b, 0.26, 0.26, C.frame, G.FRAME, norm(m));
  }
  for (const ring of rings) for (const n of ring) { // MERO-type nodes as small octahedra
    const p = n.p, s = 0.36, v = [[s, 0, 0], [-s, 0, 0], [0, s, 0], [0, -s, 0], [0, 0, s], [0, 0, -s]].map(d => [p[0] + d[0], p[1] + d[1], p[2] + d[2]]);
    for (const [x, y, z] of [[0, 2, 4], [4, 2, 1], [1, 2, 5], [5, 2, 0], [4, 3, 0], [1, 3, 4], [5, 3, 1], [0, 3, 5]]) op.tri(v[x], v[y], v[z], C.node, G.FRAME);
  }
  const off = p => { const d = norm([p[0] - sc[0], p[1] - sc[1], p[2] - sc[2]]); return [p[0] + d[0] * 0.32, p[1] + d[1] * 0.32, p[2] + d[2] * 0.32]; };
  for (const [a, b, c, k] of tris) {
    const v = 0.9 + rnd() * 0.16, col = [C.clad[0] * v, C.clad[1] * v, C.clad[2] * (0.96 + v * 0.04)];
    tr.tri(off(a), off(b), off(c), col, G.CLAD, null, sc);
  }
  const top = rings[rings.length - 1];
  for (let j = 0; j < top.length; j++) tr.tri(off(top[j].p), off(top[(j + 1) % top.length].p), [0, Cy + Rs + 0.9, 0], C.clad, G.CLAD, null, sc);

  /* ---------- height limit plane (35 m) ---------- */
  annulus(tr, 0, 95, 35, C.hp, G.HPLANE, 0, 360, 72, [0, 0, 0]);
  for (let k = 0; k < 96; k++) { const a0 = k * 3.75, a1 = a0 + 3.75; tr.quad(PP(a0, 95, 34.4), PP(a1, 95, 34.4), PP(a1, 95, 35.6), PP(a0, 95, 35.6), C.hp, G.HPLANE, null, [0, 35, 0]); }

  /* ---------- roller coaster ---------- */
  const track = buildTrack(op);

  /* ---------- train (dynamic) ---------- */
  const car = (lead) => {
    const g = new Geo();
    g.box(0, 0.18, 0, 1.25, 0.28, 2.2, C.dark, G.TRAIN);
    g.box(0, 0.42, 0, 1.7, 0.42, 2.3, C.blue, G.TRAIN);
    for (const z of [-0.5, 0.45]) for (const x of [-0.42, 0.42]) {
      g.box(x, 0.84, z, 0.66, 0.12, 0.6, C.dark, G.TRAIN);
      g.box(x, 0.84, z - 0.33, 0.66, 0.62, 0.12, C.yel, G.TRAIN);
    }
    if (lead) { g.box(0, 0.42, 1.35, 1.7, 0.5, 0.5, C.blue, G.TRAIN); g.box(0, 0.92, 1.45, 1.5, 0.12, 0.3, C.yel, G.TRAIN); }
    return R.upload(g);
  };
  const cars = { lead: car(true), car: car(false) };

  R.addLayer(op, false); R.addLayer(tr, true);
  return { track, cars, parkingStats, tris: op.count / 3 + tr.count / 3 };
}

function disc(g, r0, r1, y, col, grp, n) { annulus(g, r0, r1, y, col, grp, 0, 360, n); }
function annulus(g, r0, r1, y, col, grp, a0, a1, n, inPt) {
  const steps = Math.max(2, Math.ceil(n * (a1 - a0) / 360));
  for (let i = 0; i < steps; i++) {
    const b0 = a0 + (a1 - a0) * i / steps, b1 = a0 + (a1 - a0) * (i + 1) / steps;
    if (r0 <= 0.001) g.tri([0, y, 0], PP(b1, r1, y), PP(b0, r1, y), col, grp, [0, 1, 0], inPt ? [0, y - 1, 0] : null);
    else g.quad(PP(b0, r0, y), PP(b0, r1, y), PP(b1, r1, y), PP(b1, r0, y), col, grp, [0, 1, 0], inPt ? [0, y - 1, 0] : null);
  }
}

function buildTrack(g) {
  const T = window.TRACK, n = T.p.length / 3;
  const P = [], Tn = [], Up = [], Sd = [];
  for (let i = 0; i <= n; i++) {
    const k = i % n, p = [T.p[k * 3], T.p[k * 3 + 1], T.p[k * 3 + 2]], t = norm([T.t[k * 3], T.t[k * 3 + 1], T.t[k * 3 + 2]]);
    const u = norm([T.n[k * 3], T.n[k * 3 + 1], T.n[k * 3 + 2]]);
    const s = norm([t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]]);
    P.push(p); Tn.push(t); Up.push(u); Sd.push(s);
  }
  const off = (i, a, b) => [P[i][0] + Sd[i][0] * a + Up[i][0] * b, P[i][1] + Sd[i][1] * a + Up[i][1] * b, P[i][2] + Sd[i][2] * a + Up[i][2] * b];
  const fr = P.map((_, i) => [Sd[i], Up[i]]);
  g.tube(P.map((_, i) => off(i, 0.55, 0)), 6, 0.12, C.trk, G.TRACK, fr);
  g.tube(P.map((_, i) => off(i, -0.55, 0)), 6, 0.12, C.trk, G.TRACK, fr);
  g.tube(P.map((_, i) => off(i, 0, -0.7)), 8, 0.3, C.spine, G.TRACK, fr);
  for (let i = 0; i < n; i += 2) {
    const sp = off(i, 0, -0.7);
    g.beam(off(i, 0.55, -0.05), sp, 0.1, 0.14, C.spine, G.TRACK, Tn[i]);
    g.beam(off(i, -0.55, -0.05), sp, 0.1, 0.14, C.spine, G.TRACK, Tn[i]);
  }
  // supports
  for (let i = 0; i < n; i += 8) {
    if (Up[i][1] < 0.5) continue;
    const b = off(i, 0, -0.95); if (b[1] < 1.3) continue;
    let clash = false;
    for (let j = 0; j < n && !clash; j += 2) {
      const d = Math.min(Math.abs(i - j), n - Math.abs(i - j)); if (d < 14) continue;
      if (P[j][1] < b[1] && Math.hypot(P[j][0] - b[0], P[j][2] - b[2]) < 2.4) clash = true;
    }
    if (clash) continue;
    g.cyl(b[0], 0, b[2], b[1], 0.3, 8, C.sup, G.SUP);
    g.box(b[0], 0, b[2], 1.5, 0.45, 1.5, C.conc, G.SUP);
    if (b[1] > 14) for (const s of [-1, 1]) { const f = [b[0] + Sd[i][0] * s * 3.5, 0, b[2] + Sd[i][2] * s * 3.5]; g.beam(f, [b[0], b[1] * 0.55, b[2]], 0.22, 0.22, C.sup, G.SUP); }
  }
  // station platform and roof
  const st = []; for (let i = 0; i < n; i++) if (T.sec[i] === 0) st.push(i);
  for (let q = 0; q < st.length - 1; q++) {
    const i = st[q], j = st[q + 1];
    const ph = P[i][1] - 0.45, a = off(i, 3.0, 0), b = off(j, 3.0, 0);
    g.beam([a[0], ph / 2, a[2]], [b[0], ph / 2, b[2]], 3.4, ph, C.slab, G.SUP);
    const ra = off(i, 1.4, 3.9), rb = off(j, 1.4, 3.9);
    g.beam(ra, rb, 7.0, 0.22, C.wall, G.SUP);
    if (q % 4 === 0) { const c = off(i, 4.4, 0); g.cyl(c[0], 0, c[2], P[i][1] + 3.8, 0.12, 6, C.steel, G.SUP); }
  }
  const L = T.L;
  function sample(s) {
    s = ((s % L) + L) % L; const f = s / T.step, i = Math.floor(f) % n, j = (i + 1) % n, u = f - Math.floor(f);
    const p = [0, 1, 2].map(k => P[i][k] + (P[j][k] - P[i][k]) * u);
    const t = norm([0, 1, 2].map(k => Tn[i][k] + (Tn[j][k] - Tn[i][k]) * u));
    const up = norm([0, 1, 2].map(k => Up[i][k] + (Up[j][k] - Up[i][k]) * u));
    return { p, t, up, sec: T.sec[i], v: T.v[i] + (T.v[j] - T.v[i]) * u };
  }
  return { sample, L, names: T.names };
}
