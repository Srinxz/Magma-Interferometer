(function (root) {
  'use strict';

  const C = (typeof module !== 'undefined' && module.exports)
    ? require('./constants.js')
    : root.MI.Constants;

  const {
    DIR,
    REFLECT_SLASH,
    REFLECT_BACKSLASH,
    HALF_PI,
    SQRT1_2,
    COLORS,
    complexMul,
    complexFromPolar,
  } = C;

  // Unit phase rotation factors
  const PH_PLUS_90 = { re: 0, im: 1 }; // e^(i * pi/2) = +i

  const INTERACTIVE_TYPES = new Set(['mirror', 'splitter', 'shifter']);

  function isInteractive(tile) {
    if (!tile) return false;
    if (tile.locked) return false;
    return INTERACTIVE_TYPES.has(tile.type);
  }

  function isOpticalElement(tile) {
    if (!tile) return false;
    return (
      tile.type === 'mirror' ||
      tile.type === 'splitter' ||
      tile.type === 'shifter' ||
      tile.type === 'bridge' ||
      tile.type === 'damper'
    );
  }

  function rotateTile(tile, delta) {
    if (!isInteractive(tile)) return false;
    const step = delta >= 0 ? 1 : -1;
    if (tile.type === 'mirror' || tile.type === 'splitter') {
      tile.orient = tile.orient === '/' ? '\\' : '/';
      return true;
    }
    if (tile.type === 'shifter') {
      tile.steps = (((tile.steps || 0) + step) % 4 + 4) % 4;
      return true;
    }
    return false;
  }

  /**
   * Computes outgoing directed wavelets from a tile given an incoming wave
   * traveling in direction `inDir` with complex phasor `z`.
   * Returns array of { outDir, z }.
   */
  function scatterWave(tile, inDir, z, gateOpenMap, tileKey) {
    if (!tile) return [];

    switch (tile.type) {
      case 'channel':
      case 'bridge':
        return [{ outDir: inDir, z }];

      case 'mirror': {
        const outDir = tile.orient === '/' ? REFLECT_SLASH[inDir] : REFLECT_BACKSLASH[inDir];
        // Ideal mirror: 100% reflection, 0° phase shift for clean readability
        return [{ outDir, z }];
      }

      case 'splitter': {
        const reflDir = tile.orient === '/' ? REFLECT_SLASH[inDir] : REFLECT_BACKSLASH[inDir];
        // Lossless symmetric 50/50 beam splitter:
        // Transmitted: amplitude 1/sqrt(2), phase shift 0
        // Reflected:   amplitude 1/sqrt(2), phase shift +pi/2 (+90°)
        const zTrans = { re: z.re * SQRT1_2, im: z.im * SQRT1_2 };
        const zReflRaw = { re: z.re * SQRT1_2, im: z.im * SQRT1_2 };
        const zRefl = complexMul(zReflRaw, PH_PLUS_90);
        return [
          { outDir: inDir, z: zTrans },
          { outDir: reflDir, z: zRefl },
        ];
      }

      case 'shifter': {
        const axis = tile.axis || 'any';
        if (axis === 'h' && (inDir === DIR.N || inDir === DIR.S)) {
          return [{ outDir: inDir, z }];
        }
        if (axis === 'v' && (inDir === DIR.E || inDir === DIR.W)) {
          return [{ outDir: inDir, z }];
        }
        const steps = ((tile.steps || 0) % 4 + 4) % 4;
        const rot = complexFromPolar(1, steps * HALF_PI);
        return [{ outDir: inDir, z: complexMul(z, rot) }];
      }

      case 'damper': {
        const factor = tile.factor != null ? tile.factor : 0.5;
        return [{ outDir: inDir, z: { re: z.re * factor, im: z.im * factor } }];
      }

      case 'gate': {
        if (gateOpenMap && gateOpenMap.get(tileKey)) {
          return [{ outDir: inDir, z }];
        }
        return [];
      }

      case 'wall':
      case 'vent':
      case 'source':
      case 'empty':
      default:
        // Vents and sources absorb arriving wavelets (vents measure them)
        return [];
    }
  }

  function getElementSummary(tile) {
    if (!tile) return null;
    switch (tile.type) {
      case 'mirror':
        return {
          title: tile.locked ? 'Fixed Mirror' : 'Obsidian Mirror',
          detail: `${tile.orient}  R×1.0 (0°)` + (tile.locked ? ' • Locked' : ''),
        };
      case 'splitter':
        return {
          title: tile.locked ? 'Fixed Splitter' : '50/50 Wave Splitter',
          detail: `${tile.orient}  T:0° / R:+90°` + (tile.locked ? ' • Locked' : ''),
        };
      case 'shifter': {
        const deg = (((tile.steps || 0) % 4 + 4) % 4) * 90;
        const frac = C.phaseToFraction(tile.steps || 0);
        return {
          title: tile.locked ? 'Fixed Phase Prism' : 'Phase Shifter',
          detail: `+${deg}° (${frac})` + (tile.locked ? ' • Locked' : ''),
        };
      }
      case 'bridge':
        return {
          title: 'Insulated Bridge',
          detail: 'Orthogonal waves cross isolated',
        };
      case 'gate':
        return {
          title: 'Cracked Basalt Seal',
          detail: `Opens at A ≥ ${(tile.threshold != null ? tile.threshold : 0.85).toFixed(2)}`,
        };
      case 'damper':
        return {
          title: 'Volcanic Damper',
          detail: `Transmits ×${(tile.factor != null ? tile.factor : 0.5).toFixed(2)}`,
        };
      default:
        return null;
    }
  }

  // ---------- Canvas Rendering for Optical Elements ----------

  function drawElement(ctx, tile, cx, cy, tileSize, time, opts) {
    opts = opts || {};
    const r = tileSize * 0.36;
    const isHovered = Boolean(opts.hovered);
    const isHinted = Boolean(opts.hinted);
    const pulse = 0.5 + 0.5 * Math.sin(time * 4.5);
    const spinOffset = opts.animAngle || 0;

    ctx.save();
    ctx.translate(cx, cy);

    // Clear Splitter / Mirror / Phase socket position pad & label badge
    const padHalf = tileSize * 0.43;
    ctx.strokeStyle = tile.type === 'splitter'
      ? (isHovered ? 'rgba(130, 245, 250, 0.9)' : 'rgba(94, 231, 236, 0.34)')
      : isHovered
        ? 'rgba(255, 224, 130, 0.85)'
        : 'rgba(212, 163, 89, 0.24)';
    ctx.lineWidth = isHovered ? 1.8 : 1.1;
    ctx.setLineDash(tile.locked ? [] : [3, 3]);
    ctx.beginPath();
    ctx.roundRect(-padHalf, -padHalf, padHalf * 2, padHalf * 2, 6);
    ctx.stroke();
    ctx.setLineDash([]);

    // Subtle socket plate underneath interactive elements
    if (isInteractive(tile)) {
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.12, 0, Math.PI * 2);
      ctx.fillStyle = isHovered ? 'rgba(68, 46, 33, 0.9)' : 'rgba(34, 24, 20, 0.82)';
      ctx.fill();
      ctx.lineWidth = isHovered ? 2 : 1.25;
      ctx.strokeStyle = isHinted
        ? `rgba(255, 224, 120, ${0.55 + 0.45 * pulse})`
        : isHovered
          ? COLORS.brassBright
          : 'rgba(212, 163, 89, 0.4)';
      ctx.stroke();

      // Tiny rotating socket notches
      ctx.strokeStyle = 'rgba(212, 163, 89, 0.32)';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.98, Math.sin(a) * r * 0.98);
        ctx.lineTo(Math.cos(a) * r * 1.14, Math.sin(a) * r * 1.14);
        ctx.stroke();
      }
    } else if (tile.locked && (tile.type === 'mirror' || tile.type === 'splitter' || tile.type === 'shifter')) {
      // Bolted stone frame for fixed/locked units
      const s = r * 0.92;
      ctx.fillStyle = 'rgba(26, 20, 19, 0.9)';
      ctx.strokeStyle = 'rgba(130, 108, 96, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.rect(-s, -s, s * 2, s * 2);
      ctx.fill();
      ctx.stroke();
      // Corner rivets
      ctx.fillStyle = '#756156';
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(sx * (s - 4), sy * (s - 4), 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    if (tile.type === 'mirror') {
      const baseAngle = tile.orient === '/' ? -Math.PI / 4 : Math.PI / 4;
      ctx.rotate(baseAngle + spinOffset);

      // Shadow
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(-r * 0.92, -3.5, r * 1.84, 11);

      // Heavy obsidian backing bar
      const grad = ctx.createLinearGradient(0, -6, 0, 6);
      grad.addColorStop(0, '#fff2d0');
      grad.addColorStop(0.28, '#e4bc72');
      grad.addColorStop(0.55, '#5b4539');
      grad.addColorStop(1, '#1d1514');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(-r * 0.95, -5.5, r * 1.9, 11, 3);
      ctx.fill();

      // Mirror gleaming edge highlight
      ctx.strokeStyle = tile.locked ? '#b7a08a' : '#fff5cf';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.88, -3.5);
      ctx.lineTo(r * 0.88, -3.5);
      ctx.stroke();

      // Brass end caps
      ctx.fillStyle = tile.locked ? '#6b5c52' : COLORS.brass;
      ctx.fillRect(-r * 0.98, -7, 5, 14);
      ctx.fillRect(r * 0.98 - 5, -7, 5, 14);
    } else if (tile.type === 'splitter') {
      const baseAngle = tile.orient === '/' ? -Math.PI / 4 : Math.PI / 4;
      ctx.rotate(baseAngle + spinOffset);

      // Outer prism glow when energized
      if (opts.energy > 0.05) {
        ctx.shadowColor = '#ffd06b';
        ctx.shadowBlur = Math.min(20, 8 + opts.energy * 12);
      }

      // Semi-transparent quartz/obsidian beam splitter plate
      const plateGrad = ctx.createLinearGradient(-r, -6, r, 6);
      plateGrad.addColorStop(0, 'rgba(94, 231, 236, 0.72)');
      plateGrad.addColorStop(0.5, 'rgba(255, 244, 204, 0.92)');
      plateGrad.addColorStop(1, 'rgba(255, 158, 56, 0.78)');
      ctx.fillStyle = plateGrad;
      ctx.beginPath();
      ctx.roundRect(-r * 0.95, -4.5, r * 1.9, 9, 3);
      ctx.fill();
      ctx.shadowBlur = 0;

      // Dashed internal half-silvered seam
      ctx.strokeStyle = 'rgba(25, 18, 16, 0.65)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(-r * 0.78, 0);
      ctx.lineTo(r * 0.78, 0);
      ctx.stroke();
      ctx.setLineDash([]);

      // Brass triangular clamps on tips
      ctx.fillStyle = tile.locked ? '#6b5c52' : COLORS.brassBright;
      ctx.beginPath();
      ctx.arc(-r * 0.9, 0, 3.2, 0, Math.PI * 2);
      ctx.arc(r * 0.9, 0, 3.2, 0, Math.PI * 2);
      ctx.fill();

      // Tiny diagonal center diamond mark for instant splitter readability
      ctx.fillStyle = '#181110';
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.lineTo(4.5, 0);
      ctx.lineTo(0, 4);
      ctx.lineTo(-4.5, 0);
      ctx.closePath();
      ctx.fill();
    } else if (tile.type === 'shifter') {
      const steps = ((tile.steps || 0) % 4 + 4) % 4;
      const pColor = COLORS.phase[steps];
      const deg = steps * 90;

      // Crystal prism body (rotated diamond)
      const pr = r * 0.82;
      if (opts.energy > 0.05) {
        ctx.shadowColor = pColor;
        ctx.shadowBlur = 14 + opts.energy * 8;
      }

      ctx.fillStyle = '#1a1418';
      ctx.strokeStyle = pColor;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, -pr);
      ctx.lineTo(pr, 0);
      ctx.lineTo(0, pr);
      ctx.lineTo(-pr, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Phase progress arc inside
      ctx.strokeStyle = pColor;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, pr * 0.56, -Math.PI / 2, -Math.PI / 2 + Math.max(0.18, steps * HALF_PI));
      ctx.stroke();

      // Translucent inner fill
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.beginPath();
      ctx.arc(0, 0, pr * 0.56, 0, Math.PI * 2);
      ctx.fill();

      // Phase degree readout
      ctx.fillStyle = '#fff5e6';
      ctx.font = `700 ${Math.max(10, Math.round(tileSize * 0.165))}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`+${deg}°`, 0, 1);

      // Axis guard ticks if restricted
      if (tile.axis === 'h') {
        ctx.fillStyle = COLORS.brass;
        ctx.fillRect(-pr * 0.9, -pr * 1.05, pr * 1.8, 3);
        ctx.fillRect(-pr * 0.9, pr * 1.05 - 3, pr * 1.8, 3);
      } else if (tile.axis === 'v') {
        ctx.fillStyle = COLORS.brass;
        ctx.fillRect(-pr * 1.05, -pr * 0.9, 3, pr * 1.8);
        ctx.fillRect(pr * 1.05 - 3, -pr * 0.9, 3, pr * 1.8);
      }
    } else if (tile.type === 'damper') {
      const dr = r * 0.78;
      ctx.fillStyle = 'rgba(22, 16, 15, 0.9)';
      ctx.strokeStyle = '#9d7b66';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.rect(-dr, -dr, dr * 2, dr * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(212, 163, 89, 0.55)';
      ctx.lineWidth = 1.6;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(i * dr * 0.34, -dr * 0.7);
        ctx.lineTo(i * dr * 0.34, dr * 0.7);
        ctx.stroke();
      }
    }

    // Small crisp position tag beneath splitters showing exact slot & orientation position
    if (tile.type === 'splitter') {
      const slotMeta = opts.slotInfo;
      let tagText = tile.locked ? `FIX ${tile.orient}` : `ROT ${tile.orient}`;
      let tagW = Math.max(42, tileSize * 0.64);
      if (slotMeta) {
        tagText = `P${slotMeta.index + 1}/${slotMeta.total} ${tile.orient}`;
        tagW = Math.max(48, tileSize * 0.72);
      }
      ctx.fillStyle = tile.locked
        ? 'rgba(20, 18, 22, 0.9)'
        : slotMeta && opts.selected
          ? 'rgba(14, 52, 62, 0.96)'
          : 'rgba(12, 26, 30, 0.94)';
      ctx.strokeStyle = tile.locked
        ? 'rgba(155, 160, 175, 0.48)'
        : slotMeta && opts.selected
          ? '#7cf7ff'
          : 'rgba(94, 231, 236, 0.62)';
      ctx.lineWidth = slotMeta && opts.selected ? 1.5 : 1;
      ctx.beginPath();
      ctx.roundRect(-tagW / 2, r * 0.96, tagW, 14, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = tile.locked ? '#cfd6e0' : '#b8fbff';
      ctx.font = `700 ${Math.max(7.2, Math.round(tileSize * 0.098))}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tagText, 0, r * 0.96 + 7.2);
    }

    // Active selected ring when keyboard-selected for shifting
    if (opts.selected && !tile.locked) {
      ctx.strokeStyle = `rgba(94, 231, 236, ${0.58 + 0.35 * pulse})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, tileSize * 0.43, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Draw active outgoing T (transmit 0°) and R (reflect +90°) port arrows on splitters & mirrors
    if ((tile.type === 'splitter' || tile.type === 'mirror') && opts.incoming && opts.incoming.length > 0) {
      drawRedirectPortArrows(ctx, tile, opts.incoming, tileSize, time, isHovered || opts.selected);
    }

    // Hint pulsing halo ring
    if (isHinted) {
      ctx.strokeStyle = `rgba(255, 228, 128, ${0.45 + 0.55 * pulse})`;
      ctx.lineWidth = 2.6;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, tileSize * 0.45 + pulse * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.restore();
  }

  /**
   * Draws crisp directional port arrows showing exact outgoing channel redirection
   * from every active incoming wave hitting a splitter or mirror.
   */
  function drawRedirectPortArrows(ctx, tile, incoming, tileSize, time, emphasized) {
    const pulse = 0.5 + 0.5 * Math.sin(time * 6);
    const outDist = tileSize * 0.42;
    const head = Math.max(4, tileSize * 0.085);
    const seen = new Set();

    ctx.save();
    for (const inc of incoming) {
      // inc.dir is the side the wave ARRIVES from; travel direction is OPP[inc.dir]
      const travelDir = C.OPP[inc.dir];
      const reflDir = tile.orient === '/' ? REFLECT_SLASH[travelDir] : REFLECT_BACKSLASH[travelDir];

      const ports = tile.type === 'splitter'
        ? [
          { d: travelDir, kind: 'T', color: '#ffe48f' },
          { d: reflDir, kind: 'R', color: '#5ee7ec' },
        ]
        : [{ d: reflDir, kind: 'R', color: '#ffe48f' }];

      for (const p of ports) {
        const key = `${p.d}-${p.kind}`;
        if (seen.has(key)) continue;
        seen.add(key);

        const vx = C.DX[p.d];
        const vy = C.DY[p.d];
        const px = -vy;
        const py = vx;
        const x0 = vx * tileSize * 0.24;
        const y0 = vy * tileSize * 0.24;
        const x1 = vx * outDist;
        const y1 = vy * outDist;

        ctx.strokeStyle = p.color;
        ctx.fillStyle = p.color;
        ctx.globalAlpha = emphasized ? 0.96 : (0.62 + pulse * 0.22);
        ctx.lineWidth = emphasized ? 2.4 : 1.8;

        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();

        // Crisp arrowhead pointing down the redirected channel
        ctx.beginPath();
        ctx.moveTo(x1 + vx * head * 0.7, y1 + vy * head * 0.7);
        ctx.lineTo(x1 - vx * head * 0.4 + px * head * 0.62, y1 - vy * head * 0.4 + py * head * 0.62);
        ctx.lineTo(x1 - vx * head * 0.4 - px * head * 0.62, y1 - vy * head * 0.4 - py * head * 0.62);
        ctx.closePath();
        ctx.fill();

        // Tiny T / R micro label when hovered or selected
        if (emphasized) {
          ctx.font = `700 ${Math.max(8, Math.round(tileSize * 0.11))}px "JetBrains Mono", monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#0c0809';
          ctx.beginPath();
          ctx.arc(x1 + px * 9, y1 + py * 9, 6.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = p.color;
          ctx.fillText(p.kind, x1 + px * 9, y1 + py * 9 + 0.5);
        }
      }
    }
    ctx.restore();
  }

  const WaveSplitters = {
    isInteractive,
    isOpticalElement,
    rotateTile,
    scatterWave,
    getElementSummary,
    drawElement,
  };

  root.MI = root.MI || {};
  root.MI.WaveSplitters = WaveSplitters;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = WaveSplitters;
  }
})(typeof window !== 'undefined' ? window : globalThis);
