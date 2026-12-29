"use server";

import { after } from "next/server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { looksLikeBot, looksRandomName } from "@/lib/bot-check";
import { TOO_SHORT } from "@/lib/demo/boss";
import { boardPath, challengeBySlug, createChallenge, teamPath } from "@/lib/demo/challenge";
import { DEMO_COOKIE, clientIp, currentDemo, demoCookieValue } from "@/lib/demo/session";
import { DEMO_COOKIE_OPTIONS, startDemo } from "@/lib/demo/start";
import { emailDomain, validateTrialEmail } from "@/lib/email/business";
import { sendMail } from "@/lib/email/send";
import { templates } from "@/lib/email/templates";
import { logFunnel } from "@/lib/funnel";
import { reportError } from "@/lib/sentry";
import { absoluteUrl } from "@/lib/site";
import { safeName } from "@/lib/text/person-name";

export interface ChallengeState {
  error?: string;
  values?: { team: string; email: string };
}

const text = (f: FormData, key: string) => (typeof f.get(key) === "string" ? String(f.get(key)) : "");

/** A manager makes a challenge: the board opens straight away and both links go to their inbox. */
export async function startChallenge(_prev: ChallengeState, formData: FormData): Promise<ChallengeState> {
  const values = { team: text(formData, "team").slice(0, 60), email: text(formData, "email").slice(0, 200) };
  const team = safeName(values.team, "", 60);
  if (team.length < 2) return { error: "Give your team a name your reps will recognise.", values };
  const email = z.string().trim().toLowerCase().email().safeParse(values.email);
  if (!email.success) return { error: "Enter a valid email address.", values };
  // The links are emailed, so a bot must not be able to point that at other people.
  if (looksLikeBot(formData)) return { error: "Something went wrong. Try again in a minute.", values };
  // Bots type random letters here too. A real team written as one long word gets told how to pass.
  if (looksRandomName(team)) return { error: "Put spaces between the words in your team name, so your reps recognise it.", values };
  const check = await validateTrialEmail(email.data);
  if (!check.ok) return { error: check.reason === "disposable" ? "We send the links by email, so use an address you can read them at." : check.message, values };

  const made = await createChallenge({ team, email: email.data, domain: check.domain ?? emailDomain(email.data), personal: check.domain === null, ip: await clientIp() });
  if ("error" in made) return { error: made.error, values };
  await logFunnel("challenge_created", { email: email.data, subject: made.id });
  after(() => sendMail({ to: made.email, ...templates.challengeCreated({ teamLink: absoluteUrl(teamPath(made)), boardLink: absoluteUrl(boardPath(made)) }) }).catch((err) => reportError(err, { where: "challenge_email", extra: { challengeId: made.id } })));
  redirect(`${boardPath(made)}?new=1`);
}

export interface ChallengeCallState {
  error?: string;
  name?: string;
}

/** A rep joins from the team link: a first name, then the phone. */
export async function callForChallenge(slug: string, _prev: ChallengeCallState, formData: FormData): Promise<ChallengeCallState> {
  const raw = text(formData, "name").slice(0, 30);
  const name = safeName(raw, "", 30);
  if (!name) return { error: "Add your first name, so your manager knows who called.", name: raw };
  const challenge = await challengeBySlug(slug);
  if (!challenge) return { error: "This challenge no longer exists. Ask your manager for a new link.", name: raw };

  // One go each on this browser. A call that dropped or was too short to score is not a go.
  const last = await currentDemo();
  if (last?.challenge_id === challenge.id) {
    if (last.status === "created" && !last.prompt_hash) redirect("/karen/call");
    if (last.status !== "failed" && last.error !== TOO_SHORT) redirect("/karen/result");
  }
  const result = await startDemo({ method: "call", challenge: { id: challenge.id, name }, source: { source_path: "/challenge", objection: null } });
  if ("waitlisted" in result) return { error: "Karen's taken all the calls she'll take today. Come back tomorrow.", name: raw };
  if ("error" in result) return { error: result.error, name: raw };
  (await cookies()).set(DEMO_COOKIE, demoCookieValue(result.id), DEMO_COOKIE_OPTIONS);
  redirect("/karen/call");
}
