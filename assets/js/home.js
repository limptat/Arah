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
   ────────────────────────────────────────────────────────────────────────── */
(() => {
  const { city: C, icon, turnIcon, colorMode, session } = ARAH;
  const $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)];
  const app = $('.app'), body = $('[data-body]'), foot = $('[data-foot]'), sheet = $('[data-sheet]'), panel = $('.route-panel');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches, phone = () => innerWidth < 768;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* ── Words for numbers ──────────────────────────────────────────────────── */
  const km = (m) => (m < 995 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(m < 9950 ? 1 : 0)} km`);
  const near = (m) => (m < 100 ? Math.round(m / 10) * 10 : m < 995 ? Math.round(m / 50) * 50 : null);
  const min = (s) => { const m = Math.max(1, Math.round(s / 60)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ''}`.trim(); };
  const clock = (d) => d.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/^0:/, '12:');
  const inSecs = (s) => clock(new Date(Date.now() + s * 1000));
  const rm = (v) => `RM ${v.toFixed(2)}`;
  const catStyle = (p) => { const [a, b] = ARAH.CAT_COLOR[p.cat] || ARAH.CAT_COLOR.pin; return `--cat:${a};--cat-day:${b}`; };
  const catIcon = (p) => (p.fixed === 'home' ? 'house' : p.fixed === 'work' ? 'briefcase' : C.CATS[p.cat]?.icon || ({ road: 'route', area: 'map', pin: 'map-pin' })[p.cat] || 'map-pin');

  /* ── State ──────────────────────────────────────────────────────────────── */
  const keep = { get(k, d) { try { return JSON.parse(localStorage.getItem(`arah.${k}`)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(`arah.${k}`, JSON.stringify(v)); } catch {} } };
  const slim = (p) => ({ id: p.id, name: p.name, cat: p.cat, kind: p.kind, one: p.one, x: p.x, y: p.y, area: p.area, address: p.address });
  const full = (p) => ({ ...p, ...(C.byId.get(p.id) || {}) });
  const named = (n) => C.places.find((p) => p.name === n);
  const street = (x, y) => { const n = C.nearest({ x, y }, (e) => e.c > 1 && e.c < 5 && !e.round && !e.bridge); return { x: n.x, y: n.y, road: n.e.name }; };
  const at = street(640, -760);
  const ME = { id: 'me', kind: 'me', cat: 'pin', name: 'My location', x: at.x, y: at.y, road: at.road, address: `${at.road}, ${C.districtAt(at).name}` };
  const HOME = { ...C.identify(street(1180, -2560)), id: 'home', fixed: 'home', name: 'Home', one: 'Saved place' };
  const WORK = { ...C.identify(street(-420, 640)), id: 'work', fixed: 'work', name: 'Work', one: 'Saved place' };
  const S = {
    view: 'explore', back: [], field: null, me: { ...ME }, from: ME, to: null, stops: [], place: null, cat: 'petrol', list: [], filter: { open: false, top: false, space: false, sort: 'near' }, area: null,
    mode: 'drive', tolls: keep.get('tolls', true), routes: [], sel: 0, times: {}, leave: 0, steps: false, plan: false, voice: keep.get('voice', true), base: null, savedList: 'all',
    saved: keep.get('saved', null) || [['Warung Kak Limah', 'fav'], ['Kopitiam Lama', 'fav'], ['Kenari Mall', 'fav'], ['Pantai Senja', 'go'], ['Muzium Pelabuhan', 'go'], ['Taman Botani Rimbun', 'go']].map(([n, l]) => ({ ...slim(named(n)), list: l })),
    recent: keep.get('recent', null) || ['Kopitiam Lama', 'Stadium Seri Arah', 'Klinik Bestari'].map((n) => slim(named(n))), trips: null, reports: [],
  };
  const LISTS = { fav: 'Favourites', go: 'Want to go' };
  const savedAs = (p) => S.saved.find((q) => q.id === p.id);
  const remember = (p) => { if (!p || p.kind === 'me' || p.fixed) return; S.recent = [slim(p), ...S.recent.filter((q) => q.id !== p.id)].slice(0, 6); keep.set('recent', S.recent); };
  const rushNow = () => { const d = new Date(), h = d.getHours() + d.getMinutes() / 60; return 0.35 + 0.65 * Math.exp(-(((h - 8.2) / 1.6) ** 2)) + 0.4 * Math.exp(-(((h - 13) / 2.4) ** 2)) + 0.75 * Math.exp(-(((h - 17.8) / 1.9) ** 2)); };
  const plan = (a, b, o = {}) => C.plan(a, b, { mode: S.mode, tolls: S.tolls, rush: rushNow(), ...o });
  const quickTime = new Map();
  const toFixed = (p) => { const k = `${p.id}|${Math.round(S.me.x)}|${Math.round(S.me.y)}`; if (!quickTime.has(k)) quickTime.set(k, plan(S.me, p, { mode: 'drive', max: 1 })[0]); return quickTime.get(k); };

  /* What drivers have reported (sample data), on the busiest roads */
  const REPORT = { jam: ['Heavy traffic', 'car-front', 'alert'], crash: ['Accident', 'triangle-alert', 'alert'], works: ['Roadworks', 'construction', 'warn'], hazard: ['Hazard on the road', 'traffic-cone', 'warn'], flood: ['Flooded road', 'waves', 'info'], closed: ['Road closed', 'map-pin-off', 'alert'] };
  const report = (type, x, y, ago, slow) => { const r = C.nearest({ x, y }, (e) => e.c <= 2 && e.c > 0 && !e.round), [title, ic, tone] = REPORT[type]; return { id: `${type}${x}`, type, title, icon: ic, tone, x: r.x, y: r.y, road: r.e.name, ago, slow }; };
  S.reports = [report('crash', 1150, -140, 6, 5), report('works', -1900, 260, 55, 3), report('flood', -900, -1160, 18, 4), report('jam', 60, 1500, 9, 6), report('works', 2500, -1900, 120, 2)];

  /* ── The map ────────────────────────────────────────────────────────────── */
  const pad = () => {
    const r = app.getBoundingClientRect();
    if (S.view === 'drive') return { top: phone() ? 170 : 40, right: 40, bottom: phone() ? 210 : 130, left: phone() ? 20 : 40 };
    if (phone()) return { top: panel.getBoundingClientRect().bottom - r.top + 6, right: 12, bottom: SNAP[S.snap || 'half']() + $('.dock').offsetHeight + 6, left: 12 };   // where the sheet will be, not where it is on its way
    return { top: 12, right: 64, bottom: 24, left: $('[data-deck]').getBoundingClientRect().width };
  };
  const wanted = () => S.base || (colorMode.get() === 'light' ? 'day' : 'night');
  const m = ARAH.createMap($('[data-map]'), { base: wanted(), pad, on: {
    place: (p) => S.view !== 'drive' && openPlace(p), point: (q) => { if (S.view === 'drive') return; closePopups(); if (S.view === 'search') return leaveSearch(); openPlace(C.identify(q)); },
    alt: (i) => choose(i), drag: () => { if (S.view === 'drive') freeCamera(); }, moved: () => { if (S.view === 'results') showAgain(); }, move: scale,
  } });
  colorMode.subscribe(() => { if (S.base !== 'satellite') S.base = null; m.setBase(wanted()); if (!$('[data-popup="layers"]').hidden) drawLayers(); });
  function scale() {
    const map = m.map, y = map.getContainer().clientHeight - 40, d = C.dist(C.xy(map.unproject([200, y])), C.xy(map.unproject([300, y]))) / 100, want = d * 72, p = 10 ** Math.floor(Math.log10(want)), n = [5, 2, 1].find((k) => k * p <= want) * p;
    $('[data-scale-text]').textContent = n >= 1000 ? `${n / 1000} km` : `${n} m`; $('[data-scale]').style.width = `${n / d}px`;
    $('[data-needle]').style.transform = `rotate(${-map.getBearing()}deg)`; $('[data-tool="tilt"]').setAttribute('aria-pressed', String(map.getPitch() > 20));
  }

  /* ── Pieces used on more than one screen ────────────────────────────────── */
  const row = (p, { act = 'place', side, sub, i, opt } = {}) => `
    <button type="button" class="place-row" data-do="${act}:${esc(p.id)}" data-id="${esc(p.id)}" ${opt ? `role="option" id="opt-${i}" aria-selected="false" tabindex="-1"` : ''}>
      <span class="cat-icon" style="${catStyle(p)}">${icon(catIcon(p), 'size-5')}</span>
      <span class="min-w-0 flex-1"><span class="block truncate text-[15px] font-medium text-ice">${esc(p.name)}</span><span class="mt-0.5 block truncate text-[13px] text-ice/60">${sub ?? esc(p.kind === 'place' ? `${p.one}, ${p.area}` : p.address || p.area)}</span></span>
      <span class="shrink-0 text-right text-[13px] text-ice/60 tabular-nums">${side ?? km(C.dist(p, S.me) * 1.25)}</span>
    </button>`;
  const stars = (p) => (p.rating ? `<span class="inline-flex items-center gap-1 font-medium text-ice/85 tabular-nums"><svg class="size-3.5 text-warn-mark" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.500l2.900 6.200 6.800.8-5 4.700 1.300 6.700L12 17.600l-6 3.300 1.300-6.700-5-4.700 6.800-.8Z"/></svg>${p.rating.toFixed(1)}<span class="sr-only"> out of 5</span></span>` : '');
  const flow = (r) => { const out = []; for (const s of r.seg) { const L = s.end - s.at, l = out[out.length - 1]; if (l && l.j === s.jam) l.L += L; else out.push({ j: s.jam, L }); } return `<span class="flow" aria-hidden="true">${out.map((o) => `<i data-j="${o.j}" style="width:${((o.L / r.total) * 100).toFixed(2)}%"></i>`).join('')}</span>`; };
  const trafficWord = (r) => (C.MODES[r.mode].speed ? '' : r.delay > 240 ? ['alert', 'Heavy traffic'] : r.delay > 75 || r.mix[2] > 60 ? ['warn', 'Some traffic'] : ['ok', 'Clear roads']);
  const back = (label = 'Back') => `<button type="button" class="btn btn-secondary btn-icon btn-sm" data-do="back" aria-label="${label}">${icon('arrow-left', 'size-4')}</button>`;
  const byRef = (id) => (id === 'me' ? S.me : id === 'home' ? HOME : id === 'work' ? WORK : S.found?.get(id) || C.byId.get(id) || S.saved.find((p) => p.id === id) || S.recent.find((p) => p.id === id) || (S.place?.id === id ? S.place : null));

  /* ── Views: each returns [body, foot] ───────────────────────────────────── */
  const V = {};

  V.explore = () => {
    const h = new Date().getHours(), hi = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening', k = rushNow();
    const [tone, say] = k > 0.95 ? ['alert', 'Heavy traffic. Leave a little earlier.'] : k > 0.6 ? ['warn', 'Busy around the centre, clear elsewhere.'] : ['ok', 'Mostly clear, a little slow in the centre.'];
    const quick = (p) => { const r = toFixed(p), t = trafficWord(r); return `<button type="button" class="quick" data-do="go:${p.id}"><span class="cat-icon size-9" style="${catStyle({ cat: 'pin' })}">${icon(catIcon(p), 'size-[18px]')}</span><span class="min-w-0"><span class="block text-sm font-semibold text-ice">${p.name}</span><span class="mt-0.5 flex items-center gap-1.5 text-[13px] text-ice/65 tabular-nums"><i class="size-1.5 rounded-full bg-${t[0]}-mark"></i>${min(r.time)}<span class="sr-only">, ${t[1]}</span></span></span></button>`; };
    const short = { petrol: 'Petrol', food: 'Food', parking: 'Parking', ev: 'EV', hotel: 'Hotels', health: 'Health', bank: 'Bank', surau: 'Surau', shop: 'Shops', fun: 'Sights' };
    return [`<div class="space-y-6 p-4 pt-5">
      <header><h2 class="sheet-title" tabindex="-1" data-heading>${hi}${S.user ? `, ${esc(S.user)}` : ''}</h2><p class="mt-1.5 flex items-center gap-2 text-sm text-ice/70"><i class="size-2 shrink-0 rounded-full bg-${tone}-mark"></i>${say}</p></header>
      <div class="grid grid-cols-2 gap-2">${quick(HOME)}${quick(WORK)}</div>
      <section><h3 class="section-title mb-1.5">Explore nearby</h3><div class="-mx-1 grid grid-cols-5">${Object.entries(short).map(([c, l]) => `<button type="button" class="cat-tile" data-do="cat:${c}" aria-label="${C.CATS[c].label}"><span class="cat-icon size-11" style="${catStyle({ cat: c })}">${icon(C.CATS[c].icon, 'size-[22px]')}</span>${l}</button>`).join('')}</div></section>
      <section><div class="mb-1 flex items-baseline justify-between"><h3 class="section-title">Recent places</h3>${S.recent.length ? '<button type="button" class="link tap text-[13px]" data-do="clear-recent">Clear</button>' : ''}</div>
        ${S.recent.length ? `<div class="-mx-2.5">${S.recent.slice(0, 4).map((p) => row(full(p))).join('')}</div>` : '<p class="text-sm text-ice/60">Places you search for or visit show up here.</p>'}</section>
      <section><h3 class="section-title mb-1">On the roads now</h3><div class="-mx-2.5">${S.reports.slice(0, 3).map(reportRow).join('')}</div></section>
      <p class="note"><span class="note-label">Tip:</span> tap anywhere on the map to see what’s there and get directions.</p></div>`, ''];
  };
  const reportRow = (r) => `<button type="button" class="place-row" data-do="report-at:${r.id}"><span class="grid size-10 shrink-0 place-items-center rounded-xl bg-${r.tone}/[0.13] text-${r.tone}">${icon(r.icon, 'size-5')}</span><span class="min-w-0 flex-1"><span class="block truncate text-[15px] font-medium">${r.title}</span><span class="mt-0.5 block truncate text-[13px] text-ice/60">${esc(r.road)}</span></span><span class="shrink-0 text-right text-[13px] text-ice/60 tabular-nums">${r.slow ? `<span class="block font-medium text-${r.tone}">+${r.slow} min</span>` : ''}${r.ago < 1 ? 'Just now' : r.ago < 60 ? `${r.ago} min ago` : `${Math.round(r.ago / 60)} h ago`}</span></button>`;

  V.search = () => {
    const q = $(`[data-field="${S.field}"]`).value.trim(), typed = q && q !== (S[S.field]?.name || '');
    S.found = new Map();
    const list = (ps) => ps.map((p, i) => { S.found.set(p.id, p); return row(p, { act: 'pick', i, opt: true, side: p.kind === 'me' ? '' : undefined }); }).join('');
    if (typed) {
      const hit = C.search(q, S.me);
      if (!hit.length) return [`<div class="empty"><span class="empty-icon">${icon('map-pin-off', 'size-6')}</span><p class="mt-4 text-base font-semibold">No match for “${esc(q)}”</p><p class="mt-1.5 max-w-64 text-sm text-pretty text-ice/60">Check the spelling, try a road or district, or tap the place on the map.</p></div>`, ''];
      return [`<div class="p-1.5" role="listbox" id="suggestions" aria-label="Suggestions">${list(hit)}</div>`, ''];
    }
    const own = [...(S.field === 'from' ? [S.me] : []), HOME, WORK].filter((p) => p.id !== S[S.field === 'from' ? 'to' : 'from']?.id), rest = [...S.recent, ...S.saved].map(full).filter((p, i, a) => a.findIndex((r) => r.id === p.id) === i).slice(0, 7);
    return [`<div class="p-1.5" role="listbox" id="suggestions" aria-label="Suggestions">${list(own)}<p class="px-2.5 pt-4 pb-1 text-[13px] font-medium text-ice/60" role="presentation">Recent and saved</p>${rest.map((p, i) => { S.found.set(p.id, p); return row(p, { act: 'pick', i: i + own.length, opt: true }); }).join('')}</div>`, ''];
  };

  const status = (p) => {
    if (p.cat === 'parking' || p.cat === 'ev') { const f = p.free / p.bays, t = p.free === 0 ? 'alert' : f < 0.15 ? 'warn' : 'ok'; return `<span class="font-medium text-${t}">${p.free === 0 ? 'Full' : `${p.free} free`}</span>`; }
    const o = C.openNow(p); return o ? `<span class="${o.open ? 'text-ok' : 'text-alert'} font-medium">${o.open ? 'Open' : 'Closed'}</span>` : '';
  };
  V.results = () => {
    const cat = C.CATS[S.cat], space = S.cat === 'parking' || S.cat === 'ev', f = S.filter;
    S.list = C.around(S.cat, S.area || S.me, 40).filter((p) => (!f.open || C.openNow(p)?.open) && (!f.top || p.rating >= 4.3) && (!f.space || !space || p.free > 0));
    if (f.sort === 'top') S.list.sort((a, b) => b.rating - a.rating);
    S.list = S.list.slice(0, 20); S.found = new Map(S.list.map((p) => [p.id, p]));
    const chip = (k, l) => `<button type="button" class="chip" data-do="filter:${k}" aria-pressed="${!!f[k]}">${l}</button>`;
    return [`<div class="sticky top-0 z-10 space-y-3 bg-trench p-3 pb-2.5"><div class="flex items-center gap-3">${back()}<h2 class="sheet-title min-w-0 flex-1 truncate" tabindex="-1" data-heading>${cat.label}</h2><span class="text-sm text-ice/60">${S.list.length} ${S.area ? 'in this area' : 'near you'}</span></div>
      <div class="scroll-thin -mx-3 flex gap-1.5 overflow-x-auto px-3 pb-1" style="scrollbar-width:none">${space ? chip('space', 'Space now') : chip('open', 'Open now')}${chip('top', 'Rated 4.3+')}<button type="button" class="chip" data-do="sort" aria-label="Sorted by ${f.sort === 'near' ? 'distance' : 'rating'}. Change">${icon('arrow-up-down', 'size-3.5')}${f.sort === 'near' ? 'Nearest' : 'Best rated'}</button></div></div>
      <div class="px-1.5 pb-3">${S.list.length ? S.list.map((p) => row(p, { sub: `<span class="flex items-center gap-2">${stars(p)}<span class="truncate">${esc(p.road || p.area)}</span></span>`, side: `<span class="block text-ice/80">${km(p.d * 1.25)}</span>${status(p)}` })).join('') : `<div class="empty"><span class="empty-icon">${icon(cat.icon, 'size-6')}</span><p class="mt-4 text-base font-semibold">Nothing matches these filters</p><button type="button" class="btn btn-secondary btn-sm mt-4" data-do="filter:none">Clear filters</button></div>`}</div>`, ''];
  };

  V.place = () => {
    const p = S.place, r = S.reach, sv = savedAs(p), o = C.openNow(p), t = r && trafficWord(r);
    const fact = (ic, text, copy, what) => `<div class="fact">${icon(ic, 'size-[18px] text-ice/50')}<span class="min-w-0 flex-1">${text}</span>${copy ? `<button type="button" class="btn btn-ghost btn-icon btn-sm" data-do="copy:${esc(copy)}" aria-label="Copy the ${what}" data-tip="Copy" data-tip-left>${icon('copy', 'size-4')}</button>` : ''}</div>`;
    const [lng, lat] = C.ll(p), space = p.bays !== undefined;
    const park = p.cat !== 'parking' && p.kind === 'place' ? C.around('parking', p, 1)[0] : null;
    return [`<div class="relative h-44 overflow-hidden">${ARAH.picture(p)}<div class="absolute inset-x-3 top-3 flex justify-between"><span class="rounded-lg bg-trench shadow-lg shadow-shade/30">${back()}</span></div></div>
      <div class="space-y-4 p-4"><header><h2 class="sheet-title" tabindex="-1" data-heading>${esc(p.name)}</h2>
        <p class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ice/65"><span>${esc(p.one)}</span>${p.rating ? `<span class="inline-flex items-center gap-1.5">${stars(p)}<span class="tabular-nums">(${p.reviews.toLocaleString('en')})</span></span>` : ''}${p.price ? `<span aria-label="Price: ${p.price.split(' ').length} of 3">${p.price}</span>` : ''}${r ? `<span class="tabular-nums">${km(r.total)}</span>` : ''}</p></header>
      <div class="grid grid-cols-4 gap-2"><button type="button" class="act act-main" data-do="directions">${icon('navigation', 'size-5')}<span class="tabular-nums">${r ? min(r.time) : 'Directions'}</span><span class="sr-only">Directions</span></button><button type="button" class="act" data-do="start-here">${icon('circle-dot')}Start here</button><button type="button" class="act" data-do="save" aria-pressed="${!!sv}" aria-expanded="${!!S.saving}">${sv ? icon('bookmark').replace('fill="none"', 'fill="currentColor"') : icon('bookmark')}${sv ? 'Saved' : 'Save'}</button><button type="button" class="act" data-do="share">${icon('share-2')}Share</button></div>
      ${S.saving ? `<div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="Save to">${Object.entries(LISTS).map(([k, l]) => `<button type="button" class="chip" data-do="save-to:${k}" aria-pressed="${sv?.list === k}">${icon(k === 'fav' ? 'heart' : 'flag', 'size-3.5')}${l}</button>`).join('')}${sv ? '<button type="button" class="chip" data-do="save-to:none">Remove</button>' : ''}</div>` : ''}
      ${space ? `<div class="rounded-xl bg-ice/[0.04] p-3.5"><p class="flex items-baseline justify-between text-sm"><span class="font-medium">${p.cat === 'ev' ? 'Chargers free now' : 'Bays free now'}</span><span class="tabular-nums"><b class="text-lg font-semibold">${p.free}</b> <span class="text-ice/60">of ${p.bays}</span></span></p><div class="progress mt-2.5" data-tone="${p.free === 0 ? 'alert' : p.free / p.bays < 0.15 ? 'warn' : 'done'}"><span style="width:${(p.free / p.bays) * 100}%"></span></div></div>` : ''}
      <div>${t ? fact('car', `<span class="font-medium text-${t[0]}">${t[1]}</span>${r.via[0] ? ` via ${esc(r.via[0])}` : ''}`) : ''}${o ? fact('clock', `<span class="font-medium ${o.open ? 'text-ok' : 'text-alert'}">${o.text}</span>`) : ''}${p.fee ? fact('ticket', p.fee) : ''}${p.kw ? fact('zap', `Up to ${p.kw} kW`) : ''}${p.extra ? fact('info', p.extra) : ''}${fact('map-pin', esc(p.address || p.area), p.address, 'address')}${p.phone && p.cat !== 'ev' && p.cat !== 'parking' ? fact('phone', p.phone, p.phone, 'phone number') : ''}${fact('hash', `<span class="font-mono text-[13px]">${lat.toFixed(5)}, ${lng.toFixed(5)}</span>`, `${lat.toFixed(5)}, ${lng.toFixed(5)}`, 'coordinates')}</div>
      ${park ? `<section><h3 class="section-title mb-1">Parking close by</h3><div class="-mx-2.5">${row(park, { side: `<span class="block text-ice/80">${km(park.d * 1.2)}</span>${status(park)}` })}</div></section>` : ''}</div>`, ''];
  };

  V.route = () => {
    const r = S.routes[S.sel], o = S.leave ? S.later[S.leave] : null;
    if (!r) return [`<div class="empty"><span class="empty-icon">${icon('route', 'size-6')}</span><p class="mt-4 text-base font-semibold">No way there ${S.mode === 'walk' ? 'on foot' : 'on this map'}</p><p class="mt-1.5 text-sm text-ice/60">Move the start or the destination closer to a road.</p></div>`, ''];
    const best = S.later.reduce((a, b, i) => (b.secs < S.later[a].secs - 30 ? i : a), 0), saves = S.later[0].secs - S.later[best].secs, top = Math.max(...S.later.map((l) => l.secs)), low = Math.min(...S.later.map((l) => l.secs));
    const card = (q, i) => { const t = trafficWord(q), on = i === S.sel; return `<button type="button" class="route-card" role="radio" aria-checked="${on}" data-do="choose:${i}">
      <span class="flex items-baseline justify-between gap-3"><span class="flex items-baseline gap-2.5"><span class="text-[1.625rem] leading-none font-semibold tracking-[-0.01em] tabular-nums [font-stretch:112%]">${min(q.time)}</span><span class="text-sm text-ice/65 tabular-nums">${km(q.total)}</span></span><span class="text-[13px] font-semibold ${i ? 'text-ice/65' : 'text-electric light:text-sea'}">${q.label}</span></span>
      <span class="mt-2 block truncate text-sm text-ice/80">via ${esc(q.via.join(' and '))}</span>${C.MODES[q.mode].speed ? '' : `<span class="mt-3 block">${flow(q)}</span>`}
      <span class="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-ice/65 tabular-nums">${t ? `<span class="font-medium text-${t[0]}">${t[1]}${q.delay > 60 ? `, +${min(q.delay)}` : ''}</span>` : ''}<span>${q.toll ? `Toll ${rm(q.toll)}` : C.MODES[q.mode].speed ? `Arrive ${inSecs(q.time)}` : 'No toll'}</span></span></button>`; };
    return [`<div class="space-y-4 p-4"><div class="flex items-center gap-3">${back()}<h2 class="sheet-title min-w-0 flex-1 truncate" tabindex="-1" data-heading>${esc(S.to.name)}</h2><button type="button" class="link tap text-[13px]" data-do="clear">Clear</button></div>
      <div class="modes" role="radiogroup" aria-label="Travel by">${Object.entries(C.MODES).map(([k, v]) => `<button type="button" class="mode" role="radio" aria-checked="${k === S.mode}" aria-label="${v.label}, ${S.times[k] ? min(S.times[k]) : ''}" data-do="mode:${k}">${icon(v.icon, 'size-5')}${S.times[k] ? min(S.times[k]) : '…'}</button>`).join('')}</div>
      ${S.stops.length ? `<div class="space-y-1.5">${S.stops.map((s, i) => `<p class="flex items-center gap-2.5 rounded-lg bg-ice/[0.05] py-1 pr-1 pl-3 text-sm">${icon('map-pin-plus', 'size-4 text-ice/55')}<span class="min-w-0 flex-1 truncate">Stop at ${esc(s.name)}</span><button type="button" class="btn btn-ghost btn-icon btn-sm" data-do="unstop:${i}" aria-label="Remove this stop">${icon('x', 'size-4')}</button></p>`).join('')}</div>` : ''}
      <div class="space-y-2" role="radiogroup" aria-label="Routes">${S.routes.map(card).join('')}</div>
      ${C.MODES[S.mode].speed ? '' : `<div class="flex flex-wrap gap-1.5"><button type="button" class="chip" data-do="leave" aria-expanded="${S.plan}" aria-pressed="${S.plan}">${icon('clock', 'size-3.5')}${o ? `Leave ${clock(o.t)}` : 'Leave now'}</button>${S.mode === 'drive' ? `<button type="button" class="chip" data-do="tolls" aria-pressed="${!S.tolls}">Avoid tolls</button>` : ''}<button type="button" class="chip" data-do="stop:petrol">${icon('fuel', 'size-3.5')}Add petrol stop</button></div>`}
      ${S.plan && !C.MODES[S.mode].speed ? `<section class="rounded-xl bg-ice/[0.04] p-3.5"><p class="text-sm font-medium">${best ? `Leave at ${clock(S.later[best].t)} and save ${min(saves)}` : 'Now is the best time to leave'}</p><div class="mt-3 flex h-28 items-stretch gap-1" role="radiogroup" aria-label="When to leave">${S.later.map((l, i) => `<button type="button" class="leave" role="radio" aria-checked="${i === S.leave}" aria-label="${i ? clock(l.t) : 'Now'}, ${min(l.secs)}" data-do="leave-at:${i}"><span>${Math.round(l.secs / 60)}</span><i style="height:${(18 + 42 * ((l.secs - low) / Math.max(90, top - low))).toFixed(0)}px"></i><span class="${i % 2 ? 'invisible' : ''}">${i ? clock(l.t).replace(/ ?[ap]m/i, '') : 'Now'}</span></button>`).join('')}</div></section>` : ''}
      <section><button type="button" class="flex w-full cursor-pointer items-center justify-between rounded-lg py-1 outline-offset-2 focus-visible:outline-2 focus-visible:outline-electric" data-do="steps" aria-expanded="${S.steps}"><span class="section-title">Turn by turn</span><span class="flex items-center gap-1.5 text-[13px] text-ice/60">${r.steps.length - 1} steps${icon(S.steps ? 'chevron-up' : 'chevron-down', 'size-4')}</span></button>
      ${S.steps ? `<ol class="mt-2">${r.steps.map((s) => `<li class="flex gap-3 border-t border-ice/[0.06] py-3 text-sm light:border-ice/10"><span class="text-electric light:text-sea">${turnIcon(s, 'size-6')}</span><span class="min-w-0 flex-1 pt-0.5"><span class="block">${esc(s.text)}</span>${s.len > 5 ? `<span class="mt-0.5 block text-[13px] text-ice/60 tabular-nums">${km(s.len)}</span>` : ''}</span></li>`).join('')}</ol>` : ''}</section></div>`,
    `<div class="flex gap-2"><button type="button" class="btn btn-primary btn-lg flex-1" data-do="start">${icon('navigation', 'size-[18px]')}Start navigation</button><button type="button" class="btn btn-secondary btn-lg btn-icon w-12" data-do="share-route" aria-label="Share this route" data-tip="Share" data-tip-up>${icon('share-2', 'size-[18px]')}</button></div><p class="mt-2 text-center text-[13px] text-ice/60 tabular-nums">Arrive about ${clock(new Date((o ? o.t.getTime() : Date.now()) + (o ? o.secs : r.time) * 1000))}</p>`];
  };

  const thumb = (r, cls = 'h-14 w-20') => { const xs = r.pts.map((p) => p[0]), ys = r.pts.map((p) => p[1]), a = Math.min(...xs), b = Math.min(...ys), w = Math.max(...xs) - a || 1, h = Math.max(...ys) - b || 1, k = Math.min(64 / w, 40 / h), X = (x) => (40 + (x - a - w / 2) * k).toFixed(1), Y = (y) => (28 - (y - b - h / 2) * k).toFixed(1), e = r.pts[r.pts.length - 1]; return `<svg class="${cls} shrink-0 rounded-lg bg-abyss" viewBox="0 0 80 56" aria-hidden="true"><path d="M${r.pts.filter((_, i, l) => i % Math.ceil(l.length / 60) === 0 || i === l.length - 1).map((p) => `${X(p[0])} ${Y(p[1])}`).join('L')}" fill="none" class="stroke-electric light:stroke-sea" stroke-width="2.500" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${X(r.pts[0][0])}" cy="${Y(r.pts[0][1])}" r="2.800" class="fill-ice"/><circle cx="${X(e[0])}" cy="${Y(e[1])}" r="3.400" class="fill-sea stroke-white" stroke-width="1.500"/></svg>`; };

  V.arrived = () => {
    const d = S.done, r = d.route, stat = (l, v) => `<div><dt class="text-[13px] text-ice/60">${l}</dt><dd class="mt-1 text-xl leading-none font-semibold tabular-nums [font-stretch:112%]">${v}</dd></div>`;
    return [`<div class="space-y-5 p-4 pt-5"><header class="flex items-start gap-3.5"><span class="grid size-11 shrink-0 place-items-center rounded-full bg-ok-mark text-on-mark">${icon('check', 'size-6', 2.6)}</span><div class="min-w-0"><h2 class="sheet-title" tabindex="-1" data-heading>You’ve arrived</h2><p class="mt-1 text-sm text-ice/70">${esc(d.to.name)}, on your ${r.steps[r.steps.length - 1].side}</p></div></header>
      <dl class="grid grid-cols-3 gap-3">${stat('Trip', min(d.secs))}${stat('Distance', km(r.total))}${stat('Average', `${Math.round((r.total / d.secs) * 3.6)} km/h`)}</dl>
      <p class="text-sm text-ice/70">${d.secs <= r.time + 45 ? 'Right on the time we gave you.' : `${min(d.secs - r.time)} later than planned.`}${r.toll ? ` Toll paid: ${rm(r.toll)}.` : ''}</p>
      <section class="flex items-center justify-between rounded-xl bg-ice/[0.04] py-2 pr-2 pl-3.5"><h3 class="text-sm font-medium">${S.rated ? 'Thanks. We’ll use that next time.' : 'Was this a good route?'}</h3>${S.rated ? '' : `<span class="flex gap-1"><button type="button" class="btn btn-ghost btn-icon" data-do="rate:up" aria-label="Good route">${icon('thumbs-up', 'size-[18px]')}</button><button type="button" class="btn btn-ghost btn-icon" data-do="rate:down" aria-label="Bad route">${icon('thumbs-up', 'size-[18px] rotate-180')}</button></span>`}</section></div>`,
    `<div class="flex gap-2"><button type="button" class="btn btn-secondary btn-lg flex-1 px-3" data-do="cat-there:parking">${icon('square-parking', 'size-[18px]')}Find parking</button><button type="button" class="btn btn-primary btn-lg flex-1" data-do="clear">Done</button></div>`];
  };

  V.saved = () => {
    const l = S.saved.filter((p) => S.savedList === 'all' || p.list === S.savedList), n = (k) => S.saved.filter((p) => k === 'all' || p.list === k).length;
    const side = (p) => `<span class="grid justify-items-end gap-0.5"><span class="text-ice/80">${km(C.dist(p, S.me) * 1.25)}</span></span>`;
    S.found = new Map(S.saved.map((p) => [p.id, full(p)]));
    return [`<div class="space-y-4 p-4 pt-5"><h2 class="sheet-title" tabindex="-1" data-heading>Saved places</h2>
      <div class="grid grid-cols-2 gap-2">${[HOME, WORK].map((p) => `<button type="button" class="quick" data-do="place:${p.id}"><span class="cat-icon size-9" style="${catStyle({ cat: 'pin' })}">${icon(catIcon(p), 'size-[18px]')}</span><span class="min-w-0"><span class="block text-sm font-semibold">${p.name}</span><span class="mt-0.5 block truncate text-[13px] text-ice/65">${esc(p.area)}</span></span></button>`).join('')}</div>
      <div class="flex flex-wrap gap-1.5" role="group" aria-label="Lists">${[['all', 'All'], ...Object.entries(LISTS)].map(([k, t]) => `<button type="button" class="chip" data-do="list:${k}" aria-pressed="${S.savedList === k}">${t}<span class="count">${n(k)}</span></button>`).join('')}</div>
      ${l.length ? `<div class="-mx-2.5">${l.map((p) => `<div class="flex items-center">${row(full(p), { side: side(p) })}<button type="button" class="btn btn-ghost btn-icon btn-sm mr-1 text-electric light:text-sea" data-do="unsave:${p.id}" aria-label="Remove ${esc(p.name)} from saved" data-tip="Remove" data-tip-left>${icon(p.list === 'go' ? 'flag' : 'heart', 'size-[18px]').replace('fill="none"', 'fill="currentColor"')}</button></div>`).join('')}</div>` : `<div class="empty"><span class="empty-icon">${icon('bookmark', 'size-6')}</span><p class="mt-4 text-base font-semibold">Nothing here yet</p><p class="mt-1.5 max-w-60 text-sm text-ice/60">Open a place and choose Save to keep it in this list.</p></div>`}</div>`, ''];
  };

  function sampleTrips() {
    const T = [['Home', 'Work', 0, 8, 12], ['Work', 'Kopitiam Lama', 1, 12, 41], ['Kopitiam Lama', 'Home', 1, 18, 5], ['Home', 'Stadium Seri Arah', 3, 19, 20], ['Home', 'Pantai Senja', 4, 9, 30], ['Work', 'Kenari Mall', 5, 17, 48]], P = (n) => (n === 'Home' ? HOME : n === 'Work' ? WORK : named(n));
    return T.map(([a, b, days, h, mi]) => { const t = new Date(); t.setDate(t.getDate() - days); t.setHours(h, mi, 0, 0); if (t > new Date()) t.setDate(t.getDate() - 1); const r = plan(P(a), P(b), { mode: 'drive', max: 1, rush: 0.8 })[0]; return { from: P(a), to: P(b), t, route: r, secs: r.time }; });
  }
  V.trips = () => {
    S.trips ||= sampleTrips();
    const sum = (f) => S.trips.reduce((a, t) => a + f(t), 0), day = (t) => { const a = new Date(); a.setHours(0, 0, 0, 0); const b = new Date(t); b.setHours(0, 0, 0, 0); const n = Math.round((a - b) / 864e5); return n === 0 ? 'Today' : n === 1 ? 'Yesterday' : t.toLocaleDateString('en-GB', { weekday: 'long' }); };
    const stat = (v, l) => `<div class="min-w-0"><dd class="text-[1.375rem] leading-none font-semibold tabular-nums [font-stretch:112%]">${v}</dd><dt class="mt-1.5 text-[13px] text-ice/60">${l}</dt></div>`;
    let last = '';
    return [`<div class="space-y-5 p-4 pt-5"><header><h2 class="sheet-title" tabindex="-1" data-heading>Your trips</h2><p class="mt-1.5 text-sm text-ice/65">The last seven days</p></header>
      <dl class="grid grid-cols-3 gap-3 rounded-xl bg-ice/[0.04] p-4">${stat(S.trips.length, 'trips')}${stat(`${Math.round(sum((t) => t.route.total) / 1000)} km`, 'driven')}${stat(min(sum((t) => t.secs)), 'on the road')}</dl>
      <div>${S.trips.map((t, i) => { const d = day(t.t), head = d !== last ? `<h3 class="section-title ${i ? 'mt-5' : ''} mb-1">${d}</h3>` : ''; last = d; return `${head}<button type="button" class="place-row -mx-2.5 w-[calc(100%+1.25rem)]" data-do="again:${i}">${thumb(t.route)}<span class="min-w-0 flex-1"><span class="block truncate text-[15px] font-medium">${esc(t.to.name)}</span><span class="mt-0.5 block truncate text-[13px] text-ice/60">From ${esc(t.from.name)}, ${clock(t.t)}</span></span><span class="shrink-0 text-right text-[13px] text-ice/60 tabular-nums"><span class="block text-ice/80">${min(t.secs)}</span>${km(t.route.total)}</span></button>`; }).join('')}</div>
      <p class="note">Choose a trip to drive it again.</p></div>`, ''];
  };

  /* ── Moving between views ───────────────────────────────────────────────── */
  const ROOT = ['explore', 'saved', 'trips'];
  function render({ focus = false, top = false } = {}) {
    if (!V[S.view]) return;
    const y = body.scrollTop, [b, f] = V[S.view](); body.innerHTML = b; foot.innerHTML = f; body.scrollTop = top ? 0 : y;
    if (focus) $('[data-heading]', body)?.focus({ preventScroll: true });
  }
  function show(view, { push = true, focus = true, snap } = {}) {
    if (push && S.view !== view && S.view !== 'search') S.back.push({ view: S.view, place: S.place, cat: S.cat, area: S.area });
    if (ROOT.includes(view)) S.back = [];
    S.view = view; S.saving = false; app.dataset.view = view; closePopups();
    $$('[data-tabs]').forEach((t) => { t.hidden = t.classList.contains('app-tabs') && !ROOT.includes(view); $$('[data-go]', t).forEach((g) => (g.dataset.go === view || (view !== 'saved' && view !== 'trips' && g.dataset.go === 'explore') ? g.setAttribute('aria-current', 'page') : g.removeAttribute('aria-current'))); });
    size(snap || ({ search: 'full', route: 'tall', drive: 'half' })[view] || 'half');
    render({ focus, top: true });
    app.style.setProperty('--card', `${panel.offsetHeight}px`);
    m.you(S.me); if (view === 'drive') m.hideYou(); m.focus(view);
    if (view !== 'results' && view !== 'saved') m.results([]);
    if (view !== 'route' && view !== 'drive' && view !== 'arrived') { m.clearRoutes(); m.start(null); }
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
    if (!p) return; if (p.kind === 'me') p = { ...C.identify(p), name: 'My location' };
    p = full(p); S.place = p; S.reach = p.x === undefined ? null : plan(S.me, p, { mode: 'drive', max: 1 })[0];
    if (p.kind === 'place') { remember(p); }
    show('place', { push }); m.pin(p); if (fly) m.fly(p, Math.max(15.8, Math.min(16.6, m.map.getZoom())));
  }
  function openCat(cat, { push = true, area = null } = {}) {
    if (cat !== S.cat) S.filter = { open: false, top: false, space: false, sort: 'near' };
    S.cat = cat; S.area = area; show('results', { push }); placeResults(true);
  }
  function placeResults(fit) {
    m.results(S.list, { pick: (p) => openPlace(p), hover: (id, v) => $(`[data-body] [data-id="${id}"]`)?.classList.toggle('is-lit', v) });
    if (fit && S.list.length) m.fit([S.area || S.me, ...S.list.slice(0, 7)], { max: 15.4 });
  }
  function openSaved({ push = true } = {}) { show('saved', { push }); m.results(S.saved.map(full), { pick: (p) => openPlace(p) }); if (S.saved.length) m.fit([S.me, ...S.saved], { max: 14.5 }); }

  function openRoute({ push = true, draw = true } = {}) {
    if (!S.from) S.from = S.me; if (!S.to) return;
    remember(S.to); setFields(); S.leave = 0; S.plan = false; S.steps = false; compute();
    show('route', { push }); drawRoutes(draw);
    // the other ways to travel, one after another so the screen shows at once
    Object.keys(C.MODES).forEach((k, i) => setTimeout(() => { if (S.view !== 'route') return; S.times[k] = C.plan(S.from, S.to, { mode: k, tolls: S.tolls, stops: S.stops, rush: rushNow(), max: 1 })[0]?.time; const e = $(`[data-do="mode:${k}"]`); if (e && S.times[k]) { e.lastChild.textContent = min(S.times[k]); e.setAttribute('aria-label', `${C.MODES[k].label}, ${min(S.times[k])}`); } }, 60 + i * 60));
  }
  function compute() { S.routes = plan(S.from, S.to, { stops: S.stops }); S.sel = 0; S.times = { [S.mode]: S.routes[0]?.time }; S.later = S.routes[0] ? C.later(S.routes[0]) : []; }
  function drawRoutes(draw) {
    const r = S.routes[S.sel]; m.start(S.from.kind === 'me' ? null : S.from); m.pin(S.to);
    if (!r) return m.clearRoutes(); m.showRoutes(S.routes, S.sel, { draw }); m.fit(S.routes.flatMap((q) => q.pts.filter((_, i) => i % 6 === 0).map((p) => ({ x: p[0], y: p[1] }))), { extra: 64 });
  }
  function choose(i) { if (S.view !== 'route' || i === S.sel) return; S.sel = i; S.later = C.later(S.routes[i]); S.leave = 0; render(); m.showRoutes(S.routes, i); }
  function clearTrip() { S.from = S.me; S.to = null; S.stops = []; setFields(); show('explore', { push: false }); m.fit([S.me, { x: S.me.x - 900, y: S.me.y - 500 }, { x: S.me.x + 900, y: S.me.y + 900 }], { max: 14.4 }); }

  /* Search: the fields drive a list of suggestions in the sheet */
  let active = -1;
  function openSearch(field) { S.field = field; active = -1; if (S.view !== 'search') { S.before = S.view; S.back.push({ view: S.view, place: S.place, cat: S.cat, area: S.area }); show('search', { push: false, focus: false }); } else render({ top: true }); $(`[data-field="${field}"]`).setAttribute('aria-expanded', 'true'); }
  function leaveSearch() { $$('[data-field]').forEach((f) => { f.setAttribute('aria-expanded', 'false'); f.removeAttribute('aria-activedescendant'); f.blur(); }); S.field = null; goBack(); }
  function mark(d) { const o = $$('[role="option"]', body); if (!o.length) return; o[active]?.setAttribute('aria-selected', 'false'); active = (active + d + o.length) % o.length; o[active].setAttribute('aria-selected', 'true'); o[active].scrollIntoView({ block: 'nearest' }); $(`[data-field="${S.field}"]`).setAttribute('aria-activedescendant', o[active].id); }
  function pick(p) {
    const f = S.field; S.back.pop(); S.field = null; $$('[data-field]').forEach((e) => { e.setAttribute('aria-expanded', 'false'); e.blur(); });
    S[f] = p.kind === 'me' ? S.me : p; setFields();
    S.view = S.before;                                       // back to where the search began, then on
    if (S.from && S.to) return openRoute();
    if (f === 'to' || !S.to) return f === 'from' ? (show('explore'), m.start(S.from.kind === 'me' ? null : S.from), m.fly(S.from, 15), $('[data-field="to"]').focus()) : openPlace(p);
  }
  $$('[data-field]').forEach((input) => {
    const f = input.dataset.field;
    input.addEventListener('focus', () => { input.select(); openSearch(f); });
    input.addEventListener('input', () => { active = -1; if (S.view !== 'search') openSearch(f); else render({ top: true }); if (input.value.trim() && $('[role="option"]', body)) mark(1); });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); mark(1); } else if (e.key === 'ArrowUp') { e.preventDefault(); mark(-1); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setFields(); leaveSearch(); }
      else if (e.key === 'Enter') { e.preventDefault(); const o = $$('[role="option"]', body); (o[Math.max(0, active)])?.click(); }
    });
  });
  $('[data-trip]').addEventListener('submit', (e) => e.preventDefault());
  $('[data-here]').addEventListener('click', () => { S.from = S.me; setFields(); if (S.view === 'search') { S.back.pop(); S.view = S.before; S.field = null; } if (S.to) openRoute(); else { show('explore'); m.fly(S.me, 15.6); } });
  $('[data-swap]').addEventListener('click', () => { [S.from, S.to] = [S.to, S.from]; setFields(); if (S.view === 'search') { S.back.pop(); S.view = S.before; S.field = null; } if (S.from && S.to) openRoute({ push: S.view !== 'route' }); else if (!S.from) $('[data-field="from"]').focus(); });

  /* ── Small windows: layers, report, account ─────────────────────────────── */
  const popups = $$('[data-popup]');
  function closePopups(but) { popups.forEach((p) => { if (p.dataset.popup !== but) p.hidden = true; }); $$('[data-open], [data-account]').forEach((b) => b.setAttribute('aria-expanded', String(!!but && (b.dataset.open === but || (but === 'account' && 'account' in b.dataset))))); }
  function openPopup(name, draw) { const p = $(`[data-popup="${name}"]`), was = p.hidden; closePopups(was ? name : null); if (was) { draw(); p.hidden = false; p.querySelector('button')?.focus({ preventScroll: true }); } }
  const head = (t) => `<div class="mb-4 flex items-center justify-between"><h2 class="text-lg font-semibold [font-stretch:112%]">${t}</h2><button type="button" class="btn btn-ghost btn-icon btn-sm" data-do="close-popup" aria-label="Close">${icon('x', 'size-4')}</button></div>`;
  function drawLayers() {
    const T = { night: ['Night', '#0C1828', '#34507A', '#12312F', '#0A2B4E'], day: ['Day', '#EDF2F7', '#FFFFFF', '#CDE8D5', '#B3D9F4'], satellite: ['Satellite', '#5E605A', '#A3A6A6', '#2E4A27', '#1B3D44'] };
    const pic = ([, bg, st, gr, wa]) => `<svg viewBox="0 0 88 60" class="block w-full" aria-hidden="true"><path fill="${bg}" d="M0 0h88v60H0z"/><path fill="${gr}" d="M52 0h36v24L58 20Z"/><path d="M-4 52C20 40 34 58 92 40v30H-4Z" fill="${wa}"/><path d="M0 14h88M0 34h88M18 0v60M44 0v60M68 0v60" stroke="${st}" stroke-width="2.500"/><path d="M18 60V34h26V14h24" fill="none" stroke="#026BE3" stroke-width="5" stroke-linejoin="round"/></svg>`;
    const O = { traffic: ['Live traffic', 'Clear, slow and jammed roads'], names: ['Names', 'Roads and districts'], pois: ['Places', 'Food, petrol, hotels and more'], transit: ['Rail', 'The line and its stations'], reports: ['Reports', 'Accidents, roadworks, floods'], oneway: ['One-way arrows', 'When you zoom in'], buildings: ['3D buildings', 'When you zoom in'] };
    $('[data-popup="layers"]').innerHTML = `${head('Map layers')}<div class="grid grid-cols-3 gap-2.5" role="radiogroup" aria-label="Map">${Object.entries(T).map(([k, t]) => `<button type="button" class="base" role="radio" aria-checked="${m.base === k}" data-do="base:${k}"><span>${pic(t)}</span>${t[0]}</button>`).join('')}</div>
      <div class="mt-4 divide-y divide-ice/[0.06] light:divide-ice/10">${Object.entries(O).map(([k, [t, d]]) => `<div class="flex items-center gap-3 py-2.5"><span class="min-w-0 flex-1"><span class="block text-sm font-medium" id="ly-${k}">${t}</span><span class="block text-[13px] text-ice/60">${d}</span></span><button type="button" role="switch" class="switch tap" aria-checked="${m.shown[k]}" aria-labelledby="ly-${k}" data-do="layer:${k}"></button></div>`).join('')}</div>`;
  }
  function drawReport() { $('[data-popup="report"]').innerHTML = `${head('What’s on the road?')}<div class="grid grid-cols-3 gap-2">${Object.entries(REPORT).map(([k, [t, ic, tone]]) => `<button type="button" class="act h-auto min-h-[5.25rem] px-1 text-center leading-tight text-balance" data-do="report:${k}"><span class="text-${tone}">${icon(ic, 'size-6')}</span>${t}</button>`).join('')}</div><p class="note mt-3">Goes on the map where you are now, for other drivers to see.</p>`; }
  function drawAccount() {
    const sw = (k, t, on) => `<div class="flex items-center gap-3 px-2.5 py-2.5"><span class="flex-1 text-sm font-medium" id="ac-${k}">${t}</span><button type="button" role="switch" class="switch tap" aria-checked="${on}" aria-labelledby="ac-${k}" data-do="pref:${k}"></button></div>`;
    const mode = (k, l, ic) => `<button type="button" data-set-mode="${k}" aria-pressed="${colorMode.get() === k}" aria-label="${l}">${icon(ic, 'size-4')}</button>`;
    $('[data-popup="account"]').innerHTML = `<div class="flex items-center gap-3 px-2.5 pt-2 pb-3"><span class="grid size-10 place-items-center rounded-full bg-sea text-sm font-semibold text-white">${esc(S.initials)}</span><span class="min-w-0"><span class="block truncate text-sm font-semibold">${esc(S.fullName)}</span><span class="block text-[13px] text-ice/60">${S.demo ? 'Demo account' : 'Signed in'}</span></span></div>
      <div class="border-y border-ice/[0.07] py-1 light:border-ice/10">${sw('voice', 'Voice guidance', S.voice)}${sw('tolls', 'Avoid tolls', !S.tolls)}<div class="flex items-center gap-3 px-2.5 py-2"><span class="flex-1 text-sm font-medium">Colour mode</span><span class="mode-switch" role="group" aria-label="Colour mode">${mode('light', 'Light mode', 'sun')}${mode('dark', 'Dark mode', 'moon')}</span></div></div>
      <button type="button" class="menu-item mt-1" data-do="sign-out">${icon('log-out', 'size-4')}Sign out</button>`;
  }

  /* ── Everything you can press ───────────────────────────────────────────── */
  let toastTimer;
  function toast(text, { undo, ms = 3200 } = {}) { const box = $('[data-toast]'); clearTimeout(toastTimer); box.innerHTML = `<div class="map-toast"><span>${esc(text)}</span>${undo ? '<button type="button" class="link" data-undo>Undo</button>' : '<span class="w-1"></span>'}</div>`; if (undo) $('[data-undo]', box).onclick = () => { undo(); box.innerHTML = ''; }; toastTimer = setTimeout(() => { box.innerHTML = ''; }, undo ? 6000 : ms); }
  async function copy(text, said) { let ok = true; try { await navigator.clipboard.writeText(text); } catch { ok = false; } toast(ok ? said : `Copy this: ${text}`, { ms: ok ? 3200 : 8000 }); }
  function showAgain() {                                    // the map moved while a list is open: offer to search there
    if ($('[data-again]')) return; const c = m.centre(); if (C.dist(c, S.area || S.me) < 600) return;
    const b = document.createElement('button'); b.type = 'button'; b.dataset.again = ''; b.className = 'btn btn-primary absolute z-20 rounded-full shadow-xl shadow-shade/40'; b.innerHTML = `${icon('search', 'size-4')}Search this area`;
    const p = pad(); Object.assign(b.style, { top: `${p.top + (phone() ? 8 : 6)}px`, left: `${(p.left + app.clientWidth - p.right) / 2}px`, transform: 'translateX(-50%)' });
    b.onclick = () => { b.remove(); S.area = m.centre(); render({ top: true }); placeResults(false); }; app.appendChild(b);
  }
  const store = () => keep.set('saved', S.saved);
  const DO = {
    back: goBack, clear: clearTrip,
    place: (id) => openPlace(byRef(id)), pick: (id) => pick(byRef(id)), cat: (c) => openCat(c), 'cat-there': (c) => { const t = S.done?.to; clearTrip(); openCat(c, { area: t }); },
    go: (id) => { S.from = S.me; S.to = byRef(id); S.stops = []; openRoute(); },
    'clear-recent': () => { const old = S.recent; S.recent = []; keep.set('recent', []); render(); toast('Recent places cleared', { undo: () => { S.recent = old; keep.set('recent', old); render(); } }); },
    'report-at': (id) => { const r = S.reports.find((q) => q.id === id); m.fly(r, 15.8); toast(`${r.title} on ${r.road}`); },
    filter: (k) => { if (k === 'none') S.filter = { open: false, top: false, space: false, sort: S.filter.sort }; else S.filter[k] = !S.filter[k]; render({ top: true }); placeResults(false); }, sort: () => { S.filter.sort = S.filter.sort === 'near' ? 'top' : 'near'; render({ top: true }); placeResults(false); },
    directions: () => { S.to = S.place; if (!S.from || S.from.id === S.to.id) S.from = S.me; S.stops = []; openRoute(); },
    'start-here': () => { S.from = S.place; if (S.to?.id === S.place.id) S.to = null; setFields(); m.start(S.from); if (S.to) openRoute(); else { $('[data-field="to"]').focus(); } },
    save: () => { if (!savedAs(S.place)) { S.saved = [{ ...slim(S.place), list: 'fav' }, ...S.saved]; store(); toast('Saved to Favourites'); } S.saving = !S.saving; render(); },
    'save-to': (l) => { S.saved = S.saved.filter((p) => p.id !== S.place.id); if (l !== 'none') S.saved.unshift({ ...slim(S.place), list: l }); store(); S.saving = false; render(); toast(l === 'none' ? 'Removed from saved' : `Saved to ${LISTS[l]}`); },
    unsave: (id) => { const old = S.saved; S.saved = old.filter((p) => p.id !== id); store(); render(); m.results(S.saved.map(full), { pick: openPlace }); toast('Removed from saved', { undo: () => { S.saved = old; store(); if (S.view === 'saved') { render(); m.results(S.saved.map(full), { pick: openPlace }); } } }); }, list: (k) => { S.savedList = k; render(); },
    share: () => { const p = S.place, [lng, lat] = C.ll(p); copy(`${p.name}, ${p.address || p.area} (${lat.toFixed(5)}, ${lng.toFixed(5)})`, 'Place copied, ready to paste'); }, copy: (t) => copy(t, 'Copied'),
    'share-route': () => { const r = S.routes[S.sel]; copy(`${S.from.name} to ${S.to.name}: ${min(r.time)}, ${km(r.total)} via ${r.via.join(' and ')}. Arriving about ${inSecs(r.time)}.`, 'Route copied, ready to paste'); },
    mode: (k) => { S.mode = k; const t = S.times; compute(); S.times = { ...t, ...S.times }; S.plan = false; render(); drawRoutes(true); }, choose: (i) => choose(+i), steps: () => { S.steps = !S.steps; render(); },
    tolls: () => { S.tolls = !S.tolls; keep.set('tolls', S.tolls); compute(); openRoute({ push: false }); }, leave: () => { S.plan = !S.plan; render(); }, 'leave-at': (i) => { S.leave = +i; render(); },
    stop: (cat) => { const r = S.routes[S.sel], mid = C.pointAt(r.pts, r.cum, r.total * 0.4), b = C.around(cat, { x: mid[0], y: mid[1] }, 4).map((p) => ({ p, d: r.pts.reduce((a, q) => Math.min(a, Math.hypot(q[0] - p.x, q[1] - p.y)), Infinity) })).sort((x, y) => x.d - y.d)[0].p, before = r.time; S.stops = [b]; compute(); openRoute({ push: false }); toast(`Stop added at ${b.name}, +${min(Math.max(60, S.routes[0].time - before))}`); }, unstop: (i) => { S.stops.splice(+i, 1); openRoute({ push: false }); },
    start: () => startDrive(), again: (i) => { const t = S.trips[+i]; S.from = t.from; S.to = t.to; S.stops = []; S.mode = 'drive'; openRoute(); }, rate: () => { S.rated = true; render(); },
    base: (b) => { S.base = b === (colorMode.get() === 'light' ? 'day' : 'night') ? null : b; m.setBase(b); drawLayers(); $(`[data-do="base:${b}"]`).focus(); }, layer: (k) => { m.toggle(k, !m.shown[k]); $(`[data-do="layer:${k}"]`).setAttribute('aria-checked', String(m.shown[k])); }, 'close-popup': () => closePopups(),
    report: (t) => { const p = drive ? { x: drive.p[0], y: drive.p[1] } : S.me, r = { ...report(t, p.x, p.y, 0, 0), x: p.x, y: p.y, id: `r${Date.now()}` }; S.reports.unshift(r); drawReports(); closePopups(); if (S.view === 'explore') render(); toast(`${r.title} reported on ${r.road}. Thank you.`); },
    pref: (k) => { if (k === 'voice') { S.voice = !S.voice; keep.set('voice', S.voice); syncMute(); } else { S.tolls = !S.tolls; keep.set('tolls', S.tolls); if (S.view === 'route') openRoute({ push: false }); } drawAccount(); openAccount(); },
    'sign-out': () => { session.clear(); location.href = colorMode.carry('login.html'); },
    end: () => endDrive(), 'alert-yes': () => drive?.accept?.(), 'alert-no': () => drive?.dismiss?.(), recentre: () => followAgain(),
  };
  const openAccount = () => { const p = $('[data-popup="account"]'); p.hidden = false; $('[data-account]').setAttribute('aria-expanded', 'true'); };
  document.addEventListener('click', (e) => {
    const d = e.target.closest('[data-do]'), g = e.target.closest('[data-go]'), o = e.target.closest('[data-open]'), t = e.target.closest('[data-tool]');
    $('[data-again]') && !e.target.closest('[data-again], .maplibregl-canvas') && $('[data-again]').remove();
    if (d) { const i = d.dataset.do.indexOf(':'), k = i < 0 ? d.dataset.do : d.dataset.do.slice(0, i); return DO[k]?.(i < 0 ? undefined : d.dataset.do.slice(i + 1)); }
    if (g) { e.preventDefault(); if (g.dataset.go === 'explore') return clearTrip(); S.from = S.me; S.to = null; setFields(); if (g.dataset.go === 'saved') return openSaved(); return show('trips'); }
    if (o) return openPopup(o.dataset.open, o.dataset.open === 'layers' ? drawLayers : drawReport);
    if (e.target.closest('[data-account]')) return openPopup('account', drawAccount);
    if (t) { const k = t.dataset.tool; closePopups(); if (k === 'locate') m.fly(S.me, 15.8); if (k === 'tilt') m.tilt(m.map.getPitch() < 20); if (k === 'north') m.map.easeTo({ bearing: 0, pitch: 0 }); if (k === 'in') m.map.zoomIn(); if (k === 'out') m.map.zoomOut(); return; }
    if (!e.target.closest('[data-popup]')) closePopups();
  });
  body.addEventListener('mouseover', (e) => { const r = e.target.closest('[data-id]'); $$('.cat-pin.is-lit').length && S.list.forEach((p) => m.light(p.id, false)); if (r) m.light(r.dataset.id, true); }); body.addEventListener('mouseleave', () => S.list.forEach((p) => m.light(p.id, false)));
  document.addEventListener('keydown', (e) => {
    const typing = /INPUT|TEXTAREA/.test(document.activeElement?.tagName);
    if (e.key === 'Escape') { if (popups.some((p) => !p.hidden)) return closePopups(); if (S.view === 'drive') return; if (!ROOT.includes(S.view)) goBack(); }
    if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === '/' && S.view !== 'drive') { e.preventDefault(); $('[data-field="to"]').focus(); }
  });
  function drawReports() { m.reports(S.reports, (r) => { toast(`${r.title} on ${r.road}${r.slow ? `, about ${r.slow} min slower` : ''}`); }); }

  /* The sheet on a phone: drag the grip, or press it, to make it taller or smaller */
  const SNAP = { peek: () => 120, half: () => Math.round(innerHeight * 0.46), tall: () => Math.round(innerHeight * 0.56), full: () => innerHeight - 148 - 60 };
  function size(k) { S.snap = k; sheet.style.setProperty('--sheet', `${SNAP[k]()}px`); }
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
  const syncMute = () => { const b = $('[data-drive-tool="mute"]'); b.setAttribute('aria-pressed', String(S.voice)); b.innerHTML = icon(S.voice ? 'volume-2' : 'volume-x'); };
  function startDrive(from = 0) {
    const r = S.routes[S.sel]; if (!r) return;
    drive = { r, d: from, v: 0, x: 1, step: 0, said: {}, follow: true, cam: null, t0: Date.now(), secs: 0, prev: performance.now(), alerts: plannedAlerts(r), bearing: null };
    S.rated = false; show('drive', { push: false, focus: false }); syncMute(); $('[data-drive-tool="speed"]').textContent = '×1'; $('[data-drive-tool="overview"]').setAttribute('aria-pressed', 'false');
    m.showRoutes([r], 0); m.lights(false); m.pin(S.to); drawTurn(true); drawBar(true); drawAlert(null);
    say(`${r.steps[0].text}. ${min(r.time)} to ${S.to.name}.`);
    drive.p = C.pointAt(r.pts, r.cum, from); drive.bearing = headingAt(r, from);
    camera(1, true); m.arrow({ x: drive.p[0], y: drive.p[1] }, drive.bearing); cancelAnimationFrame(S.raf); S.raf = requestAnimationFrame(tick);
  }
  const headingAt = (r, d) => { const a = C.pointAt(r.pts, r.cum, Math.max(0, d - 5)), b = C.pointAt(r.pts, r.cum, Math.min(r.total, d + 11)); return (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI; };
  const seg = (d) => { const s = drive.r.seg; let i = drive.si || 0; while (i < s.length - 1 && s[i].end <= d) i++; while (i > 0 && s[i].at > d) i--; drive.si = i; return s[i]; };
  const nextStep = () => { const { r, d } = drive; let i = drive.step; while (i < r.steps.length - 1 && r.steps[i].at <= d + 1) i++; return i; };
  function plannedAlerts(r) {
    const out = [], jam = r.seg.find((s) => s.jam === 2 && s.at > 500);
    out.push({ at: Math.min(260, r.total * 0.12), kind: 'camera' });
    if (jam) out.push({ at: Math.max(320, jam.at - 420), kind: 'jam', road: jam.name });
    else if (r.total > 2500) out.push({ at: r.total * 0.45, kind: 'school' });
    return out.sort((a, b) => a.at - b.at);
  }
  function tick(now) {
    const D = drive; if (!D || S.view !== 'drive') return;
    const dt = Math.min(0.12, (now - D.prev) / 1000); D.prev = now;
    const { r } = D, s = seg(D.d), i = nextStep(), st = r.steps[i], left = st.at - D.d, walk = C.MODES[r.mode].speed;
    // the speed the road allows, less in traffic, and slower into a turn and the end
    let want = walk ? walk : s.limit * [0.97, 0.62, 0.3][s.jam] * (r.mode === 'moto' && s.jam ? 1.35 : 1);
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
    m.map.jumpTo({ center: C.ll(D.p), bearing: c.b, pitch: 60, zoom: c.z, padding: { top: H * tall, bottom: 0, left: 0, right: 0 } });
  }
  function freeCamera() { if (!drive?.follow) return; drive.follow = false; m.map.jumpTo({ padding: { top: 0, bottom: 0, left: 0, right: 0 }, center: m.map.getCenter() }); drawBar(true); }
  function followAgain() { if (!drive) return; drive.follow = true; drive.cam = null; $('[data-drive-tool="overview"]').setAttribute('aria-pressed', 'false'); drawBar(true); }
  function guide(st, left) {                                // what the voice says, and when
    const D = drive, fast = seg(D.d).limit > 70, far = fast ? 800 : 300, close = fast ? 250 : 70; if (st.icon === 'arrive') { if (left < 120 && !D.said.end) { D.said.end = 1; say(`Your destination is ahead, on the ${st.side}.`); } return; }
    if (left < close && !D.said.now) { D.said.now = D.said.soon = 1; say(st.text); } else if (left < far && left > close + 60 && !D.said.soon) { D.said.soon = 1; say(`In ${near(left)} metres, ${st.text[0].toLowerCase()}${st.text.slice(1)}`); }
  }
  let turnKey = '';
  function drawTurn(all) {
    const D = drive, i = nextStep(), st = D.r.steps[i], then = D.r.steps[i + 1], left = Math.max(0, st.at - D.d), dist = left < 995 ? `${left < 25 ? 'Now' : `${Math.round(left / 10) * 10}`}` : (left / 1000).toFixed(1), unit = left < 25 ? '' : left < 995 ? 'm' : 'km', lanes = st.lanes > 1 && left < 420;
    const key = `${i}|${lanes}`; if (all || key !== turnKey) { turnKey = key;
      const lane = (n) => Array.from({ length: n }, (_, k) => { const on = st.side === 'left' ? k === 0 : st.side === 'right' ? k === n - 1 : true; return `<span class="lane ${on ? 'is-on' : ''}">${turnIcon(on ? st : { icon: 'straight' }, 'size-6')}</span>`; }).join('');
      $('[data-turn]').innerHTML = `<div class="flex items-center gap-4 p-4 pr-5">${turnIcon(st, 'size-14')}<div class="min-w-0"><p class="turn-dist"><span data-left></span><span class="ml-1.5 text-2xl" data-unit></span></p><p class="mt-1.5 text-[17px] leading-snug font-medium text-pretty">${st.icon === 'arrive' ? esc(S.to.name) : st.icon === 'straight' || st.icon === 'roundabout' ? esc(st.text) : esc(st.road || st.text)}</p></div></div>
        ${lanes ? `<div class="flex gap-1 px-4 pb-3" aria-hidden="true">${lane(st.lanes)}</div>` : ''}${then && then.at - st.at < 260 && st.icon !== 'arrive' ? `<p class="flex items-center gap-2.5 bg-black/20 px-4 py-2 text-sm font-medium text-white/85">Then ${turnIcon(then, 'size-5')}<span class="truncate">${esc(then.icon === 'arrive' ? 'arrive' : then.road)}</span></p>` : ''}`; }
    $('[data-left]').textContent = dist; $('[data-unit]').textContent = unit;
    const s = seg(D.d), n = $('[data-street]'); if (n.textContent !== s.name) { n.textContent = s.name; n.hidden = !s.name; }
  }
  let barAt = 0;
  function drawBar(all) {
    const D = drive, now = performance.now(), s = seg(D.d); if (!all && now - barAt < 240) return; barAt = now;
    const done = D.d / D.r.total; let left = 0; for (const q of D.r.seg) if (q.end > D.d) left += q.secs * (q.at >= D.d ? 1 : (q.end - D.d) / (q.end - q.at)); D.left = left;
    const over = D.v > s.limit + 4;
    if (all || !$('[data-eta]')) $('[data-bar]').innerHTML = `<div class="flex items-center gap-4 p-3 pl-5"><div class="min-w-0 flex-1"><p class="text-2xl leading-none font-semibold tracking-[-0.01em] tabular-nums [font-stretch:112%]" data-eta></p><p class="mt-1.5 truncate text-sm text-ice/70 tabular-nums" data-rest></p></div>${D.follow ? '' : `<button type="button" class="btn btn-primary btn-lg px-4" data-do="recentre">${icon('navigation', 'size-[18px]')}Re-centre</button>`}<button type="button" class="btn btn-danger btn-lg px-5" data-do="end">End</button></div><div class="px-5 pb-3"><div class="relative h-1.5"><div class="absolute inset-0 opacity-90">${flow(D.r)}</div><i class="absolute inset-y-0 left-0 rounded-full bg-hull ring-1 ring-ice/15" data-done></i><b class="absolute top-1/2 size-3.5 -translate-1/2 rounded-full border-[3px] border-white bg-sea shadow" data-dot></b></div></div>`;
    $('[data-eta]').textContent = min(left); $('[data-rest]').textContent = `${km(D.r.total - D.d)}, arrive ${inSecs(left)}`; $('[data-done]').style.width = $('[data-dot]').style.left = `${(done * 100).toFixed(2)}%`;
    $('[data-speed]').innerHTML = `<div class="speed-now" data-over="${over}"><span class="text-[1.75rem] leading-none font-semibold tabular-nums [font-stretch:112%]">${Math.round(D.v)}</span><span class="mt-1 text-xs text-ice/60">km/h</span></div>${C.MODES[D.r.mode].speed ? '' : `<div class="speed-limit" aria-label="Speed limit ${s.limit}">${s.limit}</div>`}`;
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
    if (a.kind === 'camera') { drawAlert({ tone: 'info', icon: 'gauge', title: 'Speed camera ahead', text: `Keep to ${seg(D.d).limit} km/h` }); say('Speed camera ahead.'); return hold(6000); }
    if (a.kind === 'school') { drawAlert({ tone: 'warn', icon: 'footprints', title: 'School zone ahead', text: 'Slow down and watch for children' }); say('School zone ahead.'); return hold(6000); }
    // heavy traffic ahead: look for a way round from here
    // (the demo lets the jam grow: from here its streets take 2.6 times as long, as after an accident)
    const here = { x: D.p[0], y: D.p[1] }, rest = D.r.seg.reduce((t, q) => t + (q.end > D.d ? q.secs * (q.jam === 2 ? 2.6 : 1) : 0), 0), alt = C.plan(here, S.to, { mode: S.mode, tolls: S.tolls, rush: rushNow(), max: 3 }).map((q) => ({ q, t: q.seg.reduce((t, s) => t + s.secs * (s.jam === 2 ? 2.6 : 1), 0) })).filter((o) => o.q.mix[2] < D.r.mix[2] * 0.7).sort((x, y) => x.t - y.t)[0], saves = alt ? rest - alt.t : 0;
    if (alt && saves > 50) {
      drawAlert({ tone: 'warn', icon: 'route', title: `Save ${min(saves)} on another way`, text: `Goes round the jam on ${a.road || 'your route'}`, yes: true }); say('Heavy traffic ahead. There is a faster way.'); hold(14000);
      D.dismiss = () => { D.until = 0; drawAlert(null); D.accept = D.dismiss = null; };
      D.accept = () => { const secs = D.secs, x = D.x; S.routes = [alt.q]; S.sel = 0; const v = D.v, b = D.bearing; drive = { ...D, r: alt.q, d: 0, step: 0, said: {}, si: 0, alerts: [], until: 0, accept: null, dismiss: null, secs, x, v, bearing: b, bonus: (D.bonus || 0) + D.d }; drawAlert(null); m.showRoutes([alt.q], 0); drawTurn(true); drawBar(true); toast('Route changed'); say('Route changed.'); };
    } else { drawAlert({ tone: 'warn', icon: 'car-front', title: 'Heavy traffic ahead', text: `On ${a.road || 'your route'}. Still the best way.` }); hold(7000); }
  }
  function leaveDrive() { cancelAnimationFrame(S.raf); try { speechSynthesis?.cancel(); } catch {} m.hideArrow(); m.lights(true); drawAlert(null); m.map.jumpTo({ padding: { top: 0, bottom: 0, left: 0, right: 0 } }); }
  function endDrive() { drive = null; leaveDrive(); S.view = 'explore'; openRoute({ push: false, draw: false }); toast('Navigation ended'); }
  function arrive() {
    const D = drive; drive = null; say('You have arrived.'); leaveDrive(); S.done = { route: D.r, to: S.to, secs: Math.max(60, D.secs) };
    S.trips ||= sampleTrips(); S.trips.unshift({ from: S.from, to: S.to, t: new Date(D.t0), route: D.r, secs: D.secs }); S.me = { ...S.me, x: D.p[0], y: D.p[1] }; S.view = 'explore';
    show('arrived', { push: false }); m.showRoutes([D.r], 0); m.pin(S.to); m.fit(D.r.pts.map((p) => ({ x: p[0], y: p[1] })), { extra: 64 });
  }
  $$('[data-drive-tool]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.driveTool; if (!drive) return;
    if (k === 'mute') { S.voice = !S.voice; keep.set('voice', S.voice); syncMute(); if (!S.voice) try { speechSynthesis.cancel(); } catch {} }
    if (k === 'speed') { drive.x = { 1: 2, 2: 4, 4: 8, 8: 1 }[drive.x]; b.textContent = `×${drive.x}`; }
    if (k === 'overview') { if (drive.follow) { freeCamera(); b.setAttribute('aria-pressed', 'true'); m.fit(drive.r.pts.filter((_, i) => i % 4 === 0).map((p) => ({ x: p[0], y: p[1] })), { extra: 60 }); } else followAgain(); }
  }));

  /* ── Start ──────────────────────────────────────────────────────────────── */
  const who = session.get(); S.demo = !who || who.demo; S.fullName = S.demo ? 'Demo driver' : who.user; S.user = S.demo ? '' : who.user.split(/[ .@_]/)[0].replace(/^./, (c) => c.toUpperCase()); S.initials = S.fullName.split(/[ ._]/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  $('[data-initials]').textContent = S.initials; $('[data-user]').textContent = S.demo ? 'Demo' : S.user;
  // Each screen's address opens it with something in it, so any screen can be shown or shared on its own
  function open(view) {
    const to = named('Stadium Seri Arah');
    if (view === 'results') return openCat('petrol'); if (view === 'place') return openPlace(named('Menara Arah')); if (view === 'saved') return openSaved(); if (view === 'trips') return show('trips');
    if (view === 'search') { clearTrip(); return $('[data-field="to"]').focus(); }
    if (view === 'layers') { clearTrip(); return openPopup('layers', drawLayers); }
    if (['route', 'drive', 'arrived'].includes(view)) { S.from = S.me; S.to = view === 'route' ? to : named('Pantai Senja'); openRoute({ draw: view === 'route' }); if (view === 'drive') startDrive(); if (view === 'arrived') { startDrive(); drive.d = drive.r.total - 1; drive.secs = drive.r.time; } return; }
    clearTrip();
  }
  const first = location.hash.slice(1) || 'explore';
  setFields(); show(ROOT.includes(first) ? first : 'explore', { push: false, focus: false });
  // The published prototype reloads when a new version goes out: the trip you had planned comes back
  const hot = window.claude?.hot; hot?.snapshot?.(() => ({ from: S.from && slim(S.from), to: S.to && slim(S.to), mode: S.mode }));
  const begin = (d) => { if (d?.to) { S.mode = d.mode; S.from = d.from?.id === 'me' ? S.me : d.from; S.to = d.to; openRoute(); } else open(first); };
  m.ready.then(() => { m.you(S.me); drawReports(); scale(); if (hot?.ready) hot.ready(begin); else begin(hot?.data); $('[data-loading]').style.opacity = 0; setTimeout(() => $('[data-loading]').remove(), 500); window.ARAH.ready = true; });
  addEventListener('hashchange', () => { const v = location.hash.slice(1); if (v && v !== S.view && (V[v] || v === 'layers')) open(v); });
  window.ARAH.home = { S, m, open, get drive() { return drive; } };
})();
