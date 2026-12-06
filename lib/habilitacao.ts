

import type { Course, Curriculum } from "@/types/curriculum";

export function resolveHabilitacao(
  curriculum: Pick<Curriculum, "habilitacoes">,
  chosen: number | undefined,
): number {
  const count = curriculum.habilitacoes?.length ?? 0;
  return chosen !== undefined && chosen >= 0 && chosen < count ? chosen : 0;
}

export function resolveEnfases(
  curriculum: Pick<Curriculum, "enfases">,
  chosen: number[] | undefined,
): number[] {
  return (curriculum.enfases ?? []).map((slot, i) => {
    const pick = chosen?.[i];
    const count = slot.options.length;
    if (pick !== undefined && Number.isInteger(pick) && pick >= 0 && pick < count) {
      return pick;
    }
    return i < count ? i : 0;
  });
}

export function coursesForHabilitacao(
  courses: Course[],
  track: number | undefined,
  enfases: number[] = [],
): Course[] {
  const out: Course[] = [];
  for (const course of courses) {
    if (course.enfase) {
      const [slot, option] = course.enfase;
      if (slot < enfases.length && enfases[slot] !== option) continue;
    }
    if (!course.tracks || track === undefined) {
      out.push(course);
      continue;
    }
    const placement = course.tracks[track];
    if (placement) {
      out.push({ ...course, type: placement.type, phase: placement.phase });
    }
  }
  return out;
}

export function applyHabilitacao(
  curriculum: Curriculum,
  chosen: number | undefined,
  chosenEnfases?: number[],
): Curriculum {
  const all = curriculum.allCourses ?? curriculum.courses;
  const hasTracks = !!curriculum.habilitacoes && curriculum.habilitacoes.length > 1;
  const enfaseChoice = resolveEnfases(curriculum, chosenEnfases);
  if (!hasTracks && enfaseChoice.length === 0) {
    return { ...curriculum, allCourses: all, courses: all };
  }
  const habilitacao = hasTracks ? resolveHabilitacao(curriculum, chosen) : undefined;
  return {
    ...curriculum,
    allCourses: all,
    ...(habilitacao !== undefined ? { habilitacao } : {}),
    ...(enfaseChoice.length > 0 ? { enfaseChoice } : {}),
    courses: coursesForHabilitacao(all, habilitacao, enfaseChoice),
  };
}

export function needsHabilitacao(
  curriculum: Curriculum,
  chosen: number | undefined,
  chosenEnfases?: number[],
): boolean {
  const tracksChanged =
    !!curriculum.habilitacoes &&
    curriculum.habilitacoes.length > 1 &&
    curriculum.habilitacao !== resolveHabilitacao(curriculum, chosen);
  const enfasesChanged =
    (curriculum.enfases?.length ?? 0) > 0 &&
    JSON.stringify(curriculum.enfaseChoice ?? null) !==
      JSON.stringify(resolveEnfases(curriculum, chosenEnfases));
  return tracksChanged || enfasesChanged;
}
