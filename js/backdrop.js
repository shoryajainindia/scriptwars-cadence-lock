/* ==========================================================================
   CadenceLock (Lite) — Live Harmonic Rhythm Ribbon Backdrop
   Pure Vanilla Canvas · Zero External Dependencies · Zero Date.now()
   ========================================================================== */

(function initRhythmBackdrop() {
  'use strict';

  var canvas = document.getElementById('rhythm-canvas');
  if (!canvas || typeof canvas.getContext !== 'function') {
    return;
  }

  var ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }

  var reducedMotionQuery = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;
  var isReducedMotion = Boolean(reducedMotionQuery && reducedMotionQuery.matches);

  var THEME_PALETTES = {
    purple: {
      idle: [
        { stroke: 'rgba(168, 85, 247, 0.42)', fill: 'rgba(124, 58, 237, 0.085)' },
        { stroke: 'rgba(255, 255, 255, 0.24)', fill: 'rgba(255, 255, 255, 0.025)' },
        { stroke: 'rgba(124, 58, 237, 0.36)', fill: 'rgba(88, 28, 135, 0.075)' },
        { stroke: 'rgba(192, 132, 252, 0.26)', fill: 'rgba(168, 85, 247, 0.045)' }
      ],
      enrolling: [
        { stroke: 'rgba(245, 158, 11, 0.42)', fill: 'rgba(217, 119, 6, 0.080)' },
        { stroke: 'rgba(255, 255, 255, 0.20)', fill: 'rgba(251, 191, 36, 0.028)' },
        { stroke: 'rgba(168, 85, 247, 0.30)', fill: 'rgba(124, 58, 237, 0.055)' },
        { stroke: 'rgba(251, 191, 36, 0.24)', fill: 'rgba(245, 158, 11, 0.036)' }
      ],
      unlocked: [
        { stroke: 'rgba(52, 211, 153, 0.44)', fill: 'rgba(16, 185, 129, 0.088)' },
        { stroke: 'rgba(255, 255, 255, 0.22)', fill: 'rgba(167, 243, 208, 0.028)' },
        { stroke: 'rgba(16, 185, 129, 0.34)', fill: 'rgba(5, 150, 105, 0.060)' },
        { stroke: 'rgba(192, 132, 252, 0.22)', fill: 'rgba(124, 58, 237, 0.035)' }
      ],
      denied: [
        { stroke: 'rgba(244, 63, 94, 0.44)', fill: 'rgba(225, 29, 72, 0.082)' },
        { stroke: 'rgba(255, 255, 255, 0.18)', fill: 'rgba(251, 113, 133, 0.025)' },
        { stroke: 'rgba(225, 29, 72, 0.34)', fill: 'rgba(159, 18, 57, 0.060)' },
        { stroke: 'rgba(251, 113, 133, 0.24)', fill: 'rgba(244, 63, 94, 0.036)' }
      ]
    },
    burgundy: {
      idle: [
        { stroke: 'rgba(190, 24, 93, 0.40)', fill: 'rgba(136, 19, 55, 0.095)' },
        { stroke: 'rgba(249, 168, 212, 0.26)', fill: 'rgba(253, 164, 175, 0.032)' },
        { stroke: 'rgba(159, 29, 63, 0.42)', fill: 'rgba(112, 12, 42, 0.085)' },
        { stroke: 'rgba(255, 228, 230, 0.20)', fill: 'rgba(244, 114, 182, 0.026)' }
      ],
      enrolling: [
        { stroke: 'rgba(245, 158, 11, 0.42)', fill: 'rgba(217, 119, 6, 0.080)' },
        { stroke: 'rgba(253, 186, 116, 0.24)', fill: 'rgba(251, 191, 36, 0.032)' },
        { stroke: 'rgba(159, 29, 63, 0.34)', fill: 'rgba(136, 19, 55, 0.062)' },
        { stroke: 'rgba(255, 241, 242, 0.18)', fill: 'rgba(245, 158, 11, 0.024)' }
      ],
      unlocked: [
        { stroke: 'rgba(52, 211, 153, 0.42)', fill: 'rgba(16, 185, 129, 0.082)' },
        { stroke: 'rgba(255, 241, 242, 0.20)', fill: 'rgba(167, 243, 208, 0.028)' },
        { stroke: 'rgba(16, 185, 129, 0.32)', fill: 'rgba(5, 150, 105, 0.056)' },
        { stroke: 'rgba(249, 168, 212, 0.20)', fill: 'rgba(159, 29, 63, 0.032)' }
      ],
      denied: [
        { stroke: 'rgba(255, 77, 109, 0.46)', fill: 'rgba(225, 29, 72, 0.088)' },
        { stroke: 'rgba(255, 228, 230, 0.20)', fill: 'rgba(251, 113, 133, 0.028)' },
        { stroke: 'rgba(190, 18, 60, 0.38)', fill: 'rgba(136, 19, 55, 0.068)' },
        { stroke: 'rgba(251, 113, 133, 0.26)', fill: 'rgba(244, 63, 94, 0.038)' }
      ]
    },
    light: {
      idle: [
        { stroke: 'rgba(37, 99, 235, 0.30)', fill: 'rgba(37, 99, 235, 0.055)' },
        { stroke: 'rgba(79, 70, 229, 0.24)', fill: 'rgba(79, 70, 229, 0.045)' },
        { stroke: 'rgba(6, 182, 212, 0.26)', fill: 'rgba(6, 182, 212, 0.040)' },
        { stroke: 'rgba(14, 165, 233, 0.18)', fill: 'rgba(14, 165, 233, 0.025)' }
      ],
      enrolling: [
        { stroke: 'rgba(217, 119, 6, 0.32)', fill: 'rgba(245, 158, 11, 0.060)' },
        { stroke: 'rgba(245, 158, 11, 0.26)', fill: 'rgba(251, 146, 60, 0.045)' },
        { stroke: 'rgba(234, 88, 12, 0.22)', fill: 'rgba(251, 191, 36, 0.035)' },
        { stroke: 'rgba(245, 158, 11, 0.16)', fill: 'rgba(254, 215, 170, 0.030)' }
      ],
      unlocked: [
        { stroke: 'rgba(5, 150, 105, 0.32)', fill: 'rgba(16, 185, 129, 0.065)' },
        { stroke: 'rgba(16, 185, 129, 0.26)', fill: 'rgba(45, 212, 191, 0.045)' },
        { stroke: 'rgba(13, 148, 136, 0.24)', fill: 'rgba(52, 211, 153, 0.038)' },
        { stroke: 'rgba(6, 182, 212, 0.18)', fill: 'rgba(167, 243, 208, 0.035)' }
      ],
      denied: [
        { stroke: 'rgba(220, 38, 38, 0.32)', fill: 'rgba(225, 29, 72, 0.060)' },
        { stroke: 'rgba(225, 29, 72, 0.26)', fill: 'rgba(244, 63, 94, 0.045)' },
        { stroke: 'rgba(244, 63, 94, 0.22)', fill: 'rgba(251, 113, 133, 0.035)' },
        { stroke: 'rgba(239, 68, 68, 0.16)', fill: 'rgba(254, 205, 211, 0.030)' }
      ]
    }
  };

  var WAVE_CONFIG = [
    { amp: 30, freq: 0.0036, speed: 0.00075, phase: 0.0, yRatio: 0.56, lineWidth: 2.0 },
    { amp: 24, freq: 0.0049, speed: -0.00062, phase: 1.7, yRatio: 0.60, lineWidth: 1.6 },
    { amp: 20, freq: 0.0029, speed: 0.00050, phase: 3.1, yRatio: 0.64, lineWidth: 1.4 },
    { amp: 14, freq: 0.0064, speed: 0.00095, phase: 4.5, yRatio: 0.52, lineWidth: 1.1 }
  ];

  var width = 1280;
  var height = 720;
  var energy = 0;
  var pulses = [];
  var rafId = 0;
  var lastTime = performance.now();

  function getPalette() {
    var theme = document.documentElement.dataset.theme || 'purple';
    var state = document.body.getAttribute('data-state') || 'idle';
    var byTheme = THEME_PALETTES[theme] || THEME_PALETTES.purple;
    return byTheme[state] || byTheme.idle;
  }

  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(window.innerWidth || 1280, 320);
    height = Math.max(window.innerHeight || 720, 320);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (isReducedMotion) {
      drawFrame(lastTime);
    }
  }

  function injectRipple(intensity) {
    var power = typeof intensity === 'number' ? intensity : 1;
    energy = Math.min(energy + 0.55 * power, 2.2);

    if (pulses.length >= 6) {
      pulses.shift();
    }

    pulses.push({
      x: width * (0.28 + Math.random() * 0.44),
      y: height * (0.50 + Math.random() * 0.16),
      radius: 18,
      maxRadius: Math.min(width, height) * (0.34 + Math.random() * 0.16),
      alpha: 0.34 * Math.min(power, 1.2)
    });
  }

  function drawFrame(now) {
    var dt = Math.min(Math.max(now - lastTime, 0), 64);
    lastTime = now;

    if (!isReducedMotion) {
      energy *= Math.pow(0.92, dt / 16.67);
      if (energy < 0.002) {
        energy = 0;
      }
    }

    ctx.clearRect(0, 0, width, height);

    var palette = getPalette();
    var step = width > 900 ? 18 : 24;

    // Expanding translucent pulse rings triggered by keystrokes
    if (!isReducedMotion && pulses.length > 0) {
      for (var p = pulses.length - 1; p >= 0; p--) {
        var pulse = pulses[p];
        pulse.radius += (2.4 + energy * 1.4) * (dt / 16.67);
        var progress = pulse.radius / pulse.maxRadius;
        if (progress >= 1) {
          pulses.splice(p, 1);
          continue;
        }
        var ringAlpha = pulse.alpha * (1 - progress);
        ctx.save();
        ctx.beginPath();
        ctx.arc(pulse.x, pulse.y, pulse.radius, 0, Math.PI * 2);
        ctx.strokeStyle = palette[p % palette.length].stroke;
        ctx.globalAlpha = Math.max(0, ringAlpha * 1.6);
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      }
    }

    // Layered smooth harmonic ribbon waves
    for (var i = 0; i < WAVE_CONFIG.length; i++) {
      var wave = WAVE_CONFIG[i];
      var swatch = palette[i % palette.length];
      var baseY = height * wave.yRatio;
      var boost = 1 + energy * (0.95 - i * 0.12);
      var t = isReducedMotion ? 1800 : now;

      ctx.beginPath();
      for (var x = 0; x <= width + step; x += step) {
        var nx = x / width;
        var envelope = 0.42 + 0.58 * Math.sin(Math.PI * Math.min(Math.max(nx, 0), 1));
        var ripple =
          Math.sin(x * wave.freq + t * wave.speed + wave.phase) * wave.amp +
          Math.cos(x * wave.freq * 1.9 - t * wave.speed * 1.3 + wave.phase * 0.7) * (wave.amp * 0.36);

        var energyWave = 0;
        if (energy > 0.01) {
          energyWave =
            Math.sin((x - width * 0.5) * 0.022 - t * 0.012 + i) *
            energy *
            16 *
            Math.exp(-Math.pow((nx - 0.5) * 2.2, 2));
        }

        var y = baseY + (ripple * boost + energyWave) * envelope;
        if (x === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      }

      ctx.strokeStyle = swatch.stroke;
      ctx.lineWidth = wave.lineWidth + energy * 0.4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();

      // Soft ribbon fill down to bottom edge
      ctx.lineTo(width + step, height);
      ctx.lineTo(0, height);
      ctx.closePath();
      ctx.fillStyle = swatch.fill;
      ctx.fill();
    }
  }

  function loop(now) {
    drawFrame(now);
    rafId = window.requestAnimationFrame(loop);
  }

  function handleKeyDown(event) {
    if (isReducedMotion) {
      return;
    }
    var isModifier =
      event.key === 'Shift' ||
      event.key === 'Control' ||
      event.key === 'Alt' ||
      event.key === 'Meta' ||
      event.key === 'CapsLock';
    injectRipple(isModifier ? 0.35 : 1.0);
  }

  function handleReducedMotionChange(e) {
    isReducedMotion = Boolean(e && e.matches);
    if (isReducedMotion) {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      pulses = [];
      energy = 0;
      drawFrame(lastTime);
    } else if (!rafId) {
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(loop);
    }
  }

  function handleThemeChange() {
    drawFrame(lastTime);
  }

  window.addEventListener('resize', resize, { passive: true });
  document.addEventListener('keydown', handleKeyDown, { passive: true });
  document.addEventListener('themechange', handleThemeChange);

  if (reducedMotionQuery) {
    if (typeof reducedMotionQuery.addEventListener === 'function') {
      reducedMotionQuery.addEventListener('change', handleReducedMotionChange);
    } else if (typeof reducedMotionQuery.addListener === 'function') {
      reducedMotionQuery.addListener(handleReducedMotionChange);
    }
  }

  resize();

  if (isReducedMotion) {
    drawFrame(lastTime);
  } else {
    rafId = window.requestAnimationFrame(loop);
  }
})();
