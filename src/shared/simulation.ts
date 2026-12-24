import { sanitizeAvatarConfig, randomizeAvatarConfig, suitColors, suitId } from './avatarCatalog.ts';
import {
  AGENT_COLORS,
  BOT_CALLSIGNS,
  evaluatePunchTarget,
  forwardFromRotY,
  generateFiveDigitCode,
  getActivePatrolWaypoints,
  getActiveSpawnPoints,
  hasWallLineOfSight,
  isBackPinnedAgainstBlocker,
  isOccludedBySmoke,
  normalizeAngle,
  resolveArenaCollision,
  resolvePlayerSeparation,
  setActiveArenaMap,
  shortestAngleDelta,
} from './arena.ts';
import { GAME_CONSTANTS, sanitizePlayerName } from './types.ts';
import type { TutorialTelemetry } from './tutorial.ts';
import type {
  ArenaMapId,
  DecoySnapshot,
  GameEvent,
  KillFeedItem,
  PlayerSnapshot,
  RoomPhase,
  RoomSnapshot,
  SmokeSnapshot,
} from './types.ts';

interface BotBrain {
  waypointIdx: number;
  pauseUntil: number;
  strafeDir: number;
  strafeSwitchAt: number;
  targetId: string | null;
  targetIsDecoy: boolean;
  readProgressMs: number;
  readRequiredMs: number;
  alertedUntil: number;
  turnReactionAt: number;
  threatAngle: number | null;
  dashUntil: number;
  dashDirX: number;
  dashDirZ: number;
  // Smooth velocity & organic steering state
  velX: number;
  velZ: number;
  turnVel: number;
  curveDir: number;
  curvePhase: number;
  curveSwitchAt: number;
  microPauseUntil: number;
  nextMicroPauseAt: number;
  glanceOffset: number;
  glanceUntil: number;
  nextGlanceAt: number;
}

interface InternalPlayer extends PlayerSnapshot {
  bot?: BotBrain;
  knockbackStartAt: number;
  knockbackDirX: number;
  knockbackDirZ: number;
  wrongCodeTimestamps: number[];
  codeLockoutUntil: number;
  lastMoveAt: number;
  lastPinnedAt: number;
  dashUntil: number;
}

export type EventSink = (event: GameEvent) => void;

export class RoomSimulation {
  code: string;
  mapId: ArenaMapId;
  public nightMode: boolean = false;
  phase: RoomPhase = 'lobby';
  hostId = '';
  fillWithBots = true;
  matchEndsAt = 0;
  private matchStartedAt = 0;
  timeRemainingMs: number = GAME_CONSTANTS.MATCH_DURATION_MS;
  winnerId: string | null = null;
  players: Map<string, InternalPlayer> = new Map();
  decoys: DecoySnapshot[] = [];
  smokes: SmokeSnapshot[] = [];
  killFeed: KillFeedItem[] = [];
  private redZoneActive = false;
  private redZoneEndsAt = 0;
  private redZoneCycleIndex = 0;
  private redZoneTaggedIds: Set<string> = new Set();
  private lastReadableMap: Map<string, number> = new Map();
  private idCounter = 1;
  private onEvent: EventSink;
  readonly tutorialMode: boolean;
  private tutorialStageIndex = 0;
  private tutorialBotMode: 'passive' | 'punch_target' | 'decoy_bait' | 'final' = 'passive';
  private tutorialFinalRedZoneAt = 0;
  private tutorialFrozen = false;
  private tutorialDecoySeenId: string | null = null;
  private tutorialDecoyTriggerAt = 0;
  private tutorialDecoyWasSpawned = false;
  private tutorialDecoyTrapped = false;
  private tutorialDecoyExpiredUnseen = false;

  constructor(
    code: string,
    onEvent: EventSink,
    initialFillWithBots = true,
    initialMapId: ArenaMapId = 'sports_yard',
    tutorialMode = false,
    nightMode = false,
  ) {
    this.code = code;
    this.onEvent = onEvent;
    this.fillWithBots = initialFillWithBots;
    this.mapId = initialMapId;
    this.tutorialMode = tutorialMode;
    this.nightMode = Boolean(nightMode);
    this.syncArenaMap();
  }

  private syncArenaMap(): void {
    setActiveArenaMap(this.mapId);
  }

  setMap(mapId: ArenaMapId): boolean {
    if (this.phase !== 'lobby') return false;
    if (mapId !== 'sports_yard' && mapId !== 'sunken_oasis') return false;
    this.mapId = mapId;
    this.syncArenaMap();
    return true;
  }

  public setNightMode(enabled: boolean): boolean {
    if (this.phase !== 'lobby') return false;
    this.nightMode = Boolean(enabled);
    return true;
  }

  private nextId(prefix: string): string {
    return `${prefix}-${this.idCounter++}-${Math.random().toString(36).slice(2, 6)}`;
  }

  private collectActiveCodes(): Set<string> {
    const used = new Set<string>();
    for (const p of this.players.values()) {
      used.add(p.backCode);
    }
    for (const d of this.decoys) {
      used.add(d.fakeCode);
    }
    return used;
  }

  private pickColor(ignoreBots = false): string {
    const used = new Set<string>();
    for (const p of this.players.values()) {
      if (ignoreBots && p.isBot) continue;
      used.add(p.color.toUpperCase());
    }
    for (const color of AGENT_COLORS) {
      if (!used.has(color.toUpperCase())) return color;
    }
    return AGENT_COLORS[this.players.size % AGENT_COLORS.length];
  }

  private ensureUniqueColors(): void {
    const used = new Set<string>();
    const botsToReassign: InternalPlayer[] = [];

    for (const p of this.players.values()) {
      if (!p.isBot) {
        const key = p.color.toUpperCase();
        if (!used.has(key)) {
          used.add(key);
        } else {
          const fallback = AGENT_COLORS.find((c) => !used.has(c.toUpperCase())) ?? p.color;
          p.color = fallback;
          p.avatarConfig.suitColor = suitId(fallback);
          used.add(fallback.toUpperCase());
        }
      }
    }

    for (const p of this.players.values()) {
      if (p.isBot) {
        const key = p.color.toUpperCase();
        if (!used.has(key)) {
          used.add(key);
        } else {
          botsToReassign.push(p);
        }
      }
    }

    for (const bot of botsToReassign) {
      const next =
        AGENT_COLORS.find((c) => !used.has(c.toUpperCase())) ??
        AGENT_COLORS[used.size % AGENT_COLORS.length];
      bot.color = next;
      bot.avatarConfig.suitColor = suitId(next);
      used.add(next.toUpperCase());
    }
  }

  setPlayerAvatar(playerId: string, raw: unknown): boolean {
    const player = this.players.get(playerId);
    if (this.phase !== 'lobby' || !player || player.isBot) return false;
    const config = sanitizeAvatarConfig(raw);
    this.setPlayerColor(playerId, suitColors[config.suitColor]);
    player.avatarConfig = { ...config, suitColor: suitId(player.color) };
    return true;
  }

  setPlayerColor(playerId: string, rawColor: string): boolean {
    if (this.phase !== 'lobby') return false;
    const player = this.players.get(playerId);
    if (!player || player.isBot) return false;

    const requested = rawColor.trim().toUpperCase();
    const canonical = AGENT_COLORS.find((c) => c.toUpperCase() === requested);
    if (!canonical) return false;

    for (const other of this.players.values()) {
      if (other.id !== playerId && !other.isBot && other.color.toUpperCase() === canonical.toUpperCase()) {
        return false;
      }
    }

    if (player.color.toUpperCase() === canonical.toUpperCase()) {
      return false;
    }

    player.color = canonical;
    player.avatarConfig.suitColor = suitId(canonical);
    this.ensureUniqueColors();
    return true;
  }

  renamePlayer(playerId: string, rawName: string): boolean {
    if (this.phase !== 'lobby') return false;
    const player = this.players.get(playerId);
    if (!player || player.isBot) return false;
    const cleanName = sanitizePlayerName(rawName);
    if (!cleanName) return false;
    if (player.name === cleanName) return false;
    player.name = cleanName;
    return true;
  }

  private pickSafeSpawn(excludeId?: string): { x: number; z: number; rotY: number } {
    this.syncArenaMap();
    const spawns = getActiveSpawnPoints();
    let best = spawns[0];
    let bestMinDist = -1;

    for (const sp of spawns) {
      let minDist = 999;
      for (const p of this.players.values()) {
        if (p.id === excludeId || !p.alive) continue;
        const d = Math.hypot(p.x - sp.x, p.z - sp.z);
        if (d < minDist) minDist = d;
      }
      // Small jitter breaks ties nicely
      const score = minDist + Math.random() * 2.5;
      if (score > bestMinDist) {
        bestMinDist = score;
        best = sp;
      }
    }

    return { x: best.x, z: best.z, rotY: best.rotY };
  }

  getHumanCount(): number {
    let count = 0;
    for (const p of this.players.values()) {
      if (!p.isBot) count++;
    }
    return count;
  }

  addHumanPlayer(id: string, rawName: string, now = Date.now(), rawAvatar?: unknown): InternalPlayer | null {
    this.syncArenaMap();
    const humanCount = this.getHumanCount();
    if (humanCount >= GAME_CONSTANTS.MAX_PLAYERS) return null;

    // If room is full because of bots, remove one bot to make room for the human
    if (this.players.size >= GAME_CONSTANTS.MAX_PLAYERS) {
      for (const p of this.players.values()) {
        if (p.isBot) {
          this.players.delete(p.id);
          break;
        }
      }
    }

    const cleanName = sanitizePlayerName(rawName) || `Agent ${humanCount + 1}`;
    const avatarConfig = sanitizeAvatarConfig(rawAvatar);
    const preferred = suitColors[avatarConfig.suitColor];
    const taken = Array.from(this.players.values()).some(p => !p.isBot && p.color === preferred);
    const chosenColor = taken ? this.pickColor(true) : preferred;
    avatarConfig.suitColor = suitId(chosenColor);
    const spawn = this.pickSafeSpawn();
    const player: InternalPlayer = {
      id,
      name: cleanName,
      isBot: false,
      color: chosenColor,
      avatarConfig,
      x: spawn.x,
      y: 0,
      z: spawn.z,
      rotY: spawn.rotY,
      backCode: generateFiveDigitCode(this.collectActiveCodes()),
      score: 0,
      deaths: 0,
      alive: true,
      respawnAt: 0,
      stunnedUntil: 0,
      dashReadyAt: 0,
      decoyReadyAt: 0,
      smokeReadyAt: 0,
      punchReadyAt: 0,
      knockbackUntil: 0,
      knockbackStartAt: 0,
      knockbackDirX: 0,
      knockbackDirZ: 0,
      wrongCodeTimestamps: [],
      codeLockoutUntil: 0,
      lastMoveAt: now,
      lastPinnedAt: 0,
      dashUntil: 0,
    };

    this.players.set(id, player);
    if (!this.hostId) {
      this.hostId = id;
    }

    if (this.phase === 'lobby') {
      this.syncLobbyBots(now);
    }
    this.ensureUniqueColors();
    return player;
  }

  removePlayer(id: string, now = Date.now()): void {
    this.players.delete(id);
    this.redZoneTaggedIds.delete(id);
    this.decoys = this.decoys.filter((d) => d.ownerId !== id);

    if (this.hostId === id) {
      this.hostId = '';
      for (const p of this.players.values()) {
        if (!p.isBot) {
          this.hostId = p.id;
          break;
        }
      }
    }

    if (this.phase === 'lobby' && this.getHumanCount() > 0) {
      this.syncLobbyBots(now);
    }
  }

  setFillWithBots(enabled: boolean, now = Date.now()): void {
    this.fillWithBots = enabled;
    if (this.phase === 'lobby') {
      this.syncLobbyBots(now);
    }
  }

  syncLobbyBots(now = Date.now(), explicitBotCount?: number): void {
    this.syncArenaMap();
    // Remove existing bots first if disabled
    if (!this.fillWithBots && explicitBotCount === undefined) {
      for (const [id, p] of this.players.entries()) {
        if (p.isBot) this.players.delete(id);
      }
      return;
    }

    const humans = this.getHumanCount();
    const targetBots =
      explicitBotCount !== undefined
        ? explicitBotCount
        : Math.max(0, GAME_CONSTANTS.BOT_FILL_TARGET - humans);

    const existingBots = Array.from(this.players.values()).filter((p) => p.isBot);

    // Trim extra bots
    while (existingBots.length > targetBots) {
      const removed = existingBots.pop();
      if (removed) this.players.delete(removed.id);
    }

    // Add needed bots
    let nameIdx = 0;
    const usedNames = new Set(Array.from(this.players.values()).map((p) => p.name));
    while (existingBots.length < targetBots && this.players.size < GAME_CONSTANTS.MAX_PLAYERS) {
      let botName: string = BOT_CALLSIGNS[nameIdx % BOT_CALLSIGNS.length];
      while (usedNames.has(botName) && nameIdx < 20) {
        nameIdx++;
        botName = BOT_CALLSIGNS[nameIdx % BOT_CALLSIGNS.length];
      }
      usedNames.add(botName);

      const botId = this.nextId('bot');
      const spawn = this.pickSafeSpawn();
      const avatarConfig = randomizeAvatarConfig();
      const botPlayer: InternalPlayer = {
        id: botId,
        name: botName,
        isBot: true,
        color: suitColors[avatarConfig.suitColor],
        avatarConfig,
        x: spawn.x,
        y: 0,
        z: spawn.z,
        rotY: spawn.rotY,
        backCode: generateFiveDigitCode(this.collectActiveCodes()),
        score: 0,
        deaths: 0,
        alive: true,
        respawnAt: 0,
        stunnedUntil: 0,
        dashReadyAt: 0,
        decoyReadyAt: 0,
        smokeReadyAt: 0,
        punchReadyAt: 0,
        knockbackUntil: 0,
        knockbackStartAt: 0,
        knockbackDirX: 0,
        knockbackDirZ: 0,
        wrongCodeTimestamps: [],
        codeLockoutUntil: 0,
        lastMoveAt: now,
        lastPinnedAt: 0,
        dashUntil: 0,
        bot: {
          waypointIdx: Math.floor(Math.random() * getActivePatrolWaypoints().length),
          pauseUntil: now + Math.random() * 600,
          strafeDir: Math.random() < 0.5 ? -1 : 1,
          strafeSwitchAt: now + 1500,
          targetId: null,
          targetIsDecoy: false,
          readProgressMs: 0,
          readRequiredMs: 1700 + Math.random() * 750,
          alertedUntil: 0,
          turnReactionAt: 0,
          threatAngle: null,
          dashUntil: 0,
          dashDirX: 0,
          dashDirZ: 0,
          velX: 0,
          velZ: 0,
          turnVel: 0,
          curveDir: Math.random() < 0.5 ? -1 : 1,
          curvePhase: Math.random() * Math.PI * 2,
          curveSwitchAt: now + 2200 + Math.random() * 2400,
          microPauseUntil: 0,
          nextMicroPauseAt: now + 5500 + Math.random() * 5000,
          glanceOffset: 0,
          glanceUntil: 0,
          nextGlanceAt: now + 2200 + Math.random() * 2200,
        },
      };
      this.players.set(botId, botPlayer);
      existingBots.push(botPlayer);
      nameIdx++;
    }
    this.ensureUniqueColors();
  }

  startMatch(now = Date.now(), explicitBotCount?: number): void {
    this.syncArenaMap();
    if (explicitBotCount !== undefined) {
      this.fillWithBots = explicitBotCount > 0;
      this.syncLobbyBots(now, explicitBotCount);
    } else if (this.fillWithBots) {
      this.syncLobbyBots(now);
    }
    this.ensureUniqueColors();

    this.phase = 'playing';
    this.winnerId = null;
    this.decoys = [];
    this.smokes = [];
    this.killFeed = [];
    this.matchStartedAt = now;
    this.matchEndsAt = now + GAME_CONSTANTS.MATCH_DURATION_MS;
    this.timeRemainingMs = GAME_CONSTANTS.MATCH_DURATION_MS;
    this.redZoneActive = false;
    this.redZoneEndsAt = 0;
    this.redZoneCycleIndex = 0;
    this.redZoneTaggedIds.clear();
    this.lastReadableMap.clear();

    const usedCodes = new Set<string>();
    const spawnOrder = [...getActiveSpawnPoints()].sort(() => Math.random() - 0.5);
    let idx = 0;

    for (const p of this.players.values()) {
      const sp = spawnOrder[idx % spawnOrder.length];
      idx++;
      p.x = sp.x;
      p.y = 0;
      p.z = sp.z;
      p.rotY = sp.rotY;
      p.score = 0;
      p.deaths = 0;
      p.alive = true;
      p.respawnAt = 0;
      p.stunnedUntil = 0;
      p.dashReadyAt = 0;
      p.decoyReadyAt = 0;
      p.smokeReadyAt = 0;
      p.punchReadyAt = 0;
      p.knockbackUntil = 0;
      p.knockbackStartAt = 0;
      p.knockbackDirX = 0;
      p.knockbackDirZ = 0;
      p.wrongCodeTimestamps = [];
      p.codeLockoutUntil = 0;
      p.lastMoveAt = now;
      p.lastPinnedAt = 0;
      p.dashUntil = 0;
      p.backCode = generateFiveDigitCode(usedCodes);
      usedCodes.add(p.backCode);
      if (p.bot) {
        p.bot.waypointIdx = Math.floor(Math.random() * getActivePatrolWaypoints().length);
        p.bot.pauseUntil = now + 400 + Math.random() * 600;
        p.bot.targetId = null;
        p.bot.readProgressMs = 0;
        p.bot.alertedUntil = 0;
        p.bot.turnReactionAt = 0;
        p.bot.threatAngle = null;
        p.bot.dashUntil = 0;
        p.bot.velX = 0;
        p.bot.velZ = 0;
        p.bot.turnVel = 0;
        p.bot.microPauseUntil = 0;
        p.bot.nextMicroPauseAt = now + 5500 + Math.random() * 5000;
        p.bot.glanceOffset = 0;
        p.bot.glanceUntil = 0;
        p.bot.nextGlanceAt = now + 2200 + Math.random() * 2200;
        if (this.tutorialMode) {
          p.name = 'TRAINER-01';
        }
      }
    }

    if (this.tutorialMode) {
      this.tutorialFrozen = false;
      this.setTutorialStage(0, now, false);
    }
  }

  setTutorialFrozen(frozen: boolean): void {
    this.tutorialFrozen = frozen;
  }

  setTutorialStage(stageIndex: number, now = Date.now(), preservePositions = false): void {
    if (!this.tutorialMode) return;
    this.syncArenaMap();
    const clamped = Math.max(0, Math.min(8, stageIndex));
    this.tutorialStageIndex = clamped;
    this.tutorialFrozen = false;
    this.tutorialFinalRedZoneAt = 0;
    this.tutorialDecoySeenId = null;
    this.tutorialDecoyTriggerAt = 0;
    this.tutorialDecoyWasSpawned = false;
    this.tutorialDecoyTrapped = false;
    this.tutorialDecoyExpiredUnseen = false;
    this.decoys = [];
    this.smokes = [];
    this.killFeed = [];
    this.redZoneActive = false;
    this.redZoneEndsAt = 0;
    this.redZoneTaggedIds.clear();

    const human = Array.from(this.players.values()).find((p) => !p.isBot) ?? null;
    const bot = Array.from(this.players.values()).find((p) => p.isBot) ?? null;

    const resetCommon = (p: InternalPlayer) => {
      p.alive = true;
      p.respawnAt = 0;
      p.stunnedUntil = 0;
      p.knockbackUntil = 0;
      p.knockbackStartAt = 0;
      p.knockbackDirX = 0;
      p.knockbackDirZ = 0;
      p.dashUntil = 0;
      p.dashReadyAt = 0;
      p.decoyReadyAt = 0;
      p.smokeReadyAt = 0;
      p.punchReadyAt = 0;
      p.wrongCodeTimestamps = [];
      p.codeLockoutUntil = 0;
      p.lastMoveAt = now;
      p.y = 0;
    };

    if (human) resetCommon(human);
    if (bot) {
      bot.name = 'TRAINER-01';
      resetCommon(bot);
      if (bot.bot) {
        bot.bot.targetId = null;
        bot.bot.readProgressMs = 0;
        bot.bot.alertedUntil = 0;
        bot.bot.turnReactionAt = 0;
        bot.bot.threatAngle = null;
        bot.bot.dashUntil = 0;
        bot.bot.velX = 0;
        bot.bot.velZ = 0;
        bot.bot.turnVel = 0;
        bot.bot.pauseUntil = now + 500;
        bot.bot.readRequiredMs = 2900 + Math.random() * 600;
      }
    }

    const ensureFreshBotCode = () => {
      if (!bot) return;
      const used = new Set<string>();
      if (human) used.add(human.backCode);
      bot.backCode = generateFiveDigitCode(used);
    };

    switch (clamped) {
      case 0: // Stage 1: Move & Look
        this.tutorialBotMode = 'passive';
        if (human) {
          human.x = 0;
          human.z = 9.5;
          human.rotY = 0;
        }
        if (bot) {
          bot.x = 0;
          bot.z = -2.0;
          bot.rotY = 0;
          ensureFreshBotCode();
        }
        break;
      case 1: // Stage 2: Flank & Read Back Code behind pillar-nw
        this.tutorialBotMode = 'passive';
        if (human) {
          human.x = -5.5;
          human.z = 2.5;
          human.rotY = 0;
        }
        if (bot) {
          bot.x = -5.5;
          bot.z = -9.0;
          bot.rotY = 0;
          ensureFreshBotCode();
        }
        break;
      case 2: // Stage 3: Type Code to Eliminate (keep current positions if coming from Stage 2)
        this.tutorialBotMode = 'passive';
        if (!preservePositions) {
          if (human) {
            human.x = -2.2;
            human.z = -6.0;
            human.rotY = Math.atan2(-(-5.5 - -2.2), -(-9.0 - -6.0));
          }
          if (bot) {
            bot.x = -5.5;
            bot.z = -9.0;
            bot.rotY = 0;
            ensureFreshBotCode();
          }
        }
        break;
      case 3: // Stage 4: Punch Side-Flank Displace (bot pinned against pillar-nw east face x = -4.5)
        this.tutorialBotMode = 'punch_target';
        if (human) {
          human.x = -3.8;
          human.z = -1.3;
          human.rotY = 0;
        }
        if (bot) {
          bot.x = -3.8;
          bot.z = -5.5;
          bot.rotY = -Math.PI / 2;
          ensureFreshBotCode();
        }
        break;
      case 4: // Stage 5: Dash [Shift]
        this.tutorialBotMode = 'passive';
        if (human) {
          human.x = 0;
          human.z = 6.0;
          human.rotY = 0;
        }
        if (bot) {
          bot.x = 0;
          bot.z = -6.0;
          bot.rotY = 0;
          ensureFreshBotCode();
        }
        break;
      case 5: // Stage 6: Decoy Clone [Q] (2-part bait -> trap/stun -> real code reveal)
        this.tutorialBotMode = 'decoy_bait';
        if (!preservePositions && human) {
          human.x = 0;
          human.z = 5.5;
          human.rotY = 0;
        }
        if (bot && (!preservePositions || Math.hypot(bot.x, bot.z) > 18)) {
          bot.x = 0;
          bot.z = -2.5;
          bot.rotY = Math.PI;
          ensureFreshBotCode();
        }
        break;
      case 6: // Stage 7: Smoke Bomb [E]
        this.tutorialBotMode = 'passive';
        if (!preservePositions && human) {
          human.x = 0;
          human.z = 5.5;
          human.rotY = 0;
        }
        if (bot && !preservePositions) {
          bot.x = 0;
          bot.z = -2.5;
          bot.rotY = Math.PI;
          ensureFreshBotCode();
        }
        break;
      case 7: // Stage 8: Red Zone (West corridor straight line into (0, 0))
        this.tutorialBotMode = 'passive';
        if (human) {
          human.x = -8.5;
          human.z = 0;
          human.rotY = -Math.PI / 2;
        }
        if (bot) {
          bot.x = 10.0;
          bot.z = 0;
          bot.rotY = Math.PI / 2;
          ensureFreshBotCode();
          this.redZoneTaggedIds.add(bot.id);
        }
        this.redZoneActive = true;
        this.redZoneEndsAt = now + GAME_CONSTANTS.RED_ZONE_DURATION_MS;
        this.onEvent({ type: 'RED_ZONE_ACTIVATED', cycle: 1 });
        break;
      case 8: // Stage 9: Final 1v1 Duel
        this.tutorialBotMode = 'final';
        if (human) {
          human.x = 0;
          human.z = 15.5;
          human.rotY = 0;
        }
        if (bot) {
          bot.x = 0;
          bot.z = -15.5;
          bot.rotY = Math.PI;
          ensureFreshBotCode();
          if (bot.bot) {
            bot.bot.waypointIdx = 0;
            bot.bot.pauseUntil = now + 450;
            bot.bot.readRequiredMs = 2950 + Math.random() * 550;
          }
        }
        this.tutorialFinalRedZoneAt = now + 20_000;
        break;
    }
  }

  getTutorialTelemetry(playerId: string, now = Date.now()): TutorialTelemetry {
    const player = this.players.get(playerId) ?? null;
    const bot = Array.from(this.players.values()).find((p) => p.isBot) ?? null;

    if (!player || !bot) {
      return {
        stageIndex: this.tutorialStageIndex,
        botAlive: Boolean(bot?.alive),
        botDist: 999,
        botBehindAngleOk: false,
        botLineOfSight: false,
        playerFacingBot: false,
        botBackCodeReadable: false,
        botStunned: false,
        botStunRemainingMs: 0,
        activePlayerDecoyCount: 0,
        decoyBaitTaking: false,
        decoyExpiredWithoutTrap: false,
        punchPromptReady: false,
        punchCooldownMs: 0,
        dashCooldownMs: 0,
        decoyCooldownMs: 0,
        smokeCooldownMs: 0,
        redZoneActive: this.redZoneActive,
        redZoneTagged: false,
        redZoneDist: 999,
        redZoneTimeLeft: 0,
        playerAlive: Boolean(player?.alive),
      };
    }

    const dx = player.x - bot.x;
    const dz = player.z - bot.z;
    const dist = Math.hypot(dx, dz);
    const botFwd = forwardFromRotY(bot.rotY);
    const playerFwd = forwardFromRotY(player.rotY);
    const forwardDot = dist > 0.01 ? (dx / dist) * botFwd.fx + (dz / dist) * botFwd.fz : 1;
    const playerToBotDot = dist > 0.01 ? ((-dx) / dist) * playerFwd.fx + ((-dz) / dist) * playerFwd.fz : 0;

    const botBehindAngleOk = dist <= 14.5 && forwardDot <= -0.25;
    const botLineOfSight =
      hasWallLineOfSight(player.x, player.z, bot.x, bot.z, this.mapId) &&
      !isOccludedBySmoke(player.x, player.z, bot.x, bot.z, this.smokes, now);
    const playerFacingBot = playerToBotDot > 0.48;
    const botBackCodeReadable =
      player.alive &&
      bot.alive &&
      botBehindAngleOk &&
      botLineOfSight &&
      playerFacingBot;

    const botStunRemainingMs = bot.alive ? Math.max(0, bot.stunnedUntil - now) : 0;
    const botStunned = botStunRemainingMs > 0;
    const activePlayerDecoys = this.decoys.filter(
      (d) => d.ownerId === player.id && d.expiresAt > now,
    );
    const decoyBaitTaking =
      activePlayerDecoys.length > 0 &&
      !botStunned &&
      this.tutorialStageIndex === 5 &&
      this.tutorialDecoySeenId !== null;

    const punchEval =
      player.alive && bot.alive
        ? evaluatePunchTarget(player, bot, { rangeTolerance: 0, mapId: this.mapId })
        : null;

    return {
      stageIndex: this.tutorialStageIndex,
      botAlive: bot.alive,
      botDist: dist,
      botBehindAngleOk,
      botLineOfSight,
      playerFacingBot,
      botBackCodeReadable,
      botStunned,
      botStunRemainingMs,
      activePlayerDecoyCount: activePlayerDecoys.length,
      decoyBaitTaking,
      decoyExpiredWithoutTrap: this.tutorialDecoyExpiredUnseen,
      punchPromptReady: punchEval !== null && player.punchReadyAt <= now,
      punchCooldownMs: Math.max(0, player.punchReadyAt - now),
      dashCooldownMs: Math.max(0, player.dashReadyAt - now),
      decoyCooldownMs: Math.max(0, player.decoyReadyAt - now),
      smokeCooldownMs: Math.max(0, player.smokeReadyAt - now),
      redZoneActive: this.redZoneActive,
      redZoneTagged: this.redZoneTaggedIds.has(player.id),
      redZoneDist: Math.hypot(player.x, player.z),
      redZoneTimeLeft: this.redZoneActive ? Math.max(0, (this.redZoneEndsAt - now) / 1000) : 0,
      playerAlive: player.alive,
    };
  }

  returnToLobby(now = Date.now()): void {
    this.syncArenaMap();
    this.phase = 'lobby';
    this.winnerId = null;
    this.decoys = [];
    this.smokes = [];
    this.killFeed = [];
    this.timeRemainingMs = GAME_CONSTANTS.MATCH_DURATION_MS;
    this.redZoneActive = false;
    this.redZoneEndsAt = 0;
    this.redZoneCycleIndex = 0;
    this.redZoneTaggedIds.clear();
    this.lastReadableMap.clear();
    for (const p of this.players.values()) {
      p.wrongCodeTimestamps = [];
      p.codeLockoutUntil = 0;
      p.lastMoveAt = now;
      p.lastPinnedAt = 0;
      p.dashUntil = 0;
    }
    this.syncLobbyBots(now);
  }

  markPlayerReconnected(playerId: string, now = Date.now()): void {
    const player = this.players.get(playerId);
    if (player) {
      player.lastMoveAt = now;
    }
  }

  updatePlayerTransform(
    playerId: string,
    x: number,
    y: number,
    z: number,
    rotY: number,
    now = Date.now(),
  ): void {
    this.syncArenaMap();
    if (this.phase !== 'playing') return;
    const player = this.players.get(playerId);
    if (!player || !player.alive) return;

    if (
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      !Number.isFinite(z) ||
      !Number.isFinite(rotY)
    ) {
      return;
    }

    // Ignore position movement while stunned
    if (player.stunnedUntil > now) {
      player.lastMoveAt = now;
      return;
    }

    // While server-driven punch knockback is active, allow camera yaw updates without overriding arc position
    if (player.knockbackUntil > now) {
      player.rotY = normalizeAngle(rotY);
      player.lastMoveAt = now;
      return;
    }

    // Time-based speed budget clamping with jitter allowance & dash/knockback grace tails
    const dt = Math.min(0.5, Math.max(0.016, (now - player.lastMoveAt) / 1000));
    let maxSpeed: number = GAME_CONSTANTS.PLAYER_SPEED;
    if (now <= player.dashUntil + 350) {
      maxSpeed = Math.max(maxSpeed, GAME_CONSTANTS.DASH_SPEED);
    }
    if (now <= player.knockbackUntil + 350) {
      maxSpeed = Math.max(maxSpeed, GAME_CONSTANTS.PUNCH_KNOCKBACK_SPEED);
    }
    const maxAllowedDist = maxSpeed * dt * 1.35 + 0.6;

    const dx = x - player.x;
    const dz = z - player.z;
    const dist = Math.hypot(dx, dz);
    let nx = x;
    let nz = z;
    if (dist > maxAllowedDist) {
      nx = player.x + (dx / dist) * maxAllowedDist;
      nz = player.z + (dz / dist) * maxAllowedDist;
    }

    const resolved = resolveArenaCollision(nx, nz);
    const otherAlive: Array<{ x: number; z: number }> = [];
    for (const other of this.players.values()) {
      if (other.id !== player.id && other.alive) {
        otherAlive.push(other);
      }
    }
    const separated =
      otherAlive.length > 0
        ? resolvePlayerSeparation(resolved.x, resolved.z, otherAlive)
        : resolved;
    player.x = separated.x;
    player.y = Math.max(0, Math.min(0.5, y));
    player.z = separated.z;
    player.rotY = normalizeAngle(rotY);
    player.lastMoveAt = now;
    if (isBackPinnedAgainstBlocker(player.x, player.z, player.rotY, this.mapId)) {
      player.lastPinnedAt = now;
    }

    if (
      this.redZoneActive &&
      !this.redZoneTaggedIds.has(player.id) &&
      Math.hypot(player.x, player.z) <= GAME_CONSTANTS.RED_ZONE_RADIUS
    ) {
      this.redZoneTaggedIds.add(player.id);
      this.onEvent({ type: 'RED_ZONE_TAGGED', playerId: player.id });
    }
  }

  useDash(playerId: string, now = Date.now()): boolean {
    this.syncArenaMap();
    if (this.phase !== 'playing') return false;
    const player = this.players.get(playerId);
    if (!player || !player.alive || player.stunnedUntil > now) return false;
    if (
      this.tutorialMode &&
      !player.isBot &&
      this.tutorialStageIndex !== 4 &&
      this.tutorialStageIndex !== 8
    ) {
      return false;
    }
    if (player.dashReadyAt > now) return false;

    player.dashReadyAt = now + GAME_CONSTANTS.DASH_COOLDOWN_MS;
    player.dashUntil = now + GAME_CONSTANTS.DASH_DURATION_MS;
    this.onEvent({
      type: 'GADGET_USED',
      playerId,
      gadget: 'dash',
      x: player.x,
      y: player.y,
      z: player.z,
    });
    return true;
  }

  useDecoy(playerId: string, now = Date.now()): boolean {
    this.syncArenaMap();
    if (this.phase !== 'playing') return false;
    const player = this.players.get(playerId);
    if (!player || !player.alive || player.stunnedUntil > now) return false;
    if (
      this.tutorialMode &&
      !player.isBot &&
      this.tutorialStageIndex !== 5 &&
      this.tutorialStageIndex !== 8
    ) {
      return false;
    }
    if (player.decoyReadyAt > now) return false;

    player.decoyReadyAt = now + GAME_CONSTANTS.DECOY_COOLDOWN_MS;
    const { fx, fz } = forwardFromRotY(player.rotY);
    const spawnPos = resolveArenaCollision(player.x + fx * 1.15, player.z + fz * 1.15);

    const decoy: DecoySnapshot = {
      id: this.nextId('decoy'),
      ownerId: player.id,
      color: player.color,
      avatarConfig: { ...player.avatarConfig },
      x: spawnPos.x,
      y: 0,
      z: spawnPos.z,
      rotY: player.rotY,
      fakeCode: generateFiveDigitCode(this.collectActiveCodes()),
      expiresAt: now + GAME_CONSTANTS.DECOY_DURATION_MS,
    };
    this.decoys.push(decoy);
    if (this.tutorialMode && !player.isBot && this.tutorialStageIndex === 5) {
      this.tutorialDecoyWasSpawned = true;
      this.tutorialDecoyTrapped = false;
      this.tutorialDecoyExpiredUnseen = false;
      this.tutorialDecoySeenId = null;
      this.tutorialDecoyTriggerAt = 0;
    }

    this.onEvent({
      type: 'GADGET_USED',
      playerId,
      gadget: 'decoy',
      x: decoy.x,
      y: decoy.y,
      z: decoy.z,
    });
    return true;
  }

  useSmoke(playerId: string, now = Date.now()): boolean {
    this.syncArenaMap();
    if (this.phase !== 'playing') return false;
    const player = this.players.get(playerId);
    if (!player || !player.alive || player.stunnedUntil > now) return false;
    if (
      this.tutorialMode &&
      !player.isBot &&
      this.tutorialStageIndex !== 6 &&
      this.tutorialStageIndex !== 8
    ) {
      return false;
    }
    if (player.smokeReadyAt > now) return false;

    player.smokeReadyAt = now + GAME_CONSTANTS.SMOKE_COOLDOWN_MS;
    const { fx, fz } = forwardFromRotY(player.rotY);
    const dropPos = resolveArenaCollision(player.x + fx * 2.4, player.z + fz * 2.4, 0.9);

    const smoke: SmokeSnapshot = {
      id: this.nextId('smoke'),
      ownerId: player.id,
      x: dropPos.x,
      y: 0,
      z: dropPos.z,
      createdAt: now,
      expiresAt: now + GAME_CONSTANTS.SMOKE_DURATION_MS,
    };
    this.smokes.push(smoke);

    this.onEvent({
      type: 'GADGET_USED',
      playerId,
      gadget: 'smoke',
      x: smoke.x,
      y: smoke.y,
      z: smoke.z,
    });
    return true;
  }

  usePunch(attackerId: string, targetId: string, now = Date.now()): boolean {
    this.syncArenaMap();
    if (!GAME_CONSTANTS.ENABLE_PUNCH_DISPLACE) return false;
    if (this.phase !== 'playing') return false;
    const attacker = this.players.get(attackerId);
    const victim = this.players.get(targetId);
    if (!attacker || !victim || !attacker.alive || !victim.alive) return false;
    if (attacker.id === victim.id) return false;
    if (
      this.tutorialMode &&
      !attacker.isBot &&
      this.tutorialStageIndex !== 3 &&
      this.tutorialStageIndex !== 8
    ) {
      return false;
    }
    if (attacker.stunnedUntil > now || attacker.knockbackUntil > now) return false;
    if (attacker.punchReadyAt > now) return false;

    const isPinnedNow = isBackPinnedAgainstBlocker(victim.x, victim.z, victim.rotY, this.mapId);
    const recentlyPinned = now - victim.lastPinnedAt <= 350;
    if (!isPinnedNow && !recentlyPinned) return false;

    const res = evaluatePunchTarget(attacker, victim, {
      rangeTolerance: 0.9,
      mapId: this.mapId,
      allowRecentPinGrace: !isPinnedNow && recentlyPinned,
    });
    if (!res) return false;

    attacker.punchReadyAt = now + GAME_CONSTANTS.PUNCH_COOLDOWN_MS;
    // Knockback displacement ONLY (no stun)
    victim.knockbackStartAt = now;
    victim.knockbackUntil = now + GAME_CONSTANTS.PUNCH_KNOCKBACK_MS;
    victim.knockbackDirX = res.dirX;
    victim.knockbackDirZ = res.dirZ;

    if (victim.bot) {
      victim.bot.readProgressMs = 0;
      victim.bot.dashUntil = 0;
    }

    this.onEvent({
      type: 'PUNCH_DISPLACE',
      attackerId,
      victimId: victim.id,
      x: victim.x,
      y: 1.0,
      z: victim.z,
      dirX: res.dirX,
      dirZ: res.dirZ,
    });
    return true;
  }

  getCodeLockoutRemainingMs(playerId: string, now = Date.now()): number {
    const player = this.players.get(playerId);
    if (!player) return 0;
    return Math.max(0, player.codeLockoutUntil - now);
  }

  submitCode(playerId: string, rawCode: string, now = Date.now()): 'elimination' | 'decoy' | 'miss' | 'ignored' {
    this.syncArenaMap();
    if (this.phase !== 'playing') return 'ignored';
    const typer = this.players.get(playerId);
    if (!typer || !typer.alive || typer.stunnedUntil > now) return 'ignored';

    if (this.tutorialMode && !typer.isBot) {
      const botStunnedNow = Array.from(this.players.values()).some(
        (p) => p.isBot && p.alive && p.stunnedUntil > now,
      );
      const allowStage5Revealed = this.tutorialStageIndex === 5 && botStunnedNow;
      if (this.tutorialStageIndex !== 2 && this.tutorialStageIndex !== 8 && !allowStage5Revealed) {
        return 'ignored';
      }
    }

    if (now < typer.codeLockoutUntil) {
      this.onEvent({
        type: 'CODE_LOCKOUT',
        playerId: typer.id,
        lockoutMs: typer.codeLockoutUntil - now,
      });
      return 'ignored';
    }

    const code = rawCode.replace(/\D/g, '').slice(0, 5);
    if (code.length !== 5) return 'ignored';

    // 1. Check live opponents (authoritative match)
    for (const target of this.players.values()) {
      if (target.id === typer.id || !target.alive) continue;
      if (target.backCode === code) {
        target.alive = false;
        target.deaths += 1;
        target.respawnAt = now + GAME_CONSTANTS.RESPAWN_DELAY_MS;
        target.stunnedUntil = 0;
        target.knockbackUntil = 0;
        target.y = 0;

        typer.score += 1;
        typer.wrongCodeTimestamps = [];

        this.pushKillFeed({
          id: this.nextId('kf'),
          attackerId: typer.id,
          attackerName: typer.name,
          victimId: target.id,
          victimName: target.name,
          kind: 'elimination',
          timestamp: now,
        });

        this.onEvent({
          type: 'ELIMINATION',
          attackerId: typer.id,
          attackerName: typer.name,
          victimId: target.id,
          victimName: target.name,
          victimColor: target.color,
          x: target.x,
          y: 1.1,
          z: target.z,
        });

        if (!this.tutorialMode && typer.score >= GAME_CONSTANTS.KILL_LIMIT) {
          this.finishMatch(typer.id);
        }
        return 'elimination';
      }
    }

    // 2. Check active Decoy Clones (exclude owner's own decoy)
    const decoyIdx = this.decoys.findIndex(
      (d) => d.fakeCode === code && d.ownerId !== typer.id && d.expiresAt > now,
    );
    if (decoyIdx !== -1) {
      const decoy = this.decoys[decoyIdx];
      this.decoys.splice(decoyIdx, 1);

      const stunnedUntil = now + GAME_CONSTANTS.STUN_DURATION_MS;
      typer.stunnedUntil = stunnedUntil;
      typer.wrongCodeTimestamps = [];
      const owner = this.players.get(decoy.ownerId);
      if (this.tutorialMode && this.tutorialStageIndex === 5 && owner && !owner.isBot) {
        this.tutorialDecoyTrapped = true;
      }

      this.pushKillFeed({
        id: this.nextId('kf'),
        attackerId: decoy.ownerId,
        attackerName: owner?.name ?? 'Decoy',
        victimId: typer.id,
        victimName: typer.name,
        kind: 'decoy',
        timestamp: now,
      });

      this.onEvent({
        type: 'DECOY_HIT',
        typerId: typer.id,
        typerName: typer.name,
        typerCode: typer.backCode,
        ownerId: decoy.ownerId,
        ownerName: owner?.name ?? 'Agent',
        stunnedUntil,
        stunDurationMs: GAME_CONSTANTS.STUN_DURATION_MS,
        x: decoy.x,
        y: 1.0,
        z: decoy.z,
      });
      return 'decoy';
    }

    // 3. No match -> track rolling 5s misses and lock out for 5s on 3rd wrong code (disabled in tutorial Stages 1-8)
    this.onEvent({
      type: 'CODE_MISS',
      playerId: typer.id,
    });

    if (this.tutorialMode && this.tutorialStageIndex < 8) {
      return 'miss';
    }

    typer.wrongCodeTimestamps = typer.wrongCodeTimestamps.filter(
      (ts) => now - ts <= GAME_CONSTANTS.CODE_LOCKOUT_WINDOW_MS,
    );
    typer.wrongCodeTimestamps.push(now);

    if (typer.wrongCodeTimestamps.length >= GAME_CONSTANTS.CODE_LOCKOUT_MAX_ATTEMPTS) {
      typer.codeLockoutUntil = now + GAME_CONSTANTS.CODE_LOCKOUT_DURATION_MS;
      typer.wrongCodeTimestamps = [];
      this.onEvent({
        type: 'CODE_LOCKOUT',
        playerId: typer.id,
        lockoutMs: GAME_CONSTANTS.CODE_LOCKOUT_DURATION_MS,
      });
    }
    return 'miss';
  }

  private pushKillFeed(item: KillFeedItem): void {
    this.killFeed.unshift(item);
    if (this.killFeed.length > 6) {
      this.killFeed.length = 6;
    }
  }

  private finishMatch(forcedWinnerId?: string): void {
    this.phase = 'ended';
    this.decoys = [];
    this.smokes = [];
    this.redZoneActive = false;
    this.redZoneEndsAt = 0;
    this.redZoneTaggedIds.clear();

    if (forcedWinnerId) {
      this.winnerId = forcedWinnerId;
      return;
    }

    let best: InternalPlayer | null = null;
    for (const p of this.players.values()) {
      if (
        !best ||
        p.score > best.score ||
        (p.score === best.score && p.deaths < best.deaths)
      ) {
        best = p;
      }
    }
    this.winnerId = best?.id ?? null;
  }

  step(dtSeconds: number, now = Date.now()): void {
    this.syncArenaMap();
    if (this.phase !== 'playing') return;
    if (this.tutorialMode && this.tutorialFrozen) return;

    const dt = Math.min(0.1, Math.max(0.005, dtSeconds));

    // Match timer (tutorial mode has no match countdown pressure)
    if (this.tutorialMode) {
      this.matchEndsAt = now + GAME_CONSTANTS.MATCH_DURATION_MS;
      this.timeRemainingMs = GAME_CONSTANTS.MATCH_DURATION_MS;
    } else {
      this.timeRemainingMs = Math.max(0, this.matchEndsAt - now);
      if (this.timeRemainingMs <= 0) {
        this.finishMatch();
        return;
      }
    }

    // Respawn dead players with fresh 5-digit codes
    for (const p of this.players.values()) {
      if (!p.alive && p.respawnAt > 0 && now >= p.respawnAt) {
        const sp = this.pickSafeSpawn(p.id);
        p.x = sp.x;
        p.y = 0;
        p.z = sp.z;
        p.rotY = sp.rotY;
        p.alive = true;
        p.respawnAt = 0;
        p.stunnedUntil = 0;
        p.knockbackUntil = 0;
        p.dashUntil = 0;
        p.lastMoveAt = now;
        p.lastPinnedAt = 0;
        p.y = 0;
        p.backCode = generateFiveDigitCode(this.collectActiveCodes());
        if (p.bot) {
          p.bot.targetId = null;
          p.bot.readProgressMs = 0;
          p.bot.threatAngle = null;
          p.bot.velX = 0;
          p.bot.velZ = 0;
          p.bot.turnVel = 0;
          p.bot.microPauseUntil = 0;
          p.bot.glanceOffset = 0;
          p.bot.glanceUntil = 0;
        }
      }
      if (p.alive && isBackPinnedAgainstBlocker(p.x, p.z, p.rotY, this.mapId)) {
        p.lastPinnedAt = now;
      }
    }

    // Move active decoys forward and expire old ones
    for (let i = this.decoys.length - 1; i >= 0; i--) {
      const d = this.decoys[i];
      if (now >= d.expiresAt) {
        this.decoys.splice(i, 1);
        continue;
      }
      const { fx, fz } = forwardFromRotY(d.rotY);
      const next = resolveArenaCollision(
        d.x + fx * GAME_CONSTANTS.DECOY_SPEED * dt,
        d.z + fz * GAME_CONSTANTS.DECOY_SPEED * dt,
      );
      d.x = next.x;
      d.z = next.z;
      if (next.collided) {
        // Bounce subtly along walls so decoy keeps walking naturally
        d.rotY = normalizeAngle(d.rotY + Math.PI * 0.45);
      }
    }

    // Expire smoke clouds
    for (let i = this.smokes.length - 1; i >= 0; i--) {
      if (now >= this.smokes[i].expiresAt) {
        this.smokes.splice(i, 1);
      }
    }

    // Trim stale kill feed entries after 12 seconds
    this.killFeed = this.killFeed.filter((k) => now - k.timestamp < 12_000);

    // Check Red Zone activation schedule (45s, 90s, 135s elapsed in standard play, or Stage 9 duel preview)
    if (!this.tutorialMode) {
      const elapsedMs = now - this.matchStartedAt;
      if (
        !this.redZoneActive &&
        this.redZoneCycleIndex < GAME_CONSTANTS.RED_ZONE_SCHEDULE_MS.length &&
        elapsedMs >= GAME_CONSTANTS.RED_ZONE_SCHEDULE_MS[this.redZoneCycleIndex]
      ) {
        this.redZoneActive = true;
        this.redZoneEndsAt = now + GAME_CONSTANTS.RED_ZONE_DURATION_MS;
        this.redZoneTaggedIds.clear();
        this.redZoneCycleIndex += 1;
        this.onEvent({ type: 'RED_ZONE_ACTIVATED', cycle: this.redZoneCycleIndex });
      }
    } else {
      // Tutorial soft-lock prevention: automatically refresh stage ability cooldowns after 1.0s
      const human = Array.from(this.players.values()).find((p) => !p.isBot) ?? null;
      if (human && human.alive) {
        if (
          this.tutorialStageIndex === 3 &&
          human.punchReadyAt > now &&
          human.punchReadyAt - GAME_CONSTANTS.PUNCH_COOLDOWN_MS + 1000 <= now
        ) {
          human.punchReadyAt = 0;
        } else if (
          this.tutorialStageIndex === 4 &&
          human.dashReadyAt > now &&
          human.dashReadyAt - GAME_CONSTANTS.DASH_COOLDOWN_MS + 1000 <= now
        ) {
          human.dashReadyAt = 0;
        } else if (
          this.tutorialStageIndex === 5 &&
          human.decoyReadyAt > now &&
          human.decoyReadyAt - GAME_CONSTANTS.DECOY_COOLDOWN_MS + 1000 <= now
        ) {
          human.decoyReadyAt = 0;
        } else if (
          this.tutorialStageIndex === 6 &&
          human.smokeReadyAt > now &&
          human.smokeReadyAt - GAME_CONSTANTS.SMOKE_COOLDOWN_MS + 1000 <= now
        ) {
          human.smokeReadyAt = 0;
        }
      }

      if (this.tutorialStageIndex === 7 && this.redZoneActive && human && this.redZoneTaggedIds.has(human.id)) {
        // Hold Red Zone safe glow cleanly while Stage 8 clear transition plays
        this.redZoneEndsAt = Math.max(this.redZoneEndsAt, now + 1200);
      } else if (
        this.tutorialStageIndex === 8 &&
        !this.redZoneActive &&
        this.tutorialFinalRedZoneAt > 0 &&
        now >= this.tutorialFinalRedZoneAt
      ) {
        this.redZoneActive = true;
        this.redZoneEndsAt = now + GAME_CONSTANTS.RED_ZONE_DURATION_MS;
        this.redZoneTaggedIds.clear();
        this.tutorialFinalRedZoneAt = now + 32_000;
        this.onEvent({ type: 'RED_ZONE_ACTIVATED', cycle: 1 });
      }
    }

    // Step active punch knockback arcs for all players (humans & bots)
    for (const p of this.players.values()) {
      if (p.alive && p.knockbackUntil > now) {
        const progress = Math.min(
          1,
          Math.max(0, (now - p.knockbackStartAt) / GAME_CONSTANTS.PUNCH_KNOCKBACK_MS),
        );
        const moveX = p.knockbackDirX * GAME_CONSTANTS.PUNCH_KNOCKBACK_SPEED * dt;
        const moveZ = p.knockbackDirZ * GAME_CONSTANTS.PUNCH_KNOCKBACK_SPEED * dt;
        const totalStep = Math.hypot(moveX, moveZ);
        const steps = Math.max(1, Math.ceil(totalStep / 0.35));
        const stepX = moveX / steps;
        const stepZ = moveZ / steps;
        let curX = p.x;
        let curZ = p.z;
        for (let s = 0; s < steps; s++) {
          const resolved = resolveArenaCollision(curX + stepX, curZ + stepZ);
          curX = resolved.x;
          curZ = resolved.z;
        }
        p.x = curX;
        p.z = curZ;
        p.y = Math.sin(progress * Math.PI) * GAME_CONSTANTS.PUNCH_ARC_HEIGHT;
        if (p.bot) {
          p.bot.velX = p.knockbackDirX * 3.5;
          p.bot.velZ = p.knockbackDirZ * 3.5;
        }
      } else if (p.y !== 0) {
        p.y = 0;
      }
    }

    // Run tactical AI bots (untagged bots sprint to (0, 0) while Red Zone is active)
    this.tickBots(dt, now);

    // Check Red Zone tap-to-survive & 7-second expiration penalty
    if (this.redZoneActive) {
      for (const p of this.players.values()) {
        if (
          p.alive &&
          !this.redZoneTaggedIds.has(p.id) &&
          Math.hypot(p.x, p.z) <= GAME_CONSTANTS.RED_ZONE_RADIUS
        ) {
          this.redZoneTaggedIds.add(p.id);
          this.onEvent({ type: 'RED_ZONE_TAGGED', playerId: p.id });
        }
      }

      if (now >= this.redZoneEndsAt) {
        this.redZoneActive = false;
        for (const p of this.players.values()) {
          if (p.alive && !this.redZoneTaggedIds.has(p.id)) {
            p.alive = false;
            p.deaths += 1;
            p.respawnAt = now + GAME_CONSTANTS.RED_ZONE_RESPAWN_DELAY_MS;
            p.stunnedUntil = 0;
            p.knockbackUntil = 0;
            p.y = 0;

            this.pushKillFeed({
              id: this.nextId('kf'),
              attackerId: 'redzone',
              attackerName: 'Red Zone',
              victimId: p.id,
              victimName: p.name,
              kind: 'redzone',
              timestamp: now,
            });

            this.onEvent({
              type: 'RED_ZONE_PENALTY',
              victimId: p.id,
              victimName: p.name,
              victimColor: p.color,
              x: p.x,
              y: 1.1,
              z: p.z,
            });
          }
        }
        this.redZoneTaggedIds.clear();
      }
    }
  }

  private steerBotVelocity(
    bot: InternalPlayer,
    brain: BotBrain,
    desiredVx: number,
    desiredVz: number,
    accelRate: number,
    dt: number,
  ): { collided: boolean } {
    const alpha = 1 - Math.exp(-accelRate * dt);
    brain.velX += (desiredVx - brain.velX) * alpha;
    brain.velZ += (desiredVz - brain.velZ) * alpha;

    const speed = Math.hypot(brain.velX, brain.velZ);
    const desiredSpeed = Math.hypot(desiredVx, desiredVz);
    if (desiredSpeed < 0.01 && speed < 0.04) {
      brain.velX = 0;
      brain.velZ = 0;
      return { collided: false };
    }

    const prevX = bot.x;
    const prevZ = bot.z;
    const next = resolveArenaCollision(bot.x + brain.velX * dt, bot.z + brain.velZ * dt);
    const otherAlive: Array<{ x: number; z: number }> = [];
    for (const other of this.players.values()) {
      if (other.id !== bot.id && other.alive) {
        otherAlive.push(other);
      }
    }
    const separated =
      otherAlive.length > 0
        ? resolvePlayerSeparation(next.x, next.z, otherAlive)
        : next;
    const bodyCollided =
      Math.hypot(separated.x - next.x, separated.z - next.z) > 1e-4;
    bot.x = separated.x;
    bot.z = separated.z;

    if ((next.collided || bodyCollided) && dt > 0.001) {
      // Align velocity with wall/body slide so bots glide organically instead of pushing into corners or players
      brain.velX = ((bot.x - prevX) / dt) * 0.65;
      brain.velZ = ((bot.z - prevZ) / dt) * 0.65;
    }
    return { collided: next.collided || bodyCollided };
  }

  private steerBotTurn(
    bot: InternalPlayer,
    brain: BotBrain,
    targetAngle: number,
    maxTurnSpeed: number,
    turnResponse: number,
    dt: number,
  ): number {
    const delta = shortestAngleDelta(bot.rotY, targetAngle);
    const desiredTurnVel = Math.max(-maxTurnSpeed, Math.min(maxTurnSpeed, delta * turnResponse));
    const turnAlpha = 1 - Math.exp(-13 * dt);
    brain.turnVel += (desiredTurnVel - brain.turnVel) * turnAlpha;

    let step = brain.turnVel * dt;
    // Prevent tiny jitter overshoot when nearly aligned
    if (Math.abs(delta) < 0.08 && Math.abs(step) > Math.abs(delta)) {
      step = delta;
      brain.turnVel *= 0.4;
    }
    bot.rotY = normalizeAngle(bot.rotY + step);
    return delta;
  }

  private tickBots(dt: number, now: number): void {
    const allPlayers = Array.from(this.players.values());

    for (const bot of allPlayers) {
      if (!bot.isBot || !bot.bot || !bot.alive) continue;
      if (bot.knockbackUntil > now) continue;
      const brain = bot.bot;

      if (bot.stunnedUntil > now) {
        brain.readProgressMs = 0;
        brain.turnVel *= Math.exp(-10 * dt);
        this.steerBotVelocity(bot, brain, 0, 0, 10, dt);
        continue;
      }

      if (this.tutorialMode && this.tutorialBotMode !== 'final') {
        brain.readProgressMs = 0;

        if (this.tutorialBotMode === 'decoy_bait') {
          const human = allPlayers.find((p) => !p.isBot && p.alive) ?? null;
          const activeDecoy =
            human !== null
              ? this.decoys.find((d) => d.ownerId === human.id && d.expiresAt > now) ?? null
              : null;

          if (!activeDecoy) {
            if (this.tutorialDecoyWasSpawned && !this.tutorialDecoyTrapped) {
              this.tutorialDecoyExpiredUnseen = true;
            }
            this.tutorialDecoySeenId = null;
            this.tutorialDecoyTriggerAt = 0;
            if (human) {
              const targetAngle = Math.atan2(-(human.x - bot.x), -(human.z - bot.z));
              this.steerBotTurn(bot, brain, targetAngle, 4.2, 6.5, dt);
            }
            this.steerBotVelocity(bot, brain, 0, 0, 8.0, dt);
            continue;
          }

          this.tutorialDecoyExpiredUnseen = false;
          const dxDecoy = activeDecoy.x - bot.x;
          const dzDecoy = activeDecoy.z - bot.z;
          const distDecoy = Math.hypot(dxDecoy, dzDecoy);
          const seesDecoy =
            distDecoy <= 16.5 &&
            hasWallLineOfSight(bot.x, bot.z, activeDecoy.x, activeDecoy.z, this.mapId);

          if (seesDecoy) {
            if (this.tutorialDecoySeenId !== activeDecoy.id) {
              this.tutorialDecoySeenId = activeDecoy.id;
              this.tutorialDecoyTriggerAt = now + 1450;
            }
            const decoyAngle = Math.atan2(-dxDecoy, -dzDecoy);
            this.steerBotTurn(bot, brain, decoyAngle, 5.5, 8.0, dt);

            const df = forwardFromRotY(activeDecoy.rotY);
            const flankX = activeDecoy.x - df.fx * 2.2;
            const flankZ = activeDecoy.z - df.fz * 2.2;
            const dxSpot = flankX - bot.x;
            const dzSpot = flankZ - bot.z;
            const distSpot = Math.hypot(dxSpot, dzSpot);
            if (distSpot > 0.7) {
              const baitSpeed = 4.4;
              this.steerBotVelocity(
                bot,
                brain,
                (dxSpot / distSpot) * baitSpeed,
                (dzSpot / distSpot) * baitSpeed,
                7.2,
                dt,
              );
            } else {
              this.steerBotVelocity(bot, brain, 0, 0, 8.0, dt);
            }

            if (this.tutorialDecoyTriggerAt > 0 && now >= this.tutorialDecoyTriggerAt) {
              this.tutorialDecoyTriggerAt = 0;
              this.tutorialDecoyTrapped = true;
              this.submitCode(bot.id, activeDecoy.fakeCode, now);
            }
          } else {
            this.tutorialDecoySeenId = null;
            this.tutorialDecoyTriggerAt = 0;
            if (human) {
              const targetAngle = Math.atan2(-(human.x - bot.x), -(human.z - bot.z));
              this.steerBotTurn(bot, brain, targetAngle, 4.2, 6.5, dt);
            }
            this.steerBotVelocity(bot, brain, 0, 0, 8.0, dt);
          }
          continue;
        }

        brain.velX = 0;
        brain.velZ = 0;
        brain.turnVel = 0;
        if (this.tutorialBotMode === 'punch_target') {
          bot.x = -3.8;
          bot.z = -5.5;
          bot.rotY = -Math.PI / 2;
        }
        continue;
      }

      const { fx: botFx, fz: botFz } = forwardFromRotY(bot.rotY);

      // Periodically flip gentle patrol/flank curve direction for organic human paths
      if (now >= brain.curveSwitchAt) {
        brain.curveDir = -brain.curveDir;
        brain.curveSwitchAt = now + 2200 + Math.random() * 2600;
      }

      // 1. Rear-threat detection: bots turn around when approached closely from behind!
      let closestBehindThreat: InternalPlayer | null = null;
      let closestBehindDist = 8.2;

      for (const other of allPlayers) {
        if (other.id === bot.id || !other.alive) continue;
        const dx = other.x - bot.x;
        const dz = other.z - bot.z;
        const dist = Math.hypot(dx, dz);
        if (dist < closestBehindDist && dist > 0.1) {
          const dot = (dx / dist) * botFx + (dz / dist) * botFz;
          if (
            dot < -0.25 &&
            hasWallLineOfSight(bot.x, bot.z, other.x, other.z) &&
            !isOccludedBySmoke(bot.x, bot.z, other.x, other.z, this.smokes, now)
          ) {
            closestBehindDist = dist;
            closestBehindThreat = other;
          }
        }
      }

      if (closestBehindThreat) {
        const angleToThreat = Math.atan2(
          -(closestBehindThreat.x - bot.x),
          -(closestBehindThreat.z - bot.z),
        );
        if (brain.turnReactionAt === 0) {
          // Fair human-like reaction delay so skillful players can read & finish typing
          brain.turnReactionAt = now + (this.tutorialMode ? 540 : 380 + Math.random() * 340);
          brain.threatAngle = angleToThreat;
        } else if (now >= brain.turnReactionAt) {
          brain.threatAngle = angleToThreat;
          brain.alertedUntil = now + 1100;
          brain.readProgressMs = 0;
          // Occasionally pop Smoke or Dash away to protect their back (suppressed in tutorial sparring)
          if (!this.tutorialMode) {
            if (closestBehindDist < 5.5 && bot.smokeReadyAt <= now && Math.random() < 0.08) {
              this.useSmoke(bot.id, now);
            } else if (closestBehindDist < 5.0 && bot.dashReadyAt <= now && Math.random() < 0.12) {
              this.useDash(bot.id, now);
              brain.dashUntil = now + GAME_CONSTANTS.DASH_DURATION_MS;
              const perpAngle = angleToThreat + (Math.random() < 0.5 ? Math.PI / 2 : -Math.PI / 2);
              const df = forwardFromRotY(perpAngle);
              brain.dashDirX = df.fx;
              brain.dashDirZ = df.fz;
            }
          }
        }
      } else if (now > brain.alertedUntil) {
        brain.turnReactionAt = 0;
        brain.threatAngle = null;
      }

      // 2. Active Dash override (keeps momentum continuity when exiting dash)
      if (now < brain.dashUntil) {
        const dashSpeed = GAME_CONSTANTS.DASH_SPEED * 0.85;
        brain.velX = brain.dashDirX * dashSpeed;
        brain.velZ = brain.dashDirZ * dashSpeed;
        const next = resolveArenaCollision(
          bot.x + brain.velX * dt,
          bot.z + brain.velZ * dt,
        );
        const otherAlive: Array<{ x: number; z: number }> = [];
        for (const other of this.players.values()) {
          if (other.id !== bot.id && other.alive) {
            otherAlive.push(other);
          }
        }
        const separated =
          otherAlive.length > 0
            ? resolvePlayerSeparation(next.x, next.z, otherAlive)
            : next;
        bot.x = separated.x;
        bot.z = separated.z;
        continue;
      }

      // 2b. Red Zone Priority: untagged bots sprint to (0, 0) to tap the zone, then resume normal flanking
      if (this.redZoneActive && !this.redZoneTaggedIds.has(bot.id)) {
        brain.readProgressMs = 0;
        brain.targetId = null;

        let goalX = 0;
        let goalZ = 0;
        if (!hasWallLineOfSight(bot.x, bot.z, 0, 0)) {
          // Route via best visible waypoint closest to center
          const waypoints = getActivePatrolWaypoints();
          let bestWpDist = Infinity;
          for (let i = 0; i < waypoints.length; i++) {
            const wp = waypoints[i];
            if (!hasWallLineOfSight(bot.x, bot.z, wp.x, wp.z)) continue;
            const dToCenter = Math.hypot(wp.x, wp.z);
            const dFromBot = Math.hypot(wp.x - bot.x, wp.z - bot.z);
            if (dFromBot < 0.9) continue;
            const score = dToCenter + dFromBot * 0.35 + (hasWallLineOfSight(wp.x, wp.z, 0, 0) ? 0 : 8);
            if (score < bestWpDist) {
              bestWpDist = score;
              goalX = wp.x;
              goalZ = wp.z;
            }
          }
        }

        const dx = goalX - bot.x;
        const dz = goalZ - bot.z;
        const dist = Math.hypot(dx, dz) || 1;
        const targetAngle = Math.atan2(-dx, -dz);
        const delta = this.steerBotTurn(bot, brain, targetAngle, 6.8, 9.5, dt);

        // Use Dash if far from center and clear line ahead
        if (
          Math.hypot(bot.x, bot.z) > 8.0 &&
          bot.dashReadyAt <= now &&
          Math.abs(delta) < 0.35
        ) {
          this.useDash(bot.id, now);
          brain.dashUntil = now + GAME_CONSTANTS.DASH_DURATION_MS;
          brain.dashDirX = dx / dist;
          brain.dashDirZ = dz / dist;
        }

        const sprintSpeed = GAME_CONSTANTS.PLAYER_SPEED * 0.96;
        this.steerBotVelocity(
          bot,
          brain,
          (dx / dist) * sprintSpeed,
          (dz / dist) * sprintSpeed,
          8.5,
          dt,
        );
        continue;
      }

      // 3. If alerted by a rear threat, spin smoothly to face them & strafe/backpedal toward cover
      if (brain.threatAngle !== null && now < brain.alertedUntil) {
        this.steerBotTurn(bot, brain, brain.threatAngle, 6.4, 9.0, dt);
        const { fx, fz } = forwardFromRotY(bot.rotY);
        const weave = 0.72 + Math.sin(now * 0.003 + brain.curvePhase) * 0.16;
        const strafeX = -fz * brain.strafeDir * weave - fx * 0.55;
        const strafeZ = fx * brain.strafeDir * weave - fz * 0.55;
        const mag = Math.hypot(strafeX, strafeZ) || 1;
        const moveRes = this.steerBotVelocity(
          bot,
          brain,
          (strafeX / mag) * 4.5,
          (strafeZ / mag) * 4.5,
          7.5,
          dt,
        );
        if (moveRes.collided) {
          brain.strafeDir = -brain.strafeDir;
        }
        continue;
      }

      // 4. Scan for flankable targets (players + enemy decoys!)
      interface Candidate {
        id: string;
        x: number;
        z: number;
        rotY: number;
        code: string;
        isDecoy: boolean;
        dist: number;
        behindDot: number;
      }

      let bestTarget: Candidate | null = null;
      let bestScore = -999;

      const considerCandidate = (
        id: string,
        tx: number,
        tz: number,
        tRotY: number,
        code: string,
        isDecoy: boolean,
      ) => {
        const dx = tx - bot.x;
        const dz = tz - bot.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 18 || dist < 0.8) return;
        if (!hasWallLineOfSight(bot.x, bot.z, tx, tz)) return;
        if (isOccludedBySmoke(bot.x, bot.z, tx, tz, this.smokes, now)) return;

        // Check if target is roughly in front of bot
        const botForwardDot = (dx / dist) * botFx + (dz / dist) * botFz;
        if (botForwardDot < -0.15) return;

        // Check if bot is behind target (dot between target forward and vector from target to bot < -0.3)
        const tf = forwardFromRotY(tRotY);
        const dirToBotX = (bot.x - tx) / dist;
        const dirToBotZ = (bot.z - tz) / dist;
        const behindDot = tf.fx * dirToBotX + tf.fz * dirToBotZ;

        // Prefer targets whose back is exposed and close (prioritize visible player decoys in Tutorial Final 1v1)
        const decoyBonus = isDecoy ? (this.tutorialMode ? 36 : 4) : 0;
        const score = (behindDot < -0.35 ? 25 : 0) - dist + decoyBonus;
        if (score > bestScore) {
          bestScore = score;
          bestTarget = { id, x: tx, z: tz, rotY: tRotY, code, isDecoy, dist, behindDot };
        }
      };

      for (const other of allPlayers) {
        if (other.id === bot.id || !other.alive) continue;
        considerCandidate(other.id, other.x, other.z, other.rotY, other.backCode, false);
      }
      for (const d of this.decoys) {
        if (d.ownerId === bot.id || d.expiresAt <= now) continue;
        considerCandidate(d.id, d.x, d.z, d.rotY, d.fakeCode, true);
      }

      if (bestTarget !== null) {
        const target: Candidate = bestTarget;
        const angleToTarget = Math.atan2(-(target.x - bot.x), -(target.z - bot.z));
        const delta = this.steerBotTurn(bot, brain, angleToTarget, 4.8, 7.6, dt);

        // Can the bot read the target's back plate? (In Tutorial Final 1v1, decoys reliably bait the bot)
        const canReadBack =
          (target.behindDot < -0.4 || (this.tutorialMode && target.isDecoy && target.behindDot < 0.45)) &&
          target.dist <= 13.5 &&
          Math.abs(delta) < 0.55;

        if (canReadBack) {
          if (brain.targetId !== target.id) {
            brain.targetId = target.id;
            brain.targetIsDecoy = target.isDecoy;
            brain.readProgressMs = 0;
            brain.readRequiredMs = this.tutorialMode
              ? target.isDecoy
                ? 1150
                : 2950 + Math.random() * 550
              : 1750 + Math.random() * 750;
          } else {
            brain.readProgressMs += dt * 1000;
          }

          // Track smoothly at ideal reading distance (~5.5 units) with gentle human footwork
          if (target.dist > 6.4) {
            const { fx, fz } = forwardFromRotY(bot.rotY);
            const weave = Math.sin(now * 0.0024 + brain.curvePhase) * 0.22;
            const approachX = fx - fz * weave;
            const approachZ = fz + fx * weave;
            const mag = Math.hypot(approachX, approachZ) || 1;
            const trackSpeed =
              Math.min(4.85, 2.8 + (target.dist - 6.4) * 0.65) * (this.tutorialMode ? 0.82 : 1.0);
            this.steerBotVelocity(
              bot,
              brain,
              (approachX / mag) * trackSpeed,
              (approachZ / mag) * trackSpeed,
              6.5,
              dt,
            );
          } else {
            // Smoothly decelerate into a steady reading stance
            this.steerBotVelocity(bot, brain, 0, 0, 7.0, dt);
          }

          if (brain.readProgressMs >= brain.readRequiredMs) {
            brain.readProgressMs = 0;
            brain.targetId = null;
            this.submitCode(bot.id, target.code, now);
          }
          continue;
        }

        // Target is facing bot -> try to flank around in an organic curved arc or deploy Decoy!
        brain.readProgressMs = Math.max(0, brain.readProgressMs - dt * 900);
        if (!this.tutorialMode && bot.decoyReadyAt <= now && target.dist < 11 && Math.random() < 0.015) {
          this.useDecoy(bot.id, now);
        }

        if (now > brain.strafeSwitchAt) {
          brain.strafeDir = -brain.strafeDir;
          brain.strafeSwitchAt = now + 1500 + Math.random() * 1500;
        }

        // Smooth curved lateral flank arc instead of robotic straight-line zig-zag
        const { fx, fz } = forwardFromRotY(angleToTarget);
        const arcPulse = 0.85 + Math.sin(now * 0.0022 + brain.curvePhase) * 0.2;
        const radialWeight = target.dist > 7.2 ? 0.52 : target.dist < 4.2 ? -0.28 : 0.08;
        const flankX = -fz * brain.strafeDir * arcPulse + fx * radialWeight;
        const flankZ = fx * brain.strafeDir * arcPulse + fz * radialWeight;
        const mag = Math.hypot(flankX, flankZ) || 1;
        const flankSpeed =
          (4.75 + Math.sin(now * 0.0019 + brain.curvePhase) * 0.28) *
          (this.tutorialMode ? 0.82 : 1.0);
        const moveRes = this.steerBotVelocity(
          bot,
          brain,
          (flankX / mag) * flankSpeed,
          (flankZ / mag) * flankSpeed,
          6.0,
          dt,
        );
        if (moveRes.collided) {
          brain.strafeDir = -brain.strafeDir;
          brain.strafeSwitchAt = now + 900 + Math.random() * 900;
        }
        continue;
      }

      // 5. Stealth Patrol & Wall-Hugging behavior with smooth acceleration, gentle curves & corner glances
      brain.readProgressMs = 0;
      brain.targetId = null;
      const waypoints = getActivePatrolWaypoints();
      const wp = waypoints[brain.waypointIdx % waypoints.length];
      const dx = wp.x - bot.x;
      const dz = wp.z - bot.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 1.25) {
        // Smooth deceleration to a natural stop at waypoint
        this.steerBotVelocity(bot, brain, 0, 0, 7.5, dt);

        if (now < brain.pauseUntil) {
          // Wall-hug corner watch: scan left/right smoothly while keeping back to wall
          const baseRot = wp.wallHugRotY ?? bot.rotY;
          const scanTarget = normalizeAngle(baseRot + Math.sin(now * 0.0021 + brain.curvePhase) * 0.58);
          this.steerBotTurn(bot, brain, scanTarget, 2.5, 4.8, dt);
        } else {
          // Pick next connected waypoint with preference for LOS neighbors
          const candidates: number[] = [];
          for (let i = 0; i < waypoints.length; i++) {
            if (i === brain.waypointIdx) continue;
            const c = waypoints[i];
            if (hasWallLineOfSight(bot.x, bot.z, c.x, c.z)) {
              candidates.push(i);
            }
          }
          brain.waypointIdx =
            candidates.length > 0
              ? candidates[Math.floor(Math.random() * candidates.length)]
              : Math.floor(Math.random() * waypoints.length);
          brain.pauseUntil = now + (waypoints[brain.waypointIdx].wallHugRotY !== undefined ? 1300 : 380);
          brain.curveDir = Math.random() < 0.5 ? -1 : 1;
        }
      } else {
        // Occasional brief human-like corner-check hesitation while patrolling open lanes
        if (now >= brain.nextMicroPauseAt && dist > 3.2) {
          brain.microPauseUntil = now + 280 + Math.random() * 260;
          brain.nextMicroPauseAt = now + 6500 + Math.random() * 5500;
          brain.glanceOffset = (Math.random() < 0.5 ? -1 : 1) * (0.28 + Math.random() * 0.22);
          brain.glanceUntil = brain.microPauseUntil + 220;
        }

        if (now < brain.microPauseUntil) {
          const baseAngle = Math.atan2(-dx, -dz);
          this.steerBotTurn(bot, brain, normalizeAngle(baseAngle + brain.glanceOffset), 3.2, 5.5, dt);
          this.steerBotVelocity(bot, brain, 0, 0, 8.0, dt);
          continue;
        }

        // Subtle periodic glances left/right while jogging corridors
        if (now >= brain.nextGlanceAt) {
          brain.glanceOffset = (Math.random() < 0.5 ? -1 : 1) * (0.18 + Math.random() * 0.16);
          brain.glanceUntil = now + 550 + Math.random() * 450;
          brain.nextGlanceAt = now + 2600 + Math.random() * 2800;
        }
        const activeGlance = now < brain.glanceUntil ? brain.glanceOffset : 0;

        // Gentle curved approach arc that tapers cleanly to zero near the waypoint
        const dirX = dx / dist;
        const dirZ = dz / dist;
        const perpX = -dirZ;
        const perpZ = dirX;
        const curveWeight =
          Math.min(0.28, Math.max(0, (dist - 2.2) * 0.06)) *
          Math.sin(now * 0.0014 + brain.curvePhase) *
          brain.curveDir;
        const steerX = dirX + perpX * curveWeight;
        const steerZ = dirZ + perpZ * curveWeight;
        const steerMag = Math.hypot(steerX, steerZ) || 1;
        const moveDirX = steerX / steerMag;
        const moveDirZ = steerZ / steerMag;

        const travelAngle = Math.atan2(-moveDirX, -moveDirZ);
        const lookAngle = normalizeAngle(travelAngle + activeGlance);
        const turnDelta = this.steerBotTurn(bot, brain, lookAngle, 4.1, 6.2, dt);

        // Natural patrol speed variation + gentle deceleration before sharp turns or arrival
        const paceVariation =
          (4.45 + Math.sin(now * 0.0012 + brain.curvePhase) * 0.28) *
          (this.tutorialMode ? 0.82 : 1.0);
        const arrivalScale = Math.min(1, Math.max(0.45, dist / 2.6));
        const turnSlowdown = Math.max(0.55, 1 - Math.abs(turnDelta) * 0.28);
        const targetSpeed = paceVariation * arrivalScale * turnSlowdown;

        const moveRes = this.steerBotVelocity(
          bot,
          brain,
          moveDirX * targetSpeed,
          moveDirZ * targetSpeed,
          5.8,
          dt,
        );

        if (moveRes.collided) {
          brain.curveDir = -brain.curveDir;
          brain.waypointIdx = (brain.waypointIdx + 1 + Math.floor(Math.random() * 5)) % waypoints.length;
        }
      }
    }
  }

  private canViewerReadBackCode(
    viewer: InternalPlayer,
    targetId: string,
    tx: number,
    tz: number,
    tRotY: number,
    now: number,
  ): boolean {
    if (!viewer.alive) return false;
    const dx = viewer.x - tx;
    const dz = viewer.z - tz;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.01) return false;

    const pairKey = `${viewer.id}:${targetId}`;
    const perpX = -dz / dist;
    const perpZ = dx / dist;
    const hasClearWallLos =
      hasWallLineOfSight(viewer.x, viewer.z, tx, tz, this.mapId) ||
      hasWallLineOfSight(viewer.x, viewer.z, tx + perpX * 0.35, tz + perpZ * 0.35, this.mapId) ||
      hasWallLineOfSight(viewer.x, viewer.z, tx - perpX * 0.35, tz - perpZ * 0.35, this.mapId);

    if (!hasClearWallLos || isOccludedBySmoke(viewer.x, viewer.z, tx, tz, this.smokes, now)) {
      this.lastReadableMap.delete(pairKey);
      return false;
    }

    // Generous rear/side-rear hemisphere arc with 450ms turn latency grace
    const { fx, fz } = forwardFromRotY(tRotY);
    const forwardDot = (dx / dist) * fx + (dz / dist) * fz;
    if (forwardDot <= 0.35) {
      this.lastReadableMap.set(pairKey, now);
      return true;
    }

    const lastSeen = this.lastReadableMap.get(pairKey);
    return lastSeen !== undefined && now - lastSeen <= 450;
  }

  getSnapshot(now = Date.now(), viewerId?: string): RoomSnapshot {
    const maskForViewer = viewerId !== undefined && this.phase === 'playing';
    const viewer = maskForViewer ? this.players.get(viewerId) ?? null : null;

    const players: PlayerSnapshot[] = [];
    for (const p of this.players.values()) {
      let visibleBackCode = p.backCode;
      if (maskForViewer && p.id !== viewerId) {
        const readable =
          viewer !== null &&
          p.alive &&
          this.canViewerReadBackCode(viewer, p.id, p.x, p.z, p.rotY, now);
        if (!readable) {
          visibleBackCode = '?????';
        }
      }

      players.push({
        id: p.id,
        name: p.name,
        isBot: p.isBot,
        color: p.color,
        avatarConfig: p.avatarConfig,
        x: p.x,
        y: p.y,
        z: p.z,
        rotY: p.rotY,
        backCode: visibleBackCode,
        score: p.score,
        deaths: p.deaths,
        alive: p.alive,
        respawnAt: p.respawnAt,
        stunnedUntil: p.stunnedUntil,
        dashReadyAt: p.dashReadyAt,
        decoyReadyAt: p.decoyReadyAt,
        smokeReadyAt: p.smokeReadyAt,
        punchReadyAt: p.punchReadyAt,
        knockbackUntil: p.knockbackUntil,
      });
    }

    const decoys: DecoySnapshot[] = this.decoys.map((d) => {
      let visibleFakeCode = d.fakeCode;
      if (maskForViewer) {
        const readable =
          viewer !== null &&
          viewer.alive &&
          (d.ownerId === viewerId ||
            this.canViewerReadBackCode(viewer, d.id, d.x, d.z, d.rotY, now));
        if (!readable) {
          visibleFakeCode = '?????';
        }
      }
      return {
        ...d,
        fakeCode: visibleFakeCode,
      };
    });

    return {
      code: this.code,
      mapId: this.mapId,
      nightMode: this.nightMode,
      phase: this.phase,
      hostId: this.hostId,
      fillWithBots: this.fillWithBots,
      serverTime: now,
      timeRemainingMs: this.timeRemainingMs,
      winnerId: this.winnerId,
      players,
      decoys,
      smokes: this.smokes.map((s) => ({ ...s })),
      killFeed: this.killFeed.map((k) => ({ ...k })),
      redZone: {
        active: this.redZoneActive,
        timeLeft: this.redZoneActive ? Math.max(0, (this.redZoneEndsAt - now) / 1000) : 0,
        taggedIds: Array.from(this.redZoneTaggedIds),
      },
    };
  }
}
