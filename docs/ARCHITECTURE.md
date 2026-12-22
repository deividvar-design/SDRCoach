# 100 Dials architecture

## The product in one paragraph
A rep picks a **target** (a prospect persona their team actually calls), a **level** (warm / inbound / cold), and dials. ElevenLabs runs a live, interruptible voice conversation as the prospect. When the call ends, the transcript is stored and Claude grades it on a fixed rubric, producing a report the rep and their manager can read. Company call transcripts uploaded to the **knowledge base** ground both the persona (how prospects in this market talk and object) and the grader (what this team's playbook rewards).

## Tenancy and roles
- `organizations` → `memberships` (`owner` | `manager` | `rep`). One org per user for now; the model allows more.
- Reps: own calls, all live org targets.
- Managers/owners: everything in the org, plus team, invites, knowledge, org settings.
- Row-level security in Postgres is the security boundary. `requireViewer()`/`requireManager()` exist for UX and redirects.

## Call pipeline
One ElevenLabs agent serves every org (`ELEVENLABS_AGENT_ID`, created by `pnpm elevenlabs:setup`); every call overrides its prompt, first line and voice.

1. Browser `POST /api/calls` with target + level. Server builds the persona prompt (`src/lib/prompts/persona.ts`) from target, level brief, org context and the org's knowledge digests, inserts `call_sessions` (`created`), mints a WebRTC conversation token, and returns token + overrides. The API key never reaches the browser.
2. Browser plays a ringback tone, then `useConversation().startSession({ conversationToken, overrides })`. On connect it `POST /api/calls/:id/start` with the ElevenLabs conversation id (`live`). Transcript events render live client-side only.
3. On hang-up (either side; the agent has the `end_call` system tool and is told to use it) the browser `POST /api/calls/:id/end` (`ended`) and navigates to the report, which polls.
4. `finalizeCall` (`src/lib/calls/finalize.ts`, service role, idempotent via the `→ scoring` compare-and-set) runs in two phases. **Collect** always happens: fetch the conversation from ElevenLabs (polls up to a minute for analysis to be `done`, otherwise hands the session back to `ended` for a retry), store `call_transcripts`, compute deterministic metrics, record voice usage, take the prospect's decision from the agent's data collection, set `collected`. **Score** runs only once `review_requested_at` is set: the report page asks the rep whether they want the review (`ReviewPrompt`, server actions in `sessions/[id]/actions.ts`), so calls the rep already knows went badly never spend grader tokens. Scoring stores `call_scores` and sets `scored`. While a review is pending, `ReviewWatcher` in the app shell polls `/api/calls/pending` and pops a toast (plus a system notification if the tab is hidden) when the score lands.
5. The ElevenLabs post-call webhook (`/api/webhooks/elevenlabs`, HMAC verified) triggers the same finalize as a safety net for closed tabs.

**Every call rolls two dice** (`src/lib/domain/moods.ts`): where the prospect is (desk, open-plan office, car, city street, home, café, train station), which sets the sound bed `src/lib/audio/ambience.ts` generates in the browser, and how their day is going (normal, rushed, distracted, rough quarter, expecting another call, chatty, burned by a vendor). Boss fights roll at Level 3, which leaves out chatty. The free Karen call rolls from its own id with `seededRandom`, so the scorer recomputes the same roll. The mood id is `place:temperament`; older single ids still resolve for old reports.

**Booking is part of the call.** Once the prospect is interested it never proposes a time or hangs up itself: the rep asks, the two settle a slot (Warm-up takes the first specific time, Inbound and Cold turn the first one down), the rep confirms the details, then goodbye. The grader scores close on how the rep locked the meeting in, never below 5 just because the prospect offered the meeting, and not at all if they hung up before the rep could ask (`bookingCue` and `bookingSlot` in `persona.ts`, calibration in `score.ts`).

**Outcome is decided by the prospect.** The agent has two post-call data-collection fields (`outcome`, `outcome_reason`) extracted by ElevenLabs from the prospect's own closing words. The grader's inferred outcome is only the fallback.

## Scoring
`src/lib/scoring/rubric.ts` defines six dimensions scored 0 to 10: opener, reason_for_call, discovery, objection_handling, value_prop, close, with weights (reason for call, objections and close weigh most, matching what books meetings). Anchored in Gong's published analysis of 300M+ cold calls: explicit reason-for-call lifts success ~2x, "did I catch you at a bad time?" cuts it ~40%, the job of the call is to sell the meeting. A dimension's score is null when the call ended before the rep had a chance to use it (never for opener or reason_for_call): the overall is the weighted average of what was reached, capped at 6 when fewer than four skills were (`weightedOverall`). `SCALE_CHANGED_AT` marks when this scale began; nothing compares a score from before it with one from after. `metrics.ts` computes talk ratio, longest monologue, questions, fillers, first objection and interruptions deterministically from turn timings; they are shown next to the model's judgement and fed to it. `score.ts` uses `messages.parse` with a Zod schema on `claude-opus-5`.

Level recommendations (`src/lib/stats/progress.ts`): three calls averaging ≥ 7 at a level earns a "ready for the next level" nudge. Nothing is locked.

## Engagement loops
Streak (consecutive days with a call), personal best, weekly team leaderboard, level readiness, and a count-up score reveal straight after the call. Deliberately no locks or penalties: the loop is "call → immediate specific feedback → one concrete thing to try → call again".

## Knowledge grounding
Managers upload CSV/TXT exports (Gong, Chorus, dialers) or paste text. `src/lib/knowledge/parse.ts` normalises the common CSV shapes. Files land in the private `knowledge` bucket under `org_id/`, text in `knowledge_sources.raw_text`, and `digest.ts` has Claude extract objections with real phrasing, prospect tone, what worked, what failed and vocabulary. The latest five digests (never the raw text) feed two places. The grader gets the coaching side (what worked, what failed). The prospect prompt gets only the buyer-facing side (tone, objections in the buyers' own wording, vocabulary) through `marketVoice` in `src/lib/prompts/persona.ts`, because that prompt passes through the rep's browser; boss fights keep their fixed character and get none.

## Levels
Defined in `src/lib/domain/levels.ts`. The behavioural brief per level is what changes the ElevenLabs agent's disposition; target data changes *who* it is.

## Trials and billing
Self-serve signup is business-email only: `src/lib/email/business.ts` checks the address against the `free-email-domains` and `disposable-email-domains` lists (including subdomains), then confirms the domain has MX records. It runs in the signup action and again in the onboarding action before a workspace is created. Workspace creation goes through the service-role client (`create_organization` is executable only by `service_role`), so the check cannot be bypassed with a direct RPC call. Invited teammates skip the gate: their manager vouches for them.

**Sign-up to first call is one screen.** `/onboarding` asks for the company (pre-filled from a work address by `guessCompany`) and the recording consent, creates the workspace and opens the call screen with Dana on Warm-up. `personaliseWorkspace` reads their website after the response and fills in what they sell plus one buyer of their own, never overwriting anything typed meanwhile; the report after the first call (`NextProspect`) offers that buyer, or `/onboarding/context` when there was no site to read. Preview it with `SDRCOACH_DEMO=1 DEMO_NEW=1`.

**First-call reminder.** The daily job sends one email about a day after sign-up to an owner with no calls (`nudge_day1`) or to an account with no workspace (`remindAccountsWithoutWorkspace`). `FIRST_CALL_REMINDER_ON` in `src/lib/email/first-call-reminder.ts` switches both.

**Trial emails.** Five at most: welcome, the first-call reminder, three days left (15% off), trial ended, and one last email six days later that asks what stopped them and offers 20% off (`chase_breakup`; founding partners get `chase_feedback`, the same email without the discount). Add to these only by replacing one.

**Karen's result page.** One next step at a time: leave an email, then call Dana. Rematch, share, the objection page and the leaderboard are small links under the scorecard.

**Team challenge.** `/challenge` makes a `challenges` row: the slug opens the call page for reps, the 48-character board token opens the manager's results. Challenge calls are ordinary `demo_calls` with `challenge_id` and `challenge_name`; they skip the per-address, per-domain and per-connection limits and use `CHALLENGE_LIMITS` instead, still inside the daily total. The board shows name, time, score, weakest skill and outcome, never the transcript or email, because that is what reps are told.

Every new workspace gets the six practice personas from `src/content/practice-personas.ts` inserted on creation. Every new org is `plan = 'trial'` with `trial_call_limit = 10`, `trial_ends_at = now() + 14 days`, and a unique `trial_domain` so a company gets one trial. `src/lib/billing/trial.ts` computes status from connected calls only; `POST /api/calls` returns 402 with `code: "trial_exhausted"` when the trial is spent, the app shell shows a banner, and `/upgrade` shows the plans. Plans live in `src/lib/billing/plans.ts` and feed both `/pricing` and `/upgrade`. Stripe Checkout starts subscriptions, the customer portal manages them, and a signature-verified webhook syncs state (`src/lib/billing/sync.ts`).

## Internal admin console
`/admin` is visible only to emails in `ADMIN_EMAILS`; everyone else gets a 404. It reads with the service role across all workspaces: plan and trial state, seats, calls, and estimated cost from `usage_events`, which the scorer, the digest job and the call finalizer write (tokens, voice seconds, USD estimate from `src/lib/usage/pricing.ts`). Actions (extend trial, set plan and seats, notes) are recorded in `admin_actions`. Plan changes there override the app only and never touch Stripe.

## Theme
System light/dark with a manual override (`src/components/theme`). Tokens in `globals.css`: warm paper / warm graphite, ink primary, one hot "signal" colour reserved for live and dial states.

## Not yet built
SSO, usage metering for call allowances and overage, copying recordings into our own storage, live coaching hints during the call.

## Trust boundaries added in the hardening pass

- `call_sessions` is server-owned: reps have no insert or update grant. `POST /api/calls` inserts with the service role and stores a SHA-256 of the prospect prompt it issued; `finalizeCall` compares it with the override ElevenLabs recorded on the conversation and marks a mismatch `collected`/`incomplete` with `error = "prompt mismatch"`, never scored. One open call per rep and one voice usage row per session are unique indexes (migration 0012).
- Targets are manager-only. Target text, company context and the transcript are framed as evidence in both prompts; lengths are capped in the action.
- Every finalize claim bumps `finalize_attempts` and pins `ended_at`. Transcript still processing → hand back to `ended` (up to three waits); scorer failure → stay `collected` with the error and let the report retry; five attempts → stop. Collected data is written before scoring starts, so nothing is lost.
- Recovery paths: `/end` is compare-and-set; `/api/calls/[id]/finalize` (rep or manager) retries `ended`, `collected`+requested, and frees a `scoring` claim older than five minutes; `sweepStaleSessions` does the cheap status repairs inline and defers transcript fetches to `after()` on the dial path; the daily cron (exempt from the login proxy) sends emails first, then sweeps a capped batch.
- Team visibility (`organizations.reps_see_team`, default on) is enforced by `can_see_org_calls()` in the read policies for sessions, transcripts, scores and comments.
- `call_comments` (migration 0013) are notes on a call from anyone who can read it; the rep sees them on the dashboard. `profiles.email` is synced from `auth.users` by trigger so digests and the Team page never need admin lookups.
- Monday digest: `buildWeeklyDigest` aggregates the last seven days per workspace; `sendLifecycle` dedupes on `weekly_digest:<date>` per manager.
- Deleting a call (`deleteCall`) removes the ElevenLabs conversation too, so the privacy page's promise holds.
