import React, { useRef } from 'react';
import { Home, RotateCcw, Trophy } from 'lucide-react';
import { useModalAutoScale } from '../hooks/useViewportScale.ts';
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
  const cardRef = useRef<HTMLDivElement | null>(null);
  const modalScale = useModalAutoScale(cardRef, 0.68, 1.0);

  const ranked = [...snapshot.players].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.deaths - b.deaths;
  });

  const winner =
    ranked.find((p) => p.id === snapshot.winnerId) ?? ranked[0] ?? null;
  const didLocalWin = winner?.id === localPlayerId;

  return (
    <div className="arc-scrim z-30">
      <div
        ref={cardRef}
        style={{ transform: `scale(${modalScale})`, transformOrigin: 'center center' }}
        className="arc-card arc-end"
      >
        <div className="arc-result">
          <div>
            <p>Match Complete</p>
            <h2 className={didLocalWin ? 'arc-win' : ''}>
              {didLocalWin ? 'Victory' : winner ? `${winner.name} Wins` : 'Final Standings'}
            </h2>
          </div>

          {winner && (
            <div className="arc-well arc-winner">
              <Trophy />
              <div>
                <div>Top Agent</div>
                <div>
                  {winner.name} · <span className="arc-value">{winner.score}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Ranked Tabular Leaderboard */}
        <div className="arc-well arc-board">
          <table>
            <thead>
              <tr>
                <th>Rank</th>
                <th>Agent</th>
                <th>Eliminations</th>
                <th>Deaths</th>
                <th>K/D</th>
              </tr>
            </thead>
            <tbody>
              {ranked.map((p, idx) => {
                const isMe = p.id === localPlayerId;
                const kd = p.deaths === 0 ? p.score.toFixed(1) : (p.score / p.deaths).toFixed(2);
                return (
                  <tr
                    key={p.id}
                    className={isMe ? 'arc-me' : ''}
                  >
                    <td>
                      <b>#{idx + 1}</b>
                    </td>
                    <td>
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-4 rounded-full shrink-0 border border-white shadow-xs"
                          style={{ backgroundColor: p.color }}
                        />
                        <span>{p.name}</span>
                        {isMe && <span className="arc-highlight">You</span>}
                        {p.isBot && <span className="text-sky-200">Bot</span>}
                      </div>
                    </td>
                    <td>
                      {p.score}
                    </td>
                    <td>
                      {p.deaths}
                    </td>
                    <td>
                      {kd}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Actions */}
        <div className="arc-actions">
          <button
            type="button"
            data-sfx="back"
            onClick={onMainMenu}
          >
            <Home />
            <span>Main Menu</span>
          </button>

          <button
            type="button"
            data-sfx="confirm"
            onClick={onPlayAgain}
            className={isSolo ? 'arc-primary' : ''}
          >
            <RotateCcw />
            <span>{isSolo ? 'Play Again' : 'Back to Lobby'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
