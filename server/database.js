import pg from 'pg';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  console.warn(
    '\n⚠️  DATABASE_URL belum diset. Data TIDAK akan tersimpan permanen.\n' +
    '   Buat database gratis di https://neon.tech, lalu set DATABASE_URL di file server/.env\n' +
    '   (lihat server/.env.example untuk contoh format).\n'
  );
}

const pool = DATABASE_URL
  ? new Pool({ connectionString: DATABASE_URL, ssl: { rejectUnauthorized: false } })
  : null;

// Fallback lokal (JSON file) dipakai HANYA kalau DATABASE_URL belum diset, supaya
// pengembangan lokal tetap bisa jalan tanpa perlu setup database dulu.
const DATA_DIR = path.join(__dirname, 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const HISTORY_FILE = path.join(DATA_DIR, 'history.json');
if (!pool && !fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

function readJSON(file, fallback) {
  try {
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf-8'));
  } catch { /* corrupt file */ }
  return fallback;
}
function writeJSON(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf-8');
}

let localUsers = pool ? null : readJSON(USERS_FILE, []);
let localHistory = pool ? null : readJSON(HISTORY_FILE, []);
let nextUserId = localUsers && localUsers.length > 0 ? Math.max(...localUsers.map(u => u.id)) + 1 : 1;
let nextHistoryId = localHistory && localHistory.length > 0 ? Math.max(...localHistory.map(h => h.id)) + 1 : 1;

export async function initDatabase() {
  if (!pool) return; // mode fallback JSON lokal, tidak perlu init tabel
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      chips INTEGER DEFAULT 10000,
      games_played INTEGER DEFAULT 0,
      games_won INTEGER DEFAULT 0,
      is_guest BOOLEAN DEFAULT FALSE,
      created_at TIMESTAMPTZ DEFAULT now()
    );
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS game_history (
      id SERIAL PRIMARY KEY,
      room_code TEXT NOT NULL,
      winner_id INTEGER REFERENCES users(id),
      winner_username TEXT,
      pot INTEGER,
      players JSONB,
      created_at TIMESTAMPTZ DEFAULT now()
    );
  `);
  console.log('✓ Database (Neon Postgres) siap - tabel users & game_history tersedia');
}

// ─── API async, dipakai di seluruh index.js ─────────────────────────────────

export async function findUserByUsername(username) {
  if (!pool) return localUsers.find(u => u.username === username) || null;
  const { rows } = await pool.query('SELECT * FROM users WHERE username = $1', [username]);
  return rows[0] || null;
}

export async function findUserById(id) {
  if (!pool) return localUsers.find(u => u.id === id) || null;
  const { rows } = await pool.query('SELECT * FROM users WHERE id = $1', [id]);
  return rows[0] || null;
}

export async function createUser({ username, email, passwordHash, isGuest = false }) {
  if (!pool) {
    if (localUsers.some(u => u.username === username || u.email === email)) {
      const err = new Error('UNIQUE constraint failed');
      err.code = 'UNIQUE_VIOLATION';
      throw err;
    }
    const user = {
      id: nextUserId++,
      username,
      email,
      password_hash: passwordHash,
      chips: 10000,
      games_played: 0,
      games_won: 0,
      is_guest: isGuest,
      created_at: new Date().toISOString(),
    };
    localUsers.push(user);
    writeJSON(USERS_FILE, localUsers);
    return user;
  }

  try {
    const { rows } = await pool.query(
      `INSERT INTO users (username, email, password_hash, is_guest)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [username, email, passwordHash, isGuest]
    );
    return rows[0];
  } catch (e) {
    if (e.code === '23505') { // unique_violation di Postgres
      const err = new Error('UNIQUE constraint failed');
      err.code = 'UNIQUE_VIOLATION';
      throw err;
    }
    throw e;
  }
}

export async function updateUserChips(userId, chips) {
  if (!pool) {
    const u = localUsers.find(u => u.id === userId);
    if (u) { u.chips = chips; writeJSON(USERS_FILE, localUsers); }
    return;
  }
  await pool.query('UPDATE users SET chips = $1 WHERE id = $2', [chips, userId]);
}

export async function recordHandResult(userId, chips, won) {
  if (!pool) {
    const u = localUsers.find(u => u.id === userId);
    if (u) {
      u.chips = chips;
      u.games_played += 1;
      u.games_won += won ? 1 : 0;
      writeJSON(USERS_FILE, localUsers);
    }
    return;
  }
  await pool.query(
    'UPDATE users SET chips = $1, games_played = games_played + 1, games_won = games_won + $2 WHERE id = $3',
    [chips, won ? 1 : 0, userId]
  );
}

export async function insertGameHistory({ roomCode, winnerId, winnerUsername, pot, players }) {
  if (!pool) {
    const entry = {
      id: nextHistoryId++,
      room_code: roomCode,
      winner_id: winnerId,
      winner_username: winnerUsername,
      pot,
      players,
      created_at: new Date().toISOString(),
    };
    localHistory.push(entry);
    writeJSON(HISTORY_FILE, localHistory);
    return;
  }
  await pool.query(
    `INSERT INTO game_history (room_code, winner_id, winner_username, pot, players)
     VALUES ($1, $2, $3, $4, $5)`,
    [roomCode, winnerId, winnerUsername, pot, JSON.stringify(players)]
  );
}

export async function getRecentHistory(limit = 20) {
  if (!pool) {
    return [...localHistory].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, limit);
  }
  const { rows } = await pool.query(
    'SELECT * FROM game_history ORDER BY created_at DESC LIMIT $1',
    [limit]
  );
  return rows.map(r => ({ ...r, players: typeof r.players === 'string' ? JSON.parse(r.players) : r.players }));
}
