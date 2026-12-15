/* 2D drawings built from the project data: track layout, elevation profile, building section, coaster comparison. */
'use strict';
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, at, parent) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); parent && parent.appendChild(e); return e; };
  const COLS = ['#F5B62E', '#2E8B57', '#1F3FB8', '#E5484D', '#7B3FB0', '#5B8DEF', '#22A06B', '#9A5B2E'];
  const SEC = [['Station', 35, '3–5 m'], ['First climb, drop and turns', 120, 'up to 16 m'], ['First major speed section', 155, 'up to 23 m'], ['Vertical loop', 75, '17–20 m'],
    ['Main climb and main drop', 145, '27–29 m peak'], ['Camelback sequence', 235, '12–20 m'], ['Tornado / helix', 120, '8–16 m'], ['Final section, U-turn and brake run', 115, '5–10 m']];
  const lenOf = pts => { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return L; };
  const dpath = pts => 'M' + pts.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L');
  const T = window.TRACK, N = T.p.length / 3;
  const DRAW_T = 6.0; // seconds to draw the whole circuit

  /* ---------- track plan ---------- */
  (function plan() {
    const svg = document.getElementById('trkplan'); if (!svg) return;
    svg.setAttribute('viewBox', '0 0 860 530'); svg.classList.add('drawn');
    const cx = 370, cy = 265, k = 3.7, X = x => cx + x * k, Y = z => cy + z * k;
    el('circle', { cx, cy, r: 69.9 * k, fill: '#fff', stroke: '#C5CFE6', 'stroke-width': 1.2, 'stroke-dasharray': '5 5', class: 'fade', style: '--del:.15s' }, svg);
    el('circle', { cx, cy, r: 40 * k, fill: '#EEF3FD', stroke: '#2A4FD6', 'stroke-width': 2, class: 'fade', style: '--del:.2s' }, svg);
    for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; el('rect', { x: X(40 * Math.cos(a)) - 3, y: Y(40 * Math.sin(a)) - 3, width: 6, height: 6, fill: '#2A4FD6', class: 'fade', style: '--del:.25s' }, svg); }
    const t1 = el('text', { x: cx, y: Y(-40) - 10, 'text-anchor': 'middle', 'font-size': 15, fill: '#2A4FD6', 'font-weight': 700, class: 'fade', style: '--del:.3s' }, svg); t1.textContent = 'DOME Ø 80 m · INDOOR';
    const t2 = el('text', { x: cx, y: Y(-69.9) + 16, 'text-anchor': 'middle', 'font-size': 14, fill: '#7a849a', 'font-weight': 700, class: 'fade', style: '--del:.35s' }, svg); t2.textContent = 'CIRCULATION RING · OUTDOOR';
    // north arrow
    const g = el('g', { class: 'fade', style: '--del:.4s', transform: 'translate(820,40)' }, svg);
    el('path', { d: 'M0 -18 L7 8 L0 3 L-7 8 Z', fill: '#15215C' }, g); const nt = el('text', { x: 0, y: 26, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 700, fill: '#15215C' }, g); nt.textContent = 'N';
    // segments sorted by height so higher track draws on top
    const segs = []; const step = 4;
    for (let i = 0; i < N; i += step) {
      const pts = []; let ys = 0;
      for (let j = i; j <= Math.min(i + step, N); j++) { const q = j % N; pts.push([X(T.p[q * 3]), Y(T.p[q * 3 + 2])]); ys += T.p[q * 3 + 1]; }
      segs.push({ pts, y: ys / pts.length, sec: T.sec[i], t: i / N });
    }
    segs.sort((a, b) => a.y - b.y);
    const gl = el('g', {}, svg);
    for (const s of segs) {
      const L = lenOf(s.pts), d = dpath(s.pts), del = (0.6 + s.t * DRAW_T).toFixed(2), dur = (DRAW_T * step / N * 1.05).toFixed(3);
      el('path', { d, fill: 'none', stroke: '#fff', 'stroke-width': 10, 'stroke-linecap': 'butt', class: 'go', style: `--len:${L.toFixed(1)};--del:${del}s;--dur:${dur}s` }, gl);
      el('path', { d, fill: 'none', stroke: COLS[s.sec], 'stroke-width': 5.2, 'stroke-linecap': 'round', class: 'go', style: `--len:${L.toFixed(1)};--del:${del}s;--dur:${dur}s` }, gl);
    }
    // section badges at the start of each section
    for (let k2 = 0; k2 < 8; k2++) {
      const idx = T.sec.indexOf(k2), cnt = T.sec.filter(v => v === k2).length, j = idx + Math.floor(cnt * (k2 === 0 ? 0.5 : 0.12));
      const bx = X(T.p[j * 3]), by = Y(T.p[j * 3 + 2]), del = (0.6 + j / N * DRAW_T).toFixed(2);
      const b = el('g', { class: 'fade', style: `--del:${del}s` }, svg);
      el('circle', { cx: bx, cy: by, r: 12, fill: COLS[k2], stroke: '#fff', 'stroke-width': 2.5 }, b);
      const tx = el('text', { x: bx, y: by + 4.5, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 800, fill: k2 === 0 ? '#15215C' : '#fff' }, b); tx.textContent = k2 + 1;
    }
    // legend
    const lg = document.getElementById('trklegend');
    lg.innerHTML = SEC.map(([n, L, h], i) => {
      const idx = T.sec.indexOf(i), del = (0.6 + idx / N * DRAW_T).toFixed(2);
      return `<div class="lg" style="--del:${del}s"><i style="background:${COLS[i]};${i === 0 ? 'color:#15215C' : ''}">${i + 1}</i><div><b>${n}</b><span>${L} m · ${h}</span></div></div>`;
    }).join('') + `<div class="lg" style="--del:${(0.6 + DRAW_T).toFixed(1)}s;grid-template-columns:1fr;margin-top:8px"><div class="small" style="font-size:14px">Total ≈ 1,000 m · plan of the conceptual path in the 3D model</div></div>`;
  })();

  /* ---------- elevation profile ---------- */
  (function prof() {
    const svg = document.getElementById('trkprof'); if (!svg) return; svg.classList.add('drawn');
    const W = 1440, H = 150, x0 = 50, x1 = 1430, yb = 124, sc = 2.85, L = N * T.step;
    const X = s => x0 + s / L * (x1 - x0), Y = y => yb - y * sc;
    el('line', { x1: x0, y1: yb, x2: x1, y2: yb, stroke: '#9aa3b2', 'stroke-width': 1 }, svg);
    for (const v of [0, 10, 20, 30]) { const t = el('text', { x: x0 - 10, y: Y(v) + 4, 'text-anchor': 'end', 'font-size': 12, fill: '#626B7A' }, svg); t.textContent = v; el('line', { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: '#EEF1F7', 'stroke-width': 1 }, svg); }
    el('line', { x1: x0, y1: Y(35), x2: x1, y2: Y(35), stroke: '#F07D3A', 'stroke-width': 1.5, 'stroke-dasharray': '6 5', class: 'fade', style: '--del:.3s' }, svg);
    const lt = el('text', { x: x1, y: Y(35) - 6, 'text-anchor': 'end', 'font-size': 12.5, fill: '#F07D3A', class: 'fade', style: '--del:.3s' }, svg); lt.textContent = '35 m height limit';
    const yl = el('text', { x: 6, y: 14, 'font-size': 12, fill: '#626B7A', 'font-weight': 700 }, svg); yl.textContent = 'RAIL HEIGHT (m)';
    let i = 0;
    while (i < N) {
      const k = T.sec[i]; const pts = []; const i0 = i;
      while (i < N && T.sec[i] === k) { pts.push([X(i * T.step), Y(T.p[i * 3 + 1])]); i++; }
      if (i < N) pts.push([X(i * T.step), Y(T.p[i * 3 + 1])]);
      const Ls = lenOf(pts), del = (0.6 + i0 / N * DRAW_T).toFixed(2), dur = ((i - i0) / N * DRAW_T).toFixed(2);
      el('path', { d: dpath(pts) + `L${pts[pts.length - 1][0]} ${yb}L${pts[0][0]} ${yb}Z`, fill: COLS[k], 'fill-opacity': .12, stroke: 'none', class: 'fade', style: `--del:${del}s` }, svg);
      el('path', { d: dpath(pts), fill: 'none', stroke: COLS[k], 'stroke-width': 3, class: 'go', style: `--len:${Ls.toFixed(1)};--del:${del}s;--dur:${dur}s` }, svg);
    }
  })();

  /* ---------- building section (north-south) ---------- */
  (function section() {
    const svg = document.getElementById('sect'); if (!svg) return; svg.classList.add('drawn');
    svg.setAttribute('viewBox', '0 55 1440 400');
    const cx = 720, gy = 345, k = 7.15, X = x => cx + x * k, Y = y => gy - y * k;
    const Rs = (40 * 40 + 24 * 24) / 48, cap = x => -10.333 + Math.sqrt(Rs * Rs - x * x);
    let t = 0.2; const nx = (d = 0.35) => (t += d).toFixed(2);
    const line = (pts, st, w, dl, extra = {}) => { const L = lenOf(pts); const dashed = 'stroke-dasharray' in extra; return el('path', Object.assign({ d: dpath(pts), fill: 'none', stroke: st, 'stroke-width': w, class: dashed ? 'fade' : 'go', style: dashed ? `--del:${dl}s` : `--len:${L.toFixed(1)};--del:${dl}s;--dur:.9s` }, extra), svg); };
    const text = (x, y, s, o = {}) => { const e = el('text', Object.assign({ x, y, 'font-size': 18, fill: '#15215C', class: 'fade', style: `--del:${o.del || t}s` }, o.at || {}), svg); e.textContent = s; return e; };
    // ground
    line([[X(-99), gy], [X(99), gy]], '#9aa3b2', 2, nx(0));
    text(X(-98), gy + 26, 'NORTH', { at: { 'font-weight': 700, fill: '#7a849a', 'font-size': 13, 'letter-spacing': 2 } });
    text(X(98), gy + 26, 'SOUTH', { at: { 'font-weight': 700, fill: '#7a849a', 'font-size': 13, 'letter-spacing': 2, 'text-anchor': 'end' } });
    // ring building (both sides)
    const d1 = nx();
    for (const s of [-1, 1]) {
      const a = 69.9 * s, b = 82.5 * s;
      line([[X(a), gy], [X(a), Y(11.6)], [X(b), Y(11.6)], [X(b), gy]], '#6B7383', 2.2, d1);
      el('rect', { x: Math.min(X(a), X(b)), y: Y(11.4), width: Math.abs(X(b) - X(a)), height: 0.4 * k + 2, fill: '#B9BDC5', class: 'fade', style: `--del:${d1}s` }, svg);
      el('rect', { x: Math.min(X(b), X(b + 0.6 * s)), y: Y(10.4), width: 0.6 * k, height: 9.4 * k, fill: '#3F77C2', opacity: .55, class: 'fade', style: `--del:${d1}s` }, svg);
    }
    // first floor and balcony (south side only)
    const d2 = nx();
    el('rect', { x: X(63.9), y: Y(5.15), width: (82.5 - 63.9) * k, height: 0.3 * k + 1, fill: '#B9BDC5', class: 'fade', style: `--del:${d2}s` }, svg);
    line([[X(63.9), Y(5.1)], [X(63.9), Y(6.2)]], '#3F77C2', 2, d2);
    // main lobby (south)
    const d3 = nx();
    line([[X(82.5), Y(9)], [X(92.5), Y(9)], [X(92.5), gy]], '#3F77C2', 2.4, d3);
    el('rect', { x: X(82.5), y: Y(9.6), width: 12 * k, height: 0.6 * k, fill: '#B9BDC5', class: 'fade', style: `--del:${d3}s` }, svg);
    // dome columns and drum
    const d4 = nx();
    for (const s of [-1, 1]) {
      el('rect', { x: X(40 * s) - 0.6 * k, y: Y(11), width: 1.2 * k, height: 11 * k, fill: '#8C93A1', class: 'fade', style: `--del:${d4}s` }, svg);
      line([[X(40 * s), Y(11)], [X(69.9 * s), Y(11)]], '#3A4150', 3, d4);
    }
    // space-frame dome: outer glazing, inner chord and diagonals
    const d5 = nx(0.45), outer = [], inner = [];
    for (let x = -40; x <= 40.01; x += 1) { outer.push([X(x), Y(cap(x))]); inner.push([X(x * 0.985), Y(cap(x) - 1.5)]); }
    line(outer, '#2A4FD6', 3.2, d5, { style: `--len:${lenOf(outer).toFixed(1)};--del:${d5}s;--dur:1.6s` });
    line(inner, '#8EA9D4', 1.6, d5, { style: `--len:${lenOf(inner).toFixed(1)};--del:${d5}s;--dur:1.6s` });
    const zz = []; for (let x = -38; x <= 38; x += 2.5) { const o = (Math.round((x + 38) / 2.5)) % 2; zz.push(o ? [X(x), Y(cap(x))] : [X(x * 0.985), Y(cap(x) - 1.5)]); }
    line(zz, '#8EA9D4', 1, (+d5 + 0.6).toFixed(2), { style: `--len:${lenOf(zz).toFixed(1)};--del:${(+d5 + 0.6).toFixed(2)}s;--dur:1.4s` });
    // coaster: the conceptual path seen in elevation
    const d6 = nx(1.3);
    el('rect', { x: X(-17), y: Y(29), width: 34 * k, height: 2 * k, fill: '#F07D3A', opacity: .25, class: 'fade', style: `--del:${d6}s` }, svg);
    line([[X(-17), Y(29)], [X(17), Y(29)]], '#F07D3A', 1.4, d6, { 'stroke-dasharray': '5 4' });
    line([[X(-17), Y(27)], [X(17), Y(27)]], '#F07D3A', 1.4, d6, { 'stroke-dasharray': '5 4' });
    // 35 m limit
    const d7 = nx(0.6);
    line([[X(-99), Y(35)], [X(99), Y(35)]], '#F07D3A', 1.6, d7, { 'stroke-dasharray': '7 6' });
    text(X(-98), Y(35) - 9, '35 m height limit', { del: d7, at: { fill: '#F07D3A', 'font-weight': 700 } });
    // dimensions
    const d8 = nx(0.5), dim = (a, b, y, s) => {
      line([[X(a), Y(y)], [X(b), Y(y)]], '#15215C', 1.2, d8);
      for (const v of [a, b]) line([[X(v), Y(y) - 7], [X(v), Y(y) + 7]], '#15215C', 1.2, d8);
      text((X(a) + X(b)) / 2, Y(y) - 7, s, { del: d8, at: { 'text-anchor': 'middle', 'font-weight': 700 } });
    };
    dim(-40, 40, -4.5, 'Dome span 80 m'); dim(40, 69.9, -4.5, 'Ring 29.9 m'); dim(-82.5, 82.5, -9.5, 'Building envelope 165 m');
    // levels
    const d9 = nx(0.4), lev = (y, s) => { text(X(-97), Y(y) - 5, s, { del: d9, at: { 'font-weight': 700, fill: '#2A4FD6' } }); line([[X(-97), Y(y)], [X(-84), Y(y)]], '#2A4FD6', 1.2, d9); };
    lev(11, '+11.000'); lev(5, '+5.000'); lev(0, '±0.000');
    text(X(0), Y(35) + 26, 'Crown +35.0 m', { del: d9, at: { 'text-anchor': 'middle', 'font-weight': 700, fill: '#2A4FD6' } });
    // labels
    const d10 = nx(0.4), lab = (x, y, s, anchor = 'start') => text(X(x), Y(y), s, { del: d10, at: { 'text-anchor': anchor, 'font-size': 17.5, fill: '#4f5868' } });
    lab(-26, 30.5, 'Steel space frame + blue double glazing', 'end');
    lab(-41.5, 6, '16 RC columns', 'end');
    lab(-54, 12.4, 'W36X150 tie', 'middle');
    lab(-76.2, 13.6, 'Ring building', 'middle');
    lab(66.5, 7.3, 'Balcony +5.000', 'end');
    lab(89, 12.4, 'Main lobby', 'middle');
    lab(0, 24.6, 'Highest rail 27–29 m', 'middle');
  })();

  /* ---------- coaster comparison ---------- */
  (function compare() {
    const box = document.getElementById('cmp'); if (!box) return;
    const rows = [['Canyon Blaster', 739, 28.7, 66, '739 m', '28.7 m', '66 km/h'], ['Storm Coaster', 683, 50, 77, '670–697 m', '50 m launch', '77 km/h'],
      ['Falcons Flight', 4250, 165, 250, '4,250 m', '163–165 m', '250 km/h'], ['Sakhir (ours)', 1000, 28, 75, '≈ 1,000 m', '27–29 m', '70–80 km/h']];
    const groups = [['Track length', 1, 1150], ['Height', 2, 58], ['Top speed', 3, 90]];
    box.innerHTML = groups.map(([g, c, max]) => `<div><h3>${g}</h3>` + rows.map(r => {
      const cut = r[c] > max, w = Math.min(100, r[c] / max * 100);
      return `<div class="cb${r[0].startsWith('Sakhir') ? ' us' : ''}"><span>${r[0]}</span><div class="tr${cut ? ' cut' : ''}"><i data-w="${cut ? 100 : w.toFixed(1)}"></i><em>${r[c + 3]}</em></div></div>`;
    }).join('') + '</div>').join('');
    const tb = document.createElement('table'); tb.className = 'cmpt';
    tb.innerHTML = '<tr><th></th><th>Canyon Blaster</th><th>Storm Coaster</th><th>Falcons Flight</th><th>Sakhir (ours)</th></tr>' +
      '<tr><td><b>Setting</b></td><td>Indoor, under a space-frame dome</td><td>Indoor, inside a mall building</td><td>Outdoor, on an escarpment</td><td class="us">65% indoor, 35% outdoor</td></tr>' +
      '<tr><td><b>Support</b></td><td>Independent steel towers</td><td>Built into the building diagrid</td><td>Freestanding on rock foundations</td><td class="us">Independent steel supports</td></tr>';
    box.parentNode.insertBefore(tb, box.nextSibling);
  })();
})();
