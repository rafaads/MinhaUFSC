

import type { ViewStudentCourse } from "@/types/visualization";

export type DragSourceVisualizer = "curriculum" | "progress";

export interface CourseDragPayload {
  studentCourse: ViewStudentCourse;
  sourceVisualizer: DragSourceVisualizer;
}

let currentPayload: CourseDragPayload | null = null;

export function setCourseDragPayload(payload: CourseDragPayload | null) {
  currentPayload = payload;
}

export function getCourseDragPayload(): CourseDragPayload | null {
  return currentPayload;
}

export const COURSE_DRAG_START = "coursedragstart";
export const COURSE_DRAG_END = "coursedragend";

export const COURSE_DRAG_ENTER = "coursedragenter";
export const COURSE_DRAG_LEAVE = "coursedragleave";
export const COURSE_DROP = "coursedrop";
