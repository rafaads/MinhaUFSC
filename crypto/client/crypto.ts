import CryptoJS from "crypto-js";
import type { StudentInfo } from "@/types/student-plan";

export function hashString(str: string): string {
  const sha256Hash = CryptoJS.SHA256(str).toString();
  const genSalt = CryptoJS.SHA256(sha256Hash + "MyUFSC rocks!")
    .toString()
    .substring(0, 22);

  const fixedSalt = "$2b$10$" + genSalt;
  const hash = CryptoJS.HmacSHA256(sha256Hash, fixedSalt).toString();

  return Buffer.from(hash).toString("hex");
}

export function deriveEncryptionKey(hash_password: string): string {
  const genSalt = CryptoJS.SHA256(hash_password + "MyUFSC rocks!")
    .toString()
    .substring(0, 22);

  const fixedSalt = "$2b$10$" + genSalt;

  return CryptoJS.PBKDF2(hash_password, fixedSalt, {
    keySize: 256 / 32,
    iterations: 10000,
    hasher: CryptoJS.algo.SHA256,
  }).toString();
}

export function decryptStudentData(
  password: string,
  iv: string,
  encryptedData: string,
): StudentInfo {

  const key = deriveEncryptionKey(password);

  const decrypted = CryptoJS.AES.decrypt(encryptedData, key, {
    iv: CryptoJS.enc.Hex.parse(iv),
    mode: CryptoJS.mode.CBC,
    padding: CryptoJS.pad.Pkcs7,
  });

  const decryptedString = decrypted.toString(CryptoJS.enc.Utf8);
  return JSON.parse(decryptedString);
}

export function encryptWithKey(
  studentData: StudentInfo,
  derivedKey: string,
): { iv: string; encryptedData: string } {
  const iv = CryptoJS.lib.WordArray.random(16);
  const encrypted = CryptoJS.AES.encrypt(JSON.stringify(studentData), derivedKey, {
    iv,
    mode: CryptoJS.mode.CBC,
    padding: CryptoJS.pad.Pkcs7,
  });
  return { iv: iv.toString(), encryptedData: encrypted.toString() };
}

export function encryptStudentData(
  studentData: StudentInfo,
  password: string,
): {
  iv: string;
  encryptedData: string;
} {

  if (!password || typeof password !== "string" || password.length === 0) {
    throw new Error("Invalid password provided for encryption");
  }

  const key = deriveEncryptionKey(password);

  const dataString = JSON.stringify(studentData);

  const iv = CryptoJS.lib.WordArray.random(16);

  const encrypted = CryptoJS.AES.encrypt(dataString, key, {
    iv: iv,
    mode: CryptoJS.mode.CBC,
    padding: CryptoJS.pad.Pkcs7,
  });

  return {
    iv: iv.toString(),
    encryptedData: encrypted.toString(),
  };
}
