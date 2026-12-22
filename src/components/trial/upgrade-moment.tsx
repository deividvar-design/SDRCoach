import type { Viewer } from "@/lib/auth";
import { CtaLink } from "@/components/analytics/cta-link";
import { Button } from "@/components/ui/button";
import { canManage } from "@/lib/domain/roles";
import { formatMoney } from "@/lib/billing/currency";
import { viewerCurrency } from "@/lib/billing/currency-server";
import { foundingOffer } from "@/lib/billing/founding";
import { currentOffer } from "@/lib/billing/offers";
import { PLANS } from "@/lib/billing/plans";
import { trialStatus } from "@/lib/billing/trial";
import { trialCallCount } from "@/lib/billing/usage";
import { createAdminClient } from "@/lib/supabase/admin";
import { repStats } from "@/lib/trial/stats";
import { UPGRADE_AFTER_CALLS, progressLine } from "@/lib/trial/upgrade-moment";

/**
 * From someone's third scored call: how far they have come and what it costs to keep going. Only for people who can
 * buy, only while the trial still has calls; once it runs out, OutOfCalls takes over.
 */
export async function UpgradeMoment({ viewer }: { viewer: Viewer }) {
  if (viewer.org.plan !== "trial" || !canManage(viewer.membership.role)) return null;
  if (trialStatus(viewer.org, await trialCallCount(viewer.org.id)).exhausted) return null;
  const stats = await repStats(createAdminClient(), viewer.org.id, viewer.userId);
  if (stats.calls < UPGRADE_AFTER_CALLS) return null;

  const [currency, offer, founding] = await Promise.all([viewerCurrency(), currentOffer(viewer.org), foundingOffer(viewer.org)]);
  const starter = PLANS.find((p) => p.id === "starter")!;
  const price = (founding?.price.starter ?? starter.prices!)[currency].month;

  return (
    <section className="stage text-paper flex flex-col gap-5 rounded-2xl p-6 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-1.5">
        <h2 className="text-xl font-semibold">{progressLine(stats)}</h2>
        <p className="text-paper/75 max-w-prose text-sm">Keep going with {starter.callsPerSeat} calls a month per rep. {starter.name} is {formatMoney(price, currency)} per rep a month.{offer ? ` ${offer.line}` : ""}</p>
      </div>
      <Button variant="signal" size="lg" className="shrink-0" asChild><CtaLink ctaId="upgrade_moment" href="/upgrade">See plans</CtaLink></Button>
    </section>
  );
}
