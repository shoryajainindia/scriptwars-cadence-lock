/* ==========================================================================
   CadenceLock (Lite) — LocalStorage Persistence Layer
   Stores enrolled profile, last 5 unlock attempts, and user scoring settings
   under window.CadenceLock.storage with graceful in-memory fallback.
   ========================================================================== */
(function (root) {
  'use strict';

  const KEYS = {
    profile: 'cadence-lock.v1.profile',
    attempts: 'cadence-lock.v1.attempts',
    settings: 'cadence-lock.v1.settings'
  };

  const MAX_ATTEMPTS = 5;
  const DEFAULT_SETTINGS = {
    mode: 'strict',
    threshold: 70
  };

  const memoryFallback = {};

  function hasLocalStorage() {
    try {
      const testKey = '__cadence_lock_probe__';
      root.localStorage.setItem(testKey, '1');
      root.localStorage.removeItem(testKey);
      return true;
    } catch (_err) {
      return false;
    }
  }

  const persistent = hasLocalStorage();

  function readJson(key) {
    try {
      const raw = persistent ? root.localStorage.getItem(key) : memoryFallback[key] || null;
      if (!raw) {
        return null;
      }
      return JSON.parse(raw);
    } catch (_err) {
      return null;
    }
  }

  function writeJson(key, value) {
    try {
      const serialized = JSON.stringify(value);
      if (persistent) {
        root.localStorage.setItem(key, serialized);
      } else {
        memoryFallback[key] = serialized;
      }
      return true;
    } catch (_err) {
      return false;
    }
  }

  function removeKey(key) {
    try {
      if (persistent) {
        root.localStorage.removeItem(key);
      } else {
        delete memoryFallback[key];
      }
    } catch (_err) {
      // Ignore storage teardown issues
    }
  }

  function isValidNumberArray(arr) {
    return Array.isArray(arr) && arr.length > 0 && arr.every(function (v) {
      return typeof v === 'number' && Number.isFinite(v);
    });
  }

  function loadProfile() {
    const data = readJson(KEYS.profile);
    if (!data || typeof data.passphrase !== 'string') {
      return null;
    }
    if (!isValidNumberArray(data.averageIntervals) || !Array.isArray(data.samples)) {
      return null;
    }
    return data;
  }

  function saveProfile(profile) {
    return writeJson(KEYS.profile, profile);
  }

  function clearProfile() {
    removeKey(KEYS.profile);
  }

  function loadAttempts() {
    const data = readJson(KEYS.attempts);
    if (!Array.isArray(data)) {
      return [];
    }
    return data.slice(0, MAX_ATTEMPTS);
  }

  function recordAttempt(entry) {
    const current = loadAttempts();
    const updated = [entry].concat(current).slice(0, MAX_ATTEMPTS);
    writeJson(KEYS.attempts, updated);
    return updated;
  }

  function clearAttempts() {
    removeKey(KEYS.attempts);
    return [];
  }

  function loadSettings() {
    const data = readJson(KEYS.settings);
    if (!data || typeof data !== 'object') {
      return { mode: DEFAULT_SETTINGS.mode, threshold: DEFAULT_SETTINGS.threshold };
    }
    const mode = data.mode === 'normalized' ? 'normalized' : 'strict';
    const threshold =
      typeof data.threshold === 'number' && Number.isFinite(data.threshold)
        ? Math.max(50, Math.min(90, Math.round(data.threshold)))
        : DEFAULT_SETTINGS.threshold;
    return { mode: mode, threshold: threshold };
  }

  function saveSettings(settings) {
    const normalized = {
      mode: settings && settings.mode === 'normalized' ? 'normalized' : 'strict',
      threshold:
        settings && typeof settings.threshold === 'number' && Number.isFinite(settings.threshold)
          ? Math.max(50, Math.min(90, Math.round(settings.threshold)))
          : DEFAULT_SETTINGS.threshold
    };
    writeJson(KEYS.settings, normalized);
    return normalized;
  }

  root.CadenceLock = root.CadenceLock || {};
  root.CadenceLock.storage = {
    KEYS: KEYS,
    MAX_ATTEMPTS: MAX_ATTEMPTS,
    isPersistent: persistent,
    loadProfile: loadProfile,
    saveProfile: saveProfile,
    clearProfile: clearProfile,
    loadAttempts: loadAttempts,
    recordAttempt: recordAttempt,
    clearAttempts: clearAttempts,
    loadSettings: loadSettings,
    saveSettings: saveSettings
  };
})(typeof window !== 'undefined' ? window : globalThis);
