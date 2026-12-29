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

  /** Deterministic pseudo-random helper for organic rock edges */
  function hash2(a, b, c) {
    const s = Math.sin(a * 127.1 + b * 311.7 + (c || 0) * 74.7) * 43758.5453123;
    return s - Math.floor(s);
  }

  /**
   * Determines which cardinal neighbors connect via lava tubes.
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
   * Draws an organic craggy polygonal rock shoulder offset along a segment.
   */
  function drawRockBank(ctx, x1, y1, x2, y2, outerHalf, seed, side) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 1) return;
    const nx = -dy / len;
    const ny = dx / len;
    const steps = 6;

    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const jag = (hash2(seed + i, side * 13, 3) - 0.5) * outerHalf * 0.42;
      const off = side * (outerHalf + jag);
      const px = x1 + dx * t + nx * off;
      const py = y1 + dy * t + ny * off;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    for (let i = steps; i >= 0; i--) {
      const t = i / steps;
      const jag = (hash2(seed + i, side * 29, 7) - 0.5) * outerHalf * 0.16;
      const off = side * (outerHalf * 0.44 + jag);
      const px = x1 + dx * t + nx * off;
      const py = y1 + dy * t + ny * off;
      ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  /**
   * Draws narrow, deep-cut underground lava tubes carved directly into dark basalt bedrock.
   * Layered top-down depth:
   *  1. Craggy outer basalt cliff shoulder + deep drop shadow
   *  2. Steep dark inner tube walls (ambient occlusion)
   *  3. Narrow recessed magma channel bed with cooled crust cracks
   *  4. Carved overhead stone arch ribs framing straight narrow tube runs
   */
  function drawTrenchBase(ctx, level, originX, originY, tileSize, time, solution) {
    const t = time || 0;
    const tubeW = tileSize * 0.25;          // Narrow underground lava tube interior
    const innerWallW = tileSize * 0.40;     // Steep shadowed basalt side walls
    const outerShoulderW = tileSize * 0.56; // Raised jagged rocky lip

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Quick lookup for segment energy to tint wall bounce-light warm orange
    const activeSegMap = new Map();
    if (solution && solution.segments) {
      for (const seg of solution.segments) {
        if (seg.active) {
          activeSegMap.set(`${seg.x1},${seg.y1},${seg.dir}`, seg.maxAmp);
        }
      }
    }

    // PASS 1: Raised jagged dark basalt cliff shoulders framing every tube
    for (let y = 0; y < level.height; y++) {
      for (let x = 0; x < level.width; x++) {
        const tile = level.grid[y][x];
        if (!isConduitTile(tile)) continue;
        const cx = originX + (x + 0.5) * tileSize;
        const cy = originY + (y + 0.5) * tileSize;

        // Craggy junction ledge ring
        ctx.fillStyle = '#241d1c';
        ctx.beginPath();
        const jSteps = 10;
        for (let i = 0; i < jSteps; i++) {
          const a = (i / jSteps) * Math.PI * 2;
          const jr = outerShoulderW * (0.54 + (hash2(x * 11 + i, y * 17, 1) - 0.5) * 0.16);
          const px = cx + Math.cos(a) * jr;
          const py = cy + Math.sin(a) * jr;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();

        const conn = getConnections(level, x, y);
        for (const d of [1, 2]) {
          if (!conn[d]) continue;
          const nx = cx + DX[d] * tileSize;
          const ny = cy + DY[d] * tileSize;
          const seed = x * 31 + y * 57 + d * 19;

          // Dark outer shoulder
          ctx.fillStyle = '#251e1d';
          drawRockBank(ctx, cx, cy, nx, ny, outerShoulderW * 0.58, seed, -1);
          ctx.fill();
          drawRockBank(ctx, cx, cy, nx, ny, outerShoulderW * 0.58, seed, 1);
          ctx.fill();

          // Slight bevel highlight on raised basalt rims
          ctx.strokeStyle = 'rgba(130, 108, 98, 0.24)';
          ctx.lineWidth = 1.2;
          drawRockBank(ctx, cx, cy, nx, ny, outerShoulderW * 0.56, seed, -1);
          ctx.stroke();
          drawRockBank(ctx, cx, cy, nx, ny, outerShoulderW * 0.56, seed, 1);
          ctx.stroke();
        }
      }
    }

    // PASS 2: Steep shadowed inner basalt tube walls (deep ambient occlusion)
    for (let y = 0; y < level.height; y++) {
      for (let x = 0; x < level.width; x++) {
        const tile = level.grid[y][x];
        if (!isConduitTile(tile)) continue;
        const cx = originX + (x + 0.5) * tileSize;
        const cy = originY + (y + 0.5) * tileSize;

        ctx.fillStyle = '#120b09';
        ctx.beginPath();
        ctx.arc(cx, cy, innerWallW * 0.58, 0, Math.PI * 2);
        ctx.fill();

        const conn = getConnections(level, x, y);
        for (const d of [1, 2]) {
          if (!conn[d]) continue;
          const nx = cx + DX[d] * tileSize;
          const ny = cy + DY[d] * tileSize;
          const segAmp = activeSegMap.get(`${x},${y},${d}`) || 0;

          // Deep carved tube shadow channel
          ctx.strokeStyle = '#0b0605';
          ctx.lineWidth = innerWallW;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(nx, ny);
          ctx.stroke();

          // Warm subterranean bounce-light hitting inner basalt canyon walls when lava flows!
          if (segAmp > 0.04) {
            ctx.strokeStyle = `rgba(255, 94, 28, ${Math.min(0.42, 0.14 + segAmp * 0.24).toFixed(3)})`;
            ctx.lineWidth = innerWallW * 0.96;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(nx, ny);
            ctx.stroke();
          }
        }
      }
    }

    // PASS 3: Narrow sunken magma tube floor & glowing fissure cracks
    for (let y = 0; y < level.height; y++) {
      for (let x = 0; x < level.width; x++) {
        const tile = level.grid[y][x];
        if (!isConduitTile(tile)) continue;
        const cx = originX + (x + 0.5) * tileSize;
        const cy = originY + (y + 0.5) * tileSize;

        // Narrow dark obsidian floor bowl at junction
        ctx.fillStyle = '#1a0a06';
        ctx.beginPath();
        ctx.arc(cx, cy, tubeW * 0.72, 0, Math.PI * 2);
        ctx.fill();

        const conn = getConnections(level, x, y);
        for (const d of [1, 2]) {
          if (!conn[d]) continue;
          const nx = cx + DX[d] * tileSize;
          const ny = cy + DY[d] * tileSize;

          // Narrow molten tube bed
          ctx.strokeStyle = '#1e0b06';
          ctx.lineWidth = tubeW;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(nx, ny);
          ctx.stroke();

          // Subtle pulsing dormant lava veins & wave-path centerline inside unlit narrow tubes
          const pulse = 0.5 + 0.5 * Math.sin(t * 1.8 + x * 1.3 + y * 1.7 + d);
          ctx.strokeStyle = `rgba(218, 92, 42, ${(0.34 + pulse * 0.16).toFixed(3)})`;
          ctx.lineWidth = Math.max(1.6, tubeW * 0.2);
          ctx.setLineDash([4, 6]);
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(nx, ny);
          ctx.stroke();
          ctx.setLineDash([]);

          // Crisp narrow-channel wave-path guide dot at midpoint (makes every route readable at a glance)
          const mx = (cx + nx) * 0.5;
          const my = (cy + ny) * 0.5;
          const segAmpMid = activeSegMap.get(`${x},${y},${d}`) || 0;
          if (segAmpMid < 0.04) {
            ctx.fillStyle = 'rgba(212, 163, 89, 0.32)';
            ctx.beginPath();
            ctx.arc(mx, my, Math.max(1.4, tileSize * 0.022), 0, Math.PI * 2);
            ctx.fill();
          }

          // Thin bright inner cliff-edge rim catching magma light
          const ux = (nx - cx) / tileSize;
          const uy = (ny - cy) / tileSize;
          const perpX = -uy;
          const perpY = ux;
          const wallEdge = tubeW * 0.56;
          const segAmp = activeSegMap.get(`${x},${y},${d}`) || 0;
          ctx.strokeStyle = segAmp > 0.05
            ? `rgba(255, 165, 80, ${Math.min(0.6, 0.22 + segAmp * 0.3).toFixed(3)})`
            : 'rgba(120, 68, 48, 0.26)';
          ctx.lineWidth = 1.1;
          for (const side of [-1, 1]) {
            ctx.beginPath();
            ctx.moveTo(cx + perpX * side * wallEdge, cy + perpY * side * wallEdge);
            ctx.lineTo(nx + perpX * side * wallEdge, ny + perpY * side * wallEdge);
            ctx.stroke();
          }
        }
      }
    }

    // PASS 4: Draw subtle stone tube arch struts along narrow straight runs
    ctx.strokeStyle = 'rgba(30, 23, 22, 0.85)';
    for (let y = 0; y < level.height; y++) {
      for (let x = 0; x < level.width; x++) {
        const tile = level.grid[y][x];
        if (!tile || tile.type !== 'channel') continue;
        const cx = originX + (x + 0.5) * tileSize;
        const cy = originY + (y + 0.5) * tileSize;
        const conn = getConnections(level, x, y);
        const horiz = conn[1] && conn[3] && !conn[0] && !conn[2];
        const vert = conn[0] && conn[2] && !conn[1] && !conn[3];
        if (!horiz && !vert) continue;

        // Occasional weathered rock overhang rib across top of narrow tube
        if ((x + y) % 2 === 0) {
          ctx.save();
          ctx.translate(cx, cy);
          if (vert) ctx.rotate(Math.PI / 2);
          ctx.fillStyle = '#2b2220';
          ctx.strokeStyle = 'rgba(14, 9, 8, 0.9)';
          ctx.lineWidth = 1;
          const rw = Math.max(4, tileSize * 0.085);
          const rh = innerWallW * 0.56;
          // Draw partial rocky ceiling ledges encroaching from both sides
          ctx.beginPath();
          ctx.roundRect(-rw * 0.5, -rh, rw, rh * 0.34, 2);
          ctx.roundRect(-rw * 0.5, rh * 0.66, rw, rh * 0.34, 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // PASS 5: Heavy stone aqueduct bridges for insulated orthogonal crossings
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
    const half = tileSize * 0.27;
    ctx.save();
    ctx.translate(cx, cy);

    // Sunken vertical underpass culvert shadow
    ctx.fillStyle = '#080404';
    ctx.fillRect(-half * 0.72, -tileSize * 0.46, half * 1.44, tileSize * 0.92);

    // Cast drop shadow beneath stone overpass slab
    ctx.fillStyle = 'rgba(0, 0, 0, 0.62)';
    ctx.beginPath();
    ctx.roundRect(-tileSize * 0.45, -half * 0.66 + 4, tileSize * 0.90, half * 1.42, 4);
    ctx.fill();

    // Heavy carved dark basalt aqueduct deck
    const grad = ctx.createLinearGradient(0, -half * 0.78, 0, half * 0.78);
    grad.addColorStop(0, '#3a2e2a');
    grad.addColorStop(0.5, '#261d1b');
    grad.addColorStop(1, '#191312');
    ctx.fillStyle = grad;
    ctx.strokeStyle = COLORS.brass;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-tileSize * 0.46, -half * 0.76, tileSize * 0.92, half * 1.52, 4);
    ctx.fill();
    ctx.stroke();

    // Narrow recessed horizontal molten groove across deck
    ctx.fillStyle = '#120806';
    ctx.fillRect(-tileSize * 0.44, -half * 0.42, tileSize * 0.88, half * 0.84);

    // Iron/brass corner rivets & culvert arches
    ctx.fillStyle = COLORS.brassBright;
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(sx * tileSize * 0.36, sy * half * 0.61, 1.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  /**
   * Draws glowing molten lava streams & moving energy ripple lines flowing through
   * the narrow underground tubes, driven by direction, strength, frequency, and speed.
   */
  function drawWaveStreams(ctx, solution, originX, originY, tileSize, time, rippleParams) {
    if (!solution || !solution.segments) return;
    const freq = (rippleParams && rippleParams.frequency) || 1.0;
    const speed = (rippleParams && rippleParams.speed) || 1.0;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const seg of solution.segments) {
      if (!seg.active) continue;
      const x1 = originX + (seg.x1 + 0.5) * tileSize;
      const y1 = originY + (seg.y1 + 0.5) * tileSize;
      const x2 = originX + (seg.x2 + 0.5) * tileSize;
      const y2 = originY + (seg.y2 + 0.5) * tileSize;

      if (seg.fwd.amp >= 0.015) {
        drawSingleStream(ctx, x1, y1, x2, y2, seg.fwd.amp, seg.fwd.phase, tileSize, time, seg.overloaded, freq, speed);
      }
      if (seg.bwd.amp >= 0.015) {
        drawSingleStream(ctx, x2, y2, x1, y1, seg.bwd.amp, seg.bwd.phase, tileSize, time, seg.overloaded, freq, speed);
      }
    }

    ctx.restore();
  }

  function drawSingleStream(ctx, x1, y1, x2, y2, amp, phase, tileSize, time, overloaded, frequency, speed) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 1) return;
    const ux = dx / len;
    const uy = dy / len;
    const nx = -uy;
    const ny = ux;

    const freq = frequency != null ? frequency : 1.0;
    const spd = speed != null ? speed : 1.0;
    const clampedAmp = Math.min(1.65, amp);
    const waveColor = overloaded ? '#fff6d8' : phaseToColor(phase);
    const baseW = Math.max(1.8, tileSize * (0.036 + 0.052 * clampedAmp));
    // Lateral oscillation scales with strength while fitting inside the narrow tube
    const sway = tileSize * 0.072 * Math.min(1.25, clampedAmp);
    const animPhase = time * WAVE_OMEGA * spd;
    // Spatial wavenumber scales with frequency so higher frequency = tighter glowing ripples
    const spatialK = HALF_PI * freq;

    // 1. Deep incandescent molten under-stream filling narrow tube bed
    ctx.strokeStyle = '#d93e0e';
    ctx.globalAlpha = Math.min(0.5, 0.16 + 0.24 * clampedAmp);
    ctx.lineWidth = Math.max(4, tileSize * 0.18);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // 2. Wide luminous plasma glow halo hugging the glowing line path
    ctx.save();
    ctx.strokeStyle = waveColor;
    ctx.globalAlpha = Math.min(0.45, 0.14 + 0.24 * clampedAmp);
    ctx.lineWidth = baseW * 2.9;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.restore();

    // 3. Secondary counter-harmonic trailing glowing ripple line (layered shimmer)
    const samples = Math.max(20, Math.round(18 * freq));
    ctx.strokeStyle = waveColor;
    ctx.globalAlpha = Math.min(0.55, 0.20 + 0.26 * clampedAmp);
    ctx.lineWidth = Math.max(1.1, baseW * 0.56);
    ctx.beginPath();
    for (let i = 0; i <= samples; i++) {
      const f = i / samples;
      const localPhase = phase + f * spatialK;
      const offset = Math.sin(animPhase - localPhase - 0.65) * sway * 0.78;
      const px = x1 + dx * f + nx * offset;
      const py = y1 + dy * f + ny * offset;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // 4. Primary animated glowing energy ripple line
    ctx.save();
    ctx.shadowColor = waveColor;
    ctx.shadowBlur = 8 + clampedAmp * 10;
    ctx.globalAlpha = Math.min(0.99, 0.52 + 0.47 * clampedAmp);
    ctx.strokeStyle = waveColor;
    ctx.lineWidth = baseW * 0.88;
    ctx.beginPath();
    for (let i = 0; i <= samples; i++) {
      const f = i / samples;
      const localPhase = phase + f * spatialK;
      const offset = Math.sin(animPhase - localPhase) * sway;
      const px = x1 + dx * f + nx * offset;
      const py = y1 + dy * f + ny * offset;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();

    // 5. Blazing white-hot molten filament spine along the glowing ripple line
    if (amp >= 0.28) {
      ctx.globalAlpha = Math.min(0.95, (amp - 0.15) * 0.82);
      ctx.strokeStyle = '#fff9df';
      ctx.lineWidth = Math.max(1.1, baseW * 0.32);
      ctx.beginPath();
      for (let i = 0; i <= samples; i++) {
        const f = i / samples;
        const localPhase = phase + f * spatialK;
        const offset = Math.sin(animPhase - localPhase) * sway;
        const px = x1 + dx * f + nx * offset;
        const py = y1 + dy * f + ny * offset;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    // 6. Moving curved Energy Ripple Wavefront Lines (density = frequency, velocity = speed, span = strength)
    const rippleCount = Math.max(1, Math.round(2 * freq));
    const arcSpan = Math.max(5, tileSize * (0.095 + 0.055 * Math.min(1.4, clampedAmp)));
    const arcCurve = Math.max(3, tileSize * 0.055);
    ctx.save();
    ctx.shadowColor = waveColor;
    ctx.shadowBlur = 7 + clampedAmp * 6;
    for (let r = 0; r < rippleCount; r++) {
      const progress = ((time * 0.72 * spd - phase / (Math.PI * 2) + r / rippleCount) % 1 + 1) % 1;
      const envelope = Math.sin(progress * Math.PI);
      const rx = x1 + dx * progress;
      const ry = y1 + dy * progress;

      // Glowing curved transverse ripple arc line bowing forward in travel direction
      ctx.strokeStyle = r % 2 === 0 ? '#fff6d6' : waveColor;
      ctx.globalAlpha = Math.min(0.96, (0.36 + clampedAmp * 0.5) * envelope);
      ctx.lineWidth = Math.max(1.2, 1.3 + clampedAmp * 0.9);
      ctx.beginPath();
      ctx.moveTo(rx - ux * arcCurve + nx * arcSpan, ry - uy * arcCurve + ny * arcSpan);
      ctx.quadraticCurveTo(rx + ux * arcCurve * 1.15, ry + uy * arcCurve * 1.15, rx - ux * arcCurve - nx * arcSpan, ry - uy * arcCurve - ny * arcSpan);
      ctx.stroke();
    }
    ctx.restore();

    // 7. Crisp directional glowing arrowhead chevron confirming travel direction
    const cProg = ((time * 0.62 * spd) % 1 + 1) % 1;
    const chx = x1 + dx * cProg;
    const chy = y1 + dy * cProg;
    const cSize = Math.max(4, tileSize * 0.072);
    ctx.globalAlpha = Math.min(0.88, 0.34 + clampedAmp * 0.42) * Math.sin(cProg * Math.PI);
    ctx.strokeStyle = '#fff9df';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(chx - ux * cSize + nx * cSize * 0.72, chy - uy * cSize + ny * cSize * 0.72);
    ctx.lineTo(chx + ux * cSize * 0.48, chy + uy * cSize * 0.48);
    ctx.lineTo(chx - ux * cSize - nx * cSize * 0.72, chy - uy * cSize - ny * cSize * 0.72);
    ctx.stroke();

    ctx.globalAlpha = 1;
  }

  /**
   * Draws a cracked basalt rock seal plugging a narrow lava tube until threshold amplitude shatters it.
   */
  function drawGate(ctx, tile, cx, cy, tileSize, isOpen, energy, time) {
    const half = tileSize * 0.35;
    const pulse = 0.5 + 0.5 * Math.sin(time * 5);

    ctx.save();
    ctx.translate(cx, cy);

    if (isOpen) {
      ctx.strokeStyle = 'rgba(255, 224, 128, 0.85)';
      ctx.lineWidth = 1.8;
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          ctx.fillStyle = '#2d221f';
          ctx.beginPath();
          ctx.moveTo(sx * half * 0.52, sy * half * 0.94);
          ctx.lineTo(sx * half * 0.96, sy * half * 0.94);
          ctx.lineTo(sx * half * 0.96, sy * half * 0.48);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.fillStyle = 'rgba(255, 232, 130, 0.94)';
      ctx.font = `700 ${Math.max(8, Math.round(tileSize * 0.125))}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText('OPEN', 0, -half * 0.72);
    } else {
      const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, half);
      grad.addColorStop(0, '#3e2d27');
      grad.addColorStop(1, '#18110f');
      ctx.fillStyle = grad;
      ctx.strokeStyle = energy > 0.2 ? `rgba(255, 165, 65, ${0.55 + pulse * 0.4})` : '#614b41';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      // Jagged plugged basalt boulder silhouette
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const rr = half * (0.78 + (hash2(i * 17, 5, 9) - 0.5) * 0.18);
        const px = Math.cos(a) * rr;
        const py = Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Molten stress fractures
      ctx.strokeStyle = energy > 0.15 ? '#ffa43d' : '#633422';
      ctx.lineWidth = energy > 0.15 ? 2.1 : 1.4;
      ctx.beginPath();
      ctx.moveTo(-half * 0.48, -half * 0.36);
      ctx.lineTo(-half * 0.06, -half * 0.04);
      ctx.lineTo(half * 0.44, -half * 0.32);
      ctx.moveTo(-half * 0.06, -half * 0.04);
      ctx.lineTo(half * 0.18, half * 0.48);
      ctx.moveTo(-half * 0.52, half * 0.22);
      ctx.lineTo(-half * 0.06, -half * 0.04);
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
   * Draws an active bridge flow indicator showing isolated cross-channels.
   */
  function drawBridgeOverlay(ctx, tileStat, cx, cy, tileSize) {
    if (!tileStat || !tileStat.netH || !tileStat.netV) return;
    const half = tileSize * 0.27;
    ctx.save();
    ctx.translate(cx, cy);

    ctx.strokeStyle = 'rgba(212, 163, 89, 0.48)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-half * 1.12, -half * 0.48);
    ctx.lineTo(half * 1.12, -half * 0.48);
    ctx.moveTo(-half * 1.12, half * 0.48);
    ctx.lineTo(half * 1.12, half * 0.48);
    ctx.stroke();

    if (tileStat.netH.amp >= 0.02) {
      ctx.fillStyle = phaseToColor(tileStat.netH.phase);
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.arc(-half * 0.95, 0, 2.5, 0, Math.PI * 2);
      ctx.arc(half * 0.95, 0, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    if (tileStat.netV.amp >= 0.02) {
      ctx.fillStyle = phaseToColor(tileStat.netV.phase);
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.arc(0, -half * 0.95, 2.5, 0, Math.PI * 2);
      ctx.arc(0, half * 0.95, 2.5, 0, Math.PI * 2);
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
