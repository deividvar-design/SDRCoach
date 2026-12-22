import { timingSafeEqual } from "node:crypto";
import { reportError } from "@/lib/sentry";
import { NextResponse } from "next/server";
import type { Json } from "@/types/database";
import { createAdminClient } from "@/lib/supabase/admin";
import { FIRST_CALL_REMINDER_ON, remindAccountsWithoutWorkspace, reminderDue } from "@/lib/email/first-call-reminder";
import { sendLifecycle } from "@/lib/email/lifecycle";
import { sweepStaleSessions } from "@/lib/calls/sweep";
import { DEMO_MAX_SECONDS, finalizeDemo } from "@/lib/demo/boss";
import { orgManagers, orgOwner } from "@/lib/email/lifecycle";
import { adminEmails } from "@/lib/auth";
import { reasonLabel } from "@/lib/marketing/signup-intent";
import { absoluteUrl } from "@/lib/site";
import { buildWeeklyDigest } from "@/lib/stats/weekly-digest";
import { comebackUntil } from "@/lib/billing/offers";
import { emailConfigured, sendMail } from "@/lib/email/send";
import { templates } from "@/lib/email/templates";
import { unsubscribeUrl } from "@/lib/demo/boss";
import { formatDate } from "@/lib/utils";
import { randomBytes } from "node:crypto";
import { PARTNER } from "@/content/founding-partners";
import { buildPartnerReport, reportSummary } from "@/lib/partners/program";
import { SPOTS_TAG } from "@/lib/partners/spots";
import { affiliateStatement } from "@/lib/affiliates/program";
import { isStatementDay, money, previousQuarter, statementLines } from "@/lib/affiliates/statements";
import { AFFILIATE } from "@/content/affiliates";
import { revalidateTag } from "next/cache";
import { fetchAll } from "@/lib/supabase/paginate";

export const maxDuration = 300;

const DAY = 86_400_000;

/** Internal alert, once per workspace, to every admin address. Logged like a lifecycle email so it never repeats. */
async function sendStalledAlert(db: ReturnType<typeof createAdminClient>, orgId: string, createdAt: string) {
  if (!emailConfigured()) return { sent: false };
  const { error: logErr } = await db.from("email_log").insert({ org_id: orgId, kind: "stalled_alert" });
  if (logErr) return { sent: false };
  const [owner, { data: org }] = await Promise.all([orgOwner(orgId), db.from("organizations").select("name, trial_domain").eq("id", orgId).single()]);
  if (!owner || !org) return { sent: false };
  const { data: profile } = await db.from("profiles").select("full_name, signup_reason, signup_goal, hero_variant").eq("id", owner.userId).maybeSingle();
  const mail = templates.stalledTrial({
    name: profile?.full_name ?? owner.firstName,
    email: owner.email,
    orgName: org.name,
    domain: org.trial_domain,
    reason: reasonLabel(profile?.signup_reason),
    goal: profile?.signup_goal ?? null,
    variant: profile?.hero_variant ?? null,
    signedUp: formatDate(createdAt),
    adminUrl: absoluteUrl("/admin/signups"),
  });
  await Promise.all(adminEmails().map((to) => sendMail({ to, ...mail })));
  return { sent: true };
}

function authorized(header: string | null, secret: string) {
  const a = Buffer.from(header ?? "");
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Daily (Vercel cron). Emails first, then the sweep, so a slow transcript fetch never starves the mail:
 *  - one first-call reminder about a day after sign-up, with or without a workspace (lib/email/first-call-reminder.ts)
 *  - quick-start emails on days two to four, each skipped once the step is done
 *  - an internal stalled-trial alert when a workspace has not dialed by day three
 *  - three-days-left note to trial workspaces without a subscription
 *  - trial-ended notice for workspaces whose 14 days ran out in the last two weeks
 *  - repair of sessions stuck between states
 * All idempotent (email_log, finalize claim).
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !authorized(request.headers.get("authorization"), secret)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const db = createAdminClient();
  const now = Date.now();
  const results = { reminders: 0, quick: 0, stalled: 0, three_days: 0, ended: 0, chased: 0, demo_followups: 0, digests: 0, swept: { failed: 0, finalized: 0 }, demos_retried: 0, demos_swept: 0, partners_released: 0, partner_reports: 0, affiliate_statements: 0 };

  const { data: trials } = await db.from("organizations").select("id, created_at, trial_ends_at, stripe_subscription_id, partner_since").eq("plan", "trial").is("stripe_subscription_id", null).gt("trial_ends_at", new Date(now - 30 * DAY).toISOString()).limit(1000);
  for (const org of trials ?? []) {
    const ageDays = (now - new Date(org.created_at).getTime()) / DAY;
    const daysLeft = Math.ceil((new Date(org.trial_ends_at).getTime() - now) / DAY);
    // Quick start, days two to four. Each step is skipped once the workspace has done that thing. Day one is the
    // welcome email, sent when the workspace is created.
    const calls = () => db.from("call_sessions").select("id", { count: "exact", head: true }).eq("org_id", org.id).not("started_at", "is", null);
    if (FIRST_CALL_REMINDER_ON && reminderDue(org.created_at, now) && (await calls()).count === 0) {
      const r = await sendLifecycle(org.id, "nudge_day1").catch((err) => (reportError(err, { where: "cron_nudge_day1", orgId: org.id }), { sent: false }));
      if (r.sent) results.reminders += 1;
    }
    if (ageDays >= 1.85 && ageDays < 3) {
      const { count } = await db.from("targets").select("id", { count: "exact", head: true }).eq("org_id", org.id).eq("kind", "real");
      if ((count ?? 0) === 0) {
        const r = await sendLifecycle(org.id, "quick_day2").catch((err) => (reportError(err, { where: "cron_quick_day2", orgId: org.id }), { sent: false }));
        if (r.sent) results.quick += 1;
      }
    }
    if (ageDays >= 2.85 && ageDays < 4) {
      const { count } = await db.from("call_sessions").select("id", { count: "exact", head: true }).eq("org_id", org.id).eq("status", "scored");
      // "Open any call and ask for the review" makes no sense to someone who has not made one.
      if ((count ?? 0) === 0 && ((await calls()).count ?? 0) > 0) {
        const r = await sendLifecycle(org.id, "quick_day3").catch((err) => (reportError(err, { where: "cron_quick_day3", orgId: org.id }), { sent: false }));
        if (r.sent) results.quick += 1;
      }
    }
    if (ageDays >= 3.85 && ageDays < 5) {
      const { count } = await db.from("memberships").select("id", { count: "exact", head: true }).eq("org_id", org.id);
      if ((count ?? 0) <= 1) {
        const r = await sendLifecycle(org.id, "quick_day4").catch((err) => (reportError(err, { where: "cron_quick_day4", orgId: org.id }), { sent: false }));
        if (r.sent) results.quick += 1;
      }
    }
    // Stalled: three days in and nobody has dialed. One internal email with everything needed to call them.
    if (ageDays >= 2.85 && ageDays < 10 && (await calls()).count === 0) {
      const r = await sendStalledAlert(db, org.id, org.created_at).catch((err) => (reportError(err, { where: "cron_stalled_alert", orgId: org.id }), { sent: false }));
      if (r.sent) results.stalled += 1;
    }
    if (daysLeft > 0 && daysLeft <= 3 && !org.stripe_subscription_id) {
      const { count } = await db.from("call_sessions").select("id", { count: "exact", head: true }).eq("org_id", org.id).not("started_at", "is", null);
      const r = await sendLifecycle(org.id, "three_days_left", { trial: { calls: count ?? 0, daysLeft } }).catch((err) => (reportError(err, { where: "cron_three_days", orgId: org.id }), { sent: false }));
      if (r.sent) results.three_days += 1;
    }
    if (new Date(org.trial_ends_at).getTime() <= now) {
      const r = await sendLifecycle(org.id, "trial_ended").catch((err) => (reportError(err, { where: "cron_trial_ended", orgId: org.id }), { sent: false }));
      if (r.sent) results.ended += 1;
    }
    // After the trial, three touches for workspaces that never bought: a nudge, a question, and a 20% break-up.
    // The next step is chosen from what was already sent, so a missed cron day never skips one.
    const daysSinceEnd = (now - new Date(org.trial_ends_at).getTime()) / DAY;
    if (daysSinceEnd >= 2 && !org.stripe_subscription_id) {
      const { data: sent } = await db.from("email_log").select("kind").eq("org_id", org.id).in("kind", ["chase_1", "chase_feedback", "chase_breakup"]);
      const done = new Set((sent ?? []).map((r) => r.kind));
      // Founding partners already hold the founding price, and discounts never stack, so they skip the 20% break-up.
      const step = !done.has("chase_1") ? "chase_1" : !done.has("chase_feedback") && daysSinceEnd >= 6 ? "chase_feedback" : !done.has("chase_breakup") && daysSinceEnd >= 12 && !org.partner_since ? "chase_breakup" : null;
      if (step) {
        const opts = step === "chase_1" ? { calls: (await db.from("call_sessions").select("id", { count: "exact", head: true }).eq("org_id", org.id).not("started_at", "is", null)).count ?? 0 } : step === "chase_breakup" ? { until: formatDate(comebackUntil(new Date(now))) } : {};
        const r = await sendLifecycle(org.id, step, opts).catch((err) => (reportError(err, { where: `cron_${step}`, orgId: org.id }), { sent: false }));
        if (r.sent) results.chased += 1;
      }
    }
  }

  if (FIRST_CALL_REMINDER_ON && emailConfigured()) {
    results.reminders += await remindAccountsWithoutWorkspace(db, now).catch((err) => (reportError(err, { where: "cron_account_reminder" }), 0));
  }

  // Founding partners. A pilot nobody dials in the release window gives its spot back; a pilot that reaches day 30
  // gets its report, built from its own calls, and a link for the manager to check it and approve what is published.
  // Each step is claimed on the row before the email goes, so overlapping runs cannot send twice.
  const { data: pilots } = await db.from("partner_applications").select("id, name, email, company, access_link_id, decided_at").eq("status", "approved").not("access_link_id", "is", null).limit(50);
  for (const app of pilots ?? []) {
    const { data: link } = await db.from("access_links").select("claimed_at, org_id").eq("id", app.access_link_id!).maybeSingle();
    if (!link) continue;
    const firstName = app.name.trim().split(/\s+/)[0] ?? "there";
    const opened = link.claimed_at ? new Date(link.claimed_at).getTime() : null;
    const since = opened ?? new Date(app.decided_at ?? now).getTime();
    const made = link.org_id ? (await db.from("call_sessions").select("id", { count: "exact", head: true }).eq("org_id", link.org_id).not("started_at", "is", null)).count ?? 0 : 0;

    if (made === 0 && now - since >= PARTNER.releaseAfterDays * DAY) {
      const { data: released } = await db.from("partner_applications").update({ status: "released", released_at: new Date(now).toISOString() }).eq("id", app.id).eq("status", "approved").select("id").maybeSingle();
      if (!released) continue;
      results.partners_released += 1;
      revalidateTag(SPOTS_TAG, "max");
      if (emailConfigured()) await sendMail({ to: app.email, ...templates.partnerReleased({ firstName, company: app.company, days: PARTNER.releaseAfterDays }) }).catch((err) => reportError(err, { where: "cron_partner_released", extra: { application: app.id } }));
      continue;
    }

    if (opened && link.org_id && now - opened >= PARTNER.pilotDays * DAY) {
      const report = await buildPartnerReport(db, link.org_id, link.claimed_at!, now).catch((err) => (reportError(err, { where: "cron_partner_report", extra: { application: app.id } }), null));
      if (!report) continue;
      const token = randomBytes(24).toString("hex");
      const { data: done } = await db.from("partner_applications").update({ status: "completed", report: report as unknown as Json, report_token: token, report_sent_at: new Date(now).toISOString() }).eq("id", app.id).eq("status", "approved").select("id").maybeSingle();
      if (!done) continue;
      results.partner_reports += 1;
      if (emailConfigured()) await sendMail({ to: app.email, ...templates.partnerReport({ firstName, company: app.company, summary: reportSummary(report), link: absoluteUrl(`/partner-report/${token}`) }) }).catch((err) => reportError(err, { where: "cron_partner_report_email", extra: { application: app.id } }));
    }
  }

  // First Monday of a quarter: every active affiliate gets a statement for the quarter just ended, and the admins get
  // the list of who is over the floor. The email log keys on the period, so a re-run the same day sends nothing twice.
  if (isStatementDay(new Date(now)) && emailConfigured()) {
    const period = previousQuarter(new Date(now));
    const { data: affiliates } = await db.from("affiliates").select("id, name, email, payout_method, payout_details").eq("status", "active").limit(500);
    const owed: string[] = [];
    for (const a of affiliates ?? []) {
      const key = `affiliate_statement:${period.label}:${a.id}`;
      const { data: already } = await db.from("funnel_events").select("id").eq("dedupe_key", key).maybeSingle();
      if (already) continue;
      const s = await affiliateStatement(db, a, period).catch((err) => (reportError(err, { where: "cron_affiliate_statement", extra: { affiliate: a.id } }), null));
      if (!s) continue;
      const payable = Object.keys(s.payable).length > 0;
      const ok = await sendMail({ to: a.email, ...templates.affiliateStatement({ firstName: a.name.split(/\s+/)[0] ?? "there", period: period.label, lines: statementLines(s), payable, minimum: AFFILIATE.minimumPayout, withinDays: AFFILIATE.payoutWithinDays }) })
        .then(() => true)
        .catch((err) => (reportError(err, { where: "cron_affiliate_statement_email", extra: { affiliate: a.id } }), false));
      if (!ok) continue;
      await db.from("funnel_events").insert({ kind: "affiliate_statement", subject: a.id, dedupe_key: key, meta: { period: period.label, payable } });
      results.affiliate_statements += 1;
      for (const [c, cents] of Object.entries(s.payable) as ["usd" | "eur", number][]) owed.push(`${a.name} <${a.email}>: ${money(cents, c)} by ${a.payout_method === "paypal" ? "PayPal" : "bank"} to ${a.payout_details}`);
    }
    if (owed.length) {
      const text = [`Affiliate payouts for ${period.label}, due within ${AFFILIATE.payoutWithinDays} days:`, "", ...owed, "", `Record each one at ${absoluteUrl("/admin/affiliates")} once sent.`].join("\n");
      for (const to of adminEmails()) await sendMail({ to, subject: `Affiliate payouts due: ${period.label}`, text, html: `<pre style="font-family:inherit;white-space:pre-wrap">${text.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre>` }).catch((err) => reportError(err, { where: "cron_affiliate_payout_list" }));
    }
  }

  // Karen demo leads: two days after a scored call, one nudge towards the trial, unless they already signed up.
  if (emailConfigured()) {
    const { data: demos } = await db.from("demo_calls").select("id, email, overall, outcome").eq("status", "scored").not("email", "is", null).is("followup_sent_at", null).lte("created_at", new Date(now - 2 * DAY).toISOString()).gte("created_at", new Date(now - 10 * DAY).toISOString()).limit(200);
    for (const d of demos ?? []) {
      if (!d.email) continue;
      // Claim before sending so overlapping cron runs cannot double-send; release the claim if the send fails.
      const { data: claimed } = await db.from("demo_calls").update({ followup_sent_at: new Date().toISOString() }).eq("id", d.id).is("followup_sent_at", null).select("id").maybeSingle();
      if (!claimed) continue;
      const { data: existing } = await db.from("profiles").select("id").eq("email", d.email).limit(1).maybeSingle();
      if (existing) continue;
      const firstName = d.email.split("@")[0]?.split(/[._-]/)[0] ?? "there";
      const mail = templates.demoFollowUp({ firstName: firstName.charAt(0).toUpperCase() + firstName.slice(1), email: d.email, overall: Number(d.overall ?? 0), outcome: d.outcome ?? "", unsubscribeUrl: unsubscribeUrl(d.id) });
      const ok = await sendMail({ to: d.email, ...mail }).then(() => true).catch((err) => (reportError(err, { where: "cron_demo_followup", extra: { demoId: d.id } }), false));
      if (ok) results.demo_followups += 1;
      else await db.from("demo_calls").update({ followup_sent_at: null }).eq("id", d.id);
    }
  }

  // Monday: last week on the floor, to every manager of a workspace that made calls.
  if (new Date(now).getUTCDay() === 1) {
    const weekKey = new Date(now).toISOString().slice(0, 10);
    // Paged: one request returns at most 1,000 rows, so a plain limit would silently drop workspaces in a busy week.
    const weekStart = new Date(now - 7 * DAY).toISOString();
    const active = await fetchAll((a, b) => db.from("call_sessions").select("org_id").gte("created_at", weekStart).not("started_at", "is", null).order("id").range(a, b));
    for (const orgId of new Set(active.map((r) => r.org_id))) {
      const digest = await buildWeeklyDigest(db, orgId, now).catch((err) => (reportError(err, { where: "cron_digest_build", orgId }), null));
      if (!digest || digest.calls === 0) continue;
      for (const manager of await orgManagers(orgId)) {
        const r = await sendLifecycle(orgId, `weekly_digest:${weekKey}`, { userId: manager.userId, to: manager, digest }).catch((err) => (reportError(err, { where: "cron_digest_send", orgId }), { sent: false }));
        if (r.sent) results.digests += 1;
      }
    }
  }

  const swept = await sweepStaleSessions(db, { limit: 10 });
  results.swept = { failed: swept.failed, finalized: swept.finalized };

  // Karen calls whose browser never reported the hang-up (tab closed, phone locked mid-call). ElevenLabs still has
  // the transcript, so the call is ended at the cap and scored like any other.
  const { data: liveDemos } = await db
    .from("demo_calls")
    .select("id, started_at")
    .eq("status", "live")
    .lte("started_at", new Date(now - 20 * 60 * 1000).toISOString())
    .gte("created_at", new Date(now - 3 * DAY).toISOString())
    .limit(5);
  for (const d of liveDemos ?? []) {
    const endedAt = new Date(new Date(d.started_at ?? now).getTime() + DEMO_MAX_SECONDS * 1000).toISOString();
    await db.from("demo_calls").update({ status: "ended", ended_at: endedAt }).eq("id", d.id).eq("status", "live");
    await finalizeDemo(d.id).catch((err) => reportError(err, { where: "cron_demo_sweep", extra: { demoId: d.id } }));
    results.demos_swept += 1;
  }

  // Karen calls whose scoring failed and whose caller left before the result page could retry it. finalizeDemo
  // keeps its own attempt count, so this never loops on a call that cannot be scored.
  const { data: stuckDemos } = await db
    .from("demo_calls")
    .select("id")
    .eq("status", "ended")
    .lt("finalize_attempts", 3)
    .lte("ended_at", new Date(now - 15 * 60 * 1000).toISOString())
    // A month, not days: an outage on our side can outlast a weekend, and the attempt cap already stops a hopeless one.
    .gte("created_at", new Date(now - 30 * DAY).toISOString())
    .limit(5);
  for (const d of stuckDemos ?? []) {
    await finalizeDemo(d.id).catch((err) => reportError(err, { where: "cron_demo_finalize", extra: { demoId: d.id } }));
    results.demos_retried += 1;
  }
  return NextResponse.json(results);
}
