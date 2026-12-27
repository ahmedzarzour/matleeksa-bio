import { Pool } from '@neondatabase/serverless';
import { attachDatabasePool } from '@vercel/functions';

let _pool = null;
let _schemaPromise = null;

/**
 * Lazily initializes and returns the shared Neon Postgres connection pool.
 */
export function getPool() {
  const connectionString =
    process.env.DATABASE_URL ??
    process.env.POSTGRES_URL ??
    process.env.DATABASE_URL_UNPOOLED;
  if (!connectionString) {
    throw new Error('DATABASE_URL environment variable is missing.');
  }
  if (!_pool) {
    _pool = new Pool({ connectionString });
    attachDatabasePool(_pool);
  }
  return _pool;
}

const SCHEMA_STATEMENTS = [
  'CREATE SEQUENCE IF NOT EXISTS vip_member_code_seq START 1001',
  `CREATE TABLE IF NOT EXISTS vip_members (
    id SERIAL PRIMARY KEY,
    customer_code TEXT UNIQUE NOT NULL,
    full_name TEXT NOT NULL,
    phone_e164 TEXT UNIQUE NOT NULL,
    birth_day SMALLINT CHECK (birth_day IS NULL OR (birth_day BETWEEN 1 AND 31)),
    birth_month SMALLINT CHECK (birth_month IS NULL OR (birth_month BETWEEN 1 AND 12)),
    favorite_category TEXT NOT NULL DEFAULT 'dine_in',
    referral_source TEXT NOT NULL DEFAULT 'table_qr',
    whatsapp_opt_in BOOLEAN NOT NULL DEFAULT TRUE,
    total_visits INTEGER NOT NULL DEFAULT 0 CHECK (total_visits >= 0),
    total_spend NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (total_spend >= 0),
    current_tier TEXT NOT NULL DEFAULT 'member' CHECK (current_tier IN ('member', 'silver', 'gold', 'vip')),
    last_visit_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS vip_visits (
    id SERIAL PRIMARY KEY,
    member_id INTEGER NOT NULL REFERENCES vip_members(id) ON DELETE CASCADE,
    receipt_number TEXT UNIQUE NOT NULL,
    amount_sar NUMERIC(10, 2) NOT NULL CHECK (amount_sar > 0),
    channel TEXT NOT NULL DEFAULT 'dine_in' CHECK (channel IN ('dine_in', 'takeaway')),
    staff_id TEXT NOT NULL,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS vip_rewards (
    id SERIAL PRIMARY KEY,
    member_id INTEGER NOT NULL REFERENCES vip_members(id) ON DELETE CASCADE,
    reward_code TEXT NOT NULL,
    title_ar TEXT NOT NULL,
    description_ar TEXT NOT NULL,
    min_spend_sar NUMERIC(10, 2) NOT NULL DEFAULT 0,
    max_discount_sar NUMERIC(10, 2),
    status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'redeemed', 'expired')),
    earned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ,
    redeemed_at TIMESTAMPTZ,
    redeemed_visit_id INTEGER REFERENCES vip_visits(id) ON DELETE SET NULL,
    redeemed_by TEXT
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS vip_rewards_unique_onetime_idx
    ON vip_rewards (member_id, reward_code)
    WHERE reward_code IN ('welcome_mojito', 'visit2_omali', 'visit3_appetizer', 'visit4_cap15')`,
  `CREATE UNIQUE INDEX IF NOT EXISTS vip_rewards_unique_active_recurring_idx
    ON vip_rewards (member_id, reward_code)
    WHERE status = 'available'`,
  `CREATE INDEX IF NOT EXISTS vip_visits_member_created_idx
    ON vip_visits (member_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS vip_members_last_visit_idx
    ON vip_members (last_visit_at)`,
  `CREATE TABLE IF NOT EXISTS vip_audit_logs (
    id SERIAL PRIMARY KEY,
    actor_role TEXT NOT NULL,
    action TEXT NOT NULL,
    member_id INTEGER,
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
];

/**
 * Ensures the VIP database schema exists once per warm function instance.
 */
export async function ensureSchema() {
  if (!_schemaPromise) {
    _schemaPromise = (async () => {
      const pool = getPool();
      for (const stmt of SCHEMA_STATEMENTS) {
        await pool.query(stmt);
      }
    })().catch((err) => {
      _schemaPromise = null;
      throw err;
    });
  }
  return _schemaPromise;
}

/**
 * Runs a callback inside an explicit ACID PostgreSQL transaction.
 */
export async function withTransaction(fn) {
  await ensureSchema();
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackErr) {
      console.error('Transaction rollback error:', rollbackErr);
    }
    throw err;
  } finally {
    client.release();
  }
}
