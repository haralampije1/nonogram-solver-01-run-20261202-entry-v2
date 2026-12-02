// Fast nonogram solver - LINE SOLVE ONLY for large puzzles
import {
  UNKNOWN, FILLED, EMPTY,
  makePuzzle,
  lineSolve,
  probe,
  search,
  verify,
  Puzzle
} from './nonogram.mjs';

export function solvePuzzle(
  puzzle: Puzzle,
  initialGrid: Int8Array,
  timeBudgetMs: number
): Int8Array {
  const { width: W, height: H } = puzzle;
  const totalCells = W * H;
  const startTime = Date.now();
  const isLarge = totalCells > 2500;

  function checkTime(): boolean {
    return Date.now() - startTime < timeBudgetMs;
  }

  // Phase 1: Line solving to fixed point (very fast, limited budget)
  let grid = initialGrid.slice();
  if (!checkTime()) return fillEmpty(grid);
  const r1 = lineSolve(puzzle, grid, isLarge ? 2000 : 5000);
  if (r1.status === 'solved') return grid;
  if (r1.status === 'contradiction') return fillEmpty(grid);

  // Phase 2: Probing - ONLY for small puzzles
  if (!isLarge && checkTime()) {
    const probeBudget = 5000;
    const probeResult = probe(puzzle, grid, probeBudget);
    if (probeResult.status === 'solved') return grid;
    if (probeResult.status === 'contradiction') return fillEmpty(grid);
  }

  // Count unknowns
  let unknowns = 0;
  for (let i = 0; i < grid.length; i++) if (grid[i] === UNKNOWN) unknowns++;

  // Phase 3: Search - ONLY for very small puzzles with few unknowns
  if (checkTime() && unknowns > 0 && totalCells < 800 && unknowns < 30) {
    const searchResult = search(puzzle, {
      limit: 1,
      budget: 3000,
      probing: false,
      start: grid
    });

    if (searchResult.solutions.length > 0) {
      return searchResult.solutions[0];
    }
  }

  // Phase 4: Best effort - fill unknowns with EMPTY
  return fillEmpty(grid);
}

function fillEmpty(grid: Int8Array): Int8Array {
  for (let i = 0; i < grid.length; i++) {
    if (grid[i] === UNKNOWN) grid[i] = EMPTY;
  }
  return grid;
}