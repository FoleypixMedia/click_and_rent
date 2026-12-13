"use server";

/**
 * Delete the signed-in user's own account.
 *
 * The auth user is removed with the service-role admin client, which cascades
 * the profile row and every session. The id comes from the verified session
 * cookie — never from the form — so one account can never delete another.
 * Because the user no longer exists afterwards, `scope: "local"` only needs to
 * drop the cookies; a failed sign-out must not stop the redirect.
 */
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isDeletionConfirmed } from "@/lib/account/delete-confirmation";

/**
 * Deletion only reports failures. A successful call redirects, so there is no
 * success state to render.
 */
export type DeleteAccountState =
  | {
      error: string;
      data: null;
      fieldErrors?: Record<string, string>;
    }
  | {
      error: string;
      data: null;
      fieldErrors?: Record<string, string>;
    };

export async function deleteAccount(
  _prevState: DeleteAccountState | null,
  formData: FormData,
): Promise<DeleteAccountState> {
  const confirmation = (formData.get("confirmation") as string) ?? "";

  const supabase = await createClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();

  if (userError || !userData.user?.email) {
    return {
      error: "You need to sign in again to delete your account.",
      data: null,
    };
  }

  const fieldErrors: Record<string, string> = {};

  if (!isDeletionConfirmed(userData.user.email, confirmation)) {
    fieldErrors.confirmation = "Type your account email to confirm deletion.";
    return {
      error: "Please fix the field marked below and try again.",
      data: null,
      fieldErrors,
    };
  }

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch (error) {
    console.error("Account deletion unavailable: admin client missing", error);
    return {
      error:
        "Account deletion is temporarily unavailable. Please contact support.",
      data: null,
    };
  }

  const { error: deleteError } = await admin.auth.admin.deleteUser(
    userData.user.id,
  );

  if (deleteError) {
    console.error("Account deletion failed", deleteError);
    return {
      error: "Unable to delete your account. Please try again.",
      data: null,
    };
  }

  try {
    const { error: signOutError } = await supabase.auth.signOut({
      scope: "local",
    });

    if (signOutError) {
      // Local scope removes the cookies before the network call, so this is
      // informational; the account is already gone either way.
      console.error(
        "Account deleted but local sign-out reported an error",
        signOutError,
      );
    }
  } catch (error) {
    // The account is already gone; any stale cookies fail to refresh and the
    // proxy returns the visitor to an anonymous state.
    console.error("Account deleted but local sign-out failed", error);
  }

  redirect("/");
}
