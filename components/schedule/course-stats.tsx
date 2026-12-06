"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CSS_CLASSES, STATUS_CLASSES } from "@/styles/course-theme";
import type { Course } from "@/types/curriculum";
import type { StudentCourse } from "@/types/student-plan";
import { CourseStatus } from "@/types/student-plan";
import { useStudentStore } from "@/lib/student-store";
import { useCourseMap } from "@/hooks/useCourseMap";

import SearchInput from "./search-input";
import CourseList from "./course-list";
import CreditsSummary from "./credits-summary";
import ProfessorSelector, {
  type ProfessorClickContext,
} from "./professor-selector";
import SearchPopup from "./search-popup";
import { ProfessorSearch } from "@/components/professors/professor-search";
import { AnimatePresence, motion } from "framer-motion";

const emptyScheduleData = {
  professors: {},
};

interface CourseStatsProps {
  courses: StudentCourse[];
  timetableData?: any;
  selectedPhase: number;
  onProfessorSelect?: (course: StudentCourse, professorId: string) => void;
  coursesInTimetable?: string[];
  courseColors?: Map<string, string>;
  onRemoveCourse?: (courseId: string) => void;
  professorAggregates?: Record<string, any>;
  onProfessorClick?: (
    professorName: string,
    context?: ProfessorClickContext,
  ) => void;
  searchRefreshTrigger?: number;
}

type ProfessorData = {
  professorId: string;
  name: string;
  classNumber: string;
  schedule: string;
  enrolledStudents: number;
  maxStudents: number;
};

export default function CourseStats({
  courses,
  timetableData,
  selectedPhase,
  onProfessorSelect,
  coursesInTimetable = [],
  courseColors,
  onRemoveCourse,
  professorAggregates,
  onProfessorClick,
  searchRefreshTrigger,
}: CourseStatsProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const professorSectionRef = useRef<HTMLDivElement>(null);
  const courseMap = useCourseMap();
  const selectedSchedule = useStudentStore((s) => s.selectedSchedule);
  const selectedStudentSchedule = useStudentStore((s) => s.selectedStudentSchedule);

  useEffect(() => {
    if (selectedSchedule && professorSectionRef.current) {
      professorSectionRef.current.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }
  }, [selectedSchedule]);
  const selectSchedule = useStudentStore((s) => s.selectSchedule);
  const clearSchedule = useStudentStore((s) => s.clearSchedule);
  const addCourseToSemester = useStudentStore((s) => s.addCourseToSemester);

  const scheduleDataToUse = timetableData || emptyScheduleData;

  const handleSearchKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "/") {
      e.preventDefault();
    } else if (e.key === "Escape") {
      setIsSearchOpen(false);
    } else if (e.key !== "Escape" && e.key !== "Tab") {
      setIsSearchOpen(true);
    }
  };

  const handleSelectSearchedCourse = (
    course: StudentCourse | Course,
    isCurrentCourse: boolean,
  ) => {
    if (isCurrentCourse) {
      selectSchedule(course as StudentCourse, null);
    } else {
      const newCourse = course as Course;
      addCourseToSemester(
        newCourse,
        selectedPhase,
      );
    }
    setIsSearchOpen(false);
  };

  const weeklyHours = useMemo(() => {
    return courses.reduce((total, course) => {
      return total + course.credits;
    }, 0);
  }, [courses]);

  const totalWorkload = useMemo(() => {
    return courses.reduce((total, course) => {
      return total + (courseMap.get(course.courseId)?.workload || 0);
    }, 0);
  }, [courses, courseMap]);

  const getCourseColor = (courseId: string) => {
    if (courseColors && coursesInTimetable.includes(courseId)) {
      return courseColors.get(courseId) || STATUS_CLASSES.DEFAULT;
    }
    return STATUS_CLASSES.DEFAULT;
  };

  const handleProfessorSelect = (
    professorId: string,
    event: React.MouseEvent,
  ) => {
    event.stopPropagation();

    if (selectedStudentSchedule && onProfessorSelect) {
      onProfessorSelect(selectedStudentSchedule, professorId);
    }
  };

  const professors = useMemo((): ProfessorData[] => {
    if (!selectedSchedule) return [];

    const professorsData = scheduleDataToUse.professors?.[selectedSchedule.id];
    return professorsData || [];
  }, [selectedSchedule, scheduleDataToUse]);

  const selectedProfessor = useMemo((): string | null => {
    if (!selectedStudentSchedule) return null;

    const liveCourse = selectedStudentSchedule.instanceId
      ? courses.find((c) => c.instanceId === selectedStudentSchedule.instanceId)
      : courses.find(
          (c) => c.courseId === selectedStudentSchedule.courseId && !c.instanceId,
        );
    const classId = liveCourse?.class;
    if (!classId) return null;

    return professors.find((p) => p.classNumber === classId)?.professorId ?? null;
  }, [courses, selectedStudentSchedule, professors]);

  return (
    <div className={CSS_CLASSES.STATS_CONTAINER}>
      <div className="p-4">
        <div>

          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1">
              <SearchInput
                searchTerm={searchTerm}
                onSearchChange={setSearchTerm}
                onOpenSearchPopup={() => setIsSearchOpen(true)}
                onKeyDown={handleSearchKeyDown}
              />
            </div>
            {onProfessorClick && (
              <div className="flex-1">
                <ProfessorSearch
                  onSelect={onProfessorClick}
                  refreshTrigger={searchRefreshTrigger}
                />
              </div>
            )}
          </div>

          <div className="mt-3">
            <CourseList courses={courses} getCourseColor={getCourseColor} />
          </div>

          <div className="mt-6">
            <CreditsSummary
              totalCredits={weeklyHours}
              totalWorkload={totalWorkload}
            />
          </div>

          <AnimatePresence>
            {selectedSchedule && (
              <motion.div
                ref={professorSectionRef}
                key="professor-selector"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="mt-6"
              >
                <ProfessorSelector
                  courseId={selectedSchedule.id}
                  professors={professors}
                  selectedProfessor={selectedProfessor}
                  onProfessorSelect={handleProfessorSelect}
                  onRemoveCourse={onRemoveCourse}
                  isInTimetable={coursesInTimetable.includes(selectedSchedule.id)}
                  professorAggregates={professorAggregates}
                  onProfessorClick={onProfessorClick}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>{" "}
      </div>{" "}
      <AnimatePresence>
        {isSearchOpen && (
          <SearchPopup
            key="search-popup"
            searchTerm={searchTerm}
            onClose={() => setIsSearchOpen(false)}
            selectedPhase={selectedPhase}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
