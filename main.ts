// High-performance nonogram solver - limited probe then search for huge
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
import { readPuzzle, gridText } from './puzzle.mjs';

type Puzzle = ReturnType<typeof makePuzzle>;

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const WALL_BUDGET_MS = 58000;

function solvePuzzle(puzzle: Puzzle, grid: Int8Array, timeBudgetMs: number, cells: number): Int8Array {
  const isSmall = cells < 1000;
  const isMedium = cells >= 1000 && cells < 2500;
  const isLarge = cells >= 2500 && cells < 4000;
  const isHuge = cells >= 4000;

  // Phase 1: Line solving
  const lineBudget = isHuge ? 10000 : isLarge ? 15000 : 20000;
  const r1 = lineSolve(puzzle, grid, lineBudget);
  if (r1.status === 'solved') return grid;
  if (r1.status === 'contradiction') return fillEmpty(grid);

  // Phase 2: Probing - limited for huge
  if (isHuge) {
    const probeResult = probe(puzzle, grid, 20000);
    if (probeResult.status === 'solved') return grid;
    if (probeResult.status === 'contradiction') return fillEmpty(grid);
  } else {
    const probeBudget = isLarge ? 30000 : isMedium ? 80000 : 100000;
    const probeResult = probe(puzzle, grid, probeBudget);
    if (probeResult.status === 'solved') return grid;
    if (probeResult.status === 'contradiction') return fillEmpty(grid);
  }

  // Count unknowns
  let unknowns = 0;
  for (let i = 0; i < grid.length; i++) if (grid[i] === UNKNOWN) unknowns++;

  // Phase 3: Search
  if (unknowns > 0) {
    if (isHuge) {
      // Moderate search budget for huge
      const searchResult = search(puzzle, {
        limit: 1,
        budget: 500000,
        probing: false,
        start: grid
      });
      if (searchResult.solutions.length > 0) return searchResult.solutions[0];
    } else if (isLarge) {
      const searchResult = search(puzzle, {
        limit: 1,
        budget: 400000,
        probing: false,
        start: grid
      });
      if (searchResult.solutions.length > 0) return searchResult.solutions[0];
    } else if (isMedium) {
      const searchResult = search(puzzle, {
        limit: 1,
        budget: 300000,
        probing: false,
        start: grid
      });
      if (searchResult.solutions.length > 0) return searchResult.solutions[0];
    } else {
      const useProbing = unknowns < 200;
      const searchResult = search(puzzle, {
        limit: 1,
        budget: useProbing ? 150000 : 200000,
        probing: useProbing,
        start: grid
      });
      if (searchResult.solutions.length > 0) return searchResult.solutions[0];
    }
  }

  return fillEmpty(grid);
}

function fillEmpty(grid: Int8Array): Int8Array {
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

  // Small first (they solve fast), huge last with remaining time
  puzzles.sort((a, b) => a.cells - b.cells);

  for (let idx = 0; idx < puzzles.length; idx++) {
    const { id, puzzle, cells } = puzzles[idx];
    const elapsed = Date.now() - totalStart;
    const remaining = WALL_BUDGET_MS - elapsed - 500;
    const puzzlesLeft = puzzles.length - idx;

    if (remaining < 1000) break;

    let timeBudget: number;
    if (cells > 4000) timeBudget = 15000;
    else if (cells > 2500) timeBudget = 20000;
    else if (cells > 1000) timeBudget = 18000;
    else timeBudget = 12000;

    timeBudget = Math.min(timeBudget, Math.floor(remaining / Math.max(1, puzzlesLeft)));

    const initialGrid = new Int8Array(puzzle.width * puzzle.height);
    const grid = solvePuzzle(puzzle, initialGrid, timeBudget, cells);

    mkdirSync(join(O, id), { recursive: true });
    writeFileSync(join(O, id, 'solution.txt'), gridText(puzzle, grid));
  }
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});