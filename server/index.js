import 'dotenv/config';
import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  initDatabase,
  findUserByUsername,
  findUserById,
  createUser,
  updateUserChips,
  recordHandResult,
  insertGameHistory,
  getRecentHistory,
} from './database.js';
import { hashPassword, verifyPassword, generateToken, authMiddleware, socketAuth } from './auth.js';
import { PokerGame, generateRoomCode } from './poker.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
const httpServer = createServer(app);

// Izinkan semua origin localhost/LAN di dev (Vite bisa pindah port kalau 5173 dipakai,
// dan teman di jaringan yang sama akan mengakses lewat IP LAN, bukan localhost).
const corsOrigin = (origin, callback) => {
  // Production: izinkan origin normal (Render pakai https).
  if (process.env.NODE_ENV === 'production') return callback(null, true);

  // Dev: izinkan hanya localhost/LAN agar aman.
  if (!origin || /^http:\/\/(localhost|127\.0\.0\.1|\d+\.\d+\.\d+\.\d+):\d+$/.test(origin)) {
    return callback(null, true);
  }
  callback(new Error('Origin tidak diizinkan'));
};

const io = new Server(httpServer, {
  cors: { origin: corsOrigin, credentials: true },
});

app.use(cors({ origin: corsOrigin, credentials: true }));
app.use(express.json());

const rooms = new Map();
const userSockets = new Map();
const turnTimers = new Map(); // roomCode -> setTimeout handle, untuk timer giliran & auto-play

// ─── REST API ───────────────────────────────────────────────

app.post('/api/register', async (req, res) => {
  const { username, email, password } = req.body;
  if (!username || !email || !password) {
    return res.status(400).json({ error: 'Semua field wajib diisi' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password minimal 6 karakter' });
  }
  try {
    const user = await createUser({ username, email, passwordHash: hashPassword(password) });
    const token = generateToken(user);
    res.json({ token, user: { id: user.id, username, email, chips: user.chips, games_played: 0, games_won: 0 } });
  } catch (e) {
    if (e.code === 'UNIQUE_VIOLATION') {
      return res.status(409).json({ error: 'Username atau email sudah digunakan' });
    }
    console.error(e);
    res.status(500).json({ error: 'Gagal mendaftar' });
  }
});

app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Username dan password wajib diisi' });
  }
  const user = await findUserByUsername(username);
  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'Username atau password salah' });
  }
  const token = generateToken(user);
  res.json({
    token,
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      chips: user.chips,
      games_played: user.games_played,
      games_won: user.games_won,
      is_guest: !!user.is_guest,
    },
  });
});

app.post('/api/guest-login', async (req, res) => {
  let username;
  let attempts = 0;
  do {
    username = `Tamu${Math.floor(1000 + Math.random() * 9000)}`;
    attempts++;
  } while ((await findUserByUsername(username)) && attempts < 30);

  const email = `${username.toLowerCase()}@guest.local`;
  const randomPassword = Math.random().toString(36).slice(2);

  try {
    const user = await createUser({ username, email, passwordHash: hashPassword(randomPassword), isGuest: true });
    const token = generateToken(user);
    res.json({
      token,
      user: { id: user.id, username, email, chips: user.chips, games_played: 0, games_won: 0, is_guest: true },
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Gagal masuk sebagai tamu, coba lagi' });
  }
});

app.get('/api/profile', authMiddleware, async (req, res) => {
  const user = await findUserById(req.user.id);
  if (!user) return res.status(404).json({ error: 'User tidak ditemukan' });
  res.json({
    id: user.id,
    username: user.username,
    email: user.email,
    chips: user.chips,
    games_played: user.games_played,
    games_won: user.games_won,
    is_guest: !!user.is_guest,
    created_at: user.created_at,
  });
});

app.get('/api/history', authMiddleware, async (req, res) => {
  const history = await getRecentHistory(20);
  res.json(history);
});

app.get('/api/rooms', authMiddleware, (_req, res) => {
  const list = [];
  for (const [code, game] of rooms) {
    if (game.phase === 'waiting' || game.phase === 'finished') {
      list.push({
        code,
        players: game.players.length,
        maxPlayers: game.maxPlayers,
        smallBlind: game.smallBlind,
        bigBlind: game.bigBlind,
      });
    }
  }
  res.json(list);
});

// ─── Serve build client (React) - satu layanan untuk API + Socket.IO + frontend ──
const clientDistPath = path.join(__dirname, '..', 'client', 'dist');
app.use(express.static(clientDistPath));
app.get(/^\/(?!api|socket\.io).*/, (_req, res) => {
  res.sendFile(path.join(clientDistPath, 'index.html'));
});

// ─── Socket.IO ───────────────────────────────────────────────

io.use(socketAuth);

function broadcastRoom(game) {
  for (const p of game.players) {
    if (p.socketId) {
      io.to(p.socketId).emit('gameState', game.getPublicState(p.userId));
    }
  }
}

function clearTurnTimer(roomCode) {
  const handle = turnTimers.get(roomCode);
  if (handle) {
    clearTimeout(handle);
    turnTimers.delete(roomCode);
  }
}

// Menjadwalkan auto-play (check/fold otomatis atau pemakaian time bank) saat giliran
// pemain habis waktu, mengikuti this.turnStartedAt & this.turnDurationMs di PokerGame.
function scheduleTurnTimer(game) {
  clearTurnTimer(game.roomCode);
  const bettingPhases = ['preflop', 'flop', 'turn', 'river'];
  if (!bettingPhases.includes(game.phase) || !game.turnStartedAt) return;

  const elapsed = Date.now() - game.turnStartedAt;
  const remaining = Math.max(0, game.turnDurationMs - elapsed);

  // setTimeout tidak menunggu async agar tidak mengunci event loop.
  const handle = setTimeout(() => { void handleTurnTimeout(game.roomCode); }, remaining);
  turnTimers.set(game.roomCode, handle);
}

async function handleTurnTimeout(roomCode) {
  try {
    const game = rooms.get(roomCode);
    if (!game) return;

    const result = game.performTimeoutAction();
    if (result.skipped) return;

    if (game.phase === 'finished') {
      const handResult = {
        winners: game.winners.map(w => ({ userId: w.userId, username: w.username, amount: Math.floor(game.pot / game.winners.length) })),
        pot: game.pot,
        winningHand: game.winningHand,
      };
      await saveGameResult(game, handResult);
    }

    broadcastRoom(game);
    scheduleTurnTimer(game);
  } catch (e) {
    console.error('Error saat handle turn timeout:', e);
  }
}

async function saveGameResult(game, result) {
  if (!result?.winners?.length) return;
  const winner = result.winners[0];
  const players = game.players.map(p => ({ userId: p.userId, username: p.username, chips: p.chips }));

  try {
    await insertGameHistory({
      roomCode: game.roomCode,
      winnerId: winner.userId,
      winnerUsername: winner.username,
      pot: result.pot,
      players,
    });

    await Promise.all(game.players.map(p => {
      const won = result.winners.some(w => w.userId === p.userId);
      return recordHandResult(p.userId, p.chips, won);
    }));
  } catch (e) {
    console.error('Gagal menyimpan hasil game:', e);
  }
}

io.on('connection', (socket) => {
  const { id: userId, username } = socket.user;
  userSockets.set(userId, socket.id);

  socket.emit('connected', { userId, username });

  socket.on('createRoom', async ({ smallBlind, bigBlind, maxPlayers, buyIn }, cb) => {
    let code;
    do { code = generateRoomCode(); } while (rooms.has(code));

    const user = await findUserById(userId);
    if (!user) return cb({ error: 'User tidak ditemukan' });
    const game = new PokerGame(code, { smallBlind: smallBlind || 50, bigBlind: bigBlind || 100, maxPlayers: maxPlayers || 6 });
    const result = game.addPlayer(userId, username, Math.min(buyIn || user.chips, user.chips), socket.id);
    if (result.error) return cb({ error: result.error });

    rooms.set(code, game);
    socket.join(code);
    cb({ success: true, roomCode: code });
    broadcastRoom(game);
  });

  socket.on('joinRoom', async ({ roomCode, buyIn }, cb) => {
    const code = roomCode?.toUpperCase();
    const game = rooms.get(code);
    if (!game) return cb({ error: 'Ruangan tidak ditemukan' });

    const alreadyInRoom = game.players.find(p => p.userId === userId);
    if (alreadyInRoom) {
      // Pemain sudah ada di ruangan (misalnya host yang baru membuatnya, atau reconnect) - jangan error, cukup sambungkan ulang socket-nya.
      game.reconnectPlayer(userId, socket.id);
      socket.join(code);
      cb({ success: true, roomCode: code });
      broadcastRoom(game);
      return;
    }

    const user = await findUserById(userId);
    if (!user) return cb({ error: 'User tidak ditemukan' });
    const result = game.addPlayer(userId, username, Math.min(buyIn || user.chips, user.chips), socket.id);
    if (result.error) return cb({ error: result.error });

    game.reconnectPlayer(userId, socket.id);
    socket.join(code);
    cb({ success: true, roomCode: code });
    broadcastRoom(game);
  });

  socket.on('leaveRoom', async ({ roomCode }, cb) => {
    const game = rooms.get(roomCode);
    if (!game) return cb({ error: 'Ruangan tidak ditemukan' });

    const player = game.players.find(p => p.userId === userId);
    if (player) {
      await updateUserChips(userId, player.chips);
    }

    game.removePlayer(userId);
    socket.leave(roomCode);

    if (game.players.length === 0) {
      rooms.delete(roomCode);
      clearTurnTimer(roomCode);
    } else {
      broadcastRoom(game);
      scheduleTurnTimer(game);
    }
    cb({ success: true });
  });

  socket.on('setReady', ({ roomCode, ready }, cb) => {
    const game = rooms.get(roomCode);
    if (!game) return cb({ error: 'Ruangan tidak ditemukan' });

    const result = game.setReady(userId, ready);
    if (result.error) return cb({ error: result.error });

    broadcastRoom(game);
    cb({ success: true });
  });

  socket.on('startGame', async ({ roomCode }, cb) => {
    const game = rooms.get(roomCode);
    if (!game) return cb({ error: 'Ruangan tidak ditemukan' });

    const host = game.players[0];
    if (host.userId !== userId) return cb({ error: 'Hanya host yang bisa mulai' });

    const result = game.startGame();
    if (result.error) return cb({ error: result.error });

    if (game.phase === 'finished') {
      const handResult = {
        winners: game.winners.map(w => ({ userId: w.userId, username: w.username, amount: Math.floor(game.pot / game.winners.length) })),
        pot: game.pot,
        winningHand: game.winningHand,
      };
      await saveGameResult(game, handResult);
    }

    broadcastRoom(game);
    scheduleTurnTimer(game);
    cb({ success: true });
  });

  socket.on('action', async ({ roomCode, action, amount }, cb) => {
    const game = rooms.get(roomCode);
    if (!game) return cb({ error: 'Ruangan tidak ditemukan' });

    const result = game.playerAction(userId, action, amount);
    if (result.error) return cb({ error: result.error });

    if (game.phase === 'finished') {
      const handResult = {
        winners: game.winners.map(w => ({ userId: w.userId, username: w.username, amount: Math.floor(game.pot / game.winners.length) })),
        pot: game.pot,
        winningHand: game.winningHand,
      };
      await saveGameResult(game, handResult);
    }

    broadcastRoom(game);
    scheduleTurnTimer(game);
    cb({ success: true });
  });

  socket.on('useTimeBank', ({ roomCode }, cb) => {
    const game = rooms.get(roomCode);
    if (!game) return cb({ error: 'Ruangan tidak ditemukan' });

    const result = game.useTimeBank(userId);
    if (result.error) return cb({ error: result.error });

    broadcastRoom(game);
    scheduleTurnTimer(game);
    cb({ success: true });
  });

  socket.on('disconnect', () => {
    userSockets.delete(userId);
    for (const [code, game] of rooms) {
      const player = game.players.find(p => p.userId === userId);
      if (player) {
        if (game.phase === 'waiting' || game.phase === 'finished') {
          game.removePlayer(userId);
          if (game.players.length === 0) {
            rooms.delete(code);
            clearTurnTimer(code);
          } else {
            broadcastRoom(game);
          }
        } else {
          // Jangan hapus pemain dari hand yang sedang berjalan - biarkan timer
          // giliran yang menangani (auto-fold/time bank) supaya adil bagi pemain lain.
          player.socketId = null;
        }
      }
    }
  });
});

const PORT = process.env.PORT || 3002;

initDatabase()
  .then(() => {
    httpServer.listen(PORT, () => {
      console.log(`🃏 Poker BB Server berjalan di http://localhost:${PORT}`);
    });
  })
  .catch((e) => {
    console.error('Gagal inisialisasi database:', e);
    process.exit(1);
  });
