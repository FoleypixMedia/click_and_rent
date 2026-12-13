/** View-model helpers for the admin Users page. */

export type Role = "customer" | "admin";

export type DirectoryProfile = {
  id: string;
  full_name: string | null;
  phone: string | null;
  role: string | null;
  created_at: string | null;
};

export type DirectoryAuthUser = {
  id: string;
  email?: string | null;
};

export type UserRow = {
  id: string;
  fullName: string;
  email: string | null;
  role: Role;
  joinedAt: string | null;
};

/**
 * Merges the profiles rows with the auth users that carry the email, since
 * profiles deliberately do not store it. Rows are kept in the order the
 * profiles query returned and remain visible even if their auth record is
 * missing.
 */
export function buildUserRows(
  profiles: DirectoryProfile[],
  authUsers: DirectoryAuthUser[],
): UserRow[] {
  const emailById = new Map(
    authUsers.map((user) => [user.id, user.email ?? null]),
  );

  return profiles.map((profile) => {
    const email = emailById.get(profile.id) ?? null;

    return {
      id: profile.id,
      fullName:
        profile.full_name?.trim() || email?.split("@")[0] || "Unnamed user",
      email,
      role: profile.role === "admin" ? "admin" : "customer",
      joinedAt: profile.created_at,
    };
  });
}
