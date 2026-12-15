/* Slide logic: camera shots, model states, labels, notes and controls. */
'use strict';
(function () {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const cv = $('#gl'), stage = $('#stage'), slides = $$('.slide');
  const TEST = /[?&]test/.test(location.search); if (TEST) document.body.classList.add('test');
  let R = null, S = null;
  try { R = new Renderer(cv); S = buildScene(R); } catch (e) { console.error(e); $('#err').style.display = 'grid'; }

  /* ---------- helpers ---------- */
  const lerp = (a, b, k) => a + (b - a) * k, lerp3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
  const ease = k => k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
  const smooth = k => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
  const fmt = (n, sep) => sep ? Math.round(n).toLocaleString('en-US') : String(Math.round(n));
  const PPd = (a, r, y) => [r * Math.cos(a * Math.PI / 180), y, r * Math.sin(a * Math.PI / 180)];

  /* ---------- train ---------- */
  const train = { s: 30, cars: 6, gap: 2.6 };
  let trainV = 0;
  function trainDraws() {
    if (!S) return [];
    const out = [];
    for (let i = 0; i < train.cars; i++) {
      const q = S.track.sample(train.s - i * train.gap - 1.3);
      out.push({ m: M4.frame(q.p, q.t, q.up), layer: i === 0 ? S.cars.lead : S.cars.car });
    }
    return out;
  }
  const secStart = k => { const i = window.TRACK.sec.indexOf(k); return i * window.TRACK.step; };
  let hiY = null;
  if (S) { let best = -1; for (let s = 0; s < S.track.L; s += 1) { const q = S.track.sample(s); if (q.p[1] > best) { best = q.p[1]; hiY = q.p; } } }

  /* ---------- camera shots (functions of time since the slide started) ---------- */
  const orbit = (c, r, h, a0, spd, fov = 42) => t => { const a = a0 + spd * t; return { eye: [c[0] + r * Math.cos(a * Math.PI / 180), c[1] + h, c[2] + r * Math.sin(a * Math.PI / 180)], target: c, fov }; };
  const fixed = (eye, target, fov = 42) => () => ({ eye, target, fov });
  const topv = (c, h, fov = 45, spin = 0) => t => { const a = spin * t * Math.PI / 180; return { eye: [c[0], h, c[2] + 0.01], target: c, fov, up: [Math.sin(a), 0, -Math.cos(a)] }; };
  const dolly = (e0, e1, t0, t1, dur, fov = 42, up) => t => { const k = smooth(t / dur); return { eye: lerp3(e0, e1, k), target: lerp3(t0, t1, k), fov, up }; };
  const seq = list => t => { // [[shot, startTime], ...] with 2.2 s blends
    let i = 0; while (i + 1 < list.length && t >= list[i + 1][1]) i++;
    const a = list[i][0](t), nb = list[i + 1];
    if (i > 0 && t - list[i][1] < 2.2) { const p = list[i - 1][0](t), k = ease((t - list[i][1]) / 2.2); return { eye: lerp3(p.eye, a.eye, k), target: lerp3(p.target, a.target, k), fov: lerp(p.fov, a.fov, k), up: a.up }; }
    return a;
  };
  const chase = () => () => {
    const q = S.track.sample(train.s), a = S.track.sample(train.s + 10);
    return { eye: [q.p[0] - q.t[0] * 18, q.p[1] + 9, q.p[2] - q.t[2] * 18], target: [a.p[0], a.p[1] + 1, a.p[2]], fov: 55 };
  };
  const pov = () => () => {
    const q = S.track.sample(train.s + 0.6), a = S.track.sample(train.s + 9);
    const up = norm(lerp3(q.up, [0, 1, 0], 0.3));
    return { eye: [q.p[0] + q.up[0] * 1.95, q.p[1] + q.up[1] * 1.95, q.p[2] + q.up[2] * 1.95], target: [a.p[0] + a.up[0] * 1.5, a.p[1] + a.up[1] * 1.5, a.p[2] + a.up[2] * 1.5], fov: 72, up, pov: true };
  };

  /* ---------- model states ---------- */
  const BASE = () => {
    const g = []; for (let i = 0; i < 20; i++) g.push({ a: 1, h: 0, v: 1, z: 0, d: 0, gl: 0 });
    g[G.GLASS].a = 0.78; g[G.GLASS].gl = 1; g[G.DRUM].a = 0.5; g[G.DRUM].gl = 1; g[G.CLAD].a = 0.62; g[G.CLAD].gl = 1;
    g[G.BALC].a = 0.7; g[G.HPLANE].v = 0; g[G.HPLANE].a = 0.3; return g;
  };
  const look = (...os) => { const g = BASE(); for (const o of os) for (const k in o) Object.assign(g[G[k]], o[k]); return g; };
  const XRAY = { CLAD: { a: 0.1, gl: 0.6 }, DRUM: { a: 0.12 } };
  const EXPL = { CLAD: { z: 26 }, FRAME: { z: 13 } };

  /* ---------- slides ---------- */
  const P1 = 'PART 1 · INTRODUCTION AND SITE', P2 = 'PART 2 · BACKGROUND AND CASE STUDIES', P3 = 'PART 3 · MODELS, ENERGY AND NEXT STEPS';
  const timers = [];
  const later = (ms, f) => (TEST ? f() : timers.push(setTimeout(f, ms)));
  const AERIAL = fixed(PPd(130, 300, 150), [0, 0, 0], 42);
  const CFG = {
    cover: { shot: dolly(PPd(90, 215, 140), PPd(97, 168, 98), [0, 6, 14], [0, 8, 4], 16, 42), sx: 0.36, sy: -0.04, shade: 'cover', g: look(),
      notes: 'Speaker 1. Good morning. We are presenting Sakhir Adventure Park, our Senior Project I: an indoor amusement park in Sakhir with an 80 m steel dome over the ride hall and a roller coaster that runs partly inside and partly outside the dome. I will cover the motivation, aim, site and constraints; my colleague will cover the background, case studies and the coaster; and our third member will present the models, parking and the energy and solar study.' },
    contents: { shot: topv([0, 0, 0], 470, 45, 4), sx: 0, sy: -0.1, shade: 'dim', g: look(),
      notes: 'Speaker 1. The talk has three parts, one per member: introduction and site, then background, case studies and the coaster, then the models, the energy and solar study, and what comes next in Senior Project II.' },
    why: { part: P1, shot: dolly(PPd(102, 240, 6), PPd(100, 192, 9), [0, 17, 0], [0, 15, 0], 14, 40), sx: 0.36, shade: 'soft', g: look(),
      notes: 'Speaker 1. Our starting point was the climate. For about six months a year afternoons pass 40 degrees, so families go to malls and cinemas. An indoor park can run every day of the year, and Sakhir already has Lost Paradise of Dilmun, Al Areen and the circuit.' },
    aim: { part: P1, shot: dolly(PPd(28, 178, 16), PPd(40, 178, 88), [0, 14, 0], [0, 10, 0], 13, 42), sx: -0.34, g: look(),
      notes: 'Speaker 1. Our aim is a conceptual and preliminary design of the park. The six objectives are the layout, the models, the roller coaster concept, the dome materials and connections, the energy and solar study, and visitor access. Structural design, foundations and cost come in Senior Project II.' },
    site: { part: P1, shot: t => { const k = smooth(t / 4); const h = lerp(260, 560, k); return { eye: [0, h, 0.01], target: [0, 0, 0], fov: 45, up: [0, 0, -1] }; }, sx: -0.36, north: true, g: look(),
      labels: [[PPd(90, 89, 2), 'Main entrance', 'south'], [PPd(0, 92, 2), 'Secondary entrance', 'east', 'l'], [PPd(300, 106, 0.5), 'Ring road'],
        [PPd(225, 140, 4), 'Parking zones', '1,067 bays', 'l'], [PPd(96, 186, 0), 'Lost Paradise of Dilmun ↓', 'to the south'], [PPd(306, 200, 0), 'Umm Jidr burial mounds ↗', '300 m north-east', 'l'], [PPd(284, 222, 0), 'Runway ↗', '1.4–1.5 km north-east', 'l']],
      notes: 'Speaker 1. The site is inside the existing ring road north of Lost Paradise of Dilmun. Cars arrive by a 2 km access road from Gulf of Bahrain Road, and bus route E2 already passes the area. Two things constrain us: a runway about 1.4 to 1.5 km north-east, so the dome and cranes need aviation clearance, and the Umm Jidr burial mounds 300 m north-east, so all construction stays inside the plot.' },
    cons: { part: P1, shot: fixed(PPd(118, 235, 62), [0, 16, 0], 34), sx: -0.36, g: look({ HPLANE: { v: 1, a: 0.45 }, CLAD: { a: 0.35 }, DRUM: { a: 0.2 } }),
      enter() { cur[G.HPLANE].z = -35; },
      labels: [[PPd(170, 95, 35), '35 m height limit', null, 'l'], [[0, 35.3, 0], 'Dome crown +35.0 m'], [PPd(150, 82.5, 11.5), 'Roof +11.000', null, 'l'], ['hi', 'Highest rail 27–29 m']],
      notes: 'Speaker 1. The main constraints are the 35 m height limit and aviation clearance, the need for a column-free 80 m hall, the climate and the lack of ground data so far. On standards: Bahrain regulations for planning, Civil Defence and NFPA 101 for fire and egress, Eurocodes for the buildings, and ASTM standards for the rides. That ends my part; I hand over to my colleague.' },
    history: { part: P2, shot: AERIAL, sx: 0, shade: 'dim', g: look(),
      notes: 'Speaker 2. Thank you. Coasters started as Russian ice slides, became timber rides like the Switchback Railway in 1884, and changed with tubular steel track in 1959. In parallel, the MERO system made bolted space frames possible. Space Mountain and Adventuredome showed a coaster can be fully enclosed, and recent projects like the Storm Coaster and Falcons Flight push integration and speed.' },
    dome: { part: P2, shot: orbit([0, 16, 0], 108, 46, 250, 2.5, 45), sx: 0.34, g: look(XRAY, { FRAME: { h: 0.5 } }),
      labels: [[[0, 35.4, 0], 'Crown +35.0 m'], [PPd(190, 40.5, 11.2), 'Span 80 m', 'drum at +11.000', 'l'], [PPd(112.5, 40.5, 4), '16 columns', 'every 22.5°']],
      notes: 'Speaker 2. The ride hall needs no internal columns, so we chose a triangulated steel dome: 80 m span, 35 m high, on 16 perimeter columns. The members are tubes joined by MERO-type nodes, where a bolt in each member is screwed into a solid steel sphere. At the supports we propose elastomeric bearings with horizontal stops so the ring can expand without pushing the concrete frame.' },
    materials: { part: P2, shot: orbit([0, 18, 10], 185, 55, 60, 0.8, 44), sx: 0.36, g: look(EXPL), enter: matsEnter,
      labels: [[[0, 36.5, 0], 'Blue insulated double glazing', null, '', 'CLAD'], [PPd(160, 27, 25), 'Steel frame + MERO nodes', null, 'l', 'FRAME'], [PPd(112.5, 40.5, 6), 'RC columns, drum glazing'],
        [PPd(40, 76, 11.5), 'Ring building, C30', '200 mm slabs'], [PPd(80, 135, 5), 'PV canopies', '550 W modules']],
      notes: 'Speaker 2. Here the model is separated into its layers. The dome skin is blue insulated double glazing with solar control and low-E coating, carried by a frame of S355 circular hollow sections with MERO nodes. The frame sits on 16 concrete columns, and the ring building is C30 concrete with 200 mm slabs. The PV system on the parking uses 550 W TOPCon panels.' },
    cases1: { part: P2, shot: AERIAL, sx: 0, shade: 'dim', g: look(),
      notes: 'Speaker 2. Two indoor coasters first. Adventuredome in Las Vegas is our closest precedent: Canyon Blaster is 28.7 m high with a 20 m drop, almost the same as ours, and it stands on its own towers under the space frame, which is the approach we take. The Storm Coaster in Dubai is built into the building diagrid; we keep our coaster separate, but we take its vibration-isolated glazing and acoustic lining.' },
    cases2: { part: P2, shot: AERIAL, sx: 0, shade: 'dim', g: look(),
      notes: 'Speaker 2. Falcons Flight in Qiddiya shows that ride foundations can be governed by stiffness: 1 mm deflection under 250 kN. We will check our supports the same way and investigate the ground early. The Water Garden in Manama is our local reference: its substation was built first, and its landscape uses TSE irrigation.' },
    compare: { part: P2, shot: AERIAL, sx: 0, shade: 'dim', g: look(), enter: cmpEnter, leave: cmpLeave,
      notes: 'Speaker 2. Side by side, our coaster sits next to Canyon Blaster and the Storm Coaster in height and speed, with a longer track. Falcons Flight is in a different league, so its bars are cut. Like Canyon Blaster, ours runs on independent steel supports.' },
    coaster: { part: P2, shot: orbit([0, 10, 4], 150, 64, 40, 1.5, 40), sx: 0.34, g: look({ CLAD: { a: 0.18, gl: 0.5 }, DRUM: { a: 0.15 }, TRACK: { h: 0.25 } }),
      notes: 'Speaker 2. Our coaster is about 1,000 m long in eight sections, 65% inside the dome and 35% outside. The highest rail is at 27 to 29 m, leaving room under the 35 m dome. A 20 to 22 m main drop gives about 71 to 75 km/h. It runs one train and stands on its own steel supports.' },
    track: { part: P2, shot: AERIAL, sx: 0, shade: 'dim', g: look(),
      notes: 'Speaker 2. This is the layout from our concept sketch, redrawn: the station, the first climb and drop, the speed section, the vertical loop, the main climb under the crown, the camelbacks and the helix in the circulation ring, and the U-turn and brake run back to the station. The profile underneath shows the rail height along the track.' },
    ride: { part: P2, shot: pov(), sx: 0, ride: true, g: look(), enter() { train.s = Math.max(0, secStart(3) - 25); },
      notes: 'Speaker 2. And this is the front-seat view of the conceptual path. The exact geometry is part of Senior Project II. I now hand over for the models and the energy study.' },
    method: { part: P3, shot: dolly(PPd(60, 250, 95), PPd(125, 250, 95), [0, 4, 0], [0, 4, 0], 16, 40), sx: 0, sy: 0.36, shade: 'soft', g: look(),
      notes: 'Speaker 3. Thank you. Our method is a chain: site and data, the AutoCAD plan, the Revit model, the SAP2000 model, and the energy and solar study, which uses the floor areas from the plan.' },
    section: { part: P3, shot: AERIAL, sx: 0, shade: 'dim', g: look(),
      notes: 'Speaker 3. This north-south section puts the main numbers in one picture: the 80 m dome on its columns with the crown at 35 m, the ring building with the roof at +11.000 and the first floor at +5.000 on the south side, the steel ties at roof level, and the coaster staying under the 35 m limit.' },
    layout: { part: P3, shot: topv([0, 0, 0], 272, 45), sx: -0.38, north: true,
      g: look({ CLAD: { v: 0 }, FRAME: { v: 0 }, DRUM: { a: 0.15 }, BLDG: { a: 0.3 }, GLASS: { a: 0.15 }, BALC: { a: 0.3 }, TRACK: { d: 0.65 }, SUP: { d: 0.65 }, TRAIN: { v: 0 }, TIE: { d: 0.4 } }),
      labels: [[[0, 1, 0], 'Dome Ø 80 m', null, 'plain'], [PPd(218, 55, 1), 'Circulation ring', '29.9 m wide'], [PPd(160, 76, 11), 'Ring of rooms', '5,993 m²', 'l'],
        [PPd(90, 92, 2), 'Main lobby', '441 m², south'], [PPd(0, 95, 2), 'Secondary lobby', '175 m², east', 'l'], [PPd(270, 76, 11), 'Back-of-house', 'north side']],
      notes: 'Speaker 3. The plan is a ring around the dome: the 80 m dome, a 29.9 m open circulation ring, then a ring of rooms of about 6,000 m². The envelope is 165 by 175 m. The main entrance faces south, the secondary entrance east, and the service rooms are grouped on the north side.' },
    models: { part: P3, shot: orbit([0, 9, 0], 128, 44, 200, 1.6, 42), sx: 0.36,
      g: look({ CLAD: { a: 0.05, gl: 0.3 }, DRUM: { a: 0.05 }, BLDG: { a: 0.2 }, GLASS: { a: 0.06 }, BALC: { a: 0.3 }, COL: { h: 0.55 }, TIE: { h: 0.65 }, FRAME: { d: 0.25 }, TRACK: { d: 0.7 }, SUP: { d: 0.7 }, TRAIN: { v: 0 }, CARS: { d: 0.4 } }),
      labels: [[PPd(56.25, 55, 11.9), '16 W36X150 ties', 'at +11.000'], [PPd(90, 40.6, 5), 'Columns at R = 40 m'], [PPd(146, 76, 11.2), 'Roof slab +11.000', null, 'l'], [PPd(180, 64, 5.1), 'First floor +5.000', null, 'l']],
      notes: 'Speaker 3. In Revit we modelled the dome on its columns and the ring building. In SAP2000 the dome sits on 16 columns at 40 m radius. We added 42 radial wall beams under the partition walls, a 200 mm roof slab at +11.000, and 16 steel ties that connect the dome to the building so they share wind and earthquake loads.' },
    parking: { part: P3, sx: 0.32, g: look({ BLDG: { d: 0.25 } }), enter: parkEnter,
      shot: seq([[fixed(PPd(120, 420, 300), [0, 0, 10], 42), 0], [fixed(PPd(80, 250, 105), PPd(90, 135, 0), 42), 1.0], [fixed(PPd(20, 250, 105), PPd(0, 135, 0), 42), 4.2],
        [fixed(PPd(250, 250, 105), PPd(225, 135, 0), 42), 7.4], [fixed(PPd(130, 410, 290), [0, 0, 10], 42), 10.6]]),
      labels: [[PPd(90, 140, 6), 'Zone 1', '331 bays'], [PPd(0, 140, 6), 'Zone 2', '380 bays'], [PPd(225, 140, 6), 'Zone 3', '356 bays']],
      notes: 'Speaker 3. Parking is in three curved zones outside the three entrances, between 112 and 169 m from the park centre: 331 bays in the south, 380 in the east and 356 in the north-west, 1,067 in total. Every bay has a canopy at 26 degrees sloping down to the south, so all panels face south.' },
    energy: { part: P3, shot: AERIAL, sx: -0.45, shade: 'dim', g: look(), enter: energyEnter, leave: energyLeave,
      notes: 'Speaker 3. From the floor areas, a heat balance for the dome and published benchmarks, the park needs about 4,222 MWh a year, with a maximum demand of about 1,270 kW. Air-conditioning is 55% of the energy, so reducing the cooling load comes before adding renewables.' },
    solar: { part: P3, shot: dolly(PPd(58, 205, 24), PPd(118, 205, 24), PPd(78, 132, 0), PPd(112, 132, 0), 18, 42), sx: 0.36, g: look({ PV: { h: 0.22 } }), enter: solarEnter, leave: solarLeave,
      labels: [[PPd(84, 126, 5.5), 'Bands 1 and 2', 'canopies with PV', 'l'], [PPd(104, 160, 5), 'Band 3', 'shade canopies']],
      notes: 'Speaker 3. Each canopy carries four 550 W panels, which gives 3,316 kWh a year at the measured Bahrain yield of 4.13 kWh per kWp per day. Panels on all canopies would cover 84%, more than we need, so we put them on bands 1 and 2: 666 canopies, 2,664 panels, 1,465 kWp and about 2,209 MWh a year, 52% of the demand.' },
    next: { part: P3, shot: orbit([0, 6, 0], 240, 70, 160, 2.2, 42), sx: 0, sy: 0.34, shade: 'soft', g: look(), warm: 0.45,
      notes: 'Speaker 3. In Senior Project II we will design the structure, develop the coaster geometry and supports, design the foundations after a site investigation, and finish with the construction method and the cost estimate.' },
    end: { shot: orbit([0, 14, 0], 190, 34, 150, 2.2, 44), sx: 0.36, shade: 'dark', g: look(), warm: 0.8,
      notes: 'All speakers. Thank you for listening. We are happy to take questions.' },
    explore: { shot: orbit([0, 10, 0], 200, 85, 120, 2, 44), sx: -0.2, g: look(), enter: exploreEnter,
      notes: 'Backup for questions: switch the glazing, frame and building off, follow the train or ride it from the front seat.' },
  };

  /* ---------- per-slide extras ---------- */
  const TL = [['1600s', 'Russian ice slides', 'first gravity rides'], ['1884', 'Switchback Railway', 'Coney Island, timber track'], ['1940s', 'MERO system', 'bolted spherical nodes'],
    ['1959', 'Matterhorn Bobsleds', 'first tubular steel track'], ['1975', 'Space Mountain', 'coaster fully enclosed'], ['1993', 'Adventuredome', 'coaster under a space frame'],
    ['2022', 'Storm Coaster', 'coaster built into the building'], ['2025', 'Falcons Flight', '250 km/h, Qiddiya']];
  TL.forEach(([y, t, d], i) => {
    const c = ['var(--blue)', 'var(--orange)', '#C98A0B'][i % 3], up = i % 2 === 0, e = document.createElement('div');
    e.className = 'ev rv ' + (up ? 'up' : 'dn'); e.style.left = (7 + i * 86 / (TL.length - 1)) + '%'; e.style.setProperty('--d', 2 + i);
    e.innerHTML = `<div class="dot" style="background:${c}"></div><b style="color:${c}">${y}</b><h3>${t}</h3><p>${d}</p>`;
    $('#tl').appendChild(e);
  });
  const E = [['Air-conditioning', 2321], ['Interior lighting', 489], ['Restaurants and cafés', 475], ['Roller coaster', 262], ['External and parking lighting', 213], ['24-hour base load', 175], ['Retail and arcade equipment', 143], ['Escalators and lifts', 143]];
  $('#bars').innerHTML = E.map(([n, v]) => `<div class="bar"><span>${n}</span><div class="tr"><i data-w="${(v / 2321 * 100).toFixed(1)}"></i></div><b>${v.toLocaleString('en-US')}</b></div>`).join('') +
    '<div class="small" style="margin-top:2px">Annual electricity use, MWh per year</div>';
  function energyEnter() { later(450, () => $$('#bars i').forEach((b, i) => later(i * 90, () => (b.style.width = b.dataset.w + '%')))); }
  function energyLeave() { $$('#bars i').forEach(b => (b.style.width = '0')); }
  function cmpEnter() { later(500, () => $$('#cmp i').forEach((b, i) => later(i * 70, () => (b.style.width = b.dataset.w + '%')))); }
  function cmpLeave() { $$('#cmp i').forEach(b => (b.style.width = '0')); }
  const CIRC = 2 * Math.PI * 80, dn = $('#dn'); dn.style.strokeDasharray = CIRC; dn.style.strokeDashoffset = CIRC;
  function solarEnter() { later(200, () => (dn.style.strokeDashoffset = CIRC * (1 - 2209 / 4222))); }
  function solarLeave() { dn.style.strokeDashoffset = CIRC; }
  const coasterPanel = $('[data-k="coaster"] .panel');
  const liveEl = document.createElement('div'); liveEl.className = 'live rv'; liveEl.style.setProperty('--d', 6);
  liveEl.innerHTML = 'Train on screen now:&nbsp;<b id="live-v">0</b> km/h'; coasterPanel.appendChild(liveEl);

  const MATS = {
    glass: { CLAD: { h: 0.4 }, GLASS: { h: 0.45, a: 0.95 }, DRUM: { h: 0.4 } }, steel: { FRAME: { h: 0.6 } },
    concrete: { BLDG: { h: 0.4 }, COL: { h: 0.55 } }, slab: { BLDG: { a: 0.25 }, GLASS: { a: 0.1 }, BALC: { h: 0.65 } }, pv: { PV: { h: 0.6 } },
  };
  let matPinned = false;
  function setMat(k) { $$('#mats .card').forEach(c => c.classList.toggle('on', c.dataset.m === k)); setGroups(look(EXPL, MATS[k])); }
  function matsEnter() {
    matPinned = false; const keys = Object.keys(MATS); let i = 0;
    later(2600, () => setMat(keys[0]));
    if (!TEST) timers.push(setInterval(() => { if (!matPinned) setMat(keys[++i % keys.length]); }, 3400));
  }
  $$('#mats .card').forEach(c => c.addEventListener('click', () => { matPinned = true; setMat(c.dataset.m); }));
  function parkEnter() {
    const b = { BLDG: { d: 0.25 } };
    later(1000, () => setGroups(look(b, { Z1: { h: 0.7 } })));
    later(4200, () => setGroups(look(b, { Z2: { h: 0.7 } })));
    later(7400, () => setGroups(look(b, { Z3: { h: 0.7 } })));
    later(10600, () => setGroups(look(b, { Z1: { h: 0.3 }, Z2: { h: 0.3 }, Z3: { h: 0.3 } })));
  }
  // explore
  const TOG = { clad: ['CLAD', 'DRUM'], frame: ['FRAME'], bldg: ['BLDG', 'GLASS', 'BALC'], track: ['TRACK', 'SUP', 'TRAIN'], canopy: ['PV', 'SHADE'], cars: ['CARS'] };
  const tog = { clad: true, frame: true, bldg: true, track: true, canopy: true, cars: true };
  let explode = false;
  const VIEWS = {
    aerial: orbit([0, 10, 0], 200, 85, 120, 2, 44), inside: fixed([-24, 3.5, 22], [14, 17, -14], 72), chase: chase(), pov: pov(),
    top: topv([0, 0, 0], 300, 45), explode: orbit([0, 18, 10], 185, 55, 60, 2, 44),
  };
  function exploreApply() {
    const o = {}; for (const k in TOG) if (!tog[k]) for (const g of TOG[k]) o[g] = { v: 0 };
    setGroups(look(explode ? EXPL : {}, o));
    $$('#tools [data-t]').forEach(b => { b.classList.toggle('on', tog[b.dataset.t]); b.querySelector('em').textContent = tog[b.dataset.t] ? 'ON' : 'OFF'; });
  }
  function exploreEnter() { for (const k in tog) tog[k] = true; explode = false; exploreApply(); $$('#tools [data-v]').forEach(b => b.classList.toggle('on', b.dataset.v === 'aerial')); }
  $$('#tools [data-t]').forEach(b => b.addEventListener('click', () => { tog[b.dataset.t] = !tog[b.dataset.t]; exploreApply(); }));
  $$('#tools [data-v]').forEach(b => b.addEventListener('click', () => {
    $$('#tools [data-v]').forEach(x => x.classList.toggle('on', x === b));
    explode = b.dataset.v === 'explode'; exploreApply();
    setShot(VIEWS[b.dataset.v], b.dataset.v === 'top' ? -0.12 : -0.2, 0);
    rideMode(b.dataset.v === 'pov'); $('#north').classList.toggle('on', b.dataset.v === 'top');
  }));

  /* ---------- state + transitions ---------- */
  let cur = BASE(), tgt = BASE();
  function setGroups(g) { tgt = g; }
  let shot = null, from = null, t0 = 0, tShot = 0, cam = { eye: [0, 900, 900], target: [0, 0, 0], fov: 45, up: [0, 1, 0] };
  let sx = 0, sy = 0, sxT = 0, syT = 0, warm = 0, warmT = 0, user = { yaw: 0, pitch: 0, zoom: 1 };
  const now = () => performance.now() / 1000;
  function setShot(s, x, y) { from = { eye: cam.eye.slice(), target: cam.target.slice(), fov: cam.fov, up: (cam.up || [0, 1, 0]).slice() }; shot = s; t0 = now(); tShot = 0; sxT = x; syT = y || 0; user = { yaw: 0, pitch: 0, zoom: 1 }; }

  let idx = -1, ride = false;
  function rideMode(on) { ride = on; $('#hud').classList.toggle('on', on); $('#ridenote').classList.toggle('on', on); }
  function go(i) {
    i = Math.max(0, Math.min(slides.length - 1, i)); if (i === idx) return;
    const prev = slides[idx]; if (prev) { prev.classList.remove('active'); const pc = CFG[prev.dataset.k]; pc && pc.leave && pc.leave(); }
    timers.splice(0).forEach(t => { clearTimeout(t); clearInterval(t); });
    idx = i; const el = slides[i], c = CFG[el.dataset.k];
    void el.offsetWidth; el.classList.add('active');
    setShot(c.shot, c.sx || 0, c.sy || 0); setGroups(c.g); warmT = c.warm || 0; c.enter && c.enter();
    rideMode(!!c.ride);
    $('#shade').className = c.shade || '';
    $('#badge').textContent = c.part || ''; $('#badge').style.opacity = c.part && !c.ride ? 1 : 0;
    $('#north').classList.toggle('on', !!c.north);
    $('#pg').textContent = String(i + 1).padStart(2, '0') + ' / ' + slides.length;
    $('#prog').style.width = ((i + 1) / slides.length * 100) + '%';
    $('#chrome').classList.toggle('light', c.shade === 'dim' || c.shade === 'cover');
    buildLabels(c.labels || []);
    countUp(el);
    $$('.split [data-w]', el).forEach(d => { d.style.width = '0'; later(60, () => (d.style.width = d.dataset.w + '%')); });
    const nx = slides[i + 1];
    $('#n-title').textContent = `SLIDE ${i + 1} / ${slides.length}` + (nx ? '   ·   NEXT: ' + (nx.dataset.title || nx.querySelector('h1, .kicker')?.textContent || '').replace(/\s+/g, ' ').toUpperCase() : '');
    $('#n-body').textContent = c.notes || '';
    if (location.hash !== '#' + (i + 1)) history.replaceState(null, '', '#' + (i + 1));
  }
  function countUp(el) {
    $$('[data-count]', el).forEach(n => {
      const v = +n.dataset.count, sep = !!n.dataset.sep, st = now() + 0.45;
      if (TEST) { n.textContent = fmt(v, sep); return; }
      n.textContent = '0';
      const tick = () => { const k = Math.min(1, Math.max(0, (now() - st) / 1.4)); n.textContent = fmt(v * ease(k), sep); if (k < 1 && slides[idx] === el) requestAnimationFrame(tick); else n.textContent = fmt(v, sep); };
      requestAnimationFrame(tick);
    });
  }

  /* ---------- labels ---------- */
  let labels = [], labelsOn = 0;
  function buildLabels(list) {
    const box = $('#labels'); box.innerHTML = ''; labels = [];
    labelsOn = now() + 1.9;
    for (const [p, t, sub, cls, grp] of list) {
      const d = document.createElement('div'); d.className = 'lbl ' + (cls || ''); d.style.opacity = 0;
      d.innerHTML = `<div class="d"></div><div class="t">${t}${sub ? `<small>${sub}</small>` : ''}</div>`;
      box.appendChild(d); labels.push({ p: p === 'hi' ? hiY : p, el: d, g: grp ? G[grp] : -1 });
    }
  }

  /* ---------- input ---------- */
  let timerStart = 0; function startTimer() { if (!timerStart) timerStart = now(); }
  document.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const k = e.key;
    if (['ArrowRight', 'PageDown', ' ', 'Enter', 'ArrowDown'].includes(k)) { e.preventDefault(); startTimer(); go(idx + 1); }
    else if (['ArrowLeft', 'PageUp', 'Backspace', 'ArrowUp'].includes(k)) { e.preventDefault(); go(idx - 1); }
    else if (k === 'Home') go(0); else if (k === 'End') go(slides.length - 1);
    else if (k === 'f' || k === 'F') { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}); }
    else if (k === 'n' || k === 'N') $('#notes').classList.toggle('on');
    else if (k === 'b' || k === 'B' || k === '.') $('#black').classList.toggle('on');
    else if (k === '?' || k === 'h' || k === 'H') $('#help').classList.toggle('on');
    else if (k === 'Escape') { $('#help').classList.remove('on'); $('#black').classList.remove('on'); }
  });
  let drag = null;
  cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId); cv.classList.add('drag'); });
  cv.addEventListener('pointermove', e => { if (!drag) return; user.yaw += (e.clientX - drag.x) * 0.25; user.pitch += (e.clientY - drag.y) * 0.2; user.pitch = Math.max(-60, Math.min(60, user.pitch)); drag = { x: e.clientX, y: e.clientY }; });
  const endDrag = () => { drag = null; cv.classList.remove('drag'); };
  cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);
  cv.addEventListener('wheel', e => { e.preventDefault(); user.zoom = Math.max(0.3, Math.min(2.6, user.zoom * Math.exp(e.deltaY * 0.0012))); }, { passive: false });
  let tx = null; window.addEventListener('touchstart', e => { tx = e.touches[0].clientX; }, { passive: true });
  window.addEventListener('touchend', e => { if (tx === null || e.target === cv) return; const d = e.changedTouches[0].clientX - tx; if (Math.abs(d) > 60) go(idx + (d < 0 ? 1 : -1)); tx = null; });
  setTimeout(() => ($('#hint').style.opacity = 0), 6000);

  /* ---------- layout ---------- */
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const s = Math.min(W / 1600, H / 900); stage.style.transform = `translate(${-800 * s}px, ${-450 * s}px) scale(${s})`;
    document.documentElement.style.setProperty('--s', Math.max(0.6, s).toFixed(3));
  }
  addEventListener('resize', resize); resize();

  /* ---------- frame loop ---------- */
  function applyUser(c) {
    if (!user.yaw && !user.pitch && user.zoom === 1) return c;
    const o = { ...c };
    if (c.pov) {
      const d = [c.target[0] - c.eye[0], c.target[1] - c.eye[1], c.target[2] - c.eye[2]], r = Math.hypot(...d);
      let az = Math.atan2(d[2], d[0]) + user.yaw * Math.PI / 180, el = Math.asin(d[1] / r) - user.pitch * Math.PI / 180;
      el = Math.max(-1.2, Math.min(1.2, el)); o.target = [c.eye[0] + r * Math.cos(el) * Math.cos(az), c.eye[1] + r * Math.sin(el), c.eye[2] + r * Math.cos(el) * Math.sin(az)];
      return o;
    }
    const v = [c.eye[0] - c.target[0], c.eye[1] - c.target[1], c.eye[2] - c.target[2]], r = Math.hypot(...v) * user.zoom;
    let az = Math.atan2(v[2], v[0]) + user.yaw * Math.PI / 180, el = Math.asin(Math.max(-1, Math.min(1, v[1] / Math.hypot(...v)))) + user.pitch * Math.PI / 180;
    el = Math.max(0.03, Math.min(1.5707, el));
    o.eye = [c.target[0] + r * Math.cos(el) * Math.cos(az), c.target[1] + r * Math.sin(el), c.target[2] + r * Math.cos(el) * Math.sin(az)];
    if (c.up && el > 1.5) o.up = c.up; else if (c.up) o.up = [0, 1, 0];
    return o;
  }
  const SUN_DAY = norm([-0.45, 0.78, 0.43]), SUN_LOW = norm([-0.85, 0.22, 0.48]);
  let last = now(), t = 0;
  function frame() { update(now()); if (!TEST) requestAnimationFrame(frame); }
  function update(tn, fixedDt, noRender) {
    const dt = fixedDt ?? Math.min(0.05, tn - last); last = tn; t += dt; tShot += dt;
    if (S) {
      const v = S.track.sample(train.s).v; trainV = v; train.s = (train.s + Math.max(v, 4.2) * dt) % S.track.L;
      const k = 1 - Math.exp(-dt * 3.2);
      for (let i = 0; i < 20; i++) {
        const a = cur[i], b = tgt[i];
        a.a = lerp(a.a, b.a, k); a.h = lerp(a.h, b.h, k); a.d = lerp(a.d, b.d, k); a.gl = lerp(a.gl ?? b.gl, b.gl, k);
        a.z = lerp(a.z, b.z, 1 - Math.exp(-dt * 1.3));
        a.vis = lerp(a.vis ?? b.v, b.v, k);
        R.grp[i * 4] = a.a * a.vis; R.grp[i * 4 + 1] = a.h; R.grp[i * 4 + 2] = a.z; R.grp[i * 4 + 3] = a.vis > 0.02 ? 1 : 0;
        R.grp2[i * 4] = a.d; R.grp2[i * 4 + 1] = a.gl;
      }
      for (const i of [G.FRAME, G.TRACK, G.SUP, G.TRAIN, G.PV, G.SHADE, G.CARS, G.COL, G.TIE]) R.grp[i * 4 + 3] = cur[i].vis > 0.5 ? 1 : 0;
      warm = lerp(warm, warmT, 1 - Math.exp(-dt * 0.8)); R.warm = warm; R.sun = norm(lerp3(SUN_DAY, SUN_LOW, warm));
      const want = applyUser(shot(tShot));
      const kk = ease(Math.min(1, (tn - t0) / 2.6));
      cam = { eye: lerp3(from.eye, want.eye, kk), target: lerp3(from.target, want.target, kk), fov: lerp(from.fov, want.fov, kk) * Math.PI / 180,
        up: norm(lerp3(from.up, want.up || [0, 1, 0], kk)) };
      sx = lerp(sx, sxT, 1 - Math.exp(-dt * 2.5)); sy = lerp(sy, syT, 1 - Math.exp(-dt * 2.5));
      if (!noRender) { R.render({ ...cam, sx, sy }, t, trainDraws()); if (TEST) R.gl.finish(); }
      cam.fov = cam.fov * 180 / Math.PI;
      const lo = tn > labelsOn ? 1 : 0;
      if (R.VP) for (const L of labels) {
        const p = L.g >= 0 ? [L.p[0], L.p[1] + cur[L.g].z, L.p[2]] : L.p;
        const q = R.project(p); if (!q) { L.el.style.opacity = 0; continue; } L.el.style.transform = `translate(${q[0].toFixed(1)}px, ${q[1].toFixed(1)}px)`; L.el.style.opacity = lo;
      }
      if (ride) { const q = S.track.sample(train.s); $('#h-sec').textContent = S.track.names[q.sec].replace(/^\d+ /, '').replace(' (outdoor)', ''); $('#h-v').textContent = Math.round(q.v * 3.6); $('#h-y').textContent = q.p[1].toFixed(1); }
      const lv = $('#live-v'); if (lv && slides[idx] && slides[idx].dataset.k === 'coaster') lv.textContent = Math.round(trainV * 3.6);
    }
    if (timerStart) { const e = Math.floor(tn - timerStart); $('#n-time').textContent = String(Math.floor(e / 60)).padStart(2, '0') + ':' + String(e % 60).padStart(2, '0'); }
  }
  const h = parseInt(location.hash.slice(1), 10);
  go(isNaN(h) ? 0 : h - 1);
  if (idx === 0) from = { eye: [-500, 520, 700], target: [0, 0, 0], fov: 45, up: [0, 1, 0] };
  window.__deck = { tris: S && S.tris, R, go, get idx() { return idx; }, train,
    snap(i, ts = 4, trainS) {
      go(i);
      for (let k = 0; k < 60; k++) update(now(), 0.1, true);
      if (trainS !== undefined) train.s = trainS;
      t0 = now() - 10; labelsOn = 0; tShot = ts; update(now(), 0);
    } };
  if (!TEST) requestAnimationFrame(frame);
})();
