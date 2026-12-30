import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const { Client } = pg;

// Resolve sql/ directory relative to this script so cwd does not matter
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

// Keep synced with sql/init.sql and Database.md
const REQUIRED_TABLES = [
  'sources',
  'quick_actions',
  'transactions',
  'savings_buckets',
  'bucket_allocations',
  'app_settings',
];

const REQUIRED_VIEWS = ['sources_overview'];
const REQUIRED_RPCS = ['log_transaction', 'update_bucket_splits'];

/**
 * Lightweight zero-dependency .env loader for local `npm run db:init` usage.
 * Existing process.env values always take precedence over file values.
 */
async function loadEnvFiles() {
  const candidates = ['.env.local', '.env'];
  for (const filename of candidates) {
    const filePath = path.join(PROJECT_ROOT, filename);
    try {
      const content = await fs.readFile(filePath, 'utf8');
      for (const rawLine of content.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith('#')) continue;
        const eqIdx = line.indexOf('=');
        if (eqIdx === -1) continue;
        const key = line.slice(0, eqIdx).trim();
        let val = line.slice(eqIdx + 1).trim();
        if (
          (val.startsWith('"') && val.endsWith('"')) ||
          (val.startsWith("'") && val.endsWith("'"))
        ) {
          val = val.slice(1, -1);
        }
        if (key && process.env[key] === undefined) {
          process.env[key] = val;
        }
      }
    } catch (err) {
      // Ignore missing .env files silently
      if (err?.code !== 'ENOENT') {
        console.warn(`[trakr-db] Could not read ${filename}:`, err.message);
      }
    }
  }
}

/**
 * Determines SSL configuration safely for local Postgres vs. Supabase cloud.
 */
function resolveSsl(connectionString) {
  if (process.env.PGSSLMODE === 'disable') return false;
  try {
    const parsed = new URL(connectionString);
    const localHosts = new Set(['localhost', '127.0.0.1', '::1', 'db', 'postgres']);
    if (localHosts.has(parsed.hostname)) return false;
  } catch {
    // Fall through to SSL enabled for remote URIs
  }
  return { rejectUnauthorized: false };
}

/**
 * Inspects PostgreSQL catalogs to find any missing tables, views, or RPCs.
 */
async function findMissingObjects(client) {
  const [tableRes, viewRes, rpcRes] = await Promise.all([
    client.query(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = 'public'
         AND table_type = 'BASE TABLE'
         AND table_name = ANY($1::text[])`,
      [REQUIRED_TABLES],
    ),
    client.query(
      `SELECT table_name
       FROM information_schema.views
       WHERE table_schema = 'public'
         AND table_name = ANY($1::text[])`,
      [REQUIRED_VIEWS],
    ),
    client.query(
      `SELECT DISTINCT p.proname AS rpc_name
       FROM pg_proc p
       JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public'
         AND p.proname = ANY($1::text[])`,
      [REQUIRED_RPCS],
    ),
  ]);

  const existingTables = new Set(tableRes.rows.map((r) => r.table_name));
  const existingViews = new Set(viewRes.rows.map((r) => r.table_name));
  const existingRpcs = new Set(rpcRes.rows.map((r) => r.rpc_name));

  return {
    missingTables: REQUIRED_TABLES.filter((t) => !existingTables.has(t)),
    missingViews: REQUIRED_VIEWS.filter((v) => !existingViews.has(v)),
    missingRpcs: REQUIRED_RPCS.filter((r) => !existingRpcs.has(r)),
  };
}

async function bootstrap() {
  await loadEnvFiles();

  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    console.log('[trakr-db] DATABASE_URL not set; skipping automatic DDL bootstrap.');
    return;
  }

  const client = new Client({
    connectionString: databaseUrl,
    ssl: resolveSsl(databaseUrl),
    connectionTimeoutMillis: 10000,
  });

  await client.connect();

  try {
    const { missingTables, missingViews, missingRpcs } = await findMissingObjects(client);
    const hasMissing =
      missingTables.length > 0 || missingViews.length > 0 || missingRpcs.length > 0;

    // init.sql is idempotent, so always apply it: this also upgrades older schemas (new columns, RLS).
    if (hasMissing || process.env.TRAKR_SKIP_UPGRADE !== "1") {
      console.log('[trakr-db] Missing database objects detected:', {
        tables: missingTables,
        views: missingViews,
        rpcs: missingRpcs,
      });
      const initSql = await fs.readFile(path.join(PROJECT_ROOT, 'sql', 'init.sql'), 'utf8');
      await client.query(initSql);
      console.log('[trakr-db] Schema, view, and RPCs created/verified.');
    } else {
      console.log('[trakr-db] All required tables, views, and RPCs already exist.');
    }

  } finally {
    await client.end();
  }
}

bootstrap().catch((err) => {
  console.error('[trakr-db] Bootstrap failed:', err);
  process.exit(1);
});