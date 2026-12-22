import { describe, expect, it } from "vitest";
import { comparedToOthers } from "./benchmark";

describe("comparedToOthers", () => {
  it("steps up at each quartile and never flatters a short call", () => {
    expect(comparedToOthers(170)).toMatch(/^Nine in ten/);
    expect(comparedToOthers(154)).toMatch(/^Nine in ten/);
    expect(comparedToOthers(100)).toMatch(/^Three in four/);
    expect(comparedToOthers(57)).toMatch(/longer than most/);
    expect(comparedToOthers(56)).toMatch(/^Most people last about a minute/);
    expect(comparedToOthers(null)).toMatch(/^Most people last about a minute/);
  });
});
