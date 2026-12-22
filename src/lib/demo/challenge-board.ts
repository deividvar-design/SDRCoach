import { RUBRIC, RUBRIC_KEYS, reachedSkills, type RubricKey } from "@/lib/scoring/rubric";
import type { DemoCall, ScoreDimensions } from "@/types/database";

export type BoardCall = Pick<DemoCall, "id" | "challenge_name" | "status" | "error" | "duration_seconds" | "overall" | "score" | "outcome" | "created_at">;

export interface BoardRow {
  id: string;
  name: string;
  /** What to show instead of a score, or null once the call is scored. */
  note: string | null;
  seconds: number;
  overall: number | null;
  weakest: string | null;
  won: boolean;
}

/** The lowest of the skills the call reached. */
export function weakestSkill(d: ScoreDimensions): RubricKey | null {
  return reachedSkills(d).sort((a, b) => (d[a].score as number) - (d[b].score as number))[0] ?? null;
}

const scored = (c: BoardCall) => c.status === "scored" && c.score !== null;

/**
 * One row per rep, longest on the line first. A first try that dropped or was too short is replaced by the same
 * name's next one; two scored calls under one name stay two rows, because teams do have two Sams.
 */
export function boardRows(calls: BoardCall[]): BoardRow[] {
  const key = (c: BoardCall) => (c.challenge_name ?? "").trim().toLowerCase();
  const byTime = [...calls].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const kept = byTime.filter((c, i) => scored(c) || !byTime.slice(i + 1).some((later) => key(later) === key(c)));
  return kept
    .map((c) => {
      const weakest = scored(c) ? weakestSkill(c.score!.dimensions) : null;
      return {
        id: c.id,
        name: c.challenge_name?.trim() || "A rep",
        note: scored(c) ? null : c.status === "scored" ? "Too short to score" : c.status === "failed" ? "The call didn't connect" : c.status === "created" || c.status === "dialing" || c.status === "live" ? "On the phone now" : "Being scored",
        seconds: scored(c) ? (c.duration_seconds ?? 0) : 0,
        overall: scored(c) ? Number(c.overall ?? 0) : null,
        weakest: weakest ? RUBRIC[weakest].label : null,
        won: scored(c) && (c.outcome === "meeting_booked" || c.outcome === "callback"),
      };
    })
    .sort((a, b) => Number(b.overall !== null) - Number(a.overall !== null) || b.seconds - a.seconds);
}

/** Calls needed before the board names one thing the whole team should work on. */
export const TEAM_MIN_SCORED = 3;

/** The skill the team scored lowest on, over the calls that reached it. Null until enough people have called. */
export function teamWeakest(calls: BoardCall[]): { label: string; avg: number } | null {
  const done = calls.filter(scored);
  if (done.length < TEAM_MIN_SCORED) return null;
  const avgs = RUBRIC_KEYS.map((k) => {
    const vals = done.map((c) => c.score!.dimensions[k].score).filter((v) => v != null);
    // A skill only one or two people got to says nothing about the team.
    return { label: RUBRIC[k].label as string, avg: vals.length >= TEAM_MIN_SCORED ? vals.reduce((a, b) => a + b, 0) / vals.length : null };
  }).filter((x): x is { label: string; avg: number } => x.avg !== null);
  return avgs.sort((a, b) => a.avg - b.avg)[0] ?? null;
}
