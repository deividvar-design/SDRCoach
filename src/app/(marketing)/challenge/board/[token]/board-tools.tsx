"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

/** The team link, ready to copy. The field is there for browsers that refuse the clipboard. */
export function CopyTeamLink({ link }: { link: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <input readOnly aria-label="Your team's link" value={link} onFocus={(e) => e.currentTarget.select()} className="border-input bg-background focus-visible:ring-ring/50 h-11 w-full min-w-0 shrink-0 rounded-md sm:w-auto sm:flex-1 sm:shrink border px-3 text-sm outline-none focus-visible:ring-[3px]" />
      <Button
        type="button"
        size="lg"
        variant="signal"
        onClick={async () => {
          await navigator.clipboard.writeText(link).then(() => setCopied(true)).catch(() => {});
        }}
      >
        <span aria-live="polite">{copied ? "Copied" : "Copy link"}</span>
      </Button>
    </div>
  );
}

/** New calls appear on their own while the board is open and in view. */
export function RefreshBoard({ seconds = 20 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, seconds * 1000);
    return () => clearInterval(id);
  }, [router, seconds]);
  return null;
}
