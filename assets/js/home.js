/* ──────────────────────────────────────────────────────────────────────────
   The map page (prototype): every screen after sign-in

   Views: explore → search → results → place → route → drive → arrived, plus saved and trips.
   One state object (S), one function per view that returns the sheet's markup, and one click handler that
   reads data-do="action:value". Each view has an address (home.html#route) that opens it with sample data.

   Angular mapping
     MapPageComponent          the shell: map, deck, tools; a view signal instead of S.view
     ExploreView, SearchView, ResultsView, PlaceView, RouteView, ArrivedView, SavedView, TripsView   one component each
     DriveService              the drive (position, next step, alerts), DriveDisplayComponent shows it
     PlacesStore, TripsStore   saved places and past trips (here: this browser's storage, with samples)

   Two maps, the same screens: Google Maps when there is a key (google.js), the built-in example map of Cyberjaya when
   not (map.js, city.js). D is what answers: search, around, identify, plan. Google's answers come later, so every
   call goes through when(), and a screen shows its shape while it waits.
   ────────────────────────────────────────────────────────────────────────── */
(async () => {
  const { city: C, icon, turnIcon, colorMode, mapBase, session, google: G } = ARAH;

  /* ── Google Maps or the example map ─────────────────────────────────────── */
  const OFF = 'arah.googleOff', off = { get() { try { return sessionStorage.getItem(OFF); } catch { return ''; } }, set(v) { try { if (v) sessionStorage.setItem(OFF, v); else sessionStorage.removeItem(OFF); return true; } catch { return false; } } };
  let live = false, missed = off.get() || '';                // missed: why there is no Google map although there is a key
  // Google refused the key: open again on the example map, and say so
  addEventListener('arah:google-failed', () => { if (live && off.set('key')) location.reload(); });
  if (G.key() && !G.sealed && !missed) try { await G.load(); live = true; } catch { missed = 'offline'; }
  document.documentElement.dataset.mapSource = live ? 'google' : 'demo';
  const when = (v, use, no = () => {}) => (typeof v?.then === 'function' ? v.then(use, no) : use(v));
  const $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)];
  const app = $('.app'), body = $('[data-body]'), foot = $('[data-foot]'), sheet = $('[data-sheet]'), panel = $('.route-panel'), mapBox = $('.app-map');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches, phone = () => innerWidth < 768, panelHidden = () => app.dataset.panel === 'hidden' && !phone();
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* ── Words for numbers ──────────────────────────────────────────────────── */
  const km = (m) => (m < 995 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(m < 9950 ? 1 : 0)} km`);
  const near = (m) => (m < 100 ? Math.round(m / 10) * 10 : m < 995 ? Math.round(m / 50) * 50 : null);
  const min = (s) => { const m = Math.max(1, Math.round(s / 60)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ''}`.trim(); };
  const clock = (d) => d.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/^0:/, '12:');
  const inSecs = (s) => clock(new Date(Date.now() + s * 1000));
  const rm = (v) => `RM ${v.toFixed(2)}`;
  // "1 h 37 min" as a figure: the numbers at full size, their units smaller (.amount)
  const amount = (text, cls = '') => `<span class="amount ${cls}">${String(text).replace(/(\d[\d.,:]*) ([a-z/]+)/g, '$1<small> $2</small>')}</span>`;
  const catStyle = (p) => { const [a, b] = ARAH.CAT_COLOR[p.cat] || ARAH.CAT_COLOR.pin; return `--cat:${a};--cat-day:${b}`; };
  const catIcon = (p) => (p.fixed === 'home' ? 'house' : p.fixed === 'work' ? 'briefcase' : C.CATS[p.cat]?.icon || ({ road: 'route', area: 'map', pin: 'map-pin' })[p.cat] || 'map-pin');

  /* ── State ──────────────────────────────────────────────────────────────── */
  const keep = { get(k, d) { try { return JSON.parse(localStorage.getItem(`arah.${k}`)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(`arah.${k}`, JSON.stringify(v)); } catch {} } };
  const slim = (p) => ({ id: p.id, name: p.name, cat: p.cat, kind: p.kind, one: p.one, x: p.x, y: p.y, area: p.area, address: p.address });
  const full = (p) => ({ ...p, ...((live ? G.data.known.get(p.id) : C.byId.get(p.id)) || {}) });
  const named = (n) => C.places.find((p) => p.name === n);
  const street = (x, y) => { const n = C.nearest({ x, y }, (e) => e.c > 1 && e.c < 5 && !e.round && !e.bridge); return { x: n.x, y: n.y, road: n.e.name }; };
  // On the example map you are near DPulze, home is in Cyber 10 and work in Cyber 6: sample points on real streets
  const at = live ? C.xy([G.start.lng, G.start.lat]) : street(-560, 40);
  const ME = live ? { id: 'me', kind: 'me', cat: 'pin', name: G.start.name, x: at.x, y: at.y, road: '', area: G.start.name, address: G.start.name }
    : { id: 'me', kind: 'me', cat: 'pin', name: 'My location', x: at.x, y: at.y, road: at.road, address: `${at.road}, ${C.districtAt(at).name}` };
  // Home and Work: yours to set. On the example map they start on two sample streets
  const mine = (k) => (live ? `google.${k}` : `cyberjaya.${k}`), OWN = { home: 'Home', work: 'Work' };
  const own = Object.fromEntries(Object.keys(OWN).map((k) => [k, keep.get(mine(k), null) || (live ? null : { ...C.identify(k === 'home' ? street(-2500, -1960) : street(330, 900)), id: k, fixed: k, name: OWN[k], one: 'Saved place' })]));
  const S = {
    view: 'explore', back: [], field: null, me: { ...ME }, from: ME, to: null, stops: [], place: null, cat: 'petrol', list: [], filter: { open: false, top: false, space: false, sort: 'near' }, area: null,
    mode: 'drive', tolls: keep.get('tolls', true), routes: [], sel: 0, times: {}, leave: 0, steps: false, plan: false, voice: keep.get('voice', true), savedList: 'all',
    saved: keep.get(mine('saved'), null) || (live ? [] : [['DPulze Shopping Centre', 'fav'], ['Taman Tasik Cyberjaya', 'fav'], ['Masjid Raja Haji Fi Sabilillah', 'fav'], ['Masjid Putra', 'go'], ['Taman Botani Putrajaya', 'go'], ['Alamanda', 'go']].map(([n, l]) => ({ ...slim(named(n)), list: l }))),
    recent: keep.get(mine('recent'), null) || (live ? [] : ['DPulze Shopping Centre', 'Masjid Putra', 'Hospital Cyberjaya'].map((n) => slim(named(n)))), trips: live ? keep.get(mine('trips'), []).map((t) => ({ ...t, t: new Date(t.t) })) : null, reports: [],
    ask: 0, wait: false, err: '', hits: null, pool: null, later: null, setting: null,   // what is being asked, what came back, and Home or Work while you set it
  };
  const LISTS = { fav: 'Favourites', go: 'Want to go' };
  const savedAs = (p) => S.saved.find((q) => q.id === p.id);
  const remember = (p) => { if (!p || p.kind === 'me' || p.fixed) return; S.recent = [slim(p), ...S.recent.filter((q) => q.id !== p.id)].slice(0, 6); keep.set(mine('recent'), S.recent); };
  const rushNow = () => { const d = new Date(), h = d.getHours() + d.getMinutes() / 60; return 0.35 + 0.65 * Math.exp(-(((h - 8.2) / 1.6) ** 2)) + 0.4 * Math.exp(-(((h - 13) / 2.4) ** 2)) + 0.75 * Math.exp(-(((h - 17.8) / 1.9) ** 2)); };
  const D = live ? G.data : { search: C.search, around: (cat, near) => C.around(cat, near, 40), identify: C.identify, plan: (a, b, o) => C.plan(a, b, { rush: rushNow(), ...o }), quick: (a, b, o) => C.plan(a, b, { rush: rushNow(), max: 1, ...o })[0], later: (a, b, o, r) => C.later(r) };
  const plan = (a, b, o = {}) => D.plan(a, b, { mode: S.mode, tolls: S.tolls, ...o });
  // How long it takes from here, by car. Kept for ten minutes, so Home and Work do not ask again each time you come back
  const known = new Map();
  function reach(p) {
    const k = `${p.id}|${Math.round(p.x)}|${Math.round(p.y)}|${Math.round(S.me.x)}|${Math.round(S.me.y)}|${S.tolls}|${Math.floor(Date.now() / 6e5)}`; if (known.has(k)) return known.get(k);
    known.set(k, undefined); let now = true; const got = (r) => { known.set(k, r || null); if (!now && S.view === 'explore') render(); };
    when(D.quick(S.me, p, { mode: 'drive', tolls: S.tolls }), got, () => got(null)); now = false; return known.get(k);
  }

  /* What drivers have reported (sample data, and the page says so), on the main roads */
  const REPORT = { jam: ['Heavy traffic', 'car-front', 'alert'], crash: ['Accident', 'triangle-alert', 'alert'], works: ['Roadworks', 'construction', 'warn'], hazard: ['Hazard on the road', 'traffic-cone', 'warn'], flood: ['Flooded road', 'waves', 'info'], closed: ['Road closed', 'map-pin-off', 'alert'] };
  const report = (type, x, y, ago, slow) => { const r = C.nearest({ x, y }, (e) => e.c <= 2 && e.c > 0 && !e.round), [title, ic, tone] = REPORT[type]; return { id: `${type}${x}`, type, title, icon: ic, tone, x: r.x, y: r.y, road: r.e.name, ago, slow }; };
  if (!live) S.reports = [report('jam', 250, 700, 9, 6), report('works', -2300, 500, 55, 3), report('flood', -200, -1500, 18, 4), report('crash', 1500, 300, 6, 5), report('works', 3300, 1100, 120, 2)];

  /* ── The map ────────────────────────────────────────────────────────────── */
  const pad = () => {
    const r = app.getBoundingClientRect();
    if (S.view === 'drive') return { top: phone() ? 170 : 40, right: 40, bottom: phone() ? 210 : 130, left: phone() ? 20 : 40 };
    if (phone() && live) return { top: panel.getBoundingClientRect().bottom - r.top + 6, right: 12, bottom: 40, left: 12 };   // Google's map ends at the sheet, so its logo shows
    if (phone()) return { top: panel.getBoundingClientRect().bottom - r.top + 6, right: 12, bottom: SNAP[S.snap || 'half']() + $('.dock').offsetHeight + 6, left: 12 };   // where the sheet will be, not where it is on its way
    return { top: 12, right: 64, bottom: 24, left: panelHidden() ? 64 : 12 };          // the panel is beside the map, not on it. Hidden, its button is
  };
  // The example map is drawn with WebGL. Where the browser has that turned off, say so, instead of waiting for a map that can't come
  const draws = () => { const c = document.createElement('canvas'), gl = c.getContext('webgl2') || c.getContext('webgl'); gl?.getExtension('WEBGL_lose_context')?.loseContext(); return !!gl; };
  if (!live && !draws()) {
    app.dataset.map = 'none';
    $('[data-loading]').removeAttribute('data-map-tone'); $('[data-loading]').removeAttribute('data-color-mode');       // no map, so it follows Mode
    $('[data-loading] [role="status"]').outerHTML = `<div class="max-w-sm px-6 text-center" role="alert"><p class="text-lg font-semibold">The map can’t be drawn in this browser</p><p class="mt-2 text-sm leading-relaxed text-ice/70">Its graphics acceleration (WebGL) is off. Turn it on in the browser’s settings and try again, or open ARAH in another browser.</p><button type="button" class="btn btn-primary mt-5" data-retry>Try again</button></div>`;
    $('[data-retry]').addEventListener('click', () => location.reload());
    return;
  }
  const m = (live ? G.createMap : ARAH.createMap)($('[data-map]'), { base: mapBase.get(), pad, on: {
    place: (p) => S.view !== 'drive' && openPlace(p), placeId: (id) => { if (S.view === 'drive') return; closePopups(); const n = ++S.ask; when(D.details(id), (p) => n === S.ask && (S.setting ? setOwn(p) : openPlace(p)), (e) => toast(G.why(e, 'Places API (New)'))); },
    point: (q) => {
      if (S.view === 'drive') return; closePopups(); if (S.view === 'search' && !S.setting) return leaveSearch();
      const n = ++S.ask; if (live) m.pin(q); when(D.identify(q), (p) => { if (n === S.ask) (S.setting ? setOwn(p) : openPlace(p)); });
    },
    alt: (i) => choose(i), drag: () => { if (S.view === 'drive') freeCamera(); }, moved: () => { if (S.view === 'results') showAgain(); }, move: scale,
  } });
  // In a drive the map takes the panel's room too. It has to know its new size before the camera moves
  let mapWidth = mapBox.clientWidth; const fitMap = () => { if (mapBox.clientWidth !== mapWidth) { mapWidth = mapBox.clientWidth; m.resize(); } };
  /* The panel can be hidden, so the map has the whole window. What needs it brings it back by itself: a place you press on the map,
     "/", a new screen. It is not remembered: the page always opens with it */
  const deck = $('[data-deck]'), PANEL_MS = 300; let panelTimer;                  // as long as the deck's transition in styles.css
  function setPanel(open, { slide = true, focus = false } = {}) {
    clearTimeout(panelTimer); closePopups();
    // the streets stay where they are on the screen while the map grows or shrinks on its left
    const to = (state) => { const was = mapBox.clientWidth; if (state) app.dataset.panel = state; else delete app.dataset.panel; mapWidth = mapBox.clientWidth; if (mapWidth !== was) m.resize((mapWidth - was) / 2); };
    if (!open) to('hidden');
    else if (slide && !still) { to('opening'); panelTimer = setTimeout(to, PANEL_MS); }
    else { deck.style.transition = 'none'; to(); deck.getBoundingClientRect(); deck.style.transition = ''; }
    deck.inert = panelHidden();
    if (focus) $(`[data-panel-toggle="${open ? 'hide' : 'show'}"]`).focus({ preventScroll: true });
  }
  $$('[data-panel-toggle]').forEach((b) => b.addEventListener('click', () => setPanel(b.dataset.panelToggle === 'show', { focus: true })));
  addEventListener('resize', () => { deck.inert = panelHidden(); });
  function scale() {
    const { bearing, pitch, mpp: d } = m.state(), want = d * 72, p = 10 ** Math.floor(Math.log10(want)), n = [5, 2, 1].find((k) => k * p <= want) * p;
    $('[data-scale-text]').textContent = n >= 1000 ? `${n / 1000} km` : `${n} m`; $('[data-scale]').style.width = `${n / d}px`;
    $('[data-needle]').style.transform = `rotate(${-bearing}deg)`; $('[data-tool="tilt"]').setAttribute('aria-pressed', String(pitch > 20));
  }

  /* ── Pieces used on more than one screen ────────────────────────────────── */
  const row = (p, { act = 'place', side, sub, i, opt } = {}) => `
    <button type="button" class="place-row" data-do="${act}:${esc(p.id)}" data-id="${esc(p.id)}" ${opt ? `role="option" id="opt-${i}" aria-selected="false" tabindex="-1"` : ''}>
      <span class="cat-icon" style="${catStyle(p)}">${icon(catIcon(p), 'size-5')}</span>
      <span class="min-w-0 flex-1"><span class="block truncate text-[15px] font-semibold text-ice">${esc(p.name)}</span><span class="mt-0.5 block truncate text-[13px] text-ice/60">${sub ?? esc(p.kind === 'place' ? [p.one, p.area].filter(Boolean).join(', ') : p.address || p.area)}</span></span>
      <span class="shrink-0 text-right text-[13px] text-ice/60 tabular-nums">${side ?? (p.x === undefined ? (p.d ? km(p.d) : '') : km(C.dist(p, S.me) * 1.25))}</span>
    </button>`;
  // While an answer is on its way, and when it does not come
  const waiting = (n = 5, tall = false) => `<div class="space-y-1 p-1.5" role="status"><span class="sr-only">Loading</span>${Array.from({ length: n }, () => (tall ? '<div class="wait h-28 rounded-xl"></div>' : '<div class="flex items-center gap-3 px-2.5 py-2.5"><span class="wait size-10 rounded-xl"></span><span class="flex-1 space-y-2"><span class="wait block h-3.5 w-3/5 rounded"></span><span class="wait block h-3 w-2/5 rounded"></span></span></div>')).join('')}</div>`;
  const trouble = (again) => `<div class="empty"><span class="empty-icon">${icon('circle-alert', 'size-6')}</span><p class="mt-4 max-w-72 text-sm text-pretty text-ice/75">${esc(S.err)}</p><button type="button" class="btn btn-secondary btn-sm mt-4" data-do="${again}">Try again</button></div>`;
  const stars = (p) => (p.rating ? `<span class="inline-flex items-center gap-1 font-medium text-ice/85 tabular-nums"><svg class="size-3.5 text-warn-mark" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.500l2.900 6.200 6.800.8-5 4.700 1.300 6.700L12 17.600l-6 3.300 1.300-6.700-5-4.700 6.800-.8Z"/></svg>${p.rating.toFixed(1)}<span class="sr-only"> out of 5</span></span>` : '');
  const flow = (r) => { const out = []; for (const s of r.seg) { const L = s.end - s.at, l = out[out.length - 1]; if (l && l.j === s.jam) l.L += L; else out.push({ j: s.jam, L }); } return `<span class="flow" aria-hidden="true">${out.map((o) => `<i data-j="${o.j}" style="width:${((o.L / r.total) * 100).toFixed(2)}%"></i>`).join('')}</span>`; };
  const trafficWord = (r) => (C.MODES[r.mode].speed || r.seen?.traffic === false ? '' : r.delay > 240 ? ['alert', 'Heavy traffic'] : r.delay > 75 || r.mix[2] > 60 || r.mix[1] > r.total * 0.3 ? ['warn', 'Some traffic'] : ['ok', 'Clear roads']);
  const back = (label = 'Back') => `<button type="button" class="btn btn-secondary btn-icon btn-sm" data-do="back" aria-label="${label}">${icon('arrow-left', 'size-4')}</button>`;
  const byRef = (id) => (id === 'me' ? S.me : own[id] ? own[id] : S.found?.get(id) || C.byId.get(id) || S.saved.find((p) => p.id === id) || S.recent.find((p) => p.id === id) || (S.place?.id === id ? S.place : null));

  /* ── Views: each returns [body, foot] ───────────────────────────────────── */
  const V = {};

  V.explore = () => {
    const h = new Date().getHours(), hi = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening', k = rushNow();
    // What to know before you go: the state of traffic. On Google Maps, where the page has no such summary, the greeting stands in
    const [tone, say, more] = k > 0.95 ? ['alert', 'Heavy traffic', 'Leave a little earlier.'] : k > 0.6 ? ['warn', 'Some traffic', 'Busy around the centre, clear elsewhere.'] : ['ok', 'Mostly clear', 'A little slow in the centre.'];
    const hello = `${hi}${S.user ? `, ${esc(S.user)}` : ''}`;
    const tile = (k, act, words) => `<button type="button" class="quick" data-do="${act}:${k}"><span class="cat-icon size-9" style="${catStyle({ cat: 'pin' })}">${icon(k === 'home' ? 'house' : 'briefcase', 'size-[18px]')}</span><span class="min-w-0">${words}</span></button>`;
    const label = (t) => `<span class="block text-[13px] text-ice/65">${t}</span>`, plain = (t) => `<span class="mt-0.5 block truncate text-[15px] font-semibold text-ice">${t}</span>`;
    const quick = (k) => { const p = own[k]; if (!p) return tile(k, 'set', label(OWN[k]) + plain(`Set ${k}`)); const r = reach(p), t = r && trafficWord(r); return tile(k, 'go', label(p.name) + (r ? `<span class="mt-1.5 flex items-center gap-2">${amount(min(r.time), 'text-xl text-ice')}${t ? `<i class="size-2 rounded-full bg-${t[0]}-mark"></i><span class="sr-only">, ${t[1]}</span>` : ''}</span>` : plain(r === undefined ? '…' : 'Directions'))); };
    const under = !live ? more : S.me.found ? `${icon('map-pin', 'size-4 text-ice/50')}<span class="truncate">${esc(S.me.road || S.me.area || 'Your location')}</span>` : `<button type="button" class="link tap flex items-center gap-1.5" data-do="locate">${icon('locate-fixed', 'size-4')}Use my location</button>`;
    const short = { petrol: 'Petrol', food: 'Food', parking: 'Parking', ev: 'EV', hotel: 'Hotels', health: 'Health', bank: 'Bank', surau: 'Surau', shop: 'Shops', fun: 'Sights' };
    return [`<div class="space-y-5 p-4 pt-5 max-md:pt-1">
      <header>${live ? '' : `<p class="mb-1 text-[13px] text-ice/65">${hello}</p>`}<h2 class="sheet-title flex items-center gap-2.5" tabindex="-1" data-heading>${live ? hello : `<i class="size-2.5 shrink-0 rounded-full bg-${tone}-mark"></i>${say}`}</h2><p class="mt-1 flex items-center gap-2 text-sm text-ice/70">${under}</p></header>
      <div class="grid grid-cols-2 gap-2">${quick('home')}${quick('work')}</div>
      <section><h3 class="section-title mb-1">Explore nearby</h3><div class="-mx-1 grid grid-cols-5">${Object.entries(short).map(([c, l]) => `<button type="button" class="cat-tile" data-do="cat:${c}" aria-label="${l === C.CATS[c].label ? l : `${l}: ${esc(C.CATS[c].label)}`}"><span class="cat-icon size-11" style="${catStyle({ cat: c })}">${icon(C.CATS[c].icon, 'size-[22px]')}</span>${l}</button>`).join('')}</div></section>
      <section><div class="mb-1 flex items-baseline justify-between"><h3 class="section-title">Recent places</h3>${S.recent.length ? '<button type="button" class="link-quiet tap" data-do="clear-recent">Clear</button>' : ''}</div>
        ${S.recent.length ? `<div class="-mx-2.5">${S.recent.slice(0, 4).map((p) => row(full(p))).join('')}</div>` : '<p class="text-sm text-ice/60">Places you search for or visit show up here.</p>'}</section>
      ${S.reports.length ? `<section><h3 class="section-title mb-1">${live ? 'Your reports' : 'On the roads now <span class="font-normal text-ice/60">(sample)</span>'}</h3><div class="-mx-2.5">${S.reports.slice(0, 3).map(reportRow).join('')}</div></section>` : ''}
      <p class="note"><span class="note-label">Tip:</span> tap anywhere on the map to see what’s there and get directions.</p></div>`, ''];
  };
  const reportRow = (r) => `<button type="button" class="place-row" data-do="report-at:${r.id}"><span class="grid size-10 shrink-0 place-items-center rounded-xl bg-${r.tone}/[0.13] text-${r.tone}">${icon(r.icon, 'size-5')}</span><span class="min-w-0 flex-1"><span class="block truncate text-[15px] font-semibold">${r.title}</span><span class="mt-0.5 block truncate text-[13px] text-ice/60">${esc(r.road)}</span></span><span class="shrink-0 text-right text-[13px] text-ice/60 tabular-nums">${r.slow ? `<span class="block text-sm font-semibold text-${r.tone}">+${r.slow} min</span>` : ''}${r.ago < 1 ? 'Just now' : r.ago < 60 ? `${r.ago} min ago` : `${Math.round(r.ago / 60)} h ago`}</span></button>`;

  const GOOGLE = '<p class="note px-4 pb-4" translate="no">Results from Google Maps</p>';
  V.search = () => {
    const q = $(`[data-field="${S.field}"]`).value.trim(), typed = q.length > (live ? 1 : 0) && q !== (S[S.field]?.name || '');
    S.found = new Map();
    const list = (ps) => ps.map((p, i) => { S.found.set(p.id, p); return row(p, { act: 'pick', i, opt: true, side: p.kind === 'me' ? '' : undefined }); }).join('');
    const setting = S.setting ? `<p class="flex items-center gap-2.5 px-4 pt-4 pb-1 text-sm text-ice/75">${icon(S.setting === 'home' ? 'house' : 'briefcase', 'size-[18px] shrink-0 text-ice/55')}Search for your ${S.setting}${phone() ? '' : ', or tap it on the map'}.</p>` : '';
    if (typed) {
      const hit = S.hits;
      if (S.err) return [trouble('retry'), '']; if (!hit) return [setting + waiting(), ''];
      if (!hit.length) return [`<div class="empty"><span class="empty-icon">${icon('map-pin-off', 'size-6')}</span><p class="mt-4 text-base font-semibold">No match for “${esc(q)}”</p><p class="mt-1.5 max-w-64 text-sm text-pretty text-ice/60">Check the spelling, try a road or district, or tap the place on the map.</p></div>`, ''];
      return [`${setting}<div class="p-1.5" role="listbox" id="suggestions" aria-label="Suggestions">${list(hit)}</div>${live ? GOOGLE : ''}`, ''];
    }
    const set = [...(S.field === 'from' ? [S.me] : []), ...(S.setting ? [] : [own.home, own.work])].filter((p) => p && p.id !== S[S.field === 'from' ? 'to' : 'from']?.id), rest = [...S.recent, ...S.saved].map(full).filter((p, i, a) => a.findIndex((r) => r.id === p.id) === i).slice(0, 7);
    if (!set.length && !rest.length) return [setting || `<div class="empty"><span class="empty-icon">${icon('search', 'size-6')}</span><p class="mt-4 text-base font-semibold">Where to?</p><p class="mt-1.5 max-w-64 text-sm text-pretty text-ice/60">Type a place, a road or an address, or tap it on the map.</p></div>`, ''];
    return [`${setting}<div class="p-1.5" role="listbox" id="suggestions" aria-label="Suggestions">${list(set)}${rest.length ? '<p class="section-title px-2.5 pt-4 pb-1" role="presentation">Recent and saved</p>' : ''}${rest.map((p, i) => { S.found.set(p.id, p); return row(p, { act: 'pick', i: i + set.length, opt: true }); }).join('')}</div>`, ''];
  };

  const openOf = (p) => (live ? p.open : C.openNow(p));
  const status = (p) => {
    if (p.bays) { const f = p.free / p.bays, t = p.free === 0 ? 'alert' : f < 0.15 ? 'warn' : 'ok'; return `<span class="font-medium text-${t}">${p.free === 0 ? 'Full' : `${p.free} free`}</span>`; }
    const o = openOf(p); return o ? `<span class="${o.open ? 'text-ok' : 'text-alert'} font-medium">${o.open ? 'Open' : 'Closed'}</span>` : '';
  };
  V.results = () => {
    const pool = S.pool || [], cat = C.CATS[S.cat], space = pool.some((p) => p.bays), rated = pool.some((p) => p.rating), timed = pool.some((p) => openOf(p)), f = S.filter;
    S.list = pool.filter((p) => (!f.open || openOf(p)?.open) && (!f.top || p.rating >= 4.3) && (!f.space || !space || p.free > 0));
    if (f.sort === 'top') S.list.sort((a, b) => b.rating - a.rating);
    S.list = S.list.slice(0, 20); S.found = new Map(S.list.map((p) => [p.id, p]));
    const chip = (k, l) => `<button type="button" class="chip" data-do="filter:${k}" aria-pressed="${!!f[k]}">${l}</button>`;
    return [`<div class="sticky top-0 z-10 space-y-3 bg-trench p-3 pb-2.5 max-md:pt-1"><div class="flex items-center gap-3">${back()}<h2 class="sheet-title min-w-0 flex-1 truncate" tabindex="-1" data-heading>${cat.label}</h2><span class="text-sm text-ice/60">${S.pool ? `${S.list.length} ${S.area ? 'in this area' : 'nearby'}` : ''}</span></div>
      <div class="scroll-thin -mx-3 flex gap-1.5 overflow-x-auto px-3 pb-1" style="scrollbar-width:none">${space ? chip('space', 'Space now') : timed ? chip('open', 'Open now') : ''}${rated ? chip('top', 'Rated 4.3+') : ''}${rated ? `<button type="button" class="chip" data-do="sort" aria-label="Sorted by ${f.sort === 'near' ? 'distance' : 'rating'}. Change">${icon('arrow-up-down', 'size-3.5')}${f.sort === 'near' ? 'Nearest' : 'Best rated'}</button>` : ''}</div></div>
      <div class="px-1.5 pb-3">${S.err ? trouble('retry') : !S.pool ? waiting(6) : S.list.length ? S.list.map((p) => row(p, { sub: `<span class="flex items-center gap-2">${stars(p)}<span class="truncate">${esc(p.road && !p.name.includes(p.road) ? p.road : p.area || p.road)}</span></span>`, side: `<span class="block text-sm font-semibold text-ice">${km(p.d * 1.25)}</span>${status(p)}` })).join('') + (live ? GOOGLE : space ? '<p class="note px-2.5 pt-3">How many are free now is a sample.</p>' : '') : `<div class="empty"><span class="empty-icon">${icon(cat.icon, 'size-6')}</span>${pool.length ? '<p class="mt-4 text-base font-semibold">Nothing matches these filters</p><button type="button" class="btn btn-secondary btn-sm mt-4" data-do="filter:none">Clear filters</button>' : '<p class="mt-4 text-base font-semibold">Nothing found around here</p><p class="mt-1.5 text-sm text-ice/60">Move the map and search that area.</p>'}</div>`}</div>`, ''];
  };

  V.place = () => {
    const p = S.place, r = S.reach, sv = savedAs(p), o = openOf(p), t = r && trafficWord(r), as = Object.keys(OWN).find((k) => own[k] && C.dist(own[k], p) < 5);
    const fact = (ic, text, copy, what) => `<div class="fact">${icon(ic, 'size-[18px] text-ice/50')}<span class="min-w-0 flex-1">${text}</span>${copy ? `<button type="button" class="btn btn-ghost btn-icon btn-sm text-ice/50 hover:text-ice light:text-ice/60" data-do="copy:${esc(copy)}" aria-label="Copy the ${what}" data-tip="Copy" data-tip-left>${icon('copy', 'size-4')}</button>` : ''}</div>`;
    const [lng, lat] = C.ll(p), space = p.bays !== undefined;
    const park = !live && p.cat !== 'parking' && p.kind === 'place' ? C.around('parking', p, 1)[0] : null;
    // Its picture: Google's photo, with who took it. Without one, its kind. On the example map, a model of the streets around it
    const pic = !live ? ARAH.picture(p, { h: 148, R: 215 }) : p.photo ? `<img src="${esc(p.photo.url)}" alt="" class="size-full object-cover" referrerpolicy="origin" />${p.photo.by ? `<a href="${esc(p.photo.link)}" target="_blank" rel="noopener" class="absolute right-2 bottom-2 rounded bg-[#06101C]/75 px-1.5 py-0.5 text-xs text-white hover:underline">Photo: ${esc(p.photo.by)}</a>` : ''}` : `<span class="grid size-full place-items-center" style="${catStyle(p)};color:var(--cat-day);background:color-mix(in oklab, var(--cat-day) 12%, var(--color-trench))">${icon(catIcon(p), 'size-10')}</span>`;
    return [`<div class="relative ${live && !p.photo ? 'h-24' : 'h-36 max-md:h-28'} overflow-hidden">${pic}<div class="absolute inset-x-3 top-3 flex justify-between"><span class="rounded-lg bg-trench shadow-lg shadow-shade/30">${back()}</span></div></div>
      <div class="space-y-4 p-4"><header><h2 class="sheet-title" tabindex="-1" data-heading>${esc(p.name)}</h2>
        <p class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ice/65"><span>${esc(p.one)}</span>${p.rating ? `<span class="inline-flex items-center gap-1.5">${stars(p)}<span class="tabular-nums">(${p.reviews.toLocaleString('en')})</span></span>` : ''}${p.price ? `<span aria-label="Price: ${p.price.split(' ').length} of 3">${p.price}</span>` : ''}${r ? `<span class="tabular-nums">${km(r.total)}</span>` : ''}${o ? `<span class="font-medium ${o.open ? 'text-ok' : 'text-alert'}">${o.text}</span>` : ''}</p></header>
      <div class="space-y-2"><button type="button" class="btn btn-primary btn-lg w-full" data-do="directions">${icon('navigation', 'size-[18px]')}Directions${r ? `<span class="ml-1 border-l border-white/40 pl-3 tabular-nums">${min(r.time)}</span>` : ''}</button>
        <div class="grid grid-cols-3 gap-2"><button type="button" class="btn btn-secondary px-2 text-[13px]" data-do="start-here">${icon('circle-dot', 'size-4 text-ice/60')}Start here</button><button type="button" class="btn btn-secondary px-2 text-[13px]" data-do="save" aria-pressed="${!!sv}" aria-expanded="${!!S.saving}">${sv ? icon('bookmark', 'size-4 text-electric light:text-sea').replace('fill="none"', 'fill="currentColor"') : icon('bookmark', 'size-4 text-ice/60')}${sv ? 'Saved' : 'Save'}</button><button type="button" class="btn btn-secondary px-2 text-[13px]" data-do="share">${icon('share-2', 'size-4 text-ice/60')}Share</button></div></div>
      ${S.saving ? `<div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="Save to">${Object.entries(LISTS).map(([k, l]) => `<button type="button" class="chip" data-do="save-to:${k}" aria-pressed="${sv?.list === k}">${icon(k === 'fav' ? 'heart' : 'flag', 'size-3.5')}${l}</button>`).join('')}${Object.entries(OWN).map(([k, l]) => `<button type="button" class="chip" data-do="save-to:${k}" aria-pressed="${as === k}">${icon(k === 'home' ? 'house' : 'briefcase', 'size-3.5')}${l}</button>`).join('')}${sv ? '<button type="button" class="chip" data-do="save-to:none">Remove</button>' : ''}</div>` : ''}
      ${space ? `<div class="rounded-xl bg-ice/[0.04] p-3.5"><p class="flex items-baseline justify-between text-sm"><span class="font-medium">${p.cat === 'ev' ? 'Chargers free now' : 'Bays free now'}</span><span class="tabular-nums"><b class="text-lg font-semibold">${p.free}</b> <span class="text-ice/60">of ${p.bays}</span></span></p><div class="progress mt-2.5" data-tone="${p.free === 0 ? 'alert' : p.free / p.bays < 0.15 ? 'warn' : 'done'}"><span style="width:${(p.free / p.bays) * 100}%"></span></div></div>` : ''}
      <div>${t ? fact('car', `<span class="font-medium text-${t[0]}">${t[1]}</span>${r.via[0] ? ` via ${esc(r.via[0])}` : ''}`) : ''}${p.fee ? fact('ticket', p.fee) : ''}${p.kw ? fact('zap', `Up to ${p.kw} kW`) : ''}${p.extra ? fact('info', p.extra) : ''}${p.address || p.area ? fact('map-pin', esc(p.address || p.area), p.address, 'address') : ''}${p.phone && p.cat !== 'ev' && p.cat !== 'parking' ? fact('phone', p.phone, p.phone, 'phone number') : ''}${fact('hash', `<span class="font-mono text-[13px] text-ice/65">${lat.toFixed(5)}, ${lng.toFixed(5)}</span>`, `${lat.toFixed(5)}, ${lng.toFixed(5)}`, 'coordinates')}</div>
      ${live && p.kind === 'place' && p.cat !== 'parking' ? `<button type="button" class="btn btn-secondary w-full" data-do="cat-by:parking">${icon('square-parking', 'size-4')}Find parking close by</button>` : ''}${!live && p.kind === 'place' ? `<p class="note">Place from OpenStreetMap.${space ? ' How many are free now is a sample.' : ''}</p>` : ''}${live && p.link ? `<p class="note">From Google Maps. <a class="link" href="${esc(p.link)}" target="_blank" rel="noopener">Open it there</a></p>` : ''}
      ${park ? `<section><h3 class="section-title mb-1">Parking close by</h3><div class="-mx-2.5">${row(park, { side: `<span class="block text-sm font-semibold text-ice">${km(park.d * 1.2)}</span>${status(park)}` })}</div></section>` : ''}</div>`, ''];
  };

  V.route = () => {
    const r = S.routes[S.sel], o = S.leave ? S.later[S.leave] : null;
    const top = `<div class="flex items-center gap-3">${back()}<h2 class="sheet-title sheet-title-sub min-w-0 flex-1 truncate" tabindex="-1" data-heading>${esc(S.to.name)}</h2><button type="button" class="link-quiet tap" data-do="clear">Clear</button></div>
      <div class="modes" role="radiogroup" aria-label="Travel by">${Object.entries(C.MODES).map(([k, v]) => { const t = S.times[k], say = t ? min(t) : live && t === undefined ? v.label : t === null ? '–' : '…'; return `<button type="button" class="mode" role="radio" aria-checked="${k === S.mode}" aria-label="${v.label}${t ? `, ${min(t)}` : ''}" data-do="mode:${k}">${icon(v.icon, 'size-5')}<span>${say}</span></button>`; }).join('')}</div>`;
    if (S.wait) return [`<div class="space-y-4 p-4">${top}</div><div class="-mt-3 px-2.5">${waiting(2, true)}</div>`, ''];
    if (S.err) return [`<div class="space-y-4 p-4">${top}</div>${trouble('retry')}`, ''];
    if (!r) return [`<div class="space-y-4 p-4">${top}</div><div class="empty"><span class="empty-icon">${icon('route', 'size-6')}</span><p class="mt-4 text-base font-semibold">No way there ${{ walk: 'on foot', cycle: 'by bicycle', moto: 'by motorbike' }[S.mode] || 'by car'}</p><p class="mt-1.5 text-sm text-ice/60">Move the start or the destination closer to a road.</p></div>`, ''];
    const L = S.later || [], best = L.reduce((a, b, i) => (b.secs < L[a].secs - 30 ? i : a), 0), saves = L.length ? L[0].secs - L[best].secs : 0, high = Math.max(...L.map((l) => l.secs)), low = Math.min(...L.map((l) => l.secs));
    const toll = (q) => (q.toll ? (q.toll === true ? 'Has tolls' : `Toll ${rm(q.toll)}`) : q.tolled ? 'Has tolls' : C.MODES[q.mode].speed || q.seen?.tolls === false ? '' : 'No toll');
    const word = (t, q) => (t ? `<span class="font-medium text-${t[0]}">${t[1]}${q.delay > 60 ? `, +${min(q.delay)}` : ''}</span>` : ''), via = (q) => (q.via.length ? `via ${esc(q.via.join(' and '))}` : '');
    // The chosen route in full, with its time and when you get there; the others in two short lines, to compare
    const card = (q, i) => { const t = trafficWord(q), on = i === S.sel, open = (body) => `<button type="button" class="route-card" role="radio" aria-checked="${on}" data-do="choose:${i}">${body}</button>`;
      if (!on) return open(`<span class="flex items-baseline justify-between gap-3"><span class="flex items-baseline gap-2">${amount(min(q.time), 'text-[17px] text-ice/90')}<span class="text-[13px] text-ice/65 tabular-nums">${km(q.total)}</span></span><span class="text-[13px] font-medium text-ice/75">${q.label}</span></span>
        <span class="mt-1.5 flex items-baseline gap-3 text-[13px] whitespace-nowrap text-ice/65 tabular-nums">${word(t, { delay: 0 })}${toll(q) ? `<span>${toll(q)}</span>` : ''}<span class="truncate">${via(q)}</span></span>`);
      const secs = o ? o.secs : q.time;
      return open(`<span class="flex items-start justify-between gap-3">${amount(min(secs), 'text-[2.25rem]')}<span class="text-[13px] font-semibold text-electric light:text-sea">${q.label}</span></span>
        <span class="mt-2.5 flex flex-wrap items-baseline gap-x-3 gap-y-0.5 tabular-nums"><span class="text-[15px] font-semibold">${o ? `Leave ${clock(o.t)}, arrive` : 'Arrive'} ${clock(new Date((o ? o.t.getTime() : Date.now()) + secs * 1000))}</span><span class="text-sm text-ice/65">${km(q.total)}</span></span>
        ${C.MODES[q.mode].speed || q.seen?.flow === false ? '' : `<span class="mt-3.5 block">${flow(q)}</span>`}
        <span class="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ice/65 tabular-nums">${word(t, q)}${toll(q) ? `<span>${toll(q)}</span>` : ''}</span>${q.via.length ? `<span class="mt-1 block truncate text-[13px] text-ice/65">${via(q)}</span>` : ''}`); };
    return [`<div class="space-y-3.5 p-4 max-md:pt-1">${top}
      ${S.stops.length ? `<div class="space-y-1.5">${S.stops.map((s, i) => `<p class="flex items-center gap-2.5 rounded-lg bg-ice/[0.05] py-1 pr-1 pl-3 text-sm">${icon('map-pin-plus', 'size-4 text-ice/55')}<span class="min-w-0 flex-1 truncate">Stop at ${esc(s.name)}</span><button type="button" class="btn btn-ghost btn-icon btn-sm" data-do="unstop:${i}" aria-label="Remove this stop">${icon('x', 'size-4')}</button></p>`).join('')}</div>` : ''}
      <div class="space-y-1.5" role="radiogroup" aria-label="Routes">${S.routes.map(card).join('')}</div>
      ${C.MODES[S.mode].speed ? '' : `<div class="flex flex-wrap gap-1.5"><button type="button" class="chip" data-do="leave" aria-expanded="${S.plan}" aria-pressed="${S.plan}">${icon('clock', 'size-3.5')}${o ? `Leave ${clock(o.t)}` : 'Leave now'}</button><button type="button" class="chip" data-do="stop:petrol">${icon('fuel', 'size-3.5')}Add petrol stop</button></div>`}
      ${S.plan && !C.MODES[S.mode].speed ? !L.length ? '<div class="wait h-40 rounded-xl" role="status"><span class="sr-only">Loading</span></div>' : `<section class="rounded-xl bg-ice/[0.04] p-3.5"><p class="text-sm font-medium">${best ? `Leave at ${clock(L[best].t)} and save ${min(saves)}` : 'Now is the best time to leave'}</p><div class="mt-3 flex h-28 items-stretch gap-1" role="radiogroup" aria-label="When to leave">${L.map((l, i) => `<button type="button" class="leave" role="radio" aria-checked="${i === S.leave}" aria-label="${i ? clock(l.t) : 'Now'}, ${min(l.secs)}" data-do="leave-at:${i}"><span>${Math.round(l.secs / 60)}</span><i style="height:${(18 + 42 * ((l.secs - low) / Math.max(90, high - low))).toFixed(0)}px"></i><span class="${i % 2 && L.length > 6 ? 'invisible' : ''}">${i ? clock(l.t).replace(/ ?[ap]m/i, '') : 'Now'}</span></button>`).join('')}</div></section>` : ''}
      <section><button type="button" class="flex w-full cursor-pointer items-center justify-between rounded-lg py-1 outline-offset-2 focus-visible:outline-2 focus-visible:outline-electric" data-do="steps" aria-expanded="${S.steps}"><span class="section-title">Turn by turn</span><span class="flex items-center gap-1.5 text-[13px] text-ice/60">${r.steps.length - 1} steps${icon(S.steps ? 'chevron-up' : 'chevron-down', 'size-4')}</span></button>
      ${S.steps ? `<ol class="mt-2">${r.steps.map((s) => `<li class="flex gap-3 border-t border-ice/[0.06] py-3 text-sm light:border-ice/10"><span class="text-electric light:text-sea">${turnIcon(s, 'size-6')}</span><span class="min-w-0 flex-1 pt-0.5"><span class="block">${esc(s.text)}</span>${s.len > 5 ? `<span class="mt-0.5 block text-[13px] text-ice/60 tabular-nums">${km(s.len)}</span>` : ''}</span></li>`).join('')}</ol>` : ''}</section></div>`,
    `<div class="flex gap-2"><button type="button" class="btn btn-primary btn-lg flex-1" data-do="start">${icon('navigation', 'size-[18px]')}Start navigation</button><button type="button" class="btn btn-secondary btn-lg btn-icon w-12" data-do="share-route" aria-label="Share this route" data-tip="Share" data-tip-up>${icon('share-2', 'size-[18px]')}</button></div>`];
  };

  const thumb = (r, cls = 'h-14 w-20') => { const xs = r.pts.map((p) => p[0]), ys = r.pts.map((p) => p[1]), a = Math.min(...xs), b = Math.min(...ys), w = Math.max(...xs) - a || 1, h = Math.max(...ys) - b || 1, k = Math.min(64 / w, 40 / h), X = (x) => (40 + (x - a - w / 2) * k).toFixed(1), Y = (y) => (28 - (y - b - h / 2) * k).toFixed(1), e = r.pts[r.pts.length - 1]; return `<svg class="${cls} shrink-0 rounded-lg bg-abyss" viewBox="0 0 80 56" aria-hidden="true"><path d="M${r.pts.filter((_, i, l) => i % Math.ceil(l.length / 60) === 0 || i === l.length - 1).map((p) => `${X(p[0])} ${Y(p[1])}`).join('L')}" fill="none" class="stroke-electric light:stroke-sea" stroke-width="2.500" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${X(r.pts[0][0])}" cy="${Y(r.pts[0][1])}" r="2.800" class="fill-ice"/><circle cx="${X(e[0])}" cy="${Y(e[1])}" r="3.400" class="fill-sea stroke-white" stroke-width="1.500"/></svg>`; };

  V.arrived = () => {
    const d = S.done, r = d.route, stat = (l, v) => `<div><dt class="text-[13px] text-ice/60">${l}</dt><dd class="mt-1.5">${amount(v, 'text-2xl')}</dd></div>`;
    return [`<div class="space-y-5 p-4 pt-5 max-md:pt-1"><header class="flex items-start gap-3.5"><span class="grid size-11 shrink-0 place-items-center rounded-full bg-ok-mark text-on-mark">${icon('check', 'size-6', 2.6)}</span><div class="min-w-0"><h2 class="sheet-title" tabindex="-1" data-heading>You’ve arrived</h2><p class="mt-1 text-[15px] font-medium text-ice/85">${esc(d.to.name)}${r.steps[r.steps.length - 1].side ? `, on your ${r.steps[r.steps.length - 1].side}` : ''}</p></div></header>
      <dl class="grid grid-cols-3 gap-3">${stat('Trip', min(d.secs))}${stat('Distance', km(r.total))}${stat('Average', `${Math.round((r.total / d.secs) * 3.6)} km/h`)}</dl>
      <p class="text-sm text-ice/70">${d.secs <= r.time + 45 ? 'Right on the time we gave you.' : `${min(d.secs - r.time)} later than planned.`}${r.toll > 0 && r.toll !== true ? ` Toll paid: ${rm(r.toll)}.` : ''}</p>
      <section class="flex items-center justify-between rounded-xl bg-ice/[0.04] py-2 pr-2 pl-3.5"><h3 class="text-sm font-medium">${S.rated ? 'Thanks. We’ll use that next time.' : 'Was this a good route?'}</h3>${S.rated ? '' : `<span class="flex gap-1"><button type="button" class="btn btn-ghost btn-icon" data-do="rate:up" aria-label="Good route">${icon('thumbs-up', 'size-[18px]')}</button><button type="button" class="btn btn-ghost btn-icon" data-do="rate:down" aria-label="Bad route">${icon('thumbs-up', 'size-[18px] rotate-180')}</button></span>`}</section></div>`,
    `<div class="flex gap-2"><button type="button" class="btn btn-secondary btn-lg flex-1 px-3" data-do="cat-there:parking">${icon('square-parking', 'size-[18px]')}Find parking</button><button type="button" class="btn btn-primary btn-lg flex-1" data-do="clear">Done</button></div>`];
  };

  V.saved = () => {
    const l = S.saved.filter((p) => S.savedList === 'all' || p.list === S.savedList), n = (k) => S.saved.filter((p) => k === 'all' || p.list === k).length;
    const side = (p) => `<span class="grid justify-items-end gap-0.5"><span class="text-ice/80">${km(C.dist(p, S.me) * 1.25)}</span></span>`;
    S.found = new Map(S.saved.map((p) => [p.id, full(p)]));
    return [`<div class="space-y-4 p-4 pt-5 max-md:pt-1"><h2 class="sheet-title" tabindex="-1" data-heading>Saved places</h2>
      <div class="grid grid-cols-2 gap-2">${Object.keys(OWN).map((k) => { const p = own[k]; return `<button type="button" class="quick" data-do="${p ? 'place' : 'set'}:${k}"><span class="cat-icon size-9" style="${catStyle({ cat: 'pin' })}">${icon(k === 'home' ? 'house' : 'briefcase', 'size-[18px]')}</span><span class="min-w-0"><span class="block text-sm font-semibold">${p ? p.name : `Set ${k}`}</span><span class="mt-0.5 block truncate text-[13px] text-ice/65">${p ? esc(p.area || p.address) : 'Choose a place'}</span></span></button>`; }).join('')}</div>
      <div class="flex flex-wrap gap-1.5" role="group" aria-label="Lists">${[['all', 'All'], ...Object.entries(LISTS)].map(([k, t]) => `<button type="button" class="chip" data-do="list:${k}" aria-pressed="${S.savedList === k}">${t}<span class="count">${n(k)}</span></button>`).join('')}</div>
      ${l.length ? `<div class="-mx-2.5">${l.map((p) => `<div class="flex items-center">${row(full(p), { side: side(p) })}<button type="button" class="btn btn-ghost btn-icon btn-sm mr-1 text-ice/45 hover:text-ice" data-do="unsave:${p.id}" aria-label="Remove ${esc(p.name)} from saved" data-tip="Remove" data-tip-left>${icon(p.list === 'go' ? 'flag' : 'heart', 'size-[18px] opacity-70').replace('fill="none"', 'fill="currentColor"')}</button></div>`).join('')}</div>` : `<div class="empty"><span class="empty-icon">${icon('bookmark', 'size-6')}</span><p class="mt-4 text-base font-semibold">Nothing here yet</p><p class="mt-1.5 max-w-60 text-sm text-ice/60">Open a place and choose Save to keep it in this list.</p></div>`}</div>`, ''];
  };

  function sampleTrips() {
    const T = [['Home', 'Work', 0, 8, 12], ['Work', 'DPulze Shopping Centre', 1, 12, 41], ['DPulze Shopping Centre', 'Home', 1, 18, 5], ['Home', 'Masjid Putra', 3, 19, 20], ['Home', 'Taman Tasik Cyberjaya', 4, 9, 30], ['Work', 'Alamanda', 5, 17, 48]], P = (n) => (n === 'Home' ? own.home : n === 'Work' ? own.work : named(n));
    return T.map(([a, b, days, h, mi]) => { const t = new Date(); t.setDate(t.getDate() - days); t.setHours(h, mi, 0, 0); if (t > new Date()) t.setDate(t.getDate() - 1); const r = C.plan(P(a), P(b), { mode: 'drive', tolls: S.tolls, max: 1, rush: 0.8 })[0]; return { from: P(a), to: P(b), t, route: r, secs: r.time }; });
  }
  V.trips = () => {
    S.trips ||= sampleTrips();
    if (!S.trips.length) return [`<div class="p-4 pt-5"><h2 class="sheet-title" tabindex="-1" data-heading>Your trips</h2></div><div class="empty"><span class="empty-icon">${icon('history', 'size-6')}</span><p class="mt-4 text-base font-semibold">No trips yet</p><p class="mt-1.5 max-w-60 text-sm text-pretty text-ice/60">Every drive you finish shows up here, ready to drive again.</p></div>`, ''];
    const sum = (f) => S.trips.reduce((a, t) => a + f(t), 0), day = (t) => { const a = new Date(); a.setHours(0, 0, 0, 0); const b = new Date(t); b.setHours(0, 0, 0, 0); const n = Math.round((a - b) / 864e5); return n === 0 ? 'Today' : n === 1 ? 'Yesterday' : t.toLocaleDateString('en-GB', { weekday: 'long' }); };
    const stat = (v, l) => `<div class="min-w-0"><dd>${amount(v, 'text-lg')}</dd><dt class="mt-1.5 text-[13px] text-ice/60">${l}</dt></div>`;
    let last = '';
    return [`<div class="space-y-5 p-4 pt-5 max-md:pt-1"><header><h2 class="sheet-title" tabindex="-1" data-heading>Your trips</h2><p class="mt-1.5 text-sm text-ice/65">${live ? 'Kept in this browser' : 'The last seven days'}</p></header>
      <dl class="grid grid-cols-[auto_auto_auto] justify-between gap-3 rounded-xl bg-ice/[0.04] px-4 py-3.5">${stat(S.trips.length, S.trips.length === 1 ? 'trip' : 'trips')}${stat(`${Math.round(sum((t) => t.route.total) / 1000)} km`, 'driven')}${stat(min(sum((t) => t.secs)), 'on the road')}</dl>
      <div>${S.trips.map((t, i) => { const d = day(t.t), head = d !== last ? `<h3 class="section-title ${i ? 'mt-5' : ''} mb-1">${d}</h3>` : ''; last = d; return `${head}<button type="button" class="place-row -mx-2.5 w-[calc(100%+1.25rem)]" data-do="again:${i}">${thumb(t.route)}<span class="min-w-0 flex-1"><span class="block truncate text-[15px] font-semibold">${esc(t.to.name)}</span><span class="mt-0.5 block truncate text-[13px] text-ice/60">From ${esc(t.from.name)}, ${clock(t.t)}</span></span><span class="shrink-0 text-right text-[13px] text-ice/60 tabular-nums"><span class="block text-sm font-semibold text-ice">${min(t.secs)}</span>${km(t.route.total)}</span></button>`; }).join('')}</div>
      <p class="note">Choose a trip to drive it again.</p></div>`, ''];
  };

  // On Google Maps the page does not know where you are until you share it: no blue dot before that
  const here = (p) => p?.kind === 'me' && (!live || !!S.me.found);

  /* ── Moving between views ───────────────────────────────────────────────── */
  const ROOT = ['explore', 'saved', 'trips'];
  function render({ focus = false, top = false } = {}) {
    if (!V[S.view]) return;
    // what had focus keeps it: the same button, or the title
    const a = document.activeElement, held = sheet.contains(a) && (a.dataset.do ? `[data-do="${CSS.escape(a.dataset.do)}"]` : 'heading' in a.dataset ? '[data-heading]' : '');
    const y = body.scrollTop, [b, f] = V[S.view](); body.innerHTML = b; foot.innerHTML = f; body.scrollTop = top ? 0 : y;
    if (focus) $('[data-heading]', body)?.focus({ preventScroll: true }); else if (held) $(held, sheet)?.focus({ preventScroll: true });
  }
  function show(view, { push = true, focus = true, snap } = {}) {
    if (push && S.view !== view && S.view !== 'search') S.back.push({ view: S.view, place: S.place, cat: S.cat, area: S.area });
    if (ROOT.includes(view)) S.back = [];
    S.view = view; S.saving = false; if (view !== 'search' && S.setting) { S.setting = null; prompt(); } app.dataset.view = view; if (view !== 'drive' && app.dataset.panel) setPanel(true, { slide: false }); fitMap(); closePopups();
    $$('[data-tabs]').forEach((t) => { t.hidden = t.classList.contains('app-tabs') && !ROOT.includes(view); $$('[data-go]', t).forEach((g) => (g.dataset.go === view || (view !== 'saved' && view !== 'trips' && g.dataset.go === 'explore') ? g.setAttribute('aria-current', 'page') : g.removeAttribute('aria-current'))); });
    size(snap || ({ search: 'full', route: 'tall', drive: 'half' })[view] || 'half');
    render({ focus, top: true });
    app.style.setProperty('--card', `${panel.offsetHeight}px`);
    if (here(S.me)) m.you(S.me); if (view === 'drive') m.hideYou(); m.focus(view);
    if (view !== 'results' && view !== 'saved') m.results([]);
    if (view !== 'route' && view !== 'drive' && view !== 'arrived') { m.clearRoutes(); m.start(null); m.onRoute(null); }
    if (!['place', 'route', 'drive', 'arrived'].includes(view)) m.pin(null);
    try { history.replaceState(history.state, '', `#${view}`); } catch {}
  }
  function goBack() {
    const b = S.back.pop(); if (!b || b.view === 'explore') return clearTrip();
    Object.assign(S, { place: b.place, cat: b.cat, area: b.area });
    if (b.view === 'route' && !S.to) return show('explore', { push: false });
    if (b.view === 'place') return openPlace(b.place, { push: false });
    if (b.view === 'results') return openCat(b.cat, { push: false, area: b.area });
    if (b.view === 'route') return openRoute({ push: false });
    if (b.view === 'saved') return openSaved({ push: false });
    setFields(); show(b.view === 'arrived' ? 'explore' : b.view, { push: false });
  }
  const setFields = () => { $('[data-field="from"]').value = S.from?.name || ''; $('[data-field="to"]').value = S.to?.name || ''; };

  function openPlace(p, { push = true, fly = true } = {}) {
    if (!p) return; const n = ++S.ask, shown = () => n === S.ask && S.view === 'place';
    if (p.kind === 'me') return when(D.identify(p), (q) => n === S.ask && openPlace({ ...q, name: live && !S.me.found ? S.me.name : 'My location' }, { push, fly }));
    p = full(p); S.place = p; S.reach = undefined; if (p.kind === 'place') remember(p);
    when(D.quick(S.me, p, { mode: 'drive', tolls: S.tolls }), (r) => { if (n === S.ask) { S.reach = r; if (shown()) render(); } });
    show('place', { push }); m.pin(p); if (fly) m.fly(p, Math.max(15.8, Math.min(16.6, m.zoom())));
    // a place from a list comes with little: get its photo, hours and phone
    if (live && p.kind === 'place' && !p.whole) when(D.details(p.id), (d) => { if (n === S.ask) { S.place = { ...p, ...d, cat: p.cat === 'pin' ? d.cat : p.cat }; if (shown()) render(); } });
  }
  function openCat(cat, { push = true, area = null } = {}) {
    if (cat !== S.cat) S.filter = { open: false, top: false, space: false, sort: 'near' };
    S.cat = cat; S.area = area; look(true); show('results', { push }); if (S.pool) placeResults(true); else { m.results([]); m.fly(S.area || S.me, 14.4); }
  }
  // Ask for the places of this kind around here
  function look(fit) {
    const n = ++S.ask; S.pool = null; S.err = '';
    const done = () => { if (n !== S.ask || S.view !== 'results') return; render({ top: true }); placeResults(fit); };
    when(D.around(S.cat, S.area || S.me), (l) => { if (n === S.ask) S.pool = l; done(); }, (e) => { if (n === S.ask) { S.err = G.why(e, 'Places API (New)'); S.pool = []; } done(); });
  }
  function placeResults(fit) {
    m.results(S.list, { pick: (p) => openPlace(p), hover: (id, v) => $(`[data-body] [data-id="${id}"]`)?.classList.toggle('is-lit', v) });
    if (fit && S.list.length) m.fit([S.area || S.me, ...S.list.slice(0, 7)], { max: 15.4 });
  }
  function openSaved({ push = true } = {}) { show('saved', { push }); m.results(S.saved.map(full), { pick: (p) => openPlace(p) }); if (S.saved.length) m.fit([S.me, ...S.saved], { max: 14.5 }); }

  function openRoute({ push = true, draw = true } = {}) {
    if (!S.from) S.from = S.me; if (!S.to) return;
    remember(S.to); setFields(); S.plan = false; S.steps = false; load({ draw });
    show('route', { push });
    if (!S.wait) return drawRoutes(draw), otherModes();
    m.clearRoutes(); m.start(here(S.from) ? null : S.from); m.pin(S.to); m.fit([S.from, S.to]);
  }
  // Ask for the routes. The example map answers at once; Google a moment later, and the screen fills in then
  function load({ draw = true, keep: kept = false, done } = {}) {
    const n = ++S.ask, old = S.times; let now = true;
    Object.assign(S, { wait: true, err: '', routes: [], sel: 0, leave: 0, later: null, times: kept ? old : {} });
    const ready = () => { S.wait = false; done?.(); if (!now && S.view === 'route') { render(); drawRoutes(draw); } };
    when(plan(S.from, S.to, { stops: S.stops }), (rs) => { if (n !== S.ask) return; S.routes = rs; S.times = { ...S.times, [S.mode]: rs[0]?.time ?? null }; if (!live && rs[0]) S.later = C.later(rs[0]); ready(); }, (e) => { if (n !== S.ask) return; S.err = G.why(e, 'Routes API'); ready(); });
    now = false;
  }
  // The other ways to travel, one after another so the screen shows at once. On Google Maps each is asked for when you choose it
  function otherModes() {
    if (live) return;
    Object.keys(C.MODES).forEach((k, i) => setTimeout(() => { if (S.view !== 'route') return; S.times[k] = C.plan(S.from, S.to, { mode: k, tolls: S.tolls, stops: S.stops, rush: rushNow(), max: 1 })[0]?.time ?? null; const e = $(`[data-do="mode:${k}"]`), t = S.times[k]; if (e) { e.lastChild.textContent = t ? min(t) : '–'; e.setAttribute('aria-label', `${C.MODES[k].label}${t ? `, ${min(t)}` : ''}`); } }, 60 + i * 60));
  }
  // When to leave: asked for when you open it
  function leaveTimes() {
    if (S.later) return; const r = S.routes[S.sel], n = S.ask;
    when(D.later(S.from, S.to, { mode: S.mode, tolls: S.tolls, stops: S.stops }, r), (l) => { if (n !== S.ask) return; S.later = l; if (S.view === 'route') render(); }, (e) => { if (n !== S.ask) return; S.plan = false; toast(G.why(e, 'Routes API')); if (S.view === 'route') render(); });
  }
  function drawRoutes(draw) {
    const r = S.routes[S.sel]; m.onRoute(r); m.start(here(S.from) ? null : S.from); m.pin(S.to);
    if (!r) { m.clearRoutes(); return m.fit([S.from, S.to]); } m.showRoutes(S.routes, S.sel, { draw }); m.fit(S.routes.flatMap((q) => q.pts.filter((_, i) => i % 6 === 0).map((p) => ({ x: p[0], y: p[1] }))), { extra: 64 });
  }
  function choose(i) { if (S.view !== 'route' || i === S.sel) return; S.sel = i; S.later = live ? null : C.later(S.routes[i]); S.leave = 0; if (S.plan) leaveTimes(); render(); m.showRoutes(S.routes, i); m.onRoute(S.routes[i]); }
  function clearTrip() { S.ask++; S.from = S.me; S.to = null; S.stops = []; setFields(); show('explore', { push: false }); m.fit([S.me, { x: S.me.x - 900, y: S.me.y - 500 }, { x: S.me.x + 900, y: S.me.y + 900 }], { max: 14.4 }); }

  /* Search: the fields drive a list of suggestions in the sheet */
  let active = -1;
  function openSearch(field) { S.field = field; active = -1; S.err = ''; if (S.view !== 'search') { S.before = S.view; S.back.push({ view: S.view, place: S.place, cat: S.cat, area: S.area }); show('search', { push: false, focus: false }); } else render({ top: true }); $(`[data-field="${field}"]`).setAttribute('aria-expanded', 'true'); }
  function leaveSearch() { $$('[data-field]').forEach((f) => { f.setAttribute('aria-expanded', 'false'); f.removeAttribute('aria-activedescendant'); f.blur(); }); S.field = null; goBack(); }
  function mark(d) { const o = $$('[role="option"]', body); if (!o.length) return; o[active]?.setAttribute('aria-selected', 'false'); active = (active + d + o.length) % o.length; o[active].setAttribute('aria-selected', 'true'); o[active].scrollIntoView({ block: 'nearest' }); $(`[data-field="${S.field}"]`).setAttribute('aria-activedescendant', o[active].id); }
  // What you type, looked up. Google is asked once you pause, and only from the second letter
  let typing = 0, enter = false;
  function suggest() {
    const q = $(`[data-field="${S.field}"]`).value.trim(), n = ++S.ask; clearTimeout(typing); S.err = '';
    const show = (l) => { if (n !== S.ask || S.view !== 'search') return; S.hits = l; render({ top: true }); if (l.length) mark(1); if (enter) { enter = false; $('[role="option"]', body)?.click(); } };
    if (!live) { S.hits = C.search(q, S.me); return; }
    if (q.length < 2) { S.hits = null; return; }
    typing = setTimeout(() => when(D.search(q, S.me), show, (e) => { if (n !== S.ask || S.view !== 'search') return; S.err = G.why(e, 'Places API (New)'); render(); }), 280);
  }
  function pick(p) {
    if (p.guess) {                                            // a suggestion is only a name: get the place itself first
      const n = ++S.ask, f = $(`[data-field="${S.field}"]`); f.value = p.name; S.hits = null; render({ top: true });
      return when(D.details(p.id), (d) => { if (n === S.ask && S.view === 'search') pick(d); }, (e) => { if (n !== S.ask) return; S.err = G.why(e, 'Places API (New)'); render(); });
    }
    if (S.setting) return setOwn(p);
    const f = S.field; S.back.pop(); S.field = null; $$('[data-field]').forEach((e) => { e.setAttribute('aria-expanded', 'false'); e.blur(); });
    S[f] = p.kind === 'me' ? S.me : p; setFields();
    S.view = S.before;                                       // back to where the search began, then on
    if (S.from && S.to) return openRoute();
    if (f === 'to' || !S.to) return f === 'from' ? (show('explore'), m.start(here(S.from) ? null : S.from), m.fly(S.from, 15), $('[data-field="to"]').focus()) : openPlace(p);
  }
  // Home and Work: search for it or tap it on the map
  const prompt = () => { $('[data-field="to"]').placeholder = S.setting ? `Search for your ${S.setting}` : 'Where to?'; };
  function keepOwn(k, p) { own[k] = { ...slim(p), kind: 'pin', id: k, fixed: k, name: OWN[k], place: p.name, address: p.address || p.name, area: p.kind === 'place' ? p.name : p.road || p.area, one: 'Saved place' }; keep.set(mine(k), own[k]); }
  function setOwn(p) { const k = S.setting; keepOwn(k, p); S.setting = null; prompt(); S.back = []; S.field = null; $$('[data-field]').forEach((e) => { e.setAttribute('aria-expanded', 'false'); e.blur(); }); clearTrip(); m.fly(own[k], 15.6); toast(`${OWN[k]} is set to ${p.name}`); }
  $$('[data-field]').forEach((input) => {
    const f = input.dataset.field;
    input.addEventListener('focus', () => { input.select(); openSearch(f); });
    input.addEventListener('input', () => { active = -1; enter = false; S.field = f; suggest(); if (S.view !== 'search') openSearch(f); else render({ top: true }); if (!live && input.value.trim() && $('[role="option"]', body)) mark(1); });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); mark(1); } else if (e.key === 'ArrowUp') { e.preventDefault(); mark(-1); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setFields(); leaveSearch(); }
      else if (e.key === 'Enter') { e.preventDefault(); const o = $$('[role="option"]', body); if (o.length) o[Math.max(0, active)].click(); else enter = live; }
    });
  });
  $('[data-trip]').addEventListener('submit', (e) => e.preventDefault());
  // Where you are. On Google Maps the browser says it, once you allow it; on the example map it is a sample point
  function locate({ quiet = false, then = () => m.fly(S.me, 15.8) } = {}) {
    if (!live || (S.me.found && Date.now() - S.me.found < 3e4)) return then();
    if (!navigator.geolocation) return toast('This browser can’t share your location.');
    if (!quiet) toast('Finding you…', { ms: 9000 });
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      const at = { ...C.xy([coords.longitude, coords.latitude]), found: Date.now() }, use = (more) => { const from = S.from?.id === 'me'; S.me = { ...S.me, ...more, name: 'My location' }; if (from) S.from = S.me; setFieldsUnlessTyping(); };
      use({ ...at, road: '', area: '', address: '' }); $('[data-toast]').innerHTML = ''; m.you(S.me); if (S.view === 'explore') render(); then();
      when(D.identify(at), (p) => { use({ road: p.road, area: p.area, address: p.address }); if (S.view === 'explore') render(); });
    }, (e) => { if (!quiet) toast(e.code === 1 ? 'Location is blocked for this page. Allow it in your browser’s address bar.' : 'Your location isn’t available right now.', { ms: 6000 }); }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
  }
  const setFieldsUnlessTyping = () => { if (!$$('[data-field]').includes(document.activeElement)) setFields(); };
  $('[data-here]').addEventListener('click', () => locate({ then: () => { S.from = S.me; setFields(); if (S.view === 'search') { S.back.pop(); S.view = S.before; S.field = null; } if (S.to) openRoute(); else { show('explore'); m.fly(S.me, 15.6); } } }));
  $('[data-swap]').addEventListener('click', () => { [S.from, S.to] = [S.to, S.from]; setFields(); if (S.view === 'search') { S.back.pop(); S.view = S.before; S.field = null; } if (S.from && S.to) openRoute({ push: S.view !== 'route' }); else if (!S.from) $('[data-field="from"]').focus(); });

  /* ── Small windows: layers, report, account ─────────────────────────────── */
  const popups = $$('[data-popup]');
  function closePopups(but) { popups.forEach((p) => { if (p.dataset.popup !== but) p.hidden = true; }); $$('[data-open], [data-account]').forEach((b) => b.setAttribute('aria-expanded', String(!!but && (b.dataset.open === but || (but === 'account' && 'account' in b.dataset))))); }
  function openPopup(name, draw) { const p = $(`[data-popup="${name}"]`), was = p.hidden; closePopups(was ? name : null); if (was) { draw(); p.hidden = false; p.querySelector('button')?.focus({ preventScroll: true }); } }
  const head = (t) => `<div class="mb-4 flex items-center justify-between"><h2 class="text-lg font-semibold [font-stretch:112%]">${t}</h2><button type="button" class="btn btn-ghost btn-icon btn-sm" data-do="close-popup" aria-label="Close">${icon('x', 'size-4')}</button></div>`;
  function drawLayers() {
    const T = { night: ['Night', '#0C1828', '#34507A', '#12312F', '#0A2B4E'], day: ['Day', '#EDF2F7', '#FFFFFF', '#CDE8D5', '#B3D9F4'], satellite: ['Satellite', '#5E605A', '#A3A6A6', '#2E4A27', '#1B3D44'] };
    const pic = ([, bg, st, gr, wa]) => `<svg viewBox="0 0 88 60" class="block w-full" aria-hidden="true"><path fill="${bg}" d="M0 0h88v60H0z"/><path fill="${gr}" d="M52 0h36v24L58 20Z"/><path d="M-4 52C20 40 34 58 92 40v30H-4Z" fill="${wa}"/><path d="M0 14h88M0 34h88M18 0v60M44 0v60M68 0v60" stroke="${st}" stroke-width="2.500"/><path d="M18 60V34h26V14h24" fill="none" stroke="#026BE3" stroke-width="5" stroke-linejoin="round"/></svg>`;
    $('[data-popup="layers"]').innerHTML = `${head('Map layers')}<div class="grid grid-cols-3 gap-2.5" role="radiogroup" aria-label="Map">${Object.entries(T).map(([k, t]) => `<button type="button" class="base" role="radio" aria-checked="${m.base === k}" data-do="base:${k}"><span>${pic(t)}</span>${t[0]}</button>`).join('')}</div>
      <div class="mt-4 divide-y divide-ice/[0.06] light:divide-ice/10">${Object.entries(m.layers).map(([k, [t, d]]) => `<div class="flex items-center gap-3 py-2.5"><span class="min-w-0 flex-1"><span class="block text-sm font-medium" id="ly-${k}">${t}</span><span class="block text-[13px] text-ice/60">${d}</span></span><button type="button" role="switch" class="switch tap" aria-checked="${m.shown[k]}" aria-labelledby="ly-${k}" data-do="layer:${k}"></button></div>`).join('')}</div>`;
  }
  function drawReport() { $('[data-popup="report"]').innerHTML = `${head('What’s on the road?')}<div class="grid grid-cols-3 gap-2">${Object.entries(REPORT).map(([k, [t, ic, tone]]) => `<button type="button" class="act h-auto min-h-[5.25rem] px-1 text-center leading-tight text-balance" data-do="report:${k}"><span class="text-${tone}">${icon(ic, 'size-6')}</span>${t}</button>`).join('')}</div><p class="note mt-3">${live ? 'Goes on your map, where you are now.' : 'Goes on the map where you are now, for other drivers to see.'}</p>`; }
  function drawAccount() {
    const mode = (k, l, ic) => `<button type="button" data-set-mode="${k}" aria-pressed="${colorMode.get() === k}" aria-label="${l}">${icon(ic, 'size-4')}</button>`;
    $('[data-popup="account"]').innerHTML = `<div class="flex items-center gap-3 px-2.5 pt-2 pb-3"><span class="grid size-10 place-items-center rounded-full bg-sea text-sm font-semibold text-white">${esc(S.initials)}</span><span class="min-w-0"><span class="block truncate text-sm font-semibold">${esc(S.fullName)}</span><span class="block text-[13px] text-ice/60">${S.demo ? 'Demo account' : 'Signed in'}</span></span></div>
      <div class="border-y border-ice/[0.07] py-1 light:border-ice/10"><button type="button" class="menu-item" data-do="google">${icon('map', 'size-4')}<span class="flex-1">Google Maps</span><span class="text-[13px] font-normal text-ice/60">${live ? 'On' : 'Off'}</span></button>
        <div class="flex items-center gap-2.5 px-2.5 py-2 text-sm font-medium text-ice/80 light:text-ice/85">${icon('contrast', 'size-4')}<span class="flex-1">Mode</span><span class="mode-switch" role="group" aria-label="Mode">${mode('light', 'Light mode', 'sun')}${mode('dark', 'Dark mode', 'moon')}</span></div></div>
      <button type="button" class="menu-item mt-1" data-do="sign-out">${icon('log-out', 'size-4')}Sign out</button>`;
  }

  /* ── Everything you can press ───────────────────────────────────────────── */
  let toastTimer;
  function toast(text, { undo, ms = 3200 } = {}) { const box = $('[data-toast]'); clearTimeout(toastTimer); box.innerHTML = `<div class="map-toast"><span>${esc(text)}</span>${undo ? '<button type="button" class="link" data-undo>Undo</button>' : '<span class="w-1"></span>'}</div>`; if (undo) $('[data-undo]', box).onclick = () => { undo(); box.innerHTML = ''; }; toastTimer = setTimeout(() => { box.innerHTML = ''; }, undo ? 6000 : ms); }
  async function copy(text, said) { let ok = true; try { await navigator.clipboard.writeText(text); } catch { ok = false; } toast(ok ? said : `Copy this: ${text}`, { ms: ok ? 3200 : 8000 }); }
  function showAgain() {                                    // the map moved while a list is open: offer to search there
    if ($('[data-again]')) return; const c = m.centre(); if (C.dist(c, S.area || S.me) < 600) return;
    const b = document.createElement('button'); b.type = 'button'; b.dataset.again = ''; b.className = 'btn btn-primary absolute z-20 rounded-full shadow-xl shadow-shade/40'; b.innerHTML = `${icon('search', 'size-4')}Search this area`;
    const p = pad(); Object.assign(b.style, { top: `${p.top + (phone() ? 8 : 6)}px`, left: `${mapBox.offsetLeft + (p.left + mapBox.clientWidth - p.right) / 2}px`, transform: 'translateX(-50%)' });
    b.onclick = () => { b.remove(); S.area = m.centre(); look(false); render({ top: true }); if (S.pool) placeResults(false); }; app.appendChild(b);
  }
  const store = () => keep.set(mine('saved'), S.saved);
  const DO = {
    back: goBack, clear: clearTrip,
    place: (id) => openPlace(byRef(id)), pick: (id) => pick(byRef(id)), cat: (c) => openCat(c), 'cat-there': (c) => { const t = S.done?.to; clearTrip(); openCat(c, { area: t }); },
    'cat-by': (c) => openCat(c, { area: S.place }), retry: () => { S.err = ''; if (S.view === 'route') openRoute({ push: false }); else if (S.view === 'results') { look(true); render(); } else if (S.view === 'search') { suggest(); render(); } },
    locate: () => locate(), set: (k) => { S.from = S.me; S.to = null; setFields(); S.setting = k; prompt(); $('[data-field="to"]').focus(); },
    go: (id) => { S.from = S.me; S.to = byRef(id); S.stops = []; openRoute(); },
    'clear-recent': () => { const old = S.recent; S.recent = []; keep.set(mine('recent'), []); render(); toast('Recent places cleared', { undo: () => { S.recent = old; keep.set(mine('recent'), old); render(); } }); },
    'report-at': (id) => { const r = S.reports.find((q) => q.id === id); m.fly(r, 15.8); toast(`${r.title} on ${r.road}`); },
    filter: (k) => { if (k === 'none') S.filter = { open: false, top: false, space: false, sort: S.filter.sort }; else S.filter[k] = !S.filter[k]; render({ top: true }); placeResults(false); }, sort: () => { S.filter.sort = S.filter.sort === 'near' ? 'top' : 'near'; render({ top: true }); placeResults(false); },
    directions: () => { S.to = S.place; if (!S.from || S.from.id === S.to.id) S.from = S.me; S.stops = []; openRoute(); },
    'start-here': () => { S.from = S.place; if (S.to?.id === S.place.id) S.to = null; setFields(); m.start(S.from); if (S.to) openRoute(); else { $('[data-field="to"]').focus(); } },
    save: () => { if (!savedAs(S.place)) { S.saved = [{ ...slim(S.place), list: 'fav' }, ...S.saved]; store(); toast('Saved to Favourites'); } S.saving = !S.saving; render(); },
    'save-to': (l) => { if (OWN[l]) { keepOwn(l, S.place); S.saving = false; render(); return toast(`${OWN[l]} is set to ${S.place.name}`); } S.saved = S.saved.filter((p) => p.id !== S.place.id); if (l !== 'none') S.saved.unshift({ ...slim(S.place), list: l }); store(); S.saving = false; render(); toast(l === 'none' ? 'Removed from saved' : `Saved to ${LISTS[l]}`); },
    unsave: (id) => { const old = S.saved; S.saved = old.filter((p) => p.id !== id); store(); render(); m.results(S.saved.map(full), { pick: openPlace }); toast('Removed from saved', { undo: () => { S.saved = old; store(); if (S.view === 'saved') { render(); m.results(S.saved.map(full), { pick: openPlace }); } } }); }, list: (k) => { S.savedList = k; render(); },
    share: () => { const p = S.place, [lng, lat] = C.ll(p); copy(`${p.name}, ${p.address || p.area} (${lat.toFixed(5)}, ${lng.toFixed(5)})`, 'Place copied, ready to paste'); }, copy: (t) => copy(t, 'Copied'),
    'share-route': () => { const r = S.routes[S.sel]; copy(`${S.from.name} to ${S.to.name}: ${min(r.time)}, ${km(r.total)}${r.via.length ? ` via ${r.via.join(' and ')}` : ''}. Arriving about ${inSecs(r.time)}.`, 'Route copied, ready to paste'); },
    mode: (k) => { S.mode = k; S.plan = false; load({ keep: true }); render(); if (!S.wait) drawRoutes(true); else m.clearRoutes(); }, choose: (i) => choose(+i), steps: () => { S.steps = !S.steps; render(); },
    leave: () => { S.plan = !S.plan; if (S.plan) leaveTimes(); render(); }, 'leave-at': (i) => { S.leave = +i; render(); },
    stop: (cat) => {                                         // a stop part of the way along, close to the route
      const r = S.routes[S.sel], mid = C.pointAt(r.pts, r.cum, r.total * 0.4), before = r.time, n = ++S.ask;
      when(D.around(cat, { x: mid[0], y: mid[1] }), (l) => {
        if (n !== S.ask) return; const b = l.slice(0, live ? 20 : 4).map((p) => ({ p, d: r.pts.reduce((a, q) => Math.min(a, Math.hypot(q[0] - p.x, q[1] - p.y)), Infinity) })).sort((x, y) => x.d - y.d)[0]?.p; if (!b) return toast('No petrol station found along this route');
        S.stops = [b]; setFields(); S.plan = false; load({ done: () => { if (S.routes[0]) toast(`Stop added at ${b.name}, +${min(Math.max(60, S.routes[0].time - before))}`); } }); show('route', { push: false }); if (!S.wait) { drawRoutes(true); otherModes(); }
      }, (e) => toast(G.why(e, 'Places API (New)')));
    }, unstop: (i) => { S.stops.splice(+i, 1); openRoute({ push: false }); },
    start: () => startDrive(), again: (i) => { const t = S.trips[+i]; S.from = t.from; S.to = t.to; S.stops = []; S.mode = 'drive'; openRoute(); }, rate: () => { S.rated = true; render(); },
    base: (b) => { mapBase.set(b); m.setBase(b); drawLayers(); $(`[data-do="base:${b}"]`).focus(); }, layer: (k) => { m.toggle(k, !m.shown[k]); $(`[data-do="layer:${k}"]`).setAttribute('aria-checked', String(m.shown[k])); }, 'close-popup': () => closePopups(),
    report: (t) => { const p = drive ? { x: drive.p[0], y: drive.p[1] } : S.me, [title, ic, tone] = REPORT[t], r = { ...(live ? { type: t, title, icon: ic, tone, ago: 0, slow: 0, road: (drive ? seg(drive.d).name : S.me.road) || S.me.name } : report(t, p.x, p.y, 0, 0)), x: p.x, y: p.y, id: `r${Date.now()}` }; S.reports.unshift(r); drawReports(); closePopups(); if (S.view === 'explore') render(); toast(`${r.title} reported on ${r.road}. Thank you.`); },
    pref: (k) => { if (k === 'voice') { S.voice = !S.voice; keep.set('voice', S.voice); } else { S.tolls = !S.tolls; keep.set('tolls', S.tolls); if (S.view === 'route') openRoute({ push: false }); } syncOptions(); },
    google: () => { closePopups(); connect(); }, 'google-off': () => { G.setKey(''); off.set('user'); location.reload(); }, 'close-dialog': () => $('[data-connect]').close(),
    'sign-out': () => { session.clear(); location.href = colorMode.carry('login.html'); },
    end: () => endDrive(), 'alert-yes': () => drive?.accept?.(), 'alert-no': () => drive?.dismiss?.(), recentre: () => followAgain(),
  };
  document.addEventListener('click', (e) => {
    const d = e.target.closest('[data-do]'), g = e.target.closest('[data-go]'), o = e.target.closest('[data-open]'), t = e.target.closest('[data-tool]');
    $('[data-again]') && !e.target.closest('[data-again], [data-map]') && $('[data-again]').remove();
    if (d) { const i = d.dataset.do.indexOf(':'), k = i < 0 ? d.dataset.do : d.dataset.do.slice(0, i); return DO[k]?.(i < 0 ? undefined : d.dataset.do.slice(i + 1)); }
    if (g) { e.preventDefault(); if (g.dataset.go === 'explore') return clearTrip(); S.from = S.me; S.to = null; setFields(); if (g.dataset.go === 'saved') return openSaved(); return show('trips'); }
    if (o) return openPopup(o.dataset.open, o.dataset.open === 'layers' ? drawLayers : drawReport);
    if (e.target.closest('[data-account]')) return openPopup('account', drawAccount);
    if (t) { const k = t.dataset.tool; closePopups(); if (k === 'locate') locate(); if (k === 'tilt') m.tilt(m.state().pitch < 20); if (k === 'north') m.north(); if (k === 'in') m.zoomBy(1); if (k === 'out') m.zoomBy(-1); return; }
    if (!e.target.closest('[data-popup]')) closePopups();
  });
  body.addEventListener('mouseover', (e) => { const r = e.target.closest('[data-id]'); $$('.cat-pin.is-lit').length && S.list.forEach((p) => m.light(p.id, false)); if (r) m.light(r.dataset.id, true); }); body.addEventListener('mouseleave', () => S.list.forEach((p) => m.light(p.id, false)));
  document.addEventListener('keydown', (e) => {
    const typing = /INPUT|TEXTAREA/.test(document.activeElement?.tagName);
    if (e.key === 'Escape') { if (popups.some((p) => !p.hidden)) return closePopups(); if (S.view === 'drive' || panelHidden()) return; if (!ROOT.includes(S.view)) goBack(); }
    if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === '/' && S.view !== 'drive') { e.preventDefault(); if (panelHidden()) setPanel(true, { slide: false }); $('[data-field="to"]').focus(); }
  });
  function drawReports() { m.reports(S.reports, (r) => { toast(`${r.title} on ${r.road}${r.slow ? `, about ${r.slow} min slower` : ''}`); }); }

  /* The sheet on a phone: drag the grip, or press it, to make it taller or smaller */
  // The sheet never covers the route card, also on a short phone. room: what is left between the card and the tabs
  const room = (gap) => Math.max(170, Math.round(innerHeight - panel.getBoundingClientRect().bottom - $('.dock').offsetHeight - gap));
  const SNAP = { peek: () => 120, half: () => Math.min(Math.round(innerHeight * 0.46), room(76)), tall: () => Math.min(Math.round(innerHeight * 0.56), room(8)), full: () => innerHeight - panel.offsetHeight - 24 - $('.dock').offsetHeight };
  function size(k) { S.snap = k; sheet.style.setProperty('--sheet', `${SNAP[k]()}px`); app.style.setProperty('--cut', phone() && S.view !== 'drive' ? `${Math.round(Math.min(SNAP[k](), innerHeight * 0.56) + $('.dock').offsetHeight)}px` : '0px'); }
  { const grip = $('[data-grip]'); let y0 = 0, h0 = 0, far = false;
    grip.addEventListener('pointerdown', (e) => { y0 = e.clientY; h0 = sheet.offsetHeight; far = false; grip.setPointerCapture(e.pointerId); sheet.classList.add('is-dragging'); });
    grip.addEventListener('pointermove', (e) => { if (!grip.hasPointerCapture(e.pointerId)) return; if (Math.abs(e.clientY - y0) > 5) far = true; sheet.style.setProperty('--sheet', `${clamp(h0 + y0 - e.clientY, 100, SNAP.full())}px`); });
    const up = (e) => { if (!sheet.classList.contains('is-dragging')) return; sheet.classList.remove('is-dragging'); if (far) { const h = sheet.offsetHeight + (y0 - e.clientY > 0 ? 40 : -40); size(['peek', 'half', 'full'].reduce((a, b) => (Math.abs(SNAP[b]() - h) < Math.abs(SNAP[a]() - h) ? b : a))); } else size(S.snap === 'peek' ? 'half' : S.snap === 'full' ? 'peek' : 'full'); };
    grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up); grip.addEventListener('keydown', (e) => { if (e.key === 'ArrowUp') size(S.snap === 'peek' ? 'half' : 'full'); if (e.key === 'ArrowDown') size(S.snap === 'full' ? 'half' : 'peek'); });
    addEventListener('resize', () => { size(S.snap || 'half'); }); }

  /* ── The drive ──────────────────────────────────────────────────────────── */
  // A demo drive along the chosen route: the speed follows the road, the traffic and the next turn.
  let drive = null;
  const say = (text) => { if (!S.voice || !('speechSynthesis' in window)) return; try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'en-GB'; u.rate = 1.02; speechSynthesis.speak(u); } catch {} };
  // The two switches under "Where to?", and the speaker in the drive display, which is the same setting
  const syncOptions = () => { $('[data-do="pref:voice"]').setAttribute('aria-checked', String(S.voice)); $('[data-do="pref:tolls"]').setAttribute('aria-checked', String(!S.tolls)); syncMute(); };
  const syncMute = () => { const b = $('[data-drive-tool="mute"]'); b.setAttribute('aria-pressed', String(S.voice)); b.innerHTML = icon(S.voice ? 'volume-2' : 'volume-x'); };
  function startDrive(from = 0) {
    const r = S.routes[S.sel]; if (!r) return;
    drive = { r, d: from, v: 0, x: 1, step: 0, said: {}, follow: true, cam: null, t0: Date.now(), secs: 0, prev: performance.now(), alerts: plannedAlerts(r), bearing: null };
    S.rated = false; show('drive', { push: false, focus: false }); syncMute(); $('[data-drive-tool="speed"]').textContent = '×1'; $('[data-drive-tool="overview"]').setAttribute('aria-pressed', 'false');
    m.showRoutes([r], 0); m.lights(false); S.ask++; m.pin(S.to); drawTurn(true); drawBar(true); drawAlert(null);
    say(`${r.steps[0].text}. ${min(r.time)} to ${S.to.name}.`);
    drive.p = C.pointAt(r.pts, r.cum, from); drive.bearing = headingAt(r, from);
    camera(1, true); m.arrow({ x: drive.p[0], y: drive.p[1] }, drive.bearing); cancelAnimationFrame(S.raf); S.raf = requestAnimationFrame(tick);
  }
  const headingAt = (r, d) => { const a = C.pointAt(r.pts, r.cum, Math.max(0, d - 5)), b = C.pointAt(r.pts, r.cum, Math.min(r.total, d + 11)); return (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI; };
  const seg = (d) => { const s = drive.r.seg; let i = drive.si || 0; while (i < s.length - 1 && s[i].end <= d) i++; while (i > 0 && s[i].at > d) i--; drive.si = i; return s[i]; };
  const nextStep = () => { const { r, d } = drive; let i = drive.step; while (i < r.steps.length - 1 && r.steps[i].at <= d + 1) i++; return i; };
  function plannedAlerts(r) {
    const out = [], jam = r.seg.find((s) => s.jam === 2 && s.at > 500 && (!live || s.end - s.at > 150));
    if (live) return jam ? [{ at: Math.max(60, jam.at - 600), kind: 'jam', road: jam.name }] : [];   // on real roads, only what Google tells us
    // a school the route really passes: the first place on it that comes close
    const schools = C.places.filter((p) => p.cat === 'school' && /^(School|Kindergarten)$/.test(p.one)), i = r.pts.findIndex((q, k) => r.cum[k] > 260 && schools.some((p) => Math.hypot(p.x - q[0], p.y - q[1]) < 130));
    if (i > 0) out.push({ at: Math.max(120, r.cum[i] - 160), kind: 'school' });
    if (jam) out.push({ at: Math.max(320, jam.at - 420), kind: 'jam', road: jam.name });
    return out.sort((a, b) => a.at - b.at);
  }
  function tick(now) {
    const D = drive; if (!D || S.view !== 'drive') return;
    const dt = Math.min(0.12, (now - D.prev) / 1000); D.prev = now;
    const { r } = D, s = seg(D.d), i = nextStep(), st = r.steps[i], left = st.at - D.d, walk = C.MODES[r.mode].speed;
    // the speed the road allows, less in traffic, and slower into a turn and the end
    let want = walk ? walk : !s.limit ? s.flow : s.limit * [0.97, 0.62, 0.3][s.jam] * (r.mode === 'moto' && s.jam ? 1.35 : 1);
    if (!walk && st.icon !== 'straight') want = Math.min(want, Math.max(st.icon === 'arrive' ? 7 : /turn|sharp|roundabout/.test(st.icon) ? 24 : 42, Math.sqrt(Math.max(0, left)) * 7.2));
    const last = r.steps[i - 1]; if (!walk && last && last.icon !== 'straight' && D.d - last.at < 22 && i > 1) want = Math.min(want, 27);
    D.v += clamp(want - D.v, -26 * dt * D.x, 13 * dt * D.x); D.d = Math.min(r.total, D.d + (D.v / 3.6) * dt * D.x); D.secs += dt * D.x;
    D.p = C.pointAt(r.pts, r.cum, D.d);
    const h = headingAt(r, D.d), turn = ((h - D.bearing + 540) % 360) - 180; D.bearing += turn * (1 - Math.exp(-dt * 5.5 * Math.sqrt(D.x)));
    m.arrow({ x: D.p[0], y: D.p[1] }, D.bearing); m.driven(r, D.d);
    if (D.follow) camera(dt);
    if (i !== D.step) { D.step = i; D.said = {}; drawTurn(true); } else drawTurn(false);
    guide(st, left); drawBar(false); alerts();
    if (D.d >= r.total - 0.5) return arrive();
    S.raf = requestAnimationFrame(tick);
  }
  function camera(dt, jump) {
    const D = drive, st = D.r.steps[nextStep()], left = st.at - D.d, H = app.clientHeight, tall = phone() ? 0.24 : 0.36;
    const z = (D.v > 70 ? 16 : D.v > 45 ? 16.5 : 16.95) + (left < 140 && st.icon !== 'straight' ? 0.45 : 0) - (phone() ? 0.35 : 0), c = (D.cam ||= { z, b: D.bearing });
    const k = jump ? 1 : 1 - Math.exp(-dt * 1.4), kb = jump ? 1 : 1 - Math.exp(-dt * 2.6 * Math.sqrt(D.x)); c.z += (z - c.z) * k; c.b += ((((D.bearing - c.b + 540) % 360) + 360) % 360 - 180) * kb;
    m.chase({ p: { x: D.p[0], y: D.p[1] }, bearing: c.b, pitch: 60, zoom: c.z, top: H * tall });
  }
  function freeCamera() { if (!drive?.follow) return; drive.follow = false; m.release(); drawBar(true); }
  function followAgain() { if (!drive) return; drive.follow = true; drive.cam = null; $('[data-drive-tool="overview"]').setAttribute('aria-pressed', 'false'); drawBar(true); }
  function guide(st, left) {                                // what the voice says, and when
    const D = drive, fast = (seg(D.d).limit || seg(D.d).flow) > 70, far = fast ? 800 : 300, close = fast ? 250 : 70; if (st.icon === 'arrive') { if (left < 120 && !D.said.end) { D.said.end = 1; say(`Your destination is ahead${st.side ? `, on the ${st.side}` : ''}.`); } return; }
    if (left < close && !D.said.now) { D.said.now = D.said.soon = 1; say(st.text); } else if (left < far && left > close + 60 && !D.said.soon) { D.said.soon = 1; say(`In ${near(left)} metres, ${st.text[0].toLowerCase()}${st.text.slice(1)}`); }
  }
  let turnKey = '';
  function drawTurn(all) {
    const D = drive, i = nextStep(), st = D.r.steps[i], then = D.r.steps[i + 1], left = Math.max(0, st.at - D.d), dist = left < 995 ? `${left < 25 ? 'Now' : `${Math.round(left / 10) * 10}`}` : (left / 1000).toFixed(1), unit = left < 25 ? '' : left < 995 ? 'm' : 'km', lanes = st.lanes > 1 && left < 420;
    const key = `${i}|${lanes}`; if (all || key !== turnKey) { turnKey = key;
      const lane = (n) => Array.from({ length: n }, (_, k) => { const on = st.side === 'left' ? k === 0 : st.side === 'right' ? k === n - 1 : true; return `<span class="lane ${on ? 'is-on' : ''}">${turnIcon(on ? st : { icon: 'straight' }, 'size-6')}</span>`; }).join('');
      $('[data-turn]').innerHTML = `<div class="flex items-center gap-4 p-4 pr-5">${turnIcon(st, 'size-16')}<div class="min-w-0"><p class="turn-dist"><span data-left></span><span class="ml-1.5 text-2xl" data-unit></span></p><p class="mt-1.5 text-[17px] leading-snug font-medium text-pretty">${st.icon === 'arrive' ? esc(S.to.name) : st.icon === 'straight' || st.icon === 'roundabout' ? esc(st.text) : esc(st.road || st.text)}</p></div></div>
        ${lanes ? `<div class="flex gap-1 px-4 pb-3" aria-hidden="true">${lane(st.lanes)}</div>` : ''}${then && then.at - st.at < 260 && st.icon !== 'arrive' ? `<p class="flex items-center gap-2.5 bg-black/20 px-4 py-2 text-sm font-medium text-white/85">Then ${turnIcon(then, 'size-5')}<span class="truncate">${esc(then.icon === 'arrive' ? 'arrive' : then.road || then.text)}</span></p>` : ''}`; }
    $('[data-left]').textContent = dist; $('[data-unit]').textContent = unit;
    const s = seg(D.d), n = $('[data-street]'); if (n.textContent !== s.name) { n.textContent = s.name; n.hidden = !s.name; }
  }
  let barAt = 0;
  function drawBar(all) {
    const D = drive, now = performance.now(), s = seg(D.d); if (!all && now - barAt < 240) return; barAt = now;
    const done = D.d / D.r.total; let left = 0; for (const q of D.r.seg) if (q.end > D.d) left += q.secs * (q.at >= D.d ? 1 : (q.end - D.d) / (q.end - q.at)); D.left = left;
    const over = s.limit && D.v > s.limit + 4;
    if (all || !$('[data-eta]')) $('[data-bar]').innerHTML = `<div class="flex items-center gap-4 p-3 pl-5"><div class="min-w-0 flex-1"><p class="text-[1.75rem] leading-none" data-eta></p><p class="mt-2 flex items-baseline gap-2.5 text-sm whitespace-nowrap tabular-nums"><span class="text-[15px] font-semibold" data-arrive></span><span class="text-ice/65" data-rest></span></p></div>${D.follow ? '' : `<button type="button" class="btn btn-primary btn-lg px-4" data-do="recentre">${icon('navigation', 'size-[18px]')}Re-centre</button>`}<button type="button" class="btn btn-secondary btn-lg px-5 text-alert" data-do="end">End</button></div><div class="px-5 pb-3"><div class="relative h-1.5"><div class="absolute inset-0 opacity-90">${flow(D.r)}</div><i class="absolute inset-y-0 left-0 rounded-full bg-hull ring-1 ring-ice/15" data-done></i><b class="absolute top-1/2 size-3.5 -translate-1/2 rounded-full border-[3px] border-white bg-sea shadow" data-dot></b></div></div>`;
    $('[data-eta]').innerHTML = amount(min(left)); $('[data-arrive]').textContent = `Arrive ${inSecs(left)}`; $('[data-rest]').textContent = km(D.r.total - D.d); $('[data-done]').style.width = $('[data-dot]').style.left = `${(done * 100).toFixed(2)}%`;
    $('[data-speed]').innerHTML = `<div class="speed-now" data-over="${!!over}"><span class="text-[1.75rem] leading-none font-semibold tabular-nums [font-stretch:112%]">${Math.round(D.v)}</span><span class="mt-1 text-xs text-ice/60">km/h</span></div>${C.MODES[D.r.mode].speed || !s.limit ? '' : `<div class="speed-limit" aria-label="Speed limit ${s.limit}">${s.limit}</div>`}`;
  }
  /* Things worth knowing on the way, one at a time. A faster way is offered, never taken without asking. */
  function drawAlert(a) {
    const box = $('[data-alert]'); if (!a) { box.innerHTML = ''; return; }
    box.innerHTML = `<div class="float flex items-center gap-3 p-3" role="alert"><span class="grid size-10 shrink-0 place-items-center rounded-xl bg-${a.tone}/[0.13] text-${a.tone}">${icon(a.icon)}</span><div class="min-w-0 flex-1"><p class="text-[15px] leading-snug font-semibold">${esc(a.title)}</p><p class="mt-0.5 text-[13px] leading-snug text-ice/70">${esc(a.text)}</p></div>${a.yes ? `<div class="flex shrink-0 gap-1.5"><button type="button" class="btn btn-secondary btn-sm" data-do="alert-no">Stay</button><button type="button" class="btn btn-primary btn-sm" data-do="alert-yes">Switch</button></div>` : ''}</div>`;
  }
  function alerts() {
    const D = drive, a = D.alerts[0]; if (D.until && performance.now() > D.until) { D.until = 0; D.accept = D.dismiss = null; drawAlert(null); }
    if (!a || D.until || D.d < a.at) return; D.alerts.shift();
    const hold = (ms) => { D.until = performance.now() + ms; };
    if (a.kind === 'school') { drawAlert({ tone: 'warn', icon: 'footprints', title: 'School zone ahead', text: 'Slow down and watch for children' }); say('School zone ahead.'); return hold(6000); }
    // Heavy traffic ahead: look for a way round from here. In the demo the jam grows: from here its streets take 2.6 times
    // as long, as after an accident. On Google Maps the times are the real ones
    const here = { x: D.p[0], y: D.p[1] }, worse = live ? 1 : 2.6, cost = (q, from = 0) => q.seg.reduce((t, s) => t + (s.end > from ? s.secs * (s.jam === 2 ? worse : 1) : 0), 0), rest = cost(D.r, D.d), road = a.road || 'your route';
    const offer = (list) => {
      if (drive !== D) return; const alt = list.map((q) => ({ q, t: cost(q) })).filter((o) => o.q.mix[2] < D.r.mix[2] * 0.7).sort((x, y) => x.t - y.t)[0], saves = alt ? rest - alt.t : 0;
      if (!alt || saves <= 50) { drawAlert({ tone: 'warn', icon: 'car-front', title: 'Heavy traffic ahead', text: `On ${road}. Still the best way.` }); return hold(7000); }
      drawAlert({ tone: 'warn', icon: 'route', title: `Save ${min(saves)} on another way`, text: `Goes round the jam on ${road}`, yes: true }); say('Heavy traffic ahead. There is a faster way.'); hold(14000);
      D.dismiss = () => { D.until = 0; drawAlert(null); D.accept = D.dismiss = null; };
      D.accept = () => { S.routes = [alt.q]; S.sel = 0; drive = { ...D, r: alt.q, d: 0, step: 0, said: {}, si: 0, alerts: [], until: 0, accept: null, dismiss: null, bonus: (D.bonus || 0) + D.d }; drawAlert(null); m.showRoutes([alt.q], 0); m.onRoute(alt.q); drawTurn(true); drawBar(true); toast('Route changed'); say('Route changed.'); };
    };
    when(plan(here, S.to, { max: 3 }), offer, () => offer([]));
  }
  function leaveDrive() { cancelAnimationFrame(S.raf); try { speechSynthesis?.cancel(); } catch {} m.hideArrow(); m.lights(true); drawAlert(null); m.release(); }
  function endDrive() { drive = null; leaveDrive(); S.view = 'explore'; openRoute({ push: false, draw: false }); toast('Navigation ended'); }
  function arrive() {
    const D = drive; drive = null; say('You have arrived.'); leaveDrive(); S.done = { route: D.r, to: S.to, secs: Math.max(60, D.secs) };
    S.trips ||= sampleTrips(); S.trips.unshift({ from: S.from, to: S.to, t: new Date(D.t0), route: D.r, secs: D.secs });
    if (live) keep.set(mine('trips'), S.trips.slice(0, 12).map((t) => ({ from: slim(t.from), to: slim(t.to), t: t.t, secs: t.secs, route: { mode: t.route.mode, total: t.route.total, time: t.route.time, pts: t.route.pts.filter((_, i, l) => i % Math.ceil(l.length / 60) === 0 || i === l.length - 1) } }))); if (!live) S.me = { ...S.me, x: D.p[0], y: D.p[1] }; S.view = 'explore';
    show('arrived', { push: false }); m.showRoutes([D.r], 0); m.pin(S.to); m.fit(D.r.pts.map((p) => ({ x: p[0], y: p[1] })), { extra: 64 });
  }
  $$('[data-drive-tool]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.driveTool; if (!drive) return;
    if (k === 'mute') { S.voice = !S.voice; keep.set('voice', S.voice); syncOptions(); if (!S.voice) try { speechSynthesis.cancel(); } catch {} }
    if (k === 'speed') { drive.x = { 1: 2, 2: 4, 4: 8, 8: 1 }[drive.x]; b.textContent = `×${drive.x}`; }
    if (k === 'overview') { if (drive.follow) { freeCamera(); b.setAttribute('aria-pressed', 'true'); m.fit(drive.r.pts.filter((_, i) => i % 4 === 0).map((p) => ({ x: p[0], y: p[1] })), { extra: 60 }); } else followAgain(); }
  }));

  /* ── Start ──────────────────────────────────────────────────────────────── */
  const who = session.get(); S.demo = !who || who.demo; S.fullName = S.demo ? 'Demo driver' : who.user; S.user = S.demo ? '' : who.user.split(/[ .@_]/)[0].replace(/^./, (c) => c.toUpperCase()); S.initials = S.fullName.split(/[ ._]/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  $$('[data-initials]').forEach((e) => { e.textContent = S.initials; });
  // Each screen's address opens it with something in it, so any screen can be shown or shared on its own
  function open(view) {
    if (live && !['results', 'saved', 'trips', 'search', 'layers'].includes(view)) return clearTrip();
    const to = named('Masjid Putra');
    if (view === 'results') return openCat('petrol'); if (view === 'place') return openPlace(named('DPulze Shopping Centre')); if (view === 'saved') return openSaved(); if (view === 'trips') return show('trips');
    if (view === 'search') { clearTrip(); return $('[data-field="to"]').focus(); }
    if (view === 'layers') { clearTrip(); return openPopup('layers', drawLayers); }
    if (['route', 'drive', 'arrived'].includes(view)) { S.from = S.me; S.to = view === 'arrived' ? named('Taman Tasik Cyberjaya') : to; openRoute({ draw: view === 'route' }); if (view === 'drive') startDrive(); if (view === 'arrived') { startDrive(); drive.d = drive.r.total - 1; drive.secs = drive.r.time; } return; }
    clearTrip();
  }
  /* Connect Google Maps: a small window that takes the key and keeps it in this browser */
  function connect(problem = '') {
    const d = $('[data-connect]'), say = $('[data-problem]', d); d.dataset.state = G.sealed ? 'sealed' : live ? 'on' : 'off'; say.textContent = problem; say.hidden = !problem; $('[data-key]', d).setAttribute('aria-invalid', String(!!problem)); if (!d.open) d.showModal();
  }
  $('[data-connect] form').addEventListener('submit', (e) => {
    e.preventDefault(); const f = $('[data-key]'), v = f.value.trim(); if (!v || /\s/.test(v)) return connect(v ? 'A key has no spaces. Copy it again from Google.' : 'Paste your Google Maps key here first.');
    if (!G.setKey(v)) return connect('This browser doesn’t keep data for this page, so the key can’t be saved.'); off.set(''); location.reload();
  });
  $('[data-connect]').addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });

  const first = location.hash.slice(1) || 'explore';
  syncOptions(); setFields(); show(ROOT.includes(first) ? first : 'explore', { push: false, focus: false });
  // The published prototype reloads when a new version goes out: the trip you had planned comes back
  const hot = window.claude?.hot; hot?.snapshot?.(() => ({ from: S.from && slim(S.from), to: S.to && slim(S.to), mode: S.mode }));
  const begin = (d) => { if (d?.to) { S.mode = d.mode; S.from = d.from?.id === 'me' ? S.me : d.from; S.to = d.to; openRoute(); } else open(first); };
  m.ready.then(() => { if (here(S.me)) m.you(S.me); drawReports(); scale(); if (hot?.ready) hot.ready(begin); else begin(hot?.data); $('[data-loading]').style.opacity = 0; setTimeout(() => $('[data-loading]').remove(), 500); window.ARAH.ready = true;
    if (missed === 'key') { off.set('user'); connect('Google didn’t accept this key. Check that it is copied whole, and that this page’s address is allowed for it.'); } else if (missed === 'offline') toast('Google Maps didn’t load, so this is the example map. Check your connection and reload.', { ms: 7000 });
    if (live) navigator.permissions?.query({ name: 'geolocation' }).then((p) => p.state === 'granted' && locate({ quiet: true, then: () => S.view === 'explore' && m.fly(S.me, 14.6) })).catch(() => {}); });
  addEventListener('hashchange', () => { const v = location.hash.slice(1); if (v && v !== S.view && (V[v] || v === 'layers')) open(v); });
  window.ARAH.home = { S, m, open, live, get drive() { return drive; } };
})();
