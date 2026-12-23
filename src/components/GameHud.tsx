import React, { useEffect, useRef, useState } from 'react';
import {
  Cloud,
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
  UsersRound,
} from 'lucide-react';
import type { GraphicsQuality } from '../game/maps/types.ts';
import { useModalAutoScale } from '../hooks/useViewportScale.ts';
import { GAME_CONSTANTS } from '../shared/types.ts';
import type { PlayerSnapshot, RoomSnapshot } from '../shared/types.ts';
import type { TutorialHudState } from '../shared/tutorial.ts';
import { TutorialHud, TutorialObjective } from './TutorialHud.tsx';

function DashShoe() {
  return (
    <svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true">
      <path d="M3 12 11 4l4 4-3 3 1.5 1.5 3-3 2 2-3 3L17 16l3-3 2 2-3 3 1.5 1.5 3-3Q25 19 29 20q2 1 1 5H19q-3 0-6-3Z" />
      <path d="M2 16 12 26q3 3 7 3h11M2 22h3m-4 5h7" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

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
      icon: DashShoe,
      remainingMs: dashCdMs,
      totalMs: GAME_CONSTANTS.DASH_COOLDOWN_MS,
    },
    {
      keyLabel: 'Q',
      name: 'Decoy',
      icon: UsersRound,
      remainingMs: decoyCdMs,
      totalMs: GAME_CONSTANTS.DECOY_COOLDOWN_MS,
    },
    {
      keyLabel: 'E',
      name: 'Smoke',
      icon: Cloud,
      remainingMs: smokeCdMs,
      totalMs: GAME_CONSTANTS.SMOKE_COOLDOWN_MS,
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
          <div className="hud-exposed">
            <span className="hud-alert">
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
          <div className="hud-reticle" />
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
              <div className="animate-punch-prompt hud-punch">
                <div className="hud-key">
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

                <span className="text-sm font-black uppercase tracking-[0.06em] text-slate-950 whitespace-nowrap leading-none drop-shadow-[0_1px_0_rgba(255,255,255,0.65)]">
                  PUNCH TO DISPLACE
                </span>
              </div>
            </div>
          </div>
        )}

      <div className={`hud-left ${tutorialHud && !pointerLocked ? 'z-32' : ''}`}>
        {tutorialHud && <TutorialHud hud={tutorialHud} onExitTutorial={onLeaveMatch} />}
        <div className="hud-frame hud-stats">
          {!tutorialHud && (
            <>
              <div>
                <span>
                  <Timer /> Time
                </span>
                <strong className={snapshot.timeRemainingMs < 30_000 ? 'hud-well hud-danger' : 'hud-well'}>
                  {formatClock(snapshot.timeRemainingMs)}
                </strong>
              </div>
              <div>
                <span>
                  <Trophy /> Kills
                </span>
                <strong className="hud-well">
                  {localPlayer.score}
                  <small> / {killLimit}</small>
                </strong>
              </div>
            </>
          )}
          <div className="hud-code">
            <span>
              <KeyRound /> Your Back Code
            </span>
            <strong className="hud-well">{localPlayer.backCode}</strong>
          </div>
          {!isSolo && !tutorialHud && (
            <div className="hud-room">
              Room <b>{snapshot.code}</b>
            </div>
          )}
        </div>
      </div>

      <div className={`hud-center ${tutorialHud && !pointerLocked ? 'z-32' : 'z-15'}`}>
        {tutorialHud && <TutorialObjective hud={tutorialHud} />}
        <div className="hud-match">
          {snapshot.redZone?.active ? (
            (() => {
              const isTagged = snapshot.redZone.taggedIds.includes(localPlayer.id);
              const timeLeft = Math.max(0, snapshot.redZone.timeLeft);
              const pct = Math.max(
                0,
                Math.min(100, (timeLeft / (GAME_CONSTANTS.RED_ZONE_DURATION_MS / 1000)) * 100),
              );
              return (
                <div className={`hud-zone transition-colors ${isTagged ? 'hud-safe' : 'hud-danger'}`}>
                  {isTagged ? 'ZONE TAGGED — SAFE ✓' : 'RED ZONE ACTIVE — TAP CENTER!'}
                  <div className="hud-row">
                    <div className="hud-track">
                      <div className="transition-all duration-75" style={{ width: `${pct}%` }} />
                    </div>
                    <span>{timeLeft.toFixed(1)}s</span>
                  </div>
                </div>
              );
            })()
          ) : !tutorialHud && nextRedZoneSec !== null ? (
            <div className="hud-countdown">
              <span>RED ZONE</span> IN {nextRedZoneSec}s
            </div>
          ) : null}
          {!tutorialHud && (
            <div className={`hud-row hud-score ${isPopping ? 'animate-kill-pop' : ''}`}>
              <Target /> KILLS
              <div className="hud-track">
                <div className="transition-all duration-300 ease-out" style={{ width: `${killPct}%` }} />
              </div>
              {localPlayer.score} / {killLimit}
              {isFirstPlace && <Crown aria-label="1st place" fill="currentColor" />}
            </div>
          )}
        </div>
        {!tutorialHud && showPlusOne && (
          <span key={`plus-${killPopKey}`} className="hud-plus animate-kill-plus-one">
            +1
          </span>
        )}
        {!snapshot.redZone?.active && !tutorialHud && nextRedZoneSec !== null && (
          <div className="hud-tab">CENTER OBJECTIVE</div>
        )}
      </div>

      <div className="hud-right">
        <div className="hud-frame hud-tools">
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
          >
            <Menu />
            <kbd>Esc</kbd> Menu
          </button>
          <button type="button" data-sfx="none" onClick={onToggleMute} title="Toggle Audio (M)">
            {muted ? <VolumeX /> : <Volume2 />}
            <kbd>M</kbd> {muted ? 'Muted' : 'Sound'}
          </button>
        </div>
        {snapshot.killFeed.slice(0, 4).map((item) => (
          <div key={item.id} className="hud-feed" data-kind={item.kind}>
            {item.kind === 'elimination' ? (
              <>
                <b>{item.attackerName}</b> eliminated <strong>{item.victimName}</strong>
              </>
            ) : item.kind === 'redzone' ? (
              <>
                <strong>{item.victimName}</strong> missed the Red Zone
              </>
            ) : (
              <>
                <strong>{item.victimName}</strong> fell for <b>{item.attackerName}&apos;s decoy</b>
              </>
            )}
          </div>
        ))}
      </div>

      <div className="hud-bottom">
        {showReveal && decoyReveal && (
          <div className="hud-reveal hud-well">
            <div className="hud-row">
              <Eye /> Trapped <strong>{decoyReveal.typerName}</strong> · Code:
              <b>{decoyReveal.typerCode}</b> {(revealRemainingMs / 1000).toFixed(1)}s
            </div>
            <div className="hud-track">
              <div
                className="transition-[width] duration-75 ease-linear"
                style={{ width: `${revealPct}%` }}
              />
            </div>
          </div>
        )}
        <div className="hud-frame hud-dock">
          <div className="hud-buffer">
            HACK BUFFER · TYPE 5 DIGITS
            <div
              key={shakeKey > 0 ? `hack-shake-${shakeKey}` : 'hack-idle'}
              className={`hud-slots hud-well ${isShaking ? 'animate-hud-shake' : ''}`}
            >
              {[0, 1, 2, 3, 4].map((idx) => {
                const char = hackBuffer[idx] ?? '';
                const isLockoutFlash =
                  hackFeedback === 'error' || isStunned || (isShaking && hackBuffer.length === 0);
                const isNext = idx === hackBuffer.length && hackFeedback === 'idle' && !isLockoutFlash;
                let slotStyle = '';
                if (isLockoutFlash) {
                  slotStyle = 'hud-error';
                } else if (hackFeedback === 'success') {
                  slotStyle = 'hud-success';
                } else if (char) {
                  slotStyle = 'hud-typed';
                } else if (isNext) {
                  slotStyle = 'hud-next';
                }
                return (
                  <div key={idx} className={`hud-slot hud-well transition-colors ${slotStyle}`}>
                    {char || '_'}
                  </div>
                );
              })}
            </div>
          </div>
          <div className="hud-abilities">
            {gadgets.map((g) => {
              const Icon = g.icon;
              const ready = g.remainingMs <= 0;
              const remainingRatio = ready ? 0 : Math.min(1, g.remainingMs / g.totalMs);
              return (
                <div key={g.name} className="hud-ability">
                  <kbd>{g.keyLabel}</kbd>
                  <div className={`hud-tile transition-all ${ready ? 'hud-ready' : 'hud-well'}`}>
                    {!ready && (
                      <div
                        className="hud-fill transition-all duration-100"
                        style={{ height: `${Math.round(remainingRatio * 100)}%` }}
                      />
                    )}
                    <Icon />
                    {!ready && (
                      <span>
                        {g.remainingMs >= 9950
                          ? `${Math.ceil(g.remainingMs / 1000)}s`
                          : `${Math.max(0.1, g.remainingMs / 1000).toFixed(1)}s`}
                      </span>
                    )}
                  </div>
                  {g.name}
                </div>
              );
            })}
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
