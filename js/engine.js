/* ==========================================================================
   CadenceLock (Lite) — Pure Timing, Scoring & Keystroke Engine
   Zero DOM dependencies (browser global window.CadenceLock.engine + Node CJS)
   ========================================================================== */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.CadenceLock = root.CadenceLock || {};
    root.CadenceLock.engine = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const REQUIRED_REPS = 3;
  const MIN_PASSPHRASE_LENGTH = 4;
  const MAX_PASSPHRASE_LENGTH = 64;
  const DEFAULT_THRESHOLD = 70;
  const DEFAULT_MODE = 'strict';
  const STRICT_MIN_DENOM = 1;
  const NORMALIZED_MIN_DENOM = 1e-6;

  /**
   * Non-character / modifier / navigation keys that must never push a timestamp.
   * Single printable characters (event.key.length === 1) pass through once
   * repeat, composing, and shortcut-modifier guards are satisfied.
   */
  const IGNORED_KEYS = new Set([
    'Shift',
    'Control',
    'Alt',
    'Meta',
    'AltGraph',
    'CapsLock',
    'NumLock',
    'ScrollLock',
    'Tab',
    'Enter',
    'Escape',
    'Backspace',
    'Delete',
    'Insert',
    'ArrowLeft',
    'ArrowRight',
    'ArrowUp',
    'ArrowDown',
    'Home',
    'End',
    'PageUp',
    'PageDown',
    'Clear',
    'ContextMenu',
    'Pause',
    'PrintScreen',
    'Dead',
    'Compose',
    'Process',
    'Unidentified'
  ]);

  function roundTo(value, decimals) {
    const places = typeof decimals === 'number' ? decimals : 1;
    const factor = Math.pow(10, places);
    return Math.round((value + Number.EPSILON) * factor) / factor;
  }

  /**
   * Returns true if a keydown event represents a genuine, non-repeated
   * printable character keystroke that should append/insert a timestamp.
   */
  function shouldRecordKey(event) {
    if (!event || typeof event.key !== 'string') {
      return false;
    }
    if (event.repeat === true) {
      return false;
    }
    if (event.isComposing === true || event.keyCode === 229) {
      return false;
    }
    // Exclude OS / browser shortcuts like Ctrl+A, Cmd+V, Alt+Tab.
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return false;
    }
    if (IGNORED_KEYS.has(event.key)) {
      return false;
    }
    // Only single printable characters (including space ' ') are recorded.
    return event.key.length === 1;
  }

  /**
   * Detects a held-down printable key repeat so the UI can block duplicate
   * un-timed characters while still allowing Backspace/Arrow repeats.
   */
  function isRepeatedPrintableKey(event) {
    if (!event || event.repeat !== true || typeof event.key !== 'string') {
      return false;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return false;
    }
    if (IGNORED_KEYS.has(event.key)) {
      return false;
    }
    return event.key.length === 1;
  }

  /**
   * Mutates `timestamps` to stay aligned with `Backspace` or `Delete`,
   * supporting both single-character deletion and selected range deletion.
   */
  function applyDeletion(timestamps, key, selectionStart, selectionEnd) {
    if (!Array.isArray(timestamps)) {
      return [];
    }
    const len = timestamps.length;
    const start = typeof selectionStart === 'number' ? Math.max(0, Math.min(selectionStart, len)) : len;
    const end = typeof selectionEnd === 'number' ? Math.max(start, Math.min(selectionEnd, len)) : start;

    if (end > start) {
      timestamps.splice(start, end - start);
      return timestamps;
    }

    if (key === 'Backspace' && start > 0) {
      timestamps.splice(start - 1, 1);
    } else if (key === 'Delete' && start < len) {
      timestamps.splice(start, 1);
    }
    return timestamps;
  }

  /**
   * Inserts/replaces a timestamp at the caret position so typing mid-string
   * or replacing highlighted text preserves `timestamps.length === value.length`.
   */
  function applyInsertion(timestamps, timestamp, selectionStart, selectionEnd) {
    if (!Array.isArray(timestamps)) {
      return [timestamp];
    }
    const len = timestamps.length;
    const start = typeof selectionStart === 'number' ? Math.max(0, Math.min(selectionStart, len)) : len;
    const end = typeof selectionEnd === 'number' ? Math.max(start, Math.min(selectionEnd, len)) : start;

    timestamps.splice(start, end - start, timestamp);
    return timestamps;
  }

  /**
   * Safety net run on `input` events to guarantee the strict invariant:
   * `timestamps.length === targetLength`.
   */
  function reconcileTimestamps(timestamps, targetLength, fallbackTimestamp) {
    const safeLength = Math.max(0, Number(targetLength) || 0);
    if (timestamps.length > safeLength) {
      timestamps.length = safeLength;
    } else if (timestamps.length < safeLength) {
      const stamp = typeof fallbackTimestamp === 'number' ? fallbackTimestamp : 0;
      while (timestamps.length < safeLength) {
        timestamps.push(stamp);
      }
    }
    return timestamps;
  }

  /**
   * Computes inter-key flight intervals in milliseconds from keydown timestamps.
   * For N characters (timestamps), returns N - 1 flight intervals.
   */
  function getIntervals(timestamps) {
    if (!Array.isArray(timestamps) || timestamps.length < 2) {
      return [];
    }
    const intervals = [];
    for (let i = 1; i < timestamps.length; i += 1) {
      intervals.push(timestamps[i] - timestamps[i - 1]);
    }
    return intervals;
  }

  /**
   * Averages an array of interval samples (e.g. 3 enrollment reps) gap-by-gap.
   */
  function averageProfiles(intervalSamples) {
    if (!Array.isArray(intervalSamples) || intervalSamples.length === 0) {
      throw new Error('At least one interval sample is required to build a profile.');
    }
    const gapCount = intervalSamples[0].length;
    for (let s = 1; s < intervalSamples.length; s += 1) {
      if (!Array.isArray(intervalSamples[s]) || intervalSamples[s].length !== gapCount) {
        throw new Error('All enrollment interval samples must have the exact same length.');
      }
    }
    const averaged = [];
    for (let i = 0; i < gapCount; i += 1) {
      let sum = 0;
      for (let s = 0; s < intervalSamples.length; s += 1) {
        sum += intervalSamples[s][i];
      }
      averaged.push(sum / intervalSamples.length);
    }
    return averaged;
  }

  /**
   * Normalizes intervals into relative rhythm proportions summing to 1.0,
   * removing overall typing-speed drift so fast vs slow typing of the same
   * cadence matches accurately.
   */
  function normalizeIntervals(intervals) {
    if (!Array.isArray(intervals) || intervals.length === 0) {
      return [];
    }
    const total = intervals.reduce(function (sum, value) {
      return sum + Math.max(0, value);
    }, 0);

    if (total <= 0) {
      return intervals.map(function () {
        return 0;
      });
    }
    return intervals.map(function (value) {
      return Math.max(0, value) / total;
    });
  }

  /**
   * Evaluates an unlock attempt against the enrolled average interval profile.
   *
   * Strict ms mode (`mode: 'strict'`):
   *   For each gap i:
   *     ratio = |actual[i] - expected[i]| / max(expected[i], 1)
   *     pairScore = max(0, 1 - ratio) * 100
   *   Example: saved 200ms typed in 300ms -> |300-200|/200 = 0.50 -> 50.0%
   *
   * Normalized Rhythm mode (`mode: 'normalized'`):
   *   First converts both expected and actual intervals into proportions of
   *   total phrase duration (`normalizeIntervals`), then applies the exact same
   *   relative-error formula with denominator guard `max(expectedProp, 1e-6)`.
   */
  function scoreAttempt(expectedIntervals, actualIntervals, options) {
    const opts = options || {};
    const mode = opts.mode === 'normalized' ? 'normalized' : DEFAULT_MODE;
    const rawThreshold = typeof opts.threshold === 'number' ? opts.threshold : DEFAULT_THRESHOLD;
    const threshold = Math.max(0, Math.min(100, rawThreshold));
    const passphraseMatches = opts.passphraseMatches !== false;

    const exp = Array.isArray(expectedIntervals) ? expectedIntervals : [];
    const act = Array.isArray(actualIntervals) ? actualIntervals : [];
    const expectedTotalMs = exp.reduce(function (sum, v) { return sum + Math.max(0, v); }, 0);
    const actualTotalMs = act.reduce(function (sum, v) { return sum + Math.max(0, v); }, 0);
    const lengthsMatch = exp.length > 0 && exp.length === act.length;

    if (!lengthsMatch) {
      return {
        mode: mode,
        threshold: roundTo(threshold, 1),
        toleranceBand: roundTo(100 - threshold, 1),
        passphraseMatches: passphraseMatches,
        lengthsMatch: false,
        similarity: 0,
        passed: false,
        pairs: [],
        expectedTotalMs: roundTo(expectedTotalMs, 1),
        actualTotalMs: roundTo(actualTotalMs, 1),
        tempoRatio: expectedTotalMs > 0 ? roundTo(actualTotalMs / expectedTotalMs, 2) : 1
      };
    }

    const expSeries = mode === 'normalized' ? normalizeIntervals(exp) : exp;
    const actSeries = mode === 'normalized' ? normalizeIntervals(act) : act;
    const minDenom = mode === 'normalized' ? NORMALIZED_MIN_DENOM : STRICT_MIN_DENOM;

    const pairs = [];
    let scoreSum = 0;

    for (let i = 0; i < exp.length; i += 1) {
      const expVal = expSeries[i];
      const actVal = actSeries[i];
      const denom = Math.max(expVal, minDenom);
      const ratio = Math.abs(actVal - expVal) / denom;
      const pairScore = Math.max(0, 1 - ratio) * 100;
      const roundedPairScore = roundTo(pairScore, 1);

      let status = 'miss';
      if (pairScore >= threshold) {
        status = 'match';
      } else if (pairScore >= Math.max(0, threshold - 20)) {
        status = 'warn';
      }

      scoreSum += pairScore;
      pairs.push({
        index: i,
        expectedMs: roundTo(exp[i], 1),
        actualMs: roundTo(act[i], 1),
        deltaMs: roundTo(act[i] - exp[i], 1),
        expectedShare: mode === 'normalized' ? roundTo(expVal * 100, 1) : null,
        actualShare: mode === 'normalized' ? roundTo(actVal * 100, 1) : null,
        ratio: roundTo(ratio, 4),
        score: roundedPairScore,
        status: status
      });
    }

    const similarity = roundTo(scoreSum / exp.length, 1);
    const passed = passphraseMatches && lengthsMatch && similarity >= threshold;

    return {
      mode: mode,
      threshold: roundTo(threshold, 1),
      toleranceBand: roundTo(100 - threshold, 1),
      passphraseMatches: passphraseMatches,
      lengthsMatch: true,
      similarity: similarity,
      passed: passed,
      pairs: pairs,
      expectedTotalMs: roundTo(expectedTotalMs, 1),
      actualTotalMs: roundTo(actualTotalMs, 1),
      tempoRatio: expectedTotalMs > 0 ? roundTo(actualTotalMs / expectedTotalMs, 2) : 1
    };
  }

  /**
   * Returns human-readable strictness tier for the Tolerance Slider.
   */
  function getStrictnessLabel(threshold) {
    if (threshold >= 85) {
      return 'Strict';
    }
    if (threshold >= 65) {
      return 'Balanced';
    }
    return 'Relaxed';
  }

  /**
   * Formats signed millisecond delta (e.g. "+100ms", "-42ms", "0ms").
   */
  function formatDelta(deltaMs) {
    const rounded = Math.round(deltaMs);
    if (rounded === 0) {
      return '0ms';
    }
    return (rounded > 0 ? '+' : '') + rounded + 'ms';
  }

  /**
   * Builds readable gap transition labels like ['s→c', 'c→r', ...] with '␣' for spaces.
   */
  function getGapLabels(phrase) {
    if (typeof phrase !== 'string' || phrase.length < 2) {
      return [];
    }
    const labels = [];
    for (let i = 1; i < phrase.length; i += 1) {
      const from = phrase[i - 1] === ' ' ? '␣' : phrase[i - 1];
      const to = phrase[i] === ' ' ? '␣' : phrase[i];
      labels.push(from + '→' + to);
    }
    return labels;
  }

  return {
    REQUIRED_REPS: REQUIRED_REPS,
    MIN_PASSPHRASE_LENGTH: MIN_PASSPHRASE_LENGTH,
    MAX_PASSPHRASE_LENGTH: MAX_PASSPHRASE_LENGTH,
    DEFAULT_THRESHOLD: DEFAULT_THRESHOLD,
    DEFAULT_MODE: DEFAULT_MODE,
    IGNORED_KEYS: IGNORED_KEYS,
    roundTo: roundTo,
    shouldRecordKey: shouldRecordKey,
    isRepeatedPrintableKey: isRepeatedPrintableKey,
    applyDeletion: applyDeletion,
    applyInsertion: applyInsertion,
    reconcileTimestamps: reconcileTimestamps,
    getIntervals: getIntervals,
    averageProfiles: averageProfiles,
    normalizeIntervals: normalizeIntervals,
    scoreAttempt: scoreAttempt,
    getStrictnessLabel: getStrictnessLabel,
    formatDelta: formatDelta,
    getGapLabels: getGapLabels
  };
});
