import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { VOICE_IDS } from "@/lib/domain/voices";
import { logFunnel } from "@/lib/funnel";
import { reportError } from "@/lib/sentry";
import { recordAnthropicUsage } from "@/lib/usage/record";
import { DRAFT_MODEL, SiteError, draftWorkspace, fetchSiteText } from "./draft";

/**
 * Reads the company's homepage after the workspace exists and fills in what they sell plus a first buyer of their
 * own, while the owner is already on the phone to Dana. Never blocks or fails the sign-up: without a website, or
 * with one we cannot read, the report after the first call asks them to describe it instead.
 */
export async function personaliseWorkspace(p: { orgId: string; userId: string; orgName: string; site: URL }) {
  const db = createAdminClient();
  try {
    const text = await fetchSiteText(p.site);
    const draft = await draftWorkspace({ orgName: p.orgName, site: p.site.href, text });
    await recordAnthropicUsage(db, { orgId: p.orgId, kind: "digest", model: DRAFT_MODEL, usage: draft.usage });
    // Only into an empty workspace: anything the owner typed in the meantime wins, and gets no second buyer.
    const { data: filled } = await db
      .from("organizations")
      .update({ company_description: draft.company_description, product_description: draft.product_description, ideal_customer_profile: draft.ideal_customer_profile })
      .eq("id", p.orgId)
      .is("company_description", null)
      .is("product_description", null)
      .select("id")
      .maybeSingle();
    if (!filled) return;
    const { voice_id, ...target } = draft.target;
    const { error } = await db.from("targets").insert({ ...target, voice_id: VOICE_IDS.includes(voice_id) ? voice_id : null, org_id: p.orgId, created_by: p.userId, kind: "practice" });
    if (error) throw new Error(error.message);
  } catch (err) {
    if (err instanceof SiteError) await logFunnel("site_fetch_failed", { subject: p.orgId, reason: err.kind, meta: { host: p.site.hostname } });
    else reportError(err, { where: "personalise_workspace", orgId: p.orgId, extra: { site: p.site.href } });
  }
}
