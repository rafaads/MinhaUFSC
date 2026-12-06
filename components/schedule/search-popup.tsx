"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { cn } from "@/components/ui/utils";
import type { Course, Curriculum } from "@/types/curriculum";
import type { StudentCourse } from "@/types/student-plan";
import { courseMap, parseCourses } from "@/parsers/curriculum-parser";
import { useStudentStore } from "@/lib/student-store";
import { useAddCoursePrereq } from "@/components/course/use-add-course-prereq";
import { motion } from "framer-motion";

interface SearchPopupProps {
  searchTerm: string;
  onClose: () => void;
  selectedPhase: number;
}

interface SearchResult {
  id: string;
  name: string;
  credits: number;
  isCurrentCourse: boolean;
  isIncompatible?: boolean;
  originalCourse: StudentCourse | Course;
}

export default function SearchPopup({
  searchTerm: initialSearchTerm,
  onClose,
  selectedPhase,
}: SearchPopupProps) {
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [remoteResults, setRemoteResults] = useState<Course[]>([]);
  const [incompatibleId, setIncompatibleId] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [localSearchTerm, setLocalSearchTerm] = useState(initialSearchTerm);
  const popupRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const studentInfo = useStudentStore((state) => state.studentInfo);
  const curriculumCache = useStudentStore((state) => state.curriculumCache);
  const selectCourse = useStudentStore((state) => state.selectCourse);
  const addCourseToSemester = useStudentStore((state) => state.addCourseToSemester);
  const { handleAddWithCheck, prereqToast } = useAddCoursePrereq();

  const availableCourses = useMemo(() => {
    const map = new Map<string, Course>();

    if (studentInfo) {
      const { currentDegree, interestedDegrees } = studentInfo;

      const allDegrees = [currentDegree, ...(interestedDegrees || [])];

      allDegrees.forEach(degreeId => {
        const courses = curriculumCache[degreeId]?.courses;
        if (courses) {
          courses.forEach(c => {
            if (!map.has(c.id)) {
              map.set(c.id, c);
            }
          });
        }
      });
    } else {

      courseMap.forEach((v, k) => map.set(k, v));
    }

    return map;
  }, [studentInfo, curriculumCache]);

  useEffect(() => {
    if (searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((prev) => Math.min(prev + 1, Math.min(searchResults.length, 50) - 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((prev) => Math.max(prev - 1, 0));
      } else if (e.key === "Enter" && searchResults.length > 0) {
        const result = searchResults[activeIndex];
        if (result.isIncompatible) {
          setIncompatibleId(result.id);
          return;
        }
        if (result.isCurrentCourse) {
          const sc = result.originalCourse as StudentCourse;
          selectCourse(sc, availableCourses.get(sc.courseId) ?? null);
        } else {
          handleAddWithCheck(result.originalCourse as Course, selectedPhase);
        }
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose, searchResults, activeIndex, selectCourse, handleAddWithCheck, selectedPhase, availableCourses]);

  const currentCourses = useMemo(() => {
    if (!studentInfo?.plans[studentInfo.currentPlan])
      return [];

    return studentInfo.plans[
      studentInfo.currentPlan
    ].semesters.flatMap((semester) => semester.courses);
  }, [studentInfo]);

  useEffect(() => {
    const trimmed = localSearchTerm.trim();
    if (trimmed.length < 3) {
      setRemoteResults([]);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/courses/search?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal },
        );
        if (!res.ok) return;
        const json = await res.json();
        const mapped: Course[] = (json.courses ?? []).map((row: any) => ({
          id: row.id,
          name: row.name,
          credits: Number(row.credits) || 0,
          workload: Number(row.workload) || 0,
          phase: 0,
        }));
        setRemoteResults(mapped);
      } catch {
        // ignore abort/network errors
      }
    }, 200);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [localSearchTerm]);

  useEffect(() => {
    const currentCourseIds = new Set(
      currentCourses.map((c: StudentCourse) => c.courseId),
    );

    const results: SearchResult[] = [];
    const seenIds = new Set<string>();

    if (!localSearchTerm.trim()) {
      const allCourses = Array.from(availableCourses.values())
        .filter((course) => !course.id.includes("Optativa"));

      currentCourses.forEach((course: StudentCourse) => {
        if (course.courseId.includes("Optativa")) return;
        const resolved = availableCourses.get(course.courseId);
        seenIds.add(course.courseId);
        results.push({
          id: course.courseId,
          name: resolved?.name ?? course.courseId,
          credits: course.credits,
          isCurrentCourse: true,
          originalCourse: course,
        });
      });

      allCourses.forEach((course) => {
        if (currentCourseIds.has(course.id) || seenIds.has(course.id)) return;
        seenIds.add(course.id);
        results.push({
          id: course.id,
          name: course.name,
          credits: course.credits,
          isCurrentCourse: false,
          originalCourse: course,
        });
      });

      setSearchResults(results);
      return;
    }

    const term = localSearchTerm.toLowerCase();

    currentCourses.forEach((course: StudentCourse) => {
      if (course.courseId.includes("Optativa")) return;
      const resolved = availableCourses.get(course.courseId);
      const name = resolved?.name ?? course.courseId;
      if (
        course.courseId.toLowerCase().includes(term) ||
        name.toLowerCase().includes(term)
      ) {
        seenIds.add(course.courseId);
        results.push({
          id: course.courseId,
          name,
          credits: course.credits,
          isCurrentCourse: true,
          originalCourse: course,
        });
      }
    });

    availableCourses.forEach((course) => {
      if (
        currentCourseIds.has(course.id) ||
        seenIds.has(course.id) ||
        course.id.includes("Optativa")
      )
        return;

      if (
        course.id.toLowerCase().includes(term) ||
        course.name.toLowerCase().includes(term)
      ) {
        seenIds.add(course.id);
        results.push({
          id: course.id,
          name: course.name,
          credits: course.credits,
          isCurrentCourse: false,
          originalCourse: course,
        });
      }
    });

    remoteResults.forEach((course) => {
      if (seenIds.has(course.id) || course.id.includes("Optativa")) return;
      seenIds.add(course.id);
      results.push({
        id: course.id,
        name: course.name,
        credits: course.credits,
        isCurrentCourse: false,
        isIncompatible: true,
        originalCourse: course,
      });
    });

    const upperTrim = localSearchTerm.trim().toUpperCase();
    if (/^[A-Z]{3}\d{4}$/.test(upperTrim) && !seenIds.has(upperTrim)) {
      results.push({
        id: upperTrim,
        name: "Disciplina de outro curso (fora da sua grade)",
        credits: 0,
        isCurrentCourse: false,
        isIncompatible: true,
        originalCourse: {
          id: upperTrim,
          name: "Disciplina de outro curso (fora da sua grade)",
          credits: 0,
          phase: 0,
        },
      });
    }

    setSearchResults(results);
    setActiveIndex(0);
  }, [localSearchTerm, currentCourses, availableCourses, remoteResults]);

  // Initialize local search term on initial prop change
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- deferred: avoidable derived-state effect, tracked in #31
    setLocalSearchTerm(initialSearchTerm);
  }, [initialSearchTerm]);

  // Handle click outside to close
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (popupRef.current && !popupRef.current.contains(e.target as Node)) {
        onClose();
      }
    };

    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [onClose]);

  const handleResultClick = (result: SearchResult) => {
    if (result.isIncompatible) {
      setIncompatibleId(result.id);
      return;
    }
    if (result.isCurrentCourse) {
      const sc = result.originalCourse as StudentCourse;
      selectCourse(sc, availableCourses.get(sc.courseId) ?? null);
    } else {
      handleAddWithCheck(result.originalCourse as Course, selectedPhase);
    }
    onClose();
  };

  // Render Limit for Performance
  const displayedResults = searchResults.slice(0, 50);

  return (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        className="fixed inset-0 bg-black/20 backdrop-blur-sm z-50 flex items-start justify-center pt-[10vh]"
      >
        <motion.div
          ref={popupRef}
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          transition={{ duration: 0.2 }}
          className="bg-background border border-border rounded-lg shadow-xl w-full max-w-md overflow-hidden"
          style={{ maxHeight: "60vh" }}
        >
          <div className="p-3 bg-background-secondary border-b border-border">
            <div className="flex items-center gap-2 mb-2">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="text-muted-foreground"
              >
                <circle cx="11" cy="11" r="8"></circle>
                <path d="m21 21-4.3-4.3"></path>
              </svg>
              <div className="text-sm text-muted-foreground">
                Mostrando {Math.min(searchResults.length, 50)} de {searchResults.length} resultado
                {searchResults.length !== 1 ? "s" : ""}
              </div>
            </div>
            <input
              ref={searchInputRef}
              type="text"
              placeholder="Buscar disciplinas por nome ou código..."
              className="w-full px-3 py-2 border border-input rounded-md bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              value={localSearchTerm}
              onChange={(e) => setLocalSearchTerm(e.target.value)}
            />
          </div>

          <div
            className="overflow-y-auto"
            style={{ maxHeight: "calc(60vh - 100px)" }}
          >
            {displayedResults.length > 0 ? (
              <div className="p-1">
                {displayedResults.map((result, index) => {
                  const isMarkedIncompatible =
                    result.isIncompatible && incompatibleId === result.id;
                  return (
                  <div
                    key={`${result.id}-${result.isCurrentCourse}`}
                    className={cn(
                      "p-2 rounded-md cursor-pointer transition-colors",
                      isMarkedIncompatible
                        ? "bg-[#DC2626] text-white"
                        : index === activeIndex
                          ? "bg-primary/10 hover:bg-primary/10"
                          : "hover:bg-accent",
                    )}
                    onClick={() => handleResultClick(result)}
                  >
                    <div className="flex items-center justify-between">
                      <div
                        className={cn(
                          "font-medium",
                          isMarkedIncompatible ? "text-white" : "text-foreground",
                        )}
                      >
                        {result.id}
                      </div>
                      <div
                        className={cn(
                          "text-sm",
                          isMarkedIncompatible
                            ? "text-white/90"
                            : "text-muted-foreground",
                        )}
                      >
                        {result.credits} cr
                      </div>
                    </div>
                    <div
                      className={cn(
                        "text-sm",
                        isMarkedIncompatible
                          ? "text-white/95"
                          : "text-foreground-secondary",
                      )}
                    >
                      {result.name}
                    </div>
                    {isMarkedIncompatible && (
                      <div className="mt-1 text-xs font-semibold text-white">
                        Disciplina incompatível com o seu curso
                      </div>
                    )}
                    {!isMarkedIncompatible && result.isIncompatible && (
                      <div className="mt-1 text-xs text-muted-foreground">
                        Outro curso (clique para verificar)
                      </div>
                    )}
                    {result.isCurrentCourse && (
                      <div className="mt-1 text-xs text-primary font-medium">
                        No seu plano atual
                      </div>
                    )}
                  </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-8 text-center text-muted-foreground">
                Nenhuma disciplina encontrada para &quot;{localSearchTerm}&quot;
              </div>
            )}
          </div>
        </motion.div>
      </motion.div>
      {prereqToast}
    </>
  );
}
