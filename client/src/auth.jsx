import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [state, setState] = useState({ user: null, loading: true });

  useEffect(() => {
    api('/session')
      .then((user) => setState({ user, loading: false }))
      .catch(() => setState({ user: null, loading: false }));
  }, []);

  const signIn = useCallback(async (userId) => {
    const user = await api('/session', { method: 'POST', body: { userId } });
    setState({ user, loading: false });
  }, []);

  const signOut = useCallback(async () => {
    await api('/session', { method: 'DELETE' });
    setState({ user: null, loading: false });
  }, []);

  return <AuthContext.Provider value={{ ...state, signIn, signOut }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
