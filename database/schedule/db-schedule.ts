import { QueryResult } from "pg";
import { executeQuery } from "@/database/ready";

export async function getScheduleByProgramAndSemester(
  programId: string,
  semester: string,
): Promise<any | null> {
  const result: QueryResult = await executeQuery(
    `SELECT s."scheduleJson"
     FROM schedules s
     WHERE (s."programId" = $1 OR s."programId" LIKE ($1 || '\\_%') ESCAPE '\\')
       AND s.semester = $2
     ORDER BY s."programId" DESC
     LIMIT 1`,
    [programId, semester],
  );

  if (result.rows.length === 0) return null;
  return result.rows[0].scheduleJson;
}

export async function getLatestSemester(
  programId: string,
): Promise<string | null> {

  const result: QueryResult = await executeQuery(
    `SELECT s.semester
     FROM schedules s
     WHERE s."programId" = $1
        OR s."programId" LIKE ($1 || '\\_%') ESCAPE '\\'
     ORDER BY s.semester DESC
     LIMIT 1`,
    [programId],
  );

  if (result.rows.length === 0) return null;
  return result.rows[0].semester;
}

export async function getAvailableSemesters(
  programId: string,
): Promise<string[]> {
  const result: QueryResult = await executeQuery(
    `SELECT DISTINCT s.semester
     FROM schedules s
     WHERE s."programId" = $1
        OR s."programId" LIKE ($1 || '\\_%') ESCAPE '\\'
     ORDER BY s.semester DESC
     LIMIT 20`,
    [programId],
  );

  return result.rows.map(row => row.semester);
}
export function getCurrentSemesters() {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth() + 1;
    const day = now.getDate();

    let currentSem: string;
    let prevSem: string;
    let oldSem: string;

    if (month > 12 || (month === 12 && day >= 25)) {

        currentSem = `${year + 1}1`;
        prevSem = `${year}2`;
        oldSem = `${year}1`;
    } else if (month > 8 || (month === 8 && day >= 1)) {
        // After Aug 1, current is YEAR.2
        currentSem = `${year}2`;
        prevSem = `${year}1`;
        oldSem = `${year - 1}2`;
    } else {
        // Before Aug 1, current is YEAR.1
        currentSem = `${year}1`;
        prevSem = `${year - 1}2`;
        oldSem = `${year - 1}1`;
    }

    return [currentSem, prevSem, oldSem];
}
