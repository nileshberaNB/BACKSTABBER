import * as THREE from 'three';
import { SUNKEN_OASIS_WALLS } from '../../shared/arena.ts';
import { GAME_CONSTANTS } from '../../shared/types.ts';
import type { ArenaMapInstance, MapSceneOptions } from './types.ts';

function createSandstoneFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#e7c996';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle paved sandstone tile grid & natural warm tonal variation
  const tile = 64;
  for (let y = 0; y < 512; y += tile) {
    for (let x = 0; x < 512; x += tile) {
      const seed = ((x * 37 + y * 91) % 29) / 29;
      const shade = Math.round((seed - 0.5) * 14);
      ctx.fillStyle = `rgb(${232 + shade}, ${202 + shade}, ${150 + shade})`;
      ctx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
      ctx.strokeStyle = 'rgba(176, 134, 78, 0.28)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, tile - 2, tile - 2);
    }
  }

  // Fine wind-swept sand speckles
  for (let i = 0; i < 1600; i++) {
    const px = (i * 193) % 512;
    const py = (i * 317) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 244, 214, 0.22)' : 'rgba(168, 124, 68, 0.14)';
    ctx.fillRect(px, py, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 9);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createSandstoneWallTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#dec08c';
  ctx.fillRect(0, 0, 256, 256);

  const rows = 4;
  const rowH = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    const offset = (r % 2) * 64;
    for (let x = -64; x < 256; x += 128) {
      const shade = ((r * 19 + (x + 64) * 7) % 18) - 9;
      ctx.fillStyle = `rgb(${222 + shade}, ${190 + shade}, ${138 + shade})`;
      ctx.fillRect(x + offset + 2, y + 2, 124, rowH - 4);
      ctx.strokeStyle = 'rgba(154, 114, 64, 0.32)';
      ctx.lineWidth = 3;
      ctx.strokeRect(x + offset + 1.5, y + 1.5, 125, rowH - 3);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createRoyalMosaicTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const cx = 256;
  const cy = 256;

  ctx.fillStyle = '#1e3a8a';
  ctx.fillRect(0, 0, 512, 512);

  // Outer turquoise & gold mosaic rings
  ctx.beginPath();
  ctx.arc(cx, cy, 246, 0, Math.PI * 2);
  ctx.fillStyle = '#f5d08a';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, 224, 0, Math.PI * 2);
  ctx.fillStyle = '#0ea5e9';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, 206, 0, Math.PI * 2);
  ctx.fillStyle = '#1d4ed8';
  ctx.fill();

  // 12-point desert star medallion
  const spikes = 12;
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < spikes; i++) {
    ctx.rotate((Math.PI * 2) / spikes);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(24, -76);
    ctx.lineTo(0, -182);
    ctx.lineTo(-24, -76);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? '#38bdf8' : '#fef3c7';
    ctx.fill();
    ctx.strokeStyle = '#1e3a8a';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.restore();

  // Center gold emblem disc
  ctx.beginPath();
  ctx.arc(cx, cy, 52, 0, Math.PI * 2);
  ctx.fillStyle = '#fbbf24';
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#eff6ff';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 24, 0, Math.PI * 2);
  ctx.fillStyle = '#1e40af';
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createCanalWaterTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#14b8a6';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 42; i++) {
    const x = (i * 53) % 256;
    const y = (i * 97) % 256;
    const r = 14 + (i % 4) * 8;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0, 'rgba(165, 243, 252, 0.34)');
    grad.addColorStop(1, 'rgba(20, 184, 166, 0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createSunkenOasisScene(options: MapSceneOptions = {}): ArenaMapInstance {
  const maxAnisotropy = options.maxAnisotropy ?? 4;
  const isSoftwareGl = options.isSoftwareGl ?? false;
  const A = GAME_CONSTANTS.ARENA_HALF;

  const root = new THREE.Group();
  root.name = 'sunken_oasis_root';

  const wallMeshes: THREE.Mesh[] = [];
  const ownedTextures: THREE.Texture[] = [];
  const lanternGlowMats: THREE.MeshStandardMaterial[] = [];
  const nightAccentLights: THREE.PointLight[] = [];

  let nightMode = false;
  let elapsedSec = 0;

  // Procedural Textures
  const sandFloorTex = createSandstoneFloorTexture(maxAnisotropy);
  const sandWallTex = createSandstoneWallTexture(maxAnisotropy);
  const mosaicTex = createRoyalMosaicTexture(maxAnisotropy);
  const waterTex = createCanalWaterTexture(maxAnisotropy);
  ownedTextures.push(sandFloorTex, sandWallTex, mosaicTex, waterTex);

  // Materials
  const desertSurroundMat = new THREE.MeshStandardMaterial({
    color: 0xe9cf9f,
    roughness: 0.96,
    metalness: 0.0,
  });
  const floorMat = new THREE.MeshStandardMaterial({
    map: sandFloorTex,
    color: 0xf7e7c8,
    roughness: 0.9,
    metalness: 0.02,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: sandWallTex,
    color: 0xf3d7a8,
    roughness: 0.84,
    metalness: 0.03,
  });
  const trimStoneMat = new THREE.MeshStandardMaterial({
    color: 0xc2955d,
    roughness: 0.78,
    metalness: 0.04,
  });
  const darkBaseMat = new THREE.MeshStandardMaterial({
    color: 0x7c5d3b,
    roughness: 0.86,
    metalness: 0.04,
  });
  const tealMosaicMat = new THREE.MeshStandardMaterial({
    color: 0x0d9488,
    emissive: 0x0f766e,
    emissiveIntensity: 0.08,
    roughness: 0.42,
    metalness: 0.12,
  });
  const coralMosaicMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    emissive: 0xb45309,
    emissiveIntensity: 0.06,
    roughness: 0.48,
    metalness: 0.1,
  });
  const waterMat = new THREE.MeshStandardMaterial({
    map: waterTex,
    color: 0x2dd4bf,
    emissive: 0x0d9488,
    emissiveIntensity: 0.22,
    roughness: 0.18,
    metalness: 0.18,
    transparent: true,
    opacity: 0.9,
  });
  const canalBedMat = new THREE.MeshStandardMaterial({
    color: 0x0f4c5c,
    roughness: 0.95,
    metalness: 0.0,
  });
  const bridgeDeckMat = new THREE.MeshStandardMaterial({
    color: 0xe6c38d,
    roughness: 0.82,
    metalness: 0.02,
  });
  const mosaicMat = new THREE.MeshStandardMaterial({
    map: mosaicTex,
    color: 0xffffff,
    roughness: 0.38,
    metalness: 0.12,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x855836,
    roughness: 0.9,
    metalness: 0.02,
  });
  const frondMat = new THREE.MeshStandardMaterial({
    color: 0x2f855a,
    roughness: 0.78,
    metalness: 0.02,
  });

  // ---------------------------------------------------------------------------
  // 1. Desert Surround & Main Courtyard Floor
  // ---------------------------------------------------------------------------
  const outerDesert = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), desertSurroundMat);
  outerDesert.rotation.x = -Math.PI / 2;
  outerDesert.position.y = -0.06;
  outerDesert.receiveShadow = !isSoftwareGl;
  root.add(outerDesert);

  const arenaFloor = new THREE.Mesh(new THREE.PlaneGeometry(A * 2, A * 2), floorMat);
  arenaFloor.rotation.x = -Math.PI / 2;
  arenaFloor.position.y = 0;
  arenaFloor.receiveShadow = !isSoftwareGl;
  root.add(arenaFloor);

  // Outer perimeter sandstone dune mounds beyond playable arena
  const duneGeo = new THREE.SphereGeometry(1, 14, 10);
  const duneCoords: Array<[number, number, number, number, number]> = [
    [-38, -32, 14, 2.8, 10],
    [40, -34, 16, 3.2, 12],
    [-42, 30, 15, 3.0, 11],
    [36, 38, 17, 3.4, 13],
    [0, -44, 20, 3.1, 11],
    [0, 46, 22, 3.5, 12],
    [-46, 0, 18, 3.2, 14],
    [46, 2, 19, 3.3, 14],
  ];
  for (const [dx, dz, sx, sy, sz] of duneCoords) {
    const dune = new THREE.Mesh(duneGeo, desertSurroundMat);
    dune.position.set(dx, -0.4, dz);
    dune.scale.set(sx, sy, sz);
    root.add(dune);
  }

  // ---------------------------------------------------------------------------
  // 2. Central Royal-Blue Mosaic Plaza at (0, 0)
  // ---------------------------------------------------------------------------
  const mosaicBorder = new THREE.Mesh(new THREE.RingGeometry(5.55, 6.15, 48), trimStoneMat);
  mosaicBorder.rotation.x = -Math.PI / 2;
  mosaicBorder.position.y = 0.015;
  root.add(mosaicBorder);

  const mosaicPlaza = new THREE.Mesh(new THREE.CircleGeometry(5.6, 48), mosaicMat);
  mosaicPlaza.rotation.x = -Math.PI / 2;
  mosaicPlaza.position.y = 0.022;
  mosaicPlaza.receiveShadow = !isSoftwareGl;
  root.add(mosaicPlaza);

  // ---------------------------------------------------------------------------
  // 3. Sunken Turquoise Canal Ring & 4 Sandstone Bridges
  // ---------------------------------------------------------------------------
  // Canal spans outer radius 17.6, inner radius 15.2 (width 2.4)
  const canalSegments: Array<[number, number, number, number]> = [
    [0, -16.4, 35.2, 2.4], // North strip
    [0, 16.4, 35.2, 2.4],  // South strip
    [-16.4, 0, 2.4, 30.4], // West strip
    [16.4, 0, 2.4, 30.4],  // East strip
  ];

  for (const [cx, cz, cw, cd] of canalSegments) {
    const bed = new THREE.Mesh(new THREE.BoxGeometry(cw, 0.08, cd), canalBedMat);
    bed.position.set(cx, -0.58, cz);
    root.add(bed);

    const water = new THREE.Mesh(new THREE.BoxGeometry(cw, 0.06, cd), waterMat);
    water.position.set(cx, -0.22, cz);
    root.add(water);
  }

  // Stone canal curbs lining inner (15.2) & outer (17.6) canal rims with bridge gaps [-2.4, 2.4]
  const buildCanalCurb = (x: number, z: number, w: number, d: number) => {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d), trimStoneMat);
    curb.position.set(x, 0.06, z);
    curb.castShadow = !isSoftwareGl;
    curb.receiveShadow = !isSoftwareGl;
    root.add(curb);
  };
  // Inner rim segments around 15.1
  buildCanalCurb(-8.8, -15.1, 12.8, 0.22);
  buildCanalCurb(8.8, -15.1, 12.8, 0.22);
  buildCanalCurb(-8.8, 15.1, 12.8, 0.22);
  buildCanalCurb(8.8, 15.1, 12.8, 0.22);
  buildCanalCurb(-15.1, -8.8, 0.22, 12.8);
  buildCanalCurb(-15.1, 8.8, 0.22, 12.8);
  buildCanalCurb(15.1, -8.8, 0.22, 12.8);
  buildCanalCurb(15.1, 8.8, 0.22, 12.8);
  // Outer rim segments around 17.7
  buildCanalCurb(-10.05, -17.7, 15.3, 0.22);
  buildCanalCurb(10.05, -17.7, 15.3, 0.22);
  buildCanalCurb(-10.05, 17.7, 15.3, 0.22);
  buildCanalCurb(10.05, 17.7, 15.3, 0.22);
  buildCanalCurb(-17.7, -10.05, 0.22, 15.3);
  buildCanalCurb(-17.7, 10.05, 0.22, 15.3);
  buildCanalCurb(17.7, -10.05, 0.22, 15.3);
  buildCanalCurb(17.7, 10.05, 0.22, 15.3);

  // 4 Sandstone Bridges at N, S, W, E
  const buildBridge = (x: number, z: number, alongZ: boolean) => {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    if (!alongZ) group.rotation.y = Math.PI / 2;

    // Deck spanning canal (width 4.8, length 2.95)
    const deck = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.16, 2.95), bridgeDeckMat);
    deck.position.y = -0.04;
    deck.receiveShadow = !isSoftwareGl;
    deck.castShadow = !isSoftwareGl;
    group.add(deck);

    // Subtle arched under-slab over water
    const archSlab = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.22, 2.3), trimStoneMat);
    archSlab.position.y = -0.2;
    group.add(archSlab);

    // Low stone side curbs + corner post lanterns
    for (const side of [-2.26, 2.26]) {
      const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 2.85), trimStoneMat);
      sideRail.position.set(side, 0.14, 0);
      sideRail.castShadow = !isSoftwareGl;
      group.add(sideRail);

      const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.72, 0.32), trimStoneMat);
      post.position.set(side, 0.36, 0);
      post.castShadow = !isSoftwareGl;
      group.add(post);

      const lanternMat = new THREE.MeshStandardMaterial({
        color: 0xffedd5,
        emissive: 0xfbbf24,
        emissiveIntensity: 0.25,
        roughness: 0.3,
      });
      lanternGlowMats.push(lanternMat);
      const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), lanternMat);
      lantern.position.set(side, 0.86, 0);
      group.add(lantern);
    }

    root.add(group);
  };

  buildBridge(0, -16.4, true);
  buildBridge(0, 16.4, true);
  buildBridge(-16.4, 0, false);
  buildBridge(16.4, 0, false);

  // ---------------------------------------------------------------------------
  // 4. Solid Sandstone Walls, Cover & Market Stalls (exact SUNKEN_OASIS_WALLS)
  // ---------------------------------------------------------------------------
  for (const w of SUNKEN_OASIS_WALLS) {
    if (w.blocksSight === false) continue;

    const width = w.maxX - w.minX;
    const depth = w.maxZ - w.minZ;
    const cx = (w.minX + w.maxX) * 0.5;
    const cz = (w.minZ + w.maxZ) * 0.5;

    const wallGeo = new THREE.BoxGeometry(width, w.height, depth);
    const wallMesh = new THREE.Mesh(wallGeo, wallMat);
    wallMesh.position.set(cx, w.height * 0.5, cz);
    wallMesh.castShadow = !isSoftwareGl;
    wallMesh.receiveShadow = !isSoftwareGl;
    root.add(wallMesh);
    wallMeshes.push(wallMesh);

    // Grounding base plinth
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.14, 0.22, depth + 0.14),
      darkBaseMat,
    );
    plinth.position.set(cx, 0.11, cz);
    plinth.receiveShadow = !isSoftwareGl;
    root.add(plinth);

    // Sandstone cornice cap
    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.18, 0.2, depth + 0.18),
      trimStoneMat,
    );
    cap.position.set(cx, w.height + 0.08, cz);
    cap.castShadow = !isSoftwareGl;
    root.add(cap);

    // Decorative turquoise / saffron mosaic stripe band
    const bandMat = w.accent === 'cyan' ? tealMosaicMat : coralMosaicMat;
    const band = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.04, 0.24, depth + 0.04),
      bandMat,
    );
    band.position.set(cx, w.height * 0.68, cz);
    root.add(band);

    // Market stall canopies atop the 4 mid-ring pillar stalls
    if (w.kind === 'pillar') {
      const canopyMat = w.accent === 'cyan' ? tealMosaicMat : coralMosaicMat;
      const canopy = new THREE.Mesh(
        new THREE.BoxGeometry(width + 0.55, 0.16, depth + 0.55),
        canopyMat,
      );
      canopy.position.set(cx, w.height + 0.28, cz);
      canopy.castShadow = !isSoftwareGl;
      root.add(canopy);
    }
  }

  // ---------------------------------------------------------------------------
  // 5. Perimeter Oasis Palm Trees & Corner Bastions (outside playable arena)
  // ---------------------------------------------------------------------------
  const buildPalmTree = (x: number, z: number, scale: number, seed: number) => {
    const palm = new THREE.Group();
    palm.position.set(x, 0, z);
    palm.scale.setScalar(scale);

    // Curved segmented trunk
    const segments = 5;
    let curY = 0;
    let leanX = 0;
    const leanDir = seed % 2 === 0 ? 1 : -1;
    for (let s = 0; s < segments; s++) {
      const segH = 1.05;
      const rBot = 0.28 - s * 0.03;
      const rTop = 0.24 - s * 0.03;
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, segH, 8), trunkMat);
      leanX += 0.12 * leanDir;
      seg.position.set(leanX, curY + segH * 0.5, 0);
      seg.rotation.z = -0.09 * leanDir;
      seg.castShadow = !isSoftwareGl;
      palm.add(seg);
      curY += segH - 0.06;
    }

    // Crown of 7 arched palm fronds
    const crown = new THREE.Group();
    crown.position.set(leanX, curY + 0.1, 0);
    for (let f = 0; f < 7; f++) {
      const angle = (f / 7) * Math.PI * 2 + seed * 0.4;
      const frondGroup = new THREE.Group();
      frondGroup.rotation.y = angle;
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.3, 5), frondMat);
      blade.rotation.z = -Math.PI * 0.42;
      blade.position.set(1.05, 0.15, 0);
      blade.scale.set(0.55, 1, 1);
      blade.castShadow = !isSoftwareGl;
      frondGroup.add(blade);
      crown.add(frondGroup);
    }
    palm.add(crown);
    root.add(palm);
  };

  const palmSpots: Array<[number, number, number]> = [
    [-25.5, -25.5, 1.15],
    [25.5, -25.5, 1.1],
    [-25.5, 25.5, 1.2],
    [25.5, 25.5, 1.08],
    [-12, -25.8, 1.02],
    [12, -25.8, 1.12],
    [-12, 25.8, 1.1],
    [12, 25.8, 1.04],
    [-25.8, -11, 1.14],
    [-25.8, 11, 1.06],
    [25.8, -11, 1.08],
    [25.8, 11, 1.16],
  ];
  palmSpots.forEach(([px, pz, sc], idx) => buildPalmTree(px, pz, sc, idx));

  // Corner desert bastion towers outside ±22 perimeter
  for (const [bx, bz] of [
    [-23.2, -23.2],
    [23.2, -23.2],
    [-23.2, 23.2],
    [23.2, 23.2],
  ] as Array<[number, number]>) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(2.6, 7.2, 2.6), wallMat);
    tower.position.set(bx, 3.6, bz);
    tower.castShadow = !isSoftwareGl;
    root.add(tower);

    const towerCap = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.45, 3.0), trimStoneMat);
    towerCap.position.set(bx, 7.4, bz);
    root.add(towerCap);
  }

  // Night Mode warm oasis lantern point lights (4 balanced lights at the bridges)
  for (const [lx, lz] of [
    [0, -16.4],
    [0, 16.4],
    [-16.4, 0],
    [16.4, 0],
  ] as Array<[number, number]>) {
    const pLight = new THREE.PointLight(0xffb84d, 3.2, 22, 1.6);
    pLight.position.set(lx, 2.8, lz);
    pLight.visible = false;
    root.add(pLight);
    nightAccentLights.push(pLight);
  }

  // ---------------------------------------------------------------------------
  // 6. Lifecycle Methods (setNightMode, update, dispose)
  // ---------------------------------------------------------------------------
  const setNightMode = (enabled: boolean): void => {
    nightMode = enabled;
    if (enabled) {
      floorMat.color.setHex(0x8c879e);
      desertSurroundMat.color.setHex(0x4b4a62);
      wallMat.color.setHex(0x9a8fa3);
      trimStoneMat.color.setHex(0x6d617a);
      darkBaseMat.color.setHex(0x3f374b);
      bridgeDeckMat.color.setHex(0x93869f);
      frondMat.color.setHex(0x1f5e4b);
      waterMat.color.setHex(0x2dd4bf);
      waterMat.emissiveIntensity = 0.72;
      tealMosaicMat.emissiveIntensity = 0.52;
      coralMosaicMat.emissiveIntensity = 0.45;
      for (const m of lanternGlowMats) m.emissiveIntensity = 1.6;
      for (const l of nightAccentLights) l.visible = true;
    } else {
      floorMat.color.setHex(0xf7e7c8);
      desertSurroundMat.color.setHex(0xe9cf9f);
      wallMat.color.setHex(0xf3d7a8);
      trimStoneMat.color.setHex(0xc2955d);
      darkBaseMat.color.setHex(0x7c5d3b);
      bridgeDeckMat.color.setHex(0xe6c38d);
      frondMat.color.setHex(0x2f855a);
      waterMat.color.setHex(0x2dd4bf);
      waterMat.emissiveIntensity = 0.22;
      tealMosaicMat.emissiveIntensity = 0.08;
      coralMosaicMat.emissiveIntensity = 0.06;
      for (const m of lanternGlowMats) m.emissiveIntensity = 0.25;
      for (const l of nightAccentLights) l.visible = false;
    }
  };

  const update = (dt: number): void => {
    elapsedSec += dt;
    waterTex.offset.x = (elapsedSec * 0.03) % 1;
    waterTex.offset.y = (Math.sin(elapsedSec * 0.5) * 0.02 + 1) % 1;
    if (nightMode) {
      for (let i = 0; i < lanternGlowMats.length; i++) {
        lanternGlowMats[i].emissiveIntensity = 1.45 + Math.sin(elapsedSec * 4.2 + i) * 0.2;
      }
    }
  };

  const dispose = (): void => {
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const textures = new Set<THREE.Texture>(ownedTextures);

    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
        if (obj.geometry) geometries.add(obj.geometry);
        if (Array.isArray(obj.material)) {
          for (const mat of obj.material) materials.add(mat);
        } else if (obj.material) {
          materials.add(obj.material);
        }
      }
    });

    root.clear();
    for (const geo of geometries) geo.dispose();
    for (const mat of materials) mat.dispose();
    for (const tex of textures) tex.dispose();

    wallMeshes.length = 0;
    lanternGlowMats.length = 0;
    nightAccentLights.length = 0;
    ownedTextures.length = 0;
  };

  return {
    id: 'sunken_oasis',
    root,
    wallMeshes,
    setNightMode,
    update,
    dispose,
  };
}
