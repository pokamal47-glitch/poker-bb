import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { login as apiLogin, guestLogin as apiGuestLogin } from '../api';

export default function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [guestLoading, setGuestLoading] = useState(false);
  const { login, user } = useAuth();
  const navigate = useNavigate();

  if (user) { navigate('/'); return null; }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { token, user: userData } = await apiLogin(username, password);
      login(token, userData);
      navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleGuestLogin = async () => {
    setError('');
    setGuestLoading(true);
    try {
      const { token, user: userData } = await apiGuestLogin();
      login(token, userData);
      navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setGuestLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-logo">🃏</div>
        <h1>Poker BB</h1>
        <p className="auth-subtitle">Main poker bareng teman-temanmu</p>

        <form onSubmit={handleSubmit}>
          {error && <div className="error-msg">{error}</div>}
          <div className="form-group">
            <label>Username</label>
            <input type="text" value={username} onChange={e => setUsername(e.target.value)} placeholder="Masukkan username" required />
          </div>
          <div className="form-group">
            <label>Password</label>
            <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Masukkan password" required />
          </div>
          <button type="submit" className="btn btn-primary btn-full" disabled={loading || guestLoading}>
            {loading ? 'Masuk...' : 'Masuk'}
          </button>
        </form>

        <div className="auth-divider"><span>atau</span></div>

        <button
          type="button"
          className="btn btn-secondary btn-full"
          onClick={handleGuestLogin}
          disabled={loading || guestLoading}
        >
          {guestLoading ? 'Masuk sebagai tamu...' : '👤 Main sebagai Tamu'}
        </button>
        <p className="auth-hint">Main langsung tanpa daftar. Progres tidak tersimpan permanen.</p>

        <p className="auth-link">
          Belum punya akun? <Link to="/register">Daftar sekarang</Link>
        </p>
      </div>
    </div>
  );
}
