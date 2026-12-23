export type TutorialStageId =
  | 'move_look'
  | 'flank_read'
  | 'type_code'
  | 'punch_displace'
  | 'dash'
  | 'decoy'
  | 'smoke'
  | 'red_zone'
  | 'final_duel';

export interface TutorialStageMetadata {
  index: number;
  id: TutorialStageId;
  title: string;
  actionText: string;
  stepBActionText?: string;
  whyTip: string;
  forceSnapOnEnter: boolean;
}

export interface TutorialTelemetry {
  stageIndex: number;
  botAlive: boolean;
  botDist: number;
  botBehindAngleOk: boolean;
  botLineOfSight: boolean;
  playerFacingBot: boolean;
  botBackCodeReadable: boolean;
  botStunned: boolean;
  botStunRemainingMs: number;
  activePlayerDecoyCount: number;
  decoyBaitTaking: boolean;
  decoyExpiredWithoutTrap: boolean;
  punchPromptReady: boolean;
  punchCooldownMs: number;
  dashCooldownMs: number;
  decoyCooldownMs: number;
  smokeCooldownMs: number;
  redZoneActive: boolean;
  redZoneTagged: boolean;
  redZoneDist: number;
  redZoneTimeLeft: number;
  playerAlive: boolean;
}

export interface TutorialHudState {
  stageIndex: number;
  totalStages: number;
  stage: TutorialStageMetadata;
  stageCleared: boolean;
  statusText: string;
  progressPct: number;
  tip: string | null;
  moveDone?: boolean;
  lookDone?: boolean;
  decoyStepB?: boolean;
}

export const TUTORIAL_STAGES: readonly TutorialStageMetadata[] = [
  {
    index: 0,
    id: 'move_look',
    title: 'Move & Look Around',
    actionText: 'Walk with [W][A][S][D] and look around with your [Mouse].',
    whyTip: 'Why? Turning your view keeps your back hidden as you move.',
    forceSnapOnEnter: true,
  },
  {
    index: 1,
    id: 'flank_read',
    title: 'Sneak Behind the Bot',
    actionText: 'Walk behind the red bot to see the 5-digit code on its back.',
    whyTip: 'You can only eliminate players by reading their back code.',
    forceSnapOnEnter: true,
  },
  {
    index: 2,
    id: 'type_code',
    title: 'Type the Back Code',
    actionText: 'Type the 5 numbers on the bot’s back using [0-9].',
    whyTip: 'Typing all 5 digits eliminates your target instantly!',
    forceSnapOnEnter: false,
  },
  {
    index: 3,
    id: 'punch_displace',
    title: 'Punch Off the Wall',
    actionText: 'Flank the bot’s left or right side until "PUNCH TO DISPLACE" appears, then [Left Click]!',
    whyTip: 'Why? Swings deal no damage in the open—punch only shoves wall-campers off cover to expose their back code.',
    forceSnapOnEnter: true,
  },
  {
    index: 4,
    id: 'dash',
    title: 'Use Dash',
    actionText: 'Press [Shift] to burst forward quickly.',
    whyTip: 'Why? Escape danger fast or zip behind an enemy’s back.',
    forceSnapOnEnter: true,
  },
  {
    index: 5,
    id: 'decoy',
    title: 'Trick with a Decoy',
    actionText: 'Press [Q] near the bot to drop a fake clone.',
    stepBActionText: 'Wait for the bot to type the fake code — watch it get stunned!',
    whyTip: 'Why? Trapped enemies get stunned for 2s and their real code shows on your screen!',
    forceSnapOnEnter: true,
  },
  {
    index: 6,
    id: 'smoke',
    title: 'Hide with Smoke',
    actionText: 'Press [E] to drop a smoke cloud.',
    whyTip: 'Why? Blocks vision so enemies can’t read your back code.',
    forceSnapOnEnter: true,
  },
  {
    index: 7,
    id: 'red_zone',
    title: 'Claim the Red Zone',
    actionText: 'Step into the glowing Red Zone in the center of the arena.',
    whyTip: 'Why? Opens at 0:45, 1:30 & 2:15 — reach it in 7s or get eliminated for 15s!',
    forceSnapOnEnter: true,
  },
  {
    index: 8,
    id: 'final_duel',
    title: 'Final Practice: Beat the Bot!',
    actionText: 'Guard your back at walls, flank campers with [Left Click], use [Shift] [Q] [E], and type [0-9] to win!',
    whyTip: 'Why? Outsmart the bot, watch the center Red Zone, and score 1 elimination.',
    forceSnapOnEnter: true,
  },
] as const;
