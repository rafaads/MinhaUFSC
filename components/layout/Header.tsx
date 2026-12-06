"use client";

import { useState, useRef, useEffect } from "react";
import { LogOut, Save, Edit2, X, Check, Upload, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StudentInfo } from "@/types/student-plan";
import { DegreeProgram } from "@/types/degree-program";
import useEncryptedData from "@/hooks/setup/LoadUser";
import { Curriculum } from "@/types/curriculum";
import { useStudentStore } from "@/lib/student-store";
import {
  DegreeSelector,
  ProgramLabel,
} from "@/components/selector/degree-selector";
import { TranscriptUploader } from "@/components/transcript/transcript-uploader";
import { buildStudentInfoFromTranscript } from "@/parsers/transcript-integration";
import { parseCourses } from "@/parsers/curriculum-parser";

interface ImportHistoryPopoverProps {
  studentInfo: StudentInfo;
  studentStore: any;
}

function ImportHistoryPopover({ studentInfo, studentStore }: ImportHistoryPopoverProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  return (
    <div className="relative" ref={containerRef}>
      <Button variant="outline" onClick={() => setIsOpen(!isOpen)}>
        <Upload className="w-4 h-4" />
        Importar Histórico
      </Button>

      {isOpen && (
        <div className="absolute right-0 top-full mt-2 w-[340px] sm:w-[400px] p-6 bg-card text-card-foreground rounded-lg shadow-xl border border-border z-50 origin-top-right animate-in fade-in zoom-in duration-200">
          <Button
            variant="ghost" size="icon"
            onClick={() => setIsOpen(false)}
            className="absolute top-4 right-4 h-7 w-7 rounded-full"
          >
            <X className="w-5 h-5" />
          </Button>
          <h2 className="text-lg font-medium mb-4">Importar Histórico</h2>
          <TranscriptUploader
            onParsed={async (data) => {
              try {
                const res = await fetch(
                  `/api/curriculum/${studentInfo.currentDegree}`,
                );
                const responseText = await res.text();
                const curriculumJson = responseText
                  ? JSON.parse(responseText)
                  : {};
                const courses = parseCourses(curriculumJson.courses ?? []);

                const updatedInfo = buildStudentInfoFromTranscript(
                  data,
                  courses,
                  studentInfo.currentDegree,
                  studentInfo,
                );

                studentStore.setStudentInfo(updatedInfo);
                setIsOpen(false);
              } catch (e) {
                console.error("Failed to import transcript", e);
              }
            }}
          />
        </div>
      )}
    </div>
  );
}

interface HeaderProps {
  studentInfo: StudentInfo;
  currentCurriculum: Curriculum | null;
  degreePrograms: DegreeProgram[];
  getDegreeName: (degreeId: string) => string;
  isAuthenticated: boolean;
}

export default function Header({
  studentInfo,
  currentCurriculum,
  degreePrograms,
  getDegreeName,
  isAuthenticated,
}: HeaderProps) {
  // Save Status
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [savingDots, setSavingDots] = useState(1);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- deferred: avoidable derived-state effect, tracked in #31
    if (!isSaving) { setSavingDots(1); return; }
    const interval = setInterval(() => setSavingDots((d) => (d % 3) + 1), 400);
    return () => clearInterval(interval);
  }, [isSaving]);

  // Name Editing State
  const [isEditingName, setIsEditingName] = useState(false);
  const [tempName, setTempName] = useState(studentInfo.name || "");
  const nameInputRef = useRef<HTMLInputElement>(null);

  // Layout State
  const [isEditingDegree, setIsEditingDegree] = useState(false);

  const studentStore = useStudentStore();

  const { saveData } = useEncryptedData({
    onSaveError: (error) => {
      setSaveError(
        error instanceof Error ? error.message : "Failed to save data",
      );
      setSaveSuccess(false);
    },
  });

  // Handle saving data
  const handleSaveData = async () => {
    if (!studentInfo) return;

    setIsSaving(true);
    setSaveError("");
    setSaveSuccess(false);

    try {
      if (typeof window === "undefined") return;

      const storedPassword = localStorage.getItem("enc_pwd");

      if (storedPassword) {
        const success = await saveData(studentInfo);

        if (success) {
          setSaveSuccess(true);
          setTimeout(() => setSaveSuccess(false), 3000);
        } else {
          setSaveError("Failed to save data");
        }
      } else {
        setSaveError("Encryption key not found. Please log in again.");
      }
    } catch (error) {
      console.error("Error saving data:", error);
      setSaveError(
        error instanceof Error ? error.message : "An unknown error occurred",
      );
    } finally {
      setIsSaving(false);
    }
  };

  // Handle logout
  const handleLogout = async () => {
    try {
      await fetch("/api/user/auth/logout", { method: "POST" });
      if (typeof window !== "undefined") {
        localStorage.removeItem("enc_pwd");
      }
      studentStore.reset();
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload: drop all in-memory state after logout
      window.location.href = "/";
    } catch (err) {
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload, as above
      window.location.href = "/";
    }
  };

  // Handle clearing all local data (to start fresh with a new course or person)
  const handleClearData = async () => {
    const confirmed = window.confirm(
      "Deseja limpar todos os dados locais para cadastrar um novo curso ou pessoa?",
    );
    if (!confirmed) return;

    try {
      if (isAuthenticated) {
        await fetch("/api/user/auth/logout", { method: "POST" });
      }
    } catch {
      // ignore network error on logout
    }
    if (typeof window !== "undefined") {
      localStorage.clear();
    }
    studentStore.reset();
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload clears all in-memory state
    window.location.href = "/";
  };

  // --- Name Editing Logic ---
  const handleStartNameEdit = () => {
    setTempName(studentInfo.name || "");
    setIsEditingName(true);
    setTimeout(() => {
      if (nameInputRef.current) nameInputRef.current.focus();
    }, 10);
  };

  const handleCancelNameEdit = () => {
    setIsEditingName(false);
    setTempName(studentInfo.name || "");
  };

  const handleSaveName = () => {
    studentStore.setStudentName(tempName);
    setIsEditingName(false);
  };

  return (
    <>
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
        <div className="flex items-center gap-3">
          {isEditingName ? (
            <div className="flex items-center gap-2">
              <input
                ref={nameInputRef}
                type="text"
                value={tempName}
                onChange={(e) => setTempName(e.target.value)}
                className="text-3xl font-bold text-foreground bg-background border border-border rounded px-2 py-1 focus:ring-2 focus:ring-primary outline-none max-w-[300px]"
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleSaveName();
                  if (e.key === "Escape") handleCancelNameEdit();
                }}
              />
              <Button variant="ghost" size="icon" onClick={handleSaveName}
                className="h-7 w-7 rounded-full text-green-600 hover:bg-green-100 hover:text-green-700"
                title="Salvar Nome">
                <Check className="w-5 h-5" />
              </Button>
              <Button variant="ghost" size="icon" onClick={handleCancelNameEdit}
                className="h-7 w-7 rounded-full text-red-600 hover:bg-red-100 hover:text-red-700"
                title="Cancelar">
                <X className="w-5 h-5" />
              </Button>
            </div>
          ) : (
            <div className="group flex items-center gap-3">
              <h1 className="text-3xl font-bold text-[#1E3A8A]">
                {studentInfo.name
                  ? `Bem-vindo, ${studentInfo.name}`
                  : "Meu Planejamento"}
              </h1>
              <Button variant="ghost" size="icon" onClick={handleStartNameEdit}
                className="opacity-0 group-hover:opacity-100 h-7 w-7 rounded-full"
                title="Editar Nome" aria-label="Editar Nome">
                <Edit2 className="w-4 h-4" />
              </Button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4">
          {saveSuccess && (
            <span className="text-green-500 text-sm">
              Alterações salvas com sucesso!
            </span>
          )}
          {saveError && (
            <span className="text-red-500 text-sm">{saveError}</span>
          )}

          {isAuthenticated ? (
            <>
              <Button onClick={handleSaveData} disabled={isSaving}>
                <Save className="w-4 h-4" />
                {isSaving ? `Salvando${".".repeat(savingDots)}` : "Salvar"}
              </Button>
              <ImportHistoryPopover studentInfo={studentInfo} studentStore={studentStore} />
              <Button
                variant="ghost"
                size="sm"
                onClick={handleClearData}
                className="text-xs text-muted-foreground hover:text-[#1E3A8A] hover:bg-muted/50"
                title="Limpar dados locais para começar um novo curso ou perfil"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Limpar dados
              </Button>
              <Button variant="ghost" onClick={handleLogout}
                className="text-red-500 hover:text-red-700 hover:bg-transparent">
                <LogOut className="w-4 h-4" />
                Sair
              </Button>
            </>
          ) : (
            <>

              <Button onClick={() => (window.location.href = "/register")}>
                <Save className="w-4 h-4" />
                Salvar Progresso (Registrar)
              </Button>
              <ImportHistoryPopover studentInfo={studentInfo} studentStore={studentStore} />
              <Button
                variant="ghost"
                size="sm"
                onClick={handleClearData}
                className="text-xs text-muted-foreground hover:text-[#1E3A8A] hover:bg-muted/50"
                title="Limpar dados locais para começar um novo curso ou perfil"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Limpar dados
              </Button>

              <Button variant="ghost" onClick={() => (window.location.href = "/login")}
                className="text-muted-foreground hover:text-foreground hover:bg-transparent">
                Entrar
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="mb-8">

        <div className="bg-card p-6 rounded-lg shadow-lg border border-border relative cursor-default">
          <div className="flex justify-between items-start mb-4">
            <h2 className="section-heading">
              Curso Atual
            </h2>
            {!isEditingDegree && (
              <Button variant="ghost" size="icon" onClick={() => setIsEditingDegree(true)}
                className="h-7 w-7 rounded-full" title="Alterar Curso">
                <Edit2 className="w-4 h-4" />
              </Button>
            )}
          </div>

          {isEditingDegree ? (
            <div className="animate-in fade-in zoom-in duration-200">
              <DegreeSelector
                label=""
                programs={degreePrograms}
                value={studentInfo.currentDegree}
                onChange={(id) => {
                  studentStore.setCurrentDegree(id);
                  setIsEditingDegree(false);
                }}
              />
              <div className="mt-2 flex justify-end">
                <Button variant="link" size="sm" onClick={() => setIsEditingDegree(false)}
                  className="h-auto p-0 text-red-500 hover:text-red-700">
                  Cancelar
                </Button>
              </div>
            </div>
          ) : (
            <>
              <p className="text-muted-foreground break-words">
                <ProgramLabel name={getDegreeName(studentInfo.currentDegree)} />
              </p>
              {currentCurriculum && (
                <div className="mt-4">
                  <h3 className="text-lg font-medium mb-2">Currículo</h3>
                  <p className="text-muted-foreground break-words">
                    {currentCurriculum.name}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Total de Fases: {currentCurriculum.totalPhases}
                  </p>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}
