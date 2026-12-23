import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../lib/api';

export interface User { id: number; name: string; email: string; phone: string | null; role: 'customer' | 'seller' | 'admin' }
interface Ctx { user: User | null; loading: boolean; login: (email: string, password: string) => Promise<User>; register: (b: any) => Promise<User>; logout: () => Promise<void>; setUser: (u: User | null) => void }
const AuthCtx = createContext<Ctx>(null!);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => { api.get('/auth/me').then((r) => setUser(r.data.user)).catch(() => setUser(null)).finally(() => setLoading(false)); }, []);
  const login = useCallback(async (email: string, password: string) => { const r = await api.post('/auth/login', { email, password }); setUser(r.data.user); return r.data.user as User; }, []);
  const register = useCallback(async (b: any) => { const r = await api.post('/auth/register', b); setUser(r.data.user); return r.data.user as User; }, []);
  const logout = useCallback(async () => { try { await api.post('/auth/logout'); } finally { setUser(null); } }, []);
  return <AuthCtx.Provider value={{ user, loading, login, register, logout, setUser }}>{children}</AuthCtx.Provider>;
}
