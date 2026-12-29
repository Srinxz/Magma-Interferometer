(function () {
  'use strict';

  const MI = window.MI;
  const canvas = document.getElementById('game-canvas');

  const audio = MI.Audio;
  const state = new MI.States.GameState();
  const spotlight = new MI.Spotlight();
  const renderer = new MI.Renderer(canvas, state, spotlight);
  const controls = new MI.InterferometerControls(canvas, state, spotlight, audio, renderer);
  const hud = new MI.HUD(state, spotlight, audio);

  // Restore saved preferences
  spotlight.setMode(state.progress.spotlightMode || 'spotlight');
  audio.setMuted(Boolean(state.progress.muted));
  hud.syncAll();

  // Handle DPR resize cleanly
  window.addEventListener('resize', () => renderer.resize());
  renderer.resize();

  // Reset particle vent memory on level load & trigger live route redirect flashes
  state.onChange((event, payload) => {
    if (event === 'level' || event === 'reset') {
      renderer.prevSolvedMap.clear();
      renderer.redirectFlashes.length = 0;
      renderer.callouts.length = 0;
      renderer.onSolutionChanged(state.solution, true);
      renderer.resize();
    } else if (event === 'solvedUpdate') {
      renderer.onSolutionChanged(payload, false);
    } else if (event === 'splitterShifted' && payload && payload.to) {
      const p = renderer.tileToScreenCenter(payload.to.x, payload.to.y);
      const col = String.fromCharCode(65 + payload.to.x);
      renderer.spawnCallout(p.x, p.y - renderer.tileSize * 0.48, `SHIFT → ${col}${payload.to.y + 1}`, '#6ef2f7');
    }
  });
  renderer.onSolutionChanged(state.solution, true);

  // Main animation loop
  let lastTime = performance.now();
  let elapsed = 0;

  function frame(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    elapsed += dt;

    state.update(dt);
    controls.update(dt);
    spotlight.update(dt);
    renderer.updateParticles(dt);

    renderer.render(elapsed, controls);
    hud.updateLiveMeter();
    hud.renderScope(controls.hoveredTile, elapsed);

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
})();
