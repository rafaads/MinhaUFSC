"use client";

import type React from "react";
import { useRef, useState, useEffect, useLayoutEffect, useMemo } from "react";

import type { Curriculum } from "@/types/curriculum";
import type { StudentPlan } from "@/types/student-plan";
import { CourseStatus } from "@/types/student-plan";
import type { ViewStudentCourse } from "@/types/visualization";

import Phase from "@/components/visualizers/phase";

import { PHASE, COURSE_BOX } from "@/styles/visualization";

import {
  generatePhases,
  generateEquivalenceMap,
} from "@/parsers/curriculum-parser";
import { checkPrerequisites, computeBlocksCounts } from "@/lib/prerequisites";
import { computeCurriculumStatusMap } from "@/lib/curriculum-status";
import { resolveSemesters } from "@/lib/semester-status";

import { useStudentStore } from "@/lib/student-store";

interface CurriculumVisualizerProps {
  curriculum: Curriculum;
  studentPlan: StudentPlan;
  highlightAvailableForPhase?: number | null;
  filterInProgress?: boolean;
}

export default function CurriculumVisualizer({
  curriculum,
  studentPlan,
  highlightAvailableForPhase,
  filterInProgress = false,
}: CurriculumVisualizerProps) {
  const studentInfo = useStudentStore((s) => s.studentInfo);
  const currentPhase = studentInfo?.currentPhase ?? 0;
  const containerRef = useRef<HTMLDivElement>(null);
  const [phaseWidth, setPhaseWidth] = useState<number>(PHASE.MIN_WIDTH);
  const [containerHeight, setContainerHeight] = useState<number | null>(null);

  const phases = useMemo(() => generatePhases(curriculum), [curriculum]);

  const equivalenceMap = useMemo(
    () => generateEquivalenceMap(curriculum.courses),
    [curriculum],
  );

  const resolvedSemesters = useMemo(
    () => resolveSemesters(studentPlan.semesters, currentPhase),
    [studentPlan.semesters, currentPhase],
  );

  const mappedCurriculumCourses = useMemo(
    () =>
      computeCurriculumStatusMap(
        curriculum.courses,
        resolvedSemesters,
        equivalenceMap,
      ),
    [curriculum.courses, resolvedSemesters, equivalenceMap],
  );

  const phaseCount = curriculum.totalPhases || phases.length || 1;

  useEffect(() => {
    const updateSize = () => {
      if (containerRef.current) {
        const containerWidth = containerRef.current.clientWidth;
        const calculatedWidth = Math.max(
          PHASE.MIN_WIDTH,
          containerWidth / phaseCount,
        );
        setPhaseWidth(calculatedWidth);
        setContainerHeight(containerRef.current.clientHeight);
      }
    };

    updateSize();

    const resizeObserver = new ResizeObserver(updateSize);
    if (containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }

    return () => {
      resizeObserver.disconnect();
    };
  }, [phaseCount]);

  const totalWidth = phaseCount * phaseWidth;

  useLayoutEffect(() => {
    if (containerRef.current) {
      setContainerHeight(containerRef.current.clientHeight);
    }
  }, [totalWidth]);

  const globalTotalSlots = useMemo(() => {
    const countPerPhase = new Map<number, number>();
    for (const c of curriculum.courses) {
      if (c.phase)
        countPerPhase.set(c.phase, (countPerPhase.get(c.phase) ?? 0) + 1);
    }
    const maxCourses = Math.max(0, ...countPerPhase.values());
    return Math.max(PHASE.BOXES_PER_COLUMN || 6, maxCourses);
  }, [curriculum]);

  const blocksCounts = useMemo(
    () => computeBlocksCounts(curriculum.courses.filter(c => c.type === "mandatory")),
    [curriculum.courses],
  );

  const phaseStudentCourses = useMemo(() => {
    const result = new Map<number, ViewStudentCourse[]>();
    for (const semester of phases) {
      const courses = curriculum.courses
        .filter((c) => c.phase === semester.number)
        .map((course): ViewStudentCourse => {
          const mappedInfo = mappedCurriculumCourses.get(course.id);
          const isAlreadyDoneOrPlanned =
            mappedInfo?.status && mappedInfo.status !== CourseStatus.DEFAULT;

          let isHighlighted = false;
          let isDimmed = false;

          if (highlightAvailableForPhase != null) {
            if (isAlreadyDoneOrPlanned) {
              isDimmed = true;
            } else {
              const { satisfied } = checkPrerequisites(
                course,
                highlightAvailableForPhase,
                studentInfo,
                equivalenceMap,
              );
              isHighlighted = satisfied;
              isDimmed = !satisfied;
            }
          }

          const actualStudentCourse = mappedInfo?.studentCourse;
          return {
            courseId: actualStudentCourse?.courseId ?? course.id,
            instanceId: actualStudentCourse?.instanceId,
            credits: actualStudentCourse?.credits ?? course.credits ?? 0,
            course,
            status: mappedInfo?.status || CourseStatus.DEFAULT,
            grade: actualStudentCourse?.grade ?? mappedInfo?.grade,
            phase: semester.number,
            isHighlighted,
            isDimmed,
            blocksCount: isHighlighted ? (blocksCounts.get(course.id) ?? 0) : undefined,
          };
        })
        .filter((vc) =>
          filterInProgress ? vc.status === CourseStatus.IN_PROGRESS : true,
        );
      result.set(semester.number, courses);
    }
    return result;
  }, [phases, curriculum.courses, mappedCurriculumCourses, highlightAvailableForPhase, studentInfo, equivalenceMap, blocksCounts, filterInProgress]);

  if (!curriculum) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-muted-foreground">Loading curriculum data...</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col w-full h-full">
      <div
        className="relative flex-1 overflow-auto bg-background"
        ref={containerRef}
      >
        <div
          className="relative dashboard-content"
          style={{ width: totalWidth }}
        >

          {highlightAvailableForPhase !== undefined &&
            highlightAvailableForPhase !== null && (
              <div className="absolute inset-0 bg-background/80 z-[5] transition-opacity duration-300 pointer-events-none backdrop-blur-[1px]" />
            )}

          <div
            className="flex border-t border-b border-l border-border"
            style={{ minHeight: containerHeight ?? undefined }}
          >
            {phases.map((semester) => (
              <Phase
                key={`phase-${semester.number}`}
                semesterNumber={semester.number}
                studentCourses={phaseStudentCourses.get(semester.number)!}
                width={phaseWidth}
                isFromCurriculum={true}
                totalSlots={globalTotalSlots}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
