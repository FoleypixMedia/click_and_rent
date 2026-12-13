"use server";

/**
 * Admin-only role changes.
 *
 * The guard proves the caller is an admin, then the write goes through the
 * service-role client because `authenticated` deliberately has no UPDATE grant
 * on `profiles.role` (see the profiles migration). The DB trigger mirrors the
 * new role into `auth.users.raw_app_meta_data`, so the next JWT agrees.
 */
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";

export type UpdateRoleState =
  | { error: null; data: { userId: string; role: "customer" | "admin" } }
  | { error: string; data: null };

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function updateUserRole(
  _prevState: UpdateRoleState | null,
  formData: FormData,
): Promise<UpdateRoleState> {
  const admin = await requireAdmin();

  const userId = ((formData.get("userId") as string) ?? "").trim();
  const role = formData.get("role");

  if (!userId || !UUID_PATTERN.test(userId)) {
    return { error: "Choose a valid user.", data: null };
  }

  if (role !== "admin" && role !== "customer") {
    return { error: "Choose a valid role.", data: null };
  }

  if (userId === admin.id) {
    return { error: "You cannot change your own role.", data: null };
  }

  let service: ReturnType<typeof createAdminClient>;
  try {
    service = createAdminClient();
  } catch (error) {
    console.error("Role change unavailable: admin client missing", error);
    return {
      error: "Role changes are temporarily unavailable. Please try again.",
      data: null,
    };
  }

  const { data, error } = await service
    .from("profiles")
    .update({ role })
    .eq("id", userId)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Role change failed", error);
    return { error: "Unable to update the role. Please try again.", data: null };
  }

  if (!data) {
    return { error: "That user no longer exists.", data: null };
  }

  revalidatePath("/admin/users");

  return { error: null, data: { userId, role } };
}
