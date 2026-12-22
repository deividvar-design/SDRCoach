/**
 * Hand-maintained mirror of supabase/migrations. Regenerate with
 * `supabase gen types typescript` once a project is linked.
 */
export type MemberRole = "owner" | "manager" | "rep";
export type Difficulty = "warm" | "inbound" | "cold";
export type SessionStatus = "created" | "live" | "ended" | "collected" | "scoring" | "scored" | "failed";
export type CallOutcome =
  | "meeting_booked"
  | "callback"
  | "info_sent"
  | "rejected"
  | "hung_up"
  | "incomplete";
export type SourceStatus = "pending" | "processing" | "ready" | "failed";
export type SourceKind = "call_transcript" | "script" | "playbook" | "objection_sheet";

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type TranscriptTurn = {
  role: "rep" | "prospect";
  /** Set when the agent spoke as the gatekeeper rather than the prospect. */
  speaker?: "gatekeeper";
  text: string;
  t_start_ms?: number;
  t_end_ms?: number;
  interrupted?: boolean;
}

export type ScoreDimension = {
  /** Null when the call ended before the rep had a chance to use the skill. Never counted as a zero. */
  score: number | null;
  rationale: string;
}

export type ScoreDimensions = {
  opener: ScoreDimension;
  reason_for_call: ScoreDimension;
  discovery: ScoreDimension;
  objection_handling: ScoreDimension;
  value_prop: ScoreDimension;
  close: ScoreDimension;
};

export type CallMetrics = {
  rep_talk_ratio: number;
  longest_rep_monologue_secs: number;
  rep_questions: number;
  filler_words: number;
  first_objection_secs: number | null;
  rep_turns: number;
  prospect_turns: number;
  interruptions_by_rep: number;
};

export type TargetKind = "real" | "practice" | "boss";

export type ScoreMoment = {
  t_ms: number;
  label: string;
  kind: "good" | "missed";
}

type Insert<T, Optional extends keyof T> = Omit<T, Optional> & Partial<Pick<T, Optional>>;

export type Organization = {
  id: string;
  name: string;
  slug: string;
  plan: string;
  seat_limit: number;
  company_description: string | null;
  product_description: string | null;
  ideal_customer_profile: string | null;
  reps_see_team: boolean;
  trial_call_limit: number;
  trial_ends_at: string;
  trial_domain: string | null;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  stripe_price_id: string | null;
  billing_interval: "month" | "quarter" | "year" | null;
  billing_currency: "usd" | "eur" | null;
  subscription_status: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  /** Extra calls earned through rewards, spent once a paid month's included calls are gone. Trials get calls added to their limit instead. */
  bonus_calls: number;
  /** Short code behind the workspace's referral link. */
  referral_code: string | null;
  referred_by_org_id: string | null;
  /** Set when a founding partner's access link was claimed: checkout offers the founding price after the public window. */
  partner_since: string | null;
  /** The affiliate whose link brought this workspace, when it was not another workspace's referral. */
  affiliate_id: string | null;
  created_at: string;
};

/** A trial workspace asking for more calls, reviewed by an admin. */
export type TrialExtensionRequest = {
  id: string;
  org_id: string;
  user_id: string;
  use_case: "ramping" | "testing" | "personal" | "other";
  people: number;
  decider: "me" | "manager" | "other";
  timeline: "month" | "quarter" | "none";
  need: string | null;
  status: "pending" | "approved" | "declined";
  calls: number | null;
  days: number | null;
  note: string | null;
  decided_at: string | null;
  decided_by: string | null;
  created_at: string;
};

/** An introduction a rep sent their manager from the out-of-calls screen, delivered by us in the rep's name. */
export type ManagerIntro = {
  id: string;
  org_id: string;
  user_id: string;
  manager_name: string;
  manager_email: string;
  note: string | null;
  sent_at: string | null;
  opened_at: string | null;
  opted_out_at: string | null;
  created_at: string;
};

/** When an admin last opened an admin section. */
export type AdminSeen = { admin_email: string; section: string; seen_at: string };

/** The country a workspace was created from, by IP at signup. Admin-only. */
export type WorkspaceCountry = { org_id: string; country: string; created_at: string };

/** Someone outside the product who shares a referral link for a share of what referred teams pay. */
export type Affiliate = {
  id: string;
  name: string;
  email: string;
  code: string;
  channel: string | null;
  payout_method: "paypal" | "bank";
  payout_details: string;
  status: "active" | "paused" | "closed";
  terms_accepted_at: string;
  ip: string | null;
  created_at: string;
};

/** A paid invoice, with any refund netted off later. The id is Stripe's invoice id. */
export type Payment = {
  id: string;
  org_id: string;
  amount_cents: number;
  refunded_cents: number;
  currency: "usd" | "eur";
  paid_at: string;
  created_at: string;
};

export type AffiliatePayout = {
  id: string;
  affiliate_id: string;
  currency: "usd" | "eur";
  amount_cents: number;
  period: string;
  paid_at: string;
  paid_by: string;
  note: string | null;
  created_at: string;
};

export type PartnerStatus = "pending" | "approved" | "rejected" | "released" | "completed";

/** The day-30 proof report, computed from the partner's own scored calls. */
export type PartnerReport = {
  calls: number;
  reps: number;
  callsPerRep: number;
  firstWeekAvg: number | null;
  lastWeekAvg: number | null;
  objectionFirst: number | null;
  objectionLast: number | null;
  firstWeekCalls: number;
  lastWeekCalls: number;
  computedAt: string;
};

/** A team's application to the founding-partner program, and how its pilot went. */
export type PartnerApplication = {
  id: string;
  name: string;
  email: string;
  role: string | null;
  company: string;
  website: string | null;
  sdr_count: number;
  start_by: string;
  kickoff_wanted: boolean;
  kickoff_times: string | null;
  notes: string | null;
  status: PartnerStatus;
  access_link_id: string | null;
  decided_at: string | null;
  decided_by: string | null;
  released_at: string | null;
  report: Json | null;
  report_token: string | null;
  report_sent_at: string | null;
  /** The manager's answers to the day-30 check-in questions. */
  checkin: Json | null;
  quote: string | null;
  quote_approved_at: string | null;
  ip: string | null;
  created_at: string;
};

/** An admin-issued link that creates an account and a workspace with a set call allowance. */
export type AccessLink = {
  id: string;
  token: string;
  email: string;
  company: string;
  calls: number;
  days: number;
  note: string | null;
  created_by: string;
  expires_at: string;
  claimed_at: string | null;
  revoked_at: string | null;
  org_id: string | null;
  user_id: string | null;
  /** The company website, and the context plus first buyer drafted from it when the link was created. */
  website: string | null;
  draft: Json | null;
  draft_error: string | null;
  created_at: string;
};

export type RewardClaim = {
  id: string;
  org_id: string;
  user_id: string | null;
  kind: "linkedin_post" | "x_post" | "scorecard_share" | "invite_rep" | "referral_trial" | "referral_paid";
  url: string | null;
  status: "pending" | "approved" | "rejected";
  calls: number;
  days: number;
  note: string | null;
  ref_org_id: string | null;
  ref_user_id: string | null;
  decided_at: string | null;
  decided_by: string | null;
  created_at: string;
};

export type BillingEvent = { id: string; type: string; received_at: string };
export type UsageEvent = {
  id: string;
  /** Null for a Karen demo call, which belongs to no workspace. */
  org_id: string | null;
  session_id: string | null;
  demo_id: string | null;
  provider: "anthropic" | "elevenlabs";
  kind: "score" | "digest" | "voice";
  model: string | null;
  input_tokens: number;
  output_tokens: number;
  cache_read_tokens: number;
  cache_write_tokens: number;
  seconds: number;
  cost_usd: number;
  created_at: string;
};
export type AdminAction = { id: string; admin_email: string; org_id: string | null; action: string; payload: Json | null; created_at: string };
export type Feedback = { id: string; org_id: string | null; user_id: string | null; email: string; name: string | null; role: string | null; page: string | null; user_agent: string | null; body: string; reply_ok: boolean; created_at: string };
export type DemoCall = {
  id: string;
  /** Null until the caller says where to send the scorecard; the call button asks after the call. */
  email: string | null;
  domain: string | null;
  ip: string | null;
  newsletter: boolean;
  status: "created" | "dialing" | "live" | "ended" | "scoring" | "scored" | "failed";
  elevenlabs_conversation_id: string | null;
  prompt_hash: string | null;
  finalize_attempts: number;
  scoring_started_at: string | null;
  mints: number;
  started_at: string | null;
  ended_at: string | null;
  duration_seconds: number | null;
  outcome: CallOutcome | null;
  outcome_reason: string | null;
  overall: number | null;
  score: { dimensions: ScoreDimensions; strengths: string[]; improvements: string[]; coach_summary: string } | null;
  transcript: TranscriptTurn[] | null;
  error: string | null;
  email_sent_at: string | null;
  followup_sent_at: string | null;
  /** Short public id for the shareable scorecard. Never the row id, which is the session secret. */
  share_slug: string | null;
  display_name: string | null;
  display_company: string | null;
  leaderboard_opt_in: boolean;
  shared_at: string | null;
  /** The company the caller typed, when the address said nothing useful (personal email). */
  company: string | null;
  personal_email: boolean;
  gclid: string | null;
  gbraid: string | null;
  wbraid: string | null;
  email_added_at: string | null;
  /** How the call was started: "call" (the button), "google" or the old "email" form. */
  method: string | null;
  /** The page the caller came from (?from=) and the objection card they clicked (?objection=), for analytics only. */
  source_path: string | null;
  objection: string | null;
  /** The browser's product-analytics id and session at the time of the call, so the scored report can be reported from the server. */
  analytics_id: string | null;
  analytics_session: string | null;
  /** Called through a manager's team link; the name is shown on that manager's board only. */
  challenge_id: string | null;
  challenge_name: string | null;
  created_at: string;
};

/** A manager's Karen challenge: the team calls through the slug, the manager reads the board with the token. */
export type Challenge = {
  id: string;
  slug: string;
  board_token: string;
  team: string;
  email: string;
  domain: string | null;
  personal_email: boolean;
  ip: string | null;
  created_at: string;
};

export type FunnelEvent = {
  id: string;
  kind: string;
  reason: string | null;
  email_domain: string | null;
  email_hash: string | null;
  subject: string | null;
  dedupe_key: string | null;
  meta: Record<string, unknown>;
  created_at: string;
};

export type CallbackCall = {
  id: string;
  user_id: string | null;
  phone: string;
  status: string;
  elevenlabs_conversation_id: string | null;
  outcome: string | null;
  duration_seconds: number | null;
  error: string | null;
  created_at: string;
};

export type EmailLog = { id: string; org_id: string; user_id: string | null; kind: string; sent_at: string };

export type Profile = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  email: string | null;
  /** When the rep confirmed the recording notice; null until their first call. */
  recording_ack_at: string | null;
  /** E.164, only when the rep asked for a callback. */
  phone: string | null;
  signup_reason: string | null;
  signup_goal: string | null;
  /** Which homepage headline the signup came from. */
  hero_variant: string | null;
  gclid: string | null;
  gbraid: string | null;
  wbraid: string | null;
  /** "team:year" style plan the person picked on the pricing page before signing up. */
  plan_intent: string | null;
  created_at: string;
}

export type CallComment = {
  id: string;
  session_id: string;
  org_id: string;
  author_id: string;
  body: string;
  created_at: string;
};

export type Membership = {
  id: string;
  org_id: string;
  user_id: string;
  role: MemberRole;
  manager_id: string | null;
  created_at: string;
}

export type Invite = {
  id: string;
  org_id: string;
  email: string;
  role: MemberRole;
  token: string;
  invited_by: string | null;
  expires_at: string;
  accepted_at: string | null;
  created_at: string;
}

export type Target = {
  id: string;
  org_id: string;
  created_by: string | null;
  name: string;
  title: string;
  company: string;
  industry: string | null;
  company_size: string | null;
  persona_notes: string | null;
  pain_points: string[];
  objections: string[];
  voice_id: string | null;
  is_archived: boolean;
  kind: TargetKind;
  created_at: string;
  updated_at: string;
};

export type CallSession = {
  id: string;
  org_id: string;
  user_id: string;
  target_id: string | null;
  difficulty: Difficulty;
  status: SessionStatus;
  outcome: CallOutcome | null;
  elevenlabs_conversation_id: string | null;
  elevenlabs_agent_id: string | null;
  started_at: string | null;
  ended_at: string | null;
  duration_seconds: number | null;
  audio_path: string | null;
  error: string | null;
  outcome_reason: string | null;
  metrics: CallMetrics | null;
  prospect_summary: string | null;
  review_requested_at: string | null;
  review_skipped_at: string | null;
  prompt_hash: string | null;
  finalize_attempts: number;
  /** Set on every scoring claim; the sweep and the retry route judge staleness from it. */
  scoring_started_at: string | null;
  /** Mood id from src/lib/domain/moods.ts, rolled per call. */
  mood: string | null;
  /** Whether an assistant or receptionist answered before the prospect. */
  gatekeeper: boolean;
  /** Dialed a boss-fight persona: shown on the report, left out of leaderboards and averages. */
  boss: boolean;
  created_at: string;
};

export type CallTranscript = {
  session_id: string;
  turns: TranscriptTurn[];
  full_text: string | null;
  created_at: string;
}

export type ScoreObjection = {
  kind: string;
  quote: string;
  t_ms: number;
  handled: "handled" | "partial" | "missed";
};

export type CallScore = {
  session_id: string;
  overall: number;
  dimensions: ScoreDimensions;
  strengths: string[];
  improvements: string[];
  coach_summary: string;
  moments: ScoreMoment[];
  objections: ScoreObjection[];
  model: string | null;
  created_at: string;
}

export type KnowledgeSource = {
  id: string;
  org_id: string;
  uploaded_by: string | null;
  name: string;
  kind: SourceKind;
  storage_path: string | null;
  raw_text: string | null;
  status: SourceStatus;
  summary: string | null;
  extracted: Json | null;
  error: string | null;
  created_at: string;
}

type Rel = {
  foreignKeyName: string;
  columns: string[];
  isOneToOne: boolean;
  referencedRelation: string;
  referencedColumns: string[];
};
type Table<R, I, Rels extends Rel[] = []> = { Row: R; Insert: I; Update: Partial<I>; Relationships: Rels };

export type Database = {
  public: {
    Tables: {
      organizations: Table<
        Organization,
        Insert<Organization, "id" | "plan" | "seat_limit" | "bonus_calls" | "referral_code" | "referred_by_org_id" | "partner_since" | "affiliate_id" | "company_description" | "product_description" | "ideal_customer_profile" | "reps_see_team" | "trial_call_limit" | "trial_ends_at" | "trial_domain" | "stripe_customer_id" | "stripe_subscription_id" | "stripe_price_id" | "billing_interval" | "billing_currency" | "subscription_status" | "current_period_end" | "cancel_at_period_end" | "created_at">
      >;
      billing_events: Table<BillingEvent, Insert<BillingEvent, "received_at">>;
      reward_claims: Table<RewardClaim, Insert<RewardClaim, "id" | "user_id" | "url" | "status" | "calls" | "days" | "note" | "ref_org_id" | "ref_user_id" | "decided_at" | "decided_by" | "created_at">>;
      demo_calls: Table<DemoCall, Insert<DemoCall, "id" | "email" | "domain" | "ip" | "newsletter" | "status" | "elevenlabs_conversation_id" | "prompt_hash" | "started_at" | "ended_at" | "duration_seconds" | "outcome" | "outcome_reason" | "overall" | "score" | "transcript" | "error" | "email_sent_at" | "followup_sent_at" | "finalize_attempts" | "scoring_started_at" | "mints" | "share_slug" | "display_name" | "display_company" | "leaderboard_opt_in" | "shared_at" | "company" | "personal_email" | "gclid" | "gbraid" | "wbraid" | "email_added_at" | "method" | "source_path" | "objection" | "analytics_id" | "analytics_session" | "challenge_id" | "challenge_name" | "created_at">>;
      challenges: Table<Challenge, Insert<Challenge, "id" | "domain" | "personal_email" | "ip" | "created_at">>;
      funnel_events: Table<FunnelEvent, Insert<FunnelEvent, "id" | "reason" | "email_domain" | "email_hash" | "subject" | "dedupe_key" | "meta" | "created_at">>;
      usage_events: Table<UsageEvent, Insert<UsageEvent, "id" | "org_id" | "session_id" | "demo_id" | "model" | "input_tokens" | "output_tokens" | "cache_read_tokens" | "cache_write_tokens" | "seconds" | "cost_usd" | "created_at">>;
      admin_actions: Table<AdminAction, Insert<AdminAction, "id" | "org_id" | "payload" | "created_at">>;
      email_log: Table<EmailLog, Insert<EmailLog, "id" | "user_id" | "sent_at">>;
      callback_calls: Table<CallbackCall, Insert<CallbackCall, "id" | "user_id" | "status" | "elevenlabs_conversation_id" | "outcome" | "duration_seconds" | "error" | "created_at">>;
      feedback: Table<
        Feedback,
        Insert<Feedback, "id" | "org_id" | "user_id" | "name" | "role" | "page" | "user_agent" | "reply_ok" | "created_at">,
        [
          { foreignKeyName: "feedback_org_id_fkey"; columns: ["org_id"]; isOneToOne: false; referencedRelation: "organizations"; referencedColumns: ["id"] },
          { foreignKeyName: "feedback_user_id_fkey"; columns: ["user_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
        ]
      >;
      profiles: Table<Profile, Insert<Profile, "full_name" | "avatar_url" | "email" | "recording_ack_at" | "phone" | "signup_reason" | "signup_goal" | "hero_variant" | "gclid" | "gbraid" | "wbraid" | "plan_intent" | "created_at">>;
      call_comments: Table<
        CallComment,
        Insert<CallComment, "id" | "created_at">,
        [
          { foreignKeyName: "call_comments_session_id_fkey"; columns: ["session_id"]; isOneToOne: false; referencedRelation: "call_sessions"; referencedColumns: ["id"] },
          { foreignKeyName: "call_comments_author_id_fkey"; columns: ["author_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
        ]
      >;
      memberships: Table<
        Membership,
        Insert<Membership, "id" | "role" | "manager_id" | "created_at">,
        [
          { foreignKeyName: "memberships_org_id_fkey"; columns: ["org_id"]; isOneToOne: false; referencedRelation: "organizations"; referencedColumns: ["id"] },
          { foreignKeyName: "memberships_user_id_fkey"; columns: ["user_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
          { foreignKeyName: "memberships_manager_id_fkey"; columns: ["manager_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
        ]
      >;
      admin_seen: Table<AdminSeen, Insert<AdminSeen, "seen_at">>;
      workspace_countries: Table<WorkspaceCountry, Insert<WorkspaceCountry, "created_at">>;
      trial_extension_requests: Table<TrialExtensionRequest, Insert<TrialExtensionRequest, "id" | "need" | "status" | "calls" | "days" | "note" | "decided_at" | "decided_by" | "created_at">>;
      manager_intros: Table<ManagerIntro, Insert<ManagerIntro, "id" | "note" | "sent_at" | "opened_at" | "opted_out_at" | "created_at">>;
      affiliates: Table<Affiliate, Insert<Affiliate, "id" | "channel" | "status" | "terms_accepted_at" | "ip" | "created_at">>;
      payments: Table<Payment, Insert<Payment, "refunded_cents" | "created_at">>;
      affiliate_payouts: Table<AffiliatePayout, Insert<AffiliatePayout, "id" | "note" | "paid_at" | "created_at">>;
      partner_applications: Table<PartnerApplication, Insert<PartnerApplication, "id" | "role" | "website" | "kickoff_wanted" | "kickoff_times" | "notes" | "status" | "access_link_id" | "decided_at" | "decided_by" | "released_at" | "report" | "report_token" | "report_sent_at" | "checkin" | "quote" | "quote_approved_at" | "ip" | "created_at">>;
      access_links: Table<AccessLink, Insert<AccessLink, "id" | "token" | "calls" | "days" | "note" | "expires_at" | "claimed_at" | "revoked_at" | "org_id" | "user_id" | "website" | "draft" | "draft_error" | "created_at">>;
      invites: Table<
        Invite,
        Insert<Invite, "id" | "role" | "token" | "invited_by" | "expires_at" | "accepted_at" | "created_at">,
        [
          { foreignKeyName: "invites_org_id_fkey"; columns: ["org_id"]; isOneToOne: false; referencedRelation: "organizations"; referencedColumns: ["id"] },
          { foreignKeyName: "invites_invited_by_fkey"; columns: ["invited_by"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
        ]
      >;
      targets: Table<
        Target,
        Insert<Target, "id" | "created_by" | "industry" | "company_size" | "persona_notes" | "pain_points" | "objections" | "voice_id" | "is_archived" | "kind" | "created_at" | "updated_at">,
        [
          { foreignKeyName: "targets_org_id_fkey"; columns: ["org_id"]; isOneToOne: false; referencedRelation: "organizations"; referencedColumns: ["id"] },
          { foreignKeyName: "targets_created_by_fkey"; columns: ["created_by"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
        ]
      >;
      call_sessions: Table<
        CallSession,
        Insert<CallSession, "id" | "target_id" | "status" | "outcome" | "elevenlabs_conversation_id" | "elevenlabs_agent_id" | "started_at" | "ended_at" | "duration_seconds" | "audio_path" | "error" | "outcome_reason" | "metrics" | "prospect_summary" | "review_requested_at" | "review_skipped_at" | "prompt_hash" | "finalize_attempts" | "scoring_started_at" | "mood" | "gatekeeper" | "boss" | "created_at">,
        [
          { foreignKeyName: "call_sessions_org_id_fkey"; columns: ["org_id"]; isOneToOne: false; referencedRelation: "organizations"; referencedColumns: ["id"] },
          { foreignKeyName: "call_sessions_user_id_fkey"; columns: ["user_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
          { foreignKeyName: "call_sessions_target_id_fkey"; columns: ["target_id"]; isOneToOne: false; referencedRelation: "targets"; referencedColumns: ["id"] },
        ]
      >;
      call_transcripts: Table<
        CallTranscript,
        Insert<CallTranscript, "turns" | "full_text" | "created_at">,
        [{ foreignKeyName: "call_transcripts_session_id_fkey"; columns: ["session_id"]; isOneToOne: true; referencedRelation: "call_sessions"; referencedColumns: ["id"] }]
      >;
      call_scores: Table<
        CallScore,
        Insert<CallScore, "strengths" | "improvements" | "moments" | "objections" | "model" | "created_at">,
        [{ foreignKeyName: "call_scores_session_id_fkey"; columns: ["session_id"]; isOneToOne: true; referencedRelation: "call_sessions"; referencedColumns: ["id"] }]
      >;
      knowledge_sources: Table<
        KnowledgeSource,
        Insert<KnowledgeSource, "id" | "uploaded_by" | "kind" | "storage_path" | "raw_text" | "status" | "summary" | "extracted" | "error" | "created_at">,
        [
          { foreignKeyName: "knowledge_sources_org_id_fkey"; columns: ["org_id"]; isOneToOne: false; referencedRelation: "organizations"; referencedColumns: ["id"] },
          { foreignKeyName: "knowledge_sources_uploaded_by_fkey"; columns: ["uploaded_by"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
        ]
      >;
    };
    Views: { [_ in never]: never };
    Functions: {
      my_org_ids: { Args: Record<PropertyKey, never>; Returns: string[] };
      my_role: { Args: { p_org: string }; Returns: MemberRole };
      is_manager: { Args: { p_org: string }; Returns: boolean };
      create_organization: { Args: { p_name: string; p_slug: string; p_user_id: string; p_trial_domain: string | null }; Returns: string };
      accept_invite: { Args: { p_token: string }; Returns: string };
    };
    Enums: {
      member_role: MemberRole;
      difficulty: Difficulty;
      session_status: SessionStatus;
      call_outcome: CallOutcome;
      source_status: SourceStatus;
      source_kind: SourceKind;
    };
    CompositeTypes: { [_ in never]: never };
  };
};
