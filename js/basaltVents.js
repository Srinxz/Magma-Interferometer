(function (root) {
  'use strict';

  const C = (typeof module !== 'undefined' && module.exports)
    ? require('./constants.js')
    : root.MI.Constants;

  const { COLORS, DX, DY, HALF_PI, WAVE_OMEGA, phaseToColor } = C;

  function hash2(a, b, c) {
    const s = Math.sin(a * 127.1 + b * 311.7 + (c || 0) * 74.7) * 43758.5453123;
    return s - Math.floor(s);
  }

  function drawHex(ctx, cx, cy, r, rot) {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 + (rot || Math.PI / 6);
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  /**
   * Draws a top-down dark basalt pillar cluster / volcanic rock wall formation.
   */
  function drawWall(ctx, cx, cy, tileSize, x, y) {
    const s = tileSize * 0.48;
    ctx.save();
    ctx.translate(cx, cy);

    // Deep cast top-down ambient shadow around rock formation
    ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
    ctx.beginPath();
    ctx.ellipse(3, 5, s * 0.98, s * 0.92, 0, 0, Math.PI * 2);
    ctx.fill();

    // Outer craggy dark basalt base shelf
    const baseGrad = ctx.createRadialGradient(-s * 0.2, -s * 0.22, s * 0.1, 0, 0, s * 1.05);
    baseGrad.addColorStop(0, '#332926');
    baseGrad.addColorStop(0.55, '#1c1514');
    baseGrad.addColorStop(1, '#0e0a0a');
    ctx.fillStyle = baseGrad;
    ctx.strokeStyle = '#473933';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    const pts = 9;
    for (let i = 0; i < pts; i++) {
      const a = (i / pts) * Math.PI * 2;
      const rr = s * (0.86 + (hash2(x * 13 + i, y * 19, 2) - 0.5) * 0.22);
      const px = Math.cos(a) * rr;
      const py = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Clustered hexagonal columnar basalt spires (classic volcanic geometry!)
    const cols = [
      { ox: -0.26, oy: -0.22, r: 0.34, shade: '#2c2422', hi: '#5a4a43' },
      { ox: 0.28, oy: -0.18, r: 0.30, shade: '#241d1b', hi: '#4b3d37' },
      { ox: -0.18, oy: 0.28, r: 0.28, shade: '#201918', hi: '#443732' },
      { ox: 0.22, oy: 0.24, r: 0.32, shade: '#29211f', hi: '#50413b' },
      { ox: 0.02, oy: -0.02, r: 0.38, shade: '#362d2a', hi: '#6a584f' },
    ];

    for (let i = 0; i < cols.length; i++) {
      const col = cols[i];
      const jx = (hash2(x, y + i, 5) - 0.5) * 0.08;
      const jy = (hash2(x + i, y, 8) - 0.5) * 0.08;
      const px = (col.ox + jx) * s;
      const py = (col.oy + jy) * s;
      const pr = col.r * s * (0.92 + hash2(x + 3, y + 7, i) * 0.14);

      // Pillar shadow crease
      ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
      drawHex(ctx, px + 2.2, py + 3.0, pr * 1.02, Math.PI / 6 + (i % 2) * 0.14);
      ctx.fill();

      // Pillar flat top-down cap
      const capGrad = ctx.createLinearGradient(px - pr, py - pr, px + pr, py + pr);
      capGrad.addColorStop(0, col.hi);
      capGrad.addColorStop(0.55, col.shade);
      capGrad.addColorStop(1, '#151010');
      ctx.fillStyle = capGrad;
      ctx.strokeStyle = 'rgba(12, 8, 8, 0.9)';
      ctx.lineWidth = 1.2;
      drawHex(ctx, px, py, pr, Math.PI / 6 + (i % 2) * 0.14);
      ctx.fill();
      ctx.stroke();

      // Crisp top rim highlight
      ctx.strokeStyle = 'rgba(205, 178, 155, 0.16)';
      ctx.lineWidth = 0.9;
      drawHex(ctx, px, py, pr * 0.78, Math.PI / 6 + (i % 2) * 0.14);
      ctx.stroke();
    }

    ctx.restore();
  }

  /**
   * Draws a top-down volcanic magma source crater injecting waves into narrow tubes.
   */
  function drawSource(ctx, tile, cx, cy, tileSize, time, frequency) {
    const freq = frequency != null ? frequency : 1.0;
    const r = tileSize * 0.36;
    const phase = (tile.phaseSteps || 0) * HALF_PI;
    const pColor = phaseToColor(phase);
    const dirs = Array.isArray(tile.dirs) ? tile.dirs : [tile.dir];
    const pulse = 0.5 + 0.5 * Math.sin(time * WAVE_OMEGA - phase);
    const amp = tile.amp != null ? tile.amp : 1.0;

    ctx.save();
    ctx.translate(cx, cy);

    // Radiating thermal light pool spilling onto surrounding rock
    const glow = ctx.createRadialGradient(0, 0, r * 0.25, 0, 0, r * 1.75);
    glow.addColorStop(0, 'rgba(255, 198, 95, 0.56)');
    glow.addColorStop(0.45, 'rgba(255, 92, 24, 0.28)');
    glow.addColorStop(1, 'rgba(255, 60, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.75, 0, Math.PI * 2);
    ctx.fill();

    // Jagged rocky volcanic crater rim
    ctx.fillStyle = '#251916';
    ctx.strokeStyle = '#5c4034';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const cr = r * (1.08 + (hash2(i * 11, 3, 2) - 0.5) * 0.2);
      const px = Math.cos(a) * cr;
      const py = Math.sin(a) * cr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Heavy iron & brass directional magma sluice nozzles
    for (const d of dirs) {
      ctx.save();
      ctx.rotate(Math.atan2(DY[d], DX[d]));
      ctx.fillStyle = '#332520';
      ctx.strokeStyle = COLORS.brass;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(r * 0.52, -r * 0.36);
      ctx.lineTo(r * 1.24, -r * 0.22);
      ctx.lineTo(r * 1.24, r * 0.22);
      ctx.lineTo(r * 0.52, r * 0.36);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glowing molten channel slit inside sluice
      ctx.fillStyle = pColor;
      ctx.fillRect(r * 0.65, -r * 0.11, r * 0.55, r * 0.22);
      ctx.restore();
    }

    // Inner recessed caldera iron collar
    ctx.fillStyle = '#1b110e';
    ctx.strokeStyle = COLORS.brassBright;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.86, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Boiling incandescent magma crater pool
    const coreGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 0.72);
    coreGrad.addColorStop(0, '#fffce3');
    coreGrad.addColorStop(0.45, pColor);
    coreGrad.addColorStop(0.82, '#8d2408');
    coreGrad.addColorStop(1, '#2c0b05');
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r * (0.64 + pulse * 0.08), 0, Math.PI * 2);
    ctx.fill();

    // Expanding concentric glowing energy ripple rings scaled by frequency & strength
    const ringCount = Math.max(1, Math.round(2 * freq));
    ctx.save();
    ctx.shadowColor = pColor;
    ctx.shadowBlur = 8;
    for (let k = 0; k < ringCount; k++) {
      const rip = ((time * 0.82 * Math.max(0.6, freq * 0.7) + k / ringCount) % 1 + 1) % 1;
      ctx.strokeStyle = k % 2 === 0 ? '#fff5cc' : pColor;
      ctx.globalAlpha = (1 - rip) * (0.45 + 0.35 * Math.min(1.2, amp));
      ctx.lineWidth = 1.6 + (1 - rip) * 1.1;
      ctx.beginPath();
      ctx.arc(0, 0, r * (0.18 + rip * 0.68), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha = 1;

    // Tiny phase badge if non-default phase or amplitude
    if (amp !== 1.0 || (tile.phaseSteps || 0) !== 0) {
      const deg = ((tile.phaseSteps || 0) % 4) * 90;
      ctx.fillStyle = 'rgba(14, 10, 10, 0.9)';
      ctx.strokeStyle = 'rgba(212, 163, 89, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(-tileSize * 0.28, -r * 1.44, tileSize * 0.56, 15, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = pColor;
      ctx.font = `700 ${Math.max(8, Math.round(tileSize * 0.115))}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`φ${deg}°`, 0, -r * 1.44 + 7.5);
    }

    // Clear top-down Starting Point zone border & START plaque
    const zHalf = tileSize * 0.46;
    ctx.strokeStyle = `rgba(255, 198, 92, ${(0.52 + pulse * 0.28).toFixed(3)})`;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.roundRect(-zHalf, -zHalf, zHalf * 2, zHalf * 2, 7);
    ctx.stroke();
    ctx.setLineDash([]);

    const sTagW = Math.max(38, tileSize * 0.62);
    ctx.fillStyle = 'rgba(28, 16, 10, 0.94)';
    ctx.strokeStyle = COLORS.brassBright;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(-sTagW / 2, r * 0.94, sTagW, 14, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffe596';
    ctx.font = `700 ${Math.max(7.5, Math.round(tileSize * 0.105))}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('START', 0, r * 0.94 + 7.5);

    ctx.restore();
  }

  /**
   * Draws a top-down rocky fumarole / basalt vent basin (Amplify ▲ or Null Ø).
   */
  function drawVent(ctx, ventInfo, cx, cy, tileSize, time, hovered) {
    const r = tileSize * 0.39;
    const isCancel = ventInfo.mode === 'cancel';
    const sat = ventInfo.satisfied;
    const amp = ventInfo.amp;
    const pulse = 0.5 + 0.5 * Math.sin(time * (sat ? 6.5 : 3.2));

    ctx.save();
    ctx.translate(cx, cy);

    // Wide ambient fumarole glow onto surrounding rocky ledges
    const haloColor = isCancel
      ? sat
        ? 'rgba(94, 231, 236, 0.52)'
        : 'rgba(60, 150, 165, 0.18)'
      : sat
        ? 'rgba(255, 224, 110, 0.62)'
        : amp > 0.1
          ? 'rgba(255, 130, 40, 0.32)'
          : 'rgba(180, 90, 40, 0.12)';
    const halo = ctx.createRadialGradient(0, 0, r * 0.28, 0, 0, r * 1.72);
    halo.addColorStop(0, haloColor);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.72, 0, Math.PI * 2);
    ctx.fill();

    // Clear dashed Target Zone perimeter framing every goal vent on the board
    const tzHalf = tileSize * 0.46;
    ctx.strokeStyle = isCancel
      ? (sat ? 'rgba(110, 242, 247, 0.92)' : 'rgba(94, 231, 236, 0.54)')
      : (sat ? 'rgba(255, 232, 142, 0.92)' : 'rgba(255, 198, 92, 0.54)');
    ctx.lineWidth = sat ? 2 : 1.5;
    ctx.setLineDash([5, 3]);
    ctx.beginPath();
    ctx.roundRect(-tzHalf, -tzHalf, tzHalf * 2, tzHalf * 2, 7);
    ctx.stroke();
    ctx.setLineDash([]);

    // Jagged dark basalt vent rim stones encircling the shaft
    ctx.fillStyle = '#221a18';
    ctx.strokeStyle = '#473832';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const rr = r * (1.1 + (hash2(ventInfo.x * 13 + i, ventInfo.y * 23, 4) - 0.5) * 0.2);
      const px = Math.cos(a) * rr;
      const py = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Heavy octagonal riveted iron/brass vent shaft collar
    ctx.fillStyle = '#181212';
    ctx.strokeStyle = sat
      ? (isCancel ? '#6ef2f7' : '#ffe88e')
      : hovered
        ? COLORS.brassBright
        : (isCancel ? 'rgba(94, 231, 236, 0.48)' : 'rgba(212, 163, 89, 0.48)');
    ctx.lineWidth = sat ? 2.5 : 1.9;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      const px = Math.cos(a) * r * 0.96;
      const py = Math.sin(a) * r * 0.96;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Progress gauge arc
    ctx.lineWidth = 3.8;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.77, -Math.PI / 2, Math.PI * 1.5);
    ctx.stroke();

    if (ventInfo.progress > 0.01) {
      ctx.strokeStyle = isCancel ? '#5ee7ec' : sat ? '#fff09e' : '#ff9836';
      ctx.lineWidth = 3.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(
        0,
        0,
        r * 0.77,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * Math.min(1, ventInfo.progress)
      );
      ctx.stroke();
      ctx.lineCap = 'butt';
    }

    // Recessed deep caldera pit visualizing live summed amplitude
    const poolR = r * 0.59;
    const poolGrad = ctx.createRadialGradient(0, 0, 1, 0, 0, poolR);
    if (isCancel) {
      if (sat) {
        poolGrad.addColorStop(0, '#c8fcff');
        poolGrad.addColorStop(0.45, '#2b9ea8');
        poolGrad.addColorStop(1, '#082025');
      } else {
        poolGrad.addColorStop(0, amp > 0.25 ? '#ff9f4d' : '#1b3036');
        poolGrad.addColorStop(1, '#0a1215');
      }
    } else {
      if (sat) {
        poolGrad.addColorStop(0, '#ffffff');
        poolGrad.addColorStop(0.48, '#ffe073');
        poolGrad.addColorStop(1, '#9f330a');
      } else if (amp > 0.08) {
        poolGrad.addColorStop(0, '#ffd485');
        poolGrad.addColorStop(0.55, '#b83c0f');
        poolGrad.addColorStop(1, '#240c06');
      } else {
        poolGrad.addColorStop(0, '#2a1a16');
        poolGrad.addColorStop(1, '#0d0807');
      }
    }
    ctx.fillStyle = poolGrad;
    ctx.beginPath();
    ctx.arc(0, 0, poolR, 0, Math.PI * 2);
    ctx.fill();

    // Subtle radial vent grating spokes inside unlit shaft
    ctx.strokeStyle = sat ? 'rgba(255,255,255,0.18)' : 'rgba(20, 12, 10, 0.55)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * poolR * 0.65, Math.sin(a) * poolR * 0.65);
      ctx.lineTo(Math.cos(a) * poolR * 0.96, Math.sin(a) * poolR * 0.96);
      ctx.moveTo(-Math.cos(a) * poolR * 0.65, -Math.sin(a) * poolR * 0.65);
      ctx.lineTo(-Math.cos(a) * poolR * 0.96, -Math.sin(a) * poolR * 0.96);
      ctx.stroke();
    }

    // Live concentric oscillation ring proportional to net amplitude
    if (amp >= 0.08) {
      const oscR = poolR * (0.32 + 0.45 * Math.min(1.1, amp) * (0.5 + 0.5 * Math.sin(time * WAVE_OMEGA - ventInfo.phase)));
      ctx.strokeStyle = isCancel ? '#ff8b47' : '#fff7cf';
      ctx.globalAlpha = Math.min(0.88, 0.35 + amp * 0.4);
      ctx.lineWidth = 1.7;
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

    // Compact brass/slate tag beneath vent
    const tagText = isCancel ? 'NULL' : `≥${ventInfo.threshold.toFixed(2)}`;
    const tagW = Math.max(38, tileSize * 0.62);
    ctx.fillStyle = sat
      ? (isCancel ? 'rgba(18, 92, 102, 0.94)' : 'rgba(128, 62, 10, 0.94)')
      : 'rgba(14, 10, 10, 0.9)';
    ctx.strokeStyle = sat
      ? (isCancel ? '#6ef2f7' : '#ffe88e')
      : (isCancel ? 'rgba(94, 231, 236, 0.42)' : 'rgba(212, 163, 89, 0.38)');
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(-tagW / 2, r * 0.94, tagW, 15, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isCancel ? '#a8f8fc' : '#ffe9a8';
    ctx.font = `700 ${Math.max(8, Math.round(tileSize * 0.11))}px "JetBrains Mono", monospace`;
    ctx.fillText(tagText, 0, r * 0.94 + 8);

    // Satisfied rotating harmonic ring
    if (sat) {
      ctx.save();
      ctx.rotate(time * (isCancel ? -0.9 : 1.1));
      ctx.strokeStyle = isCancel ? '#5ee7ec' : '#ffe680';
      ctx.globalAlpha = 0.58 + pulse * 0.34;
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
