"use server";

/**
 * Account server actions: profile edits and password changes.
 *
 * `public.profiles` is the source of truth (GLOSSARY), and RLS lets an owner
 * update `full_name` and `phone` only — never `role`. The header greeting reads
 * `user_metadata` from the JWT, so profile edits mirror the same values into
 * auth metadata and refresh the session, keeping both copies in step without
 * requiring a new sign-in.
 */
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type UpdateProfileState =
  | { error: null; data: { fullName: string; phone: string | null } }
  | { error: string; data: null };

export type ChangePasswordState =
  | { error: null; data: { othersSignedOut: boolean } }
  | { error: string; data: null };

const PHONE_PATTERN = /^[0-9+()\-.\s]+$/;

export async function updateProfile(
  _prevState: UpdateProfileState | null,
  formData: FormData,
): Promise<UpdateProfileState> {
  const fullName = ((formData.get("fullName") as string) ?? "").trim();
  const phoneInput = ((formData.get("phone") as string) ?? "").trim();
  const phone = phoneInput === "" ? null : phoneInput;

  if (!fullName) {
    return { error: "Full name is required.", data: null };
  }

  if (fullName.length > 120) {
    return { error: "Full name must be 120 characters or fewer.", data: null };
  }

  if (
    phone &&
    (phone.length < 6 || phone.length > 32 || !PHONE_PATTERN.test(phone))
  ) {
    return { error: "Please enter a valid phone number.", data: null };
  }

  const supabase = await createClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();

  if (userError || !userData.user) {
    return {
      error: "You need to sign in again to update your profile.",
      data: null,
    };
  }

  const { error: profileError } = await supabase
    .from("profiles")
    .update({ full_name: fullName, phone })
    .eq("id", userData.user.id);

  if (profileError) {
    return { error: "Unable to save your profile. Please try again.", data: null };
  }

  // Best-effort: the profile row is already saved, so a metadata failure must
  // not fail the request. It only affects the cached display name until the
  // next token refresh.
  try {
    const { error: metadataError } = await supabase.auth.updateUser({
      data: { full_name: fullName, phone: phone ?? "" },
    });

    if (metadataError) {
      console.error(
        "Profile saved but auth metadata update failed",
        metadataError,
      );
    } else {
      await supabase.auth.refreshSession();
    }
  } catch (error) {
    console.error("Profile saved but auth metadata refresh failed", error);
  }

  revalidatePath("/account");

  return { error: null, data: { fullName, phone } };
}

/**
 * Change the signed-in user's password.
 *
 * Per ADR-0001 we re-authenticate with the current password before setting the
 * new one, then sign out every other session. The current session survives
 * because re-authentication issues a fresh one.
 */
export async function changePassword(
  _prevState: ChangePasswordState | null,
  formData: FormData,
): Promise<ChangePasswordState> {
  const currentPassword = (formData.get("currentPassword") as string) ?? "";
  const newPassword = (formData.get("newPassword") as string) ?? "";
  const confirmPassword = (formData.get("confirmPassword") as string) ?? "";

  if (!currentPassword) {
    return { error: "Enter your current password.", data: null };
  }

  if (newPassword.length < 8) {
    return {
      error: "New password must be at least 8 characters.",
      data: null,
    };
  }

  if (newPassword !== confirmPassword) {
    return {
      error: "New password and confirmation do not match.",
      data: null,
    };
  }

  if (newPassword === currentPassword) {
    return {
      error: "New password must be different from your current password.",
      data: null,
    };
  }

  const supabase = await createClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();

  if (userError || !userData.user?.email) {
    return {
      error: "You need to sign in again to change your password.",
      data: null,
    };
  }

  // Re-authenticate before changing the password (ADR-0001).
  const { error: reauthError } = await supabase.auth.signInWithPassword({
    email: userData.user.email,
    password: currentPassword,
  });

  if (reauthError) {
    if (reauthError.status === 429) {
      return {
        error: "Too many attempts. Please wait a moment and try again.",
        data: null,
      };
    }
    return { error: "Current password is incorrect.", data: null };
  }

  const { data, error } = await supabase.auth.updateUser({
    password: newPassword,
  });

  if (error || !data.user) {
    const message = (error?.message ?? "").toLowerCase();
    if (
      error?.code === "same_password" ||
      message.includes("different from the old password")
    ) {
      return {
        error: "New password must be different from your current password.",
        data: null,
      };
    }
    if (error?.code === "weak_password") {
      return {
        error: "Please choose a stronger password (at least 8 characters).",
        data: null,
      };
    }
    return {
      error: "Unable to change your password. Please try again.",
      data: null,
    };
  }

  // Keep the current session but end every other device. A failed sign-out
  // must not fail the password change, but the UI must not claim sessions were
  // ended when they weren't.
  let othersSignedOut = true;
  try {
    const { error: signOutError } = await supabase.auth.signOut({
      scope: "others",
    });
    othersSignedOut = !signOutError;
  } catch {
    othersSignedOut = false;
  }

  return { error: null, data: { othersSignedOut } };
}
