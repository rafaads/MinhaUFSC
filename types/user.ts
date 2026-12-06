
export interface EncryptedUser {
  hashedUsername: string;
  hashedPassword: string;
  iv: string;
  encryptedData: string;
}
