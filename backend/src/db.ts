import mysql, { Pool, PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { env } from './config/env';

export const pool: Pool = mysql.createPool({
  ...env.db,
  waitForConnections: true,
  connectionLimit: 10,
  decimalNumbers: true,
  timezone: 'Z',
  charset: 'utf8mb4',
});
(pool as any).pool.on('connection', (c: any) => c.query("SET time_zone='+00:00'"));

export type Q = Pool | PoolConnection;

/** All values are passed as bound parameters (`?`) — never string-concatenated. */
export async function query<T = any>(sql: string, params: any[] = [], c: Q = pool): Promise<T[]> {
  const [rows] = await c.query<RowDataPacket[]>(sql, params);
  return rows as T[];
}
export async function one<T = any>(sql: string, params: any[] = [], c: Q = pool): Promise<T | undefined> {
  return (await query<T>(sql, params, c))[0];
}
export async function exec(sql: string, params: any[] = [], c: Q = pool): Promise<ResultSetHeader> {
  const [r] = await c.query<ResultSetHeader>(sql, params);
  return r;
}

/** Runs fn in a transaction; retries on deadlock. */
export async function tx<T>(fn: (c: PoolConnection) => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    const c = await pool.getConnection();
    try {
      await c.beginTransaction();
      const r = await fn(c);
      await c.commit();
      return r;
    } catch (e: any) {
      await c.rollback().catch(() => undefined);
      if (e?.code === 'ER_LOCK_DEADLOCK' && attempt < 3) continue;
      throw e;
    } finally {
      c.release();
    }
  }
}
