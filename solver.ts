// Random probing + search for huge puzzles
import {
  UNKNOWN, FILLED, EMPTY,
  makePuzzle,
  lineSolve,
  verify,
  Puzzle
} from './nonogram.mjs';

type Puzzle = ReturnType<typeof makePuzzle>;

export function solveHugeWithRandomProbing(puzzle: Puzzle, initialGrid: Int8Array, timeBudgetMs: number): Int8Array {
  const { width: W, height: H } = puzzle;
  const totalCells = W * H;
  const startTime = Date.now();

  function checkTime(): boolean {
    return Date.now() - startTime < timeBudgetMs;
  }

  let grid = initialGrid.slice();

  // Initial line solve
  if (!checkTime()) return fillEmpty(grid);
  const r1 = lineSolve(puzzle, grid, 10000);
  if (r1.status === 'solved') return grid;
  if (r1.status === 'contradiction') return fillEmpty(grid);

  // Random probing: pick random unknown cells and try both values
  const maxProbes = 50;
  let probes = 0;

  while (checkTime() && probes < maxProbes) {
    // Find unknown cells
    const unknowns: number[] = [];
    for (let i = 0; i < grid.length; i++) {
      if (grid[i] === UNKNOWN) unknowns.push(i);
    }
    if (unknowns.length === 0) break;

    // Pick a random unknown cell
    const cell = unknowns[Math.floor(Math.random() * unknowns.length)];

    // Try FILLED
    const gridFilled = grid.slice();
    gridFilled[cell] = FILLED;
    const rFilled = lineSolve(puzzle, gridFilled, 5000);
    if (rFilled.status === 'solved') return gridFilled;

    // Try EMPTY
    const gridEmpty = grid.slice();
    gridEmpty[cell] = EMPTY;
    const rEmpty = lineSolve(puzzle, gridEmpty, 5000);
    if (rEmpty.status === 'solved') return gridEmpty;

    // If one contradicts, the other is forced
    if (rFilled.status === 'contradiction' && rEmpty.status !== 'contradiction') {
      grid[cell] = EMPTY;
      // Propagate
      const prop = lineSolve(puzzle, grid, 5000);
      if (prop.status === 'solved') return grid;
      if (prop.status === 'contradiction') return fillEmpty(grid);
    } else if (rEmpty.status === 'contradiction' && rFilled.status !== 'contradiction') {
      grid[cell] = FILLED;
      const prop = lineSolve(puzzle, grid, 5000);
      if (prop.status === 'solved') return grid;
      if (prop.status === 'contradiction') return fillEmpty(grid);
    }

    probes++;
  }

  // Final line solve
  if (checkTime()) {
    const finalProp = lineSolve(puzzle, grid, 10000);
    if (finalProp.status === 'solved') return grid;
    if (finalProp.status === 'contradiction') return fillEmpty(grid);
  }

  return fillEmpty(grid);
}

function fillEmpty(grid: Int8Array): Int8Array {
  for (let i = 0; i < grid.length; i++) if (grid[i] === UNKNOWN) grid[i] = EMPTY;
  return grid;
}