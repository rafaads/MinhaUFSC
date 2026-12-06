"use client";

import { Check, Clock, AlertTriangle, Lock, CalendarClock } from "lucide-react";
import React, { useRef, useEffect, useMemo, useState, memo } from "react";
import { createPortal } from "react-dom";

import { cn } from "@/components/ui/utils";

import type { CoursePosition, ViewStudentCourse } from "@/types/visualization";
import type { StudentCourse } from "@/types/student-plan";
import { CourseStatus } from "@/types/student-plan";

import { COURSE_BOX } from "@/styles/visualization";
import {
  STATUS_CLASSES,
  CSS_CLASSES,
  STATUS_COLORS,
} from "@/styles/course-theme";

import { useStudentStore } from "@/lib/student-store";

import {
  setCourseDragPayload,
  COURSE_DRAG_START,
  COURSE_DRAG_END,
  COURSE_DRAG_ENTER,
  COURSE_DRAG_LEAVE,
  COURSE_DROP,
  type DragSourceVisualizer,
} from "@/lib/course-drag";

function blocksCountStyle(count: number): React.CSSProperties {
  if (count >= 9) return { color: "#dc2626", backgroundColor: "#fee2e2" };
  if (count >= 4) return { color: "#ea580c", backgroundColor: "#ffedd5" };
  return { color: "#d97706", backgroundColor: "#fef3c7" };
}

const DRAG_THRESHOLD = 5;

const EDGE_SIZE = 140;

const MAX_SPEED = 20;

const TRASH_EXCLUSION_MARGIN = 60;

const DOUBLE_CLICK_MS = 250;

interface CourseBoxProps {
  position: CoursePosition;
  studentCourse: ViewStudentCourse;
  isEmpty?: boolean;
  isDraggable?: boolean;
  onDragStart?: (course: import("@/types/curriculum").Course) => void;
  isFromCurriculum?: boolean;
}

const CourseBox = memo(function CourseBox({
  position,
  studentCourse,
  isEmpty = false,
  isDraggable = false,
  onDragStart,
  isFromCurriculum,
}: CourseBoxProps) {
  const courseBoxRef = useRef<HTMLDivElement>(null);
  const contextMenuRef = useRef<HTMLDivElement>(null);
  const selectCourse = useStudentStore((s) => s.selectCourse);
  const commitCourseStatus = useStudentStore((s) => s.commitCourseStatus);
  const removeCourse = useStudentStore((s) => s.removeCourse);
  const setCurrentPhase = useStudentStore((s) => s.setCurrentPhase);
  const studentInfo = useStudentStore((s) => s.studentInfo);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);

  const suppressClickRef = useRef(false);

  const lastClickAtRef = useRef(0);

  const statusClass = useMemo(() => {
    if (isEmpty) return STATUS_CLASSES.EMPTY;
    switch (studentCourse.status) {
      case CourseStatus.COMPLETED: return STATUS_CLASSES.COMPLETED;
      case CourseStatus.IN_PROGRESS: return STATUS_CLASSES.IN_PROGRESS;
      case CourseStatus.FAILED: return STATUS_CLASSES.FAILED;
      case CourseStatus.PLANNED: return STATUS_CLASSES.PLANNED;
      default:
        return isFromCurriculum ? STATUS_CLASSES.FAILED : STATUS_CLASSES.DEFAULT;
    }
  }, [isEmpty, studentCourse.status, isFromCurriculum]);

  const statusIcon = useMemo(() => {
    if (isEmpty) return null;
    switch (studentCourse.status) {
      case CourseStatus.COMPLETED:
        return <Check className="w-3 h-3" style={{ color: STATUS_COLORS.COMPLETED.icon }} />;
      case CourseStatus.IN_PROGRESS:
        return <Clock className="w-3 h-3" style={{ color: STATUS_COLORS.IN_PROGRESS.icon }} />;
      case CourseStatus.FAILED:
        return <AlertTriangle className="w-3 h-3" style={{ color: STATUS_COLORS.FAILED.icon }} />;
      case CourseStatus.PLANNED:
        return <Clock className="w-3 h-3" style={{ color: STATUS_COLORS.PLANNED.icon }} />;
      default:
        return null;
    }
  }, [isEmpty, studentCourse.status]);

  const isStub =
    /OPT/i.test(studentCourse.course.id) ||
    /optativa/i.test(studentCourse.course.name ?? "");
  const canDrag = isDraggable && !isEmpty && !isStub;

  useEffect(() => {
    const el = courseBoxRef.current;
    if (!el || !canDrag) return;

    const sourceVisualizer: DragSourceVisualizer = isFromCurriculum ? "curriculum" : "progress";

    let dragging = false;
    let pointerId: number | null = null;
    let startX = 0;
    let startY = 0;
    let clientX = 0;
    let clientY = 0;
    let ghostEl: HTMLDivElement | null = null;
    let currentTarget: HTMLElement | null = null;
    let rafId: number | null = null;

    const moveGhost = () => {
      if (!ghostEl) return;
      ghostEl.style.transform = `translate(${clientX - position.width / 2}px, ${clientY - position.height / 2}px)`;
    };

    const findDropTarget = (x: number, y: number): HTMLElement | null => {
      const hit = document.elementFromPoint(x, y);
      return (hit as HTMLElement | null)?.closest<HTMLElement>("[data-drop-target]") ?? null;
    };

    const isNearTrash = (x: number, y: number) => {
      const trashEl = document.querySelector<HTMLElement>('[data-drop-target="trash"]');
      if (!trashEl) return false;
      const rect = trashEl.getBoundingClientRect();
      return (
        x >= rect.left - TRASH_EXCLUSION_MARGIN &&
        x <= rect.right + TRASH_EXCLUSION_MARGIN &&
        y >= rect.top - TRASH_EXCLUSION_MARGIN &&
        y <= rect.bottom + TRASH_EXCLUSION_MARGIN
      );
    };

    const scrollTick = () => {
      if (!dragging) return;
      if (!isNearTrash(clientX, clientY)) {
        const { innerHeight } = window;
        let speed = 0;
        if (clientY < EDGE_SIZE) {
          const intensity = (EDGE_SIZE - clientY) / EDGE_SIZE;
          speed = -Math.ceil(intensity * intensity * MAX_SPEED);
        } else if (clientY > innerHeight - EDGE_SIZE) {
          const intensity = (clientY - (innerHeight - EDGE_SIZE)) / EDGE_SIZE;
          speed = Math.ceil(intensity * intensity * MAX_SPEED);
        }
        if (speed !== 0) window.scrollBy(0, speed);
      }
      rafId = requestAnimationFrame(scrollTick);
    };

    const setTarget = (target: HTMLElement | null) => {
      if (target === currentTarget) return;
      if (currentTarget) currentTarget.dispatchEvent(new CustomEvent(COURSE_DRAG_LEAVE));
      currentTarget = target;
      if (currentTarget) currentTarget.dispatchEvent(new CustomEvent(COURSE_DRAG_ENTER));
    };

    const startDrag = () => {
      dragging = true;
      setCourseDragPayload({ studentCourse, sourceVisualizer });

      if (pointerId !== null) {
        try { el.setPointerCapture(pointerId); } catch { /* no-op */ }
      }

      ghostEl = document.createElement("div");
      ghostEl.className = `${CSS_CLASSES.COURSE_BOX} ${statusClass}`;
      ghostEl.style.width = `${position.width}px`;
      ghostEl.style.height = `${position.height}px`;
      ghostEl.style.position = "fixed";
      ghostEl.style.left = "0px";
      ghostEl.style.top = "0px";
      ghostEl.style.zIndex = "9999";
      ghostEl.style.pointerEvents = "none";
      ghostEl.style.opacity = "0.9";
      ghostEl.style.transition = "none";
      ghostEl.innerHTML = `
        <div class="flex items-center justify-between">
          <div class="${CSS_CLASSES.COURSE_ID}">${studentCourse.course.id}</div>
        </div>
        <div class="${CSS_CLASSES.COURSE_NAME}">${studentCourse.course.name}</div>
      `;
      document.body.appendChild(ghostEl);
      moveGhost();

      window.dispatchEvent(new CustomEvent(COURSE_DRAG_START, { detail: { sourceVisualizer } }));
      if (onDragStart) onDragStart(studentCourse.course);

      rafId = requestAnimationFrame(scrollTick);
    };

    const endDrag = (dropped: boolean) => {
      if (dragging) {
        if (dropped && currentTarget) currentTarget.dispatchEvent(new CustomEvent(COURSE_DROP));
        setTarget(null);
        window.dispatchEvent(new CustomEvent(COURSE_DRAG_END));
        suppressClickRef.current = true;
        setTimeout(() => { suppressClickRef.current = false; }, 0);
      }
      if (ghostEl?.parentNode) ghostEl.parentNode.removeChild(ghostEl);
      ghostEl = null;
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = null;
      if (pointerId !== null) {
        try { el.releasePointerCapture(pointerId); } catch { /* no-op */ }
      }
      setCourseDragPayload(null);
      dragging = false;
      pointerId = null;
      document.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("pointerup", handlePointerUp);
      document.removeEventListener("pointercancel", handlePointerCancel);
    };

    const handlePointerMove = (e: PointerEvent) => {
      clientX = e.clientX;
      clientY = e.clientY;

      if (!dragging) {
        if (Math.hypot(clientX - startX, clientY - startY) < DRAG_THRESHOLD) return;
        startDrag();
      }

      e.preventDefault();
      moveGhost();
      setTarget(findDropTarget(clientX, clientY));
    };

    const handlePointerUp = (e: PointerEvent) => {
      clientX = e.clientX;
      clientY = e.clientY;
      endDrag(dragging);
    };

    const handlePointerCancel = () => endDrag(false);

    const handlePointerDown = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      e.preventDefault();
      startX = e.clientX;
      startY = e.clientY;
      clientX = e.clientX;
      clientY = e.clientY;
      pointerId = e.pointerId;
      document.addEventListener("pointermove", handlePointerMove);
      document.addEventListener("pointerup", handlePointerUp);
      document.addEventListener("pointercancel", handlePointerCancel);
    };

    el.addEventListener("pointerdown", handlePointerDown);
    return () => {
      el.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("pointerup", handlePointerUp);
      document.removeEventListener("pointercancel", handlePointerCancel);
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (ghostEl?.parentNode) ghostEl.parentNode.removeChild(ghostEl);
    };
  }, [studentCourse, position, canDrag, onDragStart, statusClass, isFromCurriculum]);

  const handleCourseClick = (e: React.MouseEvent) => {
    if (suppressClickRef.current) return;
    if (isEmpty || isStub) return;

    // Manual double-click detection (React's onDoubleClick never fires: the box's
    // pointerdown preventDefault, needed by the custom drag engine, suppresses the
    // browser's synthesized dblclick — while pointer-generated click events still
    // fire).
    //
    // This used to DEFER the single click by 250ms to see whether a second one
    // followed, which meant the details panel could never open in under 250ms —
    // every single click paid the full double-click window before the slide-in
    // even started. Detect the second click from signals already available at
    // click time instead, and open the panel synchronously:
    //   - `MouseEvent.detail` is the UA's click counter (2 on a double-click);
    //   - the elapsed-time fallback covers UAs that don't increment `detail`
    //     for pointer-generated clicks. The ref is per box, so clicking two
    //     different courses in quick succession is never read as a double.
    // On a double click `app/page.tsx` clears the selection as it opens the
    // tree, so the panel closes itself.
    const now = Date.now();
    const isSecondClick =
      e.detail >= 2 || now - lastClickAtRef.current < DOUBLE_CLICK_MS;
    lastClickAtRef.current = now;

    if (isSecondClick) {
      window.dispatchEvent(
        new CustomEvent("open-dependency-tree", {
          detail: { course: studentCourse.course },
        }),
      );
      return;
    }

    selectCourse(studentCourse, studentCourse.course);
  };

  // Close context menu on outside click, Escape, scroll, or another box opening its menu
  useEffect(() => {
    if (!contextMenu) return;

    const close = () => setContextMenu(null);
    const handleMouseDown = (e: MouseEvent) => {
      if (contextMenuRef.current?.contains(e.target as Node)) return;
      close();
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };

    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", close, true);
    window.addEventListener("close-course-context-menu", close);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("close-course-context-menu", close);
    };
  }, [contextMenu]);

  const handleContextMenu = (e: React.MouseEvent) => {
    if (isEmpty || isStub) return;
    e.preventDefault();
    e.stopPropagation();
    window.dispatchEvent(new CustomEvent("close-course-context-menu"));
    const menuWidth = 224;
    const menuHeight = 140;
    const x = Math.min(e.clientX, window.innerWidth - menuWidth - 8);
    const y = Math.min(e.clientY, window.innerHeight - menuHeight - 8);
    setContextMenu({ x: Math.max(8, x), y: Math.max(8, y) });
  };

  const resolveCourseSemester = () => {
    const plan = studentInfo?.plans?.[studentInfo.currentPlan];
    if (plan) {
      for (const semester of plan.semesters) {
        const found = semester.courses.some((c) =>
          c.instanceId && studentCourse.instanceId
            ? c.instanceId === studentCourse.instanceId
            : c.courseId === studentCourse.courseId,
        );
        if (found) return semester.number;
      }
    }
    return Math.max(1, studentCourse.course.phase ?? 1);
  };

  const handleQuickCompleted = () => {
    if (studentCourse.status === CourseStatus.COMPLETED) {
      removeCourse(studentCourse);
    } else {
      commitCourseStatus(studentCourse.course, studentCourse, CourseStatus.COMPLETED);
    }
    setContextMenu(null);
  };

  const handleQuickInProgress = () => {
    if (studentCourse.status === CourseStatus.IN_PROGRESS) {
      removeCourse(studentCourse);
    } else {
      const sem = resolveCourseSemester();
      commitCourseStatus(studentCourse.course, studentCourse, CourseStatus.PENDING);
      setCurrentPhase(sem);
    }
    setContextMenu(null);
  };

  const handleQuickPlanned = () => {
    if (studentCourse.status === CourseStatus.PLANNED) {
      removeCourse(studentCourse);
    } else {
      commitCourseStatus(studentCourse.course, studentCourse, CourseStatus.PLANNED);
    }
    setContextMenu(null);
  };

  return (
    <>
      <div
        ref={courseBoxRef}
        className={cn(
          CSS_CLASSES.COURSE_BOX,
          statusClass,
          canDrag && CSS_CLASSES.DRAGGABLE,
          studentCourse?.isHighlighted && "ring-2 ring-primary ring-offset-1 ring-offset-background scale-[1.03] z-10 shadow-lg shadow-primary/20",
          studentCourse?.isDimmed && "opacity-30 saturate-50 pointer-events-none"
        )}
        style={{
          left: `${position.x}px`,
          top: `${position.y}px`,
          width: `${position.width}px`,
          height: `${position.height}px`,
          opacity: isEmpty && !studentCourse ? 0.4 : 1,
          touchAction: canDrag ? "none" : undefined,
        }}
        onClick={handleCourseClick}
        onContextMenu={handleContextMenu}
        data-course-id={studentCourse.course.id}
        role={canDrag ? "button" : undefined}
        aria-label={canDrag ? `Drag course ${studentCourse.course.id}` : undefined}
      >
        {!isEmpty && (
          <>
            <div className="flex items-center justify-between">
              <div className={CSS_CLASSES.COURSE_ID}>{studentCourse.course.id}</div>
              <div className="flex items-center gap-0.5">
                {studentCourse.blocksCount != null && studentCourse.blocksCount > 0 && (
                  <span
                    className="flex items-center gap-0.5 text-xs font-semibold leading-none px-1.5 py-1 rounded"
                    style={blocksCountStyle(studentCourse.blocksCount)}
                    title={`Desbloqueia ${studentCourse.blocksCount} disciplina${studentCourse.blocksCount !== 1 ? "s" : ""}`}
                  >
                    <Lock className="w-3 h-3" />
                    {studentCourse.blocksCount}
                  </span>
                )}
                {statusIcon}
              </div>
            </div>
            <div className={CSS_CLASSES.COURSE_NAME}>{studentCourse.course.name}</div>
          </>
        )}
      </div>

      {contextMenu &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={contextMenuRef}
            role="menu"
            style={{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }}
            className="fixed z-[1000] w-56 rounded-md border border-[#1E3A8A]/25 bg-white p-1.5 shadow-lg text-sm"
            onContextMenu={(e) => e.preventDefault()}
          >
            <div className="px-2 py-1 text-xs font-semibold text-[#1E3A8A] border-b border-border mb-1 truncate">
              {studentCourse.course.id} — {studentCourse.course.name}
            </div>
            <button
              type="button"
              role="menuitem"
              onClick={handleQuickCompleted}
              className="flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-foreground hover:bg-[#1E3A8A] hover:text-white transition-colors"
            >
              <span className="flex items-center gap-2">
                <Check className="h-4 w-4 text-[#16A34A] shrink-0" />
                Marcar como Concluído
              </span>
              {studentCourse.status === CourseStatus.COMPLETED && (
                <span className="text-[10px] opacity-70">desfazer</span>
              )}
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={handleQuickInProgress}
              className="flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-foreground hover:bg-[#1E3A8A] hover:text-white transition-colors"
            >
              <span className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-[#2563EB] shrink-0" />
                Marcar como Cursando
              </span>
              {studentCourse.status === CourseStatus.IN_PROGRESS && (
                <span className="text-[10px] opacity-70">desfazer</span>
              )}
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={handleQuickPlanned}
              className="flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-foreground hover:bg-[#1E3A8A] hover:text-white transition-colors"
            >
              <span className="flex items-center gap-2">
                <CalendarClock className="h-4 w-4 text-[#CA8A04] shrink-0" />
                Marcar como Planejado
              </span>
              {studentCourse.status === CourseStatus.PLANNED && (
                <span className="text-[10px] opacity-70">desfazer</span>
              )}
            </button>
          </div>,
          document.body,
        )}
    </>
  );
});

export default CourseBox;
