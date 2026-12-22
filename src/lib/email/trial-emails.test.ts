import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { templates } from "./templates";

const p = { firstName: "Sam", orgName: "Brightline" };
const source = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("trial emails", () => {
  it("offers 20% off in the last email, with its end date", () => {
    const mail = templates.trialGoodbye({ ...p, until: "30 Jan 2027" });
    for (const body of [mail.text, mail.html]) expect(body).toMatch(/20% off for your first three months until 30 Jan 2027/);
    expect(mail.replyTo).toBeTruthy();
  });

  it("leaves the discount out for founding partners", () => {
    const mail = templates.trialGoodbye({ ...p, until: null });
    expect(mail.text + mail.html).not.toMatch(/20%/);
    expect(mail.text).toMatch(/what|why/i);
  });

  // Five at most. A new one replaces an old one: see "Trial emails" in docs/ARCHITECTURE.md.
  it("sends only the agreed kinds from the daily job", () => {
    const job = source("src/app/api/cron/lifecycle/route.ts");
    const kinds = [...job.matchAll(/sendLifecycle\(org\.id, "([a-z0-9_]+)"/g)].map((m) => m[1]).sort();
    expect(kinds).toEqual(["chase_breakup", "chase_feedback", "nudge_day1", "three_days_left", "trial_ended"]);
    expect(source("src/lib/billing/offers.ts")).toContain('"chase_breakup"');
  });
});
