/* ==========================================================================
   CadenceLock (Lite) — 3-Theme Switcher (purple | burgundy | light)
   Pure Vanilla JS · Zero External Dependencies · Zero innerHTML / Date.now()
   ========================================================================== */

(function initThemeSwitcher() {
  'use strict';

  var STORAGE_KEY = 'scriptwars.theme';
  var VALID_THEMES = ['purple', 'burgundy', 'light'];
  var DEFAULT_THEME = 'purple';

  function normalizeTheme(value) {
    return VALID_THEMES.indexOf(value) !== -1 ? value : DEFAULT_THEME;
  }

  function readStoredTheme() {
    try {
      return normalizeTheme(window.localStorage.getItem(STORAGE_KEY));
    } catch (err) {
      return DEFAULT_THEME;
    }
  }

  function saveTheme(theme) {
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch (err) {
      // Ignore storage quota or privacy mode errors.
    }
  }

  function syncButtons(theme) {
    var buttons = document.querySelectorAll('.theme-btn[data-theme-choice]');
    for (var i = 0; i < buttons.length; i++) {
      var btn = buttons[i];
      var isActive = btn.getAttribute('data-theme-choice') === theme;
      btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
      if (isActive) {
        btn.classList.add('is-active');
      } else {
        btn.classList.remove('is-active');
      }
    }
  }

  function applyTheme(nextTheme, persist) {
    var theme = normalizeTheme(nextTheme);
    document.documentElement.dataset.theme = theme;
    syncButtons(theme);

    if (persist) {
      saveTheme(theme);
    }

    var event;
    if (typeof window.CustomEvent === 'function') {
      event = new CustomEvent('themechange', { detail: { theme: theme } });
    } else {
      event = document.createEvent('CustomEvent');
      event.initCustomEvent('themechange', true, false, { theme: theme });
    }
    document.dispatchEvent(event);
  }

  function bindEvents() {
    var buttons = document.querySelectorAll('.theme-btn[data-theme-choice]');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].addEventListener('click', function onThemeClick() {
        var choice = this.getAttribute('data-theme-choice');
        applyTheme(choice, true);
      });
    }
  }

  var initialTheme = readStoredTheme();
  applyTheme(initialTheme, false);
  bindEvents();
})();
