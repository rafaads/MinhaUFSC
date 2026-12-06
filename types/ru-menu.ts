export type DayOfWeekKey =
  | "segunda"
  | "terca"
  | "quarta"
  | "quinta"
  | "sexta"
  | "sabado"
  | "domingo";

export const DAY_ORDER: DayOfWeekKey[] = [
  "segunda",
  "terca",
  "quarta",
  "quinta",
  "sexta",
  "sabado",
  "domingo",
];

export const DAY_LABELS: Record<DayOfWeekKey, string> = {
  segunda: "Segunda-feira",
  terca: "Terça-feira",
  quarta: "Quarta-feira",
  quinta: "Quinta-feira",
  sexta: "Sexta-feira",
  sabado: "Sábado",
  domingo: "Domingo",
};

export const JS_DAY_TO_KEY: Record<number, DayOfWeekKey> = {
  0: "domingo",
  1: "segunda",
  2: "terca",
  3: "quarta",
  4: "quinta",
  5: "sexta",
  6: "sabado",
};

export interface RuDayMenu {
  dayKey: DayOfWeekKey;
  label: string;
  date?: string;
  items: string[];
}

export interface RuMenuResponse {
  campus: "Trindade";
  sourceUrl: string;
  pdfUrl: string | null;
  weekLabel?: string;
  updatedAt: string;
  parseMethod: "pdf-gemini" | "pdf-regex" | "html-table";
  days: Record<DayOfWeekKey, RuDayMenu>;
  warning?: string;
}

export function createEmptyWeekMenu(): Record<DayOfWeekKey, RuDayMenu> {
  return {
    segunda: { dayKey: "segunda", label: DAY_LABELS.segunda, items: [] },
    terca: { dayKey: "terca", label: DAY_LABELS.terca, items: [] },
    quarta: { dayKey: "quarta", label: DAY_LABELS.quarta, items: [] },
    quinta: { dayKey: "quinta", label: DAY_LABELS.quinta, items: [] },
    sexta: { dayKey: "sexta", label: DAY_LABELS.sexta, items: [] },
    sabado: { dayKey: "sabado", label: DAY_LABELS.sabado, items: [] },
    domingo: { dayKey: "domingo", label: DAY_LABELS.domingo, items: [] },
  };
}
