import { challengeTeam } from "@/lib/demo/challenge";
import Link from "next/link";
import { AdsConversion } from "@/components/analytics/ads-conversion";
import { redirect } from "next/navigation";
import { currentDemo } from "@/lib/demo/session";
import { OUTCOME_TEXT } from "@/lib/domain/session-status";
import { reachedSkills, RUBRIC, RUBRIC_KEYS, type RubricKey } from "@/lib/scoring/rubric";
import { cn } from "@/lib/utils";
import { Eyebrow, Section } from "@/components/marketing/sections";
import { Button } from "@/components/ui/button";
import { ResultPoller } from "./result-poller";
import { LeaderboardForm } from "./leaderboard-form";
import { EmailStep } from "./email-step";
import { TrackOnMount } from "@/components/analytics/identify";
import { callKaren } from "../actions";
import { ShareButton } from "../share-button";
import { survivedLabel } from "@/lib/demo/share";
import { comparedToOthers } from "@/lib/demo/benchmark";
import { TRIAL } from "@/lib/billing/plans";
import { createClient } from "@/lib/supabase/server";
import { absoluteUrl } from "@/lib/site";
import { authMethod } from "@/lib/demo/source";
import { getObjectionPage } from "@/lib/objections";
import { CtaLink } from "@/components/analytics/cta-link";
import { CallKarenSubmit } from "@/components/marketing/call-karen-button";
import { TOO_SHORT } from "@/lib/demo/boss";

export const metadata = { title: "Your call with Karen", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function KarenResultPage() {
  const demo = await currentDemo();
  if (!demo) redirect("/karen?error=expired");
  if (demo.status === "created" || demo.status === "dialing") redirect("/karen/call");
  const pending = demo.status === "live" || demo.status === "ended" || demo.status === "scoring";
  // The call button starts without an address. The caller sees their time, score and first fix either way; the
  // six-skill breakdown and the rematch come with the email.
  const locked = !demo.email;
  const reached = demo.score ? reachedSkills(demo.score.dimensions).length : 0;
  let signup = demo.personal_email || !demo.email ? "/signup" : `/signup?email=${encodeURIComponent(demo.email)}`;
  // Signed in with the same Google account that made the call: the trial is one click away.
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  // Signed in already: /signup would only bounce them here.
  if (user) signup = "/onboarding";
  const viaGoogle = Boolean(user?.email && demo.email && user.email.toLowerCase() === demo.email);
  // The objection card that sent them here. Karen did not necessarily raise it; the line only reflects the page they came from.
  const team = demo.challenge_id ? await challengeTeam(demo.challenge_id) : null;
  const cameFrom = demo.objection ? getObjectionPage(demo.objection) : null;
  const forward = `mailto:?subject=${encodeURIComponent("Cold call practice for the team")}&body=${encodeURIComponent(`I just tried a cold call against an AI prospect on 100 Dials${demo.share_slug ? ` (my scorecard: ${absoluteUrl(`/karen/score/${demo.share_slug}`)})` : ""}. It does this for a whole SDR team, on prospects built from our own accounts. Ten free calls to try it: ${absoluteUrl("/signup")}`)}`;

  return (
    <Section className="pt-14 md:pt-20">
      <ResultPoller pending={pending} />
      {demo.status === "scored" && <AdsConversion kind="karen" id={demo.id} email={demo.email} />}
      {/* Scored calls are reported from the server to the analytics id the call started with; this covers a call that started before consent. */}
      {demo.status === "scored" && !demo.analytics_id && <TrackOnMount event="karen_call_completed" props={{ source_path: demo.source_path, objection: demo.objection, auth_method: authMethod(demo.method), duration_seconds: demo.duration_seconds ?? 0, score: Number(demo.overall ?? 0), outcome: demo.outcome, demo_id: demo.id }} />}
      <div className="mx-auto max-w-3xl">
        <Eyebrow>Your call with Karen</Eyebrow>
        {pending ? (
          <>
            <h1 className="font-display mt-4 text-5xl text-balance">The coach is reviewing it.</h1>
            <p className="text-muted-foreground mt-4 text-lg">About a minute. The transcript is being pulled, then six skills are scored and your report is written. This page updates itself.</p>
            {locked && <div className="mt-8"><EmailStep pending /></div>}
            {/* The minute of waiting is the most attentive minute of the visit. The trial opens in a new tab so this page keeps polling. */}
            <div className="bg-card mt-8 flex flex-col gap-4 rounded-2xl border p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="font-medium">While the coach works: this, for your whole team.</div>
                <div className="text-muted-foreground text-sm">Prospects built from your own target accounts, three levels, every call scored like this one. Ten free calls, no card. Opens in a new tab; your scorecard stays here.</div>
              </div>
              <Button variant="signal" className="shrink-0" asChild>
                <CtaLink ctaId="result_pending_trial" href={signup} target="_blank" rel="noopener">Start the team trial</CtaLink>
              </Button>
            </div>
          </>
        ) : demo.error === TOO_SHORT && !demo.score ? (
          <>
            <h1 className="font-display mt-4 text-5xl text-balance">Too short to score.</h1>
            <p className="text-muted-foreground mt-4 text-lg">{demo.outcome_reason} Karen is still at her desk.</p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <form action={callKaren}>
                {demo.email && <input type="hidden" name="rematch" value="1" />}
                <CallKarenSubmit className="h-12 w-auto px-6 text-base">Call Karen again</CallKarenSubmit>
              </form>
              <Button size="lg" variant="outline" asChild><Link href={signup}>Start a free trial</Link></Button>
            </div>
          </>
        ) : demo.status === "failed" || !demo.score ? (
          <>
            <h1 className="font-display mt-4 text-5xl text-balance">{demo.status === "failed" && !demo.outcome_reason ? "We couldn't score that one." : "That one did not go through."}</h1>
            <p className="text-muted-foreground mt-4 text-lg">{demo.outcome_reason ?? "The call happened, but the coach could not finish reviewing it. That's on us, not you."}</p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <form action={callKaren}>
                {demo.email && <input type="hidden" name="rematch" value="1" />}
                <CallKarenSubmit className="h-12 w-auto px-6 text-base">Call Karen again</CallKarenSubmit>
              </form>
              <Button size="lg" variant="outline" asChild><Link href={signup}>Start a free trial</Link></Button>
            </div>
          </>
        ) : (
          <>
            <h1 className="font-display mt-4 text-5xl text-balance">{demo.outcome === "meeting_booked" || demo.outcome === "callback" ? "You got past Karen." : `You lasted ${survivedLabel(demo.duration_seconds)}.`}</h1>
            <p className="mt-4 text-lg">{comparedToOthers(demo.duration_seconds)}</p>
            <p className="text-muted-foreground mt-2">
              <span className="text-foreground">{OUTCOME_TEXT[demo.outcome ?? ""] ?? "Ended"}.</span> {demo.outcome_reason}
            </p>
            {team && <p className="border-signal/50 mt-4 rounded-xl border px-4 py-3 text-sm">You&apos;re on the {team} board. Whoever sent you the link sees your first name, time, score, weakest skill and how it ended.</p>}
            {/* Open to everyone: something worth having before anything is asked for. */}
            <div className="bg-card mt-8 rounded-2xl border p-6 md:p-7">
              <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                <h2 className="text-xl font-semibold">Fix this first</h2>
                <p className="text-muted-foreground text-sm">Coach's score <span className="text-foreground tabular font-semibold">{Number(demo.overall ?? 0).toFixed(1)}</span> out of 10{reached < RUBRIC_KEYS.length ? `, on the ${reached} of ${RUBRIC_KEYS.length} skills you got to use` : ""}</p>
              </div>
              <p className="mt-3 text-lg leading-relaxed">{demo.score.improvements[0]}</p>
              {demo.score.strengths[0] && (
                <div className="mt-5 border-t pt-5">
                  <h3 className="text-sm font-medium">What worked</h3>
                  <p className="text-muted-foreground mt-1.5 text-sm">{demo.score.strengths[0]}</p>
                </div>
              )}
            </div>
            {locked ? (
              <div className="mt-6"><EmailStep pending={false} /></div>
            ) : (
              <>
                {demo.method !== "rematch" && (
                  <form action={callKaren} className="bg-card mt-6 flex flex-col gap-3 rounded-2xl border p-5 sm:flex-row sm:items-center sm:justify-between">
                    <input type="hidden" name="rematch" value="1" />
                    <div>
                      <div className="font-medium">Now call her again with that one fix.</div>
                      <div className="text-muted-foreground text-sm">One rematch per person. Same Karen, same three minutes, and the coach scores the difference.</div>
                    </div>
                    <Button type="submit" variant="signal" className="shrink-0">Rematch</Button>
                  </form>
                )}
                <h2 className="mt-10 text-xl font-semibold">Your six skills</h2>
                <dl className="bg-card mt-3 divide-y rounded-2xl border px-6">
                  {(Object.keys(RUBRIC) as RubricKey[]).map((k) => (
                    <div key={k} className="flex items-center justify-between gap-4 py-3">
                      <dt className="text-sm">{RUBRIC[k].label}</dt>
                      <dd className={cn("tabular", demo.score!.dimensions[k].score == null ? "text-muted-foreground text-sm" : "font-medium")}>{demo.score!.dimensions[k].score ?? "Not reached"}</dd>
                    </div>
                  ))}
                </dl>
              </>
            )}
            <div className="bg-card mt-6 flex flex-col gap-4 rounded-2xl border p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="font-medium">Want a call you can win? Start with Dana.</div>
                <div className="text-muted-foreground text-sm">She runs operations at a freight company, and on Warm-up she's friendly and curious. She's in every free trial: {TRIAL.calls} calls, no card, plus prospects built from your own accounts.</div>
                <div className="text-muted-foreground mt-1 text-sm">Running 3+ SDRs? <CtaLink ctaId="report_founding_partner" href="/founding-partners" className="text-foreground underline underline-offset-4">Apply for a founding-partner pilot</CtaLink>, set up for you.</div>
                {cameFrom && (
                  <div className="text-muted-foreground mt-2 text-sm">
                    You came from: &lsquo;{cameFrom.phrasings[0] ?? cameFrom.label}&rsquo;. <CtaLink ctaId="report_objection_page" href={`/objections/${cameFrom.slug}`} className="text-foreground underline underline-offset-4">Read how to handle it →</CtaLink>
                  </div>
                )}
              </div>
              <Button variant="signal" className="shrink-0" asChild><CtaLink ctaId="report_trial" href={signup}>Call Dana free</CtaLink></Button>
            </div>
            {!locked && (
              <>
                <p className="text-muted-foreground mt-8 text-sm">The full report, with the coach's notes on every skill, is in your inbox{demo.email_sent_at ? "" : " shortly"}.</p>
                {demo.share_slug && (
                  <div className="bg-card mt-8 rounded-2xl border p-6">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <div className="font-medium">You lasted {survivedLabel(demo.duration_seconds)}. Tell someone.</div>
                        <div className="text-muted-foreground text-sm">Your scorecard has a public page. It shows the time, the score and one line from the coach, nothing else.</div>
                      </div>
                      <ShareButton path={`/karen/score/${demo.share_slug}`} survived={survivedLabel(demo.duration_seconds)} score={Number(demo.overall ?? 0)} />
                    </div>
                    <div className="mt-5 border-t pt-5">
                      <div className="mb-3 text-sm font-medium">Put yourself on this month's <Link href="/karen/leaderboard" className="underline underline-offset-4">leaderboard</Link></div>
                      <LeaderboardForm joined={demo.leaderboard_opt_in} name={demo.display_name} />
                    </div>
                  </div>
                )}
                {!team && <p className="text-muted-foreground mt-8 text-sm">Run a team? <CtaLink ctaId="report_team_challenge" href="/challenge" className="text-foreground underline underline-offset-4">Send them one link and see who lasts longest</CtaLink>.</p>}
                {demo.personal_email ? (
                  <div className="stage text-paper mt-10 flex flex-col gap-5 rounded-2xl p-6 sm:flex-row sm:items-center sm:justify-between md:p-7">
                    <div className="space-y-1.5">
                      <div className="font-display text-3xl leading-tight">Your team should see this.</div>
                      <div className="text-paper/75 text-sm">100 Dials does this for a whole SDR team, on prospects built from your own accounts. The note to your manager is written; it links your scorecard and the ten-call trial.</div>
                    </div>
                    <div className="flex shrink-0 flex-col gap-2">
                      <Button size="lg" variant="signal" asChild><a href={forward}>Forward to my manager</a></Button>
                      <Button size="lg" variant="outline" className="text-paper border-white/30 bg-transparent hover:bg-white/10 hover:text-paper" asChild><Link href={viaGoogle ? "/onboarding" : "/signup"}>Start my trial</Link></Button>
                    </div>
                  </div>
                ) : (
                  <div className="stage text-paper mt-10 flex flex-col gap-5 rounded-2xl p-6 sm:flex-row sm:items-center sm:justify-between md:p-7">
                    <div className="space-y-1.5">
                      {viaGoogle && demo.email && <div className="dial text-paper/60 text-xs">SIGNED IN WITH GOOGLE · {demo.email.toUpperCase()}</div>}
                      <div className="font-display text-3xl leading-tight">{viaGoogle ? `Your trial for ${demo.domain} is one click away.` : "Now try it on your own accounts."}</div>
                      <div className="text-paper/75 text-sm">Prospects built from your own accounts, three levels, every call scored like this. Ten free calls, no card. Invite your reps when you're ready.</div>
                    </div>
                    <Button size="lg" variant="signal" className="shrink-0" asChild><Link href={viaGoogle ? "/onboarding" : signup}>Start my 10 free calls</Link></Button>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>
    </Section>
  );
}
