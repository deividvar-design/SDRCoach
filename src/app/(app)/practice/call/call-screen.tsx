"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { startRingback } from "@/lib/audio/ringback";
import { playHangupTone } from "@/lib/audio/hangup-tone";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ConversationProvider, useConversation } from "@elevenlabs/react";
import { Mic, MicOff, PhoneOff } from "lucide-react";
import { cn, formatDuration, initials } from "@/lib/utils";
import type { LevelSpec } from "@/lib/domain/levels";
import type { Difficulty } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Rays } from "@/components/shell/brand-panel";
import { track } from "@/components/analytics/provider";
import { preloadAmbience, startAmbience, type AmbienceHandle } from "@/lib/audio/ambience";
import type { Ambience } from "@/lib/domain/moods";
import { stripVoiceTags } from "@/lib/elevenlabs/tags";
import { NO_WEB_AUDIO_MESSAGE, useWebAudioSupported } from "@/lib/audio/support";
import { MAX_CALL_SECONDS, WRAP_UP_AT_SECONDS, WRAP_UP_MESSAGE } from "@/lib/calls/limits";

interface TargetCard {
  id: string;
  name: string;
  title: string;
  company: string;
  industry: string | null;
  persona_notes: string | null;
  kind: "real" | "practice" | "boss";
}

interface Props {
  target: TargetCard;
  difficulty: Difficulty;
  level: LevelSpec;
  voiceConfigured: boolean;
  /** A first line to read out, only for someone who has never made a call here. */
  opener?: string | null;
}

type Stage = "idle" | "dialing" | "live" | "ending" | "error";

interface LiveTurn {
  role: "rep" | "prospect";
  speaker?: "gatekeeper";
  text: string;
}

export function CallScreen(props: Props) {
  return (
    <ConversationProvider>
      <CallScreenInner {...props} />
    </ConversationProvider>
  );
}

function CallScreenInner({ target, difficulty, level, voiceConfigured, opener }: Props) {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>("idle");
  const [error, setError] = useState<string | null>(null);
  const [trialBlocked, setTrialBlocked] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [turns, setTurns] = useState<LiveTurn[]>([]);
  const [silentMic, setSilentMic] = useState(false);
  const [gatekeeperName, setGatekeeperName] = useState<string | null>(null);
  // The prospect ended the call (their end_call tool), as opposed to the rep or the line.
  const [hungUp, setHungUp] = useState(false);
  const sessionIdRef = useRef<string | null>(null);
  const endedRef = useRef(false);
  const startedRef = useRef<Promise<unknown> | null>(null);
  const micRef = useRef<MediaStream | null>(null);
  const ambienceRef = useRef<AmbienceHandle | null>(null);
  // Rings from the dial until the prospect picks up (or the call fails).
  const ringRef = useRef<(() => void) | null>(null);
  const stopRing = () => {
    ringRef.current?.();
    ringRef.current = null;
  };
  // Never leave it ringing after the screen goes away.
  useEffect(() => () => stopRing(), []);
  const pendingAmbienceRef = useRef<Ambience>("quiet");
  const gatekeeperRef = useRef<{ name: string; voiceLabel: string } | null>(null);
  const stopAmbience = () => {
    ambienceRef.current?.stop();
    ambienceRef.current = null;
  };
  const releaseMic = () => {
    micRef.current?.getTracks().forEach((t) => t.stop());
    micRef.current = null;
  };
  const transcriptRef = useRef<HTMLDivElement>(null);

  const endOnServer = useCallback(async () => {
    if (endedRef.current || !sessionIdRef.current) return;
    endedRef.current = true;
    // /start may still be in flight when a call drops immediately; let it land so the conversation is linked.
    await startedRef.current?.catch(() => {});
    await fetch(`/api/calls/${sessionIdRef.current}/end`, { method: "POST" }).catch(() => {});
  }, []);

  const conversation = useConversation({
    onConnect: ({ conversationId }) => {
      stopRing();
      setStage("live");
      ambienceRef.current = startAmbience(pendingAmbienceRef.current);
      if (sessionIdRef.current) {
        startedRef.current = fetch(`/api/calls/${sessionIdRef.current}/start`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ conversationId }),
        }).catch(() => {});
      }
    },
    onMessage: ({ message, role }) => {
      const gk = gatekeeperRef.current;
      const text = stripVoiceTags(message);
      if (!text) return;
      // A voice-tagged agent line is the gatekeeper speaking.
      const spoke = role === "agent" && gk && new RegExp(`<${gk.voiceLabel}>`).test(message) ? "gatekeeper" : undefined;
      setTurns((prev) => [...prev, { role: role === "agent" ? "prospect" : "rep", ...(spoke ? { speaker: spoke } : {}), text }]);
    },
    onDisconnect: (details) => {
      const byProspect = details?.reason === "agent";
      track("call_ended", { difficulty, ended_by: details?.reason ?? "unknown" });
      stopRing();
      releaseMic();
      stopAmbience();
      setStage((s) => (s === "live" || s === "dialing" ? "ending" : s));
      // When the prospect hangs up, the rep hears the line go dead and sees it, before the report opens.
      if (byProspect) setHungUp(true);
      Promise.all([endOnServer(), byProspect ? playHangupTone().then(() => new Promise((r) => setTimeout(r, 900))) : null]).then(() => {
        if (sessionIdRef.current) router.push(`/sessions/${sessionIdRef.current}?fresh=1`);
      });
    },
    onError: (message) => {
      stopRing();
      setError(message);
      setStage("error");
      releaseMic();
      stopAmbience();
      endOnServer();
    },
  });

  // Timer, with the cap: a minute before the limit the prospect is told to wrap up, so the call ends the way a real
  // one does; the hard stop a minute later only catches a prospect that would not let go.
  useEffect(() => {
    if (stage !== "live") return;
    const start = Date.now();
    let warned = false;
    const id = setInterval(() => {
      const secs = Math.floor((Date.now() - start) / 1000);
      setElapsed(secs);
      if (!warned && secs >= WRAP_UP_AT_SECONDS) {
        warned = true;
        try {
          conversation.sendContextualUpdate(WRAP_UP_MESSAGE);
        } catch {}
      }
      if (secs >= MAX_CALL_SECONDS) {
        clearInterval(id);
        setStage("ending");
        conversation.endSession();
      }
    }, 500);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage]);

  // Mic meter. If the SDK hears nothing from the rep for the first eight seconds, say so: a muted headset or the wrong
  // input device looks exactly like a prospect who ignores you.
  useEffect(() => {
    if (stage !== "live") return;
    let peak = 0;
    const start = Date.now();
    const id = setInterval(() => {
      const v = conversation.isMuted ? 0 : conversation.getInputVolume();
      peak = Math.max(peak, v);
      // Only a change re-renders the screen; the meter itself updates inside MicMeter.
      if (!conversation.isMuted && Date.now() - start > 8000) setSilentMic(peak < 0.03);
    }, 120);
    return () => {
      clearInterval(id);
      // Reset on the way out of the live stage, not on the way in.
      setSilentMic(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage]);

  // Keep transcript scrolled
  useEffect(() => {
    transcriptRef.current?.scrollTo({ top: transcriptRef.current.scrollHeight, behavior: "smooth" });
  }, [turns]);

  // Hang up if the tab closes mid-call
  useEffect(() => {
    const onHide = () => {
      if ((stage === "live" || stage === "dialing") && sessionIdRef.current && !endedRef.current) navigator.sendBeacon?.(`/api/calls/${sessionIdRef.current}/end`);
    };
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, [stage]);

  async function dial() {
    // A fresh dial is a fresh session: forget the previous one so its hang-up flag cannot swallow this call's /end.
    sessionIdRef.current = null;
    endedRef.current = false;
    startedRef.current = null;
    setTurns([]);
    setElapsed(0);
    setError(null);
    setStage("dialing");
    try {
      // The SDK acquires its own microphone track. Pre-flight only when permission is not already granted, so a
      // rep who chose "allow this time" in Chrome is asked once per call, not twice.
      const granted = await navigator.permissions?.query({ name: "microphone" as PermissionName }).then((p) => p.state === "granted").catch(() => false);
      if (!granted) micRef.current = await navigator.mediaDevices.getUserMedia({ audio: true });
      // So the "review is ready" notice can reach a backgrounded tab. Browsers only ever ask once.
      if (typeof Notification !== "undefined" && Notification.permission === "default") Notification.requestPermission().catch(() => {});
      stopRing();
      ringRef.current = startRingback();

      const res = await fetch("/api/calls", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ targetId: target.id, difficulty }),
      });
      const data = await res.json();
      if (res.status === 402) {
        setTrialBlocked(true);
        throw new Error(data.error ?? "Trial limit reached");
      }
      if (!res.ok) throw new Error(data.error ?? "Could not start the call");
      sessionIdRef.current = data.sessionId;
      pendingAmbienceRef.current = data.ambience ?? "quiet";
      // Fetch the background recording while it rings, so it is ready when the prospect picks up.
      preloadAmbience(pendingAmbienceRef.current);
      gatekeeperRef.current = data.gatekeeper ?? null;
      setGatekeeperName(data.gatekeeper?.name ?? null);
      track("call_started", { difficulty, target_kind: target.kind, gatekeeper: Boolean(data.gatekeeper) });

      // Let it ring at least once so it feels like a real dial. The ring carries on until she picks up (onConnect).
      await new Promise((r) => setTimeout(r, 2200));

      // The SDK owns its own microphone track from here on.
      releaseMic();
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
      releaseMic();
      const message = err instanceof Error ? err.message : "Could not start the call";
      setError(message.includes("Permission") || message.includes("NotAllowed") ? "Microphone access is required to make a call." : message);
      setStage("error");
      if (sessionIdRef.current) endOnServer();
    }
  }

  function hangUp() {
    setStage("ending");
    conversation.endSession();
  }

  const prospectSpeaking = stage === "live" && conversation.isSpeaking;
  // The live transcript helps on the warm-up and inbound levels; on the hard ones the rep works from the voice alone.
  const captions = target.kind !== "boss" && (difficulty === "warm" || difficulty === "inbound");
  const audioOk = useWebAudioSupported();

  return (
    // translate="no": browser page translation rewrites the DOM under React, and this screen updates every second.
    <div className="mx-auto max-w-5xl" translate="no">
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        {/* Stage */}
        <section className="brand-panel relative flex min-h-[560px] flex-col items-center justify-center rounded-3xl px-8 pt-20 pb-8 text-center">
          <Rays className="-right-[2%] -left-[2%]" height={300} />
          <div className="absolute top-5 left-5 flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className="rounded-full bg-white/10 px-3 py-1">L{level.level} {level.name}</span>
            {target.kind === "practice" && <span className="rounded-full bg-white/10 px-3 py-1">Practice persona</span>}
            {target.kind === "boss" && <span className="rounded-full bg-[#a35139] px-3 py-1">Boss fight</span>}
          </div>
          {stage === "live" && (
            <span className="absolute top-5 right-5 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold">
              <span aria-hidden className="live-pulse size-2 rounded-full bg-[#ffb162]" />
              On a call · recording
            </span>
          )}

          <div className="relative mb-6 grid place-items-center">
            {(stage === "dialing" || prospectSpeaking) && (
              <>
                <span className={cn("absolute size-28 rounded-full bg-[#ffb162]/30", stage === "dialing" ? "dial-ring" : "ring-speaking")} />
                {stage === "dialing" && <span className="dial-ring absolute size-28 rounded-full bg-[#ffb162]/20 [animation-delay:0.8s]" />}
              </>
            )}
            <div className={cn("relative grid size-28 place-items-center text-5xl font-semibold tracking-[-0.02em] text-[#f4f1ea] transition-transform", prospectSpeaking && "scale-105")}>
              {initials(target.name)}
            </div>
          </div>

          <h1 className="text-[30px] font-semibold tracking-[-0.02em]">{target.name}</h1>
          <p className="mt-1.5 text-[15px] text-[#b9c0cb]">
            {target.title}, {target.company}
          </p>
          {(stage === "live" || stage === "ending") && (
            <div className="mt-4 inline-flex items-center gap-2 text-sm tabular-nums" aria-live="off">
              {stage === "live" ? (
                <>
                  <span className="live-pulse size-2 rounded-full bg-[#ffb162]" />
                  <span className="font-semibold text-[#ffb162]">LIVE</span>
                </>
              ) : (
                <span className={hungUp ? "font-semibold text-[#ffc9b8]" : "text-[#b9c0cb]"}>{hungUp ? "HUNG UP" : "Ended"}</span>
              )}
              <span className="text-[28px] font-medium tracking-[-0.02em] text-[#ffb162]">{formatDuration(elapsed)}</span>
              {stage === "live" && MAX_CALL_SECONDS - elapsed <= 60 && <span className="text-[#b9c0cb]">· {formatDuration(Math.max(0, MAX_CALL_SECONDS - elapsed))} left</span>}
            </div>
          )}

          <p className="mt-6 min-h-5 text-sm text-[#b9c0cb]">
            {stage === "idle" && (!voiceConfigured ? "Voice service is not configured yet." : !audioOk ? "This browser cannot play the call." : "Ready when you are.")}
            {stage === "dialing" && "Ringing…"}
            {stage === "live" && (prospectSpeaking ? `${target.name.split(" ")[0]} is speaking` : "Listening to you")}
            {stage === "ending" && (hungUp ? `${target.name.split(" ")[0]} hung up. Your coach is reviewing the call…` : "Call ended. Your coach is reviewing it…")}
            {stage === "error" && (
              <span className="text-[#ffc9b8]">
                {error}
                {trialBlocked && (
                  <>
                    {" "}
                    <Link href="/upgrade" className="underline underline-offset-4">See plans</Link>
                  </>
                )}
              </span>
            )}
          </p>

          {opener && (stage === "idle" || stage === "dialing" || (stage === "live" && !turns.some((t) => t.role === "rep"))) && (
            <div className="mt-5 w-full max-w-md rounded-2xl bg-white/[0.08] px-5 py-4 text-left">
              <div className="text-xs font-semibold text-[#ffb162]">Not sure how to start? Say this</div>
              <p className="mt-1 text-[15px] leading-snug text-[#f4f1ea]">“{opener}”</p>
              {stage === "idle" && <p className="mt-3 text-sm text-[#b9c0cb]">Then say what you sell and ask one question about their work. To win, ask for 15 minutes on a day you name.</p>}
            </div>
          )}

          <div className="mt-8 flex items-center gap-3">
            {stage === "idle" || stage === "error" ? (
              <>
                <Button size="lg" variant="signal" onClick={dial} disabled={!voiceConfigured || !audioOk}>
                  <Mic /> {stage === "error" ? "Try again" : "Dial"}
                </Button>
                <Button size="lg" variant="ghost" className="text-[#f4f1ea] hover:bg-white/10 hover:text-[#f4f1ea]" asChild>
                  <Link href="/practice">Back</Link>
                </Button>
              </>
            ) : stage === "live" ? (
              <>
                <Button size="icon-lg" variant="ghost" className="size-16 bg-white/12 text-[#f4f1ea] hover:bg-white/20 hover:text-[#f4f1ea]" onClick={() => conversation.setMuted(!conversation.isMuted)} aria-label={conversation.isMuted ? "Unmute" : "Mute"}>
                  {conversation.isMuted ? <MicOff /> : <Mic />}
                </Button>
                <MicMeter read={() => (conversation.isMuted ? 0 : conversation.getInputVolume())} muted={conversation.isMuted} />
                <Button variant="destructive" className="h-16 gap-2.5 bg-[#a35139] px-7 text-[17px] font-semibold text-[#fbf6ee] hover:bg-[#a35139]/90" onClick={hangUp}>
                  <PhoneOff className="size-5" /> End call
                </Button>
              </>
            ) : (
              <Button size="lg" variant="outline" className="border-white/30 bg-transparent text-[#f4f1ea]" disabled>
                {stage === "dialing" ? "Connecting…" : "Wrapping up…"}
              </Button>
            )}
          </div>
          {stage === "idle" && !audioOk && <p className="mt-6 text-[#ffc9b8] max-w-sm text-sm text-balance">{NO_WEB_AUDIO_MESSAGE} No call has been used.</p>}

          {stage === "live" && silentMic && !conversation.isMuted && (
            <p className="mt-6 max-w-sm text-sm text-balance text-[#ffc9b8]" role="status">
              The prospect can't hear you. Check the mic icon in your browser's address bar for which microphone is in use, and that your headset isn't muted.
            </p>
          )}

          {stage === "idle" && (
            <p className="mt-8 mb-16 max-w-sm text-[13px] text-balance text-[#b9c0cb]">
              Headset on. The prospect picks up as soon as it connects. They decide how the call ends, so treat it like a real dial.
            </p>
          )}
        </section>

        {/* Sidebar: research + live transcript */}
        <aside className="flex flex-col gap-4">
          <div className="bg-card rounded-2xl border p-5">
            <div className="mb-2 text-[15px] font-semibold">Your research</div>
            <p className="text-sm">
              {target.name} is {target.title} at {target.company}
              {target.industry ? ` (${target.industry})` : ""}.
            </p>
            {target.persona_notes && <p className="text-muted-foreground mt-2 text-sm">{target.persona_notes}</p>}
            <p className="text-muted-foreground mt-3 text-xs">{level.description}</p>
          </div>

          {captions ? (
          <div className="bg-card flex min-h-[260px] flex-1 flex-col rounded-2xl border">
            <div className="border-b px-5 py-3.5 text-[15px] font-semibold">Live transcript</div>
            <div ref={transcriptRef} className="max-h-[420px] flex-1 space-y-3 overflow-y-auto p-5">
              {turns.length === 0 ? (
                <p className="text-muted-foreground text-sm">Words appear here as you both speak.</p>
              ) : (
                turns.map((t, i) => (
                  <div key={i} className={cn("text-sm", t.role === "rep" ? "text-foreground" : "text-muted-foreground")} data-speaker={t.speaker}>
                    <span className="mr-2 text-[11px]">{t.role === "rep" ? "You" : t.speaker === "gatekeeper" ? gatekeeperName ?? "Gatekeeper" : target.name.split(" ")[0]}</span>
                    {t.text}
                  </div>
                ))
              )}
            </div>
          </div>
          ) : (
            <div className="bg-card rounded-2xl border p-5 text-sm">
              <div className="mb-1 text-[15px] font-semibold">Live transcript</div>
              <p className="text-muted-foreground">Off on this level. Just you and the voice, like a real call.</p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

/**
 * Eight bars that follow the rep's input level, so "is it hearing me" has a visible answer. It reads the level
 * itself, so its eight updates a second re-render these bars and not the whole call screen.
 */
function MicMeter({ read, muted }: { read: () => number; muted: boolean }) {
  const [level, setLevel] = useState(0);
  const readRef = useRef(read);
  useEffect(() => {
    readRef.current = read;
  });
  useEffect(() => {
    const id = setInterval(() => setLevel(readRef.current()), 120);
    return () => clearInterval(id);
  }, []);
  const lit = muted ? 0 : Math.min(8, Math.round(Math.sqrt(Math.min(1, level * 4)) * 8));
  return (
    <div className="flex h-11 items-end gap-0.5" aria-label={muted ? "Microphone muted" : `Microphone level ${Math.round((lit / 8) * 100)}%`} title="Your mic">
      {Array.from({ length: 8 }, (_, i) => (
        <span key={i} className={cn("w-1 rounded-sm transition-colors duration-100", i < lit ? "bg-[#ffb162]" : "bg-white/20")} style={{ height: `${8 + i * 3}px` }} />
      ))}
    </div>
  );
}
