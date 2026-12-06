import { unstable_cache } from "next/cache";
import { getCurriculumByProgramId } from "@/database/curriculum/db-curriculum";

export function getCachedCurriculum(programId: string) {
  return unstable_cache(
    () => getCurriculumByProgramId(programId),
    ["curriculum", "v2", programId],
    { revalidate: 3600 },
  )();
}
