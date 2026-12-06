"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Calendar,
  ExternalLink,
  RefreshCw,
  Utensils,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DAY_LABELS,
  DAY_ORDER,
  JS_DAY_TO_KEY,
  type DayOfWeekKey,
  type RuMenuResponse,
} from "@/types/ru-menu";
import { cn } from "@/components/ui/utils";

export default function RuMenuCard() {
  const [menu, setMenu] = useState<RuMenuResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [weekDialogOpen, setWeekDialogOpen] = useState(false);

  const todayKey: DayOfWeekKey = useMemo(() => {
    return JS_DAY_TO_KEY[new Date().getDay()] ?? "segunda";
  }, []);

  const fetchMenu = useCallback(async (forceRefresh = false) => {
    if (forceRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const url = forceRefresh ? "/api/ru-menu?refresh=1" : "/api/ru-menu";
      const res = await fetch(url);
      const json = await res.json();

      if (!res.ok) {
        throw new Error(json?.error || "Erro ao carregar cardápio do RU.");
      }

      setMenu(json as RuMenuResponse);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível carregar o cardápio do RU.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchMenu(false);
  }, [fetchMenu]);

  const todayMenu = menu?.days?.[todayKey];
  const officialLink = menu?.pdfUrl || menu?.sourceUrl || "https://ru.ufsc.br/ru/";

  return (
    <>
      <section className="mb-8 rounded-lg border border-border bg-white p-6 shadow-md">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <Utensils className="h-5 w-5 text-[#1E3A8A] shrink-0" />
            <div>
              <h2 className="section-heading leading-tight">
                Cardápio RU{" "}
                <span className="text-sm font-normal text-muted-foreground">
                  — Trindade
                </span>
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                {DAY_LABELS[todayKey]}
                {todayMenu?.date ? ` (${todayMenu.date})` : ""}
                {menu?.weekLabel ? ` • ${menu.weekLabel}` : ""}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              onClick={() => setWeekDialogOpen(true)}
              disabled={!menu}
              title="Ver cardápio completo da semana"
            >
              <Calendar className="h-4 w-4" />
              Cardápio da Semana
            </Button>

            <Button
              size="icon"
              className="h-9 w-9"
              onClick={() => fetchMenu(true)}
              disabled={loading || refreshing}
              title="Atualizar cardápio"
              aria-label="Atualizar cardápio do RU"
            >
              <RefreshCw
                className={cn("h-4 w-4", refreshing && "animate-spin")}
              />
            </Button>

            <Button size="sm" asChild>
              <a
                href={officialLink}
                target="_blank"
                rel="noopener noreferrer"
                title="Abrir cardápio oficial no site da UFSC"
              >
                <ExternalLink className="h-4 w-4" />
                {menu?.pdfUrl ? "PDF" : "Site RU"}
              </a>
            </Button>
          </div>
        </div>

        {loading ? (
          <p className="text-sm text-muted-foreground">
            Carregando cardápio de hoje...
          </p>
        ) : error ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-md border border-[#DC2626]/30 bg-red-50 px-4 py-3">
            <p className="text-sm text-[#991B1B]">{error}</p>
            <Button size="sm" onClick={() => fetchMenu(true)}>
              Tentar novamente
            </Button>
          </div>
        ) : todayMenu && todayMenu.items.length > 0 ? (
          <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {todayMenu.items.map((item, index) => (
              <li
                key={`${todayKey}-${index}`}
                className="rounded-md border border-border bg-muted/30 px-3 py-2 text-sm text-foreground"
              >
                {item}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            Nenhum prato listado para {DAY_LABELS[todayKey].toLowerCase()}.{" "}
            <a
              href={officialLink}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[#1E3A8A] underline underline-offset-2"
            >
              Consultar no site do RU
            </a>
            .
          </p>
        )}

        {menu?.warning && (
          <p className="mt-3 text-xs text-muted-foreground">{menu.warning}</p>
        )}
      </section>

      <Dialog open={weekDialogOpen} onOpenChange={setWeekDialogOpen}>
        <DialogContent className="max-w-3xl max-h-[85vh] flex flex-col bg-white text-foreground">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-foreground">
              <Calendar className="h-5 w-5 text-[#1E3A8A]" />
              Cardápio da Semana — RU Trindade
            </DialogTitle>
            <DialogDescription>
              {menu?.weekLabel
                ? `${menu.weekLabel} • `
                : ""}
              Cardápio sujeito a alterações pelo Restaurante Universitário da UFSC.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto pr-1 space-y-3 mt-2">
            {menu &&
              DAY_ORDER.map((dayKey) => {
                const day = menu.days[dayKey];
                const isToday = dayKey === todayKey;

                return (
                  <div
                    key={dayKey}
                    className={cn(
                      "rounded-lg border p-4 bg-white",
                      isToday
                        ? "border-[#1E3A8A] ring-1 ring-[#1E3A8A]/20"
                        : "border-border",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                        {day.label}
                        {day.date && (
                          <span className="font-normal text-muted-foreground">
                            ({day.date})
                          </span>
                        )}
                      </h3>
                      {isToday && (
                        <span className="rounded-full bg-[#1E3A8A] px-2.5 py-0.5 text-xs font-medium text-white">
                          Hoje
                        </span>
                      )}
                    </div>

                    {day.items.length > 0 ? (
                      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {day.items.map((item, idx) => (
                          <li
                            key={`${dayKey}-${idx}`}
                            className="text-sm text-foreground flex items-start gap-2"
                          >
                            <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#1E3A8A] shrink-0" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-muted-foreground italic">
                        Sem cardápio informado para este dia.
                      </p>
                    )}
                  </div>
                );
              })}
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-border">
            <a
              href={officialLink}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1E3A8A] hover:underline"
            >
              <ExternalLink className="h-4 w-4" />
              Abrir {menu?.pdfUrl ? "PDF oficial" : "página oficial do RU"}
            </a>
            <Button size="sm" onClick={() => setWeekDialogOpen(false)}>
              Fechar
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
