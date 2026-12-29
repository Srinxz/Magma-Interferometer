(function (root) {
  'use strict';

  const DIR = {
    N: 0,
    E: 1,
    S: 2,
    W: 3,
  };

  const DIR_NAMES = ['N', 'E', 'S', 'W'];
  const DIR_FROM_NAME = { N: 0, E: 1, S: 2, W: 3 };
  const DX = [0, 1, 0, -1];
  const DY = [-1, 0, 1, 0];
  const OPP = [2, 3, 0, 1];

  // Diagonal '/' connects SW to NE
  // Traveling N->E, E->N, S->W, W->S
  const REFLECT_SLASH = [DIR.E, DIR.N, DIR.W, DIR.S];

  // Diagonal '\' connects NW to SE
  // Traveling N->W, E->S, S->E, W->N
  const REFLECT_BACKSLASH = [DIR.W, DIR.S, DIR.E, DIR.N];

  const TWO_PI = Math.PI * 2;
  const HALF_PI = Math.PI / 2;
  const SQRT1_2 = Math.SQRT1_2; // 1 / sqrt(2)

  // Wavelength = 4 tiles => phase shift of pi/2 per tile traveled
  const TILE_PHASE_STEP = HALF_PI;
  const WAVE_OMEGA = 3.2; // base visual angular frequency (rad/s)
  const DEFAULT_RIPPLE_FREQ = 1.0;  // multiplier (0.5x – 2.5x)
  const DEFAULT_RIPPLE_SPEED = 1.0; // multiplier (0.25x – 2.5x)

  const STORAGE_KEY = 'magma_interferometer_v1';

  const COLORS = {
    obsidian: '#0c0a0b',
    bedrock: '#151110',
    bedrockAlt: '#1b1514',
    basaltEdge: '#2e2421',
    basaltHighlight: '#4a3a33',
    trenchDark: '#120a07',
    trenchRim: '#3a241b',
    magmaCore: '#ffe696',
    magmaHot: '#ff962e',
    magmaDeep: '#c83b12',
    constructive: '#fff1a6',
    constructiveGlow: '#ffb32e',
    destructive: '#5ee7ec',
    destructiveGlow: '#1f8ea3',
    brass: '#d4a359',
    brassBright: '#f2cf88',
    brassDark: '#7a5828',
    textMain: '#f5ece1',
    textMuted: '#a89687',
    danger: '#ff5238',
    ok: '#ffd166',
    // Phase colors mapped to 0, pi/2, pi, 3pi/2
    phase: {
      0: '#ff9c33',   // 0°   - molten amber
      1: '#ffe66d',   // 90°  - solar gold
      2: '#5ee7ec',   // 180° - obsidian cyan
      3: '#c47aff',   // 270° - caldera violet
    },
  };

  function normalizePhase(phi) {
    let p = phi % TWO_PI;
    if (p < 0) p += TWO_PI;
    if (Math.abs(p - TWO_PI) < 1e-6) p = 0;
    return p;
  }

  function phaseToQuarterSteps(phi) {
    const p = normalizePhase(phi);
    return Math.round(p / HALF_PI) % 4;
  }

  function phaseToLabel(phi) {
    const deg = Math.round((normalizePhase(phi) * 180) / Math.PI) % 360;
    return `${deg}°`;
  }

  function phaseToFraction(steps) {
    const labels = ['0', 'λ/4', 'λ/2', '3λ/4'];
    return labels[((steps % 4) + 4) % 4];
  }

  function phaseToColor(phi) {
    const p = normalizePhase(phi);
    // Smooth interpolation between the 4 phase palette hues
    const stops = [
      [255, 156, 51],  // 0°
      [255, 230, 109], // 90°
      [94, 231, 236],  // 180°
      [196, 122, 255], // 270°
    ];
    const t = (p / HALF_PI);
    const i0 = Math.floor(t) % 4;
    const i1 = (i0 + 1) % 4;
    const f = t - Math.floor(t);
    const r = Math.round(stops[i0][0] + (stops[i1][0] - stops[i0][0]) * f);
    const g = Math.round(stops[i0][1] + (stops[i1][1] - stops[i0][1]) * f);
    const b = Math.round(stops[i0][2] + (stops[i1][2] - stops[i0][2]) * f);
    return `rgb(${r}, ${g}, ${b})`;
  }

  function complexAdd(a, b) {
    return { re: a.re + b.re, im: a.im + b.im };
  }

  function complexMul(a, b) {
    return {
      re: a.re * b.re - a.im * b.im,
      im: a.re * b.im + a.im * b.re,
    };
  }

  function complexFromPolar(amp, phase) {
    return {
      re: amp * Math.cos(phase),
      im: amp * Math.sin(phase),
    };
  }

  function complexAbs(z) {
    return Math.hypot(z.re, z.im);
  }

  function complexArg(z) {
    return normalizePhase(Math.atan2(z.im, z.re));
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function keyXY(x, y) {
    return `${x},${y}`;
  }

  const Constants = {
    DIR,
    DIR_NAMES,
    DIR_FROM_NAME,
    DX,
    DY,
    OPP,
    REFLECT_SLASH,
    REFLECT_BACKSLASH,
    TWO_PI,
    HALF_PI,
    SQRT1_2,
    TILE_PHASE_STEP,
    WAVE_OMEGA,
    DEFAULT_RIPPLE_FREQ,
    DEFAULT_RIPPLE_SPEED,
    STORAGE_KEY,
    COLORS,
    normalizePhase,
    phaseToQuarterSteps,
    phaseToLabel,
    phaseToFraction,
    phaseToColor,
    complexAdd,
    complexMul,
    complexFromPolar,
    complexAbs,
    complexArg,
    clamp,
    lerp,
    keyXY,
  };

  root.MI = root.MI || {};
  root.MI.Constants = Constants;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Constants;
  }
})(typeof window !== 'undefined' ? window : globalThis);
