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
} from 'lucide-react';
import type { TutorialHudState, TutorialStageId } from '../shared/tutorial.ts';

interface TutorialHudProps {
  hud: TutorialHudState;
  onExitTutorial: () => void;
}

interface StageTheme {
  icon: React.ComponentType<{ className?: string }>;
  tile: string;
  well: string;
  badge: string;
}

const STAGE_THEMES: Record<TutorialStageId, StageTheme> = {
  move_look: {
    icon: Compass,
    tile: 'bg-sky-100 text-sky-600 border-sky-200',
    well: 'bg-sky-50/70 border-sky-200/75 text-sky-900',
    badge: 'bg-sky-100/90 text-sky-700 border-sky-200/80',
  },
  flank_read: {
    icon: Eye,
    tile: 'bg-sky-100 text-sky-600 border-sky-200',
    well: 'bg-sky-50/70 border-sky-200/75 text-sky-900',
    badge: 'bg-sky-100/90 text-sky-700 border-sky-200/80',
  },
  type_code: {
    icon: KeyRound,
    tile: 'bg-rose-100 text-rose-600 border-rose-200',
    well: 'bg-rose-50/70 border-rose-200/75 text-rose-900',
    badge: 'bg-rose-100/90 text-rose-700 border-rose-200/80',
  },
  punch_displace: {
    icon: Hand,
    tile: 'bg-rose-100 text-rose-600 border-rose-200',
    well: 'bg-rose-50/70 border-rose-200/75 text-rose-900',
    badge: 'bg-rose-100/90 text-rose-700 border-rose-200/80',
  },
  dash: {
    icon: Zap,
    tile: 'bg-sky-100 text-sky-600 border-sky-200',
    well: 'bg-sky-50/70 border-sky-200/75 text-sky-900',
    badge: 'bg-sky-100/90 text-sky-700 border-sky-200/80',
  },
  decoy: {
    icon: Copy,
    tile: 'bg-amber-100 text-amber-600 border-amber-200',
    well: 'bg-amber-50/75 border-amber-200/75 text-amber-900',
    badge: 'bg-amber-100/90 text-amber-800 border-amber-200/80',
  },
  smoke: {
    icon: Cloud,
    tile: 'bg-emerald-100 text-emerald-600 border-emerald-200',
    well: 'bg-emerald-50/70 border-emerald-200/75 text-emerald-900',
    badge: 'bg-emerald-100/90 text-emerald-700 border-emerald-200/80',
  },
  red_zone: {
    icon: Target,
    tile: 'bg-rose-100 text-rose-600 border-rose-200',
    well: 'bg-rose-50/70 border-rose-200/75 text-rose-900',
    badge: 'bg-rose-100/90 text-rose-700 border-rose-200/80',
  },
  final_duel: {
    icon: Swords,
    tile: 'bg-indigo-100 text-indigo-600 border-indigo-200',
    well: 'bg-indigo-50/70 border-indigo-200/75 text-indigo-900',
    badge: 'bg-indigo-100/90 text-indigo-700 border-indigo-200/80',
  },
};

function renderActionWithKeycaps(text: string): React.ReactNode {
  const parts = text.split(/(\[[^\]]+\])/g);
  return parts.map((part, idx) => {
    if (part.startsWith('[') && part.endsWith(']')) {
      const label = part.slice(1, -1);
      return (
        <kbd
          key={`${label}-${idx}`}
          className="inline-block mx-[2px] px-1.5 py-0.5 rounded-md bg-white/95 border border-slate-200/90 border-b-2 shadow-xs text-slate-900 font-mono text-[11px] font-extrabold leading-none align-baseline"
        >
          {label}
        </kbd>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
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
    stage.id === 'decoy' && decoyStepB && stage.stepBActionText
      ? stage.stepBActionText
      : stage.actionText;

  const baseTheme = STAGE_THEMES[stage.id];
  const StageIcon = stageCleared ? CheckCircle2 : baseTheme.icon;
  const tileClasses = stageCleared
    ? 'bg-emerald-100 text-emerald-600 border-emerald-200'
    : baseTheme.tile;
  const wellClasses = stageCleared
    ? 'bg-emerald-50/75 border-emerald-200/80 text-emerald-900'
    : baseTheme.well;

  return (
    <div
      className={`w-[min(90vw,480px)] rounded-2xl bg-gradient-to-b backdrop-blur-md border-2 px-4 py-3 text-slate-800 pointer-events-auto transition-all duration-200 ${
        stageCleared
          ? 'from-emerald-50/88 to-emerald-100/78 border-emerald-300 shadow-[0_10px_24px_rgba(16,185,129,0.20)]'
          : 'from-white/84 to-sky-100/78 border-white/85 shadow-[0_8px_24px_rgba(15,23,42,0.12)]'
      }`}
    >
      {/* Balanced 3-Column Dock Layout: Pastel Icon Tile | Stage Info & Action | Status & Exit */}
      <div className="flex items-center gap-3">
        {/* Left: Compact Pastel Stage Icon Tile */}
        <div
          className={`w-10 h-10 rounded-xl border-2 shadow-inner flex items-center justify-center shrink-0 transition-colors ${tileClasses}`}
        >
          <StageIcon className="w-5 h-5 stroke-[2.5]" />
        </div>

        {/* Center: Micro-Label + Headline + Action with Keycaps */}
        <div className="flex-1 min-w-0">
          <div className="text-[11px] font-bold tracking-wider uppercase text-slate-500 leading-none">
            {stageCleared ? 'STAGE CLEARED!' : `STAGE ${stageIndex + 1} OF ${totalStages}`}
          </div>
          <h2 className="mt-1 text-base font-black leading-snug text-slate-900">
            {stage.title}
          </h2>
          <p className="mt-0.5 text-xs sm:text-[13px] font-semibold leading-snug text-slate-800">
            {renderActionWithKeycaps(actionLine)}
          </p>
        </div>

        {/* Subtle Vertical Divider matching bottom HUD dock */}
        <div className="hidden sm:block self-stretch w-0.5 rounded-full bg-white/90 shrink-0" />

        {/* Right: Stacked Status Pill(s) + Exit Pill */}
        <div className="flex flex-col items-end justify-center gap-1.5 shrink-0">
          {stage.id === 'move_look' && !stageCleared ? (
            <div className="flex items-center gap-1">
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border-2 border-white shadow-xs ${
                  moveDone
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-white/85 text-slate-600'
                }`}
              >
                <span>Move</span>
                {moveDone && <Check className="w-3 h-3 stroke-[3]" />}
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border-2 border-white shadow-xs ${
                  lookDone
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-white/85 text-slate-600'
                }`}
              >
                <span>Look</span>
                {lookDone && <Check className="w-3 h-3 stroke-[3]" />}
              </span>
            </div>
          ) : (
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold whitespace-nowrap border-2 border-white shadow-xs ${
                stageCleared
                  ? 'bg-emerald-100 text-emerald-700'
                  : isHotStatus
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-white/85 text-slate-700'
              }`}
            >
              {stageCleared ? (
                <CheckCircle2 className="w-3.5 h-3.5 stroke-[2.5]" />
              ) : (
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isHotStatus ? 'bg-amber-500 animate-pulse' : 'bg-sky-500'
                  }`}
                />
              )}
              <span className="max-w-[160px] truncate">
                {stageCleared ? 'STAGE CLEARED!' : statusText}
              </span>
            </span>
          )}

          <button
            type="button"
            data-sfx="back"
            onClick={onExitTutorial}
            title="Exit Tutorial"
            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/85 hover:bg-rose-50 hover:text-rose-700 text-slate-600 border-2 border-white shadow-xs text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>Exit</span>
          </button>
        </div>
      </div>

      {/* Line 2 ("Why?" Tinted Frosted Pill Well) */}
      <div
        className={`mt-2 border rounded-xl px-3 py-1.5 text-xs sm:text-[13px] font-semibold leading-snug shadow-inner ${wellClasses}`}
      >
        {stage.whyTip}
      </div>

      {/* Soft-Lock / Death Recovery Tip */}
      {tip && !stageCleared && (
        <div className="mt-2 flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50/90 border border-amber-200 text-amber-800 text-xs sm:text-[13px] font-semibold shadow-inner">
          <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0 stroke-[2.5]" />
          <span>{tip}</span>
        </div>
      )}

      {/* Recessed Pill-Well Progress Slots */}
      <div
        className="mt-2.5 flex items-center gap-1.5"
        aria-label={`Stage ${stageIndex + 1} of ${totalStages}`}
      >
        {Array.from({ length: totalStages }, (_, idx) => {
          const isDone = idx < stageIndex || (idx === stageIndex && stageCleared);
          const isCurrent = idx === stageIndex && !stageCleared;
          const fillWidth = isDone ? 100 : isCurrent ? Math.max(12, Math.min(100, progressPct)) : 0;
          return (
            <div
              key={idx}
              className="flex-1 h-[6px] rounded-full bg-white/75 border border-white/95 shadow-inner overflow-hidden"
            >
              <div
                className={`h-full rounded-full transition-all duration-150 ${
                  isDone
                    ? 'bg-gradient-to-r from-emerald-400 to-teal-500'
                    : isCurrent
                      ? 'bg-gradient-to-r from-sky-400 to-cyan-500'
                      : 'bg-transparent'
                }`}
                style={{ width: `${fillWidth}%` }}
              />
            </div>
          );
        })}
      </div>
    </div>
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
    <div className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 pointer-events-auto">
      <div
        ref={cardRef}
        style={{ transform: `scale(${modalScale})`, transformOrigin: 'center center' }}
        className="w-[min(90vw,480px)] bg-white/95 backdrop-blur-md border-2 border-slate-200/90 rounded-3xl p-5 sm:p-6 text-center shadow-2xl"
      >
        <div className="mx-auto w-11 h-11 rounded-xl bg-gradient-to-b from-emerald-400 to-teal-500 border-2 border-white shadow-md flex items-center justify-center">
          <Sparkles className="w-5 h-5 text-white stroke-[2.5]" />
        </div>

        <h2 className="mt-3 text-xl font-extrabold tracking-tight text-slate-900 leading-tight">
          Tutorial Complete!
        </h2>
        <p className="mt-1 text-xs sm:text-sm font-medium text-slate-600">
          You are all set!!
        </p>

        {/* 5-Item Summary List */}
        <div className="mt-4 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/90 text-left space-y-2">
          {summaryItems.map((item, idx) => (
            <div key={item.step} className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700 leading-snug">
              <span className="w-5 h-5 rounded-full bg-sky-100 border border-sky-200 text-sky-700 font-extrabold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                {idx + 1}
              </span>
              <div>
                <strong className="font-bold text-slate-900">{item.step}</strong>
                <span> — {item.detail}</span>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            data-sfx="confirm"
            onClick={onPlaySolo}
            className="w-full flex-1 flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold text-white bg-gradient-to-b from-sky-400 to-cyan-500 hover:from-sky-300 hover:to-cyan-400 border-b-4 border-sky-600/80 active:translate-y-0.5 shadow-md shadow-sky-500/25 rounded-xl transition-all cursor-pointer"
          >
            <Bot className="w-4 h-4 stroke-[2.5]" />
            <span>Play Solo Arena</span>
          </button>

          <button
            type="button"
            data-sfx="back"
            onClick={onBackToLobby}
            className="w-full flex-1 flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold text-slate-800 bg-white hover:bg-sky-50 border-2 border-slate-200 border-b-4 border-b-slate-300 active:translate-y-0.5 rounded-xl transition-all cursor-pointer"
          >
            <Home className="w-4 h-4 text-sky-600 stroke-[2.5]" />
            <span>Back to Lobby</span>
          </button>
        </div>
      </div>
    </div>
  );
};
