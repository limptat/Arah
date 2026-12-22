/* ──────────────────────────────────────────────────────────────────────────
   ARAH — shared app code (prototype)

   Loaded on every page after theme.js. For now the platform is the login page only, so this holds
   just what the login page needs: the demo seats and the session. The app shell (header, menus,
   toasts, tooltips that flip to fit) joins it when the first workspace page is built, the same way
   as on Smart GeoRisk and AIROV.

   Angular mapping
     ROLE_LABEL, ROLES → a Role type and a ROLE_LABEL record in the auth feature
     session           → SessionService (current user, auth guard)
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
