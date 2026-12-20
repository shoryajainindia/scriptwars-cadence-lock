/* ==========================================================================
   CadenceLock (Lite) — UI Controller & Live Keystroke State Machine
   Depends on window.CadenceLock.engine and window.CadenceLock.storage
   ========================================================================== */
(function (root) {
  'use strict';

  const engine = root.CadenceLock && root.CadenceLock.engine;
  const storage = root.CadenceLock && root.CadenceLock.storage;

  if (!engine || !storage) {
    return;
  }

  const state = {
    viewMode: 'enroll',        // 'enroll' | 'unlock'
    vaultState: 'idle',        // 'idle' | 'enrolling' | 'unlocked' | 'denied'
    profile: null,             // { version, passphrase, samples, averageIntervals, createdAt }
    attempts: [],              // max 5 newest-first
    settings: { mode: 'strict', threshold: 70 },
    enrollTarget: '',          // locked in after Rep 1 succeeds
    enrollSamples: [],         // collected interval arrays (0..3)
    currentTimestamps: [],     // strictly synced: length === activeInput.value.length
    lastAttempt: null,         // { passphrase, passphraseMatches, actualIntervals, timestamp }
    showEnrollText: true,
    showUnlockText: false,
    showTargetPhrase: true,
    toastTimer: null,
    resetArmed: false,
    resetTimer: null
  };

  // Cached DOM references
  const dom = {};

  function cacheDom() {
    dom.body = document.body;
    dom.vaultCard = document.getElementById('vault-card');
    dom.statusText = document.getElementById('vault-status-text');
    dom.btnResetProfile = document.getElementById('btn-reset-profile');
    dom.heroScore = document.getElementById('hero-score-output');
    dom.heroSub = document.getElementById('hero-sub-output');

    dom.modeSwitcher = document.querySelector('.mode-switcher');
    dom.tabEnroll = document.getElementById('tab-enroll');
    dom.tabUnlock = document.getElementById('tab-unlock');
    dom.panelEnroll = document.getElementById('panel-enroll');
    dom.panelUnlock = document.getElementById('panel-unlock');
    dom.toast = document.getElementById('toast-banner');

    // Enroll panel
    dom.repSteps = [
      document.getElementById('rep-step-1'),
      document.getElementById('rep-step-2'),
      document.getElementById('rep-step-3')
    ];
    dom.repConns = [
      document.getElementById('rep-conn-1'),
      document.getElementById('rep-conn-2')
    ];
    dom.repCounter = document.getElementById('rep-counter-output');
    dom.enrollTargetStrip = document.getElementById('enroll-target-strip');
    dom.enrollTargetText = document.getElementById('enroll-target-text');
    dom.btnEnrollRestart = document.getElementById('btn-enroll-restart');
    dom.enrollForm = document.getElementById('enroll-form');
    dom.enrollLabel = document.getElementById('enroll-input-label');
    dom.enrollInput = document.getElementById('enroll-input');
    dom.btnToggleEnrollMask = document.getElementById('btn-toggle-enroll-mask');
    dom.enrollChars = document.getElementById('enroll-chars');
    dom.enrollGaps = document.getElementById('enroll-gaps');
    dom.enrollSync = document.getElementById('enroll-sync');
    dom.enrollElapsed = document.getElementById('enroll-elapsed');
    dom.btnEnrollSubmit = document.getElementById('btn-enroll-submit');
    dom.btnEnrollClear = document.getElementById('btn-enroll-clear');

    // Unlock panel
    dom.unlockEmpty = document.getElementById('unlock-empty-state');
    dom.unlockActive = document.getElementById('unlock-active-area');
    dom.btnGoEnroll = document.getElementById('btn-go-enroll');
    dom.unlockTargetText = document.getElementById('unlock-target-text');
    dom.btnToggleTarget = document.getElementById('btn-toggle-target');
    dom.unlockForm = document.getElementById('unlock-form');
    dom.unlockInput = document.getElementById('unlock-input');
    dom.btnToggleUnlockMask = document.getElementById('btn-toggle-unlock-mask');
    dom.unlockChars = document.getElementById('unlock-chars');
    dom.unlockGaps = document.getElementById('unlock-gaps');
    dom.unlockSync = document.getElementById('unlock-sync');
    dom.unlockElapsed = document.getElementById('unlock-elapsed');
    dom.btnUnlockSubmit = document.getElementById('btn-unlock-submit');
    dom.btnUnlockClear = document.getElementById('btn-unlock-clear');

    // Verdict banner
    dom.verdictBanner = document.getElementById('verdict-banner');
    dom.verdictStamp = document.getElementById('verdict-stamp');
    dom.verdictScore = document.getElementById('verdict-score');
    dom.verdictDetail = document.getElementById('verdict-detail');
    dom.verdictModePill = document.getElementById('verdict-mode-pill');
    dom.verdictThresholdPill = document.getElementById('verdict-threshold-pill');
    dom.verdictTempoPill = document.getElementById('verdict-tempo-pill');

    // Cadence visualizer
    dom.cadenceSubtitle = document.getElementById('cadence-subtitle');
    dom.cadenceBars = document.getElementById('cadence-bars');
    dom.guideMax = document.getElementById('guide-max');
    dom.guideMid = document.getElementById('guide-mid');
    dom.guideMin = document.getElementById('guide-min');
    dom.focusReadout = document.getElementById('cadence-focus-readout');
    dom.statAvgGap = document.getElementById('stat-avg-gap');
    dom.statTotalMs = document.getElementById('stat-total-ms');
    dom.statTempo = document.getElementById('stat-tempo');
    dom.statMode = document.getElementById('stat-mode');

    // Controls
    dom.btnModeStrict = document.getElementById('btn-mode-strict');
    dom.btnModeNormalized = document.getElementById('btn-mode-normalized');
    dom.scoringModeHint = document.getElementById('scoring-mode-hint');
    dom.toleranceSlider = document.getElementById('tolerance-slider');
    dom.toleranceOutput = document.getElementById('tolerance-output');
    dom.presetBtns = Array.prototype.slice.call(document.querySelectorAll('.preset-btn'));

    // History
    dom.btnClearHistory = document.getElementById('btn-clear-history');
    dom.historyEmpty = document.getElementById('history-empty');
    dom.historyList = document.getElementById('history-list');
  }

  function getActiveInput() {
    return state.viewMode === 'enroll' ? dom.enrollInput : dom.unlockInput;
  }

  function setVaultState(nextState, ringProgress, heroMetric, heroCaption) {
    state.vaultState = nextState;
    dom.body.setAttribute('data-state', nextState);
    dom.statusText.textContent = nextState.toUpperCase();

    if (typeof ringProgress === 'number') {
      const clamped = Math.max(0, Math.min(1, ringProgress));
      dom.body.style.setProperty('--vault-ring-progress', String(clamped));
    }
    if (typeof heroMetric === 'string') {
      dom.heroScore.textContent = heroMetric;
    }
    if (typeof heroCaption === 'string') {
      dom.heroSub.textContent = heroCaption;
    }
  }

  function showToast(message, tone) {
    if (state.toastTimer) {
      window.clearTimeout(state.toastTimer);
    }
    dom.toast.textContent = message;
    dom.toast.setAttribute('data-tone', tone || 'info');
    dom.toast.hidden = false;
    state.toastTimer = window.setTimeout(function () {
      dom.toast.hidden = true;
    }, 3400);
  }

  function hideToast() {
    if (state.toastTimer) {
      window.clearTimeout(state.toastTimer);
      state.toastTimer = null;
    }
    dom.toast.hidden = true;
  }

  function resetCurrentInput(clearField) {
    state.currentTimestamps = [];
    if (clearField) {
      dom.enrollInput.value = '';
      dom.unlockInput.value = '';
    }
    updateTelemetry();
  }

  function updateTelemetry() {
    const activeInput = getActiveInput();
    const charLen = activeInput.value.length;
    const stampLen = state.currentTimestamps.length;
    const gapCount = Math.max(0, stampLen - 1);
    const elapsed = stampLen >= 2
      ? Math.max(0, Math.round(state.currentTimestamps[stampLen - 1] - state.currentTimestamps[0]))
      : 0;
    const inSync = stampLen === charLen;

    if (state.viewMode === 'enroll') {
      dom.enrollChars.textContent = String(charLen);
      dom.enrollGaps.textContent = String(gapCount);
      dom.enrollSync.textContent = inSync ? 'OK' : 'SYNC';
      dom.enrollSync.classList.toggle('is-drift', !inSync);
      dom.enrollElapsed.textContent = elapsed + 'ms';
    } else {
      dom.unlockChars.textContent = String(charLen);
      dom.unlockGaps.textContent = String(gapCount);
      dom.unlockSync.textContent = inSync ? 'OK' : 'SYNC';
      dom.unlockSync.classList.toggle('is-drift', !inSync);
      dom.unlockElapsed.textContent = elapsed + 'ms';
    }
  }

  function switchViewMode(mode, shouldFocus) {
    state.viewMode = mode === 'unlock' ? 'unlock' : 'enroll';
    const isEnroll = state.viewMode === 'enroll';

    dom.modeSwitcher.setAttribute('data-active', state.viewMode);
    dom.tabEnroll.setAttribute('aria-selected', String(isEnroll));
    dom.tabUnlock.setAttribute('aria-selected', String(!isEnroll));
    dom.panelEnroll.hidden = !isEnroll;
    dom.panelUnlock.hidden = isEnroll;

    resetCurrentInput(true);
    renderProfileVisibility();

    if (isEnroll) {
      updateEnrollUi();
      renderCadenceView();
      if (state.enrollSamples.length > 0) {
        setVaultState(
          'enrolling',
          state.enrollSamples.length / engine.REQUIRED_REPS,
          'REP ' + (state.enrollSamples.length + 1) + '/3',
          'Match the same rhythm to finish calibration.'
        );
      } else {
        setVaultState(
          'idle',
          0,
          'READY',
          'Enroll 3 rhythmic reps to forge your cadence key.'
        );
      }
    } else {
      if (state.lastAttempt && state.profile) {
        evaluateAndDisplayLastAttempt(false);
      } else if (state.profile) {
        dom.verdictBanner.hidden = true;
        setVaultState(
          'idle',
          1,
          'LOCKED',
          'Type your enrolled passphrase to verify your rhythm.'
        );
        renderCadenceView();
      } else {
        dom.verdictBanner.hidden = true;
        setVaultState(
          'idle',
          0,
          'EMPTY',
          'No profile saved yet. Enroll 3 reps first.'
        );
        renderCadenceView();
      }
    }

    if (shouldFocus) {
      if (isEnroll) {
        dom.enrollInput.focus();
      } else if (state.profile) {
        dom.unlockInput.focus();
      }
    }
  }

  function renderProfileVisibility() {
    const hasProfile = Boolean(state.profile);
    dom.btnResetProfile.hidden = !hasProfile;
    dom.unlockEmpty.hidden = hasProfile;
    dom.unlockActive.hidden = !hasProfile;

    if (hasProfile) {
      dom.unlockTargetText.textContent = state.showTargetPhrase
        ? state.profile.passphrase
        : '•'.repeat(state.profile.passphrase.length);
      dom.btnToggleTarget.textContent = state.showTargetPhrase ? 'Hide' : 'Show';
      dom.btnToggleTarget.setAttribute('aria-pressed', String(state.showTargetPhrase));
    }
  }

  function updateEnrollUi() {
    const doneCount = state.enrollSamples.length;
    const currentRep = Math.min(doneCount + 1, engine.REQUIRED_REPS);

    for (let i = 0; i < engine.REQUIRED_REPS; i += 1) {
      const stepEl = dom.repSteps[i];
      if (i < doneCount) {
        stepEl.setAttribute('data-rep-state', 'done');
      } else if (i === doneCount) {
        stepEl.setAttribute('data-rep-state', 'active');
      } else {
        stepEl.setAttribute('data-rep-state', 'pending');
      }
    }

    dom.repConns[0].classList.toggle('is-done', doneCount >= 1);
    dom.repConns[1].classList.toggle('is-done', doneCount >= 2);
    dom.repCounter.textContent = 'Rep ' + currentRep + '/' + engine.REQUIRED_REPS;

    if (doneCount > 0 && state.enrollTarget) {
      dom.enrollTargetStrip.hidden = false;
      dom.enrollTargetText.textContent = state.enrollTarget;
      dom.enrollLabel.textContent = 'Repeat your exact passphrase (Rep ' + currentRep + '/3)';
      dom.btnEnrollSubmit.textContent = doneCount === engine.REQUIRED_REPS - 1
        ? 'Save Cadence Profile'
        : 'Record Rep ' + currentRep + '/' + engine.REQUIRED_REPS;
    } else {
      dom.enrollTargetStrip.hidden = true;
      dom.enrollLabel.textContent = 'Choose a passphrase (4–64 characters)';
      dom.btnEnrollSubmit.textContent = 'Record Rep 1/' + engine.REQUIRED_REPS;
    }
  }

  function updateControlsUi() {
    const isStrict = state.settings.mode === 'strict';
    dom.btnModeStrict.setAttribute('aria-pressed', String(isStrict));
    dom.btnModeNormalized.setAttribute('aria-pressed', String(!isStrict));
    dom.scoringModeHint.textContent = isStrict
      ? 'Exact millisecond gaps'
      : 'Relative proportions — speed-independent';
    dom.statMode.textContent = isStrict ? 'Strict ms' : 'Normalized';

    const threshold = state.settings.threshold;
    const toleranceBand = 100 - threshold;
    const tier = engine.getStrictnessLabel(threshold);
    dom.toleranceSlider.value = String(threshold);
    const pct = ((threshold - 50) / (90 - 50)) * 100;
    dom.toleranceSlider.style.setProperty('--slider-pct', pct + '%');
    dom.toleranceOutput.textContent =
      tier + ' · Required Match: ' + threshold + '% (±' + toleranceBand + '% tolerance)';

    dom.presetBtns.forEach(function (btn) {
      const target = Number(btn.getAttribute('data-threshold'));
      btn.classList.toggle('is-active', target === threshold);
    });
  }

  /* ------------------------------------------------------------------------
     Keystroke Capture Handlers (Strict Sync Invariant)
     ------------------------------------------------------------------------ */
  function handleKeydown(event) {
    const input = event.currentTarget;

    if (event.key === 'Escape') {
      event.preventDefault();
      resetCurrentInput(true);
      hideToast();
      showToast('Input cleared — ready to type cleanly.', 'info');
      renderCadenceView();
      return;
    }

    if (event.key === 'Backspace' || event.key === 'Delete') {
      const start = typeof input.selectionStart === 'number' ? input.selectionStart : input.value.length;
      const end = typeof input.selectionEnd === 'number' ? input.selectionEnd : input.value.length;
      engine.applyDeletion(state.currentTimestamps, event.key, start, end);
      return;
    }

    if (engine.isRepeatedPrintableKey(event)) {
      event.preventDefault();
      showToast('Key repeat ignored — tap each character individually.', 'warn');
      return;
    }

    if (engine.shouldRecordKey(event)) {
      const now = performance.now();
      const start = typeof input.selectionStart === 'number' ? input.selectionStart : input.value.length;
      const end = typeof input.selectionEnd === 'number' ? input.selectionEnd : input.value.length;
      engine.applyInsertion(state.currentTimestamps, now, start, end);
    }
    // Pure modifiers (Shift, Control, Alt, Meta, CapsLock, Tab, Arrow*, Enter) fall through
    // without touching `currentTimestamps`.
  }

  function handleInput(event) {
    const input = event.currentTarget;
    // Safety net guaranteeing timestamps.length === input.value.length invariant
    engine.reconcileTimestamps(state.currentTimestamps, input.value.length, performance.now());
    updateTelemetry();
    renderCadenceView();
  }

  function handleBlockedClipboard(event) {
    event.preventDefault();
    const label = event.type === 'drop'
      ? 'Drop blocked — type your passphrase to verify rhythm.'
      : event.type === 'cut'
        ? 'Cut blocked — use Backspace to edit while staying synced.'
        : 'Paste blocked — type your passphrase to verify rhythm.';
    showToast(label, 'warn');
  }

  /* ------------------------------------------------------------------------
     Enrollment Flow (3 Exact Consecutive Reps)
     ------------------------------------------------------------------------ */
  function handleEnrollSubmit(event) {
    event.preventDefault();
    const value = dom.enrollInput.value;
    engine.reconcileTimestamps(state.currentTimestamps, value.length, performance.now());

    if (value.length < engine.MIN_PASSPHRASE_LENGTH) {
      showToast('Passphrase must be at least ' + engine.MIN_PASSPHRASE_LENGTH + ' characters.', 'error');
      dom.enrollInput.focus();
      return;
    }
    if (value.length > engine.MAX_PASSPHRASE_LENGTH) {
      showToast('Passphrase must be ' + engine.MAX_PASSPHRASE_LENGTH + ' characters or fewer.', 'error');
      dom.enrollInput.focus();
      return;
    }

    const intervals = engine.getIntervals(state.currentTimestamps);
    if (intervals.length !== value.length - 1) {
      showToast('Timing sync drifted — clearing this rep. Please type naturally.', 'error');
      resetCurrentInput(true);
      return;
    }

    // Rep 1 locks in target passphrase
    if (state.enrollSamples.length === 0) {
      state.enrollTarget = value;
      state.enrollSamples.push(intervals);
      resetCurrentInput(true);
      updateEnrollUi();
      setVaultState(
        'enrolling',
        1 / engine.REQUIRED_REPS,
        'REP 2/3',
        'Great start! Type the same phrase again in your natural rhythm.'
      );
      showToast('Rep 1/3 captured! Type your passphrase again.', 'success');
      renderCadenceView();
      dom.enrollInput.focus();
      return;
    }

    // Rep 2 & Rep 3 must match exactly (case-sensitive)
    if (value !== state.enrollTarget) {
      resetCurrentInput(true);
      setVaultState(
        'denied',
        state.enrollSamples.length / engine.REQUIRED_REPS,
        'MISMATCH',
        'Text did not match Rep 1. Retry this repetition.'
      );
      showToast('Passphrase mismatch — retry Rep ' + (state.enrollSamples.length + 1) + '/3 exactly.', 'error');
      dom.enrollInput.focus();
      return;
    }

    state.enrollSamples.push(intervals);

    if (state.enrollSamples.length < engine.REQUIRED_REPS) {
      resetCurrentInput(true);
      updateEnrollUi();
      setVaultState(
        'enrolling',
        state.enrollSamples.length / engine.REQUIRED_REPS,
        'REP ' + (state.enrollSamples.length + 1) + '/3',
        'Almost locked in! One final rhythmic repetition.'
      );
      showToast('Rep ' + state.enrollSamples.length + '/3 captured! One more to seal the vault.', 'success');
      renderCadenceView();
      dom.enrollInput.focus();
      return;
    }

    // Completed all 3 reps — average into final biometric profile
    const averaged = engine.averageProfiles(state.enrollSamples);
    const profile = {
      version: 1,
      passphrase: state.enrollTarget,
      samples: state.enrollSamples.slice(),
      averageIntervals: averaged,
      createdAt: new Date().toISOString()
    };

    state.profile = profile;
    storage.saveProfile(profile);
    state.enrollSamples = [];
    state.enrollTarget = '';
    state.lastAttempt = null;
    resetCurrentInput(true);
    updateEnrollUi();
    renderProfileVisibility();

    const avgGap = Math.round(averaged.reduce(function (s, v) { return s + v; }, 0) / averaged.length);
    showToast(
      'Profile saved (' + averaged.length + ' gaps, avg ' + avgGap + 'ms). Ready to unlock!',
      'success'
    );
    switchViewMode('unlock', true);
    setVaultState(
      'unlocked',
      1,
      'ENROLLED',
      'Cadence key forged from 3 reps. Now test unlocking the vault!'
    );
  }

  function handleEnrollRestart() {
    state.enrollSamples = [];
    state.enrollTarget = '';
    resetCurrentInput(true);
    updateEnrollUi();
    setVaultState('idle', 0, 'READY', 'Enroll 3 rhythmic reps to forge your cadence key.');
    showToast('Enrollment reset — choose a fresh passphrase.', 'info');
    renderCadenceView();
    dom.enrollInput.focus();
  }

  /* ------------------------------------------------------------------------
     Unlock Flow & Live Re-Scoring
     ------------------------------------------------------------------------ */
  function handleUnlockSubmit(event) {
    event.preventDefault();
    if (!state.profile) {
      switchViewMode('enroll', true);
      showToast('Please enroll a passphrase profile first.', 'warn');
      return;
    }

    const value = dom.unlockInput.value;
    engine.reconcileTimestamps(state.currentTimestamps, value.length, performance.now());

    if (value.length === 0) {
      showToast('Type your passphrase to verify your keystroke rhythm.', 'warn');
      dom.unlockInput.focus();
      return;
    }

    const actualIntervals = engine.getIntervals(state.currentTimestamps);
    const passphraseMatches = value === state.profile.passphrase;

    state.lastAttempt = {
      passphrase: value,
      passphraseMatches: passphraseMatches,
      actualIntervals: actualIntervals,
      timestamp: new Date().toISOString()
    };

    const result = evaluateAndDisplayLastAttempt(true);
    resetCurrentInput(true);

    if (result && result.passed) {
      showToast('Cadence verified — Vault unlocked (' + result.similarity.toFixed(1) + '%).', 'success');
    } else if (result && !result.passphraseMatches) {
      showToast('Access denied — passphrase text did not match enrolled profile.', 'error');
    } else if (result) {
      showToast(
        'Access denied — rhythm ' + result.similarity.toFixed(1) + '% is below ' + result.threshold + '% threshold.',
        'error'
      );
    }
    dom.unlockInput.focus();
  }

  function evaluateAndDisplayLastAttempt(persistHistory) {
    if (!state.profile || !state.lastAttempt) {
      return null;
    }

    const result = engine.scoreAttempt(
      state.profile.averageIntervals,
      state.lastAttempt.actualIntervals,
      {
        mode: state.settings.mode,
        threshold: state.settings.threshold,
        passphraseMatches: state.lastAttempt.passphraseMatches
      }
    );

    // Update hero vault & ambient accent state
    if (result.passed) {
      setVaultState(
        'unlocked',
        result.similarity / 100,
        result.similarity.toFixed(1) + '%',
        'Rhythm authenticated. Vault shackle disengaged.'
      );
    } else {
      const reason = !result.passphraseMatches
        ? 'Passphrase text mismatch — exact case and spaces required.'
        : 'Rhythm similarity fell below the required ' + result.threshold + '% threshold.';
      setVaultState(
        'denied',
        Math.max(0.06, result.similarity / 100),
        result.similarity.toFixed(1) + '%',
        reason
      );
    }

    // Update verdict banner
    dom.verdictBanner.hidden = false;
    dom.verdictBanner.setAttribute('data-verdict', result.passed ? 'unlocked' : 'denied');
    dom.verdictStamp.textContent = result.passed ? 'UNLOCKED' : 'DENIED';
    dom.verdictScore.textContent = result.similarity.toFixed(1) + '%';

    if (result.passed) {
      dom.verdictDetail.textContent =
        'Matched enrolled cadence within ±' + result.toleranceBand + '% tolerance in ' +
        (result.mode === 'strict' ? 'Strict ms' : 'Normalized Rhythm') + ' mode.';
    } else if (!result.passphraseMatches) {
      dom.verdictDetail.textContent =
        'Passphrase characters did not match the enrolled template (case-sensitive check failed).';
    } else {
      dom.verdictDetail.textContent =
        'Score ' + result.similarity.toFixed(1) + '% is below required ' + result.threshold +
        '% match. Drag Tolerance or toggle mode to inspect live re-scoring.';
    }

    dom.verdictModePill.textContent = result.mode === 'strict' ? 'Strict ms' : 'Normalized';
    dom.verdictThresholdPill.textContent = 'Need ≥ ' + result.threshold + '%';
    dom.verdictTempoPill.textContent = result.tempoRatio.toFixed(2) + '× tempo';

    if (persistHistory) {
      state.attempts = storage.recordAttempt({
        id: state.lastAttempt.timestamp + '-' + Math.random().toString(36).slice(2, 7),
        timestamp: state.lastAttempt.timestamp,
        mode: result.mode,
        similarity: result.similarity,
        threshold: result.threshold,
        passed: result.passed,
        passphraseMatches: result.passphraseMatches,
        tempoRatio: result.tempoRatio,
        expectedTotalMs: result.expectedTotalMs,
        actualTotalMs: result.actualTotalMs
      });
      renderHistory();
    }

    renderCadenceComparison(result);
    return result;
  }

  /* ------------------------------------------------------------------------
     3D Equalizer-Style Live Visual Cadence Bar Renderer
     ------------------------------------------------------------------------ */
  function clearChildren(el) {
    while (el.firstChild) {
      el.removeChild(el.firstChild);
    }
  }

  function formatTotalMs(ms) {
    return Math.round(ms) + 'ms';
  }

  function setGuideScale(maxVal, unitSuffix) {
    dom.guideMax.textContent = Math.round(maxVal) + unitSuffix;
    dom.guideMid.textContent = Math.round(maxVal / 2) + unitSuffix;
    if (dom.guideMin) dom.guideMin.textContent = '0' + unitSuffix;
  }

  function buildBarSlot(opts) {
    const slot = document.createElement('div');
    slot.className = 'bar-slot';
    slot.setAttribute('data-status', opts.status);
    slot.setAttribute('tabindex', '0');
    slot.setAttribute('aria-label', opts.ariaLabel);

    const tooltip = document.createElement('div');
    tooltip.className = 'bar-tooltip';
    opts.tooltipLines.forEach(function (line, idx) {
      const span = document.createElement('div');
      span.textContent = line;
      if (idx === 0) {
        span.style.fontWeight = '700';
      }
      tooltip.appendChild(span);
    });

    const well = document.createElement('div');
    well.className = 'bar-well';

    if (typeof opts.expectedPct === 'number') {
      const expBar = document.createElement('div');
      expBar.className = 'bar-expected';
      expBar.style.height = Math.max(4, Math.min(100, opts.expectedPct)) + '%';
      well.appendChild(expBar);
    }

    if (typeof opts.actualPct === 'number') {
      const actBar = document.createElement('div');
      actBar.className = 'bar-actual';
      actBar.style.height = Math.max(4, Math.min(100, opts.actualPct)) + '%';
      well.appendChild(actBar);
    }

    const pairLabel = document.createElement('span');
    pairLabel.className = 'bar-pair';
    pairLabel.textContent = opts.pairLabel;

    const deltaLabel = document.createElement('span');
    deltaLabel.className = 'bar-delta';
    deltaLabel.textContent = opts.deltaLabel;

    slot.appendChild(tooltip);
    slot.appendChild(well);
    slot.appendChild(pairLabel);
    slot.appendChild(deltaLabel);

    const announce = function () {
      dom.focusReadout.textContent = opts.readout;
    };
    slot.addEventListener('mouseenter', announce);
    slot.addEventListener('focus', announce);

    return slot;
  }

  function renderCadenceEmpty(message) {
    clearChildren(dom.cadenceBars);
    const empty = document.createElement('div');
    empty.className = 'cadence-empty';
    empty.textContent = message;
    dom.cadenceBars.appendChild(empty);
    dom.statAvgGap.textContent = '—';
    dom.statTotalMs.textContent = '—';
    dom.statTempo.textContent = '—';
    setGuideScale(400, 'ms');
  }

  function renderCadenceComparison(result) {
    if (!result || !result.lengthsMatch || result.pairs.length === 0) {
      if (state.profile) {
        renderTemplatePreview(state.profile.passphrase, state.profile.averageIntervals, 'Enrolled template shown (passphrase length mismatch on last attempt).');
      } else {
        renderCadenceEmpty('No matching interval comparison to render yet.');
      }
      return;
    }

    const isNorm = result.mode === 'normalized';
    const labels = engine.getGapLabels(state.profile.passphrase);
    const pairs = result.pairs;
    const rawMax = pairs.reduce(function (m, p) {
      const a = isNorm ? p.actualShare : p.actualMs;
      const e = isNorm ? p.expectedShare : p.expectedMs;
      return Math.max(m, a, e);
    }, isNorm ? 10 : 120);
    const scaleMax = Math.ceil((rawMax * 1.15) / (isNorm ? 5 : 50)) * (isNorm ? 5 : 50);

    setGuideScale(scaleMax, isNorm ? '%' : 'ms');
    dom.cadenceSubtitle.textContent = isNorm
      ? 'Normalized Rhythm shares (% of total phrase time) — speed-independent'
      : 'Inter-key flight times in milliseconds (performance.now())';

    const avgActual = pairs.reduce(function (s, p) { return s + p.actualMs; }, 0) / pairs.length;
    dom.statAvgGap.textContent = Math.round(avgActual) + 'ms';
    dom.statTotalMs.textContent = formatTotalMs(result.actualTotalMs);
    dom.statTempo.textContent = result.tempoRatio.toFixed(2) + '×';

    clearChildren(dom.cadenceBars);
    const showShortDelta = pairs.length <= 18;

    pairs.forEach(function (pair, i) {
      const label = labels[i] || '#' + (i + 1);
      const expVal = isNorm ? pair.expectedShare : pair.expectedMs;
      const actVal = isNorm ? pair.actualShare : pair.actualMs;
      const deltaStr = isNorm
        ? (pair.actualShare - pair.expectedShare >= 0 ? '+' : '') + (pair.actualShare - pair.expectedShare).toFixed(1) + '%'
        : engine.formatDelta(pair.deltaMs);

      const line1 = label + ' · ' + pair.score.toFixed(1) + '% match';
      const line2 = isNorm
        ? 'Exp ' + pair.expectedShare.toFixed(1) + '% vs Act ' + pair.actualShare.toFixed(1) + '%'
        : 'Exp ' + Math.round(pair.expectedMs) + 'ms vs Act ' + Math.round(pair.actualMs) + 'ms';
      const line3 = isNorm
        ? 'Raw: ' + Math.round(pair.expectedMs) + 'ms → ' + Math.round(pair.actualMs) + 'ms'
        : 'Delta: ' + deltaStr;

      const slot = buildBarSlot({
        status: pair.status,
        expectedPct: (expVal / scaleMax) * 100,
        actualPct: (actVal / scaleMax) * 100,
        pairLabel: label,
        deltaLabel: showShortDelta ? deltaStr : Math.round(pair.score) + '%',
        tooltipLines: [line1, line2, line3],
        ariaLabel: label + ': expected ' + line2 + ', score ' + pair.score.toFixed(1) + ' percent',
        readout: line1 + '  |  ' + line2 + '  |  ' + line3
      });
      dom.cadenceBars.appendChild(slot);
    });

    dom.focusReadout.textContent =
      'Showing ' + pairs.length + ' gaps · Overall similarity ' + result.similarity.toFixed(1) +
      '% (' + (result.passed ? 'UNLOCKED' : 'DENIED') + ' vs ' + result.threshold + '% required).';
  }

  function renderTemplatePreview(phrase, intervals, customReadout) {
    if (!intervals || intervals.length === 0) {
      renderCadenceEmpty('Start typing a passphrase to see your live inter-key rhythm bars extrude in real time.');
      return;
    }

    const labels = engine.getGapLabels(phrase);
    const rawMax = Math.max.apply(null, intervals.concat([120]));
    const scaleMax = Math.ceil((rawMax * 1.15) / 50) * 50;
    const total = intervals.reduce(function (s, v) { return s + v; }, 0);
    const avg = total / intervals.length;

    setGuideScale(scaleMax, 'ms');
    dom.cadenceSubtitle.textContent = 'Inter-key flight times in milliseconds (performance.now())';
    dom.statAvgGap.textContent = Math.round(avg) + 'ms';
    dom.statTotalMs.textContent = formatTotalMs(total);
    dom.statTempo.textContent = '1.00×';

    clearChildren(dom.cadenceBars);
    intervals.forEach(function (ms, i) {
      const label = labels[i] || '#' + (i + 1);
      const slot = buildBarSlot({
        status: 'template',
        expectedPct: (ms / scaleMax) * 100,
        actualPct: (ms / scaleMax) * 100,
        pairLabel: label,
        deltaLabel: Math.round(ms) + 'ms',
        tooltipLines: [label + ' · Template', 'Avg: ' + Math.round(ms) + 'ms'],
        ariaLabel: label + ' template average ' + Math.round(ms) + ' milliseconds',
        readout: 'Template gap ' + label + ': average ' + Math.round(ms) + 'ms across 3 enrolled reps.'
      });
      dom.cadenceBars.appendChild(slot);
    });

    if (customReadout) {
      dom.focusReadout.textContent = customReadout;
    }
  }

  function renderCadenceView() {
    const activeInput = getActiveInput();
    const livePhrase = activeInput.value;
    const liveIntervals = engine.getIntervals(state.currentTimestamps);

    // 1. Live typing waveform (with optional expected ghost rail during Unlock or Enroll Rep 2/3)
    if (liveIntervals.length > 0) {
      const expectedRef = state.viewMode === 'unlock' && state.profile
        ? state.profile.averageIntervals
        : state.viewMode === 'enroll' && state.enrollSamples.length > 0
          ? engine.averageProfiles(state.enrollSamples)
          : null;

      const labels = engine.getGapLabels(livePhrase);
      const maxRef = expectedRef ? Math.max.apply(null, expectedRef.slice(0, liveIntervals.length).concat([0])) : 0;
      const rawMax = Math.max(maxRef, Math.max.apply(null, liveIntervals), 120);
      const scaleMax = Math.ceil((rawMax * 1.15) / 50) * 50;
      const total = liveIntervals.reduce(function (s, v) { return s + v; }, 0);

      setGuideScale(scaleMax, 'ms');
      dom.cadenceSubtitle.textContent = 'Inter-key flight times in milliseconds (performance.now())';
      dom.statAvgGap.textContent = Math.round(total / liveIntervals.length) + 'ms';
      dom.statTotalMs.textContent = formatTotalMs(total);
      if (expectedRef && expectedRef.length >= liveIntervals.length) {
        const expSliceSum = expectedRef.slice(0, liveIntervals.length).reduce(function (s, v) { return s + v; }, 0);
        dom.statTempo.textContent = expSliceSum > 0 ? (total / expSliceSum).toFixed(2) + '×' : '—';
      } else {
        dom.statTempo.textContent = 'LIVE';
      }

      clearChildren(dom.cadenceBars);
      liveIntervals.forEach(function (ms, i) {
        const label = labels[i] || '#' + (i + 1);
        const expMs = expectedRef && i < expectedRef.length ? expectedRef[i] : null;
        const deltaStr = expMs !== null ? engine.formatDelta(ms - expMs) : Math.round(ms) + 'ms';
        const lines = expMs !== null
          ? [label + ' · Live', 'Exp ' + Math.round(expMs) + 'ms vs Now ' + Math.round(ms) + 'ms', 'Delta: ' + deltaStr]
          : [label + ' · Live', 'Flight: ' + Math.round(ms) + 'ms'];

        const slot = buildBarSlot({
          status: 'live',
          expectedPct: expMs !== null ? (expMs / scaleMax) * 100 : null,
          actualPct: (ms / scaleMax) * 100,
          pairLabel: label,
          deltaLabel: deltaStr,
          tooltipLines: lines,
          ariaLabel: label + ' live flight ' + Math.round(ms) + ' milliseconds',
          readout: lines.join('  |  ')
        });
        dom.cadenceBars.appendChild(slot);
      });

      dom.focusReadout.textContent =
        'Live capture: ' + livePhrase.length + ' chars / ' + liveIntervals.length +
        ' gaps synced (timestamps === input.length). Press Enter to submit.';
      return;
    }

    // 2. Fallback to last scored attempt when idle in Unlock mode
    if (state.viewMode === 'unlock' && state.lastAttempt && state.profile) {
      const rescored = engine.scoreAttempt(
        state.profile.averageIntervals,
        state.lastAttempt.actualIntervals,
        {
          mode: state.settings.mode,
          threshold: state.settings.threshold,
          passphraseMatches: state.lastAttempt.passphraseMatches
        }
      );
      renderCadenceComparison(rescored);
      return;
    }

    // 3. Preview enrolled template (or Rep 1 during Enroll)
    if (state.viewMode === 'enroll' && state.enrollSamples.length > 0) {
      renderTemplatePreview(
        state.enrollTarget,
        engine.averageProfiles(state.enrollSamples),
        'Reference rhythm from completed enrollment rep(s). Type the next rep to compare.'
      );
      return;
    }

    if (state.profile) {
      renderTemplatePreview(
        state.profile.passphrase,
        state.profile.averageIntervals,
        'Showing your enrolled 3-rep average rhythm template.'
      );
      return;
    }

    renderCadenceEmpty(
      'Start typing a passphrase to see your live inter-key rhythm bars extrude in real time.'
    );
  }

  /* ------------------------------------------------------------------------
     Attempt History Log (Last 5 — Strictly XSS-Safe textContent Rendering)
     ------------------------------------------------------------------------ */
  function formatClock(isoString) {
    try {
      const date = new Date(isoString);
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    } catch (_err) {
      return '--:--:--';
    }
  }

  function renderHistory() {
    const items = state.attempts || [];
    const hasItems = items.length > 0;
    dom.historyEmpty.hidden = hasItems;
    dom.historyList.hidden = !hasItems;
    dom.btnClearHistory.hidden = !hasItems;

    clearChildren(dom.historyList);
    items.forEach(function (entry) {
      const li = document.createElement('li');
      li.className = 'history-row';

      const timeEl = document.createElement('span');
      timeEl.className = 'history-time';
      timeEl.textContent = formatClock(entry.timestamp);

      const modeEl = document.createElement('span');
      modeEl.className = 'history-mode';
      modeEl.textContent = entry.mode === 'normalized' ? 'Normalized' : 'Strict ms';

      const tempoEl = document.createElement('span');
      tempoEl.className = 'history-tempo';
      tempoEl.textContent = typeof entry.tempoRatio === 'number' ? entry.tempoRatio.toFixed(2) + '×' : '—';

      const scoreEl = document.createElement('span');
      scoreEl.className = 'history-score';
      scoreEl.textContent = typeof entry.similarity === 'number' ? entry.similarity.toFixed(1) + '%' : '0.0%';

      const pillEl = document.createElement('span');
      pillEl.className = 'history-pill ' + (entry.passed ? 'is-unlocked' : 'is-denied');
      pillEl.textContent = entry.passed ? 'UNLOCKED' : 'DENIED';

      li.appendChild(timeEl);
      li.appendChild(modeEl);
      li.appendChild(tempoEl);
      li.appendChild(scoreEl);
      li.appendChild(pillEl);
      dom.historyList.appendChild(li);
    });
  }

  /* ------------------------------------------------------------------------
     Controls, Masking, Profile Reset & Subtle 3D Card Tilt
     ------------------------------------------------------------------------ */
  function setScoringMode(mode) {
    state.settings.mode = mode === 'normalized' ? 'normalized' : 'strict';
    storage.saveSettings(state.settings);
    updateControlsUi();
    if (state.viewMode === 'unlock' && state.lastAttempt && state.profile) {
      evaluateAndDisplayLastAttempt(false);
    } else {
      renderCadenceView();
    }
  }

  function setThreshold(val) {
    const clamped = Math.max(50, Math.min(90, Math.round(Number(val) || 70)));
    state.settings.threshold = clamped;
    storage.saveSettings(state.settings);
    updateControlsUi();
    if (state.viewMode === 'unlock' && state.lastAttempt && state.profile) {
      evaluateAndDisplayLastAttempt(false);
    }
  }

  function handleResetProfile() {
    if (!state.resetArmed) {
      state.resetArmed = true;
      dom.btnResetProfile.textContent = 'Confirm Reset?';
      showToast('Click "Confirm Reset?" again to erase your enrolled profile.', 'warn');
      state.resetTimer = window.setTimeout(function () {
        state.resetArmed = false;
        dom.btnResetProfile.textContent = 'Reset Profile';
      }, 4000);
      return;
    }

    if (state.resetTimer) {
      window.clearTimeout(state.resetTimer);
      state.resetTimer = null;
    }
    state.resetArmed = false;
    dom.btnResetProfile.textContent = 'Reset Profile';

    storage.clearProfile();
    state.profile = null;
    state.lastAttempt = null;
    state.enrollSamples = [];
    state.enrollTarget = '';
    resetCurrentInput(true);
    dom.verdictBanner.hidden = true;
    renderProfileVisibility();
    updateEnrollUi();
    switchViewMode('enroll', true);
    showToast('Profile cleared. Enroll a new passphrase to continue.', 'info');
  }

  function setupCardTilt() {
    const finePointer = window.matchMedia && window.matchMedia('(pointer: fine)').matches;
    const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!finePointer || reducedMotion || !dom.vaultCard) {
      return;
    }

    dom.vaultCard.addEventListener('pointermove', function (event) {
      const rect = dom.vaultCard.getBoundingClientRect();
      if (!rect.width || !rect.height) {
        return;
      }
      const nx = (event.clientX - rect.left) / rect.width - 0.5;
      const ny = (event.clientY - rect.top) / rect.height - 0.5;
      dom.vaultCard.style.setProperty('--tilt-y', (nx * 4.2).toFixed(2) + 'deg');
      dom.vaultCard.style.setProperty('--tilt-x', (-ny * 3.4).toFixed(2) + 'deg');
    });

    dom.vaultCard.addEventListener('pointerleave', function () {
      dom.vaultCard.style.setProperty('--tilt-x', '0deg');
      dom.vaultCard.style.setProperty('--tilt-y', '0deg');
    });
  }

  function bindEvents() {
    dom.tabEnroll.addEventListener('click', function () { switchViewMode('enroll', true); });
    dom.tabUnlock.addEventListener('click', function () { switchViewMode('unlock', true); });
    dom.btnGoEnroll.addEventListener('click', function () { switchViewMode('enroll', true); });

    // Keystroke capture & clipboard blocking on both inputs
    [dom.enrollInput, dom.unlockInput].forEach(function (input) {
      input.addEventListener('keydown', handleKeydown);
      input.addEventListener('input', handleInput);
      input.addEventListener('paste', handleBlockedClipboard);
      input.addEventListener('drop', handleBlockedClipboard);
      input.addEventListener('cut', handleBlockedClipboard);
    });

    dom.enrollForm.addEventListener('submit', handleEnrollSubmit);
    dom.unlockForm.addEventListener('submit', handleUnlockSubmit);

    dom.btnEnrollClear.addEventListener('click', function () {
      resetCurrentInput(true);
      renderCadenceView();
      dom.enrollInput.focus();
    });
    dom.btnUnlockClear.addEventListener('click', function () {
      resetCurrentInput(true);
      renderCadenceView();
      dom.unlockInput.focus();
    });

    dom.btnEnrollRestart.addEventListener('click', handleEnrollRestart);

    dom.btnToggleEnrollMask.addEventListener('click', function () {
      state.showEnrollText = !state.showEnrollText;
      dom.enrollInput.type = state.showEnrollText ? 'text' : 'password';
      dom.btnToggleEnrollMask.setAttribute('aria-pressed', String(!state.showEnrollText));
      dom.btnToggleEnrollMask.setAttribute(
        'aria-label',
        state.showEnrollText ? 'Hide passphrase characters' : 'Show passphrase characters'
      );
    });

    dom.btnToggleUnlockMask.addEventListener('click', function () {
      state.showUnlockText = !state.showUnlockText;
      dom.unlockInput.type = state.showUnlockText ? 'text' : 'password';
      dom.btnToggleUnlockMask.setAttribute('aria-pressed', String(state.showUnlockText));
      dom.btnToggleUnlockMask.setAttribute(
        'aria-label',
        state.showUnlockText ? 'Hide passphrase characters' : 'Show passphrase characters'
      );
    });

    dom.btnToggleTarget.addEventListener('click', function () {
      state.showTargetPhrase = !state.showTargetPhrase;
      renderProfileVisibility();
    });

    dom.btnModeStrict.addEventListener('click', function () { setScoringMode('strict'); });
    dom.btnModeNormalized.addEventListener('click', function () { setScoringMode('normalized'); });

    dom.toleranceSlider.addEventListener('input', function (event) {
      setThreshold(event.target.value);
    });

    dom.presetBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        setThreshold(btn.getAttribute('data-threshold'));
      });
    });

    dom.btnClearHistory.addEventListener('click', function () {
      state.attempts = storage.clearAttempts();
      renderHistory();
      showToast('Attempt history cleared.', 'info');
    });

    dom.btnResetProfile.addEventListener('click', handleResetProfile);

    setupCardTilt();
  }

  function init() {
    cacheDom();
    state.settings = storage.loadSettings();
    state.profile = storage.loadProfile();
    state.attempts = storage.loadAttempts();

    updateControlsUi();
    renderProfileVisibility();
    updateEnrollUi();
    renderHistory();
    bindEvents();

    if (!storage.isPersistent) {
      showToast('localStorage unavailable — using temporary in-memory session storage.', 'warn');
    }

    // Guide directly to Unlock if a profile already exists, otherwise Enroll
    switchViewMode(state.profile ? 'unlock' : 'enroll', false);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  root.CadenceLock.app = {
    getState: function () { return state; },
    switchViewMode: switchViewMode
  };
})(typeof window !== 'undefined' ? window : globalThis);
