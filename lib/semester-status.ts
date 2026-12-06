

import type { StudentCourse, StudentPlan, StudentSemester } from "@/types/student-plan";
import { CourseStatus } from "@/types/student-plan";

const OUTCOME_STATUSES: ReadonlySet<CourseStatus> = new Set([
  CourseStatus.COMPLETED,
  CourseStatus.FAILED,
  CourseStatus.EXEMPTED,
  CourseStatus.PLANNED,
]);

export function isExplicitStatus(status: CourseStatus | undefined): boolean {
  return !!status && OUTCOME_STATUSES.has(status);
}

export function clearDerivedStatus<T extends { status: CourseStatus }>(
  course: T,
): T {
  return isExplicitStatus(course.status)
    ? course
    : { ...course, status: CourseStatus.PENDING };
}

export const PASSING_GRADE = 6.0;

export function resolveCourseStatus(
  stored: CourseStatus | undefined,
  semesterNumber: number,
  currentPhase: number,
  grade?: number,
): CourseStatus {
  if (isExplicitStatus(stored)) return stored!;
  if (!Number.isFinite(currentPhase) || currentPhase < 1) {
    return stored ?? CourseStatus.PENDING;
  }
  if (semesterNumber < currentPhase) {
    return typeof grade === "number" && grade < PASSING_GRADE
      ? CourseStatus.FAILED
      : CourseStatus.COMPLETED;
  }
  if (semesterNumber === currentPhase) return CourseStatus.IN_PROGRESS;
  return CourseStatus.PLANNED;
}

export function resolveStudentCourse(
  course: StudentCourse,
  semesterNumber: number,
  currentPhase: number,
): StudentCourse {
  const status = resolveCourseStatus(
    course.status,
    semesterNumber,
    currentPhase,
    course.grade,
  );
  return status === course.status ? course : { ...course, status };
}

export function resolveSemesters(
  semesters: StudentSemester[],
  currentPhase: number,
): StudentSemester[] {
  let changed = false;
  const next = semesters.map((semester) => {
    let semesterChanged = false;
    const courses = semester.courses.map((course) => {
      const resolved = resolveStudentCourse(course, semester.number, currentPhase);
      if (resolved !== course) semesterChanged = true;
      return resolved;
    });
    if (!semesterChanged) return semester;
    changed = true;
    return { ...semester, courses };
  });
  return changed ? next : semesters;
}

export function resolvePlan(plan: StudentPlan, currentPhase: number): StudentPlan {
  const semesters = resolveSemesters(plan.semesters, currentPhase);
  return semesters === plan.semesters ? plan : { ...plan, semesters };
}

export function inferCurrentPhase(semesters: StudentSemester[]): number {
  let highestInProgress = 0;
  let highestFinished = 0;

  for (const semester of semesters) {
    for (const course of semester.courses) {
      if (course.status === CourseStatus.IN_PROGRESS) {
        highestInProgress = Math.max(highestInProgress, semester.number);
      } else if (
        course.status === CourseStatus.COMPLETED ||
        course.status === CourseStatus.FAILED ||
        course.status === CourseStatus.EXEMPTED
      ) {
        highestFinished = Math.max(highestFinished, semester.number);
      }
    }
  }

  if (highestInProgress > 0) return highestInProgress;
  if (highestFinished > 0) return highestFinished + 1;
  return 1;
}
