import { Ctx, createApp } from './helpers.js';

describe('Auth (e2e)', () => {
  let t: Ctx;
  beforeEach(async () => (t = await createApp()));
  afterEach(() => t.app.close());

  it('registers, signs in and returns the current user', async () => {
    const reg = await t.http
      .post('/api/auth/register')
      .send({
        name: ' Alex ',
        email: 'ALEX@Example.com',
        password: 'longenough',
      })
      .expect(201);
    expect(reg.body.user).toEqual({
      id: expect.any(Number),
      name: 'Alex',
      email: 'alex@example.com',
      role: 'member',
    });

    const login = await t.http
      .post('/api/auth/login')
      .send({ email: 'alex@example.com', password: 'longenough' })
      .expect(200);
    const me = await t.http
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${login.body.token}`)
      .expect(200);
    expect(me.body.email).toBe('alex@example.com');
    expect(me.body.passwordHash).toBeUndefined();
  });

  it('rejects bad input, duplicates and wrong passwords', async () => {
    await t.http
      .post('/api/auth/register')
      .send({ name: 'A', email: 'not-an-email', password: 'longenough' })
      .expect(400);
    await t.http
      .post('/api/auth/register')
      .send({ name: 'A', email: 'a@b.co', password: 'short' })
      .expect(400);
    // Unknown fields are rejected, so clients can't sneak in e.g. a role.
    const sneaky = await t.http
      .post('/api/auth/register')
      .send({
        name: 'A',
        email: 'a@b.co',
        password: 'longenough',
        role: 'admin',
      })
      .expect(400);
    expect(sneaky.body.message).toContain('property role should not exist');

    await t.http
      .post('/api/auth/register')
      .send({ name: 'A', email: 'a@b.co', password: 'longenough' })
      .expect(201);
    await t.http
      .post('/api/auth/register')
      .send({ name: 'B', email: 'a@b.co', password: 'longenough' })
      .expect(409);
    await t.http
      .post('/api/auth/login')
      .send({ email: 'a@b.co', password: 'wrong-password' })
      .expect(401);
    await t.http
      .post('/api/auth/login')
      .send({ email: 'ghost@b.co', password: 'whatever1' })
      .expect(401);
  });

  it('protects every route except the public ones', async () => {
    await t.http.get('/api/health').expect(200);
    await t.http.get('/api/sessions').expect(401);
    await t.http
      .get('/api/sessions')
      .set('Authorization', 'Bearer not-a-token')
      .expect(401);
  });

  it('keeps members out of staff routes', async () => {
    const member = await t.user('Member');
    const staff = await t.user('Staff', 'admin');
    await t.http
      .get('/api/admin/sessions/1/attendees')
      .set(member.auth)
      .expect(403);
    const s = await t.session();
    await t.http
      .get(`/api/admin/sessions/${s.id}/attendees`)
      .set(staff.auth)
      .expect(200);
  });
});

describe('Login rate limit (e2e)', () => {
  it('slows down password guessing', async () => {
    const t = await createApp(120);
    const statuses: number[] = [];
    for (let i = 0; i < 12; i++) {
      statuses.push(
        (
          await t.http
            .post('/api/auth/login')
            .send({ email: 'x@y.co', password: `guess-${i}` })
        ).status,
      );
    }
    expect(statuses.slice(0, 10).every((s) => s === 401)).toBe(true);
    expect(statuses.slice(10)).toEqual([429, 429]);
    await t.app.close();
  });
});
