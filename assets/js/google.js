// @ts-check
/// <reference types="google.maps" />
/* ──────────────────────────────────────────────────────────────────────────
   ARAH on Google Maps

   The same two things the example map offers, answered by Google:
     ARAH.google.createMap(element, options)   the same calls as ARAH.createMap in map.js
     ARAH.google.data                          search, details, around, identify, plan and later, as promises
   home.js uses whichever is on, so every screen is the same on both.

   Points stay { x, y } in metres from a fixed origin in Cyberjaya (ARAH.city.ll and xy turn them into
   [lng, lat] and back), so distances and routes work the same way on both maps.

   Uses: Maps JavaScript API (a 3D "vector" map, advanced markers, traffic and transit layers), Places API (New),
   Routes API and Geocoding API. What Google does not offer is not made up: no speed limits, no free parking bays,
   no reports from other drivers.

   Written to work with Google's free Maps Demo Key too (100 requests a day for each service, no photos or reviews):
   it asks only when a screen needs an answer, keeps the answers for the visit, and when a key may not have some
   detail it asks again without it (see TIERS).

   Angular mapping: GoogleMapService and GoogleDataService, chosen over the demo ones by a provider in app.config.ts.
   ────────────────────────────────────────────────────────────────────────── */
(() => {
  const A = /** @type {any} */ (window).ARAH, C = A.city, CFG = /** @type {any} */ (window).ARAH_CONFIG || {};
  const KEY = 'arah.googleKey';
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** @param {{x:number,y:number}} p @returns {google.maps.LatLngLiteral} */
  const at = (p) => { const [lng, lat] = C.ll(p); return { lat, lng }; };
  /** @param {google.maps.LatLng | google.maps.LatLngLiteral | google.maps.LatLngAltitude} g @returns {{x:number,y:number}} */
  const xy = (g) => { const j = /** @type {any} */ (g); return C.xy([typeof j.lng === 'function' ? j.lng() : j.lng, typeof j.lat === 'function' ? j.lat() : j.lat]); };

  /* ── The key, and loading Google Maps ───────────────────────────────────── */
  // claude.ai shows the prototype in a frame that cannot load anything from Google
  const sealed = /(^|\.)(claudeusercontent\.com|claude\.ai|frame\.localhost)$/.test(location.hostname);
  const key = () => { try { return localStorage.getItem(KEY) || CFG.googleKey || ''; } catch { return CFG.googleKey || ''; } };
  const setKey = (/** @type {string} */ v) => { try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); return true; } catch { return false; } };
  function load() {
    return new Promise((ok, no) => {
      const w = /** @type {any} */ (window), done = (/** @type {string} */ why) => no(new Error(why));
      w.gm_authFailure = () => w.dispatchEvent(new CustomEvent('arah:google-failed'));   // Google calls this when it refuses the key
      w.__arahGoogle = () => ok(true);
      const s = document.createElement('script');
      s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key())}&v=weekly&loading=async&callback=__arahGoogle&libraries=maps,marker,places,routes`;
      s.onerror = () => done('offline'); document.head.append(s); setTimeout(() => done('offline'), 12000);
    });
  }

  /* ── The map ────────────────────────────────────────────────────────────── */
  const SEA = '#026BE3', CYAN = '#00CCFF';
  const LOOK = { night: { a: SEA, b: CYAN, edge: '#04101F', alt: '#6C88AE', jam: ['', '#FBBF24', '#F8615F'], done: '#5F7898' }, day: { a: '#00338F', b: SEA, edge: '#FFFFFF', alt: '#93A9C4', jam: ['', '#F59E0B', '#DC2626'], done: '#8FA3BB' } };
  const mix = (/** @type {string} */ a, /** @type {string} */ b, /** @type {number} */ t) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
  const el = (/** @type {string} */ cls, html = '', tag = 'div') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };
  // The demo map counts zoom in 512 px tiles, Google in 256 px ones: Google's number is one higher for the same view
  const Z = 1;

  /** @param {HTMLElement} box @param {any} options */
  function createMap(box, { base = 'night', pad = () => ({ top: 0, right: 0, bottom: 0, left: 0 }), on = /** @type {any} */ ({}) } = {}) {
    const G = google.maps, start = CFG.start || { lat: 2.9254, lng: 101.6613 };
    /** @type {google.maps.Map} */ let map;
    let now = base, tone = base === 'day' ? 'day' : 'night';
    const shown = { traffic: true, transit: false, reports: true };
    const traffic = new G.TrafficLayer(), transit = new G.TransitLayer();
    /** Everything drawn on the map, so it can move to the new one when day turns to night @type {Set<any>} */ const drawn = new Set();
    const put = (/** @type {any} */ o) => { drawn.add(o); if (o.setMap) o.setMap(map); else o.map = map; return o; };
    const off = (/** @type {any} */ o) => { if (!o) return; drawn.delete(o); if (o.setMap) o.setMap(null); else o.map = null; };

    // Google sets night or day when a map is made, so each has a map of its own and the drawings move across
    let dragged = false;
    function make(/** @type {any} */ cam) {
      const host = el('absolute inset-0'); box.append(host);
      const m = new G.Map(host, {
        center: start, zoom: 14.6, ...cam, mapId: CFG.googleMapId || G.Map.DEMO_MAP_ID, renderingType: 'VECTOR', colorScheme: tone === 'day' ? 'LIGHT' : 'DARK', mapTypeId: now === 'satellite' ? 'hybrid' : 'roadmap',
        disableDefaultUI: true, clickableIcons: true, gestureHandling: 'greedy', headingInteractionEnabled: true, tiltInteractionEnabled: true, isFractionalZoomEnabled: true, minZoom: 6, backgroundColor: tone === 'day' ? '#EFF4F8' : '#0B1726',
      });
      m.addListener('click', (/** @type {google.maps.MapMouseEvent | google.maps.IconMouseEvent} */ e) => { if ('placeId' in e && e.placeId) { e.stop(); return on.placeId?.(e.placeId); } if (e.latLng) on.point?.(xy(e.latLng)); });
      m.addListener('dragstart', () => { dragged = true; on.drag?.(); });
      m.addListener('idle', () => { on.move?.(); if (dragged) { dragged = false; on.moved?.(); } });
      for (const ev of ['zoom_changed', 'heading_changed', 'tilt_changed']) m.addListener(ev, () => on.move?.());
      const old = box.querySelectorAll(':scope > div'); if (old.length > 1) setTimeout(() => old[0].remove(), 400);
      return m;
    }
    map = make({}); box.dataset.base = now; box.dataset.google = '';
    const ready = new Promise((ok) => { G.event.addListenerOnce(map, 'tilesloaded', () => ok(true)); setTimeout(() => ok(true), 6000); }).then(() => { if (box.querySelector('.gm-err-container')) window.dispatchEvent(new CustomEvent('arah:google-failed')); api.toggle('traffic', shown.traffic); });

    const camera = () => ({ center: map.getCenter()?.toJSON() || start, zoom: map.getZoom() || 14, heading: map.getHeading() || 0, tilt: map.getTilt() || 0 });
    let anim = 0;
    /** Glide the camera @param {google.maps.CameraOptions} to */
    function glide(to, ms = 1000) {
      cancelAnimationFrame(anim); const a = camera(), c = /** @type {google.maps.LatLngLiteral} */ (to.center || a.center), turn = ((((to.heading ?? a.heading) - a.heading + 540) % 360) + 360) % 360 - 180, t0 = performance.now();
      const far = Math.hypot(c.lat - a.center.lat, c.lng - a.center.lng) * 2 ** a.zoom > 900;   // a long way: pull back a little on the way
      const step = (/** @type {number} */ t) => {
        const k = still ? 1 : Math.min(1, (t - t0) / ms), e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2, z = a.zoom + ((to.zoom ?? a.zoom) - a.zoom) * e - (far ? Math.sin(Math.PI * k) * 1.2 : 0);
        map.moveCamera({ center: { lat: a.center.lat + (c.lat - a.center.lat) * e, lng: a.center.lng + (c.lng - a.center.lng) * e }, zoom: z, heading: a.heading + turn * e, tilt: a.tilt + ((to.tilt ?? a.tilt) - a.tilt) * e });
        if (k < 1) anim = requestAnimationFrame(step);
      };
      anim = requestAnimationFrame(step);
    }
    const mpp = (z = map.getZoom() || 14) => (156543.034 * Math.cos((start.lat * Math.PI) / 180)) / 2 ** z;

    function setBase(/** @type {string} */ b) {
      if (b === now) return; const want = b === 'satellite' ? tone : b, swap = want !== tone; now = b; tone = want; box.dataset.base = b;
      if (!swap) { map.setMapTypeId(b === 'satellite' ? 'hybrid' : 'roadmap'); return; }
      map = make(camera()); drawn.forEach((o) => { if (o.setMap) o.setMap(map); else o.map = map; });
      if (route) showRoutes(route.all, route.i);
    }

    /* Markers: the same elements as on the demo map */
    /** @param {HTMLElement} content @param {any} p @param {any} [o] */
    const mark = (content, p, { middle = true, z = 1, tap = null, title = '' } = {}) => {
      const m = new G.marker.AdvancedMarkerElement({ position: at(p), content, zIndex: z, title, gmpClickable: !!tap, ...(middle ? { anchorTop: '-50%' } : {}) });
      if (tap) m.addEventListener('gmp-click', /** @type {any} */ (tap)); return put(m);
    };
    /** @type {Record<string, any>} */ const M = {}; const drop = (/** @type {string} */ k) => { off(M[k]); delete M[k]; };
    /** @type {any[]} */ let res = [];
    /** @type {any[]} */ let rep = [];
    /** @type {any} */ let way = null;
    const far = () => rep.forEach(({ r, e }) => e.classList.toggle('is-far', !!way && !way.pts.some((/** @type {any} */ q) => Math.hypot(q[0] - r.x, q[1] - r.y) < 90)));

    /* Routes: an edge, then the line in short pieces, so it can run from Sea Blue to Electric Cyan and show the slow parts */
    /** @type {any} */ let route = null; let raf = 0;
    const gone = () => { cancelAnimationFrame(raf); if (!route) return; [...route.alt, route.edge, ...route.line, route.past].forEach(off); route = null; };
    /** @param {any[]} all */
    function showRoutes(all, i = 0, { draw = false } = {}) {
      gone(); const r = all[i], L = LOOK[/** @type {'night'|'day'} */ (tone)], path = (/** @type {any[]} */ pts) => pts.map((q) => at({ x: q[0], y: q[1] }));
      const line = (/** @type {any[]} */ pts, /** @type {google.maps.PolylineOptions} */ o) => new G.Polyline({ path: path(pts), clickable: false, ...o });
      const alt = all.map((q, k) => { if (k === i) return null; const l = line(q.pts, { strokeColor: L.alt, strokeWeight: 7, strokeOpacity: 0.9, zIndex: 1, clickable: true }); l.addListener('click', () => on.alt?.(k)); return put(l); }).filter(Boolean);
      const edge = put(line(r.pts, { strokeColor: L.edge, strokeWeight: 13, strokeOpacity: 0.9, zIndex: 2 }));
      // cut where the traffic changes, and often enough for the colour to run smoothly
      const cuts = new Set([0, r.total]); r.seg.forEach((/** @type {any} */ s) => { cuts.add(s.at); cuts.add(s.end); }); for (let k = 1; k < 28; k++) cuts.add((r.total * k) / 28);
      const ds = [...cuts].sort((a, b) => a - b).filter((d, k, l) => !k || d - l[k - 1] > 1);
      const pieces = ds.slice(1).map((b, k) => { const a = ds[k], m = (a + b) / 2, s = r.seg.find((/** @type {any} */ q) => m >= q.at && m <= q.end), pts = [C.pointAt(r.pts, r.cum, a), ...r.pts.filter((/** @type {any} */ _, /** @type {number} */ n) => r.cum[n] > a + 0.5 && r.cum[n] < b - 0.5), C.pointAt(r.pts, r.cum, b)]; return line(pts, { strokeColor: s?.jam ? L.jam[s.jam] : mix(L.a, L.b, m / r.total), strokeWeight: 8, strokeOpacity: 1, zIndex: 3 }); });
      const past = line([r.pts[0]], { strokeColor: L.done, strokeWeight: 8, strokeOpacity: 1, zIndex: 4 });
      route = { all, i, alt, edge, line: pieces, past, r }; put(past);
      if (!draw || still) { pieces.forEach(put); return; }
      let n = 0; const t0 = performance.now(), step = (/** @type {number} */ t) => { const to = Math.ceil(Math.min(1, (t - t0) / 700) * pieces.length); while (n < to) put(pieces[n++]); if (n < pieces.length) raf = requestAnimationFrame(step); }; raf = requestAnimationFrame(step);
    }
    let doneAt = -99;
    const api = {
      live: true, ready, setBase, resize() {}, showRoutes, clearRoutes: gone, get base() { return now; }, shown, layers: { traffic: ['Live traffic', 'Clear, slow and jammed roads'], transit: ['Public transport', 'Rail and bus lines'], reports: ['Reports', 'What you report on the road'] },
      driven(/** @type {any} */ r, /** @type {number} */ d) { if (!route || Math.abs(d - doneAt) < 4) return; doneAt = d; route.past.setPath([...r.pts.filter((/** @type {any} */ _, /** @type {number} */ n) => r.cum[n] < d), C.pointAt(r.pts, r.cum, d)].map((q) => at({ x: q[0], y: q[1] }))); },
      toggle(/** @type {'traffic'|'transit'|'reports'} */ k, /** @type {boolean} */ v) { shown[k] = v; const l = k === 'traffic' ? traffic : k === 'transit' ? transit : null; if (l) { if (v) put(l); else off(l); } if (k === 'reports') box.classList.toggle('no-reports', !v); },
      lights() {}, focus() {},
      you(/** @type {any} */ p) { if (M.you) M.you.position = at(p); else M.you = mark(el('you-dot', '<i></i><b></b>'), p, { z: 6 }); }, hideYou() { drop('you'); },
      start(/** @type {any} */ p) { drop('start'); if (p) M.start = mark(el('start-dot'), p, { z: 5 }); },
      pin(/** @type {any} */ p) { drop('pin'); if (p) M.pin = mark(el(`map-pin${still ? '' : ' map-pin-drop'}`, A.pinSvg('w-10')), p, { middle: false, z: 7 }); },
      results(/** @type {any[]} */ list, /** @type {any} */ { hover, pick } = {}) {
        res.forEach((r) => off(r.m));
        res = list.map((p) => { const c = A.CAT_COLOR[p.cat] || A.CAT_COLOR.pin, e = el('cat-pin', `${A.icon(C.CATS[p.cat]?.icon || 'map-pin', 'size-4')}<span></span>`); /** @type {HTMLElement} */ (e.lastElementChild).textContent = p.name; e.style.setProperty('--cat', c[0]); e.style.setProperty('--cat-day', c[1]);
          e.addEventListener('mouseenter', () => hover?.(p.id, true)); e.addEventListener('mouseleave', () => hover?.(p.id, false)); return { p, e, m: mark(e, p, { z: 4, title: p.name, tap: () => pick?.(p) }) }; });
      },
      light(/** @type {string} */ id, /** @type {boolean} */ v) { res.forEach((r) => { if (r.p.id === id) { r.e.classList.toggle('is-lit', v); r.m.zIndex = v ? 8 : 4; } }); },
      reports(/** @type {any[]} */ list, /** @type {any} */ pick) { rep.forEach((o) => off(o.m)); rep = list.map((r) => { const e = el('report-pin', A.icon(r.icon, 'size-4')); e.dataset.tone = r.tone; return { r, e, m: mark(e, r, { z: 3, title: r.title, tap: () => pick?.(r) }) }; }); far(); },
      onRoute(/** @type {any} */ r) { way = r || null; far(); },
      arrow(/** @type {any} */ p, /** @type {number} */ bearing) { if (!M.arrow) { M.arrow = mark(el('nav-marker', A.arrowSvg), p, { z: 9 }); } else M.arrow.position = at(p); /** @type {HTMLElement} */ (M.arrow.content).firstElementChild?.setAttribute('style', `transform: rotateX(${map.getTilt() || 0}deg) rotateZ(${bearing - (map.getHeading() || 0)}deg)`); }, hideArrow() { drop('arrow'); },
      fly(/** @type {any} */ p, zoom = 15.6) { const q = pad(), z = zoom + Z, k = mpp(z); glide({ center: at({ x: p.x - ((q.left - q.right) / 2) * k, y: p.y + ((q.top - q.bottom) / 2) * k }), zoom: z, tilt: 0, heading: 0 }, 1200); },
      fit(/** @type {any[]} */ points, { max = 16, extra = 48 } = {}) {
        const q = pad(), w = box.clientWidth, h = box.clientHeight, xs = points.map((p) => p.x), ys = points.map((p) => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
        const e = Math.max(12, Math.min(extra, w * 0.14, h * 0.16)), W = Math.max(40, w - q.left - q.right - 2 * e), H = Math.max(40, h - q.top - q.bottom - 2 * e), k = Math.max((x1 - x0) / W, (y1 - y0) / H, mpp(max + Z)), z = Math.log2((156543.034 * Math.cos((start.lat * Math.PI) / 180)) / k);
        glide({ center: at({ x: (x0 + x1) / 2 - ((q.left - q.right) / 2) * k, y: (y0 + y1) / 2 + ((q.top - q.bottom) / 2) * k }), zoom: z, tilt: 0, heading: 0 }, 1000);
      },
      centre() { return xy(map.getCenter() || start); },
      zoom: () => (map.getZoom() || 14) - Z, zoomBy(/** @type {number} */ n) { glide({ zoom: (map.getZoom() || 14) + n }, 260); }, north() { glide({ heading: 0, tilt: 0 }, 500); },
      state: () => ({ bearing: map.getHeading() || 0, pitch: map.getTilt() || 0, mpp: mpp() }),
      tilt(/** @type {boolean} */ v) { glide({ tilt: v ? 55 : 0, zoom: v ? Math.max(map.getZoom() || 14, 16.6) : map.getZoom() }, 800); },
      // Following the drive: the car sits low on the screen, so more of the road ahead shows
      chase(/** @type {any} */ { p, bearing, pitch, zoom, top }) { cancelAnimationFrame(anim); const k = mpp(zoom + Z), ahead = (top / 2) * k * 1.5, a = (bearing * Math.PI) / 180; map.moveCamera({ center: at({ x: p.x + Math.sin(a) * ahead, y: p.y + Math.cos(a) * ahead }), zoom: zoom + Z, heading: bearing, tilt: pitch }); },
      release() { cancelAnimationFrame(anim); },
    };
    return api;
  }

  /* ── Places ─────────────────────────────────────────────────────────────── */
  // ARAH's kinds of places in Google's words
  const TYPES = { petrol: ['gas_station'], food: ['restaurant', 'cafe', 'meal_takeaway', 'bakery'], parking: ['parking'], ev: ['electric_vehicle_charging_station'], hotel: ['lodging'], health: ['hospital', 'doctor', 'pharmacy', 'dentist'], bank: ['bank', 'atm'], surau: ['mosque'], shop: ['shopping_mall', 'supermarket', 'convenience_store'], fun: ['tourist_attraction', 'park', 'museum'], station: ['train_station', 'light_rail_station', 'subway_station', 'transit_station'] };
  const LISTED = ['id', 'displayName', 'location', 'shortFormattedAddress', 'types', 'primaryTypeDisplayName', 'rating', 'userRatingCount', 'regularOpeningHours', 'utcOffsetMinutes'];
  const FULL = [...LISTED, 'formattedAddress', 'nationalPhoneNumber', 'priceLevel', 'photos', 'googleMapsURI'];
  // What a key may not have: first without what people wrote and took (ratings, photos), then without hours and phone too
  const TIERS = [[], ['rating', 'userRatingCount', 'photos'], ['rating', 'userRatingCount', 'photos', 'regularOpeningHours', 'utcOffsetMinutes', 'nationalPhoneNumber', 'priceLevel', 'evChargeOptions', 'primaryTypeDisplayName']];
  let tier = 0, way = 0;
  const text = (/** @type {any} */ e) => String(e?.message || e), full = (/** @type {any} */ e) => /quota|RESOURCE_EXHAUSTED|OVER_QUERY|429|RATE_LIMIT/i.test(text(e));
  /** @template T @param {string[]} fields @param {(f: string[]) => Promise<T>} run @returns {Promise<T>} */
  async function ask(fields, run) {
    /** @type {any} */ let first;
    for (let t = tier; t < TIERS.length; t++) try { const r = await run(fields.filter((f) => !TIERS[t].includes(f))); tier = t; return r; } catch (e) { first ||= e; if (full(e)) throw e; }
    throw first;
  }
  /** What went wrong, in words that say what to do @param {any} e @param {string} service */
  const why = (e, service) => (full(e) ? 'Google’s daily limit for this key is reached. It starts again tomorrow.' : /PERMISSION|DENIED|not been used|not enabled|disabled|not authorized|blocked|403|ApiNotActivated/i.test(text(e)) ? `This Google key can’t use ${service} yet. Turn it on in Google Cloud, under APIs.` : 'Google Maps didn’t answer. Check your connection and try again.');
  /** @param {string[] | undefined} types */
  const kind = (types = []) => (Object.entries(TYPES).find(([, l]) => l.some((t) => types.includes(t))) || ['pin'])[0];
  /** Open now, and until when, from the week's hours in the place's own time @param {google.maps.places.Place} g */
  function hours(g) {
    const list = g.regularOpeningHours?.periods; if (!list?.length) return null;
    if (!list[0].close) return { open: true, text: 'Open 24 hours' };
    const W = 7 * 1440, d = new Date(Date.now() + (g.utcOffsetMinutes ?? 480) * 6e4), now = d.getUTCDay() * 1440 + d.getUTCHours() * 60 + d.getUTCMinutes();
    const mins = (/** @type {google.maps.places.OpeningHoursPoint} */ q) => q.day * 1440 + q.hour * 60 + q.minute, clock = (/** @type {number} */ m) => { const h = Math.floor(m / 60) % 24, r = m % 60; return `${h % 12 || 12}${r ? `:${String(r).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`; };
    for (const q of list) { if (!q.close) continue; const a = mins(q.open), b = mins(q.close), long = (b - a + W) % W, since = (now - a + W) % W; if (since < long) return { open: true, text: `Open until ${clock(b)}` }; }
    const next = list.map((q) => mins(q.open)).sort((a, b) => ((a - now + W) % W) - ((b - now + W) % W))[0]; return { open: false, text: `Closed, opens ${clock(next)}` };
  }

  /** A Google place in ARAH's shape @param {google.maps.places.Place} g @param {string} [cat] */
  function place(g, cat) {
    const p = /** @type {any} */ ({ id: g.id, kind: 'place', cat: cat || kind(g.types), name: g.displayName || 'Place', one: g.primaryTypeDisplayName || 'Place', address: g.formattedAddress || g.shortFormattedAddress || '', area: (g.shortFormattedAddress || '').split(', ').slice(-1)[0], rating: g.rating || 0, reviews: g.userRatingCount || 0, ...(g.location ? xy(g.location) : {}) });
    p.road = (g.shortFormattedAddress || '').split(', ')[0];
    if (g.nationalPhoneNumber) p.phone = g.nationalPhoneNumber; if (g.googleMapsURI) p.link = g.googleMapsURI;
    const cost = g.priceLevel ? { INEXPENSIVE: 1, MODERATE: 2, EXPENSIVE: 3, VERY_EXPENSIVE: 3 }[String(g.priceLevel)] : 0; if (cost) p.price = Array(cost).fill('RM').join(' ');
    const now = hours(g); if (now) p.open = now;
    const ev = g.evChargeOptions?.connectorAggregations; if (ev?.length && ev.some((c) => c.availableCount !== null)) { p.bays = ev.reduce((n, c) => n + c.count, 0); p.free = ev.reduce((n, c) => n + (c.availableCount || 0), 0); p.kw = Math.round(Math.max(...ev.map((c) => c.maxChargeRateKw || 0))); }
    const ph = g.photos?.[0]; if (ph) p.photo = { url: ph.getURI({ maxWidth: 800 }), by: ph.authorAttributions?.[0]?.displayName || '', link: ph.authorAttributions?.[0]?.uri || '' };
    return p;
  }
  /** @type {google.maps.places.AutocompleteSessionToken | null} */ let token = null;
  /** @type {Map<string, google.maps.places.PlacePrediction>} */ const guesses = new Map(); /** @type {Map<string, any>} */ const known = new Map();
  /** @type {Map<string, any[]>} */ const asked = new Map();

  /** @param {string} words @param {any} near */
  async function search(words, near) {
    const k = words.toLowerCase(); if (asked.has(k)) return asked.get(k);
    const { AutocompleteSuggestion, AutocompleteSessionToken } = google.maps.places; token ||= new AutocompleteSessionToken();
    const { suggestions } = await AutocompleteSuggestion.fetchAutocompleteSuggestions({ input: words, sessionToken: token, origin: at(near), locationBias: { center: at(near), radius: 30000 }, includedRegionCodes: ['my'], language: 'en' });
    const out = suggestions.flatMap(({ placePrediction: q }) => { if (!q) return []; guesses.set(q.placeId, q); return [{ id: q.placeId, kind: 'place', cat: kind(q.types), name: q.mainText?.text || q.text.text, address: q.secondaryText?.text || '', one: '', area: q.secondaryText?.text || '', d: q.distanceMeters ?? undefined, guess: true }]; });
    asked.set(k, out); return out;
  }
  /** Everything about one place, by its Google ID @param {string} id */
  async function details(id) {
    if (known.get(id)) return known.get(id);
    const g = guesses.get(id)?.toPlace() || new google.maps.places.Place({ id }); await ask(FULL, (fields) => g.fetchFields({ fields })); token = null;
    const p = { ...place(g), whole: true }; known.set(id, p); return p;
  }
  /** @param {keyof typeof TYPES} cat @param {any} near */
  async function around(cat, near) {
    const { places } = await ask(cat === 'ev' ? [...LISTED, 'evChargeOptions'] : LISTED, (fields) => google.maps.places.Place.searchNearby({ fields, locationRestriction: { center: at(near), radius: 6000 }, includedTypes: TYPES[cat], maxResultCount: 20, rankPreference: 'DISTANCE', language: 'en' }));
    return places.map((g) => place(g, cat)).map((p) => ({ ...p, d: C.dist(p, near) })).sort((a, b) => a.d - b.d);
  }
  /** What is at a point on the map: its road and address. A pin always works, also when the address does not come @param {any} p */
  async function identify(p) {
    const { lat, lng } = at(p), pin = { id: `pin-${Math.round(p.x)}-${Math.round(p.y)}`, kind: 'pin', cat: 'pin', name: 'Dropped pin', one: 'Dropped pin', x: p.x, y: p.y, road: '', area: '', address: '' };
    try {
      const { results = [] } = await fetch(`https://geocode.googleapis.com/v4/geocode/location/${lat.toFixed(6)},${lng.toFixed(6)}?languageCode=en`, { headers: { 'X-Goog-Api-Key': key() } }).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); });
      const part = (/** @type {string} */ t) => results.flatMap((/** @type {any} */ q) => q.addressComponents || []).find((/** @type {any} */ c) => c.types?.includes(t))?.longText || '', road = part('route');
      return { ...pin, name: road || pin.name, road, area: part('sublocality') || part('locality'), address: results[0]?.formattedAddress || '' };
    } catch { return pin; }
  }

  /* ── Routes ─────────────────────────────────────────────────────────────── */
  /** @type {Record<string, google.maps.TravelModeString>} */ const MODE = { drive: 'DRIVING', moto: 'TWO_WHEELER', cycle: 'BICYCLING', walk: 'WALKING' };
  /** Google's manoeuvre words to ARAH's arrows @param {string} m */
  const arrow = (m) => { const s = /LEFT/.test(m) ? 'left' : /RIGHT/.test(m) ? 'right' : ''; if (/ROUNDABOUT/.test(m)) return { icon: 'roundabout', turn: s === 'left' ? Math.PI / 2 : s === 'right' ? -Math.PI / 2 : 0 }; if (!s) return { icon: 'straight' }; if (/RAMP|FORK|SLIGHT|MERGE/.test(m)) return { icon: `slight-${s}`, side: s }; if (/SHARP|UTURN/.test(m)) return { icon: `sharp-${s}`, side: s }; return { icon: `turn-${s}`, side: s }; };
  /** The road a step leads to, from Google's sentence: "Turn left onto Persiaran Multimedia/B15" is Persiaran Multimedia @param {string} t */
  const roadIn = (t) => {
    const m = t.match(/\b(?:to stay on|continue on|onto) (?:the )?(.+)/i) || t.match(/\bon (?:the )?(.+)/i) || t.match(/\b(?:toward|to) (.+)/i); if (!m) return '';
    return m[1].split(/\/|,| (?:toward|ramp|exit|and|via|at|to|for) |\(| ramp$/)[0].trim().replace(/^(?:left|right)$/i, '');
  };

  /** One Google route in ARAH's shape: a line in metres, its traffic piece by piece, and the steps @param {google.maps.routes.Route} g @param {string} mode @param {any} to */
  function shape(g, mode, to) {
    /** @type {number[][]} */ const pts = []; const cum = [0], legs = g.legs || [];
    const add = (/** @type {any} */ q) => { const { x, y } = xy(q), o = pts[pts.length - 1]; if (!o) { pts.push([x, y]); return; } const d = Math.hypot(x - o[0], y - o[1]); if (d > 0.3) { pts.push([x, y]); cum.push(cum[cum.length - 1] + d); } };
    /** @type {any[]} */ const steps = [];
    /** @type {any[]} */ const names = [];
    const walks = !!C.MODES[mode].speed;
    legs.forEach((leg, n) => leg.steps.forEach((s, i) => {
      const from = cum[cum.length - 1]; s.path.forEach(add);
      const text = (s.instructions || 'Continue').split('\n')[0], road = roadIn(text);
      names.push({ at: from, end: cum[cum.length - 1], name: road || names[names.length - 1]?.name || '' });
      if (i || !n) steps.push({ at: from, ...arrow(s.maneuver || ''), text, road });
    }));
    if (pts.length < 2) (g.path || []).forEach(add);
    const total = cum[cum.length - 1], time = (g.durationMillis || 0) / 1000, clear = (g.staticDurationMillis || g.durationMillis || 0) / 1000;
    // where it is slow: Google gives the slow stretches as pieces of the line, one after another
    /** @type {any[]} */ const pace = []; let d = 0;
    if (!walks) (g.speedPaths || []).forEach((s) => { const q = s.path.map(xy); let L = 0; q.forEach((p, i) => { if (i) L += Math.hypot(p.x - q[i - 1].x, p.y - q[i - 1].y); }); if (L > 1) pace.push({ at: d, end: d += L, jam: { NORMAL: 0, SLOW: 1, TRAFFIC_JAM: 2 }[String(s.speed || 'NORMAL')] ?? 0 }); });
    const k = d ? total / d : 1, slow = pace.length ? pace.map((s) => ({ ...s, at: s.at * k, end: s.end * k })) : [{ at: 0, end: total, jam: 0 }];
    const cuts = [...new Set([0, total, ...slow.flatMap((s) => [s.at, s.end]), ...names.flatMap((s) => [s.at, s.end])])].filter((v) => v >= 0 && v <= total).sort((a, b) => a - b), W = [1, 1.8, 3.4];
    const seg = cuts.slice(1).map((end, i) => { const a = cuts[i], m = (a + end) / 2; return { at: a, end, jam: slow.find((s) => m >= s.at && m <= s.end)?.jam || 0, name: names.find((s) => m >= s.at && m <= s.end)?.name || '', secs: 0, flow: 0 }; }).filter((s) => s.end - s.at > 0.5);
    const load = seg.reduce((t, s) => t + (s.end - s.at) * W[s.jam], 0) || 1; const mixed = [0, 0, 0];
    seg.forEach((s) => { const L = s.end - s.at; s.secs = (time * L * W[s.jam]) / load; s.flow = Math.min(110, Math.max(walks ? 1 : 18, (L / (s.secs || 1)) * 3.6 * 1.18)); mixed[s.jam] += L; });
    steps.push({ at: total, icon: 'arrive', text: 'Arrive at your destination', side: '', road: to.name || '' });
    steps.forEach((s, i) => { s.len = (steps[i + 1]?.at ?? total) - s.at; });
    const price = g.travelAdvisory?.tollInfo?.estimatedPrices?.find((m) => m.currencyCode === 'MYR') || g.travelAdvisory?.tollInfo?.estimatedPrices?.[0];
    const by = new Map(); names.forEach((s) => s.name && by.set(s.name, (by.get(s.name) || 0) + s.end - s.at));
    return { mode, pts, cum, total, time, steps, seg, mix: mixed, via: g.description ? [g.description] : [...by].sort((a, b) => b[1] - a[1]).slice(0, 2).map((v) => v[0]), toll: price ? price.units + price.nanos / 1e9 : 0, tolled: !!g.travelAdvisory?.tollInfo, delay: Math.max(0, time - clear), label: '', seen: { flow: way < 1, traffic: way < 2, tolls: way < 1 && mode === 'drive' } };
  }
  const FIELDS = ['path', 'legs', 'durationMillis', 'staticDurationMillis', 'distanceMeters', 'description', 'travelAdvisory', 'speedPaths'], BRIEF = ['durationMillis', 'staticDurationMillis', 'distanceMeters', 'description'];
  /** Ask Google. A key that may not have the traffic along the line and the tolls still gets times in traffic, and at the least the way
      @param {any} from @param {any} to @param {any} options @returns {Promise<google.maps.routes.Route[]>} */
  async function request(from, to, { mode = 'drive', tolls = true, stops = [], max = 3, leave = undefined, brief = false }) {
    const drives = mode === 'drive' || mode === 'moto', { Route } = google.maps.routes; /** @type {any} */ let first;
    for (let w = drives ? way : 2; w < 3; w++) try {
      const { routes = [] } = await Route.computeRoutes({
        origin: at(from), destination: at(to), travelMode: MODE[mode], fields: brief ? BRIEF : w ? FIELDS.slice(0, 6) : FIELDS, language: 'en', region: 'my', ...(brief ? {} : { polylineQuality: 'HIGH_QUALITY' }),
        ...(stops.length ? { intermediates: stops.map((/** @type {any} */ s) => ({ location: at(s) })) } : { computeAlternativeRoutes: max > 1 }),
        ...(drives ? { routeModifiers: { avoidTolls: !tolls } } : {}), ...(drives && w < 2 ? { routingPreference: brief ? 'TRAFFIC_AWARE' : 'TRAFFIC_AWARE_OPTIMAL', ...(leave ? { departureTime: leave } : {}) } : {}),
        ...(drives && !w && !brief ? { extraComputations: ['TRAFFIC_ON_POLYLINE', ...(mode === 'drive' ? /** @type {const} */ (['TOLLS']) : [])] } : {}),
      });
      if (drives && !brief) way = w; return routes;
    } catch (e) { first ||= e; if (full(e)) throw e; if (/ZERO_RESULTS|NOT_FOUND/.test(text(e))) return []; }
    throw first;
  }
  /** @param {any} from @param {any} to @param {any} [options] */
  async function plan(from, to, options = {}) {
    const { mode = 'drive', max = 3 } = options, out = (await request(from, to, options)).slice(0, max).map((r) => shape(r, mode, to)).filter((r) => r.pts.length > 1).sort((a, b) => a.time - b.time);
    if (!out.length) return [];
    const short = out.reduce((a, r) => (r.total < a.total ? r : a)); const said = new Set();
    out.forEach((r, i) => { r.label = !i ? 'Fastest' : !r.tolled && out[0].tolled ? 'No toll' : r === short ? 'Shortest' : r.mix[2] < out[0].mix[2] ? 'Less traffic' : 'Another way'; if (said.has(r.label)) r.label = 'Another way'; said.add(r.label); });
    return out;
  }
  /** Only how long and how far: cheaper, for Home, Work and a place @param {any} from @param {any} to @param {any} [options] */
  async function quick(from, to, options = {}) {
    const [r] = await request(from, to, { ...options, max: 1, brief: true }); if (!r) return null; const time = (r.durationMillis || 0) / 1000;
    return { mode: options.mode || 'drive', total: r.distanceMeters || 0, time, delay: Math.max(0, time - (r.staticDurationMillis || r.durationMillis || 0) / 1000), mix: [0, 0, 0], via: r.description ? [r.description] : [], toll: 0, seen: { traffic: way < 2 } };
  }
  /** The same trip, leaving now and at the next half hours @param {any} from @param {any} to @param {any} options @param {any} now */
  async function later(from, to, options, now) {
    const first = Math.ceil((Date.now() + 6e5) / 18e5) * 18e5, times = [0, 1, 2, 3].map((i) => new Date(first + i * 18e5));
    const secs = await Promise.all(times.map((leave) => quick(from, to, { ...options, leave }).then((r) => r?.time ?? now.time)));
    return [{ t: new Date(), secs: now.time }, ...times.map((t, i) => ({ t, secs: secs[i] }))];
  }

  A.google = { key, setKey, sealed, load, createMap, why, start: CFG.start || { lat: 2.9254, lng: 101.6613, name: 'Cyberjaya' }, data: { search, details, around, identify, plan, quick, later, known } };
})();
