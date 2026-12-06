interface QueryableDb {
  query(sql: string, params?: any[]): Promise<{ rows: any[] }>;
}

const DDL_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS programs (
    id VARCHAR(255) PRIMARY KEY,
    name VARCHAR(255) NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS curriculums (
    "programId" VARCHAR(255) PRIMARY KEY,
    "curriculumJson" JSONB NOT NULL,
    testing BOOLEAN DEFAULT false
  )`,
  `CREATE TABLE IF NOT EXISTS schedules (
    "programId" VARCHAR(255) REFERENCES curriculums("programId") ON DELETE CASCADE,
    semester VARCHAR(255) NOT NULL,
    "scheduleJson" JSONB NOT NULL,
    PRIMARY KEY ("programId", semester)
  )`,
  `CREATE TABLE IF NOT EXISTS users (
    "hashedUsername" VARCHAR(255) PRIMARY KEY,
    "hashedPassword" VARCHAR(255) NOT NULL,
    iv VARCHAR(255) NOT NULL,
    "encryptedData" TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS professor_courses (
    "professorId" VARCHAR(255) NOT NULL,
    "courseId" VARCHAR(255) NOT NULL,
    PRIMARY KEY ("professorId", "courseId")
  )`,
  `CREATE TABLE IF NOT EXISTS reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "professorId" VARCHAR(255) NOT NULL,
    "courseId" VARCHAR(255) NOT NULL,
    "authorHash" VARCHAR(255) NOT NULL,
    "parentId" UUID REFERENCES reviews(id) ON DELETE CASCADE,
    text VARCHAR(500) NOT NULL,
    scores JSONB,
    "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS unique_top_level_review
   ON reviews ("authorHash", "professorId", "courseId")
   WHERE "parentId" IS NULL AND text != '[removido]'`,
  `CREATE INDEX IF NOT EXISTS idx_professor_courses_course_id
   ON professor_courses ("courseId")`,
  `CREATE INDEX IF NOT EXISTS idx_reviews_professor_top_level
   ON reviews ("professorId")
   WHERE "parentId" IS NULL`,
  `CREATE INDEX IF NOT EXISTS idx_reviews_professor_course_top_level
   ON reviews ("professorId", "courseId")
   WHERE "parentId" IS NULL`,
  `CREATE TABLE IF NOT EXISTS review_votes (
    "reviewId" UUID NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
    "voterHash" VARCHAR(255) NOT NULL,
    value SMALLINT NOT NULL CHECK (value IN (1, -1)),
    PRIMARY KEY ("reviewId", "voterHash")
  )`,
];

async function runInChunks<T>(
  items: T[],
  chunkSize: number,
  fn: (chunk: T[]) => Promise<void>,
) {
  for (let i = 0; i < items.length; i += chunkSize) {
    await fn(items.slice(i, i + chunkSize));
  }
}

export async function ensureLocalSchema(db: QueryableDb): Promise<void> {
  for (const stmt of DDL_STATEMENTS) {
    await db.query(stmt);
  }

  const hasPrograms =
    (await db.query("SELECT 1 FROM programs LIMIT 1")).rows.length > 0;
  const hasCurriculums =
    (await db.query(`SELECT 1 FROM curriculums LIMIT 1`)).rows.length > 0;
  const hasSchedules =
    (await db.query(`SELECT 1 FROM schedules LIMIT 1`)).rows.length > 0;

  if (!hasPrograms || !hasCurriculums || !hasSchedules) {
    console.log("[db] Database is empty. Fetching initial seed data...");
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 20_000);
      const res = await fetch("https://myufsc.vercel.app/api/public/seed", {
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (res.ok) {
        const data = await res.json();

        if (!hasPrograms && Array.isArray(data.programs) && data.programs.length > 0) {
          console.log(`[db] Seeding ${data.programs.length} programs`);
          await runInChunks(data.programs, 200, async (chunk: any[]) => {
            const ids = chunk.map((p) => String(p.id));
            const names = chunk.map((p) => String(p.name));
            await db.query(
              `INSERT INTO programs (id, name)
               SELECT * FROM UNNEST($1::text[], $2::text[])
               ON CONFLICT DO NOTHING`,
              [ids, names],
            );
          });
        }

        if (!hasCurriculums && Array.isArray(data.curriculums) && data.curriculums.length > 0) {
          console.log(`[db] Seeding ${data.curriculums.length} curriculums`);
          await runInChunks(data.curriculums, 50, async (chunk: any[]) => {
            const ids = chunk.map((c) => String(c.programId));
            const jsons = chunk.map((c) =>
              typeof c.curriculumJson === "string"
                ? c.curriculumJson
                : JSON.stringify(c.curriculumJson),
            );
            await db.query(
              `INSERT INTO curriculums ("programId", "curriculumJson")
               SELECT id, payload::jsonb
               FROM UNNEST($1::text[], $2::text[]) AS t(id, payload)
               ON CONFLICT DO NOTHING`,
              [ids, jsons],
            );
          });
        }

        if (!hasSchedules && Array.isArray(data.schedules) && data.schedules.length > 0) {
          console.log(`[db] Seeding ${data.schedules.length} schedules`);
          await runInChunks(data.schedules, 50, async (chunk: any[]) => {
            const ids = chunk.map((s) => String(s.programId));
            const sems = chunk.map((s) => String(s.semester));
            const jsons = chunk.map((s) =>
              typeof s.scheduleJson === "string"
                ? s.scheduleJson
                : JSON.stringify(s.scheduleJson),
            );
            await db.query(
              `INSERT INTO schedules ("programId", semester, "scheduleJson")
               SELECT id, sem, payload::jsonb
               FROM UNNEST($1::text[], $2::text[], $3::text[]) AS t(id, sem, payload)
               ON CONFLICT DO NOTHING`,
              [ids, sems, jsons],
            );
          });
        }

        console.log("[db] Database successfully seeded.");
      } else {
        console.warn(`[db] Failed to fetch seed data. Status: ${res.status}`);
      }
    } catch (err: any) {
      console.warn(
        `[db] Could not reach seed API: ${err.message}. Database will start empty.`,
      );
    }
  }

  console.log("[db] Schema ready.");
}
