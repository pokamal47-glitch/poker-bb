import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { register as apiRegister, guestLogin as apiGuestLogin } from '../api';

export default function Register() {
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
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
      const { token, user: userData } = await apiRegister(username, email, password);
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
        <h1>Daftar Akun</h1>
        <p className="auth-subtitle">Dapatkan 10.000 chips gratis!</p>

        <form onSubmit={handleSubmit}>
          {error && <div className="error-msg">{error}</div>}
          <div className="form-group">
            <label>Username</label>
            <input type="text" value={username} onChange={e => setUsername(e.target.value)} placeholder="Pilih username" required />
          </div>
          <div className="form-group">
            <label>Email</label>
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="email@contoh.com" required />
          </div>
          <div className="form-group">
            <label>Password</label>
            <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Minimal 6 karakter" required minLength={6} />
          </div>
          <button type="submit" className="btn btn-primary btn-full" disabled={loading || guestLoading}>
            {loading ? 'Mendaftar...' : 'Daftar'}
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
          Sudah punya akun? <Link to="/login">Masuk di sini</Link>
        </p>
      </div>
    </div>
  );
}
