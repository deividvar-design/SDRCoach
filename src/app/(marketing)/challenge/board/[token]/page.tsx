import { notFound } from "next/navigation";
import { CtaLink } from "@/components/analytics/cta-link";
import { Section } from "@/components/marketing/sections";
import { ScorePill } from "@/components/score-pill";
import { Button } from "@/components/ui/button";
import { TRIAL } from "@/lib/billing/plans";
import { CHALLENGE_LIMITS } from "@/lib/demo/boss";
import { challengeByToken, challengeCalls, teamPath } from "@/lib/demo/challenge";
import { boardRows, teamWeakest } from "@/lib/demo/challenge-board";
import { survivedLabel } from "@/lib/demo/share";
import { absoluteUrl } from "@/lib/site";
import { CopyTeamLink, RefreshBoard } from "./board-tools";

export const metadata = { title: "Your team's board", robots: { index: false, follow: false }, referrer: "no-referrer" as const };
export const dynamic = "force-dynamic";

/** The manager's private view. The token in the address is the only key. */
export default async function ChallengeBoardPage({ params, searchParams }: PageProps<"/challenge/board/[token]">) {
  const [{ token }, { new: fresh }] = await Promise.all([params, searchParams]);
  const challenge = await challengeByToken(token);
  if (!challenge) notFound();
  const calls = await challengeCalls(challenge.id);
  const rows = boardRows(calls);
  const done = rows.filter((r) => r.overall !== null);
  const weakest = teamWeakest(calls);
  const left = Math.max(0, CHALLENGE_LIMITS.calls - calls.length);
  const signup = challenge.personal_email ? "/signup" : `/signup?email=${encodeURIComponent(challenge.email)}`;

  return (
    <Section className="pt-14 md:pt-20">
      <RefreshBoard />
      <div className="mx-auto max-w-3xl">
        <p className="text-muted-foreground text-sm">Karen challenge</p>
        <h1 className="font-display mt-3 text-5xl text-balance break-words">{challenge.team}</h1>
        <p className="text-muted-foreground mt-4 text-lg">
          {rows.length === 0 ? "Nobody has called yet. Send your team the link and this page fills in on its own." : `${done.length} ${done.length === 1 ? "rep has" : "reps have"} finished. Ranked by time on the line. Low scores are normal: Karen is built to be hard.`}
        </p>

        <div className="bg-card mt-8 space-y-3 rounded-2xl border p-5 md:p-6">
          <h2 className="font-medium">Send this to your team</h2>
          <CopyTeamLink link={absoluteUrl(teamPath(challenge))} />
          <p className="text-muted-foreground text-sm">{left > 0 ? `${left} of ${CHALLENGE_LIMITS.calls} calls left.` : "All the calls in this challenge are used."} {fresh === "1" ? "We've emailed you both links. " : ""}Keep this page to yourself: anyone with its address can see the results.</p>
        </div>

        {rows.length > 0 && (
          <ol className="bg-card mt-6 divide-y overflow-hidden rounded-2xl border">
            {rows.map((r, i) => (
              <li key={r.id} className="grid grid-cols-[1.5rem_1fr_auto] items-center gap-x-4 px-5 py-4 md:px-6">
                <span className="text-muted-foreground text-sm font-semibold tabular-nums">{r.overall !== null ? i + 1 : ""}</span>
                <div className="min-w-0">
                  <div className="truncate font-semibold">{r.name}</div>
                  <div className="text-muted-foreground text-sm">{r.note ?? (r.won ? "Got past her. " : "") + (r.weakest ? `Weakest: ${r.weakest.toLowerCase()}` : "")}</div>
                </div>
                {r.overall !== null && (
                  <div className="flex items-center gap-4">
                    <span className="text-2xl font-semibold tracking-[-0.02em] tabular-nums"><span className="sr-only">Time on the line </span>{survivedLabel(r.seconds)}</span>
                    <span><span className="sr-only">Score </span><ScorePill value={r.overall} className="h-7 min-w-[42px] items-center justify-center rounded-lg px-2 text-sm font-semibold" /></span>
                  </div>
                )}
              </li>
            ))}
          </ol>
        )}

        {done.length > 0 && (
          <div className="stage text-paper mt-8 flex flex-col gap-5 rounded-2xl p-6 sm:flex-row sm:items-center sm:justify-between md:p-7">
            <div className="space-y-1.5">
              <h2 className="font-display text-3xl leading-tight">{weakest ? `Coach this first: ${weakest.label.toLowerCase()}.` : "Now give them calls they can win."}</h2>
              <p className="text-paper/75 text-sm">{weakest ? `It's the team's lowest skill, averaging ${weakest.avg.toFixed(1)}. ` : ""}In the trial, your reps practise on prospects built from your own accounts, from friendly to brutal, and you hear every call. {TRIAL.calls} calls, no card.</p>
            </div>
            <Button size="lg" variant="signal" className="shrink-0" asChild><CtaLink ctaId="challenge_board_trial" href={signup}>Start your team&apos;s trial</CtaLink></Button>
          </div>
        )}
      </div>
    </Section>
  );
}
