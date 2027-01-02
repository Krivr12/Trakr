import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const { Client } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

async function loadEnvFiles() {
  for (const filename of ['.env.local', '.env']) {
    const filePath = path.join(PROJECT_ROOT, filename);
    try {
      const content = await fs.readFile(filePath, 'utf8');
      for (const rawLine of content.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith('#')) continue;
        const eqIdx = line.indexOf('=');
        if (eqIdx === -1) continue;
        const key = line.slice(0, eqIdx).trim();
        const val = line.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
        if (key && !(key in process.env)) {
          process.env[key] = val;
        }
      }
    } catch {
      // Ignore missing env files
    }
  }
}

function resolveSsl(connectionString) {
  if (process.env.PGSSLMODE === 'disable') return false;
  try {
    const parsed = new URL(connectionString);
    const localHosts = new Set(['localhost', '127.0.0.1', '::1', 'db', 'postgres']);
    if (localHosts.has(parsed.hostname)) return false;
  } catch {
    // Use SSL by default for remote Postgres hosts
  }
  return { rejectUnauthorized: false };
}

/**
 * Cleans the Supabase PostgreSQL database so you can start fresh with your own data:
 *   - Deletes all rows from transactions, quick_actions, bucket_allocations, savings_buckets
 *   - Resets all sources to balance = 0.00 (or deletes sources too if `--all` is passed)
 *
 * Usage:
 *   npm run db:clean         (keeps sources at ₱0.00, wipes everything else)
 *   npm run db:clean -- --all (wipes sources too)
 */
async function cleanDatabase() {
  await loadEnvFiles();

  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl || databaseUrl.includes('YOUR_PASSWORD') || databaseUrl.includes('YOUR_PROJECT_REF')) {
    console.error('[trakr-clean] DATABASE_URL is missing or still a placeholder in .env / .env.local.');
    process.exit(1);
  }

  const wipeSources = process.argv.includes('--all');
  const client = new Client({
    connectionString: databaseUrl,
    ssl: resolveSsl(databaseUrl),
    connectionTimeoutMillis: 10000,
  });

  await client.connect();

  try {
    await client.query('BEGIN');

    const txRes = await client.query('DELETE FROM public.transactions');
    const qaRes = await client.query('DELETE FROM public.quick_actions');
    const allocRes = await client.query('DELETE FROM public.bucket_allocations');
    const bucketRes = await client.query('DELETE FROM public.savings_buckets');

    let sourceSummary = '';
    if (wipeSources) {
      const srcRes = await client.query('DELETE FROM public.sources');
      sourceSummary = `sources deleted: ${srcRes.rowCount ?? 0}`;
    } else {
      const srcRes = await client.query('UPDATE public.sources SET balance = 0.00, deleted_at = NULL');
      await client.query(`
        UPDATE public.sources
        SET accent_token = 'var(--orange)', accent_soft_token = 'var(--orange-soft)'
        WHERE LOWER(name) = 'maribank'
      `);
      await client.query(`
        UPDATE public.sources
        SET accent_token = 'var(--sky)', accent_soft_token = 'var(--sky-soft)'
        WHERE LOWER(name) = 'gcash'
      `);
      sourceSummary = `sources zeroed to ₱0.00: ${srcRes.rowCount ?? 0}`;
    }

    await client.query('COMMIT');

    console.log('[trakr-clean] Database cleaned successfully:');
    console.log(`  - transactions deleted:       ${txRes.rowCount ?? 0}`);
    console.log(`  - quick_actions deleted:      ${qaRes.rowCount ?? 0}`);
    console.log(`  - bucket_allocations deleted: ${allocRes.rowCount ?? 0}`);
    console.log(`  - savings_buckets deleted:    ${bucketRes.rowCount ?? 0}`);
    console.log(`  - ${sourceSummary}`);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    await client.end();
  }
}

cleanDatabase().catch((err) => {
  console.error('[trakr-clean] Clean failed:', err);
  process.exit(1);
});
