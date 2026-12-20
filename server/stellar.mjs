import { randomUUID } from 'node:crypto';
import { Asset, BASE_FEE, Horizon, Keypair, Memo, Networks, Operation, StrKey, TransactionBuilder } from '@stellar/stellar-sdk';
import { amountText, amountUnits, db, deleteState, getOrCreateState, getState, recordPayment, setState, stageMemo, viewInvoice } from './store.mjs';

export const horizonUrl = 'https://horizon-testnet.stellar.org';
export const horizon = new Horizon.Server(horizonUrl, { timeout: 15000 });
export const usdcIssuer = 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5';
export const isAddress = value => typeof value === 'string' && StrKey.isValidEd25519PublicKey(value);
const assetFor = code => code === 'USDC' ? new Asset(code, usdcIssuer) : Asset.native();
const inProgress = new Map();
let demoQueue = Promise.resolve();

export function once(key, operation) {
  if (inProgress.has(key)) return inProgress.get(key);
  const pending = Promise.resolve().then(operation).finally(() => inProgress.delete(key));
  inProgress.set(key, pending);
  return pending;
}

export async function readHorizon(path) {
  const response = await fetch(new URL(path, horizonUrl), { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw Object.assign(new Error(`Stellar Testnet returned an error (${response.status})`), { horizonStatus: response.status });
  return response.json();
}

export function demoReceiver() {
  return getOrCreateState('demo-receiver', () => Keypair.random().publicKey());
}

export async function fundTestnetAccount(address) {
  try {
    await readHorizon(`/accounts/${address}`);
    return;
  } catch (error) {
    if (error.horizonStatus !== 404) throw error;
  }
  const response = await fetch(`https://friendbot.stellar.org/?addr=${address}`, { signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`Friendbot could not fund the test account (${response.status})`);
}

export function matchPayment(invoice, operation, transaction) {
  const correctAsset = invoice.asset === 'XLM' ? operation.asset_type === 'native'
    : operation.asset_code === 'USDC' && operation.asset_issuer === usdcIssuer;
  if (operation.type !== 'payment' || operation.to !== invoice.receiver || !correctAsset
    || !transaction.successful || transaction.memo_type !== 'text' || Date.parse(operation.created_at) + 1000 < Date.parse(invoice.created)) return;
  const stage = ['deposit', 'balance'].find(name => transaction.memo === stageMemo(invoice, name));
  const amount = amountUnits(operation.amount);
  if (!stage || !Number.isSafeInteger(amount) || amount <= 0) return;
  return { stage, operation: operation.id, amount, hash: transaction.hash, date: operation.created_at };
}

function saveConfirmed(invoice, operation, transaction) {
  const payment = matchPayment(invoice, operation, transaction);
  if (payment) return recordPayment(invoice, payment.stage, payment);
}

export async function reconcileHash(invoice, hash) {
  const [transaction, operations] = await Promise.all([
    readHorizon(`/transactions/${hash}`), readHorizon(`/transactions/${hash}/operations?limit=200`)
  ]);
  for (const operation of operations._embedded.records) await saveConfirmed(invoice, operation, transaction);
}

export function syncInvoice(invoice) {
  return once(`sync-${invoice.id}`, async () => {
    let cursor = '';
    for (;;) {
      let page;
      try {
        page = await readHorizon(`/accounts/${invoice.receiver}/payments?order=desc&join=transactions&limit=200${cursor ? `&cursor=${cursor}` : ''}`);
      } catch (error) {
        if (error.horizonStatus === 404 && invoice.mode === 'demo') return viewInvoice(invoice);
        throw error;
      }
      const records = page._embedded.records;
      for (const operation of records) {
        if (Date.parse(operation.created_at) + 1000 < Date.parse(invoice.created)) return viewInvoice(invoice);
        if (operation.transaction) await saveConfirmed(invoice, operation, operation.transaction);
      }
      if (records.length < 200) return viewInvoice(invoice);
      cursor = records.at(-1).paging_token;
    }
  });
}

export async function makePayment(invoice, stage, source) {
  const account = await horizon.loadAccount(source);
  return new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
    .addOperation(Operation.payment({ destination: invoice.receiver, amount: amountText(stage.due), asset: assetFor(invoice.asset) }))
    .addMemo(Memo.text(stage.memo)).setTimeout(60).build();
}

async function useDemoWallet(pay) {
  const now = new Date().toISOString();
  // The lease outlives a hosted request and prevents concurrent use of the Stellar sequence.
  const lease = `${new Date(Date.now() + 120_000).toISOString()}|${randomUUID()}`;
  const lock = await db.run(`INSERT INTO state VALUES ('demo-payment-lease', ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value WHERE state.value < ?`, lease, now);
  if (!lock.changes) throw Object.assign(new Error('The sample wallet is busy. Try again in a moment.'), { status: 429 });
  try {
    return await pay();
  } finally {
    await db.run("DELETE FROM state WHERE key = 'demo-payment-lease' AND value = ?", lease);
  }
}

export function payDemo(invoice, stageId) {
  const task = demoQueue.then(() => useDemoWallet(async () => {
    const stateKey = `pending-${invoice.id}-${stageId}`;
    const synced = await syncInvoice(invoice);
    const pending = await getState(stateKey);
    const stage = synced.stages.find(item => item.due > 0);
    if (stage?.id !== stageId) {
      await deleteState(stateKey);
      return synced;
    }
    let transaction;
    if (pending) {
      transaction = TransactionBuilder.fromXDR(pending, Networks.TESTNET);
      const hash = transaction.hash().toString('hex');
      try {
        await reconcileHash(invoice, hash);
        await deleteState(stateKey);
        return viewInvoice(invoice);
      } catch (error) {
        if (error.horizonStatus !== 404) throw error;
      }
      if (Number(transaction.timeBounds.maxTime) < Date.now() / 1000 - 15) {
        await deleteState(stateKey);
        transaction = null;
      }
    }
    if (!transaction) {
      const secret = await getOrCreateState('demo-payer', () => Keypair.random().secret());
      const signer = Keypair.fromSecret(secret);
      await Promise.all([fundTestnetAccount(invoice.receiver), fundTestnetAccount(signer.publicKey())]);
      transaction = await makePayment(invoice, stage, signer.publicKey());
      transaction.sign(signer);
      await setState(stateKey, transaction.toXDR());
    }
    const result = await horizon.submitTransaction(transaction);
    await reconcileHash(invoice, result.hash);
    await deleteState(stateKey);
    return viewInvoice(invoice);
  }));
  demoQueue = task.catch(() => {});
  return task;
}
