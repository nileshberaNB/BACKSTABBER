import type * as THREE from 'three';

export type ArenaMapId = 'sports_yard' | 'sunken_oasis';

export type GraphicsQuality = 'high' | 'medium' | 'low';

export interface MapSceneOptions {
  maxAnisotropy?: number;
  isSoftwareGl?: boolean;
}

export interface CustomMapInstance {
  id: ArenaMapId;
  root: THREE.Group;
  wallMeshes?: THREE.Mesh[];
  setNightMode(enabled: boolean): void;
  setLowGraphics?(enabled: boolean): void;
  setGraphicsTier?(tier: GraphicsQuality): void;
  update?(dt: number): void;
  dispose(): void;
}

export type ArenaMapInstance = CustomMapInstance;
