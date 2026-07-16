import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getSocket } from '../socket';
import Card from '../components/Card';

const PHASE_LABELS = {
  waiting: 'Menunggu Pemain',
  preflop: 'Preflop',
  flop: 'Flop',
  turn: 'Turn',
  river: 'River',
  showdown: 'Showdown',
  finished: 'Selesai',
};

export default function GameRoom() {
  const { code } = useParams();
  const { user, updateUser } = useAuth();
  const navigate = useNavigate();
  const [game, setGame] = useState(null);
  const [error, setError] = useState('');
  const [raiseAmount, setRaiseAmount] = useState(0);
  const [message, setMessage] = useState('');
  const [now, setNow] = useState(Date.now());
  const clockOffsetRef = useRef(0); // serverNow - clientNow, untuk menyamakan countdown antar klien

  const handleGameState = useCallback((state) => {
    setGame(state);
    if (state.message) setMessage(state.message);
    if (state.serverNow) clockOffsetRef.current = state.serverNow - Date.now();
    const me = state.players?.find(p => p.userId === user.id);
    if (me) updateUser({ chips: me.chips });
  }, [user.id, updateUser]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) { navigate('/'); return; }

    socket.on('gameState', handleGameState);

    socket.emit('joinRoom', { roomCode: code }, (res) => {
      if (res.error) {
        setError(res.error);
        setTimeout(() => navigate('/'), 2000);
      }
    });

    return () => socket.off('gameState', handleGameState);
  }, [code, navigate, handleGameState]);

  // Timer visual per giliran - berdetak setiap 250ms selagi ada giliran aktif.
  useEffect(() => {
    if (!game?.turnStartedAt) return;
    const interval = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(interval);
  }, [game?.turnStartedAt]);

  const emit = (event, data, cb) => {
    const socket = getSocket();
    socket.emit(event, { roomCode: code, ...data }, (res) => {
      if (res?.error) setError(res.error);
      if (cb) cb(res);
    });
  };

  const myIndex = game?.players?.findIndex(p => p.userId === user.id) ?? -1;
  const me = game?.players?.[myIndex];
  const isMyTurn = game?.currentPlayerIndex === myIndex && game?.phase !== 'waiting' && game?.phase !== 'finished';
  const isHost = game?.players?.[0]?.userId === user.id;
  const allReady = game?.players?.length >= 2 && game?.players?.every(p => p.isReady);
  const toCall = me ? (game?.currentBet || 0) - (me.bet || 0) : 0;

  const serverNowEstimate = now + clockOffsetRef.current;
  const turnRemainingMs = game?.turnStartedAt
    ? Math.max(0, game.turnStartedAt + game.turnDurationMs - serverNowEstimate)
    : null;
  const turnRemainingSec = turnRemainingMs !== null ? Math.ceil(turnRemainingMs / 1000) : null;
  const turnTotalSec = game?.turnDurationMs ? game.turnDurationMs / 1000 : 20;
  const timerUrgency = turnRemainingSec === null ? '' : turnRemainingSec <= 5 ? 'danger' : turnRemainingSec <= 10 ? 'warning' : '';

  const leaveRoom = () => {
    emit('leaveRoom', {}, () => navigate('/'));
  };

  const toggleReady = () => emit('setReady', { ready: !me?.isReady });
  const startGame = () => emit('startGame', {});
  const doAction = (action, amount) => {
    setError('');
    emit('action', { action, amount });
  };
  const useTimeBank = () => {
    setError('');
    emit('useTimeBank', {});
  };

  if (!game) {
    return <div className="loading-screen">Memuat ruangan...</div>;
  }

  return (
    <div className="game-page">
      <header className="game-header">
        <button className="btn btn-ghost" onClick={leaveRoom}>← Kembali</button>
        <div className="room-info-bar">
          <span className="room-code-badge">{game.roomCode}</span>
          <span className="phase-badge">{PHASE_LABELS[game.phase]}</span>
          {game.handNumber > 0 && <span className="hand-badge">Hand #{game.handNumber}</span>}
        </div>
        <div className="pot-display">
          Pot: <strong>{game.pot?.toLocaleString()}</strong>
        </div>
      </header>

      {message && <div className="game-message">{message}</div>}
      {error && <div className="error-msg center">{error}</div>}

      <div className="poker-table">
        <div className="table-felt">
          <div className="community-cards">
            {game.communityCards?.map((c, i) => <Card key={i} card={c} />)}
            {Array.from({ length: 5 - (game.communityCards?.length || 0) }).map((_, i) => (
              <div key={`empty-${i}`} className="card-slot" />
            ))}
          </div>

          {game.winningHand && game.phase === 'finished' && (
            <div className="winner-banner">
              🏆 {game.winners?.map(w => w.username).join(', ')} — {game.winningHand}
            </div>
          )}

          <div className="players-ring">
            {game.players?.map((p, i) => (
              <div
                key={p.userId}
                className={`player-seat seat-${i} ${p.userId === user.id ? 'is-me' : ''} ${game.currentPlayerIndex === i ? 'active-turn' : ''} ${p.folded ? 'folded' : ''}`}
              >
                <div className="player-info">
                  <span className="player-name">
                    {p.username}
                    {p.isDealer && <span className="badge dealer">D</span>}
                    {p.isSmallBlind && <span className="badge sb">SB</span>}
                    {p.isBigBlind && <span className="badge bb">BB</span>}
                  </span>
                  <span className="player-chips">🪙 {p.chips?.toLocaleString()}</span>
                  {p.bet > 0 && <span className="player-bet">Bet: {p.bet}</span>}
                  {p.allIn && <span className="allin-badge">ALL IN</span>}
                  {p.folded && <span className="folded-badge">FOLD</span>}
                  {!p.folded && !p.allIn && (game.phase === 'preflop' || game.phase === 'flop' || game.phase === 'turn' || game.phase === 'river') && (
                    <span className="timebank-badge" title="Sisa time bank">⏳ {Math.max(0, Math.round((p.timeBank || 0) / 1000))}s</span>
                  )}
                </div>
                {game.currentPlayerIndex === i && turnRemainingSec !== null && (
                  <div className={`turn-timer ${timerUrgency}`}>
                    <div className="turn-timer-bar-track">
                      <div
                        className="turn-timer-bar-fill"
                        style={{ width: `${Math.min(100, Math.max(0, (turnRemainingMs / (turnTotalSec * 1000)) * 100))}%` }}
                      />
                    </div>
                    <span className="turn-timer-num">{turnRemainingSec}s</span>
                  </div>
                )}
                <div className="player-cards">
                  {p.cards?.map((c, ci) => <Card key={ci} card={c} small />)}
                </div>
                {game.phase === 'waiting' && (
                  <span className={`ready-badge ${p.isReady ? 'ready' : ''}`}>
                    {p.isReady ? '✓ Siap' : 'Belum siap'}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="action-panel">
        {game.phase === 'waiting' || game.phase === 'finished' ? (
          <div className="waiting-actions">
            <button className={`btn ${me?.isReady ? 'btn-secondary' : 'btn-primary'}`} onClick={toggleReady}>
              {me?.isReady ? 'Batal Siap' : 'Siap Main'}
            </button>
            {isHost && allReady && (
              <button className="btn btn-primary" onClick={startGame}>
                {game.phase === 'finished' ? 'Main Lagi' : 'Mulai Game'}
              </button>
            )}
            {!allReady && game.phase === 'waiting' && (
              <span className="hint">Tunggu semua pemain siap (min. 2)</span>
            )}
          </div>
        ) : isMyTurn ? (
          <div className="betting-actions">
            {turnRemainingSec !== null && (
              <div className={`my-turn-timer ${timerUrgency}`}>
                ⏱ {turnRemainingSec}s
              </div>
            )}
            <button className="btn btn-danger" onClick={() => doAction('fold')}>Fold</button>
            {toCall === 0 ? (
              <button className="btn btn-secondary" onClick={() => doAction('check')}>Check</button>
            ) : (
              <button className="btn btn-secondary" onClick={() => doAction('call')}>
                Call {toCall}
              </button>
            )}
            <div className="raise-group">
              <input
                type="number"
                value={raiseAmount || (game.currentBet + game.bigBlind)}
                onChange={e => setRaiseAmount(+e.target.value)}
                min={game.currentBet + game.bigBlind}
                max={me?.chips + (me?.bet || 0)}
              />
              <button className="btn btn-primary" onClick={() => doAction('raise', raiseAmount || game.currentBet + game.bigBlind)}>
                Raise
              </button>
            </div>
            <button className="btn btn-warning" onClick={() => doAction('allin')}>All In</button>
            {me?.timeBank > 0 && (
              <button className="btn btn-timebank" onClick={useTimeBank} title="Tambah waktu berpikir dari time bank">
                ⏳ Time Bank +{Math.round(Math.min(15000, me.timeBank) / 1000)}s
              </button>
            )}
          </div>
        ) : (
          <div className="waiting-turn">
            Menunggu giliran <strong>{game.players?.[game.currentPlayerIndex]?.username}</strong>...
            {turnRemainingSec !== null && <span className={`inline-timer ${timerUrgency}`}> ({turnRemainingSec}s)</span>}
          </div>
        )}
      </div>
    </div>
  );
}
