"use client"

import { useEffect, useState } from "react"
import { createPortal } from "react-dom"
import type { Course } from "@/types/curriculum"
import { useDependencyGraph } from "@/hooks/useDependencyGraph"
import { useDashboardRef } from "@/hooks/useDashboardRef"
import ConnectionLines from "@/components/dependency-tree/ConnectionLines"
import CourseHighlighter from "@/components/dependency-tree/CourseHighlighter"
import InfoBanner from "@/components/dependency-tree/InfoBanner"

function cleanupDashboard() {

  document.querySelectorAll('.panel').forEach(dashboard => {
    dashboard.classList.remove('ring-1', 'ring-inset', 'ring-blue-300')
    dashboard.querySelectorAll('#dashboard-overlay').forEach(overlay => overlay.remove())
  })
}

interface DependencyTreeProps {
  course: Course
  isVisible: boolean
  setDependencyState: React.Dispatch<React.SetStateAction<{ showDependencyTree: boolean; dependencyCourse: Course | null; }>>;
}

export default function DependencyTree({
  course,
  isVisible,
  setDependencyState,
}: DependencyTreeProps) {

  const {
    connections,
    prerequisiteCourses,
    dependentCourses,
    coursesDepth
  } = useDependencyGraph(course, isVisible)

  const {
    dashboardRef,
    courseElements,
    isReady
  } = useDashboardRef(course, isVisible)

  useEffect(() => {
    return () => {

      if (dashboardRef.current) {

        cleanupDashboard()
      }
    }
  }, [dashboardRef])

  useEffect(() => {
    if (!isVisible && dashboardRef.current) {
      cleanupDashboard()
    }
  }, [isVisible, dashboardRef])

  useEffect(() => {
    if (!isVisible || !isReady) return

    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as Element
      if (target.closest('[data-course-id]') || target.closest('#dependency-close-button')) {
        return
      }
      setDependencyState({ showDependencyTree: false, dependencyCourse: null });
    }

    document.addEventListener('click', handleOutsideClick)

    return () => {
      document.removeEventListener('click', handleOutsideClick)
    }
  }, [isVisible, isReady, setDependencyState])

  if (!isVisible) return null

  return (
    <>
      {isReady && (
        <>

          <CourseHighlighter
            dashboardRef={dashboardRef}
            courseElements={courseElements}
            course={course}
            prerequisiteCourses={prerequisiteCourses}
            dependentCourses={dependentCourses}
            coursesDepth={coursesDepth}
          />

          <ConnectionLines
            connections={connections}
            courseElements={courseElements}
          />

          {createPortal(
            <InfoBanner message="Clique fora para fechar" />,
            document.body
          )}
        </>
      )}
    </>
  )
}
