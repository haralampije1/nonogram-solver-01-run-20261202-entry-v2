// make.fun's own line-guess 1.0.0, nonogram-solver-01's house baseline: a line solver with shallow backtracking,
// derived from nonogram-solver 2.0.0 (Apache-2.0, Thomas Rosenau; NOTICE). strategy.mjs is that package's strategy:
// line solving to a fixed point, then at most 100 single guesses, in order, none nested. A puzzle it does not solve is
// answered with its partial grid, the unknown cells empty: a valid answer that earns nothing.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gridText, readPuzzle } from './puzzle.mjs';
import { solveHouse } from './strategy.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
for (const id of readdirSync(I).sort()) {
  const puzzle = readPuzzle(readFileSync(join(I, id, 'puzzle.txt'), 'utf8'));
  const { grid } = solveHouse(puzzle);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), gridText(puzzle, grid));
}
