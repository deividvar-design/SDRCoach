"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { trackCta } from "@/components/analytics/cta-link";

const SECONDS = 26;
const LINES: [string, string][] = [
  ["Karen", "Whitlock. I don't take cold calls, so you can start by telling me who gave you this number."],
  ["Rep", "It's on your company site. Karen, it's Sam from Clausefield. Can I take twenty seconds to say why I rang?"],
  ["Karen", "You've had five of them. Are you an approved vendor? No. Then why are we talking?"],
  ["Rep", "Because you've got three supplier contracts renewing this quarter."],
  ["Karen", "Hm. I'm making a note of this."],
];

/** What calling her sounds like. A staged example with AI voices, and it says so. Nothing loads until it is played. */
export function KarenClip() {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);
  useEffect(() => {
    const el = audio.current;
    return () => el?.pause();
  }, []);

  function toggle() {
    const el = audio.current;
    if (!el) return;
    if (!el.paused) return el.pause();
    trackCta("karen_clip_play", location.pathname);
    el.play().catch(() => setPlaying(false));
  }

  return (
    <div>
      <audio ref={audio} src="/audio/karen-sample.mp3" preload="none" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => { setPlaying(false); setAt(0); }} onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)} />
      <button type="button" onClick={toggle} aria-label={playing ? "Pause the sample call" : "Hear Karen first, 26 seconds"} className="focus-visible:ring-ring/50 hover:bg-foreground/5 relative flex min-h-12 w-full cursor-pointer items-center gap-3 overflow-hidden rounded-xl border px-4 py-2 text-left outline-none focus-visible:ring-[3px]">
        <span className="bg-signal text-signal-foreground grid size-8 shrink-0 place-items-center rounded-full">{playing ? <Pause className="size-4" /> : <Play className="size-4 translate-x-px" />}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium">Hear her first</span>
          <span className="text-muted-foreground block text-xs">Staged example, AI voices</span>
        </span>
        <span className="text-muted-foreground text-xs tabular-nums">0:{String(Math.max(0, SECONDS - Math.floor(at))).padStart(2, "0")}</span>
        <span aria-hidden className="bg-signal absolute bottom-0 left-0 h-0.5" style={{ width: `${Math.min(100, (at / SECONDS) * 100)}%` }} />
      </button>
      <details className="text-muted-foreground mt-1.5 text-xs">
        <summary className="focus-visible:ring-ring/50 inline-block cursor-pointer rounded py-1 underline underline-offset-4 outline-none focus-visible:ring-[3px]">Read it instead</summary>
        <dl className="mt-1 space-y-1">{LINES.map(([who, line]) => <div key={line}><dt className="inline font-semibold">{who}: </dt><dd className="inline">{line}</dd></div>)}</dl>
      </details>
    </div>
  );
}
