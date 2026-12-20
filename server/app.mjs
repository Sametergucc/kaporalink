import express from 'express';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { Environment, FystackSDK, verifyEd25519 } from '@fystack/sdk';
import { Networks } from '@stellar/stellar-sdk';
import { amountUnits, createInvoice, db, getInvoice, getOrCreateState, getState, setState, viewInvoice } from './store.mjs';
import { demoReceiver, fundTestnetAccount, isAddress, makePayment, once, payDemo, readHorizon, reconcileHash, syncInvoice, usdcIssuer } from './stellar.mjs';
import { registerWalletAuth, walletAddress } from './wallet-auth.mjs';
import { getDemoOwner, readDemoOwner, reserveDemoSlot } from './demo-session.mjs';

const app = express();
const adminToken = process.env.ADMIN_TOKEN;
const hosted = Boolean(process.env.VERCEL);
if (hosted) app.set('trust proxy', 1);

const fystackKeys = ['FYSTACK_API_KEY', 'FYSTACK_API_SECRET', 'FYSTACK_WALLET_ID', 'FYSTACK_STELLAR_ASSET_ID'];
const configured = fystackKeys.every(key => process.env[key]);
const fystackAsset = process.env.FYSTACK_ASSET || 'USDC';
const publicSandbox = process.env.VITE_PUBLIC_SANDBOX_DEMO === 'true' && configured && fystackAsset === 'XLM';
const maxGuestTotal = amountUnits(1);
const verifyKey = process.env.FYSTACK_WEBHOOK_PUBLIC_KEY;
const hashPattern = /^[a-f0-9]{64}$/i;
const stages = new Set(['deposit', 'balance']);

function errorWith(status, message) { return Object.assign(new Error(message), { status }); }
function canUseSampleWallet(req, invoice) {
  return invoice.mode === 'demo' || (publicSandbox && invoice.mode === 'sandbox-demo' && invoice.asset === 'XLM'
    && invoice.total <= maxGuestTotal && invoice.owner !== null && invoice.owner === readDemoOwner(req));
}

function showPayment(req, invoice, payment) {
  return canUseSampleWallet(req, invoice) ? { ...payment, sampleWallet: true } : payment;
}

async function invoiceById(req) {
  const invoice = await getInvoice(req.params.id);
  if (!invoice) throw errorWith(404, 'Payment link not found.');
  return invoice;
}

function localOperator(req) {
  const localHost = /^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/i.test(req.get('host') || '');
  return localHost && ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
}

function authorize(req, _res, next) {
  if (!hosted && !adminToken && localOperator(req)) return next();
  if (!adminToken) return next(errorWith(403, 'The Sandbox panel is unavailable.'));
  const received = Buffer.from(req.get('authorization') || '');
  const expected = Buffer.from(`Bearer ${adminToken}`);
  if (received.length === expected.length && timingSafeEqual(received, expected)) return next();
  return next(errorWith(401, 'A panel access key is required.'));
}

async function requireWallet(req, _res, next) {
  req.walletAddress = await walletAddress(req);
  if (!req.walletAddress) return next(errorWith(401, 'Connect your Stellar wallet first.'));
  next();
}

function readInvoiceFields(body) {
  const { project, client, total, deposit } = body || {};
  const totalUnits = amountUnits(total);
  const depositUnits = amountUnits(deposit);
  if (typeof project !== 'string' || project.trim().length < 2 || project.length > 100
    || typeof client !== 'string' || client.trim().length < 2 || client.length > 80) {
    throw errorWith(400, 'Enter a project name and a client name.');
  }
  if (!Number.isSafeInteger(totalUnits) || !Number.isSafeInteger(depositUnits)
    || depositUnits <= 0 || depositUnits >= totalUnits) {
    throw errorWith(400, 'The deposit must be greater than zero and less than the total.');
  }
  return { project: project.trim(), client: client.trim(), total: totalUnits, deposit: depositUnits };
}

async function verifyReceivingAccount(address, asset, inactiveMessage) {
  const account = await readHorizon(`/accounts/${address}`).catch(error => {
    if (error.horizonStatus === 404) throw errorWith(422, inactiveMessage);
    throw error;
  });
  if (asset === 'USDC' && !account.balances.some(balance => balance.asset_code === 'USDC'
    && balance.asset_issuer === usdcIssuer && balance.is_authorized !== false)) {
    throw errorWith(422, 'Add a Stellar Testnet USDC trustline to the receiving wallet.');
  }
}

async function fystackAddress({ activate = false } = {}) {
  if (!configured) throw errorWith(503, 'Fystack Sandbox credentials are missing.');
  if (!['XLM', 'USDC'].includes(fystackAsset)) throw errorWith(503, 'Set FYSTACK_ASSET to XLM or USDC.');
  const sdk = new FystackSDK({ environment: Environment.Sandbox, logger: false,
    credentials: { apiKey: process.env.FYSTACK_API_KEY, apiSecret: process.env.FYSTACK_API_SECRET } });
  const result = await sdk.getDepositAddressByAssetId(process.env.FYSTACK_WALLET_ID, process.env.FYSTACK_STELLAR_ASSET_ID);
  const address = result.address || result.data?.address;
  if (!isAddress(address)) throw errorWith(502, 'Fystack did not return a valid Stellar account address.');
  if (activate && fystackAsset === 'XLM') await fundTestnetAccount(address);
  await verifyReceivingAccount(address, fystackAsset, 'Activate the Fystack wallet on Stellar Testnet with Friendbot.');
  return address;
}

app.disable('x-powered-by');
app.use('/api', express.json({ limit: '24kb' }), (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
app.get('/api/config', (_req, res) => res.json({ configured, fystackAsset, protected: Boolean(adminToken) }));
registerWalletAuth(app);

function requirePublicDemo(_req, _res, next) {
  if (!publicSandbox) return next(errorWith(503, 'The public Sandbox demo is unavailable.'));
  next();
}

app.get('/api/demo/invoices', requirePublicDemo, async (req, res) => {
  const owner = readDemoOwner(req);
  if (!owner) return res.json([]);
  const invoices = await db.all("SELECT * FROM invoices WHERE mode = 'sandbox-demo' AND owner = ? ORDER BY created DESC", owner);
  res.json(await Promise.all(invoices.map(viewInvoice)));
});

app.post('/api/demo/invoices', requirePublicDemo, async (req, res) => {
  const fields = readInvoiceFields(req.body);
  if (fields.total > maxGuestTotal) throw errorWith(400, 'The public demo supports a total of up to 1 XLM.');
  const owner = getDemoOwner(req, res);
  if (!await reserveDemoSlot(owner)) throw errorWith(429, 'The daily demo limit has been reached. Try again tomorrow.');
  const receiver = await once('fystack-address', fystackAddress);
  const invoice = await createInvoice({ ...fields, asset: 'XLM', mode: 'sandbox-demo', receiver, owner });
  res.status(201).json({ ...await viewInvoice(invoice), sampleWallet: true });
});

app.get('/api/wallet/invoices', requireWallet, async (req, res) => {
  const invoices = await db.all('SELECT * FROM invoices WHERE owner = ? ORDER BY created DESC', req.walletAddress);
  res.json(await Promise.all(invoices.map(viewInvoice)));
});

app.post('/api/wallet/invoices', requireWallet, async (req, res) => {
  const fields = readInvoiceFields(req.body);
  const asset = req.body?.asset;
  if (!['XLM', 'USDC'].includes(asset)) throw errorWith(400, 'Choose XLM or USDC.');
  const receiver = req.walletAddress;
  await verifyReceivingAccount(receiver, asset, 'Activate your wallet on Stellar Testnet first.');
  const invoice = await createInvoice({ ...fields, asset, mode: 'wallet', receiver, owner: receiver });
  res.status(201).json(await viewInvoice(invoice));
});

app.get('/api/invoices', authorize, async (_req, res) => {
  if (!await getState('seed')) {
    if (!configured) {
      const id = await getOrCreateState('sample-invoice', () => randomBytes(12).toString('hex'));
      await createInvoice({ id, project: 'Website design', client: 'Studio Norte',
        total: amountUnits(100), deposit: amountUnits(30), asset: 'XLM', mode: 'demo', receiver: await demoReceiver() });
    }
    await setState('seed', '1');
  }
  const invoices = await db.all('SELECT * FROM invoices WHERE owner IS NULL ORDER BY created DESC');
  res.json(await Promise.all(invoices.map(viewInvoice)));
});

app.post('/api/invoices', authorize, async (req, res) => {
  const fields = readInvoiceFields(req.body);
  const mode = req.body?.mode;
  if (!['demo', 'sandbox'].includes(mode)) throw errorWith(400, 'Invalid payment destination.');
  const isDemo = mode === 'demo';
  if (isDemo && fields.total > amountUnits(100)) throw errorWith(400, 'The sample wallet supports a total of up to 100 XLM.');
  const receiver = isDemo ? await demoReceiver() : await once('fystack-address', fystackAddress);
  const invoice = await createInvoice({ ...fields, asset: isDemo ? 'XLM' : fystackAsset, mode, receiver });
  res.status(201).json(await viewInvoice(invoice));
});

app.post('/api/fystack/check', authorize, async (req, res) => {
  const activate = req.body?.activate === true;
  const address = await once(`fystack-address-${activate}`, () => fystackAddress({ activate }));
  res.json({ address, asset: fystackAsset });
});

app.post('/api/invoices/:id/sandbox-demo', authorize, async (req, res) => {
  const invoice = await invoiceById(req);
  const stage = req.body?.stage;
  if (invoice.owner || invoice.mode !== 'sandbox' || invoice.asset !== 'XLM' || invoice.total > amountUnits(100) || !stages.has(stage)) {
    throw errorWith(400, 'The Sandbox walkthrough supports Stellar Testnet links up to 100 XLM.');
  }
  if (activeDemoRequests >= 3) throw errorWith(429, 'The sample wallet is busy. Try again in a moment.');
  activeDemoRequests++;
  try { res.json(await payDemo(invoice, stage)); }
  finally { activeDemoRequests--; }
});

app.get('/api/pay/:id', async (req, res) => {
  const invoice = await invoiceById(req);
  res.json(showPayment(req, invoice, await viewInvoice(invoice)));
});
app.post('/api/pay/:id/sync', async (req, res) => {
  const invoice = await invoiceById(req);
  const hash = req.body?.hash;
  if (hash !== undefined) {
    if (typeof hash !== 'string' || !hashPattern.test(hash)) throw errorWith(400, 'Enter a valid Stellar transaction ID.');
    await reconcileHash(invoice, hash);
    return res.json(showPayment(req, invoice, await viewInvoice(invoice)));
  }
  res.json(showPayment(req, invoice, await syncInvoice(invoice)));
});

app.post('/api/pay/:id/prepare', async (req, res) => {
  const invoice = await invoiceById(req);
  if (!isAddress(req.body?.address)) throw errorWith(400, 'A valid Stellar wallet address is required.');
  const current = await syncInvoice(invoice);
  const nextStage = current.stages.find(stage => stage.due > 0);
  if (!nextStage || nextStage.id !== req.body.stage) throw errorWith(409, 'The payment status changed. Refresh the page.');
  const transaction = await makePayment(invoice, nextStage, req.body.address);
  res.json({ xdr: transaction.toXDR(), networkPassphrase: Networks.TESTNET });
});

let activeDemoRequests = 0;
app.post('/api/pay/:id/demo', async (req, res) => {
  const invoice = await invoiceById(req);
  const stage = req.body?.stage;
  if (!canUseSampleWallet(req, invoice) || !stages.has(stage)) throw errorWith(400, 'The sample wallet is unavailable for this link.');
  if (activeDemoRequests >= 3) throw errorWith(429, 'The sample wallet is busy. Try again in a moment.');
  activeDemoRequests++;
  try { res.json(showPayment(req, invoice, await payDemo(invoice, stage))); }
  finally { activeDemoRequests--; }
});

app.post('/api/fystack/webhook', async (req, res) => {
  if (!verifyKey || !hashPattern.test(verifyKey)) throw errorWith(503, 'A webhook verification key has not been configured.');
  const signature = req.get('x-webhook-signature');
  if (!/^[a-f0-9]{128}$/i.test(signature || '') || !verifyEd25519(verifyKey, req.body, signature)) {
    throw errorWith(401, 'Invalid webhook signature.');
  }
  const event = req.body;
  const payload = event.payload;
  if (event.event !== 'deposit.confirmed' || payload?.wallet_id !== process.env.FYSTACK_WALLET_ID
    || !hashPattern.test(payload?.tx_hash || '') || !isAddress(payload?.to_address)) return res.sendStatus(204);
  const transaction = await readHorizon(`/transactions/${payload.tx_hash}`);
  const id = /^KL([a-f0-9]{24})[KB]$/.exec(transaction.memo || '')?.[1];
  const invoice = id && await getInvoice(id);
  if (invoice && ['sandbox', 'sandbox-demo'].includes(invoice.mode) && invoice.receiver === payload.to_address) await reconcileHash(invoice, payload.tx_hash);
  res.sendStatus(204);
});

app.use('/api', (_req, _res, next) => next(errorWith(404, 'API endpoint not found.')));
app.use((error, _req, res, _next) => {
  const known = Number.isInteger(error.status) && error.status >= 400 && error.status < 500;
  const status = known ? error.status : error.status === 503 ? 503 : 502;
  if (!known) console.error(error.name, error.horizonStatus || error.response?.status || error.status || error.code || 'upstream');
  res.status(status).json({ error: (known && error.type !== 'entity.parse.failed') || error.status === 503 ? error.message
    : 'Check your Stellar Testnet or Fystack settings and try again.' });
});

export default app;
