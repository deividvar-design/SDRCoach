import { redirect } from "next/navigation";
import { requireViewer } from "@/lib/auth";
import { LEVELS } from "@/lib/domain/levels";
import { createClient } from "@/lib/supabase/server";
import type { Difficulty } from "@/types/database";
import { CallScreen } from "./call-screen";

export const metadata = { title: "Live call" };

export default async function CallPage({ searchParams }: PageProps<"/practice/call">) {
  const { target, difficulty } = await searchParams;
  const viewer = await requireViewer();
  const level = typeof difficulty === "string" && difficulty in LEVELS ? (difficulty as Difficulty) : "warm";
  // The notice must be confirmed before any call, including deep links straight to this page.
  if (typeof target !== "string") redirect("/practice");
  if (!viewer.profile.recording_ack_at) redirect(`/practice?target=${encodeURIComponent(target)}&difficulty=${level}`);

  const supabase = await createClient();
  const [{ data: t }, { count: made }] = await Promise.all([
    supabase.from("targets").select("id, name, title, company, industry, persona_notes, kind, is_archived").eq("id", target).eq("org_id", viewer.org.id).maybeSingle(),
    supabase.from("call_sessions").select("id", { count: "exact", head: true }).eq("user_id", viewer.userId).not("started_at", "is", null),
  ]);
  if (!t || t.is_archived) redirect("/practice");
  // Boss fights are always Level 3, whatever the link said.
  const effective: Difficulty = t.kind === "boss" ? "cold" : level;

  return (
    <CallScreen
      target={t}
      difficulty={effective}
      level={LEVELS[effective]}
      opener={made === 0 && t.kind !== "boss" ? `Hi ${t.name.split(" ")[0]}, it's ${viewer.profile.full_name?.split(" ")[0] || "[your name]"} from ${viewer.org.name}. You weren't expecting my call. Can I take 20 seconds to say why I rang?` : null}
      voiceConfigured={Boolean(process.env.ELEVENLABS_API_KEY && process.env.ELEVENLABS_AGENT_ID)}
    />
  );
}
