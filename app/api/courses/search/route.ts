import { NextRequest, NextResponse } from "next/server";
import { executeQuery } from "@/database/ready";

export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") || "").trim();
  if (q.length < 2) {
    return NextResponse.json({ courses: [] });
  }

  const like = `%${q}%`;
  const byId = new Map<
    string,
    { id: string; name: string; credits: number; workload: number }
  >();

  try {
    const curQuery = `
      SELECT DISTINCT ON (course->>0)
        course->>0 AS id,
        course->>1 AS name,
        COALESCE(NULLIF(course->>2, '')::int, 0) AS credits,
        COALESCE(NULLIF(course->>3, '')::int, 0) AS workload
      FROM curriculums,
        jsonb_array_elements("curriculumJson"->'courses') AS course
      WHERE jsonb_typeof("curriculumJson"->'courses') = 'array'
        AND (course->>0 ILIKE $1 OR course->>1 ILIKE $1)
        AND course->>0 !~* '^OPT\\d{4}$'
      ORDER BY course->>0
      LIMIT 30
    `;
    const res = await executeQuery(curQuery, [like]);
    for (const row of res.rows) {
      if (row.id && !byId.has(row.id)) {
        byId.set(row.id, {
          id: row.id,
          name: row.name || row.id,
          credits: Number(row.credits) || 0,
          workload: Number(row.workload) || 0,
        });
      }
    }
  } catch (error) {
    console.error("Error searching curriculums:", error);
  }

  if (byId.size < 15) {
    try {
      const schedQuery = `
        SELECT DISTINCT ON (course->>0)
          course->>0 AS id,
          course->>1 AS name
        FROM schedules,
          jsonb_array_elements("scheduleJson") AS course
        WHERE jsonb_typeof("scheduleJson") = 'array'
          AND (course->>0 ILIKE $1 OR course->>1 ILIKE $1)
        ORDER BY course->>0
        LIMIT 20
      `;
      const res = await executeQuery(schedQuery, [like]);
      for (const row of res.rows) {
        if (row.id && !byId.has(row.id)) {
          byId.set(row.id, {
            id: row.id,
            name: row.name || row.id,
            credits: 0,
            workload: 0,
          });
        }
      }
    } catch (error) {
      console.error("Error searching schedules:", error);
    }
  }

  return NextResponse.json({ courses: Array.from(byId.values()) });
}
