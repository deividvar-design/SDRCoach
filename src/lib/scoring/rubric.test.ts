import { describe, expect, it } from "vitest";
import { reachedSkills, RUBRIC_KEYS, RUBRIC_WEIGHTS, SHORT_CALL_CAP, weightedOverall } from "./rubric";

describe("rubric", () => {
  it("weights sum to one", () => {
    const sum = RUBRIC_KEYS.reduce((a, k) => a + RUBRIC_WEIGHTS[k], 0);
    expect(Math.round(sum * 1000) / 1000).toBe(1);
  });
  it("weighted overall of all 8s is 8", () => {
    const d = Object.fromEntries(RUBRIC_KEYS.map((k) => [k, { score: 8 }])) as Record<(typeof RUBRIC_KEYS)[number], { score: number }>;
    expect(weightedOverall(d)).toBe(8);
  });
  it("close and reason for call move the overall more than value prop", () => {
    const base = Object.fromEntries(RUBRIC_KEYS.map((k) => [k, { score: 5 }])) as Record<(typeof RUBRIC_KEYS)[number], { score: number }>;
    const a = weightedOverall({ ...base, close: { score: 10 } });
    const b = weightedOverall({ ...base, value_prop: { score: 10 } });
    expect(a).toBeGreaterThan(b);
  });
  const only = (scores: Partial<Record<(typeof RUBRIC_KEYS)[number], number>>) =>
    Object.fromEntries(RUBRIC_KEYS.map((k) => [k, { score: scores[k] ?? null }])) as Record<(typeof RUBRIC_KEYS)[number], { score: number | null }>;
  it("leaves out skills the call never reached", () => {
    const d = only({ opener: 4, reason_for_call: 4, objection_handling: 4 });
    expect(reachedSkills(d)).toHaveLength(3);
    expect(weightedOverall(d)).toBe(4);
  });
  it("still counts a zero", () => {
    expect(weightedOverall(only({ opener: 4, reason_for_call: 0, objection_handling: 4 }))).toBeLessThan(4);
  });
  it("caps a call that barely got going, and only that", () => {
    expect(weightedOverall(only({ opener: 9, reason_for_call: 9, objection_handling: 9 }))).toBe(SHORT_CALL_CAP);
    expect(weightedOverall(only({ opener: 9, reason_for_call: 9, objection_handling: 9, discovery: 9 }))).toBe(9);
  });
  it("never divides by nothing", () => {
    expect(weightedOverall(only({}))).toBe(0);
  });
});
