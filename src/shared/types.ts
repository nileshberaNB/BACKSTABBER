import type { avatarCatalog } from './avatarCatalog.ts';

export type AvatarConfig = {
  -readonly [K in keyof typeof avatarCatalog]: typeof avatarCatalog[K][number];
};

import type { ArenaMapId } from '../game/maps/types.ts';

export type { ArenaMapId };

export const GAME_CONSTANTS = {
  TICK_RATE_HZ: 20,
  TICK_INTERVAL_MS: 50,
  MATCH_DURATION_MS: 180_000,
  KILL_LIMIT: 10,
  MAX_PLAYERS: 6,
  BOT_FILL_TARGET: 5,
  SOLO_BOT_COUNT: 4,
  RESPAWN_DELAY_MS: 2500,
  STUN_DURATION_MS: 2000,
  DASH_COOLDOWN_MS: 8000,
  DASH_DURATION_MS: 260,
  DECOY_COOLDOWN_MS: 12000,
  DECOY_DURATION_MS: 6000,
  DECOY_SPEED: 4.3,
  SMOKE_COOLDOWN_MS: 60000,
  SMOKE_DURATION_MS: 3500,
  SMOKE_RADIUS: 3.1,
  PLAYER_SPEED: 6.4,
  DASH_SPEED: 17.5,
  PLAYER_RADIUS: 0.55,
  EYE_HEIGHT: 1.62,
  REAR_DANGER_RANGE: 9.0,
  REAR_DANGER_DOT_THRESHOLD: -0.35,
  ARENA_HALF: 22,
  WALL_HEIGHT: 4.4,
  RED_ZONE_SCHEDULE_MS: [45_000, 90_000, 135_000] as readonly number[],
  RED_ZONE_DURATION_MS: 7_000,
  RED_ZONE_RADIUS: 2.3,
  RED_ZONE_RESPAWN_DELAY_MS: 15_000,
  ENABLE_PUNCH_DISPLACE: true,
  PUNCH_RANGE: 2.6,
  PUNCH_WALL_DIST: 1.6,
  PUNCH_COOLDOWN_MS: 6500,
  PUNCH_KNOCKBACK_MS: 480,
  PUNCH_KNOCKBACK_SPEED: 12.5,
  PUNCH_ARC_HEIGHT: 1.15,
  CODE_LOCKOUT_WINDOW_MS: 5000,
  CODE_LOCKOUT_MAX_ATTEMPTS: 3,
  CODE_LOCKOUT_DURATION_MS: 5000,
} as const;

export const PLAYER_NAME_MAX_LENGTH = 16;

export function sanitizePlayerName(rawName: string): string {
  let cleaned = '';
  for (let i = 0; i < rawName.length; i++) {
    const code = rawName.charCodeAt(i);
    if (code >= 32 && code !== 127) {
      cleaned += rawName[i];
    }
  }
  return cleaned.trim().slice(0, PLAYER_NAME_MAX_LENGTH);
}

export type RoomPhase = 'lobby' | 'playing' | 'ended';

export interface PlayerSnapshot {
  id: string;
  name: string;
  isBot: boolean;
  color: string;
  avatarConfig: AvatarConfig;
  x: number;
  y: number;
  z: number;
  rotY: number;
  backCode: string;
  score: number;
  deaths: number;
  alive: boolean;
  respawnAt: number;
  stunnedUntil: number;
  dashReadyAt: number;
  decoyReadyAt: number;
  smokeReadyAt: number;
  punchReadyAt: number;
  knockbackUntil: number;
}

export interface DecoySnapshot {
  id: string;
  ownerId: string;
  color: string;
  avatarConfig: AvatarConfig;
  x: number;
  y: number;
  z: number;
  rotY: number;
  fakeCode: string;
  expiresAt: number;
}

export interface SmokeSnapshot {
  id: string;
  ownerId: string;
  x: number;
  y: number;
  z: number;
  createdAt: number;
  expiresAt: number;
}

export interface KillFeedItem {
  id: string;
  attackerId: string;
  attackerName: string;
  victimId: string;
  victimName: string;
  kind: 'elimination' | 'decoy' | 'redzone';
  timestamp: number;
}

export interface RedZoneSnapshot {
  active: boolean;
  timeLeft: number;
  taggedIds: string[];
}

export interface RoomSnapshot {
  code: string;
  mapId: ArenaMapId;
  nightMode: boolean;
  phase: RoomPhase;
  hostId: string;
  fillWithBots: boolean;
  serverTime: number;
  timeRemainingMs: number;
  winnerId: string | null;
  players: PlayerSnapshot[];
  decoys: DecoySnapshot[];
  smokes: SmokeSnapshot[];
  killFeed: KillFeedItem[];
  redZone: RedZoneSnapshot;
}

export type GameEvent =
  | {
      type: 'ELIMINATION';
      attackerId: string;
      attackerName: string;
      victimId: string;
      victimName: string;
      victimColor: string;
      x: number;
      y: number;
      z: number;
    }
  | {
      type: 'DECOY_HIT';
      typerId: string;
      typerName: string;
      typerCode?: string;
      ownerId: string;
      ownerName: string;
      stunnedUntil: number;
      stunDurationMs: number;
      x: number;
      y: number;
      z: number;
    }
  | {
      type: 'CODE_MISS';
      playerId: string;
    }
  | {
      type: 'CODE_LOCKOUT';
      playerId: string;
      lockoutMs: number;
    }
  | {
      type: 'GADGET_USED';
      playerId: string;
      gadget: 'dash' | 'decoy' | 'smoke';
      x: number;
      y: number;
      z: number;
    }
  | {
      type: 'RED_ZONE_ACTIVATED';
      cycle: number;
    }
  | {
      type: 'RED_ZONE_TAGGED';
      playerId: string;
    }
  | {
      type: 'RED_ZONE_PENALTY';
      victimId: string;
      victimName: string;
      victimColor: string;
      x: number;
      y: number;
      z: number;
    }
  | {
      type: 'PUNCH_DISPLACE';
      attackerId: string;
      victimId: string;
      x: number;
      y: number;
      z: number;
      dirX: number;
      dirZ: number;
    };

export type ClientMessage =
  | { type: 'CREATE_ROOM'; avatarConfig?: AvatarConfig; name: string; mapId?: ArenaMapId; nightMode?: boolean }
  | { type: 'JOIN_ROOM'; avatarConfig?: AvatarConfig; code: string; name: string }
  | { type: 'RECONNECT_ROOM'; code: string; playerId: string; reconnectToken: string }
  | { type: 'SET_FILL_BOTS'; enabled: boolean }
  | { type: 'SET_MAP'; mapId: ArenaMapId }
  | { type: 'SET_NIGHT_MODE'; nightMode: boolean }
  | { type: 'SET_AVATAR'; avatarConfig: AvatarConfig }
  | { type: 'SELECT_COLOR'; color: string }
  | { type: 'RENAME_PLAYER'; name: string }
  | { type: 'START_MATCH' }
  | { type: 'PLAY_AGAIN' }
  | { type: 'LEAVE_ROOM' }
  | { type: 'MOVE'; x: number; y: number; z: number; rotY: number }
  | { type: 'TYPE_CODE'; code: string }
  | { type: 'USE_DASH' }
  | { type: 'USE_DECOY' }
  | { type: 'USE_SMOKE' }
  | { type: 'USE_PUNCH'; targetId: string };

export type ServerMessage =
  | { type: 'JOINED_ROOM'; playerId: string; reconnectToken?: string; snapshot: RoomSnapshot }
  | { type: 'ROOM_SNAPSHOT'; snapshot: RoomSnapshot }
  | { type: 'GAME_EVENT'; event: GameEvent }
  | { type: 'ERROR'; message: string };
