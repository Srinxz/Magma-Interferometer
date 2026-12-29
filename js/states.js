(function (root) {
  'use strict';

  const C = root.MI.Constants;
  const LV = root.MI.Levels;
  const WP = root.MI.WavePhysics;

  const MODES = {
    TITLE: 'TITLE',
    PLAYING: 'PLAYING',
    LEVEL_SELECT: 'LEVEL_SELECT',
    HELP: 'HELP',
    LEVEL_COMPLETE: 'LEVEL_COMPLETE',
    CAMPAIGN_COMPLETE: 'CAMPAIGN_COMPLETE',
  };

  class GameState {
    constructor() {
      this.mode = MODES.TITLE;
      this.returnMode = MODES.TITLE;
      this.levelIndex = 0;
      this.level = null;
      this.solution = null;
      this.moves = 0;
      this.undoStack = [];
      this.lockTimer = 0;
      this.lockDuration = 1.05; // seconds of stable resonance to lock chamber
      this.hintTile = null;
      this.hintTimer = 0;
      this.rippleFrequency = C.DEFAULT_RIPPLE_FREQ || 1.0;
      this.rippleSpeed = C.DEFAULT_RIPPLE_SPEED || 1.0;
      this.prevVentSatisfied = new Map();
      this.listeners = new Set();

      this.progress = this._loadProgress();
      this.loadLevel(0, false);
    }

    _defaultProgress() {
      return {
        unlockedUpTo: 0,
        stars: {},
        bestMoves: {},
        spotlightMode: 'spotlight',
        muted: false,
      };
    }

    _loadProgress() {
      try {
        const raw = localStorage.getItem(C.STORAGE_KEY);
        if (!raw) return this._defaultProgress();
        const parsed = JSON.parse(raw);
        return {
          ...this._defaultProgress(),
          ...parsed,
        };
      } catch (e) {
        return this._defaultProgress();
      }
    }

    _saveProgress() {
      try {
        localStorage.setItem(C.STORAGE_KEY, JSON.stringify(this.progress));
      } catch (e) {
        // ignore storage errors
      }
    }

    onChange(fn) {
      this.listeners.add(fn);
      return () => this.listeners.delete(fn);
    }

    emit(event, payload) {
      for (const fn of this.listeners) {
        fn(event, payload, this);
      }
    }

    setMode(newMode) {
      if (newMode === MODES.LEVEL_SELECT || newMode === MODES.HELP) {
        if (this.mode !== MODES.LEVEL_SELECT && this.mode !== MODES.HELP) {
          this.returnMode = this.mode;
        }
      }
      this.mode = newMode;
      this.emit('mode', newMode);
    }

    closeOverlay() {
      this.setMode(this.returnMode || MODES.PLAYING);
    }

    startGame() {
      const targetIdx = Math.min(this.progress.unlockedUpTo || 0, LV.count - 1);
      this.loadLevel(targetIdx, true);
    }

    loadLevel(index, enterPlay = true) {
      const clamped = C.clamp(index, 0, LV.count - 1);
      this.levelIndex = clamped;
      this.level = LV.instantiateLevel(clamped);
      this.moves = 0;
      this.undoStack = [];
      this.lockTimer = 0;
      this.hintTile = null;
      this.hintTimer = 0;
      this.prevVentSatisfied.clear();
      this.recompute(true);
      if (enterPlay) {
        this.setMode(MODES.PLAYING);
      }
      this.emit('level', this.level);
    }

    resetLevel() {
      if (!this.level) return;
      this.loadLevel(this.levelIndex, true);
      this.emit('reset', this.level);
    }

    nextLevel() {
      if (this.levelIndex + 1 < LV.count) {
        this.loadLevel(this.levelIndex + 1, true);
      } else {
        this.setMode(MODES.CAMPAIGN_COMPLETE);
      }
    }

    pushUndo() {
      if (!this.level) return;
      this.undoStack.push({
        snap: LV.serializeGridState(this.level.grid),
        moves: this.moves,
      });
      if (this.undoStack.length > 60) this.undoStack.shift();
    }

    undo() {
      if (!this.level || this.undoStack.length === 0 || this.mode !== MODES.PLAYING) return false;
      const prev = this.undoStack.pop();
      LV.restoreGridState(this.level.grid, prev.snap);
      this.moves = prev.moves;
      this.lockTimer = 0;
      this.recompute(false);
      this.emit('undo', this.moves);
      return true;
    }

    recordMove() {
      this.moves += 1;
      this.hintTile = null;
      this.hintTimer = 0;
      this.lockTimer = 0;
      this.recompute(false);
      this.emit('move', this.moves);
    }

    recompute(silent = false) {
      if (!this.level) return;
      const sol = WP.solve(this.level);
      this.solution = sol;

      if (!silent) {
        for (const v of sol.vents) {
          const wasSat = this.prevVentSatisfied.get(v.id) || false;
          if (v.satisfied && !wasSat) {
            this.emit('ventLock', v);
          }
          this.prevVentSatisfied.set(v.id, v.satisfied);
        }
      } else {
        for (const v of sol.vents) {
          this.prevVentSatisfied.set(v.id, v.satisfied);
        }
      }
      this.emit('solvedUpdate', sol);
    }

    triggerHint() {
      if (!this.level || this.mode !== MODES.PLAYING) return null;
      const solMoves = this.level.solution || [];
      for (const m of solMoves) {
        const t = this.level.grid[m.y] && this.level.grid[m.y][m.x];
        if (!t) continue;
        if (m.orient != null && t.orient !== m.orient) {
          this.hintTile = { x: m.x, y: m.y };
          this.hintTimer = 3.5;
          this.emit('hint', this.hintTile);
          return this.hintTile;
        }
        if (m.steps != null && ((t.steps || 0) % 4) !== (m.steps % 4)) {
          this.hintTile = { x: m.x, y: m.y };
          this.hintTimer = 3.5;
          this.emit('hint', this.hintTile);
          return this.hintTile;
        }
      }
      return null;
    }

    computeStars(moves, par) {
      if (moves <= par) return 3;
      if (moves <= par + 2) return 2;
      return 1;
    }

    getTotalStars() {
      let total = 0;
      for (let i = 0; i < LV.count; i++) {
        total += this.progress.stars[i + 1] || 0;
      }
      return total;
    }

    update(dt) {
      if (this.hintTimer > 0) {
        this.hintTimer = Math.max(0, this.hintTimer - dt);
        if (this.hintTimer === 0) this.hintTile = null;
      }

      if (this.mode !== MODES.PLAYING || !this.solution) return;

      if (this.solution.allVentsSatisfied) {
        this.lockTimer = Math.min(this.lockDuration, this.lockTimer + dt);
        if (this.lockTimer >= this.lockDuration) {
          this._completeCurrentLevel();
        }
      } else {
        this.lockTimer = Math.max(0, this.lockTimer - dt * 2.2);
      }
    }

    _completeCurrentLevel() {
      const id = this.level.id;
      const earned = this.computeStars(this.moves, this.level.par);
      const prevStars = this.progress.stars[id] || 0;
      if (earned > prevStars) this.progress.stars[id] = earned;

      const prevBest = this.progress.bestMoves[id];
      if (prevBest == null || this.moves < prevBest) {
        this.progress.bestMoves[id] = this.moves;
      }

      if (this.levelIndex + 1 > this.progress.unlockedUpTo) {
        this.progress.unlockedUpTo = Math.min(LV.count - 1, this.levelIndex + 1);
      }

      this._saveProgress();
      this.emit('complete', {
        level: this.level,
        moves: this.moves,
        par: this.level.par,
        best: this.progress.bestMoves[id],
        stars: earned,
      });
      this.setMode(MODES.LEVEL_COMPLETE);
    }

    setSpotlightMode(mode) {
      this.progress.spotlightMode = mode;
      this._saveProgress();
      this.emit('spotlightMode', mode);
    }

    setMuted(muted) {
      this.progress.muted = Boolean(muted);
      this._saveProgress();
      this.emit('muted', this.progress.muted);
    }

    setRippleFrequency(freq) {
      this.rippleFrequency = C.clamp(Number(freq) || 1.0, 0.5, 2.5);
      this.emit('rippleParams', { frequency: this.rippleFrequency, speed: this.rippleSpeed });
    }

    setRippleSpeed(speed) {
      this.rippleSpeed = C.clamp(Number(speed) || 1.0, 0.25, 2.5);
      this.emit('rippleParams', { frequency: this.rippleFrequency, speed: this.rippleSpeed });
    }
  }

  root.MI = root.MI || {};
  root.MI.States = {
    MODES,
    GameState,
  };
})(typeof window !== 'undefined' ? window : globalThis);
