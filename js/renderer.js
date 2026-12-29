(function (root) {
  'use strict';

  const C = root.MI.Constants;
  const LC = root.MI.LavaChannels;
  const BV = root.MI.BasaltVents;
  const WS = root.MI.WaveSplitters;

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
      this.prevSolvedMap = new Map();
      this.slabPatternCanvas = this._createStoneGrainCanvas();
    }

    _createStoneGrainCanvas() {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const g = c.getContext('2d');
      g.fillStyle = '#191413';
      g.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 420; i++) {
        const x = (i * 53) % 128;
        const y = (i * 97 + Math.floor(i / 3) * 19) % 128;
        const s = 1 + (i % 3);
        g.fillStyle = i % 2 === 0 ? 'rgba(255,215,175,0.025)' : 'rgba(0,0,0,0.12)';
        g.fillRect(x, y, s, s);
      }
      // Subtle hairline crack
      g.strokeStyle = 'rgba(255, 110, 40, 0.045)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(14, 22);
      g.lineTo(44, 48);
      g.lineTo(66, 40);
      g.moveTo(44, 48);
      g.lineTo(52, 82);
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
      const topPad = isNarrow ? 116 : 98;
      const bottomPad = isNarrow ? 120 : 108;
      const sidePad = isNarrow ? 18 : 42;

      const availW = Math.max(240, this.width - sidePad * 2);
      const availH = Math.max(220, this.height - topPad - bottomPad);

      this.tileSize = Math.floor(Math.min(availW / lvl.width, availH / lvl.height, 98));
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
    }

    render(time, controls) {
      const ctx = this.ctx;
      const lvl = this.state.level;
      const sol = this.state.solution;

      this.computeLayout();
      ctx.clearRect(0, 0, this.width, this.height);

      // 1. Deep caldera observatory backdrop + engraved rings
      this._drawBackdrop(ctx, time);

      if (!lvl) return;

      const boardW = lvl.width * this.tileSize;
      const boardH = lvl.height * this.tileSize;

      // 2. Chamber basalt platform frame & individual stone tiles
      this._drawBoardBase(ctx, lvl, boardW, boardH);

      // 3. Carved lava trenches & crossover frames
      LC.drawTrenchBase(ctx, lvl, this.originX, this.originY, this.tileSize);

      // 4. Live animated harmonic magma wave streams
      LC.drawWaveStreams(ctx, sol, this.originX, this.originY, this.tileSize, time);

      // 5. Bridge flow overlays & cracked basalt seals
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

      // 6. Basalt Walls, Magma Sources, Target Vents & Optical Elements
      const hovered = controls ? controls.hoveredTile : null;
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
            BV.drawSource(ctx, tile, cx, cy, this.tileSize, time);
          } else if (tile.type === 'vent') {
            const vInfo = sol && sol.vents.find((v) => v.x === x && v.y === y);
            if (vInfo) {
              // Burst celebratory sparks when a vent transitions to satisfied
              const wasSat = this.prevSolvedMap.get(vInfo.id) || false;
              if (vInfo.satisfied && !wasSat && this.state.mode === root.MI.States.MODES.PLAYING) {
                this.spawnBurst(cx, cy, vInfo.mode === 'cancel' ? '#5ee7ec' : '#ffe675', 16);
              }
              this.prevSolvedMap.set(vInfo.id, vInfo.satisfied);
              BV.drawVent(ctx, vInfo, cx, cy, this.tileSize, time, isHovered);
            }
          } else if (WS.isOpticalElement(tile)) {
            const st = sol && sol.tileStats.get(C.keyXY(x, y));
            WS.drawElement(ctx, tile, cx, cy, this.tileSize, time, {
              hovered: isHovered,
              hinted: isHinted,
              energy: st ? st.energy : 0,
              animAngle: controls ? controls.getAnimAngle(x, y) : 0,
            });
          }
        }
      }

      // 7. Hover selection brass brackets
      if (hovered && this.state.mode === root.MI.States.MODES.PLAYING) {
        this._drawHoverBrackets(ctx, hovered.x, hovered.y, lvl.grid[hovered.y][hovered.x], time);
      }

      // 8. Particle sparks
      this._drawParticles(ctx);

      // 9. Atmospheric Spotlight + drifting ash motes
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

      // 10. Lock-in resonance harmonic wave ring across board when all vents satisfied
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

    _drawBackdrop(ctx, time) {
      const cx = this.width / 2;
      const cy = this.height / 2;
      const maxR = Math.hypot(this.width, this.height) * 0.65;

      const bg = ctx.createRadialGradient(cx, cy * 0.92, 20, cx, cy, maxR);
      bg.addColorStop(0, '#271713');
      bg.addColorStop(0.42, '#140d0c');
      bg.addColorStop(1, '#070506');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, this.width, this.height);

      // Subtle rotating astronomical/interferometer compass rings etched in floor
      ctx.save();
      ctx.translate(cx, cy);
      ctx.strokeStyle = 'rgba(212, 163, 89, 0.055)';
      ctx.lineWidth = 1.2;
      for (let i = 1; i <= 3; i++) {
        const r = Math.min(this.width, this.height) * (0.26 + i * 0.14);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.rotate(time * 0.015);
      ctx.strokeStyle = 'rgba(212, 163, 89, 0.045)';
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        const r1 = Math.min(this.width, this.height) * 0.36;
        const r2 = r1 + 14;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
        ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawBoardBase(ctx, lvl, boardW, boardH) {
      const pad = 12;
      ctx.save();

      // Deep platform drop shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.62)';
      ctx.beginPath();
      ctx.roundRect(this.originX - pad + 4, this.originY - pad + 8, boardW + pad * 2, boardH + pad * 2, 16);
      ctx.fill();

      // Outer carved brass/basalt frame
      const pattern = ctx.createPattern(this.slabPatternCanvas, 'repeat');
      ctx.fillStyle = pattern || '#191312';
      ctx.strokeStyle = 'rgba(212, 163, 89, 0.38)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(this.originX - pad, this.originY - pad, boardW + pad * 2, boardH + pad * 2, 14);
      ctx.fill();
      ctx.stroke();

      // Subtle inner brass border line
      ctx.strokeStyle = 'rgba(212, 163, 89, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(this.originX - 4, this.originY - 4, boardW + 8, boardH + 8, 9);
      ctx.stroke();

      // Checkerboard volcanic stone tiles
      for (let y = 0; y < lvl.height; y++) {
        for (let x = 0; x < lvl.width; x++) {
          const tx = this.originX + x * this.tileSize;
          const ty = this.originY + y * this.tileSize;
          const alt = (x + y) % 2 === 0;
          ctx.fillStyle = alt ? 'rgba(34, 26, 24, 0.56)' : 'rgba(23, 18, 17, 0.56)';
          ctx.fillRect(tx + 1, ty + 1, this.tileSize - 2, this.tileSize - 2);
          ctx.strokeStyle = 'rgba(255, 220, 180, 0.035)';
          ctx.lineWidth = 1;
          ctx.strokeRect(tx + 1, ty + 1, this.tileSize - 2, this.tileSize - 2);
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

      // Four crisp corner brackets
      ctx.beginPath();
      // Top-left
      ctx.moveTo(x + pad, y + pad + len);
      ctx.lineTo(x + pad, y + pad);
      ctx.lineTo(x + pad + len, y + pad);
      // Top-right
      ctx.moveTo(x + s - pad - len, y + pad);
      ctx.lineTo(x + s - pad, y + pad);
      ctx.lineTo(x + s - pad, y + pad + len);
      // Bottom-left
      ctx.moveTo(x + pad, y + s - pad - len);
      ctx.lineTo(x + pad, y + s - pad);
      ctx.lineTo(x + pad + len, y + s - pad);
      // Bottom-right
      ctx.moveTo(x + s - pad - len, y + s - pad);
      ctx.lineTo(x + s - pad, y + s - pad);
      ctx.lineTo(x + s - pad, y + s - pad - len);
      ctx.stroke();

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
