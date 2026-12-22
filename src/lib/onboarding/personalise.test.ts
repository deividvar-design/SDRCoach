import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const h = vi.hoisted(() => ({ filled: true, inserted: [] as unknown[], updated: [] as unknown[], nullChecks: [] as string[], fetchSite: vi.fn(), report: vi.fn(), funnel: vi.fn(async () => true) }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      const q = {
        update: (v: unknown) => (h.updated.push(v), q),
        eq: () => q,
        is: (col: string) => (h.nullChecks.push(col), q),
        select: () => q,
        maybeSingle: async () => ({ data: h.filled ? { id: "org" } : null }),
        insert: async (v: unknown) => (h.inserted.push([table, v]), { error: null }),
      };
      return q;
    },
  }),
}));
vi.mock("@/lib/funnel", () => ({ logFunnel: h.funnel }));
vi.mock("@/lib/sentry", () => ({ reportError: h.report }));
vi.mock("@/lib/usage/record", () => ({ recordAnthropicUsage: vi.fn(async () => {}) }));
vi.mock("./draft", () => {
  class SiteError extends Error {
    constructor(m: string, public kind: string) { super(m); }
  }
  return { DRAFT_MODEL: "m", SiteError, fetchSiteText: h.fetchSite, draftWorkspace: async () => ({ company_description: "c", product_description: "p", ideal_customer_profile: "i", target: { name: "Ana Buyer", voice_id: "nope" }, usage: {} }) };
});

import { SiteError } from "./draft";
import { personaliseWorkspace } from "./personalise";

const run = () => personaliseWorkspace({ orgId: "org", userId: "u", orgName: "Acme", site: new URL("https://acme.com") });

describe("personalising a new workspace in the background", () => {
  beforeEach(() => {
    h.filled = true;
    h.inserted.length = h.updated.length = h.nullChecks.length = 0;
    h.fetchSite.mockReset().mockResolvedValue("text");
    h.report.mockClear();
    h.funnel.mockClear();
  });
  it("fills in what they sell and adds one buyer of their own", async () => {
    await run();
    expect(h.updated).toEqual([{ company_description: "c", product_description: "p", ideal_customer_profile: "i" }]);
    expect(h.inserted).toEqual([["targets", { name: "Ana Buyer", voice_id: null, org_id: "org", created_by: "u", kind: "practice" }]]);
  });
  it("only writes into empty fields, and adds no buyer when the owner got there first", async () => {
    h.filled = false;
    await run();
    expect(h.nullChecks).toEqual(["company_description", "product_description"]);
    expect(h.inserted).toEqual([]);
  });
  it("never throws: an unreadable site is logged, anything else is reported", async () => {
    h.fetchSite.mockRejectedValueOnce(new SiteError("gone", "unresolved"));
    await run();
    expect(h.funnel).toHaveBeenCalledOnce();
    expect(h.report).not.toHaveBeenCalled();
    h.fetchSite.mockRejectedValueOnce(new Error("boom"));
    await run();
    expect(h.report).toHaveBeenCalledOnce();
  });
});
