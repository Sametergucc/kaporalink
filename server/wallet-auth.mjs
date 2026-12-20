import { createHash, randomBytes } from 'node:crypto';
import { Keypair, Networks, StrKey } from '@stellar/stellar-sdk';
import { db } from './database.mjs';

const challengeMs = 5 * 60 * 1000;
const sessionMs = 12 * 60 * 60 * 1000;
const sessionCookie = 'kaporalink_wallet';
const challengeCookie = 'kaporalink_challenge';
const tokenPattern = /^[a-f0-9]{64}$/;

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
    secure: req.secure || process.env.COOKIE_SECURE === 'true' || Boolean(process.env.VERCEL),
  };
}

export async function walletAddress(req) {
  const token = cookieValue(req, sessionCookie);
  if (!token) return null;
  const session = await db.get('SELECT address FROM wallet_sessions WHERE digest = ? AND expires > ?', digest(token), Date.now());
  return session?.address || null;
}

async function removeSession(req, res) {
  const token = cookieValue(req, sessionCookie);
  if (token) await db.run('DELETE FROM wallet_sessions WHERE digest = ?', digest(token));
  res.clearCookie(sessionCookie, cookieOptions(req, '/'));
}

function signatureBytes(signature) {
  if (typeof signature !== 'string') return null;
  if (/^[a-f0-9]{128}$/i.test(signature)) return Buffer.from(signature, 'hex');
  if (/^[A-Za-z0-9+/]{86}(?:==)?$/.test(signature)) return Buffer.from(signature, 'base64');
  return null;
}

export function registerWalletAuth(app) {
  app.get('/api/wallet/session', async (req, res) => res.json({ address: await walletAddress(req) }));

  app.post('/api/wallet/challenge', async (req, res) => {
    const address = req.body?.address;
    if (typeof address !== 'string' || !StrKey.isValidEd25519PublicKey(address)) {
      return res.status(400).json({ error: 'A valid Stellar wallet address is required.' });
    }

    const now = Date.now();
    const prior = cookieValue(req, challengeCookie);
    await db.run('DELETE FROM wallet_challenges WHERE expires <= ? OR id = ?', now, prior);

    const id = randomBytes(32).toString('hex');
    const expires = now + challengeMs;
    const message = [
      'KaporaLink wallet sign-in', 'Signing this message does not initiate a payment.', '',
      `Site: ${req.protocol}://${req.get('host')}`, `Wallet: ${address}`, 'Network: Stellar Testnet',
      `One-time code: ${id}`, `Expires: ${new Date(expires).toISOString()}`,
    ].join('\n');

    const created = await db.run(`INSERT INTO wallet_challenges (id, address, message, expires)
      SELECT ?, ?, ?, CAST(? AS BIGINT) WHERE (SELECT COUNT(*) FROM wallet_challenges WHERE address = ?) < 8`,
      id, address, message, expires, address);
    if (!created.changes) return res.status(429).json({ error: 'Too many sign-in requests. Try again in a few minutes.' });
    res.cookie(challengeCookie, id, { ...cookieOptions(req, '/api/wallet'), maxAge: challengeMs });
    res.json({ message, networkPassphrase: Networks.TESTNET });
  });

  app.post('/api/wallet/verify', async (req, res) => {
    const id = cookieValue(req, challengeCookie);
    const signature = signatureBytes(req.body?.signature);
    if (!id || !signature || signature.length !== 64) {
      return res.status(401).json({ error: 'A valid wallet signature is required. Connect again.' });
    }
    const now = Date.now();
    const challenge = await db.get('SELECT address, message FROM wallet_challenges WHERE id = ? AND expires > ?', id, now);
    if (!challenge || !Keypair.fromPublicKey(challenge.address).verifyMessage(challenge.message, signature)) {
      return res.status(401).json({ error: 'The wallet signature could not be verified. Connect again.' });
    }
    const consumed = await db.run('DELETE FROM wallet_challenges WHERE id = ? AND expires > ?', id, Date.now());
    if (!consumed.changes) return res.status(401).json({ error: 'The sign-in request expired. Connect again.' });

    await removeSession(req, res);
    res.clearCookie(challengeCookie, cookieOptions(req, '/api/wallet'));
    await db.run('DELETE FROM wallet_sessions WHERE expires <= ?', now);
    const token = randomBytes(32).toString('hex');
    await db.run('INSERT INTO wallet_sessions (digest, address, expires) VALUES (?, ?, ?)', digest(token), challenge.address, now + sessionMs);
    res.cookie(sessionCookie, token, { ...cookieOptions(req, '/'), maxAge: sessionMs });
    res.json({ address: challenge.address });
  });

  app.post('/api/wallet/logout', async (req, res) => {
    await removeSession(req, res);
    res.json({ address: null });
  });
}
