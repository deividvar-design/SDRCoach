import "server-only";
import { randomBytes } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Challenge } from "@/types/database";
import type { BoardCall } from "./challenge-board";
import { newShareSlug } from "./share";

const DAY = 86_400_000;

/** A challenge costs a voice call per rep, so how many can be made is limited as tightly as the calls are. */
export const CREATE_LIMITS = { perIpPerDay: 3, perEmailPerDay: 3 };

export const boardPath = (c: Pick<Challenge, "board_token">) => `/challenge/board/${c.board_token}`;
export const teamPath = (c: Pick<Challenge, "slug">) => `/challenge/${c.slug}`;

export async function createChallenge(p: { team: string; email: string; domain: string | null; personal: boolean; ip: string | null }): Promise<Challenge | { error: string }> {
  const db = createAdminClient();
  const since = new Date(Date.now() - DAY).toISOString();
  const [byIp, byEmail] = await Promise.all([
    p.ip ? db.from("challenges").select("id", { count: "exact", head: true }).eq("ip", p.ip).gte("created_at", since) : { count: 0 },
    db.from("challenges").select("id", { count: "exact", head: true }).eq("email", p.email).gte("created_at", since),
  ]);
  if ((byIp.count ?? 0) >= CREATE_LIMITS.perIpPerDay || (byEmail.count ?? 0) >= CREATE_LIMITS.perEmailPerDay) return { error: "That's enough challenges for one day. Use one you already made, or come back tomorrow." };
  const { data, error } = await db
    .from("challenges")
    .insert({ slug: newShareSlug(), board_token: randomBytes(24).toString("hex"), team: p.team, email: p.email, domain: p.domain, personal_email: p.personal, ip: p.ip })
    .select("*")
    .single();
  return error || !data ? { error: "Something went wrong. Try again in a minute." } : data;
}

export async function challengeBySlug(slug: string): Promise<Challenge | null> {
  if (!/^[a-z0-9]{6,12}$/.test(slug)) return null;
  const { data } = await createAdminClient().from("challenges").select("*").eq("slug", slug).maybeSingle();
  return data ?? null;
}

export async function challengeByToken(token: string): Promise<Challenge | null> {
  if (!/^[0-9a-f]{48}$/.test(token)) return null;
  const { data } = await createAdminClient().from("challenges").select("*").eq("board_token", token).maybeSingle();
  return data ?? null;
}

/** Everyone who dialled through the link. Never the transcript or the caller's email: reps are told what is shared. */
export async function challengeCalls(id: string): Promise<BoardCall[]> {
  const { data } = await createAdminClient()
    .from("demo_calls")
    .select("id, challenge_name, status, error, duration_seconds, overall, score, outcome, created_at")
    .eq("challenge_id", id)
    .not("prompt_hash", "is", null)
    .order("created_at")
    .limit(100);
  return (data ?? []) as BoardCall[];
}

export async function challengeTeam(id: string): Promise<string | null> {
  const { data } = await createAdminClient().from("challenges").select("team").eq("id", id).maybeSingle();
  return data?.team ?? null;
}
