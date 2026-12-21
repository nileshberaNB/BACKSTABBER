import { createSportsYardScene } from './sportsYardScene.ts';
import { createSunkenOasisScene } from './sunkenOasisScene.ts';
import type {
  ArenaMapId,
  ArenaMapInstance,
  CustomMapInstance,
  MapSceneOptions,
} from './types.ts';

export type {
  ArenaMapId,
  ArenaMapInstance,
  CustomMapInstance,
  GraphicsQuality,
  MapSceneOptions,
} from './types.ts';
export { createSportsYardScene } from './sportsYardScene.ts';
export { createSunkenOasisScene } from './sunkenOasisScene.ts';

export function createCustomMapScene(
  mapId: ArenaMapId,
  options?: MapSceneOptions,
): CustomMapInstance | null {
  switch (mapId) {
    case 'sports_yard':
      return null;
    case 'sunken_oasis':
      return createSunkenOasisScene(options);
  }
}

export function createMapScene(
  mapId: ArenaMapId,
  options?: MapSceneOptions,
): ArenaMapInstance {
  return createCustomMapScene(mapId, options) ?? createSportsYardScene(options);
}
