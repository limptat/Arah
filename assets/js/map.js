/* ──────────────────────────────────────────────────────────────────────────
   ARAH map — the live map of the workspace (prototype)

   MapLibre GL draws the streets of assets/js/city.js (Cyberjaya, from OpenStreetMap) in ARAH's own style: a quiet night-map navy with slate-blue
   streets, so the route (Sea Blue to Electric Cyan, the two chevrons of the logo) is always the brightest line.
   Three base maps (night, day, satellite) share one list of layers and differ only in their palette, so switching
   fades from one to the other. "Satellite" is drawn too: the prototype works offline and has no imagery.

     const m = ARAH.createMap(element, { base, layers })
     m.setBase('night' | 'day' | 'satellite')     m.toggle('traffic', true)
     m.showRoutes(routes, i)  m.clearRoutes()     m.pin(place) m.start(place) m.you(point) m.results(places)
     m.fly(point, zoom)       m.fit(points)       m.chase({ p, bearing, pitch, zoom, top }) while driving
   google.js offers the same calls on Google Maps.

   Angular mapping: <app-map> with inputs for the base map, layers, markers and route, and a MapService for the camera.
   ────────────────────────────────────────────────────────────────────────── */
(() => {
  const C = ARAH.city, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SEA = '#026BE3', CYAN = '#00CCFF';

  /* ── Palettes ───────────────────────────────────────────────────────────── */
  const PALETTE = {
    night: {
      bg: '#0C1828', land: '#101E31', ind: '#0F1C2D', campus: '#11222F', verge: '#0F232C', green: '#12312F', wood: '#0F2A2A', water: '#0A2B4E', shore: '#17507F', quay: '#16263B', path: '#1E4744',
      st: ['#5588D2', '#40659C', '#385682', '#2D4568', '#24364F', '#40659C', '#1D2D43'], edge: '#0A1422', b2: '#132136', b3: ['#15243A', '#182B46', '#20395E', '#2C5188'], b3o: 0.9,
      label: '#A3B5CC', major: '#D3DFEE', halo: '#0C1828', area: '#8FA4C0', water2: '#4F8CC4', leaf: '#6DB894', rail: '#7F92AD', arrow: '#8FA9CC', contour: '#1A4642',
      jam: ['#2FBF71', '#FBBF24', '#F8615F'], jamo: [0.3, 0.8, 0.88], route: [SEA, CYAN], alt: '#5A779F', routeEdge: '#04101F', sky: ['#050D18', '#12304F', '#0C1828'], poi: 'n', light: 0.24, lights: '190,226,255',
    },
    day: {
      bg: '#EDF2F7', land: '#E4EBF3', ind: '#E6EAF0', campus: '#E3EDF0', verge: '#DEEBE4', green: '#CDE8D5', wood: '#C2E0CC', water: '#B3D9F4', shore: '#8CC1E8', quay: '#D6DEE8', path: '#A9D2B7',
      st: ['#8FB8EE', '#FFFFFF', '#FFFFFF', '#FFFFFF', '#FFFFFF', '#C3D9F6', '#F7FAFD'], edge: '#C4D0DE', b2: '#D8E1EB', b3: ['#DDE5EE', '#D3DDE9', '#C6D4E4', '#B4C8DF'], b3o: 0.9,
      label: '#4E6079', major: '#22374F', halo: '#FFFFFF', area: '#5F738D', water2: '#2E78B5', leaf: '#2F7D57', rail: '#8A9AAF', arrow: '#8FA3BB', contour: '#A6D3B5',
      jam: ['#22A55E', '#F59E0B', '#DC2626'], jamo: [0.5, 0.95, 0.95], route: ['#00338F', SEA], alt: '#93A9C4', routeEdge: '#FFFFFF', sky: ['#9CCBF2', '#DCEBF8', '#EDF2F7'], poi: 'd', light: 0.3, lights: '2,107,227',
    },
    satellite: {
      bg: '#3B4538', land: '#5A5D57', ind: '#6B6A63', campus: '#4B5745', verge: '#3E5233', green: '#48662F', wood: '#22391F', water: '#1B3D44', shore: '#4C6B62', quay: '#8B8B86', path: '#A59A7C',
      st: ['#A3A6A6', '#8E9191', '#858888', '#7B7E7D', '#6D706E', '#959898', '#6A6D6B'], edge: '#3A3F3A', b2: '#A9A8A1', b3: ['#B56A4A', '#BDBAB2', '#D9D8D2', '#C8D3DA'], b3o: 1,
      label: '#F4F7FA', major: '#FFFFFF', halo: '#10181A', area: '#FFFFFF', water2: '#BFE3F2', leaf: '#D4F2C4', rail: '#C9CCCC', arrow: '#FFFFFF', contour: '#2D4727',
      jam: ['#4ADE80', '#FBBF24', '#F8615F'], jamo: [0.55, 0.95, 0.95], route: ['#2E8BFF', CYAN], alt: '#DCE6F2', routeEdge: '#04101F', sky: ['#5E8FB8', '#B9D0DE', '#7C8B80'], poi: 'n', light: 0.45, lights: '255,255,255',
    },
  };
  const CAT = {                                             // the colour of each kind of place: [night, day]
    petrol: ['#FFB454', '#B86800'], food: ['#FF86B8', '#C42C72'], parking: ['#7FB4FF', '#1D62C9'], ev: ['#3FDCC8', '#00857A'], hotel: ['#BBA2FF', '#6B47D1'], health: ['#FF8A8A', '#C8323F'], bank: ['#7ADFA6', '#1B7F4C'],
    surau: ['#A8D672', '#4F7F14'], shop: ['#F59FE6', '#A0359A'], fun: ['#FFD466', '#96690A'], station: ['#9FB4D0', '#4A5F7D'], school: ['#9DB4FF', '#3E5BBF'], building: ['#A9BBD3', '#4F637F'], pin: [CYAN, SEA], road: ['#9FB4D0', '#4A5F7D'], area: ['#9FB4D0', '#4A5F7D'],
  };

  /* ── Layers ─────────────────────────────────────────────────────────────── */
  const zoomed = (...s) => ['interpolate', ['exponential', 1.55], ['zoom'], ...s];
  const WIDTH = { 0: [11.5, 1.3, 14, 4, 16, 13, 18, 46], 1: [11.5, 1, 14, 3.2, 16, 13, 18, 48], 2: [11.5, 0.7, 14, 2.6, 16, 10.5, 18, 38], 3: [12, 0.5, 14, 1.7, 16, 8, 18, 30], 4: [12.6, 0.3, 14, 1, 16, 5.8, 18, 22], 5: [12, 0.5, 14, 1.4, 16, 5.4, 18, 18], 6: [13.6, 0.4, 15, 1.3, 16, 3.4, 18, 13] };
  const widen = (w, add) => w.map((v, i) => (i % 2 ? v + add : v));
  const FILL = (id, src, color, extra = {}) => ({ id, type: 'fill', source: src, paint: { 'fill-color': color, 'fill-antialias': true, ...extra.paint }, ...extra.top });
  function layers(b) {
    const P = PALETTE[b], sat = b === 'satellite', L = [];
    const road = (c, part) => ({ id: `road-${part}-${c}`, type: 'line', source: 'roads', filter: ['==', ['get', 'c'], c], ...(c === 4 ? { minzoom: 12.4 } : c === 6 ? { minzoom: 13.8 } : {}),
      layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: part === 'edge' ? { 'line-color': P.edge, 'line-width': zoomed(...widen(WIDTH[c], b === 'night' ? 1.6 : 1.3)), 'line-opacity': c === 6 ? ['interpolate', ['linear'], ['zoom'], 14.6, 0, 15.4, 1] : ['interpolate', ['linear'], ['zoom'], 12.6, 0, 13.6, 1] }
        : { 'line-color': P.st[c], 'line-width': zoomed(...WIDTH[c]), 'line-opacity': c === 4 ? ['interpolate', ['linear'], ['zoom'], 12.4, 0.25, 13.6, 1] : c === 6 ? ['interpolate', ['linear'], ['zoom'], 13.8, 0, 14.8, 1] : 1 } });
    L.push({ id: 'bg', type: 'background', paint: { 'background-color': P.bg } });
    L.push(FILL('land', 'land', ['match', ['get', 't'], 1, P.land, 2, P.campus, 4, P.verge, P.ind]));
    L.push(FILL('wood', 'wood', P.wood), FILL('green', 'green', P.green));
    L.push({ id: 'contours', type: 'line', source: 'contours', paint: { 'line-color': P.contour, 'line-width': 1 } });
    L.push(FILL('sat-ground', 'land', P.bg, { paint: { 'fill-pattern': 'sat-urban', 'fill-opacity': sat ? 0.55 : 0 } }), FILL('sat-wood', 'wood', P.wood, { paint: { 'fill-pattern': 'sat-tree', 'fill-opacity': sat ? 1 : 0 } }), FILL('sat-green', 'green', P.green, { paint: { 'fill-pattern': 'sat-grass', 'fill-opacity': sat ? 1 : 0 } }));
    L.push({ id: 'paths', type: 'line', source: 'paths', minzoom: 13, paint: { 'line-color': P.path, 'line-width': zoomed(13, 0.6, 16, 3, 18, 8) } });
    L.push(FILL('water', 'water', P.water), FILL('sat-water', 'water', P.water, { paint: { 'fill-pattern': 'sat-water', 'fill-opacity': sat ? 1 : 0 } }));
    L.push({ id: 'shore', type: 'line', source: 'water', paint: { 'line-color': P.shore, 'line-width': zoomed(12, 0.6, 16, 1.8), 'line-opacity': 0.8 } });
    L.push(FILL('quay', 'quay', P.quay), FILL('pitch', 'pitch', sat ? '#5C8A3C' : P.green));
    L.push({ id: 'b-shadow', type: 'fill', source: 'buildings', minzoom: 13.4, paint: { 'fill-color': '#0A120C', 'fill-opacity': sat ? ['interpolate', ['linear'], ['zoom'], 13.4, 0, 14.4, 0.42] : 0, 'fill-translate': [3, 4], 'fill-translate-anchor': 'map' } });
    L.push({ id: 'b-flat', type: 'fill', source: 'buildings', minzoom: 13.3, paint: { 'fill-color': sat ? ['match', ['get', 'r'], 0, P.b3[0], 1, P.b3[0], 2, P.b3[1], 3, P.b3[2], P.b3[3]] : P.b2, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 13.3, 0, 14.2, 1] } });
    for (const c of [6, 4, 3, 5, 2, 1, 0]) L.push(road(c, 'edge'));
    for (const c of [6, 4, 3, 5, 2, 1, 0]) L.push(road(c, 'fill'));
    L.push({ id: 'jam', type: 'line', source: 'roads', filter: ['<=', ['get', 'c'], 3], layout: { 'line-cap': 'round', 'line-join': 'round', visibility: 'visible' },
      paint: { 'line-color': ['match', ['get', 'j'], 2, P.jam[2], 1, P.jam[1], P.jam[0]], 'line-width': zoomed(11.5, 0.9, 14, 1.7, 16, 3.6, 18, 9), 'line-opacity': ['match', ['get', 'j'], 2, P.jamo[2], 1, P.jamo[1], ['match', ['get', 'c'], 3, 0, P.jamo[0]]] } });
    L.push({ id: 'rail-line', type: 'line', source: 'rail', paint: { 'line-color': P.rail, 'line-width': zoomed(12, 1, 16, 3.4) } });
    L.push({ id: 'rail-tie', type: 'line', source: 'rail', minzoom: 13.5, paint: { 'line-color': P.rail, 'line-width': zoomed(13.5, 4, 16, 9), 'line-dasharray': [0.18, 1.6] } });
    L.push({ id: 'oneway', type: 'symbol', source: 'roads', minzoom: 15, filter: ['all', ['==', ['get', 'one'], 1], ['==', ['get', 'rb'], 0], ['<', ['get', 'c'], 5]], layout: { 'symbol-placement': 'line', 'symbol-spacing': 120, 'icon-image': `one-${b}`, 'icon-size': 0.5, 'icon-allow-overlap': true, 'icon-ignore-placement': true }, paint: { 'icon-opacity': 0.85 } });
    // the route: other ways first, then a glow, an edge, the line itself, and the slow parts on it
    L.push({ id: 'alt-edge', type: 'line', source: 'alt', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': P.routeEdge, 'line-width': zoomed(11, 6, 15, 10, 18, 22), 'line-opacity': 0.85 } });
    L.push({ id: 'alt', type: 'line', source: 'alt', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': P.alt, 'line-width': zoomed(11, 3.4, 15, 6.5, 18, 16) } });
    L.push({ id: 'route-glow', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': P.route[1], 'line-width': zoomed(11, 16, 15, 30, 18, 56), 'line-blur': zoomed(11, 12, 15, 24, 18, 44), 'line-opacity': b === 'day' ? 0.22 : 0.42 } });
    L.push({ id: 'route-edge', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': P.routeEdge, 'line-width': zoomed(11, 7, 15, 12.5, 18, 30), 'line-opacity': 0.9 } });
    L.push({ id: 'route', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': P.route[1], 'line-width': zoomed(11, 4.6, 15, 8.5, 18, 22) } });
    L.push({ id: 'route-jam', type: 'line', source: 'route-jam', layout: { 'line-cap': 'butt', 'line-join': 'round' }, paint: { 'line-color': ['match', ['get', 'j'], 2, P.jam[2], P.jam[1]], 'line-width': zoomed(11, 4.6, 15, 8.5, 18, 22) } });
    L.push({ id: 'b-3d', type: 'fill-extrusion', source: 'buildings', minzoom: 14.2, paint: {
      'fill-extrusion-color': sat ? ['case', ['>', ['get', 'h'], 12], ['match', ['get', 'r'], 0, '#C9C6BD', 1, '#B9BEC1', 2, '#DAD9D3', 3, '#AEB9C2', '#CFCBC0'], ['match', ['get', 'r'], 0, '#B56A4A', 1, '#A75F43', 2, '#C07A58', 3, '#BDBAB2', '#9C5A41']] : ['interpolate', ['linear'], ['get', 'h'], 6, P.b3[0], 24, P.b3[1], 80, P.b3[2], 170, P.b3[3]],
      'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 14.2, 0, 15, ['get', 'h']], 'fill-extrusion-base': ['interpolate', ['linear'], ['zoom'], 14.2, 0, 15, ['get', 'b']], 'fill-extrusion-opacity': P.b3o, 'fill-extrusion-vertical-gradient': true } });
    const text = (id, src, layout, paint, top = {}) => ({ id, type: 'symbol', source: src, ...top, layout: { 'text-font': ['Archivo Medium'], 'text-letter-spacing': 0.02, ...layout }, paint: { 'text-color': P.label, 'text-halo-color': P.halo, 'text-halo-width': 1.5, 'text-halo-blur': 0.4, ...paint } });
    L.push(text('n-street', 'names', { 'symbol-placement': 'line', 'text-field': ['get', 'n'], 'text-size': ['interpolate', ['linear'], ['zoom'], 14.6, 10, 17, 13], 'symbol-spacing': 320, 'text-max-angle': 32 }, {}, { minzoom: 14.6, filter: ['>=', ['get', 'c'], 3] }));
    L.push(text('n-main', 'names', { 'symbol-placement': 'line', 'text-field': ['get', 'n'], 'text-size': ['interpolate', ['linear'], ['zoom'], 12.6, 10.5, 17, 14.5], 'symbol-spacing': 420, 'text-max-angle': 30 }, { 'text-color': P.major }, { minzoom: 12.6, filter: ['<', ['get', 'c'], 3] }));
    L.push(text('n-water', 'districts', { 'text-field': ['get', 'n'], 'text-size': 13, 'text-letter-spacing': 0.12 }, { 'text-color': P.water2, 'text-halo-color': P.water }, { filter: ['==', ['get', 'k'], 'water'] }));
    L.push({ id: 'poi', type: 'symbol', source: 'pois', minzoom: 13.2, filter: ['any', ['==', ['get', 'rank'], 0], ['all', ['==', ['get', 'rank'], 1], ['>=', ['zoom'], 14]], ['all', ['==', ['get', 'rank'], 2], ['>=', ['zoom'], 15]], ['>=', ['zoom'], 16]],
      layout: { 'icon-image': ['concat', P.poi, '-', ['get', 'cat']], 'icon-size': ['interpolate', ['linear'], ['zoom'], 13, 0.36, 16, 0.5], 'text-field': ['step', ['zoom'], '', 14.4, ['get', 'n']], 'text-font': ['Archivo Medium'], 'text-size': 11.5, 'text-anchor': 'top', 'text-offset': [0, 1.15], 'text-max-width': 8, 'text-optional': true, 'icon-padding': 4, 'symbol-sort-key': ['get', 'rank'] },
      paint: { 'text-color': ['match', ['get', 'cat'], ...Object.entries(CAT).flatMap(([k, v]) => [k, sat ? '#FFFFFF' : v[b === 'day' ? 1 : 0]]), P.label], 'text-halo-color': P.halo, 'text-halo-width': 1.4 } });
    L.push({ id: 'stations', type: 'symbol', source: 'stations', minzoom: 12.4, layout: { 'icon-image': `${P.poi}-station`, 'icon-size': 0.42, 'text-field': ['step', ['zoom'], '', 13.6, ['get', 'n']], 'text-font': ['Archivo Medium'], 'text-size': 11, 'text-anchor': 'top', 'text-offset': [0, 1.1], 'text-optional': true }, paint: { 'text-color': P.label, 'text-halo-color': P.halo, 'text-halo-width': 1.4 } });
    L.push(text('n-area', 'districts', { 'text-field': ['upcase', ['get', 'n']], 'text-font': ['Archivo Semibold'], 'text-size': ['interpolate', ['linear'], ['zoom'], 11.5, 10.5, 14, 13], 'text-letter-spacing': 0.14, 'text-max-width': 8, 'symbol-sort-key': ['match', ['get', 'k'], 'town', 0, 'district', 1, 2] }, { 'text-color': P.area, 'text-opacity': ['interpolate', ['linear'], ['zoom'], 14.6, 1, 15.4, 0] }, { maxzoom: 15.4, filter: ['all', ['!=', ['get', 'k'], 'water'], ['any', ['!=', ['get', 'k'], 'estate'], ['>=', ['zoom'], 13.8]]] }));
    return L;
  }
  // What each switch in "Map layers" turns on
  const GROUPS = { traffic: ['jam'], names: ['n-street', 'n-main', 'n-area', 'n-water'], pois: ['poi'], transit: ['rail-line', 'rail-tie', 'stations'], oneway: ['oneway'], buildings: ['b-3d'], reports: [] };

  /* ── Pictures the map needs: place icons, one-way arrows, the satellite textures ── */
  const image = (svg) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`; });
  async function pictures(map) {
    const jobs = [];
    for (const [cat, col] of Object.entries(CAT)) {
      const name = C.CATS[cat]?.icon || 'map-pin';
      ['n', 'd'].forEach((m, i) => jobs.push(image(`<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 64 64"><circle cx="32" cy="32" r="27" fill="${i ? col[1] : '#0B1726'}" stroke="${i ? '#fff' : col[0]}" stroke-width="${i ? 4 : 3.4}"/><g transform="translate(17.6 17.6) scale(1.2)" fill="none" stroke="${i ? '#fff' : col[0]}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">${ARAH.ICONS[name]}</g></svg>`).then((im) => im && map.addImage(`${m}-${cat}`, im, { pixelRatio: 2 }))));
    }
    for (const b of Object.keys(PALETTE)) jobs.push(image(`<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24"><path d="M4 12h13M12 6.500l6 5.500-6 5.500" fill="none" stroke="${PALETTE[b].arrow}" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/></svg>`).then((im) => im && map.addImage(`one-${b}`, im, { pixelRatio: 2 })));
    await Promise.all(jobs);
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const texture = (name, base, blobs) => {
      const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); g.fillStyle = base; g.fillRect(0, 0, S, S);
      for (const [n, r0, r1, cols, a] of blobs) for (let i = 0; i < n; i++) {
        const x = rnd() * S, y = rnd() * S, r = r0 + rnd() * (r1 - r0); g.globalAlpha = a; g.fillStyle = cols[Math.floor(rnd() * cols.length)];
        for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) if (x + ox > -r && x + ox < S + r && y + oy > -r && y + oy < S + r) { g.beginPath(); g.arc(x + ox, y + oy, r, 0, 7); g.fill(); }
      }
      map.addImage(name, g.getImageData(0, 0, S, S), { pixelRatio: 2 });
    };
    texture('sat-tree', '#1E351B', [[260, 7, 14, ['#152A14', '#274422', '#1B3218'], 0.55], [900, 3, 6.500, ['#2C4B26', '#355829', '#20391C', '#3E6230'], 0.7], [700, 1, 2.500, ['#4B7138', '#14260F'], 0.55]]);
    texture('sat-grass', '#4A6A33', [[120, 14, 34, ['#55763A', '#41602C', '#5F7F42'], 0.35], [260, 2.500, 5.500, ['#2C4A22', '#35562A'], 0.75], [500, 0.6, 1.600, ['#6B8B4C', '#39562A'], 0.6]]);
    texture('sat-urban', '#5E605A', [[90, 10, 30, ['#6B6D66', '#52554E', '#74736A'], 0.35], [160, 2, 4.500, ['#33502A', '#3D5C31'], 0.8], [500, 0.6, 1.500, ['#8A8A82', '#45483F'], 0.5]]);
    texture('sat-water', '#1A3C44', [[70, 20, 50, ['#1F464C', '#16353E', '#23504F'], 0.35], [500, 0.6, 1.400, ['#2F5E60', '#122E36'], 0.4]]);
  }

  /* ── Markers ────────────────────────────────────────────────────────────── */
  const el = (cls, html = '', tag = 'div') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };
  const PIN = (cls) => `<svg class="${cls}" viewBox="0 0 40 52" aria-hidden="true"><path class="pin-body" d="M20 51C16.500 42 2 35 2 19.500a18 18 0 1 1 36 0C38 35 23.500 42 20 51Z"/><circle class="pin-hole" cx="20" cy="19.500" r="13.500"/><image href="assets/img/arah-symbol.svg" x="10" y="9.500" width="20" height="20"/></svg>`;
  const ARROW = '<svg viewBox="-32 -32 64 64" aria-hidden="true"><circle class="nav-halo" r="30"/><circle class="nav-ring" r="21"/><path class="nav-arrow" d="M0 -15.500L11.500 12L0 6L-11.500 12Z"/></svg>';

  Object.assign(window.ARAH, { CAT_COLOR: CAT, pinSvg: PIN, arrowSvg: ARROW });      // google.js draws the same pin and arrow
  window.ARAH.createMap = function createMap(container, { base = 'night', pad = () => ({ top: 0, right: 0, bottom: 0, left: 0 }), on = {} } = {}) {
    // How far you can pan: the map's own area, and on a phone, where panels cover the map, a little more, so its edge can be brought clear of them
    let now = base;
    const shown = { traffic: true, names: true, pois: true, transit: true, oneway: true, buildings: true, reports: true };
    const src = (data, extra = {}) => ({ type: 'geojson', data, ...extra }), empty = { type: 'FeatureCollection', features: [] };
    const sky = (b) => { const [s, h, f] = PALETTE[b].sky; return { 'sky-color': s, 'horizon-color': h, 'fog-color': f, 'sky-horizon-blend': 0.7, 'horizon-fog-blend': 0.75, 'fog-ground-blend': 0.72, 'atmosphere-blend': 0 }; };
    const light = (b) => ({ anchor: 'map', position: [1.3, 215, 42], color: '#ffffff', intensity: PALETTE[b].light });
    const map = new maplibregl.Map({
      container, center: C.ll([-500, 240]), zoom: 13.6, minZoom: 11.6, maxZoom: 18.6, maxPitch: 72, maxBounds: innerWidth < 768 ? [[C.bounds[0][0], C.bounds[0][1] - 0.045], [C.bounds[1][0], C.bounds[1][1] + 0.01]] : C.bounds, attributionControl: false, dragRotate: true, fadeDuration: still ? 0 : 200, renderWorldCopies: false, pixelRatio: Math.min(2, devicePixelRatio || 1),
      style: { version: 8, sources: {}, layers: [{ id: 'bg0', type: 'background', paint: { 'background-color': PALETTE[base].bg } }], sky: sky(base), light: light(base) },
    });
    map.touchZoomRotate.enableRotation(); map.keyboard.enable();
    const canvas = map.getCanvas(); canvas.setAttribute('aria-label', `Map of ${C.name}. Use the arrow keys to move and + or - to zoom.`);

    const ready = (async () => {
      await Promise.all([new Promise((ok) => (map.isStyleLoaded() ? ok() : map.once('load', ok))), document.fonts.load('500 24px "Archivo Medium"', 'Aa'), document.fonts.load('600 24px "Archivo Semibold"', 'Aa')].map((p) => p.catch?.(() => {}) || p));
      await pictures(map);
      const G = C.layers;
      for (const k of ['land', 'wood', 'green', 'water', 'quay', 'pitch', 'contours', 'paths', 'rail', 'stations', 'districts', 'pois', 'names', 'roads', 'buildings']) map.addSource(k, src(G[k](), { tolerance: k === 'buildings' ? 0.2 : 0.3, maxzoom: 15 }));
      map.addSource('route', src(empty, { lineMetrics: true, tolerance: 0.1 })); map.addSource('route-jam', src(empty, { tolerance: 0.1 })); map.addSource('alt', src(empty, { tolerance: 0.1 }));
      layers(now).forEach((l) => map.addLayer(l));
      map.removeLayer('bg0');
      Object.entries(shown).forEach(([k, v]) => api.toggle(k, v)); api.focus(seen);
      startLights();
    })();

    /* Base map: the same layers in another palette, so each colour fades to its new value */
    function setBase(b) {
      if (b === now) return; now = b;
      if (!map.getLayer('bg')) return;
      for (const l of layers(b)) {
        for (const [k, v] of Object.entries(l.paint || {})) if (!(l.id === 'route' && k === 'line-color' && gradient)) map.setPaintProperty(l.id, k, v);
        for (const k of ['icon-image']) if (l.layout?.[k]) map.setLayoutProperty(l.id, k, l.layout[k]);
      }
      map.setSky(sky(b)); map.setLight(light(b));
      if (gradient) paintRoute(gradient);
      container.dataset.base = b; api.focus(seen);
    }
    container.dataset.base = base;

    /* The lights on the avenues, as on the login page: a light canvas over the map, each keeping to the left */
    let lights = [], lightsOn = true, flowCanvas;
    function startLights() {
      flowCanvas = el('pointer-events-none absolute inset-0 size-full transition-opacity duration-300', '', 'canvas');
      canvas.parentElement.appendChild(flowCanvas); flowCanvas.setAttribute('aria-hidden', 'true');
      const lines = C.flows().map((l) => { const len = [0]; for (let i = 1; i < l.pts.length; i++) len.push(len[i - 1] + Math.hypot(l.pts[i][0] - l.pts[i - 1][0], l.pts[i][1] - l.pts[i - 1][1])); return { ...l, len, L: len[len.length - 1] }; }).filter((l) => l.L > 900);
      const sum = lines.reduce((a, l) => a + l.L, 0);
      for (const l of lines) for (let i = 0, n = Math.round((l.L / sum) * 260); i < n; i++) lights.push({ l, d: Math.random() * l.L, dir: l.one || i % 2 === 0 ? 1 : -1, v: 26 + Math.random() * 16 });
      const g = flowCanvas.getContext('2d'); let prev = performance.now();
      const frame = (t) => {
        const dt = Math.min(0.05, (t - prev) / 1000); prev = t;
        const z = map.getZoom(), show = lightsOn && shown.traffic && z < 16.4 && map.getPitch() < 50 && !document.hidden;
        const w = canvas.clientWidth, h = canvas.clientHeight, r = map.getPixelRatio();
        if (flowCanvas.width !== Math.round(w * r) || flowCanvas.height !== Math.round(h * r)) { flowCanvas.width = Math.round(w * r); flowCanvas.height = Math.round(h * r); }
        g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h);
        if (show) {
          const size = Math.max(0.9, Math.min(2.4, 0.9 + (z - 12.5) * 0.45)), k = Math.max(1, 2 ** (13.6 - z));
          g.fillStyle = `rgba(${PALETTE[now].lights},${now === 'day' ? 0.75 : 0.85})`;
          for (const c of lights) {
            const p = C.pointAt(c.l.pts, c.l.len, c.d), q = C.pointAt(c.l.pts, c.l.len, Math.min(c.l.L, c.d + 6)), j = C.traffic(c.l.c, p[0], p[1]);
            c.d += c.dir * c.v * [1, 0.45, 0.14][j] * k * dt; if (c.d > c.l.L) c.d = 0; if (c.d < 0) c.d = c.l.L;
            const dx = q[0] - p[0], dy = q[1] - p[1], n = Math.hypot(dx, dy) || 1, off = c.l.one ? 0 : 6 * c.dir;
            const s = map.project(C.ll([p[0] - (dy / n) * off, p[1] + (dx / n) * off]));
            if (s.x < -4 || s.y < -4 || s.x > w + 4 || s.y > h + 4) continue;
            g.beginPath(); g.arc(s.x, s.y, size, 0, 7); g.fill();
          }
        }
        if (!still) requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
      if (still) map.on('move', () => requestAnimationFrame(frame));
    }

    /* Routes */
    let gradient = null, anim = 0;
    const mix = (a, b, t) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
    function paintRoute(g) {                                // g.to: how much is drawn; g.from: how much is already driven
      gradient = g; const [a, b] = PALETTE[now].route, end = Math.max(0.0015, Math.min(1, g.to)), clear = 'rgba(0,0,0,0)';
      const stops = g.from > 0.0005 ? ['step', ['line-progress'], now === 'day' ? 'rgba(120,140,165,0.55)' : 'rgba(96,120,152,0.55)', Math.min(0.9995, g.from), b]
        : end >= 1 ? ['interpolate', ['linear'], ['line-progress'], 0, a, 1, b] : ['interpolate', ['linear'], ['line-progress'], 0, a, end, mix(a, b, end), Math.min(1, end + 0.0008), clear, ...(end + 0.0008 < 1 ? [1, clear] : [])];
      map.setPaintProperty('route', 'line-gradient', stops);
    }
    const line = (r, props = {}) => ({ type: 'Feature', properties: props, geometry: { type: 'LineString', coordinates: r.pts.map(C.ll) } });
    const jams = (r) => r.seg.filter((s) => s.jam && s.end - s.at > 4).map((s) => { const out = [C.pointAt(r.pts, r.cum, s.at)]; r.cum.forEach((c, i) => { if (c > s.at + 0.5 && c < s.end - 0.5) out.push(r.pts[i]); }); out.push(C.pointAt(r.pts, r.cum, s.end)); return { type: 'Feature', properties: { j: s.jam, end: s.end, at: s.at }, geometry: { type: 'LineString', coordinates: out.map(C.ll) } }; });
    function showRoutes(routes, sel = 0, { draw = false } = {}) {
      cancelAnimationFrame(anim); const r = routes[sel];
      map.getSource('alt').setData({ type: 'FeatureCollection', features: routes.map((q, i) => (i === sel ? null : line(q, { i }))).filter(Boolean) });
      map.getSource('route').setData(line(r)); map.setFilter('route-jam', null);
      const glow = (v) => ['route-glow', 'route-edge'].forEach((id) => map.setPaintProperty(id, 'line-opacity', v ? layers(now).find((l) => l.id === id).paint['line-opacity'] : 0));
      if (draw && !still) {
        map.getSource('route-jam').setData(empty); glow(false); const t0 = performance.now(), T = 850;
        const step = (t) => { const k = Math.min(1, (t - t0) / T), e = 1 - (1 - k) ** 3; paintRoute({ from: 0, to: e }); if (k < 1) anim = requestAnimationFrame(step); else { glow(true); map.getSource('route-jam').setData({ type: 'FeatureCollection', features: jams(r) }); } };
        paintRoute({ from: 0, to: 0 }); anim = requestAnimationFrame(step);
      } else { glow(true); paintRoute({ from: 0, to: 1 }); map.getSource('route-jam').setData({ type: 'FeatureCollection', features: jams(r) }); }
    }
    function clearRoutes() { cancelAnimationFrame(anim); gradient = null; ['alt', 'route', 'route-jam'].forEach((s) => map.getSource(s)?.setData(empty)); if (map.getLayer('route')) { map.setPaintProperty('route', 'line-gradient', undefined); map.setFilter('route-jam', null); } }
    let jamAt = 0, doneAt = -9;
    function driven(r, d) { if (Math.abs(d - doneAt) > 1.5) { doneAt = d; paintRoute({ from: d / r.total, to: 1 }); } if (Math.abs(d - jamAt) > 25) { jamAt = d; map.setFilter('route-jam', ['>', ['get', 'at'], d]); } }

    /* Markers */
    const mk = (element, p, opt = {}) => new maplibregl.Marker({ element, ...opt }).setLngLat(C.ll(p)).addTo(map);
    const M = {}; const drop = (k) => { M[k]?.remove(); delete M[k]; };
    let res = [], rep = [], seen = '', way = null;               // seen: the screen now; way: the chosen route
    const far = () => rep.forEach(({ r, e }) => e.classList.toggle('is-far', !!way && !way.pts.some((q) => Math.hypot(q[0] - r.x, q[1] - r.y) < 90)));
    const cat = (p) => (CAT[p.cat] || CAT.pin);
    const api = {
      live: false, map, ready, setBase, 
      // shift: how far the map's middle moved on the screen, so the streets can stay where they are. Not in the middle of a flight
      resize(shift = 0) { const hold = shift && !map.isMoving(); map.resize(); if (hold) map.panBy([-shift, 0], { duration: 0 }); },
       showRoutes, clearRoutes, driven, get base() { return now; }, shown,
      layers: { traffic: ['Live traffic', 'Clear, slow and jammed roads'], names: ['Names', 'Roads and districts'], pois: ['Places', 'Food, petrol, hotels and more'], transit: ['Rail', 'MRT and ERL, with their stations'], reports: ['Reports', 'Accidents, roadworks, floods'], oneway: ['One-way arrows', 'When you zoom in'], buildings: ['3D buildings', 'When you zoom in'] },
      toggle(key, v) { shown[key] = v; (GROUPS[key] || []).forEach((id) => map.getLayer(id) && map.setLayoutProperty(id, 'visibility', v ? 'visible' : 'none')); if (key === 'reports') container.classList.toggle('no-reports', !v); },
      lights(v) { lightsOn = v; },
      // Fewer things on the map when something matters more: only the list's places with a list open, only main roads' names in a drive,
      // and traffic on the other roads at half strength once routes are drawn: the route carries its own
      focus(view) { seen = view; const jam = layers(now).find((l) => l.id === 'jam').paint['line-opacity'], dim = ['route', 'arrived'].includes(view); if (map.getLayer('jam')) map.setPaintProperty('jam', 'line-opacity', dim ? ['*', 0.45, jam] : jam); const set = (id, v) => map.getLayer(id) && map.setLayoutProperty(id, 'visibility', v ? 'visible' : 'none'); set('poi', shown.pois && !['results', 'saved', 'drive'].includes(view)); set('n-street', shown.names && view !== 'drive'); set('oneway', shown.oneway && view !== 'drive'); set('n-area', shown.names && view !== 'drive'); },
      you(p) { if (M.you) M.you.setLngLat(C.ll(p)); else M.you = mk(el('you-dot', '<i></i><b></b>'), p); }, hideYou() { drop('you'); },
      start(p) { drop('start'); if (p) M.start = mk(el('start-dot'), p); },
      pin(p) { drop('pin'); if (p) M.pin = mk(el(`map-pin${still ? '' : ' map-pin-drop'}`, PIN('w-10')), p, { anchor: 'bottom', offset: [0, 2] }); },
      results(list, { hover, pick } = {}) {
        res.forEach((r) => r.m.remove());
        res = list.map((p) => { const e = el('cat-pin', `${ARAH.icon(C.CATS[p.cat].icon, 'size-4')}<span>${p.name}</span>`, 'button'); e.type = 'button'; e.setAttribute('aria-label', p.name); e.style.setProperty('--cat', cat(p)[0]); e.style.setProperty('--cat-day', cat(p)[1]);
          e.addEventListener('mouseenter', () => hover?.(p.id, true)); e.addEventListener('mouseleave', () => hover?.(p.id, false)); e.addEventListener('click', (ev) => { ev.stopPropagation(); pick?.(p); }); return { p, e, m: mk(e, p) }; });
      },
      light(id, v) { res.forEach((r) => { if (r.p.id === id) { r.e.classList.toggle('is-lit', v); r.m.getElement().style.zIndex = v ? 5 : ''; } }); },
      onRoute(r) { way = r || null; far(); },
      reports(list, pick) { rep.forEach((o) => o.m.remove()); rep = list.map((r) => { const e = el('report-pin', ARAH.icon(r.icon, 'size-4'), 'button'); e.type = 'button'; e.dataset.tone = r.tone; e.setAttribute('aria-label', r.title); e.addEventListener('click', (ev) => { ev.stopPropagation(); pick?.(r); }); return { r, e, m: mk(e, r) }; }); far(); },
      arrow(p, bearing) { if (!M.arrow) M.arrow = mk(el('nav-marker', ARROW), p, { pitchAlignment: 'map', rotationAlignment: 'map' }); else M.arrow.setLngLat(C.ll(p)); M.arrow.setRotation(bearing); }, hideArrow() { drop('arrow'); },
      fly(p, zoom = 15.6, opt = {}) { const q = pad(); map[still ? 'easeTo' : 'flyTo']({ center: C.ll(p), zoom, offset: [(q.left - q.right) / 2, (q.top - q.bottom) / 2], duration: still ? 0 : 1300, essential: false, ...opt }); },
      fit(points, { max = 16, pitch, bearing = 0, duration = 1100, extra = 48 } = {}) {
        const b = new maplibregl.LngLatBounds(); points.forEach((p) => b.extend(C.ll(p))); const q = pad(), w = canvas.clientWidth, h = canvas.clientHeight;
        const e = Math.max(12, Math.min(extra, (w - q.left - q.right) * 0.14, (h - q.top - q.bottom) * 0.16));
        const cam = map.cameraForBounds(b, { padding: { top: q.top + e, right: q.right + e, bottom: q.bottom + e, left: q.left + e }, maxZoom: max, bearing });
        if (cam) map.easeTo({ center: cam.center, zoom: cam.zoom, bearing: cam.bearing, padding: { top: 0, right: 0, bottom: 0, left: 0 }, pitch: pitch ?? 0, duration: still ? 0 : duration });
      },
      centre() { const q = pad(), w = canvas.clientWidth, h = canvas.clientHeight; return C.xy(map.unproject([(q.left + w - q.right) / 2, (q.top + h - q.bottom) / 2])); },
      tilt(v) { map.easeTo({ pitch: v ? 56 : 0, zoom: v ? Math.max(map.getZoom(), 15.4) : map.getZoom(), duration: still ? 0 : 900 }); },
      zoom: () => map.getZoom(), zoomBy(n) { map.easeTo({ zoom: map.getZoom() + n }); }, north() { map.easeTo({ bearing: 0, pitch: 0 }); },
      state() { const y = canvas.clientHeight - 40; return { bearing: map.getBearing(), pitch: map.getPitch(), mpp: C.dist(C.xy(map.unproject([200, y])), C.xy(map.unproject([300, y]))) / 100 }; },
      // Following the drive: the car sits low on the screen, so more of the road ahead shows
      chase({ p, bearing, pitch, zoom, top }) { map.jumpTo({ center: C.ll(p), bearing, pitch, zoom, padding: { top, bottom: 0, left: 0, right: 0 } }); },
      release() { map.jumpTo({ padding: { top: 0, bottom: 0, left: 0, right: 0 }, center: map.getCenter() }); },
    };

    let moved = false;
    map.on('click', (e) => {
      const f = map.getLayer('poi') ? map.queryRenderedFeatures([[e.point.x - 8, e.point.y - 8], [e.point.x + 8, e.point.y + 8]], { layers: ['poi', 'stations', 'alt'].filter((l) => map.getLayer(l) && map.getLayoutProperty(l, 'visibility') !== 'none') })[0] : null;
      if (f?.layer.id === 'alt') return on.alt?.(f.properties.i);
      if (f?.layer.id === 'poi') return on.place?.(C.byId.get(f.properties.id));
      if (f?.layer.id === 'stations') return on.place?.(C.places.find((p) => p.cat === 'station' && p.area === f.properties.n));
      on.point?.(C.xy(e.lngLat));
    });
    map.on('mousemove', (e) => { if (!map.getLayer('poi')) return; canvas.style.cursor = map.queryRenderedFeatures(e.point, { layers: ['poi', 'alt'] }).length ? 'pointer' : ''; });
    map.on('dragstart', () => { moved = true; on.drag?.(); }); map.on('wheel', () => on.drag?.(true));
    map.on('moveend', () => { if (moved) { moved = false; on.moved?.(); } });
    map.on('move', () => on.move?.());
    return api;
  };

  /* ── A place's picture: the streets and buildings around it, drawn from the same map data ──────────────
     A small model seen from the south-west, with the place itself lit in the brand colour. */
  window.ARAH.picture = function picture(p, { w = 400, h = 176, R = 190 } = {}) {
    const N = C.near(p, R * 1.5), a = -0.56, ca = Math.cos(a), sa = Math.sin(a), k = w / (R * 1.62);
    const P = (x, y, z = 0) => { const dx = x - p.x, dy = y - p.y, u = dx * ca - dy * sa, v = dx * sa + dy * ca; return [w / 2 + u * k, h * 0.62 - v * k * 0.56 - z * k * 0.8]; };
    const pt = (q) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`, poly = (g, z) => `M${g.map(([x, y]) => pt(P(x, y, z))).join('L')}Z`;
    const cls = (c, d) => (d ? `<path class="${c}" d="${d}"/>` : '');
    const inside = (g) => { let r = false; for (let i = 0, j = g.length - 1; i < g.length; j = i++) if ((g[i][1] > p.y) !== (g[j][1] > p.y) && p.x < ((g[j][0] - g[i][0]) * (p.y - g[i][1])) / (g[j][1] - g[i][1]) + g[i][0]) r = !r; return r; };
    const wide = [16, 14, 12, 10, 8, 7, 5];
    let s = cls('pic-green', [...N.green, ...N.wood].map((f) => poly(f.g[0])).join('')) + cls('pic-water', N.water.map((f) => f.g.map((g) => poly(g)).join('')).join(''));
    for (const c of [6, 4, 3, 5, 2, 1, 0]) { const d = N.roads.filter((e) => e.c === c).map((e) => `M${e.g.map(([x, y]) => pt(P(x, y))).join('L')}`).join(''); if (d) s += `<path class="pic-road" data-c="${c}" d="${d}" stroke-width="${(wide[c] * k * 0.8).toFixed(1)}"/>`; }
    const far = N.buildings.map((b) => ({ b, d: (b.x - p.x) * sa + (b.y - p.y) * ca })).sort((m, n) => n.d - m.d || m.b.b - n.b.b);
    let hit = false;
    for (const { b } of far) {
      const g = b.g[0], me = p.cat !== 'pin' && inside(g), hh = Math.min(b.h, me ? 92 : 78); if (me) hit = true;
      const bb = Math.min(b.b, hh - 4); let walls = '';
      g.forEach((q, i) => { const r = g[(i + 1) % g.length], A = P(...q, bb), B = P(...r, bb); if (B[0] < A[0]) return; walls += `M${pt(A)}L${pt(B)}L${pt(P(...r, hh))}L${pt(P(...q, hh))}Z`; });
      const flip = g.reduce((t, q, i) => { const r = g[(i + 1) % g.length]; return t + q[0] * r[1] - r[0] * q[1]; }, 0) < 0;
      if (flip) { walls = ''; g.forEach((q, i) => { const r = g[(i + 1) % g.length], A = P(...q, bb), B = P(...r, bb); if (B[0] > A[0]) return; walls += `M${pt(A)}L${pt(B)}L${pt(P(...r, hh))}L${pt(P(...q, hh))}Z`; }); }
      s += `<g class="pic-b${me ? ' is-me' : ''}">${cls('pic-wall', walls)}${cls('pic-roof', b.g.map((r) => poly(r, hh)).join(''))}</g>`;
    }
    const top = P(p.x, p.y, 0);
    return `<svg class="pic size-full" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${s}${hit ? '' : `<ellipse class="pic-spot" cx="${top[0]}" cy="${top[1]}" rx="${15 * k}" ry="${8.4 * k}"/>`}</svg>`;
  };
})();
