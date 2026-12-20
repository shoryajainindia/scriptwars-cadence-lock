# CadenceLock (Lite) — Keystroke Rhythm Authenticator

**[Live Demo → shoryajainindia.github.io/scriptwars-cadence-lock](https://shoryajainindia.github.io/scriptwars-cadence-lock/)**

> **Script Wars 2026 · Task #01 (100 pts)**  
> A pure-frontend biometric vault that authenticates **how** you type a passphrase — not just **what** you type — using high-resolution `performance.now()` inter-key flight timings.

---

## Highlights & Bonus Features

- **100% Pure Vanilla HTML5, CSS3 & JavaScript** — zero frameworks, zero math/biometric libraries, zero external fonts/CDNs, zero network requests. Works identically over `http(s)://` and `file://` via classic deferred scripts under `window.CadenceLock`.
- **3D Spatial Glassmorphic Biometric Vault** — obsidian studio backdrop with dynamic state-reactive glow (`idle` cyan → `enrolling` amber → `unlocked` emerald → `denied` crimson), layered `backdrop-filter: blur(22px)` card with specular rim, sculptural rotating Vault Ring progress arc, and an animated mechanical padlock whose shackle physically lifts open on `UNLOCKED` and shakes tight on `DENIED`.
- **Live Equalizer-Style Cadence Waveform** — vertical dual-bar visualization per character transition (`s→c`, `c→r`, …) showing **Expected (ghost rail)** vs **Actual (glowing extruded bar)** with hover/focus tooltips displaying exact expected ms, actual ms, signed millisecond delta (`+100ms`), and pair match score.
- **3-Rep Enrollment Flow** — records 3 exact consecutive repetitions (default placeholder `"script wars 2026"`), shows a live `Rep 1/3 → 2/3 → 3/3` progress tracker, and averages flight gaps into a persistent biometric profile.
- **Clipboard & Key-Repeat Hardening** — blocks `paste`, `drop`, and `cut` with inline accessible toast notifications; ignores OS key-repeat on printable characters; strictly maintains `timestamps.length === input.value.length`.
- **Tolerance Slider with Live Re-Scoring** — continuously adjustable `50%`–`90%` required match threshold with instant tier readout (e.g., `Balanced · Required Match: 70% (±30% tolerance)`), quick presets (`Relaxed 50%`, `Balanced 70%`, `Strict 85%`), and real-time verdict updates.
- **Bonus — Scoring Mode Toggle (`Strict ms Mode` vs `Normalized Rhythm`)** — switch seamlessly between exact millisecond comparison and speed-independent relative rhythm proportions (a phrase typed 2× slower with identical cadence scores **100.0%** in Normalized mode!).
- **Bonus — Attempt History Log** — persists the last **5** unlock attempts in `localStorage` with local timestamp, scoring mode, tempo ratio, match %, and `UNLOCKED` / `DENIED` badge (rendered strictly via `textContent`).
- **Accessibility & Security** — semantic `<main>`, `<section>`, `<form>`, and `<output>` elements, `aria-live="polite"` announcements, keyboard-focusable waveform bars, XSS-safe DOM rendering (`textContent` / `createElement` only — zero user-data `innerHTML`), and full `@media (prefers-reduced-motion: reduce)` support.

---

## Project Structure

```text
cadence-lock/
├── index.html      # Semantic HTML5 shell, 3D vault SVG, accessible tabs/forms/outputs
├── styles.css      # Dynamic CSS custom properties, glassmorphic 3D UI, responsive + reduced motion
├── js/
│   ├── engine.js   # Pure Node-testable timing, scoring & keystroke state machine (window.CadenceLock.engine)
│   ├── storage.js  # localStorage persistence for profile, last 5 attempts & settings (in-memory fallback)
│   └── app.js      # UI controller, strict keystroke sync, live waveform & instant re-scoring
└── README.md       # Documentation, data schemas, verification & verbatim Q1/Q2 answers
```

---

## Algorithm

### 1. Inter-Key Flight Intervals (`getIntervals`)
Uses high-resolution monotonic timestamps from `performance.now()` (never `Date.now()`):

```js
// js/engine.js:174-183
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
```

For a passphrase of `N` characters, `timestamps.length === N` and `intervals.length === N - 1`.

### 2. Enrollment Template Averaging (`averageProfiles`)
After 3 exact repetitions of the passphrase, each character-gap position `i` is averaged arithmetically across all 3 samples:

```text
expected[i] = (sample_1[i] + sample_2[i] + sample_3[i]) / 3
```

### 3. Normalization (`normalizeIntervals`) — *Bonus Normalized Rhythm Mode*
Removes overall typing speed so a user typing 2× faster or 2× slower with the same proportional cadence still authenticates:

```text
norm[i] = max(0, interval[i]) / sum(max(0, interval[j]))
```

For example, `[200, 400]` (total `600ms`) and `[400, 800]` (total `1200ms`) both normalize to `[1/3, 2/3]` and score **100.0%**.  
*(Note: Because normalization divides by total duration, passphrases with ≥ 3 characters / ≥ 2 gaps are required for meaningful relative rhythm.)*

### 4. Similarity Scoring (`scoreAttempt`)
For each gap `i`:

- **Strict ms Mode (`mode: 'strict'`):**
  ```text
  denom     = max(expected[i], 1)
  ratio     = |actual[i] - expected[i]| / denom
  pairScore = max(0, 1 - ratio) * 100
  ```
- **Normalized Rhythm Mode (`mode: 'normalized'`):**  
  Applies the exact same relative-error formula to normalized proportions with `denom = max(expectedProp[i], 1e-6)`.

Overall similarity and verdict:

```text
similarity = round1( (1 / M) * sum(pairScore[i]) )
passed     = passphraseMatches && lengthsMatch && similarity >= threshold
```

Where `threshold` is controlled live by the Tolerance Slider (`50`–`90`), displayed alongside its tolerance band `±(100 - threshold)%`.

---

## `localStorage` Data Format

All data stays 100% on the user's device under three readable keys:

### `cadence-lock.v1.profile`
```json
{
  "version": 1,
  "passphrase": "script wars 2026",
  "samples": [
    [118.4, 94.2, 132.1],
    [122.0, 91.8, 128.6],
    [119.6, 97.0, 129.3]
  ],
  "averageIntervals": [120.0, 94.33, 130.0],
  "createdAt": "2026-12-20T05:30:00.000Z"
}
```

### `cadence-lock.v1.attempts` (capped at last 5, newest-first)
```json
[
  {
    "id": "1797744600000",
    "timestamp": "2026-12-20T05:30:12.000Z",
    "mode": "strict",
    "similarity": 86.4,
    "threshold": 70,
    "passed": true,
    "passphraseMatches": true,
    "tempoRatio": 1.04,
    "expectedTotalMs": 1940.2,
    "actualTotalMs": 2017.8
  }
]
```

### `cadence-lock.v1.settings`
```json
{
  "mode": "strict",
  "threshold": 70
}
```

If `localStorage` is unavailable (e.g., restricted private-browsing contexts), `js/storage.js` automatically falls back to an in-memory store and displays a subtle warning toast.

---

## Screenshots

![CadenceLock — Biometric Vault (Purple · Black · White Theme)](./screenshots/preview.png)

*Live capture from `https://shoryajainindia.github.io/scriptwars-cadence-lock/` showing the precision mechanical dial SVG, live harmonic wave `<canvas>` backdrop, and real-time `performance.now()` equalizer cadence bars (`c→a 122ms`, `a→d 123ms`, `d→e 122ms`).*

> **Try it live:** Enroll any 4–64 character passphrase 3 consecutive times, switch between **Strict ms Mode** and **Normalized Rhythm Mode**, drag the tolerance slider to watch live re-scoring, or toggle between **Purple · Black · White**, **Burgundy · Black**, and **Light** themes.

---

## Running & Deployment

### Open Locally (Zero Build Step)
- **Direct file:** Open `index.html` directly in any modern browser (`file://` works because scripts are classic deferred tags with no ES modules or CORS fetches).
- **Local static server (optional):**
  ```bash
  npx serve .
  # or: python -m http.server 8080
  ```

### Deploy as a Static Site
- **GitHub Pages:** Push `cadence-lock/` contents to a branch root or `/docs`, then enable **Settings → Pages → Deploy from branch**.
- **Netlify Drop:** Drag the `cadence-lock/` folder onto Netlify Drop — zero build command, zero publish config.
- **Vercel Static:** Deploy the folder as a static site (Framework Preset: `Other`, Build Command: none).

---

## Unit Tests (`js/engine.js`)

Run with Node.js (zero packages required):

```bash
node -e "
const assert = require('node:assert/strict');
const e = require('./js/engine.js');
assert.deepEqual(e.getIntervals([100, 300, 450, 850]), [200, 150, 400]);
assert.deepEqual(e.scoreAttempt([200], [300], { mode: 'strict', threshold: 70 }).similarity, 50);
assert.equal(e.scoreAttempt([200], [300], { mode: 'strict', threshold: 70 }).passed, false);
assert.equal(e.scoreAttempt([200], [300], { mode: 'strict', threshold: 45 }).passed, true);
assert.equal(e.scoreAttempt([200, 400], [400, 800], { mode: 'normalized', threshold: 70 }).similarity, 100);
assert.deepEqual(e.averageProfiles([[100, 200, 300], [200, 250, 300], [300, 150, 300]]), [200, 200, 300]);
console.log('ALL TESTS PASSED');
"
```

---

## Script Wars 2026 — Written Verification Answers

### Q1: Trace what happens to `timestamps` when a user types 5 letters, presses `Backspace` twice, and holds `Shift` to type a capital letter — showing how `timestamps.length === input.value.length` always holds.

Every keystroke passes through `handleKeydown` (`js/app.js:340-373`) and the `input` safety net `handleInput` (`js/app.js:375-381`), backed by pure helpers in `js/engine.js`:

1. **User types 5 lowercase letters (e.g., `a`, `b`, `c`, `d`, `e`):**  
   For each `keydown`, `shouldRecordKey(event)` (`js/engine.js:74-93`) verifies `event.repeat !== true`, `!event.isComposing`, no `ctrlKey`/`metaKey`/`altKey` shortcut modifiers, not in `IGNORED_KEYS`, and `event.key.length === 1`. All 5 pass, so `handleKeydown` captures `const now = performance.now()` (`js/app.js:366`) and calls `applyInsertion(state.currentTimestamps, now, start, end)` (`js/engine.js:141-150`, invoked at `js/app.js:369`).  
   - **State:** `input.value = "abcde"` (length `5`), `state.currentTimestamps = [t0, t1, t2, t3, t4]` (length `5`).

2. **User presses `Backspace` twice:**  
   `handleKeydown` matches `event.key === 'Backspace' || event.key === 'Delete'` (`js/app.js:352-357`) and calls `applyDeletion(state.currentTimestamps, event.key, start, end)` (`js/engine.js:116-135`).  
   - **1st `Backspace` (`start = 5, end = 5`):** `timestamps.splice(4, 1)` removes `t4`.  
     `input.value = "abcd"` (length `4`), `state.currentTimestamps = [t0, t1, t2, t3]` (length `4`).
   - **2nd `Backspace` (`start = 4, end = 4`):** `timestamps.splice(3, 1)` removes `t3`.  
     `input.value = "abc"` (length `3`), `state.currentTimestamps = [t0, t1, t2]` (length `3`).  
   *(If the user had highlighted a selection range `end > start`, `applyDeletion` removes the entire slice `timestamps.splice(start, end - start)` in one step.)*

3. **User holds `Shift` (even long enough to trigger OS key repeats):**  
   `event.key` is `'Shift'`, which is in `IGNORED_KEYS` (`js/engine.js:24-55`) and also has `event.key.length !== 1`.  
   - `isRepeatedPrintableKey(event)` (`js/engine.js:99-110`) returns `false` (so holding `Shift` is not blocked or warned).  
   - `shouldRecordKey(event)` (`js/engine.js:74-93`) returns `false` for both the initial press and any repeat events.  
   - **State unchanged:** `input.value = "abc"` (length `3`), `state.currentTimestamps = [t0, t1, t2]` (length `3`). No bogus timestamp is ever pushed for `Shift`.

4. **User types capital `A` while still holding `Shift`:**  
   `event.key` is `'A'` (`shiftKey: true`, `ctrlKey: false`, `metaKey: false`, `altKey: false`, `repeat: false`).  
   - `shouldRecordKey(event)` returns `true` (`'A'.length === 1` and `Shift` does not disqualify a printable character).  
   - `applyInsertion` inserts `t5 = performance.now()` at `selectionStart = 3`.  
   - **Final state:** `input.value = "abcA"` (length `4`), `state.currentTimestamps = [t0, t1, t2, t5]` (length `4`).

5. **Post-edit reconciliation invariant (`handleInput` + `reconcileTimestamps`):**  
   Immediately after the browser mutates `input.value`, `handleInput` (`js/app.js:375-381`) calls `reconcileTimestamps(state.currentTimestamps, input.value.length, performance.now())` (`js/engine.js:157-168`). If any IME/undo/mobile-keyboard quirk ever caused drift, `reconcileTimestamps` truncates or pads the array so `state.currentTimestamps.length === input.value.length` **always** holds (reflected live in the `Sync: OK` badge).

---

### Q2: If a saved gap is `200ms` and the user types that gap in `300ms`, what exact score does `scoreAttempt` produce? And what exactly changes when the user drags the tolerance slider?

#### Exact Calculation (`js/engine.js:246-331`, Strict ms Mode)
Given `expectedIntervals = [200]`, `actualIntervals = [300]`, `options = { mode: 'strict', threshold: 70 }`:

1. `expVal = 200`, `actVal = 300`, `minDenom = STRICT_MIN_DENOM = 1` (`js/engine.js:277`).
2. `denom = Math.max(expVal, minDenom) = Math.max(200, 1) = 200` (`js/engine.js:285`).
3. `ratio = Math.abs(actVal - expVal) / denom = Math.abs(300 - 200) / 200 = 100 / 200 = 0.5` (`js/engine.js:286`).
4. `pairScore = Math.max(0, 1 - ratio) * 100 = Math.max(0, 1 - 0.5) * 100 = 50` (`js/engine.js:287`).
5. `similarity = roundTo(scoreSum / exp.length, 1) = roundTo(50 / 1, 1) = 50` — displayed as **`50.0%`** (`js/engine.js:311`).
6. Pass/fail check (`js/engine.js:312`):
   ```js
   const passed = passphraseMatches && lengthsMatch && similarity >= threshold;
   ```
   - At default `threshold = 70` (`±30%` tolerance): `50 >= 70` is **`false` → `DENIED`**.
   - At `threshold = 45` (`±55%` tolerance): `50 >= 45` is **`true` → `UNLOCKED`**.

#### What Exactly Changes When Dragging the Tolerance Slider (`setThreshold`, `js/app.js:993-1001`)
Dragging `#tolerance-slider` (range `50`–`90`) fires `setThreshold(event.target.value)`, which:

1. **Does NOT change the raw `similarity` percentage** (the `200ms` vs `300ms` gap remains **`50.0%`**).
2. **Updates `state.settings.threshold`** (clamped `50..90`) and persists it to `localStorage` (`cadence-lock.v1.settings`).
3. **Updates the slider UI readout** (`updateControlsUi`) — showing both the required match % and its tolerance band (`±(100 - threshold)%`) plus the tier label (`Strict` ≥ 85%, `Balanced` ≥ 65%, `Relaxed` < 65%).
4. **Immediately re-evaluates the last unlock attempt** (`evaluateAndDisplayLastAttempt(false)`, `js/app.js:558-634`) without adding a duplicate history row:
   - Updates `passed = passphraseMatches && lengthsMatch && similarity >= threshold`.
   - Flips the **Verdict Banner** (`UNLOCKED` ↔ `DENIED`), **Vault Ring / Padlock** (shackle opens ↔ locks tight), and **ambient CSS `--vault-accent`** (emerald ↔ crimson) live as you drag.
   - Re-classifies every equalizer bar's color status (`match` if `pairScore >= threshold`, `warn` if `pairScore >= max(0, threshold - 20)`, else `miss`, per `js/engine.js:290-295`).
