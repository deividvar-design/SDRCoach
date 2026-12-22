import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAdminEmail } from "@/lib/auth";
import { reportError } from "@/lib/sentry";
import { safeName } from "@/lib/text/person-name";
import { sendMail } from "./send";
import { templates } from "./templates";

type Db = ReturnType<typeof createAdminClient>;

/** Nothing below sends anything until this is true. It waits for the wording to be approved. */
export const FIRST_CALL_REMINDER_ON: boolean = false;

const DAY = 86_400_000;
/**
 * The job runs once a day, so "a day later" is a window exactly one day wide: everyone falls into it once, 20 to 44
 * hours after signing up, and it closes before the day-two email opens.
 */
export const REMIND_FROM_DAYS = 0.85;
export const REMIND_UNTIL_DAYS = 1.85;

export function reminderDue(createdAt: string, now: number) {
  const age = (now - new Date(createdAt).getTime()) / DAY;
  return age >= REMIND_FROM_DAYS && age < REMIND_UNTIL_DAYS;
}

/**
 * People with an account and no workspace: they signed in, often with Google to call Karen, and stopped there. One
 * email each, ever. Left out: addresses nobody confirmed or signed in with (bots push other people's through the
 * form), anyone with an invite waiting, founders, and anyone who opted out of Karen emails.
 */
export async function remindAccountsWithoutWorkspace(db: Db, now: number): Promise<number> {
  const { data: people, error } = await db
    .from("profiles")
    .select("id, email, full_name")
    .gt("created_at", new Date(now - REMIND_UNTIL_DAYS * DAY).toISOString())
    .lte("created_at", new Date(now - REMIND_FROM_DAYS * DAY).toISOString())
    .limit(200);
  if (error) throw new Error(error.message);

  let sent = 0;
  for (const p of people ?? []) {
    try {
      if (await remindOne(db, p)) sent += 1;
    } catch (err) {
      reportError(err, { where: "first_call_reminder", extra: { userId: p.id } });
    }
  }
  return sent;
}

async function remindOne(db: Db, p: { id: string; email: string | null; full_name: string | null }) {
  const { data: membership, error: memberError } = await db.from("memberships").select("id").eq("user_id", p.id).limit(1).maybeSingle();
  if (memberError) throw new Error(memberError.message);
  if (membership) return false;

  const { data: auth } = await db.auth.admin.getUserById(p.id);
  const email = auth.user?.email?.toLowerCase();
  if (!email || !auth.user?.email_confirmed_at || !auth.user.last_sign_in_at || isAdminEmail(email)) return false;

  const [{ data: invite }, { data: demos }] = await Promise.all([
    db.from("invites").select("id").eq("email", email).is("accepted_at", null).limit(1).maybeSingle(),
    db.from("demo_calls").select("status, followup_sent_at").eq("email", email).limit(20),
  ]);
  // The Karen follow-up only goes out on day two, so a stamp this early means they clicked "no more emails".
  if (invite || demos?.some((d) => d.followup_sent_at)) return false;

  // The unique key is the claim: two overlapping runs cannot both insert it.
  const key = `first_call_reminder:${p.id}`;
  const { error: claim } = await db.from("funnel_events").insert({ kind: "first_call_reminder", subject: p.id, dedupe_key: key, meta: {} });
  if (claim?.code === "23505") return false;
  if (claim) throw new Error(claim.message);
  try {
    await sendMail({ to: email, ...templates.accountReminder({ firstName: safeName(p.full_name, "there").split(" ")[0]!, calledKaren: Boolean(demos?.some((d) => d.status === "scored")) }) });
    return true;
  } catch (err) {
    await db.from("funnel_events").delete().eq("dedupe_key", key);
    throw err;
  }
}
