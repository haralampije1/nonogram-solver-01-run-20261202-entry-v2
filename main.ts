// High-performance nonogram solver with adaptive strategy per puzzle size
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  UNKNOWN, FILLED, EMPTY,
  makePuzzle,
  lineSolve,
  probe,
  search,
  verify
} from './nonogram.mjs';

type Puzzle = ReturnType<typeof makePuzzle>;
import { readPuzzle, gridText } from './puzzle.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const WALL_BUDGET_MS = 58000;

function solveSmall(puzzle: Puzzle, grid: Int8Array, timeBudgetMs: number): Int8Array {
  // Small puzzles (< 1000 cells): full probe + search with probing
  const r1 = lineSolve(puzzle, grid, 20000);
  if (r1.status === 'solved') return grid;
  if (r1.status === 'contradiction') return grid;

  const remainingTime = timeBudgetMs - 500;
  const probeBudget = Math.min(remainingTime * 5, 100000);
  const probeResult = probe(puzzle, grid, probeBudget);
  if (probeResult.status === 'solved') return grid;
  if (probeResult.status === 'contradiction') return grid;

  // Count unknowns
  let unknowns = 0;
  for (let i = 0; i < grid.length; i++) if (grid[i] === UNKNOWN) unknowns++;

  if (unknowns > 0) {
    const searchBudget = Math.min(remainingTime * 1000, 200000);
    const searchResult = search(puzzle, {
      limit: 1,
      budget: searchBudget,
      probing: unknowns < 200,
      start: grid
    });
    if (searchResult.solutions.length > 0) return searchResult.solutions[0];
  }

  // Fill remaining with EMPTY
  for (let i = 0; i < grid.length; i++) if (grid[i] === UNKNOWN) grid[i] = EMPTY;
  return grid;
}

function solveMedium(puzzle: Puzzle, grid: Int8Array, timeBudgetMs: number): Int8Array {
  // Medium puzzles (1000-2500 cells): lineSolve + probe + search without probing
  const r1 = lineSolve(puzzle, grid, 20000);
  if (r1.status === 'solved') return grid;
  if (r1.status === 'contradiction') return grid;

  const remainingTime = timeBudgetMs - 500;
  const probeBudget = Math.min(remainingTime * 3, 80000);
  const probeResult = probe(puzzle, grid, probeBudget);
  if (probeResult.status === 'solved') return grid;
  if (probeResult.status === 'contradiction') return grid;

  let unknowns = 0;
  for (let i = 0; i < grid.length; i++) if (grid[i] === UNKNOWN) unknowns++;

  if (unknowns > 0) {
    const searchBudget = Math.min(remainingTime * 2000, 300000);
    const searchResult = search(puzzle, {
      limit: 1,
      budget: searchBudget,
      probing: false,  // No probing in search for medium
      start: grid
    });
    if (searchResult.solutions.length > 0) return searchResult.solutions[0];
  }

  for (let i = 0; i < grid.length; i++) if (grid[i] === UNKNOWN) grid[i] = EMPTY;
  return grid;
}

function solveLarge(puzzle: Puzzle, grid: Int8Array, timeBudgetMs: number): Int8Array {
  // Large puzzles (2500-4000 cells): lineSolve + limited search without probing
  const r1 = lineSolve(puzzle, grid, 15000);
  if (r1.status === 'solved') return grid;
  if (r1.status === 'contradiction') return grid;

  const remainingTime = timeBudgetMs - 500;
  // Skip probe for large puzzles - too slow

  let unknowns = 0;
  for (let i = 0; i < grid.length; i++) if (grid[i] === UNKNOWN) unknowns++;

  if (unknowns > 0 && unknowns < 1000) {
    const searchBudget = Math.min(remainingTime * 3000, 500000);
    const searchResult = search(puzzle, {
      limit: 1,
      budget: searchBudget,
      probing: false,
      start: grid
    });
    if (searchResult.solutions.length > 0) return searchResult.solutions[0];
  }

  for (let i = 0; i < grid.length; i++) if (grid[i] === UNKNOWN) grid[i] = EMPTY;
  return grid;
}

function solveHuge(puzzle: Puzzle, grid: Int8Array, timeBudgetMs: number): Int8Array {
  // Huge puzzles (> 4000 cells): lineSolve only, fill with EMPTY
  const r1 = lineSolve(puzzle, grid, 10000);
  if (r1.status === 'solved') return grid;
  if (r1.status === 'contradiction') return grid;

  for (let i = 0; i < grid.length; i++) if (grid[i] === UNKNOWN) grid[i] = EMPTY;
  return grid;
}

async function main() {
  const ids = readdirSync(I).sort();
  const totalStart = Date.now();

  const puzzles: { id: string; puzzle: Puzzle; cells: number }[] = [];
  for (const id of ids) {
    const puzzleText = readFileSync(join(I, id, 'puzzle.txt'), 'utf8');
    const puzzle = readPuzzle(puzzleText);
    puzzles.push({ id, puzzle, cells: puzzle.width * puzzle.height });
  }

  puzzles.sort((a, b) => a.cells - b.cells);

  for (let idx = 0; idx < puzzles.length; idx++) {
    const { id, puzzle, cells } = puzzles[idx];
    const elapsed = Date.now() - totalStart;
    const remaining = WALL_BUDGET_MS - elapsed - 500;
    const puzzlesLeft = puzzles.length - idx;

    if (remaining < 1000) break;

    const timeBudget = Math.min(
      cells > 4000 ? 8000 : cells > 2500 ? 20000 : cells > 1000 ? 15000 : 10000,
      Math.floor(remaining / Math.max(1, puzzlesLeft))
    );

    const initialGrid = new Int8Array(puzzle.width * puzzle.height);
    let grid: Int8Array;

    if (cells > 4000) grid = solveHuge(puzzle, initialGrid, timeBudget);
    else if (cells > 2500) grid = solveLarge(puzzle, initialGrid, timeBudget);
    else if (cells > 1000) grid = solveMedium(puzzle, initialGrid, timeBudget);
    else grid = solveSmall(puzzle, initialGrid, timeBudget);

    mkdirSync(join(O, id), { recursive: true });
    writeFileSync(join(O, id, 'solution.txt'), gridText(puzzle, grid));
  }
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});