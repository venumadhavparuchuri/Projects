// Maze and obstacle generators. Each returns a fresh grid array.
// Generators that build corridors assume odd row/column counts, with
// passages on odd coordinates and walls on even ones.

import { CELL } from './algorithms.js';

const rand = (n) => Math.floor(Math.random() * n);

function borderedGrid(rows, cols) {
  const grid = new Array(rows * cols).fill(CELL.EMPTY);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (r === 0 || c === 0 || r === rows - 1 || c === cols - 1) grid[r * cols + c] = CELL.WALL;
    }
  }
  return grid;
}

// Recursive division: split each chamber with a wall that has one gap.
export function recursiveDivision(rows, cols) {
  const grid = borderedGrid(rows, cols);

  function divide(r0, c0, r1, c1) {
    const height = r1 - r0;
    const width = c1 - c0;
    if (height < 2 || width < 2) return;
    const horizontal = height > width ? true : width > height ? false : Math.random() < 0.5;

    if (horizontal) {
      const wr = r0 + 1 + 2 * rand(height / 2); // even row
      const gap = c0 + 2 * rand(width / 2 + 1); // odd column
      for (let c = c0; c <= c1; c++) if (c !== gap) grid[wr * cols + c] = CELL.WALL;
      divide(r0, c0, wr - 1, c1);
      divide(wr + 1, c0, r1, c1);
    } else {
      const wc = c0 + 1 + 2 * rand(width / 2); // even column
      const gap = r0 + 2 * rand(height / 2 + 1); // odd row
      for (let r = r0; r <= r1; r++) if (r !== gap) grid[r * cols + wc] = CELL.WALL;
      divide(r0, c0, r1, wc - 1);
      divide(r0, wc + 1, r1, c1);
    }
  }

  divide(1, 1, rows - 2, cols - 2);
  return grid;
}

// Randomised depth-first "backtracker" carving, then a few walls knocked out
// so there are loops and the algorithms have real choices to make.
export function backtracker(rows, cols, loopiness = 0.08) {
  const grid = new Array(rows * cols).fill(CELL.WALL);
  const idx = (r, c) => r * cols + c;
  const stack = [[1, 1]];
  grid[idx(1, 1)] = CELL.EMPTY;

  while (stack.length) {
    const [r, c] = stack[stack.length - 1];
    const options = [
      [r - 2, c],
      [r + 2, c],
      [r, c - 2],
      [r, c + 2],
    ].filter(
      ([nr, nc]) => nr > 0 && nc > 0 && nr < rows - 1 && nc < cols - 1 && grid[idx(nr, nc)] === CELL.WALL
    );
    if (!options.length) {
      stack.pop();
      continue;
    }
    const [nr, nc] = options[rand(options.length)];
    grid[idx((r + nr) / 2, (c + nc) / 2)] = CELL.EMPTY;
    grid[idx(nr, nc)] = CELL.EMPTY;
    stack.push([nr, nc]);
  }

  for (let r = 1; r < rows - 1; r++) {
    for (let c = 1; c < cols - 1; c++) {
      const between = (r % 2 === 1) !== (c % 2 === 1); // a wall between two passages
      if (between && grid[idx(r, c)] === CELL.WALL && Math.random() < loopiness) {
        grid[idx(r, c)] = CELL.EMPTY;
      }
    }
  }
  return grid;
}

export function scatter(rows, cols, type, density) {
  return Array.from({ length: rows * cols }, () => (Math.random() < density ? type : CELL.EMPTY));
}

export const MAZES = {
  division: { name: 'Recursive division', make: (r, c) => recursiveDivision(r, c) },
  backtracker: { name: 'Backtracker maze', make: (r, c) => backtracker(r, c) },
  walls: { name: 'Random walls', make: (r, c) => scatter(r, c, CELL.WALL, 0.28) },
  weights: { name: 'Random weights', make: (r, c) => scatter(r, c, CELL.WEIGHT, 0.3) },
};
