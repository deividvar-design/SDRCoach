import { TranscriptSources } from "@/components/marketing/transcript-sources";
import { Glow } from "@/components/marketing/glow";
import { pageMetadata } from "@/lib/seo";
import { JsonLd, faqLd } from "@/components/seo/json-ld";
import Link from "next/link";
import { FeatureRow } from "@/components/marketing/feature-row";
import { CtaBand, Eyebrow, H2, ProofSection, Section } from "@/components/marketing/sections";
import { Button } from "@/components/ui/button";
import { CtaLink } from "@/components/analytics/cta-link";

export const metadata = pageMetadata({
  title: "For sales enablement: your call library, as practice",
  description: "Turn your call library into a training ground. Ground AI prospects in your real transcripts, grade every rep on one rubric, and measure skill week over week.",
  path: "/for-enablement",
  card: ["page", "for-enablement"],
});

const FAQ: [string, string][] = [
  ["Can AI roleplay be grounded in our own call recordings?", "Yes. Upload CSV or text exports of your real call transcripts from Gong, Chorus, Apollo or your dialler. 100 Dials extracts how your buyers talk, the objections they raise and the phrasing they use, and puts that in the prospect's mouth. Delete a source and its digest goes with it."],
  ["How are reps scored?", "Every call is scored on the same six skills: opener, reason for call, discovery, objection handling, value proposition and close, each out of ten with a rationale that quotes the rep's own words. Sixteen objection types are tagged with how the rep handled each one."],
  ["Does 100 Dials train AI models on our transcripts?", "No. Your transcripts ground your prospects and nothing else. Database, authentication and file storage are hosted in the EU, and a data processing agreement with the named list of subprocessors is available on request for every plan."],
  ["How do we measure skill over time?", "Managers get a heatmap of the six skills by rep, a table of the objections the team fumbles, per-rep trend charts and a Monday digest, so a programme can be measured week over week instead of judged from a few listened-to calls."],
];

export default function ForEnablementPage() {
  return (
    <>
      <JsonLd data={faqLd(FAQ.map(([q, a]) => ({ q, a })))} />
      <Glow>
      <Section className="pt-14 md:pt-20">
        <div className="max-w-3xl">
          <Eyebrow>For sales enablement</Eyebrow>
          <h1 className="font-display mt-4 text-5xl text-balance md:text-6xl">Your call library is a training ground. Use it.</h1>
          <p className="text-muted-foreground mt-6 text-lg text-balance">
            You have thousands of recorded calls and one rubric in a slide deck. 100 Dials turns the recordings into prospects that talk like your market and turns the rubric into a score on every ramp call, for every rep, every week.
          </p>
          <p className="text-muted-foreground mt-4">
            Before the trial, read <Link href="/blog/cold-call-scorecard-template" className="text-foreground underline underline-offset-4">the six-skill scorecard the coach uses</Link> and <Link href="/objections" className="text-foreground underline underline-offset-4">the objection library it grades against</Link>.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button size="lg" variant="signal" asChild><Link href="/signup">Start free trial</Link></Button>
            <Button size="lg" variant="outline" asChild><Link href="/trust">How we handle your data</Link></Button>
          </div>
          <TranscriptSources className="bg-card text-foreground mt-10 rounded-2xl px-5 py-4" />
        </div>
      </Section>
      </Glow>

      <Section className="space-y-24 border-t">
        <FeatureRow
          eyebrow="Grounding"
          title="Upload a quarter of calls. Prospects start sounding like your buyers."
          body={<><p>Drop in CSV or text exports from Gong, Chorus, Apollo, Fireflies or your dialler. 100 Dials extracts the objections your market actually raises, in the phrasing it uses, plus tone and the moves that booked meetings.</p><p>That digest, never the raw transcript, is injected into every persona and into the grader. Your reps ramp against your market's real pushback.</p></>}
          image="/screens/knowledge.png"
          alt="Knowledge page with uploaded transcripts and their digest status"
          cta={<CtaLink ctaId="enablement_grounding_karen" href="/karen?from=/for-enablement" className="text-foreground font-medium underline underline-offset-4">See a prospect built from a real call →</CtaLink>}
        />
        <FeatureRow
          flip
          eyebrow="One rubric"
          title="Every rep graded the same way, on evidence."
          body={<><p>Six dimensions anchored in published cold-call research and weighted toward what books meetings: reason for call, objection handling and the close carry the most.</p><p>Each score comes with a rationale quoting the rep's own words, plus deterministic stats the model cannot fudge: talk ratio, longest monologue, questions asked, filler words, time to first objection.</p></>}
          image="/screens/report.png"
          alt="Post-call report with overall score, coach summary, stats and dimension breakdown"
          cta={<CtaLink ctaId="enablement_rubric_report" href="/sample-report" className="-my-2 inline-block py-2 text-foreground font-medium underline underline-offset-4">See a sample scored report →</CtaLink>}
        />
        <FeatureRow
          eyebrow="Measurement"
          title="Skill over time, per rep and per dimension."
          body={<><p>Trend lines per rep. Weakest dimension highlighted. Levels recommended on evidence, three calls averaging seven or better, never locked. A team heatmap and an objection league table on the coaching view. CSV export per rep for the QBR instead of anecdotes.</p></>}
          image="/screens/rep.png"
          alt="Per-rep view with trend chart and dimension averages"
          cta={<Button size="lg" asChild><CtaLink ctaId="enablement_measurement_trial" href="/signup?from=/for-enablement">Start the 10-call trial</CtaLink></Button>}
        />
      </Section>

      <Section className="border-t">
        <Eyebrow>Built for programs, not demos</Eyebrow>
        <H2>What enablement teams get that a chatbot doesn't.</H2>
        <ul className="mt-8 grid gap-4 md:grid-cols-3">
          {[
            ["Real voice, real interruptions", "Full-duplex voice. The prospect cuts in when a rep monologues, the same as a buyer would."],
            ["Prospect-decided outcomes", "Booked, callback, info requested, rejected or hung up, judged from the prospect's own closing words. No self-reporting."],
            ["Your targets, your levels", "Real accounts alongside six built-in personas and three boss fights. Three difficulty levels with distinct behavioural briefs."],
            ["Recordings and transcripts", "Every call is replayable with key moments pinned to the transcript. Delete a call and it is gone, recording included."],
            ["Objections, tagged", "Sixteen objection types tagged on every reviewed call with how the rep handled them, so 'send me an email' has a number, not a feeling."],
            ["Roles and tenancy", "Owners, managers and reps. Reps see their own calls, or the whole team's when you turn that on. Managers see everything. Enforced in the database."],
            ["No training on your data", "Your transcripts ground your prospects and nothing else. Delete a source and its digest goes with it."],
          ].map(([t, b]) => (
            <li key={t} className="bg-card rounded-2xl border p-6">
              <h3 className="font-medium">{t}</h3>
              <p className="text-muted-foreground mt-2 text-sm">{b}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section className="border-t">
        <H2>Questions enablement teams ask first.</H2>
        <dl className="mt-8 divide-y">
          {FAQ.map(([q, a]) => (
            <div key={q} className="grid gap-2 py-5 md:grid-cols-[1fr_1.6fr]">
              <dt className="font-medium">{q}</dt>
              <dd className="text-muted-foreground">{a}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <ProofSection />
      <CtaBand
        title="Ground a prospect in your calls this afternoon."
        body="Ten free calls. Upload transcripts during the trial. Any email."
        primary={{ href: "/karen?from=/for-enablement", label: "Call Karen: 3 min, no signup", ctaId: "enablement_bottom_karen" }}
        secondary={null}
        link={{ href: "/signup", label: "Start free trial", ctaId: "enablement_bottom_trial" }}
      />
    </>
  );
}
