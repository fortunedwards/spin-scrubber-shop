import pg from 'pg';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL to the Neon PostgreSQL connection string before migrating.');

const { Pool } = pg;
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ordersPath = path.join(root, 'data', 'orders.json');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2, connectionTimeoutMillis: 10_000 });

try {
  await pool.query(await readFile(path.join(root, 'server', 'schema.sql'), 'utf8'));
  let orders;
  try { orders = JSON.parse(await readFile(ordersPath, 'utf8')); }
  catch (err) { if (err.code === 'ENOENT') orders = []; else throw err; }
  for (const order of orders) {
    await pool.query(
      'INSERT INTO orders (id, created_at, status, assigned_to, total, savings, order_data) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb) ON CONFLICT (id) DO NOTHING',
      [order.id, order.createdAt, order.status || 'new', order.assignedTo || null, order.total, order.savings || 0, JSON.stringify(order)],
    );
  }
  process.stdout.write(`PostgreSQL schema is ready; ${orders.length} local orders were processed.\n`);
} finally {
  await pool.end();
}
