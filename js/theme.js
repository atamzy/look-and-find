/* ==========================================================================
   LOOK & FIND  |  js/theme.js
   --------------------------------------------------------------------------
   PURPOSE : Light / dark (charcoal) theme.
   NOTE    : Loaded in the <head> of every page, BEFORE the page paints, so the
             correct theme shows immediately (no white flash in dark mode).
   API     : UCLF.theme.get()    -> "light" | "dark"
             UCLF.theme.set(t)   -> apply and remember a theme
             UCLF.theme.toggle() -> switch to the other theme
   ========================================================================== */
(function () {
  window.UCLF = window.UCLF || {};

  // 1. Read the saved choice (if any) from Local Storage.
  var saved = null;
  try { saved = JSON.parse(localStorage.getItem('lf_theme')); } catch (e) { /* ignore */ }

  // 2. Apply a theme: set the data-theme attribute that the CSS reacts to,
  //    and colour the phone's browser bar to match.
  function apply(theme) {
    document.documentElement.dataset.theme = theme;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#121212' : '#A3E635');
  }

  // 3. First visit: follow the device setting. Later visits: use the saved choice.
  var prefersDark = window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches;
  apply(saved || (prefersDark ? 'dark' : 'light'));

  // 4. Public helpers used by the menu's dark-mode switch.
  window.UCLF.theme = {
    get: function () { return document.documentElement.dataset.theme; },
    set: function (theme) {
      try { localStorage.setItem('lf_theme', JSON.stringify(theme)); } catch (e) { /* ignore */ }
      apply(theme);
    },
    toggle: function () { this.set(this.get() === 'dark' ? 'light' : 'dark'); }
  };
})();
