import { QueryResult } from "pg";
import { EncryptedUser } from "@/types/user";
import { executeQuery } from "@/database/ready";

export async function getUserByHashedUsername(
  hashedUsername: string,
): Promise<EncryptedUser | null> {
  const result = await executeQuery(
    'SELECT "hashedUsername", "hashedPassword", iv, "encryptedData" FROM users WHERE "hashedUsername" = $1',
    [hashedUsername],
  );

  return result.rows.length > 0 ? (result.rows[0] as EncryptedUser) : null;
}

export async function createUser(
  userData: EncryptedUser,
): Promise<EncryptedUser> {
  const { hashedUsername, hashedPassword, iv, encryptedData } = userData;

  const result = await executeQuery(
    `INSERT INTO users ("hashedUsername", "hashedPassword", iv, "encryptedData")
     VALUES ($1, $2, $3, $4)
     RETURNING "hashedUsername", "hashedPassword", iv, "encryptedData"`,

    [hashedUsername, hashedPassword, iv, encryptedData],
  );

  if (result.rows.length === 0) {
    throw new Error("Failed to create user");
  }
  return result.rows[0] as EncryptedUser;
}

interface UserUpdates {
  hashedPassword?: string;
  iv?: string;
  encryptedData?: string;
}

export async function updateUser(
  hashedUsername: string,
  updates: UserUpdates,
): Promise<EncryptedUser | null> {
  const validFields = ["hashedPassword", "iv", "encryptedData"];
  const setValues: string[] = [];

  const queryParams: any[] = [hashedUsername];

  Object.keys(updates).forEach((key) => {
    const updateValue = updates[key as keyof UserUpdates];
    if (validFields.includes(key) && updateValue !== undefined) {

      queryParams.push(updateValue);

      setValues.push(`"${key}" = $${queryParams.length}`);
    }
  });

  if (setValues.length === 0) {

    console.warn(
      "updateUser called with no valid fields to update for user:",
      hashedUsername,
    );

    throw new Error("No valid fields to update provided");
  }

  const query = `
    UPDATE users
    SET ${setValues.join(", ")}
    WHERE "hashedUsername" = $1
    RETURNING "hashedUsername", "hashedPassword", iv, "encryptedData"
  `;

  const result = await executeQuery(query, queryParams);
  return result.rows.length > 0 ? (result.rows[0] as EncryptedUser) : null;
}
