import React, { useState } from 'react';
import { Bot, Check, Copy, LogIn, Play, Plus, Users, Volume2, VolumeX } from 'lucide-react';
import type { RoomSnapshot } from '../shared/types.ts';

interface LobbyOverlayProps {
  playerName: string;
  onPlayerNameChange: (name: string) => void;
  joinCode: string;
  onJoinCodeChange: (code: string) => void;
  mouseSensitivity: number;
  onMouseSensitivityChange: (value: number) => void;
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
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-10 pointer-events-none">
      {/* Top Bar: Brand + Audio Toggle */}
      <header className="flex items-center justify-between gap-6 pointer-events-auto">
        <div className="flex items-baseline gap-4">
          <h1
            className="text-2xl md:text-3xl font-bold tracking-wider text-white whitespace-nowrap"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            BACKSTABBER
          </h1>
          <span className="hidden sm:inline text-xs text-slate-400">
            First-Person Stealth Arena · 5-Digit Back Codes
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          className="flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-200 bg-[#0B1222]/90 border border-slate-700/70 rounded-lg hover:border-cyan-400/70 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-cyan-400" />}
          <span>{muted ? 'Audio Muted' : 'Audio On'}</span>
        </button>
      </header>

      {/* Center Card */}
      <main className="flex-1 flex items-center justify-center py-6">
        {stagingSnapshot ? (
          /* Multiplayer Staging Lobby */
          <div className="w-full max-w-xl bg-[#090F1E]/92 border border-slate-700/70 rounded-xl p-6 md:p-8 shadow-2xl pointer-events-auto">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b border-slate-800">
              <div>
                <p className="text-xs font-medium text-slate-400 mb-1">Multiplayer Staging Room</p>
                <div className="flex items-center gap-3">
                  <span
                    className="text-3xl md:text-4xl font-bold tracking-[0.22em] text-cyan-400 font-mono tabular-nums"
                  >
                    {stagingSnapshot.code}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800/90 border border-slate-700 rounded-md hover:border-cyan-400/60 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Copied' : 'Copy Code'}</span>
                  </button>
                </div>
              </div>

              <div className="text-right text-xs text-slate-400 tabular-nums">
                <div className="text-slate-200 font-medium">
                  {stagingSnapshot.players.length} / 6 Agents Ready
                </div>
                <div className="mt-0.5">3:00 Deathmatch · First to 10</div>
              </div>
            </div>

            {/* Connected Roster */}
            <div className="py-5">
              <div className="flex items-center justify-between mb-3">
                <h2
                  className="text-sm font-semibold text-slate-200"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Active Roster
                </h2>
                <span className="text-xs text-slate-400">
                  Share room code with friends to join
                </span>
              </div>

              <div className="divide-y divide-slate-800/80 border border-slate-800 rounded-lg overflow-hidden bg-[#060B16]/80">
                {stagingSnapshot.players.map((p) => {
                  const isMe = p.id === localPlayerId;
                  const isRoomHost = p.id === stagingSnapshot.hostId;
                  return (
                    <div
                      key={p.id}
                      className="flex items-center justify-between px-4 py-2.5 text-sm"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-2.5 h-5 rounded-xs shrink-0"
                          style={{ backgroundColor: p.color }}
                        />
                        <span className="font-medium text-slate-100 truncate">
                          {p.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-slate-400 shrink-0">
                        {isMe && <span className="text-cyan-400 font-medium">You</span>}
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
            <div className="flex items-center justify-between gap-4 py-4 border-t border-slate-800">
              <div>
                <div className="text-sm font-medium text-slate-100">
                  Fill empty slots with AI bots
                </div>
                <div className="text-xs text-slate-400">
                  Adds autonomous stealth bots up to 5 active agents
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={stagingSnapshot.fillWithBots}
                disabled={!isHost}
                onClick={() => onToggleFillBots(!stagingSnapshot.fillWithBots)}
                className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border transition-colors ${
                  stagingSnapshot.fillWithBots
                    ? 'bg-cyan-500 border-cyan-400'
                    : 'bg-slate-800 border-slate-600'
                } ${isHost ? 'cursor-pointer' : 'opacity-50 cursor-not-allowed'}`}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow transition-transform mt-0.5 ${
                    stagingSnapshot.fillWithBots ? 'translate-x-5.5' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>

            {/* Mouse Sensitivity Setting */}
            <div className="flex items-center justify-between gap-4 py-3.5 border-t border-slate-800">
              <label htmlFor="staging-mouse-sensitivity" className="text-sm font-medium text-slate-100 whitespace-nowrap">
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
                  className="w-full accent-cyan-400 cursor-pointer"
                />
                <span className="w-11 text-right text-xs font-mono font-semibold text-cyan-400 tabular-nums shrink-0">
                  {mouseSensitivity.toFixed(1)}x
                </span>
              </div>
            </div>

            {error && (
              <div className="mt-2 px-3.5 py-2.5 rounded-lg bg-rose-950/80 border border-rose-500/40 text-xs text-rose-200">
                {error}
              </div>
            )}

            {/* Actions */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={onLeaveRoom}
                className="px-4 py-2.5 text-sm font-medium text-slate-300 bg-slate-800/80 border border-slate-700 rounded-lg hover:text-white hover:border-slate-500 transition-colors cursor-pointer"
              >
                Leave Room
              </button>

              {isHost ? (
                <button
                  type="button"
                  onClick={onStartMatch}
                  className="flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-slate-950 bg-cyan-400 hover:bg-cyan-300 rounded-lg transition-colors cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Start Match</span>
                </button>
              ) : (
                <span className="text-sm text-slate-400">
                  Waiting for host to start the match...
                </span>
              )}
            </div>
          </div>
        ) : (
          /* Entry Title & Matchmaker Card */
          <div className="w-full max-w-2xl bg-[#090F1E]/90 border border-slate-700/70 rounded-xl p-6 md:p-8 shadow-2xl pointer-events-auto">
            <div className="mb-6">
              <h2
                className="text-2xl md:text-3xl font-bold text-white tracking-tight text-balance"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Read their back code. Type it first.
              </h2>
              <p className="mt-2 text-sm text-slate-300 leading-relaxed max-w-xl">
                Every agent carries a glowing 5-digit code strictly on their back. Hug walls to guard yours, flank rivals, and type their digits directly on your keyboard to eliminate them.
              </p>
            </div>

            {/* Callsign & Mouse Sensitivity Row */}
            <div className="mb-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="agent-name"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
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
                  className="w-full px-3.5 py-2.5 text-sm text-white bg-[#060B16] border border-slate-700 rounded-lg focus:outline-none focus:border-cyan-400 transition-colors"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="lobby-mouse-sensitivity"
                    className="text-xs font-medium text-slate-300"
                  >
                    Mouse Sensitivity
                  </label>
                  <span className="text-xs font-mono font-semibold text-cyan-400 tabular-nums">
                    {mouseSensitivity.toFixed(1)}x
                  </span>
                </div>
                <div className="h-[42px] flex items-center px-3.5 bg-[#060B16] border border-slate-700 rounded-lg">
                  <input
                    id="lobby-mouse-sensitivity"
                    type="range"
                    min={0.1}
                    max={3.0}
                    step={0.1}
                    value={mouseSensitivity}
                    onChange={(e) => onMouseSensitivityChange(Number.parseFloat(e.target.value))}
                    className="w-full accent-cyan-400 cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {/* Primary Solo CTA + Multiplayer Row */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Solo vs AI Bots */}
              <div className="flex flex-col justify-between p-4 rounded-lg bg-[#0C1428] border border-cyan-500/35">
                <div>
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Bot className="w-4 h-4 text-cyan-400" />
                    <span>Solo Arena</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                    Jump straight into a 3-minute match against 4 stealth AI bots that patrol, hug walls, and flank.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onStartSolo}
                  className="mt-4 w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-950 bg-cyan-400 hover:bg-cyan-300 rounded-lg transition-colors cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Play vs. AI Bots</span>
                </button>
              </div>

              {/* Real-Time Multiplayer Room */}
              <div className="flex flex-col justify-between p-4 rounded-lg bg-[#0C1428] border border-slate-700/80">
                <div>
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Users className="w-4 h-4 text-pink-400" />
                    <span>Multiplayer Room</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                    Create a 4-letter room or join a live lobby with friends and optional AI bots.
                  </p>
                </div>

                <div className="mt-4 space-y-2.5">
                  <button
                    type="button"
                    disabled={connecting}
                    onClick={onCreateRoom}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-pink-600 hover:bg-pink-500 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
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
                      className="w-28 px-3 py-2 text-sm font-mono uppercase tracking-[0.2em] text-center text-white bg-[#060B16] border border-slate-700 rounded-lg focus:outline-none focus:border-pink-400"
                    />
                    <button
                      type="button"
                      disabled={connecting || joinCode.length < 4}
                      onClick={onJoinRoom}
                      className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-100 bg-slate-800 hover:bg-slate-700 disabled:opacity-45 border border-slate-600 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <LogIn className="w-4 h-4" />
                      <span>Join Room</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {error && (
              <div className="mt-4 px-3.5 py-2.5 rounded-lg bg-rose-950/85 border border-rose-500/45 text-xs text-rose-200">
                {error}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Bottom Controls Reference Strip */}
      <footer className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-slate-300 pointer-events-none">
        <span><strong className="text-white font-mono">WASD</strong> Move</span>
        <span aria-hidden="true" className="text-slate-600">·</span>
        <span><strong className="text-white font-mono">Mouse</strong> Look</span>
        <span aria-hidden="true" className="text-slate-600">·</span>
        <span><strong className="text-cyan-400 font-mono">0–9</strong> Type Back Code</span>
        <span aria-hidden="true" className="text-slate-600">·</span>
        <span><strong className="text-white font-mono">Shift</strong> Dash</span>
        <span aria-hidden="true" className="text-slate-600">·</span>
        <span><strong className="text-white font-mono">Q</strong> Decoy Clone</span>
        <span aria-hidden="true" className="text-slate-600">·</span>
        <span><strong className="text-white font-mono">E</strong> Smoke Bomb</span>
      </footer>
    </div>
  );
};
