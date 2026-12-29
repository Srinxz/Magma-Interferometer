(function (root) {
  'use strict';

  const C = root.MI.Constants;
  const LV = root.MI.Levels;
  const WS = root.MI.WaveSplitters;
  const BV = root.MI.BasaltVents;
  const WP = root.MI.WavePhysics;

  class HUD {
    constructor(state, spotlight, audio) {
      this.state = state;
      this.spotlight = spotlight;
      this.audio = audio;

      this.el = {
        hudLayer: document.getElementById('hud-layer'),
        levelNum: document.getElementById('hud-level-num'),
        levelTitle: document.getElementById('hud-level-title'),
        levelHint: document.getElementById('hud-level-hint'),
        ventPips: document.getElementById('hud-vent-pips'),
        lockLabel: document.getElementById('hud-lock-label'),
        lockFill: document.getElementById('hud-lock-fill'),
        moves: document.getElementById('hud-moves'),
        par: document.getElementById('hud-par'),
        btnUndo: document.getElementById('btn-undo'),
        btnReset: document.getElementById('btn-reset'),
        btnHint: document.getElementById('btn-hint'),
        btnSpotlight: document.getElementById('btn-spotlight'),
        btnMute: document.getElementById('btn-mute'),
        btnHelp: document.getElementById('btn-help'),
        btnLevels: document.getElementById('btn-levels'),
        // Overlays
        ovTitle: document.getElementById('overlay-title'),
        ovLevels: document.getElementById('overlay-levels'),
        ovHelp: document.getElementById('overlay-help'),
        ovComplete: document.getElementById('overlay-complete'),
        ovVictory: document.getElementById('overlay-victory'),
        // Title & overlay buttons
        btnPlay: document.getElementById('btn-play'),
        btnTitleLevels: document.getElementById('btn-title-levels'),
        btnTitleHelp: document.getElementById('btn-title-help'),
        levelGrid: document.getElementById('level-grid'),
        btnLevelsClose: document.getElementById('btn-levels-close'),
        btnHelpClose: document.getElementById('btn-help-close'),
        completeTitle: document.getElementById('complete-title'),
        completeStars: document.getElementById('complete-stars'),
        completeMoves: document.getElementById('complete-moves'),
        completePar: document.getElementById('complete-par'),
        completeBest: document.getElementById('complete-best'),
        btnCompleteRetry: document.getElementById('btn-complete-retry'),
        btnCompleteNext: document.getElementById('btn-complete-next'),
        victoryStars: document.getElementById('victory-stars'),
        btnVictoryLevels: document.getElementById('btn-victory-levels'),
        btnVictoryReplay: document.getElementById('btn-victory-replay'),
        // Splitter position strip
        splittersCard: document.getElementById('hud-splitters-card'),
        splitterList: document.getElementById('hud-splitter-list'),
        // Scope & live ripple controls
        scopeCanvas: document.getElementById('scope-canvas'),
        scopeTitle: document.getElementById('scope-title'),
        scopeAmp: document.getElementById('scope-amp'),
        scopeDetail: document.getElementById('scope-detail'),
        scopePhase: document.getElementById('scope-phase'),
        sliderFreq: document.getElementById('slider-freq'),
        valFreq: document.getElementById('val-freq'),
        sliderSpeed: document.getElementById('slider-speed'),
        valSpeed: document.getElementById('val-speed'),
        toast: document.getElementById('toast'),
      };

      this.scopeCtx = this.el.scopeCanvas.getContext('2d');
      this.toastTimer = null;

      this._bindButtons();
      this._bindState();
      this.syncAll();
    }

    _bindButtons() {
      const unlock = () => this.audio.unlock();

      this.el.btnPlay.addEventListener('click', () => {
        unlock();
        this.state.startGame();
      });
      this.el.btnTitleLevels.addEventListener('click', () => {
        unlock();
        this.state.setMode(root.MI.States.MODES.LEVEL_SELECT);
      });
      this.el.btnTitleHelp.addEventListener('click', () => {
        unlock();
        this.state.setMode(root.MI.States.MODES.HELP);
      });

      this.el.btnUndo.addEventListener('click', () => {
        unlock();
        if (this.state.undo()) this.audio.playRotate();
      });
      this.el.btnReset.addEventListener('click', () => {
        unlock();
        this.state.resetLevel();
        this.audio.playRotate();
      });
      this.el.btnHint.addEventListener('click', () => {
        unlock();
        const ht = this.state.triggerHint();
        if (ht) {
          this.audio.playHint();
          this.showToast('Pulsing recommended element');
        } else {
          this.showToast('All optical elements aligned!');
        }
      });
      this.el.btnSpotlight.addEventListener('click', () => {
        unlock();
        const mode = this.spotlight.toggleMode();
        this.state.setSpotlightMode(mode);
        this.showToast(mode === 'spotlight' ? 'Lantern Spotlight: ON' : 'Survey Floodlight: ON');
      });
      this.el.btnMute.addEventListener('click', () => {
        unlock();
        const muted = this.audio.toggleMute();
        this.state.setMuted(muted);
      });
      this.el.btnHelp.addEventListener('click', () => {
        unlock();
        this.state.setMode(root.MI.States.MODES.HELP);
      });
      this.el.btnLevels.addEventListener('click', () => {
        unlock();
        this.state.setMode(root.MI.States.MODES.LEVEL_SELECT);
      });

      this.el.btnLevelsClose.addEventListener('click', () => {
        unlock();
        this.state.closeOverlay();
      });
      this.el.btnHelpClose.addEventListener('click', () => {
        unlock();
        this.state.closeOverlay();
      });

      this.el.btnCompleteRetry.addEventListener('click', () => {
        unlock();
        this.state.resetLevel();
      });
      this.el.btnCompleteNext.addEventListener('click', () => {
        unlock();
        this.state.nextLevel();
      });

      this.el.btnVictoryLevels.addEventListener('click', () => {
        unlock();
        this.state.setMode(root.MI.States.MODES.LEVEL_SELECT);
      });
      this.el.btnVictoryReplay.addEventListener('click', () => {
        unlock();
        this.state.loadLevel(0, true);
      });

      this.el.sliderFreq.addEventListener('input', () => {
        const v = parseFloat(this.el.sliderFreq.value);
        this.state.setRippleFrequency(v);
        this.el.valFreq.textContent = `${v.toFixed(1)}×`;
      });
      this.el.sliderSpeed.addEventListener('input', () => {
        const v = parseFloat(this.el.sliderSpeed.value);
        this.state.setRippleSpeed(v);
        this.el.valSpeed.textContent = `${v.toFixed(2).replace(/0$/, '')}×`;
      });
    }

    _bindState() {
      this.state.onChange((event, payload) => {
        if (event === 'mode') this._syncOverlays();
        else if (event === 'level' || event === 'reset') this.syncAll();
        else if (event === 'move' || event === 'undo') this._syncMoves();
        else if (event === 'solvedUpdate') this._syncVents();
        else if (event === 'ventLock') this.audio.playVentLock(payload.mode);
        else if (event === 'complete') {
          this.audio.playLevelComplete();
          this._populateComplete(payload);
        } else if (event === 'spotlightMode') this._syncToggles();
        else if (event === 'muted') this._syncToggles();
        else if (event === 'splitterSelect' || event === 'splitterShifted') this._syncSplitters();
        else if (event === 'toast') this.showToast(payload);
      });
    }

    syncAll() {
      this._syncOverlays();
      this._syncLevelHeader();
      this._syncMoves();
      this._syncVents();
      this._syncSplitters();
      this._syncToggles();
    }

    _syncOverlays() {
      const M = root.MI.States.MODES;
      const m = this.state.mode;

      this.el.hudLayer.classList.toggle('hidden', m === M.TITLE);
      this.el.ovTitle.classList.toggle('hidden', m !== M.TITLE);
      this.el.ovLevels.classList.toggle('hidden', m !== M.LEVEL_SELECT);
      this.el.ovHelp.classList.toggle('hidden', m !== M.HELP);
      this.el.ovComplete.classList.toggle('hidden', m !== M.LEVEL_COMPLETE);
      this.el.ovVictory.classList.toggle('hidden', m !== M.CAMPAIGN_COMPLETE);

      if (m === M.LEVEL_SELECT) this._buildLevelGrid();
      if (m === M.CAMPAIGN_COMPLETE) {
        this.el.victoryStars.textContent = `${this.state.getTotalStars()} / ${LV.count * 3}`;
      }
    }

    _syncLevelHeader() {
      const lvl = this.state.level;
      if (!lvl) return;
      const num = String(lvl.id).padStart(2, '0');
      const tot = String(LV.count).padStart(2, '0');
      this.el.levelNum.textContent = `CHAMBER ${num} / ${tot}`;
      this.el.levelTitle.textContent = lvl.name;
      this.el.levelHint.textContent = lvl.hint;
      this.el.par.textContent = `PAR ${lvl.par}`;
    }

    _syncMoves() {
      this.el.moves.textContent = String(this.state.moves);
      this.el.btnUndo.disabled = this.state.undoStack.length === 0;
      this._syncSplitters();
    }

    _syncSplitters() {
      const lvl = this.state.level;
      const groups = (lvl && lvl.splitterGroups) || [];
      if (groups.length === 0) {
        this.el.splittersCard.classList.add('hidden');
        this.el.splitterList.innerHTML = '';
        return;
      }
      this.el.splittersCard.classList.remove('hidden');
      this.el.splitterList.innerHTML = '';

      for (const grp of groups) {
        const curPos = grp.slots[grp.slotIndex];
        const tile = lvl.grid[curPos.y] && lvl.grid[curPos.y][curPos.x];
        const orient = tile ? tile.orient : '/';
        const coord = `${String.fromCharCode(65 + curPos.x)}${curPos.y + 1}`;
        const row = document.createElement('div');
        row.className = 'splitter-row';
        if (this.state.selectedSplitterId === grp.id) row.classList.add('selected');

        const label = document.createElement('span');
        label.className = 'splitter-pos-text';
        label.textContent = `${grp.label}: ${coord} (${grp.slotIndex + 1}/${grp.slots.length}) ${orient}`;
        label.addEventListener('click', () => {
          this.audio.unlock();
          this.state.selectSplitter(grp.id);
        });

        const btnPrev = document.createElement('button');
        btnPrev.className = 'splitter-mini-btn';
        btnPrev.textContent = '◀';
        btnPrev.title = 'Shift Previous Position (← / A)';
        btnPrev.disabled = grp.slotIndex <= 0;
        btnPrev.addEventListener('click', () => {
          this.audio.unlock();
          this.state.shiftSplitterTo(grp.id, grp.slotIndex - 1);
          this.audio.playPhaseShift(grp.slotIndex);
        });

        const btnNext = document.createElement('button');
        btnNext.className = 'splitter-mini-btn';
        btnNext.textContent = '▶';
        btnNext.title = 'Shift Next Position (→ / D)';
        btnNext.disabled = grp.slotIndex >= grp.slots.length - 1;
        btnNext.addEventListener('click', () => {
          this.audio.unlock();
          this.state.shiftSplitterTo(grp.id, grp.slotIndex + 1);
          this.audio.playPhaseShift(grp.slotIndex);
        });

        const btnRot = document.createElement('button');
        btnRot.className = 'splitter-mini-btn';
        btnRot.textContent = '↻';
        btnRot.title = 'Rotate Orientation (Q / E / Space)';
        btnRot.addEventListener('click', () => {
          this.audio.unlock();
          if (tile && root.MI.WaveSplitters.isInteractive(tile)) {
            this.state.pushUndo();
            root.MI.WaveSplitters.rotateTile(tile, 1);
            this.audio.playRotate();
            this.state.recordMove();
          }
        });

        row.appendChild(label);
        row.appendChild(btnPrev);
        row.appendChild(btnNext);
        row.appendChild(btnRot);
        this.el.splitterList.appendChild(row);
      }
    }

    _syncToggles() {
      const isSpot = this.spotlight.mode === 'spotlight';
      this.el.btnSpotlight.classList.toggle('active', isSpot);
      this.el.btnSpotlight.textContent = isSpot ? '◉ Lamp' : '☼ Flood';

      this.el.btnMute.classList.toggle('active', !this.audio.muted);
      this.el.btnMute.textContent = this.audio.muted ? '♪×' : '♪';
    }

    _syncVents() {
      const sol = this.state.solution;
      if (!sol) return;
      this.el.ventPips.innerHTML = '';
      for (const v of sol.vents) {
        const pip = document.createElement('div');
        pip.className = `vent-pip ${v.mode} ${v.satisfied ? 'satisfied' : ''}`;
        const dot = document.createElement('span');
        dot.className = 'pip-dot';
        const txt = document.createElement('span');
        txt.textContent = `${v.label} ${v.amp.toFixed(2)}`;
        pip.appendChild(dot);
        pip.appendChild(txt);
        this.el.ventPips.appendChild(pip);
      }
    }

    updateLiveMeter() {
      const sol = this.state.solution;
      const pct = sol && sol.allVentsSatisfied
        ? Math.min(100, (this.state.lockTimer / this.state.lockDuration) * 100)
        : 0;
      this.el.lockFill.style.width = `${pct.toFixed(1)}%`;
      if (sol && sol.allVentsSatisfied) {
        this.el.lockLabel.textContent = 'LOCKING...';
        this.el.lockLabel.classList.add('active');
      } else {
        this.el.lockLabel.textContent = 'TUNING';
        this.el.lockLabel.classList.remove('active');
      }
    }

    _buildLevelGrid() {
      this.el.levelGrid.innerHTML = '';
      for (let i = 0; i < LV.count; i++) {
        const def = LV.LEVELS[i];
        const unlocked = i <= this.state.progress.unlockedUpTo || i === 0;
        const stars = this.state.progress.stars[def.id] || 0;

        const btn = document.createElement('button');
        btn.className = 'level-tile';
        if (i === this.state.levelIndex) btn.classList.add('current');
        if (!unlocked) btn.classList.add('locked');
        btn.disabled = !unlocked;

        btn.innerHTML = `
          <span class="level-tile-num">CHAMBER ${String(def.id).padStart(2, '0')}</span>
          <span class="level-tile-name">${def.name}</span>
          <span class="level-tile-stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</span>
        `;

        if (unlocked) {
          btn.addEventListener('click', () => {
            this.audio.unlock();
            this.state.loadLevel(i, true);
          });
        }
        this.el.levelGrid.appendChild(btn);
      }
    }

    _populateComplete(data) {
      this.el.completeTitle.textContent = data.level.name;
      this.el.completeMoves.textContent = String(data.moves);
      this.el.completePar.textContent = String(data.par);
      this.el.completeBest.textContent = String(data.best);
      const starEls = this.el.completeStars.querySelectorAll('.star-icon');
      starEls.forEach((el, idx) => {
        el.classList.toggle('earned', idx < data.stars);
      });
      this.el.btnCompleteNext.textContent =
        this.state.levelIndex + 1 < LV.count ? 'Next Chamber' : 'Claim Mastery';
    }

    showToast(msg) {
      this.el.toast.textContent = msg;
      this.el.toast.classList.add('show');
      if (this.toastTimer) clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => {
        this.el.toast.classList.remove('show');
      }, 2100);
    }

    /**
     * Renders live animated superposition waveforms inside the HUD oscilloscope.
     */
    renderScope(hoveredTile, time) {
      const ctx = this.scopeCtx;
      const w = this.el.scopeCanvas.width;
      const h = this.el.scopeCanvas.height;
      const midY = h / 2;

      ctx.clearRect(0, 0, w, h);

      // Subtle oscilloscope grid
      ctx.strokeStyle = 'rgba(212, 163, 89, 0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, midY);
      ctx.lineTo(w, midY);
      for (let x = 0; x < w; x += 36) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
      }
      ctx.stroke();

      const lvl = this.state.level;
      const sol = this.state.solution;
      if (!lvl || !sol || !hoveredTile) {
        this.el.scopeTitle.textContent = 'WAVE INSPECTOR';
        this.el.scopeAmp.textContent = 'A = —';
        this.el.scopeDetail.textContent = 'Hover a channel or vent';
        this.el.scopePhase.textContent = 'φ = —';

        // Idle gentle heartbeat flatline
        ctx.strokeStyle = 'rgba(212, 163, 89, 0.32)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 4) {
          const y = midY + Math.sin(x * 0.06 - time * 2.2) * 3.5;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        return;
      }

      const stat = sol.tileStats.get(C.keyXY(hoveredTile.x, hoveredTile.y));
      if (!stat) return;

      const tile = stat.tile;
      let summary = WS.getElementSummary(tile);
      let components = stat.components || [];
      let net = stat.net;

      if (tile.type === 'vent') {
        const vInfo = sol.vents.find((v) => v.x === hoveredTile.x && v.y === hoveredTile.y);
        summary = BV.getVentSummary(vInfo);
      } else if (tile.type === 'source') {
        const ph = (tile.phaseSteps || 0) * C.HALF_PI;
        const amp = tile.amp != null ? tile.amp : 1;
        summary = { title: 'Magma Emitter', detail: `Emits A=${amp.toFixed(2)}` };
        net = { amp, phase: ph, re: amp * Math.cos(ph), im: amp * Math.sin(ph) };
        components = [net];
      } else if (tile.type === 'bridge') {
        // Show strongest axis or both isolated axes
        components = [];
        if (stat.netH && stat.netH.amp >= 0.02) components.push(stat.netH);
        if (stat.netV && stat.netV.amp >= 0.02) components.push(stat.netV);
        net = (stat.netH && stat.netH.amp >= (stat.netV ? stat.netV.amp : 0))
          ? stat.netH
          : (stat.netV || net);
      } else if (!summary) {
        summary = { title: 'Lava Trench', detail: components.length > 1 ? `${components.length} waves intersecting` : 'Single wave stream' };
      }

      this.el.scopeTitle.textContent = summary.title.toUpperCase();
      this.el.scopeAmp.textContent = `A = ${net.amp.toFixed(2)}`;
      this.el.scopeDetail.textContent = summary.detail;
      this.el.scopePhase.textContent = net.amp >= 0.02 ? `φ = ${C.phaseToLabel(net.phase)}` : 'φ = —';

      const maxScale = Math.max(1.15, net.amp, ...components.map((c) => c.amp));
      const ampToPx = (h * 0.39) / maxScale;
      const rFreq = this.state.rippleFrequency || 1.0;
      const rSpeed = this.state.rippleSpeed || 1.0;
      const wt = time * C.WAVE_OMEGA * rSpeed;

      // Show direction arrow glyph + live strength in inspector readout
      const dirArrows = ['↓', '←', '↑', '→']; // arrival side OPP -> flow direction
      const flowTag = components.length === 1 && components[0].dir != null
        ? `${dirArrows[components[0].dir]} `
        : '';
      this.el.scopeAmp.textContent = `${flowTag}STR ${net.amp.toFixed(2)}`;

      // Draw each individual arriving wave dashed
      if (components.length > 1 || tile.type === 'bridge') {
        ctx.save();
        ctx.setLineDash([4, 3]);
        ctx.lineWidth = 1.4;
        for (const comp of components.slice(0, 4)) {
          ctx.strokeStyle = C.phaseToColor(comp.phase);
          ctx.globalAlpha = 0.72;
          ctx.beginPath();
          for (let x = 0; x <= w; x += 3) {
            const spatial = (x / w) * Math.PI * 4;
            const y = midY - WP.sampleWave(comp.amp, comp.phase, wt, spatial, rFreq) * ampToPx;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
        ctx.restore();
      }

      // Draw bold glowing net superposition ripple line (except on isolated bridges where individual axes are clearer)
      if (tile.type !== 'bridge') {
        const netColor = net.amp <= 0.14 && components.length >= 2
          ? C.COLORS.destructive
          : net.amp >= 0.85
            ? C.COLORS.constructive
            : C.phaseToColor(net.phase);

        ctx.save();
        ctx.shadowColor = netColor;
        ctx.shadowBlur = 9;
        ctx.strokeStyle = netColor;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 3) {
          const spatial = (x / w) * Math.PI * 4;
          const y = midY - WP.sampleWave(net.amp, net.phase, wt, spatial, rFreq) * ampToPx;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  root.MI = root.MI || {};
  root.MI.HUD = HUD;
})(typeof window !== 'undefined' ? window : globalThis);
