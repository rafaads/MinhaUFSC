

import type { Course } from "@/types/curriculum";
import { isNonDisciplineRequirement } from "@/lib/plan-generator/engine";

const COMPACT_TYPE_INDEX = 7;

const COMPACT_NAME_INDEX = 1;

const COMPACT_TRACKS_INDEX = 9;

const RETAGGED_TYPE = "optional";

export function retagNonDisciplineRequirements<T = unknown>(courses: T[]): T[] {
  if (!Array.isArray(courses)) return courses;

  return courses.map((row) => {
    if (Array.isArray(row)) {
      const name = String(row[COMPACT_NAME_INDEX] ?? "");
      if (!isNonDisciplineRequirement({ name } as Course)) return row;
      const tracks = row[COMPACT_TRACKS_INDEX] as
        | Record<string, [boolean, number | null]>
        | undefined;
      const tracksMandatory =
        !!tracks &&
        typeof tracks === "object" &&
        Object.values(tracks).some((v) => Array.isArray(v) && v[0] === true);
      if (row[COMPACT_TYPE_INDEX] === RETAGGED_TYPE && !tracksMandatory) {
        return row;
      }
      const next = [...row];
      next[COMPACT_TYPE_INDEX] = RETAGGED_TYPE;
      if (tracksMandatory) {
        next[COMPACT_TRACKS_INDEX] = Object.fromEntries(
          Object.entries(tracks).map(([k, v]) => [k, [false, v[1]]]),
        );
      }
      return next as T;
    }

    if (row && typeof row === "object") {
      const obj = row as { name?: string; type?: string };
      if (!isNonDisciplineRequirement({ name: obj.name ?? "" } as Course)) {
        return row;
      }
      if (obj.type === RETAGGED_TYPE) return row;
      return { ...obj, type: RETAGGED_TYPE } as T;
    }

    return row;
  });
}
