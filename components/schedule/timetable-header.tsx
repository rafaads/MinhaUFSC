"use client"

import React from 'react'
import { CalendarCog, CalendarDays, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/components/ui/utils'

interface TimetableHeaderProps {
  selectedCampus: string
  selectedSemester: string
  availableSemesters: string[]
  selectedPhase: number
  isLoadingData: boolean
  onCampusChange: (campus: string) => void
  onSemesterChange: (semester: string) => void
  onPhaseChange: (phase: number) => void
  availablePhases: number[]
  onExportCalendar?: () => void
  onOpenPlanGenerator?: () => void
  onSyncCagr?: () => void
  isSyncingCagr?: boolean
}

export default function TimetableHeader({
  selectedSemester,
  availableSemesters,
  selectedPhase,
  isLoadingData,
  onSemesterChange,
  onPhaseChange,
  availablePhases,
  onExportCalendar,
  onOpenPlanGenerator,
  onSyncCagr,
  isSyncingCagr,
}: TimetableHeaderProps) {
  const formatSemester = (sem: string) => {
    if (!sem || sem.length !== 5) return sem;
    return `${sem.substring(0, 4)}.${sem.substring(4)}`;
  };

  const hasSemesterOptions =
    (availableSemesters?.length ?? 0) > 0 || !!selectedSemester;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="section-heading">Cronograma Semanal</h2>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedSemester}
            onChange={(e) => onSemesterChange(e.target.value)}
            disabled={!hasSemesterOptions}
            aria-label="Semestre"
            className="bg-background border border-border rounded px-3 py-1.5 text-sm text-foreground disabled:opacity-60"
          >
            {availableSemesters && availableSemesters.length > 0 ? (
              availableSemesters.map((sem) => (
                <option key={sem} value={sem}>
                  {formatSemester(sem)}
                </option>
              ))
            ) : (
              <option value={selectedSemester}>
                {selectedSemester ? formatSemester(selectedSemester) : "—"}
              </option>
            )}
          </select>
          {onOpenPlanGenerator && (
            <Button
              size="sm"
              onClick={onOpenPlanGenerator}
              title="Gerar plano automático de semestres"
            >
              <CalendarCog className="w-4 h-4" />
              Gerar plano automático
            </Button>
          )}
          {onSyncCagr && (
            <Button
              size="sm"
              onClick={onSyncCagr}
              disabled={isSyncingCagr || isLoadingData}
              title="Buscar turmas atualizadas direto do CAGR oficial da UFSC"
            >
              <RefreshCw className={cn("w-4 h-4", isSyncingCagr && "animate-spin")} />
              {isSyncingCagr ? "Atualizando..." : "Atualizar CAGR"}
            </Button>
          )}
          {isLoadingData && <span className="text-sm text-muted-foreground">(Carregando...)</span>}
        </div>
      </div>
      <div className="flex items-center gap-3">
        <label htmlFor="phase-select" className="text-sm font-medium text-muted-foreground">
          Fase:
        </label>
        <select
          id="phase-select"
          value={selectedPhase}
          onChange={(e) => onPhaseChange(Number(e.target.value))}
          className="bg-background border border-border rounded px-3 py-1.5 text-sm text-foreground"
        >
          {availablePhases.map((phase) => (
            <option key={phase} value={phase}>
              {phase}
            </option>
          ))}
        </select>
        {onExportCalendar && (
          <Button
            size="sm"
            onClick={onExportCalendar}
            title="Exportar para Calendário (.ics)"
          >
            <CalendarDays className="w-4 h-4" />
            <span className="hidden sm:inline">Exportar</span>
          </Button>
        )}
      </div>
    </div>
  )
}
