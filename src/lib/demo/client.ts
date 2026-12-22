/**
 * In-memory stand-in for the Supabase client, enabled with SDRCOACH_DEMO=1.
 * Supports the query shapes the app uses (select with embedded relations, eq/neq/in/is,
 * order, limit, range, single/maybeSingle, count head, insert/update/upsert/delete, rpc, auth, storage).
 * Purely for screenshots and UI work without a database. Not a test double for RLS.
 */
import { CHALLENGES, DEMO_CALLS, DEMO_USER, INVITES, KNOWLEDGE, MEMBERSHIPS, ORG, PARTNER_APPLICATIONS, PROFILES, SCORES, SESSIONS, TARGETS, TRANSCRIPTS, USAGE } from "./fixtures";

type Row = Record<string, unknown>;

/**
 * DEMO_NEW=1 previews someone who has just signed up: an account, no workspace, no calls, nothing described.
 * DEMO_NEW=called previews an owner whose only call is a scored one.
 * DEMO_NEW=trial previews an owner a few scored calls into a trial.
 */
const NEW = process.env.DEMO_NEW === "1";
const CALLED = process.env.DEMO_NEW === "called";
const TRIAL = process.env.DEMO_NEW === "trial";
const shared = globalThis as unknown as { __demoTables?: Record<string, Row[]> };

// On globalThis: each route bundles its own copy of this module, and the sign-up path spans several.
const TABLES: Record<string, Row[]> = (shared.__demoTables ??= {
  organizations: [{ ...ORG, ...(NEW ? { company_description: null, product_description: null, ideal_customer_profile: null } : {}), ...(TRIAL ? { plan: "trial", trial_call_limit: 100, trial_ends_at: new Date(Date.now() + 9 * 86_400_000).toISOString(), stripe_subscription_id: null } : {}) } as unknown as Row],
  profiles: (NEW ? PROFILES.map((p) => ({ ...p, recording_ack_at: null })) : PROFILES) as unknown as Row[],
  memberships: (NEW ? [] : MEMBERSHIPS) as unknown as Row[],
  invites: INVITES as unknown as Row[],
  targets: (NEW ? [] : CALLED ? TARGETS.map((t) => ({ ...t, kind: t.kind === "real" ? "practice" : t.kind })) : TARGETS) as unknown as Row[],
  call_sessions: (NEW ? [] : CALLED ? [{ ...SESSIONS.find((s) => s.status === "scored" && !s.boss)!, user_id: DEMO_USER.id }] : TRIAL ? SESSIONS.map((s) => ({ ...s, user_id: DEMO_USER.id })) : SESSIONS) as unknown as Row[],
  call_transcripts: TRANSCRIPTS as unknown as Row[],
  call_scores: SCORES as unknown as Row[],
  knowledge_sources: KNOWLEDGE as unknown as Row[],
  usage_events: USAGE as unknown as Row[],
  partner_applications: PARTNER_APPLICATIONS as unknown as Row[],
  admin_actions: [],
  email_log: [],
  billing_events: [],
  feedback: [],
  demo_calls: DEMO_CALLS as unknown as Row[],
  challenges: CHALLENGES as unknown as Row[],
});

interface Relation {
  table: string;
  column: string;
  /** Reverse one-to-one: the related row points at us. */
  reverse?: boolean;
}

const RELATIONS: Record<string, Record<string, Relation>> = {
  memberships: { organizations: { table: "organizations", column: "org_id" }, profiles: { table: "profiles", column: "user_id" } },
  call_sessions: {
    targets: { table: "targets", column: "target_id" },
    profiles: { table: "profiles", column: "user_id" },
    organizations: { table: "organizations", column: "org_id" },
    call_scores: { table: "call_scores", column: "session_id", reverse: true },
    call_transcripts: { table: "call_transcripts", column: "session_id", reverse: true },
  },
  invites: { profiles: { table: "profiles", column: "invited_by" } },
  feedback: { organizations: { table: "organizations", column: "org_id" } },
  targets: { profiles: { table: "profiles", column: "created_by" } },
  knowledge_sources: { profiles: { table: "profiles", column: "uploaded_by" } },
};

const KEY: Record<string, string> = { call_transcripts: "session_id", call_scores: "session_id" };

function splitTopLevel(s: string) {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (const c of s) {
    if (c === "(") depth++;
    if (c === ")") depth--;
    if (c === "," && depth === 0) {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  if (cur) out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
}

function pick(row: Row, cols: string, table: string): Row {
  if (cols === "*" || cols === "") return { ...row };
  const out: Row = {};
  for (const part of splitTopLevel(cols)) {
    const m = part.match(/^([a-z_]+)(?:!([a-z_]+))?\(([\s\S]*)\)$/);
    if (m) {
      const [, rel, , inner] = m;
      out[rel!] = embed(row, table, rel!, inner ?? "*");
    } else if (part === "*") Object.assign(out, row);
    else out[part] = row[part];
  }
  return out;
}

function embed(row: Row, table: string, rel: string, inner: string) {
  const r = RELATIONS[table]?.[rel];
  if (!r) return null;
  const rows = TABLES[r.table] ?? [];
  const match = r.reverse ? rows.find((x) => x[r.column] === row.id) : rows.find((x) => x[KEY[r.table] ?? "id"] === row[r.column]);
  return match ? pick(match, inner, r.table) : null;
}

type Filter = (row: Row) => boolean;

function likeMatch(value: unknown, pattern: string) {
  const re = new RegExp("^" + pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*").replace(/_/g, ".") + "$", "i");
  return re.test(String(value ?? ""));
}

function condMatch(r: Row, cond: string): boolean {
  const [col, op, ...rest] = cond.split(".");
  const val = rest.join(".");
  if (op === "not") return !condMatch(r, [col, ...rest].join("."));
  if (op === "is") return val === "null" ? r[col] == null : r[col] === (val === "true");
  if (op === "eq") return String(r[col]) === val;
  if (op === "neq") return String(r[col]) !== val;
  if (op === "ilike") return likeMatch(r[col], val);
  return false;
}

class Query implements PromiseLike<{ data: unknown; error: null; count: number | null }> {
  private filters: Filter[] = [];
  private cols = "*";
  private head = false;
  private wantCount = false;
  private orders: { col: string; asc: boolean; nullsFirst: boolean }[] = [];
  private max: number | null = null;
  private offset = 0;
  private mode: "select" | "insert" | "update" | "upsert" | "delete" = "select";
  private payload: Row | Row[] | null = null;
  private one: "single" | "maybe" | null = null;
  private returning = false;

  constructor(private table: string) {}

  select(cols = "*", opts?: { count?: string; head?: boolean }) {
    if (this.mode !== "select") this.returning = true;
    this.cols = cols.replace(/\s+/g, "");
    this.head = Boolean(opts?.head);
    this.wantCount = Boolean(opts?.count);
    return this;
  }
  insert(v: Row | Row[]) { this.mode = "insert"; this.payload = v; return this; }
  upsert(v: Row | Row[]) { this.mode = "upsert"; this.payload = v; return this; }
  update(v: Row) { this.mode = "update"; this.payload = v; return this; }
  delete() { this.mode = "delete"; return this; }
  eq(col: string, val: unknown) { this.filters.push((r) => r[col] === val); return this; }
  neq(col: string, val: unknown) { this.filters.push((r) => r[col] !== val); return this; }
  in(col: string, vals: unknown[]) { this.filters.push((r) => vals.includes(r[col])); return this; }
  is(col: string, val: unknown) { this.filters.push((r) => r[col] == val); return this; }
  not(col: string, op: string, val: unknown) {
    if (op === "is") this.filters.push((r) => r[col] != val);
    else if (op === "in") { const vals = String(val).replace(/^\(|\)$/g, "").split(",").map((v) => v.trim()); this.filters.push((r) => !vals.includes(String(r[col]))); }
    return this;
  }
  ilike(col: string, pattern: string) { this.filters.push((r) => likeMatch(r[col], pattern)); return this; }
  /** PostgREST "or" syntax: `a.eq.1,b.ilike.%x%,c.not.is.null`. */
  or(expr: string) {
    const conds = expr.split(",").map((c) => c.trim()).filter(Boolean);
    this.filters.push((r) => conds.some((c) => condMatch(r, c)));
    return this;
  }
  gt(col: string, val: string | number) { this.filters.push((r) => (r[col] as string | number) > val); return this; }
  gte(col: string, val: string | number) { this.filters.push((r) => (r[col] as string | number) >= val); return this; }
  lt(col: string, val: string | number) { this.filters.push((r) => (r[col] as string | number) < val); return this; }
  lte(col: string, val: string | number) { this.filters.push((r) => (r[col] as string | number) <= val); return this; }
  order(col: string, opts?: { ascending?: boolean; nullsFirst?: boolean }) { this.orders.push({ col, asc: opts?.ascending ?? true, nullsFirst: opts?.nullsFirst ?? false }); return this; }
  limit(n: number) { this.max = n; return this; }
  range(from: number, to: number) { this.offset = from; this.max = to - from + 1; return this; }
  single() { this.one = "single"; return this; }
  maybeSingle() { this.one = "maybe"; return this; }

  private run() {
    const rows = TABLES[this.table] ?? (TABLES[this.table] = []);
    const key = KEY[this.table] ?? "id";
    let affected: Row[] = [];

    if (this.mode === "insert" || this.mode === "upsert") {
      const items = (Array.isArray(this.payload) ? this.payload : [this.payload!]).map((p) => (({ [key]: `demo-${Math.random().toString(36).slice(2, 8)}`, created_at: new Date().toISOString(), ...(this.table === "targets" ? { is_archived: false } : {}), ...p }) as Row));
      for (const item of items) {
        const idx = rows.findIndex((r) => r[key] === item[key]);
        if (idx >= 0 && this.mode === "upsert") rows[idx] = { ...rows[idx], ...item };
        else rows.push(item);
      }
      affected = items;
    } else {
      affected = rows.filter((r) => this.filters.every((f) => f(r)));
      if (this.mode === "update") affected.forEach((r) => Object.assign(r, this.payload));
      if (this.mode === "delete") for (const r of affected) rows.splice(rows.indexOf(r), 1);
    }

    for (const o of [...this.orders].reverse()) {
      affected.sort((a, b) => {
        const av = a[o.col] as string | number | null;
        const bv = b[o.col] as string | number | null;
        if (av == null && bv == null) return 0;
        if (av == null) return o.nullsFirst ? -1 : 1;
        if (bv == null) return o.nullsFirst ? 1 : -1;
        return (av < bv ? -1 : av > bv ? 1 : 0) * (o.asc ? 1 : -1);
      });
    }
    const count = affected.length;
    if (this.offset || this.max != null) affected = affected.slice(this.offset, this.max != null ? this.offset + this.max : undefined);

    if (this.mode !== "select" && !this.returning) return { data: null, error: null, count: null };
    if (this.head) return { data: null, error: null, count };

    const projected = affected.map((r) => pick(r, this.cols, this.table));
    if (this.one) return { data: projected[0] ?? null, error: null, count: null };
    return { data: projected, error: null, count: this.wantCount ? count : null };
  }

  then<R1 = unknown, R2 = never>(onfulfilled?: ((v: { data: unknown; error: null; count: number | null }) => R1 | PromiseLike<R1>) | null, onrejected?: ((e: unknown) => R2 | PromiseLike<R2>) | null) {
    return Promise.resolve(this.run()).then(onfulfilled, onrejected);
  }
}

export function createDemoClient() {
  return {
    from: (table: string) => new Query(table),
    rpc: async (fn?: string) => {
      if (NEW && fn === "create_organization") TABLES.memberships!.push(...(MEMBERSHIPS.filter((m) => m.user_id === DEMO_USER.id) as unknown as Row[]));
      return { data: ORG.id, error: null };
    },
    auth: {
      getUser: async () => ({ data: { user: DEMO_USER }, error: null }),
      getClaims: async () => ({ data: { claims: { sub: DEMO_USER.id, email: DEMO_USER.email } }, error: null }),
      admin: {
        getUserById: async (id: string) => {
          const p = PROFILES.find((x) => x.id === id);
          return { data: { user: p ? { id, email: `${p.full_name?.split(" ")[0]?.toLowerCase() ?? "user"}@brightline.io` } : null }, error: null };
        },
        listUsers: async () => ({ data: { users: [] }, error: null }),
      },
      signOut: async () => ({ error: null }),
      // DEMO_CONFIRM=1 behaves like a project that requires email confirmation, to preview the check-your-inbox step.
      signUp: async () => ({ data: { session: process.env.DEMO_CONFIRM === "1" ? null : {}, user: null }, error: null }),
      signInWithPassword: async () => (process.env.DEMO_CONFIRM === "1" ? { data: {}, error: { code: "email_not_confirmed", message: "Email not confirmed" } } : { data: {}, error: null }),
      resend: async () => ({ data: {}, error: null }),
      exchangeCodeForSession: async () => ({ error: null }),
    },
    storage: {
      from: () => ({
        upload: async () => ({ error: null }),
        remove: async () => ({ error: null }),
      }),
    },
  };
}

export const DEMO = process.env.SDRCOACH_DEMO === "1";
