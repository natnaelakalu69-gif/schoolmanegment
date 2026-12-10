import { drizzle } from "drizzle-orm/node-postgres";
import { Pool, type PoolClient } from "pg";
import * as schema from "./schema";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is required");
}

// Managed Postgres (e.g. Neon) suspends idle databases and can be slow to
// accept new TCP connections while it wakes up. Node's happy-eyeballs connect
// then fails with one of these low-level errors even though a retry moments
// later succeeds. Without a retry the whole page crashes with a raw query
// error, so treat these as transient connection problems.
const CONNECTION_ERROR_CODES = new Set([
  "ETIMEDOUT",
  "ECONNREFUSED",
  "ECONNRESET",
  "ENETUNREACH",
  "EHOSTUNREACH",
  "EPIPE",
  "EAI_AGAIN",
]);

function isConnectionError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const { code } = error as { code?: string };
  if (typeof code === "string" && CONNECTION_ERROR_CODES.has(code)) {
    return true;
  }
  if (error instanceof AggregateError) {
    return error.errors.some(isConnectionError);
  }
  return false;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withConnectionRetry<T>(operation: () => Promise<T>, attempts = 4): Promise<T> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      if (!isConnectionError(error) || attempt === attempts) {
        throw error;
      }
      lastError = error;
      // Short exponential backoff: 250ms, 500ms, 750ms.
      await sleep(250 * attempt);
    }
  }

  throw lastError;
}

function createPool() {
  const pool = new Pool({
    connectionString: databaseUrl,
    max: 10,
    // Fail fast instead of hanging forever when the database is unreachable.
    connectionTimeoutMillis: 15_000,
    idleTimeoutMillis: 30_000,
    keepAlive: true,
  });

  // A dropped idle client emits an error on the pool; without a listener the
  // process would crash. The pool discards the client automatically.
  pool.on("error", (error) => {
    console.error("[db] idle client error", error);
  });

  // Drizzle uses the promise form of query()/connect(), so retry there. The
  // callback form is left untouched to preserve pg's public API.
  const originalQuery = pool.query.bind(pool) as unknown as (
    ...args: unknown[]
  ) => Promise<unknown>;
  pool.query = ((...args: unknown[]) => {
    if (typeof args[args.length - 1] === "function") {
      return originalQuery(...args);
    }
    return withConnectionRetry(() => originalQuery(...args));
  }) as Pool["query"];

  const originalConnect = pool.connect.bind(pool) as unknown as (
    ...args: unknown[]
  ) => Promise<PoolClient>;
  pool.connect = ((...args: unknown[]) => {
    if (typeof args[args.length - 1] === "function") {
      return originalConnect(...args);
    }
    return withConnectionRetry(() => originalConnect());
  }) as Pool["connect"];

  return pool;
}

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: Pool;
};

export const pool = globalForDb.__arenaNextJsPostgresqlPool ?? createPool();

if (process.env.NODE_ENV !== "production") {
  globalForDb.__arenaNextJsPostgresqlPool = pool;
}

export const db = drizzle(pool, { schema });
