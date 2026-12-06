export async function register() {

  if (process.env.NEXT_RUNTIME === "nodejs") {
    try {
      const { executeQuery } = await import("@/database/ready");

      await executeQuery("SELECT 1");

      await executeQuery(`CREATE EXTENSION IF NOT EXISTS pg_trgm`).catch(() => {});
      await executeQuery(`
        CREATE INDEX IF NOT EXISTS idx_professor_courses_course_id
        ON professor_courses ("courseId")
      `);
      await executeQuery(`
        CREATE INDEX IF NOT EXISTS idx_reviews_professor_top_level
        ON reviews ("professorId")
        WHERE "parentId" IS NULL
      `);
      await executeQuery(`
        CREATE INDEX IF NOT EXISTS idx_reviews_professor_course_top_level
        ON reviews ("professorId", "courseId")
        WHERE "parentId" IS NULL
      `);
      await executeQuery(`
        CREATE INDEX IF NOT EXISTS idx_professor_courses_professor_trgm
        ON professor_courses USING gin ("professorId" gin_trgm_ops)
      `).catch(() => {});

      console.log("[instrumentation] DB adapter pre-warmed.");

      if (!(global as any)._heartbeatStarted) {
        (global as any)._heartbeatStarted = true;
        setInterval(async () => {
          try {
            await executeQuery("SELECT 1");
          } catch (err) {
            console.warn("[instrumentation] DB heartbeat failed:", err);
          }
        }, 4 * 60 * 1000);
      }
    } catch (err) {
      console.warn("[instrumentation] DB pre-warm failed:", err);
    }
  }
}
