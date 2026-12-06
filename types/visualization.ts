import type { StudentCourse } from "./student-plan";
import type { Course } from "./curriculum";

export interface ViewStudentCourse extends StudentCourse {
  course: Course;
  isHighlighted?: boolean;
  isDimmed?: boolean;
  blocksCount?: number;
}

export interface CourseConnection {
  fromCourseId: string;
  toCourseId: string;
  type: "prerequisite" | "corequisite" | "recommended";
}

export interface CoursePosition {
  courseId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  isGhost?: boolean;
}
