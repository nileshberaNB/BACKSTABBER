import React, { useState } from 'react';
import { Bot, Check, Copy, LogIn, Moon, Play, Plus, Sun, Users, Volume2, VolumeX } from 'lucide-react';
import type { RoomSnapshot } from '../shared/types.ts';

interface LobbyOverlayProps {
  playerName: string;
  onPlayerNameChange: (name: string) => void;
  joinCode: string;
  onJoinCodeChange: (code: string) => void;
  mouseSensitivity: number;
  onMouseSensitivityChange: (value: number) => void;
  nightMode: boolean;
  onNightModeChange: (enabled: boolean) => void;
  error: string | null;
  connecting: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onCreateRoom: () => void;
  onJoinRoom: () => void;
  onStartSolo: () => void;
  // Staging lobby props (when inside a multiplayer room before match starts)
  stagingSnapshot: RoomSnapshot | null;
  localPlayerId: string | null;
  onToggleFillBots: (enabled: boolean) => void;
  onStartMatch: () => void;
  onLeaveRoom: () => void;
}

export const LobbyOverlay: React.FC<LobbyOverlayProps> = ({
  playerName,
  onPlayerNameChange,
  joinCode,
  onJoinCodeChange,
  mouseSensitivity,
  onMouseSensitivityChange,
  nightMode,
  onNightModeChange,
  error,
  connecting,
  muted,
  onToggleMute,
  onCreateRoom,
  onJoinRoom,
  onStartSolo,
  stagingSnapshot,
  localPlayerId,
  onToggleFillBots,
  onStartMatch,
  onLeaveRoom,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopyCode = () => {
    if (!stagingSnapshot) return;
    void navigator.clipboard?.writeText(stagingSnapshot.code);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const isHost = stagingSnapshot !== null && stagingSnapshot.hostId === localPlayerId;

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-5 md:p-8 pointer-events-none">
      {/* Top Bar: Brand + Audio Toggle */}
      <header className="flex items-center justify-between gap-4 pointer-events-auto">
        <div className="flex items-baseline gap-3.5 px-6 py-2.5 bg-gradient-to-b from-white/90 to-sky-100/85 backdrop-blur-md border-[3px] border-white shadow-[0_8px_24px_rgba(14,116,144,0.18)] rounded-full">
          <h1 className="text-2xl md:text-3xl font-bold tracking-wide text-slate-900 whitespace-nowrap">
            BACKSTABBER
          </h1>
          <span className="hidden sm:inline text-sm font-semibold text-slate-600">
            First-Person Stealth Arena · 5-Digit Back Codes
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          className="flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-slate-800 bg-gradient-to-b from-white/90 to-sky-100/85 hover:from-white hover:to-sky-50 backdrop-blur-md border-[3px] border-white shadow-[0_8px_24px_rgba(14,116,144,0.18)] rounded-full active:translate-y-0.5 transition-all cursor-pointer whitespace-nowrap shrink-0"
        >
          {muted ? (
            <VolumeX className="w-4 h-4 text-rose-600 stroke-[2.75]" />
          ) : (
            <Volume2 className="w-4 h-4 text-sky-600 stroke-[2.75]" />
          )}
          <span>{muted ? 'Audio Muted' : 'Audio On'}</span>
        </button>
      </header>

      {/* Center Card */}
      <main className="flex-1 flex items-center justify-center py-4">
        {stagingSnapshot ? (
          /* Multiplayer Staging Lobby */
          <div className="w-full max-w-xl bg-gradient-to-b from-white/90 to-sky-100/85 backdrop-blur-md border-[3px] border-white rounded-[28px] p-7 md:p-8 shadow-[0_8px_24px_rgba(14,116,144,0.18)] pointer-events-auto">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b-2 border-white/80">
              <div>
                <p className="text-sm font-semibold text-slate-600 mb-1">Multiplayer Staging Room</p>
                <div className="flex items-center gap-3">
                  <span className="text-4xl font-bold tracking-[0.2em] text-sky-600 tabular-nums">
                    {stagingSnapshot.code}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="flex items-center gap-1.5 px-3.5 py-2 text-sm font-bold text-slate-800 bg-white/90 hover:bg-white border-2 border-sky-200 border-b-4 border-b-sky-300 active:translate-y-0.5 rounded-2xl transition-all cursor-pointer whitespace-nowrap"
                  >
                    {copied ? <Check className="w-4 h-4 text-emerald-600 stroke-[2.75]" /> : <Copy className="w-4 h-4 text-sky-600 stroke-[2.5]" />}
                    <span>{copied ? 'Copied' : 'Copy Code'}</span>
                  </button>
                </div>
              </div>

              <div className="text-right text-sm text-slate-600 tabular-nums">
                <div className="text-slate-900 font-bold text-base">
                  {stagingSnapshot.players.length} / 6 Agents Ready
                </div>
                <div className="mt-0.5 font-medium">3:00 Deathmatch · First to 10</div>
              </div>
            </div>

            {/* Connected Roster */}
            <div className="py-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-bold text-slate-900">
                  Active Roster
                </h2>
                <span className="text-xs font-semibold text-slate-600">
                  Share room code with friends to join
                </span>
              </div>

              <div className="divide-y-2 divide-sky-100 border-2 border-white rounded-2xl overflow-hidden bg-white/80 shadow-xs">
                {stagingSnapshot.players.map((p) => {
                  const isMe = p.id === localPlayerId;
                  const isRoomHost = p.id === stagingSnapshot.hostId;
                  return (
                    <div
                      key={p.id}
                      className="flex items-center justify-between px-4 py-3 text-base"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-3.5 h-6 rounded-full shrink-0 border border-white shadow-xs"
                          style={{ backgroundColor: p.color }}
                        />
                        <span className="font-bold text-slate-800 truncate">
                          {p.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-sm font-semibold text-slate-600 shrink-0">
                        {isMe && <span className="text-sky-600 font-bold">You</span>}
                        {isMe && (isRoomHost || p.isBot) && <span aria-hidden="true">·</span>}
                        {isRoomHost && <span>Host</span>}
                        {p.isBot && <span>AI Bot</span>}
                        {!isMe && !isRoomHost && !p.isBot && <span>Player</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Host Bot Fill Option */}
            <div className="flex items-center justify-between gap-4 py-4 border-t-2 border-white/80">
              <div>
                <div className="text-base font-bold text-slate-900">
                  Fill empty slots with AI bots
                </div>
                <div className="text-xs font-medium text-slate-600">
                  Adds autonomous stealth bots up to 5 active agents
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={stagingSnapshot.fillWithBots}
                disabled={!isHost}
                onClick={() => onToggleFillBots(!stagingSnapshot.fillWithBots)}
                className={`relative inline-flex h-7 w-13 shrink-0 rounded-full border-2 transition-colors ${
                  stagingSnapshot.fillWithBots
                    ? 'bg-sky-500 border-sky-400'
                    : 'bg-sky-100 border-sky-300'
                } ${isHost ? 'cursor-pointer' : 'opacity-50 cursor-not-allowed'}`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transition-transform mt-0.5 ${
                    stagingSnapshot.fillWithBots ? 'translate-x-6.5' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>

            {/* Mouse Sensitivity Setting */}
            <div className="flex items-center justify-between gap-4 py-3.5 border-t-2 border-white/80">
              <label htmlFor="staging-mouse-sensitivity" className="text-base font-bold text-slate-900 whitespace-nowrap">
                Mouse Sensitivity
              </label>
              <div className="flex items-center gap-3 flex-1 max-w-xs">
                <input
                  id="staging-mouse-sensitivity"
                  type="range"
                  min={0.1}
                  max={3.0}
                  step={0.1}
                  value={mouseSensitivity}
                  onChange={(e) => onMouseSensitivityChange(Number.parseFloat(e.target.value))}
                  className="w-full accent-sky-500 cursor-pointer"
                />
                <span className="w-12 text-right text-sm font-bold text-sky-600 tabular-nums shrink-0">
                  {mouseSensitivity.toFixed(1)}x
                </span>
              </div>
            </div>

            {/* Mode Segmented Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-3 py-3.5 border-t-2 border-white/80">
              <span className="text-base font-bold tracking-wide text-slate-900 uppercase whitespace-nowrap">
                MODE
              </span>
              <div
                role="group"
                aria-label="Mode"
                className="inline-flex items-center gap-1.5 p-1 rounded-full bg-white/90 border-2 border-sky-200 shadow-inner"
              >
                <button
                  type="button"
                  aria-pressed={!nightMode}
                  onClick={() => onNightModeChange(false)}
                  className={`flex items-center gap-1.5 px-4 py-1.5 rounded-full text-sm font-bold transition-all cursor-pointer ${
                    !nightMode
                      ? 'bg-gradient-to-b from-sky-400 to-cyan-500 text-white border-b-2 border-sky-600/80 shadow-[0_3px_12px_rgba(14,165,233,0.45)]'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-sky-50'
                  }`}
                >
                  <Sun className="w-4 h-4 stroke-[2.5]" />
                  <span>Day</span>
                </button>
                <button
                  type="button"
                  aria-pressed={nightMode}
                  onClick={() => onNightModeChange(true)}
                  className={`flex items-center gap-1.5 px-4 py-1.5 rounded-full text-sm font-bold transition-all cursor-pointer ${
                    nightMode
                      ? 'bg-gradient-to-b from-amber-300 via-yellow-400 to-amber-500 text-slate-900 border-b-2 border-amber-600/80 shadow-[0_3px_14px_rgba(250,204,21,0.55)]'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-amber-50/70'
                  }`}
                >
                  <Moon className="w-4 h-4 stroke-[2.5]" />
                  <span>Night</span>
                </button>
              </div>
            </div>

            {error && (
              <div className="mt-2 px-4 py-2.5 rounded-2xl bg-rose-50/95 border-2 border-rose-200 text-sm font-semibold text-rose-600">
                {error}
              </div>
            )}

            {/* Actions */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={onLeaveRoom}
                className="px-5 py-3 text-base font-bold text-rose-600 bg-rose-50/95 hover:bg-rose-100 border-2 border-rose-200 border-b-4 border-b-rose-300 active:translate-y-0.5 rounded-2xl transition-all cursor-pointer"
              >
                Leave Room
              </button>

              {isHost ? (
                <button
                  type="button"
                  onClick={onStartMatch}
                  className="flex items-center gap-2 px-7 py-3 text-base font-bold text-white bg-gradient-to-b from-sky-400 to-cyan-500 hover:from-sky-300 hover:to-cyan-400 border-b-4 border-sky-600/80 active:translate-y-0.5 shadow-md shadow-sky-500/25 rounded-2xl transition-all cursor-pointer"
                >
                  <Play className="w-5 h-5 fill-current" />
                  <span>Start Match</span>
                </button>
              ) : (
                <span className="text-sm font-semibold text-slate-600">
                  Waiting for host to start the match...
                </span>
              )}
            </div>
          </div>
        ) : (
          /* Entry Title & Matchmaker Card */
          <div className="w-full max-w-2xl bg-gradient-to-b from-white/90 to-sky-100/85 backdrop-blur-md border-[3px] border-white rounded-[28px] p-7 md:p-8 shadow-[0_8px_24px_rgba(14,116,144,0.18)] pointer-events-auto">
            <div className="mb-6">
              <h2 className="text-3xl md:text-4xl font-bold text-slate-900 tracking-tight text-balance">
                Read their back code. Type it first.
              </h2>
              <p className="mt-2 text-base font-medium text-slate-600 leading-relaxed max-w-xl">
                Every agent carries a glowing 5-digit code strictly on their back. Hug walls to guard yours, flank rivals, and type their digits directly on your keyboard to eliminate them.
              </p>
            </div>

            {/* Callsign & Mouse Sensitivity Row */}
            <div className="mb-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="agent-name"
                  className="block text-sm font-bold text-slate-700 mb-1.5"
                >
                  Player Name
                </label>
                <input
                  id="agent-name"
                  type="text"
                  maxLength={16}
                  value={playerName}
                  onChange={(e) => onPlayerNameChange(e.target.value)}
                  placeholder="Enter your callsign"
                  className="w-full px-4 py-3 text-base font-bold text-slate-800 placeholder:text-slate-400 bg-white/85 border-2 border-sky-200 rounded-2xl focus:outline-none focus:border-sky-400 focus:bg-white transition-colors"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="lobby-mouse-sensitivity"
                    className="text-sm font-bold text-slate-700"
                  >
                    Mouse Sensitivity
                  </label>
                  <span className="text-sm font-bold text-sky-600 tabular-nums">
                    {mouseSensitivity.toFixed(1)}x
                  </span>
                </div>
                <div className="h-[52px] flex items-center px-4 bg-white/85 border-2 border-sky-200 rounded-2xl">
                  <input
                    id="lobby-mouse-sensitivity"
                    type="range"
                    min={0.1}
                    max={3.0}
                    step={0.1}
                    value={mouseSensitivity}
                    onChange={(e) => onMouseSensitivityChange(Number.parseFloat(e.target.value))}
                    className="w-full accent-sky-500 cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {/* Mode Toggle Pill Bar (Main Menu Only — Locked Mid-Game) */}
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-white/85 border-2 border-sky-200 rounded-2xl shadow-xs">
              <span className="text-sm font-bold tracking-wide text-slate-700 uppercase">
                MODE
              </span>
              <div
                role="group"
                aria-label="Mode"
                className="inline-flex items-center gap-1.5 p-1 rounded-full bg-sky-100/90 border-2 border-white shadow-inner"
              >
                <button
                  type="button"
                  aria-pressed={!nightMode}
                  onClick={() => onNightModeChange(false)}
                  className={`flex items-center gap-1.5 px-4 py-1.5 rounded-full text-sm font-bold transition-all cursor-pointer active:translate-y-0.5 ${
                    !nightMode
                      ? 'bg-gradient-to-b from-sky-400 to-cyan-500 text-white border-b-2 border-sky-600/80 shadow-[0_3px_12px_rgba(14,165,233,0.45)]'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/75'
                  }`}
                >
                  <Sun className="w-4 h-4 stroke-[2.5]" />
                  <span>Day</span>
                </button>
                <button
                  type="button"
                  aria-pressed={nightMode}
                  onClick={() => onNightModeChange(true)}
                  className={`flex items-center gap-1.5 px-4 py-1.5 rounded-full text-sm font-bold transition-all cursor-pointer active:translate-y-0.5 ${
                    nightMode
                      ? 'bg-gradient-to-b from-amber-300 via-yellow-400 to-amber-500 text-slate-900 border-b-2 border-amber-600/80 shadow-[0_3px_14px_rgba(250,204,21,0.55)]'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/75'
                  }`}
                >
                  <Moon className="w-4 h-4 stroke-[2.5]" />
                  <span>Night</span>
                </button>
              </div>
            </div>

            {/* Primary Solo CTA + Multiplayer Row */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Solo vs AI Bots */}
              <div className="flex flex-col justify-between p-5 rounded-3xl bg-white/80 border-2 border-white shadow-sm shadow-sky-900/5">
                <div>
                  <div className="flex items-center gap-2 text-lg font-bold text-slate-900">
                    <Bot className="w-5 h-5 text-sky-500 stroke-[2.5]" />
                    <span>Solo Arena</span>
                  </div>
                  <p className="mt-1.5 text-sm font-medium text-slate-600 leading-relaxed">
                    Jump straight into a 3-minute match against 4 stealth AI bots that patrol, hug walls, and flank.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onStartSolo}
                  className="mt-4 w-full flex items-center justify-center gap-2 px-5 py-3 text-base font-bold text-white bg-gradient-to-b from-sky-400 to-cyan-500 hover:from-sky-300 hover:to-cyan-400 border-b-4 border-sky-600/80 active:translate-y-0.5 shadow-md shadow-sky-500/25 rounded-2xl transition-all cursor-pointer"
                >
                  <Play className="w-5 h-5 fill-current" />
                  <span>Play vs. AI Bots</span>
                </button>
              </div>

              {/* Real-Time Multiplayer Room */}
              <div className="flex flex-col justify-between p-5 rounded-3xl bg-white/80 border-2 border-white shadow-sm shadow-sky-900/5">
                <div>
                  <div className="flex items-center gap-2 text-lg font-bold text-slate-900">
                    <Users className="w-5 h-5 text-orange-500 stroke-[2.5]" />
                    <span>Multiplayer Room</span>
                  </div>
                  <p className="mt-1.5 text-sm font-medium text-slate-600 leading-relaxed">
                    Create a 4-letter room or join a live lobby with friends and optional AI bots.
                  </p>
                </div>

                <div className="mt-4 space-y-2.5">
                  <button
                    type="button"
                    disabled={connecting}
                    onClick={onCreateRoom}
                    className="w-full flex items-center justify-center gap-2 px-5 py-3 text-base font-bold text-white bg-gradient-to-b from-orange-400 to-rose-500 hover:from-orange-300 hover:to-rose-400 disabled:opacity-50 border-b-4 border-rose-600/80 active:translate-y-0.5 shadow-md shadow-orange-500/25 rounded-2xl transition-all cursor-pointer"
                  >
                    <Plus className="w-5 h-5 stroke-[2.75]" />
                    <span>{connecting ? 'Connecting...' : 'Create Room'}</span>
                  </button>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={4}
                      value={joinCode}
                      onChange={(e) =>
                        onJoinCodeChange(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && joinCode.length === 4) onJoinRoom();
                      }}
                      placeholder="CODE"
                      aria-label="4-letter room code"
                      className="w-28 px-3 py-2.5 text-base font-bold uppercase tracking-[0.18em] text-center text-slate-800 placeholder:text-slate-400 bg-white border-2 border-sky-200 rounded-2xl focus:outline-none focus:border-orange-400 transition-colors"
                    />
                    <button
                      type="button"
                      disabled={connecting || joinCode.length < 4}
                      onClick={onJoinRoom}
                      className="flex-1 flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-sm font-bold text-slate-800 bg-white/90 hover:bg-white disabled:opacity-45 border-2 border-sky-200 border-b-4 border-b-sky-300 active:translate-y-0.5 rounded-2xl transition-all cursor-pointer whitespace-nowrap"
                    >
                      <LogIn className="w-4 h-4 text-sky-600 stroke-[2.5]" />
                      <span>Join Room</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {error && (
              <div className="mt-4 px-4 py-2.5 rounded-2xl bg-rose-50/95 border-2 border-rose-200 text-sm font-semibold text-rose-600">
                {error}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Bottom Controls Reference Strip */}
      <footer className="flex justify-center pointer-events-none">
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 px-6 py-2.5 text-sm font-semibold text-slate-700 bg-gradient-to-b from-white/90 to-sky-100/85 backdrop-blur-md border-[3px] border-white shadow-[0_8px_24px_rgba(14,116,144,0.18)] rounded-full">
          <span>
            <strong className="px-2 py-0.5 mr-1.5 rounded-full bg-white border-2 border-sky-200 text-sky-900 font-bold">WASD</strong>
            Move
          </span>
          <span aria-hidden="true" className="text-sky-300">·</span>
          <span>
            <strong className="px-2 py-0.5 mr-1.5 rounded-full bg-white border-2 border-sky-200 text-sky-900 font-bold">Mouse</strong>
            Look
          </span>
          <span aria-hidden="true" className="text-sky-300">·</span>
          <span>
            <strong className="px-2 py-0.5 mr-1.5 rounded-full bg-sky-200 border-2 border-sky-300 text-sky-950 font-bold">0–9</strong>
            Type Back Code
          </span>
          <span aria-hidden="true" className="text-sky-300">·</span>
          <span>
            <strong className="px-2 py-0.5 mr-1.5 rounded-full bg-white border-2 border-sky-200 text-sky-900 font-bold">Shift</strong>
            Dash
          </span>
          <span aria-hidden="true" className="text-sky-300">·</span>
          <span>
            <strong className="px-2 py-0.5 mr-1.5 rounded-full bg-white border-2 border-sky-200 text-sky-900 font-bold">Q</strong>
            Decoy Clone
          </span>
          <span aria-hidden="true" className="text-sky-300">·</span>
          <span>
            <strong className="px-2 py-0.5 mr-1.5 rounded-full bg-white border-2 border-sky-200 text-sky-900 font-bold">E</strong>
            Smoke Bomb
          </span>
        </div>
      </footer>
    </div>
  );
};
