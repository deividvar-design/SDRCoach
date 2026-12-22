import type { RepStats } from "@/content/trial-growth";

/** Scored calls before the report mentions a plan: enough to have seen it work. */
export const UPGRADE_AFTER_CALLS = 3;

/** Claims progress only when the scores show it. */
export function progressLine(s: Pick<RepStats, "calls" | "firstAvg" | "lastAvg">) {
  if (s.firstAvg !== null && s.lastAvg !== null && s.lastAvg > s.firstAvg) return `From ${s.firstAvg.toFixed(1)} to ${s.lastAvg.toFixed(1)} in ${s.calls} calls.`;
  return `${s.calls} scored calls in. The next ones are where it sticks.`;
}
