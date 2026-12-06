const ANON_ID_KEY = "myufsc-anon-id";

export function getAnonymousUserId(userId?: string | null): string {
  if (userId) return userId;
  if (typeof window === "undefined") return "anon-server";

  try {
    let id = localStorage.getItem(ANON_ID_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(ANON_ID_KEY, id);
    }
    return id;
  } catch {
    return crypto.randomUUID();
  }
}
