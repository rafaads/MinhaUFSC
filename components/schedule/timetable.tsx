"use client";

import { useMemo, useState, useEffect, useCallback } from "react";
import { cn } from "@/components/ui/utils";
import CourseStats from "./course-stats";
import type { Course } from "@/types/curriculum";
import type { StudentInfo, StudentCourse, CustomScheduleEntry } from "@/types/student-plan";
import type { ViewStudentCourse } from "@/types/visualization";
import type { ScheduleHookState } from "@/hooks/setup/UseSchedule";
import { CourseStatus } from "@/types/student-plan";
import { TIMETABLE } from "@/styles/visualization";
import {
  CSS_CLASSES,
  TIMETABLE_COLOR_CLASSES,
  STATUS_CLASSES,
} from "@/styles/course-theme";
import { parsescheduleData } from "@/parsers/class-parser";
import type { ClassSchedule } from "@/parsers/class-parser";
import { expandToCells } from "@/lib/schedule-conflict";
import { coveredSlotIndexes, toMinutes } from "@/lib/timetable-time";
import { useStudentStore } from "@/lib/student-store";
import { useCourseMap } from "@/hooks/useCourseMap";
import { useStableValue } from "@/hooks/useStableValue";

import TimetableHeader from "./timetable-header";
import TimetableGrid from "./timetable-grid";
import CustomEventModal from "./custom-event-modal";
import PlanGeneratorModal from "./plan-generator-modal";
import {
  ProfessorDetailsDialog,
  type ProfessorPlanAction,
} from "@/components/professors/professor-details-dialog";
import type { ProfessorClickContext } from "./professor-selector";
import { fetchProfessorAggregates } from "@/lib/professors-client";
import { normalizeProfessorId } from "@/lib/professors";
import { CalendarPlus2 } from "lucide-react";

const TIMETABLE_COLORS = TIMETABLE_COLOR_CLASSES;

const emptyScheduleData = {
  professors: {},
};

interface TimetableProps {
  studentInfo: StudentInfo;
  scheduleState: ScheduleHookState;
  setScheduleState: React.Dispatch<React.SetStateAction<ScheduleHookState>>;
}

type ScheduleEntry = {
  day: number;
  startTime: string;
  endTime?: string;
  location?: string;
};

type ProfessorOverride = {
  courseId: string;
  professorId: string;
  schedule: ScheduleEntry[];
  slots: ClassSchedule[];
  classNumber: string;
  location: string;
};

interface Professor {
  professorId: string;
  name: string;
  classNumber: string;
  schedule: string;
  slots: ClassSchedule[];
  enrolledStudents: number;
  maxStudents: number;
}

interface ScheduleData {
  [courseId: string]: ScheduleEntry[] | { [key: string]: Professor[] };
  professors: {
    [courseId: string]: Professor[];
  };
}

type ConflictKey = `${string}-${number}-${string}`;
type ConflictMap = Map<ConflictKey, Set<string>>;

// ─── Modal state ─────────────────────────────────────────────────────────────

interface ModalState {
  open: boolean;
  prefill: Partial<CustomScheduleEntry>;
  editing: boolean;
}

const closedModal: ModalState = { open: false, prefill: {}, editing: false };

// ─────────────────────────────────────────────────────────────────────────────

export default function Timetable({
  studentInfo,
  scheduleState,
  setScheduleState,
}: TimetableProps) {
  // This used to be an early `return` sitting in the middle of the function
  // (after ~10 hook calls) — meaning a component with an incomplete
  // studentInfo would call a *different number* of hooks than a fully
  // loaded one, a Rules-of-Hooks violation. Every hook below must run
  // unconditionally every render, so this is now just a flag; the actual
  // conditional JSX return happens at the very end, after all hooks.
  const plan = studentInfo?.plans?.[studentInfo.currentPlan];
  const isDataReady = !!studentInfo && !!plan && !!plan.semesters;

  const courseMap = useCourseMap();
  const addCustomScheduleEntry = useStudentStore((s) => s.addCustomScheduleEntry);
  const removeCustomScheduleEntry = useStudentStore((s) => s.removeCustomScheduleEntry);
  const updateCustomScheduleEntry = useStudentStore((s) => s.updateCustomScheduleEntry);
  const addCourseToSemester = useStudentStore((s) => s.addCourseToSemester);
  const setCourseClass = useStudentStore((s) => s.setCourseClass);
  const clearSchedule = useStudentStore((s) => s.clearSchedule);
  const currentCurriculum = useStudentStore((s) =>
    studentInfo?.currentDegree ? s.curriculumCache[studentInfo.currentDegree] : undefined,
  );

  const customScheduleEntries = useMemo(
    () => studentInfo?.customScheduleEntries || [],
    [studentInfo?.customScheduleEntries],
  );

  const {
    scheduleData,
    selectedCampus,
    selectedSemester,
    availableSemesters,
    isLoading: isLoadingscheduleData,
  } = scheduleState;

  const onCampusChange = (campus: string) =>
    setScheduleState((prev) => ({ ...prev, selectedCampus: campus }));

  // Switching the MatrUFSC semester swaps the whole professor/class data
  // source out from under the panel, so any course/professor currently being
  // viewed no longer refers to something meaningful — clear it (the existing
  // fade-out animation on ProfessorSelector's unmount handles the "vanish").
  const onSemesterChange = (semester: string) => {
    clearSchedule();
    setScheduleState((prev) => ({
      ...prev,
      selectedSemester: semester,
    }));
  };

  // Open on the semester the student is actually enrolled in, not a hardcoded
  // Fase 1. Lazy initializer, so later phase changes stay user-driven — this
  // only picks the landing phase. Falls back to 1 for a profile with no phase.
  const [selectedPhase, setSelectedPhase] = useState<number>(
    () => studentInfo?.currentPhase ?? 1,
  );

  // Same reasoning as onSemesterChange: a course selected in one phase isn't
  // meaningful once you've switched to viewing a different phase's courses.
  const handlePhaseChange = (phase: number) => {
    clearSchedule();
    setSelectedPhase(phase);
  };
  const [courseColors] = useState(() => new Map<string, string>());

  const [professorAggregates, setProfessorAggregates] = useState<
    Record<string, any>
  >({});
  const [detailsProfessorId, setDetailsProfessorId] = useState<string | null>(
    null,
  );
  const [detailsProfessorContext, setDetailsProfessorContext] =
    useState<ProfessorClickContext | null>(null);
  const [searchRefreshTrigger, setSearchRefreshTrigger] = useState(0);
  const [planGenOpen, setPlanGenOpen] = useState(false);
  const [isSyncingCagr, setIsSyncingCagr] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  // ─── Modal state ───────────────────────────────────────────────────────────
  const [modalState, setModalState] = useState<ModalState>(closedModal);
  const [lastEntry, setLastEntry] =
    useState<Partial<CustomScheduleEntry> | null>(null);

  // Stable references (useCallback) so TimetableGrid's React.memo can
  // actually bail out on unrelated re-renders instead of always seeing "new"
  // handler props.
  const openNewEntry = useCallback((day: number, slotId: string) => {
    setModalState({
      open: true,
      editing: false,
      prefill: { days: [day], startTime: slotId },
    });
  }, []);

  const openEditEntry = useCallback((entry: CustomScheduleEntry) => {
    setModalState({ open: true, editing: true, prefill: entry });
  }, []);

  const handleSave = (entry: CustomScheduleEntry) => {
    if (modalState.editing) {
      updateCustomScheduleEntry(entry);
    } else {
      addCustomScheduleEntry(entry);
    }
    setLastEntry(entry);
  };

  // ─── Derive visible custom entries for the current phase ──────────────────
  const visibleCustomEntries = useMemo(
    () =>
      customScheduleEntries.filter(
        (e) => e.recurring || e.scopedToPhase === selectedPhase,
      ),
    [customScheduleEntries, selectedPhase],
  );

  const timetableData = useMemo(() => {
    if (scheduleData) {
      return parsescheduleData(scheduleData);
    }
    return emptyScheduleData as ScheduleData;
  }, [scheduleData]);

  // `studentInfo` gets a new top-level reference on every store mutation,
  // even ones affecting a completely different phase — so without
  // `useStableValue`, this array's identity (and everything keyed off it
  // below: professorOverrides, courseSchedule, the O(n) conflict marking)
  // would be rebuilt from scratch on every unrelated change anywhere in the
  // app, not just changes to the phase actually being viewed.
  const selectedPhaseCoursesRaw = useMemo(() => {
    const activePlan = studentInfo?.plans[studentInfo.currentPlan];
    if (!activePlan) return [];
    const semester = activePlan.semesters.find(
      (s) => s.number === selectedPhase,
    );
    const phaseCourses: StudentCourse[] = semester ? [...semester.courses] : [];
    const seenIds = new Set(phaseCourses.map((c) => c.courseId));

    // Also include curriculum courses belonging to `selectedPhase` that aren't in
    // the student's plan yet (uncompleted/red courses) so both completed (green)
    // and uncompleted (red) courses of this phase appear in the schedule list.
    if (currentCurriculum?.courses) {
      for (const curCourse of currentCurriculum.courses) {
        if (curCourse.phase !== selectedPhase) continue;
        if (/^OPT\d{4}$/i.test(curCourse.id) || /optativa/i.test(curCourse.name ?? "")) {
          continue;
        }
        if (seenIds.has(curCourse.id)) continue;

        // If the student already has this course in another semester (e.g. completed earlier),
        // reflect that status; otherwise mark as DEFAULT (not yet taken / red).
        let existing: StudentCourse | undefined;
        for (const s of activePlan.semesters) {
          const found = s.courses.find((c) => c.courseId === curCourse.id);
          if (found) {
            existing = found;
            break;
          }
        }

        seenIds.add(curCourse.id);
        phaseCourses.push(
          existing ?? {
            courseId: curCourse.id,
            credits: curCourse.credits ?? 0,
            status: CourseStatus.DEFAULT,
            phase: selectedPhase,
          },
        );
      }
    }

    return phaseCourses;
  }, [studentInfo, selectedPhase, currentCurriculum]);
  const selectedPhaseCourses = useStableValue(selectedPhaseCoursesRaw);

  const allAssignedCoursesRaw = useMemo(() => {
    const activePlan = studentInfo?.plans[studentInfo.currentPlan];
    if (!activePlan) return [];
    const result: StudentCourse[] = [];
    const seen = new Set<string>();
    for (const s of activePlan.semesters) {
      for (const c of s.courses) {
        if (c.class && !seen.has(c.courseId)) {
          seen.add(c.courseId);
          result.push(c);
        }
      }
    }
    return result;
  }, [studentInfo]);
  const allAssignedCourses = useStableValue(allAssignedCoursesRaw);

  const handleProfessorClick = (
    professorName: string,
    context?: ProfessorClickContext,
  ) => {
    setDetailsProfessorId(professorName);
    setDetailsProfessorContext(context ?? null);
  };

  const knownTaughtCourses = useMemo(() => {
    if (!detailsProfessorId || !timetableData?.professors) return [];
    const targetNorm = normalizeProfessorId(detailsProfessorId);
    const courses = [];
    for (const [courseId, profs] of Object.entries(timetableData.professors)) {
      if (
        Array.isArray(profs) &&
        profs.some((p: any) => {
          // p.name may be "Prof A, Prof B" for multi-teacher classes
          const names = p.name.split(",").map((n: string) => n.trim());
          return names.some(
            (n: string) =>
              n === detailsProfessorId ||
              normalizeProfessorId(n) === targetNorm,
          );
        })
      ) {
        courses.push(courseId);
      }
    }
    return courses;
  }, [detailsProfessorId, timetableData]);

  // Build the override straight from the section's structured `slots`
  // (parsers/class-parser.ts) instead of regex-reparsing the human-readable
  // `professor.schedule` string. `ClassSchedule` and `ScheduleEntry` share a
  // shape, so this is a direct map — and it keeps a single source of truth for
  // per-section times (also feeding lib/schedule-conflict.ts).
  const parseScheduleForProfessor = (
    professorData: Professor,
    course: StudentCourse,
  ): ProfessorOverride | null => {
    const slots = professorData.slots ?? [];
    const scheduleEntries: ScheduleEntry[] = slots.map((slot) => ({
      day: slot.day,
      startTime: slot.startTime,
      endTime: slot.endTime,
      location: slot.location ?? "",
    }));

    return {
      courseId: course.courseId,
      professorId: professorData.professorId,
      schedule: scheduleEntries,
      slots,
      classNumber: professorData.classNumber,
      location: scheduleEntries[scheduleEntries.length - 1]?.location || "",
    };
  };

  // This was a `useEffect` + `setState` pair, but the computation is a pure,
  // synchronous derivation of `selectedPhaseCourses`/`timetableData` — no
  // async work at all. Doing it as an effect meant every course/professor
  // pick cost *two* full render passes: one immediately (with the schedule
  // still reflecting the old override, since effects run after commit) and
  // a second once the effect finally ran and called setState — each one
  // re-rendering the whole grid. A plain `useMemo` computes this in the same
  // pass as everything else, so the grid updates once, correctly, per click.
  const professorOverrides = useMemo(() => {
    if (!timetableData || !allAssignedCourses) return [];
    const newOverrides: ProfessorOverride[] = [];

    allAssignedCourses.forEach((studentCourse) => {
      const classId = (studentCourse as any).class;
      const courseId = studentCourse.courseId;
      if (!classId) return;
      const profs = timetableData.professors[courseId];
      if (!profs || profs.length === 0) return;

      const prof = profs.find((p: Professor) => p.classNumber === classId);
      if (prof) {
        const override = parseScheduleForProfessor(prof, studentCourse);
        if (override) newOverrides.push(override);
      }
    });

    return newOverrides;
  }, [allAssignedCourses, timetableData]);

  const [aggregatesRefreshKey, setAggregatesRefreshKey] = useState(0);

  // Fetch ratings for every course in the *currently viewed phase*, not just
  // ones that already have a class picked. The old scope meant a course's
  // aggregates were only ever fetched *after* you'd already chosen a
  // professor for it — exactly backwards, since ratings are supposed to help
  // you choose in the first place. It also meant that clicking through
  // professors to compare options paid a fresh network round-trip on each
  // first pick, right in the middle of the interaction. Fetching for the
  // whole phase up front means ratings are already warm (or cached — see
  // lib/professors-client.ts's LRU) by the time you start clicking.
  const selectedPhaseCourseIdsKey = selectedPhaseCourses
    .map((c) => c.courseId)
    .sort()
    .join(",");
  useEffect(() => {
    const courseIds = selectedPhaseCourseIdsKey
      ? selectedPhaseCourseIdsKey.split(",")
      : [];
    if (courseIds.length > 0) {
      fetchProfessorAggregates(courseIds)
        .then((data) => setProfessorAggregates(data))
        .catch(console.error);
    }
  }, [selectedPhaseCourseIdsKey, aggregatesRefreshKey]);

  const handleProfessorSelect = (
    course: StudentCourse,
    professorId: string,
  ) => {
    const courseId = course.courseId;
    const professorsForCourse = timetableData.professors[courseId];
    const professorData = professorsForCourse?.find(
      (p) => p.professorId === professorId,
    );
    if (professorData) {
      const activePlan = studentInfo?.plans[studentInfo.currentPlan];
      const alreadyInPlan = activePlan?.semesters.some((s) =>
        s.courses.some((c) => c.courseId === courseId),
      );
      if (!alreadyInPlan) {
        const resolved = courseMap.get(courseId) ?? {
          id: courseId,
          name: courseId,
          credits: course.credits || 0,
          phase: selectedPhase,
        };
        addCourseToSemester(resolved, selectedPhase);
      }
      setCourseClass(
        { ...course, instanceId: undefined },
        professorData.classNumber,
      );
    }
  };

  // ─── Build course schedule grid (courses + custom events, per cell) ────────
  const courseSchedule = useMemo(() => {
    const schedule: Record<
      string,
      Record<
        string,
        {
          courses: {
            course: ViewStudentCourse;
            isConflicting: boolean;
            location?: string;
          }[];
          customEntries: { entry: CustomScheduleEntry }[];
        }
      >
    > = {};

    TIMETABLE.TIME_SLOTS.forEach((slot) => {
      schedule[slot.id] = {};
      TIMETABLE.DAYS.forEach((_, dayIndex) => {
        schedule[slot.id][dayIndex] = { courses: [], customEntries: [] };
      });
    });

    // Place course overrides. Cell expansion (which grid cells a section spans)
    // is delegated to lib/schedule-conflict.ts so the timetable and the plan
    // generator share one boundary rule. We expand per slot to keep each cell's
    // location metadata for rendering.
    professorOverrides.forEach((override) => {
      const course = allAssignedCourses.find(
        (c) => c.courseId === override.courseId,
      );
      if (!course) return;

      const resolvedCourse = courseMap.get(course.courseId);
      if (!resolvedCourse) return;
      const viewCourse: ViewStudentCourse = { ...course, course: resolvedCourse };

      override.slots.forEach((slot) => {
        expandToCells([slot]).forEach((cell) => {
          const [dayStr, slotIndexStr] = cell.split(":");
          const day = parseInt(dayStr, 10);
          const slotId = TIMETABLE.TIME_SLOTS[parseInt(slotIndexStr, 10)].id;
          schedule[slotId][day].courses.push({
            course: viewCourse,
            isConflicting: false,
            location: slot.location,
          });
        });
      });
    });

    // Mark conflicting courses
    TIMETABLE.TIME_SLOTS.forEach((slot) => {
      TIMETABLE.DAYS.forEach((_, dayIndex) => {
        const cellCourses = schedule[slot.id][dayIndex].courses;
        if (cellCourses.length > 1) {
          cellCourses.forEach((cd) => (cd.isConflicting = true));
        }
      });
    });

    // Custom events occupy whole cells, exactly like class sections. The
    // previous free-positioned overlay drew each event as one continuous card
    // spanning start→end, which cannot be right on a grid with gaps: an event
    // running past 11:50 stretched across the unrepresented lunch break.
    // `coveredSlotIndexes` overlap-tests each row's real 50-minute period, so
    // the gap is skipped instead of papered over. The stored start/end times
    // are untouched — the .ics export still emits one continuous VEVENT.
    visibleCustomEntries.forEach((entry) => {
      const startMin = toMinutes(entry.startTime);
      const endMin = toMinutes(entry.endTime);
      const covered = coveredSlotIndexes(startMin, endMin);
      entry.days.forEach((day) => {
        if (day < 0 || day >= TIMETABLE.DAYS.length) return;
        covered.forEach((slotIndex) => {
          const slotId = TIMETABLE.TIME_SLOTS[slotIndex].id;
          schedule[slotId][day].customEntries.push({ entry });
        });
      });
    });

    return schedule;
  }, [
    allAssignedCourses,
    professorOverrides,
    courseMap,
    visibleCustomEntries,
  ]);

  const courseColorMap = useMemo(() => {
    allAssignedCourses.forEach((course) => {
      if (!courseColors.has(course.courseId)) {
        const colorIndex = courseColors.size % TIMETABLE_COLORS.length;
        courseColors.set(course.courseId, TIMETABLE_COLORS[colorIndex]);
      }
    });
    return courseColors;
  }, [allAssignedCourses, courseColors]);

  const plannedCourseIds = useMemo(() => {
    return new Set(
      allAssignedCourses
        .filter((c) => c.status === CourseStatus.PLANNED)
        .map((c) => c.courseId),
    );
  }, [allAssignedCourses]);

  const getCourseColor = useCallback(
    (courseId: string) => {
      if (plannedCourseIds.has(courseId)) return "timetable-yellow";
      return courseColors.get(courseId) || STATUS_CLASSES.DEFAULT;
    },
    [courseColors, plannedCourseIds],
  );

  const handleRemoveCourse = (courseId: string) => {
    const course =
      allAssignedCourses.find((c) => c.courseId === courseId) ??
      selectedPhaseCourses.find((c) => c.courseId === courseId);
    if (course) setCourseClass(course, "");
  };

  const handleSyncCagr = async () => {
    if (!studentInfo?.currentDegree || !selectedSemester) return;
    setIsSyncingCagr(true);
    setSyncMessage(null);
    try {
      const courseCodes = (currentCurriculum?.courses ?? [])
        .map((c) => c.id)
        .filter((id) => !/^OPT\d{4}$/i.test(id));
      const res = await fetch("/api/schedule/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          programId: studentInfo.currentDegree,
          semester: selectedSemester,
          campusCode: "1",
          courseCodes,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setSyncMessage(json?.error || "Não foi possível sincronizar com o CAGR.");
        return;
      }
      setScheduleState((prev) => ({
        ...prev,
        scheduleData: json.schedule,
      }));
      setSyncMessage(
        `CAGR atualizado: ${json.coursesUpdated} disciplinas sincronizadas para ${selectedSemester}.`,
      );
    } catch {
      setSyncMessage("Erro de rede ao conectar ao CAGR da UFSC.");
    } finally {
      setIsSyncingCagr(false);
    }
  };

  const availablePhases = useMemo(() => {
    if (!studentInfo?.plans[studentInfo.currentPlan]?.semesters) return [1];
    return studentInfo.plans[studentInfo.currentPlan].semesters.map(
      (s) => s.number,
    );
  }, [studentInfo]);

  const handleExportCalendar = async () => {
    let icsContent =
      "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//MinhaUFSC//Schedule//EN\r\nCALSCALE:GREGORIAN\r\n";

    const now = new Date();
    // In December, default to next year's academic calendar (1st semester)
    const defaultYear = now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear();

    // Infer target year/semester from selectedSemester (e.g. "20271") when available
    const selSem = scheduleState?.selectedSemester ?? "";
    const semMatch = selSem.match(/^(20\d{2})([12])$/);
    const requestedYear = semMatch ? Number(semMatch[1]) : defaultYear;
    const targetHalf: "1" | "2" = semMatch
      ? (semMatch[2] as "1" | "2")
      : now.getMonth() === 11 || now.getMonth() < 6
        ? "1"
        : "2";

    let semesterStart = new Date(requestedYear, targetHalf === "1" ? 2 : 7, 8, 0, 0, 0);
    let semesterEnd = new Date(
      requestedYear,
      targetHalf === "1" ? 6 : 11,
      targetHalf === "1" ? 18 : 20,
      23,
      59,
      59,
    );
    let holidays: string[] = [];

    try {
      const res = await fetch(`/api/academic-calendar?year=${requestedYear}`);
      if (res.ok) {
        const cal = await res.json();
        const bounds = cal?.semesters?.[targetHalf];
        if (bounds?.startDate && bounds?.endDate) {
          const [sy, sm, sd] = bounds.startDate.split("-").map(Number);
          const [ey, em, ed] = bounds.endDate.split("-").map(Number);
          semesterStart = new Date(sy, sm - 1, sd, 0, 0, 0);
          semesterEnd = new Date(ey, em - 1, ed, 23, 59, 59);
        }
        if (Array.isArray(cal?.holidays)) {
          holidays = cal.holidays;
        }
      }
    } catch (err) {
      console.warn("Usando datas padrão no .ics (calendário DAE indisponível):", err);
    }

    const untilStr =
      semesterEnd.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";

    const dayMap = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];
    const cryptoCounter = Math.floor(Math.random() * 1000000);
    let eventCounter = 0;

    // dayIdx: 0 = Monday .. 5 = Saturday (matches TIMETABLE.DAYS)
    const firstDateForWeekday = (dayIdx: number) => {
      const targetJsDay = (dayIdx + 1) % 7; // Mon=1 .. Sat=6, Sun=0
      const startJsDay = semesterStart.getDay();
      const offset = (targetJsDay - startJsDay + 7) % 7;
      const d = new Date(semesterStart);
      d.setDate(semesterStart.getDate() + offset);
      return d;
    };

    const addEvent = (
      title: string,
      desc: string,
      dayIdx: number,
      startTime: string,
      endTime: string,
      location: string,
    ) => {
      const eventDate = firstDateForWeekday(dayIdx);
      const [sh, sm] = startTime.split(":").map(Number);
      const [eh, em] = endTime.split(":").map(Number);

      const toUTCStr = (baseDate: Date, h: number, m: number) => {
        const d = new Date(baseDate);
        d.setHours(h, m, 0, 0);
        return d.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
      };

      const startStr = toUTCStr(eventDate, sh, sm);
      const endStr = toUTCStr(eventDate, eh, em);

      // Build EXDATE entries for academic holidays falling on this weekday within the semester
      const targetJsDay = (dayIdx + 1) % 7;
      const exdates: string[] = [];
      for (const hIso of holidays) {
        const [hy, hm, hd] = hIso.split("-").map(Number);
        const hDate = new Date(hy, hm - 1, hd, sh, sm, 0, 0);
        if (
          hDate >= semesterStart &&
          hDate <= semesterEnd &&
          hDate.getDay() === targetJsDay
        ) {
          exdates.push(toUTCStr(hDate, sh, sm));
        }
      }

      icsContent += "BEGIN:VEVENT\r\n";
      icsContent += `UID:event-${cryptoCounter}-${eventCounter++}@minhaufsc\r\n`;
      icsContent += `SUMMARY:${title}\r\n`;
      if (desc) icsContent += `DESCRIPTION:${desc.replace(/\n/g, "\\n")}\r\n`;
      if (location) icsContent += `LOCATION:${location}\r\n`;

      icsContent += `DTSTART:${startStr}\r\n`;
      icsContent += `DTEND:${endStr}\r\n`;
      icsContent += `RRULE:FREQ=WEEKLY;BYDAY=${dayMap[dayIdx]};UNTIL=${untilStr}\r\n`;
      if (exdates.length > 0) {
        icsContent += `EXDATE:${exdates.join(",")}\r\n`;
      }
      icsContent += "END:VEVENT\r\n";
    };

    professorOverrides.forEach((override) => {
      const course = allAssignedCourses.find(
        (c) => c.courseId === override.courseId,
      );
      if (!course) return;
      const title = courseMap.get(course.courseId)?.name ?? course.courseId;
      const desc = `Turma: ${override.classNumber}\\nProfessor: ${override.professorId}`;
      override.schedule.forEach((entry) => {
        if (!entry.endTime) return;
        addEvent(
          title,
          desc,
          entry.day,
          entry.startTime,
          entry.endTime,
          entry.location || "",
        );
      });
    });

    // Export custom entries — one VEVENT per weekday the event repeats on.
    visibleCustomEntries.forEach((entry) => {
      entry.days.forEach((day) => {
        addEvent(
          entry.title,
          entry.subtitle || "",
          day,
          entry.startTime,
          entry.endTime,
          "",
        );
      });
    });

    icsContent += "END:VCALENDAR\r\n";

    const blob = new Blob([icsContent], { type: "text/calendar" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `meu-cronograma-${requestedYear}-${targetHalf}-fase-${selectedPhase}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!isDataReady) {
    return (
      <div className="bg-card rounded-lg shadow-lg p-4 mb-6">
        <h2 className="text-xl font-semibold mb-4 text-foreground">
          Class Schedule
        </h2>
        <div className="flex items-center justify-center h-[200px]">
          <p className="text-muted-foreground">
            Loading class schedule data...
          </p>
        </div>
      </div>
    );
  }

  return (
    <>

      <div className="flex flex-col md:flex-row items-start gap-4">

        <div className="w-full md:w-2/3">
          <TimetableHeader
            selectedCampus={selectedCampus}
            selectedSemester={selectedSemester}
            availableSemesters={availableSemesters || []}
            selectedPhase={selectedPhase}
            isLoadingData={isLoadingscheduleData}
            onCampusChange={onCampusChange}
            onSemesterChange={onSemesterChange}
            onPhaseChange={handlePhaseChange}
            availablePhases={availablePhases}
            onExportCalendar={handleExportCalendar}
            onOpenPlanGenerator={() => setPlanGenOpen(true)}
            onSyncCagr={handleSyncCagr}
            isSyncingCagr={isSyncingCagr}
          />
          {syncMessage && (
            <div className="mb-3 rounded-md border border-[#1E3A8A]/25 bg-blue-50 px-3 py-2 text-xs text-[#1E3A8A] flex items-center justify-between gap-2">
              <span>{syncMessage}</span>
              <button
                type="button"
                onClick={() => setSyncMessage(null)}
                className="font-semibold hover:underline"
              >
                Fechar
              </button>
            </div>
          )}

          <div className="mb-1 flex items-start gap-1.5 text-xs text-muted-foreground px-1">
            <CalendarPlus2 className="h-3.5 w-3.5 mt-0.5 shrink-0 opacity-70" />
            <span>
              Clique em qualquer célula vazia para adicionar um evento pessoal.
              Eventos podem repetir em todas as fases ou ser exclusivos de uma
              fase específica.
            </span>
          </div>

          <TimetableGrid
            courseSchedule={courseSchedule}
            getCourseColor={getCourseColor}
            onEmptyCellClick={openNewEntry}
            onCustomEntryClick={openEditEntry}
          />
        </div>

        <div className="w-full md:w-1/3">
          <CourseStats
            courses={selectedPhaseCourses}
            timetableData={timetableData}
            selectedPhase={selectedPhase}
            onProfessorSelect={handleProfessorSelect}
            coursesInTimetable={professorOverrides.map((o) => o.courseId)}
            courseColors={courseColors}
            onRemoveCourse={handleRemoveCourse}
            professorAggregates={professorAggregates}
            onProfessorClick={handleProfessorClick}
            searchRefreshTrigger={searchRefreshTrigger}
          />
        </div>
      </div>

      <CustomEventModal
        open={modalState.open}
        onClose={() => setModalState(closedModal)}
        initialEntry={modalState.open ? modalState.prefill : undefined}
        lastEntry={lastEntry}
        currentPhase={selectedPhase}
        onSave={handleSave}
        onDelete={removeCustomScheduleEntry}
      />

      <PlanGeneratorModal
        open={planGenOpen}
        onClose={() => setPlanGenOpen(false)}
        scheduleData={scheduleState?.scheduleData}
        snapshotSemester={scheduleState?.selectedSemester}
      />

      <ProfessorDetailsDialog
        professorId={detailsProfessorId}
        taughtCourses={knownTaughtCourses}
        onClose={() => {
          setDetailsProfessorId(null);
          setDetailsProfessorContext(null);
        }}
        planAction={
          detailsProfessorContext
            ? ((): ProfessorPlanAction | null => {
                const targetCourse = selectedPhaseCourses.find(
                  (c) => c.courseId === detailsProfessorContext.courseId,
                );
                if (!targetCourse) return null;
                const isAdded =
                  targetCourse.class === detailsProfessorContext.classNumber;
                return {
                  courseId: detailsProfessorContext.courseId,
                  classNumber: detailsProfessorContext.classNumber,
                  isAdded,
                  onAdd: () =>
                    handleProfessorSelect(
                      targetCourse,
                      detailsProfessorContext.professorId,
                    ),
                  onRemove: () =>
                    handleRemoveCourse(detailsProfessorContext.courseId),
                };
              })()
            : null
        }
        onReviewChanged={() => {
          setAggregatesRefreshKey((k) => k + 1);
          setSearchRefreshTrigger((k) => k + 1);
        }}
      />
    </>
  );
}
