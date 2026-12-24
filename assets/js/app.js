/* ──────────────────────────────────────────────────────────────────────────
   ARAH — shared app code (prototype)

   Loaded on every page after theme.js: the demo seats and the session, which the login page writes and the
   map page (home.html) reads.

   Angular mapping
     ROLE_LABEL, ROLES → a Role type and a ROLE_LABEL record in the auth feature
     session           → SessionService (current user, auth guard)
     mapBase           → MapBaseService: a signal of its own, never derived from ThemeService
   ────────────────────────────────────────────────────────────────────────── */
(() => {
  // The four seats on the login page: the people ARAH is built for
  const ROLES = [
    { key: 'driver', label: 'Driver' },
    { key: 'dispatcher', label: 'Dispatcher' },
    { key: 'fleet-manager', label: 'Fleet manager' },
    { key: 'viewer', label: 'Viewer' },
  ];
  const ROLE_LABEL = Object.fromEntries(ROLES.map((r) => [r.key, r.label]));

  // Session: this browser tab only (sessionStorage), like Smart GeoRisk. Holds the username, or the demo seat.
  const KEY = 'arah.session';
  const session = {
    get() { try { return JSON.parse(sessionStorage.getItem(KEY)); } catch { return null; } },
    set(value) { try { sessionStorage.setItem(KEY, JSON.stringify({ ...value, at: new Date().toISOString() })); } catch {} },
    clear() { try { sessionStorage.removeItem(KEY); } catch {} },
  };

  window.ARAH = { ...(window.ARAH || {}), ROLES, ROLE_LABEL, session };
})();

/* The look of the map: day (default), night or satellite. It is chosen in Map layers and nowhere else. Mode (theme.js) is for
   the panels and controls: neither ever changes the other. The choice is remembered in this browser (arah.mapBase).
   Whatever is drawn on the map (pins, labels at its foot, the haze in a drive) has data-map-tone and takes the map's colours. */
(() => {
  const KEY = 'arah.mapBase', BASES = ['day', 'night', 'satellite'];
  let base = 'day';
  try { const v = localStorage.getItem(KEY); if (BASES.includes(v)) base = v; } catch {}
  const dress = () => document.querySelectorAll('[data-map-tone]').forEach((el) => { el.dataset.colorMode = base === 'day' ? 'light' : 'dark'; });
  dress();
  window.ARAH.mapBase = { get: () => base, set(v) { if (!BASES.includes(v)) return; base = v; try { localStorage.setItem(KEY, v); } catch {} dress(); } };
})();
