import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { TRIAL } from "./plans";

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const NUMBER = `(\\d+|${WORDS.join("|")})`;
/** Phrases that state the size of the trial. Copy spells it out by hand in many places, so this checks all of them. */
const CLAIMS = [new RegExp(`\\b${NUMBER} free calls\\b`, "gi"), new RegExp(`\\b${NUMBER}-call (?:team )?trial\\b`, "gi"), new RegExp(`\\b${NUMBER} calls (?:are free|over 14 days|over fourteen days|per workspace)\\b`, "gi")];

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.(tsx?|mdx?)$/.test(e.name) && !/\.test\./.test(e.name) ? [join(dir, e.name)] : []));
}

describe("the trial's size", () => {
  it("is the database default for a new workspace", () => {
    const sql = readdirSync("supabase/migrations").sort().map((f) => readFileSync(join("supabase/migrations", f), "utf8")).join("\n");
    const defaults = [...sql.matchAll(/trial_call_limit\s+(?:int|integer|smallint)[^,;]*?default\s+(\d+)|trial_call_limit\s+set\s+default\s+(\d+)/gi)].map((m) => Number(m[1] ?? m[2]));
    expect(defaults.at(-1)).toBe(TRIAL.calls);
  });
  it("is the same wherever we say it", () => {
    const wrong: string[] = [];
    let seen = 0;
    for (const f of [...files("src"), ...files("content")]) {
      const text = readFileSync(f, "utf8");
      for (const re of CLAIMS)
        for (const m of text.matchAll(re)) {
          seen += 1;
          const n = WORDS.includes(m[1]!.toLowerCase()) ? WORDS.indexOf(m[1]!.toLowerCase()) : Number(m[1]);
          if (n !== TRIAL.calls) wrong.push(`${f}: ${m[0]}`);
        }
    }
    expect(seen).toBeGreaterThan(10);
    expect(wrong).toEqual([]);
  });
  it("never asks for a work email, because any real address can start one", () => {
    const wrong = [...files("src/app"), ...files("content")].filter((f) => /trial[^.|]{0,60}\bwork email|calls over 14 days[^.|]{0,20}work email/i.test(readFileSync(f, "utf8")));
    expect(wrong).toEqual([]);
  });
});
