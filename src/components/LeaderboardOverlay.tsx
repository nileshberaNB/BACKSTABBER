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
    <div className="fixed inset-0 z-30 bg-sky-900/20 backdrop-blur-sm flex items-center justify-center p-6">
      <div className="w-full max-w-2xl bg-gradient-to-b from-white/90 to-sky-100/85 backdrop-blur-md border-[3px] border-white rounded-[28px] p-7 md:p-8 shadow-[0_8px_24px_rgba(14,116,144,0.18)]">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b-2 border-white/80">
          <div>
            <p className="text-sm font-semibold text-slate-600">Match Complete</p>
            <h2 className="mt-1 text-3xl md:text-4xl font-bold text-slate-900 tracking-wide">
              {didLocalWin ? 'Victory' : winner ? `${winner.name} Wins` : 'Final Standings'}
            </h2>
          </div>

          {winner && (
            <div className="flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-white/90 border-2 border-amber-200 shadow-xs">
              <Trophy className="w-6 h-6 text-amber-500 stroke-[2.5]" />
              <div className="text-right">
                <div className="text-xs font-semibold text-slate-500">Top Agent</div>
                <div className="text-base font-bold text-slate-900">
                  {winner.name} · <span className="text-sky-600 tabular-nums">{winner.score}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Ranked Tabular Leaderboard */}
        <div className="mt-5 overflow-hidden rounded-2xl border-2 border-white bg-white/80 shadow-xs">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b-2 border-sky-100 bg-sky-50/85 text-xs font-bold text-slate-600">
                <th className="py-3 px-4 w-16">Rank</th>
                <th className="py-3 px-4">Agent</th>
                <th className="py-3 px-4 text-right">Eliminations</th>
                <th className="py-3 px-4 text-right">Deaths</th>
                <th className="py-3 px-4 text-right">K/D</th>
              </tr>
            </thead>
            <tbody className="divide-y-2 divide-sky-50 text-base">
              {ranked.map((p, idx) => {
                const isMe = p.id === localPlayerId;
                const kd = p.deaths === 0 ? p.score.toFixed(1) : (p.score / p.deaths).toFixed(2);
                return (
                  <tr
                    key={p.id}
                    className={isMe ? 'bg-sky-100/75' : 'bg-transparent'}
                  >
                    <td className="py-3 px-4 font-bold text-slate-500 tabular-nums">
                      #{idx + 1}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-3 h-5 rounded-full shrink-0 border border-white shadow-xs"
                          style={{ backgroundColor: p.color }}
                        />
                        <span className="font-bold text-slate-900">{p.name}</span>
                        {isMe && <span className="text-xs font-bold text-sky-600">You</span>}
                        {p.isBot && <span className="text-xs font-semibold text-slate-500">Bot</span>}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-sky-600 tabular-nums">
                      {p.score}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-slate-700 tabular-nums">
                      {p.deaths}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-slate-600 tabular-nums">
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
            className="flex items-center gap-2 px-5 py-3 text-base font-bold text-slate-800 bg-white/90 hover:bg-white border-2 border-sky-200 border-b-4 border-b-sky-300 active:translate-y-0.5 rounded-2xl transition-all cursor-pointer"
          >
            <Home className="w-5 h-5 text-sky-600 stroke-[2.5]" />
            <span>Main Menu</span>
          </button>

          <button
            type="button"
            onClick={onPlayAgain}
            className="flex items-center gap-2 px-7 py-3 text-base font-bold text-white bg-gradient-to-b from-sky-400 to-cyan-500 hover:from-sky-300 hover:to-cyan-400 border-b-4 border-sky-600/80 active:translate-y-0.5 shadow-md shadow-sky-500/25 rounded-2xl transition-all cursor-pointer"
          >
            <RotateCcw className="w-5 h-5 stroke-[2.5]" />
            <span>{isSolo ? 'Play Again' : 'Back to Lobby'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
