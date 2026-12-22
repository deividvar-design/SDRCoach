import { pageMetadata } from "@/lib/seo";
import { PLANS, TRIAL } from "@/lib/billing/plans";
import { Glow } from "@/components/marketing/glow";
import { bookingUrl } from "@/content/booking";
import { FeatureRow } from "@/components/marketing/feature-row";
import { CtaBand, Eyebrow, H2, ProofSection, Section } from "@/components/marketing/sections";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { CtaLink } from "@/components/analytics/cta-link";
import { JsonLd, faqLd } from "@/components/seo/json-ld";
import { TestimonialCard } from "@/components/marketing/testimonial";
import { SALESFORGE } from "@/content/testimonials";

/** Call allowances quoted in the copy, from the plans so the page never disagrees with pricing. */
const STARTER_CALLS = PLANS.find((p) => p.id === "starter")?.callsPerSeat ?? 40;
const TEAM_CALLS = PLANS.find((p) => p.id === "team")?.callsPerSeat ?? 80;

export const metadata = pageMetadata({
  title: "For sales managers: ramp SDRs on fake calls first",
  description: "Ramp new SDRs in days, see each rep's weakest skill and the objections the team fumbles, and get a Monday digest of the floor before the real outreach starts.",
  path: "/for-managers",
  card: ["page", "for-managers"],
});

const FAQ: [string, string][] = [
            ["Will reps game it?", "They can try. The prospect decides the outcome from its own words, the grader is calibrated so a nine is rare, the prospect brief is server-checked on every call, and you can read every transcript. Gaming it is harder than just getting better."],
            ["How long does setup take?", "Under ten minutes. Create the workspace, describe what you sell, invite reps. Six ramp personas and three boss fights are ready before the first invite is accepted, and the dashboard walks you through the rest."],
            ["Does it replace live coaching?", "No. It replaces the fifty calls you had to listen to before you knew what to coach. The report tells you where to spend your twenty minutes."],
            ["What does it cost?", `You pay per rep, and each seat adds calls to one pool the team shares. A Starter seat adds ${STARTER_CALLS} calls a month and a Team seat ${TEAM_CALLS}. The free trial gives you ${TRIAL.calls} calls over ${TRIAL.days} days. Prices are on the pricing page.`],
          ];

export default function ForManagersPage() {
  return (
    <>
      <JsonLd data={faqLd(FAQ.map(([q, a]) => ({ q, a })))} />
      <Glow>
      <Section className="pt-14 md:pt-20">
        <div className="max-w-3xl">
          <Eyebrow>For sales managers</Eyebrow>
          <h1 className="font-display mt-4 text-5xl text-balance md:text-6xl">Stop ramping reps on your real pipeline.</h1>
          <p className="text-muted-foreground mt-6 text-lg text-balance">
            A new SDR's first fifty dials are the worst calls your prospects will ever get. Let them make those calls on AI prospects first, score every one, and put them on the phones when the numbers say they're ready.
          </p>
          <p className="text-muted-foreground mt-4">
            Not sure where your team breaks? Start with <Link href="/objections" className="text-foreground underline underline-offset-4">the fifteen objections new reps fumble most</Link>, or <Link href="/blog/average-sdr-ramp-time" className="text-foreground underline underline-offset-4">what a three-month ramp actually looks like</Link>.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button size="lg" variant="signal" asChild><Link href="/signup">Start free trial</Link></Button>
            <Button size="lg" variant="outline" asChild><Link href="/pricing">See pricing</Link></Button>
          </div>
          <p className="text-muted-foreground mt-4 text-sm">Running 3+ SDRs? <CtaLink ctaId="managers_founding_partner" href="/founding-partners" className="text-foreground underline underline-offset-4">Apply for a founding-partner pilot</CtaLink>, set up for you from your website.</p>
        </div>
      </Section>
      </Glow>

      <Section>
        <div className="stage text-paper flex flex-col gap-6 rounded-3xl p-7 md:flex-row md:items-center md:justify-between md:p-10">
          <div className="max-w-xl space-y-2">
            <h2 className="font-display text-4xl text-balance">Find out who survives Karen.</h2>
            <p className="text-paper/75">Send your team one link. Each rep cold calls our rudest prospect, and you see everyone&apos;s time, score and weakest skill on one page. Free, no accounts.</p>
          </div>
          <Button size="lg" variant="signal" className="shrink-0" asChild><CtaLink ctaId="managers_team_challenge" href="/challenge">Challenge my team</CtaLink></Button>
        </div>
      </Section>

      <Section className="space-y-24 border-t">
        <FeatureRow
          eyebrow="Ramp"
          title="Day one to first booked meeting in days, not weeks."
          body={<><p>New hires dial the same targets your team is working this quarter. Level 1 builds the opener and the ask. Level 3 is the real thing: a senior buyer who interrupts, challenges and tries to hang up.</p><p>Every call ends with a score, a transcript and one concrete thing to do differently. Reps run twenty calls in an afternoon. That used to be a month of burned prospects.</p></>}
          image="/screens/call.png"
          alt="The live call screen: prospect card, level badge, timer and live transcript"
        />
        <FeatureRow
          flip
          eyebrow="Visibility"
          title="See every rep's weakest skill and the objections they fumble."
          body={<><p>Six dimensions on every reviewed call, the same rubric for everyone: opener, reason for call, discovery, objection handling, value proposition, close. Weighted the way meetings actually get booked.</p><p>The coaching view puts the whole team on one heatmap, weakest first, and ranks every objection prospects raised by how often it was handled cleanly and who struggles with it. The per-rep view shows the trend and every call underneath.</p></>}
          image="/screens/coaching.png"
          alt="Coaching view: skills by rep heatmap and the most frequent objections"
        />
        <FeatureRow
          eyebrow="Team"
          title="See who dialed, who booked, and who went quiet."
          body={<><p>One table per workspace: calls, meetings booked and average score per rep, with a drill-down into every call they made. Invite reps by email, set roles, remove a seat when someone leaves.</p><p>Leave a note on any call and it lands on the rep's dashboard next to their streak and personal best.</p></>}
          image="/screens/team.png"
          alt="Team page with per-member stats"
        />
        <FeatureRow
          flip
          eyebrow="Momentum"
          title="Streaks, personal bests, a leaderboard the floor can see."
          body={<><p>The loop is call, prospect's verdict, one thing to try, call again. Reviews are one click, so a rep who already knows a call went badly is not forced to sit through the score. Streaks and a weekly board make reps come back on their own.</p><p>Every Monday you get the week in one email: calls, bookings, top rep, weakest skill, most mishandled objection.</p></>}
          image="/screens/dashboard.png"
          alt="Rep dashboard with streak, average score, meetings booked and leaderboard"
        />
      </Section>

      {/* A manager, in his words, after the product tour and before the numbers. */}
      <TestimonialCard t={SALESFORGE} />

      <ProofSection />

      <Section className="border-t">
        <Eyebrow>Questions managers ask</Eyebrow>
        <H2>Straight answers.</H2>
        <dl className="mt-8 grid gap-6 md:grid-cols-2">
          {FAQ.map(([q, a]) => (
            <div key={q} className="rounded-2xl border p-6">
              <dt className="font-medium">{q}</dt>
              <dd className="text-muted-foreground mt-2 text-sm">{a}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <CtaBand title="Put your next hire on the phones a week earlier." link={{ href: bookingUrl("managers_cta"), label: "Rather talk it through? Book a 30-minute call", ctaId: "managers_book_call" }} />
    </>
  );
}
