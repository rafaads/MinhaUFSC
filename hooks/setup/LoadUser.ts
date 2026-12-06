import { useState, useCallback, useEffect, useRef } from "react";
import {
  decryptStudentData,
  encryptWithKey,
  hashString,
  deriveEncryptionKey,
} from "@/crypto/client/crypto";
import type { StudentInfo } from "@/types/student-plan";

interface UseEncryptedDataProps {
  onSaveError?: (error: any) => void;
  onLoadError?: (error: any) => void;
}

interface AuthInfo {
  hashedUsername: string;
  hashedPassword: string;
}

export default function useEncryptedData({
  onSaveError,
  onLoadError,
}: UseEncryptedDataProps = {}) {
  const [studentData, setStudentData] = useState<StudentInfo | null>(null);
  const [salt, setSalt] = useState<string | null>(null);
  const [password, setPassword] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [authInfo, setAuthInfo] = useState<AuthInfo | null>(null);

  const derivedKeyCache = useRef<{ hashedPwd: string; key: string } | null>(null);

  const lastSavedRef = useRef<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const storedPassword = localStorage.getItem("enc_pwd");
      if (storedPassword) {

        setPassword(storedPassword);
      }
    }
  }, []);

  useEffect(() => {
    if (!password) return;
    const warm = () => {
      const hashedPwd = hashString(password);
      if (!derivedKeyCache.current || derivedKeyCache.current.hashedPwd !== hashedPwd) {
        derivedKeyCache.current = { hashedPwd, key: deriveEncryptionKey(hashedPwd) };
      }
    };
    if (typeof window !== "undefined" && "requestIdleCallback" in window) {
      const id = (window as any).requestIdleCallback(warm, { timeout: 4000 });
      return () => (window as any).cancelIdleCallback(id);
    } else {
      const id = setTimeout(warm, 1500);
      return () => clearTimeout(id);
    }
  }, [password]);

  const decryptData = useCallback(
    (encryptedData: any, iv: any, password: string) => {
      try {
        const decrypted = decryptStudentData(password, iv, encryptedData);

        setStudentData(decrypted);
        setPassword(password);

        lastSavedRef.current = JSON.stringify(decrypted);

        if (typeof window !== "undefined") {
          localStorage.setItem("enc_pwd", password);
        }

        return decrypted;
      } catch (error) {
        if (onLoadError) {
          console.log("hey");
          onLoadError(error);
        } else {
          console.error("Failed to decrypt data:", error);
        }
        return null;
      }
    },
    [onLoadError],
  );

  const login = useCallback(
    async (username: string, password: string) => {
      setIsLoading(true);

      let hUsername = hashString(username);
      let hPassword = hashString(password);

      try {
        const response = await fetch("/api/user/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ hUsername, hPassword }),
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Login failed");
        }

        if (data.success && data.encryptedData) {
          setAuthInfo({
            hashedUsername: data.hashedUsername,
            hashedPassword: data.hashedPassword,
          });

          const hashedPassword = hashString(password);
          const decrypted = decryptData(
            data.encryptedData,
            data.iv,
            hashedPassword,
          );

          if (typeof window !== "undefined") {
            localStorage.setItem("enc_pwd", password);
          }

          return { success: true, data: decrypted, hashedUsername: data.hashedUsername };
        }

        return { success: true, data: null };
      } catch (error) {
        if (onLoadError) {
          onLoadError(error);
        } else {
          console.error("Login failed:", error);
        }
        return { success: false, error };
      } finally {
        setIsLoading(false);
      }
    },
    [decryptData, onLoadError],
  );

  const saveData = useCallback(
    async (dataToSave: StudentInfo) => {
      if (!password || !dataToSave) {
        console.error("Cannot save: missing password or data");
        return false;
      }

      const dataStr = JSON.stringify(dataToSave);
      if (lastSavedRef.current === dataStr) return true;

      setIsLoading(true);
      setStudentData(dataToSave);

      try {
        const hashedPwd = hashString(password);
        if (!derivedKeyCache.current || derivedKeyCache.current.hashedPwd !== hashedPwd) {
          derivedKeyCache.current = { hashedPwd, key: deriveEncryptionKey(hashedPwd) };
        }
        const encrypted = encryptWithKey(dataToSave, derivedKeyCache.current.key);

        const response = await fetch("/api/user/update", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            iv: encrypted.iv,
            encryptedData: encrypted.encryptedData,
          }),
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.error || "Failed to save encrypted data");
        }

        lastSavedRef.current = dataStr;
        return true;
      } catch (error) {
        if (onSaveError) {
          onSaveError(error);
        } else {
          console.error("Failed to save encrypted data:", error);
        }
        return false;
      } finally {
        setIsLoading(false);
      }
    },
    [password, onSaveError],
  );

  const initializeAuthInfo = useCallback(async () => {
    setIsLoading(true);

    try {
      const response = await fetch("/api/user/auth-info", {
        method: "GET",
        headers: { "Content-Type": "application/json" },
      });

      if (!response.ok) {
        throw new Error("Failed to fetch auth info");
      }

      const data = await response.json();

      if (data.hashedUsername && data.hashedPassword) {
        setAuthInfo({
          hashedUsername: data.hashedUsername,
          hashedPassword: data.hashedPassword,
        });

        return true;
      }

      return false;
    } catch (error) {
      console.error("Failed to initialize auth info:", error);
      return false;
    } finally {
      setIsLoading(false);
    }
  }, []);

  return {
    studentData,
    salt,
    isLoading,
    authInfo,
    login,
    decryptData,
    saveData,
    setAuthInfo,
    initializeAuthInfo,
    updateStudentData: (newData: StudentInfo) => {
      setStudentData(newData);
      return saveData(newData);
    },
  };
}
