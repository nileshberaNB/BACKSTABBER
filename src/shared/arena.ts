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

export interface AvatarColorOption {
  color: string;
  label: string;
}

export const AVATAR_COLOR_OPTIONS: readonly AvatarColorOption[] = [
  { color: '#06B6D4', label: 'Cyan' },
  { color: '#EC4899', label: 'Hot Pink' },
  { color: '#84CC16', label: 'Lime Green' },
  { color: '#F59E0B', label: 'Amber Gold' },
  { color: '#A855F7', label: 'Violet' },
  { color: '#FB7185', label: 'Coral' },
  { color: '#EF4444', label: 'Crimson Red' },
  { color: '#334155', label: 'Stealth Slate' },
] as const;

export const AGENT_COLORS: readonly string[] = AVATAR_COLOR_OPTIONS.map((opt) => opt.color);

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

export const SUNKEN_OASIS_RADIUS = 20.22;
export const SUNKEN_OASIS_MOSAIC_RADIUS = 6.2;

export interface OasisArcWall {
  id: string;
  radius: number;
  thickness: number;
  height: number;
  startAngle: number;
  endAngle: number;
  accent: 'cyan' | 'magenta';
  kind: 'cover' | 'pillar';
}

export interface OasisOrientedBox {
  id: string;
  cx: number;
  cz: number;
  ux: number;
  uz: number;
  halfU: number;
  halfV: number;
  blocksSight: boolean;
}

export interface OasisCircleCollider {
  id: string;
  cx: number;
  cz: number;
  radius: number;
  blocksSight: boolean;
}

const degToRad = (deg: number): number => (deg * Math.PI) / 180;

export const SUNKEN_OASIS_ARCS: OasisArcWall[] = [
  // 4 Inner curved sandstone cover walls (r = 7.0, thickness = 1.15, height = 2.55, span 38 deg)
  {
    id: 'oasis-inner-e',
    radius: 7.0,
    thickness: 1.15,
    height: 2.55,
    startAngle: -degToRad(19),
    endAngle: degToRad(19),
    accent: 'cyan',
    kind: 'cover',
  },
  {
    id: 'oasis-inner-s',
    radius: 7.0,
    thickness: 1.15,
    height: 2.55,
    startAngle: Math.PI / 2 - degToRad(19),
    endAngle: Math.PI / 2 + degToRad(19),
    accent: 'magenta',
    kind: 'cover',
  },
  {
    id: 'oasis-inner-w',
    radius: 7.0,
    thickness: 1.15,
    height: 2.55,
    startAngle: Math.PI - degToRad(19),
    endAngle: Math.PI + degToRad(19),
    accent: 'cyan',
    kind: 'cover',
  },
  {
    id: 'oasis-inner-n',
    radius: 7.0,
    thickness: 1.15,
    height: 2.55,
    startAngle: (3 * Math.PI) / 2 - degToRad(19),
    endAngle: (3 * Math.PI) / 2 + degToRad(19),
    accent: 'magenta',
    kind: 'cover',
  },

  // 4 Outer curved market walls (r = 13.8, thickness = 1.25, height = 2.85, span 34 deg)
  {
    id: 'oasis-market-se',
    radius: 13.8,
    thickness: 1.25,
    height: 2.85,
    startAngle: Math.PI / 4 - degToRad(17),
    endAngle: Math.PI / 4 + degToRad(17),
    accent: 'cyan',
    kind: 'pillar',
  },
  {
    id: 'oasis-market-sw',
    radius: 13.8,
    thickness: 1.25,
    height: 2.85,
    startAngle: (3 * Math.PI) / 4 - degToRad(17),
    endAngle: (3 * Math.PI) / 4 + degToRad(17),
    accent: 'magenta',
    kind: 'pillar',
  },
  {
    id: 'oasis-market-nw',
    radius: 13.8,
    thickness: 1.25,
    height: 2.85,
    startAngle: (5 * Math.PI) / 4 - degToRad(17),
    endAngle: (5 * Math.PI) / 4 + degToRad(17),
    accent: 'cyan',
    kind: 'pillar',
  },
  {
    id: 'oasis-market-ne',
    radius: 13.8,
    thickness: 1.25,
    height: 2.85,
    startAngle: (7 * Math.PI) / 4 - degToRad(17),
    endAngle: (7 * Math.PI) / 4 + degToRad(17),
    accent: 'magenta',
    kind: 'pillar',
  },
];

interface ArcGeometryMeta {
  id: string;
  rIn: number;
  rOut: number;
  midA: number;
  halfSpan: number;
  startA: number;
  endA: number;
}

const SUNKEN_OASIS_ARC_META: ArcGeometryMeta[] = SUNKEN_OASIS_ARCS.map((arc) => {
  let endA = arc.endAngle;
  if (endA < arc.startAngle) endA += Math.PI * 2;
  return {
    id: arc.id,
    rIn: arc.radius - arc.thickness * 0.5,
    rOut: arc.radius + arc.thickness * 0.5,
    midA: (arc.startAngle + endA) * 0.5,
    halfSpan: (endA - arc.startAngle) * 0.5,
    startA: arc.startAngle,
    endA,
  };
});

// Exact oriented boxes matching the 16 protruding end piers (pierW = thickness + 0.34, depth = 0.78, plinth = +0.16 x 0.94)
// plus the 4 market stall crate/jar clusters tucked against the inner face of outer market walls
const SUNKEN_OASIS_OBBS: OasisOrientedBox[] = (() => {
  const obbs: OasisOrientedBox[] = [];
  for (const arc of SUNKEN_OASIS_ARCS) {
    const pierW = arc.thickness + 0.34;
    const halfU = pierW * 0.5 + 0.04;
    const halfV = 0.43;
    for (const [suffix, endA] of [
      ['start', arc.startAngle] as const,
      ['end', arc.endAngle] as const,
    ]) {
      obbs.push({
        id: `${arc.id}-pier-${suffix}`,
        cx: arc.radius * Math.cos(endA),
        cz: arc.radius * Math.sin(endA),
        ux: Math.cos(endA),
        uz: Math.sin(endA),
        halfU,
        halfV,
        blocksSight: true,
      });
    }

    if (arc.radius > 10) {
      let endA = arc.endAngle;
      if (endA < arc.startAngle) endA += Math.PI * 2;
      const midA = (arc.startAngle + endA) * 0.5;
      const rIn = arc.radius - arc.thickness * 0.5;
      const stallR = rIn - 1.02;
      const cosM = Math.cos(midA);
      const sinM = Math.sin(midA);
      // Crates/jars span local x in [-1.14, 1.34], z in [0.08, 0.86]
      const lx = 0.1;
      const lz = 0.47;
      obbs.push({
        id: `${arc.id}-stall-props`,
        cx: (stallR + lz) * cosM + lx * sinM,
        cz: (stallR + lz) * sinM - lx * cosM,
        ux: cosM,
        uz: sinM,
        halfU: 0.39,
        halfV: 1.24,
        blocksSight: false,
      });
    }
  }
  return obbs;
})();

// Front timber support posts for the 4 outer market stalls
const SUNKEN_OASIS_POSTS: OasisCircleCollider[] = (() => {
  const posts: OasisCircleCollider[] = [];
  for (const arc of SUNKEN_OASIS_ARCS) {
    if (arc.radius <= 10) continue;
    let endA = arc.endAngle;
    if (endA < arc.startAngle) endA += Math.PI * 2;
    const midA = (arc.startAngle + endA) * 0.5;
    const rIn = arc.radius - arc.thickness * 0.5;
    const stallR = rIn - 1.02;
    const cosM = Math.cos(midA);
    const sinM = Math.sin(midA);
    const lz = -1.02;
    for (const sideX of [-1.54, 1.54]) {
      posts.push({
        id: `${arc.id}-post-${sideX < 0 ? 'l' : 'r'}`,
        cx: (stallR + lz) * cosM + sideX * sinM,
        cz: (stallR + lz) * sinM - sideX * cosM,
        radius: 0.12,
        blocksSight: false,
      });
    }
  }
  return posts;
})();

function buildOasisArcWallBoxes(arcs: OasisArcWall[]): WallBox[] {
  const boxes: WallBox[] = [];
  const segCount = 5;

  for (const arc of arcs) {
    const totalSpan = arc.endAngle - arc.startAngle;
    const segLen = arc.radius * (totalSpan / segCount);

    for (let s = 0; s < segCount; s++) {
      const segAngle = arc.startAngle + ((s + 0.5) / segCount) * totalSpan;
      const cx = arc.radius * Math.cos(segAngle);
      const cz = arc.radius * Math.sin(segAngle);
      const tx = -Math.sin(segAngle);
      const tz = Math.cos(segAngle);

      const hx = 0.5 * Math.max(arc.thickness, Math.abs(tx) * segLen * 1.08);
      const hz = 0.5 * Math.max(arc.thickness, Math.abs(tz) * segLen * 1.08);

      boxes.push({
        id: `${arc.id}-seg-${s}`,
        minX: cx - hx,
        maxX: cx + hx,
        minZ: cz - hz,
        maxZ: cz + hz,
        height: arc.height,
        accent: arc.accent,
        kind: arc.kind,
        blocksSight: true,
      });
    }
  }

  return boxes;
}

export const SUNKEN_OASIS_WALLS: WallBox[] = buildOasisArcWallBoxes(SUNKEN_OASIS_ARCS);

// 8 symmetric courtyard spawns at r = 17.6 nudged cleanly into radial corridors with clear sightlines to center
export const SUNKEN_OASIS_SPAWNS: SpawnPoint[] = [23.5, 66.5, 113.5, 156.5, 203.5, 246.5, 293.5, 336.5].map(
  (deg) => {
    const a = degToRad(deg);
    const x = Number((17.6 * Math.cos(a)).toFixed(3));
    const z = Number((17.6 * Math.sin(a)).toFixed(3));
    return { x, z, rotY: Math.atan2(x, z) };
  },
);

// 16 circular patrol points: 8 inner ring (r = 10.4) + 8 outer ring (r = 17.6)
export const SUNKEN_OASIS_WAYPOINTS: Waypoint[] = [
  ...Array.from({ length: 8 }, (_, idx) => {
    const a = (idx * Math.PI) / 4;
    return {
      x: Number((10.4 * Math.cos(a)).toFixed(3)),
      z: Number((10.4 * Math.sin(a)).toFixed(3)),
    };
  }),
  ...Array.from({ length: 8 }, (_, idx) => {
    const a = (idx * Math.PI) / 4;
    const x = Number((17.6 * Math.cos(a)).toFixed(3));
    const z = Number((17.6 * Math.sin(a)).toFixed(3));
    return idx % 2 === 0
      ? { x, z, wallHugRotY: Math.atan2(x, z) }
      : { x, z };
  }),
];

let activeArenaMap: ArenaMapId = 'sports_yard';

export function setActiveArenaMap(mapId: ArenaMapId): void {
  activeArenaMap = mapId;
}

export function getActiveArenaMap(): ArenaMapId {
  return activeArenaMap;
}

export function getActiveArenaWalls(mapId: ArenaMapId = activeArenaMap): WallBox[] {
  return mapId === 'sunken_oasis' ? SUNKEN_OASIS_WALLS : ARENA_WALLS;
}

export function getActiveSpawnPoints(): SpawnPoint[] {
  return activeArenaMap === 'sunken_oasis' ? SUNKEN_OASIS_SPAWNS : SPAWN_POINTS;
}

export function getActivePatrolWaypoints(): Waypoint[] {
  return activeArenaMap === 'sunken_oasis' ? SUNKEN_OASIS_WAYPOINTS : PATROL_WAYPOINTS;
}

function clampToCircularOasis(x: number, z: number, maxR: number): { x: number; z: number; clamped: boolean } {
  const distSq = x * x + z * z;
  if (distSq <= maxR * maxR) {
    return { x, z, clamped: false };
  }
  const dist = Math.sqrt(distSq) || 1;
  return {
    x: (x / dist) * maxR,
    z: (z / dist) * maxR,
    clamped: true,
  };
}

function resolveCircleVsAnnularArc(
  rx: number,
  rz: number,
  radius: number,
  arc: ArcGeometryMeta,
): { x: number; z: number; hit: boolean } {
  const distSq = rx * rx + rz * rz;
  const maxR = arc.rOut + radius;
  if (distSq >= maxR * maxR) {
    return { x: rx, z: rz, hit: false };
  }
  const minR = Math.max(0, arc.rIn - radius);
  if (distSq <= minR * minR) {
    return { x: rx, z: rz, hit: false };
  }

  const dist = Math.sqrt(distSq);
  const angle = dist > 1e-6 ? Math.atan2(rz, rx) : arc.midA;
  const rel = normalizeAngle(angle - arc.midA);

  if (Math.abs(rel) <= arc.halfSpan) {
    const ux = dist > 1e-6 ? rx / dist : Math.cos(arc.midA);
    const uz = dist > 1e-6 ? rz / dist : Math.sin(arc.midA);

    if (dist < arc.rIn) {
      const targetR = arc.rIn - radius;
      return { x: ux * targetR, z: uz * targetR, hit: true };
    }
    if (dist > arc.rOut) {
      const targetR = arc.rOut + radius;
      return { x: ux * targetR, z: uz * targetR, hit: true };
    }

    // Center fell inside the solid arc: push out along nearest radial face
    const pushIn = dist - arc.rIn;
    const pushOut = arc.rOut - dist;
    const targetR = pushIn <= pushOut ? arc.rIn - radius : arc.rOut + radius;
    return { x: ux * targetR, z: uz * targetR, hit: true };
  }

  const edgeA = arc.midA + (rel >= 0 ? arc.halfSpan : -arc.halfSpan);
  const ex = Math.cos(edgeA);
  const ez = Math.sin(edgeA);
  const proj = Math.max(arc.rIn, Math.min(arc.rOut, rx * ex + rz * ez));
  const cx = proj * ex;
  const cz = proj * ez;
  const dx = rx - cx;
  const dz = rz - cz;
  const capDistSq = dx * dx + dz * dz;
  if (capDistSq >= radius * radius) {
    return { x: rx, z: rz, hit: false };
  }
  if (capDistSq > 1e-8) {
    const capDist = Math.sqrt(capDistSq);
    const overlap = radius - capDist;
    return {
      x: rx + (dx / capDist) * overlap,
      z: rz + (dz / capDist) * overlap,
      hit: true,
    };
  }
  // Degenerate overlap right on cap centerline: push tangentially outward from arc
  const sign = rel >= 0 ? 1 : -1;
  const tx = -ez * sign;
  const tz = ex * sign;
  return {
    x: cx + tx * radius,
    z: cz + tz * radius,
    hit: true,
  };
}

function resolveCircleVsOBB(
  rx: number,
  rz: number,
  radius: number,
  obb: OasisOrientedBox,
): { x: number; z: number; hit: boolean } {
  const vx = -obb.uz;
  const vz = obb.ux;
  const relX = rx - obb.cx;
  const relZ = rz - obb.cz;
  const localU = relX * obb.ux + relZ * obb.uz;
  const localV = relX * vx + relZ * vz;

  const clampedU = Math.max(-obb.halfU, Math.min(obb.halfU, localU));
  const clampedV = Math.max(-obb.halfV, Math.min(obb.halfV, localV));
  const du = localU - clampedU;
  const dv = localV - clampedV;
  const distSq = du * du + dv * dv;

  if (distSq >= radius * radius) {
    return { x: rx, z: rz, hit: false };
  }

  let pushU = 0;
  let pushV = 0;
  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    const overlap = radius - dist;
    pushU = (du / dist) * overlap;
    pushV = (dv / dist) * overlap;
  } else {
    const penU = obb.halfU - Math.abs(localU);
    const penV = obb.halfV - Math.abs(localV);
    if (penU <= penV) {
      pushU = (localU >= 0 ? obb.halfU + radius : -obb.halfU - radius) - localU;
    } else {
      pushV = (localV >= 0 ? obb.halfV + radius : -obb.halfV - radius) - localV;
    }
  }

  return {
    x: rx + pushU * obb.ux + pushV * vx,
    z: rz + pushU * obb.uz + pushV * vz,
    hit: true,
  };
}

/**
 * Resolves circle vs arena wall collisions across straight boxes, curved oasis arcs,
 * end piers, and props with smooth wall sliding.
 */
export function resolveArenaCollision(
  x: number,
  z: number,
  radius: number = GAME_CONSTANTS.PLAYER_RADIUS,
  mapId: ArenaMapId = activeArenaMap,
): { x: number; z: number; collided: boolean } {
  const isCircular = mapId === 'sunken_oasis';
  const limit = (isCircular ? SUNKEN_OASIS_RADIUS : GAME_CONSTANTS.ARENA_HALF) - radius;

  let rx = x;
  let rz = z;
  let collided = false;

  if (isCircular) {
    const c = clampToCircularOasis(rx, rz, limit);
    rx = c.x;
    rz = c.z;
    collided = c.clamped;

    // 3 solver passes keep curved walls, end piers, and stall props rock-solid with smooth sliding
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < SUNKEN_OASIS_ARC_META.length; i++) {
        const res = resolveCircleVsAnnularArc(rx, rz, radius, SUNKEN_OASIS_ARC_META[i]);
        if (res.hit) {
          rx = res.x;
          rz = res.z;
          collided = true;
        }
      }
      for (let i = 0; i < SUNKEN_OASIS_OBBS.length; i++) {
        const res = resolveCircleVsOBB(rx, rz, radius, SUNKEN_OASIS_OBBS[i]);
        if (res.hit) {
          rx = res.x;
          rz = res.z;
          collided = true;
        }
      }
      for (let i = 0; i < SUNKEN_OASIS_POSTS.length; i++) {
        const post = SUNKEN_OASIS_POSTS[i];
        const minDist = radius + post.radius;
        const dx = rx - post.cx;
        const dz = rz - post.cz;
        const distSq = dx * dx + dz * dz;
        if (distSq < minDist * minDist) {
          collided = true;
          if (distSq > 1e-8) {
            const dist = Math.sqrt(distSq);
            const overlap = minDist - dist;
            rx += (dx / dist) * overlap;
            rz += (dz / dist) * overlap;
          } else {
            rx = post.cx + minDist;
          }
        }
      }
    }

    const cEnd = clampToCircularOasis(rx, rz, limit);
    rx = cEnd.x;
    rz = cEnd.z;
    collided = collided || cEnd.clamped;
    return { x: rx, z: rz, collided };
  }

  rx = Math.max(-limit, Math.min(limit, x));
  rz = Math.max(-limit, Math.min(limit, z));
  collided = rx !== x || rz !== z;

  const walls = ARENA_WALLS;
  for (let pass = 0; pass < 3; pass++) {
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

function segmentIntersectsOBB(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  obb: OasisOrientedBox,
): boolean {
  const vx = -obb.uz;
  const vz = obb.ux;
  const r1x = x1 - obb.cx;
  const r1z = z1 - obb.cz;
  const r2x = x2 - obb.cx;
  const r2z = z2 - obb.cz;
  const u1 = r1x * obb.ux + r1z * obb.uz;
  const v1 = r1x * vx + r1z * vz;
  const u2 = r2x * obb.ux + r2z * obb.uz;
  const v2 = r2x * vx + r2z * vz;
  return segmentIntersectsAABB(u1, v1, u2, v2, -obb.halfU, obb.halfU, -obb.halfV, obb.halfV);
}

function segmentsIntersect2D(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number,
  dx: number,
  dz: number,
): boolean {
  const rdx = bx - ax;
  const rdz = bz - az;
  const sdx = dx - cx;
  const sdz = dz - cz;
  const denom = rdx * sdz - rdz * sdx;
  if (Math.abs(denom) < 1e-8) return false;
  const qpx = cx - ax;
  const qpz = cz - az;
  const t = (qpx * sdz - qpz * sdx) / denom;
  const u = (qpx * rdz - qpz * rdx) / denom;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}

function pointInsideAnnularArc(x: number, z: number, arc: ArcGeometryMeta): boolean {
  const rSq = x * x + z * z;
  if (rSq < arc.rIn * arc.rIn || rSq > arc.rOut * arc.rOut) return false;
  const a = Math.atan2(z, x);
  return Math.abs(normalizeAngle(a - arc.midA)) <= arc.halfSpan;
}

function segmentCrossesAnnularCircle(
  x1: number,
  z1: number,
  dx: number,
  dz: number,
  a: number,
  b: number,
  r: number,
  arc: ArcGeometryMeta,
): boolean {
  const c = x1 * x1 + z1 * z1 - r * r;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return false;
  const sqrtD = Math.sqrt(disc);
  const inv2a = 0.5 / a;
  const t0 = (-b - sqrtD) * inv2a;
  const t1 = (-b + sqrtD) * inv2a;
  if (t0 >= 0 && t0 <= 1) {
    const angle = Math.atan2(z1 + t0 * dz, x1 + t0 * dx);
    if (Math.abs(normalizeAngle(angle - arc.midA)) <= arc.halfSpan) return true;
  }
  if (t1 >= 0 && t1 <= 1) {
    const angle = Math.atan2(z1 + t1 * dz, x1 + t1 * dx);
    if (Math.abs(normalizeAngle(angle - arc.midA)) <= arc.halfSpan) return true;
  }
  return false;
}

function segmentIntersectsAnnularArc(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  arc: ArcGeometryMeta,
): boolean {
  if (pointInsideAnnularArc(x1, z1, arc) || pointInsideAnnularArc(x2, z2, arc)) {
    return true;
  }

  const dx = x2 - x1;
  const dz = z2 - z1;
  const a = dx * dx + dz * dz;
  if (a > 1e-8) {
    const b = 2 * (x1 * dx + z1 * dz);
    // Quick closest-distance-to-origin check against outer radius
    const tClosest = Math.max(0, Math.min(1, -b / (2 * a)));
    const cx = x1 + tClosest * dx;
    const cz = z1 + tClosest * dz;
    if (cx * cx + cz * cz > arc.rOut * arc.rOut + 1e-6) return false;

    if (
      segmentCrossesAnnularCircle(x1, z1, dx, dz, a, b, arc.rOut, arc) ||
      segmentCrossesAnnularCircle(x1, z1, dx, dz, a, b, arc.rIn, arc)
    ) {
      return true;
    }
  }

  // Check both radial end-cap segments
  for (const edgeA of [arc.startA, arc.endA]) {
    const ex = Math.cos(edgeA);
    const ez = Math.sin(edgeA);
    if (
      segmentsIntersect2D(
        x1,
        z1,
        x2,
        z2,
        arc.rIn * ex,
        arc.rIn * ez,
        arc.rOut * ex,
        arc.rOut * ez,
      )
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Checks if two 2D points have unobstructed line-of-sight past all interior arena walls.
 */
export function hasWallLineOfSight(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  mapId: ArenaMapId = activeArenaMap,
): boolean {
  if (mapId === 'sunken_oasis') {
    for (let i = 0; i < SUNKEN_OASIS_ARC_META.length; i++) {
      if (segmentIntersectsAnnularArc(x1, z1, x2, z2, SUNKEN_OASIS_ARC_META[i])) {
        return false;
      }
    }
    for (let i = 0; i < SUNKEN_OASIS_OBBS.length; i++) {
      const obb = SUNKEN_OASIS_OBBS[i];
      if (!obb.blocksSight) continue;
      if (segmentIntersectsOBB(x1, z1, x2, z2, obb)) {
        return false;
      }
    }
    return true;
  }

  const walls = ARENA_WALLS;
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
 * Checks whether any arena wall lies close behind the player's back, returning the combined outward wall normal.
 */
export function getWallBehindPlayer(
  x: number,
  z: number,
  rotY: number,
  maxDist: number = GAME_CONSTANTS.PUNCH_WALL_DIST,
  mapId: ArenaMapId = activeArenaMap,
): { nearWall: boolean; normalX: number; normalZ: number } {
  const { fx, fz } = forwardFromRotY(rotY);
  const backX = -fx;
  const backZ = -fz;

  let sumNx = 0;
  let sumNz = 0;
  let matched = false;

  if (mapId === 'sunken_oasis') {
    const considerWallPoint = (cx: number, cz: number) => {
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
    };

    // Outer circular rim wall
    const playerR = Math.hypot(x, z);
    if (playerR > 1e-4 && SUNKEN_OASIS_RADIUS - playerR <= maxDist) {
      considerWallPoint((x / playerR) * SUNKEN_OASIS_RADIUS, (z / playerR) * SUNKEN_OASIS_RADIUS);
    }

    // Curved sandstone arcs
    for (let i = 0; i < SUNKEN_OASIS_ARC_META.length; i++) {
      const arc = SUNKEN_OASIS_ARC_META[i];
      const angle = playerR > 1e-6 ? Math.atan2(z, x) : arc.midA;
      const rel = normalizeAngle(angle - arc.midA);
      if (Math.abs(rel) <= arc.halfSpan) {
        const ux = playerR > 1e-6 ? x / playerR : Math.cos(arc.midA);
        const uz = playerR > 1e-6 ? z / playerR : Math.sin(arc.midA);
        const closestR = Math.max(arc.rIn, Math.min(arc.rOut, playerR));
        considerWallPoint(ux * closestR, uz * closestR);
      } else {
        const edgeA = arc.midA + (rel >= 0 ? arc.halfSpan : -arc.halfSpan);
        const ex = Math.cos(edgeA);
        const ez = Math.sin(edgeA);
        const proj = Math.max(arc.rIn, Math.min(arc.rOut, x * ex + z * ez));
        considerWallPoint(proj * ex, proj * ez);
      }
    }

    // Protruding end piers
    for (let i = 0; i < SUNKEN_OASIS_OBBS.length; i++) {
      const obb = SUNKEN_OASIS_OBBS[i];
      if (!obb.blocksSight) continue;
      const vx = -obb.uz;
      const vz = obb.ux;
      const relX = x - obb.cx;
      const relZ = z - obb.cz;
      const localU = Math.max(-obb.halfU, Math.min(obb.halfU, relX * obb.ux + relZ * obb.uz));
      const localV = Math.max(-obb.halfV, Math.min(obb.halfV, relX * vx + relZ * vz));
      considerWallPoint(obb.cx + localU * obb.ux + localV * vx, obb.cz + localU * obb.uz + localV * vz);
    }

    const len = Math.hypot(sumNx, sumNz);
    if (matched && len > 1e-4) {
      return { nearWall: true, normalX: sumNx / len, normalZ: sumNz / len };
    }
    return { nearWall: false, normalX: 0, normalZ: 0 };
  }

  const walls = ARENA_WALLS;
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

function resolveMapId(mapId?: string): ArenaMapId {
  return mapId === 'sunken_oasis' || mapId === 'sports_yard' ? mapId : activeArenaMap;
}

function probeBackBlocker(
  x: number,
  z: number,
  rotY: number,
  mapId?: string,
): { pinned: boolean; normalX: number; normalZ: number } {
  const targetMap = resolveMapId(mapId);
  const { fx, fz } = forwardFromRotY(rotY);
  const backX = -fx;
  const backZ = -fz;

  // Check flush thin-rim probe (0.55) and full guard-space probe (1.05) behind target's back
  for (const probeDist of [0.55, 1.05]) {
    const probeX = x + backX * probeDist;
    const probeZ = z + backZ * probeDist;
    const resolved = resolveArenaCollision(
      probeX,
      probeZ,
      GAME_CONSTANTS.PLAYER_RADIUS,
      targetMap,
    );
    const pushX = resolved.x - probeX;
    const pushZ = resolved.z - probeZ;
    const pushDist = Math.hypot(pushX, pushZ);
    if (pushDist > 0.15) {
      return {
        pinned: true,
        normalX: pushX / pushDist,
        normalZ: pushZ / pushDist,
      };
    }
  }

  return { pinned: false, normalX: 0, normalZ: 0 };
}

/**
 * Checks whether a target's back is pinned against ANY non-walkable boundary
 * (cover walls, Sunken Oasis canal rims, bridge stairs, or outer edges).
 */
export function isBackPinnedAgainstBlocker(
  x: number,
  z: number,
  rotY: number,
  mapId?: string,
): boolean {
  return probeBackBlocker(x, z, rotY, mapId).pinned;
}

export interface EvaluatePunchOptions {
  rangeTolerance?: number;
  mapId?: string;
  allowRecentPinGrace?: boolean;
}

/**
 * Evaluates whether attacker can trigger a contextual side-flank "Punch to displace" on a target
 * whose back is pinned against any wall, canal rim, stair, or non-walkable boundary.
 * Strictly rejects face-to-face and directly-behind approaches, and computes an open-lane knockback vector
 * plus matching hook hand (-1 = left hand punching right, 1 = right hand punching left).
 */
export function evaluatePunchTarget(
  attacker: { x: number; z: number; rotY: number },
  target: { x: number; z: number; rotY: number },
  optionsOrTolerance: number | EvaluatePunchOptions = 0,
): { dirX: number; dirZ: number; hookHand: -1 | 1 } | null {
  if (!GAME_CONSTANTS.ENABLE_PUNCH_DISPLACE) return null;

  const rangeTolerance =
    typeof optionsOrTolerance === 'number'
      ? optionsOrTolerance
      : (optionsOrTolerance.rangeTolerance ?? 0);
  const targetMap = resolveMapId(
    typeof optionsOrTolerance === 'number' ? undefined : optionsOrTolerance.mapId,
  );
  const allowRecentPinGrace =
    typeof optionsOrTolerance === 'number'
      ? false
      : Boolean(optionsOrTolerance.allowRecentPinGrace);
  const maxRange = GAME_CONSTANTS.PUNCH_RANGE + rangeTolerance;

  const dx = target.x - attacker.x;
  const dz = target.z - attacker.z;
  const dist = Math.hypot(dx, dz);
  if (dist <= 0.1 || dist > maxRange) return null;

  if (!hasWallLineOfSight(attacker.x, attacker.z, target.x, target.z, targetMap)) return null;

  const attackerFwd = forwardFromRotY(attacker.rotY);
  const dirToTargetX = dx / dist;
  const dirToTargetZ = dz / dist;
  if (attackerFwd.fx * dirToTargetX + attackerFwd.fz * dirToTargetZ <= 0.5) return null;

  const probeInfo = probeBackBlocker(target.x, target.z, target.rotY, targetMap);
  if (!probeInfo.pinned && !allowRecentPinGrace) return null;

  const targetFwd = forwardFromRotY(target.rotY);
  const wallInfo = getWallBehindPlayer(
    target.x,
    target.z,
    target.rotY,
    GAME_CONSTANTS.PUNCH_WALL_DIST,
    targetMap,
  );
  const blockerNormalX = wallInfo.nearWall
    ? wallInfo.normalX
    : probeInfo.pinned
      ? probeInfo.normalX
      : targetFwd.fx;
  const blockerNormalZ = wallInfo.nearWall
    ? wallInfo.normalZ
    : probeInfo.pinned
      ? probeInfo.normalZ
      : targetFwd.fz;

  // Strict side-flank check: reject face-to-face (> 0.52) and directly behind (< -0.58)
  const dirTargetToAttackerX = -dirToTargetX;
  const dirTargetToAttackerZ = -dirToTargetZ;
  const frontDot = targetFwd.fx * dirTargetToAttackerX + targetFwd.fz * dirTargetToAttackerZ;
  if (frontDot > 0.52 || frontDot < -0.58) return null;

  // Attacker's screen-right unit vector & target's right unit vector
  const attRx = -attackerFwd.fz;
  const attRz = attackerFwd.fx;
  const targetRx = -targetFwd.fz;
  const targetRz = targetFwd.fx;

  const limit =
    targetMap === 'sunken_oasis'
      ? SUNKEN_OASIS_RADIUS - GAME_CONSTANTS.PLAYER_RADIUS
      : GAME_CONSTANTS.ARENA_HALF - GAME_CONSTANTS.PLAYER_RADIUS;
  const isLaneOpen = (px: number, pz: number): boolean => {
    if (targetMap === 'sunken_oasis') {
      if (Math.hypot(px, pz) >= limit) return false;
    } else if (Math.abs(px) >= limit || Math.abs(pz) >= limit) {
      return false;
    }
    return hasWallLineOfSight(target.x, target.z, px, pz, targetMap);
  };

  const rightOpen = isLaneOpen(target.x + attRx * 2.2, target.z + attRz * 2.2);
  const leftOpen = isLaneOpen(target.x - attRx * 2.2, target.z - attRz * 2.2);
  const wallSideDot = blockerNormalX * attRx + blockerNormalZ * attRz;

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

  // Blend open-lane sideways direction (0.80) with subtle outward push off the blocker normal (0.35)
  const rawX = attRx * launchSign * 0.8 + blockerNormalX * 0.35;
  const rawZ = attRz * launchSign * 0.8 + blockerNormalZ * 0.35;
  const rawLen = Math.hypot(rawX, rawZ);
  const dirX = rawLen > 1e-4 ? rawX / rawLen : attRx * launchSign;
  const dirZ = rawLen > 1e-4 ? rawZ / rawLen : attRz * launchSign;

  return { dirX, dirZ, hookHand };
}
