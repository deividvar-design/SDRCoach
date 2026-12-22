/**
 * How long people last with Karen, from the 116 public calls the coach had scored by 22 December 2026 (seconds:
 * quartiles 35, 57 and 92, nine in ten under 154). Real numbers, so the comparison on the result page is one we can
 * stand behind. Refresh them when there are a few hundred more calls.
 */
export const KAREN_SECONDS = { p25: 35, p50: 57, p75: 92, p90: 154 } as const;

/** One honest line on how this call compares. It never tells a short call that it did well. */
export function comparedToOthers(seconds: number | null | undefined): string {
  const s = seconds ?? 0;
  if (s >= KAREN_SECONDS.p90) return "Nine in ten people who call her don't make it this far.";
  if (s >= KAREN_SECONDS.p75) return "Three in four people who call her don't make it this far.";
  if (s >= KAREN_SECONDS.p50) return "That's longer than most people who call her.";
  return "Most people last about a minute. She's the hardest prospect we have.";
}
