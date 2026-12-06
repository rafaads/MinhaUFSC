import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { produce, current } from "immer";
import type {
  StudentInfo,
  StudentPlan,
  StudentCourse,
  StudentSemester,
  CustomScheduleEntry,
} from "@/types/student-plan";
import { CourseStatus } from "@/types/student-plan";
import type { Course, Curriculum } from "@/types/curriculum";
import {
  PASSING_GRADE,
  clearDerivedStatus,
  inferCurrentPhase,
} from "@/lib/semester-status";
import type { PlanScenario } from "@/lib/plan-generator/types";
import { applyHabilitacao, needsHabilitacao } from "@/lib/habilitacao";
import { PHASE_DIMENSIONS } from "@/styles/course-theme";

function newInstanceId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

function findCourseIndex(courses: StudentCourse[], needle: StudentCourse): number {

  if (needle.instanceId) {
    const idx = courses.findIndex((c) => c.instanceId === needle.instanceId);
    if (idx !== -1) return idx;
  }

  return courses.findIndex((c) => c.courseId === needle.courseId && !c.instanceId && !needle.instanceId);
}

const updateView = (semesters: StudentSemester[]) => {
  if (!semesters) return;

  while (semesters.length < PHASE_DIMENSIONS.TOTAL_SEMESTERS) {
    semesters.push({
      number: semesters.length + 1,
      courses: [],
      totalCredits: 0,
    });
  }

  const lastSemester = semesters[semesters.length - 1];
  if (lastSemester && lastSemester.courses.length > 0) {
    semesters.push({
      number: semesters.length + 1,
      courses: [],
      totalCredits: 0,
    });
  }

  while (semesters.length > PHASE_DIMENSIONS.TOTAL_SEMESTERS) {
    const last = semesters[semesters.length - 1];
    const secondToLast = semesters[semesters.length - 2];

    if (last.courses.length === 0 && secondToLast.courses.length === 0) {
      semesters.pop();
    } else {
      break;
    }
  }
};

export interface StudentStore {

  studentInfo: StudentInfo | null;
  selectedCourse: Course | null;
  selectedStudentCourse: StudentCourse | null;

  selectedSchedule: Course | null;
  selectedStudentSchedule: StudentCourse | null;

  selectSchedule: (
    studentCourse: StudentCourse | null,
    course: Course | null,
  ) => void;
  clearSchedule: () => void;

  setStudentInfo: (info: StudentInfo | null) => void;
  setStudentName: (name: string) => void;

  setCurrentPhase: (phase: number) => void;
  setCurrentDegree: (degreeId: string) => void;
  setInterestedDegrees: (degrees: string[]) => void;
  forceUpdate: () => void;
  reset: () => void;

  isAuthenticated: boolean;
  userId: string | null;
  authCheckCompleted: boolean;
  setAuthStatus: (isAuthenticated: boolean, userId: string | null) => void;
  setAuthCheckCompleted: (completed: boolean) => void;

  addCourseToSemester: (course: Course, targetSemester: number) => void;
  moveCourse: (course: StudentCourse, targetSemester: number) => void;
  removeCourse: (course: StudentCourse) => void;
  changeCourseStatus: (course: StudentCourse, status: CourseStatus) => void;
  setCourseGrade: (course: StudentCourse, grade: number) => void;
  setCourseClass: (course: StudentCourse, classId: string) => void;

  applyPlanScenario: (scenario: PlanScenario) => void;

  commitCourseStatus: (course: Course, studentCourse: StudentCourse, status: CourseStatus, grade?: number) => void;

  addCustomScheduleEntry: (entry: CustomScheduleEntry) => void;
  removeCustomScheduleEntry: (id: string) => void;
  updateCustomScheduleEntry: (entry: CustomScheduleEntry) => void;

  selectCourse: (
    studentCourse: StudentCourse | null,
    course: Course | null,
  ) => void;
  clearSelection: () => void;

  curriculumCache: Record<string, Curriculum>;
  cacheCurriculum: (degreeId: string, curriculum: Curriculum) => void;

  setHabilitacao: (degreeId: string, habilitacao: number) => void;

  setEnfase: (degreeId: string, slot: number, option: number) => void;
}

const CheckStudentInfo = (info: StudentInfo | null): StudentPlan | null => {
  if (!info) return null;
  if (info.currentPlan == null) return null;
  const plan = info.plans[info.currentPlan];
  if (!plan) return null;
  if (!plan.semesters) return null;
  return plan;
};

export const useStudentStore = create<StudentStore>()(
  persist(
    (set) => ({
      studentInfo: null,

      selectedCourse: null,
      selectedStudentCourse: null,

      selectedSchedule: null,
      selectedStudentSchedule: null,

      isAuthenticated: false,
      userId: null,
      authCheckCompleted: false,

      setAuthStatus: (isAuthenticated: boolean, userId: string | null) =>
        set({ isAuthenticated, userId }),

      setAuthCheckCompleted: (completed: boolean) =>
        set({ authCheckCompleted: completed }),

      curriculumCache: {},
      cacheCurriculum: (degreeId: string, curriculum: Curriculum) =>
        set(
          produce((state: StudentStore) => {

            state.curriculumCache[degreeId] = applyHabilitacao(
              curriculum,
              state.studentInfo?.habilitacoes?.[degreeId],
              state.studentInfo?.enfases?.[degreeId],
            );

            if (state.studentInfo) {
              const active = new Set([
                state.studentInfo.currentDegree,
                ...(state.studentInfo.interestedDegrees ?? []),
              ]);
              for (const key of Object.keys(state.curriculumCache)) {
                if (!active.has(key)) delete state.curriculumCache[key];
              }
            }
          }),
        ),

      setHabilitacao: (degreeId: string, habilitacao: number) =>
        set(
          produce((state: StudentStore) => {
            if (!state.studentInfo) return;
            state.studentInfo.habilitacoes = {
              ...state.studentInfo.habilitacoes,
              [degreeId]: habilitacao,
            };
            const cached = state.curriculumCache[degreeId];
            const enfases = state.studentInfo.enfases?.[degreeId];
            if (cached && needsHabilitacao(cached, habilitacao, enfases)) {
              state.curriculumCache[degreeId] = applyHabilitacao(
                current(cached),
                habilitacao,
                enfases,
              );
            }
          }),
        ),

      setEnfase: (degreeId: string, slot: number, option: number) =>
        set(
          produce((state: StudentStore) => {
            if (!state.studentInfo) return;
            const cached = state.curriculumCache[degreeId];

            const enfases = [
              ...(cached?.enfaseChoice ?? state.studentInfo.enfases?.[degreeId] ?? []),
            ];
            while (enfases.length <= slot) enfases.push(enfases.length);
            enfases[slot] = option;
            state.studentInfo.enfases = {
              ...state.studentInfo.enfases,
              [degreeId]: enfases,
            };
            const habilitacao = state.studentInfo.habilitacoes?.[degreeId];
            if (cached && needsHabilitacao(cached, habilitacao, enfases)) {
              state.curriculumCache[degreeId] = applyHabilitacao(
                current(cached),
                habilitacao,
                enfases,
              );
            }
          }),
        ),

      forceUpdate: () =>
        set(
          produce((state: StudentStore) => {
            const plan = CheckStudentInfo(state.studentInfo);
            if (plan?.semesters) {
              updateView(plan.semesters);
            }
          }),
        ),

      setStudentInfo: (info: StudentInfo | null) => {
        set(
          produce((state: StudentStore) => {
            if (!info) {
              state.studentInfo = null;
              return;
            }

            state.studentInfo = JSON.parse(JSON.stringify(info));

            if (typeof state.studentInfo!.currentPhase !== "number") {
              state.studentInfo!.currentPhase = inferCurrentPhase(
                state.studentInfo!.plans?.[state.studentInfo!.currentPlan]
                  ?.semesters ?? [],
              );
            }

            state.studentInfo!.plans?.forEach((plan: any) => {
              plan.semesters?.forEach((semester: any) => {
                semester.courses = (semester.courses || []).map((sc: any) => {
                  if (sc.course && !sc.courseId) {
                    return clearDerivedStatus({ courseId: sc.course.id || sc.id || "", credits: sc.course.credits || 0, status: sc.status, grade: sc.grade, class: sc.class, phase: sc.phase });
                  }
                  if (!sc.courseId && sc.id) {
                    return clearDerivedStatus({ courseId: sc.id, credits: sc.credits || 0, status: sc.status, grade: sc.grade, class: sc.class, phase: sc.phase });
                  }
                  return clearDerivedStatus(sc);
                });
              });
            });

            for (const [degreeId, cached] of Object.entries(state.curriculumCache)) {
              const chosen = state.studentInfo!.habilitacoes?.[degreeId];
              const enfases = state.studentInfo!.enfases?.[degreeId];
              if (needsHabilitacao(cached, chosen, enfases)) {
                state.curriculumCache[degreeId] = applyHabilitacao(
                  current(cached),
                  chosen,
                  enfases,
                );
              }
            }

            if (
              info.currentPlan == null ||
              !info.plans ||
              info.currentPlan >= info.plans.length
            ) {
              return;
            }

            const currentPlanObject = info.plans[info.currentPlan];

            if (!currentPlanObject || !currentPlanObject.semesters) {
              return;
            }

            const currentPlanInState =
              state.studentInfo!.plans[state.studentInfo!.currentPlan];
            if (!currentPlanInState) {
              return;
            }

            const existingSemesters = currentPlanInState.semesters || [];
            const allSemesters: StudentSemester[] = [];

            for (let i = 1; i <= PHASE_DIMENSIONS.TOTAL_SEMESTERS; i++) {
              const existingSemester = existingSemesters.find(
                (s) => s.number === i,
              );
              if (existingSemester) {
                let totalCredits = 0;
                existingSemester.courses.forEach((course) => {
                  totalCredits += course.credits || 0;
                });
                allSemesters.push({ ...existingSemester, totalCredits });
              } else {
                allSemesters.push({ number: i, courses: [], totalCredits: 0 });
              }
            }

            updateView(allSemesters);
            currentPlanInState.semesters = allSemesters;

            if (
              !state.studentInfo!.plans ||
              state.studentInfo!.plans.length === 0
            ) {
              state.studentInfo!.plans = [
                {
                  id: "default_plan_id",
                  name: "Default Plan",
                  semesters: [...allSemesters],
                },
              ];
              if (
                state.studentInfo!.currentPlan >=
                state.studentInfo!.plans.length
              ) {
                state.studentInfo!.currentPlan = 0;
              }
            }
          }),
        );
      },

      setStudentName: (name: string) =>
        set(
          produce((state: StudentStore) => {
            if (state.studentInfo) {
              state.studentInfo.name = name;
            }
          }),
        ),

      setCurrentPhase: (phase: number) =>
        set(
          produce((state: StudentStore) => {
            if (!state.studentInfo) return;
            if (!Number.isFinite(phase)) return;
            state.studentInfo.currentPhase = Math.max(1, Math.floor(phase));
          }),
        ),

      setCurrentDegree: (degreeId: string) =>
        set(
          produce((state: StudentStore) => {
            if (state.studentInfo) {
              state.studentInfo.currentDegree = degreeId;
            }
          }),
        ),

      reset: () =>
        set({
          studentInfo: null,
          selectedCourse: null,
          selectedStudentCourse: null,
          selectedSchedule: null,
          selectedStudentSchedule: null,
          curriculumCache: {},
          isAuthenticated: false,
          userId: null,
          authCheckCompleted: false,
        }),

      setInterestedDegrees: (degrees: string[]) =>
        set(
          produce((state: StudentStore) => {
            if (state.studentInfo) {
              state.studentInfo.interestedDegrees = degrees;
            }
          }),
        ),

      addCourseToSemester: (course: Course, semesterNumber: number) =>
        set(
          produce((state: StudentStore) => {
            let plan = CheckStudentInfo(state.studentInfo);
            if (!plan) return;

            const targetSemester = plan.semesters.find(
              (s) => s.number === semesterNumber,
            );
            if (!targetSemester) {
              return;
            }

            const newStudentCourse: StudentCourse = {
              courseId: course.id,
              instanceId: newInstanceId(),
              credits: course.credits || 0,

              status: CourseStatus.PENDING,
              phase: semesterNumber,
            };

            targetSemester.courses.push(newStudentCourse);
            targetSemester.totalCredits =
              (targetSemester.totalCredits || 0) + (course.credits || 0);
            updateView(plan.semesters);
          }),
        ),

      moveCourse: (
        studentCourse: StudentCourse,
        targetSemesterNumber: number,
      ) =>
        set(
          produce((state: StudentStore) => {
            let plan = CheckStudentInfo(state.studentInfo);
            if (!plan) return;

            let sourceSemester = null;
            let courseIndex = -1;

            for (const s of plan.semesters) {
              courseIndex = findCourseIndex(s.courses, studentCourse);
              if (courseIndex !== -1) {
                sourceSemester = s;
                break;
              }
            }

            if (sourceSemester && courseIndex !== -1) {
              const [movedCourse] = sourceSemester.courses.splice(
                courseIndex,
                1,
              );
              sourceSemester.totalCredits =
                (sourceSemester.totalCredits || 0) - (movedCourse.credits || 0);

              const targetSemester = plan.semesters.find(
                (s) => s.number === targetSemesterNumber,
              );
              if (targetSemester) {
                movedCourse.phase = targetSemesterNumber;

                movedCourse.status = CourseStatus.PENDING;
                targetSemester.courses.push(movedCourse);
                targetSemester.totalCredits =
                  (targetSemester.totalCredits || 0) +
                  (movedCourse.credits || 0);
                updateView(plan.semesters);
              } else {
                sourceSemester.courses.splice(courseIndex, 0, movedCourse);
                sourceSemester.totalCredits =
                  (sourceSemester.totalCredits || 0) +
                  (movedCourse.credits || 0);
              }
            }
          }),
        ),

      removeCourse: (studentCourse: StudentCourse) =>
        set(
          produce((state: StudentStore) => {
            let plan = CheckStudentInfo(state.studentInfo);
            if (!plan) return;

            let sourceSemester = null;
            let courseIndex = -1;

            for (const s of plan.semesters) {
              courseIndex = findCourseIndex(s.courses, studentCourse);
              if (courseIndex !== -1) {
                sourceSemester = s;
                break;
              }
            }

            if (sourceSemester && courseIndex !== -1) {
              const removedCourse = sourceSemester.courses.splice(
                courseIndex,
                1,
              )[0];
              sourceSemester.totalCredits =
                (sourceSemester.totalCredits || 0) -
                (removedCourse.credits || 0);
              updateView(plan.semesters);
            }
          }),
        ),

      changeCourseStatus: (
        studentCourse: StudentCourse,
        status: CourseStatus,
      ) =>
        set(
          produce((state: StudentStore) => {
            const plan = CheckStudentInfo(state.studentInfo);
            if (!plan) return;
            let semester = null;
            let courseInStore: StudentCourse | null = null;

            for (const s of plan.semesters) {
              const idx = findCourseIndex(s.courses, studentCourse);
              if (idx !== -1) {
                courseInStore = s.courses[idx];
                semester = s;
                break;
              }
            }

            if (semester && courseInStore) {
              courseInStore.status = status;

              if (
                state.selectedStudentCourse &&
                (state.selectedStudentCourse.instanceId
                  ? state.selectedStudentCourse.instanceId === studentCourse.instanceId
                  : state.selectedStudentCourse.courseId === studentCourse.courseId)
              ) {
                state.selectedStudentCourse = courseInStore;
              }
            }
          }),
        ),

      setCourseGrade: (studentCourse: StudentCourse, grade: number) =>
        set(
          produce((state: StudentStore) => {
            const plan = CheckStudentInfo(state.studentInfo);
            if (!plan) return;

            const roundedGrade = Math.round(grade * 2) / 2;

            let courseInStore: StudentCourse | undefined;

            for (const semester of plan.semesters) {
              const idx = findCourseIndex(semester.courses, studentCourse);
              if (idx !== -1) {
                courseInStore = semester.courses[idx];
                break;
              }
            }

            if (courseInStore) {
              courseInStore.grade = roundedGrade;

              courseInStore.status =
                roundedGrade >= PASSING_GRADE
                  ? CourseStatus.COMPLETED
                  : CourseStatus.FAILED;

              if (
                state.selectedStudentCourse &&
                (state.selectedStudentCourse.instanceId
                  ? state.selectedStudentCourse.instanceId === studentCourse.instanceId
                  : state.selectedStudentCourse.courseId === studentCourse.courseId)
              ) {
                state.selectedStudentCourse = courseInStore;
              }
            }
          }),
        ),

      setCourseClass: (studentCourse: StudentCourse, classId: string) =>
        set(
          produce((state: StudentStore) => {
            const plan = CheckStudentInfo(state.studentInfo);
            if (!plan) return;

            for (const semester of plan.semesters) {
              const idx = findCourseIndex(semester.courses, studentCourse);
              if (idx !== -1) {
                semester.courses[idx].class = classId;
                return;
              }
            }
          }),
        ),

      applyPlanScenario: (scenario: PlanScenario) =>
        set(
          produce((state: StudentStore) => {
            const plan = CheckStudentInfo(state.studentInfo);
            if (!plan) return;

            const newSemesters: StudentSemester[] = scenario.plan.semesters.map(
              (semester) => {
                const courses = semester.courses.map((c) => ({
                  ...clearDerivedStatus(c),

                  instanceId: newInstanceId(),
                }));
                return {
                  number: semester.number,
                  courses,

                  totalCredits: courses.reduce(
                    (sum, c) => sum + (c.credits || 0),
                    0,
                  ),
                };
              },
            );

            plan.semesters = newSemesters;

            updateView(plan.semesters);
          }),
        ),

      commitCourseStatus: (
        course: Course,
        studentCourse: StudentCourse,
        status: CourseStatus,
        grade?: number,
      ) =>
        set(
          produce((state: StudentStore) => {
            const plan = CheckStudentInfo(state.studentInfo);
            if (!plan) return;

            let courseInStore: StudentCourse | null = null;
            for (const s of plan.semesters) {
              const idx = findCourseIndex(s.courses, studentCourse);
              if (idx !== -1) {
                courseInStore = s.courses[idx];
                break;
              }
            }

            if (!courseInStore) {

              const targetSemesterNumber = Math.max(1, course.phase ?? 1);
              let targetSemester = plan.semesters.find(
                (s) => s.number === targetSemesterNumber,
              );
              if (!targetSemester) {
                targetSemester = {
                  number: targetSemesterNumber,
                  courses: [],
                  totalCredits: 0,
                };
                plan.semesters.push(targetSemester);
                plan.semesters.sort((a, b) => a.number - b.number);
              }
              const newCourse: StudentCourse = {
                courseId: course.id,
                instanceId: newInstanceId(),
                credits: course.credits ?? 0,
                status,
                grade: grade !== undefined ? Math.round(grade * 2) / 2 : undefined,
                phase: targetSemesterNumber,
              };
              targetSemester.courses.push(newCourse);
              targetSemester.totalCredits =
                (targetSemester.totalCredits ?? 0) + (course.credits ?? 0);
              updateView(plan.semesters);
              state.selectedStudentCourse = newCourse;
              return;
            }

            courseInStore.status = status;
            if (grade !== undefined) {
              const rounded = Math.round(grade * 2) / 2;
              courseInStore.grade = rounded;
              courseInStore.status =
                rounded >= PASSING_GRADE
                  ? CourseStatus.COMPLETED
                  : CourseStatus.FAILED;
            }

            if (
              state.selectedStudentCourse &&
              (state.selectedStudentCourse.instanceId
                ? state.selectedStudentCourse.instanceId === courseInStore.instanceId
                : state.selectedStudentCourse.courseId === courseInStore.courseId)
            ) {
              state.selectedStudentCourse = courseInStore;
            }
          }),
        ),

      selectCourse: (
        studentCourse: StudentCourse | null,
        course: Course | null,
      ) =>
        set(
          produce((state: StudentStore) => {
            state.selectedCourse = course;
            state.selectedStudentCourse = studentCourse;
          }),
        ),

      clearSelection: () =>
        set(
          produce((state: StudentStore) => {
            state.selectedCourse = null;
            state.selectedStudentCourse = null;
          }),
        ),

      selectSchedule: (
        studentCourse: StudentCourse | null,
        course: Course | null,
      ) =>
        set(
          produce((state: StudentStore) => {
            state.selectedSchedule = course;
            state.selectedStudentSchedule = studentCourse;
          }),
        ),

      clearSchedule: () =>
        set(
          produce((state: StudentStore) => {
            state.selectedSchedule = null;
            state.selectedStudentSchedule = null;
          }),
        ),

      addCustomScheduleEntry: (entry: CustomScheduleEntry) =>
        set(
          produce((state: StudentStore) => {
            if (!state.studentInfo) return;
            if (!state.studentInfo.customScheduleEntries) {
              state.studentInfo.customScheduleEntries = [];
            }
            state.studentInfo.customScheduleEntries.push(entry);
          }),
        ),

      removeCustomScheduleEntry: (id: string) =>
        set(
          produce((state: StudentStore) => {
            if (!state.studentInfo?.customScheduleEntries) return;
            state.studentInfo.customScheduleEntries =
              state.studentInfo.customScheduleEntries.filter(
                (e) => e.id !== id,
              );
          }),
        ),

      updateCustomScheduleEntry: (entry: CustomScheduleEntry) =>
        set(
          produce((state: StudentStore) => {
            if (!state.studentInfo?.customScheduleEntries) return;
            const idx = state.studentInfo.customScheduleEntries.findIndex(
              (e) => e.id === entry.id,
            );
            if (idx !== -1)
              state.studentInfo.customScheduleEntries[idx] = entry;
          }),
        ),
    }),
    {
      name: "student-storage",
      storage: createJSONStorage(() => {
        if (typeof window === "undefined") {
          return {
            getItem: () => null,
            setItem: () => {},
            removeItem: () => {},
          };
        }

        let lastWritten: string | null = null;
        return {
          getItem: (name) => window.localStorage.getItem(name),
          setItem: (name, value) => {
            if (value === lastWritten) return;
            lastWritten = value;
            window.localStorage.setItem(name, value);
          },
          removeItem: (name) => {
            lastWritten = null;
            window.localStorage.removeItem(name);
          },
        };
      }),
      partialize: (state) => ({
        studentInfo: state.studentInfo,
      }),
      merge: (persistedState: any, currentState) => {

        const migrated = persistedState as any;
        if (migrated?.studentInfo?.plans) {
          migrated.studentInfo.plans.forEach((plan: any) => {
            plan.semesters?.forEach((semester: any) => {
              semester.courses = (semester.courses || []).map((sc: any) => {
                if (sc.course && !sc.courseId) {

                  return {
                    courseId: sc.course.id || sc.id || "",
                    credits: sc.course.credits || 0,
                    status: sc.status,
                    grade: sc.grade,
                    class: sc.class,
                    phase: sc.phase,
                  };
                }
                if (!sc.courseId && sc.id) {

                  return {
                    courseId: sc.id,
                    credits: sc.credits || 0,
                    status: sc.status,
                    grade: sc.grade,
                    class: sc.class,
                    phase: sc.phase,
                  };
                }
                return sc;
              });
            });
          });
        }

        if (Array.isArray(migrated?.studentInfo?.customScheduleEntries)) {
          migrated.studentInfo.customScheduleEntries.forEach((e: any) => {
            if (!Array.isArray(e.days)) {
              e.days = typeof e.day === "number" ? [e.day] : [];
            }
            delete e.day;
          });
        }

        const legacyInfo = migrated?.studentInfo;
        if (legacyInfo && typeof legacyInfo.currentPhase !== "number") {
          const plan = legacyInfo.plans?.[legacyInfo.currentPlan ?? 0];
          const semesters: StudentSemester[] = plan?.semesters ?? [];
          legacyInfo.currentPhase = inferCurrentPhase(semesters);
          for (const semester of semesters) {
            for (const sc of semester.courses ?? []) {
              if (
                sc.status === CourseStatus.PLANNED ||
                sc.status === CourseStatus.IN_PROGRESS
              ) {
                sc.status = CourseStatus.PENDING;
              }
            }
          }
        }
        delete legacyInfo?.currentSemester;
        return {
          ...currentState,
          ...(migrated as object),

          isAuthenticated: currentState.isAuthenticated,
          userId: currentState.userId,
          authCheckCompleted: currentState.authCheckCompleted,
          selectedCourse: null,
          selectedStudentCourse: null,
          selectedSchedule: null,
          selectedStudentSchedule: null,
          curriculumCache: {},
        };
      },
    },
  ),
);
