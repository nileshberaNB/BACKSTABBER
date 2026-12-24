import React, { useEffect, useRef } from 'react';
import { useModalAutoScale } from '../hooks/useViewportScale.ts';
import {
  AlertCircle,
  Bot,
  Check,
  CheckCircle2,
  Cloud,
  Compass,
  Copy,
  Eye,
  Hand,
  Home,
  KeyRound,
  LogOut,
  Sparkles,
  Swords,
  Target,
  Zap,
  Trophy,
  Play,
  Square,
} from 'lucide-react';
import { TUTORIAL_STAGES, type TutorialHudState, type TutorialStageId } from '../shared/tutorial.ts';

interface TutorialHudProps {
  hud: TutorialHudState;
  onExitTutorial: () => void;
}

const STAGE_ICONS: Record<TutorialStageId, React.ComponentType<{ className?: string }>> = {
  move_look: Compass,
  flank_read: Eye,
  type_code: KeyRound,
  punch_displace: Hand,
  dash: Zap,
  decoy: Copy,
  smoke: Cloud,
  red_zone: Target,
  final_duel: Swords,
};

function renderActionWithKeycaps(text: string): React.ReactNode {
  const parts = text.split(/(\[[^\]]+\])/g);
  return parts.map((part, idx) => {
    if (part.startsWith('[') && part.endsWith(']')) {
      const label = part.slice(1, -1);
      return <kbd key={`${label}-${idx}`}>{label}</kbd>;
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function TutorialObjective({ hud }: { hud: TutorialHudState }) {
  const { stage, stageCleared, stageIndex, totalStages } = hud;
  const StageIcon = stageCleared ? CheckCircle2 : STAGE_ICONS[stage.id];
  return (
    <div className={`hud-objective ${stageCleared ? 'hud-safe' : ''}`}>
      <StageIcon className="transition-colors" />
      <div>
        <div className="hud-stage">
          {stageCleared ? 'STAGE CLEARED!' : `STAGE ${stageIndex + 1} OF ${totalStages}`}
        </div>
        <h2>{stage.title}</h2>
      </div>
    </div>
  );
}

export const TutorialHud: React.FC<TutorialHudProps> = ({ hud, onExitTutorial }) => {
  const {
    stageIndex,
    totalStages,
    stage,
    stageCleared,
    statusText,
    progressPct,
    tip,
    moveDone,
    lookDone,
    decoyStepB,
  } = hud;

  const isHotStatus =
    !stageCleared &&
    (statusText.includes('Punch Ready') ||
      statusText.includes('Bot stunned') ||
      statusText.includes('Red Zone active') ||
      statusText.includes('Clean view'));

  const actionLine =
    stage.id === 'decoy' && decoyStepB && stage.stepBActionText ? stage.stepBActionText : stage.actionText;

  return (
    <>
      <div className={`hud-frame hud-missions transition-all duration-200 ${stageCleared ? 'hud-safe' : ''}`}>
        <header>
          <Trophy /> Tutorial Missions
          <button type="button" data-sfx="back" onClick={onExitTutorial} title="Exit Tutorial">
            <LogOut /> Exit
          </button>
        </header>
        <ol className="hud-well">
          {TUTORIAL_STAGES.map((mission, idx) => {
            const done = idx < stageIndex || (idx === stageIndex && stageCleared);
            const current = idx === stageIndex && !stageCleared;
            return (
              <li key={mission.id} aria-current={current ? 'step' : undefined}>
                {done ? <Check className="hud-safe" /> : current ? <Play fill="currentColor" /> : <Square />}
                {mission.title}
              </li>
            );
          })}
        </ol>
        <div className="hud-progress" aria-label={`Stage ${stageIndex + 1} of ${totalStages}`}>
          {Array.from({ length: totalStages }, (_, idx) => {
            const isDone = idx < stageIndex || (idx === stageIndex && stageCleared);
            const isCurrent = idx === stageIndex && !stageCleared;
            const fillWidth = isDone ? 100 : isCurrent ? Math.max(12, Math.min(100, progressPct)) : 0;
            return (
              <div key={idx} className="hud-track">
                <div
                  className={`transition-all duration-150 ${isDone ? 'hud-done' : ''}`}
                  style={{ width: `${fillWidth}%` }}
                />
              </div>
            );
          })}
        </div>
      </div>
      <div className={`hud-frame hud-guidance transition-all duration-200 ${stageCleared ? 'hud-safe' : ''}`}>
        <p>{renderActionWithKeycaps(actionLine)}</p>
        <div className="hud-status">
          {stage.id === 'move_look' && !stageCleared ? (
            <>
              <span className={moveDone ? 'hud-safe' : ''}>Move {moveDone && <Check />}</span>
              <span className={lookDone ? 'hud-safe' : ''}>Look {lookDone && <Check />}</span>
            </>
          ) : (
            <span className={stageCleared ? 'hud-safe' : isHotStatus ? 'hud-hot' : ''}>
              {stageCleared ? <CheckCircle2 /> : <i className={isHotStatus ? 'animate-pulse' : ''} />}
              {stageCleared ? 'STAGE CLEARED!' : statusText}
            </span>
          )}
        </div>
        <div className="hud-well hud-why">{stage.whyTip}</div>
        {tip && !stageCleared && (
          <div className="hud-tip">
            <AlertCircle /> {tip}
          </div>
        )}
      </div>
    </>
  );
};

interface TutorialCompletionModalProps {
  onPlaySolo: () => void;
  onBackToLobby: () => void;
}

export const TutorialCompletionModal: React.FC<TutorialCompletionModalProps> = ({
  onPlaySolo,
  onBackToLobby,
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const modalScale = useModalAutoScale(cardRef, 0.68, 1.0);

  useEffect(() => {
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
  }, []);

  const summaryItems = [
    {
      step: 'Sneak Behind Rivals',
      detail: 'Use walls as cover so enemies cannot read the 5-digit code on your back.',
    },
    {
      step: 'Type 5-Digit Codes',
      detail: 'Press 0–9 to type an opponent’s back code and eliminate them right away.',
    },
    {
      step: 'Punch Wall-Campers',
      detail:
        'Swinging in the open does no damage. Flank a wall-camper’s left or right side for "PUNCH TO DISPLACE", then Left Click to expose their back code.',
    },
    {
      step: 'Use Your Abilities',
      detail: 'Press Shift to Dash, Q to drop a Decoy trap, and E to hide in Smoke.',
    },
    {
      step: 'Claim the Center Red Zone',
      detail: 'Step into the center Red Zone within 7s at 0:45, 1:30, and 2:15 to stay safe.',
    },
  ];

  return (
    <div className="arc-scrim z-40 pointer-events-auto">
      <div
        ref={cardRef}
        style={{ transform: `scale(${modalScale})`, transformOrigin: 'center center' }}
        className="arc-card arc-complete"
      >
        <div className="arc-medal">
          <Sparkles />
        </div>

        <h2>
          Tutorial Complete!
        </h2>
        <p>
          You are all set!!
        </p>

        {/* 5-Item Summary List */}
        <div className="arc-well arc-summary">
          {summaryItems.map((item, idx) => (
            <div key={item.step} className="flex items-start gap-3">
              <span className="arc-number">
                {idx + 1}
              </span>
              <div>
                <strong>{item.step}</strong>
                <span> — {item.detail}</span>
              </div>
            </div>
          ))}
        </div>

        <div className="arc-actions">
          <button
            type="button"
            data-sfx="confirm"
            onClick={onPlaySolo}
            className="arc-primary"
          >
            <Bot />
            <span>Play Solo Arena</span>
          </button>

          <button
            type="button"
            data-sfx="back"
            onClick={onBackToLobby}
          >
            <Home />
            <span>Back to Lobby</span>
          </button>
        </div>
      </div>
    </div>
  );
};
