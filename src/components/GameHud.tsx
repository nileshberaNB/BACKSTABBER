import React from 'react';
import { Cloud, Copy, Eye, LogOut, Play, Volume2, VolumeX, Zap } from 'lucide-react';
import { GAME_CONSTANTS } from '../shared/types.ts';
import type { PlayerSnapshot, RoomSnapshot } from '../shared/types.ts';

export interface DecoyRevealBanner {
  typerName: string;
  typerCode: string;
  expiresAt: number;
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
  eliminatedBy: string | null;
  decoyReveal: DecoyRevealBanner | null;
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
  eliminatedBy,
  decoyReveal,
  now,
  onRequestLock,
  onToggleMute,
  onLeaveMatch,
}) => {
  const stunRemainingMs = Math.max(0, localPlayer.stunnedUntil - now);
  const isStunned = stunRemainingMs > 0 && localPlayer.alive;
  const respawnRemainingMs = !localPlayer.alive ? Math.max(0, localPlayer.respawnAt - now) : 0;

  const dashCdMs = Math.max(0, localPlayer.dashReadyAt - now);
  const decoyCdMs = Math.max(0, localPlayer.decoyReadyAt - now);
  const smokeCdMs = Math.max(0, localPlayer.smokeReadyAt - now);

  const gadgets = [
    {
      keyLabel: 'SHIFT',
      name: 'Dash',
      icon: Zap,
      remainingMs: dashCdMs,
      totalMs: GAME_CONSTANTS.DASH_COOLDOWN_MS,
      accent: 'text-cyan-400',
      barColor: 'bg-cyan-400',
    },
    {
      keyLabel: 'Q',
      name: 'Decoy',
      icon: Copy,
      remainingMs: decoyCdMs,
      totalMs: GAME_CONSTANTS.DECOY_COOLDOWN_MS,
      accent: 'text-pink-400',
      barColor: 'bg-pink-400',
    },
    {
      keyLabel: 'E',
      name: 'Smoke',
      icon: Cloud,
      remainingMs: smokeCdMs,
      totalMs: GAME_CONSTANTS.SMOKE_COOLDOWN_MS,
      accent: 'text-slate-200',
      barColor: 'bg-slate-300',
    },
  ];

  const showReveal = decoyReveal && decoyReveal.expiresAt > now;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none overflow-hidden">
      {/* Dash Speed Lines Vignette */}
      {dashFxKey > 0 && (
        <div
          key={dashFxKey}
          className="fixed inset-0 pointer-events-none animate-speed-lines"
          style={{
            background:
              'radial-gradient(circle at center, transparent 48%, rgba(6, 182, 212, 0.28) 88%, rgba(6, 182, 212, 0.48) 100%)',
          }}
        >
          <svg
            className="w-full h-full opacity-55"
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
                  stroke="#22D3EE"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              );
            })}
          </svg>
        </div>
      )}

      {/* Rear-Danger Bottom-Edge Gradient Glow ("EXPOSED" micro-indicator, zero directional leak) */}
      {rearDanger > 0.04 && localPlayer.alive && (
        <div
          className="fixed inset-x-0 bottom-0 h-44 pointer-events-none transition-opacity duration-150"
          style={{
            opacity: Math.min(1, 0.3 + rearDanger * 0.7),
            background: `radial-gradient(ellipse 72% 85% at 50% 108%, rgba(239, 68, 68, ${
              0.24 + rearDanger * 0.42
            }) 0%, rgba(245, 158, 11, ${0.14 + rearDanger * 0.2}) 45%, transparent 78%)`,
          }}
        >
          <div className="absolute bottom-2 inset-x-0 flex justify-center">
            <span
              className="text-[11px] font-semibold tracking-[0.28em] text-amber-300/95 uppercase"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              EXPOSED
            </span>
          </div>
        </div>
      )}

      {/* Decoy Stun Glitch Overlay */}
      {isStunned && (
        <div className="fixed inset-0 z-20 pointer-events-none stun-scanlines bg-rose-950/40 animate-stun-glitch flex items-center justify-center">
          <div className="bg-[#16080E]/92 border border-rose-500/80 px-6 py-4 rounded-lg text-center shadow-2xl">
            <div
              className="text-lg font-bold tracking-wider text-rose-400"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              SYSTEM LOCKED · DECOY TRAP
            </div>
            <div className="mt-1 text-xs text-rose-200 font-mono tabular-nums">
              Movement frozen · {(stunRemainingMs / 1000).toFixed(1)}s
            </div>
          </div>
        </div>
      )}

      {/* Eliminated / Respawn Overlay */}
      {!localPlayer.alive && (
        <div className="fixed inset-0 z-20 pointer-events-none bg-slate-950/65 flex items-center justify-center">
          <div className="bg-[#0A101F]/94 border border-rose-500/50 px-7 py-5 rounded-xl text-center shadow-2xl">
            <div
              className="text-xl font-bold text-rose-400 tracking-wide"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {eliminatedBy === 'Red Zone' ? 'Missed the Red Zone' : 'Back Code Compromised'}
            </div>
            {eliminatedBy && (
              <div className="mt-1 text-sm text-slate-200">
                Eliminated by <span className="font-semibold text-white">{eliminatedBy}</span>
              </div>
            )}
            <div className="mt-2.5 text-xs text-slate-400 font-mono tabular-nums">
              Respawning with new code in {(respawnRemainingMs / 1000).toFixed(1)}s
            </div>
          </div>
        </div>
      )}

      {/* Minimal Center Crosshair (unobstructed center sightline) */}
      {pointerLocked && localPlayer.alive && (
        <div className="fixed inset-0 flex items-center justify-center pointer-events-none">
          <div className="w-1.5 h-1.5 rounded-full bg-white/80 shadow-[0_0_6px_rgba(6,182,212,0.9)]" />
        </div>
      )}

      {/* Top-Left: Match Clock, Score, Own Code */}
      <div className="fixed top-4 left-4 flex items-center gap-4 px-4 py-2.5 rounded-lg bg-[#090F1E]/84 border border-slate-700/60">
        <div>
          <div className="text-[11px] text-slate-400">Time</div>
          <div
            className={`text-lg font-bold font-mono tabular-nums leading-tight ${
              snapshot.timeRemainingMs < 30_000 ? 'text-amber-400' : 'text-white'
            }`}
          >
            {formatClock(snapshot.timeRemainingMs)}
          </div>
        </div>

        <div className="h-7 w-px bg-slate-700/80" />

        <div>
          <div className="text-[11px] text-slate-400">Eliminations</div>
          <div className="text-lg font-bold font-mono tabular-nums leading-tight text-cyan-400">
            {localPlayer.score}
            <span className="text-xs font-normal text-slate-400"> / {GAME_CONSTANTS.KILL_LIMIT}</span>
          </div>
        </div>

        <div className="h-7 w-px bg-slate-700/80" />

        <div>
          <div className="text-[11px] text-slate-400">Your Back Code</div>
          <div className="text-lg font-bold font-mono tabular-nums tracking-widest leading-tight text-slate-100">
            {localPlayer.backCode}
          </div>
        </div>

        {!isSolo && (
          <>
            <div className="h-7 w-px bg-slate-700/80" />
            <div>
              <div className="text-[11px] text-slate-400">Room</div>
              <div className="text-sm font-bold font-mono tracking-widest text-pink-400 leading-tight mt-0.5">
                {snapshot.code}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Top-Center: Timed Anti-Camping Red Zone Objective Banner */}
      {snapshot.redZone?.active && (() => {
        const isTagged = snapshot.redZone.taggedIds.includes(localPlayer.id);
        const timeLeft = Math.max(0, snapshot.redZone.timeLeft);
        const pct = Math.max(
          0,
          Math.min(100, (timeLeft / (GAME_CONSTANTS.RED_ZONE_DURATION_MS / 1000)) * 100),
        );
        return (
          <div className="fixed top-4 left-1/2 -translate-x-1/2 z-15 pointer-events-none">
            <div
              className={`min-w-[290px] px-4 py-2 rounded-lg border shadow-xl transition-colors ${
                isTagged
                  ? 'bg-[#071A14]/90 border-emerald-400/80'
                  : 'bg-[#1D0910]/92 border-rose-500/85'
              }`}
            >
              <div className="flex items-center justify-between gap-4">
                <span
                  className={`text-xs font-bold tracking-wider whitespace-nowrap ${
                    isTagged ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {isTagged ? 'ZONE TAGGED — SAFE ✓' : 'RED ZONE ACTIVE — TAP CENTER!'}
                </span>
                <span
                  className={`text-xs font-mono font-bold tabular-nums ${
                    isTagged ? 'text-emerald-300' : 'text-white'
                  }`}
                >
                  {timeLeft.toFixed(1)}s
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-900/90 overflow-hidden">
                <div
                  className={`h-full transition-all duration-75 ${
                    isTagged ? 'bg-emerald-400' : 'bg-rose-500'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          </div>
        );
      })()}

      {/* Top-Right: Mute Control + Quiet Kill Feed */}
      <div className="fixed top-4 right-4 flex flex-col items-end gap-2.5 max-w-xs">
        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            type="button"
            onClick={onToggleMute}
            title="Toggle Audio (M)"
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#090F1E]/86 border border-slate-700/70 rounded-lg hover:border-cyan-400/70 transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5 text-cyan-400" />}
            <span>{muted ? 'Muted (M)' : 'Sound (M)'}</span>
          </button>
        </div>

        {/* Kill Feed */}
        {snapshot.killFeed.length > 0 && (
          <div className="flex flex-col items-end gap-1.5">
            {snapshot.killFeed.slice(0, 4).map((item) => (
              <div
                key={item.id}
                className="px-3 py-1.5 rounded-md bg-[#090F1E]/80 border border-slate-800 text-xs text-slate-200 whitespace-nowrap"
              >
                {item.kind === 'elimination' ? (
                  <>
                    <span className="font-semibold text-cyan-300">{item.attackerName}</span>
                    <span className="text-slate-400 mx-1.5">eliminated</span>
                    <span className="font-semibold text-pink-300">{item.victimName}</span>
                  </>
                ) : item.kind === 'redzone' ? (
                  <>
                    <span className="font-semibold text-rose-400">{item.victimName}</span>
                    <span className="text-slate-300 ml-1.5">missed the Red Zone</span>
                  </>
                ) : (
                  <>
                    <span className="font-semibold text-amber-300">{item.victimName}</span>
                    <span className="text-slate-400 mx-1.5">fell for</span>
                    <span className="font-semibold text-cyan-300">{item.attackerName}&apos;s decoy</span>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bottom-Center Unified Tactical Bar: Decoy Reveal + 5-Digit Hack Buffer + Gadgets */}
      <div className="fixed bottom-7 inset-x-0 flex flex-col items-center gap-2.5 px-4">
        {/* Decoy Owner Reveal Alert */}
        {showReveal && (
          <div className="flex items-center gap-3 px-4 py-2 rounded-lg bg-[#0F1B2E]/94 border border-amber-400/75 shadow-lg">
            <Eye className="w-4 h-4 text-amber-400 shrink-0" />
            <div className="text-xs text-slate-200">
              Decoy trap sprung by <strong className="text-white">{decoyReveal.typerName}</strong>
              <span className="mx-2 text-slate-500">·</span>
              Code:
              <span className="ml-1.5 font-mono text-sm font-bold tracking-widest text-amber-300 tabular-nums">
                {decoyReveal.typerCode}
              </span>
            </div>
          </div>
        )}

        {/* Unified Hack Buffer + Gadget Cooldowns */}
        <div className="flex flex-col sm:flex-row items-center gap-3 px-4 py-3 rounded-xl bg-[#090F1E]/86 border border-slate-700/70 shadow-2xl">
          {/* 5-Digit Live Hack Buffer */}
          <div className="flex flex-col items-center">
            <div className="text-[10px] font-medium tracking-wider text-slate-400 mb-1.5">
              HACK BUFFER · TYPE 5 DIGITS
            </div>
            <div
              className={`flex items-center gap-1.5 ${
                hackFeedback === 'error' ? 'animate-hack-shake' : ''
              }`}
            >
              {[0, 1, 2, 3, 4].map((idx) => {
                const char = hackBuffer[idx] ?? '';
                const isNext = idx === hackBuffer.length && hackFeedback === 'idle';
                let slotBorder = 'border-slate-700 bg-[#060B16] text-slate-500';
                if (hackFeedback === 'error') {
                  slotBorder = 'border-rose-500 bg-rose-950/75 text-rose-300';
                } else if (hackFeedback === 'success') {
                  slotBorder = 'border-emerald-400 bg-emerald-950/70 text-emerald-300';
                } else if (char) {
                  slotBorder = 'border-cyan-400/90 bg-cyan-950/40 text-white';
                } else if (isNext) {
                  slotBorder = 'border-cyan-500/60 bg-[#0B1426] text-slate-500';
                }
                return (
                  <div
                    key={idx}
                    className={`w-10 h-11 rounded-md border flex items-center justify-center font-mono text-xl font-bold tabular-nums transition-colors ${slotBorder}`}
                  >
                    {char || '·'}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="hidden sm:block h-12 w-px bg-slate-700/75" />

          {/* Gadget Cooldown Icons */}
          <div className="flex items-center gap-2">
            {gadgets.map((g) => {
              const Icon = g.icon;
              const ready = g.remainingMs <= 0;
              const progress = ready ? 1 : 1 - g.remainingMs / g.totalMs;
              return (
                <div
                  key={g.name}
                  className={`relative w-20 px-2.5 py-2 rounded-lg border overflow-hidden ${
                    ready
                      ? 'bg-[#0C1529] border-slate-600/80 text-slate-100'
                      : 'bg-[#070C17] border-slate-800 text-slate-400'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-mono">
                    <span className="text-slate-400">{g.keyLabel}</span>
                    <Icon className={`w-3.5 h-3.5 ${ready ? g.accent : 'text-slate-500'}`} />
                  </div>
                  <div className="mt-1 flex items-baseline justify-between">
                    <span className="text-xs font-medium">{g.name}</span>
                    <span className="text-[11px] font-mono tabular-nums">
                      {ready ? 'OK' : `${(g.remainingMs / 1000).toFixed(1)}s`}
                    </span>
                  </div>
                  {/* Cooldown progress line */}
                  <div className="mt-1.5 h-1 w-full bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-100 ${ready ? g.barColor : 'bg-slate-500'}`}
                      style={{ width: `${Math.round(progress * 100)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Pointer Unlock / Pause Overlay */}
      {!pointerLocked && (
        <div className="fixed inset-0 z-30 bg-[#050812]/72 flex items-center justify-center p-6 pointer-events-auto">
          <div className="w-full max-w-md bg-[#090F1E]/96 border border-slate-700/80 rounded-xl p-6 text-center shadow-2xl">
            <h2
              className="text-2xl font-bold text-white tracking-wide"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Arena Ready
            </h2>
            <p className="mt-2 text-sm text-slate-300 leading-relaxed">
              Click below to lock your cursor and enable 3D spatial audio. Press <span className="font-mono text-white">Esc</span> anytime to pause.
            </p>

            <div className="mt-5 grid grid-cols-2 gap-2 text-left text-xs text-slate-300 bg-[#060B16] border border-slate-800 rounded-lg p-3.5">
              <div><span className="font-mono text-cyan-400">WASD</span> Move</div>
              <div><span className="font-mono text-cyan-400">0–9</span> Type Back Code</div>
              <div><span className="font-mono text-cyan-400">Shift</span> Dash (4s)</div>
              <div><span className="font-mono text-cyan-400">Q</span> Decoy Clone (12s)</div>
              <div><span className="font-mono text-cyan-400">E</span> Smoke Bomb (10s)</div>
              <div><span className="font-mono text-cyan-400">Backspace</span> Clear Digit</div>
            </div>

            <div className="mt-4 bg-[#060B16] border border-slate-800 rounded-lg px-3.5 py-2.5 text-left">
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="pause-mouse-sensitivity"
                  className="text-xs font-medium text-slate-300"
                >
                  Mouse Sensitivity
                </label>
                <span className="text-xs font-mono font-semibold text-cyan-400 tabular-nums">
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
                className="w-full accent-cyan-400 cursor-pointer"
              />
            </div>

            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onRequestLock}
                className="w-full flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-slate-950 bg-cyan-400 hover:bg-cyan-300 rounded-lg transition-colors cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Resume Match</span>
              </button>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onToggleMute}
                  className="flex-1 flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors cursor-pointer"
                >
                  {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-cyan-400" />}
                  <span>{muted ? 'Unmute Audio' : 'Mute Audio'}</span>
                </button>
                <button
                  type="button"
                  onClick={onLeaveMatch}
                  className="flex-1 flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-rose-200 bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/40 rounded-lg transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Leave Match</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
