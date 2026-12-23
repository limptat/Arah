/* ──────────────────────────────────────────────────────────────────────────
   ARAH example map: Cyberjaya (prototype)

   Unpacks assets/data/city-data.js (made by resources/map/cyberjaya.py) and answers what the pages ask of a map
   service: places, search, "what is here?", and routes. The streets, buildings, places, opening hours, speed limits
   and toll roads are real, from OpenStreetMap; what it does not know stays empty. Live traffic and the bays free in
   a car park are sample data. The routes are real shortest paths on these streets, but know no turn bans.

   Map data © OpenStreetMap contributors (ODbL). Every page that shows it carries the credit "© OpenStreetMap".

   To use a map service later, keep these functions and answer them from the routing and places services:
     ARAH.city.search(text, near)            → suggestions
     ARAH.city.around(category, near)        → places of one kind, nearest first
     ARAH.city.identify(point)               → the road (or district) at a point
     ARAH.city.plan(from, to, options)       → up to three routes, each with steps and traffic
   Points are { x, y } in metres from the middle of the map; ll() and xy() turn them into [lng, lat] and back.

   Angular mapping: MapDataService (search, around, identify) and RoutingService (plan).
   ────────────────────────────────────────────────────────────────────────── */
(() => {
  const D = window.ARAH_CITY;
  const [LON0, LAT0] = D.origin;
  const KX = 111320 * Math.cos((LAT0 * Math.PI) / 180), KY = 110574;
  const ll = (p) => (Array.isArray(p) ? [LON0 + p[0] / KX, LAT0 + p[1] / KY] : [LON0 + p.x / KX, LAT0 + p.y / KY]);
  const xy = (c) => { const [lng, lat] = Array.isArray(c) ? c : [c.lng, c.lat]; return { x: (lng - LON0) * KX, y: (lat - LAT0) * KY }; };
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  /* ── Unpack: numbers as varints, points as half-metre steps ─────────────── */
  class Reader {
    constructor(b64) { const s = atob(b64); this.b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) this.b[i] = s.charCodeAt(i); this.i = 0; this.x = 0; this.y = 0; }
    u() { let n = 0, k = 1, c; do { c = this.b[this.i++]; n += (c & 127) * k; k *= 128; } while (c > 127); return n; }
    s() { const n = this.u(); return n % 2 ? -(n + 1) / 2 : n / 2; }
    line() { const n = this.u(), out = new Array(n); for (let i = 0; i < n; i++) { this.x += this.s(); this.y += this.s(); out[i] = [this.x / 2, this.y / 2]; } return out; }
  }
  const area = (r) => r.reduce((a, p, i) => { const q = r[(i + 1) % r.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0);
  const ring = (r, hole) => { const c = r.map(ll); if ((area(r) > 0) === !!hole) c.reverse(); c.push(c[0]); return c; };
  const rings = (rd) => Array.from({ length: rd.u() }, (_, i) => ring(rd.line(), i > 0));
  const feature = (type, coordinates, properties = {}) => ({ type: 'Feature', properties, geometry: { type, coordinates } });
  const collection = (features) => ({ type: 'FeatureCollection', features });
  function polygons(key) { if (!D[key]) return []; const r = new Reader(D[key]); return Array.from({ length: r.u() }, () => { const t = r.u(); return feature('Polygon', rings(r), { t }); }); }

  /* ── Streets ────────────────────────────────────────────────────────────── */
  // c: 0 expressway, 1 avenue, 2 main street, 3 collector, 4 street, 5 slip road or turning lane, 6 service road
  const CRUISE = [86, 46, 40, 32, 20, 34, 12];
  // How fast a street really flows when it is clear: by its kind, nudged by its speed limit where that is known
  const cruise = (e) => { const v = CRUISE[e.c]; return !e.limit ? v : e.c === 0 ? e.limit * 0.95 : Math.max(v * 0.8, Math.min(v * 1.25, e.limit * 0.7)); };
  // Live traffic, sample data: a slow wave over the map, heavier in the centre and on the main roads. 0 clear, 1 slow, 2 jam
  const wave = (X, Y, x = X - 800, y = Y - 350) => Math.sin(x / 830 + 1.3) * Math.cos(y / 910 - 0.4) + 0.6 * Math.sin((x + y) / 610 + 2.6) + 0.35 * Math.sin((x - 2 * y) / 1370 + 2);
  function traffic(c, x, y) {
    if (c > 3) return 0;
    const v = wave(x, y) + 0.3 * Math.exp(-((x / 2100) ** 2 + (y / 1900) ** 2)) - [0.3, 0, 0.1, 0.6][c];
    return v > 1.3 ? 2 : v > 0.82 ? 1 : 0;
  }
  const SLOW = [1, 1.55, 2.6];

  const edges = [], adj = [];
  {
    const r = new Reader(D.edges), n = r.u();
    for (let i = 0; i < n; i++) {
      const a = r.u(), b = r.u(), name = r.u(), f = r.u(), x = r.u(), g = r.line(), len = [0];
      for (let k = 1; k < g.length; k++) len.push(len[k - 1] + Math.hypot(g[k][0] - g[k - 1][0], g[k][1] - g[k - 1][1]));
      const m = g[g.length >> 1], c = f & 7;
      const e = { i, a, b, name: D.names[name], c, one: !!(f & 8), bridge: !!(f & 16), round: !!(f & 32), dead: !!(f & 64), toll: !!(f & 128), tunnel: !!(f & 256), ramp: !!(f & 512), limit: (x & 15) * 10, lanes: f & 8 ? x >> 4 : Math.ceil((x >> 4) / 2), g, len, L: len[len.length - 1], jam: traffic(c, m[0], m[1]) };
      edges.push(e);
      (adj[a] ||= []).push([e, 1]);
      (adj[b] ||= []).push([e, -1]);
    }
  }

  // Which street is nearest: a grid of 160 m cells
  const CELL = 160, grid = new Map(), cell = (x, y) => Math.floor(x / CELL) * 4096 + Math.floor(y / CELL);
  for (const e of edges) {
    if (e.dead) continue;
    const seen = new Set();
    for (let k = 1; k < e.g.length; k++) {
      const [ax, ay] = e.g[k - 1], [bx, by] = e.g[k], n = Math.ceil(Math.hypot(bx - ax, by - ay) / 60);
      for (let t = 0; t <= n; t++) seen.add(cell(ax + ((bx - ax) * t) / n, ay + ((by - ay) * t) / n));
    }
    seen.forEach((c) => (grid.get(c) || grid.set(c, []).get(c)).push(e));
  }
  function nearest(p, ok = () => true) {
    let best = null, bd = Infinity;
    for (let R = 1; R <= 12 && (!best || bd > (R - 1) * CELL); R++) {
      for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) {
        if (R > 1 && Math.max(Math.abs(i), Math.abs(j)) < R) continue;
        for (const e of grid.get(cell(p.x + i * CELL, p.y + j * CELL)) || []) {
          if (!ok(e)) continue;
          for (let k = 1; k < e.g.length; k++) {
            const [ax, ay] = e.g[k - 1], [bx, by] = e.g[k], dx = bx - ax, dy = by - ay, q = dx * dx + dy * dy || 1;
            const t = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.y - ay) * dy) / q)), x = ax + dx * t, y = ay + dy * t, d = Math.hypot(p.x - x, p.y - y);
            if (d < bd) { bd = d; best = { e, at: e.len[k - 1] + Math.sqrt(q) * t, x, y, d }; }
          }
        }
      }
    }
    return best;
  }

  /* ── Places ─────────────────────────────────────────────────────────────── */
  const CATS = {
    petrol: { label: 'Petrol', one: 'Petrol station', icon: 'fuel' },
    food: { label: 'Food', one: 'Restaurant', icon: 'utensils' },
    parking: { label: 'Parking', one: 'Car park', icon: 'square-parking' },
    ev: { label: 'EV charging', one: 'EV charger', icon: 'plug-zap' },
    hotel: { label: 'Hotels', one: 'Hotel', icon: 'bed-double' },
    health: { label: 'Hospital & clinic', one: 'Clinic', icon: 'cross' },
    bank: { label: 'Bank & ATM', one: 'Bank', icon: 'landmark' },
    surau: { label: 'Surau & masjid', one: 'Surau', icon: 'moon-star' },
    shop: { label: 'Shopping', one: 'Shop', icon: 'shopping-bag' },
    fun: { label: 'Attractions', one: 'Attraction', icon: 'ferris-wheel' },
    station: { label: 'Stations', one: 'Rail station', icon: 'train-front' },
    school: { label: 'Schools & universities', one: 'School', icon: 'graduation-cap' },
    building: { label: 'Buildings', one: 'Building', icon: 'building-2' },
  };
  const hash = (s) => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; };
  const areaOf = (d) => [D.districts[d][0], D.districts[d][4]].filter(Boolean).join(', ');
  // Only what OpenStreetMap knows about a real place: no ratings, reviews or prices are made up for it.
  // The bays free now are sample data, and the page says so
  const places = D.places.map(([cat, name, x, y, road, d, one, rank, more = {}], i) => {
    const h = hash(name + i), h2 = hash(i + name);
    const p = { id: `p${i}`, kind: 'place', cat, name, x, y, road: D.names[road], area: D.districts[d][0], one, rank, also: more.al, hours: more.h, phone: more.ph, fee: more.fee, kw: more.kw };
    p.address = [[more.no, p.road].filter(Boolean).join(', '), areaOf(d)].filter(Boolean).join(', ');
    if (cat === 'parking') { p.bays = more.cap || 80 + Math.round(h * 40) * 10; p.free = Math.round(p.bays * (0.06 + h2 * 0.6)); }
    if (cat === 'ev') { p.bays = more.cap || 2 + Math.floor(h2 * 3) * 2; p.free = Math.floor(p.bays * h); }
    return p;
  });
  D.stations.forEach(([name, x, y], i) => { const n = nearest({ x, y }, (e) => e.name && e.c > 0 && e.c < 5); places.push({ id: `s${i}`, kind: 'place', cat: 'station', name: `${name} station`, x, y, road: n?.e.name || '', area: name, one: 'Rail station', rank: 0, address: n?.e.name || '' }); });
  const byId = new Map(places.map((p) => [p.id, p]));
  const districts = D.districts.map(([name, x, y, kind, town]) => ({ id: `d-${name}`, kind: 'area', cat: 'area', name, x, y, one: kind === 'town' ? 'Town' : kind === 'estate' ? 'Neighbourhood' : 'District', area: town || 'Selangor', type: kind }));
  const nearby = districts.filter((d) => d.type === 'district'), districtAt = (p) => nearby.reduce((a, d) => (dist(d, p) < dist(a, p) ? d : a));

  // Open now? hours is [from, to] for every day, or one such pair (or null) for each day from Monday. After midnight counts on from 24
  function openNow(p, now = new Date()) {
    if (!p.hours) return null;
    const day = (now.getDay() + 6) % 7, on = (d) => (typeof p.hours[0] === 'number' ? p.hours : p.hours[(d + 7) % 7]), h = now.getHours() + now.getMinutes() / 60, a = on(day), y = on(day - 1);
    const t = (v) => { const k = ((v % 24) + 24) % 24, m = Math.round((k % 1) * 60); return `${Math.floor(k) % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${k < 12 ? 'am' : 'pm'}`; };
    if (a && a[1] - a[0] >= 24) return { open: true, text: 'Open 24 hours' };
    if (y && y[1] > 24 && h < y[1] - 24) return { open: true, text: `Open until ${t(y[1])}` };
    if (a && h >= a[0] && h < a[1]) return { open: true, text: `Open until ${t(a[1])}` };
    for (let k = a && h < a[0] ? 0 : 1; k < 8; k++) { const q = on((day + k) % 7); if (q) return { open: false, text: `Closed, opens ${k === 0 ? '' : k === 1 ? 'tomorrow ' : `${['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][(day + k) % 7]} `}${t(q[0])}` }; }
    return { open: false, text: 'Closed' };
  }

  // Roads by name, for search: the middle of their longest stretch
  const roads = new Map();
  for (const e of edges) {
    if (!e.name || e.c === 5) continue;
    const r = roads.get(e.name);
    if (!r || e.L > r.L) roads.set(e.name, { L: e.L, e, c: Math.min(e.c, r?.c ?? 9) });
  }
  const roadList = [...roads].map(([name, r]) => { const m = r.e.g[r.e.g.length >> 1], a = districtAt({ x: m[0], y: m[1] }); return { id: `r-${name}`, kind: 'road', cat: 'road', name, x: m[0], y: m[1], one: 'Road', area: a.name, c: r.c }; });

  const fold = (s) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]/g, '');
  const index = [...places, ...districts, ...roadList].map((p) => ({ p, t: fold(p.name), alt: fold(`${p.also || ''} ${p.one} ${CATS[p.cat]?.label || ''}`), w: p.kind === 'place' ? (p.rank === 0 ? -0.7 : p.rank === 1 ? -0.3 : p.rank === 3 ? 0.25 : 0) : p.kind === 'area' ? (p.type === 'town' ? -0.9 : p.type === 'district' ? -0.2 : 0.5) : p.c <= 2 ? 1 : 2.2 }));
  function search(text, near = { x: 0, y: 0 }, max = 7) {
    const q = fold(text).trim();
    if (!q) return [];
    return index.map((r) => {
      const at = r.t.indexOf(q);
      const s = at === 0 ? 0 : at > 0 && r.t[at - 1] === ' ' ? 1.2 : at > 0 ? 3 : r.alt.includes(q) ? 3.4 : q.split(' ').every((w) => r.t.includes(w)) ? 2.5 : null;
      return s === null ? null : { p: r.p, s: s + r.w + dist(r.p, near) / 5000 };
    }).filter(Boolean).sort((a, b) => a.s - b.s).filter((r, i, l) => !/^Car park, /.test(r.p.name) || l.findIndex((q) => q.p.name === r.p.name) === i).slice(0, max).map((r) => r.p);
  }
  const around = (cat, near, max = 30) => places.filter((p) => p.cat === cat).map((p) => ({ ...p, d: dist(p, near) })).sort((a, b) => a.d - b.d).slice(0, max);

  // A dropped pin: the road there, or the district
  function identify(p) {
    const n = nearest(p, (e) => e.c !== 5 && e.name);
    const a = districtAt(p);
    const on = n && n.d < 70 && Math.abs(p.x) < D.half[0] && Math.abs(p.y) < D.half[1];
    return { id: `pin-${Math.round(p.x)}-${Math.round(p.y)}`, kind: 'pin', cat: 'pin', name: on ? n.e.name : 'Dropped pin', one: 'Dropped pin', x: p.x, y: p.y, road: on ? n.e.name : '', area: a.name, address: on ? `${n.e.name}, ${a.name}` : a.name };
  }

  /* ── Routes ─────────────────────────────────────────────────────────────── */
  const MODES = {
    drive: { label: 'Drive', icon: 'car', ok: (e) => !e.dead, toll: true },
    moto: { label: 'Motorbike', icon: 'motorbike', ok: (e) => !e.dead },
    cycle: { label: 'Cycle', icon: 'bike', ok: (e) => e.c !== 0 && !e.ramp, speed: 16 },
    walk: { label: 'Walk', icon: 'footprints', ok: (e) => e.c !== 0 && !e.ramp, speed: 4.8, both: true },
  };
  // Seconds along a whole street. Traffic grows and shrinks with the time of day (rush), motorbikes filter through most of it
  function seconds(e, mode, rush = 1) {
    const m = MODES[mode];
    if (m.speed) return (e.L / m.speed) * 3.6 + (e.c <= 2 ? 1.5 : 0.5);
    const slow = 1 + (SLOW[e.jam] - 1) * rush * (mode === 'moto' ? 0.35 : 1);
    return (e.L / cruise(e)) * 3.6 * slow + [0, 1.4, 1.6, 2, 3.4, 1, 2.5][e.c];
  }
  function path(from, to, mode, cost) {
    const M = MODES[mode], A = nearest(from, (e) => M.ok(e) && e.c !== 0 && e.c !== 5 && !e.round), B = nearest(to, (e) => M.ok(e) && e.c !== 0 && e.c !== 5 && !e.round);
    if (!A || !B) return null;
    const can = (e, dir) => dir > 0 || !e.one || M.both;
    const best = new Map(), prev = new Map(), done = new Set(), heap = [];
    const vmax = M.speed || (mode === 'moto' ? 92 : 90), h = (n) => { const q = adj[n][0], g = q[1] > 0 ? q[0].g[0] : q[0].g[q[0].g.length - 1]; return (Math.hypot(g[0] - B.x, g[1] - B.y) / vmax) * 3.6 * 0.8; };
    const push = (n, c, via) => {
      if (c >= (best.get(n) ?? Infinity)) return;
      best.set(n, c); prev.set(n, via);
      let i = heap.push([c + h(n), n, c]) - 1;
      while (i) { const j = (i - 1) >> 1; if (heap[j][0] <= heap[i][0]) break; [heap[i], heap[j]] = [heap[j], heap[i]]; i = j; }
    };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) { heap[0] = last; let i = 0; for (;;) { let j = 2 * i + 1; if (j >= heap.length) break; if (j + 1 < heap.length && heap[j + 1][0] < heap[j][0]) j++; if (heap[i][0] <= heap[j][0]) break; [heap[i], heap[j]] = [heap[j], heap[i]]; i = j; } }
      return top;
    };
    // the same street: straight there
    if (A.e === B.e && can(A.e, B.at >= A.at ? 1 : -1)) return [{ e: A.e, dir: B.at >= A.at ? 1 : -1, s: A.at, t: B.at }];
    const part = (e, d) => (cost(e) * d) / (e.L || 1);
    if (can(A.e, 1)) push(A.e.b, part(A.e, A.e.L - A.at), { e: A.e, dir: 1, s: A.at, t: A.e.L });
    if (can(A.e, -1)) push(A.e.a, part(A.e, A.at), { e: A.e, dir: -1, s: A.at, t: 0 });
    let goal = null, gc = Infinity;
    while (heap.length) {
      const [f, n, c] = pop();
      if (f >= gc) break;
      if (done.has(n) || c > best.get(n)) continue;
      done.add(n);
      if (n === B.e.a && can(B.e, 1) && c + part(B.e, B.at) < gc) { gc = c + part(B.e, B.at); goal = { n, last: { e: B.e, dir: 1, s: 0, t: B.at } }; }
      if (n === B.e.b && can(B.e, -1) && c + part(B.e, B.e.L - B.at) < gc) { gc = c + part(B.e, B.e.L - B.at); goal = { n, last: { e: B.e, dir: -1, s: B.e.L, t: B.at } }; }
      for (const [e, dir] of adj[n]) if (M.ok(e) && can(e, dir)) push(dir > 0 ? e.b : e.a, c + cost(e), { e, dir, s: dir > 0 ? 0 : e.L, t: dir > 0 ? e.L : 0, from: n });
    }
    if (!goal) return null;
    const legs = [goal.last]; let n = goal.n;
    for (;;) { const v = prev.get(n); legs.push(v); if (v.from === undefined) break; n = v.from; }
    return legs.reverse();
  }

  function slice(l) {                                     // the points of a street from s to t, in the direction of travel
    const { g, len } = l.e, a = Math.min(l.s, l.t), b = Math.max(l.s, l.t), out = [];
    const at = (d) => { let k = 1; while (k < len.length - 1 && len[k] < d) k++; const f = (d - len[k - 1]) / (len[k] - len[k - 1] || 1); return [g[k - 1][0] + (g[k][0] - g[k - 1][0]) * f, g[k - 1][1] + (g[k][1] - g[k - 1][1]) * f]; };
    out.push(at(a)); for (let k = 0; k < g.length; k++) if (len[k] > a + 0.01 && len[k] < b - 0.01) out.push(g[k]); out.push(at(b));
    return l.dir > 0 ? out : out.reverse();
  }
  const exits = (n, e, mode) => (adj[n] || []).filter(([q, d]) => q !== e && !q.round && MODES[mode].ok(q) && (d > 0 || !q.one || MODES[mode].both));

  // Turn a chain of streets into a route: its line, its length and time, the traffic on it and the steps
  function describe(legs, mode, rush, to) {
    const pts = [], cum = [0], seg = [];                   // seg: one entry per street { at, end, jam, limit, name, c }
    let time = 0, express = 0, tolled = 0;
    const mix = [0, 0, 0], via = new Map();
    legs.forEach((l) => {
      const p = slice(l), L = Math.abs(l.t - l.s), at = cum[cum.length - 1];
      p.forEach((q, i) => {
        if (!pts.length) { pts.push(q); return; }
        const o = pts[pts.length - 1], d = Math.hypot(q[0] - o[0], q[1] - o[1]);
        if (d > 0.05) { pts.push(q); cum.push(cum[cum.length - 1] + d); } else if (i) pts[pts.length - 1] = q;
      });
      const secs = (seconds(l.e, mode, rush) * L) / (l.e.L || 1); time += secs;
      seg.push({ at, end: cum[cum.length - 1], jam: MODES[mode].speed ? 0 : l.e.jam, limit: l.e.limit, flow: MODES[mode].speed || Math.round(cruise(l.e) * [1, 0.64, 0.38][l.e.jam]), name: l.e.name, c: l.e.c, secs, bridge: l.e.bridge });
      mix[MODES[mode].speed ? 0 : l.e.jam] += L; if (l.e.c === 0) express += L; if (l.e.toll) tolled += L;
      if (l.e.name) via.set(l.e.name, (via.get(l.e.name) || 0) + L / (1 + l.e.c * 0.35));
    });
    const total = cum[cum.length - 1];
    const heading = (d, back) => { const a = pointAt(pts, cum, Math.max(0, d - (back ? 16 : 0))), b = pointAt(pts, cum, Math.min(total, d + (back ? 0 : 16))); return Math.atan2(b[1] - a[1], b[0] - a[0]); };
    const nameAfter = (i) => { for (let k = i; k < legs.length; k++) if (legs[k].e.name && !legs[k].e.round) return legs[k].e.name; return ''; };
    const steps = [];
    const COMPASS = ['east', 'north-east', 'north', 'north-west', 'west', 'south-west', 'south', 'south-east'];
    const first = COMPASS[(Math.round(heading(0) / (Math.PI / 4)) + 8) % 8], n0 = nameAfter(0);
    steps.push({ at: 0, icon: 'straight', text: n0 ? `Head ${first} on ${n0}` : `Head ${first}`, road: n0 });
    for (let i = 1; i < legs.length; i++) {
      const p = legs[i - 1], q = legs[i], at = seg[i].at, node = p.dir > 0 ? p.e.b : p.e.a;
      if (q.e.round) {
        if (p.e.round) continue;
        let k = i, n = 0;
        while (k < legs.length && legs[k].e.round) { const m = legs[k].dir > 0 ? legs[k].e.b : legs[k].e.a; n += exits(m, legs[k].e, mode).length ? 1 : 0; k++; }
        const road = nameAfter(k), turn = k < legs.length ? wrap(heading(seg[k].at + 4) - heading(at, true)) : 0, nth = ['1st', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th'][Math.min(7, n)];
        steps.push({ at, icon: 'roundabout', turn, exit: n, text: `At the roundabout, take the ${nth} exit${road ? ` onto ${road}` : ''}`, road });
        continue;
      }
      if (p.e.round) continue;
      const turn = wrap(heading(at) - heading(at, true)), deg = Math.abs((turn * 180) / Math.PI), side = turn > 0 ? 'left' : 'right', road = nameAfter(i);
      if (q.e.c === 5 && p.e.c !== 5) {
        // a slip road off an expressway, or a short turning lane at a junction: say what it does, not what it is
        let k = i; while (k < legs.length - 1 && legs[k].e.c === 5) k++;
        const end = seg[k].at, far = end - at, on = k < legs.length ? wrap(heading(Math.min(total, end + 6)) - heading(at, true)) : 0, big = Math.abs((on * 180) / Math.PI), way = on > 0 ? 'left' : 'right';
        const fast = p.e.c === 0 || q.e.ramp || legs[k].e.c === 0;
        if (!fast && far < 260) {
          if (big > 150) steps.push({ at, turn: on, icon: `sharp-${way}`, side: way, text: `Make a U-turn${road ? ` onto ${road}` : ''}`, road });
          else if (big > (road === p.e.name ? 50 : 28)) steps.push({ at, turn: on, icon: `${big < 50 ? 'slight' : 'turn'}-${way}`, side: way, text: `${big < 50 ? 'Keep' : 'Turn'} ${way}${road ? ` onto ${road}` : ''}`, road, lanes: p.e.lanes });
          else if (road && road !== p.e.name) steps.push({ at, turn: on, icon: 'straight', text: `Continue onto ${road}`, road, soft: true });
        } else steps.push(p.e.c === 0 ? { at, icon: 'exit-left', text: `Take the exit${road ? ` to ${road}` : ''}`, road } : { at, icon: deg > 35 ? `turn-${side}` : 'exit-left', text: `Take the slip road${road ? ` onto ${road}` : ''}`, road });
        continue;
      }
      if (p.e.c === 5) continue;                            // the end of it: already said
      const choice = (adj[node] || []).filter(([e]) => e !== p.e && !e.dead).length > 1;
      if (deg < 24 && (q.e.name === p.e.name || !q.e.name)) continue;
      if (deg < 24) { if (Math.min(q.e.c, p.e.c) <= 3 && choice) steps.push({ at, icon: 'straight', text: `Continue onto ${road}`, road, turn, soft: true }); continue; }
      if (q.e.name === p.e.name && (!choice || deg < 50)) continue;
      const kind = deg < 50 ? 'slight' : deg > 135 ? 'sharp' : 'turn'; if (deg > 160) { steps.push({ at, turn, icon: `sharp-${side}`, side, text: `Make a U-turn${road ? ` onto ${road}` : ''}`, road }); continue; }
      steps.push({ at, turn, icon: `${kind}-${side}`, side, text: `${kind === 'slight' ? `Keep ${side}` : kind === 'sharp' ? `Turn sharp ${side}` : `Turn ${side}`}${road ? ` onto ${road}` : ''}`, road, lanes: p.e.lanes });
    }
    const end = pts[pts.length - 1], before = pointAt(pts, cum, Math.max(0, total - 8)), cross = (end[0] - before[0]) * (to.y - before[1]) - (end[1] - before[1]) * (to.x - before[0]);
    steps.push({ at: total, icon: 'arrive', text: 'Arrive at your destination', side: cross > 0 ? 'left' : 'right', road: to.name || '' });
    // tidy: a quick left-right over a staggered junction is one step, and no two steps sit within a few metres of each other
    for (let i = 1; i < steps.length - 1; i++) {
      const a = steps[i], b = steps[i + 1];
      if (b.at - a.at > 22 || a.turn === undefined || b.turn === undefined || a.icon === 'roundabout' || b.icon === 'roundabout') continue;
      const net = wrap(a.turn + b.turn), deg = Math.abs((net * 180) / Math.PI), side = net > 0 ? 'left' : 'right';
      const m = deg < 32 ? { at: a.at, turn: net, icon: 'straight', text: b.road ? `Continue onto ${b.road}` : 'Continue straight on', road: b.road, soft: a.road === b.road || steps[i - 1].road === b.road }
        : { ...b, at: a.at, turn: net, side, icon: `${deg < 55 ? 'slight' : deg > 150 ? 'sharp' : 'turn'}-${side}`, text: `${deg > 150 ? 'Make a U-turn' : `${deg < 55 ? 'Keep' : 'Turn'} ${side}`}${b.road ? ` onto ${b.road}` : ''}` };
      steps.splice(i, 2, m); if (m.soft && steps[i - 1].road === b.road) steps.splice(i, 1);
      i--;
    }
    const out = steps.filter((s, i) => !(s.soft && steps[i + 1] && steps[i + 1].at - s.at < 90) && !(i && s.soft && s.at - steps[i - 1].at < 60));
    out.forEach((s, i) => { s.len = (out[i + 1]?.at ?? total) - s.at; });
    const top = [...via].sort((a, b) => b[1] - a[1]).slice(0, 2).map((v) => v[0]);
    const toll = !!MODES[mode].toll && tolled > 150;      // whether, not how much: the fare is not in the map data
    return { mode, pts, cum, total, time, steps: out, seg, mix, via: top, toll, express: express > 0, delay: MODES[mode].speed ? 0 : seg.reduce((a, s) => a + s.secs * (1 - 1 / (1 + (SLOW[s.jam] - 1) * rush)), 0), edges: new Set(legs.map((l) => l.e.i)) };
  }
  const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  function pointAt(pts, cum, d) {
    let lo = 1, hi = cum.length - 1;
    if (hi < 1) return pts[0];
    while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < d) lo = m + 1; else hi = m; }
    const f = Math.max(0, Math.min(1, (d - cum[lo - 1]) / (cum[lo] - cum[lo - 1] || 1)));
    return [pts[lo - 1][0] + (pts[lo][0] - pts[lo - 1][0]) * f, pts[lo - 1][1] + (pts[lo][1] - pts[lo - 1][1]) * f];
  }

  // Rush hour, 0 at night to about 1.5 at half past five
  const rushAt = (h) => 0.12 + 1.15 * Math.exp(-(((h - 8) / 1.3) ** 2)) + 0.62 * Math.exp(-(((h - 13) / 2.2) ** 2)) + 1.4 * Math.exp(-(((h - 17.8) / 1.7) ** 2)) + 0.3 * Math.exp(-(((h - 21) / 1.6) ** 2));

  function plan(from, to, { mode = 'drive', tolls = true, stops = [], rush = 1, max = 3 } = {}) {
    const points = [from, ...stops, to];
    const go = (cost) => {
      let legs = [];
      for (let i = 1; i < points.length; i++) { const p = path(points[i - 1], points[i], mode, cost); if (!p) return null; legs = legs.concat(p); }
      return describe(legs, mode, rush, to);
    };
    const base = (e) => seconds(e, mode, rush), free = (e) => (e.toll ? 1e6 : base(e));
    const out = [], add = (r, label) => {
      if (!r || out.length >= max) return;
      if (out.some((o) => { let same = 0; r.edges.forEach((i) => { if (o.edges.has(i)) same += edges[i].L; }); return same > 0.72 * Math.min(r.total, o.total); })) return;
      if (out[0] && r.time > out[0].time * 1.7 + 120) return;
      out.push({ ...r, label });
    };
    add(go(tolls ? base : free), 'fastest');
    if (!out[0]) return [];
    if (out[0].toll) add(go(free), 'toll-free');
    const used = new Map();
    for (let k = 0; k < 3 && out.length < max; k++) {
      out.forEach((o) => o.edges.forEach((i) => used.set(i, (used.get(i) || 1) + 0.45)));
      add(go((e) => (tolls ? base : free)(e) * (used.get(e.i) || 1)), 'other');
    }
    out.sort((a, b) => a.time - b.time);
    const short = out.reduce((a, r) => (r.total < a.total ? r : a));
    const said = new Set();
    out.forEach((r, i) => { r.label = i === 0 ? 'Fastest' : !r.toll && out[0].toll ? 'No toll' : r === short ? 'Shortest' : r.mix[2] < out[0].mix[2] ? 'Less traffic' : 'Another way'; if (said.has(r.label)) r.label = 'Another way'; said.add(r.label); });
    return out;
  }

  // How long the same trip takes if you leave later: one figure every step minutes
  function later(route, count = 9, step = 20, now = new Date()) {
    const flow = route.time - route.delay, now0 = rushAt(now.getHours() + now.getMinutes() / 60) || 1;
    return Array.from({ length: count }, (_, i) => { const t = new Date(now.getTime() + i * step * 60000); if (i) t.setMinutes(Math.ceil(t.getMinutes() / 10) * 10, 0, 0); return { t, secs: flow + route.delay * Math.max(0, rushAt(t.getHours() + t.getMinutes() / 60) / now0) }; });
  }

  /* ── Buildings, kept in metres too: a place's picture is drawn from what stands around it ── */
  const buildings = (() => {
    const r = new Reader(D.buildings), n = r.u();
    return Array.from({ length: n }, (_, i) => { const h = r.u(), b = r.u(), g = Array.from({ length: r.u() }, () => r.line()); return { h, b, g, x: g[0][0][0], y: g[0][0][1], r: Math.floor(hash(String(i)) * 5) }; });
  })();
  const raw = (key) => { if (!D[key]) return []; const r = new Reader(D[key]); return Array.from({ length: r.u() }, () => { const t = r.u(); return { t, g: Array.from({ length: r.u() }, () => r.line()) }; }); };
  const ground = { water: raw('water'), green: raw('green'), wood: raw('wood') };
  const hits = (g, p, R) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, y] of g) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return a < p.x + R && c > p.x - R && b < p.y + R && d > p.y - R; };
  const near = (p, R) => ({
    buildings: buildings.filter((b) => Math.abs(b.x - p.x) < R && Math.abs(b.y - p.y) < R),
    roads: edges.filter((e) => hits(e.g, p, R)),
    ...Object.fromEntries(Object.entries(ground).map(([k, v]) => [k, v.filter((f) => hits(f.g[0], p, R))])),
  });

  /* ── The layers the map draws (built when it asks for them; one that the data does not have stays empty) ─────────────── */
  const layers = {
    roads: () => collection(edges.map((e) => feature('LineString', e.g.map(ll), { c: e.c, n: e.name, one: e.one ? 1 : 0, br: e.bridge ? 1 : 0, j: e.jam, rb: e.round ? 1 : 0 }))),
    // the same roads joined into long lines, so their names are set along them once and not on every block
    names: () => {
      const seen = new Set(), out = [];
      const next = (n, e, h) => { let b = null, bt = 0.6; for (const [q, d] of adj[n]) { if (q === e || seen.has(q.i) || q.name !== e.name || q.c !== e.c) continue; const g = d > 0 ? q.g : [...q.g].reverse(), t = Math.abs(wrap(Math.atan2(g[1][1] - g[0][1], g[1][0] - g[0][0]) - h)); if (t < bt) { bt = t; b = { q, g, n: d > 0 ? q.b : q.a }; } } return b; };
      for (const e of edges) {
        if (seen.has(e.i) || !e.name || e.round) continue;
        seen.add(e.i); let pts = [...e.g];
        for (const back of [0, 1]) { let n = back ? e.a : e.b; if (back) pts.reverse(); for (let k = 0; k < 60; k++) { const m = pts.length, x = next(n, e, Math.atan2(pts[m - 1][1] - pts[m - 2][1], pts[m - 1][0] - pts[m - 2][0])); if (!x) break; seen.add(x.q.i); pts = pts.concat(x.g.slice(1)); n = x.n; } }
        out.push(feature('LineString', pts.map(ll), { n: e.name, c: e.c }));
      }
      return collection(out);
    },
    buildings: () => collection(buildings.map((b) => feature('Polygon', b.g.map((g, i) => ring(g, i > 0)), { h: b.h, b: b.b, r: b.r }))),
    water: () => collection(polygons('water')), green: () => collection(polygons('green')), wood: () => collection(polygons('wood')), land: () => collection(polygons('land')),
    quay: () => collection(polygons('quay')), pitch: () => collection(polygons('pitch')),
    paths: () => { if (!D.paths) return collection([]); const r = new Reader(D.paths); return collection(Array.from({ length: r.u() }, () => feature('LineString', r.line().map(ll)))); },
    contours: () => { if (!D.contours) return collection([]); const r = new Reader(D.contours); return collection(Array.from({ length: r.u() }, () => feature('LineString', r.line().map(ll)))); },
    rail: () => collection(D.rail.map((l) => feature('LineString', l.map(ll)))),
    stations: () => collection(D.stations.map(([n, x, y]) => feature('Point', ll([x, y]), { n }))),
    districts: () => collection([...districts.map((d) => feature('Point', ll(d), { n: d.name, k: d.type })), ...D.waters.map(([n, x, y]) => feature('Point', ll([x, y]), { n, k: 'water' }))]),
    pois: () => collection(places.filter((p) => p.cat !== 'station').map((p) => feature('Point', ll(p), { id: p.id, n: p.name, cat: p.cat, rank: p.rank }))),
  };
  // Lights that glide along the main roads, as on the login page: long lines, each in the direction it is driven
  const flows = () => {
    const seen = new Set(), out = [];
    for (const e of edges) {
      if (e.c > 2 || e.round || seen.has(e.i)) continue;
      seen.add(e.i); let pts = [...e.g], n = e.b;
      for (let k = 0; k < 80; k++) {
        const m = pts.length, h = Math.atan2(pts[m - 1][1] - pts[m - 2][1], pts[m - 1][0] - pts[m - 2][0]); let b = null, bt = 0.7;
        for (const [q, d] of adj[n]) { if (seen.has(q.i) || q.c !== e.c || q.one !== e.one || q.round || (q.one && d < 0)) continue; const g = d > 0 ? q.g : [...q.g].reverse(), t = Math.abs(wrap(Math.atan2(g[1][1] - g[0][1], g[1][0] - g[0][0]) - h)); if (t < bt) { bt = t; b = { q, g, n: d > 0 ? q.b : q.a }; } }
        if (!b) break; seen.add(b.q.i); pts = pts.concat(b.g.slice(1)); n = b.n;
      }
      if (pts.length > 3) out.push({ c: e.c, one: e.one, pts });
    }
    return out;
  };

  const bounds = [ll([-D.half[0] + 330, -D.half[1] + 330]), ll([D.half[0] - 330, D.half[1] - 330])];
  window.ARAH = { ...(window.ARAH || {}), city: { ll, xy, dist, CATS, MODES, places, byId, districts, search, around, identify, plan, later, pointAt, nearest, near, openNow, districtAt, layers, flows, bounds, traffic, half: D.half, name: D.name } };
})();
