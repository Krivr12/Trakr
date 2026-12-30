import fs from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';

const { Client } = pg;

// Minimal request/response types so tsconfig passes without requiring @vercel/node
interface ServerlessRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
}

interface ServerlessResponse {
  status(code: number): ServerlessResponse;
  setHeader(name: string, value: string): void;
  json(payload: Record<string, unknown>): void;
}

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

function resolveSsl(connectionString: string): boolean | { rejectUnauthorized: boolean } {
  if (process.env.PGSSLMODE === 'disable') return false;
  try {
    const parsed = new URL(connectionString);
    const localHosts = new Set(['localhost', '127.0.0.1', '::1', 'db', 'postgres']);
    if (localHosts.has(parsed.hostname)) return false;
  } catch {
    // Use SSL for remote Postgres hosts by default
  }
  return { rejectUnauthorized: false };
}

function readHeader(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | undefined {
  const val = headers[name] ?? headers[name.toLowerCase()];
  return Array.isArray(val) ? val[0] : val;
}

/**
 * Optional Vercel Serverless Function: POST /api/bootstrap
 * Checks if Trakr tables/views/RPCs exist in Supabase; creates and seeds if missing.
 * Requires server-only DATABASE_URL environment variable (never prefix with VITE_).
 */
export default async function handler(
  req: ServerlessRequest,
  res: ServerlessResponse,
): Promise<void> {
  if (req.method !== 'POST' && req.method !== 'GET') {
    res.setHeader('Allow', 'GET, POST');
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }

  // Optional header guard if BOOTSTRAP_SECRET is configured on Vercel
  const expectedSecret = process.env.BOOTSTRAP_SECRET?.trim();
  if (req.method === 'POST' && expectedSecret) {
    const provided = readHeader(req.headers, 'x-bootstrap-secret');
    if (provided !== expectedSecret) {
      res.status(401).json({ ok: false, error: 'Unauthorized bootstrap request.' });
      return;
    }
  }

  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    res.status(503).json({
      ok: false,
      error: 'DATABASE_URL is not configured on the server. Run sql/init.sql in Supabase SQL Editor.',
    });
    return;
  }

  const client = new Client({
    connectionString: databaseUrl,
    ssl: resolveSsl(databaseUrl),
    connectionTimeoutMillis: 10000,
  });

  try {
    await client.connect();

    const [tableRes, viewRes, rpcRes] = await Promise.all([
      client.query<{ table_name: string }>(
        `SELECT table_name
         FROM information_schema.tables
         WHERE table_schema = 'public'
           AND table_type = 'BASE TABLE'
           AND table_name = ANY($1::text[])`,
        [REQUIRED_TABLES],
      ),
      client.query<{ table_name: string }>(
        `SELECT table_name
         FROM information_schema.views
         WHERE table_schema = 'public'
           AND table_name = ANY($1::text[])`,
        [REQUIRED_VIEWS],
      ),
      client.query<{ rpc_name: string }>(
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

    const missingTables = REQUIRED_TABLES.filter((t) => !existingTables.has(t));
    const missingViews = REQUIRED_VIEWS.filter((v) => !existingViews.has(v));
    const missingRpcs = REQUIRED_RPCS.filter((r) => !existingRpcs.has(r));

    // GET acts as a read-only readiness probe
    if (req.method === 'GET') {
      res.status(200).json({
        ok: true,
        ready:
          missingTables.length === 0 && missingViews.length === 0 && missingRpcs.length === 0,
        missingTables,
        missingViews,
        missingRpcs,
      });
      return;
    }

    let initializedSchema = false;
    

    // init.sql is idempotent: always apply it so older schemas get upgraded too.
    {
      const initSqlPath = path.join(process.cwd(), 'sql', 'init.sql');
      const initSql = await fs.readFile(initSqlPath, 'utf8');
      await client.query(initSql);
      initializedSchema = true;
    }

    res.status(200).json({
      ok: true,
      initializedSchema,

      message: initializedSchema
        ? 'Database tables verified and initialized.'
        : 'All required tables already exist.',
    });
  } catch (err) {
    console.error('[trakr-bootstrap] Error:', err);
    res.status(500).json({
      ok: false,
      error: 'Database bootstrap failed. Check server logs and DATABASE_URL connectivity.',
    });
  } finally {
    await client.end().catch(() => {
      // Ignore disconnect errors during cleanup
    });
  }
}