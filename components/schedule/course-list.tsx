"use client";

import React, { useMemo, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/components/ui/utils";
import { CSS_CLASSES } from "@/styles/course-theme";
import { CourseStatus, type StudentCourse } from "@/types/student-plan";
import { useStudentStore } from "@/lib/student-store";
import { useCourseMap } from "@/hooks/useCourseMap";
import { resolveCourseStatus } from "@/lib/semester-status";

interface CourseListProps {
  courses: StudentCourse[];
  getCourseColor: (courseId: string) => string;
}

export default function CourseList({
  courses,
}: CourseListProps) {
  const [hideCompleted, setHideCompleted] = useState(false);
  const selectSchedule = useStudentStore((s) => s.selectSchedule);
  const selectedStudentSchedule = useStudentStore((s) => s.selectedStudentSchedule);
  const currentPhase = useStudentStore((s) => s.studentInfo?.currentPhase ?? 0);
  const courseMap = useCourseMap();

  const visibleCourses = useMemo(() => {
    if (!hideCompleted) return courses;
    return courses.filter((course) => {
      const resolvedStatus = resolveCourseStatus(
        course.status,
        course.phase ?? currentPhase,
        currentPhase,
        course.grade,
      );
      return (
        resolvedStatus !== CourseStatus.COMPLETED &&
        resolvedStatus !== CourseStatus.EXEMPTED
      );
    });
  }, [courses, hideCompleted, currentPhase]);

  return (
    <div className={CSS_CLASSES.STATS_SECTION}>
      <div className="flex items-center justify-between gap-2 mb-2">
        <h3 className="text-sm font-medium">Disciplinas Atuais</h3>
        <button
          type="button"
          onClick={() => setHideCompleted((v) => !v)}
          className="inline-flex items-center gap-1 rounded border border-[#1E3A8A]/40 bg-white px-2 py-0.5 text-[11px] font-medium text-[#1E3A8A] hover:bg-[#1E3A8A] hover:text-white transition-colors"
          title={
            hideCompleted
              ? "Mostrar disciplinas já cursadas"
              : "Ocultar disciplinas já cursadas"
          }
        >
          {hideCompleted ? (
            <>
              <Eye className="h-3 w-3" />
              Mostrar já cursadas
            </>
          ) : (
            <>
              <EyeOff className="h-3 w-3" />
              Ocultar já cursadas
            </>
          )}
        </button>
      </div>
      <div className={CSS_CLASSES.STATS_GRID}>
        {visibleCourses.map((course, idx) => {
          const resolved = courseMap.get(course.courseId);
          const isOptional = resolved?.type === "optional";
          const resolvedStatus = resolveCourseStatus(
            course.status,
            course.phase ?? currentPhase,
            currentPhase,
            course.grade,
          );
          const statusBgClass =
            resolvedStatus === CourseStatus.COMPLETED ||
            resolvedStatus === CourseStatus.EXEMPTED
              ? "bg-[#DCFCE7]"
              : resolvedStatus === CourseStatus.IN_PROGRESS
                ? "bg-[#DBEAFE]"
                : resolvedStatus === CourseStatus.PLANNED
                  ? "bg-[#FEF9C3]"
                  : "bg-[#FFEDD5]";
          const isSelected = selectedStudentSchedule
            ? course.instanceId
              ? course.instanceId === selectedStudentSchedule.instanceId
              : course.courseId === selectedStudentSchedule.courseId &&
                !selectedStudentSchedule.instanceId
            : false;
          return (
          <div
            key={`${course.courseId}-${idx}`}
            className={cn(
              CSS_CLASSES.STATS_COURSE_CARD,
              statusBgClass,
              "text-[#111827]",
              isOptional ? "border-black" : "border-[#1E3A8A]",
              isSelected && CSS_CLASSES.COURSE_SELECTED,
            )}
            onClick={(e) => {
              e.stopPropagation();
              selectSchedule(
                course,
                resolved ?? {
                  id: course.courseId,
                  name: course.courseId,
                  credits: course.credits,
                  phase: course.phase ?? 0,
                },
              );
            }}
          >
            <div className="flex items-center justify-center gap-1.5">
              <span className="font-bold text-xs">{course.courseId}</span>
              {course.class && (
                <span
                  className={cn(
                    "text-[9px] font-bold leading-none px-1 py-0.5 rounded whitespace-nowrap",
                    isOptional
                      ? "bg-black/10 text-black"
                      : "bg-[#1E3A8A]/10 text-[#1E3A8A]",
                  )}
                >
                  {course.class}
                </span>
              )}
            </div>
            <div className="text-xs truncate">
              {resolved?.name ?? course.courseId}
            </div>
            <div className="mt-1 text-center opacity-80">
              Créditos: {course.credits}
            </div>
          </div>
          );
        })}
      </div>
    </div>
  );
}
