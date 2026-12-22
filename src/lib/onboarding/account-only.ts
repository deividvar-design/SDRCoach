import "server-only";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";

/** Signed in, but in no workspace yet. Visitors without a session cookie cost nothing. */
export async function hasAccountOnly(): Promise<boolean> {
  const demo = process.env.SDRCOACH_DEMO === "1";
  if (demo ? process.env.DEMO_NEW !== "1" : !(await cookies()).getAll().some((c) => c.name.startsWith("sb-"))) return false;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const id = data?.claims?.sub;
  if (!id) return false;
  const { data: membership, error } = await supabase.from("memberships").select("id").eq("user_id", id).limit(1).maybeSingle();
  return !error && !membership;
}
