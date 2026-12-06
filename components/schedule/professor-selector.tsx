"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/components/ui/utils";
import { CSS_CLASSES } from "@/styles/course-theme";
import { normalizeProfessorId } from "@/lib/professors";
import { CalendarPlus, Info, Star, Trash2 } from "lucide-react";

export interface ProfessorClickContext {
  courseId: string;
  professorId: string;
  classNumber: string;
}

type ProfessorData = {
  professorId: string;
  name: string;
  classNumber: string;
  schedule: string;
  enrolledStudents: number;
  maxStudents: number;
};

interface ProfessorSelectorProps {
  courseId: string;
  professors: ProfessorData[];
  selectedProfessor: string | null;
  onProfessorSelect: (professorId: string, event: React.MouseEvent) => void;
  onRemoveCourse?: (courseId: string) => void;
  isInTimetable: boolean;
  professorAggregates?: Record<string, any>;
  onProfessorClick?: (
    professorName: string,
    context?: ProfessorClickContext,
  ) => void;
}

function getRating(
  name: string,
  courseId: string,
  aggregates?: Record<string, any>,
): { overall: number; isCourseSpecific: boolean } | null {
  if (!aggregates) return null;
  const agg = aggregates[normalizeProfessorId(name)];
  if (!agg) return null;

  const courseAgg = agg.byCourse?.[courseId];
  if (courseAgg && courseAgg.overall !== null) {
    return { overall: courseAgg.overall, isCourseSpecific: true };
  }
  if (agg.overall !== null) {
    return { overall: agg.overall, isCourseSpecific: false };
  }
  return null;
}

export default function ProfessorSelector({
  courseId,
  professors,
  selectedProfessor,
  onProfessorSelect,
  onRemoveCourse,
  isInTimetable,
  professorAggregates,
  onProfessorClick,
}: ProfessorSelectorProps) {

  const ratingsByName = useMemo(() => {
    const map = new Map<string, ReturnType<typeof getRating>>();
    for (const professor of professors) {
      const names = professor.name.split(",").map((p) => p.trim()).filter(Boolean);
      for (const name of names) {
        if (!map.has(name)) {
          map.set(name, getRating(name, courseId, professorAggregates));
        }
      }
    }
    return map;
  }, [professors, courseId, professorAggregates]);

  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    professor: ProfessorData;
  } | null>(null);
  const contextMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    const onMouseDown = (e: MouseEvent) => {
      if (contextMenuRef.current?.contains(e.target as Node)) return;
      close();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", close, true);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", close, true);
    };
  }, [contextMenu]);

  const handleCardContextMenu = (
    e: React.MouseEvent,
    professor: ProfessorData,
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const menuWidth = 220;
    const menuHeight = 110;
    const x = Math.min(e.clientX, window.innerWidth - menuWidth - 8);
    const y = Math.min(e.clientY, window.innerHeight - menuHeight - 8);
    setContextMenu({
      x: Math.max(8, x),
      y: Math.max(8, y),
      professor,
    });
  };

  return (
    <div className={CSS_CLASSES.STATS_SECTION}>
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-sm font-medium">Professores de {courseId}</h3>
        {isInTimetable && onRemoveCourse && (
          <button
            onClick={() => onRemoveCourse(courseId)}
            className="text-sm text-destructive hover:text-destructive/90 font-medium"
          >
            Remover do cronograma
          </button>
        )}
      </div>

      {professors.length === 0 ? (
        <div className="text-sm text-muted-foreground p-4 text-center">
          Nenhuma turma encontrada.
        </div>
      ) : (
        <div className="max-h-[450px] overflow-y-auto pr-2">
          <div className={CSS_CLASSES.STATS_GRID}>
            {professors.map((professor) => {
              const individualNames = professor.name
                .split(",")
                .map((p) => p.trim())
                .filter(Boolean);

              const ctx: ProfessorClickContext = {
                courseId,
                professorId: professor.professorId,
                classNumber: professor.classNumber,
              };

              return (
                <div
                  key={professor.professorId}
                  className={cn(
                    CSS_CLASSES.STATS_PROFESSOR_CARD,
                    selectedProfessor === professor.professorId &&
                      CSS_CLASSES.STATS_PROFESSOR_ACTIVE,
                  )}
                  onClick={(e) => {
                    e.stopPropagation();
                    onProfessorClick?.(professor.name, ctx);
                  }}
                  onContextMenu={(e) => handleCardContextMenu(e, professor)}
                  title="Clique esquerdo para detalhes e adicionar ao plano • Botão direito para incluir direto no plano"
                >

                  <div className="flex flex-wrap items-center gap-1">
                    {individualNames.map((indivName, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onProfessorClick?.(indivName, ctx);
                        }}
                        className="text-left text-sm font-semibold px-2 py-0.5 rounded-md border border-border bg-card hover:bg-accent hover:text-accent-foreground transition-all shadow-sm"
                        title={`Ver avaliações de ${indivName}`}
                      >
                        {indivName}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                    <span className="text-sm font-medium text-foreground">
                      {professor.classNumber}
                    </span>
                    {individualNames.map((indivName, idx) => {
                      const rating = ratingsByName.get(indivName);
                      if (!rating) return null;
                      return (
                        <span
                          key={idx}
                          className="flex items-center gap-0.5 text-xs font-medium text-yellow-600"
                          title={
                            rating.isCourseSpecific
                              ? `Avaliação para ${courseId}`
                              : "Avaliação geral (sem avaliação para esta disciplina)"
                          }
                        >
                          <Star className="w-3 h-3 fill-current" />
                          {rating.overall.toFixed(1)}
                          {!rating.isCourseSpecific && (
                            <span className="text-muted-foreground/60 font-normal ml-0.5">
                              geral
                            </span>
                          )}
                        </span>
                      );
                    })}
                  </div>

                  <div className="mt-2">
                    <div className="text-xs text-muted-foreground flex justify-between mb-1">
                      <span>
                        Vagas: {professor.enrolledStudents}/
                        {professor.maxStudents}
                      </span>
                      <span>
                        {Math.round(
                          (professor.enrolledStudents / professor.maxStudents) *
                            100,
                        )}
                        %
                      </span>
                    </div>
                    <div className={CSS_CLASSES.STATS_ENROLLMENT_BAR}>
                      <div
                        className={CSS_CLASSES.STATS_ENROLLMENT_PROGRESS}
                        style={{
                          width: `${Math.min(100, (professor.enrolledStudents / professor.maxStudents) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {contextMenu &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={contextMenuRef}
            role="menu"
            style={{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }}
            className="fixed z-[1000] w-56 rounded-md border border-[#1E3A8A]/25 bg-white p-1.5 shadow-lg text-sm"
            onContextMenu={(e) => e.preventDefault()}
          >
            <div className="px-2 py-1 text-xs font-semibold text-[#1E3A8A] border-b border-border mb-1 truncate">
              {courseId} • Turma {contextMenu.professor.classNumber}
            </div>
            {selectedProfessor === contextMenu.professor.professorId &&
            onRemoveCourse ? (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onRemoveCourse(courseId);
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[#DC2626] hover:bg-[#DC2626] hover:text-white transition-colors"
              >
                <Trash2 className="h-4 w-4 shrink-0" />
                Remover do plano
              </button>
            ) : (
              <button
                type="button"
                role="menuitem"
                onClick={(e) => {
                  onProfessorSelect(contextMenu.professor.professorId, e);
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-foreground hover:bg-[#1E3A8A] hover:text-white transition-colors"
              >
                <CalendarPlus className="h-4 w-4 text-[#1E3A8A] shrink-0" />
                Incluir no plano
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onProfessorClick?.(contextMenu.professor.name, {
                  courseId,
                  professorId: contextMenu.professor.professorId,
                  classNumber: contextMenu.professor.classNumber,
                });
                setContextMenu(null);
              }}
              className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-foreground hover:bg-[#1E3A8A] hover:text-white transition-colors"
            >
              <Info className="h-4 w-4 shrink-0" />
              Ver detalhes
            </button>
          </div>,
          document.body,
        )}
    </div>
  );
}
