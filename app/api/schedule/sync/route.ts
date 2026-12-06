import { NextRequest, NextResponse } from "next/server";
import { executeQuery } from "@/database/ready";
import {
  getCurriculumByProgramId,
  resolveCurriculumId,
} from "@/database/curriculum/db-curriculum";

const CAGR_URL =
  "https://cagr.sistemas.ufsc.br/modules/comunidade/cadastroTurmas/";
const FETCH_TIMEOUT_MS = 15_000;

function decodeHtml(str: string): string {
  return str
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function extractViewState(html: string): string | null {
  const match = html.match(
    /name=["']javax\.faces\.ViewState["'][^>]*value=["']([^"']+)["']/i,
  );
  return match ? match[1] : null;
}

function parseCagrRows(html: string) {
  const rows: Array<{
    code: string;
    classNumber: string;
    name: string;
    maxStudents: number;
    enrolledStudents: number;
    schedules: string[];
    professor: string;
  }> = [];

  const tbodyMatch = html.match(
    /<tbody[^>]*id=["'][^"']*dataTableTurmas:tb["'][^>]*>([\s\S]*?)<\/tbody>/i,
  );
  if (!tbodyMatch) return rows;

  const trRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  const tdRegex = /<td\b[^>]*>([\s\S]*?)<\/td>/gi;

  let trMatch: RegExpExecArray | null;
  while ((trMatch = trRegex.exec(tbodyMatch[1])) !== null) {
    const cells: string[] = [];
    let tdMatch: RegExpExecArray | null;
    tdRegex.lastIndex = 0;
    while ((tdMatch = tdRegex.exec(trMatch[1])) !== null) {
      cells.push(
        decodeHtml(
          tdMatch[1]
            .replace(/<br\s*\/?>/gi, " | ")
            .replace(/<[^>]+>/g, " "),
        ),
      );
    }

    if (cells.length < 13) continue;
    const code = cells[3];
    const classNumber = cells[4];
    const name = cells[5];
    const maxStudents = parseInt(cells[7], 10) || 0;
    const enrolledStudents = parseInt(cells[8], 10) || 0;
    const schedules = cells[12]
      .split("|")
      .map((s) => s.trim())
      .filter(Boolean);
    const professor = cells[13] || "A definir";

    if (!code || !classNumber) continue;
    rows.push({
      code,
      classNumber,
      name,
      maxStudents,
      enrolledStudents,
      schedules,
      professor,
    });
  }

  return rows;
}

async function fetchCagr(url: string, init?: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal, cache: "no-store" });
  } finally {
    clearTimeout(timer);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const programId: string = body?.programId;
    const semester: string = body?.semester;
    const campusCode: string = body?.campusCode || "1";
    const providedCodes: string[] = Array.isArray(body?.courseCodes)
      ? body.courseCodes
      : [];

    if (!programId || !semester) {
      return NextResponse.json(
        { error: "Informe programId e semester." },
        { status: 400 },
      );
    }

    let resolvedProgramId = programId;
    let targetCodes = Array.from(
      new Set(
        providedCodes.filter(
          (id): id is string => typeof id === "string" && !/^OPT\d{4}$/i.test(id),
        ),
      ),
    );

    if (targetCodes.length === 0) {
      const dbResolved = await resolveCurriculumId(programId);
      if (dbResolved) resolvedProgramId = dbResolved;
      const curriculum = await getCurriculumByProgramId(resolvedProgramId);
      const rawCourses: any[] = curriculum?.courses ?? [];
      targetCodes = Array.from(
        new Set(
          rawCourses
            .map((c: any) => (Array.isArray(c) ? c[0] : c?.id))
            .filter(
              (id: any): id is string =>
                typeof id === "string" && !/^OPT\d{4}$/i.test(id),
            ),
        ),
      );
    }

    if (targetCodes.length === 0) {
      return NextResponse.json(
        { error: "Nenhuma disciplina encontrada no currículo." },
        { status: 404 },
      );
    }

    const initRes = await fetchCagr(CAGR_URL);
    if (!initRes.ok) {
      throw new Error(`CAGR retornou HTTP ${initRes.status}`);
    }

    const setCookie = initRes.headers.get("set-cookie") || "";
    const cookieHeader = setCookie
      .split(",")
      .map((c) => c.split(";")[0].trim())
      .filter(Boolean)
      .join("; ");

    let viewState = extractViewState(await initRes.text());
    if (!viewState) {
      throw new Error("Não foi possível obter sessão do CAGR.");
    }

    const byCourse = new Map<
      string,
      {
        code: string;
        name: string;
        classes: Array<[string, number, number, string[], string]>;
      }
    >();

    // Query CAGR per department prefix (e.g. MTM, INE, ENS, ECV) to keep requests fast
    const prefixes = Array.from(
      new Set(
        targetCodes
          .map((c) => c.match(/^[A-Z]{3}/i)?.[0]?.toUpperCase())
          .filter((p): p is string => !!p),
      ),
    );
    const targetSet = new Set(targetCodes.map((c) => c.toUpperCase()));

    for (const prefix of prefixes) {
      const form = new URLSearchParams({
        formBusca: "formBusca",
        "formBusca:selectSemestre": semester,
        "formBusca:selectCampus": campusCode,
        "formBusca:codigoDisciplina": prefix,
        "formBusca:botaoBuscar": "Buscar",
        "javax.faces.ViewState": viewState,
      });

      const res = await fetchCagr(CAGR_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Cookie: cookieHeader,
        },
        body: form.toString(),
      });

      if (!res.ok) continue;
      const html = await res.text();
      const nextVs = extractViewState(html);
      if (nextVs) viewState = nextVs;

      const parsedRows = parseCagrRows(html);
      for (const r of parsedRows) {
        const upperCode = r.code.toUpperCase();
        if (!targetSet.has(upperCode)) continue;

        let entry = byCourse.get(upperCode);
        if (!entry) {
          entry = { code: upperCode, name: r.name, classes: [] };
          byCourse.set(upperCode, entry);
        }
        entry.classes.push([
          r.classNumber,
          r.maxStudents,
          r.enrolledStudents,
          r.schedules,
          r.professor,
        ]);
      }
    }

    if (byCourse.size === 0) {
      return NextResponse.json(
        {
          error: `Nenhuma turma encontrada no CAGR para ${semester}. Verifique se o semestre já foi publicado no CAGR.`,
        },
        { status: 404 },
      );
    }

    const scheduleJson = Array.from(byCourse.values()).map((c) => [
      c.code,
      c.name,
      c.classes,
    ]);

    try {
      const dbResolved = await resolveCurriculumId(programId);
      const saveId = dbResolved || resolvedProgramId;
      await executeQuery(
        `INSERT INTO schedules ("programId", semester, "scheduleJson")
         VALUES ($1, $2, $3::jsonb)
         ON CONFLICT ("programId", semester)
         DO UPDATE SET "scheduleJson" = EXCLUDED."scheduleJson"`,
        [saveId, semester, JSON.stringify(scheduleJson)],
      );
    } catch (dbErr) {
      console.warn("Turmas sincronizadas do CAGR, mas não foi possível salvar no cache do banco:", dbErr);
    }

    return NextResponse.json({
      success: true,
      semester,
      coursesUpdated: byCourse.size,
      schedule: scheduleJson,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erro desconhecido";
    console.error("Erro ao sincronizar CAGR:", message);
    return NextResponse.json(
      { error: `Falha ao sincronizar com o CAGR: ${message}` },
      { status: 502 },
    );
  }
}
