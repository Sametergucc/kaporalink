import { createHash, randomBytes } from 'node:crypto';
import { Keypair, Networks, StrKey } from '@stellar/stellar-sdk';
import { db } from './store.mjs';

const challengeMs = 5 * 60 * 1000;
const sessionMs = 12 * 60 * 60 * 1000;
const sessionCookie = 'kaporalink_wallet';
const challengeCookie = 'kaporalink_challenge';
const tokenPattern = /^[a-f0-9]{64}$/;

db.exec(`
  CREATE TABLE IF NOT EXISTS wallet_challenges (
    id TEXT PRIMARY KEY, address TEXT NOT NULL, message TEXT NOT NULL, expires INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS wallet_sessions (
    digest TEXT PRIMARY KEY, address TEXT NOT NULL, expires INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS wallet_challenges_expiry ON wallet_challenges(expires);
  CREATE INDEX IF NOT EXISTS wallet_sessions_expiry ON wallet_sessions(expires);
`);

function cookieValue(req, name) {
  const prefix = `${name}=`;
  const pair = (req.get('cookie') || '').split(';').map(part => part.trim()).find(part => part.startsWith(prefix));
  const token = pair?.slice(prefix.length);
  return tokenPattern.test(token || '') ? token : null;
}

const digest = token => createHash('sha256').update(token).digest('hex');

function cookieOptions(req, path) {
  return {
    path, httpOnly: true, sameSite: 'strict',
    secure: req.secure || process.env.COOKIE_SECURE === 'true',
  };
}

export function walletAddress(req) {
  const token = cookieValue(req, sessionCookie);
  if (!token) return null;
  return db.prepare('SELECT address FROM wallet_sessions WHERE digest = ? AND expires > ?')
    .get(digest(token), Date.now())?.address || null;
}

function removeSession(req, res) {
  const token = cookieValue(req, sessionCookie);
  if (token) db.prepare('DELETE FROM wallet_sessions WHERE digest = ?').run(digest(token));
  res.clearCookie(sessionCookie, cookieOptions(req, '/'));
}

function signatureBytes(signature) {
  if (typeof signature !== 'string') return null;
  if (/^[a-f0-9]{128}$/i.test(signature)) return Buffer.from(signature, 'hex');
  if (/^[A-Za-z0-9+/]{86}(?:==)?$/.test(signature)) return Buffer.from(signature, 'base64');
  return null;
}

export function registerWalletAuth(app) {
  app.get('/api/wallet/session', (req, res) => res.json({ address: walletAddress(req) }));

  app.post('/api/wallet/challenge', (req, res) => {
    const address = req.body?.address;
    if (typeof address !== 'string' || !StrKey.isValidEd25519PublicKey(address)) {
      return res.status(400).json({ error: 'A valid Stellar wallet address is required.' });
    }

    const now = Date.now();
    const prior = cookieValue(req, challengeCookie);
    db.prepare('DELETE FROM wallet_challenges WHERE expires <= ? OR id = ?').run(now, prior);
    const pending = db.prepare('SELECT COUNT(*) AS count FROM wallet_challenges WHERE address = ?').get(address).count;
    if (pending >= 8) return res.status(429).json({ error: 'Too many sign-in requests. Try again in a few minutes.' });

    const id = randomBytes(32).toString('hex');
    const expires = now + challengeMs;
    const message = [
      'KaporaLink wallet sign-in', 'Signing this message does not initiate a payment.', '',
      `Site: ${req.protocol}://${req.get('host')}`, `Wallet: ${address}`, 'Network: Stellar Testnet',
      `One-time code: ${id}`, `Expires: ${new Date(expires).toISOString()}`,
    ].join('\n');

    db.prepare('INSERT INTO wallet_challenges VALUES (?, ?, ?, ?)').run(id, address, message, expires);
    res.cookie(challengeCookie, id, { ...cookieOptions(req, '/api/wallet'), maxAge: challengeMs });
    res.json({ message, networkPassphrase: Networks.TESTNET });
  });

  app.post('/api/wallet/verify', (req, res) => {
    const id = cookieValue(req, challengeCookie);
    const signature = signatureBytes(req.body?.signature);
    if (!id || !signature || signature.length !== 64) {
      return res.status(401).json({ error: 'A valid wallet signature is required. Connect again.' });
    }
    const now = Date.now();
    const challenge = db.prepare('SELECT address, message FROM wallet_challenges WHERE id = ? AND expires > ?').get(id, now);
    if (!challenge || !Keypair.fromPublicKey(challenge.address).verifyMessage(challenge.message, signature)) {
      return res.status(401).json({ error: 'The wallet signature could not be verified. Connect again.' });
    }
    const consumed = db.prepare('DELETE FROM wallet_challenges WHERE id = ? AND expires > ?').run(id, now);
    if (!consumed.changes) return res.status(401).json({ error: 'The sign-in request expired. Connect again.' });

    removeSession(req, res);
    res.clearCookie(challengeCookie, cookieOptions(req, '/api/wallet'));
    db.prepare('DELETE FROM wallet_sessions WHERE expires <= ?').run(now);
    const token = randomBytes(32).toString('hex');
    db.prepare('INSERT INTO wallet_sessions VALUES (?, ?, ?)').run(digest(token), challenge.address, now + sessionMs);
    res.cookie(sessionCookie, token, { ...cookieOptions(req, '/'), maxAge: sessionMs });
    res.json({ address: challenge.address });
  });

  app.post('/api/wallet/logout', (req, res) => {
    removeSession(req, res);
    res.json({ address: null });
  });
}
