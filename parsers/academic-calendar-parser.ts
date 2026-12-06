export interface AcademicSemesterBounds {
  code: string;
  startDate: string;
  endDate: string;
}

export interface AcademicCalendarData {
  year: number;
  sourceUrl: string;
  pdfUrl: string | null;
  updatedAt: string;
  semesters: {
    "1": AcademicSemesterBounds;
    "2": AcademicSemesterBounds;
  };
  holidays: string[];
}

export const DAE_CALENDAR_PAGE_URL =
  "https://dae.ufsc.br/calendario-academico-de-graduacao/";

export const FALLBACK_2027_PDF_URL =
  "https://dae.ufsc.br/files/2026/11/R233-2026-CUn_Calend%C3%A1rio-Acad%C3%AAmico-de-Gradua%C3%A7%C3%A3o_2027-assinado.df_.pdf";

export function getTargetAcademicYear(now = new Date()): number {
  const year = now.getFullYear();
  return now.getMonth() === 11 ? year + 1 : year;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

export function extractAcademicCalendarPdfUrl(
  html: string,
  baseUrl: string,
  targetYear: number,
): string | null {
  const anchorRegex =
    /<a\b[^>]*href=["']([^"']+\.pdf(?:\?[^"']*)?)["'][^>]*>([\s\S]*?)<\/a>/gi;
  const candidates: Array<{ url: string; score: number }> = [];
  const seen = new Set<string>();
  const yearStr = String(targetYear);

  let match: RegExpExecArray | null;
  while ((match = anchorRegex.exec(html)) !== null) {
    const rawHref = match[1].trim();
    const anchorText = decodeHtmlEntities(match[2].replace(/<[^>]+>/g, " "))
      .replace(/\s+/g, " ")
      .trim();

    let resolved: string;
    try {
      resolved = new URL(rawHref, baseUrl).toString();
    } catch {
      continue;
    }
    if (seen.has(resolved)) continue;
    seen.add(resolved);

    const combined = `${decodeURIComponent(resolved)} ${anchorText}`.toLowerCase();
    let score = 0;

    if (combined.includes(yearStr)) score += 30;
    if (combined.includes("calendario") || combined.includes("calendário")) score += 10;
    if (combined.includes("graduacao") || combined.includes("graduação")) score += 8;
    if (combined.includes("cun") || combined.includes("assinado")) score += 4;
    if (combined.includes("pos-grad") || combined.includes("pós-grad")) score -= 25;
    if (combined.includes("retifica") || combined.includes("altera")) score += 2;

    candidates.push({ url: resolved, score });
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0].score > 0 ? candidates[0].url : null;
}

const MONTH_NAMES: Record<string, number> = {
  janeiro: 1,
  fevereiro: 2,
  marco: 3,
  março: 3,
  abril: 4,
  maio: 5,
  junho: 6,
  julho: 7,
  agosto: 8,
  setembro: 9,
  outubro: 10,
  novembro: 11,
  dezembro: 12,
};

function toIsoDate(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const mm = String(month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return `${year}-${mm}-${dd}`;
}

function extractDatesFromLine(line: string, defaultYear: number): string[] {
  const results: string[] = [];

  // DD/MM/YYYY or DD/MM
  for (const m of line.matchAll(/\b(\d{1,2})\/(\d{1,2})(?:\/(20\d{2}))?\b/g)) {
    const day = Number(m[1]);
    const month = Number(m[2]);
    const year = m[3] ? Number(m[3]) : defaultYear;
    const iso = toIsoDate(year, month, day);
    if (iso && !results.includes(iso)) results.push(iso);
  }

  // "DD de <mês> de YYYY" or "DD de <mês>"
  for (const m of line.matchAll(
    /\b(\d{1,2})\s+de\s+([a-zç]+)(?:\s+de\s+(20\d{2}))?\b/gi,
  )) {
    const day = Number(m[1]);
    const month = MONTH_NAMES[m[2].toLowerCase()];
    const year = m[3] ? Number(m[3]) : defaultYear;
    if (month) {
      const iso = toIsoDate(year, month, day);
      if (iso && !results.includes(iso)) results.push(iso);
    }
  }

  return results;
}

export function getDefaultSemesterBounds(year: number): {
  "1": AcademicSemesterBounds;
  "2": AcademicSemesterBounds;
} {
  return {
    "1": {
      code: `${year}1`,
      startDate: `${year}-03-08`,
      endDate: `${year}-07-17`,
    },
    "2": {
      code: `${year}2`,
      startDate: `${year}-08-09`,
      endDate: `${year}-12-18`,
    },
  };
}

/**
 * Deterministic regex parser for UFSC DAE Academic Calendar PDFs (Resolução CUn).
 */
export function parseAcademicCalendarTextWithRegex(
  rawText: string,
  year: number,
): {
  semesters: { "1": AcademicSemesterBounds; "2": AcademicSemesterBounds };
  holidays: string[];
} {
  const defaults = getDefaultSemesterBounds(year);
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  const starts: string[] = [];
  const ends: string[] = [];
  const holidays = new Set<string>();

  for (const line of lines) {
    const dates = extractDatesFromLine(line, year);
    if (dates.length === 0) continue;

    if (
      /in[ií]cio\s+das\s+aulas|in[ií]cio\s+do\s+semestre\s+letivo|in[ií]cio\s+do\s+per[ií]odo\s+letivo/i.test(
        line,
      )
    ) {
      starts.push(dates[0]);
    }

    if (
      /t[eé]rmino\s+do\s+(?:semestre|per[ií]odo)\s+letivo|t[eé]rmino\s+das\s+aulas|fim\s+do\s+(?:semestre|per[ií]odo)\s+letivo/i.test(
        line,
      )
    ) {
      ends.push(dates[dates.length - 1]);
    }

    if (
      /\b(feriado|dia\s+n[aã]o\s+letivo|ponto\s+facultativo|recesso\s+escolar|carnaval|sexta-feira\s+santa|tiradentes|dia\s+do\s+trabalho|corpus\s+christi|independ[eê]ncia|nossa\s+senhora|finados|proclama[cç][aã]o|consci[eê]ncia\s+negra)\b/i.test(
        line,
      )
    ) {
      for (const d of dates) holidays.add(d);
    }
  }

  starts.sort();
  ends.sort();

  const sem1Start = starts.find((d) => d.slice(5, 7) <= "06") ?? defaults["1"].startDate;
  const sem1End =
    ends.find((d) => d > sem1Start && d.slice(5, 7) <= "08") ?? defaults["1"].endDate;

  const sem2Start = starts.find((d) => d.slice(5, 7) >= "07") ?? defaults["2"].startDate;
  const sem2End =
    ends.find((d) => d > sem2Start && d.slice(5, 7) >= "10") ?? defaults["2"].endDate;

  return {
    semesters: {
      "1": { code: `${year}1`, startDate: sem1Start, endDate: sem1End },
      "2": { code: `${year}2`, startDate: sem2Start, endDate: sem2End },
    },
    holidays: Array.from(holidays).sort(),
  };
}

/**
 * Extracts text from a UFSC Academic Calendar PDF buffer and parses semester
 * start/end dates and holidays.
 */
export async function parseAcademicCalendarPdf(
  pdfBuffer: Buffer | Uint8Array,
  year: number,
): Promise<{
  semesters: { "1": AcademicSemesterBounds; "2": AcademicSemesterBounds };
  holidays: string[];
}> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const pdfParse = require("pdf-parse");
  const result = await pdfParse(Buffer.from(pdfBuffer));
  const rawText: string = result?.text ?? "";

  return parseAcademicCalendarTextWithRegex(rawText, year);
}
