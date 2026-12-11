# FitSlot: Gym Class Booking (Ionic + Angular + NestJS)

A full-stack mobile app for booking gym classes. Members browse the weekly timetable, book a spot, or join the waitlist when a class is full, and are moved in automatically when someone cancels. Staff schedule classes, see who's coming, check members in and cancel classes.

**Mobile app:** Ionic 9 · Angular 22 (standalone components, signals) · Capacitor 9 (iOS, Android, web)
**API:** Node.js · NestJS 12 · TypeORM · SQLite (sql.js, so no native build step) · JWT · class-validator · Swagger · Vitest + Supertest

![Schedule, my classes, profile and the staff check-in screen](docs/screenshots.png)

## Features

**Members**
- Weekly schedule with a day picker, spots left, intensity and waitlist size
- Book in one tap, or join the waitlist when a class is full
- Automatic promotion: when someone cancels, the first person on the waitlist gets the spot and a notification
- My classes: upcoming bookings with waitlist position, history, and cancel or leave the waitlist
- Profile: attendance stats, favourite class, and notifications with an unread badge on the tab
- Pull to refresh, skeleton loading, toasts, haptic feedback on device, and dark mode

**Staff**
- Classes for today and the next week, with how full each one is
- Attendee list with check-in, available from 30 minutes before the class
- Schedule a new class, with room and coach conflict checks
- Cancel a class: every booking is cancelled and members are notified

## Booking rules (enforced by the API)

| Rule | Detail |
| --- | --- |
| No overbooking | Capacity check and insert run as one queued transaction, so simultaneous requests for the last spot can't both win |
| Waitlist | Up to 10 people per class, first come, first served |
| Cancellation cutoff | Spots can be cancelled up to 1 hour before the class; leaving a waitlist is always allowed |
| No overlapping bookings | A member can't hold confirmed spots in two classes at the same time |
| Booking window | Up to 14 days ahead; not for classes that have started or been cancelled |
| Scheduling conflicts | A room or a coach can't be double-booked |
| Check-in | Staff only, from 30 minutes before the start |

## Quick start

### Docker

```bash
docker compose up --build
```

- App: http://localhost:8100
- API docs (Swagger): http://localhost:3000/api/docs

### Run locally

```bash
# API (Node 20+), http://localhost:3000/api
cd api
npm install
npm run start:dev

# App, http://localhost:8100 (proxies /api to the API)
cd app
npm install
npm start
```

On the first start the API fills the database with a week of classes and demo accounts:

| Account | Email | Password |
| --- | --- | --- |
| Member | `demo@fitslot.dev` | `demo12345` |
| Staff | `coach@fitslot.dev` | `coach12345` |

The sign-in screen also has one-tap demo buttons. Open the app in your browser's mobile view for the intended layout.

### Run on a phone

```bash
cd app
npm run build
npx cap add android        # or: npx cap add ios (needs Xcode on macOS)
npx cap sync
npx cap open android       # opens Android Studio; press Run
```

On a device there's no dev-server proxy, so first set `API_URL` in `src/app/core/config.ts` to an address the phone can reach, such as `http://192.168.1.20:3000/api`.

## Architecture

```
api/                                NestJS
  src/
    auth/          register, login (rate limited), JWT
    classes/       schedule, class types, coaches, staff endpoints
    bookings/      booking rules, waitlist promotion, stats, check-in
    notifications/ in-app notifications
    common/        global JWT + role guards, decorators, Clock, queued transactions
    seed/          demo data
  test/            end-to-end tests (Supertest against the real app, in-memory SQLite)
app/                                Ionic + Angular
  src/app/
    core/          auth service (Capacitor Preferences), API service, interceptor, guards
    pages/         login, tabs, schedule, bookings, profile, admin
  capacitor.config.ts
docker-compose.yml
```

**Design notes**

- **Secure by default.** `JwtAuthGuard` is registered globally, so every route needs a token unless it's marked `@Public()`. `RolesGuard` enforces `@Roles('admin')` on the staff controller.
- **Strict validation.** DTOs use class-validator, and the global `ValidationPipe` rejects unknown fields. A client can't, for example, register itself as an admin by sending `role`.
- **Concurrency.** SQLite allows one writer, so write transactions go through a queue (`Tx`). That also makes "check capacity, then insert" atomic. With Postgres, the same guarantee would come from `SELECT … FOR UPDATE` on the class row, so bookings for different classes could run in parallel.
- **Testable time.** "Now" comes from an injectable `Clock`, which the tests replace to check the cancellation cutoff and check-in window without waiting.
- **No account enumeration.** A failed login takes the same time whether or not the email exists, and returns the same message.
- **Login rate limit.** 10 attempts per minute on login and register (`@nestjs/throttler`).
- **Mobile storage.** The token is stored with Capacitor Preferences (native storage on iOS and Android, localStorage on the web), and the HTTP interceptor signs the user out on a 401.

## Tests

```bash
cd api
npm test           # unit tests
npm run test:e2e   # end-to-end tests
```

The end-to-end tests run the real Nest app against an in-memory database. They cover:
- Registration, login and validation, including rejecting unknown fields.
- The login rate limit, and protected and staff-only routes.
- Booking and double-booking, waitlists and automatic promotion with notifications.
- **12 members booking a 5-spot class at the same moment** (exactly 5 confirmed, 7 waitlisted, positions 1 to 7).
- The waitlist cap, the cancellation cutoff, overlapping classes, and classes that are past, cancelled or too far ahead.
- Another member's booking, scheduling conflicts, cancelling a class, and the check-in window and stats.

## API

Interactive documentation is at `/api/docs` when the API is running. Main endpoints:

| Method | Route | Who |
| --- | --- | --- |
| `POST` | `/api/auth/register`, `/api/auth/login` | public |
| `GET` | `/api/auth/me` | signed in |
| `GET` | `/api/sessions?from=&to=` | signed in |
| `POST` | `/api/sessions/:id/book` | signed in |
| `DELETE` | `/api/bookings/:id` | owner |
| `GET` | `/api/me/bookings`, `/api/me/stats`, `/api/me/notifications` | signed in |
| `POST` | `/api/admin/sessions` | staff |
| `DELETE` | `/api/admin/sessions/:id` | staff |
| `GET` | `/api/admin/sessions/:id/attendees` | staff |
| `POST` | `/api/admin/bookings/:id/check-in` | staff |
