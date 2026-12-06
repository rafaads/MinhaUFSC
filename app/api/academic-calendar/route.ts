import { NextRequest, NextResponse } from "next/server";
import {
  DAE_CALENDAR_PAGE_URL,
  FALLBACK_2027_PDF_URL,
  extractAcademicCalendarPdfUrl,
  getDefaultSemesterBounds,
  getTargetAcademicYear,
  parseAcademicCalendarPdf,
  type AcademicCalendarData,
} from "@/parsers/academic-calendar-parser";

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 12_000;

const calendarCache = new Map<
  number,
  { data: AcademicCalendarData; expiresAt: number }
>();

async function fetchWithTimeout(url: string): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; MinhaUFSC/1.0; +https://dae.ufsc.br/)",
        Accept:
          "text/html,application/xhtml+xml,application/pdf;q=0.9,*/*;q=0.8",
      },
      cache: "no-store",
    });
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function GET(request: NextRequest) {
  const yearParam = request.nextUrl.searchParams.get("year");
  const forceRefresh = request.nextUrl.searchParams.get("refresh") === "1";

  const parsedYear = yearParam ? Number(yearParam) : NaN;
  const targetYear =
    Number.isInteger(parsedYear) && parsedYear >= 2020 && parsedYear <= 2100
      ? parsedYear
      : getTargetAcademicYear();

  const cached = calendarCache.get(targetYear);
  if (!forceRefresh && cached && Date.now() < cached.expiresAt) {
    return NextResponse.json(cached.data);
  }

  let pdfUrl: string | null = null;

  try {
    const pageRes = await fetchWithTimeout(DAE_CALENDAR_PAGE_URL);
    if (pageRes.ok) {
      const html = await pageRes.text();
      pdfUrl = extractAcademicCalendarPdfUrl(
        html,
        DAE_CALENDAR_PAGE_URL,
        targetYear,
      );
    }
  } catch (err) {
    console.warn("Não foi possível consultar a página da DAE:", err);
  }

  if (!pdfUrl && targetYear === 2027) {
    pdfUrl = FALLBACK_2027_PDF_URL;
  }

  let semesters = getDefaultSemesterBounds(targetYear);
  let holidays: string[] = [];

  if (pdfUrl) {
    try {
      const pdfRes = await fetchWithTimeout(pdfUrl);
      if (pdfRes.ok) {
        const buffer = new Uint8Array(await pdfRes.arrayBuffer());
        const parsed = await parseAcademicCalendarPdf(buffer, targetYear);
        semesters = parsed.semesters;
        holidays = parsed.holidays;
      }
    } catch (err) {
      console.warn(
        `Falha ao baixar/ler PDF do calendário acadêmico ${targetYear}:`,
        err,
      );
    }
  }

  const data: AcademicCalendarData = {
    year: targetYear,
    sourceUrl: DAE_CALENDAR_PAGE_URL,
    pdfUrl,
    updatedAt: new Date().toISOString(),
    semesters,
    holidays,
  };

  calendarCache.set(targetYear, {
    data,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });

  return NextResponse.json(data);
}
