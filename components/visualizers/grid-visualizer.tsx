"use client";

import { useRef, useState, useEffect, useMemo } from "react";

import type { Course, Curriculum } from "@/types/curriculum";
import type { CoursePosition, ViewStudentCourse } from "@/types/visualization";
import type { StudentCourse, StudentInfo } from "@/types/student-plan";
import { CourseStatus } from "@/types/student-plan";

import CourseBox from "@/components/visualizers/course-box";

import { useStudentStore } from "@/lib/student-store";
import { checkPrerequisites } from "@/lib/prerequisites";
import { generateEquivalenceMap } from "@/parsers/curriculum-parser";
import { parsescheduleData } from "@/parsers/class-parser";
import { resolveSemesters } from "@/lib/semester-status";

import { COURSE_BOX, GRID } from "@/styles/visualization";

interface GridVisualizerProps {
  studentInfo: StudentInfo;
  curriculum: Curriculum | null;
  highlightAvailableForPhase?: number | null;
  filterOffered?: boolean;
  filterInProgress?: boolean;
  scheduleData?: any;
}

export default function GridVisualizer({
  studentInfo,
  curriculum,
  highlightAvailableForPhase,
  filterOffered,
  filterInProgress = false,
  scheduleData,
}: GridVisualizerProps) {
  const studentStore = useStudentStore();
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(800);

  const parsedSchedule = useMemo(() => {
    if (scheduleData) {
      return parsescheduleData(scheduleData);
    }
    return null;
  }, [scheduleData]);

  const { curriculumElectiveCourses, studentPlanCourseMap } = useMemo(() => {
    const electiveCourses: Course[] = [];
    const map = new Map<string, StudentCourse>();

    if (studentInfo && studentInfo.currentPlan != null && studentInfo.plans) {
      const currentPlan = studentInfo.plans[studentInfo.currentPlan];

      if (currentPlan && currentPlan.semesters) {

        resolveSemesters(currentPlan.semesters, studentInfo.currentPhase ?? 0)
          .flatMap((semester) => semester.courses)
          .forEach((sc) => {
            map.set(sc.courseId, sc);
          });
      }
    }

    if (curriculum && curriculum.courses) {
      curriculum.courses.forEach((course) => {

        const isPlaceholder =
          /^OPT\d{4}$/.test(course.id) || /^[-.]+$/.test(course.id);

        let isOffered = true;
        if (filterOffered && parsedSchedule) {
          if (!parsedSchedule.professors[course.id]) {
            isOffered = false;
          }
        }

        if (course.type === "optional" && !isPlaceholder && isOffered) {
          if (filterInProgress) {
            const sc = map.get(course.id);
            if (sc?.status !== CourseStatus.IN_PROGRESS) return;
          }
          electiveCourses.push(course);
        }
      });
    }

    return {
      curriculumElectiveCourses: electiveCourses,
      studentPlanCourseMap: map,
    };
  }, [curriculum, studentInfo, filterOffered, filterInProgress, parsedSchedule]);

  useEffect(() => {
    const updateContainerWidth = () => {
      if (containerRef.current) {
        setContainerWidth(containerRef.current.clientWidth);
      }
    };
    updateContainerWidth();
    const resizeObserver = new ResizeObserver(updateContainerWidth);
    if (containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }
    return () => {
      resizeObserver.disconnect();
    };
  }, []);

  const { boxWidth, columns } = useMemo(() => {
    const maxPossibleColumns = Math.floor(
      (containerWidth - GRID.PADDING * 2) /
        (COURSE_BOX.MIN_WIDTH + COURSE_BOX.MARGIN),
    );
    const optimalColumns = Math.max(
      GRID.MIN_COLUMNS,
      Math.min(maxPossibleColumns, GRID.MAX_COLUMNS),
    );
    const availableWidth = containerWidth - GRID.PADDING;
    const optimalBoxWidth = Math.floor(
      availableWidth / optimalColumns - COURSE_BOX.MARGIN,
    );
    return {
      boxWidth: Math.max(COURSE_BOX.MIN_WIDTH, optimalBoxWidth),
      columns: optimalColumns,
    };
  }, [containerWidth]);

  const positions = useMemo(() => {
    const result: CoursePosition[] = [];
    curriculumElectiveCourses.forEach((course, index) => {
      const row = Math.floor(index / columns);
      const col = index % columns;
      const x = GRID.PADDING + col * (boxWidth + COURSE_BOX.MARGIN);
      const y = GRID.PADDING + row * (COURSE_BOX.HEIGHT + COURSE_BOX.MARGIN);
      result.push({
        courseId: course.id,
        x,
        y,
        width: boxWidth,
        height: COURSE_BOX.HEIGHT,
      });
    });
    return result;
  }, [curriculumElectiveCourses, columns, boxWidth]);

  const totalRows =
    columns > 0 ? Math.ceil(curriculumElectiveCourses.length / columns) : 0;

  const calculatedGridHeight = useMemo(() => {
    if (totalRows === 0) {
      return GRID.PADDING * 2;
    }

    const heightOfBoxes = totalRows * COURSE_BOX.HEIGHT;
    const heightOfMargins = (totalRows - 1) * COURSE_BOX.MARGIN;
    return GRID.PADDING * 2 + heightOfBoxes + heightOfMargins;
  }, [totalRows]);

  return (
    <div className="flex flex-col w-full h-full">
      <div
        className="relative flex-1 overflow-auto bg-background"
        ref={containerRef}
      >
        <div
          className="relative dashboard-content"
          style={{
            height: `${calculatedGridHeight}px`,
          }}
        >

          {highlightAvailableForPhase !== undefined &&
            highlightAvailableForPhase !== null && (
              <div className="absolute inset-0 bg-background/80 z-[5] transition-opacity duration-300 pointer-events-none backdrop-blur-[1px]" />
            )}

          {positions.map((position) => {
            // Find the original curriculum course for this position
            const electiveCourse = curriculumElectiveCourses.find(
              (c) => c.id === position.courseId,
            );
            if (!electiveCourse) return null;

            // Check if this elective is in the student's plan to get its status
            const studentCourseFromPlan = studentPlanCourseMap.get(
              electiveCourse.id,
            );

            let isHighlighted = false;
            let isDimmed = false;

            if (highlightAvailableForPhase != null) {
              const isAlreadyDoneOrPlanned =
                studentCourseFromPlan &&
                studentCourseFromPlan.status !== CourseStatus.DEFAULT;
              if (isAlreadyDoneOrPlanned) {
                isDimmed = true;
              } else {
                const equivalenceMap = generateEquivalenceMap(
                  curriculum?.courses || [],
                );
                const { satisfied } = checkPrerequisites(
                  electiveCourse,
                  highlightAvailableForPhase,
                  studentStore.studentInfo,
                  equivalenceMap,
                );
                isHighlighted = satisfied;
                isDimmed = !satisfied;
              }
            }

            const viewCourse: ViewStudentCourse = studentCourseFromPlan
              ? { ...studentCourseFromPlan, course: electiveCourse, isHighlighted, isDimmed }
              : { courseId: electiveCourse.id, credits: electiveCourse.credits || 0, course: electiveCourse, status: CourseStatus.DEFAULT, isHighlighted, isDimmed };

            return (
              <CourseBox
                key={`${electiveCourse.id}-${position.x}-${position.y}`}
                position={position}
                isFromCurriculum={true}
                studentCourse={viewCourse}
                isEmpty={false}
                isDraggable={true}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
