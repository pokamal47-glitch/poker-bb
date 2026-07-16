import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getRooms, getHistory } from '../api';
import { getSocket } from '../socket';

export default function Lobby() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [rooms, setRooms] = useState([]);
  const [history, setHistory] = useState([]);
  const [joinCode, setJoinCode] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [settings, setSettings] = useState({ smallBlind: 50, bigBlind: 100, maxPlayers: 6, buyIn: 5000 });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 5000);
    return () => clearInterval(interval);
  }, []);

  const loadData = async () => {
    try {
      const [r, h] = await Promise.all([getRooms(), getHistory()]);
      setRooms(r);
      setHistory(h);
    } catch { /* ignore */ }
  };

  const createRoom = () => {
    setError('');
    setLoading(true);
    const socket = getSocket();
    socket.emit('createRoom', settings, (res) => {
      setLoading(false);
      if (res.error) { setError(res.error); return; }
      navigate(`/room/${res.roomCode}`);
    });
  };

  const joinRoom = (code) => {
    setError('');
    setLoading(true);
    const socket = getSocket();
    socket.emit('joinRoom', { roomCode: code || joinCode, buyIn: settings.buyIn }, (res) => {
      setLoading(false);
      if (res.error) { setError(res.error); return; }
      navigate(`/room/${res.roomCode}`);
    });
  };

  return (
    <div className="lobby-page">
      <header className="lobby-header">
        <div className="header-left">
          <span className="logo">🃏 Poker BB</span>
        </div>
        <div className="header-right">
          <div className="chip-display">
            <span className="chip-icon">🪙</span>
            <span>{user.chips?.toLocaleString()} chips</span>
          </div>
          <div className="user-info">
            <span className="username">
              {user.username}
              {user.is_guest && <span className="guest-badge">TAMU</span>}
            </span>
            <span className="stats">{user.games_won}W / {user.games_played}G</span>
          </div>
          <button className="btn btn-ghost" onClick={logout}>Keluar</button>
        </div>
      </header>

      <main className="lobby-main">
        <section className="lobby-actions">
          <div className="action-card">
            <h2>Buat Ruangan</h2>
            <p>Buat ruangan baru dan undang temanmu</p>
            <button className="btn btn-primary" onClick={() => setShowCreate(!showCreate)}>
              {showCreate ? 'Tutup' : '+ Buat Ruangan'}
            </button>

            {showCreate && (
              <div className="create-form">
                <div className="form-row">
                  <label>Small Blind</label>
                  <input type="number" value={settings.smallBlind} onChange={e => setSettings({ ...settings, smallBlind: +e.target.value })} />
                </div>
                <div className="form-row">
                  <label>Big Blind</label>
                  <input type="number" value={settings.bigBlind} onChange={e => setSettings({ ...settings, bigBlind: +e.target.value })} />
                </div>
                <div className="form-row">
                  <label>Max Pemain</label>
                  <input type="number" min={2} max={6} value={settings.maxPlayers} onChange={e => setSettings({ ...settings, maxPlayers: +e.target.value })} />
                </div>
                <div className="form-row">
                  <label>Buy-in</label>
                  <input type="number" value={settings.buyIn} onChange={e => setSettings({ ...settings, buyIn: +e.target.value })} />
                </div>
                <button className="btn btn-primary btn-full" onClick={createRoom} disabled={loading}>
                  Buat & Masuk
                </button>
              </div>
            )}
          </div>

          <div className="action-card">
            <h2>Gabung Ruangan</h2>
            <p>Masukkan kode ruangan dari temanmu</p>
            <div className="join-form">
              <input
                type="text"
                placeholder="Kode ruangan (contoh: ABC123)"
                value={joinCode}
                onChange={e => setJoinCode(e.target.value.toUpperCase())}
                maxLength={6}
              />
              <button className="btn btn-secondary" onClick={() => joinRoom()} disabled={loading || joinCode.length < 6}>
                Gabung
              </button>
            </div>
          </div>
        </section>

        {error && <div className="error-msg center">{error}</div>}

        <section className="rooms-list">
          <h2>Ruangan Tersedia</h2>
          {rooms.length === 0 ? (
            <p className="empty-msg">Belum ada ruangan. Buat ruangan pertama!</p>
          ) : (
            <div className="rooms-grid">
              {rooms.map(r => (
                <div key={r.code} className="room-card" onClick={() => joinRoom(r.code)}>
                  <span className="room-code">{r.code}</span>
                  <span className="room-info">{r.players}/{r.maxPlayers} pemain</span>
                  <span className="room-blinds">Blind {r.smallBlind}/{r.bigBlind}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="history-section">
          <h2>Riwayat Permainan</h2>
          {history.length === 0 ? (
            <p className="empty-msg">Belum ada riwayat permainan</p>
          ) : (
            <div className="history-list">
              {history.map(h => (
                <div key={h.id} className="history-item">
                  <span className="history-winner">🏆 {h.winner_username}</span>
                  <span className="history-pot">Pot: {h.pot?.toLocaleString()}</span>
                  <span className="history-room">Ruangan: {h.room_code}</span>
                  <span className="history-date">{new Date(h.created_at).toLocaleString('id-ID')}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
