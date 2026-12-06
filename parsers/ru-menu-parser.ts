import {
  DAY_LABELS,
  DAY_ORDER,
  createEmptyWeekMenu,
  type DayOfWeekKey,
  type RuDayMenu,
} from "@/types/ru-menu";

const DAY_PATTERNS: Array<{ key: DayOfWeekKey; regex: RegExp }> = [
  { key: "segunda", regex: /\bsegunda(?:-feira|\s+feira)?\b/i },
  { key: "terca", regex: /\bter[cç]a(?:-feira|\s+feira)?\b/i },
  { key: "quarta", regex: /\bquarta(?:-feira|\s+feira)?\b/i },
  { key: "quinta", regex: /\bquinta(?:-feira|\s+feira)?\b/i },
  { key: "sexta", regex: /\bsexta(?:-feira|\s+feira)?\b/i },
  { key: "sabado", regex: /\bs[aá]bado\b/i },
  { key: "domingo", regex: /\bdomingo\b/i },
];

const DATE_REGEX = /\b(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\b/;

const MONTHS_PT: Record<string, number> = {
  janeiro: 1,
  jan: 1,
  fevereiro: 2,
  fev: 2,
  marco: 3,
  março: 3,
  mar: 3,
  abril: 4,
  abr: 4,
  maio: 5,
  mai: 5,
  junho: 6,
  jun: 6,
  julho: 7,
  jul: 7,
  agosto: 8,
  ago: 8,
  setembro: 9,
  set: 9,
  outubro: 10,
  out: 10,
  novembro: 11,
  nov: 11,
  dezembro: 12,
  dez: 12,
};

function parseDateTimestamp(text: string, fallbackYear = new Date().getFullYear()): number | null {

  const dmy = text.match(/\b(\d{1,2})[\/.\-](\d{1,2})(?:[\/.\-](\d{2,4}))?\b/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    let year = dmy[3] ? Number(dmy[3]) : fallbackYear;
    if (year < 100) year += 2000;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return new Date(year, month - 1, day).getTime();
    }
  }

  const wpPath = text.match(/\/(20\d{2})\/(\d{2})\//);
  if (wpPath) {
    const year = Number(wpPath[1]);
    const month = Number(wpPath[2]);
    if (month >= 1 && month <= 12) {
      return new Date(year, month - 1, 15).getTime();
    }
  }

  const lower = text.toLowerCase();
  for (const [name, month] of Object.entries(MONTHS_PT)) {
    if (new RegExp(`\\b${name}\\b`, "i").test(lower)) {
      const yearMatch = lower.match(/\b(20\d{2})\b/);
      const year = yearMatch ? Number(yearMatch[1]) : fallbackYear;
      return new Date(year, month - 1, 15).getTime();
    }
  }

  return null;
}

/**
 * Returns the most recent date timestamp found inside a parsed week menu,
 * used to compare HTML table vs PDF recency so stale PDFs (e.g. from months ago)
 * never override the current week's menu.
 */
export function getMenuRepresentativeDateMs(
  days: Record<DayOfWeekKey, RuDayMenu>,
  weekLabel?: string,
): number | null {
  const timestamps: number[] = [];
  if (weekLabel) {
    const matches = weekLabel.matchAll(/\b(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\b/g);
    for (const m of matches) {
      const ts = parseDateTimestamp(m[1]);
      if (ts !== null) timestamps.push(ts);
    }
  }
  for (const key of DAY_ORDER) {
    const d = days[key].date;
    if (d) {
      const ts = parseDateTimestamp(d);
      if (ts !== null) timestamps.push(ts);
    }
  }
  if (timestamps.length === 0) return null;
  return Math.max(...timestamps);
}

const BREAKFAST_REGEX =
  /\b(caf[eé](?:\s+da\s+manh[aã])?|desjejum|coffee|breakfast|lanche\s+da\s+manh[aã]|p[aã]o\s+franc[eê]s|achocolatado|margarina|geleia|iogurte|leite\s+integral|caf[eé]\s+preto)\b/i;

function isBreakfastText(text: string): boolean {
  return BREAKFAST_REGEX.test(text);
}

/**
 * Finds the most likely current-week LUNCH/DINNER menu PDF URL in the HTML of `https:
 * Explicitly excludes breakfast ("café da manhã" / "desjejum") PDFs and prioritizes links closest to today.
 */
export function extractPdfUrlFromHtml(
  html: string,
  baseUrl: string,
): string | null {
  const anchorRegex =
    /<a\b[^>]*href=["']([^"']+\.pdf(?:\?[^"']*)?)["'][^>]*>([\s\S]*?)<\/a>/gi;
  const candidates: Array<{ url: string; score: number; index: number }> = [];
  const seen = new Set<string>();
  const nowMs = Date.now();
  const currentYear = new Date().getFullYear();

  let match: RegExpExecArray | null;
  let orderIndex = 0;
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

    const combined = `${resolved} ${anchorText}`.toLowerCase();

    // Skip breakfast-only PDFs completely
    if (
      combined.includes("cafe") ||
      combined.includes("café") ||
      combined.includes("desjejum") ||
      combined.includes("manha") ||
      combined.includes("manhã")
    ) {
      continue;
    }

    let score = 0;
    if (combined.includes("cardapio") || combined.includes("cardápio")) score += 10;
    if (combined.includes("almoco") || combined.includes("almoço") || combined.includes("jantar")) score += 8;
    if (combined.includes("trindade")) score += 5;
    if (combined.includes("semana") || combined.includes("semanal")) score += 4;
    if (combined.includes("/files/")) score += 2;
    if (
      combined.includes("portaria") ||
      combined.includes("resolucao") ||
      combined.includes("resolução") ||
      combined.includes("edital") ||
      combined.includes("manual") ||
      combined.includes("norma")
    ) {
      score -= 20;
    }

    // Strongly favor PDFs dated near today; penalize stale months/years
    const linkDateMs =
      parseDateTimestamp(anchorText, currentYear) ??
      parseDateTimestamp(resolved, currentYear);
    if (linkDateMs !== null) {
      const diffDays = Math.abs(nowMs - linkDateMs) / (1000 * 60 * 60 * 24);
      if (diffDays <= 10) score += 30;
      else if (diffDays <= 35) score += 10;
      else score -= Math.min(25, Math.floor(diffDays / 15));
    }

    candidates.push({ url: resolved, score, index: orderIndex++ });
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score || a.index - b.index);
  return candidates[0].url;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

function cleanLine(line: string): string {
  return line
    .replace(/\s+/g, " ")
    .replace(/^[•\-–—*·]+\s*/, "")
    .trim();
}

function detectDayKey(text: string): DayOfWeekKey | null {
  for (const { key, regex } of DAY_PATTERNS) {
    if (regex.test(text)) return key;
  }
  return null;
}

function extractWeekLabel(text: string): string | undefined {
  const rangeMatch = text.match(
    /(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\s*(?:a|à|-|–)\s*\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)/i,
  );
  if (rangeMatch) {
    return `Semana ${rangeMatch[1].replace(/\s+/g, " ").trim()}`;
  }
  return undefined;
}

export function countPopulatedDays(days: Record<DayOfWeekKey, RuDayMenu>): number {
  return DAY_ORDER.filter((k) => days[k].items.length > 0).length;
}

/**
 * Fallback parser for when `https:
 * inside HTML `<table>` elements on the page. Skips breakfast ("café da manhã")
 * tables and keeps only lunch/dinner ("almoço e jantar").
 */
export function parseRuMenuFromHtmlTables(html: string): {
  days: Record<DayOfWeekKey, RuDayMenu>;
  weekLabel?: string;
} {
  const days = createEmptyWeekMenu();
  const tableRegex = /<table\b[^>]*>([\s\S]*?)<\/table>/gi;
  const rowRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  const cellRegex = /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi;

  let tableMatch: RegExpExecArray | null;
  while ((tableMatch = tableRegex.exec(html)) !== null) {
    const tableHtml = tableMatch[1];
    const tablePlain = decodeHtmlEntities(tableHtml.replace(/<[^>]+>/g, " "));

    const beforeTable = decodeHtmlEntities(
      html
        .slice(Math.max(0, tableMatch.index - 300), tableMatch.index)
        .replace(/<[^>]+>/g, " "),
    );

    const looksLikeBreakfastTable =
      /\b(caf[eé]\s+da\s+manh[aã]|desjejum)\b/i.test(beforeTable) ||
      /\b(caf[eé]\s+da\s+manh[aã]|desjejum)\b/i.test(tablePlain);
    const mentionsLunchOrDinner = /\b(almo[cç]o|jantar)\b/i.test(
      `${beforeTable} ${tablePlain}`,
    );

    if (looksLikeBreakfastTable && !mentionsLunchOrDinner) {
      continue;
    }

    rowRegex.lastIndex = 0;
    let rowMatch: RegExpExecArray | null;
    while ((rowMatch = rowRegex.exec(tableHtml)) !== null) {
      const cells: string[] = [];
      let cellMatch: RegExpExecArray | null;
      cellRegex.lastIndex = 0;

      while ((cellMatch = cellRegex.exec(rowMatch[1])) !== null) {
        const stripped = decodeHtmlEntities(
          cellMatch[1]
            .replace(/<br\s*\/?>/gi, "\n")
            .replace(/<\/(p|div|li)>/gi, "\n")
            .replace(/<[^>]+>/g, " "),
        );
        cells.push(stripped.trim());
      }

      if (cells.length < 2) continue;

      const dayKey = detectDayKey(cells[0]);
      if (!dayKey) continue;

      const dateMatch = cells[0].match(DATE_REGEX);
      if (dateMatch && !days[dayKey].date) {
        days[dayKey].date = dateMatch[1];
      }

      const items = cells
        .slice(1)
        .flatMap((cell) => cell.split(/\r?\n/))
        .map(cleanLine)
        .filter((line) => line.length >= 2 && !isBreakfastText(line));

      if (items.length > 0) {
        for (const item of items) {
          if (!days[dayKey].items.includes(item)) {
            days[dayKey].items.push(item);
          }
        }
      }
    }
  }

  const plainText = decodeHtmlEntities(html.replace(/<[^>]+>/g, " "));
  return { days, weekLabel: extractWeekLabel(plainText) };
}

/**
 * Deterministic regex-based parser for text extracted from UFSC RU PDFs.
 */
export function parseRuMenuTextWithRegex(rawText: string): {
  days: Record<DayOfWeekKey, RuDayMenu>;
  weekLabel?: string;
} {
  const days = createEmptyWeekMenu();
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  let currentDay: DayOfWeekKey | null = null;
  let inBreakfastSection = false;

  for (const rawLine of lines) {
    if (/\b(caf[eé]\s+da\s+manh[aã]|desjejum)\b/i.test(rawLine)) {
      inBreakfastSection = true;
      continue;
    }
    if (/\b(almo[cç]o|jantar)\b/i.test(rawLine)) {
      inBreakfastSection = false;
    }
    if (inBreakfastSection) continue;

    // Skip common institutional header/footer noise
    if (
      /^(universidade federal|pr[oó]-reitoria|restaurante universit[aá]rio|card[aá]pio sujeito|sujeito a altera|observa[cç][aã]o|al[eé]rgicos|cont[eé]m gl[uú]ten)/i.test(
        rawLine,
      )
    ) {
      continue;
    }

    const detectedDay = detectDayKey(rawLine);
    if (detectedDay) {
      currentDay = detectedDay;
      const dateMatch = rawLine.match(DATE_REGEX);
      if (dateMatch && !days[currentDay].date) {
        days[currentDay].date = dateMatch[1];
      }

      // Check if the same line also carries menu items after the day/date header
      let remainder = rawLine;
      for (const { regex } of DAY_PATTERNS) {
        remainder = remainder.replace(regex, "");
      }
      remainder = remainder.replace(DATE_REGEX, "").replace(/^[\s:\-–—|]+/, "");
      const cleanedRemainder = cleanLine(remainder);
      if (cleanedRemainder.length >= 3 && !isBreakfastText(cleanedRemainder)) {
        days[currentDay].items.push(cleanedRemainder);
      }
      continue;
    }

    if (!currentDay) continue;

    const cleaned = cleanLine(rawLine);
    if (cleaned.length < 2 || isBreakfastText(cleaned)) continue;

    // Avoid adding duplicate identical lines within the same day
    if (!days[currentDay].items.includes(cleaned)) {
      days[currentDay].items.push(cleaned);
    }
  }

  return { days, weekLabel: extractWeekLabel(rawText) };
}

/**
 * Optional Gemini-powered parser when `GEMINI_API_KEY` is configured.
 * Produces cleaner results when the PDF uses multi-column table layouts.
 */
async function parseRuMenuTextWithGemini(rawText: string): Promise<{
  days: Record<DayOfWeekKey, RuDayMenu>;
  weekLabel?: string;
} | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  try {
    const { GoogleGenerativeAI } = await import("@google/generative-ai");
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash" });

    const prompt = `Extraia o cardápio semanal do Restaurante Universitário da UFSC (Trindade) a partir do texto de PDF abaixo.
Retorne APENAS um JSON válido (sem markdown, sem comentários) exatamente neste formato:
{
  "weekLabel": "Semana DD/MM a DD/MM",
  "days": {
    "segunda": { "date": "DD/MM", "items": ["item 1", "item 2"] },
    "terca":   { "date": "DD/MM", "items": [] },
    "quarta":  { "date": "DD/MM", "items": [] },
    "quinta":  { "date": "DD/MM", "items": [] },
    "sexta":   { "date": "DD/MM", "items": [] },
    "sabado":  { "date": "DD/MM", "items": [] },
    "domingo": { "date": "DD/MM", "items": [] }
  }
}

Regras:
- Extraia APENAS Almoço e Jantar. IGNORE completamente qualquer item ou seção de Café da Manhã / Desjejum.
- Liste os pratos/acompanhamentos/saladas/sobremesa de cada dia de forma clara e curta em "items".
- Se houver almoço e jantar distintos, prefixe com "Almoço: ..." e "Jantar: ...".
- Se um dia não tiver cardápio no texto, deixe "items": [].

TEXTO DO PDF:
${rawText.slice(0, 14000)}`;

    const result = await model.generateContent(prompt);
    const responseText = result.response
      .text()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();

    const parsed = JSON.parse(responseText) as {
      weekLabel?: string;
      days?: Partial<Record<DayOfWeekKey, { date?: string; items?: string[] }>>;
    };

    const days = createEmptyWeekMenu();
    for (const key of DAY_ORDER) {
      const entry = parsed.days?.[key];
      if (!entry) continue;
      days[key] = {
        dayKey: key,
        label: DAY_LABELS[key],
        date: typeof entry.date === "string" ? entry.date : undefined,
        items: Array.isArray(entry.items)
          ? entry.items.map((i) => cleanLine(String(i))).filter(Boolean)
          : [],
      };
    }

    if (countPopulatedDays(days) === 0) return null;
    return {
      days,
      weekLabel: parsed.weekLabel || extractWeekLabel(rawText),
    };
  } catch (err) {
    console.warn("Falha ao estruturar cardápio com Gemini, usando parser regex:", err);
    return null;
  }
}

/**
 * Extracts raw text from a PDF buffer using `pdf-parse` and structures it into
 * a weekly RU menu (preferring Gemini when `GEMINI_API_KEY` is set, with
 * deterministic regex fallback).
 */
export async function parseRuMenuPdf(pdfBuffer: Buffer | Uint8Array): Promise<{
  days: Record<DayOfWeekKey, RuDayMenu>;
  weekLabel?: string;
  parseMethod: "pdf-gemini" | "pdf-regex";
}> {
  // Matches the existing CommonJS import pattern used in parsers/transcript-parser.ts
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const pdfParse = require("pdf-parse");
  const result = await pdfParse(Buffer.from(pdfBuffer));
  const rawText: string = result?.text ?? "";

  const geminiResult = await parseRuMenuTextWithGemini(rawText);
  if (geminiResult) {
    return { ...geminiResult, parseMethod: "pdf-gemini" };
  }

  const regexResult = parseRuMenuTextWithRegex(rawText);
  return { ...regexResult, parseMethod: "pdf-regex" };
}
