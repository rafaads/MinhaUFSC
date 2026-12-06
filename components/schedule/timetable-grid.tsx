"use client";

import React from "react";
import { cn } from "@/components/ui/utils";
import { CSS_CLASSES } from "@/styles/course-theme";
import type { CustomScheduleEntry } from "@/types/student-plan";
import type { ViewStudentCourse } from "@/types/visualization";
import { TIMETABLE } from "@/styles/visualization";
import { useStudentStore } from "@/lib/student-store";

interface CellCourse {
  course: ViewStudentCourse;
  isConflicting: boolean;
  location?: string;
}

interface CellCustomEntry {
  entry: CustomScheduleEntry;
}

interface TimetableGridProps {
  courseSchedule: Record<
    string,
    Record<
      string,
      { courses: CellCourse[]; customEntries: CellCustomEntry[] }
    >
  >;
  getCourseColor: (courseId: string) => string;
  onEmptyCellClick: (day: number, slotId: string) => void;
  onCustomEntryClick: (entry: CustomScheduleEntry) => void;
}

const TimetableGrid = React.memo(function TimetableGrid({
  courseSchedule,
  getCourseColor,
  onEmptyCellClick,
  onCustomEntryClick,
}: TimetableGridProps) {
  const selectedStudentCourse = useStudentStore((s) => s.selectedStudentCourse);
  const selectCourse = useStudentStore((s) => s.selectCourse);

  const renderCourseItem = (courseData: CellCourse, idx: number) => {
    const location = courseData.location;

    return (
      <div
        key={`${courseData.course.courseId}-${idx}`}
        className={cn(
          CSS_CLASSES.TIMETABLE_COURSE,
          "flex-1 min-w-0",
          courseData.isConflicting && "border-[3px] border-red-600",
          getCourseColor(courseData.course.courseId),
          selectedStudentCourse?.courseId === courseData.course.courseId &&
          CSS_CLASSES.COURSE_SELECTED,
        )}
        onClick={() => selectCourse(courseData.course, courseData.course.course)}
      >
        <div className="flex items-center justify-between">
          {location && (
            <div className="text-[0.75rem] ml-0 opacity-90 whitespace-nowrap font-bold leading-tight">
              {location}
            </div>
          )}
        </div>
        <div className={cn(CSS_CLASSES.COURSE_NAME, "truncate leading-tight")}>
          {courseData.course.course.name}
        </div>
      </div>
    );
  };

  // A custom event occupies whole cells, like a class section.
  //
  // Title only — deliberately ONE line, in every covered cell including the
  // first. An extra time line made the starting box taller, and because an HTML
  // table row shares a single height across all its cells, that one box
  // stretched its entire row: the event's first block came out visibly bigger
  // than its own continuation blocks and than the courses beside it. The full
  // range lives in the tooltip and in the edit modal instead.
  const renderCustomEntry = ({ entry }: CellCustomEntry) => (
    <div
      key={entry.id}
      role="button"
      tabIndex={0}
      className={cn(
        CSS_CLASSES.TIMETABLE_COURSE,
        "flex-1 min-w-0 cursor-pointer",
        entry.color,
      )}
      onClick={(e) => {
        e.stopPropagation();
        onCustomEntryClick(entry);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onCustomEntryClick(entry);
        }
      }}
      title={`${entry.title} · ${entry.startTime}–${entry.endTime}${
        entry.subtitle ? ` · ${entry.subtitle}` : ""
      }`}
    >
      <div className="text-[0.75rem] font-bold leading-tight truncate">
        {entry.title}
      </div>
    </div>
  );

  const renderTimeSlotCell = (slot: { id: string }, dayIndex: number) => {
    const cellData = courseSchedule[slot.id]?.[dayIndex];
    const courses = cellData?.courses ?? [];
    const customEntries = cellData?.customEntries ?? [];
    const isEmpty = courses.length === 0 && customEntries.length === 0;

    if (isEmpty) {
      return (
        <td
          key={dayIndex}
          className={cn(CSS_CLASSES.TIMETABLE_CELL, "cursor-pointer group")}
          onClick={() => onEmptyCellClick(dayIndex, slot.id)}
        >

          <div className="h-full w-full group-hover:bg-muted/40 rounded transition-colors" />
        </td>
      );
    }

    return (
      <td key={dayIndex} className={cn(CSS_CLASSES.TIMETABLE_CELL, "p-0")}>

        <div className="absolute inset-0 flex gap-[1px] p-1">
          {courses.map((courseData, idx) => renderCourseItem(courseData, idx))}
          {customEntries.map((item) => renderCustomEntry(item))}
        </div>
      </td>
    );
  };

  return (
    <div className={CSS_CLASSES.TIMETABLE_CONTAINER}>
      <div className="relative w-full overflow-auto">
        <table className={CSS_CLASSES.TIMETABLE_TABLE}>
          <colgroup>
            <col style={{ width: "80px" }} />
            {TIMETABLE.DAYS.map((_, index) => (
              <col
                key={index}
                style={{ width: `${100 / TIMETABLE.DAYS.length}%` }}
              />
            ))}
          </colgroup>

          <thead>
            <tr>
              <th className={CSS_CLASSES.TIMETABLE_HEADER}></th>
              {TIMETABLE.DAYS.map((day, index) => (
                <th key={index} className={CSS_CLASSES.TIMETABLE_HEADER}>
                  {day}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {TIMETABLE.TIME_SLOTS.map((slot) => (
              <tr key={slot.id} className="h-14">
                <td className={CSS_CLASSES.TIMETABLE_TIME_CELL}>
                  {slot.label}
                </td>
                {TIMETABLE.DAYS.map((_, dayIndex) =>
                  renderTimeSlotCell(slot, dayIndex),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
});

export default TimetableGrid;
