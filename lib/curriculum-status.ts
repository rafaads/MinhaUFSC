import type { Course } from "@/types/curriculum";
import type { StudentCourse, StudentSemester } from "@/types/student-plan";
import { CourseStatus } from "@/types/student-plan";

export interface CurriculumStatusEntry {
  status: CourseStatus;
  grade?: number;
  studentCourse?: StudentCourse;
}

export function isDefOptional(def: Course): boolean {
  return (
    def.type === "optional" ||
    (def as any).type === false ||
    String((def as any).type).toLowerCase() === "false"
  );
}

export function isGenericPlaceholder(def: Course): boolean {

  if (!isDefOptional(def)) return false;

  const hasOptInId = /OPT/i.test(def.id);
  const hasOptInName = /optativa/i.test(def.name || "");

  return hasOptInId || hasOptInName;
}

export function isRealElective(course: Course): boolean {
  return isDefOptional(course) && !isGenericPlaceholder(course);
}

export function computeCurriculumStatusMap(
  courses: Course[],
  semesters: StudentSemester[],
  equivalenceMap: Map<string, Set<string>>,
): Map<string, CurriculumStatusEntry> {
  const optionalPools = {
    [CourseStatus.COMPLETED]: 0,
    [CourseStatus.IN_PROGRESS]: 0,
    [CourseStatus.PLANNED]: 0,
  };

  const allStudentCourses = semesters.flatMap((s) => s.courses);

  allStudentCourses.forEach((sc) => {

    const curriculumDef = courses.find((c) => c.id === sc.courseId);

    if (curriculumDef && isRealElective(curriculumDef)) {

      const hours =
        curriculumDef.workload ||
        (curriculumDef.credits ? curriculumDef.credits * 18 : 0);

      if (
        sc.status === CourseStatus.COMPLETED ||
        sc.status === CourseStatus.EXEMPTED
      ) {
        optionalPools[CourseStatus.COMPLETED] += hours;
      } else if (sc.status === CourseStatus.IN_PROGRESS) {
        optionalPools[CourseStatus.IN_PROGRESS] += hours;
      } else if (sc.status === CourseStatus.PLANNED) {
        optionalPools[CourseStatus.PLANNED] += hours;
      }
    }
  });

  const statusMap = new Map<string, CurriculumStatusEntry>();
  const sortedCurriculumCourses = [...courses].sort(
    (a, b) => a.phase - b.phase,
  );

  sortedCurriculumCourses.forEach((course) => {
    let status = CourseStatus.DEFAULT;
    let grade: number | undefined = undefined;
    let matchedStudentCourse: StudentCourse | undefined = undefined;

    const equivalents = equivalenceMap.get(course.id);

    if (isGenericPlaceholder(course)) {

      const courseHours =
        course.workload || (course.credits ? course.credits * 18 : 72);

      if (optionalPools[CourseStatus.COMPLETED] >= courseHours) {
        optionalPools[CourseStatus.COMPLETED] -= courseHours;
        status = CourseStatus.COMPLETED;
      } else if (optionalPools[CourseStatus.IN_PROGRESS] >= courseHours) {
        optionalPools[CourseStatus.IN_PROGRESS] -= courseHours;
        status = CourseStatus.IN_PROGRESS;
      } else if (optionalPools[CourseStatus.PLANNED] >= courseHours) {
        optionalPools[CourseStatus.PLANNED] -= courseHours;
        status = CourseStatus.PLANNED;
      }
    } else {

      const matchingStudentCourse = allStudentCourses.find((sc) =>
        equivalents ? equivalents.has(sc.courseId) : sc.courseId === course.id,
      );

      if (matchingStudentCourse) {
        status = matchingStudentCourse.status;
        grade = matchingStudentCourse.grade;
        matchedStudentCourse = matchingStudentCourse;
      }
    }

    statusMap.set(course.id, {
      status,
      grade,
      studentCourse: matchedStudentCourse,
    });
  });

  return statusMap;
}
