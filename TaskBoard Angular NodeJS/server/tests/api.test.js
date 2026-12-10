import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createStore } from '../src/db.js';

let app;

beforeEach(() => {
  app = createApp({ store: createStore(), secret: 'test-secret' });
});

async function signUp(email = 'ana@example.com') {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Ana', email, password: 'correct-horse' })
    .expect(201);
  return { token: res.body.token, auth: { Authorization: `Bearer ${res.body.token}` } };
}

describe('auth', () => {
  test('register, login and fetch the current user', async () => {
    const { auth } = await signUp();
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ANA@example.com', password: 'correct-horse' })
      .expect(200);
    assert.ok(login.body.token);
    const me = await request(app).get('/api/auth/me').set(auth).expect(200);
    assert.equal(me.body.user.email, 'ana@example.com');
    assert.equal(me.body.user.passwordHash, undefined);
  });

  test('rejects duplicate emails, short passwords and bad logins', async () => {
    await signUp();
    await request(app).post('/api/auth/register').send({ name: 'A', email: 'ana@example.com', password: '12345678' }).expect(409);
    await request(app).post('/api/auth/register').send({ name: 'B', email: 'b@example.com', password: 'short' }).expect(400);
    await request(app).post('/api/auth/login').send({ email: 'ana@example.com', password: 'nope-nope' }).expect(401);
    await request(app).post('/api/auth/login').send({ email: 'ghost@example.com', password: 'whatever1' }).expect(401);
  });

  test('protected routes need a valid token', async () => {
    await request(app).get('/api/boards').expect(401);
    await request(app).get('/api/boards').set('Authorization', 'Bearer not-a-token').expect(401);
  });
});

describe('boards, columns and cards', () => {
  test('a new board comes with three default columns', async () => {
    const { auth } = await signUp();
    const res = await request(app).post('/api/boards').set(auth).send({ title: 'Launch' }).expect(201);
    assert.deepEqual(res.body.columns.map((c) => c.title), ['To do', 'In progress', 'Done']);
    const list = await request(app).get('/api/boards').set(auth).expect(200);
    assert.equal(list.body.length, 1);
    assert.equal(list.body[0].cardCount, 0);
  });

  test('create, edit, move and delete cards', async () => {
    const { auth } = await signUp();
    const board = (await request(app).post('/api/boards').set(auth).send({ title: 'Sprint' })).body;
    const [todo, doing] = board.columns;

    const ids = [];
    for (const title of ['Design', 'Build', 'Ship']) {
      const res = await request(app).post(`/api/columns/${todo.id}/cards`).set(auth).send({ title }).expect(201);
      ids.push(res.body.id);
    }

    await request(app)
      .patch(`/api/cards/${ids[0]}`)
      .set(auth)
      .send({ label: 'red', dueDate: '2026-12-31', description: 'Figma first' })
      .expect(200);
    await request(app).patch(`/api/cards/${ids[0]}`).set(auth).send({ label: 'pink' }).expect(400);

    // Move "Build" into "In progress", then "Ship" to the top of "To do".
    await request(app).post(`/api/cards/${ids[1]}/move`).set(auth).send({ columnId: doing.id, position: 0 }).expect(200);
    await request(app).post(`/api/cards/${ids[2]}/move`).set(auth).send({ columnId: todo.id, position: 0 }).expect(200);

    let full = (await request(app).get(`/api/boards/${board.id}`).set(auth)).body;
    assert.deepEqual(full.columns[0].cards.map((c) => c.title), ['Ship', 'Design']);
    assert.deepEqual(full.columns[0].cards.map((c) => c.position), [0, 1]);
    assert.deepEqual(full.columns[1].cards.map((c) => c.title), ['Build']);
    assert.equal(full.columns[0].cards[1].label, 'red');

    await request(app).delete(`/api/cards/${ids[2]}`).set(auth).expect(204);
    full = (await request(app).get(`/api/boards/${board.id}`).set(auth)).body;
    assert.deepEqual(full.columns[0].cards.map((c) => c.position), [0]);
  });

  test('columns can be added, renamed and deleted with their cards', async () => {
    const { auth } = await signUp();
    const board = (await request(app).post('/api/boards').set(auth).send({ title: 'Home' })).body;
    const col = (await request(app).post(`/api/boards/${board.id}/columns`).set(auth).send({ title: 'Blocked' }).expect(201)).body;
    assert.equal(col.position, 3);
    await request(app).patch(`/api/columns/${col.id}`).set(auth).send({ title: 'Waiting' }).expect(200);
    await request(app).post(`/api/columns/${col.id}/cards`).set(auth).send({ title: 'Plumber' }).expect(201);
    await request(app).delete(`/api/columns/${col.id}`).set(auth).expect(204);
    const full = (await request(app).get(`/api/boards/${board.id}`).set(auth)).body;
    assert.equal(full.columns.length, 3);
  });

  test("users can't see or change each other's boards", async () => {
    const ana = await signUp('ana@example.com');
    const ben = await signUp('ben@example.com');
    const board = (await request(app).post('/api/boards').set(ana.auth).send({ title: 'Private' })).body;
    const card = (await request(app).post(`/api/columns/${board.columns[0].id}/cards`).set(ana.auth).send({ title: 'Secret' })).body;

    await request(app).get(`/api/boards/${board.id}`).set(ben.auth).expect(404);
    await request(app).patch(`/api/cards/${card.id}`).set(ben.auth).send({ title: 'Mine now' }).expect(404);
    await request(app).delete(`/api/boards/${board.id}`).set(ben.auth).expect(404);
    assert.equal((await request(app).get('/api/boards').set(ben.auth)).body.length, 0);
  });

  test('validates input', async () => {
    const { auth } = await signUp();
    await request(app).post('/api/boards').set(auth).send({ title: '   ' }).expect(400);
    await request(app).post('/api/boards').set(auth).send({ title: 'x'.repeat(81) }).expect(400);
    await request(app).post('/api/boards').set(auth).set('Content-Type', 'application/json').send('{bad json').expect(400);
  });
});
