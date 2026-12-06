"use client";

import type { Course } from "@/types/curriculum";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import dynamic from "next/dynamic";

import Header from "@/components/layout/Header";
import RuMenuCard from "@/components/ru/ru-menu-card";
import Visualizations from "@/components/layout/Visualizations";

const StudentCourseDetailsPanel = dynamic(() => import("@/components/details-panel"), { ssr: false });
const DependencyTree = dynamic(() => import("@/components/dependency-tree/dependency-tree"), { ssr: false });
const Timetable = dynamic(() => import("@/components/schedule/timetable"), { ssr: false });
import TrashDropZone from "@/components/visualizers/trash-drop-zone";

import { useCheckAuth } from "@/hooks/setup/CheckAuth";
import { useStudentStore } from "@/lib/student-store";
import { useStudentProfile } from "@/hooks/setup/useStudentProfile";
import { useCurriculum } from "@/hooks/setup/UseCurriculum";
import { useSchedule } from "@/hooks/setup/UseSchedule";

export default function Home() {
  const router = useRouter();

  const { authState, setAuthState, isAuthenticated, authCheckCompleted, userId } =
    useCheckAuth();

  const storeStudentInfo = useStudentStore((s) => s.studentInfo);
  const setStoreStudentInfo = useStudentStore((s) => s.setStudentInfo);
  const clearSelection = useStudentStore((s) => s.clearSelection);

  const { studentInfo, isProfileLoading } = useStudentProfile({
    storeStudentInfo,
    userId,
    setStoreStudentInfo,
    authCheckCompleted,
  });

  const { curriculumState, isCurriculumLoading, setViewingDegreeId } = useCurriculum({
    studentInfo,
    isProfileLoading,
  });

  const { scheduleState, setScheduleState, isScheduleLoading } = useSchedule({
    studentInfo,
    isProfileLoading,
  });

  useEffect(() => {
    const id = setTimeout(() => {
      import("@/components/dependency-tree/dependency-tree");
      import("@/components/details-panel");
    }, 1500);
    return () => clearTimeout(id);
  }, []);

  const [dependencyState, setDependencyState] = useState<{
    showDependencyTree: boolean;
    dependencyCourse: Course | null;
  }>({
    showDependencyTree: false,
    dependencyCourse: null,
  });

  useEffect(() => {
    const handleOpenDependencyTree = (e: Event) => {
      const course = (e as CustomEvent<{ course: Course }>).detail?.course;
      if (!course) return;
      clearSelection();
      setDependencyState({ showDependencyTree: true, dependencyCourse: course });
    };
    window.addEventListener("open-dependency-tree", handleOpenDependencyTree);
    return () =>
      window.removeEventListener("open-dependency-tree", handleOpenDependencyTree);
  }, [clearSelection]);

  useEffect(() => {
    if (
      authCheckCompleted &&
      isAuthenticated &&
      !isProfileLoading &&
      !isCurriculumLoading &&
      !isScheduleLoading &&
      !studentInfo
    ) {
      router.push("/");
    }
  }, [
    authCheckCompleted,
    isAuthenticated,
    isProfileLoading,
    isCurriculumLoading,
    isScheduleLoading,
    studentInfo,
    router,
  ]);

  if (!authCheckCompleted) {
    return (
      <div className="auth-screen">
        <div className="text-center">
          <div className="mb-4">Carregando...</div>
          <div className="text-sm text-muted-foreground">
            Verificando autenticação...
          </div>
        </div>
      </div>
    );
  }

  const canShowDashboard = isAuthenticated || !!studentInfo;

  if (!canShowDashboard && !isProfileLoading) {

    return (
      <div className="auth-screen flex-col p-4 bg-white text-foreground">
        <div className="max-w-md text-center space-y-6">
          <h1 className="text-4xl font-bold text-[#1E3A8A]">Bem-vindo a MinhaUFSC</h1>
          <p className="text-muted-foreground">
            Planeje sua grade curricular, visualize dependências e organize seus semestres.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row sm:gap-4">
            <Button variant="secondary" className="flex-1" onClick={() => router.push("/login")}>
              Entrar
            </Button>
            <Button className="flex-1" onClick={() => router.push("/register")}>
              Criar Conta
            </Button>
          </div>
          <div className="relative my-2">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-background px-2 text-muted-foreground">Ou</span>
            </div>
          </div>
          <Button variant="outline" onClick={() => router.push("/setup")}>
            Continuar sem conta
          </Button>
        </div>
      </div>
    );
  }

  if (canShowDashboard) {
    if (
      isProfileLoading ||
      (studentInfo && isCurriculumLoading) ||
      (studentInfo && isScheduleLoading)
    ) {
      return (
        <div className="auth-screen">
          <div className="text-center">
            <div className="mb-4">Carregando...</div>

            <div className="text-sm text-muted-foreground">
              {isAuthenticated ? "Autenticado" : "Modo Visitante"}
            </div>
          </div>
        </div>
      );
    }

    if (!studentInfo) {
      if (isAuthenticated) {
        return (
          <div className="auth-screen">
            <div className="text-center text-muted-foreground">
              Informações do estudante ausentes. Redirecionando para login...
            </div>
          </div>
        );
      }
      return null;
    }

    const getDegreeName = (degreeId: string) => {
      const program = curriculumState.degreePrograms.find(
        (p) => p.id === degreeId,
      );
      return program?.name || degreeId;
    };

    return (
      <main className="min-h-screen bg-white text-foreground">
        <div className="container mx-auto px-4 py-8">
          <Header
            studentInfo={studentInfo}
            currentCurriculum={curriculumState.currentCurriculum}
            degreePrograms={curriculumState.degreePrograms}
            getDegreeName={getDegreeName}
            isAuthenticated={isAuthenticated}
          />
          <RuMenuCard />
          <Visualizations
            studentInfo={studentInfo}
            curriculum={curriculumState.curriculum}
            viewingDegreeId={curriculumState.viewingDegreeId}
            setViewingDegreeId={setViewingDegreeId}
            degreePrograms={curriculumState.degreePrograms}
            scheduleState={scheduleState}
            setScheduleState={setScheduleState}
          />
          <div className="mt-8">
            <Timetable
              studentInfo={studentInfo}
              scheduleState={scheduleState}
              setScheduleState={setScheduleState}
            />
          </div>
          <StudentCourseDetailsPanel
            setDependencyState={setDependencyState}
            scheduleData={scheduleState.scheduleData}
          />
          {dependencyState.dependencyCourse && (
            <DependencyTree
              course={dependencyState.dependencyCourse}
              isVisible={dependencyState.showDependencyTree}
              setDependencyState={setDependencyState}
            />
          )}
          <TrashDropZone />
        </div>
      </main>
    );
  }
}
