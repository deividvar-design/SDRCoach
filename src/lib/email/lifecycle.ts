import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailConfigured, sendMail } from "./send";
import { templates } from "./templates";
import { absoluteUrl } from "@/lib/site";
import { PLANS } from "@/lib/billing/plans";
import { FIRST_PROSPECT } from "@/lib/onboarding/first-call";
import { KAREN } from "@/lib/demo/boss";

export type LifecycleKind = "welcome" | "quick_day2" | "quick_day3" | "quick_day4" | "nudge_day1" | "nudge_day3" | "three_days_left" | "two_calls_left" | "trial_ended" | "chase_1" | "chase_feedback" | "chase_breakup" | "subscription_started" | "payment_failed" | "subscription_canceled" | `weekly_digest:${string}`;

/** Owner's address and first name. */
export async function orgOwner(orgId: string) {
  const [owner] = await orgManagers(orgId, true);
  return owner ?? null;
}

/** Everyone who manages the workspace (owner first), with an address to write to. */
export async function orgManagers(orgId: string, ownerOnly = false) {
  const db = createAdminClient();
  let q = db.from("memberships").select("user_id, role, profiles!memberships_user_id_fkey(full_name, email)").eq("org_id", orgId).order("created_at");
  q = ownerOnly ? q.eq("role", "owner") : q.in("role", ["owner", "manager"]);
  const { data } = await q;
  const out: { userId: string; email: string; firstName: string }[] = [];
  for (const m of data ?? []) {
    let email = m.profiles?.email ?? null;
    if (!email) {
      const { data: u } = await db.auth.admin.getUserById(m.user_id);
      email = u.user?.email ?? null;
    }
    if (email) out.push({ userId: m.user_id, email, firstName: m.profiles?.full_name?.split(" ")[0] ?? "there" });
  }
  return out.sort((a, b) => Number((data ?? []).find((m) => m.user_id === b.userId)?.role === "owner") - Number((data ?? []).find((m) => m.user_id === a.userId)?.role === "owner"));
}

/** Sends a lifecycle email at most once per org (and per user when given). */
export async function sendLifecycle(orgId: string, kind: LifecycleKind, opts: { userId?: string; reason?: "calls" | "time"; to?: { userId: string; email: string; firstName: string }; digest?: import("@/lib/stats/weekly-digest").WeeklyDigest; trial?: { calls: number; daysLeft: number }; calls?: number; until?: string } = {}) {
  // Without a provider nothing is recorded, so the email still goes out once one is configured.
  if (!emailConfigured()) return { sent: false, reason: "email not configured" };

  const db = createAdminClient();
  const { data: logRow, error: logErr } = await db.from("email_log").insert({ org_id: orgId, kind, user_id: opts.userId ?? null }).select("id").single();
  if (logErr?.code === "23505") return { sent: false, reason: "already sent" };
  if (logErr || !logRow) throw new Error(logErr?.message ?? "email log insert failed");
  const undo = () => db.from("email_log").delete().eq("id", logRow.id);

  const [{ data: org }, owner] = await Promise.all([db.from("organizations").select("name, plan, seat_limit").eq("id", orgId).single(), opts.to ? Promise.resolve(opts.to) : orgOwner(orgId)]);
  if (!org || !owner) {
    await undo();
    return { sent: false, reason: "no owner" };
  }

  const base = { firstName: owner.firstName, orgName: org.name };
  // The welcome button dials this workspace's own copy of Karen.
  const karen = kind === "welcome" ? await db.from("targets").select("id").eq("org_id", orgId).eq("kind", "boss").eq("name", KAREN.name).limit(1).maybeSingle() : null;
  const karenHref = absoluteUrl(karen?.data?.id ? `/practice?target=${karen.data.id}` : "/practice");
  // The reminder goes straight to the call screen, like sign-up does.
  const dana = kind === "nudge_day1" ? await db.from("targets").select("id").eq("org_id", orgId).eq("name", FIRST_PROSPECT.name).eq("is_archived", false).limit(1).maybeSingle() : null;
  const callHref = absoluteUrl(dana?.data?.id ? `/practice/call?target=${dana.data.id}&difficulty=warm` : "/practice");
  const mail =
    kind === "welcome" ? templates.welcome({ ...base, karenHref })
    : kind === "quick_day2" ? templates.quickDay2(base)
    : kind === "quick_day3" ? templates.quickDay3(base)
    : kind === "quick_day4" ? templates.quickDay4(base)
    : kind === "nudge_day1" ? templates.nudgeDay1({ ...base, callHref })
    : kind === "nudge_day3" ? templates.nudge(base)
    : kind === "three_days_left" ? templates.threeDaysLeft({ ...base, calls: opts.trial?.calls ?? 0, daysLeft: opts.trial?.daysLeft ?? 3 })
    : kind === "two_calls_left" ? templates.twoCallsLeft(base)
    : kind === "trial_ended" ? templates.trialEnded({ ...base, reason: opts.reason ?? "time" })
    : kind === "chase_1" ? templates.chaseOne({ ...base, calls: opts.calls ?? 0 })
    : kind === "chase_feedback" ? templates.chaseFeedback(base)
    : kind === "chase_breakup" ? templates.chaseBreakup({ ...base, until: opts.until ?? "" })
    : kind === "subscription_started" ? templates.subscriptionStarted({ ...base, plan: PLANS.find((p) => p.id === org.plan)?.name ?? org.plan, seats: org.seat_limit })
    : kind === "payment_failed" ? templates.paymentFailed(base)
    : kind.startsWith("weekly_digest:") && opts.digest ? templates.weeklyDigest({ ...base, d: opts.digest })
    : templates.subscriptionCanceled(base);

  try {
    await sendMail({ to: owner.email, ...mail });
  } catch (err) {
    await undo();
    throw err;
  }
  return { sent: true };
}
