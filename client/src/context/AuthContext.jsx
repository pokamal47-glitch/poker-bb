import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { getProfile } from '../api';
import { connectSocket, disconnectSocket } from '../socket';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      getProfile()
        .then(u => { setUser(u); connectSocket(token); })
        .catch(() => { localStorage.removeItem('token'); })
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, []);

  // Referensi fungsi-fungsi ini HARUS stabil (useCallback) karena dipakai sebagai
  // dependency di useEffect komponen lain (mis. GameRoom). Kalau referensinya
  // berubah setiap render, useEffect ikut re-run terus-menerus dan bisa
  // menyebabkan loop emit socket tanpa henti.
  const login = useCallback((token, userData) => {
    localStorage.setItem('token', token);
    setUser(userData);
    connectSocket(token);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('token');
    disconnectSocket();
    setUser(null);
  }, []);

  const updateUser = useCallback((data) => {
    setUser(prev => (prev ? { ...prev, ...data } : prev));
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
