import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from "pg";

import { createSeedData } from "@/lib/seed";
import type { CampusMindDB, PilotLead } from "@/lib/types";

export type AuthContext = {
  userId: string;
  email: string;
};

const globalForPg = globalThis as unknown as {
  campusmindPool?: Pool;
};

function getDatabaseUrl(): string {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required.");
  }
  return databaseUrl;
}

function getPool(): Pool {
  if (globalForPg.campusmindPool) {
    return globalForPg.campusmindPool;
  }

  const databaseUrl = getDatabaseUrl();
  const pool = new Pool({
    connectionString: databaseUrl,
    ssl: databaseUrl.includes("localhost") ? false : { rejectUnauthorized: false },
  });

  globalForPg.campusmindPool = pool;
  return pool;
}

let schemaReady: Promise<void> | null = null;

function ensureSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      const pool = getPool();
      await pool.query(`
        CREATE TABLE IF NOT EXISTS campusmind_workspaces (
          user_id TEXT PRIMARY KEY,
          email TEXT NOT NULL,
          payload JSONB NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS campusmind_pilot_leads (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          email TEXT NOT NULL,
          campus TEXT NOT NULL,
          program TEXT NOT NULL,
          message TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);

      await pool.query(`
        CREATE EXTENSION IF NOT EXISTS pgcrypto;
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS profiles (
          id UUID PRIMARY KEY,
          email TEXT NOT NULL,
          onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
          field_of_study TEXT,
          semester INT,
          preferred_study_time TEXT,
          daily_study_hours INT,
          energy_info_seen BOOLEAN NOT NULL DEFAULT FALSE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS subjects (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
          name TEXT NOT NULL,
          difficulty TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);

      await pool.query(`
        DO $$
        BEGIN
          IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'auth') THEN
            ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
            ALTER TABLE subjects ENABLE ROW LEVEL SECURITY;
          END IF;
        END $$;
      `);

      await pool.query(`
        DO $$
        BEGIN
          IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'auth')
             AND NOT EXISTS (
               SELECT 1 FROM pg_policies
               WHERE schemaname = 'public' AND tablename = 'profiles' AND policyname = 'profiles_select_own'
             ) THEN
            CREATE POLICY profiles_select_own
              ON profiles
              FOR SELECT
              USING (auth.uid() = id);
          END IF;
        END $$;
      `);

      await pool.query(`
        DO $$
        BEGIN
          IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'auth')
             AND NOT EXISTS (
               SELECT 1 FROM pg_policies
               WHERE schemaname = 'public' AND tablename = 'profiles' AND policyname = 'profiles_insert_own'
             ) THEN
            CREATE POLICY profiles_insert_own
              ON profiles
              FOR INSERT
              WITH CHECK (auth.uid() = id);
          END IF;
        END $$;
      `);

      await pool.query(`
        DO $$
        BEGIN
          IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'auth')
             AND NOT EXISTS (
               SELECT 1 FROM pg_policies
               WHERE schemaname = 'public' AND tablename = 'profiles' AND policyname = 'profiles_update_own'
             ) THEN
            CREATE POLICY profiles_update_own
              ON profiles
              FOR UPDATE
              USING (auth.uid() = id)
              WITH CHECK (auth.uid() = id);
          END IF;
        END $$;
      `);

      await pool.query(`
        DO $$
        BEGIN
          IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'auth')
             AND NOT EXISTS (
               SELECT 1 FROM pg_policies
               WHERE schemaname = 'public' AND tablename = 'subjects' AND policyname = 'subjects_select_own'
             ) THEN
            CREATE POLICY subjects_select_own
              ON subjects
              FOR SELECT
              USING (auth.uid() = user_id);
          END IF;
        END $$;
      `);

      await pool.query(`
        DO $$
        BEGIN
          IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'auth')
             AND NOT EXISTS (
               SELECT 1 FROM pg_policies
               WHERE schemaname = 'public' AND tablename = 'subjects' AND policyname = 'subjects_insert_own'
             ) THEN
            CREATE POLICY subjects_insert_own
              ON subjects
              FOR INSERT
              WITH CHECK (auth.uid() = user_id);
          END IF;
        END $$;
      `);

      await pool.query(`
        DO $$
        BEGIN
          IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'auth')
             AND NOT EXISTS (
               SELECT 1 FROM pg_policies
               WHERE schemaname = 'public' AND tablename = 'subjects' AND policyname = 'subjects_update_own'
             ) THEN
            CREATE POLICY subjects_update_own
              ON subjects
              FOR UPDATE
              USING (auth.uid() = user_id)
              WITH CHECK (auth.uid() = user_id);
          END IF;
        END $$;
      `);

      await pool.query(`
        DO $$
        BEGIN
          IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'auth')
             AND NOT EXISTS (
               SELECT 1 FROM pg_policies
               WHERE schemaname = 'public' AND tablename = 'subjects' AND policyname = 'subjects_delete_own'
             ) THEN
            CREATE POLICY subjects_delete_own
              ON subjects
              FOR DELETE
              USING (auth.uid() = user_id);
          END IF;
        END $$;
      `);
    })();
  }

  return schemaReady;
}

function normalizeWorkspace(payload: unknown): CampusMindDB {
  if (!payload || typeof payload !== "object") {
    throw new Error("Workspace payload is invalid.");
  }

  return payload as CampusMindDB;
}

async function ensureWorkspace(auth: AuthContext): Promise<void> {
  await ensureSchema();
  const existing = await getPool().query(
    `SELECT user_id FROM campusmind_workspaces WHERE user_id = $1`,
    [auth.userId],
  );

  if (existing.rowCount && existing.rowCount > 0) {
    return;
  }

  const seed = createSeedData(auth.userId, auth.email);

  await getPool().query(
    `
      INSERT INTO campusmind_workspaces (user_id, email, payload)
      VALUES ($1, $2, $3::jsonb)
      ON CONFLICT (user_id) DO NOTHING
    `,
    [auth.userId, auth.email, JSON.stringify(seed)],
  );
}

export async function readDb(auth: AuthContext): Promise<CampusMindDB> {
  await ensureWorkspace(auth);

  const result = await getPool().query(
    `SELECT payload FROM campusmind_workspaces WHERE user_id = $1`,
    [auth.userId],
  );

  const row = result.rows[0];
  if (!row) {
    throw new Error("Workspace not found.");
  }

  return normalizeWorkspace(row.payload);
}

export async function writeDb(auth: AuthContext, db: CampusMindDB): Promise<void> {
  await ensureSchema();
  await getPool().query(
    `
      UPDATE campusmind_workspaces
      SET email = $2, payload = $3::jsonb, updated_at = NOW()
      WHERE user_id = $1
    `,
    [auth.userId, auth.email, JSON.stringify(db)],
  );
}

const userWriteQueues = new Map<string, Promise<unknown>>();

export async function updateDb<T>(
  auth: AuthContext,
  updater: (db: CampusMindDB) => T | Promise<T>,
): Promise<T> {
  let result: T;

  const previous = userWriteQueues.get(auth.userId) ?? Promise.resolve();

  const current = previous.then(async () => {
    const db = await readDb(auth);
    result = await updater(db);
    await writeDb(auth, db);
  });

  userWriteQueues.set(auth.userId, current.catch(() => undefined));

  await current;

  return result!;
}

export async function dbQuery<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = [],
): Promise<QueryResult<T>> {
  await ensureSchema();
  return getPool().query<T>(text, params);
}

export async function withDbTransaction<T>(
  callback: (client: PoolClient) => Promise<T>,
): Promise<T> {
  await ensureSchema();
  const client = await getPool().connect();

  try {
    await client.query("BEGIN");
    const result = await callback(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function getPilotLeadCount(): Promise<number> {
  const result = await dbQuery<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM campusmind_pilot_leads`,
  );

  return Number(result.rows[0]?.count ?? "0");
}

export async function addPilotLead(lead: PilotLead): Promise<void> {
  await dbQuery(
    `
      INSERT INTO campusmind_pilot_leads (id, name, email, campus, program, message, created_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
    `,
    [lead.id, lead.name, lead.email, lead.campus, lead.program, lead.message, lead.createdAt],
  );
}

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 10)}`;
}
