import { describe, expect, it } from "vitest";
import { progressLine } from "./upgrade-moment";

describe("upgrade moment", () => {
  it("shows the climb when there is one", () => {
    expect(progressLine({ calls: 3, firstAvg: 3.1, lastAvg: 4.4 })).toBe("From 3.1 to 4.4 in 3 calls.");
  });
  it("claims no progress when scores fell, stood still or can't be compared", () => {
    for (const [firstAvg, lastAvg] of [[4, 3], [4, 4], [null, 5]] as [number | null, number][]) expect(progressLine({ calls: 4, firstAvg, lastAvg })).toBe("4 scored calls in. The next ones are where it sticks.");
  });
});
