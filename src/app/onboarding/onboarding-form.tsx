"use client";

import { startTransition, useActionState } from "react";
import { Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CALLBACK_ENABLED, DIAL_CODES } from "@/lib/marketing/signup-intent";
import { createOrganization, type OnboardingState } from "./actions";

const selectClass = "border-input bg-background text-foreground h-9 w-full rounded-md border px-3 text-sm shadow-xs focus-visible:ring-ring/50 focus-visible:ring-[3px] outline-none";

/** One screen between signing up and the first call. Everything else is asked once they have made it. */
export function OnboardingForm({ company, website, prospect }: { company: string; website: string; prospect: { first: string; name: string; title: string; company: string } }) {
  const [state, formAction, pending] = useActionState<OnboardingState, FormData>(createOrganization, {});
  // Submitted by hand because React resets a form after its action, and nobody should have to agree twice.
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    startTransition(() => formAction(data));
  }
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="font-display text-4xl text-balance">Your first call is with {prospect.first}.</h1>
        <p className="text-muted-foreground">
          {prospect.name} is {prospect.title} at {prospect.company}. She has time to talk today, and she&apos;ll take a meeting if you ask well.
        </p>
      </div>
      <form action={formAction} onSubmit={submit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="name">Your company</Label>
          <Input id="name" name="name" autoComplete="organization" placeholder="Acme Inc." required minLength={2} maxLength={120} defaultValue={state.values?.name ?? company} autoFocus={!company} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="website">Company website <span className="text-muted-foreground font-normal">(optional)</span></Label>
          <Input id="website" name="website" inputMode="url" autoComplete="url" placeholder="acme.com" defaultValue={state.values?.website ?? website} aria-describedby="website-hint" />
          <p id="website-hint" className="text-muted-foreground text-xs">We read it while you talk to {prospect.first}, and build your next prospect from what you sell.</p>
        </div>
        {CALLBACK_ENABLED && (
          <div className="space-y-2">
            <Label htmlFor="phone">Want Karen to call you right now? <span className="text-muted-foreground font-normal">(optional)</span></Label>
            <div className="flex gap-2">
              <select name="dial_code" defaultValue="+1" aria-label="Country code" className={`${selectClass} w-28`}>
                {DIAL_CODES.map(([cc, code]) => <option key={cc} value={code}>{cc} {code}</option>)}
              </select>
              <Input id="phone" name="phone" type="tel" autoComplete="tel-national" inputMode="tel" placeholder="Mobile number" />
            </div>
            <p className="text-muted-foreground text-xs">One two-minute call from Karen, then a scorecard in your inbox. We never call twice.</p>
          </div>
        )}
        {/* The same three facts as the recording notice on the practice page, agreed to here so it does not interrupt the first dial. */}
        <div className="bg-card flex items-start gap-3 rounded-xl border p-4">
          <Checkbox id="agree" name="agree" required className="mt-0.5" />
          <Label htmlFor="agree" className="cursor-pointer text-sm leading-snug font-normal">
            I understand my calls are recorded and transcribed so the coach can score them, and that managers and teammates I invite can see them. The prospect is an AI, not a person.
          </Label>
        </div>
        {state.error && <p role="alert" className="text-destructive text-sm">{state.error}</p>}
        <Button type="submit" size="lg" variant="signal" className="w-full" disabled={pending}>
          <Phone /> {pending ? "Getting her on the line…" : `Call ${prospect.first}`}
        </Button>
        <p className="text-muted-foreground text-center text-xs">Have your headset and microphone ready. You press dial on the next screen.</p>
      </form>
    </div>
  );
}
