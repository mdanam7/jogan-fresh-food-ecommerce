import fs from 'fs';
import path from 'path';
import mysql from 'mysql2/promise';
import { env } from '../config/env';

(async () => {
  const conn = await mysql.createConnection({ host: env.db.host, port: env.db.port, user: env.db.user, password: env.db.password, multipleStatements: true });
  let sql = fs.readFileSync(path.resolve(__dirname, '../../../database/schema.sql'), 'utf8');
  sql = sql.replace(/CREATE DATABASE IF NOT EXISTS jogan/g, `CREATE DATABASE IF NOT EXISTS \`${env.db.database}\``).replace(/USE jogan;/g, `USE \`${env.db.database}\`;`);
  await conn.query(sql);
  console.log(`Schema applied to database "${env.db.database}"`);
  await conn.end();
})().catch((e) => { console.error(e); process.exit(1); });
