import fs from 'fs';
import path from 'path';
import { env } from '../config/env';

const logDir = path.resolve('logs');
if (!env.isTest) fs.mkdirSync(logDir, { recursive: true });

function write(level: string, msg: string) {
  const line = `${new Date().toISOString()} [${level}] ${msg}`;
  if (!env.isTest) {
    console[level === 'ERROR' ? 'error' : 'log'](line);
    fs.appendFile(path.join(logDir, 'app.log'), line + '\n', () => undefined);
  }
}
export const logger = {
  info: (m: string) => write('INFO', m),
  warn: (m: string) => write('WARN', m),
  error: (m: string) => write('ERROR', m),
};
