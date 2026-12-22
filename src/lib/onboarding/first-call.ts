import { PRACTICE_PERSONAS } from "@/content/practice-personas";

/** The friendly prospect every new workspace calls first. */
export const FIRST_PROSPECT = PRACTICE_PERSONAS[0];
export const FIRST_NAME = FIRST_PROSPECT.name.split(" ")[0]!;

const BUILT_IN = new Set<string>(PRACTICE_PERSONAS.map((p) => p.name));

/** The buyer drafted from their website, as opposed to the six prospects everyone gets. */
export function ownBuyer<T extends { name: string }>(targets: T[]): T | null {
  return targets.find((t) => !BUILT_IN.has(t.name)) ?? null;
}
