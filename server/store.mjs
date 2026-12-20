import { randomBytes } from 'node:crypto';
import { db } from './database.mjs';

export { db };

export const units = 10_000_000;
export function amountUnits(value) {
  const match = /^(\d{1,7})(?:[.,](\d{1,7}))?$/.exec(String(value).trim());
  if (!match) return NaN;
  return Number(match[1]) * units + Number((match[2] || '').padEnd(7, '0'));
}

export function amountText(value) {
  const fraction = String(value % units).padStart(7, '0').replace(/0+$/, '');
  return `${Math.floor(value / units)}${fraction ? `.${fraction}` : ''}`;
}

export const getInvoice = id => db.get('SELECT * FROM invoices WHERE id = ?', id);
export const getState = async key => (await db.get('SELECT value FROM state WHERE key = ?', key))?.value;
export const setState = (key, value) => db.run('INSERT INTO state VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, value);
export const deleteState = key => db.run('DELETE FROM state WHERE key = ?', key);

export async function getOrCreateState(key, makeValue) {
  const existing = await getState(key);
  if (existing !== undefined) return existing;
  const value = makeValue();
  const inserted = await db.run('INSERT INTO state VALUES (?, ?) ON CONFLICT(key) DO NOTHING', key, value);
  return inserted.changes ? value : getState(key);
}

export async function createInvoice({ project, client, total, deposit, asset, mode, receiver, owner = null, id }) {
  const invoiceId = id || randomBytes(12).toString('hex');
  const created = new Date().toISOString();
  await db.run(`INSERT INTO invoices (id, project, client, total, deposit, asset, mode, receiver, created, owner)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING`,
  invoiceId, project, client, total, deposit, asset, mode, receiver, created, owner);
  return id ? getInvoice(invoiceId) : { id: invoiceId, project, client, total, deposit, asset, mode, receiver, created, owner };
}

export const stageMemo = (invoice, stage) => `KL${invoice.id}${stage === 'deposit' ? 'K' : 'B'}`;

export function recordPayment(invoice, stage, payment) {
  return db.run('INSERT INTO payments VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(operation) DO NOTHING',
    payment.operation, invoice.id, stage, payment.amount, payment.hash, payment.date);
}

export async function viewInvoice(invoice) {
  const payments = await db.all('SELECT stage, amount, hash, date FROM payments WHERE invoice = ? ORDER BY date, operation', invoice.id);
  const stages = [['deposit', invoice.deposit], ['balance', invoice.total - invoice.deposit]].map(([id, target]) => {
    const received = payments.filter(payment => payment.stage === id).reduce((sum, payment) => sum + payment.amount, 0);
    return { id, target, received, due: Math.max(0, target - received), memo: stageMemo(invoice, id) };
  });
  const due = stages.reduce((sum, stage) => sum + stage.due, 0);
  const status = due === 0 ? 'paid' : stages[0].due === 0 ? 'balance' : 'deposit';
  const { owner, ...publicInvoice } = invoice;
  return { ...publicInvoice, stages, payments, due, status, received: invoice.total - due };
}
