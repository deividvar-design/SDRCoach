"use server";

import { redirect } from "next/navigation";
import { recordWorkspaceCountry } from "@/lib/geo";
import { reportError } from "@/lib/sentry";
import { logFunnel } from "@/lib/funnel";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { validateTrialEmail } from "@/lib/email/business";
import { sendLifecycle } from "@/lib/email/lifecycle";
import { after } from "next/server";
import { PRACTICE_PERSONAS } from "@/content/practice-personas";
import { BOSS_PERSONAS } from "@/content/boss-personas";
import { isAdminEmail } from "@/lib/auth";
import { track } from "@vercel/analytics/server";
import { DRAFT_MODEL, SITE_COOKIE, SiteError, draftWorkspace, fetchSiteText, normaliseSite, type WorkspaceDraft } from "@/lib/onboarding/draft";
import { recordAnthropicUsage } from "@/lib/usage/record";
import { FIRST_PROSPECT } from "@/lib/onboarding/first-call";
import { personaliseWorkspace } from "@/lib/onboarding/personalise";
import { attachReferral } from "@/lib/rewards/grant";
import { REFERRAL_COOKIE } from "@/lib/rewards/referral";
import { cookies } from "next/headers";
import { VOICE_IDS } from "@/lib/domain/voices";
import { CALLBACK_ENABLED, SIGNUP_REASONS, toE164 } from "@/lib/marketing/signup-intent";

const REASON_IDS = SIGNUP_REASONS.map((r) => r.id);

export interface OnboardingState {
  error?: string;
  /** What they typed, so a refused form does not come back empty. */
  values?: { name: string; website: string };
}

function slugify(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

/** Creates the workspace and puts its owner straight on the call screen with Dana. The website is read meanwhile. */
export async function createOrganization(_prev: OnboardingState, formData: FormData): Promise<OnboardingState> {
  const typed = (key: string) => (typeof formData.get(key) === "string" ? String(formData.get(key)) : "");
  const values = { name: typed("name").slice(0, 120), website: typed("website").slice(0, 200) };
  const parsed = z
    .object({
      name: z.string().trim().min(2, "Tell us your company's name").max(120, "That company name is too long"),
      website: z.string().max(200).optional(),
      agree: z.literal("on", { message: "Tick the box about recording first" }),
      phone: z.string().trim().max(30).optional(),
      dial_code: z.string().trim().max(6).optional(),
    })
    .safeParse({ name: formData.get("name"), website: formData.get("website") || undefined, agree: formData.get("agree"), phone: formData.get("phone") || undefined, dial_code: formData.get("dial_code") || undefined });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, values };
  let phone: string | null = null;
  if (CALLBACK_ENABLED && parsed.data.phone) {
    phone = toE164(parsed.data.dial_code ?? "+1", parsed.data.phone);
    if (!phone) return { error: "That phone number doesn't look right. Digits only, without the country code.", values };
  }
  const site = parsed.data.website ? normaliseSite(parsed.data.website) : null;
  if (parsed.data.website && !site) return { error: "That website address doesn't look right. Try the form example.com.", values };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");

  // Any real address can start a trial. A work address carries the one-trial-per-company rule; a personal one owns
  // no domain. Founders are exempt from the rule so they can test with any address.
  const admin = isAdminEmail(user.email);
  // One workspace per person. A member who made a second one would own it, and that role would follow them around.
  if (!admin) {
    const { data: existing } = await supabase.from("memberships").select("id").eq("user_id", user.id).limit(1).maybeSingle();
    if (existing) redirect("/dashboard");
  }
  const check = admin ? ({ ok: true, domain: null } as const) : await validateTrialEmail(user.email);
  if (!check.ok) return { error: check.message, values };

  const base = slugify(parsed.data.name) || "team";
  const slug = `${base}-${Math.random().toString(36).slice(2, 6)}`;
  const db = process.env.SDRCOACH_DEMO === "1" ? supabase : createAdminClient();
  const { data: orgId, error } = await db.rpc("create_organization", { p_name: parsed.data.name, p_slug: slug, p_user_id: user.id, p_trial_domain: check.domain });
  let firstTarget: string | null = null;
  if (!error && orgId) {
    // The box they just ticked is the recording notice; the practice screens gate on this date.
    await db
      .from("profiles")
      .update({ recording_ack_at: new Date().toISOString(), ...(phone ? { phone } : {}) })
      .eq("id", user.id)
      .then(({ error: e }) => e && reportError(new Error(e.message), { where: "onboarding_profile", extra: { userId: user.id } }));
    const { data: made, error: targetError } = await db.from("targets").insert([
      ...PRACTICE_PERSONAS.map((p) => ({ ...p, pain_points: [...p.pain_points], objections: [...p.objections], org_id: orgId, created_by: user.id, kind: "practice" as const })),
      ...BOSS_PERSONAS.map((p) => ({ ...p, pain_points: [...p.pain_points], objections: [...p.objections], org_id: orgId, created_by: user.id, kind: "boss" as const })),
    ]).select("id, name");
    if (targetError) reportError(new Error(targetError.message), { where: "onboarding_targets", orgId });
    firstTarget = made?.find((t) => t.name === FIRST_PROSPECT.name)?.id ?? null;
    if (process.env.SDRCOACH_DEMO !== "1") {
      await attachReferral(createAdminClient(), orgId, (await cookies()).get(REFERRAL_COOKIE)?.value).catch((err) => reportError(err, { where: "attach_referral", orgId }));
      await recordWorkspaceCountry(orgId);
      after(() => sendLifecycle(orgId, "welcome").catch((err) => reportError(err, { where: "welcome_email", orgId })));
      if (site) after(() => personaliseWorkspace({ orgId, userId: user.id, orgName: parsed.data.name, site }));
    }
    await track("workspace_created", { with_site: Boolean(site) }).catch(() => {});
  }
  if (error) {
    if (error.message.includes("trial_exists")) return { error: `A workspace for ${check.domain} already exists. Ask its owner to invite you.`, values };
    return { error: error.message, values };
  }

  // If the site could not be read in the background, the company details page offers it again. It travels in a
  // short-lived cookie, never in the URL, so a crafted link cannot trigger a draft.
  if (site) (await cookies()).set(SITE_COOKIE, site.href, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/onboarding", maxAge: 1800 });
  redirect(firstTarget ? `/practice/call?target=${firstTarget}&difficulty=warm` : "/practice");
}

/** Drafts per workspace per day. Each one is a page fetch plus a Sonnet call. */
const DRAFTS_PER_DAY = 10;

export type DraftResult = { draft: WorkspaceDraft; site: string } | { error: string };

/** Reads the company's homepage and drafts the context plus a first buyer. Nothing is saved until the form is submitted. */
export async function draftFromWebsite(website: string): Promise<DraftResult> {
  const site = normaliseSite(website);
  if (!site) return { error: "That website address doesn't look right. Try the form example.com." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: membership } = await supabase.from("memberships").select("org_id, role, organizations(name)").eq("user_id", user.id).limit(1).maybeSingle();
  if (!membership) redirect("/onboarding");
  if (membership.role !== "owner" && membership.role !== "manager") return { error: "Only managers can draft the company context." };

  const admin = createAdminClient();
  const { count: today } = await admin.from("usage_events").select("id", { count: "exact", head: true }).eq("org_id", membership.org_id).eq("kind", "digest").eq("model", DRAFT_MODEL).gte("created_at", new Date(Date.now() - 86_400_000).toISOString());
  if ((today ?? 0) >= DRAFTS_PER_DAY) return { error: "That is enough drafts for today. Edit the boxes by hand, or try again tomorrow." };

  let text: string;
  try {
    text = await fetchSiteText(site);
  } catch (err) {
    if (err instanceof SiteError) {
      // The site, not us: say what was found and move on. Logged for the record, not raised.
      console.warn(`[onboarding_fetch_site] ${membership.org_id} ${site.href}: ${err.message}`);
      await logFunnel("site_fetch_failed", { subject: membership.org_id, reason: err.kind, meta: { host: site.hostname } });
      return { error: err.kind === "unresolved" ? `We couldn't find a website at ${site.hostname}. Check the address, or fill in the boxes by hand, it takes two minutes.` : `We couldn't read ${site.hostname} (${err.message}). Fill in the boxes by hand, it takes two minutes.` };
    }
    reportError(err, { where: "onboarding_fetch_site", orgId: membership.org_id, extra: { site: site.href } });
    return { error: `We couldn't read ${site.hostname}. Fill in the boxes by hand, it takes two minutes.` };
  }
  try {
    const draft = await draftWorkspace({ orgName: membership.organizations?.name ?? site.hostname, site: site.href, text });
    await recordAnthropicUsage(admin, { orgId: membership.org_id, kind: "digest", model: DRAFT_MODEL, usage: draft.usage });
    return { draft, site: site.hostname };
  } catch (err) {
    reportError(err, { where: "onboarding_draft", orgId: membership.org_id, extra: { site: site.href } });
    return { error: "The draft didn't come through. Fill in the boxes by hand, it takes two minutes." };
  }
}

const starterTarget = z.object({
  name: z.string().min(2).max(120),
  title: z.string().min(2).max(120),
  company: z.string().min(1).max(120),
  industry: z.string().max(120),
  company_size: z.string().max(60),
  persona_notes: z.string().max(2000),
  pain_points: z.array(z.string().max(200)).max(20),
  objections: z.array(z.string().max(200)).max(20),
  voice_id: z.string(),
});

export async function saveCompanyContext(_prev: OnboardingState, formData: FormData): Promise<OnboardingState> {
  const parsed = z
    .object({
      company_description: z.string().min(20, "A sentence or two about what you do").max(2000, "Keep it under 2,000 characters"),
      product_description: z.string().min(20, "A sentence or two about what reps sell").max(2000, "Keep it under 2,000 characters"),
      ideal_customer_profile: z.string().min(10, "Who do you call?").max(2000, "Keep it under 2,000 characters"),
      signup_reason: z.enum(REASON_IDS as [string, ...string[]]).or(z.literal("")).optional(),
      signup_goal: z.string().trim().max(500).optional(),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: membership } = await supabase.from("memberships").select("org_id").eq("user_id", user.id).limit(1).maybeSingle();
  if (!membership) redirect("/onboarding");

  const { signup_reason, signup_goal, ...context } = parsed.data;
  const { error } = await supabase.from("organizations").update(context).eq("id", membership.org_id);
  if (error) return { error: error.message };

  if (process.env.SDRCOACH_DEMO !== "1" && (signup_reason || signup_goal)) {
    await createAdminClient()
      .from("profiles")
      .update({ ...(signup_reason ? { signup_reason } : {}), ...(signup_goal ? { signup_goal } : {}) })
      .eq("id", user.id)
      .then(({ error: e }) => e && reportError(new Error(e.message), { where: "signup_intent", extra: { userId: user.id } }));
  }

  // A buyer drafted from the website becomes the first target, and the owner lands on the call screen with it selected.
  const raw = formData.get("starter_target");
  if (typeof raw === "string" && raw) {
    let target: z.infer<typeof starterTarget> | null = null;
    try {
      target = starterTarget.parse(JSON.parse(raw));
    } catch {
      target = null;
    }
    if (target) {
      const { data: row } = await supabase
        .from("targets")
        .insert({ ...target, voice_id: VOICE_IDS.includes(target.voice_id) ? target.voice_id : null, org_id: membership.org_id, created_by: user.id, kind: "practice" })
        .select("id")
        .single();
      if (row) redirect(`/practice?target=${row.id}&difficulty=warm`);
    }
  }
  redirect("/dashboard?welcome=1");
}
