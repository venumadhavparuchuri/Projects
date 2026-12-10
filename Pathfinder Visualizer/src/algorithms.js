// Pathfinding algorithms on a flat grid.
//
// The grid is an array of cell types (see CELL). Each algorithm returns
//   { visited: number[], path: number[] }
// where `visited` is the order in which cells were explored and `path` is the
// route from start to end (empty if no route exists).

export const CELL = { EMPTY: 0, WALL: 1, WEIGHT: 2 };
export const WEIGHT_COST = 5;

export function cost(grid, i) {
  return grid[i] === CELL.WEIGHT ? WEIGHT_COST : 1;
}

function neighbors(i, rows, cols) {
  const r = Math.floor(i / cols);
  const c = i % cols;
  const out = [];
  if (r > 0) out.push(i - cols); // up
  if (c < cols - 1) out.push(i + 1); // right
  if (r < rows - 1) out.push(i + cols); // down
  if (c > 0) out.push(i - 1); // left
  return out;
}

function manhattan(a, b, cols) {
  return (
    Math.abs(Math.floor(a / cols) - Math.floor(b / cols)) +
    Math.abs((a % cols) - (b % cols))
  );
}

function reconstruct(prev, end) {
  const path = [];
  for (let at = end; at !== -1; at = prev[at]) path.push(at);
  return path.reverse();
}

// Small binary min-heap. Ties are broken by insertion order so runs are
// deterministic and the animation looks the same every time.
class MinHeap {
  constructor() {
    this.items = [];
    this.counter = 0;
  }
  get size() {
    return this.items.length;
  }
  push(value, priority) {
    const node = { value, priority, order: this.counter++ };
    const a = this.items;
    a.push(node);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.less(a[p], a[i])) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop() {
    const a = this.items;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && this.less(a[l], a[m])) m = l;
        if (r < a.length && this.less(a[r], a[m])) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
  less(x, y) {
    return x.priority < y.priority || (x.priority === y.priority && x.order < y.order);
  }
}

// Shared best-first search: Dijkstra (h = 0), A* (g + h) and Greedy (h only).
function bestFirst(grid, rows, cols, start, end, mode) {
  const n = rows * cols;
  const dist = new Float64Array(n).fill(Infinity);
  const prev = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);
  const visited = [];
  const heap = new MinHeap();
  const h = (i) => (mode === 'dijkstra' ? 0 : manhattan(i, end, cols));

  dist[start] = 0;
  heap.push(start, h(start));

  while (heap.size) {
    const { value: u } = heap.pop();
    if (closed[u]) continue;
    closed[u] = 1;
    visited.push(u);
    if (u === end) return { visited, path: reconstruct(prev, end) };

    for (const v of neighbors(u, rows, cols)) {
      if (grid[v] === CELL.WALL || closed[v]) continue;
      const g = dist[u] + cost(grid, v);
      if (mode === 'greedy') {
        if (prev[v] !== -1 || v === start) continue; // first discovery wins
        dist[v] = g;
        prev[v] = u;
        heap.push(v, h(v));
      } else if (g < dist[v]) {
        dist[v] = g;
        prev[v] = u;
        heap.push(v, g + h(v));
      }
    }
  }
  return { visited, path: [] };
}

export function dijkstra(grid, rows, cols, start, end) {
  return bestFirst(grid, rows, cols, start, end, 'dijkstra');
}

export function astar(grid, rows, cols, start, end) {
  return bestFirst(grid, rows, cols, start, end, 'astar');
}

export function greedy(grid, rows, cols, start, end) {
  return bestFirst(grid, rows, cols, start, end, 'greedy');
}

export function bfs(grid, rows, cols, start, end) {
  const prev = new Int32Array(rows * cols).fill(-1);
  const seen = new Uint8Array(rows * cols);
  const visited = [];
  const queue = [start];
  seen[start] = 1;
  for (let head = 0; head < queue.length; head++) {
    const u = queue[head];
    visited.push(u);
    if (u === end) return { visited, path: reconstruct(prev, end) };
    for (const v of neighbors(u, rows, cols)) {
      if (seen[v] || grid[v] === CELL.WALL) continue;
      seen[v] = 1;
      prev[v] = u;
      queue.push(v);
    }
  }
  return { visited, path: [] };
}

export function dfs(grid, rows, cols, start, end) {
  const prev = new Int32Array(rows * cols).fill(-1);
  const seen = new Uint8Array(rows * cols);
  const visited = [];
  const stack = [start];
  while (stack.length) {
    const u = stack.pop();
    if (seen[u]) continue;
    seen[u] = 1;
    visited.push(u);
    if (u === end) return { visited, path: reconstruct(prev, end) };
    // Push in reverse so the search prefers up, right, down, left.
    const ns = neighbors(u, rows, cols);
    for (let k = ns.length - 1; k >= 0; k--) {
      const v = ns[k];
      if (seen[v] || grid[v] === CELL.WALL) continue;
      prev[v] = u;
      stack.push(v);
    }
  }
  return { visited, path: [] };
}

export function pathCost(grid, path) {
  let total = 0;
  for (let k = 1; k < path.length; k++) total += cost(grid, path[k]);
  return total;
}

export const ALGORITHMS = {
  astar: {
    name: 'A* Search',
    fn: astar,
    weighted: true,
    shortest: true,
    blurb: 'Uses distance travelled plus a Manhattan-distance guess to the goal. Weighted, and guarantees the shortest path.',
  },
  dijkstra: {
    name: "Dijkstra's",
    fn: dijkstra,
    weighted: true,
    shortest: true,
    blurb: 'The father of pathfinding: expands outward in order of distance. Weighted, and guarantees the shortest path.',
  },
  greedy: {
    name: 'Greedy Best-First',
    fn: greedy,
    weighted: true,
    shortest: false,
    blurb: 'Rushes toward the goal using only the heuristic. Fast, but does not guarantee the shortest path.',
  },
  bfs: {
    name: 'Breadth-First',
    fn: bfs,
    weighted: false,
    shortest: true,
    blurb: 'Explores in rings, layer by layer. Unweighted: shortest by step count, but ignores weights.',
  },
  dfs: {
    name: 'Depth-First',
    fn: dfs,
    weighted: false,
    shortest: false,
    blurb: 'Dives as deep as it can before backtracking. Unweighted, and usually finds a very long path.',
  },
};
