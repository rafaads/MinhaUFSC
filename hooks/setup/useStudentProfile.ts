import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import type { StudentInfo } from "@/types/student-plan";
import { decryptStudentData, hashString } from "@/crypto/client/crypto";
import { useStudentStore } from "@/lib/student-store";
import { parseCourses } from "@/parsers/curriculum-parser";
import { primeScheduleCache } from "@/app/api/schedule/client";

export interface UseStudentProfileResult {
  studentInfo: StudentInfo | null;
  setStudentInfo: React.Dispatch<React.SetStateAction<StudentInfo | null>>;
  isProfileLoading: boolean;
}

interface UseStudentProfileProps {
  storeStudentInfo: StudentInfo | null;
  userId?: string | null;
  setStoreStudentInfo?: (info: StudentInfo) => void;
  authCheckCompleted?: boolean;
}

export function useStudentProfile({
  storeStudentInfo,
  userId,
  setStoreStudentInfo,
  authCheckCompleted = true,
}: UseStudentProfileProps): UseStudentProfileResult {
  const router = useRouter();

  const [studentInfo, setStudentInfo] = useState<StudentInfo | null>(storeStudentInfo);
  const [isProfileLoading, setIsProfileLoading] = useState(storeStudentInfo === null);
  const prevStoreStudentInfoRef = useRef<StudentInfo | null>(storeStudentInfo);

  useEffect(() => {

    if (!storeStudentInfo && !studentInfo && userId && setStoreStudentInfo) {

      setIsProfileLoading(true);

      const loadData = async () => {
        try {

          const pwd = typeof window !== 'undefined' ? localStorage.getItem("enc_pwd") : null;
          if (!pwd) {
            console.error("No encryption key found. Redirecting to login.");
            router.push("/login");
            return;
          }

          const response = await fetch(`/api/user/profile/${userId}`);
          if (response.ok) {
            const encryptedResponse = await response.json();

            // Handle Prefetched Data
            if (encryptedResponse.prefetched) {
              const { curriculums, schedules } = encryptedResponse.prefetched;

              // Hydrate Curriculum Cache
              if (curriculums) {
                const { cacheCurriculum } = useStudentStore.getState();
                Object.entries(curriculums).forEach(([degreeId, curr]: [string, any]) => {
                  if (curr && curr.courses) {
                    cacheCurriculum(degreeId, { ...curr, courses: parseCourses(curr.courses) });
                  }
                });
              }

              // Hydrate Schedule Cache. Each value is the SAME envelope
              // /api/schedule returns — `{ fetchedSemester, availableSemesters,

              if (schedules) {
                Object.entries(schedules).forEach(([degreeId, scheduleData]: [string, any]) => {
                  primeScheduleCache(degreeId, undefined, scheduleData);
                });
              }
            }

            try {
              const hashedPwd = hashString(pwd);
              const decryptedData = decryptStudentData(hashedPwd, encryptedResponse.iv, encryptedResponse.encryptedData);

              if (decryptedData) {
                setStoreStudentInfo(decryptedData);
              } else {
                console.error("Decryption failed (returned null).");
                router.push("/login");
              }
            } catch (decryptError) {
              console.error("Decryption error:", decryptError);
              router.push("/login");
            }
          } else {
            setIsProfileLoading(false);

            if (response.status === 404) {

            }
          }
        } catch (error) {
          setIsProfileLoading(false);
        }
      }

      loadData();
    }

    else if (storeStudentInfo) {
      setStudentInfo(storeStudentInfo);
      if (isProfileLoading) setIsProfileLoading(false);
    }

    else if (!storeStudentInfo && prevStoreStudentInfoRef.current) {
      setStudentInfo(null);
      setIsProfileLoading(false);
    }

    else if (!storeStudentInfo && !prevStoreStudentInfoRef.current) {

      if (!userId && isProfileLoading && authCheckCompleted) setIsProfileLoading(false);
    }

    prevStoreStudentInfoRef.current = storeStudentInfo;

  }, [storeStudentInfo, isProfileLoading, userId, setStoreStudentInfo, authCheckCompleted]);

  return { studentInfo, setStudentInfo, isProfileLoading };
}
