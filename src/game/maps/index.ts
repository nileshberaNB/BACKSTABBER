import { createSportsYardScene } from './sportsYardScene.ts';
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
  MapSceneOptions,
} from './types.ts';
export { createSportsYardScene } from './sportsYardScene.ts';

export function createCustomMapScene(
  mapId: ArenaMapId,
  _options?: MapSceneOptions,
): CustomMapInstance | null {
  switch (mapId) {
    case 'sports_yard':
      return null;
  }
}

export function createMapScene(
  mapId: ArenaMapId,
  options?: MapSceneOptions,
): ArenaMapInstance {
  return createCustomMapScene(mapId, options) ?? createSportsYardScene(options);
}
