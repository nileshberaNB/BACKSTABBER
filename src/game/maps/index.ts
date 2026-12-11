import { createSportsYardScene } from './sportsYardScene.ts';
import type { ArenaMapId, ArenaMapInstance, MapSceneOptions } from './types.ts';

export type { ArenaMapId, ArenaMapInstance, MapSceneOptions } from './types.ts';

export function createMapScene(
  mapId: ArenaMapId,
  options?: MapSceneOptions,
): ArenaMapInstance {
  switch (mapId) {
    case 'sports_yard':
      return createSportsYardScene(options);
  }
}
