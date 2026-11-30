import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

const TRANSIENT_IDLE_ERRORS = [
  'Connection terminated unexpectedly',
  'terminating connection due to administrator command',
  'ECONNRESET',
  'EPIPE',
];

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env.SQL_HOST,
      user: process.env.SQL_USER,
      password: process.env.SQL_PASSWORD,
      database: process.env.SQL_DB_NAME,
      max: 10,
      idleTimeoutMillis: 5000,
      connectionTimeoutMillis: 30000,
      allowExitOnIdle: true,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10000,
    });

    global._postgresPool.on('error', (err) => {
      const msg = err instanceof Error ? err.message : String(err);
      const isExpectedIdleDrop = TRANSIENT_IDLE_ERRORS.some((pattern) => msg.includes(pattern));
      if (isExpectedIdleDrop) {
        console.warn(`Idle SQL pool client closed (${msg}); a fresh connection will open on demand.`);
      } else {
        console.warn(`SQL pool idle client warning: ${msg}`);
      }
    });
  }
  return global._postgresPool;
};

const pool = createPool();

export const db = drizzle(pool, { schema });
