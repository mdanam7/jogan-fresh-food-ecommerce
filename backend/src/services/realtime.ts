import { Server } from 'socket.io';

let io: Server | null = null;
export const setIO = (s: Server) => { io = s; };
export const emitToUser = (userId: number, event: string, payload: unknown) => { io?.to(`user:${userId}`).emit(event, payload); };

const online = new Map<number, number>();
export const isOnline = (id: number) => (online.get(id) ?? 0) > 0;
export const connectUser = (id: number) => { online.set(id, (online.get(id) ?? 0) + 1); return online.get(id) === 1; };
export const disconnectUser = (id: number) => {
  const n = (online.get(id) ?? 1) - 1;
  if (n <= 0) { online.delete(id); return true; }
  online.set(id, n); return false;
};
