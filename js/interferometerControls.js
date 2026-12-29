(function (root) {
  'use strict';

  const WS = root.MI.WaveSplitters;
  const C = root.MI.Constants;

  class InterferometerControls {
    constructor(canvas, state, spotlight, audio, renderer) {
      this.canvas = canvas;
      this.state = state;
      this.spotlight = spotlight;
      this.audio = audio;
      this.renderer = renderer;

      this.hoveredTile = null; // { x, y }
      this.pointerX = 0;
      this.pointerY = 0;
      this.pointerInside = false;

      // Active micro-rotation animation angles per tile key
      this.spinAnims = new Map();

      this._bindEvents();
    }

    _bindEvents() {
      this.canvas.addEventListener('pointermove', (e) => this._onPointerMove(e));
      this.canvas.addEventListener('pointerleave', () => this._onPointerLeave());
      this.canvas.addEventListener('pointerdown', (e) => this._onPointerDown(e));
      this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
      window.addEventListener('keydown', (e) => this._onKeyDown(e));
    }

    _getCanvasCoords(e) {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };
    }

    _onPointerMove(e) {
      const p = this._getCanvasCoords(e);
      this.pointerX = p.x;
      this.pointerY = p.y;
      this.pointerInside = true;
      this.spotlight.setPointer(p.x, p.y, true);

      const cell = this.renderer.screenToTile(p.x, p.y);
      this.hoveredTile = cell;

      if (this.state.mode === root.MI.States.MODES.PLAYING && cell && this.state.level) {
        const tile = this.state.level.grid[cell.y][cell.x];
        this.canvas.style.cursor = WS.isInteractive(tile) ? 'pointer' : 'crosshair';
      } else {
        this.canvas.style.cursor = 'default';
      }
    }

    _onPointerLeave() {
      this.pointerInside = false;
      this.hoveredTile = null;
      this.spotlight.setPointer(this.pointerX, this.pointerY, false);
    }

    _onPointerDown(e) {
      this.audio.unlock();
      if (this.state.mode !== root.MI.States.MODES.PLAYING) return;
      if (!this.state.level) return;

      const p = this._getCanvasCoords(e);
      this.spotlight.setPointer(p.x, p.y, true);
      const cell = this.renderer.screenToTile(p.x, p.y);
      if (!cell) return;

      const delta = (e.button === 2 || e.shiftKey) ? -1 : 1;
      this.interactTile(cell.x, cell.y, delta);
    }

    interactTile(tx, ty, delta = 1) {
      const lvl = this.state.level;
      if (!lvl) return false;
      const tile = lvl.grid[ty] && lvl.grid[ty][tx];
      if (!tile) return false;

      if (!WS.isInteractive(tile)) {
        if (tile.locked && (tile.type === 'mirror' || tile.type === 'splitter' || tile.type === 'shifter')) {
          this.audio.playError();
          this.state.emit('toast', 'Fixed optical element — cannot rotate');
        }
        return false;
      }

      this.state.pushUndo();
      const changed = WS.rotateTile(tile, delta);
      if (!changed) return false;

      // Trigger snappy spin/pulse feedback
      const tk = C.keyXY(tx, ty);
      this.spinAnims.set(tk, (delta >= 0 ? -1 : 1) * 0.55);

      // Emit stone/crystal particle burst
      const pos = this.renderer.tileToScreenCenter(tx, ty);
      if (tile.type === 'shifter') {
        this.audio.playPhaseShift(tile.steps);
        this.renderer.spawnBurst(pos.x, pos.y, C.COLORS.phase[tile.steps % 4], 12);
      } else {
        this.audio.playRotate();
        this.renderer.spawnBurst(pos.x, pos.y, C.COLORS.brassBright, 8);
      }

      this.state.recordMove();
      return true;
    }

    _onKeyDown(e) {
      this.audio.unlock();
      const MODES = root.MI.States.MODES;
      const key = e.key.toLowerCase();

      if (key === 'l') {
        const mode = this.spotlight.toggleMode();
        this.state.setSpotlightMode(mode);
        this.state.emit('toast', mode === 'spotlight' ? 'Lantern Spotlight: ON' : 'Survey Floodlight: ON');
        return;
      }
      if (key === 'm') {
        const muted = this.audio.toggleMute();
        this.state.setMuted(muted);
        this.state.emit('toast', muted ? 'Audio Muted' : 'Audio Enabled');
        return;
      }

      if (this.state.mode === MODES.PLAYING) {
        if (key === 'z') {
          if (this.state.undo()) {
            this.audio.playRotate();
          }
        } else if (key === 'x') {
          this.state.resetLevel();
          this.audio.playRotate();
          this.state.emit('toast', 'Chamber Reset');
        } else if (key === 'h' || key === '?') {
          if (key === 'h') {
            const ht = this.state.triggerHint();
            if (ht) {
              this.audio.playHint();
              this.state.emit('toast', 'Pulsing next recommended element');
            }
          } else {
            this.state.setMode(MODES.HELP);
          }
        } else if (key === 'r' && this.hoveredTile) {
          this.interactTile(this.hoveredTile.x, this.hoveredTile.y, e.shiftKey ? -1 : 1);
        } else if (key === 'escape') {
          this.state.setMode(MODES.LEVEL_SELECT);
        }
      } else if (this.state.mode === MODES.LEVEL_COMPLETE) {
        if (key === 'enter' || key === ' ') {
          e.preventDefault();
          this.state.nextLevel();
        }
      } else if (this.state.mode === MODES.LEVEL_SELECT || this.state.mode === MODES.HELP) {
        if (key === 'escape') {
          this.state.closeOverlay();
        }
      } else if (this.state.mode === MODES.TITLE) {
        if (key === 'enter' || key === ' ') {
          e.preventDefault();
          this.state.startGame();
        }
      }
    }

    update(dt) {
      for (const [k, angle] of this.spinAnims.entries()) {
        const next = angle * Math.exp(-dt * 18);
        if (Math.abs(next) < 0.005) {
          this.spinAnims.delete(k);
        } else {
          this.spinAnims.set(k, next);
        }
      }
    }

    getAnimAngle(tx, ty) {
      return this.spinAnims.get(C.keyXY(tx, ty)) || 0;
    }
  }

  root.MI = root.MI || {};
  root.MI.InterferometerControls = InterferometerControls;
})(typeof window !== 'undefined' ? window : globalThis);
