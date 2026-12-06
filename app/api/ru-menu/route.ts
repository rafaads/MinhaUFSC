import { NextRequest, NextResponse } from "next/server";
import {
  countPopulatedDays,
  extractPdfUrlFromHtml,
  getMenuRepresentativeDateMs,
  parseRuMenuFromHtmlTables,
  parseRuMenuPdf,
} from "@/parsers/ru-menu-parser";
import type { RuMenuResponse } from "@/types/ru-menu";

const RU_TRINDADE_URL = "https://ru.ufsc.br/ru/";
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 12_000;

interface CachedRuMenu {
  data: RuMenuResponse;
  expiresAt: number;
}

let memoryCache: CachedRuMenu | null = null;

async function fetchWithTimeout(url: string): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; MinhaUFSC/1.0; +https://ru.ufsc.br/ru/)",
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
  const forceRefresh = request.nextUrl.searchParams.get("refresh") === "1";

  if (!forceRefresh && memoryCache && Date.now() < memoryCache.expiresAt) {
    return NextResponse.json(memoryCache.data);
  }

  try {
    const pageRes = await fetchWithTimeout(RU_TRINDADE_URL);
    if (!pageRes.ok) {
      throw new Error(`Site do RU retornou HTTP ${pageRes.status}`);
    }

    const html = await pageRes.text();
    const pdfUrl = extractPdfUrlFromHtml(html, RU_TRINDADE_URL);

    // If the PDF URL has not changed and we already parsed it, extend cache TTL
    if (
      !forceRefresh &&
      pdfUrl &&
      memoryCache &&
      memoryCache.data.pdfUrl === pdfUrl
    ) {
      memoryCache.expiresAt = Date.now() + CACHE_TTL_MS;
      return NextResponse.json(memoryCache.data);
    }

    // Parse HTML tables on ru.ufsc.br/ru/ first (often holds the live current week)
    const htmlParsed = parseRuMenuFromHtmlTables(html);
    const htmlDaysCount = countPopulatedDays(htmlParsed.days);
    const htmlDateMs = getMenuRepresentativeDateMs(
      htmlParsed.days,
      htmlParsed.weekLabel,
    );

    let pdfCandidate: RuMenuResponse | null = null;
    let pdfDateMs: number | null = null;

    if (pdfUrl) {
      try {
        const pdfRes = await fetchWithTimeout(pdfUrl);
        if (pdfRes.ok) {
          const pdfBuffer = new Uint8Array(await pdfRes.arrayBuffer());
          const parsedPdf = await parseRuMenuPdf(pdfBuffer);

          if (countPopulatedDays(parsedPdf.days) > 0) {
            pdfDateMs = getMenuRepresentativeDateMs(
              parsedPdf.days,
              parsedPdf.weekLabel,
            );
            pdfCandidate = {
              campus: "Trindade",
              sourceUrl: RU_TRINDADE_URL,
              pdfUrl,
              weekLabel: parsedPdf.weekLabel,
              updatedAt: new Date().toISOString(),
              parseMethod: parsedPdf.parseMethod,
              days: parsedPdf.days,
            };
          }
        }
      } catch (pdfErr) {
        console.warn("Falha ao baixar/ler PDF do RU, tentando HTML:", pdfErr);
      }
    }

    const htmlCandidate: RuMenuResponse | null =
      htmlDaysCount > 0
        ? {
            campus: "Trindade",
            sourceUrl: RU_TRINDADE_URL,
            pdfUrl,
            weekLabel: htmlParsed.weekLabel,
            updatedAt: new Date().toISOString(),
            parseMethod: "html-table",
            days: htmlParsed.days,
          }
        : null;

    // Pick whichever source (HTML table vs PDF) is closer to today's real date
    const nowMs = Date.now();
    let responseData: RuMenuResponse;

    if (htmlCandidate && pdfCandidate) {
      const htmlDist =
        htmlDateMs !== null ? Math.abs(nowMs - htmlDateMs) : Number.POSITIVE_INFINITY;
      const pdfDist =
        pdfDateMs !== null ? Math.abs(nowMs - pdfDateMs) : Number.POSITIVE_INFINITY;
      responseData = htmlDist <= pdfDist ? htmlCandidate : pdfCandidate;
    } else if (htmlCandidate) {
      responseData = htmlCandidate;
    } else if (pdfCandidate) {
      responseData = pdfCandidate;
    } else {
      responseData = {
        campus: "Trindade",
        sourceUrl: RU_TRINDADE_URL,
        pdfUrl,
        weekLabel: htmlParsed.weekLabel,
        updatedAt: new Date().toISOString(),
        parseMethod: "html-table",
        days: htmlParsed.days,
        warning:
          "Não foi possível extrair os pratos automaticamente. Use o link oficial abaixo para consultar o cardápio.",
      };
    }

    memoryCache = {
      data: responseData,
      expiresAt: Date.now() + CACHE_TTL_MS,
    };

    return NextResponse.json(responseData);
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Erro desconhecido";
    console.error("Erro ao buscar cardápio do RU:", message);

    if (memoryCache) {
      return NextResponse.json({
        ...memoryCache.data,
        warning:
          "Exibindo último cardápio salvo em cache (site do RU indisponível no momento).",
      });
    }

    return NextResponse.json(
      {
        error: `Não foi possível carregar o cardápio do RU: ${message}`,
        sourceUrl: RU_TRINDADE_URL,
      },
      { status: 502 },
    );
  }
}
