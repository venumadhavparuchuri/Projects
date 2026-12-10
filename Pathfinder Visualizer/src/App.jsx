import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ALGORITHMS, CELL, WEIGHT_COST, pathCost } from './algorithms.js';
import { MAZES } from './mazes.js';

const SPEEDS = { fast: 6, medium: 18, slow: 45 }; // ms per explored cell
const PATH_STEP = 28; // ms per path cell

// Odd dimensions so maze corridors line up. Narrow screens get a taller grid.
function initialDims() {
  if (typeof window !== 'undefined' && window.innerWidth < 720) return { rows: 25, cols: 19 };
  return { rows: 23, cols: 51 };
}

function defaultEndpoints(rows, cols) {
  const r = (rows >> 1) | 1;
  const c = Math.floor(cols / 5) | 1;
  return { start: r * cols + c, end: r * cols + (cols - 1 - c) };
}

function run(algoKey, grid, rows, cols, start, end) {
  const t0 = performance.now();
  const { visited, path } = ALGORITHMS[algoKey].fn(grid, rows, cols, start, end);
  const ms = performance.now() - t0;
  return { algo: algoKey, visited, path, ms, cost: path.length ? pathCost(grid, path) : null };
}

export default function App() {
  const [{ rows, cols }] = useState(initialDims);
  const endpoints = useMemo(() => defaultEndpoints(rows, cols), [rows, cols]);

  const [grid, setGrid] = useState(() => new Array(rows * cols).fill(CELL.EMPTY));
  const [start, setStart] = useState(endpoints.start);
  const [end, setEnd] = useState(endpoints.end);
  const [algo, setAlgo] = useState('astar');
  const [speed, setSpeed] = useState('fast');
  const [brush, setBrush] = useState(CELL.WALL);
  const [result, setResult] = useState(null); // { visited, path, animate, runId, ... }
  const [running, setRunning] = useState(false);
  const [race, setRace] = useState(null);

  const drag = useRef(null);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  // ---- Running algorithms -------------------------------------------------

  const visualize = useCallback(() => {
    if (running) return;
    const r = run(algo, grid, rows, cols, start, end);
    const step = SPEEDS[speed];
    setResult({ ...r, animate: true, step, runId: Date.now() });
    setRunning(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(
      () => setRunning(false),
      r.visited.length * step + r.path.length * PATH_STEP + 600
    );
  }, [running, algo, grid, rows, cols, start, end, speed]);

  const skip = () => {
    clearTimeout(timer.current);
    setRunning(false);
    setResult((r) => r && { ...r, animate: false });
  };

  const clearPath = () => {
    if (running) return;
    setResult(null);
    setRace(null);
  };

  const clearBoard = () => {
    if (running) return;
    setResult(null);
    setRace(null);
    setGrid(new Array(rows * cols).fill(CELL.EMPTY));
    setStart(endpoints.start);
    setEnd(endpoints.end);
  };

  const generate = (key) => {
    if (running || !MAZES[key]) return;
    const g = MAZES[key].make(rows, cols);
    g[start] = CELL.EMPTY;
    g[end] = CELL.EMPTY;
    setResult(null);
    setRace(null);
    setGrid(g);
  };

  const compareAll = () => {
    if (running) return;
    setRace(Object.keys(ALGORITHMS).map((k) => run(k, grid, rows, cols, start, end)));
  };

  // Once a run has finished, edits update the result instantly ("live mode"):
  // drag the start or target around and watch the search react.
  useEffect(() => {
    if (running) return;
    setResult((prev) => (prev ? { ...run(algo, grid, rows, cols, start, end), animate: false, runId: prev.runId } : prev));
    setRace((prev) => (prev ? Object.keys(ALGORITHMS).map((k) => run(k, grid, rows, cols, start, end)) : prev));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grid, start, end, algo]);

  // Keyboard shortcuts: Space = visualize, C = clear path, Esc = skip animation.
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest('select, input, button')) return;
      if (e.code === 'Space') {
        e.preventDefault();
        visualize();
      } else if (e.key === 'c' || e.key === 'C') clearPath();
      else if (e.key === 'Escape' && running) skip();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // ---- Drawing on the grid -----------------------------------------------

  const cellAt = (x, y) => {
    const el = document.elementFromPoint(x, y);
    const v = el?.dataset?.idx;
    return v === undefined ? null : Number(v);
  };

  const paint = (i, value) => {
    setGrid((g) => {
      if (g[i] === value) return g;
      const next = g.slice();
      next[i] = value;
      return next;
    });
  };

  const onPointerDown = (e) => {
    if (running) return;
    const i = cellAt(e.clientX, e.clientY);
    if (i === null) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    if (i === start) drag.current = { mode: 'start', last: i };
    else if (i === end) drag.current = { mode: 'end', last: i };
    else {
      const value = grid[i] === brush ? CELL.EMPTY : brush;
      drag.current = { mode: 'paint', value, last: i };
      paint(i, value);
    }
  };

  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d) return;
    const i = cellAt(e.clientX, e.clientY);
    if (i === null || i === d.last) return;
    d.last = i;
    if (d.mode === 'start') {
      if (i !== end && grid[i] !== CELL.WALL) setStart(i);
    } else if (d.mode === 'end') {
      if (i !== start && grid[i] !== CELL.WALL) setEnd(i);
    } else if (i !== start && i !== end) {
      paint(i, d.value);
    }
  };

  const onPointerUp = () => {
    drag.current = null;
  };

  // ---- Rendering ----------------------------------------------------------

  const order = useMemo(() => {
    if (!result) return null;
    const visitedAt = new Int32Array(rows * cols).fill(-1);
    result.visited.forEach((i, k) => (visitedAt[i] = k));
    const pathAt = new Int32Array(rows * cols).fill(-1);
    result.path.forEach((i, k) => (pathAt[i] = k));
    return { visitedAt, pathAt };
  }, [result, rows, cols]);

  const cells = [];
  for (let i = 0; i < rows * cols; i++) {
    let cls = 'cell';
    let style;
    if (i === start) cls += ' start';
    else if (i === end) cls += ' end';
    else if (grid[i] === CELL.WALL) cls += ' wall';
    else {
      if (grid[i] === CELL.WEIGHT) cls += ' weight';
      if (order && order.visitedAt[i] !== -1) {
        const onPath = order.pathAt[i] !== -1;
        cls += onPath ? ' visited path' : ' visited';
        if (result.animate) {
          const v = order.visitedAt[i] * result.step;
          const p = result.visited.length * result.step + order.pathAt[i] * PATH_STEP;
          style = { animationDelay: onPath ? `${v}ms, ${p}ms` : `${v}ms` };
        } else cls += ' instant';
      }
    }
    cells.push(<div key={i} data-idx={i} className={cls} style={style} />);
  }

  const info = ALGORITHMS[algo];
  const best = race && Math.min(...race.filter((r) => r.cost !== null).map((r) => r.cost));

  return (
    <div className="app">
      <header className="header">
        <div className="brand">
          <svg viewBox="0 0 100 100" className="logo" aria-hidden="true">
            <rect width="100" height="100" rx="22" />
            <path d="M20 75 L45 50 L60 62 L82 28" />
          </svg>
          <div>
            <h1>Pathfinder</h1>
            <p>Draw walls, drop weights, and watch search algorithms find their way.</p>
          </div>
        </div>
        <div className="shortcuts">
          <kbd>Space</kbd> run <kbd>C</kbd> clear path <kbd>Esc</kbd> skip
        </div>
      </header>

      <section className="toolbar">
        <label className="field">
          <span>Algorithm</span>
          <select value={algo} onChange={(e) => setAlgo(e.target.value)} disabled={running}>
            {Object.entries(ALGORITHMS).map(([k, a]) => (
              <option key={k} value={k}>
                {a.name}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Generate</span>
          <select value="" onChange={(e) => generate(e.target.value)} disabled={running}>
            <option value="" disabled>
              Maze or obstacles…
            </option>
            {Object.entries(MAZES).map(([k, m]) => (
              <option key={k} value={k}>
                {m.name}
              </option>
            ))}
          </select>
        </label>

        <div className="field">
          <span>Brush</span>
          <div className="segmented">
            <button className={brush === CELL.WALL ? 'on' : ''} onClick={() => setBrush(CELL.WALL)}>
              Wall
            </button>
            <button className={brush === CELL.WEIGHT ? 'on' : ''} onClick={() => setBrush(CELL.WEIGHT)}>
              Weight ×{WEIGHT_COST}
            </button>
          </div>
        </div>

        <div className="field">
          <span>Speed</span>
          <div className="segmented">
            {Object.keys(SPEEDS).map((s) => (
              <button key={s} className={speed === s ? 'on' : ''} onClick={() => setSpeed(s)} disabled={running}>
                {s[0].toUpperCase() + s.slice(1)}
              </button>
            ))}
          </div>
        </div>

        <div className="actions">
          {running ? (
            <button className="primary" onClick={skip}>
              Skip ⏭
            </button>
          ) : (
            <button className="primary" onClick={visualize}>
              Visualize ▶
            </button>
          )}
          <button onClick={compareAll} disabled={running}>
            Compare all
          </button>
          <button onClick={clearPath} disabled={running}>
            Clear path
          </button>
          <button onClick={clearBoard} disabled={running}>
            Clear board
          </button>
        </div>
      </section>

      <p className="blurb">
        <strong>{info.name}:</strong> {info.blurb}
      </p>

      <div className="legend">
        <span><i className="sw start" /> Start</span>
        <span><i className="sw end" /> Target</span>
        <span><i className="sw wall" /> Wall</span>
        <span><i className="sw weight" /> Weight (cost {WEIGHT_COST})</span>
        <span><i className="sw visited" /> Explored</span>
        <span><i className="sw path" /> Path</span>
      </div>

      <div
        key={result?.animate ? result.runId : 'static'}
        className={`grid${running ? ' busy' : ''}`}
        style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        {cells}
      </div>

      <section className="panels">
        <div className="panel">
          <h2>Last run</h2>
          {result ? (
            <>
              <div className="stats">
                <Stat label="Algorithm" value={ALGORITHMS[result.algo].name} />
                <Stat label="Cells explored" value={result.visited.length} />
                <Stat label="Path length" value={result.path.length ? result.path.length - 1 : '—'} />
                <Stat label="Path cost" value={result.cost ?? '—'} />
                <Stat label="Compute time" value={`${result.ms.toFixed(2)} ms`} />
              </div>
              {!result.path.length && <p className="warn">No path: the target can't be reached.</p>}
              {!running && result.path.length > 0 && (
                <p className="hint">Live mode: drag the start or target, or draw walls, and the result updates instantly.</p>
              )}
            </>
          ) : (
            <p className="hint">
              Click and drag on the grid to draw. Drag the green start or red target to move them. Then press{' '}
              <strong>Visualize</strong>.
            </p>
          )}
        </div>

        <div className="panel">
          <h2>Head to head</h2>
          {race ? (
            <table className="race">
              <thead>
                <tr>
                  <th>Algorithm</th>
                  <th>Explored</th>
                  <th>Steps</th>
                  <th>Cost</th>
                </tr>
              </thead>
              <tbody>
                {[...race]
                  .sort((a, b) => (a.cost ?? Infinity) - (b.cost ?? Infinity) || a.visited.length - b.visited.length)
                  .map((r) => (
                    <tr key={r.algo} className={r.algo === algo ? 'current' : ''}>
                      <td>{ALGORITHMS[r.algo].name}</td>
                      <td>
                        <Bar value={r.visited.length} max={Math.max(...race.map((x) => x.visited.length))} />
                      </td>
                      <td>{r.path.length ? r.path.length - 1 : '—'}</td>
                      <td className={r.cost === best ? 'best' : ''}>{r.cost ?? '—'}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          ) : (
            <p className="hint">
              Press <strong>Compare all</strong> to run every algorithm on the current board and see which explores the
              least and finds the cheapest path.
            </p>
          )}
        </div>
      </section>

      <footer className="footer">Built with React + Vite · Fewer explored cells = a smarter search</footer>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="stat">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function Bar({ value, max }) {
  return (
    <div className="bar">
      <div style={{ width: `${(value / max) * 100}%` }} />
      <span>{value}</span>
    </div>
  );
}
