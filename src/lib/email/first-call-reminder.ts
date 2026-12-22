import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAdminEmail } from "@/lib/auth";
import { reportError } from "@/lib/sentry";
import { safeName } from "@/lib/text/person-name";
import { sendMail } from "./send";
import { templates } from "./templates";

type Db = ReturnType<typeof createAdminClient>;

/** The switch for both reminders. On since 22 December 2026, when the wording was approved. */
export const FIRST_CALL_REMINDER_ON: boolean = true;

const DAY = 86_400_000;
/**
 * The job runs once a day, so "a day later" is a window exactly one day wide: everyone falls into it once, 20 to 44
 * hours after signing up, and it closes before the day-two email opens.
 */
export const REMIND_FROM_DAYS = 0.85;
export const REMIND_UNTIL_DAYS = 1.85;

/**
 * One-off, approved on 22 December 2026: the same email to everyone who stopped at the same point before the reminder
 * existed. It runs with the daily job until `until`, so a send that failed gets a second go; nobody can get two,
 * because each person has a single claim. Delete this once that date has passed.
 */
export const BACKLOG = { since: "2026-09-01T00:00:00Z", until: "2026-12-25T00:00:00Z" };

/** The mail provider refuses bursts. */
const PAUSE_MS = 600;

export function reminderDue(createdAt: string, now: number) {
  const age = (now - new Date(createdAt).getTime()) / DAY;
  return age >= REMIND_FROM_DAYS && age < REMIND_UNTIL_DAYS;
}

/**
 * People with an account and no workspace: they signed in, often with Google to call Karen, and stopped there. One
 * email each, ever. Left out: addresses nobody confirmed or signed in with (bots push other people's through the
 * form), anyone a teammate ever invited (their workspace is someone else's), founders, and anyone who opted out of Karen emails.
 */
export async function remindAccountsWithoutWorkspace(db: Db, now: number, pauseMs = PAUSE_MS): Promise<number> {
  const backlog = now < Date.parse(BACKLOG.until);
  const { data: people, error } = await db
    .from("profiles")
    .select("id, email, full_name")
    .gt("created_at", backlog ? BACKLOG.since : new Date(now - REMIND_UNTIL_DAYS * DAY).toISOString())
    .lte("created_at", new Date(now - REMIND_FROM_DAYS * DAY).toISOString())
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(error.message);

  let sent = 0;
  for (const p of people ?? []) {
    try {
      if (!(await remindOne(db, p))) continue;
      sent += 1;
      await new Promise((r) => setTimeout(r, pauseMs));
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
    db.from("invites").select("id").eq("email", email).limit(1).maybeSingle(),
    db.from("demo_calls").select("status, created_at, followup_sent_at").eq("email", email).limit(20),
  ]);
  // "No more emails" and the day-two follow-up job leave the same stamp. The job never touches a call under two days
  // old, so an earlier one is a person opting out.
  const optedOut = demos?.some((d) => d.followup_sent_at && new Date(d.followup_sent_at).getTime() - new Date(d.created_at).getTime() < 2 * DAY);
  if (invite || optedOut) return false;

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
