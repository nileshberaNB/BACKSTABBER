import {
  AGENT_COLORS,
  BOT_CALLSIGNS,
  PATROL_WAYPOINTS,
  SPAWN_POINTS,
  forwardFromRotY,
  generateFiveDigitCode,
  hasWallLineOfSight,
  isOccludedBySmoke,
  normalizeAngle,
  resolveArenaCollision,
  shortestAngleDelta,
} from './arena.ts';
import { GAME_CONSTANTS } from './types.ts';
import type {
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
}

interface InternalPlayer extends PlayerSnapshot {
  bot?: BotBrain;
}

export type EventSink = (event: GameEvent) => void;

export class RoomSimulation {
  code: string;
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
  private idCounter = 1;
  private onEvent: EventSink;

  constructor(code: string, onEvent: EventSink, initialFillWithBots = true) {
    this.code = code;
    this.onEvent = onEvent;
    this.fillWithBots = initialFillWithBots;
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

  private pickColor(): string {
    const used = new Set<string>();
    for (const p of this.players.values()) {
      used.add(p.color);
    }
    for (const color of AGENT_COLORS) {
      if (!used.has(color)) return color;
    }
    return AGENT_COLORS[this.players.size % AGENT_COLORS.length];
  }

  private pickSafeSpawn(excludeId?: string): { x: number; z: number; rotY: number } {
    let best = SPAWN_POINTS[0];
    let bestMinDist = -1;

    for (const sp of SPAWN_POINTS) {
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

  addHumanPlayer(id: string, rawName: string, now = Date.now()): InternalPlayer | null {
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

    const cleanName = rawName.trim().slice(0, 16) || `Agent ${humanCount + 1}`;
    const spawn = this.pickSafeSpawn();
    const player: InternalPlayer = {
      id,
      name: cleanName,
      isBot: false,
      color: this.pickColor(),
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
    };

    this.players.set(id, player);
    if (!this.hostId) {
      this.hostId = id;
    }

    if (this.phase === 'lobby') {
      this.syncLobbyBots(now);
    }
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
      const botPlayer: InternalPlayer = {
        id: botId,
        name: botName,
        isBot: true,
        color: this.pickColor(),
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
        bot: {
          waypointIdx: Math.floor(Math.random() * PATROL_WAYPOINTS.length),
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
        },
      };
      this.players.set(botId, botPlayer);
      existingBots.push(botPlayer);
      nameIdx++;
    }
  }

  startMatch(now = Date.now(), explicitBotCount?: number): void {
    if (explicitBotCount !== undefined) {
      this.fillWithBots = explicitBotCount > 0;
      this.syncLobbyBots(now, explicitBotCount);
    } else if (this.fillWithBots) {
      this.syncLobbyBots(now);
    }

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

    const usedCodes = new Set<string>();
    const spawnOrder = [...SPAWN_POINTS].sort(() => Math.random() - 0.5);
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
      p.backCode = generateFiveDigitCode(usedCodes);
      usedCodes.add(p.backCode);
      if (p.bot) {
        p.bot.waypointIdx = Math.floor(Math.random() * PATROL_WAYPOINTS.length);
        p.bot.pauseUntil = now + 400 + Math.random() * 600;
        p.bot.targetId = null;
        p.bot.readProgressMs = 0;
        p.bot.alertedUntil = 0;
        p.bot.turnReactionAt = 0;
        p.bot.threatAngle = null;
        p.bot.dashUntil = 0;
      }
    }
  }

  returnToLobby(now = Date.now()): void {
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
    this.syncLobbyBots(now);
  }

  updatePlayerTransform(
    playerId: string,
    x: number,
    y: number,
    z: number,
    rotY: number,
    now = Date.now(),
  ): void {
    if (this.phase !== 'playing') return;
    const player = this.players.get(playerId);
    if (!player || !player.alive) return;

    // Ignore position movement while stunned, allow slight look clamp
    if (player.stunnedUntil > now) {
      return;
    }

    if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(rotY)) {
      return;
    }

    // Anti-teleport sanity clamp per tick
    const maxStep = 4.5;
    const dx = x - player.x;
    const dz = z - player.z;
    const dist = Math.hypot(dx, dz);
    let nx = x;
    let nz = z;
    if (dist > maxStep) {
      nx = player.x + (dx / dist) * maxStep;
      nz = player.z + (dz / dist) * maxStep;
    }

    const resolved = resolveArenaCollision(nx, nz);
    player.x = resolved.x;
    player.y = Number.isFinite(y) ? Math.max(0, Math.min(0.5, y)) : 0;
    player.z = resolved.z;
    player.rotY = normalizeAngle(rotY);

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
    if (this.phase !== 'playing') return false;
    const player = this.players.get(playerId);
    if (!player || !player.alive || player.stunnedUntil > now) return false;
    if (player.dashReadyAt > now) return false;

    player.dashReadyAt = now + GAME_CONSTANTS.DASH_COOLDOWN_MS;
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
    if (this.phase !== 'playing') return false;
    const player = this.players.get(playerId);
    if (!player || !player.alive || player.stunnedUntil > now) return false;
    if (player.decoyReadyAt > now) return false;

    player.decoyReadyAt = now + GAME_CONSTANTS.DECOY_COOLDOWN_MS;
    const { fx, fz } = forwardFromRotY(player.rotY);
    const spawnPos = resolveArenaCollision(player.x + fx * 1.15, player.z + fz * 1.15);

    const decoy: DecoySnapshot = {
      id: this.nextId('decoy'),
      ownerId: player.id,
      color: player.color,
      x: spawnPos.x,
      y: 0,
      z: spawnPos.z,
      rotY: player.rotY,
      fakeCode: generateFiveDigitCode(this.collectActiveCodes()),
      expiresAt: now + GAME_CONSTANTS.DECOY_DURATION_MS,
    };
    this.decoys.push(decoy);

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
    if (this.phase !== 'playing') return false;
    const player = this.players.get(playerId);
    if (!player || !player.alive || player.stunnedUntil > now) return false;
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

  submitCode(playerId: string, rawCode: string, now = Date.now()): 'elimination' | 'decoy' | 'miss' | 'ignored' {
    if (this.phase !== 'playing') return 'ignored';
    const typer = this.players.get(playerId);
    if (!typer || !typer.alive || typer.stunnedUntil > now) return 'ignored';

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

        typer.score += 1;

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

        if (typer.score >= GAME_CONSTANTS.KILL_LIMIT) {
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

      typer.stunnedUntil = now + GAME_CONSTANTS.STUN_DURATION_MS;
      const owner = this.players.get(decoy.ownerId);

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
        x: decoy.x,
        y: 1.0,
        z: decoy.z,
      });
      return 'decoy';
    }

    // 3. No match -> trigger red flash & auto-clear
    this.onEvent({
      type: 'CODE_MISS',
      playerId: typer.id,
    });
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
    if (this.phase !== 'playing') return;

    const dt = Math.min(0.1, Math.max(0.005, dtSeconds));

    // Match timer
    this.timeRemainingMs = Math.max(0, this.matchEndsAt - now);
    if (this.timeRemainingMs <= 0) {
      this.finishMatch();
      return;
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
        p.backCode = generateFiveDigitCode(this.collectActiveCodes());
        if (p.bot) {
          p.bot.targetId = null;
          p.bot.readProgressMs = 0;
          p.bot.threatAngle = null;
        }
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

    // Check Red Zone activation schedule (45s, 90s, 135s elapsed)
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

  private tickBots(dt: number, now: number): void {
    const allPlayers = Array.from(this.players.values());

    for (const bot of allPlayers) {
      if (!bot.isBot || !bot.bot || !bot.alive) continue;
      if (bot.stunnedUntil > now) {
        bot.bot.readProgressMs = 0;
        continue;
      }

      const brain = bot.bot;
      const { fx: botFx, fz: botFz } = forwardFromRotY(bot.rotY);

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
          brain.turnReactionAt = now + 380 + Math.random() * 340;
          brain.threatAngle = angleToThreat;
        } else if (now >= brain.turnReactionAt) {
          brain.threatAngle = angleToThreat;
          brain.alertedUntil = now + 1100;
          brain.readProgressMs = 0;
          // Occasionally pop Smoke or Dash away to protect their back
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
      } else if (now > brain.alertedUntil) {
        brain.turnReactionAt = 0;
        brain.threatAngle = null;
      }

      // 2. Active Dash override
      if (now < brain.dashUntil) {
        const next = resolveArenaCollision(
          bot.x + brain.dashDirX * GAME_CONSTANTS.DASH_SPEED * 0.85 * dt,
          bot.z + brain.dashDirZ * GAME_CONSTANTS.DASH_SPEED * 0.85 * dt,
        );
        bot.x = next.x;
        bot.z = next.z;
        continue;
      }

      // 2b. Red Zone Priority: untagged bots sprint to (0, 0) to tap the zone, then resume normal flanking
      if (this.redZoneActive && !this.redZoneTaggedIds.has(bot.id)) {
        brain.readProgressMs = 0;
        brain.targetId = null;

        let goalX = 0;
        let goalZ = 0;
        if (!hasWallLineOfSight(bot.x, bot.z, 0, 0)) {
          // Route via best visible waypoint closest to center (e.g., cardinal lanes at +-11.5)
          let bestWpDist = Infinity;
          for (let i = 0; i < PATROL_WAYPOINTS.length; i++) {
            const wp = PATROL_WAYPOINTS[i];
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
        const delta = shortestAngleDelta(bot.rotY, targetAngle);
        bot.rotY = normalizeAngle(bot.rotY + Math.sign(delta) * Math.min(Math.abs(delta), 6.5 * dt));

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
        const next = resolveArenaCollision(
          bot.x + (dx / dist) * sprintSpeed * dt,
          bot.z + (dz / dist) * sprintSpeed * dt,
        );
        bot.x = next.x;
        bot.z = next.z;
        continue;
      }

      // 3. If alerted by a rear threat, spin to face them & backpedal toward wall cover
      if (brain.threatAngle !== null && now < brain.alertedUntil) {
        const delta = shortestAngleDelta(bot.rotY, brain.threatAngle);
        bot.rotY = normalizeAngle(bot.rotY + Math.sign(delta) * Math.min(Math.abs(delta), 6.2 * dt));
        const { fx, fz } = forwardFromRotY(bot.rotY);
        const strafeX = -fz * brain.strafeDir * 0.7 - fx * 0.55;
        const strafeZ = fx * brain.strafeDir * 0.7 - fz * 0.55;
        const mag = Math.hypot(strafeX, strafeZ) || 1;
        const next = resolveArenaCollision(
          bot.x + (strafeX / mag) * 4.4 * dt,
          bot.z + (strafeZ / mag) * 4.4 * dt,
        );
        bot.x = next.x;
        bot.z = next.z;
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

        // Prefer targets whose back is exposed and close
        const score = (behindDot < -0.35 ? 25 : 0) - dist + (isDecoy ? 4 : 0);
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
        const delta = shortestAngleDelta(bot.rotY, angleToTarget);
        bot.rotY = normalizeAngle(bot.rotY + Math.sign(delta) * Math.min(Math.abs(delta), 4.6 * dt));

        // Can the bot read the target's back plate?
        const canReadBack =
          target.behindDot < -0.4 &&
          target.dist <= 13.5 &&
          Math.abs(delta) < 0.55;

        if (canReadBack) {
          if (brain.targetId !== target.id) {
            brain.targetId = target.id;
            brain.targetIsDecoy = target.isDecoy;
            brain.readProgressMs = 0;
            brain.readRequiredMs = 1750 + Math.random() * 750;
          } else {
            brain.readProgressMs += dt * 1000;
          }

          // Track smoothly at ideal reading distance (~5.5 units)
          if (target.dist > 6.5) {
            const { fx, fz } = forwardFromRotY(bot.rotY);
            const next = resolveArenaCollision(bot.x + fx * 4.8 * dt, bot.z + fz * 4.8 * dt);
            bot.x = next.x;
            bot.z = next.z;
          }

          if (brain.readProgressMs >= brain.readRequiredMs) {
            brain.readProgressMs = 0;
            brain.targetId = null;
            this.submitCode(bot.id, target.code, now);
          }
          continue;
        }

        // Target is facing bot -> try to flank around or deploy Decoy!
        brain.readProgressMs = Math.max(0, brain.readProgressMs - dt * 900);
        if (bot.decoyReadyAt <= now && target.dist < 11 && Math.random() < 0.015) {
          this.useDecoy(bot.id, now);
        }

        if (now > brain.strafeSwitchAt) {
          brain.strafeDir = -brain.strafeDir;
          brain.strafeSwitchAt = now + 1400 + Math.random() * 1400;
        }

        // Move laterally to flank behind the target
        const { fx, fz } = forwardFromRotY(angleToTarget);
        const flankX = -fz * brain.strafeDir * 0.85 + fx * (target.dist > 7 ? 0.55 : -0.15);
        const flankZ = fx * brain.strafeDir * 0.85 + fz * (target.dist > 7 ? 0.55 : -0.15);
        const mag = Math.hypot(flankX, flankZ) || 1;
        const next = resolveArenaCollision(
          bot.x + (flankX / mag) * 4.9 * dt,
          bot.z + (flankZ / mag) * 4.9 * dt,
        );
        bot.x = next.x;
        bot.z = next.z;
        if (next.collided) {
          brain.strafeDir = -brain.strafeDir;
        }
        continue;
      }

      // 5. Stealth Patrol & Wall-Hugging behavior
      brain.readProgressMs = 0;
      brain.targetId = null;
      const wp = PATROL_WAYPOINTS[brain.waypointIdx % PATROL_WAYPOINTS.length];
      const dx = wp.x - bot.x;
      const dz = wp.z - bot.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 1.1) {
        if (now < brain.pauseUntil) {
          // Wall-hug corner watch: scan left/right while keeping back to wall
          const baseRot = wp.wallHugRotY ?? bot.rotY;
          const scanTarget = normalizeAngle(baseRot + Math.sin(now * 0.0022) * 0.55);
          const dRot = shortestAngleDelta(bot.rotY, scanTarget);
          bot.rotY = normalizeAngle(bot.rotY + Math.sign(dRot) * Math.min(Math.abs(dRot), 2.4 * dt));
        } else {
          // Pick next connected waypoint with preference for LOS neighbors
          const candidates: number[] = [];
          for (let i = 0; i < PATROL_WAYPOINTS.length; i++) {
            if (i === brain.waypointIdx) continue;
            const c = PATROL_WAYPOINTS[i];
            if (hasWallLineOfSight(bot.x, bot.z, c.x, c.z)) {
              candidates.push(i);
            }
          }
          brain.waypointIdx =
            candidates.length > 0
              ? candidates[Math.floor(Math.random() * candidates.length)]
              : Math.floor(Math.random() * PATROL_WAYPOINTS.length);
          brain.pauseUntil = now + (PATROL_WAYPOINTS[brain.waypointIdx].wallHugRotY !== undefined ? 1300 : 350);
        }
      } else {
        const targetAngle = Math.atan2(-dx, -dz);
        const delta = shortestAngleDelta(bot.rotY, targetAngle);
        bot.rotY = normalizeAngle(bot.rotY + Math.sign(delta) * Math.min(Math.abs(delta), 3.8 * dt));

        const speed = 4.55;
        const nx = bot.x + (dx / dist) * speed * dt;
        const nz = bot.z + (dz / dist) * speed * dt;
        const next = resolveArenaCollision(nx, nz);
        bot.x = next.x;
        bot.z = next.z;

        if (next.collided) {
          // Pick an unobstructed waypoint immediately
          brain.waypointIdx = (brain.waypointIdx + 1 + Math.floor(Math.random() * 5)) % PATROL_WAYPOINTS.length;
        }
      }
    }
  }

  getSnapshot(now = Date.now()): RoomSnapshot {
    const players: PlayerSnapshot[] = [];
    for (const p of this.players.values()) {
      players.push({
        id: p.id,
        name: p.name,
        isBot: p.isBot,
        color: p.color,
        x: p.x,
        y: p.y,
        z: p.z,
        rotY: p.rotY,
        backCode: p.backCode,
        score: p.score,
        deaths: p.deaths,
        alive: p.alive,
        respawnAt: p.respawnAt,
        stunnedUntil: p.stunnedUntil,
        dashReadyAt: p.dashReadyAt,
        decoyReadyAt: p.decoyReadyAt,
        smokeReadyAt: p.smokeReadyAt,
      });
    }

    return {
      code: this.code,
      phase: this.phase,
      hostId: this.hostId,
      fillWithBots: this.fillWithBots,
      serverTime: now,
      timeRemainingMs: this.timeRemainingMs,
      winnerId: this.winnerId,
      players,
      decoys: this.decoys.map((d) => ({ ...d })),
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
