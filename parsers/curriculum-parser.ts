import type { Curriculum, Course, Phase } from "@/types/curriculum";
import type { CoursePosition } from "@/types/visualization";

import { COURSE_BOX, PHASE } from "@/styles/visualization";

export const courseMap = new Map<string, Course>();

export function getCourseInfo(courseCode: string): Course | undefined {
  return courseMap.get(courseCode) ?? undefined;
}

export function parseCourses(courses: any[]): Course[] {
  if (!courses || !Array.isArray(courses)) return [];

  return courses.map((courseData: any) => {
    if (Array.isArray(courseData)) {

      const courseType = courseData[7];
      const coursePhase = courseData[8];

      let normalizedType = "optional";
      if (courseType) {
        const typeStr = String(courseType).toLowerCase();

        if (typeStr === "mandatory" || typeStr === "obrigatoria" || typeStr === "obrigatória" || typeStr === "1" || typeStr === "true") {
          normalizedType = "mandatory";
        }
      }

      const course = {
        id: courseData[0] || "",
        name: courseData[1] || "",
        credits: courseData[2] || 0,
        workload: courseData[3] || 0,
        description: courseData[4] || "",
        prerequisites: Array.isArray(courseData[5]) ? courseData[5] : [],
        equivalents: Array.isArray(courseData[6]) ? courseData[6] : [],
        type: normalizedType as "mandatory" | "optional",
        phase: coursePhase != null ? Number(coursePhase) : 0,
      } as Course;

      const trackMap = courseData[9];
      if (trackMap && typeof trackMap === "object" && !Array.isArray(trackMap)) {
        course.tracks = {};
        for (const [key, value] of Object.entries(trackMap)) {
          if (!Array.isArray(value)) continue;
          course.tracks[Number(key)] = {
            type: value[0] === true ? "mandatory" : "optional",
            phase: value[1] != null ? Number(value[1]) : 0,
          };
        }
      }

      const enfase = courseData[10];
      if (
        Array.isArray(enfase) &&
        enfase.length === 2 &&
        enfase.every((n) => Number.isInteger(n))
      ) {
        course.enfase = [enfase[0], enfase[1]];
      }
      return course;
    }
    return courseData as Course;
  });
}

export function generatePhases(curriculum: Curriculum): Phase[] {

  const phases: Phase[] = [];

  if (!curriculum) {
    return phases;
  }

  if (!curriculum.courses || !Array.isArray(curriculum.courses)) {
    return phases;
  }

  const totalPhases = curriculum.totalPhases || 8;

  courseMap.clear();

  const processedCourses = parseCourses(curriculum.courses);

  curriculum.courses = processedCourses;

  curriculum.courses.forEach((course) => {
    courseMap.set(course.id, course);
  });

  for (let i = 1; i <= totalPhases; i++) {

    const phaseCourses = curriculum.courses.filter((course: Course) => {

      return (
        course.phase === i &&
        course.type === "mandatory"
      );
    });

    phases.push({
      number: i,
      name: `Phase ${i}`,
      courses: phaseCourses,
    });
  }

  return phases;
}

/**
 * Generate curriculum with phased courses
 */
export function generateCurriculumPhases(curriculum: Curriculum): {
  phaseArray: Array<Array<Course>>;
  courseMap: Map<string, Course>;
} {
  const phaseArray = new Array<Array<Course>>();
  const totalPhases = curriculum.totalPhases || 8;

  // Initialize phase arrays
  for (let i = 0; i < totalPhases; i++) {
    phaseArray.push([]);
  }

  // Use the already processed courses and course map from generatePhases
  const phases = generatePhases(curriculum);

  // Convert phases to phaseArray format
  phases.forEach((phase) => {
    phaseArray[phase.number - 1] = phase.courses;
  });

  return { phaseArray, courseMap };
}

/**
 * Generate a map where each course ID maps to a Set of all its equivalent course IDs (including itself).
 * This handles transitive relationships: if A=B and B=C, then A=C.
 */
export function generateEquivalenceMap(courses: Course[]): Map<string, Set<string>> {
  const equivalenceMap = new Map<string, Set<string>>();

  // Seed every known course with a set containing itself
  courses.forEach(course => {
    if (!equivalenceMap.has(course.id)) {
      equivalenceMap.set(course.id, new Set([course.id]));
    }
  });

  // Build direct bidirectional equivalences only — no transitive closure.
  // Transitivity would incorrectly merge unrelated courses that happen to share
  // a common equivalent code (e.g. MTM3120 and MTM3131 both listing MTM5192).
  courses.forEach(course => {
    if (!course.equivalents || !Array.isArray(course.equivalents)) return;
    course.equivalents.forEach(eqId => {
      equivalenceMap.get(course.id)!.add(eqId);
      if (!equivalenceMap.has(eqId)) equivalenceMap.set(eqId, new Set([eqId]));
      equivalenceMap.get(eqId)!.add(course.id);
    });
  });

  return equivalenceMap;
}
