(function (root) {
  'use strict';

  const C = (typeof module !== 'undefined' && module.exports)
    ? require('./constants.js')
    : root.MI.Constants;

  const { COLORS, DX, DY, HALF_PI, WAVE_OMEGA, phaseToColor } = C;

  function drawWall(ctx, cx, cy, tileSize, x, y) {
    const s = tileSize * 0.44;
    ctx.save();
    ctx.translate(cx, cy);

    // Deterministic bevel variation per coordinate
    const hash = ((x * 73 + y * 139) % 17) / 17;

    // Grounded drop shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
    ctx.beginPath();
    ctx.roundRect(-s + 3, -s + 4, s * 2, s * 2, 7);
    ctx.fill();

    // Basalt column block
    const grad = ctx.createLinearGradient(-s, -s, s, s);
    grad.addColorStop(0, hash > 0.5 ? '#352b28' : '#2f2624');
    grad.addColorStop(0.55, '#1f1817');
    grad.addColorStop(1, '#110d0d');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#4b3b34';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-s, -s, s * 2, s * 2, 6);
    ctx.fill();
    ctx.stroke();

    // Hexagonal raised volcanic cap
    const hr = s * 0.58;
    ctx.fillStyle = '#281f1d';
    ctx.strokeStyle = 'rgba(130, 100, 86, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 + Math.PI / 6;
      const px = Math.cos(a) * hr;
      const py = Math.sin(a) * hr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  function drawSource(ctx, tile, cx, cy, tileSize, time) {
    const r = tileSize * 0.36;
    const phase = (tile.phaseSteps || 0) * HALF_PI;
    const pColor = phaseToColor(phase);
    const dirs = Array.isArray(tile.dirs) ? tile.dirs : [tile.dir];
    const pulse = 0.5 + 0.5 * Math.sin(time * WAVE_OMEGA - phase);
    const amp = tile.amp != null ? tile.amp : 1.0;

    ctx.save();
    ctx.translate(cx, cy);

    // Directional brass nozzles
    ctx.fillStyle = COLORS.brass;
    ctx.strokeStyle = '#1b110d';
    ctx.lineWidth = 1.5;
    for (const d of dirs) {
      ctx.save();
      ctx.rotate(Math.atan2(DY[d], DX[d]));
      ctx.beginPath();
      ctx.moveTo(r * 0.6, -r * 0.34);
      ctx.lineTo(r * 1.18, -r * 0.22);
      ctx.lineTo(r * 1.18, r * 0.22);
      ctx.lineTo(r * 0.6, r * 0.34);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Molten nozzle slit
      ctx.fillStyle = pColor;
      ctx.fillRect(r * 0.72, -r * 0.11, r * 0.42, r * 0.22);
      ctx.fillStyle = COLORS.brass;
      ctx.restore();
    }

    // Outer caldera aura
    const glow = ctx.createRadialGradient(0, 0, r * 0.25, 0, 0, r * 1.45);
    glow.addColorStop(0, 'rgba(255, 195, 95, 0.5)');
    glow.addColorStop(0.55, 'rgba(255, 92, 24, 0.22)');
    glow.addColorStop(1, 'rgba(255, 60, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.45, 0, Math.PI * 2);
    ctx.fill();

    // Heavy caldera rim
    ctx.fillStyle = '#241714';
    ctx.strokeStyle = COLORS.brassBright;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.94, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner pulsing magma core
    const coreGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 0.72);
    coreGrad.addColorStop(0, '#fffce0');
    coreGrad.addColorStop(0.45, pColor);
    coreGrad.addColorStop(1, '#6e1e08');
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r * (0.64 + pulse * 0.1), 0, Math.PI * 2);
    ctx.fill();

    // Expanding harmonic ripple
    const rip = (time * 0.85) % 1;
    ctx.strokeStyle = pColor;
    ctx.globalAlpha = (1 - rip) * 0.7;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, r * (0.28 + rip * 0.58), 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Tiny amplitude/phase badge on top if non-default
    if (amp !== 1.0 || (tile.phaseSteps || 0) !== 0) {
      const deg = ((tile.phaseSteps || 0) % 4) * 90;
      ctx.fillStyle = 'rgba(14, 10, 10, 0.85)';
      ctx.beginPath();
      ctx.roundRect(-tileSize * 0.28, -r * 1.38, tileSize * 0.56, 15, 4);
      ctx.fill();
      ctx.fillStyle = pColor;
      ctx.font = `700 ${Math.max(8, Math.round(tileSize * 0.115))}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`φ${deg}°`, 0, -r * 1.38 + 7.5);
    }

    ctx.restore();
  }

  function drawVent(ctx, ventInfo, cx, cy, tileSize, time, hovered) {
    const r = tileSize * 0.39;
    const isCancel = ventInfo.mode === 'cancel';
    const sat = ventInfo.satisfied;
    const amp = ventInfo.amp;
    const pulse = 0.5 + 0.5 * Math.sin(time * (sat ? 6.5 : 3.2));

    ctx.save();
    ctx.translate(cx, cy);

    // Glow halo when energized or satisfied
    const haloColor = isCancel
      ? sat
        ? 'rgba(94, 231, 236, 0.48)'
        : 'rgba(60, 150, 165, 0.16)'
      : sat
        ? 'rgba(255, 224, 110, 0.58)'
        : amp > 0.1
          ? 'rgba(255, 130, 40, 0.28)'
          : 'rgba(180, 90, 40, 0.1)';

    const halo = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 1.55);
    halo.addColorStop(0, haloColor);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.55, 0, Math.PI * 2);
    ctx.fill();

    // Outer octagonal basalt collar
    ctx.fillStyle = '#1b1414';
    ctx.strokeStyle = sat
      ? (isCancel ? '#6ef2f7' : '#ffe88e')
      : hovered
        ? COLORS.brassBright
        : (isCancel ? 'rgba(94, 231, 236, 0.46)' : 'rgba(212, 163, 89, 0.48)');
    ctx.lineWidth = sat ? 2.6 : 2;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      const px = Math.cos(a) * r * 1.02;
      const py = Math.sin(a) * r * 1.02;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Progress gauge arc
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.78, -Math.PI / 2, Math.PI * 1.5);
    ctx.stroke();

    if (ventInfo.progress > 0.01) {
      ctx.strokeStyle = isCancel ? '#5ee7ec' : sat ? '#fff09e' : '#ff9836';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(
        0,
        0,
        r * 0.78,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * Math.min(1, ventInfo.progress)
      );
      ctx.stroke();
      ctx.lineCap = 'butt';
    }

    // Inner caldera chamber visualizing live summed amplitude
    const poolR = r * 0.59;
    const poolGrad = ctx.createRadialGradient(0, 0, 1, 0, 0, poolR);
    if (isCancel) {
      if (sat) {
        poolGrad.addColorStop(0, '#c8fcff');
        poolGrad.addColorStop(0.45, '#2b9ea8');
        poolGrad.addColorStop(1, '#092429');
      } else {
        poolGrad.addColorStop(0, amp > 0.25 ? '#ff9f4d' : '#1b3036');
        poolGrad.addColorStop(1, '#0b1417');
      }
    } else {
      if (sat) {
        poolGrad.addColorStop(0, '#ffffff');
        poolGrad.addColorStop(0.5, '#ffe073');
        poolGrad.addColorStop(1, '#b84210');
      } else if (amp > 0.08) {
        poolGrad.addColorStop(0, '#ffd485');
        poolGrad.addColorStop(0.6, '#c44614');
        poolGrad.addColorStop(1, '#2a0f08');
      } else {
        poolGrad.addColorStop(0, '#2e1d19');
        poolGrad.addColorStop(1, '#120c0b');
      }
    }
    ctx.fillStyle = poolGrad;
    ctx.beginPath();
    ctx.arc(0, 0, poolR, 0, Math.PI * 2);
    ctx.fill();

    // Live concentric oscillation ring inside vent proportional to net amplitude
    if (amp >= 0.08) {
      const oscR = poolR * (0.35 + 0.45 * Math.min(1.1, amp) * (0.5 + 0.5 * Math.sin(time * WAVE_OMEGA - ventInfo.phase)));
      ctx.strokeStyle = isCancel ? '#ff8b47' : '#fff7cf';
      ctx.globalAlpha = Math.min(0.85, 0.35 + amp * 0.4);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(2, oscR), 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Center glyph & live amplitude readout
    ctx.fillStyle = isCancel
      ? (sat ? '#072226' : '#8ef0f5')
      : (sat ? '#4a2006' : '#ffecd2');
    ctx.font = `700 ${Math.max(10, Math.round(tileSize * 0.16))}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isCancel ? 'Ø' : '▲', 0, -tileSize * 0.045);

    ctx.font = `600 ${Math.max(8, Math.round(tileSize * 0.12))}px "JetBrains Mono", monospace`;
    ctx.fillText(amp.toFixed(2), 0, tileSize * 0.11);

    // Threshold / Mode tag beneath vent
    const tagText = isCancel ? 'NULL' : `≥${ventInfo.threshold.toFixed(2)}`;
    const tagW = Math.max(38, tileSize * 0.62);
    ctx.fillStyle = sat
      ? (isCancel ? 'rgba(18, 92, 102, 0.94)' : 'rgba(128, 62, 10, 0.94)')
      : 'rgba(14, 10, 10, 0.88)';
    ctx.strokeStyle = sat
      ? (isCancel ? '#6ef2f7' : '#ffe88e')
      : (isCancel ? 'rgba(94, 231, 236, 0.42)' : 'rgba(212, 163, 89, 0.36)');
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(-tagW / 2, r * 0.94, tagW, 15, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isCancel ? '#a8f8fc' : '#ffe9a8';
    ctx.font = `700 ${Math.max(8, Math.round(tileSize * 0.11))}px "JetBrains Mono", monospace`;
    ctx.fillText(tagText, 0, r * 0.94 + 8);

    // Satisfied celebratory rotating outer ring
    if (sat) {
      ctx.save();
      ctx.rotate(time * (isCancel ? -0.9 : 1.1));
      ctx.strokeStyle = isCancel ? '#5ee7ec' : '#ffe680';
      ctx.globalAlpha = 0.55 + pulse * 0.35;
      ctx.lineWidth = 1.8;
      ctx.setLineDash([7, 7]);
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    ctx.restore();
  }

  function getVentSummary(ventInfo) {
    if (!ventInfo) return null;
    const isCancel = ventInfo.mode === 'cancel';
    return {
      title: isCancel ? 'Null Basalt Vent' : 'Resonance Vent',
      detail: isCancel
        ? (ventInfo.satisfied ? 'Cancelled! Equilibrium' : `Need wave cancel (≤${ventInfo.maxAmp.toFixed(2)})`)
        : (ventInfo.satisfied ? 'Locked! Constructive' : `Target A ≥ ${ventInfo.threshold.toFixed(2)}`),
    };
  }

  const BasaltVents = {
    drawWall,
    drawSource,
    drawVent,
    getVentSummary,
  };

  root.MI = root.MI || {};
  root.MI.BasaltVents = BasaltVents;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = BasaltVents;
  }
})(typeof window !== 'undefined' ? window : globalThis);
