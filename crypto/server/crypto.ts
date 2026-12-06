import CryptoJS from "crypto-js";
import bcrypt from "bcryptjs";

export function generateSalt(): string {
  return CryptoJS.lib.WordArray.random(16).toString();
}

function legacyHashUsername(username: string): string {

  const sha256Hash = CryptoJS.SHA256(username).toString();

  const genSalt = CryptoJS.SHA256(sha256Hash + "FIXED_SALT_STRING")
    .toString()
    .substring(0, 22);

  const fixedSalt = "$2b$10$" + genSalt;
  const hash = bcrypt.hashSync(sha256Hash, fixedSalt);

  return Buffer.from(hash).toString("hex");
}

export function hashUsername(username: string): string {

  const cache: Map<string, string> = ((global as any)._usernameHashCache ??= new Map());
  if (cache.has(username)) return cache.get(username)!;

  const legacyHash = legacyHashUsername(username);

  const enhancedHash = CryptoJS.PBKDF2(legacyHash, "MyUFSC_V2_PEPPER", {
    keySize: 256 / 32,
    iterations: 9999,
    hasher: CryptoJS.algo.SHA256
  }).toString(CryptoJS.enc.Hex);

  cache.set(username, enhancedHash);
  return enhancedHash;
}

export function encryptData(
  data: any,
  key: string,
): {
  encryptedData: string;
  iv: string;
} {

  const dataString = typeof data === "string" ? data : JSON.stringify(data);

  const iv = CryptoJS.lib.WordArray.random(16);

  const encrypted = CryptoJS.AES.encrypt(dataString, key, {
    iv: iv,
    mode: CryptoJS.mode.CBC,
    padding: CryptoJS.pad.Pkcs7,
  });

  return {
    encryptedData: encrypted.toString(),
    iv: iv.toString(),
  };
}

export function decryptData(
  encryptedData: string,
  iv: string,
  key: string,
  asJson = true,
): any {

  const decrypted = CryptoJS.AES.decrypt(encryptedData, key, {
    iv: CryptoJS.enc.Hex.parse(iv),
    mode: CryptoJS.mode.CBC,
    padding: CryptoJS.pad.Pkcs7,
  });

  const decryptedString = decrypted.toString(CryptoJS.enc.Utf8);

  return asJson ? JSON.parse(decryptedString) : decryptedString;
}
