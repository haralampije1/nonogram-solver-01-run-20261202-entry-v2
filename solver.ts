// High-performance nonogram solver with VSIDS + CDCL for huge puzzles
import {
  UNKNOWN, FILLED, EMPTY,
  makePuzzle,
  lineSolve,
  verify
} from './nonogram.mjs';

type Puzzle = ReturnType<typeof makePuzzle>;

interface TrailEntry {
  cell: number;
  value: number;
  decisionLevel: number;
}

export function solveHugeWithVSIDS(puzzle: Puzzle, initialGrid: Int8Array, timeBudgetMs: number): Int8Array {
  const { width: W, height: H } = puzzle;
  const totalCells = W * H;
  const startTime = Date.now();

  function checkTime(): boolean {
    return Date.now() - startTime < timeBudgetMs;
  }

  // VSIDS activity scores
  const activity = new Float64Array(totalCells);

  // Trail of assignments
  const trail: TrailEntry[] = [];
  const decisionLevels: number[] = [0];

  // Current assignment
  const grid = initialGrid.slice();

  let currentDecisionLevel = 0;
  let conflicts = 0;
  let restarts = 0;

  // Pre-compute line constraints for fast checking
  const lineConstraints: {cells: number[], clue: number[]}[] = [];
  for (let y = 0; y < H; y++) {
    const cells: number[] = [];
    for (let x = 0; x < W; x++) cells.push(y * W + x);
    lineConstraints.push({cells, clue: puzzle.rows[y]});
  }
  for (let x = 0; x < W; x++) {
    const cells: number[] = [];
    for (let y = 0; y < H; y++) cells.push(y * W + x);
    lineConstraints.push({cells, clue: puzzle.cols[x]});
  }

  function bumpActivity(cell: number): void {
    activity[cell] += 1;
  }

  function decayActivity(): void {
    for (let i = 0; i < totalCells; i++) activity[i] *= 0.95;
  }

  function pickBranchVar(): number {
    // VSIDS: pick unknown with highest activity
    let best = -1;
    let bestScore = -1;
    for (let i = 0; i < totalCells; i++) {
      if (grid[i] === UNKNOWN) {
        const score = activity[i];
        if (score > bestScore) {
          bestScore = score;
          best = i;
        }
      }
    }
    // Fallback: MRV
    if (best === -1 || bestScore === 0) {
      let minUnknowns = Infinity;
      let bestCell = -1;
      for (const lc of lineConstraints) {
        let unknowns = 0;
        let first = -1;
        for (const c of lc.cells) {
          if (grid[c] === UNKNOWN) {
            unknowns++;
            if (first < 0) first = c;
          }
        }
        if (unknowns > 0 && unknowns < minUnknowns) {
          minUnknowns = unknowns;
          bestCell = first;
        }
      }
      return bestCell;
    }
    return best;
  }

  function assign(cell: number, value: number, implied: boolean): boolean {
    if (grid[cell] !== UNKNOWN) return grid[cell] === value;
    grid[cell] = value;
    trail.push({ cell, value, decisionLevel: currentDecisionLevel });
    return true;
  }

  function undo(trailSize: number): void {
    while (trail.length > trailSize) {
      const entry = trail.pop()!;
      grid[entry.cell] = UNKNOWN;
    }
  }

  function propagate(workBudget: number): 'solved' | 'contradiction' | 'stuck' {
    const result = lineSolve(puzzle, grid, workBudget);
    if (result.status === 'solved') return 'solved';
    if (result.status === 'contradiction') return 'contradiction';
    return 'stuck';
  }

  // Initial propagation
  if (!checkTime()) return fillEmpty(grid);
  const initProp = propagate(10000);
  if (initProp === 'solved') return grid;
  if (initProp === 'contradiction') return fillEmpty(grid);

  // CDCL main loop
  const baseRestartInterval = 50;
  let restartInterval = baseRestartInterval;
  let conflictsSinceRestart = 0;

  while (checkTime()) {
    // Restart strategy
    if (conflictsSinceRestart >= restartInterval) {
      restarts++;
      conflictsSinceRestart = 0;
      restartInterval = Math.min(restartInterval * 1.5, 2000);
      decayActivity();

      // Restart: undo all decisions
      const level0Start = decisionLevels[0];
      undo(level0Start);
      currentDecisionLevel = 0;
      decisionLevels.length = 1;
      decisionLevels[0] = trail.length;

      // Re-propagate
      const prop = propagate(5000);
      if (prop === 'solved') return grid;
      if (prop === 'contradiction') break;
    }

    // Check if solved
    let allAssigned = true;
    for (let i = 0; i < totalCells; i++) {
      if (grid[i] === UNKNOWN) { allAssigned = false; break; }
    }
    if (allAssigned && verify(puzzle, grid)) return grid;

    // Pick branch variable
    const varIdx = pickBranchVar();
    if (varIdx === -1) {
      if (verify(puzzle, grid)) return grid;
      break;
    }

    // Try both values
    let valueAssigned = false;
    for (const value of [FILLED, EMPTY]) {
      if (!checkTime()) break;

      const trailSize = trail.length;
      currentDecisionLevel++;
      decisionLevels.push(trail.length);

      if (!assign(varIdx, value, false)) {
        currentDecisionLevel--;
        decisionLevels.pop();
        continue;
      }

      const prop = propagate(5000);

      if (prop === 'solved') return grid;

      if (prop === 'contradiction') {
        conflicts++;
        conflictsSinceRestart++;
        bumpActivity(varIdx);

        // Backtrack to previous level
        const backtrackLevel = Math.max(0, currentDecisionLevel - 1);
        const targetSize = decisionLevels[backtrackLevel];
        undo(targetSize);
        currentDecisionLevel = backtrackLevel;
        decisionLevels.length = backtrackLevel + 1;
        continue;
      }

      valueAssigned = true;
      break;
    }

    if (!valueAssigned) {
      // Both values failed - backtrack further
      if (currentDecisionLevel === 0) break;
      currentDecisionLevel--;
      decisionLevels.pop();
      const trailSize = decisionLevels[currentDecisionLevel];
      undo(trailSize);
    }
  }

  return fillEmpty(grid);
}

function fillEmpty(grid: Int8Array): Int8Array {
  for (let i = 0; i < grid.length; i++) if (grid[i] === UNKNOWN) grid[i] = EMPTY;
  return grid;
}