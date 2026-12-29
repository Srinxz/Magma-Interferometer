(function (root) {
  'use strict';

  class Spotlight {
    constructor() {
      this.mode = 'spotlight'; // 'spotlight' | 'floodlight'
      this.x = -500;
      this.y = -500;
      this.targetX = -500;
      this.targetY = -500;
      this.active = false;

      // Offscreen lightmap canvas for crisp chiaroscuro compositing
      this.lightCanvas = document.createElement('canvas');
      this.lightCtx = this.lightCanvas.getContext('2d');

      // Ambient volcanic ash / ember motes illuminated by spotlight & magma
      this.motes = [];
      for (let i = 0; i < 42; i++) {
        this.motes.push({
          x: Math.random(),
          y: Math.random(),
          r: 0.9 + Math.random() * 1.9,
          vx: (Math.random() - 0.5) * 0.012,
          vy: -0.008 - Math.random() * 0.018,
          phase: Math.random() * Math.PI * 2,
          warm: Math.random() > 0.3,
        });
      }
    }

    setMode(mode) {
      this.mode = mode === 'floodlight' ? 'floodlight' : 'spotlight';
    }

    toggleMode() {
      this.mode = this.mode === 'spotlight' ? 'floodlight' : 'spotlight';
      return this.mode;
    }

    setPointer(x, y, inside) {
      this.targetX = x;
      this.targetY = y;
      this.active = inside;
      if (this.x < -100) {
        this.x = x;
        this.y = y;
      }
    }

    update(dt) {
      const k = 1 - Math.exp(-dt * 12);
      this.x += (this.targetX - this.x) * k;
      this.y += (this.targetY - this.y) * k;

      for (const m of this.motes) {
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        if (m.y < -0.05) {
          m.y = 1.05;
          m.x = Math.random();
        }
        if (m.x < -0.05) m.x = 1.05;
        if (m.x > 1.05) m.x = -0.05;
      }
    }

    render(ctx, width, height, level, solution, originX, originY, tileSize, time) {
      // 1. Drifting glowing ember motes across the chamber
      ctx.save();
      for (const m of this.motes) {
        const mx = m.x * width;
        const my = m.y * height;
        const flicker = 0.45 + 0.55 * Math.sin(time * 2.8 + m.phase);
        const distToSpot = Math.hypot(mx - this.x, my - this.y);
        const spotBoost = this.active ? Math.max(0, 1 - distToSpot / 260) : 0;
        const alpha = (0.14 + 0.25 * flicker + spotBoost * 0.42);
        ctx.fillStyle = m.warm
          ? `rgba(255, 178, 92, ${alpha.toFixed(3)})`
          : `rgba(255, 232, 180, ${(alpha * 0.7).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(mx, my, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 2. Ensure offscreen lightmap buffer matches viewport
      const scale = 0.5; // Half-res lightmap for silky performance & smooth falloff
      const lw = Math.max(1, Math.floor(width * scale));
      const lh = Math.max(1, Math.floor(height * scale));
      if (this.lightCanvas.width !== lw || this.lightCanvas.height !== lh) {
        this.lightCanvas.width = lw;
        this.lightCanvas.height = lh;
      }

      const lctx = this.lightCtx;
      lctx.save();
      lctx.globalCompositeOperation = 'source-over';
      lctx.clearRect(0, 0, lw, lh);

      // Ambient darkness base — keeps single-screen board boundaries & paths legible even in spotlight mode
      const darknessAlpha = this.mode === 'spotlight' ? 0.50 : 0.16;
      lctx.fillStyle = `rgba(6, 3, 4, ${darknessAlpha})`;
      lctx.fillRect(0, 0, lw, lh);

      // Carve light apertures using destination-out
      lctx.globalCompositeOperation = 'destination-out';

      const punch = (px, py, radius, strength) => {
        const sx = px * scale;
        const sy = py * scale;
        const sr = Math.max(10, radius * scale);
        const g = lctx.createRadialGradient(sx, sy, sr * 0.08, sx, sy, sr);
        g.addColorStop(0, `rgba(0,0,0,${strength})`);
        g.addColorStop(0.5, `rgba(0,0,0,${strength * 0.52})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        lctx.fillStyle = g;
        lctx.beginPath();
        lctx.arc(sx, sy, sr, 0, Math.PI * 2);
        lctx.fill();
      };

      // Gently illuminate the entire single-screen board so boundaries & wave paths stay clear
      if (level) {
        const bx = originX + (level.width * tileSize) / 2;
        const by = originY + (level.height * tileSize) / 2;
        const br = Math.max(level.width, level.height) * tileSize * 0.72;
        punch(bx, by, br, this.mode === 'spotlight' ? 0.78 : 0.98);

        // Sources & vents emit natural thermal light pools
        for (let y = 0; y < level.height; y++) {
          for (let x = 0; x < level.width; x++) {
            const tile = level.grid[y][x];
            if (!tile) continue;
            const cx = originX + (x + 0.5) * tileSize;
            const cy = originY + (y + 0.5) * tileSize;
            if (tile.type === 'source') {
              punch(cx, cy, tileSize * 2.5, 0.95);
            } else if (tile.type === 'vent') {
              punch(cx, cy, tileSize * 2.1, 0.85);
            } else if (tile.type === 'splitter' || tile.type === 'shifter' || tile.type === 'mirror') {
              punch(cx, cy, tileSize * 1.45, 0.72);
            }
          }
        }
      }

      // Active glowing lava tubes cast rich pools of light onto adjacent basalt walls
      if (solution && solution.segments) {
        for (const seg of solution.segments) {
          if (!seg.active) continue;
          const mx = originX + ((seg.x1 + seg.x2) * 0.5 + 0.5) * tileSize;
          const my = originY + ((seg.y1 + seg.y2) * 0.5 + 0.5) * tileSize;
          punch(mx, my, tileSize * (1.28 + Math.min(0.9, seg.maxAmp * 0.65)), Math.min(0.96, 0.55 + seg.maxAmp * 0.36));
        }
      }

      // Interactive Surveyor's Lantern Spotlight following cursor
      if (this.active && this.mode === 'spotlight') {
        const spotRadius = Math.max(195, tileSize * 3.1);
        punch(this.x, this.y, spotRadius, 1.0);
      }

      lctx.restore();

      // Composite shadow map over scene
      ctx.drawImage(this.lightCanvas, 0, 0, width, height);

      // 3. Soft warm brass-lantern sheen at the spotlight cursor in spotlight mode
      if (this.active && this.mode === 'spotlight') {
        ctx.save();
        const r = Math.max(165, tileSize * 2.6);
        const sheen = ctx.createRadialGradient(this.x, this.y, 4, this.x, this.y, r);
        sheen.addColorStop(0, 'rgba(255, 224, 155, 0.11)');
        sheen.addColorStop(0.45, 'rgba(255, 165, 72, 0.04)');
        sheen.addColorStop(1, 'rgba(255, 120, 40, 0)');
        ctx.fillStyle = sheen;
        ctx.beginPath();
        ctx.arc(this.x, this.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 4. Subtle atmospheric vignette framing the chamber
      ctx.save();
      const vRad = Math.hypot(width, height) * 0.62;
      const vig = ctx.createRadialGradient(width / 2, height / 2, vRad * 0.48, width / 2, height / 2, vRad);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, this.mode === 'spotlight' ? 'rgba(5,3,4,0.52)' : 'rgba(5,3,4,0.28)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
  }

  root.MI = root.MI || {};
  root.MI.Spotlight = Spotlight;
})(typeof window !== 'undefined' ? window : globalThis);
