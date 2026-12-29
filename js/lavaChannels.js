(function (root) {
  'use strict';

  const C = (typeof module !== 'undefined' && module.exports)
    ? require('./constants.js')
    : root.MI.Constants;

  const { COLORS, DX, DY, WAVE_OMEGA, HALF_PI, phaseToColor, keyXY } = C;

  function isConduitTile(tile) {
    if (!tile) return false;
    return tile.type !== 'empty' && tile.type !== 'wall';
  }

  /**
   * Determines which cardinal neighbors connect via lava trenches.
   */
  function getConnections(level, x, y) {
    const conn = [false, false, false, false];
    for (let d = 0; d < 4; d++) {
      const nx = x + DX[d];
      const ny = y + DY[d];
      if (nx < 0 || ny < 0 || nx >= level.width || ny >= level.height) continue;
      if (isConduitTile(level.grid[ny][nx])) {
        conn[d] = true;
      }
    }
    return conn;
  }

  /**
   * Draws carved basalt trenches underneath the active wave streams.
   */
  function drawTrenchBase(ctx, level, originX, originY, tileSize) {
    const trenchW = tileSize * 0.34;
    const rimW = trenchW + Math.max(4, tileSize * 0.08);

    // First pass: dark basalt rims along all segments
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let y = 0; y < level.height; y++) {
      for (let x = 0; x < level.width; x++) {
        const tile = level.grid[y][x];
        if (!isConduitTile(tile)) continue;
        const cx = originX + (x + 0.5) * tileSize;
        const cy = originY + (y + 0.5) * tileSize;

        // Rim node
        ctx.fillStyle = COLORS.trenchRim;
        ctx.beginPath();
        ctx.arc(cx, cy, rimW * 0.56, 0, Math.PI * 2);
        ctx.fill();

        const conn = getConnections(level, x, y);
        // Only draw E and S to avoid double-drawing
        for (const d of [1, 2]) {
          if (!conn[d]) continue;
          const nx = cx + DX[d] * tileSize;
          const ny = cy + DY[d] * tileSize;
          ctx.strokeStyle = COLORS.trenchRim;
          ctx.lineWidth = rimW;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(nx, ny);
          ctx.stroke();
        }
      }
    }

    // Second pass: recessed obsidian magma trench beds
    for (let y = 0; y < level.height; y++) {
      for (let x = 0; x < level.width; x++) {
        const tile = level.grid[y][x];
        if (!isConduitTile(tile)) continue;
        const cx = originX + (x + 0.5) * tileSize;
        const cy = originY + (y + 0.5) * tileSize;

        ctx.fillStyle = COLORS.trenchDark;
        ctx.beginPath();
        ctx.arc(cx, cy, trenchW * 0.56, 0, Math.PI * 2);
        ctx.fill();

        const conn = getConnections(level, x, y);
        for (const d of [1, 2]) {
          if (!conn[d]) continue;
          const nx = cx + DX[d] * tileSize;
          const ny = cy + DY[d] * tileSize;
          ctx.strokeStyle = COLORS.trenchDark;
          ctx.lineWidth = trenchW;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(nx, ny);
          ctx.stroke();

          // Subtle dormant magma seam glow
          ctx.strokeStyle = 'rgba(130, 42, 16, 0.28)';
          ctx.lineWidth = Math.max(2, trenchW * 0.24);
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(nx, ny);
          ctx.stroke();
        }
      }
    }

    // Third pass: draw brass-lined crossover bridges cleanly on top of trenches
    for (let y = 0; y < level.height; y++) {
      for (let x = 0; x < level.width; x++) {
        const tile = level.grid[y][x];
        if (!tile || tile.type !== 'bridge') continue;
        const cx = originX + (x + 0.5) * tileSize;
        const cy = originY + (y + 0.5) * tileSize;
        drawBridgeFrame(ctx, cx, cy, tileSize);
      }
    }

    ctx.restore();
  }

  function drawBridgeFrame(ctx, cx, cy, tileSize) {
    const half = tileSize * 0.26;
    ctx.save();
    ctx.translate(cx, cy);

    // Lower vertical channel shadow cut
    ctx.fillStyle = '#0d0807';
    ctx.fillRect(-half * 0.82, -tileSize * 0.44, half * 1.64, tileSize * 0.88);

    // Overpass horizontal basalt slab
    ctx.fillStyle = '#2a201d';
    ctx.strokeStyle = COLORS.brass;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-tileSize * 0.44, -half * 0.78, tileSize * 0.88, half * 1.56, 4);
    ctx.fill();
    ctx.stroke();

    // Inner recessed horizontal bed
    ctx.fillStyle = '#120a07';
    ctx.fillRect(-tileSize * 0.42, -half * 0.48, tileSize * 0.84, half * 0.96);

    // Overpass rivets
    ctx.fillStyle = COLORS.brassBright;
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(sx * tileSize * 0.34, sy * half * 0.64, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  /**
   * Draws animated traveling harmonic waves along every active channel segment.
   */
  function drawWaveStreams(ctx, solution, originX, originY, tileSize, time) {
    if (!solution || !solution.segments) return;
    ctx.save();
    ctx.lineCap = 'round';

    for (const seg of solution.segments) {
      if (!seg.active) continue;
      const x1 = originX + (seg.x1 + 0.5) * tileSize;
      const y1 = originY + (seg.y1 + 0.5) * tileSize;
      const x2 = originX + (seg.x2 + 0.5) * tileSize;
      const y2 = originY + (seg.y2 + 0.5) * tileSize;

      // Render forward wave (dir = E or S) and backward wave (dir = W or N)
      if (seg.fwd.amp >= 0.015) {
        drawSingleStream(ctx, x1, y1, x2, y2, seg.fwd.amp, seg.fwd.phase, tileSize, time, seg.overloaded);
      }
      if (seg.bwd.amp >= 0.015) {
        drawSingleStream(ctx, x2, y2, x1, y1, seg.bwd.amp, seg.bwd.phase, tileSize, time, seg.overloaded);
      }
    }

    ctx.restore();
  }

  function drawSingleStream(ctx, x1, y1, x2, y2, amp, phase, tileSize, time, overloaded) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 1) return;
    const ux = dx / len;
    const uy = dy / len;
    const nx = -uy;
    const ny = ux;

    const clampedAmp = Math.min(1.6, amp);
    const waveColor = overloaded ? '#fff2cc' : phaseToColor(phase);
    const baseW = Math.max(2, tileSize * (0.045 + 0.065 * clampedAmp));
    const sway = tileSize * 0.088 * Math.min(1.35, clampedAmp);

    // Warm outer magma bloom inside trench
    ctx.strokeStyle = waveColor;
    ctx.globalAlpha = Math.min(0.45, 0.14 + 0.24 * clampedAmp);
    ctx.lineWidth = baseW * 2.5;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Animated traveling sinusoidal magma ribbon
    // 1 tile = +pi/2 phase shift => spatial wavenumber k = pi/2 per tile
    const samples = 18;
    ctx.globalAlpha = Math.min(0.96, 0.42 + 0.54 * clampedAmp);
    ctx.strokeStyle = waveColor;
    ctx.lineWidth = baseW * 0.9;
    ctx.beginPath();
    for (let i = 0; i <= samples; i++) {
      const f = i / samples;
      // Local phase smoothly increases by +HALF_PI from start to end of tile
      const localPhase = phase + f * HALF_PI;
      const offset = Math.sin(time * WAVE_OMEGA - localPhase) * sway;
      const px = x1 + dx * f + nx * offset;
      const py = y1 + dy * f + ny * offset;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Bright incandescent inner core spine for strong constructive waves
    if (amp >= 0.45) {
      ctx.globalAlpha = Math.min(0.9, (amp - 0.3) * 0.72);
      ctx.strokeStyle = '#fff9df';
      ctx.lineWidth = Math.max(1.2, baseW * 0.34);
      ctx.beginPath();
      for (let i = 0; i <= samples; i++) {
        const f = i / samples;
        const localPhase = phase + f * HALF_PI;
        const offset = Math.sin(time * WAVE_OMEGA - localPhase) * sway;
        const px = x1 + dx * f + nx * offset;
        const py = y1 + dy * f + ny * offset;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    // Traveling crest bead moving in wave propagation direction
    const beadCount = 2;
    ctx.fillStyle = '#fff7d6';
    for (let b = 0; b < beadCount; b++) {
      const progress = ((time * 0.72 - phase / (Math.PI * 2) + b / beadCount) % 1 + 1) % 1;
      const localPhase = phase + progress * HALF_PI;
      const offset = Math.sin(time * WAVE_OMEGA - localPhase) * sway;
      const bx = x1 + dx * progress + nx * offset;
      const by = y1 + dy * progress + ny * offset;
      ctx.globalAlpha = Math.min(0.92, 0.35 + clampedAmp * 0.52) * Math.sin(progress * Math.PI);
      ctx.beginPath();
      ctx.arc(bx, by, Math.max(1.6, tileSize * 0.03 * (0.7 + clampedAmp * 0.5)), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = 1;
  }

  /**
   * Draws a cracked basalt gate seal on top of a trench tile.
   */
  function drawGate(ctx, tile, cx, cy, tileSize, isOpen, energy, time) {
    const half = tileSize * 0.36;
    const pulse = 0.5 + 0.5 * Math.sin(time * 5);

    ctx.save();
    ctx.translate(cx, cy);

    if (isOpen) {
      // Shattered open basalt shards glowing along perimeter
      ctx.strokeStyle = 'rgba(255, 224, 128, 0.8)';
      ctx.lineWidth = 2;
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          ctx.fillStyle = '#2d211d';
          ctx.beginPath();
          ctx.moveTo(sx * half * 0.56, sy * half * 0.92);
          ctx.lineTo(sx * half * 0.95, sy * half * 0.92);
          ctx.lineTo(sx * half * 0.95, sy * half * 0.52);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.fillStyle = 'rgba(255, 232, 130, 0.9)';
      ctx.font = `700 ${Math.max(8, Math.round(tileSize * 0.125))}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText('OPEN', 0, -half * 0.72);
    } else {
      // Solid cracked basalt slab blocking wave until threshold reached
      const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, half);
      grad.addColorStop(0, '#3b2923');
      grad.addColorStop(1, '#1a1210');
      ctx.fillStyle = grad;
      ctx.strokeStyle = energy > 0.2 ? `rgba(255, 160, 60, ${0.5 + pulse * 0.4})` : '#614a40';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(-half * 0.82, -half * 0.82, half * 1.64, half * 1.64, 5);
      ctx.fill();
      ctx.stroke();

      // Molten stress cracks
      ctx.strokeStyle = energy > 0.15 ? '#ff9d3b' : '#573628';
      ctx.lineWidth = energy > 0.15 ? 2 : 1.4;
      ctx.beginPath();
      ctx.moveTo(-half * 0.5, -half * 0.4);
      ctx.lineTo(-half * 0.08, -half * 0.05);
      ctx.lineTo(half * 0.45, -half * 0.35);
      ctx.moveTo(-half * 0.08, -half * 0.05);
      ctx.lineTo(half * 0.16, half * 0.52);
      ctx.moveTo(-half * 0.58, half * 0.25);
      ctx.lineTo(-half * 0.08, -half * 0.05);
      ctx.stroke();

      const thresh = tile.threshold != null ? tile.threshold : 0.85;
      ctx.fillStyle = '#f2cf88';
      ctx.font = `700 ${Math.max(9, Math.round(tileSize * 0.145))}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`≥${thresh.toFixed(1)}`, 0, 1);
    }

    ctx.restore();
  }

  /**
   * Draws an active bridge center indicator showing isolated cross-flow over the slab.
   */
  function drawBridgeOverlay(ctx, tileStat, cx, cy, tileSize, time) {
    if (!tileStat || !tileStat.netH || !tileStat.netV) return;
    const half = tileSize * 0.26;
    ctx.save();
    ctx.translate(cx, cy);

    // Subtle overpass deck strips framing horizontal vs vertical channels
    ctx.strokeStyle = 'rgba(212, 163, 89, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-half * 1.1, -half * 0.56);
    ctx.lineTo(half * 1.1, -half * 0.56);
    ctx.moveTo(-half * 1.1, half * 0.56);
    ctx.lineTo(half * 1.1, half * 0.56);
    ctx.stroke();

    // Small crisp cross indicator dots colored by each axis's phase
    if (tileStat.netH.amp >= 0.02) {
      ctx.fillStyle = phaseToColor(tileStat.netH.phase);
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(-half * 0.9, 0, 2.5, 0, Math.PI * 2);
      ctx.arc(half * 0.9, 0, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    if (tileStat.netV.amp >= 0.02) {
      ctx.fillStyle = phaseToColor(tileStat.netV.phase);
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(0, -half * 0.9, 2.5, 0, Math.PI * 2);
      ctx.arc(0, half * 0.9, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function findGateStat(solution, x, y) {
    if (!solution || !solution.tileStats) return null;
    return solution.tileStats.get(keyXY(x, y)) || null;
  }

  const LavaChannels = {
    isConduitTile,
    getConnections,
    drawTrenchBase,
    drawWaveStreams,
    drawGate,
    drawBridgeOverlay,
    findGateStat,
  };

  root.MI = root.MI || {};
  root.MI.LavaChannels = LavaChannels;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = LavaChannels;
  }
})(typeof window !== 'undefined' ? window : globalThis);
