import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { KarenClip } from "@/components/marketing/karen-clip";
import { Glow } from "@/components/marketing/glow";
import { Section } from "@/components/marketing/sections";
import { KAREN_BRIEF } from "@/content/karen-brief";
import { KAREN } from "@/lib/demo/boss";
import { challengeBySlug } from "@/lib/demo/challenge";
import { absoluteUrl, SITE } from "@/lib/site";
import { ogPath } from "@/lib/og-cards";
import { ChallengeCallForm } from "./call-form";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/challenge/[slug]">): Promise<Metadata> {
  const challenge = await challengeBySlug((await params).slug);
  if (!challenge) return { title: "Challenge not found", robots: { index: false, follow: false } };
  const title = `${challenge.team}: can you survive Karen?`;
  return { title, description: "Three minutes on the phone with the rudest AI prospect we could build. No account.", robots: { index: false, follow: false }, openGraph: { title, images: [absoluteUrl(ogPath("page", "challenge", SITE.contentUpdated))] } };
}

/** The page a rep opens from their manager's link. */
export default async function JoinChallengePage({ params }: PageProps<"/challenge/[slug]">) {
  const challenge = await challengeBySlug((await params).slug);
  if (!challenge) notFound();
  return (
    <Glow>
      <Section className="pt-14 md:pt-20">
        <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr] lg:gap-16">
          <div>
            <p className="text-muted-foreground text-sm">{challenge.team} team challenge</p>
            <h1 className="font-display mt-3 text-5xl leading-[0.98] text-balance md:text-7xl">Can you survive Karen?</h1>
            <p className="text-muted-foreground mt-5 max-w-xl text-lg">{KAREN.name} runs procurement at {KAREN.company} and doesn&apos;t take cold calls. You get three minutes at most. Nobody expects you to book her. Staying calm is the win. She swears, so use a headset.</p>
          </div>
          <div className="bg-card text-foreground space-y-4 rounded-2xl border p-6 lg:self-start">
            <ChallengeCallForm slug={challenge.slug} />
            <p className="text-muted-foreground text-sm leading-relaxed">Whoever sent you this link will see your first name, time, score, weakest skill and how the call ended. They won&apos;t get the recording or the transcript. We record the call so we can score it. See the <Link href="/privacy" className="underline underline-offset-4">privacy policy</Link>.</p>
            <KarenClip />
          </div>
          <div className="rounded-2xl border p-6 lg:max-w-xl">
            <div className="text-muted-foreground text-xs">What you&apos;re selling</div>
            <p className="mt-2 text-sm"><span className="font-medium">{KAREN_BRIEF.company}.</span> {KAREN_BRIEF.oneLine}</p>
            <ul className="text-muted-foreground mt-3 list-disc space-y-1 pl-4 text-sm">{KAREN_BRIEF.points.map((p) => <li key={p}>{p}</li>)}</ul>
            <p className="mt-3 text-sm">Your goal: {KAREN_BRIEF.ask.charAt(0).toLowerCase() + KAREN_BRIEF.ask.slice(1)} This brief stays on screen while you talk.</p>
          </div>
        </div>
      </Section>
    </Glow>
  );
}
