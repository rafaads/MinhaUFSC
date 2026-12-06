"use client";

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import type { StudentInfo } from "@/types/student-plan";
import type { Curriculum } from "@/types/curriculum";
import type { ScheduleHookState } from "@/hooks/setup/UseSchedule";
import { Switch } from "@/components/ui/switch";
import { ChevronDown, Filter } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useStudentStore } from "@/lib/student-store";

import CurriculumVisualizer from "@/components/visualizers/curriculum-visualizer";
import GridVisualizer from "@/components/visualizers/grid-visualizer";
import ResizablePanel from "@/components/layout/ResizablePanel";
import { useAddCoursePrereq } from "@/components/course/use-add-course-prereq";
import type { DegreeProgram } from "@/types/degree-program";
import { ProgramLabel } from "@/components/selector/degree-selector";

export enum ViewMode {
  CURRICULUM = "curriculum",
  ELECTIVES = "electives",
}

interface VisualizationsProps {
  studentInfo: StudentInfo;
  curriculum: Curriculum | null;
  viewingDegreeId?: string | null;
  setViewingDegreeId?: (id: string) => void;
  degreePrograms?: DegreeProgram[];
  scheduleState?: ScheduleHookState;
  setScheduleState?: React.Dispatch<React.SetStateAction<ScheduleHookState>>;
}

export default function Visualizations({
  studentInfo,
  curriculum,
  viewingDegreeId,
  setViewingDegreeId,
  degreePrograms = [],
  scheduleState,
  setScheduleState,
}: VisualizationsProps) {
  const { handleAddWithCheck, handleMoveWithCheck, prereqToast } =
    useAddCoursePrereq();

  const handleDropReq = useCallback((e: any) => {
    if (e.detail.type === "add")
      handleAddWithCheck(e.detail.course, e.detail.phase);
    else handleMoveWithCheck(e.detail.studentCourse, e.detail.phase);
  }, [handleAddWithCheck, handleMoveWithCheck]);

  useEffect(() => {
    window.addEventListener("request-course-drop", handleDropReq);
    return () => window.removeEventListener("request-course-drop", handleDropReq);
  }, [handleDropReq]);

  const [viewMode, setViewMode] = useState<ViewMode>(ViewMode.CURRICULUM);
  const [filterOffered, setFilterOffered] = useState(false);
  const [filterInProgress, setFilterInProgress] = useState(false);

  const toggleView = () => {
    setViewMode(
      viewMode === ViewMode.CURRICULUM
        ? ViewMode.ELECTIVES
        : ViewMode.CURRICULUM,
    );
  };

  const getDegreeName = (id: string) =>
    degreePrograms.find((p) => p.id === id)?.name || id;

  const dropdownDegreeIds = useMemo(() => {
    const ids = [
      studentInfo.currentDegree,
      ...(studentInfo.interestedDegrees ?? []),
      viewingDegreeId,
    ].filter((id): id is string => !!id);
    return Array.from(new Set(ids));
  }, [studentInfo.currentDegree, studentInfo.interestedDegrees, viewingDegreeId]);

  const setHabilitacao = useStudentStore((s) => s.setHabilitacao);
  const habilitacaoDegreeId = viewingDegreeId || studentInfo.currentDegree;
  const habilitacoes =
    curriculum?.habilitacoes && curriculum.habilitacoes.length > 1
      ? curriculum.habilitacoes
      : null;

  const setEnfase = useStudentStore((s) => s.setEnfase);
  const enfases = useMemo(() => {
    const all = curriculum?.allCourses ?? curriculum?.courses ?? [];
    const track = curriculum?.habilitacao;
    const used = new Set(
      all
        .filter(
          (c) =>
            c.enfase &&
            (!c.tracks || track === undefined || c.tracks[track]?.type === "mandatory"),
        )
        .map((c) => c.enfase![0]),
    );
    return (curriculum?.enfases ?? [])
      .map((slot, i) => ({ slot, i }))
      .filter(({ i }) => used.has(i));
  }, [curriculum]);

  const [degreeDropdownOpen, setDegreeDropdownOpen] = useState(false);
  const degreeDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!degreeDropdownOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (!degreeDropdownRef.current?.contains(e.target as Node)) {
        setDegreeDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [degreeDropdownOpen]);

  return (
    <div className="flex-1 space-y-6">
      <div>
        <div className="flex flex-wrap justify-between items-center gap-2 mb-2">
          {viewMode === ViewMode.CURRICULUM ? (
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="section-heading">
                Meu Progresso:
              </h2>
              <Button
                size="sm"
                onClick={() => setFilterInProgress((v) => !v)}
                className={
                  filterInProgress
                    ? "bg-[#1E3A8A] text-white hover:bg-[#1E3A8A]/90 hover:text-white"
                    : ""
                }
                title="Mostrar apenas disciplinas com status Cursando"
              >
                <Filter className="h-3.5 w-3.5" />
                {filterInProgress ? "Mostrando Cursando" : "Filtrar Cursando"}
              </Button>

              <div className="relative" ref={degreeDropdownRef}>
                <Button variant="outline" size="sm"
                  type="button"
                  onClick={() => setDegreeDropdownOpen((o) => !o)}
                >

                  <span className="inline-grid">
                    {dropdownDegreeIds.map((id) => (
                      <span
                        key={id}
                        aria-hidden="true"
                        className="col-start-1 row-start-1 invisible whitespace-nowrap"
                      >
                        <ProgramLabel name={getDegreeName(id)} />
                      </span>
                    ))}

                    <span className="col-start-1 row-start-1 w-full">
                      <ProgramLabel
                        name={getDegreeName(
                          viewingDegreeId || studentInfo.currentDegree || "",
                        )}
                        spread
                      />
                    </span>
                  </span>
                  <ChevronDown className="h-4 w-4 opacity-50 shrink-0" />
                </Button>

                {degreeDropdownOpen && (
                  <div className="absolute top-[calc(100%+4px)] left-0 z-50 min-w-full bg-popover border border-border rounded-md shadow-md py-1 animate-in fade-in-0 zoom-in-95">
                    {studentInfo.currentDegree && (
                      <Button variant="ghost"
                        type="button"
                        className="w-full justify-start px-3 h-8 text-sm"
                        onClick={() => {
                          setViewingDegreeId?.(studentInfo.currentDegree!);
                          setDegreeDropdownOpen(false);
                        }}
                      >
                        <ProgramLabel
                          name={getDegreeName(studentInfo.currentDegree)}
                          spread
                        />
                      </Button>
                    )}

                    {studentInfo.interestedDegrees &&
                      studentInfo.interestedDegrees.length > 0 && (
                        <div className="my-1 mx-2 border-t border-border" />
                      )}

                    {studentInfo.interestedDegrees?.map((degreeId) => (
                      <Button variant="ghost"
                        key={degreeId}
                        type="button"
                        className="w-full justify-start px-3 h-8 text-sm"
                        onClick={() => {
                          setViewingDegreeId?.(degreeId);
                          setDegreeDropdownOpen(false);
                        }}
                      >
                        <ProgramLabel name={getDegreeName(degreeId)} spread />
                      </Button>
                    ))}

                    {viewingDegreeId &&
                      viewingDegreeId !== studentInfo.currentDegree &&
                      !studentInfo.interestedDegrees?.includes(
                        viewingDegreeId,
                      ) && (
                        <>
                          <div className="my-1 mx-2 border-t border-border" />
                          <Button variant="ghost"
                            type="button"
                            className="w-full justify-start px-3 h-8 text-sm"
                            onClick={() => setDegreeDropdownOpen(false)}
                          >
                            <ProgramLabel
                              name={getDegreeName(viewingDegreeId)}
                              spread
                            />
                          </Button>
                        </>
                      )}
                  </div>
                )}
              </div>
              {habilitacoes && (
                <ToggleGroup
                  type="single"
                  variant="outline"
                  size="sm"
                  aria-label="Habilitação"
                  value={String(curriculum?.habilitacao ?? 0)}
                  onValueChange={(value) => {

                    if (value !== "" && habilitacaoDegreeId) {
                      setHabilitacao(habilitacaoDegreeId, Number(value));
                    }
                  }}
                >
                  {habilitacoes.map((h, i) => (
                    <ToggleGroupItem
                      key={h.name}
                      value={String(i)}
                      title={h.name}
                      className="px-3 max-w-[14rem] truncate"
                    >
                      {h.label}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              )}
              {enfases.map(({ slot, i }) => (
                <Select
                  key={slot.label}
                  value={String(curriculum?.enfaseChoice?.[i] ?? i)}
                  onValueChange={(value) => {
                    if (habilitacaoDegreeId) {
                      setEnfase(habilitacaoDegreeId, i, Number(value));
                    }
                  }}
                >
                  <SelectTrigger
                    aria-label={slot.label}
                    className="h-9 w-auto max-w-[18rem] gap-2 text-sm"
                    title={
                      slot.options[curriculum?.enfaseChoice?.[i] ?? i]?.label ?? slot.label
                    }
                  >

                    <div className="flex min-w-0 items-center gap-1">
                      <span className="shrink-0 text-muted-foreground">
                        {slot.label}:
                      </span>
                      <span className="truncate">
                        <SelectValue />
                      </span>
                    </div>
                  </SelectTrigger>
                  <SelectContent>
                    {slot.options.map((option, j) => (
                      <SelectItem key={option.label} value={String(j)}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ))}
            </div>
          ) : (
            <h2 className="section-heading">
              Disciplinas Optativas
            </h2>
          )}
          <div className="flex items-center gap-4">
            {viewMode === ViewMode.ELECTIVES && scheduleState?.scheduleData && (
              <label className="flex items-center gap-2 cursor-pointer text-sm font-medium">
                <Switch
                  checked={filterOffered}
                  onCheckedChange={setFilterOffered}
                />
                Filtrar atualmente sendo ofertadas
              </label>
            )}
            <Button onClick={toggleView}>
              Mostrar{" "}
              {viewMode === ViewMode.CURRICULUM ? "Optativas" : "Obrigatórias"}
            </Button>
          </div>
        </div>

        <ResizablePanel storageKey="myufsc:panel-height:overview" defaultHeight={500}>
          {viewMode === ViewMode.CURRICULUM ? (
            curriculum ? (
              <CurriculumVisualizer
                curriculum={curriculum}
                studentPlan={studentInfo.plans[studentInfo.currentPlan]!}
                filterInProgress={filterInProgress}
              />
            ) : (
              <div className="flex items-center justify-center h-64 text-muted-foreground">
                Carregando dados do currículo...
              </div>
            )
          ) : (
            <GridVisualizer
              studentInfo={studentInfo}
              curriculum={curriculum}
              filterOffered={filterOffered}
              filterInProgress={filterInProgress}
              scheduleData={scheduleState?.scheduleData}
            />
          )}
        </ResizablePanel>
      </div>
      {prereqToast}
    </div>
  );
}
