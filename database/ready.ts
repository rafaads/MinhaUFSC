import "dotenv/config";
import { Pool, QueryResult } from "pg";

const ALIASED_SSL_MODES = new Set(["prefer", "require", "verify-ca"]);

function pinSslMode(connectionString: string): string {
  try {
    const url = new URL(connectionString);
    const mode = url.searchParams.get("sslmode");
    if (
      mode &&
      ALIASED_SSL_MODES.has(mode) &&
      !url.searchParams.has("uselibpqcompat")
    ) {
      url.searchParams.set("sslmode", "verify-full");
      return url.toString();
    }
  } catch {

  }
  return connectionString;
}

function getNeonConnectionString(): string | undefined {
  return process.env.NEON_URL || process.env.DATABASE_URL;
}

function getPool(): Pool {
  if (!(global as any)._sharedPool) {
    (global as any)._sharedPool = new Pool({
      connectionString: pinSslMode(getNeonConnectionString()!),
      max: 5,
      idleTimeoutMillis: 0,
      connectionTimeoutMillis: 10_000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10_000,
    });
  }
  return (global as any)._sharedPool;
}

function getProvider(): "neon" | "local" {
  const p = process.env.DB_PROVIDER;
  if (p === "neon" || p === "local") return p;
  return getNeonConnectionString() ? "neon" : "local";
}

const PROVIDER = getProvider();

interface DbAdapter {
  query(sql: string, params?: any[]): Promise<QueryResult>;
}

function getGlobal<T>(key: string): T | null {
  return (global as any)[key] ?? null;
}
function setGlobal<T>(key: string, val: T): void {
  (global as any)[key] = val;
}

async function buildAdapter(): Promise<DbAdapter & { _pglite?: any }> {
  if (PROVIDER === "neon") {
    if (!getNeonConnectionString()) {
      throw new Error(
        "NEON_URL (or DATABASE_URL) is not set. Add it to .env or your deployment environment.",
      );
    }
    const pool = getPool();
    const { ensureLocalSchema } = await import("@/database/local-setup");
    await ensureLocalSchema(pool);
    return {
      async query(sql, params = []) {
        return await pool.query(sql, params);
      },
    };
  }

  const { PGlite } = await import("@electric-sql/pglite");
  const path = await import("node:path");
  const os = await import("node:os");
  const fs = await import("node:fs");

  const primaryDir = path.resolve(process.cwd(), ".dev-db");
  const fallbackDir = path.join(os.tmpdir(), "minhaufsc-dev-db");

  let db: any;
  let activeDir = primaryDir;
  try {
    db = new PGlite(primaryDir);
    await db.waitReady;
  } catch (primaryErr) {
    console.warn(
      "[db] Failed to open ./.dev-db, falling back to local temp directory:",
      primaryErr,
    );
    fs.mkdirSync(fallbackDir, { recursive: true });
    activeDir = fallbackDir;
    db = new PGlite(fallbackDir);
    await db.waitReady;
  }

  const { ensureLocalSchema } = await import("@/database/local-setup");
  await ensureLocalSchema(db);

  console.log(`[db] local PGlite (${activeDir}) ready`);

  return {
    _pglite: db,
    async query(sql, params = []) {
      return db.query(sql, params) as unknown as QueryResult;
    },
  };
}

async function getAdapter(): Promise<DbAdapter> {
  const cached = getGlobal<DbAdapter>("_dbAdapter");
  if (cached) return cached;

  let initPromise = getGlobal<Promise<DbAdapter>>("_dbAdapterPromise");
  if (!initPromise) {
    initPromise = buildAdapter().catch((err) => {
      setGlobal("_dbAdapterPromise", null);
      setGlobal("_dbAdapter", null);
      throw err;
    });
    setGlobal("_dbAdapterPromise", initPromise);
  }

  const adapter = await initPromise;
  setGlobal("_dbAdapter", adapter);
  return adapter;
}

export const executeQuery = async (
  query: string,
  params: any[] = [],
): Promise<QueryResult> => {
  try {
    const adapter = await getAdapter();
    return await adapter.query(query, params);
  } catch (err) {
    console.error("Error executing query:", err);
    throw err;
  }
};

export const executeTransaction = async (
  steps: Array<{ sql: string; params?: any[] }>,
): Promise<void> => {
  if (PROVIDER === "neon") {
    const pool = getPool();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      for (const step of steps) {
        await client.query(step.sql, step.params ?? []);
      }
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  } else {
    const adapter = await getAdapter() as any;
    const db = adapter._pglite;
    await db.transaction(async (tx: any) => {
      for (const step of steps) {
        await tx.query(step.sql, step.params ?? []);
      }
    });
  }
};
