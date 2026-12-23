import http from 'http';
import { createApp } from './app';
import { env } from './config/env';
import { attachSocket } from './socket';
import { expireUnpaidOrders } from './services/orders';
import { logger } from './utils/logger';
import { pool } from './db';

const server = http.createServer(createApp());
attachSocket(server);

setInterval(() => { expireUnpaidOrders(env.paymentWindowMin).catch((e) => logger.error('expire job: ' + e)); }, 5 * 60 * 1000).unref();

server.listen(env.port, () => logger.info(`JOGAN API listening on :${env.port} (${env.nodeEnv})`));

const shutdown = () => { server.close(() => pool.end().then(() => process.exit(0))); setTimeout(() => process.exit(1), 8000).unref(); };
process.on('SIGTERM', shutdown); process.on('SIGINT', shutdown);
process.on('unhandledRejection', (e) => logger.error('unhandledRejection: ' + e));
