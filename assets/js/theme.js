/* ──────────────────────────────────────────────────────────────────────────
   ARAH colour mode — dark (default) or light

   Load this in <head>, before the stylesheet, so a page never flashes the
   wrong mode. It sets data-color-mode on <html>; the colour tokens in
   src/styles.css follow that attribute. The choice is remembered in
   localStorage and kept in step across open tabs.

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
  const MODES = ['dark', 'light'];
  const DEFAULT = 'dark';
  const THEME_COLOR = { dark: '#06101C', light: '#EFF4F8' };
  const root = document.documentElement;
  const listeners = new Set();

  const stored = () => { try { const v = localStorage.getItem(KEY); return MODES.includes(v) ? v : null; } catch { return null; } };
  const store = (mode) => { try { localStorage.setItem(KEY, mode); } catch {} };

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
    if (!MODES.includes(mode) || mode === get()) return;
    store(mode);
    apply(mode);
  }
  const toggle = () => set(get() === 'dark' ? 'light' : 'dark');
  const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

  // Before first paint
  apply(stored() || DEFAULT, { animate: false });

  // Switch buttons (delegated, so it works for markup added later)
  document.addEventListener('click', (event) => {
    const button = event.target.closest?.('[data-set-mode]');
    if (button) set(button.dataset.setMode);
  });
  document.addEventListener('DOMContentLoaded', () => syncControls());

  // Another tab changed the mode
  window.addEventListener('storage', (event) => {
    if (event.key === KEY && MODES.includes(event.newValue) && event.newValue !== get()) apply(event.newValue);
  });

  window.ARAH = { ...(window.ARAH || {}), colorMode: { get, set, toggle, subscribe } };
})();
