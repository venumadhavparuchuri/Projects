import { Booking } from '../src/bookings/booking.entity.js';
import { MAX_WAITLIST } from '../src/bookings/bookings.service.js';
import { HOUR, MINUTE } from '../src/common/clock.js';
import { Ctx, createApp } from './helpers.js';

describe('Bookings (e2e)', () => {
  let t: Ctx;
  beforeEach(async () => (t = await createApp()));
  afterEach(() => t.app.close());

  const book = (auth: Record<string, string>, sessionId: number) =>
    t.http.post(`/api/sessions/${sessionId}/book`).set(auth);

  it('books a spot and shows it on the schedule', async () => {
    const ana = await t.user('Ana');
    const s = await t.session({ capacity: 5 });
    const res = await book(ana.auth, s.id).expect(201);
    expect(res.body).toMatchObject({
      status: 'confirmed',
      waitlistPosition: null,
      canCancel: true,
      session: { name: 'Yoga', coach: 'Priya' },
    });

    const schedule = await t.http
      .get('/api/sessions')
      .set(ana.auth)
      .expect(200);
    expect(schedule.body[0]).toMatchObject({
      id: s.id,
      spotsLeft: 4,
      capacity: 5,
      myBooking: { status: 'confirmed' },
    });

    await book(ana.auth, s.id).expect(409);
  });

  it('waitlists when full and promotes the first in line when someone cancels', async () => {
    const s = await t.session({ capacity: 2 });
    const [a, b, c, d] = await Promise.all(
      ['A', 'B', 'C', 'D'].map((n) => t.user(n)),
    );
    const ba = (await book(a.auth, s.id)).body;
    await book(b.auth, s.id).expect(201);
    t.clock.advance(1000);
    expect((await book(c.auth, s.id)).body).toMatchObject({
      status: 'waitlisted',
      waitlistPosition: 1,
    });
    t.clock.advance(1000);
    expect((await book(d.auth, s.id)).body).toMatchObject({
      status: 'waitlisted',
      waitlistPosition: 2,
    });

    await t.http.delete(`/api/bookings/${ba.id}`).set(a.auth).expect(200);

    const cBookings = await t.http
      .get('/api/me/bookings')
      .set(c.auth)
      .expect(200);
    expect(cBookings.body.upcoming[0]).toMatchObject({
      status: 'confirmed',
      promotedAt: expect.any(String),
    });
    const dBookings = await t.http
      .get('/api/me/bookings')
      .set(d.auth)
      .expect(200);
    expect(dBookings.body.upcoming[0]).toMatchObject({
      status: 'waitlisted',
      waitlistPosition: 1,
    });

    const notes = await t.http
      .get('/api/me/notifications')
      .set(c.auth)
      .expect(200);
    expect(notes.body.unread).toBe(1);
    expect(notes.body.items[0].title).toContain("You're in");
    await t.http
      .patch(`/api/me/notifications/${notes.body.items[0].id}/read`)
      .set(c.auth)
      .expect(200);
    expect(
      (await t.http.get('/api/me/notifications').set(c.auth)).body.unread,
    ).toBe(0);
  });

  it('never overbooks, even when many members book at the same moment', async () => {
    const s = await t.session({ capacity: 5 });
    const users = await Promise.all(
      Array.from({ length: 12 }, (_, i) => t.user(`Racer ${i}`)),
    );
    const results = await Promise.all(users.map((u) => book(u.auth, s.id)));
    expect(results.every((r) => r.status === 201)).toBe(true);

    const rows = await t.db
      .getRepository(Booking)
      .find({ where: { session: { id: s.id } } });
    expect(rows.filter((r) => r.status === 'confirmed')).toHaveLength(5);
    expect(rows.filter((r) => r.status === 'waitlisted')).toHaveLength(7);
    const positions = results
      .map((r) => r.body.waitlistPosition)
      .filter((p) => p !== null)
      .sort((x, y) => x - y);
    expect(positions).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('caps the waitlist', async () => {
    const s = await t.session({ capacity: 1 });
    const users = await Promise.all(
      Array.from({ length: MAX_WAITLIST + 2 }, (_, i) => t.user(`W ${i}`)),
    );
    for (const u of users.slice(0, MAX_WAITLIST + 1))
      await book(u.auth, s.id).expect(201);
    const res = await book(users[MAX_WAITLIST + 1].auth, s.id).expect(409);
    expect(res.body.message).toContain('waitlist are full');
  });

  it('only allows cancelling a spot up to 1 hour before the class, but always allows leaving the waitlist', async () => {
    const s = await t.session({ capacity: 1, hoursFromNow: 3 });
    const a = await t.user('A');
    const b = await t.user('B');
    const spot = (await book(a.auth, s.id)).body;
    const queued = (await book(b.auth, s.id)).body;

    t.clock.advance(2 * HOUR + 30 * MINUTE); // 30 minutes before the start
    const mine = await t.http.get('/api/me/bookings').set(a.auth);
    expect(mine.body.upcoming[0].canCancel).toBe(false);
    const late = await t.http
      .delete(`/api/bookings/${spot.id}`)
      .set(a.auth)
      .expect(400);
    expect(late.body.message).toContain('1 hour');
    await t.http.delete(`/api/bookings/${queued.id}`).set(b.auth).expect(200);
  });

  it('rejects double-booking overlapping classes', async () => {
    const a = await t.user('A');
    const first = await t.session({ hoursFromNow: 24, durationMinutes: 60 });
    const overlapping = await t.session({ hoursFromNow: 24.5 });
    const after = await t.session({ hoursFromNow: 25 }); // starts exactly when the first ends
    await book(a.auth, first.id).expect(201);
    const clash = await book(a.auth, overlapping.id).expect(409);
    expect(clash.body.message).toContain('overlaps');
    await book(a.auth, after.id).expect(201);
  });

  it('rejects classes that started, are cancelled, or are too far ahead', async () => {
    const a = await t.user('A');
    const staff = await t.user('Staff', 'admin');
    const soon = await t.session({ hoursFromNow: 1 });
    const far = await t.session({ hoursFromNow: 24 * 15 });
    const dropped = await t.session({ hoursFromNow: 5 });
    await t.http
      .delete(`/api/admin/sessions/${dropped.id}`)
      .set(staff.auth)
      .expect(200);

    await book(a.auth, far.id).expect(400);
    await book(a.auth, dropped.id).expect(400);
    t.clock.advance(2 * HOUR);
    await book(a.auth, soon.id).expect(400);
    await book(a.auth, 9999).expect(404);
  });

  it("can't touch another member's booking", async () => {
    const a = await t.user('A');
    const b = await t.user('B');
    const s = await t.session();
    const booking = (await book(a.auth, s.id)).body;
    await t.http.delete(`/api/bookings/${booking.id}`).set(b.auth).expect(404);
  });
});

describe('Staff (e2e)', () => {
  let t: Ctx;
  beforeEach(async () => (t = await createApp()));
  afterEach(() => t.app.close());

  it('schedules classes and prevents room and coach double-booking', async () => {
    const staff = await t.user('Staff', 'admin');
    const startsAt = new Date(
      t.clock.now().getTime() + 48 * HOUR,
    ).toISOString();
    const base = {
      classTypeId: 1,
      coachId: 1,
      startsAt,
      durationMinutes: 45,
      capacity: 12,
      room: 'Studio A',
    };

    const created = await t.http
      .post('/api/admin/sessions')
      .set(staff.auth)
      .send(base)
      .expect(201);
    expect(created.body).toMatchObject({ room: 'Studio A', capacity: 12 });

    const room = await t.http
      .post('/api/admin/sessions')
      .set(staff.auth)
      .send({ ...base, coachId: 2, room: 'studio a' })
      .expect(409);
    expect(room.body.message).toContain('Studio A is already in use');
    const coach = await t.http
      .post('/api/admin/sessions')
      .set(staff.auth)
      .send({ ...base, room: 'Studio B' })
      .expect(409);
    expect(coach.body.message).toContain('Priya is already teaching');

    await t.http
      .post('/api/admin/sessions')
      .set(staff.auth)
      .send({ ...base, capacity: 0 })
      .expect(400);
    await t.http
      .post('/api/admin/sessions')
      .set(staff.auth)
      .send({ ...base, startsAt: '2020-01-01T00:00:00Z' })
      .expect(400);
  });

  it('cancels a class, cancels its bookings and notifies members', async () => {
    const staff = await t.user('Staff', 'admin');
    const a = await t.user('A');
    const s = await t.session({ capacity: 1 });
    const b = await t.user('B');
    await t.http.post(`/api/sessions/${s.id}/book`).set(a.auth);
    await t.http.post(`/api/sessions/${s.id}/book`).set(b.auth);

    const res = await t.http
      .delete(`/api/admin/sessions/${s.id}`)
      .set(staff.auth)
      .expect(200);
    expect(res.body).toEqual({ id: s.id, cancelled: true, notified: 2 });
    expect(
      (await t.http.get('/api/me/bookings').set(a.auth)).body.upcoming,
    ).toEqual([]);
    expect(
      (await t.http.get('/api/me/notifications').set(b.auth)).body.items[0]
        .title,
    ).toContain('cancelled');
  });

  it('checks members in from 30 minutes before the class and counts it in their stats', async () => {
    const staff = await t.user('Staff', 'admin');
    const a = await t.user('A');
    const s = await t.session({ hoursFromNow: 2 });
    const booking = (
      await t.http.post(`/api/sessions/${s.id}/book`).set(a.auth)
    ).body;

    await t.http
      .post(`/api/admin/bookings/${booking.id}/check-in`)
      .set(staff.auth)
      .expect(403);
    t.clock.advance(HOUR + 45 * MINUTE);
    const attendees = await t.http
      .get(`/api/admin/sessions/${s.id}/attendees`)
      .set(staff.auth)
      .expect(200);
    expect(attendees.body).toEqual([
      expect.objectContaining({ name: 'A', status: 'confirmed' }),
    ]);
    await t.http
      .post(`/api/admin/bookings/${booking.id}/check-in`)
      .set(staff.auth)
      .expect(200);

    t.clock.advance(2 * HOUR);
    const stats = await t.http.get('/api/me/stats').set(a.auth).expect(200);
    expect(stats.body).toMatchObject({
      attendedTotal: 1,
      favouriteClass: 'Yoga',
    });
    expect(
      (await t.http.get('/api/me/bookings').set(a.auth)).body.past[0].status,
    ).toBe('attended');
  });

  it('validates schedule ranges', async () => {
    const a = await t.user('A');
    await t.http.get('/api/sessions?from=not-a-date').set(a.auth).expect(400);
    await t.http
      .get('/api/sessions?from=2026-06-10T00:00:00Z&to=2026-06-01T00:00:00Z')
      .set(a.auth)
      .expect(400);
  });
});
