import React from 'react';
import { Home, RotateCcw, Trophy } from 'lucide-react';
import type { RoomSnapshot } from '../shared/types.ts';

interface LeaderboardOverlayProps {
  snapshot: RoomSnapshot;
  localPlayerId: string | null;
  isSolo: boolean;
  onPlayAgain: () => void;
  onMainMenu: () => void;
}

export const LeaderboardOverlay: React.FC<LeaderboardOverlayProps> = ({
  snapshot,
  localPlayerId,
  isSolo,
  onPlayAgain,
  onMainMenu,
}) => {
  const ranked = [...snapshot.players].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.deaths - b.deaths;
  });

  const winner =
    ranked.find((p) => p.id === snapshot.winnerId) ?? ranked[0] ?? null;
  const didLocalWin = winner?.id === localPlayerId;

  return (
    <div className="fixed inset-0 z-30 bg-[#050812]/78 flex items-center justify-center p-6">
      <div className="w-full max-w-2xl bg-[#090F1E]/95 border border-slate-700/80 rounded-xl p-6 md:p-8 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-800">
          <div>
            <p className="text-xs font-medium text-slate-400">Match Complete</p>
            <h2
              className="mt-1 text-2xl md:text-3xl font-bold text-white tracking-wide"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {didLocalWin ? 'Victory' : winner ? `${winner.name} Wins` : 'Final Standings'}
            </h2>
          </div>

          {winner && (
            <div className="flex items-center gap-2.5 px-4 py-2 rounded-lg bg-[#0D162B] border border-amber-400/40">
              <Trophy className="w-5 h-5 text-amber-400" />
              <div className="text-right">
                <div className="text-xs text-slate-400">Top Agent</div>
                <div className="text-sm font-semibold text-white">
                  {winner.name} · <span className="font-mono text-cyan-400 tabular-nums">{winner.score}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Ranked Tabular Leaderboard */}
        <div className="mt-5 overflow-hidden rounded-lg border border-slate-800 bg-[#060B16]/90">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] font-medium text-slate-400">
                <th className="py-2.5 px-4 w-14">Rank</th>
                <th className="py-2.5 px-4">Agent</th>
                <th className="py-2.5 px-4 text-right">Eliminations</th>
                <th className="py-2.5 px-4 text-right">Deaths</th>
                <th className="py-2.5 px-4 text-right">K/D</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-sm">
              {ranked.map((p, idx) => {
                const isMe = p.id === localPlayerId;
                const kd = p.deaths === 0 ? p.score.toFixed(1) : (p.score / p.deaths).toFixed(2);
                return (
                  <tr
                    key={p.id}
                    className={isMe ? 'bg-cyan-950/35' : 'bg-transparent'}
                  >
                    <td className="py-3 px-4 font-mono text-slate-400 tabular-nums">
                      #{idx + 1}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-2 h-4 rounded-xs shrink-0"
                          style={{ backgroundColor: p.color }}
                        />
                        <span className="font-medium text-slate-100">{p.name}</span>
                        {isMe && <span className="text-xs text-cyan-400">You</span>}
                        {p.isBot && <span className="text-xs text-slate-500">Bot</span>}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-cyan-300 tabular-nums">
                      {p.score}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-300 tabular-nums">
                      {p.deaths}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-400 tabular-nums">
                      {kd}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Actions */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onMainMenu}
            className="flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-300 bg-slate-800/85 hover:text-white hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>Main Menu</span>
          </button>

          <button
            type="button"
            onClick={onPlayAgain}
            className="flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-slate-950 bg-cyan-400 hover:bg-cyan-300 rounded-lg transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>{isSolo ? 'Play Again' : 'Back to Lobby'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
