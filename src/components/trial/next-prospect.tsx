import Link from "next/link";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { ownBuyer } from "@/lib/onboarding/first-call";

/**
 * After an owner's first scored call: the next one is on a buyer of their own. The workspace read their website while
 * they were talking; if it could not, this asks for the two minutes it takes to describe what they sell.
 */
export async function NextProspect({ orgId, userId, described }: { orgId: string; userId: string; described: boolean }) {
  const supabase = await createClient();
  const [{ count: calls }, { data: targets }] = await Promise.all([
    supabase.from("call_sessions").select("id", { count: "exact", head: true }).eq("user_id", userId).not("started_at", "is", null),
    supabase.from("targets").select("id, name, title, company, created_at").eq("org_id", orgId).eq("is_archived", false).eq("kind", "practice").order("created_at", { ascending: false }).limit(20),
  ]);
  if ((calls ?? 0) > 1) return null;
  const buyer = ownBuyer(targets ?? []);
  if (!buyer && described) return null;

  return (
    <section className="bg-card flex flex-col gap-4 rounded-2xl border p-6 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-1">
        <h2 className="font-medium">{buyer ? `Next, call ${buyer.name}` : "Make the next prospect one of yours"}</h2>
        <p className="text-muted-foreground max-w-prose text-sm">
          {buyer ? `${buyer.title} at ${buyer.company}. Made up, but built from what you sell and who you sell it to.` : "Tell us what you sell and who you call. The next prospect will push back on your product, not on a stranger's."}
        </p>
      </div>
      <Button variant="signal" className="shrink-0" asChild>
        <Link href={buyer ? `/practice/call?target=${buyer.id}&difficulty=warm` : "/onboarding/context"}>{buyer ? `Call ${buyer.name.split(" ")[0]}` : "Describe what you sell"}</Link>
      </Button>
    </section>
  );
}
