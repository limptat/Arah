/* ──────────────────────────────────────────────────────────────────────────
   ARAH colour mode — dark (default) or light

   Load this in <head>, before the stylesheet, so a page never flashes the
   wrong mode. It sets data-color-mode on <html>; the colour tokens in
   src/styles.css follow that attribute. The choice is remembered on this
   device and kept in step across open tabs, and it goes along to every other
   page: the ASH website and the Design Docs of the family share it. Where they share
   an address (one domain, or the folders on a disk) that is localStorage,
   "ash-family.colorMode". Links carry it as well (page.html#dark), so it also
   arrives where storage is not shared or is blocked. A link needs nothing for
   that; for location.href = … in a script, use ARAH.colorMode.carry(url).

   The four platforms keep a mode of their own, apart from the website's:
     <html data-own-mode>         a platform page: its choice is remembered for that platform only
     <html data-own-mode="dark">  the login page: always opens in dark. A switch made there
                                  holds in that tab, and goes along when you sign in
     <a data-own-mode …>          a link to such a page: it does not take the mode along

   Markup for the switch (any number per page):
     <div class="mode-switch" role="group" aria-label="Colour mode">
       <button type="button" data-set-mode="light" aria-pressed="false" …>…</button>
       <button type="button" data-set-mode="dark"  aria-pressed="true"  …>…</button>
     </div>

   Angular mapping
     ThemeService   → a mode signal; an effect writes data-color-mode and the
                      theme-color meta, and persists the choice
     <app-mode-switch> → the two buttons above
     The first-paint part becomes a short <script> in the <head> of index.html.
   ────────────────────────────────────────────────────────────────────────── */
(() => {
  const KEY = 'arah.colorMode';
  const FAMILY = 'ash-family.colorMode';
  const MODES = ['dark', 'light'];
  const DEFAULT = 'dark';
  const THEME_COLOR = { dark: '#06101C', light: '#EFF4F8' };
  const root = document.documentElement;
  const listeners = new Set();

  const own = 'ownMode' in root.dataset;                                                    // a platform page: apart from the family
  const opens = MODES.includes(root.dataset.ownMode) ? root.dataset.ownMode : null;         // the login page: always opens in this mode
  const KEYS = own ? [`${KEY}.platform`] : [FAMILY, KEY];

  const read = (area, key) => { try { const v = window[area].getItem(key); return MODES.includes(v) ? v : null; } catch { return null; } };
  const stored = () => (opens ? read('sessionStorage', KEYS[0]) : KEYS.map((key) => read('localStorage', key)).find(Boolean))
    || (MODES.includes(history.state?.colorMode) ? history.state.colorMode : null);
  const keep = (mode) => { if (own) try { sessionStorage.setItem(KEYS[0], mode); } catch {} };   // for the login page in this tab
  const store = (mode) => {
    for (const key of KEYS) try { localStorage.setItem(key, mode); } catch {}
    keep(mode);
    try { history.replaceState({ ...history.state, colorMode: mode }, ''); } catch {}   // for a reload, and Back, where storage is blocked
  };

  const get = () => (root.dataset.colorMode === 'light' ? 'light' : 'dark');

  function syncControls(mode = get()) {
    document.querySelectorAll('[data-set-mode]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.setMode === mode));
    });
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = THEME_COLOR[mode];
  }

  function apply(mode, { animate = true } = {}) {
    if (animate) root.classList.add('mode-switching');
    root.dataset.colorMode = mode;
    syncControls(mode);
    listeners.forEach((fn) => { try { fn(mode); } catch (err) { console.error(err); } });
    if (animate) requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('mode-switching')));
  }

  function set(mode) {
    if (!MODES.includes(mode)) return;
    chosen = mode;
    store(mode);
    if (mode !== get()) apply(mode);
  }
  const toggle = () => set(get() === 'dark' ? 'light' : 'dark');
  const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

  // The mode a link brought along: page.html#dark, or page.html#place~dark. It is taken off the address again.
  function arrived() {
    const [, place, mode] = location.hash.match(/^#(?:(.*)~)?(dark|light)$/) || [];
    if (mode) try { history.replaceState(history.state, '', location.pathname + location.search + (place ? `#${place}` : '')); } catch {}
    return mode || null;
  }

  // The same address with the mode on it: for the pages next to this one, and for the other sites of the ASH family.
  function carry(href, always = false) {
    let url;
    try { url = new URL(href, location.href); } catch { return href; }
    const family = !own && /^https:\/\/claude\.ai\/(code\/)?artifact\//.test(url.href);
    const page = url.protocol === location.protocol && url.host === location.host && url.pathname + url.search !== location.pathname + location.search && /(\/|\.html)$/.test(url.pathname);
    if (!family && !page) return href;
    if (!chosen && !family && !always && !opens) return href;
    const place = url.hash.slice(1).replace(/(^|~)(dark|light)$/, '');
    url.hash = (place ? `${place}~` : '') + get();
    return url.href;
  }

  // Before first paint
  let chosen = arrived();
  if (chosen && !opens) store(chosen); else chosen = stored();
  apply(chosen || opens || DEFAULT, { animate: false });

  // Switch buttons (delegated, so it works for markup added later)
  document.addEventListener('click', (event) => {
    const button = event.target.closest?.('[data-set-mode]');
    if (button) set(button.dataset.setMode);
  });
  document.addEventListener('DOMContentLoaded', () => syncControls());

  // Every link takes the mode along, just before it is followed. Not to a page with a mode of its own (data-own-mode)
  const send = (event) => {
    if (event.type === 'keydown' && event.key !== 'Enter') return;
    const link = event.target.closest?.('a[href]:not([download])');
    if (link && typeof link.href === 'string' && !('ownMode' in link.dataset)) { const to = carry(link.href, 'local' in link.dataset); if (to !== link.href) link.href = to; }
  };
  for (const type of ['pointerdown', 'keydown', 'click']) window.addEventListener(type, send, true);

  // Chosen in another tab, or on a page you come back from with Back
  const follow = (mode) => { if (!MODES.includes(mode)) return; chosen = mode; keep(mode); if (mode !== get()) apply(mode); };
  window.addEventListener('storage', (event) => { if (!opens && KEYS.includes(event.key)) follow(event.newValue); });
  window.addEventListener('pageshow', (event) => { if (event.persisted) follow(stored()); });
  window.addEventListener('hashchange', () => { const mode = arrived(); if (mode && !opens) set(mode); });

  window.ARAH = { ...(window.ARAH || {}), colorMode: { get, set, toggle, subscribe, carry } };
})();
