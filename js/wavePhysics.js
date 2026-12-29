(function (root) {
  'use strict';

  const C = (typeof module !== 'undefined' && module.exports)
    ? require('./constants.js')
    : root.MI.Constants;

  const WS = (typeof module !== 'undefined' && module.exports)
    ? require('./waveSplitters.js')
    : root.MI.WaveSplitters;

  const {
    DX,
    DY,
    OPP,
    HALF_PI,
    TILE_PHASE_STEP,
    complexAdd,
    complexMul,
    complexFromPolar,
    complexAbs,
    complexArg,
    keyXY,
  } = C;

  // Phase delay factor for traveling 1 tile (pi/2 = +i)
  const STEP_FACTOR = complexFromPolar(1, TILE_PHASE_STEP);
  const MIN_AMP = 0.015;
  const MAX_ITERS = 36;
  const CONVERGE_EPS = 1e-4;

  function edgeKey(x, y, dir) {
    return `${x},${y},${dir}`;
  }

  function makeTileMap(level) {
    const map = new Map();
    for (let y = 0; y < level.height; y++) {
      for (let x = 0; x < level.width; x++) {
        map.set(keyXY(x, y), level.grid[y][x]);
      }
    }
    return map;
  }

  function runLinearSolve(level, tileMap, gateOpenMap) {
    const w = level.width;
    const h = level.height;

    // edgeState holds complex phasor leaving (x, y) in direction `dir`
    let edgeCurrent = new Map();
    const sourcesEmit = new Map();

    // Initialize source emissions
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const tile = tileMap.get(keyXY(x, y));
        if (!tile || tile.type !== 'source') continue;
        const dirs = Array.isArray(tile.dirs) ? tile.dirs : [tile.dir];
        const amp = tile.amp != null ? tile.amp : 1.0;
        const phase = (tile.phaseSteps || 0) * HALF_PI;
        const z = complexFromPolar(amp, phase);
        for (const d of dirs) {
          const k = edgeKey(x, y, d);
          const prev = sourcesEmit.get(k) || { re: 0, im: 0 };
          sourcesEmit.set(k, complexAdd(prev, z));
        }
      }
    }

    // Track per-tile incoming wavelets during final steady state
    let converged = false;
    let totalIters = 0;

    // Iterative fixed-point propagation over wavefronts.
    // Because splitters attenuate by 1/sqrt(2), splitter-coupled loops converge rapidly.
    // For pure mirror loops without attenuation, we cap at MAX_ITERS cleanly.
    edgeCurrent = new Map(sourcesEmit);

    // Build discrete-hop sum to avoid losing steady state or blowing up cavities:
    // Actually we track total accumulated wave using wavefront packets (Hop 0 = sources).
    let frontier = new Map(sourcesEmit);
    const accumEdges = new Map(sourcesEmit);
    const accumIncoming = new Map(); // keyXY -> array of { dir, z } (summed per dir)

    function addIncoming(nx, ny, arriveFromDir, z) {
      const tk = keyXY(nx, ny);
      let dirMap = accumIncoming.get(tk);
      if (!dirMap) {
        dirMap = new Map();
        accumIncoming.set(tk, dirMap);
      }
      const prev = dirMap.get(arriveFromDir) || { re: 0, im: 0 };
      dirMap.set(arriveFromDir, complexAdd(prev, z));
    }

    // Also track individual non-merged wavelets entering vents/tiles so oscilloscope can show Wave 1, Wave 2, ...
    const incomingPackets = new Map(); // keyXY -> array of { dir, z }

    for (let iter = 0; iter < MAX_ITERS; iter++) {
      totalIters = iter + 1;
      const nextFrontier = new Map();
      let maxMag = 0;

      for (const [ek, zOut] of frontier.entries()) {
        const ampOut = complexAbs(zOut);
        if (ampOut < MIN_AMP) continue;

        const parts = ek.split(',');
        const x = Number(parts[0]);
        const y = Number(parts[1]);
        const dir = Number(parts[2]);

        const nx = x + DX[dir];
        const ny = y + DY[dir];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;

        const nTile = tileMap.get(keyXY(nx, ny));
        if (!nTile || nTile.type === 'empty' || nTile.type === 'wall') continue;

        // Traveling 1 tile adds TILE_PHASE_STEP (+pi/2)
        const zArrive = complexMul(zOut, STEP_FACTOR);
        const arriveSide = OPP[dir];
        addIncoming(nx, ny, arriveSide, zArrive);

        const tk = keyXY(nx, ny);
        if (!incomingPackets.has(tk)) incomingPackets.set(tk, []);
        incomingPackets.get(tk).push({ dir: arriveSide, z: zArrive });

        const scattered = WS.scatterWave(nTile, dir, zArrive, gateOpenMap, tk);
        for (const s of scattered) {
          const sAmp = complexAbs(s.z);
          if (sAmp < MIN_AMP) continue;
          const nextEk = edgeKey(nx, ny, s.outDir);
          const prevF = nextFrontier.get(nextEk) || { re: 0, im: 0 };
          nextFrontier.set(nextEk, complexAdd(prevF, s.z));

          const prevA = accumEdges.get(nextEk) || { re: 0, im: 0 };
          accumEdges.set(nextEk, complexAdd(prevA, s.z));

          if (sAmp > maxMag) maxMag = sAmp;
        }
      }

      frontier = nextFrontier;
      if (frontier.size === 0 || maxMag < CONVERGE_EPS) {
        converged = true;
        break;
      }
    }

    // Clamp pathological cavity resonance visually while marking overload
    const overloadedEdges = new Set();
    for (const [ek, z] of accumEdges.entries()) {
      const a = complexAbs(z);
      if (a > 3.5) {
        overloadedEdges.add(ek);
        accumEdges.set(ek, { re: (z.re / a) * 3.5, im: (z.im / a) * 3.5 });
      }
    }

    return {
      edges: accumEdges,
      incomingByTile: accumIncoming,
      incomingPackets,
      overloadedEdges,
      converged,
      iterations: totalIters,
    };
  }

  /**
   * Solves the complete steady-state wave field for a level, including
   * cracked basalt gates (evaluated iteratively until gate states stabilize).
   */
  function solve(level) {
    const w = level.width;
    const h = level.height;
    const tileMap = makeTileMap(level);

    // Find all gate tiles
    const gateKeys = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const t = tileMap.get(keyXY(x, y));
        if (t && t.type === 'gate') {
          gateKeys.push({ key: keyXY(x, y), tile: t });
        }
      }
    }

    const gateOpenMap = new Map();
    for (const g of gateKeys) {
      gateOpenMap.set(g.key, false);
    }

    let field = runLinearSolve(level, tileMap, gateOpenMap);

    // Open any gate whose incoming phasor amplitude meets threshold; repeat if changed
    for (let pass = 0; pass < Math.max(1, gateKeys.length + 1); pass++) {
      let changed = false;
      for (const g of gateKeys) {
        const dirMap = field.incomingByTile.get(g.key);
        let maxAxisAmp = 0;
        if (dirMap) {
          // Check incoming amplitude along horizontal and vertical axes separately
          const zH = complexAdd(dirMap.get(1) || { re: 0, im: 0 }, dirMap.get(3) || { re: 0, im: 0 });
          const zV = complexAdd(dirMap.get(0) || { re: 0, im: 0 }, dirMap.get(2) || { re: 0, im: 0 });
          maxAxisAmp = Math.max(complexAbs(zH), complexAbs(zV));
        }
        const thresh = g.tile.threshold != null ? g.tile.threshold : 0.85;
        const shouldOpen = maxAxisAmp >= thresh - 0.03;
        if (shouldOpen && !gateOpenMap.get(g.key)) {
          gateOpenMap.set(g.key, true);
          changed = true;
        }
      }
      if (!changed) break;
      field = runLinearSolve(level, tileMap, gateOpenMap);
    }

    // Build per-tile diagnostics & vent status
    const tileStats = new Map();
    const vents = [];
    let allVentsSatisfied = true;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const tk = keyXY(x, y);
        const tile = tileMap.get(tk);
        if (!tile) continue;

        const dirMap = field.incomingByTile.get(tk);
        const incoming = [];
        let net = { re: 0, im: 0 };

        if (dirMap) {
          for (const [d, z] of dirMap.entries()) {
            const amp = complexAbs(z);
            if (amp >= MIN_AMP) {
              incoming.push({
                dir: d,
                re: z.re,
                im: z.im,
                amp,
                phase: complexArg(z),
              });
              net = complexAdd(net, z);
            }
          }
        }

        // For bridges, horizontal and vertical channels stay isolated!
        let netH = null;
        let netV = null;
        if (tile.type === 'bridge' && dirMap) {
          const zH = complexAdd(dirMap.get(1) || { re: 0, im: 0 }, dirMap.get(3) || { re: 0, im: 0 });
          const zV = complexAdd(dirMap.get(0) || { re: 0, im: 0 }, dirMap.get(2) || { re: 0, im: 0 });
          netH = { re: zH.re, im: zH.im, amp: complexAbs(zH), phase: complexArg(zH) };
          netV = { re: zV.re, im: zV.im, amp: complexAbs(zV), phase: complexArg(zV) };
        }

        const rawPackets = (field.incomingPackets.get(tk) || []).filter((p) => complexAbs(p.z) >= MIN_AMP);
        const components = rawPackets.map((p) => ({
          dir: p.dir,
          re: p.re,
          im: p.im,
          amp: complexAbs(p.z),
          phase: complexArg(p.z),
        }));

        const netAmp = complexAbs(net);
        const netPhase = complexArg(net);
        const energy = incoming.reduce((acc, wv) => acc + wv.amp, 0);

        const stat = {
          key: tk,
          x,
          y,
          tile,
          incoming,
          components,
          net: { re: net.re, im: net.im, amp: netAmp, phase: netPhase },
          netH,
          netV,
          energy,
          gateOpen: gateOpenMap.get(tk) || false,
        };
        tileStats.set(tk, stat);

        if (tile.type === 'vent') {
          const mode = tile.mode || 'amplify';
          let satisfied = false;
          let progress = 0;

          if (mode === 'amplify') {
            const thresh = tile.threshold != null ? tile.threshold : 0.85;
            satisfied = netAmp >= thresh - 0.03;
            progress = Math.min(1, netAmp / thresh);
          } else if (mode === 'cancel') {
            const maxAmp = tile.maxAmp != null ? tile.maxAmp : 0.14;
            const requireWave = tile.requireWave !== false;
            const hasWave = incoming.length > 0 && energy >= 0.45;
            if (requireWave) {
              satisfied = hasWave && netAmp <= maxAmp;
              progress = hasWave ? Math.max(0, 1 - netAmp / 0.85) : 0;
            } else {
              satisfied = netAmp <= maxAmp;
              progress = Math.max(0, 1 - netAmp / 0.85);
            }
          }

          if (!satisfied) allVentsSatisfied = false;
          vents.push({
            id: tile.id || tk,
            label: tile.label || (mode === 'cancel' ? 'NULL' : 'AMP'),
            mode,
            threshold: tile.threshold != null ? tile.threshold : 0.85,
            maxAmp: tile.maxAmp != null ? tile.maxAmp : 0.14,
            x,
            y,
            amp: netAmp,
            phase: netPhase,
            energy,
            waveCount: incoming.length,
            components,
            satisfied,
            progress,
          });
        }
      }
    }

    if (vents.length === 0) allVentsSatisfied = false;

    // Build visual segment list combining opposing directed edges cleanly
    const segments = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const fromTile = tileMap.get(keyXY(x, y));
        if (!fromTile || fromTile.type === 'empty' || fromTile.type === 'wall') continue;

        for (const dir of [1, 2]) {
          // East and South only to visit each undirected tile pair once
          const nx = x + DX[dir];
          const ny = y + DY[dir];
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const toTile = tileMap.get(keyXY(nx, ny));
          if (!toTile || toTile.type === 'empty' || toTile.type === 'wall') continue;

          const fwd = field.edges.get(edgeKey(x, y, dir)) || { re: 0, im: 0 };
          const bwd = field.edges.get(edgeKey(nx, ny, OPP[dir])) || { re: 0, im: 0 };
          const fwdAmp = complexAbs(fwd);
          const bwdAmp = complexAbs(bwd);

          segments.push({
            x1: x,
            y1: y,
            x2: nx,
            y2: ny,
            dir,
            horizontal: dir === 1,
            fwd: {
              dir,
              re: fwd.re,
              im: fwd.im,
              amp: fwdAmp,
              strength: fwdAmp,
              phase: complexArg(fwd),
              frequency: 1.0,
              speed: 1.0,
            },
            bwd: {
              dir: OPP[dir],
              re: bwd.re,
              im: bwd.im,
              amp: bwdAmp,
              strength: bwdAmp,
              phase: complexArg(bwd),
              frequency: 1.0,
              speed: 1.0,
            },
            active: fwdAmp >= MIN_AMP || bwdAmp >= MIN_AMP,
            maxAmp: Math.max(fwdAmp, bwdAmp),
            overloaded:
              field.overloadedEdges.has(edgeKey(x, y, dir)) ||
              field.overloadedEdges.has(edgeKey(nx, ny, OPP[dir])),
          });
        }
      }
    }

    return {
      edges: field.edges,
      segments,
      tileStats,
      vents,
      gateOpenMap,
      allVentsSatisfied,
      converged: field.converged,
      iterations: field.iterations,
    };
  }

  /**
   * Samples a live harmonic ripple value y(t) = strength * sin(omega*speed*t - phase + freq*kx)
   * used by the HUD oscilloscope & channel renderer.
   */
  function sampleWave(amp, phase, time, spatialOffset, frequency) {
    const freq = frequency != null ? frequency : 1.0;
    return amp * Math.sin(time - phase + (spatialOffset || 0) * freq);
  }

  const WavePhysics = {
    MIN_AMP,
    MAX_ITERS,
    solve,
    sampleWave,
    edgeKey,
  };

  root.MI = root.MI || {};
  root.MI.WavePhysics = WavePhysics;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = WavePhysics;
  }
})(typeof window !== 'undefined' ? window : globalThis);
