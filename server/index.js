import express from 'express';
import { notifyNewOrder } from './notify.js';
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import pg from 'pg';

const { Pool } = pg;

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(await readFile(path.join(root, 'shared/config.json'), 'utf8'));
const nigeriaLgas = JSON.parse(await readFile(path.join(root, 'shared/nigeria-lgas.json'), 'utf8')).lgasByState;
const dataDir = process.env.DATA_DIR || path.join(root, 'data');
const ordersFile = path.join(dataDir, 'orders.json');
const databaseUrl = process.env.DATABASE_URL || '';
if ((process.env.NODE_ENV === 'production' || process.env.RAILWAY_ENVIRONMENT) && !databaseUrl) {
  throw new Error('DATABASE_URL is required in production. Configure the Neon PostgreSQL connection on Railway.');
}
const pool = databaseUrl ? new Pool({ connectionString: databaseUrl, max: 10, idleTimeoutMillis: 30_000, connectionTimeoutMillis: 10_000 }) : null;
if (pool) {
  await pool.query(await readFile(path.join(root, 'server/schema.sql'), 'utf8'));
  console.log('Order storage connected to PostgreSQL.');
} else {
  await mkdir(dataDir, { recursive: true });
  console.warn('DATABASE_URL is unset; using the local JSON order store for development.');
}

const legacyStatuses = { contacted: 'confirmed', processing: 'sent_to_supplier' };
function normalizeOrders(orders) {
  return orders.map((order) => ({
    ...order,
    status: legacyStatuses[order.status] || order.status || 'new',
    statusHistory: Array.isArray(order.statusHistory) ? order.statusHistory.map((event) => ({ ...event, status: legacyStatuses[event.status] || event.status })) : [],
  }));
}

async function readOrders() {
  if (pool) {
    const result = await pool.query('SELECT order_data FROM orders ORDER BY created_at DESC');
    return normalizeOrders(result.rows.map((row) => row.order_data));
  }
  try {
    return normalizeOrders(JSON.parse(await readFile(ordersFile, 'utf8')));
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err; // never overwrite a file we could not read
  }
}

// Saves run one at a time so two orders cannot overwrite each other.
let queue = Promise.resolve();
function saveOrder(order) {
  const job = queue.then(async () => {
    if (pool) {
      await pool.query('INSERT INTO orders (id, created_at, status, assigned_to, total, savings, order_data) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)', [order.id, order.createdAt, order.status, order.assignedTo, order.total, order.savings, JSON.stringify(order)]);
      return;
    }
    const orders = await readOrders();
    orders.push(order);
    await writeFile(`${ordersFile}.tmp`, JSON.stringify(orders, null, 2));
    await rename(`${ordersFile}.tmp`, ordersFile);
  });
  queue = job.catch(() => {});
  return job;
}

function updateStoredOrder(id, update) {
  const job = queue.then(async () => {
    if (pool) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await client.query('SELECT order_data FROM orders WHERE id = $1 FOR UPDATE', [id]);
        if (result.rowCount === 0) { await client.query('ROLLBACK'); return null; }
        const order = update(normalizeOrders([result.rows[0].order_data])[0]);
        await client.query('UPDATE orders SET created_at = $2, status = $3, assigned_to = $4, total = $5, savings = $6, order_data = $7::jsonb WHERE id = $1', [order.id, order.createdAt, order.status, order.assignedTo, order.total, order.savings, JSON.stringify(order)]);
        await client.query('COMMIT');
        return order;
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally { client.release(); }
    }
    const orders = await readOrders();
    const index = orders.findIndex((order) => order.id === id);
    if (index < 0) return null;
    orders[index] = update(orders[index]);
    await writeFile(`${ordersFile}.tmp`, JSON.stringify(orders, null, 2));
    await rename(`${ordersFile}.tmp`, ordersFile);
    return orders[index];
  });
  queue = job.catch(() => {});
  return job;
}

// Simple spam guard: 8 order attempts per address every 10 minutes.
const hits = new Map();
function rateLimit(req, res, next) {
  const now = Date.now();
  const recent = (hits.get(req.ip) || []).filter((t) => now - t < 600_000);
  if (recent.length >= 8) return res.status(429).json({ error: 'Too many attempts. Please message us on WhatsApp.' });
  hits.set(req.ip, [...recent, now]);
  next();
}

const clean = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const orderStatuses = ['new', 'confirmed', 'sent_to_supplier', 'dispatched', 'delivered', 'closed', 'no_response', 'cancelled', 'out_of_stock', 'delivery_failed', 'rejected_at_door', 'faulty_or_damaged', 'refunded'];
const issueStatuses = new Set(['no_response', 'cancelled', 'out_of_stock', 'delivery_failed', 'rejected_at_door', 'faulty_or_damaged', 'refunded']);
const configuredAdmins = (process.env.ADMIN_USERS || '').split(';').map((entry) => {
  const [id, name, token] = entry.split('|');
  return id && name && token ? { id, name, token } : null;
}).filter((user) => user && /^[a-z0-9-]+$/.test(user.id) && user.token.length >= 24);
if (configuredAdmins.length === 0 && process.env.ADMIN_TOKEN) {
  configuredAdmins.push({ id: 'admin', name: 'Admin', token: process.env.ADMIN_TOKEN });
}
function requireAdmin(req, res, next) {
  const given = Buffer.from((req.get('authorization') || '').replace(/^Bearer\s+/i, ''));
  const admin = configuredAdmins.find(({ token }) => {
    const expected = Buffer.from(token);
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
  if (!admin || (req.get('x-admin-user') && req.get('x-admin-user') !== admin.id)) {
    return res.status(401).json({ error: 'Unauthorised' });
  }
  req.adminUser = { id: admin.id, name: admin.name };
  next();
}

const app = express();
// Set TRUST_PROXY=1 when hosted behind one proxy, so each visitor has their own limit.
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY));
const allowedOrigins = (process.env.CORS_ORIGINS || (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:5173,http://localhost:4173'))
  .split(',').map((origin) => origin.trim().replace(/\/$/, '')).filter(Boolean);
app.use('/api', (req, res, next) => {
  const origin = (req.get('origin') || '').replace(/\/$/, '');
  const sameOrigin = `${req.protocol}://${req.get('host')}`.replace(/\/$/, '');
  if (origin && origin !== sameOrigin && !allowedOrigins.includes(origin)) return res.status(403).json({ error: 'This website is not allowed to use the order API.' });
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Admin-User');
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
app.use(express.json({ limit: '10kb' }));

app.get('/api/health', async (req, res, next) => {
  try {
    if (pool) await pool.query('SELECT 1');
    res.json({ ok: true, storage: pool ? 'postgresql' : 'local-json' });
  } catch (err) { next(err); }
});

app.post('/api/orders', rateLimit, async (req, res, next) => {
  try {
    const body = req.body || {};
    if (body.website) return res.status(400).json({ error: 'Order rejected.' }); // hidden bot trap

    const name = clean(body.name, 80);
    const phone = clean(body.phone, 30).replace(/[\s()-]/g, '');
    const address = clean(body.address, 250);
    const deliveryState = clean(body.state, 80);
    const city = clean(body.city, 80);
    const notes = clean(body.notes, 500);
    const quantity = Number(body.quantity);

    if (name.length < 2) return res.status(400).json({ error: 'Enter your name.' });
    if (!/^(\+?234|0)[789]\d{9}$/.test(phone)) return res.status(400).json({ error: 'Enter a valid Nigerian phone number.' });
    if (address.length < 8) return res.status(400).json({ error: 'Enter your full delivery address.' });
    if (!config.states.includes(deliveryState)) return res.status(400).json({ error: 'Choose a state in Nigeria.' });
    if (!nigeriaLgas[deliveryState]?.includes(city)) return res.status(400).json({ error: 'Choose a valid city or LGA for the selected state.' });
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > config.maxQuantity) {
      return res.status(400).json({ error: `Choose between 1 and ${config.maxQuantity}.` });
    }

    const total = config.bundlePrices[quantity - 1];
    const originalTotal = config.originalPrice * quantity;
    const savings = originalTotal - total;

    const order = {
      id: `EH-${randomBytes(6).toString('hex').toUpperCase()}`,
      createdAt: new Date().toISOString(),
      name, phone, address, state: deliveryState, city, notes, quantity,
      total, originalTotal, savings, // worked out here, never trusted from the browser
      status: 'new',
      assignedTo: null,
      statusHistory: [{ status: 'new', at: new Date().toISOString(), by: { id: 'system', name: 'System' } }],
    };
    await saveOrder(order);
    // The order is already saved, so an email problem must not fail it.
    notifyNewOrder(order).catch((err) => console.error(`Email failed for ${order.id}:`, err.message));
    res.status(201).json({ id: order.id, quantity: order.quantity, total: order.total, originalTotal: order.originalTotal, savings: order.savings });
  } catch (err) {
    next(err);
  }
});

app.get('/api/orders', requireAdmin, async (req, res, next) => {
  try {
    res.json(await readOrders());
  } catch (err) {
    next(err);
  }
});

app.get('/api/admin/orders', requireAdmin, async (req, res, next) => {
  try {
    const orders = await readOrders();
    orders.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    res.json(orders);
  } catch (err) { next(err); }
});

app.get('/api/admin/session', requireAdmin, (req, res) => {
  res.json({ user: req.adminUser, users: configuredAdmins.map(({ id, name }) => ({ id, name })) });
});

app.patch('/api/admin/orders/:id', requireAdmin, async (req, res, next) => {
  try {
    const body = req.body || {};
    const current = await readOrders().then((orders) => orders.find((order) => order.id === req.params.id));
    if (!current) return res.status(404).json({ error: 'Order not found.' });
    const allowed = new Set(['name', 'phone', 'address', 'state', 'city', 'notes', 'adminNotes', 'quantity', 'status', 'assignedTo', 'followUpAt', 'issueReason', 'riderName', 'riderPhone', 'deliveryDate', 'refundAmount', 'refundDate']);
    if (Object.keys(body).some((key) => !allowed.has(key))) return res.status(400).json({ error: 'Unsupported order field.' });
    const next = { ...current };
    if ('name' in body) next.name = clean(body.name, 80);
    if ('phone' in body) next.phone = clean(body.phone, 30).replace(/[\s()-]/g, '');
    if ('address' in body) next.address = clean(body.address, 250);
    if ('state' in body) next.state = clean(body.state, 80);
    if ('city' in body) next.city = clean(body.city, 80);
    if ('notes' in body) next.notes = clean(body.notes, 500);
    if ('adminNotes' in body) next.adminNotes = clean(body.adminNotes, 2000);
    if ('quantity' in body) next.quantity = Number(body.quantity);
    if ('status' in body) next.status = clean(body.status, 30);
    if ('assignedTo' in body) next.assignedTo = clean(body.assignedTo, 60) || null;
    if ('followUpAt' in body) next.followUpAt = clean(body.followUpAt, 40) || null;
    if ('issueReason' in body) next.issueReason = clean(body.issueReason, 500);
    if ('riderName' in body) next.riderName = clean(body.riderName, 100);
    if ('riderPhone' in body) next.riderPhone = clean(body.riderPhone, 30);
    if ('deliveryDate' in body) next.deliveryDate = clean(body.deliveryDate, 40) || null;
    if ('refundAmount' in body) next.refundAmount = Number(body.refundAmount || 0);
    if ('refundDate' in body) next.refundDate = clean(body.refundDate, 40) || null;
    if (next.name.length < 2) return res.status(400).json({ error: 'Enter a valid customer name.' });
    if (!/^\+?234[789]\d{9}$/.test(next.phone) && !/^0[789]\d{9}$/.test(next.phone)) return res.status(400).json({ error: 'Enter a valid Nigerian phone number.' });
    if (next.address.length < 8) return res.status(400).json({ error: 'Enter a full delivery address.' });
    if (!config.states.includes(next.state) || !nigeriaLgas[next.state]?.includes(next.city)) return res.status(400).json({ error: 'Choose a valid state and LGA.' });
    if (!Number.isInteger(next.quantity) || next.quantity < 1 || next.quantity > config.maxQuantity) return res.status(400).json({ error: `Choose between 1 and ${config.maxQuantity} units.` });
    if (!orderStatuses.includes(next.status)) return res.status(400).json({ error: 'Choose a valid order status.' });
    if (next.assignedTo && !configuredAdmins.some((user) => user.id === next.assignedTo)) return res.status(400).json({ error: 'Choose a valid staff owner.' });
    if (issueStatuses.has(next.status) && !next.issueReason?.trim()) return res.status(400).json({ error: 'Add a reason for this exception status.' });
    if (next.status === 'dispatched' && (!next.riderName || !next.riderPhone)) return res.status(400).json({ error: 'Add the rider name and phone number before dispatch.' });
    if (next.status === 'refunded' && (!(next.refundAmount > 0) || !next.refundDate)) return res.status(400).json({ error: 'Add the refund amount and date.' });
    if (next.riderPhone && !/^[+\d][\d\s()-]{6,24}$/.test(next.riderPhone)) return res.status(400).json({ error: 'Enter a valid rider phone number.' });
    next.total = config.bundlePrices[next.quantity - 1];
    next.originalTotal = config.originalPrice * next.quantity;
    next.savings = next.originalTotal - next.total;
    const updated = await updateStoredOrder(req.params.id, (order) => {
      const now = new Date().toISOString();
      const statusHistory = Array.isArray(order.statusHistory) ? [...order.statusHistory] : [{ status: order.status || 'new', at: order.createdAt, by: { id: 'system', name: 'System' } }];
      const activityLog = Array.isArray(order.activityLog) ? [...order.activityLog] : [];
      if (order.status !== next.status) {
        statusHistory.push({ status: next.status, at: now, by: req.adminUser, issueReason: next.issueReason || '' });
        activityLog.push({ type: 'status', text: `Status changed from ${order.status || 'new'} to ${next.status}`, at: now, by: req.adminUser });
      }
      if ((order.assignedTo || null) !== (next.assignedTo || null)) {
        const owner = configuredAdmins.find((user) => user.id === next.assignedTo);
        activityLog.push({ type: 'assignment', text: owner ? `Assigned to ${owner.name}` : 'Order unassigned', at: now, by: req.adminUser });
      }
      if (Object.keys(body).some((key) => key !== 'status' && key !== 'assignedTo')) activityLog.push({ type: 'edit', text: 'Order details updated', at: now, by: req.adminUser });
      return { ...next, statusHistory, activityLog: activityLog.slice(-100) };
    });
    if (!updated) return res.status(404).json({ error: 'Order not found.' });
    res.json(updated);
  } catch (err) { next(err); }
});

app.use(express.static(path.join(root, 'dist')));

app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: 'Something went wrong. Please try again.' });
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Shop running on http://localhost:${port}`));
