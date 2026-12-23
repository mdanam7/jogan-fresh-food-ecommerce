import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { api } from '../lib/api';
import { useAuth } from './AuthContext';

interface Ctx { socket: Socket | null; unreadMessages: number; unreadNotifications: number; refreshUnread: () => void; online: Record<number, boolean>; setOnlineBulk: (m: Record<number, boolean>) => void }
const RtCtx = createContext<Ctx>(null!);
export const useRealtime = () => useContext(RtCtx);

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [unreadMessages, setUM] = useState(0);
  const [unreadNotifications, setUN] = useState(0);
  const [online, setOnline] = useState<Record<number, boolean>>({});
  const ref = useRef<Socket | null>(null);

  const refreshUnread = useCallback(() => {
    if (!user) return;
    api.get('/conversations/unread').then((r) => setUM(r.data.unread)).catch(() => undefined);
    api.get('/me/notifications').then((r) => setUN(r.data.unread)).catch(() => undefined);
  }, [user]);

  useEffect(() => {
    if (!user) { ref.current?.close(); ref.current = null; setSocket(null); setUM(0); setUN(0); return; }
    const s = io({ withCredentials: true, transports: ['websocket', 'polling'] });
    ref.current = s; setSocket(s); refreshUnread();
    s.on('message:new', () => refreshUnread());
    s.on('message:read', () => refreshUnread());
    s.on('notification:new', () => setUN((n) => n + 1));
    s.on('presence', (p: { userId: number; online: boolean }) => setOnline((o) => ({ ...o, [p.userId]: p.online })));
    return () => { s.close(); };
  }, [user, refreshUnread]);

  return <RtCtx.Provider value={{ socket, unreadMessages, unreadNotifications, refreshUnread, online, setOnlineBulk: (m) => setOnline((o) => ({ ...o, ...m })) }}>{children}</RtCtx.Provider>;
}
