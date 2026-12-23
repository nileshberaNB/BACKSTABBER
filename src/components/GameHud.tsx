import React, { useEffect, useRef, useState } from 'react';
import {
  Cloud,
  Copy,
  Crown,
  Eye,
  KeyRound,
  LogOut,
  Menu,
  Play,
  Target,
  Timer,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import type { GraphicsQuality } from '../game/maps/types.ts';
import { useModalAutoScale } from '../hooks/useViewportScale.ts';
import { GAME_CONSTANTS } from '../shared/types.ts';
import type { PlayerSnapshot, RoomSnapshot } from '../shared/types.ts';
import type { TutorialHudState } from '../shared/tutorial.ts';
import { TutorialHud } from './TutorialHud.tsx';
import { ViewportScaled } from './ViewportScaled.tsx';

export interface DecoyRevealBanner {
  typerId: string;
  typerName: string;
  typerCode: string;
  expiresAt: number;
  durationMs: number;
  serverHitAt: number;
  serverStunnedUntil: number;
}

interface GameHudProps {
  snapshot: RoomSnapshot;
  localPlayer: PlayerSnapshot;
  isSolo: boolean;
  pointerLocked: boolean;
  hackBuffer: string;
  hackFeedback: 'idle' | 'error' | 'success';
  rearDanger: number;
  dashFxKey: number;
  muted: boolean;
  mouseSensitivity: number;
  onMouseSensitivityChange: (value: number) => void;
  onSensitivityRelease?: () => void;
  graphicsQuality: GraphicsQuality;
  onGraphicsQualityChange: (quality: GraphicsQuality) => void;
  eliminatedBy: string | null;
  decoyReveal: DecoyRevealBanner | null;
  canPunchDisplace: boolean;
  tutorialHud?: TutorialHudState | null;
  hudScale?: number;
  now: number;
  onRequestLock: () => void;
  onToggleMute: () => void;
  onLeaveMatch: () => void;
}

function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${String(sec).padStart(2, '0')}`;
}

export const GameHud: React.FC<GameHudProps> = ({
  snapshot,
  localPlayer,
  isSolo,
  pointerLocked,
  hackBuffer,
  hackFeedback,
  rearDanger,
  dashFxKey,
  muted,
  mouseSensitivity,
  onMouseSensitivityChange,
  onSensitivityRelease,
  graphicsQuality,
  onGraphicsQualityChange,
  eliminatedBy,
  decoyReveal,
  canPunchDisplace,
  tutorialHud = null,
  hudScale = 1,
  now,
  onRequestLock,
  onToggleMute,
  onLeaveMatch,
}) => {
  const pauseCardRef = useRef<HTMLDivElement | null>(null);
  const pauseScale = useModalAutoScale(pauseCardRef, 0.68, 1.0);
  const stunRemainingMs = Math.max(0, localPlayer.stunnedUntil - now);
  const isStunned = stunRemainingMs > 0 && localPlayer.alive;
  const respawnRemainingMs = !localPlayer.alive ? Math.max(0, localPlayer.respawnAt - now) : 0;

  const dashCdMs = Math.max(0, localPlayer.dashReadyAt - now);
  const decoyCdMs = Math.max(0, localPlayer.decoyReadyAt - now);
  const smokeCdMs = Math.max(0, localPlayer.smokeReadyAt - now);

  const elapsedMs = Math.max(0, GAME_CONSTANTS.MATCH_DURATION_MS - snapshot.timeRemainingMs);
  const nextRedZoneAtMs = GAME_CONSTANTS.RED_ZONE_SCHEDULE_MS.find((t) => t > elapsedMs) ?? null;
  const nextRedZoneSec = nextRedZoneAtMs !== null ? Math.max(0, Math.ceil((nextRedZoneAtMs - elapsedMs) / 1000)) : null;

  // Track kill increases for bouncy bar pop + 1-second "+1" badge
  const prevScoreRef = useRef<number>(localPlayer.score);
  const [killPopKey, setKillPopKey] = useState(0);
  const [isPopping, setIsPopping] = useState(false);
  const [showPlusOne, setShowPlusOne] = useState(false);

  useEffect(() => {
    if (localPlayer.score > prevScoreRef.current) {
      setKillPopKey((k) => k + 1);
      setIsPopping(true);
      setShowPlusOne(true);
      prevScoreRef.current = localPlayer.score;
      const popTimer = window.setTimeout(() => {
        setIsPopping(false);
      }, 400);
      const badgeTimer = window.setTimeout(() => {
        setShowPlusOne(false);
      }, 1000);
      return () => {
        window.clearTimeout(popTimer);
        window.clearTimeout(badgeTimer);
      };
    }
    prevScoreRef.current = localPlayer.score;
    return undefined;
  }, [localPlayer.score]);

  // Track repeatable wrong-code & lockout horizontal shake on the 5-digit Hack Buffer
  const [shakeKey, setShakeKey] = useState(0);
  const [isShaking, setIsShaking] = useState(false);
  const prevHackFeedbackRef = useRef<'idle' | 'error' | 'success'>(hackFeedback);
  const prevStunnedUntilRef = useRef<number>(localPlayer.stunnedUntil);
  const shakeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const enteredError = hackFeedback === 'error' && prevHackFeedbackRef.current !== 'error';
    const newStunLockout =
      localPlayer.stunnedUntil > prevStunnedUntilRef.current &&
      localPlayer.stunnedUntil > Date.now() &&
      hackFeedback !== 'error';

    prevHackFeedbackRef.current = hackFeedback;
    prevStunnedUntilRef.current = localPlayer.stunnedUntil;

    if (enteredError || newStunLockout) {
      setShakeKey((k) => k + 1);
      setIsShaking(true);
      if (shakeTimerRef.current !== null) {
        window.clearTimeout(shakeTimerRef.current);
      }
      shakeTimerRef.current = window.setTimeout(() => {
        setIsShaking(false);
        shakeTimerRef.current = null;
      }, 360);
    }
  }, [hackFeedback, localPlayer.stunnedUntil]);

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current !== null) {
        window.clearTimeout(shakeTimerRef.current);
      }
    };
  }, []);

  // Red Zone screen-edge danger vignette + brief 300ms tag-in safety confirmation flash
  const redZoneDanger = Boolean(
    snapshot.redZone?.active &&
      localPlayer.alive &&
      !snapshot.redZone.taggedIds.includes(localPlayer.id),
  );
  const redZoneUrgent = redZoneDanger && snapshot.redZone.timeLeft <= 2.5;
  const isRedZoneSafe = Boolean(
    snapshot.redZone?.active &&
      localPlayer.alive &&
      snapshot.redZone.taggedIds.includes(localPlayer.id),
  );
  const redZoneVignetteRef = useRef<HTMLDivElement | null>(null);
  const redZoneUrgentRef = useRef<boolean>(redZoneUrgent);
  redZoneUrgentRef.current = redZoneUrgent;

  const prevRedZoneSafeRef = useRef<boolean>(isRedZoneSafe);
  const [redZoneSafeFlash, setRedZoneSafeFlash] = useState(false);
  const redZoneSafeFlashTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const justTaggedSafe = isRedZoneSafe && !prevRedZoneSafeRef.current;
    prevRedZoneSafeRef.current = isRedZoneSafe;

    if (!snapshot.redZone?.active || !localPlayer.alive) {
      if (redZoneSafeFlashTimerRef.current !== null) {
        window.clearTimeout(redZoneSafeFlashTimerRef.current);
        redZoneSafeFlashTimerRef.current = null;
      }
      setRedZoneSafeFlash(false);
      return;
    }

    if (justTaggedSafe) {
      setRedZoneSafeFlash(true);
      if (redZoneSafeFlashTimerRef.current !== null) {
        window.clearTimeout(redZoneSafeFlashTimerRef.current);
      }
      redZoneSafeFlashTimerRef.current = window.setTimeout(() => {
        setRedZoneSafeFlash(false);
        redZoneSafeFlashTimerRef.current = null;
      }, 300);
    }
  }, [isRedZoneSafe, snapshot.redZone?.active, localPlayer.alive]);

  useEffect(() => {
    return () => {
      if (redZoneSafeFlashTimerRef.current !== null) {
        window.clearTimeout(redZoneSafeFlashTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!redZoneDanger) return undefined;
    let rafId = 0;
    let phase = 0;
    let lastTs = performance.now();

    const stepPulse = (ts: number) => {
      const dt = Math.min(0.08, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      const urgent = redZoneUrgentRef.current;
      const hz = urgent ? 3.4 : 1.45;
      phase += dt * Math.PI * 2 * hz;
      const wave = 0.5 - 0.5 * Math.cos(phase);
      const opacity = urgent ? 0.34 + wave * 0.62 : 0.22 + wave * 0.52;
      if (redZoneVignetteRef.current) {
        redZoneVignetteRef.current.style.opacity = opacity.toFixed(3);
      }
      rafId = window.requestAnimationFrame(stepPulse);
    };

    rafId = window.requestAnimationFrame(stepPulse);
    return () => window.cancelAnimationFrame(rafId);
  }, [redZoneDanger]);

  const killLimit = GAME_CONSTANTS.KILL_LIMIT;
  const killPct = Math.min(100, Math.max(0, (localPlayer.score / killLimit) * 100));
  const maxKillsInLobby = snapshot.players.reduce((max, p) => Math.max(max, p.score), 0);
  const isFirstPlace = localPlayer.score > 0 && localPlayer.score === maxKillsInLobby;

  const gadgets = [
    {
      keyLabel: 'SHIFT',
      name: 'Dash',
      icon: Zap,
      remainingMs: dashCdMs,
      totalMs: GAME_CONSTANTS.DASH_COOLDOWN_MS,
      tileStyle: 'bg-sky-200 border-sky-300 text-sky-950',
      iconColor: 'text-sky-700',
      overlayColor: 'bg-sky-900/25',
    },
    {
      keyLabel: 'Q',
      name: 'Decoy',
      icon: Copy,
      remainingMs: decoyCdMs,
      totalMs: GAME_CONSTANTS.DECOY_COOLDOWN_MS,
      tileStyle: 'bg-amber-200 border-amber-300 text-amber-950',
      iconColor: 'text-amber-700',
      overlayColor: 'bg-amber-900/25',
    },
    {
      keyLabel: 'E',
      name: 'Smoke',
      icon: Cloud,
      remainingMs: smokeCdMs,
      totalMs: GAME_CONSTANTS.SMOKE_COOLDOWN_MS,
      tileStyle: 'bg-emerald-200 border-emerald-300 text-emerald-950',
      iconColor: 'text-emerald-700',
      overlayColor: 'bg-emerald-900/25',
    },
  ];

  const revealTrappedPlayer = decoyReveal
    ? snapshot.players.find((p) => p.id === decoyReveal.typerId) ?? null
    : null;
  const revealRemainingMs = decoyReveal ? Math.max(0, decoyReveal.expiresAt - now) : 0;
  const revealWaitPostHit =
    decoyReveal !== null && snapshot.serverTime >= decoyReveal.serverHitAt;
  const revealTargetStillStunned =
    !revealWaitPostHit ||
    (revealTrappedPlayer !== null &&
      revealTrappedPlayer.alive &&
      revealTrappedPlayer.stunnedUntil > snapshot.serverTime);
  const showReveal = Boolean(
    decoyReveal &&
      localPlayer.alive &&
      revealRemainingMs > 0 &&
      revealTargetStillStunned,
  );
  const revealPct =
    decoyReveal && decoyReveal.durationMs > 0
      ? Math.max(0, Math.min(100, (revealRemainingMs / decoyReveal.durationMs) * 100))
      : 0;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none overflow-hidden">
      {/* Dash Speed Lines Vignette */}
      {dashFxKey > 0 && (
        <div
          key={dashFxKey}
          className="fixed inset-0 pointer-events-none animate-speed-lines"
          style={{
            background:
              'radial-gradient(circle at center, transparent 50%, rgba(255, 255, 255, 0.28) 86%, rgba(56, 189, 248, 0.36) 100%)',
          }}
        >
          <svg
            className="w-full h-full opacity-75"
            viewBox="0 0 1000 1000"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {[0, 22, 45, 68, 90, 112, 135, 158, 180, 202, 225, 248, 270, 292, 315, 338].map((deg) => {
              const rad = (deg * Math.PI) / 180;
              const x1 = 500 + Math.cos(rad) * 350;
              const y1 = 500 + Math.sin(rad) * 350;
              const x2 = 500 + Math.cos(rad) * 620;
              const y2 = 500 + Math.sin(rad) * 620;
              return (
                <line
                  key={deg}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke="#FFFFFF"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
              );
            })}
          </svg>
        </div>
      )}

      {/* Red Zone Pulsing Danger Screen-Edge Vignette */}
      {redZoneDanger && (
        <div
          ref={redZoneVignetteRef}
          className="fixed inset-0 pointer-events-none"
          style={{
            opacity: 0.25,
            background:
              'radial-gradient(circle at center, transparent 58%, rgba(244, 63, 94, 0.22) 84%, rgba(225, 29, 72, 0.48) 100%)',
            boxShadow: 'inset 0 0 64px rgba(225, 29, 72, 0.36)',
          }}
        />
      )}

      {/* Brief ~300ms Green Edge Flash Confirming Red Zone Tag-In Safety */}
      {redZoneSafeFlash && !redZoneDanger && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at center, transparent 62%, rgba(34, 197, 94, 0.26) 88%, rgba(16, 185, 129, 0.42) 100%)',
            boxShadow: 'inset 0 0 56px rgba(16, 185, 129, 0.34)',
          }}
        />
      )}

      {/* Rear-Danger Bottom-Edge Gradient Glow ("EXPOSED" micro-indicator, zero directional leak) */}
      {rearDanger > 0.04 && localPlayer.alive && (
        <div
          className="fixed inset-x-0 bottom-0 h-44 pointer-events-none transition-opacity duration-150"
          style={{
            opacity: Math.min(1, 0.34 + rearDanger * 0.66),
            background: `radial-gradient(ellipse 72% 85% at 50% 108%, rgba(244, 63, 94, ${
              0.28 + rearDanger * 0.42
            }) 0%, rgba(249, 115, 22, ${0.14 + rearDanger * 0.2}) 45%, transparent 78%)`,
          }}
        >
          <div className="absolute bottom-2 inset-x-0 flex justify-center">
            <span className="px-4 py-1 rounded-full bg-rose-500 border-2 border-white text-xs font-bold tracking-[0.24em] text-white uppercase shadow-md">
              EXPOSED
            </span>
          </div>
        </div>
      )}

      {/* Decoy Stun Glitch Overlay */}
      {isStunned && (
        <div className="fixed inset-0 z-20 pointer-events-none stun-scanlines bg-rose-500/20 backdrop-blur-[2px] animate-stun-glitch flex items-center justify-center">
          <div
            style={{ transform: `scale(${hudScale})`, transformOrigin: 'center center' }}
            className="bg-gradient-to-b from-white/95 to-rose-100/90 backdrop-blur-md border-[3px] border-white px-6 py-4 rounded-3xl text-center shadow-[0_8px_24px_rgba(225,29,72,0.22)]"
          >
            <div className="text-lg font-bold tracking-wide text-rose-600">
              SYSTEM LOCKED · DECOY TRAP
            </div>
            <div className="mt-1 text-xs sm:text-sm font-semibold text-slate-700 tabular-nums">
              Movement frozen · {(stunRemainingMs / 1000).toFixed(1)}s
            </div>
          </div>
        </div>
      )}

      {/* Eliminated / Respawn Overlay */}
      {!localPlayer.alive && (
        <>
          <div
            className="fixed inset-0 z-0 pointer-events-none bg-transparent"
            style={{ backdropFilter: 'blur(36px)', WebkitBackdropFilter: 'blur(36px)' }}
          />
          <div className="fixed inset-0 z-20 pointer-events-none flex items-center justify-center">
            <div
              style={{ transform: `scale(${hudScale})`, transformOrigin: 'center center' }}
              className="bg-gradient-to-b from-white/92 to-sky-100/88 backdrop-blur-md border-[3px] border-white px-6 py-5 rounded-3xl text-center shadow-[0_8px_24px_rgba(14,116,144,0.22)]"
            >
              <div className="text-xl font-bold text-rose-600 tracking-wide">
                {eliminatedBy === 'Red Zone' ? 'Missed the Red Zone' : 'Back Code Compromised'}
              </div>
              {eliminatedBy && (
                <div className="mt-1 text-sm font-medium text-slate-700">
                  Eliminated by <span className="font-bold text-slate-900">{eliminatedBy}</span>
                </div>
              )}
              <div className="mt-2 text-xs sm:text-sm font-semibold text-slate-600 tabular-nums">
                Respawning with new code in {(respawnRemainingMs / 1000).toFixed(1)}s
              </div>
            </div>
          </div>
        </>
      )}

      {/* Minimal Center Crosshair (unobstructed center sightline) */}
      {pointerLocked && localPlayer.alive && (
        <div className="fixed inset-0 flex items-center justify-center pointer-events-none">
          <div className="w-2.5 h-2.5 rounded-full bg-white border-2 border-slate-900/80 shadow-xs" />
        </div>
      )}

      {/* Prominent Below-Crosshair "PUNCH TO DISPLACE" Action Cue */}
      {GAME_CONSTANTS.ENABLE_PUNCH_DISPLACE &&
        canPunchDisplace &&
        pointerLocked &&
        localPlayer.alive &&
        !isStunned && (
          <div className="fixed inset-x-0 top-[calc(50%+36px)] z-20 flex justify-center pointer-events-none">
            <div style={{ transform: `scale(${hudScale})`, transformOrigin: 'top center' }}>
              <div className="animate-punch-prompt px-5 sm:px-6 py-2.5 sm:py-3 rounded-full bg-gradient-to-b from-yellow-200 via-amber-300 to-amber-400 border-[3px] border-white ring-2 ring-amber-950/20 shadow-[0_12px_30px_rgba(245,158,11,0.42),0_4px_12px_rgba(15,23,42,0.28)] flex items-center gap-3">
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900 border-2 border-white shadow-sm shrink-0">
                  <svg
                    className="w-4 h-5 text-white shrink-0"
                    viewBox="0 0 18 24"
                    fill="none"
                    aria-hidden="true"
                  >
                    <rect
                      x="1.5"
                      y="1.5"
                      width="15"
                      height="21"
                      rx="7.5"
                      stroke="currentColor"
                      strokeWidth="2"
                      fill="#1E293B"
                    />
                    <path
                      d="M9 1.5H8.5C4.634 1.5 1.5 4.634 1.5 8.5V10.5H9V1.5Z"
                      fill="#38BDF8"
                    />
                    <line x1="9" y1="1.5" x2="9" y2="10.5" stroke="currentColor" strokeWidth="1.75" />
                    <line x1="1.5" y1="10.5" x2="16.5" y2="10.5" stroke="currentColor" strokeWidth="1.75" />
                  </svg>
                  <span className="text-xs sm:text-sm font-extrabold tracking-wider text-sky-300 leading-none">
                    LMB
                  </span>
                </div>

                <svg
                  className="w-6 h-6 text-slate-950 shrink-0"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M5 10.5C5 8.843 6.343 7.5 8 7.5H16.5C18.157 7.5 19.5 8.843 19.5 10.5V14.2C19.5 17.403 16.903 20 13.7 20H10.5C7.462 20 5 17.538 5 14.5V10.5Z"
                    fill="#FFFBEB"
                    stroke="#0F172A"
                    strokeWidth="2.2"
                  />
                  <path d="M8.5 7.5V11.2M12 7.5V11.2M15.5 7.5V11.2" stroke="#0F172A" strokeWidth="2.1" strokeLinecap="round" />
                  <path d="M5 12.5H11.5C12.605 12.5 13.5 13.395 13.5 14.5V15.2" stroke="#0F172A" strokeWidth="2.1" strokeLinecap="round" />
                </svg>

                <span className="text-lg sm:text-[21px] font-black uppercase tracking-[0.06em] text-slate-950 whitespace-nowrap leading-none drop-shadow-[0_1px_0_rgba(255,255,255,0.65)]">
                  PUNCH TO DISPLACE
                </span>
              </div>
            </div>
          </div>
        )}

      {/* Top-Left: Crisp Scaled Stats Pill */}
      <ViewportScaled
        targetHeightRatio={0.056}
        minScale={0.65}
        maxScale={1.3}
        maxWidthRatio={0.33}
        transformOrigin="top left"
        className="fixed top-3.5 left-4"
      >
        <div className="flex items-center gap-3.5 px-4 py-2 rounded-full bg-gradient-to-b from-white/90 to-sky-100/85 backdrop-blur-md border-[3px] border-white shadow-[0_8px_24px_rgba(14,116,144,0.18)] text-slate-800 whitespace-nowrap">
          {!tutorialHud && (
            <>
              {/* Timer */}
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-orange-100 border border-orange-200 flex items-center justify-center shrink-0">
                  <Timer className="w-4 h-4 text-orange-500 stroke-[2.5]" />
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 leading-none">
                    Time
                  </div>
                  <div
                    className={`text-base sm:text-lg font-extrabold tabular-nums leading-tight ${
                      snapshot.timeRemainingMs < 30_000 ? 'text-rose-500' : 'text-slate-800'
                    }`}
                  >
                    {formatClock(snapshot.timeRemainingMs)}
                  </div>
                </div>
              </div>

              <div className="h-7 w-0.5 rounded-full bg-white/90 shrink-0" />

              {/* Eliminations */}
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-rose-100 border border-rose-200 flex items-center justify-center shrink-0">
                  <Trophy className="w-4 h-4 text-rose-500 stroke-[2.5]" />
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 leading-none">
                    Kills
                  </div>
                  <div className="text-base sm:text-lg font-extrabold tabular-nums leading-tight text-slate-800">
                    <span className="text-sky-600">{localPlayer.score}</span>
                    <span className="text-xs font-semibold text-slate-500"> / {GAME_CONSTANTS.KILL_LIMIT}</span>
                  </div>
                </div>
              </div>

              <div className="h-7 w-0.5 rounded-full bg-white/90 shrink-0" />
            </>
          )}

          {/* Your Back Code */}
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-sky-100 border border-sky-200 flex items-center justify-center shrink-0">
              <KeyRound className="w-4 h-4 text-sky-500 stroke-[2.5]" />
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 leading-none">
                Your Back Code
              </div>
              <div className="text-base sm:text-lg font-extrabold tabular-nums tracking-wider leading-tight text-teal-600">
                {localPlayer.backCode}
              </div>
            </div>
          </div>

          {!isSolo && !tutorialHud && (
            <>
              <div className="h-7 w-0.5 rounded-full bg-white/90 shrink-0" />
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 leading-none">
                  Room
                </div>
                <div className="text-sm sm:text-base font-extrabold tracking-widest text-orange-500 leading-tight">
                  {snapshot.code}
                </div>
              </div>
            </>
          )}
        </div>
      </ViewportScaled>

      {/* Top-Center Stack: Tutorial Instruction Panel OR Kill Count Bar + Bubbly Stacked Red Zone Pill */}
      <div
        className={`fixed inset-x-0 top-3.5 flex justify-center pointer-events-none ${
          tutorialHud && !pointerLocked ? 'z-32' : 'z-15'
        }`}
      >
        <div
          className={`flex flex-col items-center ${tutorialHud ? 'gap-3' : 'gap-2.5'}`}
          style={{ transform: `scale(${hudScale})`, transformOrigin: 'top center' }}
        >
          {tutorialHud ? (
            <TutorialHud hud={tutorialHud} onExitTutorial={onLeaveMatch} />
          ) : (
            /* Horizontal Cartoon Kill Count Bar */
            <div className="relative flex items-center">
              <div
                className={`flex items-center gap-2.5 bg-gradient-to-b from-white/90 to-sky-100/85 backdrop-blur-md border-[3px] border-white shadow-[0_6px_18px_rgba(14,116,144,0.16)] rounded-full px-4 py-1.5 ${
                  isPopping ? 'animate-kill-pop' : ''
                }`}
              >
                <div className="w-6 h-6 rounded-full bg-orange-100 border border-orange-200 flex items-center justify-center shrink-0">
                  <Target className="w-3.5 h-3.5 text-orange-500 stroke-[2.75]" />
                </div>
                <span className="text-xs font-bold tracking-wider text-slate-700 uppercase whitespace-nowrap">
                  KILLS
                </span>
                <div className="w-32 sm:w-40 bg-sky-200/70 rounded-full h-3 overflow-hidden border border-white/80 shadow-inner">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-orange-400 via-amber-400 to-yellow-300 transition-all duration-300 ease-out"
                    style={{ width: `${killPct}%` }}
                  />
                </div>
                <div className="flex items-center gap-1 whitespace-nowrap">
                  <span className="text-sm sm:text-base font-bold text-slate-800 tabular-nums">
                    {localPlayer.score}
                    <span className="text-xs font-semibold text-slate-500"> / {killLimit}</span>
                  </span>
                  {isFirstPlace && (
                    <Crown
                      className="w-4 h-4 text-amber-500 fill-amber-300 stroke-[2.5] shrink-0"
                      aria-label="1st place"
                    />
                  )}
                </div>
              </div>

              {/* Brief Floating +1 Badge */}
              {showPlusOne && (
                <span
                  key={`plus-${killPopKey}`}
                  className="animate-kill-plus-one absolute -right-10 top-1/2 -translate-y-1/2 px-2 py-0.5 rounded-full bg-gradient-to-r from-orange-400 to-amber-400 border-2 border-white text-xs font-bold text-white shadow-md whitespace-nowrap"
                >
                  +1
                </span>
              )}
            </div>
          )}

          {/* Bubbly Stacked Red Zone Pill */}
          {snapshot.redZone?.active ? (() => {
            const isTagged = snapshot.redZone.taggedIds.includes(localPlayer.id);
            const timeLeft = Math.max(0, snapshot.redZone.timeLeft);
            const pct = Math.max(
              0,
              Math.min(100, (timeLeft / (GAME_CONSTANTS.RED_ZONE_DURATION_MS / 1000)) * 100),
            );
            return (
              <div className="flex flex-col items-center">
                <div
                  className={`px-5 py-1.5 rounded-full backdrop-blur-md border-[3px] border-white shadow-[0_8px_20px_rgba(14,116,144,0.18)] transition-colors ${
                    isTagged
                      ? 'bg-gradient-to-b from-emerald-50/95 to-emerald-100/90'
                      : 'bg-gradient-to-b from-white/95 to-rose-100/90'
                  }`}
                >
                  <span
                    className={`text-xs sm:text-sm font-bold tracking-wide uppercase whitespace-nowrap ${
                      isTagged ? 'text-emerald-700' : 'text-rose-600'
                    }`}
                  >
                    {isTagged ? 'ZONE TAGGED — SAFE ✓' : 'RED ZONE ACTIVE — TAP CENTER!'}
                  </span>
                </div>

                {/* Stacked Sub-Pill underneath with timer & progress */}
                <div className="-mt-1 min-w-[210px] px-3.5 py-1 gap-2.5 rounded-full bg-gradient-to-b from-white/92 to-sky-100/88 backdrop-blur-md border-2 border-white shadow-md flex items-center">
                  <div
                    className={`flex-1 h-2 rounded-full overflow-hidden ${
                      isTagged ? 'bg-emerald-200/80' : 'bg-rose-200/80'
                    }`}
                  >
                    <div
                      className={`h-full transition-all duration-75 rounded-full ${
                        isTagged
                          ? 'bg-gradient-to-r from-emerald-400 to-teal-500'
                          : 'bg-gradient-to-r from-rose-500 to-amber-400'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span
                    className={`text-xs sm:text-sm font-bold tabular-nums normal-case ${
                      isTagged ? 'text-emerald-700' : 'text-rose-600'
                    }`}
                  >
                    {timeLeft.toFixed(1)}s
                  </span>
                </div>
              </div>
            );
          })() : !tutorialHud && nextRedZoneSec !== null ? (
            <div className="flex flex-col items-center">
              <div className="px-5 py-1.5 rounded-full bg-gradient-to-b from-white/90 to-sky-100/85 backdrop-blur-md border-[3px] border-white shadow-[0_8px_20px_rgba(14,116,144,0.16)]">
                <span className="text-xs sm:text-sm font-bold tracking-wide text-slate-800 uppercase whitespace-nowrap tabular-nums">
                  RED ZONE IN <span className="text-rose-500 normal-case">{nextRedZoneSec}s</span>
                </span>
              </div>
              <div className="-mt-1 px-4 py-0.5 rounded-full bg-white/90 backdrop-blur-md border-2 border-white shadow-xs">
                <span className="text-[10px] sm:text-[11px] font-bold tracking-wider text-sky-700 uppercase whitespace-nowrap">
                  CENTER OBJECTIVE
                </span>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Top-Right: Sleek Pill Capsules matching Opening Page Audio Button + Kill Feed */}
      <div
        style={{ transform: `scale(${hudScale})`, transformOrigin: 'top right' }}
        className="fixed top-3.5 right-4 flex flex-col items-end gap-2 max-w-sm"
      >
        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            type="button"
            onClick={() => {
              if (pointerLocked) {
                document.exitPointerLock?.();
              } else {
                onRequestLock();
              }
            }}
            title="Pause / Menu (Esc)"
            className="flex items-center gap-1.5 px-4 py-2 text-xs md:text-sm font-bold text-slate-800 bg-gradient-to-b from-white/90 to-sky-100/85 hover:from-white hover:to-sky-50 backdrop-blur-md border-[3px] border-white shadow-[0_8px_20px_rgba(14,116,144,0.16)] rounded-full active:translate-y-0.5 transition-all cursor-pointer whitespace-nowrap"
          >
            <Menu className="w-4 h-4 text-slate-800 stroke-[2.75]" />
            <span>Esc</span>
          </button>

          <button
            type="button"
            data-sfx="none"
            onClick={onToggleMute}
            title="Toggle Audio (M)"
            className="flex items-center gap-1.5 px-4 py-2 text-xs md:text-sm font-bold text-slate-800 bg-gradient-to-b from-white/90 to-sky-100/85 hover:from-white hover:to-sky-50 backdrop-blur-md border-[3px] border-white shadow-[0_8px_20px_rgba(14,116,144,0.16)] rounded-full active:translate-y-0.5 transition-all cursor-pointer whitespace-nowrap"
          >
            {muted ? (
              <VolumeX className="w-4 h-4 text-rose-600 stroke-[2.75]" />
            ) : (
              <Volume2 className="w-4 h-4 text-sky-600 stroke-[2.75]" />
            )}
            <span>{muted ? 'Muted (M)' : 'Sound (M)'}</span>
          </button>
        </div>

        {/* Kill Feed */}
        {snapshot.killFeed.length > 0 && (
          <div className="flex flex-col items-end gap-1.5">
            {snapshot.killFeed.slice(0, 4).map((item) => (
              <div
                key={item.id}
                className="px-3.5 py-1 rounded-full bg-gradient-to-b from-white/90 to-sky-50/85 backdrop-blur-md border-2 border-white shadow-sm shadow-sky-900/10 text-xs font-semibold text-slate-700 whitespace-nowrap"
              >
                {item.kind === 'elimination' ? (
                  <>
                    <span className="font-bold text-sky-600">{item.attackerName}</span>
                    <span className="text-slate-500 mx-1">eliminated</span>
                    <span className="font-bold text-rose-500">{item.victimName}</span>
                  </>
                ) : item.kind === 'redzone' ? (
                  <>
                    <span className="font-bold text-rose-500">{item.victimName}</span>
                    <span className="text-slate-600 ml-1">missed the Red Zone</span>
                  </>
                ) : (
                  <>
                    <span className="font-bold text-amber-600">{item.victimName}</span>
                    <span className="text-slate-500 mx-1">fell for</span>
                    <span className="font-bold text-sky-600">{item.attackerName}&apos;s decoy</span>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bottom-Center Sleek Dock: Decoy Reveal + 5-Digit Hack Buffer + 3 Pastel Gadget Squares */}
      <div className="fixed bottom-4 inset-x-0 flex justify-center px-4 pointer-events-none">
        <div
          className="flex flex-col items-center gap-2.5"
          style={{ transform: `scale(${hudScale})`, transformOrigin: 'bottom center' }}
        >
          {/* Decoy Owner Reveal Alert (visible strictly to clone owner for exact stun duration) */}
          {showReveal && decoyReveal && (
            <div className="flex flex-col gap-1 min-w-[260px] max-w-sm px-4 py-2 rounded-2xl bg-gradient-to-b from-amber-50/95 to-orange-100/92 backdrop-blur-md border-2 border-white shadow-[0_8px_20px_rgba(217,119,6,0.20)]">
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <Eye className="w-4 h-4 text-amber-600 shrink-0 stroke-[2.5]" />
                  <div className="text-xs sm:text-sm text-slate-700 font-semibold truncate">
                    Trapped <strong className="text-slate-900">{decoyReveal.typerName}</strong>
                    <span className="mx-1 text-amber-400">·</span>
                    <span className="text-[11px] font-bold uppercase tracking-wide text-amber-700">
                      Code:
                    </span>
                    <span className="ml-1 text-base font-extrabold tracking-widest text-amber-700 tabular-nums">
                      {decoyReveal.typerCode}
                    </span>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-amber-200/80 border border-amber-300 text-[11px] font-extrabold text-amber-900 tabular-nums shrink-0">
                  {(revealRemainingMs / 1000).toFixed(1)}s
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-amber-200/80 overflow-hidden border border-white/70">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-500 transition-[width] duration-75 ease-linear"
                  style={{ width: `${revealPct}%` }}
                />
              </div>
            </div>
          )}

          {/* Sleek Frosted Dock Capsule */}
          <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-5 px-5 py-3 rounded-[28px] bg-gradient-to-b from-white/90 to-sky-100/85 backdrop-blur-md border-[3px] border-white shadow-[0_8px_24px_rgba(14,116,144,0.18)]">
            {/* 5-Digit Live Hack Buffer */}
            <div className="flex flex-col items-center">
              <div className="text-[11px] font-bold tracking-wider text-slate-500 mb-2">
                HACK BUFFER · TYPE 5 DIGITS
              </div>
              <div
                key={shakeKey > 0 ? `hack-shake-${shakeKey}` : 'hack-idle'}
                className={`flex items-center gap-2 ${
                  isShaking ? 'animate-hud-shake' : ''
                }`}
              >
                {[0, 1, 2, 3, 4].map((idx) => {
                  const char = hackBuffer[idx] ?? '';
                  const isLockoutFlash =
                    hackFeedback === 'error' ||
                    isStunned ||
                    (isShaking && hackBuffer.length === 0);
                  const isNext = idx === hackBuffer.length && hackFeedback === 'idle' && !isLockoutFlash;
                  let slotStyle = 'border-sky-200 bg-sky-50/80 text-slate-400';
                  if (isLockoutFlash) {
                    slotStyle = 'border-rose-400 bg-rose-50/95 text-rose-600 shadow-xs';
                  } else if (hackFeedback === 'success') {
                    slotStyle = 'border-emerald-400 bg-emerald-100 text-emerald-700';
                  } else if (char) {
                    slotStyle = 'border-sky-400 bg-sky-100 text-slate-900 shadow-inner';
                  } else if (isNext) {
                    slotStyle = 'border-sky-400 bg-white text-slate-500 shadow-xs';
                  }
                  return (
                    <div
                      key={idx}
                      className={`w-11 h-11 sm:w-12 sm:h-12 rounded-[14px] border-2 flex items-center justify-center text-2xl font-bold tabular-nums transition-colors ${slotStyle}`}
                    >
                      {char || '·'}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="hidden sm:block h-14 w-0.5 rounded-full bg-white/90" />

            {/* 3 Pastel Cartoon Gadget Squares with Crisp White Keycap Pills Underneath */}
            <div className="flex items-start gap-3">
              {gadgets.map((g) => {
                const Icon = g.icon;
                const ready = g.remainingMs <= 0;
                const remainingRatio = ready ? 0 : Math.min(1, g.remainingMs / g.totalMs);
                return (
                  <div key={g.name} className="flex flex-col items-center gap-1.5">
                    <div
                      className={`relative w-14 h-14 rounded-[14px] border-2 flex flex-col items-center justify-center overflow-hidden shadow-sm transition-all ${g.tileStyle} ${
                        ready ? '' : 'opacity-65 grayscale-[30%]'
                      }`}
                    >
                      {/* Vertical cooldown fill overlay */}
                      {!ready && (
                        <div
                          className={`absolute inset-x-0 bottom-0 pointer-events-none transition-all duration-100 ${g.overlayColor}`}
                          style={{ height: `${Math.round(remainingRatio * 100)}%` }}
                        />
                      )}

                      <Icon className={`relative z-10 w-5 h-5 stroke-[2.5] ${g.iconColor}`} />
                      <span className="relative z-10 text-[11px] font-bold leading-none mt-1">
                        {g.name}
                      </span>

                      {/* Bold live cooldown countdown right over the tile */}
                      {!ready && (
                        <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/55 pointer-events-none px-1">
                          <span className="text-base font-bold leading-none whitespace-nowrap text-slate-900 tabular-nums drop-shadow-xs">
                            {g.remainingMs >= 9950
                              ? `${Math.ceil(g.remainingMs / 1000)}s`
                              : `${Math.max(0.1, g.remainingMs / 1000).toFixed(1)}s`}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Crisp white rounded keycap pill directly below gadget square */}
                    <span className="px-2.5 py-0.5 rounded-full bg-white border border-sky-200 shadow-xs text-[11px] font-bold text-slate-800 leading-none">
                      {g.keyLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Pointer Unlock / Pause Overlay */}
      {!pointerLocked && (
        <div className="fixed inset-0 z-30 bg-sky-900/20 backdrop-blur-sm flex items-center justify-center p-4 pointer-events-auto">
          <div
            ref={pauseCardRef}
            style={{ transform: `scale(${pauseScale})`, transformOrigin: 'center center' }}
            className="w-[min(90vw,440px)] bg-gradient-to-b from-white/92 to-sky-100/88 backdrop-blur-md border-[3px] border-white rounded-3xl p-5 sm:p-6 text-center shadow-[0_10px_28px_rgba(14,116,144,0.20)]"
          >
            <h2 className="text-2xl font-bold text-slate-900 tracking-wide">
              {tutorialHud ? 'Tutorial Ready' : 'Arena Ready'}
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm font-medium text-slate-600 leading-relaxed">
              Click below to lock your cursor and enable 3D spatial audio. Press <span className="px-1.5 py-0.5 rounded-md bg-white border border-sky-200 font-bold text-slate-900">Esc</span> anytime to pause.
            </p>

            <div className="mt-4 grid grid-cols-2 gap-2 text-left text-xs sm:text-sm font-medium text-slate-700 bg-white/80 border-2 border-white rounded-2xl p-3 shadow-xs">
              <div><span className="font-bold text-sky-600">WASD</span> Move</div>
              <div><span className="font-bold text-sky-600">0–9</span> Type Back Code</div>
              <div><span className="font-bold text-sky-600">Shift</span> Dash ({GAME_CONSTANTS.DASH_COOLDOWN_MS / 1000}s)</div>
              <div><span className="font-bold text-sky-600">Q</span> Decoy Clone (12s)</div>
              <div><span className="font-bold text-sky-600">E</span> Smoke Bomb (60s)</div>
              <div><span className="font-bold text-sky-600">Backspace</span> Clear Digit</div>
              {GAME_CONSTANTS.ENABLE_PUNCH_DISPLACE && (
                <div className="col-span-2 pt-1.5 mt-0.5 border-t border-sky-100/90 space-y-0.5 leading-snug">
                  <div>
                    <span className="font-bold text-sky-600">Left Click</span> Punch (No damage in the open)
                  </div>
                  <p className="text-[11px] sm:text-xs font-medium text-slate-600">
                    Flank a wall-camper&apos;s left or right side for{' '}
                    <strong className="font-bold text-amber-700">&quot;PUNCH TO DISPLACE&quot;</strong>, then click to shove them off cover and expose their back code.
                  </p>
                </div>
              )}
            </div>

            <div className="mt-3 bg-white/80 border-2 border-white rounded-2xl px-3.5 py-2.5 text-left shadow-xs">
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="pause-mouse-sensitivity"
                  className="text-xs sm:text-sm font-semibold text-slate-700"
                >
                  Mouse Sensitivity
                </label>
                <span className="text-xs sm:text-sm font-bold text-sky-600 tabular-nums">
                  {mouseSensitivity.toFixed(1)}x
                </span>
              </div>
              <input
                id="pause-mouse-sensitivity"
                type="range"
                min={0.1}
                max={3.0}
                step={0.1}
                value={mouseSensitivity}
                onChange={(e) => onMouseSensitivityChange(Number.parseFloat(e.target.value))}
                onPointerUp={onSensitivityRelease}
                className="w-full accent-sky-500 cursor-pointer"
              />
            </div>

            <div className="mt-2.5 px-3.5 py-2 rounded-2xl bg-white/80 border-2 border-white shadow-xs flex items-center gap-3">
              <span className="text-xs font-extrabold tracking-wider uppercase text-slate-800 shrink-0">
                GRAPHICS
              </span>
              <div
                role="group"
                aria-label="Graphics Quality"
                className="flex-1 grid grid-cols-3 gap-1 p-0.5 rounded-full bg-sky-100/90 border border-sky-200 shadow-inner"
              >
                <button
                  type="button"
                  data-sfx="toggle"
                  aria-pressed={graphicsQuality === 'high'}
                  onClick={() => onGraphicsQualityChange('high')}
                  className={`py-1 rounded-full text-xs sm:text-sm font-extrabold flex items-center justify-center transition-all cursor-pointer ${
                    graphicsQuality === 'high'
                      ? 'bg-gradient-to-b from-sky-400 to-cyan-500 text-white border-b-2 border-sky-600/80 shadow-sm'
                      : 'bg-white text-slate-700 border border-slate-300/80 hover:bg-sky-50'
                  }`}
                >
                  High
                </button>
                <button
                  type="button"
                  data-sfx="toggle"
                  aria-pressed={graphicsQuality === 'medium'}
                  onClick={() => onGraphicsQualityChange('medium')}
                  className={`py-1 rounded-full text-xs sm:text-sm font-extrabold flex items-center justify-center transition-all cursor-pointer ${
                    graphicsQuality === 'medium'
                      ? 'bg-gradient-to-b from-amber-400 to-orange-500 text-white border-b-2 border-orange-600/80 shadow-sm'
                      : 'bg-white text-slate-700 border border-slate-300/80 hover:bg-amber-50/70'
                  }`}
                >
                  Mid
                </button>
                <button
                  type="button"
                  data-sfx="toggle"
                  aria-pressed={graphicsQuality === 'low'}
                  onClick={() => onGraphicsQualityChange('low')}
                  className={`py-1 rounded-full text-xs sm:text-sm font-extrabold flex items-center justify-center transition-all cursor-pointer ${
                    graphicsQuality === 'low'
                      ? 'bg-gradient-to-b from-emerald-400 to-teal-500 text-white border-b-2 border-teal-600/80 shadow-sm'
                      : 'bg-white text-slate-700 border border-slate-300/80 hover:bg-emerald-50/70'
                  }`}
                >
                  Low
                </button>
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-2.5">
              <button
                type="button"
                data-sfx="confirm"
                onClick={onRequestLock}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold text-white bg-gradient-to-b from-sky-400 to-cyan-500 hover:from-sky-300 hover:to-cyan-400 border-b-4 border-sky-600/80 active:translate-y-0.5 shadow-md shadow-sky-500/25 rounded-xl transition-all cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{tutorialHud ? 'Resume Tutorial' : 'Resume Match'}</span>
              </button>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  data-sfx="none"
                  onClick={onToggleMute}
                  className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-bold text-slate-800 bg-white/90 hover:bg-white border-2 border-sky-200 border-b-4 border-b-sky-300 active:translate-y-0.5 rounded-xl transition-all cursor-pointer"
                >
                  {muted ? <VolumeX className="w-4 h-4 text-rose-500 stroke-[2.5]" /> : <Volume2 className="w-4 h-4 text-sky-600 stroke-[2.5]" />}
                  <span>{muted ? 'Unmute Audio' : 'Mute Audio'}</span>
                </button>
                <button
                  type="button"
                  data-sfx="back"
                  onClick={onLeaveMatch}
                  className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-bold text-rose-600 bg-rose-50/95 hover:bg-rose-100 border-2 border-rose-200 border-b-4 border-b-rose-300 active:translate-y-0.5 rounded-xl transition-all cursor-pointer"
                >
                  <LogOut className="w-4 h-4 stroke-[2.5]" />
                  <span>{tutorialHud ? 'Exit Tutorial' : 'Leave Match'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
