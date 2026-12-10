# TaskBoard

A full-stack Kanban board app, similar to Trello. The frontend is built with **Angular** and the backend is a **Node.js / Express** REST API.

Sign up, create boards, and drag cards between columns. Cards can have labels, descriptions and due dates, and due dates that are coming up or overdue are highlighted.

## Features

- **Accounts**: register and sign in with JWT authentication. Passwords are hashed with bcrypt.
- **Boards**: create, rename and delete boards. Each one starts with *To do*, *In progress* and *Done* columns and shows its progress on the dashboard.
- **Drag and drop**: move cards within and between columns using the Angular CDK. Updates are optimistic, so the UI never waits on the network.
- **Cards**: title, description, colour label and due date, with "due soon" and "overdue" badges.
- **Columns**: add, rename (click the title) and delete columns.
- **Filter**: search cards on a board as you type.
- **Private data**: every API route is scoped to the signed-in user. Anything that belongs to someone else returns 404.
- **Demo account**: seeded on first run so you can try the app straight away.

## Tech stack

| Layer | Tech |
| --- | --- |
| Frontend | Angular 22 (standalone components, signals, zoneless change detection, new control flow), Angular CDK drag and drop, lazy-loaded routes, functional guards and HTTP interceptor |
| Backend | Node.js, Express 5, JSON Web Tokens, bcrypt |
| Storage | JSON file store with atomic writes (easy to swap for a real database) |
| Tests | Node's built-in test runner + Supertest (API) |

## Getting started

You need Node.js 20 or newer.

**1. Start the API** (http://localhost:3000)

```bash
cd server
npm install
npm run dev
```

**2. Start the Angular app** in a second terminal (http://localhost:4200)

```bash
cd client
npm install
npm start
```

The Angular dev server proxies `/api` requests to the API, so there's no CORS setup to worry about.

**Demo login:** `demo@taskboard.dev` / `demo12345`, or click **Try the demo account** on the sign-in page.

### Run the tests

```bash
cd server
npm test
```

### Production build

```bash
cd client && npm run build
cd ../server && JWT_SECRET=your-long-random-secret NODE_ENV=production npm start
```

When the Angular build exists, the Express server serves it too, so the whole app runs on one port.

## Configuration

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` | API port |
| `JWT_SECRET` | dev secret | Secret used to sign tokens. **Required** when `NODE_ENV=production` |
| `DB_FILE` | `server/data/db.json` | Where data is stored |

## API

All routes except register and login need an `Authorization: Bearer <token>` header.

| Method | Route | Description |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Create an account |
| `POST` | `/api/auth/login` | Sign in |
| `GET` | `/api/auth/me` | Current user |
| `GET` | `/api/boards` | List boards with card counts |
| `POST` | `/api/boards` | Create a board (with default columns) |
| `GET` | `/api/boards/:id` | Board with its columns and cards |
| `PATCH` | `/api/boards/:id` | Rename a board |
| `DELETE` | `/api/boards/:id` | Delete a board and everything on it |
| `POST` | `/api/boards/:id/columns` | Add a column |
| `PATCH` | `/api/columns/:id` | Rename a column |
| `DELETE` | `/api/columns/:id` | Delete a column and its cards |
| `POST` | `/api/columns/:id/cards` | Add a card |
| `PATCH` | `/api/cards/:id` | Update title, description, label or due date |
| `POST` | `/api/cards/:id/move` | Move a card to `{ columnId, position }` |
| `DELETE` | `/api/cards/:id` | Delete a card |

## Project structure

```
client/                     Angular app
  src/app/
    core/                   models, services, auth guard + interceptor
    pages/login/            sign in / register
    pages/boards/           dashboard of boards
    pages/board/            Kanban board + card editor dialog
server/                     Express API
  src/
    app.js                  app setup and error handling
    auth.js                 register, login, JWT middleware
    boards.js               boards, columns and cards routes
    db.js                   JSON file store
    seed.js                 demo data
  tests/api.test.js
```
