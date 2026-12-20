import express from 'express';
import { resolve } from 'node:path';
import { timingSafeEqual } from 'node:crypto';
import { Environment, FystackSDK, verifyEd25519 } from '@fystack/sdk';
import { Networks } from '@stellar/stellar-sdk';
import { amountUnits, createInvoice, db, getInvoice, getState, setState, viewInvoice } from './store.mjs';
import { demoReceiver, fundTestnetAccount, isAddress, makePayment, once, payDemo, readHorizon, reconcileHash, syncInvoice, usdcIssuer } from './stellar.mjs';

const app = express();
const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT || 4173);
const adminToken = process.env.ADMIN_TOKEN;
if (!['127.0.0.1', 'localhost', '::1'].includes(host) && (!adminToken || adminToken.length < 24)) {
  throw new Error('Ağdan erişim için en az 24 karakterli ADMIN_TOKEN ayarlayın.');
}

const fystackKeys = ['FYSTACK_API_KEY', 'FYSTACK_API_SECRET', 'FYSTACK_WALLET_ID', 'FYSTACK_STELLAR_ASSET_ID'];
const configured = fystackKeys.every(key => process.env[key]);
const fystackAsset = process.env.FYSTACK_ASSET || 'USDC';
const verifyKey = process.env.FYSTACK_WEBHOOK_PUBLIC_KEY;
const hashPattern = /^[a-f0-9]{64}$/i;
const stages = new Set(['deposit', 'balance']);

function errorWith(status, message) { return Object.assign(new Error(message), { status }); }
function invoiceById(req) {
  const invoice = getInvoice(req.params.id);
  if (!invoice) throw errorWith(404, 'Ödeme bağlantısı bulunamadı.');
  return invoice;
}

function authorize(req, res, next) {
  if (!adminToken) return next();
  const received = Buffer.from(req.get('authorization') || '');
  const expected = Buffer.from(`Bearer ${adminToken}`);
  if (received.length === expected.length && timingSafeEqual(received, expected)) return next();
  return next(errorWith(401, 'Panel erişim anahtarı gerekli.'));
}

async function fystackAddress({ activate = false } = {}) {
  if (!configured) throw errorWith(503, 'Fystack Sandbox ayarları eksik.');
  if (!['XLM', 'USDC'].includes(fystackAsset)) throw errorWith(503, 'FYSTACK_ASSET değeri XLM veya USDC olmalı.');
  const sdk = new FystackSDK({ environment: Environment.Sandbox, logger: false,
    credentials: { apiKey: process.env.FYSTACK_API_KEY, apiSecret: process.env.FYSTACK_API_SECRET } });
  const result = await sdk.getDepositAddressByAssetId(process.env.FYSTACK_WALLET_ID, process.env.FYSTACK_STELLAR_ASSET_ID);
  const address = result.address || result.data?.address;
  if (!isAddress(address)) throw errorWith(502, 'Fystack geçerli bir Stellar hesap adresi döndürmedi.');
  if (activate && fystackAsset === 'XLM') await fundTestnetAccount(address);
  const account = await readHorizon(`/accounts/${address}`).catch(error => {
    if (error.horizonStatus === 404) throw errorWith(422, 'Fystack cüzdanını Stellar Testnet üzerinde Friendbot ile etkinleştirin.');
    throw error;
  });
  if (fystackAsset === 'USDC' && !account.balances.some(balance => balance.asset_code === 'USDC'
    && balance.asset_issuer === usdcIssuer && balance.is_authorized !== false)) {
    throw errorWith(422, 'Fystack cüzdanında Stellar Testnet USDC trustline açılmalı.');
  }
  return address;
}

app.disable('x-powered-by');
app.use('/api', express.json({ limit: '24kb' }), (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
app.get('/api/config', (_req, res) => res.json({ configured, fystackAsset, protected: Boolean(adminToken) }));

app.get('/api/invoices', authorize, (_req, res) => {
  if (!getState('seed')) {
    if (!configured) createInvoice({ project: 'Web sitesi tasarımı', client: 'Studio Norte',
      total: amountUnits(100), deposit: amountUnits(30), asset: 'XLM', mode: 'demo', receiver: demoReceiver() });
    setState('seed', '1');
  }
  const invoices = db.prepare('SELECT * FROM invoices ORDER BY created DESC').all();
  res.json(invoices.map(viewInvoice));
});

app.post('/api/invoices', authorize, async (req, res) => {
  const { project, client, total, deposit, mode } = req.body || {};
  const requestedTotal = amountUnits(total);
  const requestedDeposit = amountUnits(deposit);
  if (typeof project !== 'string' || project.trim().length < 2 || project.length > 100
    || typeof client !== 'string' || client.trim().length < 2 || client.length > 80) {
    throw errorWith(400, 'Proje ve müşteri adını girin.');
  }
  if (!Number.isSafeInteger(requestedTotal) || !Number.isSafeInteger(requestedDeposit)
    || requestedDeposit <= 0 || requestedDeposit >= requestedTotal) {
    throw errorWith(400, 'Kapora sıfırdan büyük ve toplam tutardan küçük olmalı.');
  }
  if (!['demo', 'sandbox'].includes(mode)) throw errorWith(400, 'Geçersiz ödeme ortamı.');
  const isDemo = mode === 'demo';
  if (isDemo && requestedTotal > amountUnits(100)) throw errorWith(400, 'Örnek cüzdan için toplam tutar en fazla 100 XLM olabilir.');
  const receiver = isDemo ? demoReceiver() : await once('fystack-address', fystackAddress);
  res.status(201).json(viewInvoice(createInvoice({ project: project.trim(), client: client.trim(), total: requestedTotal,
    deposit: requestedDeposit, asset: isDemo ? 'XLM' : fystackAsset, mode, receiver })));
});

app.post('/api/fystack/check', authorize, async (req, res) => {
  const activate = req.body?.activate === true;
  const address = await once(`fystack-address-${activate}`, () => fystackAddress({ activate }));
  res.json({ address, asset: fystackAsset });
});

app.post('/api/invoices/:id/sandbox-demo', authorize, async (req, res) => {
  const invoice = invoiceById(req);
  const stage = req.body?.stage;
  if (invoice.mode !== 'sandbox' || invoice.asset !== 'XLM' || invoice.total > amountUnits(100) || !stages.has(stage)) {
    throw errorWith(400, 'Sandbox komut demosu yalnızca 100 XLM veya daha küçük Stellar Testnet tahsilatları için çalışır.');
  }
  if (activeDemoRequests >= 3) throw errorWith(429, 'Örnek cüzdan meşgul. Biraz sonra tekrar deneyin.');
  activeDemoRequests++;
  try { res.json(await payDemo(invoice, stage)); }
  finally { activeDemoRequests--; }
});

app.get('/api/pay/:id', (req, res) => res.json(viewInvoice(invoiceById(req))));
app.post('/api/pay/:id/sync', async (req, res) => {
  const invoice = invoiceById(req);
  const hash = req.body?.hash;
  if (hash !== undefined) {
    if (typeof hash !== 'string' || !hashPattern.test(hash)) throw errorWith(400, 'Geçerli bir Stellar işlem kimliği girin.');
    await reconcileHash(invoice, hash);
    return res.json(viewInvoice(invoice));
  }
  res.json(await syncInvoice(invoice));
});

app.post('/api/pay/:id/prepare', async (req, res) => {
  const invoice = invoiceById(req);
  if (!isAddress(req.body?.address)) throw errorWith(400, 'Geçerli bir Stellar cüzdan adresi gerekli.');
  const current = await syncInvoice(invoice);
  const nextStage = current.stages.find(stage => stage.due > 0);
  if (!nextStage || nextStage.id !== req.body.stage) throw errorWith(409, 'Ödeme durumu değişti. Sayfayı yenileyin.');
  const transaction = await makePayment(invoice, nextStage, req.body.address);
  res.json({ xdr: transaction.toXDR(), networkPassphrase: Networks.TESTNET });
});

let activeDemoRequests = 0;
app.post('/api/pay/:id/demo', async (req, res) => {
  const invoice = invoiceById(req);
  const stage = req.body?.stage;
  if (invoice.mode !== 'demo' || !stages.has(stage)) throw errorWith(400, 'Bu bağlantıda örnek cüzdan kullanılamaz.');
  if (activeDemoRequests >= 3) throw errorWith(429, 'Örnek cüzdan meşgul. Biraz sonra tekrar deneyin.');
  activeDemoRequests++;
  try { res.json(await payDemo(invoice, stage)); }
  finally { activeDemoRequests--; }
});

app.post('/api/fystack/webhook', async (req, res) => {
  if (!verifyKey || !hashPattern.test(verifyKey)) throw errorWith(503, 'Webhook doğrulama anahtarı ayarlanmadı.');
  const signature = req.get('x-webhook-signature');
  if (!/^[a-f0-9]{128}$/i.test(signature || '') || !verifyEd25519(verifyKey, req.body, signature)) {
    throw errorWith(401, 'Webhook imzası geçersiz.');
  }
  const event = req.body;
  const payload = event.payload;
  if (event.event !== 'deposit.confirmed' || payload?.wallet_id !== process.env.FYSTACK_WALLET_ID
    || !hashPattern.test(payload?.tx_hash || '') || !isAddress(payload?.to_address)) return res.sendStatus(204);
  const transaction = await readHorizon(`/transactions/${payload.tx_hash}`);
  const id = /^KL([a-f0-9]{24})[KB]$/.exec(transaction.memo || '')?.[1];
  const invoice = id && getInvoice(id);
  if (invoice?.mode === 'sandbox' && invoice.receiver === payload.to_address) await reconcileHash(invoice, payload.tx_hash);
  res.sendStatus(204);
});

app.use('/api', (_req, _res, next) => next(errorWith(404, 'İstek bulunamadı.')));
app.use((error, _req, res, _next) => {
  const known = Number.isInteger(error.status) && error.status >= 400 && error.status < 500;
  const status = known ? error.status : error.status === 503 ? 503 : 502;
  if (!known) console.error(error.name, error.horizonStatus || error.response?.status || error.status || error.code || 'upstream');
  res.status(status).json({ error: (known && error.type !== 'entity.parse.failed') || error.status === 503 ? error.message
    : 'Bağlantı tamamlanamadı. Stellar Testnet veya Fystack ayarlarını kontrol edip tekrar deneyin.' });
});

if (process.argv.includes('--dev')) {
  const { createServer } = await import('vite');
  const vite = await createServer({
    appType: 'spa',
    server: { middlewareMode: true, fs: { deny: ['.env', '.env.*', '**/.git/**', '**/.data/**', '**/*.{crt,pem,sqlite,sqlite-wal,sqlite-shm}'] } }
  });
  app.use(vite.middlewares);
} else {
  app.use(express.static('dist'));
  app.get(/.*/, (_req, res) => res.sendFile(resolve('dist/index.html')));
}
app.listen(port, host, () => console.log(`KaporaLink http://${host}:${port}`));
