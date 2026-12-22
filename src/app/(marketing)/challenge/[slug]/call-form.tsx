"use client";

import { useActionState } from "react";
import { CallKarenSubmit } from "@/components/marketing/call-karen-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { callForChallenge, type ChallengeCallState } from "../actions";

export function ChallengeCallForm({ slug }: { slug: string }) {
  const [state, action] = useActionState<ChallengeCallState, FormData>(callForChallenge.bind(null, slug), {});
  return (
    <form action={action} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="name">Your first name</Label>
        <Input id="name" name="name" autoComplete="given-name" required maxLength={30} defaultValue={state.name} key={state.name ?? ""} className="h-11" />
      </div>
      {state.error && <p role="alert" className="text-destructive text-sm">{state.error}</p>}
      <CallKarenSubmit />
    </form>
  );
}
