import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const require = createRequire(new URL('../lib/db/package.json', import.meta.url));
const { Client } = require('pg');
if (!process.env.DATABASE_URL || process.env.DATABASE_URL.includes('YOUR_PASSWORD')) throw new Error('Set your local DATABASE_URL in .env first.');
const client = new Client({ connectionString: process.env.DATABASE_URL });
let connected = false;
try {
  await client.connect(); connected = true;
  const tables = await client.query("SELECT COUNT(*)::int AS count FROM information_schema.tables WHERE table_schema NOT IN ('pg_catalog','information_schema') AND table_type='BASE TABLE'");
  if (tables.rows[0].count) throw new Error('Restore stopped: use a NEW EMPTY database, not one that already contains tables.');
  const sql = await readFile(new URL('../database/jobconnect-development.sql', import.meta.url), 'utf8');
  await client.query('BEGIN');
  await client.query(sql);
  await client.query('COMMIT');
  console.log('Database restored successfully.');
} catch (error) {
  if (connected) await client.query('ROLLBACK').catch(() => {});
  console.error(error.message); process.exitCode = 1;
} finally { await client.end(); }
