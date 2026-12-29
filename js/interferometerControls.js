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
      // Active drag state for dragging shiftable splitters between slots
      this.dragGroup = null;
      this.dragMoved = false;

      this._bindEvents();
    }

    _bindEvents() {
      this.canvas.addEventListener('pointermove', (e) => this._onPointerMove(e));
      this.canvas.addEventListener('pointerleave', () => this._onPointerLeave());
      this.canvas.addEventListener('pointerdown', (e) => this._onPointerDown(e));
      window.addEventListener('pointerup', (e) => this._onPointerUp(e));
      this.canvas.addEventListener('wheel', (e) => this._onWheel(e), { passive: false });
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
        const slotInfo = this.state.findSlotAt(cell.x, cell.y);
        if (this.dragGroup) {
          if (slotInfo && slotInfo.group.id === this.dragGroup.id && slotInfo.slotIndex !== this.dragGroup.slotIndex) {
            this.dragMoved = true;
            this.shiftWithFeedback(this.dragGroup.id, slotInfo.slotIndex);
          }
          this.canvas.style.cursor = 'grabbing';
        } else {
          this.canvas.style.cursor = (WS.isInteractive(tile) || slotInfo) ? 'pointer' : 'crosshair';
        }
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

      const slotInfo = this.state.findSlotAt(cell.x, cell.y);
      // Clicking an EMPTY available slot shifts the linked splitter straight there!
      if (slotInfo && slotInfo.slotIndex !== slotInfo.group.slotIndex) {
        this.shiftWithFeedback(slotInfo.group.id, slotInfo.slotIndex);
        return;
      }

      // Clicking a shiftable splitter selects it AND allows drag-to-shift or click-to-rotate
      if (slotInfo && slotInfo.slotIndex === slotInfo.group.slotIndex && e.button === 0) {
        this.state.selectSplitter(slotInfo.group.id);
        this.dragGroup = slotInfo.group;
        this.dragMoved = false;
        return;
      }

      const delta = (e.button === 2 || e.shiftKey) ? -1 : 1;
      this.interactTile(cell.x, cell.y, delta);
    }

    _onPointerUp(e) {
      if (!this.dragGroup) return;
      const grp = this.dragGroup;
      const moved = this.dragMoved;
      this.dragGroup = null;
      this.dragMoved = false;
      // Short click without dragging rotates the splitter in place
      if (!moved) {
        const cur = grp.slots[grp.slotIndex];
        const delta = (e.button === 2 || e.shiftKey) ? -1 : 1;
        this.interactTile(cur.x, cur.y, delta);
      }
    }

    _onWheel(e) {
      if (this.state.mode !== root.MI.States.MODES.PLAYING) return;
      const cell = this.hoveredTile;
      if (!cell) return;
      const slotInfo = this.state.findSlotAt(cell.x, cell.y);
      if (!slotInfo) return;
      e.preventDefault();
      this.audio.unlock();
      const delta = e.deltaY > 0 ? 1 : -1;
      this.state.selectSplitter(slotInfo.group.id);
      const nextIdx = C.clamp(slotInfo.group.slotIndex + delta, 0, slotInfo.group.slots.length - 1);
      if (nextIdx !== slotInfo.group.slotIndex) {
        this.shiftWithFeedback(slotInfo.group.id, nextIdx);
      }
    }

    shiftWithFeedback(groupId, targetSlotIndex) {
      const grp = this.state.getSplitterGroup(groupId);
      if (!grp) return false;
      const ok = this.state.shiftSplitterTo(groupId, targetSlotIndex);
      if (ok) {
        const dest = grp.slots[grp.slotIndex];
        const pos = this.renderer.tileToScreenCenter(dest.x, dest.y);
        this.audio.playPhaseShift(targetSlotIndex);
        this.renderer.spawnBurst(pos.x, pos.y, '#5ee7ec', 14);
        const col = String.fromCharCode(65 + dest.x);
        this.state.emit('toast', `${grp.label} → ${col}${dest.y + 1} (Pos ${targetSlotIndex + 1}/${grp.slots.length})`);
      }
      return ok;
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

      // Emit stone/crystal particle burst & directional callout
      const pos = this.renderer.tileToScreenCenter(tx, ty);
      if (tile.type === 'shifter') {
        this.audio.playPhaseShift(tile.steps);
        this.renderer.spawnBurst(pos.x, pos.y, C.COLORS.phase[tile.steps % 4], 12);
        this.renderer.spawnCallout(pos.x, pos.y - this.renderer.tileSize * 0.48, `PHASE +${((tile.steps || 0) % 4) * 90}°`, C.COLORS.phase[tile.steps % 4]);
      } else {
        this.audio.playRotate();
        this.renderer.spawnBurst(pos.x, pos.y, C.COLORS.brassBright, 8);
        const label = tile.type === 'splitter' ? `SPLIT ${tile.orient}` : `MIRROR ${tile.orient}`;
        this.renderer.spawnCallout(pos.x, pos.y - this.renderer.tileSize * 0.48, label, tile.type === 'splitter' ? '#6ef2f7' : '#ffe596');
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
        if (key === 'arrowleft' || key === 'a' || key === '[') {
          e.preventDefault();
          const sel = this.state.getSelectedSplitterTile();
          if (sel) this.shiftWithFeedback(sel.grp.id, sel.grp.slotIndex - 1);
        } else if (key === 'arrowright' || key === 'd' || key === ']') {
          e.preventDefault();
          const sel = this.state.getSelectedSplitterTile();
          if (sel) this.shiftWithFeedback(sel.grp.id, sel.grp.slotIndex + 1);
        } else if (key === 'tab') {
          e.preventDefault();
          const next = this.state.selectNextSplitter(e.shiftKey ? -1 : 1);
          if (next) this.state.emit('toast', `Selected ${next.label}`);
        } else if (/^[1-9]$/.test(key)) {
          const sel = this.state.getSelectedSplitterTile();
          const idx = Number(key) - 1;
          if (sel && idx < sel.grp.slots.length) {
            this.shiftWithFeedback(sel.grp.id, idx);
          }
        } else if (key === 'e' || key === 'q' || key === ' ') {
          e.preventDefault();
          const sel = this.state.getSelectedSplitterTile();
          if (sel) {
            this.interactTile(sel.pos.x, sel.pos.y, key === 'q' ? -1 : 1);
          }
        } else if (key === 'z') {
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
        } else if (key === 'r') {
          if (this.hoveredTile) {
            this.interactTile(this.hoveredTile.x, this.hoveredTile.y, e.shiftKey ? -1 : 1);
          } else {
            const sel = this.state.getSelectedSplitterTile();
            if (sel) this.interactTile(sel.pos.x, sel.pos.y, e.shiftKey ? -1 : 1);
          }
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
