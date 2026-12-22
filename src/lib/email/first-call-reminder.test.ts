import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));
vi.mock("@/lib/auth", () => ({ isAdminEmail: (e: string) => e === "founder@100dials.com" }));
vi.mock("@/lib/sentry", () => ({ reportError: vi.fn() }));
const h = vi.hoisted(() => ({ send: vi.fn<(mail: { to: string; subject: string }) => Promise<{ id: string; skipped: boolean }>>(async () => ({ id: "1", skipped: false })) }));
vi.mock("./send", () => ({ sendMail: h.send }));

import { BACKLOG, REMIND_FROM_DAYS, REMIND_UNTIL_DAYS, remindAccountsWithoutWorkspace, reminderDue } from "./first-call-reminder";

const DAY = 86_400_000;
const NOW = Date.parse("2027-01-12T08:15:00Z");

/** One person, and what each table holds about them. */
function world(over: Partial<{ member: boolean; confirmed: boolean; signedIn: boolean; email: string; invited: boolean; demos: { status: string; created_at: string; followup_sent_at: string | null }[] }> = {}) {
  const w = { member: false, confirmed: true, signedIn: true, email: "sam@acme.com", invited: false, demos: [] as { status: string; created_at: string; followup_sent_at: string | null }[], ...over };
  const claims = new Set<string>();
  const since: string[] = [];
  const db = {
    claims,
    since,
    auth: { admin: { getUserById: async () => ({ data: { user: { email: w.email, email_confirmed_at: w.confirmed ? "x" : null, last_sign_in_at: w.signedIn ? "x" : null } } }) } },
    from: (table: string) => {
      const q: Record<string, unknown> = {};
      for (const m of ["select", "lte", "is", "order"]) q[m] = () => q;
      q.gt = (_c: string, v: string) => (since.push(v), q);
      q.eq = (_c: string, v: string) => (q.removing ? (claims.delete(v), Promise.resolve({ error: null })) : q);
      q.limit = () => (table === "profiles" ? Promise.resolve({ data: [{ id: "u1", email: w.email, full_name: "Sam Carter" }], error: null }) : table === "demo_calls" ? Promise.resolve({ data: w.demos }) : q);
      q.maybeSingle = async () => ({ data: (table === "memberships" && w.member) || (table === "invites" && w.invited) ? { id: "x" } : null, error: null });
      q.insert = async (r: { dedupe_key: string }) => (claims.has(r.dedupe_key) ? { error: { code: "23505" } } : (claims.add(r.dedupe_key), { error: null }));
      q.delete = () => ((q.removing = true), q);
      return q;
    },
  };
  return db as unknown as Parameters<typeof remindAccountsWithoutWorkspace>[0] & { claims: Set<string>; since: string[] };
}

describe("first-call reminder", () => {
  beforeEach(() => h.send.mockClear());

  it("catches everyone exactly once with a daily job, about a day after sign-up", () => {
    expect(REMIND_UNTIL_DAYS - REMIND_FROM_DAYS).toBeCloseTo(1);
    for (let hour = 0; hour < 24; hour++) {
      const created = new Date(NOW - hour * 3_600_000).toISOString();
      const hits = [0, 1, 2, 3, 4].filter((d) => reminderDue(created, NOW + d * DAY));
      expect(hits).toHaveLength(1);
    }
  });
  it("emails someone with an account and no workspace, once", async () => {
    const db = world();
    expect(await remindAccountsWithoutWorkspace(db, NOW, 0)).toBe(1);
    expect(await remindAccountsWithoutWorkspace(db, NOW, 0)).toBe(0);
    expect(h.send).toHaveBeenCalledOnce();
    expect(h.send.mock.calls[0]![0]).toMatchObject({ to: "sam@acme.com", subject: "Dana is ready for your call" });
  });
  it("mentions Karen only to people who called her", async () => {
    await remindAccountsWithoutWorkspace(world({ demos: [{ status: "scored", created_at: "2027-01-11T10:00:00Z", followup_sent_at: null }] }), NOW, 0);
    expect(h.send.mock.calls[0]![0].subject).toContain("Karen");
  });
  it.each([
    ["has a workspace", { member: true }],
    ["never confirmed the address", { confirmed: false }],
    ["never signed in", { signedIn: false }],
    ["is a founder", { email: "founder@100dials.com" }],
    ["was invited by a teammate", { invited: true }],
    ["opted out of Karen emails", { demos: [{ status: "scored", created_at: "2027-01-11T10:00:00Z", followup_sent_at: "2027-01-11T12:00:00Z" }] }],
  ])("skips someone who %s", async (_why, over) => {
    expect(await remindAccountsWithoutWorkspace(world(over), NOW, 0)).toBe(0);
    expect(h.send).not.toHaveBeenCalled();
  });
  it("tries again the next run when the send fails", async () => {
    const db = world();
    h.send.mockRejectedValueOnce(new Error("down"));
    expect(await remindAccountsWithoutWorkspace(db, NOW, 0)).toBe(0);
    expect(db.claims.size).toBe(0);
  });
  it("does not mistake the day-two follow-up job for an opt-out", async () => {
    const db = world({ demos: [{ status: "scored", created_at: "2026-11-04T10:00:00Z", followup_sent_at: "2026-11-06T10:15:00Z" }] });
    expect(await remindAccountsWithoutWorkspace(db, NOW, 0)).toBe(1);
  });
  it("reaches back to the start only while the one-off runs", async () => {
    const during = world(), after = world();
    await remindAccountsWithoutWorkspace(during, Date.parse("2026-12-23T08:15:00Z"), 0);
    await remindAccountsWithoutWorkspace(after, Date.parse(BACKLOG.until), 0);
    expect(during.since).toEqual([BACKLOG.since]);
    expect(Date.parse(after.since[0]!)).toBeGreaterThan(Date.parse(BACKLOG.until) - 2 * DAY);
  });
});
