import { describe, expect, it } from "vitest";
import { boardRows, teamWeakest, weakestSkill, type BoardCall } from "./challenge-board";

const dims = (o: number, r: number, d: number | null, h: number, v: number | null, c: number | null) => Object.fromEntries([["opener", o], ["reason_for_call", r], ["discovery", d], ["objection_handling", h], ["value_prop", v], ["close", c]].map(([k, score]) => [k, { score, rationale: "" }])) as never;
let n = 0;
const call = (over: Partial<BoardCall> = {}): BoardCall => ({ id: `c${++n}`, challenge_name: "Sam", status: "scored", error: null, duration_seconds: 60, overall: 3, outcome: "rejected", created_at: `2026-12-22T09:${String(n).padStart(2, "0")}:00Z`, score: { dimensions: dims(4, 2, null, 3, null, null), strengths: [], improvements: [], coach_summary: "" }, ...over });

describe("challenge board", () => {
  it("ranks by time and names each rep's weakest reached skill", () => {
    const rows = boardRows([call({ challenge_name: "Ana", duration_seconds: 40 }), call({ challenge_name: "Bo", duration_seconds: 95 })]);
    expect(rows.map((r) => r.name)).toEqual(["Bo", "Ana"]);
    expect(rows[0]!.weakest).toBe("Reason for call");
  });
  it("replaces a failed or too-short first try with the retry, but keeps two scored Sams", () => {
    const rows = boardRows([call({ score: null, error: "too short" }), call({ status: "failed", score: null }), call({ challenge_name: "sam " }), call()]);
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.overall !== null)).toBe(true);
  });
  it("shows unfinished calls last, without a score", () => {
    const rows = boardRows([call({ challenge_name: "Cy", status: "scoring", score: null, overall: null }), call({ challenge_name: "Di", duration_seconds: 5 })]);
    expect(rows.map((r) => [r.name, r.note])).toEqual([["Di", null], ["Cy", "Being scored"]]);
  });
  it("names a team weakness only once three people reached that skill", () => {
    expect(teamWeakest([call(), call()])).toBeNull();
    expect(teamWeakest([call(), call(), call({ score: { dimensions: dims(4, 2, 0, 3, null, null), strengths: [], improvements: [], coach_summary: "" } })])).toEqual({ label: "Reason for call", avg: 2 });
  });
  it("has no weakest skill when nothing was reached", () => {
    expect(weakestSkill(dims(null as never, null as never, null, null as never, null, null))).toBeNull();
  });
});
