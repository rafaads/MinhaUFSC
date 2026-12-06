

import type { Course } from "@/types/curriculum";
import type { StudentInfo, StudentPlan } from "@/types/student-plan";
import type { Professor, ClassSchedule } from "@/parsers/class-parser";
import type { TurnoFilter } from "@/lib/schedule-conflict";

export interface BottleneckCollision {

  a: string;
  b: string;

  sharedCells: string[];

  floorImpact: number;
}

export interface BottleneckClique {

  cell: string;

  courseIds: string[];
}

export interface GeneratorConfig {

  turno: TurnoFilter;

  creditCap: number;

  daytimeExceptionBudget?: number;

  fillElectives?: boolean;
}

export interface PromotedCourse {
  courseId: string;

  classNumber: string;

  slots: ClassSchedule[];
}

export interface GeneratorInput {

  studentInfo: StudentInfo;

  courses: Course[];

  sections: Record<string, Professor[]>;

  config: GeneratorConfig;

  scheduleSnapshotSemester?: string;
}

export interface GraduationReminder {
  optativasHours: number;
}

export type UnplacedReason = "prereq" | "no-section-in-turno" | "conflict";

export interface UnplacedCourse {
  courseId: string;
  reason: UnplacedReason;
}

export interface PlanScenario {
  id: string;

  label: string;

  plan: StudentPlan;

  totalFutureSemesters: number;

  perSemesterCredits: number[];

  placedWithoutSection: string[];

  unplaceable: UnplacedCourse[];

  usedPackingFallback: boolean;

  bottleneckCollisions: BottleneckCollision[];

  bottleneckClique: BottleneckClique | null;

  daytimeExceptionsUsed: number;

  promotedCourses: PromotedCourse[];

  minSemestersFloor: number;

  assumesReusedFutureSchedule: boolean;

  scheduleSnapshotSemester: string;

  graduationReminder: GraduationReminder;

  optativasPlacedHours: number;

  electiveOnlySemesters: number;

  isOptimal: boolean;

  strategyId: string;

  config: GeneratorConfig;
}

export interface GeneratorResult {
  scenarios: PlanScenario[];

  turnoIsUnrestricted: boolean;
}
