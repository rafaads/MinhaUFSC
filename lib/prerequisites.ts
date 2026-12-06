import { Course } from "@/types/curriculum";
import { StudentInfo } from "@/types/student-plan";

function buildRequiredBy(courses: Course[]): Map<string, Set<string>> {
  const requiredBy = new Map<string, Set<string>>();
  for (const course of courses) {
    if (!requiredBy.has(course.id)) requiredBy.set(course.id, new Set());
    for (const prereqId of (course.prerequisites ?? [])) {
      if (!requiredBy.has(prereqId)) requiredBy.set(prereqId, new Set());
      requiredBy.get(prereqId)!.add(course.id);
    }
  }
  return requiredBy;
}

export function computeBlocksCounts(courses: Course[]): Map<string, number> {
  const requiredBy = buildRequiredBy(courses);

  const result = new Map<string, number>();
  for (const course of courses) {
    const blocked = new Set<string>();
    const queue = [...(requiredBy.get(course.id) ?? [])];
    while (queue.length > 0) {
      const next = queue.shift()!;
      if (!blocked.has(next)) {
        blocked.add(next);
        for (const dep of (requiredBy.get(next) ?? [])) queue.push(dep);
      }
    }
    result.set(course.id, blocked.size);
  }
  return result;
}

export interface BottleneckWeight {

  depth: number;

  dependents: number;

  weight: number;
}

export function computeBottleneckWeights(
  courses: Course[],
): Map<string, BottleneckWeight> {
  const requiredBy = buildRequiredBy(courses);
  const dependentsCount = computeBlocksCounts(courses);

  const depthMemo = new Map<string, number>();
  const visiting = new Set<string>();
  const depthOf = (id: string): number => {
    const cached = depthMemo.get(id);
    if (cached !== undefined) return cached;
    if (visiting.has(id)) return 0;
    visiting.add(id);
    let best = 0;
    for (const dep of requiredBy.get(id) ?? []) {
      best = Math.max(best, 1 + depthOf(dep));
    }
    visiting.delete(id);
    depthMemo.set(id, best);
    return best;
  };

  const scale = courses.length;
  const result = new Map<string, BottleneckWeight>();
  for (const id of requiredBy.keys()) {
    const depth = depthOf(id);
    const dependents = dependentsCount.get(id) ?? 0;
    result.set(id, { depth, dependents, weight: depth * scale + dependents });
  }
  return result;
}

export function checkPrerequisites(
  course: Course,
  targetPhaseNumber: number,
  studentInfo: StudentInfo | null,
  equivalenceMap: Map<string, Set<string>>
): { satisfied: boolean; missing: string[] } {
  if (!studentInfo || studentInfo.currentPlan == null) {
    return { satisfied: true, missing: [] };
  }

  if (!course.prerequisites || course.prerequisites.length === 0) {
    return { satisfied: true, missing: [] };
  }

  const plan = studentInfo.plans[studentInfo.currentPlan];
  const missing: string[] = [];

  const priorCourses = new Set<string>();

  plan.semesters.forEach(semester => {
    if (semester.number < targetPhaseNumber) {
      semester.courses.forEach(studentCourse => {
        priorCourses.add(studentCourse.courseId);
      });
    }
  });

  for (const prereqId of course.prerequisites) {

    let met = priorCourses.has(prereqId);

    if (!met) {
      const equivalents = equivalenceMap.get(prereqId);
      if (equivalents) {
        for (const eqId of equivalents) {
          if (priorCourses.has(eqId)) {
            met = true;
            break;
          }
        }
      }
    }

    if (!met) {
      missing.push(prereqId);
    }
  }

  return {
    satisfied: missing.length === 0,
    missing
  };
}
