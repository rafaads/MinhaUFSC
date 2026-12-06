

export enum CourseStatus {

  PENDING = "pending",
  IN_PROGRESS = "inProgress",
  COMPLETED = "completed",
  FAILED = "failed",
  EXEMPTED = "exempted",
  PLANNED = "planned",
  DEFAULT = "default",
}

export interface StudentCourse {
  courseId: string;
  instanceId?: string;
  credits: number;
  status: CourseStatus;
  grade?: number;
  class?: string;
  phase?: number;
}

export interface StudentSemester {
  number: number;
  courses: StudentCourse[];
  totalCredits: number;
}

export interface StudentPlan {
  id?: string;
  name?: string;
  semesters: StudentSemester[];
}

export interface StudentInfo {
  currentDegree: string;
  interestedDegrees: string[];
  name: string;
  currentPlan: number;

  currentPhase: number;
  plans: StudentPlan[];
  customScheduleEntries?: CustomScheduleEntry[];

  habilitacoes?: Record<string, number>;

  enfases?: Record<string, number[]>;
}

export interface CustomScheduleEntry {
  id: string;
  title: string;
  subtitle?: string;
  days: number[];
  startTime: string;
  endTime: string;
  color: string;
  recurring: boolean;
  scopedToPhase?: number;
}
