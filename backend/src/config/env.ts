import 'dotenv/config';
import path from 'path';

const nodeEnv = process.env.NODE_ENV ?? 'development';
const isTest = nodeEnv === 'test';

function get(key: string, fallback?: string): string {
  const v = process.env[key] ?? fallback;
  if (v === undefined || v === '') throw new Error(`Missing required environment variable: ${key} (see .env.example)`);
  return v;
}

export const env = {
  nodeEnv,
  isProd: nodeEnv === 'production',
  isTest,
  port: Number(get('PORT', '4000')),
  clientUrl: get('CLIENT_URL', 'http://localhost:5173'),
  db: {
    host: get('DB_HOST', '127.0.0.1'),
    port: Number(get('DB_PORT', '3306')),
    user: get('DB_USER', isTest ? 'root' : undefined),
    password: process.env.DB_PASSWORD ?? '',
    database: get('DB_NAME', 'jogan'),
  },
  jwtSecret: get('JWT_SECRET', isTest ? 'test-only-secret-test-only-secret-0123456789' : undefined),
  gatewaySecret: get('GATEWAY_SECRET', isTest ? 'test-only-gateway-secret-0123456789' : undefined),
  cookieSecure: get('COOKIE_SECURE', nodeEnv === 'production' ? 'true' : 'false') === 'true',
  sandbox: { wallet: get('SANDBOX_WALLET', '01700000000'), pin: get('SANDBOX_PIN', '1234') },
  paymentWindowMin: Number(get('PAYMENT_WINDOW_MIN', '30')),
  uploadDir: path.resolve(get('UPLOAD_DIR', 'uploads')),
};

if (env.isProd && (env.jwtSecret.length < 32 || env.gatewaySecret.length < 32)) {
  throw new Error('JWT_SECRET and GATEWAY_SECRET must be at least 32 characters in production');
}
