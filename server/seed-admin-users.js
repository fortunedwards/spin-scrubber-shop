import { createInterface } from 'node:readline';
import { readFile } from 'node:fs/promises';
import { randomBytes, scrypt as scryptCallback } from 'node:crypto';
import { promisify } from 'node:util';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const scrypt = promisify(scryptCallback);
const { Pool } = pg;
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL in .env to your Neon database before seeding staff accounts.');
if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== 'function') throw new Error('Run this command in an interactive terminal so passwords are not echoed.');

function readPassword(label) {
  return new Promise((resolve, reject) => {
    const input = process.stdin;
    let password = '';
    process.stdout.write(label);
    input.setRawMode(true);
    input.resume();
    const finish = (error) => {
      input.setRawMode(false);
      input.pause();
      input.removeListener('data', onData);
      process.stdout.write('\n');
      if (error) reject(error); else resolve(password);
    };
    const onData = (buffer) => {
      for (const char of buffer.toString('utf8')) {
        if (char === '\u0003') return finish(new Error('Password entry cancelled.'));
        if (char === '\r' || char === '\n') return finish();
        if (char === '\u0008' || char === '\u007f') {
          if (password.length) { password = password.slice(0, -1); process.stdout.write('\b \b'); }
        } else if (char >= ' ' && char !== '\u007f') { password += char; process.stdout.write('*'); }
      }
    };
    input.on('data', onData);
  });
}

const accounts = [
  { id: 'staff-1', name: 'Fortune O.' },
  { id: 'staff-2', name: 'Mosunmola O.' },
];
const credentials = [];
for (const account of accounts) {
  let password;
  while (true) {
    password = await readPassword(`Set a password for ${account.name} (at least 12 characters): `);
    if (password.length < 12) { process.stdout.write('Use at least 12 characters.\n'); continue; }
    if (password.length > 256) { process.stdout.write('Use no more than 256 characters.\n'); continue; }
    const confirmation = await readPassword('Confirm password: ');
    if (password === confirmation) break;
    process.stdout.write('Passwords did not match. Try again.\n');
  }
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, 64);
  credentials.push({ ...account, salt: salt.toString('hex'), hash: Buffer.from(hash).toString('hex') });
  password = '';
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2, connectionTimeoutMillis: 10_000 });
try {
  await pool.query(await readFile(path.join(root, 'server', 'schema.sql'), 'utf8'));
  for (const account of credentials) {
    await pool.query('DELETE FROM admin_sessions WHERE user_id = $1', [account.id]);
    await pool.query(
      `INSERT INTO admin_users (id, display_name, password_salt, password_hash, is_active)
       VALUES ($1, $2, $3, $4, TRUE)
       ON CONFLICT (id) DO UPDATE SET display_name = EXCLUDED.display_name,
         password_salt = EXCLUDED.password_salt, password_hash = EXCLUDED.password_hash,
         is_active = TRUE, updated_at = NOW()`,
      [account.id, account.name, account.salt, account.hash],
    );
  }
  process.stdout.write('Fortune O. and Mosunmola O. staff accounts are stored in Neon.\n');
} finally {
  await pool.end();
}
