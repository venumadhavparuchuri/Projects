import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALGORITHMS, CELL, pathCost } from '../src/algorithms.js';
import { backtracker, recursiveDivision } from '../src/mazes.js';

const ROWS = 23;
const COLS = 51;
const START = 11 * COLS + 11;
const END = 11 * COLS + 39;

function isValidPath(grid, path, start, end) {
  if (path[0] !== start || path[path.length - 1] !== end) return false;
  for (let k = 1; k < path.length; k++) {
    const a = path[k - 1];
    const b = path[k];
    const adjacent =
      (Math.abs(a - b) === 1 && Math.floor(a / COLS) === Math.floor(b / COLS)) || Math.abs(a - b) === COLS;
    if (!adjacent || grid[b] === CELL.WALL) return false;
  }
  return true;
}

test('every algorithm finds a valid path on an empty grid', () => {
  const grid = new Array(ROWS * COLS).fill(CELL.EMPTY);
  for (const [key, algo] of Object.entries(ALGORITHMS)) {
    const { path } = algo.fn(grid, ROWS, COLS, START, END);
    assert.ok(isValidPath(grid, path, START, END), key);
  }
});

test('shortest-path algorithms agree on cost with weights', () => {
  for (let trial = 0; trial < 25; trial++) {
    const grid = Array.from({ length: ROWS * COLS }, () => {
      const r = Math.random();
      return r < 0.2 ? CELL.WALL : r < 0.45 ? CELL.WEIGHT : CELL.EMPTY;
    });
    grid[START] = grid[END] = CELL.EMPTY;
    const a = ALGORITHMS.astar.fn(grid, ROWS, COLS, START, END);
    const d = ALGORITHMS.dijkstra.fn(grid, ROWS, COLS, START, END);
    assert.equal(a.path.length > 0, d.path.length > 0);
    if (d.path.length) {
      assert.ok(isValidPath(grid, a.path, START, END));
      assert.equal(pathCost(grid, a.path), pathCost(grid, d.path));
      assert.ok(a.visited.length <= d.visited.length, 'A* should not explore more than Dijkstra');
    }
  }
});

test('BFS finds the fewest steps on an unweighted grid', () => {
  const grid = new Array(ROWS * COLS).fill(CELL.EMPTY);
  const { path } = ALGORITHMS.bfs.fn(grid, ROWS, COLS, START, END);
  assert.equal(path.length - 1, 28);
});

test('unreachable target returns an empty path', () => {
  const grid = new Array(ROWS * COLS).fill(CELL.EMPTY);
  for (let r = 0; r < ROWS; r++) grid[r * COLS + 25] = CELL.WALL;
  for (const algo of Object.values(ALGORITHMS)) {
    assert.deepEqual(algo.fn(grid, ROWS, COLS, START, END).path, []);
  }
});

test('generated mazes keep start and target connected', () => {
  for (let trial = 0; trial < 20; trial++) {
    for (const make of [recursiveDivision, backtracker]) {
      const grid = make(ROWS, COLS);
      assert.equal(grid[START], CELL.EMPTY);
      assert.equal(grid[END], CELL.EMPTY);
      assert.ok(ALGORITHMS.bfs.fn(grid, ROWS, COLS, START, END).path.length > 0);
    }
  }
});
