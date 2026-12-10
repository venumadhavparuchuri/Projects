# Pathfinder

An interactive pathfinding visualizer built with React. Draw walls, drop weighted tiles, generate mazes, and watch classic search algorithms explore the grid cell by cell until they find the target.

## Features

- **5 algorithms**: A\*, Dijkstra, Greedy Best-First, Breadth-First and Depth-First search
- **Maze generation**: recursive division, randomized backtracker (with loops), random walls and random weights
- **Weighted tiles**: weights cost 5 to cross, so you can see which algorithms care about cost and which don't
- **Live mode**: after a run, drag the start or target (or keep drawing walls) and the result recomputes instantly
- **Head to head**: run every algorithm on the same board and compare cells explored, steps and path cost
- **Smooth animation**: the whole run is driven by CSS `animation-delay`, so there are no timers or per-frame re-renders
- Works with mouse and touch, adjustable speed, and keyboard shortcuts

## Getting started

```bash
cd "Pathfinder Visualizer"
npm install
npm run dev
```

Then open the URL Vite prints (usually http://localhost:5173).

```bash
npm run build     # production build in dist/
npm run preview   # serve the production build
npm test          # algorithm tests (Node's built-in test runner)
```

## How to use

| Action | How |
| --- | --- |
| Draw / erase walls | Click and drag on the grid |
| Place weights | Switch the brush to **Weight**, then draw |
| Move start or target | Drag the green or red cell |
| Run | **Visualize** or <kbd>Space</kbd> |
| Skip the animation | **Skip** or <kbd>Esc</kbd> |
| Clear the explored cells | **Clear path** or <kbd>C</kbd> |

## The algorithms

| Algorithm | Weighted | Shortest path guaranteed |
| --- | :---: | :---: |
| A\* (Manhattan heuristic) | ✅ | ✅ |
| Dijkstra | ✅ | ✅ |
| Greedy Best-First | ✅ | ❌ |
| Breadth-First | ❌ | ✅ (by step count) |
| Depth-First | ❌ | ❌ |

A\* and Dijkstra always agree on the cheapest path, but A\* usually explores far fewer cells to get there. That difference is the most fun thing to watch.

## Project structure

```
src/
  algorithms.js   search algorithms + a small binary heap
  mazes.js        maze and obstacle generators
  App.jsx         grid, controls, drawing and animation
  App.css         styles and keyframes
tests/
  algorithms.test.js
```

## Deploying

The build uses relative asset paths, so `dist/` can be dropped onto any static host, including GitHub Pages.
