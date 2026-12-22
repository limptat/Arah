/* ──────────────────────────────────────────────────────────────────────────
   Login page (prototype)
   Angular: LoginPageComponent with two Reactive Forms and a view signal
     view = signal<'signin' | 'demo' | 'done'>('signin');
     signin = fb.group({ username: ['', Validators.required], password: ['', Validators.required] });
     demo = fb.group({ role: ['driver' as Role] });
       // type Role = 'driver' | 'dispatcher' | 'fleet-manager' | 'viewer'
   Sign in → AuthService.signIn(username, password) → router.navigate(['/home'])   (the workspace, still to be built)
   Demo    → AuthService.signInDemo(role)           → router.navigate(['/home'])
   The city is SVG + CSS; the traffic and the routes on it are moved by the code below
   (src/styles.css, "Login: the city"): nothing to port but markup and this directive.

   Prototype only: any username and password sign in, except the password "wrong", which shows the error.
   Signing in shows a "You're signed in" view, because the platform is the login page for now.
   ────────────────────────────────────────────────────────────────────────── */
(() => {
  // The city: traffic lights glide along the arterials and the expressway, and one route after another is drawn turn by
  // turn from a "you are here" dot to a pin with its time and distance, then driven by the navigation arrow (lying on the
  // road, with the ARAH chevron's notch) with a fading trail; the destination pings and buildings rise there. The next
  // route always starts before the last one fades, so there is always one on the map.
  // Everything moves in map space and is projected each frame with the same tilt as the static map, so far things
  // move slower and look smaller. Angular: a small directive on <app-city>, started in afterNextRender.
  (function city() {
    const NS = 'http://www.w3.org/2000/svg';
    const map = document.querySelector('svg.roads');
    const svg = document.querySelector('svg.roads-live');
    if (!map || !svg) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const data = JSON.parse(document.getElementById('roads-data')?.textContent || '{}');
    const { Z0, YH, YN } = data.proj, M = data.proj.m || 2.5;
    const trafficLayer = svg.querySelector('.traffic-layer');
    const routesLayer = svg.querySelector('.routes-layer');
    const defs = svg.querySelector('defs');

    // The tilt, the same as the static map: s is the scale at depth z (1 at the near edge)
    const project = (x, z) => { const s = Z0 / (z + Z0); return { X: 500 + x * s, Y: YH + (YN - YH) * s, s }; };
    // A polyline in map space with its length along the line, sampled every ~20 units so the tilt stays smooth
    function line(pts) {
      const x = [], z = [], len = [0];
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, az] = pts[i], [bx, bz] = pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 20));
        for (let k = 0; k < n; k++) { x.push(ax + ((bx - ax) * k) / n); z.push(az + ((bz - az) * k) / n); }
      }
      x.push(pts[pts.length - 1][0]); z.push(pts[pts.length - 1][1]);
      for (let i = 1; i < x.length; i++) len.push(len[i - 1] + Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]));
      // on screen: the same vertices projected, with their length along the projected line
      const P = x.map((xx, i) => project(xx, z[i])), slen = [0];
      for (let i = 1; i < P.length; i++) slen.push(slen[i - 1] + Math.hypot(P[i].X - P[i - 1].X, P[i].Y - P[i - 1].Y));
      return { x, z, len, total: len[len.length - 1], P, slen, stotal: slen[slen.length - 1] };
    }
    function at(l, dist) {            // map point, screen point, screen heading (0 = up) and screen length at a distance
      const D = Math.min(l.total, Math.max(0, dist));
      let lo = 1, hi = l.len.length - 1;
      while (lo < hi) { const m = (lo + hi) >> 1; if (l.len[m] < D) lo = m + 1; else hi = m; }
      const i = lo, t = (D - l.len[i - 1]) / (l.len[i] - l.len[i - 1] || 1);
      const x = l.x[i - 1] + (l.x[i] - l.x[i - 1]) * t, z = l.z[i - 1] + (l.z[i] - l.z[i - 1]) * t;
      const p = project(x, z), a = l.P[i - 1], b = l.P[i];
      return { x, z, X: p.X, Y: p.Y, s: p.s, a: Math.atan2(b.X - a.X, -(b.Y - a.Y)), sl: l.slen[i - 1] + (l.slen[i] - l.slen[i - 1]) * t };
    }
    const clamp = (v) => Math.min(1, Math.max(0, v));
    const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
    const inOut = (t) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(t));
    const deg = (r) => (r * 180) / Math.PI;
    const fog = (Y) => 0.38 + 0.62 * smooth(0, 360, Y);   // the same haze as the static map: dimmer toward the top
    const el = (tag, attrs = {}) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };

    // px per viewBox unit (preserveAspectRatio slice): the moving parts are sized in screen pixels
    let k = 1;
    const measure = () => { const r = svg.getBoundingClientRect(); if (!r.width || !r.height) return false; k = Math.max(r.width, r.height) / 1000; return true; };
    measure();
    new ResizeObserver(measure).observe(svg);

    /* ── Traffic ─────────────────────────────────────────────────────────── */
    // Lights on the arterials and the expressway, both ways, each keeping to the left of its road (as in Malaysia).
    // Each line comes with how many lights it carries (n) and how far from its centre they drive (w, in map units).
    const traffic = [];
    (data.traffic || []).forEach(({ p, n, w }) => {
      const l = line(p);
      for (let i = 0; i < n; i++) {
        const dot = el('circle', { class: 'traffic' });
        trafficLayer.appendChild(dot);
        traffic.push({ dot, l, dir: i % 2 ? -1 : 1, d: Math.random() * l.total, v: 22 + Math.random() * 20, side: w * (0.8 + Math.random() * 0.4) });
      }
    });
    function placeTraffic(dt) {
      for (const t of traffic) {
        t.d += t.dir * t.v * dt;
        if (t.d > t.l.total) t.d -= t.l.total; else if (t.d < 0) t.d += t.l.total;
        const D = Math.min(t.l.total, Math.max(0, t.d));
        let i = 1; while (i < t.l.len.length - 1 && t.l.len[i] < D) i++;
        const dx = t.l.x[i] - t.l.x[i - 1], dz = t.l.z[i] - t.l.z[i - 1], n = Math.hypot(dx, dz) || 1;
        const q = at(t.l, D), side = -t.dir * t.side;                 // to the left of the direction of travel
        const p = project(q.x + (dz / n) * side, q.z - (dx / n) * side);
        t.dot.setAttribute('cx', p.X.toFixed(1)); t.dot.setAttribute('cy', p.Y.toFixed(1));
        t.dot.setAttribute('r', ((0.5 + 1.9 * p.s) / k).toFixed(2));
        t.dot.style.opacity = (0.6 * fog(p.Y)).toFixed(2);
      }
    }

    /* ── Routes ──────────────────────────────────────────────────────────── */
    const routes = (data.routes || []).map((pts, i) => ({ i, l: line(pts), busy: false }));
    // The navigation arrow, lying on the road: [forward, right] in units of its size, with the ARAH chevron's notch
    const ARROW = [[1.25, 0], [-0.9, 0.92], [-0.38, 0], [-0.9, -0.92]];
    // The point on the road at a distance, and the direction of travel, smoothed over the corners so the arrow turns
    function heading(l, D) {
      const a = at(l, D - 9), b = at(l, D + 9), dx = b.x - a.x, dz = b.z - a.z, n = Math.hypot(dx, dz) || 1;
      return { ux: dx / n, uz: dz / n };
    }
    function groundPath(pts) { return 'M' + pts.map((p) => `${p.X.toFixed(1)} ${p.Y.toFixed(1)}`).join('L') + 'Z'; }
    const PIN = 'M0 0C-4 -5 -6 -8 -6 -11a6 6 0 0 1 12 0c0 3 -2 6 -6 11Z';
    // Buildings that rise at the destination on arrival: [outline, windows], base on y 0, in screen px.
    // Each route picks three different ones; the middle one (the destination) is drawn in the route colour.
    const BUILDINGS = [
      ['M-6 0V-30H6V0Z', 'M-3 -26V-4M0 -26V-4M3 -26V-4'],                        // glass tower
      ['M-9 0V-16H-5V-24H5V-16H9V0Z', 'M-9 -8H9M-5 -16H5M-2 -24V-28'],              // setback block with a mast
      ['M-8 0V-10L0 -17L8 -10V0Z', 'M-2 0V-5H2V0M-5 -8H-3M3 -8H5'],               // gabled house
      ['M-8 0V-12H-6A6 6 0 0 1 6 -12H8V0Z', 'M-8 -12H8M0 -18V-22M-3 0V-5H3V0'],  // domed hall
      ['M-5 0V-24L0 -36L5 -24V0Z', 'M-5 -12H5M-5 -18H5M-5 -6H5'],                 // spire tower
      ['M-11 0V-12H11V0Z', 'M-7 -8H-3M3 -8H7M-7 -4H-3M3 -4H7'],                   // low shophouse row
      ['M-7 0V-22L7 -27V0Z', 'M-4 -20V-3M0 -21V-3M4 -23V-3'],                     // slanted-roof office
    ];
    let gradN = 0;
    function build(r) {
      const id = `trail-${gradN++}`;
      const grad = el('linearGradient', { id, class: 'trail-grad', gradientUnits: 'userSpaceOnUse' });
      [[0, 0], [0.55, 0.22], [0.85, 0.65], [1, 1]].forEach(([o, a]) => grad.appendChild(el('stop', { offset: o, 'stop-opacity': a })));
      defs.appendChild(grad);
      const d = 'M' + r.l.P.map((p) => `${p.X.toFixed(1)} ${p.Y.toFixed(1)}`).join(' ');
      const g = el('g');
      const route = el('path', { class: 'route', d });
      const glow = el('path', { class: 'trail', d, stroke: `url(#${id})` });
      const trail = el('path', { class: 'trail', d, stroke: `url(#${id})` });
      const ring = el('circle', { class: 'here-ring' }), here = el('circle', { class: 'here' });
      const pin = el('g'); pin.append(el('path', { class: 'pin', d: PIN }), el('circle', { class: 'pin-hole', cx: 0, cy: -11, r: 2.2 }));
      const eta = el('text', { class: 'eta', 'text-anchor': 'middle' });
      const ping = el('circle', { class: 'ping' });
      const halo = el('path', { class: 'arrow-halo' }), arrow = el('path', { class: 'arrow' });
      const picks = BUILDINGS.slice().sort(() => Math.random() - 0.5).slice(0, 3);
      const blds = el('g');
      const towers = [[-22, -4], [21, -3], [0, 0]].map(([dx, dy], i) => {
        const b = el('g', { class: i === 2 ? 'bldg-set bldg-dest' : 'bldg-set' });
        b.append(el('path', { class: 'bldg', d: picks[i][0] }), el('path', { class: 'bldg-win', d: picks[i][1] }));
        b.style.opacity = 0;
        blds.appendChild(b);
        return { b, dx, dy, i };
      });
      g.append(route, glow, trail, ring, here, ping, blds, pin, eta, halo, arrow);
      routesLayer.appendChild(g);
      return { g, grad, route, glow, trail, ring, here, pin, eta, ping, halo, arrow, towers };
    }

    // One route, frame by frame. t in ms from its start.
    function draw(a, t) {
      const { r, parts, T } = a, l = r.l, SL = l.stotal;
      const { route, glow, trail, ring, here, pin, eta, ping, halo, arrow, grad } = parts;
      const start = at(l, 0), end = at(l, l.total);
      const out = 1 - smooth(T.arrive + 500, T.arrive + 1500, t);
      // 1. You are here: the start dot, with a slow pulse while the route draws
      here.setAttribute('cx', start.X.toFixed(1)); here.setAttribute('cy', start.Y.toFixed(1));
      here.setAttribute('r', (3.4 / k).toFixed(2)); here.style.strokeWidth = (1.5 / k).toFixed(2);
      here.style.opacity = smooth(0, 250, t) * (1 - smooth(T.drive, T.drive + 400, t));
      const pulse = ((t % 1400) / 1400);
      ring.setAttribute('cx', start.X.toFixed(1)); ring.setAttribute('cy', start.Y.toFixed(1));
      ring.setAttribute('r', ((4 + 12 * pulse) / k).toFixed(2)); ring.style.strokeWidth = (1.2 / k).toFixed(2);
      ring.style.opacity = t < T.drive ? 0.7 * (1 - pulse) : 0;
      // 2. The route draws in, turn by turn, and the pin drops at the end with the time and distance
      const drawn = SL * inOut(t / T.plot);
      route.style.strokeWidth = (2 / k).toFixed(2);
      route.style.strokeDasharray = `${Math.max(drawn, 0.01).toFixed(1)} ${(SL + 10).toFixed(1)}`;
      route.style.opacity = (0.75 * smooth(0, 200, t) - 0.35 * smooth(T.drive, T.arrive, t)) * out;
      const drop = smooth(T.plot - 150, T.plot + 250, t);
      pin.setAttribute('transform', `translate(${end.X.toFixed(1)} ${(end.Y - (1 - drop) * 10 / k).toFixed(1)}) scale(${(1 / k).toFixed(3)})`);
      pin.firstChild.style.opacity = drop * (1 - smooth(T.arrive - 100, T.arrive + 300, t));
      eta.setAttribute('x', end.X.toFixed(1)); eta.setAttribute('y', (end.Y - 22 / k).toFixed(1));
      eta.style.fontSize = (9.5 / k).toFixed(2) + 'px'; eta.style.strokeWidth = (3 / k).toFixed(2) + 'px';
      eta.style.opacity = 0.9 * smooth(T.plot, T.plot + 400, t) * out;
      // 3. Driving: the arrow follows the route, easing off the start and into the stop, with a fading trail.
      // It lies on the road: drawn in map space and projected, so it foreshortens as it drives away from you.
      const driving = t >= T.drive;
      const D = l.total * inOut((t - T.drive) / (T.arrive - T.drive));
      const p = at(l, D), { ux, uz } = heading(l, D);
      const m = (9 + 5 * p.s) / (k * p.s);            // its size in map units, about 9 to 14 px across
      const ground = (f, r) => project(p.x + (f * ux + r * uz) * m, p.z + (f * uz - r * ux) * m);
      arrow.setAttribute('d', groundPath(ARROW.map(([f, r]) => ground(f, r))));
      arrow.style.strokeWidth = (1.3 / k).toFixed(2);
      halo.setAttribute('d', groundPath(Array.from({ length: 28 }, (_, i) => ground(1.75 * Math.cos((i / 28) * 2 * Math.PI), 1.75 * Math.sin((i / 28) * 2 * Math.PI)))));
      halo.style.strokeWidth = (1 / k).toFixed(2);
      const shown = driving ? smooth(T.drive, T.drive + 300, t) * (1 - smooth(T.arrive - 120, T.arrive + 300, t)) : 0;
      arrow.style.opacity = shown; halo.style.opacity = shown;
      const W = Math.min(90, p.sl), tail = p.sl - W;
      let lo = 0; while (lo < l.slen.length - 1 && l.slen[lo + 1] < tail) lo++;
      const q = l.P[lo];
      grad.setAttribute('x1', q.X.toFixed(1)); grad.setAttribute('y1', q.Y.toFixed(1));
      grad.setAttribute('x2', p.X.toFixed(1)); grad.setAttribute('y2', p.Y.toFixed(1));
      const trailOp = driving ? 1 - smooth(T.arrive - 200, T.arrive + 600, t) : 0;
      for (const [path, w, o] of [[glow, 7, 0.2], [trail, 2.4, 1]]) {
        path.style.strokeWidth = (w / k).toFixed(2);
        path.style.strokeDasharray = `${Math.max(W, 0.01).toFixed(1)} ${(SL + 200).toFixed(1)}`;
        path.style.strokeDashoffset = (-tail).toFixed(1);
        path.style.opacity = trailOp * o;
      }
      // 4. Arrival: the destination pings, then the route fades
      const v = clamp((t - T.arrive + 100) / 1300);
      ping.setAttribute('cx', end.X.toFixed(1)); ping.setAttribute('cy', end.Y.toFixed(1));
      ping.setAttribute('r', ((4 + 22 * (1 - (1 - v) ** 2)) / k).toFixed(2));
      ping.style.strokeWidth = (1.4 / k).toFixed(2);
      ping.style.opacity = t > T.arrive - 100 ? 0.9 * (1 - v) : 0;
      // 5. Buildings rise at the destination as the arrow arrives (the destination first, then its neighbours),
      // and fade out as the city moves on to the next route
      const sc = (0.75 + 0.5 * end.s) / k, gone = 1 - smooth(T.arrive + 1700, T.end - 150, t);
      for (const { b, dx, dy, i } of parts.towers) {
        const d0 = T.arrive - 150 + (i === 2 ? 0 : 180 + i * 140);
        const rise = smooth(d0, d0 + 520, t);
        b.setAttribute('transform', `translate(${(end.X + dx * sc).toFixed(1)} ${(end.Y + dy * sc).toFixed(1)}) scale(${sc.toFixed(3)} ${(sc * Math.max(rise, 0.001)).toFixed(3)})`);
        b.style.opacity = (rise * gone).toFixed(2);
      }
      if (t >= T.end) { parts.g.remove(); parts.grad.remove(); r.busy = false; return true; }
      return false;
    }

    const active = new Set();
    let last = -1;
    function start(r, t0 = performance.now()) {
      r.busy = true; last = r.i;
      const L = r.l.total;
      const plot = 800 + L * 0.7, drive = plot + 450, arrive = drive + 2400 + L * 2.6, end = arrive + 2600;
      const a = { r, parts: build(r), T: { plot, drive, arrive, end }, t0 };
      const km = (L * M) / 1000, min = Math.max(1, Math.round((km / 28) * 60));   // M metres per map unit, at 28 km/h in town
      a.parts.eta.textContent = `${min} min · ${km.toFixed(1)} km`;
      active.add(a);
      return a;
    }
    function launch(first) {
      if (!document.hidden && measure()) {
        const pool = routes.filter((r) => !r.busy && r.i !== last);
        const r = first ? routes[0] : pool[Math.floor(Math.random() * pool.length)];
        if (r && active.size < 2) start(r);
      }
      setTimeout(launch, 5200 + Math.random() * 1400);
    }

    // Reduced motion: a still map with the traffic in place and one route, half driven
    if (still) {
      placeTraffic(0);
      const a = start(routes[0]);
      draw(a, a.T.drive + (a.T.arrive - a.T.drive) * 0.55);
      return;
    }

    let prev = performance.now();
    function frame(now) {
      const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
      placeTraffic(dt);
      active.forEach((a) => { if (draw(a, now - a.t0)) active.delete(a); });
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    setTimeout(() => launch(true), 1300);      // the first route, after the map has drawn in
  })();

  const LABELS = ARAH.ROLE_LABEL;
  const views = Object.fromEntries([...document.querySelectorAll('[data-view]')].map((el) => [el.dataset.view, el]));

  function show(name) {
    Object.entries(views).forEach(([key, el]) => { el.hidden = key !== name; });
    // Move focus to the new view's heading, so keyboard and screen-reader users land on it
    views[name].querySelector('[data-view-heading]')?.focus();
  }

  /* ── Sign in ─────────────────────────────────────────────────────────── */
  const form = document.querySelector('[data-signin-form]');
  const fields = { username: form.elements.username, password: form.elements.password };
  const formError = form.querySelector('[data-form-error]');
  const submitBtn = form.querySelector('[data-submit]');
  const caps = form.querySelector('[data-caps]');
  let touched = false;

  const MESSAGES = { username: 'Enter your username.', password: 'Enter your password.' };
  const invalid = (name) => !fields[name].value.trim();

  function showFieldError(name, on) {
    const el = form.querySelector(`[data-error="${name}"]`);
    fields[name].setAttribute('aria-invalid', String(on));
    el.querySelector('[data-error-text]').textContent = MESSAGES[name];
    el.classList.toggle('hidden', !on);
    el.classList.toggle('flex', on);
  }
  function showFormError(on) {
    formError.classList.toggle('hidden', !on);
    formError.classList.toggle('flex', on);
  }
  function setBusy(button, busy, label) {
    button.disabled = busy;
    button.querySelector('[data-spinner]').classList.toggle('hidden', !busy);
    if (label) button.querySelector('span[data-submit-label], span[data-demo-label]').textContent = label;
  }

  // Errors show once a field has been left empty after typing (or on submit), then update as you type
  Object.keys(fields).forEach((name) => {
    fields[name].addEventListener('input', () => {
      if (touched) showFieldError(name, invalid(name));
      showFormError(false);
    });
  });

  // Returning user (this browser session): prefill the username
  const previous = ARAH.session.get();
  if (previous && !previous.demo && previous.user) fields.username.value = previous.user;

  // Caps Lock warning on the password field
  const checkCaps = (e) => {
    const on = e.getModifierState?.('CapsLock') ?? false;
    caps.classList.toggle('hidden', !on);
    caps.classList.toggle('flex', on);
  };
  fields.password.addEventListener('keydown', checkCaps);
  fields.password.addEventListener('keyup', checkCaps);
  fields.password.addEventListener('blur', () => { caps.classList.add('hidden'); caps.classList.remove('flex'); });

  // Show / hide the password
  const reveal = form.querySelector('[data-reveal]');
  reveal.addEventListener('click', () => {
    const showing = fields.password.type === 'text';
    fields.password.type = showing ? 'password' : 'text';
    const label = showing ? 'Show password' : 'Hide password';
    reveal.setAttribute('aria-pressed', String(!showing));
    reveal.setAttribute('aria-label', label);
    reveal.dataset.tip = label;
    reveal.querySelector('[data-icon-show]').classList.toggle('hidden', !showing);
    reveal.querySelector('[data-icon-hide]').classList.toggle('hidden', showing);
    fields.password.focus();
  });

  // Forgot password: accounts are managed by the organisation's administrator
  const forgot = form.querySelector('[data-forgot]');
  const forgotNote = form.querySelector('[data-forgot-note]');
  forgot.addEventListener('click', () => {
    const open = forgot.getAttribute('aria-expanded') !== 'true';
    forgot.setAttribute('aria-expanded', String(open));
    forgotNote.classList.toggle('hidden', !open);
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    touched = true;
    showFormError(false);
    const bad = Object.keys(fields).filter(invalid);
    Object.keys(fields).forEach((name) => showFieldError(name, bad.includes(name)));
    if (bad.length) { fields[bad[0]].focus(); return; }

    const user = fields.username.value.trim();
    setBusy(submitBtn, true, 'Signing in…');
    setTimeout(() => {
      setBusy(submitBtn, false, 'Sign in');
      if (fields.password.value.trim().toLowerCase() === 'wrong') {
        showFormError(true);
        fields.password.value = '';
        fields.password.focus();
        return;
      }
      ARAH.session.set({ user, demo: false });
      done(user);
    }, 900);
  });

  /* ── Demo ────────────────────────────────────────────────────────────── */
  const demoForm = document.querySelector('[data-demo-form]');
  const demoBtn = demoForm.querySelector('[data-demo-submit]');
  const role = () => demoForm.elements.role.value;
  const demoLabel = () => `Enter as ${LABELS[role()]}`;

  document.querySelector('[data-open-demo]').addEventListener('click', () => show('demo'));
  document.querySelector('[data-back]').addEventListener('click', () => { show('signin'); fields.username.focus(); });
  demoForm.addEventListener('change', () => { demoForm.querySelector('[data-demo-label]').textContent = demoLabel(); });

  demoForm.addEventListener('submit', (e) => {
    e.preventDefault();
    setBusy(demoBtn, true, 'Entering…');
    setTimeout(() => {
      setBusy(demoBtn, false, demoLabel());
      ARAH.session.set({ role: role(), demo: true });
      done(`${LABELS[role()]} (demo)`);
    }, 700);
  });

  /* ── Signed in ───────────────────────────────────────────────────────── */
  // Prototype only: the workspace isn't built yet, so the panel says so. Later: window.location.href = 'home.html'.
  function done(name) {
    views.done.querySelector('[data-done-name]').textContent = name;
    fields.password.value = '';
    show('done');
  }
  document.querySelector('[data-sign-out]').addEventListener('click', () => {
    ARAH.session.clear();
    show('signin');
    fields.username.focus();
  });
})();
