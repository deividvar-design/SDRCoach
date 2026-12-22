"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { HONEYPOT_FIELD } from "@/lib/bot-check";
import { startChallenge, type ChallengeState } from "./actions";

export function ChallengeForm() {
  const [state, action, pending] = useActionState<ChallengeState, FormData>(startChallenge, {});
  return (
    <form action={action} className="bg-card text-foreground space-y-4 rounded-2xl border p-6 lg:self-start">
      <div aria-hidden className="absolute -left-[10000px] h-px w-px overflow-hidden">
        <label>Leave this empty<input type="text" name={HONEYPOT_FIELD} tabIndex={-1} autoComplete="off" defaultValue="" /></label>
      </div>
      <div className="space-y-2">
        <Label htmlFor="team">Team name</Label>
        <Input id="team" name="team" required minLength={2} maxLength={60} placeholder="Acme SDRs" defaultValue={state.values?.team} key={`t${state.values?.team ?? ""}`} className="h-11" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="email">Your email</Label>
        <Input id="email" name="email" type="email" autoComplete="email" spellCheck={false} required placeholder="you@company.com" defaultValue={state.values?.email} key={`e${state.values?.email ?? ""}`} className="h-11" />
      </div>
      {state.error && <p role="alert" className="text-destructive text-sm">{state.error}</p>}
      <Button type="submit" size="lg" variant="signal" className="w-full" disabled={pending}>{pending ? "Making your link…" : "Get my team's link"}</Button>
      <p className="text-muted-foreground text-xs leading-relaxed">Free, no account, up to 15 calls. We email you both links and may follow up once about 100 Dials. See the <Link href="/privacy" className="underline underline-offset-4">privacy policy</Link>.</p>
    </form>
  );
}
