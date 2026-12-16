import type { ArenaMapId } from '../game/maps/types.ts';
import { GAME_CONSTANTS } from './types.ts';
import type { SmokeSnapshot } from './types.ts';

export interface WallBox {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
  accent: 'cyan' | 'magenta';
  kind: 'perimeter' | 'pillar' | 'cover' | 'corridor' | 'canal';
  blocksSight?: boolean;
}

export interface SpawnPoint {
  x: number;
  z: number;
  rotY: number;
}

export interface Waypoint {
  x: number;
  z: number;
  wallHugRotY?: number;
}

export const AGENT_COLORS = [
  '#06B6D4', // Electric Cyan
  '#EC4899', // Neon Magenta
  '#84CC16', // Cyber Lime
  '#F59E0B', // Tactical Amber
  '#A855F7', // Ultraviolet
  '#FB7185', // Coral Pulse
] as const;

export const BOT_CALLSIGNS = [
  'VEX-01',
  'NYX-04',
  'KAI-07',
  'ZERO-9',
  'LYRA-2',
] as const;

const H = GAME_CONSTANTS.WALL_HEIGHT;
const A = GAME_CONSTANTS.ARENA_HALF;

export const ARENA_WALLS: WallBox[] = [
  // Perimeter walls (arena interior is [-22, 22] on X and Z)
  { id: 'perim-n', minX: -A - 1, maxX: A + 1, minZ: -A - 1, maxZ: -A, height: H + 1.2, accent: 'cyan', kind: 'perimeter' },
  { id: 'perim-s', minX: -A - 1, maxX: A + 1, minZ: A, maxZ: A + 1, height: H + 1.2, accent: 'cyan', kind: 'perimeter' },
  { id: 'perim-w', minX: -A - 1, maxX: -A, minZ: -A, maxZ: A, height: H + 1.2, accent: 'magenta', kind: 'perimeter' },
  { id: 'perim-e', minX: A, maxX: A + 1, minZ: -A, maxZ: A, height: H + 1.2, accent: 'magenta', kind: 'perimeter' },

  // 4 Central tactical pillars
  { id: 'pillar-nw', minX: -6.5, maxX: -4.5, minZ: -6.5, maxZ: -4.5, height: H, accent: 'cyan', kind: 'pillar' },
  { id: 'pillar-ne', minX: 4.5, maxX: 6.5, minZ: -6.5, maxZ: -4.5, height: H, accent: 'magenta', kind: 'pillar' },
  { id: 'pillar-sw', minX: -6.5, maxX: -4.5, minZ: 4.5, maxZ: 6.5, height: H, accent: 'magenta', kind: 'pillar' },
  { id: 'pillar-se', minX: 4.5, maxX: 6.5, minZ: 4.5, maxZ: 6.5, height: H, accent: 'cyan', kind: 'pillar' },

  // 4 Symmetric L-shaped cover blocks (ideal for hugging walls to guard your back)
  // NW L-block
  { id: 'l-nw-h', minX: -14.5, maxX: -9.5, minZ: -12.5, maxZ: -11.3, height: 3.1, accent: 'cyan', kind: 'cover' },
  { id: 'l-nw-v', minX: -14.5, maxX: -13.3, minZ: -11.3, maxZ: -7.5, height: 3.1, accent: 'cyan', kind: 'cover' },
  // NE L-block
  { id: 'l-ne-h', minX: 9.5, maxX: 14.5, minZ: -12.5, maxZ: -11.3, height: 3.1, accent: 'magenta', kind: 'cover' },
  { id: 'l-ne-v', minX: 13.3, maxX: 14.5, minZ: -11.3, maxZ: -7.5, height: 3.1, accent: 'magenta', kind: 'cover' },
  // SW L-block
  { id: 'l-sw-h', minX: -14.5, maxX: -9.5, minZ: 11.3, maxZ: 12.5, height: 3.1, accent: 'magenta', kind: 'cover' },
  { id: 'l-sw-v', minX: -14.5, maxX: -13.3, minZ: 7.5, maxZ: 11.3, height: 3.1, accent: 'magenta', kind: 'cover' },
  // SE L-block
  { id: 'l-se-h', minX: 9.5, maxX: 14.5, minZ: 11.3, maxZ: 12.5, height: 3.1, accent: 'cyan', kind: 'cover' },
  { id: 'l-se-v', minX: 13.3, maxX: 14.5, minZ: 7.5, maxZ: 11.3, height: 3.1, accent: 'cyan', kind: 'cover' },

  // 4 Outer flanking corridor partitions
  { id: 'corr-n', minX: -5.5, maxX: 5.5, minZ: -17.5, maxZ: -16.5, height: 3.6, accent: 'cyan', kind: 'corridor' },
  { id: 'corr-s', minX: -5.5, maxX: 5.5, minZ: 16.5, maxZ: 17.5, height: 3.6, accent: 'cyan', kind: 'corridor' },
  { id: 'corr-w', minX: -17.5, maxX: -16.5, minZ: -5.5, maxZ: 5.5, height: 3.6, accent: 'magenta', kind: 'corridor' },
  { id: 'corr-e', minX: 16.5, maxX: 17.5, minZ: -5.5, maxZ: 5.5, height: 3.6, accent: 'magenta', kind: 'corridor' },
];

// All spawn points have clear space and face inward toward the arena
export const SPAWN_POINTS: SpawnPoint[] = [
  { x: 0, z: -19.7, rotY: Math.PI },
  { x: 0, z: 19.7, rotY: 0 },
  { x: -19.7, z: 0, rotY: -Math.PI / 2 },
  { x: 19.7, z: 0, rotY: Math.PI / 2 },
  { x: -19.2, z: -19.2, rotY: -Math.PI * 0.75 },
  { x: 19.2, z: -19.2, rotY: Math.PI * 0.75 },
  { x: -19.2, z: 19.2, rotY: -Math.PI * 0.25 },
  { x: 19.2, z: 19.2, rotY: Math.PI * 0.25 },
];

// Connected tactical waypoints including wall-hug cover pockets & flanking lanes
export const PATROL_WAYPOINTS: Waypoint[] = [
  { x: 0, z: 0 },
  { x: 0, z: -11.5 },
  { x: 0, z: 11.5 },
  { x: -11.5, z: 0 },
  { x: 11.5, z: 0 },
  // Interior wall-hug pockets inside the 4 L-blocks
  { x: -12.0, z: -9.8, wallHugRotY: -Math.PI * 0.75 },
  { x: 12.0, z: -9.8, wallHugRotY: Math.PI * 0.75 },
  { x: -12.0, z: 9.8, wallHugRotY: -Math.PI * 0.25 },
  { x: 12.0, z: 9.8, wallHugRotY: Math.PI * 0.25 },
  // Outer stealth flanking corridors
  { x: 0, z: -19.7, wallHugRotY: Math.PI },
  { x: 0, z: 19.7, wallHugRotY: 0 },
  { x: -19.7, z: 0, wallHugRotY: -Math.PI / 2 },
  { x: 19.7, z: 0, wallHugRotY: Math.PI / 2 },
  // Corner junctions
  { x: -18.5, z: -15.0 },
  { x: 18.5, z: -15.0 },
  { x: -18.5, z: 15.0 },
  { x: 18.5, z: 15.0 },
  { x: -9.0, z: -15.5 },
  { x: 9.0, z: -15.5 },
  { x: -9.0, z: 15.5 },
  { x: 9.0, z: 15.5 },
];

export const SUNKEN_OASIS_WALLS: WallBox[] = [
  // Perimeter sandstone walls (indices 0..3 matching Sports Yard)
  { id: 'perim-n', minX: -A - 1, maxX: A + 1, minZ: -A - 1, maxZ: -A, height: H + 1.2, accent: 'cyan', kind: 'perimeter' },
  { id: 'perim-s', minX: -A - 1, maxX: A + 1, minZ: A, maxZ: A + 1, height: H + 1.2, accent: 'cyan', kind: 'perimeter' },
  { id: 'perim-w', minX: -A - 1, maxX: -A, minZ: -A, maxZ: A, height: H + 1.2, accent: 'magenta', kind: 'perimeter' },
  { id: 'perim-e', minX: A, maxX: A + 1, minZ: -A, maxZ: A, height: H + 1.2, accent: 'magenta', kind: 'perimeter' },

  // 4 Inner sandstone plaza cover walls
  { id: 'oasis-inner-n', minX: -2.4, maxX: 2.4, minZ: -7.2, maxZ: -6.0, height: 2.8, accent: 'cyan', kind: 'cover' },
  { id: 'oasis-inner-s', minX: -2.4, maxX: 2.4, minZ: 6.0, maxZ: 7.2, height: 2.8, accent: 'cyan', kind: 'cover' },
  { id: 'oasis-inner-w', minX: -7.2, maxX: -6.0, minZ: -2.4, maxZ: 2.4, height: 2.8, accent: 'magenta', kind: 'cover' },
  { id: 'oasis-inner-e', minX: 6.0, maxX: 7.2, minZ: -2.4, maxZ: 2.4, height: 2.8, accent: 'magenta', kind: 'cover' },

  // 4 Mid-ring market stalls
  { id: 'oasis-stall-nw', minX: -11.2, maxX: -7.8, minZ: -10.8, maxZ: -8.6, height: 3.1, accent: 'cyan', kind: 'pillar' },
  { id: 'oasis-stall-ne', minX: 7.8, maxX: 11.2, minZ: -10.8, maxZ: -8.6, height: 3.1, accent: 'magenta', kind: 'pillar' },
  { id: 'oasis-stall-sw', minX: -11.2, maxX: -7.8, minZ: 8.6, maxZ: 10.8, height: 3.1, accent: 'magenta', kind: 'pillar' },
  { id: 'oasis-stall-se', minX: 7.8, maxX: 11.2, minZ: 8.6, maxZ: 10.8, height: 3.1, accent: 'cyan', kind: 'pillar' },

  // 12 Sunken canal water blockers (block movement, allow sightlines over water)
  { id: 'oasis-canal-nw-seg', minX: -15.2, maxX: -2.4, minZ: -17.6, maxZ: -15.2, height: 0.4, accent: 'cyan', kind: 'canal', blocksSight: false },
  { id: 'oasis-canal-ne-seg', minX: 2.4, maxX: 15.2, minZ: -17.6, maxZ: -15.2, height: 0.4, accent: 'cyan', kind: 'canal', blocksSight: false },
  { id: 'oasis-canal-sw-seg', minX: -15.2, maxX: -2.4, minZ: 15.2, maxZ: 17.6, height: 0.4, accent: 'cyan', kind: 'canal', blocksSight: false },
  { id: 'oasis-canal-se-seg', minX: 2.4, maxX: 15.2, minZ: 15.2, maxZ: 17.6, height: 0.4, accent: 'cyan', kind: 'canal', blocksSight: false },
  { id: 'oasis-canal-wn-seg', minX: -17.6, maxX: -15.2, minZ: -15.2, maxZ: -2.4, height: 0.4, accent: 'magenta', kind: 'canal', blocksSight: false },
  { id: 'oasis-canal-ws-seg', minX: -17.6, maxX: -15.2, minZ: 2.4, maxZ: 15.2, height: 0.4, accent: 'magenta', kind: 'canal', blocksSight: false },
  { id: 'oasis-canal-en-seg', minX: 15.2, maxX: 17.6, minZ: -15.2, maxZ: -2.4, height: 0.4, accent: 'magenta', kind: 'canal', blocksSight: false },
  { id: 'oasis-canal-es-seg', minX: 15.2, maxX: 17.6, minZ: 2.4, maxZ: 15.2, height: 0.4, accent: 'magenta', kind: 'canal', blocksSight: false },
  { id: 'oasis-canal-corner-nw', minX: -17.6, maxX: -15.2, minZ: -17.6, maxZ: -15.2, height: 0.4, accent: 'cyan', kind: 'canal', blocksSight: false },
  { id: 'oasis-canal-corner-ne', minX: 15.2, maxX: 17.6, minZ: -17.6, maxZ: -15.2, height: 0.4, accent: 'magenta', kind: 'canal', blocksSight: false },
  { id: 'oasis-canal-corner-sw', minX: -17.6, maxX: -15.2, minZ: 15.2, maxZ: 17.6, height: 0.4, accent: 'magenta', kind: 'canal', blocksSight: false },
  { id: 'oasis-canal-corner-se', minX: 15.2, maxX: 17.6, minZ: 15.2, maxZ: 17.6, height: 0.4, accent: 'cyan', kind: 'canal', blocksSight: false },
];

export const SUNKEN_OASIS_SPAWNS: SpawnPoint[] = [
  { x: 0, z: -19.8, rotY: Math.PI },
  { x: 0, z: 19.8, rotY: 0 },
  { x: -19.8, z: 0, rotY: -Math.PI / 2 },
  { x: 19.8, z: 0, rotY: Math.PI / 2 },
  { x: -19.5, z: -19.5, rotY: -Math.PI * 0.75 },
  { x: 19.5, z: -19.5, rotY: Math.PI * 0.75 },
  { x: -19.5, z: 19.5, rotY: -Math.PI * 0.25 },
  { x: 19.5, z: 19.5, rotY: Math.PI * 0.25 },
];

export const SUNKEN_OASIS_WAYPOINTS: Waypoint[] = [
  { x: 0, z: 0 },
  // Inner courtyard wall-hug pockets around central plaza
  { x: 0, z: -4.8, wallHugRotY: Math.PI },
  { x: 0, z: 4.8, wallHugRotY: 0 },
  { x: -4.8, z: 0, wallHugRotY: -Math.PI / 2 },
  { x: 4.8, z: 0, wallHugRotY: Math.PI / 2 },
  // Mid-courtyard avenues & flanking lanes
  { x: 0, z: -11.2 },
  { x: 0, z: 11.2 },
  { x: -11.2, z: 0 },
  { x: 11.2, z: 0 },
  { x: -5.2, z: -12.4 },
  { x: 5.2, z: -12.4 },
  { x: -5.2, z: 12.4 },
  { x: 5.2, z: 12.4 },
  { x: -12.8, z: -5.2 },
  { x: 12.8, z: -5.2 },
  { x: -12.8, z: 5.2 },
  { x: 12.8, z: 5.2 },
  // 4 bridge chokepoints
  { x: 0, z: -16.4 },
  { x: 0, z: 16.4 },
  { x: -16.4, z: 0 },
  { x: 16.4, z: 0 },
  // Outer promenade perimeter & corner junctions
  { x: 0, z: -19.8, wallHugRotY: Math.PI },
  { x: 0, z: 19.8, wallHugRotY: 0 },
  { x: -19.8, z: 0, wallHugRotY: -Math.PI / 2 },
  { x: 19.8, z: 0, wallHugRotY: Math.PI / 2 },
  { x: -19.5, z: -19.5 },
  { x: 19.5, z: -19.5 },
  { x: -19.5, z: 19.5 },
  { x: 19.5, z: 19.5 },
];

let activeArenaMap: ArenaMapId = 'sports_yard';

export function setActiveArenaMap(mapId: ArenaMapId): void {
  activeArenaMap = mapId;
}

export function getActiveArenaMap(): ArenaMapId {
  return activeArenaMap;
}

export function getActiveArenaWalls(): WallBox[] {
  return activeArenaMap === 'sunken_oasis' ? SUNKEN_OASIS_WALLS : ARENA_WALLS;
}

export function getActiveSpawnPoints(): SpawnPoint[] {
  return activeArenaMap === 'sunken_oasis' ? SUNKEN_OASIS_SPAWNS : SPAWN_POINTS;
}

export function getActivePatrolWaypoints(): Waypoint[] {
  return activeArenaMap === 'sunken_oasis' ? SUNKEN_OASIS_WAYPOINTS : PATROL_WAYPOINTS;
}

/**
 * Resolves circle vs AABB collisions across all arena walls with smooth wall sliding.
 */
export function resolveArenaCollision(
  x: number,
  z: number,
  radius: number = GAME_CONSTANTS.PLAYER_RADIUS,
): { x: number; z: number; collided: boolean } {
  const limit = GAME_CONSTANTS.ARENA_HALF - radius;
  let rx = Math.max(-limit, Math.min(limit, x));
  let rz = Math.max(-limit, Math.min(limit, z));
  let collided = rx !== x || rz !== z;

  const walls = getActiveArenaWalls();
  // Two solver passes ensure clean resolution in L-block corners
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 4; i < walls.length; i++) {
      const w = walls[i];
      const closestX = Math.max(w.minX, Math.min(rx, w.maxX));
      const closestZ = Math.max(w.minZ, Math.min(rz, w.maxZ));
      const dx = rx - closestX;
      const dz = rz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        collided = true;
        if (distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          const overlap = radius - dist;
          rx += (dx / dist) * overlap;
          rz += (dz / dist) * overlap;
        } else {
          // Center fell inside AABB; push out along shortest axis
          const penLeft = Math.abs(rx - w.minX);
          const penRight = Math.abs(w.maxX - rx);
          const penTop = Math.abs(rz - w.minZ);
          const penBottom = Math.abs(w.maxZ - rz);
          const minPen = Math.min(penLeft, penRight, penTop, penBottom);
          if (minPen === penLeft) rx = w.minX - radius;
          else if (minPen === penRight) rx = w.maxX + radius;
          else if (minPen === penTop) rz = w.minZ - radius;
          else rz = w.maxZ + radius;
        }
      }
    }
  }

  rx = Math.max(-limit, Math.min(limit, rx));
  rz = Math.max(-limit, Math.min(limit, rz));
  return { x: rx, z: rz, collided };
}

/**
 * Player-vs-player body separation disabled (no-op): players pass through each other's bodies cleanly.
 */
export function resolvePlayerSeparation(
  x: number,
  z: number,
  _others: Array<{ x: number; z: number }>,
  _minDist: number = GAME_CONSTANTS.PLAYER_RADIUS * 2.15,
): { x: number; z: number } {
  return { x, z };
}

function segmentIntersectsAABB(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
): boolean {
  const dx = x2 - x1;
  const dz = z2 - z1;
  let tmin = 0;
  let tmax = 1;

  if (Math.abs(dx) < 1e-8) {
    if (x1 < minX || x1 > maxX) return false;
  } else {
    let tx1 = (minX - x1) / dx;
    let tx2 = (maxX - x1) / dx;
    if (tx1 > tx2) {
      const tmp = tx1;
      tx1 = tx2;
      tx2 = tmp;
    }
    tmin = Math.max(tmin, tx1);
    tmax = Math.min(tmax, tx2);
    if (tmin > tmax) return false;
  }

  if (Math.abs(dz) < 1e-8) {
    if (z1 < minZ || z1 > maxZ) return false;
  } else {
    let tz1 = (minZ - z1) / dz;
    let tz2 = (maxZ - z1) / dz;
    if (tz1 > tz2) {
      const tmp = tz1;
      tz1 = tz2;
      tz2 = tmp;
    }
    tmin = Math.max(tmin, tz1);
    tmax = Math.min(tmax, tz2);
    if (tmin > tmax) return false;
  }

  return tmax >= 0 && tmin <= 1;
}

/**
 * Checks if two 2D points have unobstructed line-of-sight past all interior arena walls.
 */
export function hasWallLineOfSight(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
): boolean {
  const walls = getActiveArenaWalls();
  for (let i = 4; i < walls.length; i++) {
    const w = walls[i];
    if (w.blocksSight === false) continue;
    if (segmentIntersectsAABB(x1, z1, x2, z2, w.minX, w.maxX, w.minZ, w.maxZ)) {
      return false;
    }
  }
  return true;
}

/**
 * Checks whether any active smoke bomb cloud intersects the line of sight between two points.
 */
export function isOccludedBySmoke(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  smokes: SmokeSnapshot[],
  now: number,
): boolean {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const lenSq = dx * dx + dz * dz;

  for (let i = 0; i < smokes.length; i++) {
    const s = smokes[i];
    if (s.expiresAt <= now) continue;
    const age = (now - s.createdAt) / 1000;
    const expandFactor = Math.min(1, Math.max(0.35, age / 0.55));
    const r = GAME_CONSTANTS.SMOKE_RADIUS * expandFactor;

    let t = 0;
    if (lenSq > 1e-6) {
      t = Math.max(0, Math.min(1, ((s.x - x1) * dx + (s.z - z1) * dz) / lenSq));
    }
    const px = x1 + t * dx;
    const pz = z1 + t * dz;
    const distSq = (px - s.x) * (px - s.x) + (pz - s.z) * (pz - s.z);
    if (distSq <= r * r) {
      return true;
    }
  }
  return false;
}

/**
 * Generates a 5-digit numeric string (00000–99999) unique within the active set.
 */
export function generateFiveDigitCode(usedCodes: Set<string>): string {
  for (let attempt = 0; attempt < 50; attempt++) {
    const num = Math.floor(Math.random() * 100000);
    const code = String(num).padStart(5, '0');
    if (!usedCodes.has(code)) {
      return code;
    }
  }
  return String(Math.floor(Math.random() * 100000)).padStart(5, '0');
}

export function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function shortestAngleDelta(from: number, to: number): number {
  return normalizeAngle(to - from);
}

/**
 * Forward direction vector for rotY matching Three.js camera (-Z is forward at rotY = 0).
 */
export function forwardFromRotY(rotY: number): { fx: number; fz: number } {
  return {
    fx: -Math.sin(rotY),
    fz: -Math.cos(rotY),
  };
}

/**
 * Checks whether any arena wall (including perimeter fence walls 0..3 and interior pillars/L-blocks/corridors)
 * lies close behind the player's back, returning the combined outward wall normal.
 */
export function getWallBehindPlayer(
  x: number,
  z: number,
  rotY: number,
  maxDist: number = GAME_CONSTANTS.PUNCH_WALL_DIST,
): { nearWall: boolean; normalX: number; normalZ: number } {
  const { fx, fz } = forwardFromRotY(rotY);
  const backX = -fx;
  const backZ = -fz;

  let sumNx = 0;
  let sumNz = 0;
  let matched = false;

  const walls = getActiveArenaWalls();
  for (let i = 0; i < walls.length; i++) {
    const w = walls[i];
    if (w.blocksSight === false) continue;
    const cx = Math.max(w.minX, Math.min(x, w.maxX));
    const cz = Math.max(w.minZ, Math.min(z, w.maxZ));
    const toWallX = cx - x;
    const toWallZ = cz - z;
    const dist = Math.hypot(toWallX, toWallZ);

    if (dist <= maxDist) {
      const nx = dist > 1e-4 ? -toWallX / dist : -backX;
      const nz = dist > 1e-4 ? -toWallZ / dist : -backZ;
      const backDot = -nx * backX + -nz * backZ;
      if (backDot > 0.25) {
        sumNx += nx;
        sumNz += nz;
        matched = true;
      }
    }
  }

  const len = Math.hypot(sumNx, sumNz);
  if (matched && len > 1e-4) {
    return { nearWall: true, normalX: sumNx / len, normalZ: sumNz / len };
  }
  return { nearWall: false, normalX: 0, normalZ: 0 };
}

/**
 * Evaluates whether attacker can trigger a contextual side-flank "Punch to displace" on a wall-camping target.
 * Strictly rejects face-to-face and directly-behind approaches, and computes an open-lane knockback vector
 * plus matching hook hand (-1 = left hand punching right, 1 = right hand punching left).
 */
export function evaluatePunchTarget(
  attacker: { x: number; z: number; rotY: number },
  target: { x: number; z: number; rotY: number },
): { dirX: number; dirZ: number; hookHand: -1 | 1 } | null {
  if (!GAME_CONSTANTS.ENABLE_PUNCH_DISPLACE) return null;

  const dx = target.x - attacker.x;
  const dz = target.z - attacker.z;
  const dist = Math.hypot(dx, dz);
  if (dist <= 0.1 || dist > GAME_CONSTANTS.PUNCH_RANGE) return null;

  if (!hasWallLineOfSight(attacker.x, attacker.z, target.x, target.z)) return null;

  const attackerFwd = forwardFromRotY(attacker.rotY);
  const dirToTargetX = dx / dist;
  const dirToTargetZ = dz / dist;
  if (attackerFwd.fx * dirToTargetX + attackerFwd.fz * dirToTargetZ <= 0.5) return null;

  const wallInfo = getWallBehindPlayer(target.x, target.z, target.rotY);
  if (!wallInfo.nearWall) return null;

  // Strict side-flank check: reject face-to-face (> 0.52) and directly behind (< -0.58)
  const targetFwd = forwardFromRotY(target.rotY);
  const dirTargetToAttackerX = -dirToTargetX;
  const dirTargetToAttackerZ = -dirToTargetZ;
  const frontDot = targetFwd.fx * dirTargetToAttackerX + targetFwd.fz * dirTargetToAttackerZ;
  if (frontDot > 0.52 || frontDot < -0.58) return null;

  // Attacker's screen-right unit vector & target's right unit vector
  const attRx = -attackerFwd.fz;
  const attRz = attackerFwd.fx;
  const targetRx = -targetFwd.fz;
  const targetRz = targetFwd.fx;

  const limit = GAME_CONSTANTS.ARENA_HALF - GAME_CONSTANTS.PLAYER_RADIUS;
  const isLaneOpen = (px: number, pz: number): boolean => {
    if (Math.abs(px) >= limit || Math.abs(pz) >= limit) return false;
    return hasWallLineOfSight(target.x, target.z, px, pz);
  };

  const rightOpen = isLaneOpen(target.x + attRx * 2.2, target.z + attRz * 2.2);
  const leftOpen = isLaneOpen(target.x - attRx * 2.2, target.z - attRz * 2.2);
  const wallSideDot = wallInfo.normalX * attRx + wallInfo.normalZ * attRz;

  let launchSign: -1 | 1;
  let hookHand: -1 | 1;

  if (rightOpen && !leftOpen) {
    // Open lane to attacker's right -> swing LEFT hand (-1) to launch RIGHT (+1)
    launchSign = 1;
    hookHand = -1;
  } else if (leftOpen && !rightOpen) {
    // Open lane to attacker's left -> swing RIGHT hand (1) to launch LEFT (-1)
    launchSign = -1;
    hookHand = 1;
  } else if (Math.abs(wallSideDot) > 0.2) {
    // Open straight wall / pillar: launch toward the side away from the wall normal
    launchSign = wallSideDot >= 0 ? 1 : -1;
    hookHand = launchSign === 1 ? -1 : 1;
  } else {
    // Straight flank fallback: use which side of target the attacker stands on
    const sideDot = targetRx * dirTargetToAttackerX + targetRz * dirTargetToAttackerZ;
    if (sideDot < 0) {
      hookHand = -1;
      launchSign = 1;
    } else {
      hookHand = 1;
      launchSign = -1;
    }
  }

  // Blend open-lane sideways direction (0.80) with subtle outward push off the wall normal (0.35)
  const rawX = attRx * launchSign * 0.8 + wallInfo.normalX * 0.35;
  const rawZ = attRz * launchSign * 0.8 + wallInfo.normalZ * 0.35;
  const rawLen = Math.hypot(rawX, rawZ);
  const dirX = rawLen > 1e-4 ? rawX / rawLen : attRx * launchSign;
  const dirZ = rawLen > 1e-4 ? rawZ / rawLen : attRz * launchSign;

  return { dirX, dirZ, hookHand };
}
