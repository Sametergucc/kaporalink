import { createHash, randomBytes } from 'node:crypto';
import { db } from './database.mjs';

const cookieName = 'kaporalink_demo';
const prefix = 'public-demo-limit:';
const owner = token => `demo:${createHash('sha256').update(token).digest('hex')}`;

export function readDemoOwner(req) {
  const match = /(?:^|;\s*)kaporalink_demo=([a-f0-9]{64})(?:;|$)/.exec(req.get('cookie') || '');
  return match ? owner(match[1]) : null;
}

export function getDemoOwner(req, res) {
  const existing = readDemoOwner(req);
  if (existing) return existing;
  const token = randomBytes(32).toString('hex');
  res.cookie(cookieName, token, {
    path: '/api', httpOnly: true, sameSite: 'strict',
    secure: req.secure || process.env.COOKIE_SECURE === 'true' || Boolean(process.env.VERCEL),
    maxAge: 24 * 60 * 60 * 1000,
  });
  return owner(token);
}

export async function reserveDemoSlot(demoOwner) {
  const today = `${prefix}${new Date().toISOString().slice(0, 10)}`;
  await db.run("DELETE FROM state WHERE key LIKE 'public-demo-limit:%' AND key < ?", today);
  const reserve = `INSERT INTO state VALUES (?, '1') ON CONFLICT(key) DO UPDATE
    SET value = CAST(CAST(state.value AS INTEGER) + 1 AS TEXT) WHERE CAST(state.value AS INTEGER) < ?`;
  if (!(await db.run(reserve, `${today}:${demoOwner}`, 3)).changes) return false;
  return Boolean((await db.run(reserve, today, 100)).changes);
}
