import { Glow } from "@/components/marketing/glow";
import { Eyebrow, H2, Section } from "@/components/marketing/sections";
import { KarenClip } from "@/components/marketing/karen-clip";
import { pageMetadata } from "@/lib/seo";
import { ChallengeForm } from "./challenge-form";

export const metadata = pageMetadata({
  title: "Team challenge: which rep survives Karen?",
  description: "Send your SDRs one link. Each of them cold calls Karen, the rudest AI prospect we could build, and you see everyone's time, score and weakest skill.",
  path: "/challenge",
  card: ["page", "challenge"],
});

const STEPS: [string, string][] = [
  ["Send one link", "Drop it in Slack or your stand-up notes. Nobody needs an account."],
  ["Everyone calls Karen", "Three minutes at most, from a laptop or a phone. She doesn't take cold calls, and she'll say so."],
  ["You see the board", "Each rep's time on the line, score and weakest skill, as the calls come in."],
];

export default function ChallengePage() {
  return (
    <>
      <Glow>
        <Section className="pt-14 md:pt-20">
          <div className="grid gap-10 lg:grid-cols-[1.2fr_1fr] lg:gap-16">
            <div>
              <h1 className="font-display text-5xl leading-[0.98] text-balance md:text-7xl">Which of your reps survives Karen?</h1>
              <p className="text-muted-foreground mt-6 max-w-xl text-lg">Send your team one link. Each rep cold calls the rudest prospect we could build, and you see who stayed calm, who folded and what to coach first.</p>
              <div className="mt-6 max-w-sm"><KarenClip /></div>
            </div>
            <ChallengeForm />
          </div>
        </Section>
      </Glow>
      <Section>
        <Eyebrow>How it works</Eyebrow>
        <H2>Ten minutes of your Monday.</H2>
        <ol className="mt-8 grid gap-6 md:grid-cols-3">
          {STEPS.map(([title, body], i) => (
            <li key={title} className="rounded-2xl border p-6">
              <span className="text-signal-ink text-sm font-semibold tabular-nums">{i + 1}</span>
              <h3 className="mt-2 font-medium">{title}</h3>
              <p className="text-muted-foreground mt-2 text-sm">{body}</p>
            </li>
          ))}
        </ol>
        <p className="text-muted-foreground mt-8 max-w-prose text-sm">Reps are told what you'll see before they dial: their first name, time, score, weakest skill and how the call ended. Not the recording and not the transcript. Low scores are normal here, because Karen is built to be hard. She also swears and mocks how reps sell, never who they are, so check that suits your team before you send the link.</p>
      </Section>
    </>
  );
}
