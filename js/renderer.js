(function (root) {
  'use strict';

  const C = root.MI.Constants;
  const LC = root.MI.LavaChannels;
  const BV = root.MI.BasaltVents;
  const WS = root.MI.WaveSplitters;

  function hash2(a, b, c) {
    const s = Math.sin(a * 127.1 + b * 311.7 + (c || 0) * 74.7) * 43758.5453123;
    return s - Math.floor(s);
  }

  class Renderer {
    constructor(canvas, state, spotlight) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.state = state;
      this.spotlight = spotlight;

      this.width = 1280;
      this.height = 720;
      this.dpr = 1;

      this.originX = 0;
      this.originY = 0;
      this.tileSize = 72;

      this.particles = [];
      this.redirectFlashes = []; // { x1, y1, x2, y2, kind: 'gain'|'loss', life, maxLife }
      this.callouts = [];        // { x, y, text, color, life, maxLife }
      this.prevActiveSegs = new Map(); // segKey -> maxAmp
      this.prevSolvedMap = new Map();
      this.cachedPreviewKey = '';
      this.cachedPreviewDiff = null;
      this.cavernPatternCanvas = this._createBasaltCavernTile();
      this.platformGrainCanvas = this._createRockyPlatformTile();
    }

    /**
     * Offscreen procedural dark volcanic bedrock texture with faint magma fissures.
     */
    _createBasaltCavernTile() {
      const size = 256;
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const g = c.getContext('2d');

      g.fillStyle = '#0e0b0b';
      g.fillRect(0, 0, size, size);

      // Layered polygonal dark basalt rock facets across the subterranean floor
      const cells = 6;
      const step = size / cells;
      for (let cy = 0; cy < cells; cy++) {
        for (let cx = 0; cx < cells; cx++) {
          const px = (cx + 0.5 + (hash2(cx, cy, 1) - 0.5) * 0.25) * step;
          const py = (cy + 0.5 + (hash2(cx, cy, 2) - 0.5) * 0.25) * step;
          const r = step * (0.56 + hash2(cx, cy, 3) * 0.14);
          const shade = 16 + Math.floor(hash2(cx, cy, 4) * 16);

          g.fillStyle = `rgb(${shade + 4}, ${shade}, ${shade - 1})`;
          g.strokeStyle = 'rgba(0, 0, 0, 0.65)';
          g.lineWidth = 2;
          g.beginPath();
          for (let i = 0; i < 6; i++) {
            const a = (i * Math.PI) / 3 + 0.22;
            const vx = px + Math.cos(a) * r;
            const vy = py + Math.sin(a) * r;
            if (i === 0) g.moveTo(vx, vy);
            else g.lineTo(vx, vy);
          }
          g.closePath();
          g.fill();
          g.stroke();
        }
      }

      // Coarse volcanic grain & dust speckles
      for (let i = 0; i < 580; i++) {
        const x = (i * 71 + 13) % size;
        const y = (i * 113 + Math.floor(i / 4) * 29) % size;
        const w = 1 + (i % 3);
        g.fillStyle = i % 3 === 0 ? 'rgba(180, 145, 125, 0.035)' : 'rgba(0, 0, 0, 0.24)';
        g.fillRect(x, y, w, w);
      }

      // Deep subterranean glowing magma micro-fissures far beneath the basalt crust
      g.strokeStyle = 'rgba(215, 62, 14, 0.16)';
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(18, 42);
      g.lineTo(66, 78);
      g.lineTo(94, 62);
      g.lineTo(132, 108);
      g.moveTo(66, 78);
      g.lineTo(54, 134);
      g.moveTo(192, 148);
      g.lineTo(222, 186);
      g.lineTo(196, 224);
      g.stroke();

      return c;
    }

    /**
     * Offscreen dark rocky slab surface grain for elevated platforms.
     */
    _createRockyPlatformTile() {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const g = c.getContext('2d');
      g.fillStyle = '#241c1a';
      g.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 420; i++) {
        const x = (i * 53) % 128;
        const y = (i * 97 + Math.floor(i / 3) * 19) % 128;
        const s = 1 + (i % 3);
        g.fillStyle = i % 2 === 0 ? 'rgba(255, 220, 185, 0.035)' : 'rgba(0, 0, 0, 0.16)';
        g.fillRect(x, y, s, s);
      }
      g.strokeStyle = 'rgba(10, 6, 6, 0.45)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(14, 22);
      g.lineTo(48, 52);
      g.lineTo(74, 42);
      g.moveTo(48, 52);
      g.lineTo(62, 96);
      g.stroke();
      return c;
    }

    resize() {
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
      this.canvas.style.width = `${this.width}px`;
      this.canvas.style.height = `${this.height}px`;
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.computeLayout();
    }

    computeLayout() {
      const lvl = this.state.level;
      if (!lvl) return;
      const isNarrow = this.width < 700;
      // Reserve full room for top/bottom HUD + outer board boundary rim + coordinate ticks
      const topPad = isNarrow ? 128 : 112;
      const bottomPad = isNarrow ? 128 : 118;
      const sidePad = isNarrow ? 34 : 62;

      const availW = Math.max(220, this.width - sidePad * 2);
      const availH = Math.max(200, this.height - topPad - bottomPad);

      const maxTileByW = availW / (lvl.width + 0.35);
      const maxTileByH = availH / (lvl.height + 0.35);
      this.tileSize = Math.floor(Math.max(36, Math.min(maxTileByW, maxTileByH, 96)));
      const boardW = this.tileSize * lvl.width;
      const boardH = this.tileSize * lvl.height;

      this.originX = Math.floor((this.width - boardW) / 2);
      this.originY = Math.floor(topPad + (availH - boardH) / 2);
    }

    screenToTile(sx, sy) {
      const lvl = this.state.level;
      if (!lvl) return null;
      const tx = Math.floor((sx - this.originX) / this.tileSize);
      const ty = Math.floor((sy - this.originY) / this.tileSize);
      if (tx < 0 || ty < 0 || tx >= lvl.width || ty >= lvl.height) return null;
      return { x: tx, y: ty };
    }

    tileToScreenCenter(tx, ty) {
      return {
        x: this.originX + (tx + 0.5) * this.tileSize,
        y: this.originY + (ty + 0.5) * this.tileSize,
      };
    }

    spawnBurst(x, y, color, count = 10) {
      for (let i = 0; i < count; i++) {
        const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
        const speed = 38 + Math.random() * 92;
        this.particles.push({
          x,
          y,
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed,
          life: 0,
          maxLife: 0.36 + Math.random() * 0.32,
          r: 1.6 + Math.random() * 2.4,
          color,
        });
      }
    }

    spawnCallout(x, y, text, color = '#ffe596') {
      this.callouts.push({
        x,
        y,
        text,
        color,
        life: 0,
        maxLife: 1.05,
      });
    }

    onSolutionChanged(solution, silent) {
      if (!solution || !solution.segments) return;
      const nextMap = new Map();
      for (const seg of solution.segments) {
        const key = `${seg.x1},${seg.y1},${seg.x2},${seg.y2}`;
        if (seg.active) nextMap.set(key, seg.maxAmp);

        if (!silent) {
          const prevAmp = this.prevActiveSegs.get(key) || 0;
          const curAmp = seg.active ? seg.maxAmp : 0;
          if (curAmp >= 0.05 && prevAmp < 0.05) {
            // Newly energized path after redirect!
            this.redirectFlashes.push({
              x1: seg.x1, y1: seg.y1, x2: seg.x2, y2: seg.y2,
              kind: 'gain', life: 0, maxLife: 0.58,
            });
          } else if (prevAmp >= 0.05 && curAmp < 0.05) {
            // Path redirected away!
            this.redirectFlashes.push({
              x1: seg.x1, y1: seg.y1, x2: seg.x2, y2: seg.y2,
              kind: 'loss', life: 0, maxLife: 0.52,
            });
          }
        }
      }
      this.prevActiveSegs = nextMap;
      // Invalidate hover preview cache whenever board state updates
      this.cachedPreviewKey = '';
      this.cachedPreviewDiff = null;
    }

    updateParticles(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          this.particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= Math.exp(-dt * 4.5);
        p.vy *= Math.exp(-dt * 4.5);
      }

      for (let i = this.redirectFlashes.length - 1; i >= 0; i--) {
        const f = this.redirectFlashes[i];
        f.life += dt;
        if (f.life >= f.maxLife) this.redirectFlashes.splice(i, 1);
      }

      for (let i = this.callouts.length - 1; i >= 0; i--) {
        const c = this.callouts[i];
        c.life += dt;
        c.y -= dt * 24;
        if (c.life >= c.maxLife) this.callouts.splice(i, 1);
      }
    }

    render(time, controls) {
      const ctx = this.ctx;
      const lvl = this.state.level;
      const sol = this.state.solution;

      this.computeLayout();
      ctx.clearRect(0, 0, this.width, this.height);

      // 1. Subterranean top-down dark basalt cavern floor
      this._drawCavernBackdrop(ctx, time);

      if (!lvl) return;

      const boardW = lvl.width * this.tileSize;
      const boardH = lvl.height * this.tileSize;

      // 2. Irregular craggy basalt cliff border framing the underground chamber
      this._drawCavernChamberRim(ctx, lvl, boardW, boardH);

      // 3. Elevated terraced rocky basalt platforms on non-tube tiles
      this._drawRockyPlatforms(ctx, lvl, sol);

      // 4. Narrow deep-cut underground lava tubes (walls + shadowed bed + arch ribs)
      LC.drawTrenchBase(ctx, lvl, this.originX, this.originY, this.tileSize, time, sol);

      // 5. Glowing molten lava wave streams & moving energy ripple lines flowing inside narrow tubes
      const rippleParams = {
        frequency: this.state.rippleFrequency || 1.0,
        speed: this.state.rippleSpeed || 1.0,
      };
      LC.drawWaveStreams(ctx, sol, this.originX, this.originY, this.tileSize, time, rippleParams);

      // 5.2. Animate gain/loss redirect flashes when a splitter changes wave direction
      this._drawRedirectFlashes(ctx);

      // 5.4. Ghost preview rays showing where hovered rotation or slot shift will redirect waves
      const hovered = controls ? controls.hoveredTile : null;
      if (hovered && this.state.mode === root.MI.States.MODES.PLAYING) {
        this._drawRedirectPreview(ctx, lvl, sol, hovered, time);
      }

      // 5.5. Draw numbered rail tracks & slot sockets for shiftable interactive splitters
      if (lvl.splitterGroups && lvl.splitterGroups.length > 0) {
        this._drawSplitterRails(ctx, lvl.splitterGroups, hovered, hint, time);
      }

      // 6. Bridge flow overlays & cracked basalt tube-plug seals
      for (let y = 0; y < lvl.height; y++) {
        for (let x = 0; x < lvl.width; x++) {
          const tile = lvl.grid[y][x];
          if (!tile) continue;
          const cx = this.originX + (x + 0.5) * this.tileSize;
          const cy = this.originY + (y + 0.5) * this.tileSize;
          if (tile.type === 'bridge') {
            const st = sol && sol.tileStats.get(C.keyXY(x, y));
            LC.drawBridgeOverlay(ctx, st, cx, cy, this.tileSize, time);
          } else if (tile.type === 'gate') {
            const st = LC.findGateStat(sol, x, y);
            const open = sol ? sol.gateOpenMap.get(C.keyXY(x, y)) : false;
            LC.drawGate(ctx, tile, cx, cy, this.tileSize, open, st ? st.energy : 0, time);
          }
        }
      }

      // 7. Dark basalt pillar walls, volcanic source craters, fumarole vents & optical elements
      const hint = this.state.hintTile;

      for (let y = 0; y < lvl.height; y++) {
        for (let x = 0; x < lvl.width; x++) {
          const tile = lvl.grid[y][x];
          if (!tile || tile.type === 'empty' || tile.type === 'channel' || tile.type === 'bridge' || tile.type === 'gate') continue;
          const cx = this.originX + (x + 0.5) * this.tileSize;
          const cy = this.originY + (y + 0.5) * this.tileSize;
          const isHovered = Boolean(hovered && hovered.x === x && hovered.y === y);
          const isHinted = Boolean(hint && hint.x === x && hint.y === y);

          if (tile.type === 'wall') {
            BV.drawWall(ctx, cx, cy, this.tileSize, x, y);
          } else if (tile.type === 'source') {
            BV.drawSource(ctx, tile, cx, cy, this.tileSize, time * rippleParams.speed, rippleParams.frequency);
          } else if (tile.type === 'vent') {
            const vInfo = sol && sol.vents.find((v) => v.x === x && v.y === y);
            if (vInfo) {
              const wasSat = this.prevSolvedMap.get(vInfo.id) || false;
              if (vInfo.satisfied && !wasSat && this.state.mode === root.MI.States.MODES.PLAYING) {
                this.spawnBurst(cx, cy, vInfo.mode === 'cancel' ? '#5ee7ec' : '#ffe675', 16);
              }
              this.prevSolvedMap.set(vInfo.id, vInfo.satisfied);
              BV.drawVent(ctx, vInfo, cx, cy, this.tileSize, time * rippleParams.speed, isHovered);
            }
          } else if (WS.isOpticalElement(tile)) {
            const st = sol && sol.tileStats.get(C.keyXY(x, y));
            const sLookup = this.state.findSlotAt(x, y);
            const slotMeta = sLookup
              ? { index: sLookup.slotIndex, total: sLookup.group.slots.length, id: sLookup.group.id }
              : null;
            const isSelected = Boolean(sLookup && this.state.selectedSplitterId === sLookup.group.id && sLookup.slotIndex === sLookup.group.slotIndex);
            WS.drawElement(ctx, tile, cx, cy, this.tileSize, time, {
              hovered: isHovered,
              hinted: isHinted,
              selected: isSelected,
              slotInfo: slotMeta,
              incoming: st ? st.incoming : null,
              energy: st ? st.energy : 0,
              animAngle: controls ? controls.getAnimAngle(x, y) : 0,
            });
          }
        }
      }

      // 8. Hover selection brass brackets
      if (hovered && this.state.mode === root.MI.States.MODES.PLAYING) {
        this._drawHoverBrackets(ctx, hovered.x, hovered.y, lvl.grid[hovered.y][hovered.x], time);
      }

      // 9. Spark bursts & floating redirect callouts
      this._drawParticles(ctx);
      this._drawCallouts(ctx);

      // 10. Top-down surveyor spotlight + warm subterranean glow + drifting ash motes
      this.spotlight.render(
        ctx,
        this.width,
        this.height,
        lvl,
        sol,
        this.originX,
        this.originY,
        this.tileSize,
        time
      );

      // 11. Subtle locking resonance pulse across the cavern
      if (sol && sol.allVentsSatisfied && this.state.mode === root.MI.States.MODES.PLAYING) {
        const frac = this.state.lockTimer / this.state.lockDuration;
        const bx = this.originX + boardW / 2;
        const by = this.originY + boardH / 2;
        const maxR = Math.hypot(boardW, boardH) * 0.52;
        ctx.save();
        ctx.strokeStyle = `rgba(255, 232, 140, ${(0.25 + 0.55 * frac).toFixed(3)})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(bx, by, maxR * (0.2 + frac * 0.8), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    _drawCavernBackdrop(ctx, time) {
      // Tile procedural dark basalt bedrock over the whole viewport
      const pat = ctx.createPattern(this.cavernPatternCanvas, 'repeat');
      ctx.fillStyle = pat || '#0d0a0a';
      ctx.fillRect(0, 0, this.width, this.height);

      // Deep subterranean thermal glow radiating softly from beneath the cavern floor
      const cx = this.width / 2;
      const cy = this.height / 2;
      const maxR = Math.hypot(this.width, this.height) * 0.62;
      const pulse = 0.92 + 0.08 * Math.sin(time * 0.9);
      const warm = ctx.createRadialGradient(cx, cy, 40, cx, cy, maxR);
      warm.addColorStop(0, `rgba(120, 38, 12, ${(0.28 * pulse).toFixed(3)})`);
      warm.addColorStop(0.5, 'rgba(32, 14, 10, 0.25)');
      warm.addColorStop(1, 'rgba(4, 2, 3, 0.82)');
      ctx.fillStyle = warm;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    /**
     * Frames the chamber inside a thick, craggy subterranean dark basalt cliff rim.
     */
    _drawCavernChamberRim(ctx, lvl, boardW, boardH) {
      const pad = Math.max(18, this.tileSize * 0.26);
      const x0 = this.originX - pad;
      const y0 = this.originY - pad;
      const x1 = this.originX + boardW + pad;
      const y1 = this.originY + boardH + pad;

      ctx.save();

      // Build organic craggy outer cliff polygon enclosing the whole chamber
      const buildCliffPath = (expand, seedOff) => {
        ctx.beginPath();
        const segsX = Math.max(8, lvl.width * 2);
        const segsY = Math.max(6, lvl.height * 2);
        let first = true;
        const addPt = (px, py) => {
          if (first) { ctx.moveTo(px, py); first = false; }
          else ctx.lineTo(px, py);
        };
        // Top edge
        for (let i = 0; i <= segsX; i++) {
          const t = i / segsX;
          const jag = (hash2(i, 1, seedOff) - 0.5) * 14;
          addPt(x0 - expand + (x1 - x0 + expand * 2) * t, y0 - expand + jag);
        }
        // Right edge
        for (let i = 1; i <= segsY; i++) {
          const t = i / segsY;
          const jag = (hash2(i, 2, seedOff) - 0.5) * 14;
          addPt(x1 + expand + jag, y0 - expand + (y1 - y0 + expand * 2) * t);
        }
        // Bottom edge
        for (let i = segsX - 1; i >= 0; i--) {
          const t = i / segsX;
          const jag = (hash2(i, 3, seedOff) - 0.5) * 14;
          addPt(x0 - expand + (x1 - x0 + expand * 2) * t, y1 + expand + jag);
        }
        // Left edge
        for (let i = segsY - 1; i > 0; i--) {
          const t = i / segsY;
          const jag = (hash2(i, 4, seedOff) - 0.5) * 14;
          addPt(x0 - expand + jag, y0 - expand + (y1 - y0 + expand * 2) * t);
        }
        ctx.closePath();
      };

      // Outer deep shadow beneath cavern ledge
      ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
      buildCliffPath(14, 1);
      ctx.fill();

      // Thick dark basalt upper cliff rim
      const rockPat = ctx.createPattern(this.platformGrainCanvas, 'repeat');
      ctx.fillStyle = rockPat || '#1a1312';
      ctx.strokeStyle = 'rgba(130, 102, 86, 0.28)';
      ctx.lineWidth = 2;
      buildCliffPath(4, 2);
      ctx.fill();
      ctx.stroke();

      // Inner recessed subterranean floor plane
      ctx.fillStyle = '#140f0e';
      ctx.beginPath();
      ctx.roundRect(this.originX - 6, this.originY - 6, boardW + 12, boardH + 12, 10);
      ctx.fill();

      // Clear single-screen outer containment boundary frame
      ctx.strokeStyle = 'rgba(242, 207, 136, 0.62)';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Crisp inner hairline boundary aligned flush to the playable grid
      ctx.strokeStyle = 'rgba(212, 163, 89, 0.28)';
      ctx.lineWidth = 1;
      ctx.strokeRect(this.originX, this.originY, boardW, boardH);

      // Four glowing brass corner anchor brackets marking board boundaries
      const bLen = Math.max(12, this.tileSize * 0.22);
      const ox = this.originX - 6;
      const oy = this.originY - 6;
      const bx2 = this.originX + boardW + 6;
      const by2 = this.originY + boardH + 6;
      ctx.strokeStyle = '#ffe296';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(ox, oy + bLen); ctx.lineTo(ox, oy); ctx.lineTo(ox + bLen, oy);
      ctx.moveTo(bx2 - bLen, oy); ctx.lineTo(bx2, oy); ctx.lineTo(bx2, oy + bLen);
      ctx.moveTo(ox, by2 - bLen); ctx.lineTo(ox, by2); ctx.lineTo(ox + bLen, by2);
      ctx.moveTo(bx2 - bLen, by2); ctx.lineTo(bx2, by2); ctx.lineTo(bx2, by2 - bLen);
      ctx.stroke();

      // Subtle coordinate labels along top & left board boundary (A,B,C... / 1,2,3...)
      ctx.fillStyle = 'rgba(222, 186, 126, 0.56)';
      ctx.font = `600 ${Math.max(9, Math.round(this.tileSize * 0.135))}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let x = 0; x < lvl.width; x++) {
        const lx = this.originX + (x + 0.5) * this.tileSize;
        ctx.fillText(String.fromCharCode(65 + x), lx, this.originY - 15);
      }
      for (let y = 0; y < lvl.height; y++) {
        const ly = this.originY + (y + 0.5) * this.tileSize;
        ctx.fillText(String(y + 1), this.originX - 16, ly);
      }

      ctx.restore();
    }

    /**
     * Renders elevated terraced dark rocky platforms on every non-tube cell,
     * with warm orange rim-lighting on edges facing active glowing lava tubes!
     */
    _drawRockyPlatforms(ctx, lvl, sol) {
      const rockPat = ctx.createPattern(this.platformGrainCanvas, 'repeat');
      const s = this.tileSize;

      // Helper to check if a neighboring cell has an active lava tube pouring glow
      const tileEnergy = (tx, ty) => {
        if (!sol || !sol.tileStats) return 0;
        const t = lvl.grid[ty] && lvl.grid[ty][tx];
        if (!t || !LC.isConduitTile(t)) return 0;
        const st = sol.tileStats.get(C.keyXY(tx, ty));
        return st ? Math.min(1, st.energy) : 0;
      };

      ctx.save();
      for (let y = 0; y < lvl.height; y++) {
        for (let x = 0; x < lvl.width; x++) {
          const tile = lvl.grid[y][x];
          if (!tile) continue;

          const px = this.originX + x * s;
          const py = this.originY + y * s;
          const cx = px + s * 0.5;
          const cy = py + s * 0.5;

          if (tile.type === 'empty') {
            // Elevated dark rocky basalt shelf platform
            const pad = Math.max(2, s * 0.04);
            const r = Math.max(4, s * 0.11);

            // Drop shadow into surrounding crevices / tubes
            ctx.fillStyle = 'rgba(0, 0, 0, 0.62)';
            ctx.beginPath();
            ctx.roundRect(px + pad + 1.5, py + pad + 2.5, s - pad * 2, s - pad * 2, r);
            ctx.fill();

            // Main craggy basalt slab top
            ctx.fillStyle = rockPat || '#231b19';
            ctx.strokeStyle = '#3b2f2b';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.roundRect(px + pad, py + pad, s - pad * 2, s - pad * 2, r);
            ctx.fill();
            ctx.stroke();

            // Layered stepped rocky sub-shelf facet inside slab
            const inset = s * (0.14 + hash2(x, y, 7) * 0.05);
            ctx.fillStyle = (x + y) % 2 === 0 ? 'rgba(56, 44, 40, 0.34)' : 'rgba(42, 33, 30, 0.32)';
            ctx.beginPath();
            const sides = 6;
            for (let i = 0; i < sides; i++) {
              const a = (i / sides) * Math.PI * 2 + hash2(x, y, 12) * 0.5;
              const rr = (s * 0.5 - inset) * (0.86 + hash2(x + i, y, 15) * 0.22);
              const vx = cx + Math.cos(a) * rr;
              const vy = cy + Math.sin(a) * rr;
              if (i === 0) ctx.moveTo(vx, vy);
              else ctx.lineTo(vx, vy);
            }
            ctx.closePath();
            ctx.fill();

            // Small top-down volcanic pebbles / basalt rubble
            const pebbles = 2 + (Math.floor(hash2(x, y, 19) * 3));
            for (let p = 0; p < pebbles; p++) {
              const ox = (hash2(x, y + p, 21) - 0.5) * s * 0.56;
              const oy = (hash2(x + p, y, 22) - 0.5) * s * 0.56;
              const pr = 1.8 + hash2(x + p, y + p, 23) * 2.4;
              ctx.fillStyle = '#3d302c';
              ctx.beginPath();
              ctx.arc(cx + ox, cy + oy, pr, 0, Math.PI * 2);
              ctx.fill();
            }

            // Warm molten bounce rim-lighting along edges facing glowing lava tubes!
            const glowEdges = [
              { d: 0, x1: px + pad + 4, y1: py + pad + 1, x2: px + s - pad - 4, y2: py + pad + 1 }, // N
              { d: 1, x1: px + s - pad - 1, y1: py + pad + 4, x2: px + s - pad - 1, y2: py + s - pad - 4 }, // E
              { d: 2, x1: px + pad + 4, y1: py + s - pad - 1, x2: px + s - pad - 4, y2: py + s - pad - 1 }, // S
              { d: 3, x1: px + pad + 1, y1: py + pad + 4, x2: px + pad + 1, y2: py + s - pad - 4 }, // W
            ];
            for (const ge of glowEdges) {
              const e = tileEnergy(x + C.DX[ge.d], y + C.DY[ge.d]);
              if (e > 0.08) {
                ctx.strokeStyle = `rgba(255, 132, 48, ${(0.22 + e * 0.42).toFixed(3)})`;
                ctx.lineWidth = 1.8;
                ctx.beginPath();
                ctx.moveTo(ge.x1, ge.y1);
                ctx.lineTo(ge.x2, ge.y2);
                ctx.stroke();
              }
            }
          } else {
            // Subtle dark stone bedding under tube cells so grid reads cleanly inside cavern
            ctx.fillStyle = '#181211';
            ctx.fillRect(px + 1, py + 1, s - 2, s - 2);
          }
        }
      }
      ctx.restore();
    }

    _drawSplitterRails(ctx, groups, hovered, hint, time) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 4.2);
      ctx.save();
      for (const grp of groups) {
        const isSel = this.state.selectedSplitterId === grp.id;
        // Draw dashed glowing track rail linking every available slot for this splitter
        if (grp.slots.length > 1) {
          const p0 = this.tileToScreenCenter(grp.slots[0].x, grp.slots[0].y);
          const p1 = this.tileToScreenCenter(grp.slots[grp.slots.length - 1].x, grp.slots[grp.slots.length - 1].y);
          ctx.strokeStyle = isSel ? 'rgba(94, 231, 236, 0.56)' : 'rgba(94, 231, 236, 0.28)';
          ctx.lineWidth = 2.4;
          ctx.setLineDash([6, 5]);
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Draw each available position slot pad with its slot number (1, 2, 3...)
        for (let i = 0; i < grp.slots.length; i++) {
          const s = grp.slots[i];
          const c = this.tileToScreenCenter(s.x, s.y);
          const isCur = i === grp.slotIndex;
          const isHov = Boolean(hovered && hovered.x === s.x && hovered.y === s.y);
          const isHnt = Boolean(hint && hint.x === s.x && hint.y === s.y);

          if (!isCur) {
            const sr = this.tileSize * 0.28;
            ctx.fillStyle = isHov ? 'rgba(30, 88, 98, 0.55)' : 'rgba(12, 30, 34, 0.52)';
            ctx.strokeStyle = isHnt
              ? `rgba(255, 228, 128, ${0.6 + pulse * 0.4})`
              : isHov
                ? '#7cf7ff'
                : 'rgba(94, 231, 236, 0.52)';
            ctx.lineWidth = isHov || isHnt ? 2 : 1.4;
            ctx.setLineDash([4, 3]);
            ctx.beginPath();
            ctx.arc(c.x, c.y, sr, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.setLineDash([]);

            // Slot number badge inside empty position socket
            ctx.fillStyle = isHov ? '#e6feff' : '#96e8ed';
            ctx.font = `700 ${Math.max(10, Math.round(this.tileSize * 0.16))}px "JetBrains Mono", monospace`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(i + 1), c.x, c.y + 0.5);

            // Micro "POS n" label underneath
            ctx.fillStyle = 'rgba(148, 236, 242, 0.85)';
            ctx.font = `600 ${Math.max(7, Math.round(this.tileSize * 0.092))}px "JetBrains Mono", monospace`;
            ctx.fillText(`SLOT ${i + 1}`, c.x, c.y + this.tileSize * 0.39);
          }
        }
      }
      ctx.restore();
    }

    _drawHoverBrackets(ctx, tx, ty, tile, time) {
      const x = this.originX + tx * this.tileSize;
      const y = this.originY + ty * this.tileSize;
      const s = this.tileSize;
      const interactive = WS.isInteractive(tile);
      const len = Math.max(8, s * 0.18);
      const pad = 4 + Math.sin(time * 6) * (interactive ? 1.5 : 0);

      ctx.save();
      ctx.strokeStyle = interactive ? '#ffe394' : 'rgba(212, 163, 89, 0.5)';
      ctx.lineWidth = interactive ? 2.4 : 1.5;

      ctx.beginPath();
      ctx.moveTo(x + pad, y + pad + len);
      ctx.lineTo(x + pad, y + pad);
      ctx.lineTo(x + pad + len, y + pad);
      ctx.moveTo(x + s - pad - len, y + pad);
      ctx.lineTo(x + s - pad, y + pad);
      ctx.lineTo(x + s - pad, y + pad + len);
      ctx.moveTo(x + pad, y + s - pad - len);
      ctx.lineTo(x + pad, y + s - pad);
      ctx.lineTo(x + pad + len, y + s - pad);
      ctx.moveTo(x + s - pad - len, y + s - pad);
      ctx.lineTo(x + s - pad, y + s - pad);
      ctx.lineTo(x + s - pad, y + s - pad - len);
      ctx.stroke();

      ctx.restore();
    }

    _drawRedirectFlashes(ctx) {
      if (this.redirectFlashes.length === 0) return;
      ctx.save();
      ctx.lineCap = 'round';
      for (const f of this.redirectFlashes) {
        const t = f.life / f.maxLife;
        const a = (1 - t);
        const p1 = this.tileToScreenCenter(f.x1, f.y1);
        const p2 = this.tileToScreenCenter(f.x2, f.y2);

        if (f.kind === 'gain') {
          ctx.strokeStyle = '#fff5b8';
          ctx.shadowColor = '#ffcf5c';
          ctx.shadowBlur = 16;
          ctx.globalAlpha = a * 0.92;
          ctx.lineWidth = Math.max(3, this.tileSize * (0.14 - t * 0.08));
        } else {
          ctx.strokeStyle = '#ff6b4a';
          ctx.shadowColor = '#d43f1c';
          ctx.shadowBlur = 8;
          ctx.globalAlpha = a * 0.52;
          ctx.lineWidth = Math.max(2, this.tileSize * 0.07);
        }
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    _getHoverPreviewDiff(lvl, curSol, hovered) {
      const tile = lvl.grid[hovered.y] && lvl.grid[hovered.y][hovered.x];
      const slotLookup = this.state.findSlotAt(hovered.x, hovered.y);
      const isEmptySlot = slotLookup && slotLookup.slotIndex !== slotLookup.group.slotIndex;
      const isRotatable = tile && !tile.locked && (tile.type === 'splitter' || tile.type === 'mirror');

      if (!isEmptySlot && !isRotatable) return null;

      const key = `${lvl.id}:${this.state.moves}:${hovered.x},${hovered.y}:${isEmptySlot ? 'S' : 'R'}`;
      if (this.cachedPreviewKey === key) return this.cachedPreviewDiff;

      // Clone level grid safely without mutating live puzzle state
      const cloneGrid = lvl.grid.map((row) => row.map((t) => ({ ...t })));
      if (isEmptySlot) {
        const grp = slotLookup.group;
        const oldPos = grp.slots[grp.slotIndex];
        const mover = cloneGrid[oldPos.y][oldPos.x];
        cloneGrid[oldPos.y][oldPos.x] = { type: 'channel' };
        cloneGrid[hovered.y][hovered.x] = mover;
      } else {
        cloneGrid[hovered.y][hovered.x].orient = tile.orient === '/' ? '\\' : '/';
      }

      const simSol = root.MI.WavePhysics.solve({
        width: lvl.width,
        height: lvl.height,
        grid: cloneGrid,
      });

      const curActive = new Set();
      for (const s of curSol.segments) {
        if (s.active) curActive.add(`${s.x1},${s.y1},${s.x2},${s.y2}`);
      }

      const gained = [];
      const lost = [];
      for (const s of simSol.segments) {
        const k = `${s.x1},${s.y1},${s.x2},${s.y2}`;
        const wasOn = curActive.has(k);
        if (s.active && !wasOn) gained.push(s);
        else if (!s.active && wasOn) lost.push(s);
      }

      this.cachedPreviewKey = key;
      this.cachedPreviewDiff = { gained, lost, isEmptySlot };
      return this.cachedPreviewDiff;
    }

    _drawRedirectPreview(ctx, lvl, curSol, hovered, time) {
      if (!curSol) return;
      const diff = this._getHoverPreviewDiff(lvl, curSol, hovered);
      if (!diff || (diff.gained.length === 0 && diff.lost.length === 0)) return;

      const dashOff = -(time * 36) % 24;
      ctx.save();
      ctx.lineCap = 'round';

      // Preview newly redirected paths as glowing dashed cyan lines
      ctx.strokeStyle = '#6ef2f7';
      ctx.shadowColor = '#5ee7ec';
      ctx.shadowBlur = 10;
      ctx.lineWidth = Math.max(2.2, this.tileSize * 0.055);
      ctx.setLineDash([7, 5]);
      ctx.lineDashOffset = dashOff;
      ctx.globalAlpha = 0.82;
      for (const s of diff.gained) {
        const p1 = this.tileToScreenCenter(s.x1, s.y1);
        const p2 = this.tileToScreenCenter(s.x2, s.y2);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }

      // Faint red-dashed indicator on paths that would turn OFF
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#ff7b61';
      ctx.lineWidth = Math.max(1.6, this.tileSize * 0.036);
      ctx.setLineDash([3, 6]);
      ctx.globalAlpha = 0.48;
      for (const s of diff.lost) {
        const p1 = this.tileToScreenCenter(s.x1, s.y1);
        const p2 = this.tileToScreenCenter(s.x2, s.y2);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }

      ctx.restore();
    }

    _drawCallouts(ctx) {
      if (this.callouts.length === 0) return;
      ctx.save();
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const c of this.callouts) {
        const a = Math.max(0, 1 - c.life / c.maxLife);
        ctx.globalAlpha = a;
        const tw = ctx.measureText(c.text).width + 12;
        ctx.fillStyle = 'rgba(10, 14, 16, 0.88)';
        ctx.strokeStyle = c.color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(c.x - tw / 2, c.y - 9, tw, 18, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = c.color;
        ctx.fillText(c.text, c.x, c.y + 0.5);
      }
      ctx.restore();
    }

    _drawParticles(ctx) {
      ctx.save();
      for (const p of this.particles) {
        const a = 1 - p.life / p.maxLife;
        ctx.globalAlpha = a * 0.92;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * (0.4 + 0.6 * a), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }
  }

  root.MI = root.MI || {};
  root.MI.Renderer = Renderer;
})(typeof window !== 'undefined' ? window : globalThis);
