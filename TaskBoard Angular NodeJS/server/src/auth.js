import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { badRequest, conflict, text, unauthorized } from './errors.js';

const TOKEN_TTL = '7d';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const publicUser = ({ id, name, email }) => ({ id, name, email });

/** Express middleware: requires a valid "Authorization: Bearer <token>" header. */
export function requireAuth(store, secret) {
  return (req, _res, next) => {
    const header = req.get('authorization') ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return next(unauthorized());
    try {
      const { sub } = jwt.verify(token, secret);
      const user = store.data.users.find((u) => u.id === sub);
      if (!user) return next(unauthorized());
      req.user = user;
      next();
    } catch {
      next(unauthorized('Session expired, please sign in again'));
    }
  };
}

export function authRoutes(store, secret) {
  const router = Router();
  const sign = (user) => jwt.sign({ sub: user.id }, secret, { expiresIn: TOKEN_TTL });

  router.post('/register', async (req, res) => {
    const name = text(req.body, 'name', { max: 60 });
    const email = text(req.body, 'email', { max: 120 }).toLowerCase();
    const password = req.body?.password;
    if (!EMAIL_RE.test(email)) throw badRequest('Please enter a valid email');
    if (typeof password !== 'string' || password.length < 8) {
      throw badRequest('Password must be at least 8 characters');
    }
    if (store.data.users.some((u) => u.email === email)) {
      throw conflict('An account with that email already exists');
    }

    const user = {
      id: randomUUID(),
      name,
      email,
      passwordHash: await bcrypt.hash(password, 10),
      createdAt: new Date().toISOString(),
    };
    store.data.users.push(user);
    store.save();
    res.status(201).json({ token: sign(user), user: publicUser(user) });
  });

  router.post('/login', async (req, res) => {
    const email = text(req.body, 'email', { max: 120 }).toLowerCase();
    const password = String(req.body?.password ?? '');
    const user = store.data.users.find((u) => u.email === email);
    // Compare even when the user doesn't exist so timing doesn't reveal which emails are registered.
    const ok = await bcrypt.compare(password, user?.passwordHash ?? '$2b$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinva');
    if (!user || !ok) throw unauthorized('Wrong email or password');
    res.json({ token: sign(user), user: publicUser(user) });
  });

  router.get('/me', requireAuth(store, secret), (req, res) => {
    res.json({ user: publicUser(req.user) });
  });

  return router;
}
