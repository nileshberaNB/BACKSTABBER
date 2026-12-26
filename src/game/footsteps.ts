import type { ArenaMapId } from './maps/types.ts';

const SUNKEN_OASIS_MOSAIC_RADIUS_SQ = 6.2 * 6.2;
const SUNKEN_OASIS_GROUND_TOLERANCE = 0.35;

export function isOnSunkenOasisMosaic(x: number, z: number, y = 0): boolean {
  return y <= SUNKEN_OASIS_GROUND_TOLERANCE && x * x + z * z <= SUNKEN_OASIS_MOSAIC_RADIUS_SQ;
}

export function resolveFootstepBank(
  mapId: ArenaMapId,
  x: number,
  z: number,
  y = 0,
): ArenaMapId {
  if (mapId === 'sunken_oasis' && isOnSunkenOasisMosaic(x, z, y)) {
    return 'sports_yard';
  }
  return mapId;
}