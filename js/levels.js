(function (root) {
  'use strict';

  const C = (typeof module !== 'undefined' && module.exports)
    ? require('./constants.js')
    : root.MI.Constants;

  const { DIR } = C;

  // Compact tile builder helpers
  const E = () => ({ type: 'empty' });
  const W = () => ({ type: 'wall' });
  const P = () => ({ type: 'channel' });
  const B = () => ({ type: 'bridge' });
  const S = (dirs, phaseSteps = 0, amp = 1.0) => ({
    type: 'source',
    dirs: Array.isArray(dirs) ? dirs : [dirs],
    phaseSteps,
    amp,
  });
  const M = (orient, locked = false) => ({ type: 'mirror', orient, locked });
  const X = (orient, locked = false) => ({ type: 'splitter', orient, locked });
  const H = (steps = 0, axis = 'any', locked = false) => ({ type: 'shifter', steps, axis, locked });
  const G = (threshold = 0.85) => ({ type: 'gate', threshold });
  const V = (mode, opts = {}) => ({
    type: 'vent',
    mode, // 'amplify' | 'cancel'
    threshold: opts.threshold != null ? opts.threshold : 0.85,
    maxAmp: opts.maxAmp != null ? opts.maxAmp : 0.14,
    requireWave: opts.requireWave !== false,
    label: opts.label || (mode === 'cancel' ? 'NULL' : 'AMP'),
    id: opts.id,
  });

  function makeGrid(width, height, fill = E) {
    const g = [];
    for (let y = 0; y < height; y++) {
      const row = [];
      for (let x = 0; x < width; x++) {
        row.push(fill());
      }
      g.push(row);
    }
    return g;
  }

  function applyMoves(grid, moves) {
    for (const m of moves) {
      const t = grid[m.y][m.x];
      if (!t) continue;
      if (m.orient != null) t.orient = m.orient;
      if (m.steps != null) t.steps = m.steps;
    }
    return grid;
  }

  const LEVELS = [
    // =========================================================================
    // LEVEL 1: First Tremor (Introduces Source, Mirror, Amplify Vent)
    // =========================================================================
    {
      id: 1,
      name: 'First Tremor',
      hint: 'Click the obsidian mirror to bend the magma stream into the northern vent.',
      par: 1,
      width: 7,
      height: 5,
      build() {
        const g = makeGrid(7, 5);
        g[2][1] = S(DIR.E);
        g[2][2] = P();
        g[2][3] = P();
        g[2][4] = M('\\'); // needs '/'
        g[1][4] = P();
        g[0][4] = V('amplify', { threshold: 0.85, label: 'V1', id: 'v1' });
        g[3][4] = P();
        g[4][4] = W();
        g[0][1] = W();
        g[0][2] = W();
        g[4][1] = W();
        g[4][5] = W();
        return g;
      },
      solution: [
        { x: 4, y: 2, orient: '/' },
      ],
    },

    // =========================================================================
    // LEVEL 2: Split Stream (Introduces 50/50 Wave Splitter)
    // =========================================================================
    {
      id: 2,
      name: 'Split Stream',
      hint: 'A 50/50 splitter divides energy equally (0.71 each). Feed both resonance vents.',
      par: 2,
      width: 7,
      height: 5,
      build() {
        const g = makeGrid(7, 5);
        g[2][0] = S(DIR.E);
        g[2][1] = P();
        g[2][2] = X('\\'); // needs '/' to send N + E
        g[1][2] = P();
        g[0][2] = V('amplify', { threshold: 0.65, label: 'V1', id: 'v1' });
        g[3][2] = P();
        g[4][2] = W();
        g[2][3] = P();
        g[2][4] = P();
        g[2][5] = M('/'); // needs '\' to bend S
        g[3][5] = P();
        g[4][5] = V('amplify', { threshold: 0.65, label: 'V2', id: 'v2' });
        g[1][5] = P();
        g[0][5] = W();
        g[0][0] = W();
        g[4][0] = W();
        return g;
      },
      solution: [
        { x: 2, y: 2, orient: '/' },
        { x: 5, y: 2, orient: '\\' },
      ],
    },

    // =========================================================================
    // LEVEL 3: Mach–Zehnder (Constructive Interference Recombination)
    // =========================================================================
    {
      id: 3,
      name: 'Mach–Zehnder',
      hint: 'Recombine both split beams inside the caldera vent so their phases reinforce to ≥ 0.90.',
      par: 2,
      width: 8,
      height: 5,
      build() {
        const g = makeGrid(8, 5);
        g[3][0] = S(DIR.E);
        g[3][1] = P();
        // S1 locked '/' splits E (0.71, +90°) and N (0.71, +180°)
        g[3][2] = X('/', true);
        // Upper arm: (2,2)->(2,1) mirror -> (3,1)->(4,1) vent
        g[2][2] = P();
        g[1][2] = M('\\'); // needs '/'
        g[1][3] = P();
        // Lower arm: (3,3)->(4,3) mirror -> (4,2)->(4,1) vent
        g[3][3] = P();
        g[3][4] = M('\\'); // needs '/'
        g[2][4] = P();
        // S2 locked '/' at (4,1): East out = constructive 1.00, North out = destructive 0.00!
        g[1][4] = X('/', true);
        g[0][4] = P(); // dark destructive stub
        g[1][5] = P();
        g[1][6] = P();
        g[1][7] = V('amplify', { threshold: 0.92, label: 'SUM', id: 'v1' });

        // Dead stubs for mirror misdirection
        g[1][1] = P();
        g[1][0] = W();
        g[4][4] = P();
        g[4][5] = W();
        g[0][6] = W();
        g[4][1] = W();
        g[3][6] = W();
        return g;
      },
      solution: [
        { x: 2, y: 1, orient: '/' },
        { x: 4, y: 3, orient: '/' },
      ],
    },

    // =========================================================================
    // LEVEL 4: Phase Lock (Introduces Phase Shifter Prism)
    // =========================================================================
    {
      id: 4,
      name: 'Phase Lock',
      hint: 'Unmatched path lengths cancel out! Tune the crystal prism to align phases at the vent.',
      par: 2,
      width: 9,
      height: 5,
      build() {
        const g = makeGrid(9, 5);
        g[3][0] = S(DIR.E);
        g[3][1] = X('/', true); // Splits E and N
        // Upper arm: (1,2)->(1,1)->(2,1)[shifter]->(3,1)->(4,1)->(5,1) (6 tiles from S1 to vent)
        g[2][1] = P();
        g[1][1] = M('/', true);
        g[1][2] = H(0, 'h'); // Cycle to +180° (steps=2) or match exact arrival!
        g[1][3] = P();
        g[1][4] = P();
        g[1][5] = M('\\', true);
        g[2][5] = P();
        // Lower arm: (2,3)->(3,3)->(4,3)->(5,3)
        g[3][2] = P();
        g[3][3] = P();
        g[3][4] = P();
        g[3][5] = M('/', true);
        // Recombine directly inside Amplify Vent at (5,2)? No, let's check both distances!
        // Put target vent at (5,2) (symmetric distance = 5 tiles each arm -> phase diff = 90° from splitter R!)
        // Wait: with splitter R=+90°, one arm is 0° and other is 90° -> needs shifter +270° (3 steps) or +90° (1 step) to align!
        g[2][5] = V('amplify', { threshold: 1.3, label: 'LOCK', id: 'v1' });
        g[0][3] = W();
        g[0][4] = W();
        g[4][3] = W();
        g[4][6] = W();
        g[2][7] = W();
        // Keep level interactive with 2nd prism or mirror
        g[1][4] = P();
        g[3][3] = P();
        // Adjust upper arm to feed from West into (5,2)?? Wait, (5,1) bends S to (5,2) and (5,3) bends N to (5,2) -> BOTH enter (5,2)!
        // Let's also make lower mirror rotatable for 2-part puzzle feel:
        g[3][5] = M('\\'); // needs '/'
        g[4][5] = P();
        g[0][7] = W();
        g[2][6] = W();
        g[1][7] = W();
        g[3][7] = W();
        return g;
      },
      solution: [
        { x: 2, y: 1, steps: 1 },
        { x: 5, y: 3, orient: '/' },
      ],
    },

    // =========================================================================
    // LEVEL 5: Null Vent (Introduces Destructive Interference Suppression)
    // =========================================================================
    {
      id: 5,
      name: 'Null Vent',
      hint: 'Cyan Ø vents require equal waves arriving 180° out of phase to cancel to 0.00.',
      par: 3,
      width: 8,
      height: 6,
      build() {
        const g = makeGrid(8, 6);
        g[3][0] = S(DIR.E);
        g[3][1] = X('/', true); // splits E (0.71) and N (0.71, +90°)
        // Upper arm -> hits splitter at (4,1) sending 0.50 N (V_TOP) and 0.50 E (NULL)
        g[2][1] = P();
        g[1][1] = M('/', true);
        g[1][2] = H(0, 'h'); // tune to steps=2 (+180°) to cancel NULL!
        g[1][3] = P();
        g[1][4] = X('/', true);
        g[0][4] = V('amplify', { threshold: 0.45, label: 'TOP', id: 'v_top' });
        g[1][5] = V('cancel', { maxAmp: 0.14, requireWave: true, label: 'NULL', id: 'v_null' });
        // Lower arm -> hits splitter at (5,3) sending 0.50 E (V_AMP) and 0.50 N (NULL)
        g[3][2] = P();
        g[3][3] = P();
        g[3][4] = P();
        g[3][5] = X('\\'); // starts '\' (sends S stub + E), rotate to '/' (sends N + E)
        g[2][5] = P();
        g[3][6] = P();
        g[3][7] = V('amplify', { threshold: 0.45, label: 'EAST', id: 'v_amp' });
        g[4][5] = P();
        g[5][5] = W();
        g[0][2] = W();
        g[5][2] = W();
        g[5][3] = W();
        g[0][7] = W();
        return g;
      },
      solution: [
        { x: 5, y: 3, orient: '/' },
        { x: 2, y: 1, steps: 2 },
      ],
    },

    // =========================================================================
    // LEVEL 6: Obsidian Bridge (Orthogonal Crossover + Amp & Null)
    // =========================================================================
    {
      id: 6,
      name: 'Obsidian Bridge',
      hint: 'Brass crossover bridges keep horizontal and vertical waves completely isolated.',
      par: 4,
      width: 9,
      height: 6,
      build() {
        const g = makeGrid(9, 6);
        // Source East -> S1 (1,2)
        g[2][0] = S(DIR.E);
        g[2][1] = X('/', true);
        // Arm N: (1,1) -> (1,0) M('/') -> (2,0) H -> (3,0) -> (4,0) X('\') [splits E to V_TOP, S to Bridge]
        g[1][1] = P();
        g[0][1] = M('\\'); // needs '/'
        g[0][2] = H(2, 'h'); // starts +180°, tune to align cancellation!
        g[0][3] = P();
        g[0][4] = X('\\', true); // sends 0.50 E (V_TOP) & 0.50 S (through bridge to NULL)
        g[0][5] = P();
        g[0][6] = V('amplify', { threshold: 0.45, label: 'TOP', id: 'v_top' });
        g[1][4] = P();
        g[2][4] = B(); // Insulated bridge!
        g[3][4] = P();
        g[4][4] = V('cancel', { maxAmp: 0.14, requireWave: true, label: 'NULL', id: 'v_null' });

        // Arm E: (2,2) -> (3,2) -> (4,2)[BRIDGE] -> (5,2) X('\') -> E to AMP Vent (7,2), S to (5,4) M('/') -> W to NULL Vent (4,4)
        g[2][2] = P();
        g[2][3] = P();
        g[2][5] = X('/'); // needs '\' to send S + E
        g[2][6] = P();
        g[2][7] = V('amplify', { threshold: 0.45, label: 'AMP', id: 'v_amp' });
        g[3][5] = P();
        g[4][5] = M('\\'); // needs '/' to bend S->W into NULL
        g[5][5] = P();
        g[5][4] = W();
        g[1][5] = P();
        g[1][7] = W();
        g[4][1] = W();
        g[4][2] = W();
        g[5][7] = W();
        g[0][0] = W();
        return g;
      },
      solution: [
        { x: 1, y: 0, orient: '/' },
        { x: 2, y: 0, steps: 3 },
        { x: 5, y: 2, orient: '\\' },
        { x: 5, y: 4, orient: '/' },
      ],
    },

    // =========================================================================
    // LEVEL 7: Dual Caldera (Two Coherent Sources, Surge + Null)
    // =========================================================================
    {
      id: 7,
      name: 'Dual Caldera',
      hint: 'Two magma sources feed the chamber. Align both beams to ignite SURGE (≥ 1.30) and cancel NULL.',
      par: 7,
      width: 9,
      height: 6,
      build() {
        const g = makeGrid(9, 6);
        // Source 1 (phase 0°) at (0, 1) -> East
        g[1][0] = S(DIR.E, 0, 1.0);
        g[1][1] = P();
        g[1][2] = H(2, 'h'); // tune to align with S2 at SURGE!
        g[1][3] = X('\\', true); // E (trans 0.71) & S (refl 0.71 +90°)
        // East path -> Surge Vent (6,1) from West
        g[1][4] = P();
        g[1][5] = P();
        g[1][6] = V('amplify', { threshold: 1.3, label: 'SURGE', id: 'v_surge' });

        // Source 2 (phase 90°) at (0, 4) -> East
        g[4][0] = S(DIR.E, 1, 1.0);
        g[4][1] = P();
        g[4][2] = X('\\'); // needs '/' to send E + N
        // Lower branch goes E -> M('/') at (6,4) -> N into Surge Vent!
        g[4][3] = P();
        g[4][4] = P();
        g[4][5] = P();
        g[4][6] = M('\\'); // needs '/' to send N up to Surge Vent!
        g[3][6] = P();
        g[2][6] = P();

        // Cancel vent at (3,3) receiving S1's South branch (phase shifted at 3,2) and S2's branch via (2,3)
        g[2][3] = H(0, 'v'); // tune to cancel NULL vent!
        g[3][3] = V('cancel', { maxAmp: 0.14, requireWave: true, label: 'NULL', id: 'v_null' });
        g[3][2] = M('\\'); // needs '/' to bend N->E into (3,3) NULL!

        // Decorative stubs & basalt pillars
        g[5][6] = P();
        g[5][7] = W();
        g[1][8] = W();
        g[0][5] = W();
        g[5][1] = W();
        g[0][2] = W();
        g[2][8] = W();
        return g;
      },
      solution: [
        { x: 2, y: 1, steps: 0 },
        { x: 2, y: 4, orient: '/' },
        { x: 2, y: 3, orient: '/' },
        { x: 3, y: 2, steps: 2 },
        { x: 6, y: 4, orient: '/' },
      ],
    },

    // =========================================================================
    // LEVEL 8: Grand Resonance (Dual Sources + Bridge + Gate + 3 Vents)
    // =========================================================================
    {
      id: 8,
      name: 'Grand Resonance',
      hint: 'Shatter the cracked basalt seal with constructive amplitude (≥ 0.90), then balance all 3 vents.',
      par: 7,
      width: 10,
      height: 7,
      build() {
        const g = makeGrid(10, 7);
        // Source 1 at (0, 2) heading E
        g[2][0] = S(DIR.E, 0, 1.0);
        g[2][1] = X('/', true); // E + N
        // Upper arm -> (1,0) M('/') -> (2,0) H -> (3,0) -> (4,0) M('\') -> (4,1) -> (4,2)
        g[1][1] = P();
        g[0][1] = M('\\'); // needs '/'
        g[0][2] = H(0, 'h');
        g[0][3] = P();
        g[0][4] = M('\\', true);
        g[1][4] = P();
        // Lower arm -> (2,2) -> (3,2) -> (4,2) X('/')!
        g[2][2] = P();
        g[2][3] = P();
        g[2][4] = X('\\', true); // Combines both arms! S->E (+90°) and E->E (0°) into Gate!
        // Gate at (5,2) requires >= 0.90 to shatter open!
        g[2][5] = G(0.9);
        g[2][6] = X('/'); // needs '\' to send E -> V1 (AMP) and S -> Bridge -> V2 (NULL)
        g[2][7] = P();
        g[2][8] = P();
        g[2][9] = V('amplify', { threshold: 0.65, label: 'EAST', id: 'v_east' });

        // Vertical line down from (6,2) through Bridge (6,4) to Null Vent (6,5)
        g[3][6] = P();
        g[4][6] = B();
        g[5][6] = V('cancel', { maxAmp: 0.14, requireWave: true, label: 'NULL', id: 'v_null' });

        // Source 2 at (0, 4) heading E -> splits at (5,4) to cross bridge (6,4) -> V3 (CORE) and feed NULL!
        g[4][0] = S(DIR.E, 0, 1.0);
        g[4][1] = P();
        g[4][2] = H(3, 'h');
        g[4][3] = P();
        g[4][4] = P();
        g[4][5] = X('/'); // needs '\' to send E across bridge to (9,4) CORE, S to (5,5) -> (6,5) NULL!
        g[4][7] = P();
        g[4][8] = P();
        g[4][9] = V('amplify', { threshold: 0.65, label: 'CORE', id: 'v_core' });

        g[5][5] = M('/'); // needs '\' to bend S->E into NULL (6,5)!
        g[6][5] = P();
        g[6][4] = W();

        // Decorative stubs & basalt pillars
        g[0][7] = W();
        g[0][8] = W();
        g[6][1] = W();
        g[6][2] = W();
        g[6][8] = W();
        g[1][7] = P();
        g[0][6] = W();
        return g;
      },
      solution: [
        { x: 1, y: 0, orient: '/' },
        { x: 2, y: 0, steps: 2 },
        { x: 6, y: 2, orient: '\\' },
        { x: 2, y: 4, steps: 0 },
        { x: 5, y: 4, orient: '\\' },
        { x: 5, y: 5, orient: '\\' },
      ],
    },
  ];

  function cloneLevelGrid(level) {
    return level.grid ? level.grid.map((row) => row.map((t) => ({ ...t }))) : level.build();
  }

  function instantiateLevel(index) {
    const def = LEVELS[index];
    if (!def) return null;
    return {
      index,
      id: def.id,
      name: def.name,
      hint: def.hint,
      par: def.par,
      width: def.width,
      height: def.height,
      grid: def.build(),
      solution: def.solution.map((s) => ({ ...s })),
    };
  }

  function serializeGridState(grid) {
    const snap = [];
    for (let y = 0; y < grid.length; y++) {
      for (let x = 0; x < grid[y].length; x++) {
        const t = grid[y][x];
        if (t && (t.type === 'mirror' || t.type === 'splitter' || t.type === 'shifter') && !t.locked) {
          snap.push({ x, y, orient: t.orient, steps: t.steps });
        }
      }
    }
    return snap;
  }

  function restoreGridState(grid, snap) {
    for (const item of snap) {
      const t = grid[item.y] && grid[item.y][item.x];
      if (!t) continue;
      if (item.orient != null) t.orient = item.orient;
      if (item.steps != null) t.steps = item.steps;
    }
  }

  const Levels = {
    LEVELS,
    count: LEVELS.length,
    instantiateLevel,
    cloneLevelGrid,
    serializeGridState,
    restoreGridState,
    applyMoves,
  };

  root.MI = root.MI || {};
  root.MI.Levels = Levels;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Levels;
  }
})(typeof window !== 'undefined' ? window : globalThis);
