"use client";

import { useEffect, useRef, RefObject } from "react";
import type { Course } from "@/types/curriculum";
import { DEPTH_COLORS } from "./ConnectionLines";

const STEP_MS = 200;

interface CourseHighlighterProps {
  dashboardRef: RefObject<Element | null>;
  courseElements: Map<string, Element[]>;
  course: Course;
  prerequisiteCourses: Course[];
  dependentCourses: Course[];
  coursesDepth: Map<string, number>;
}

export default function CourseHighlighter({
  dashboardRef,
  courseElements,
  course,
  prerequisiteCourses,
  dependentCourses,
  coursesDepth,
}: CourseHighlighterProps) {
  const timerIds = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {

    function addHighlightStyles() {
      if (document.getElementById("dependency-tree-highlight-styles")) return;
      const style = document.createElement("style");
      style.id = "dependency-tree-highlight-styles";
      style.textContent = `
        .course-transition { transition: all 0.3s ease !important; }
        .course-highlight-main { z-index: 30 !important; transform: scale(1.03) !important; }
        .course-highlight-prereq { z-index: 20 !important; transform: scale(1.02) !important; }
        .course-highlight-dependent { z-index: 20 !important; transform: scale(1.02) !important; }
        .course-highlight-dimmed { opacity: 0.15 !important; pointer-events: none !important; }
      `;
      document.head.appendChild(style);
    }

    function removeHighlightStyles() {
      document.getElementById("dependency-tree-highlight-styles")?.remove();
    }

    function addOverlay() {
      if (!dashboardRef.current || document.getElementById("dependency-tree-overlay")) return;
      const contentArea =
        dashboardRef.current.querySelector(".dashboard-content") ?? dashboardRef.current;
      const overlay = document.createElement("div");
      overlay.id = "dependency-tree-overlay";
      overlay.className =
        "absolute inset-0 bg-background/80 z-[5] transition-opacity duration-300 pointer-events-none backdrop-blur-[1px]";
      contentArea.appendChild(overlay);
    }

    function removeOverlay() {
      document.getElementById("dependency-tree-overlay")?.remove();
    }

    function applyTransitions() {
      dashboardRef.current?.querySelectorAll("[data-course-id]").forEach((el) => {
        if (el instanceof HTMLElement) el.classList.add("course-transition");
      });
    }

    function cleanupHighlights() {
      document.querySelectorAll("[data-course-id]").forEach((el) => {
        el.classList.remove(
          "course-highlight-main",
          "course-highlight-prereq",
          "course-highlight-dependent",
          "course-highlight-dimmed",
          "course-transition",
        );
      });
    }

    if (!dashboardRef.current || courseElements.size === 0) return;

    addHighlightStyles();
    applyTransitions();
    addOverlay();

    const byDepth = new Map<number, { id: string; direction: "prereq" | "dependent" }[]>();
    const addToDepth = (id: string, direction: "prereq" | "dependent") => {
      const d = coursesDepth.get(id) ?? 1;
      if (!byDepth.has(d)) byDepth.set(d, []);
      byDepth.get(d)!.push({ id, direction });
    };
    prerequisiteCourses.forEach((prereq) => addToDepth(prereq.id, "prereq"));
    dependentCourses.forEach((dep) => addToDepth(dep.id, "dependent"));

    requestAnimationFrame(() => {

      (courseElements.get(course.id) ?? []).forEach((el) => {
        if (el instanceof HTMLElement) el.classList.add("course-highlight-main");
      });

      dashboardRef.current!.querySelectorAll("[data-course-id]").forEach((el) => {
        const id = el.getAttribute("data-course-id");
        if (id && id !== course.id && el instanceof HTMLElement) {
          el.classList.add("course-highlight-dimmed");
        }
      });

      byDepth.forEach((entries, depth) => {
        const timerId = setTimeout(() => {
          entries.forEach(({ id, direction }) => {
            (courseElements.get(id) ?? []).forEach((el) => {
              if (el instanceof HTMLElement) {
                el.classList.remove("course-highlight-dimmed");
                el.classList.add(
                  direction === "dependent" ? "course-highlight-dependent" : "course-highlight-prereq",
                );
              }
            });
          });
        }, depth * STEP_MS);
        timerIds.current.push(timerId);
      });
    });

    return () => {
      timerIds.current.forEach(clearTimeout);
      timerIds.current = [];
      cleanupHighlights();
      removeHighlightStyles();
      removeOverlay();
    };

  }, [
    dashboardRef,
    courseElements,
    course.id,
    coursesDepth,
    prerequisiteCourses,
    dependentCourses,
  ]);

  return null;
}
