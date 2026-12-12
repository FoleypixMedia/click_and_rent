"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/**
 * Ends the current session and returns to the marketing site.
 *
 * `signOut()` clears the Supabase cookies through the server client; the
 * proxy then sees an anonymous request on the next navigation.
 */
export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
