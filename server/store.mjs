import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const file = process.env.DB_PATH || '.data/kaporalink.sqlite';
if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
export const db = new DatabaseSync(file);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS invoices (
    id TEXT PRIMARY KEY, project TEXT NOT NULL, client TEXT NOT NULL,
    total INTEGER NOT NULL, deposit INTEGER NOT NULL, asset TEXT NOT NULL,
    mode TEXT NOT NULL, receiver TEXT NOT NULL, created TEXT NOT NULL, owner TEXT
  );
  CREATE TABLE IF NOT EXISTS payments (
    operation TEXT PRIMARY KEY, invoice TEXT NOT NULL REFERENCES invoices(id),
    stage TEXT NOT NULL, amount INTEGER NOT NULL, hash TEXT NOT NULL, date TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS state (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`);
if (!db.prepare('PRAGMA table_info(invoices)').all().some(column => column.name === 'owner')) {
  db.exec('ALTER TABLE invoices ADD COLUMN owner TEXT');
}
db.exec('CREATE INDEX IF NOT EXISTS invoices_owner_created ON invoices(owner, created DESC)');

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

export const getInvoice = id => db.prepare('SELECT * FROM invoices WHERE id = ?').get(id);
export const getState = key => db.prepare('SELECT value FROM state WHERE key = ?').get(key)?.value;
export const setState = (key, value) => db.prepare('INSERT OR REPLACE INTO state VALUES (?, ?)').run(key, value);
export const deleteState = key => db.prepare('DELETE FROM state WHERE key = ?').run(key);

export function createInvoice({ project, client, total, deposit, asset, mode, receiver, owner = null }) {
  const id = randomBytes(12).toString('hex');
  db.prepare('INSERT INTO invoices (id, project, client, total, deposit, asset, mode, receiver, created, owner) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(id, project, client, total, deposit, asset, mode, receiver, new Date().toISOString(), owner);
  return getInvoice(id);
}

export const stageMemo = (invoice, stage) => `KL${invoice.id}${stage === 'deposit' ? 'K' : 'B'}`;

export function recordPayment(invoice, stage, payment) {
  db.prepare('INSERT OR IGNORE INTO payments VALUES (?, ?, ?, ?, ?, ?)')
    .run(payment.operation, invoice.id, stage, payment.amount, payment.hash, payment.date);
}

export function viewInvoice(invoice) {
  const payments = db.prepare('SELECT stage, amount, hash, date FROM payments WHERE invoice = ? ORDER BY date, operation').all(invoice.id);
  const stages = [['deposit', invoice.deposit], ['balance', invoice.total - invoice.deposit]].map(([id, target]) => {
    const received = payments.filter(payment => payment.stage === id).reduce((sum, payment) => sum + payment.amount, 0);
    return { id, target, received, due: Math.max(0, target - received), memo: stageMemo(invoice, id) };
  });
  const due = stages.reduce((sum, stage) => sum + stage.due, 0);
  const status = due === 0 ? 'paid' : stages[0].due === 0 ? 'balance' : 'deposit';
  const { owner, ...publicInvoice } = invoice;
  return { ...publicInvoice, stages, payments, due, status, received: invoice.total - due };
}
