import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { neon, types } from '@neondatabase/serverless';

const schema = [
  `CREATE TABLE IF NOT EXISTS invoices (
    id TEXT PRIMARY KEY, project TEXT NOT NULL, client TEXT NOT NULL,
    total BIGINT NOT NULL, deposit BIGINT NOT NULL, asset TEXT NOT NULL,
    mode TEXT NOT NULL, receiver TEXT NOT NULL, created TEXT NOT NULL, owner TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS payments (
    operation TEXT PRIMARY KEY, invoice TEXT NOT NULL REFERENCES invoices(id),
    stage TEXT NOT NULL, amount BIGINT NOT NULL, hash TEXT NOT NULL, date TEXT NOT NULL
  )`,
  'CREATE INDEX IF NOT EXISTS payments_invoice ON payments(invoice)',
  'CREATE TABLE IF NOT EXISTS state (key TEXT PRIMARY KEY, value TEXT NOT NULL)',
  `CREATE TABLE IF NOT EXISTS wallet_challenges (
    id TEXT PRIMARY KEY, address TEXT NOT NULL, message TEXT NOT NULL, expires BIGINT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS wallet_sessions (
    digest TEXT PRIMARY KEY, address TEXT NOT NULL, expires BIGINT NOT NULL
  )`,
  'CREATE INDEX IF NOT EXISTS wallet_challenges_expiry ON wallet_challenges(expires)',
  'CREATE INDEX IF NOT EXISTS wallet_challenges_address ON wallet_challenges(address)',
  'CREATE INDEX IF NOT EXISTS wallet_sessions_expiry ON wallet_sessions(expires)',
];
const ownerIndex = 'CREATE INDEX IF NOT EXISTS invoices_owner_created ON invoices(owner, created DESC)';
const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;

function openSQLite() {
  const file = process.env.DB_PATH || '.data/kaporalink.sqlite';
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const sqlite = new DatabaseSync(file);
  sqlite.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON');
  for (const statement of schema) sqlite.exec(statement);
  if (!sqlite.prepare('PRAGMA table_info(invoices)').all().some(column => column.name === 'owner')) {
    sqlite.exec('ALTER TABLE invoices ADD COLUMN owner TEXT');
  }
  sqlite.exec(ownerIndex);
  return {
    all: (statement, ...parameters) => sqlite.prepare(statement).all(...parameters),
    run: (statement, ...parameters) => sqlite.prepare(statement).run(...parameters),
    close: () => sqlite.close(),
  };
}

function openPostgres() {
  const sql = neon(connectionString);
  const asNumber = {
    getTypeParser(oid, format) {
      return oid === types.builtins.INT8 ? Number : types.getTypeParser(oid, format);
    },
  };
  let ready;
  async function query(statement, parameters) {
    ready ??= sql.transaction([
      // Cold starts can initialize the same database concurrently.
      sql`SELECT pg_advisory_xact_lock(127934)`,
      ...[...schema, ownerIndex].map(command => sql.query(command, [])),
    ], { fetchOptions: { signal: AbortSignal.timeout(15_000) } }).catch(error => {
      ready = undefined;
      throw error;
    });
    await ready;
    let parameter = 0;
    return sql.query(statement.replace(/\?/g, () => `$${++parameter}`), parameters, {
      fullResults: true,
      types: asNumber,
      fetchOptions: { signal: AbortSignal.timeout(15_000) },
    });
  }
  return {
    all: async (statement, ...parameters) => (await query(statement, parameters)).rows,
    run: async (statement, ...parameters) => ({ changes: (await query(statement, parameters)).rowCount }),
  };
}

function unavailable() {
  throw Object.assign(new Error('The hosted database has not been configured.'), { status: 503 });
}

const adapter = connectionString ? openPostgres()
  : process.env.VERCEL ? { all: unavailable, run: unavailable } : openSQLite();

export const db = {
  all: adapter.all,
  async get(statement, ...parameters) {
    const [row] = await adapter.all(statement, ...parameters);
    return row;
  },
  run: adapter.run,
  close: adapter.close,
};
