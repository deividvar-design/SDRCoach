"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { startRingback } from "@/lib/audio/ringback";
import { playHangupTone } from "@/lib/audio/hangup-tone";
import { preloadAmbience, startAmbience, type AmbienceHandle } from "@/lib/audio/ambience";
import type { Ambience } from "@/lib/domain/moods";
import { Rays } from "@/components/shell/brand-panel";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ConversationProvider, useConversation } from "@elevenlabs/react";
import { Mic, MicOff, PhoneOff } from "lucide-react";
import { cn, formatDuration, initials } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { track } from "@/components/analytics/provider";
import { reportAdsConversion } from "@/components/analytics/ads-conversion";
import { stripVoiceTags } from "@/lib/elevenlabs/tags";
import { NO_WEB_AUDIO_MESSAGE, useWebAudioSupported } from "@/lib/audio/support";
import { KAREN_BRIEF } from "@/content/karen-brief";
import { DEMO_WRAP_UP_BEFORE_SECONDS, DEMO_WRAP_UP_MESSAGE } from "@/lib/calls/limits";
import { authMethod, readKarenSource } from "@/lib/demo/source";

interface Props {
  demo: { id: string; email: string | null; method: string | null; source_path: string | null; objection: string | null };
  prospect: { name: string; title: string; company: string; notes: string };
  maxSeconds: number;
  voiceConfigured: boolean;
}

type Stage = "idle" | "dialing" | "live" | "ending" | "error";
interface LiveTurn {
  role: "rep" | "prospect";
  text: string;
}

export function DemoCallScreen(props: Props) {
  return (
    <ConversationProvider>
      <Inner {...props} />
    </ConversationProvider>
  );
}

function Inner({ demo, prospect, maxSeconds, voiceConfigured }: Props) {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>("idle");
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [turns, setTurns] = useState<LiveTurn[]>([]);
  // Karen ended the call (her end_call tool), as opposed to the caller or the line.
  const [hungUp, setHungUp] = useState(false);
  const endedRef = useRef(false);
  const linkedRef = useRef<Promise<unknown> | null>(null);
  const transcriptRef = useRef<HTMLDivElement>(null);
  // Where Karen is this call: the sound under her voice, rolled on the server and started when she picks up.
  const ambienceRef = useRef<AmbienceHandle | null>(null);
  const pendingAmbienceRef = useRef<Ambience>("quiet");
  const stopAmbience = () => {
    ambienceRef.current?.stop();
    ambienceRef.current = null;
  };

  // Rings from the dial until Karen picks up (or the call fails).
  const ringRef = useRef<(() => void) | null>(null);
  const stopRing = () => {
    ringRef.current?.();
    ringRef.current = null;
  };
  // Never leave the sound or the ringing running after the screen goes away.
  useEffect(() => () => {
    stopAmbience();
    stopRing();
  }, []);

  const endOnServer = useCallback(async () => {
    if (endedRef.current) return;
    endedRef.current = true;
    await linkedRef.current?.catch(() => {});
    await fetch("/api/demo/end", { method: "POST" }).catch(() => {});
  }, []);

  const conversation = useConversation({
    onConnect: ({ conversationId }) => {
      stopRing();
      setStage("live");
      ambienceRef.current = startAmbience(pendingAmbienceRef.current);
      // The Google Ads "Karen call" conversion goes out the moment Karen picks up, while the caller is certainly on
      // the page. Waiting for the scored result lost every caller who closed the tab or locked the phone first; the
      // result page still reports it too, and the shared transaction id stops Google counting it twice.
      reportAdsConversion("karen", demo.id, { email: demo.email });
      // Where they came from: this tab's memory first (it survived any sign-in redirect), else what the call row knows.
      const src = readKarenSource();
      track("karen_call_started", { source_path: src.source_path ?? demo.source_path, objection: src.objection ?? demo.objection, auth_method: authMethod(demo.method), demo_id: demo.id });
      linkedRef.current = fetch("/api/demo/link", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ conversationId }) }).catch(() => {});
    },
    onMessage: ({ message, role }) => {
      const text = stripVoiceTags(message);
      if (text) setTurns((prev) => [...prev, { role: role === "agent" ? "prospect" : "rep", text }]);
    },
    onDisconnect: (details) => {
      stopAmbience();
      stopRing();
      const byKaren = details?.reason === "agent";
      track("demo_call_ended", { ended_by: details?.reason ?? "unknown" });
      setStage((s) => (s === "live" || s === "dialing" ? "ending" : s));
      // When Karen hangs up, the caller hears the line go dead and sees it, before the result opens.
      if (byKaren) setHungUp(true);
      Promise.all([endOnServer(), byKaren ? playHangupTone().then(() => new Promise((r) => setTimeout(r, 900))) : null]).then(() => router.push("/karen/result"));
    },
    onError: (message) => {
      stopAmbience();
      stopRing();
      setError(message);
      setStage("error");
      endOnServer();
    },
  });

  // Timer with the hard cap: Karen's time is precious and so is the voice budget.
  useEffect(() => {
    if (stage !== "live") return;
    const start = Date.now();
    let warned = false;
    const id = setInterval(() => {
      const secs = Math.floor((Date.now() - start) / 1000);
      setElapsed(secs);
      // Karen closes on her own just before the cap, so the caller hears her decision and sign-off, not a dead line.
      if (!warned && secs >= maxSeconds - DEMO_WRAP_UP_BEFORE_SECONDS) {
        warned = true;
        try {
          conversation.sendContextualUpdate(DEMO_WRAP_UP_MESSAGE);
        } catch {}
      }
      if (secs >= maxSeconds) {
        clearInterval(id);
        setStage("ending");
        conversation.endSession();
      }
    }, 500);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, maxSeconds]);

  useEffect(() => {
    transcriptRef.current?.scrollTo({ top: transcriptRef.current.scrollHeight, behavior: "smooth" });
  }, [turns]);

  useEffect(() => {
    const onHide = () => {
      if ((stage === "live" || stage === "dialing") && !endedRef.current) navigator.sendBeacon?.("/api/demo/end");
    };
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, [stage]);

  async function dial() {
    setTurns([]);
    setElapsed(0);
    setError(null);
    setStage("dialing");
    try {
      const granted = await navigator.permissions?.query({ name: "microphone" as PermissionName }).then((p) => p.state === "granted").catch(() => false);
      if (!granted) (await navigator.mediaDevices.getUserMedia({ audio: true })).getTracks().forEach((t) => t.stop());
      stopRing();
      ringRef.current = startRingback();
      const res = await fetch("/api/demo/start", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not start the call");
      pendingAmbienceRef.current = data.ambience ?? "quiet";
      // Fetch the background recording while it rings, so it is ready when the prospect picks up.
      preloadAmbience(pendingAmbienceRef.current);
      track("demo_call_started");
      await new Promise((r) => setTimeout(r, 1200));
      conversation.startSession({
        conversationToken: data.token,
        connectionType: "webrtc",
        overrides: {
          agent: { prompt: { prompt: data.overrides.prompt }, firstMessage: data.overrides.firstMessage, language: "en" },
          ...(data.overrides.voiceId ? { tts: { voiceId: data.overrides.voiceId } } : {}),
        },
      });
    } catch (err) {
      stopRing();
      const message = err instanceof Error ? err.message : "Could not start the call";
      setError(message.includes("Permission") || message.includes("NotAllowed") ? "Microphone access is required to call Karen." : message);
      setStage("error");
    }
  }

  function hangUp() {
    setStage("ending");
    conversation.endSession();
  }

  const speaking = stage === "live" && conversation.isSpeaking;
  const remaining = Math.max(0, maxSeconds - elapsed);
  const audioOk = useWebAudioSupported();
  const canDial = voiceConfigured && audioOk;

  return (
    // translate="no": Chrome's page translation wraps every text node in <font>, and the timer, status line and live
    // transcript then update under it. React's removeChild hits a node that moved and the screen dies mid-call.
    <div className="mx-auto w-full max-w-5xl px-6 py-10" translate="no">
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <section className="brand-panel relative flex min-h-[560px] flex-col items-center justify-center rounded-3xl px-8 pt-14 pb-8 text-center sm:pt-20">
          <Rays className="-right-[2%] -left-[2%]" height={300} />
          <div className="absolute top-5 left-5 flex items-center gap-2 text-xs font-semibold">
            <span className="rounded-full bg-[#a35139] px-3 py-1">Boss fight</span>
            <span className="rounded-full bg-white/10 px-3 py-1">Demo</span>
          </div>
          <div className="relative grid place-items-center sm:mb-6">
            {(stage === "dialing" || speaking) && <span className={cn("absolute size-28 rounded-full bg-[#ffb162]/30", stage === "dialing" ? "dial-ring" : "ring-speaking")} />}
            <div className={cn("relative grid size-28 place-items-center text-5xl font-semibold tracking-[-0.02em] text-[#f4f1ea] transition-transform", speaking && "scale-105")}>{initials(prospect.name)}</div>
          </div>
          <h1 className="text-[30px] font-semibold tracking-[-0.02em]">{prospect.name}</h1>
          <p className="text-muted-foreground mt-1">{prospect.title}, {prospect.company}</p>
          {/* The one warning callers get, up from before they dial until the call ends. */}
          {stage !== "ending" && stage !== "error" && (
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-balance text-[#ffc9b8]">
              <span className="block font-semibold">She&apos;s a savage. Prepare.</span>
              She will hurt your feelings. And you will question your career in sales.
            </p>
          )}
          {(stage === "live" || stage === "ending") && (
            <div className="mt-4 inline-flex items-center gap-2 text-sm tabular-nums">
              {stage === "live" ? (
                <>
                  <span className="live-pulse size-2 rounded-full bg-[#ffb162]" />
                  <span className="font-semibold text-[#ffb162]">LIVE</span>
                </>
              ) : (
                <span className={hungUp ? "font-semibold text-[#ffc9b8]" : "text-muted-foreground"}>{hungUp ? "HUNG UP" : "Ended"}</span>
              )}
              <span className="text-[28px] font-medium tracking-[-0.02em] text-[#ffb162]">{formatDuration(elapsed)}</span>
              {stage === "live" && <span className={cn("text-muted-foreground", remaining <= 30 && "text-destructive")}>· {formatDuration(remaining)} left</span>}
            </div>
          )}
          <p className={cn("text-muted-foreground mt-6 min-h-5 text-sm", stage === "idle" && canDial && "hidden")}>
            {stage === "idle" && <span key="idle">{!voiceConfigured ? "Voice service is not configured yet." : "This browser cannot play the call."}</span>}
            {stage === "dialing" && <span key="dialing">Ringing…</span>}
            {stage === "live" && <span key="live">{speaking ? "Karen is speaking" : "Listening to you"}</span>}
            {stage === "ending" && <span key="ending">{hungUp ? "Karen hung up. The coach is reviewing the call…" : "Call ended. The coach is reviewing it…"}</span>}
            {stage === "error" && <span key="error" className="text-destructive">{error}</span>}
          </p>
          {/* Inside the call panel, not the sidebar: on a phone the brief sits below the fold, and people froze at hello. */}
          {(stage === "idle" || stage === "dialing" || (stage === "live" && !turns.some((t) => t.role === "rep"))) && (
            <div className="mt-5 w-full max-w-md rounded-2xl bg-white/[0.08] px-5 py-4 text-left">
              {stage === "idle" && <p className="text-muted-foreground mb-3 text-sm">You sell {KAREN_BRIEF.company}: {KAREN_BRIEF.oneLine.charAt(0).toLowerCase() + KAREN_BRIEF.oneLine.slice(1)}</p>}
              <div className="text-xs font-semibold text-[#ffb162]">Not sure how to start? Say this</div>
              <p className="mt-1 leading-snug">&ldquo;{KAREN_BRIEF.opener}&rdquo;</p>
            </div>
          )}
          <div className="mt-6 flex items-center gap-3">
            {stage === "idle" ? (
              <Button size="lg" variant="signal" onClick={dial} disabled={!canDial}><Mic /> Dial Karen</Button>
            ) : stage === "error" ? (
              <Button size="lg" variant="outline" asChild><Link href="/karen">Back</Link></Button>
            ) : stage === "live" ? (
              <>
                <Button size="icon-lg" variant="ghost" className="size-16 bg-white/12 text-[#f4f1ea] hover:bg-white/20 hover:text-[#f4f1ea]" onClick={() => conversation.setMuted(!conversation.isMuted)} aria-label={conversation.isMuted ? "Unmute" : "Mute"}>{conversation.isMuted ? <MicOff /> : <Mic />}</Button>
                <Button variant="destructive" className="h-16 gap-2.5 bg-[#a35139] px-7 text-[17px] font-semibold text-[#fbf6ee] hover:bg-[#a35139]/90" onClick={hangUp}><PhoneOff className="size-5" /> End call</Button>
              </>
            ) : (
              <Button size="lg" variant="outline" disabled>{stage === "dialing" ? "Connecting…" : "Wrapping up…"}</Button>
            )}
          </div>
          {stage === "idle" && !audioOk && <p className="text-destructive mt-6 max-w-sm text-sm text-balance">{NO_WEB_AUDIO_MESSAGE} Your free call is still unused.</p>}
          {stage === "idle" && <p className="text-muted-foreground mt-8 max-w-sm text-xs text-balance">One call, three minutes. She decides how it ends. Your scorecard is on screen a minute after and in your inbox right behind it.</p>}
        </section>
        <aside className="flex flex-col gap-4">
          <div className="bg-card rounded-2xl border p-5">
            <div className="text-muted-foreground mb-2 text-xs">You are selling</div>
            <p className="text-sm"><span className="font-medium">{KAREN_BRIEF.company}.</span> {KAREN_BRIEF.oneLine}</p>
            <ul className="text-muted-foreground mt-2 list-disc space-y-1 pl-4 text-sm">
              {KAREN_BRIEF.points.map((p) => <li key={p}>{p}</li>)}
            </ul>
            <p className="text-muted-foreground mt-2 text-sm">{KAREN_BRIEF.proof}</p>
            <p className="mt-2 text-sm">Your goal: {KAREN_BRIEF.ask}</p>
          </div>
          <div className="bg-card rounded-2xl border p-5">
            <div className="text-muted-foreground mb-2 text-xs">Your research</div>
            <p className="text-sm">{prospect.name} is {prospect.title} at {prospect.company}.</p>
            <p className="text-muted-foreground mt-2 text-sm">{prospect.notes}</p>
          </div>
          <div className="bg-card flex min-h-[240px] flex-1 flex-col rounded-2xl border">
            <div className="text-muted-foreground border-b px-5 py-3 text-xs">Live transcript</div>
            <div ref={transcriptRef} className="max-h-[400px] flex-1 space-y-3 overflow-y-auto p-5">
              {turns.length === 0 ? (
                <p className="text-muted-foreground text-sm">Words appear here as you both speak.</p>
              ) : (
                turns.map((t, i) => (
                  <div key={i} className={cn("text-sm", t.role === "rep" ? "text-foreground" : "text-muted-foreground")}>
                    <span className="mr-2 text-[11px]">{t.role === "rep" ? "You" : "Karen"}</span>
                    {t.text}
                  </div>
                ))
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
