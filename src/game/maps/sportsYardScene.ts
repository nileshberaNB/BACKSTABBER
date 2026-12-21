import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ARENA_WALLS } from '../../shared/arena.ts';
import { GAME_CONSTANTS } from '../../shared/types.ts';
import type { ArenaMapInstance, GraphicsQuality, MapSceneOptions } from './types.ts';

interface FlutterBanner {
  mesh: THREE.Mesh;
  baseRotY: number;
  phase: number;
}

/**
 * Reusable lightweight radial-gradient warm golden glow halo texture (#ffd98a -> transparent)
 * for additive THREE.Sprite halos on floodlights and string bulbs.
 */
function createSoftGlowHaloTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0.0, 'rgba(255, 249, 224, 1.0)');
  grad.addColorStop(0.24, 'rgba(255, 224, 150, 0.82)');
  grad.addColorStop(0.54, 'rgba(255, 200, 108, 0.28)');
  grad.addColorStop(0.8, 'rgba(255, 182, 82, 0.07)');
  grad.addColorStop(1.0, 'rgba(255, 170, 60, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Smooth volumetric floodlight beam gradient texture (256x256):
 * bright warm-white at the lamp face (y = 0) fading smoothly to transparent at the bottom (y = 1).
 */
function createFloodlightBeamTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, 'rgba(255, 248, 224, 0.85)');
  grad.addColorStop(0.22, 'rgba(255, 242, 205, 0.38)');
  grad.addColorStop(0.55, 'rgba(255, 234, 185, 0.08)');
  grad.addColorStop(1.0, 'rgba(255, 225, 160, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Soft radial-gradient golden ground light-pool decal texture (#ffcf80 -> transparent).
 */
function createGroundLightPoolTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 4, 128, 128, 124);
  grad.addColorStop(0.0, 'rgba(255, 214, 138, 1.0)');
  grad.addColorStop(0.35, 'rgba(255, 204, 120, 0.58)');
  grad.addColorStop(0.7, 'rgba(255, 194, 102, 0.18)');
  grad.addColorStop(1.0, 'rgba(255, 184, 88, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Sunlit mowed park grass surround outside the sports court.
 */
function createParkGrassTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#58C472';
  ctx.fillRect(0, 0, 512, 512);

  // Alternating cheerful mowed lawn stripes
  ctx.fillStyle = '#64CE7D';
  ctx.fillRect(0, 0, 256, 512);

  // Subtle organic turf grain
  ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
  for (let i = 0; i < 240; i++) {
    const x = (i * 73) % 512;
    const y = (i * 139) % 512;
    ctx.fillRect(x, y, 4, 8);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  tex.anisotropy = Math.max(1, maxAnisotropy);
  return tex;
}

/**
 * Clean light cream / off-white matte sports-court tiled grid texture.
 */
function createSportsCourtTileTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Warm light cream sports-court base
  ctx.fillStyle = '#F7F4EA';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle alternating matte court tile squares
  ctx.fillStyle = '#EFECE0';
  ctx.fillRect(8, 8, 240, 240);
  ctx.fillRect(264, 264, 240, 240);

  ctx.fillStyle = '#FAF8F0';
  ctx.fillRect(264, 8, 240, 240);
  ctx.fillRect(8, 264, 240, 240);

  // Crisp subtle tile seams
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, 252, 252);
  ctx.strokeRect(258, 2, 252, 252);
  ctx.strokeRect(2, 258, 252, 252);
  ctx.strokeRect(258, 258, 252, 252);

  // Main court tile border & tiny pastel corner dots
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.24)';
  ctx.lineWidth = 5;
  ctx.strokeRect(2, 2, 508, 508);

  ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
  ctx.beginPath();
  ctx.arc(0, 0, 9, 0, Math.PI * 2);
  ctx.arc(512, 0, 9, 0, Math.PI * 2);
  ctx.arc(0, 512, 9, 0, Math.PI * 2);
  ctx.arc(512, 512, 9, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(11, 11);
  tex.anisotropy = Math.max(1, maxAnisotropy);
  return tex;
}

/**
 * Full-court 1024x1024 colorful athletic track & sports boundary decal overlay
 * (pastel teal, sunshine yellow, and sky blue boundary lines & center court rings).
 */
function createCourtMarkingsTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 1024, 1024);

  const drawRoundedBorder = (inset: number, radius: number, color: string, width: number) => {
    const x = inset;
    const y = inset;
    const w = 1024 - inset * 2;
    const h = 1024 - inset * 2;
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  };

  // Multi-lane outer track boundary markings (sky blue, sunshine yellow, pastel teal)
  drawRoundedBorder(32, 48, '#38BDF8', 14);
  drawRoundedBorder(56, 40, '#FACC15', 11);
  drawRoundedBorder(78, 34, '#2DD4BF', 10);

  // Inner mid-court sports track boundary
  drawRoundedBorder(184, 30, 'rgba(45, 212, 191, 0.52)', 8);

  // Clean cross-court sprint lane guides (interrupted around center circle)
  ctx.lineWidth = 9;
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
  ctx.setLineDash([24, 18]);
  ctx.beginPath();
  ctx.moveTo(512, 92);
  ctx.lineTo(512, 412);
  ctx.moveTo(512, 612);
  ctx.lineTo(512, 932);
  ctx.moveTo(92, 512);
  ctx.lineTo(412, 512);
  ctx.moveTo(612, 512);
  ctx.lineTo(932, 512);
  ctx.stroke();
  ctx.setLineDash([]);

  // Center court circular track markings (pastel teal + sunshine yellow + sky blue)
  ctx.beginPath();
  ctx.arc(512, 512, 114, 0, Math.PI * 2);
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 10;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(512, 512, 94, 0, Math.PI * 2);
  ctx.strokeStyle = '#FACC15';
  ctx.lineWidth = 8;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(512, 512, 74, 0, Math.PI * 2);
  ctx.strokeStyle = '#2DD4BF';
  ctx.lineWidth = 7;
  ctx.stroke();

  // Playful corner sports zone quarter-arcs
  const corners: Array<[number, number, number, number, string]> = [
    [82, 82, 0, Math.PI * 0.5, '#38BDF8'],
    [942, 82, Math.PI * 0.5, Math.PI, '#FACC15'],
    [942, 942, Math.PI, Math.PI * 1.5, '#2DD4BF'],
    [82, 942, Math.PI * 1.5, Math.PI * 2, '#FB923C'],
  ];
  for (const [cx, cy, s, e, col] of corners) {
    ctx.beginPath();
    ctx.arc(cx, cy, 88, s, e);
    ctx.strokeStyle = col;
    ctx.lineWidth = 9;
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Cheerful matte pastel sports-barrier texture with sport-stripes, track chevrons, and target rings.
 */
function createSportsBarrierTexture(
  baseHex: string,
  stripeHex: string,
  accentHex: string,
  pattern: 'stripes' | 'target' | 'chevrons',
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Matte pastel sports foam/vinyl body
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle soft foam-mat panel quilting seams
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, 484, 484);

  // Bold white & accent horizontal sport racing stripes
  ctx.fillStyle = stripeHex;
  ctx.fillRect(0, 74, 512, 34);
  ctx.fillRect(0, 412, 512, 26);

  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 114, 512, 16);
  ctx.fillRect(0, 392, 512, 14);

  if (pattern === 'target') {
    const cx = 256;
    const cy = 262;
    ctx.beginPath();
    ctx.arc(cx, cy, 98, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, 68, 0, Math.PI * 2);
    ctx.fillStyle = accentHex;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, 38, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFDF7';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, 16, 0, Math.PI * 2);
    ctx.fillStyle = baseHex;
    ctx.fill();
  } else if (pattern === 'chevrons') {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 22;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let x = 76; x <= 436; x += 120) {
      ctx.beginPath();
      ctx.moveTo(x - 36, 206);
      ctx.lineTo(x + 14, 256);
      ctx.lineTo(x - 36, 306);
      ctx.stroke();
    }
    ctx.restore();
  } else {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 152, 512, 214);
    ctx.clip();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    for (let x = -256; x < 768; x += 88) {
      ctx.beginPath();
      ctx.moveTo(x, 366);
      ctx.lineTo(x + 42, 366);
      ctx.lineTo(x + 146, 152);
      ctx.lineTo(x + 104, 152);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  return tex;
}

/**
 * Crisp emissive mask for sports barriers so ONLY the white chevron stripes (>>>),
 * circular target rings (O), and yellow diagonal stripes glow cleanly in Night mode
 * without looking blown-out or blurry (and zero glow in Day mode).
 */
function createSportsBarrierEmissiveTexture(
  pattern: 'stripes' | 'target' | 'chevrons',
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 512, 512);

  if (pattern === 'target') {
    const cx = 256;
    const cy = 262;
    const drawRings = (outerW: number, innerW: number, blur: number, style: string) => {
      ctx.save();
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = blur;
      ctx.strokeStyle = style;

      ctx.lineWidth = outerW;
      ctx.beginPath();
      ctx.arc(cx, cy, 83, 0, Math.PI * 2);
      ctx.stroke();

      ctx.lineWidth = innerW;
      ctx.beginPath();
      ctx.arc(cx, cy, 27, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    };
    // Pass 1 (Outer Glow Bleed)
    drawRings(30, 24, 22, 'rgba(255, 255, 255, 0.75)');
    // Pass 2 (Bright Core)
    drawRings(26, 20, 8, '#ffffff');
  } else if (pattern === 'chevrons') {
    const drawChevrons = (width: number, blur: number, style: string) => {
      ctx.save();
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = blur;
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let x = 76; x <= 436; x += 120) {
        ctx.beginPath();
        ctx.moveTo(x - 36, 206);
        ctx.lineTo(x + 14, 256);
        ctx.lineTo(x - 36, 306);
        ctx.stroke();
      }
      ctx.restore();
    };
    // Pass 1 (Outer Glow Bleed)
    drawChevrons(26, 22, 'rgba(255, 255, 255, 0.75)');
    // Pass 2 (Bright Core)
    drawChevrons(22, 8, '#ffffff');
  } else {
    const drawStripes = (pad: number, blur: number, style: string) => {
      ctx.save();
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = blur;
      ctx.fillStyle = style;
      for (let x = -256; x < 768; x += 88) {
        ctx.beginPath();
        ctx.moveTo(x - pad, 366 + pad * 0.5);
        ctx.lineTo(x + 42 + pad, 366 + pad * 0.5);
        ctx.lineTo(x + 146 + pad, 152 - pad * 0.5);
        ctx.lineTo(x + 104 - pad, 152 - pad * 0.5);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    };
    // Pass 1 (Outer Glow Bleed)
    drawStripes(2, 22, 'rgba(255, 255, 255, 0.75)');
    // Pass 2 (Bright Core)
    drawStripes(0, 8, '#ffffff');
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * See-through diamond sports-yard chain-link / mesh fence texture.
 */
function createMeshFenceTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.lineWidth = 4;
  const step = 32;
  for (let i = -256; i <= 512; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 256, 256);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(i + 256, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 2);
  tex.anisotropy = Math.max(1, maxAnisotropy);
  return tex;
}

/**
 * Builds the complete Sports Yard 3D map inside an isolated THREE.Group with clean Day/Night switching
 * and thorough GPU resource disposal.
 */
export function createSportsYardScene(options: MapSceneOptions = {}): ArenaMapInstance {
  const maxAnisotropy = options.maxAnisotropy ?? 1;
  const isSoftwareGl = options.isSoftwareGl ?? false;

  const root = new THREE.Group();
  root.name = 'map:sports_yard';

  const wallMeshes: THREE.Mesh[] = [];
  const flutterBanners: FlutterBanner[] = [];
  const nightEmissiveBarriers: Array<{
    mat: THREE.MeshStandardMaterial;
    nightIntensity: number;
    nightColorHex: number;
  }> = [];
  const nightBumperMats: Array<{ mat: THREE.MeshStandardMaterial; emissiveHex: number }> = [];
  const nightFloodLights: THREE.PointLight[] = [];
  const nightMedHighOnlyObjects: THREE.Object3D[] = [];
  const ownedTextures: THREE.Texture[] = [];

  let nightMode = false;
  let graphicsTier: GraphicsQuality = 'high';
  let elapsedSec = 0;

  const bleachersGroup = new THREE.Group();
  bleachersGroup.name = 'sports_yard:bleachers';
  root.add(bleachersGroup);

  const bannersGroup = new THREE.Group();
  bannersGroup.name = 'sports_yard:banners';
  root.add(bannersGroup);

  const floodTowersGroup = new THREE.Group();
  floodTowersGroup.name = 'sports_yard:flood_towers';
  root.add(floodTowersGroup);

  // ---------------------------------------------------------------------------
  // 1. Arena Ground, Court Floor, Markings, Perimeter Fence & Pastel Cover Walls
  // ---------------------------------------------------------------------------
  const size = GAME_CONSTANTS.ARENA_HALF * 2;

  // Sunlit Park Grass Ground Extending Beyond Playable Court
  const grassTex = createParkGrassTexture(maxAnisotropy);
  ownedTextures.push(grassTex);
  const grassGeo = new THREE.PlaneGeometry(280, 280);
  const grassMat = new THREE.MeshStandardMaterial({
    map: grassTex,
    color: 0xeaf5e8,
    roughness: 0.95,
    metalness: 0.0,
  });
  const grassPlane = new THREE.Mesh(grassGeo, grassMat);
  grassPlane.rotation.x = -Math.PI / 2;
  grassPlane.position.y = -0.06;
  grassPlane.receiveShadow = true;
  root.add(grassPlane);

  // Original Matte Square Sports-Court Tiled Grid Floor (consistent in both Day & Night Mode)
  const floorTex = createSportsCourtTileTexture(maxAnisotropy);
  ownedTextures.push(floorTex);
  const floorGeo = new THREE.PlaneGeometry(size, size);
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    color: 0xdcd6c8,
    roughness: 0.92,
    metalness: 0.0,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  root.add(floor);

  // Bold Colorful Track Boundary Markings Overlay (pastel teal, yellow, sky blue)
  const markingsTex = createCourtMarkingsTexture(maxAnisotropy);
  ownedTextures.push(markingsTex);
  const markingsGeo = new THREE.PlaneGeometry(size, size);
  const markingsMat = new THREE.MeshBasicMaterial({
    map: markingsTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const markingsMesh = new THREE.Mesh(markingsGeo, markingsMat);
  markingsMesh.rotation.x = -Math.PI / 2;
  markingsMesh.position.y = 0.012;
  markingsMesh.renderOrder = 1;
  root.add(markingsMesh);

  // Cheerful Matte Pastel Sports-Recreation Barrier Materials (with Night-mode glowing markings)
  const skyBarrierTex = createSportsBarrierTexture('#56CCF2', '#FFFDF7', '#0284C7', 'target', maxAnisotropy);
  const mintBarrierTex = createSportsBarrierTexture('#5CE092', '#FFFDF7', '#10B981', 'chevrons', maxAnisotropy);
  const yellowBarrierTex = createSportsBarrierTexture('#FDE047', '#FFFDF7', '#F59E0B', 'stripes', maxAnisotropy);
  const coralBarrierTex = createSportsBarrierTexture('#FF9B6A', '#FFFDF7', '#F97316', 'chevrons', maxAnisotropy);
  const dasherTex = createSportsBarrierTexture('#F4F6FA', '#38BDF8', '#FACC15', 'stripes', maxAnisotropy);
  const fenceTex = createMeshFenceTexture(maxAnisotropy);

  const targetEmissiveTex = createSportsBarrierEmissiveTexture('target', maxAnisotropy);
  const chevronEmissiveTex = createSportsBarrierEmissiveTexture('chevrons', maxAnisotropy);
  const stripesEmissiveTex = createSportsBarrierEmissiveTexture('stripes', maxAnisotropy);

  ownedTextures.push(
    skyBarrierTex,
    mintBarrierTex,
    yellowBarrierTex,
    coralBarrierTex,
    dasherTex,
    fenceTex,
    targetEmissiveTex,
    chevronEmissiveTex,
    stripesEmissiveTex,
  );

  const pastelMats = [
    new THREE.MeshStandardMaterial({
      map: skyBarrierTex,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: targetEmissiveTex,
      emissiveIntensity: 0,
      roughness: 0.86,
      metalness: 0.02,
    }),
    new THREE.MeshStandardMaterial({
      map: mintBarrierTex,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: chevronEmissiveTex,
      emissiveIntensity: 0,
      roughness: 0.86,
      metalness: 0.02,
    }),
    new THREE.MeshStandardMaterial({
      map: yellowBarrierTex,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: stripesEmissiveTex,
      emissiveIntensity: 0,
      roughness: 0.86,
      metalness: 0.02,
    }),
    new THREE.MeshStandardMaterial({
      map: coralBarrierTex,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: chevronEmissiveTex,
      emissiveIntensity: 0,
      roughness: 0.86,
      metalness: 0.02,
    }),
  ];
  nightEmissiveBarriers.push(
    { mat: pastelMats[0], nightIntensity: 2.4, nightColorHex: 0xffffff },
    { mat: pastelMats[1], nightIntensity: 2.4, nightColorHex: 0xffffff },
    { mat: pastelMats[2], nightIntensity: 2.4, nightColorHex: 0xffffff },
    { mat: pastelMats[3], nightIntensity: 2.4, nightColorHex: 0xffffff },
  );

  const pastelCapColors = [0x38bdf8, 0x34d399, 0xfacc15, 0xfb923c];
  const pastelBumperMats = pastelCapColors.map((col) => {
    const mat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: new THREE.Color(col),
      emissiveIntensity: 0,
      roughness: 0.72,
      metalness: 0.04,
    });
    nightBumperMats.push({ mat, emissiveHex: col });
    return mat;
  });

  const cushionWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xfffdf7,
    roughness: 0.82,
    metalness: 0.02,
  });
  const rubberBaseMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.88,
    metalness: 0.04,
  });
  const dasherMat = new THREE.MeshStandardMaterial({
    map: dasherTex,
    roughness: 0.82,
    metalness: 0.02,
  });
  const fenceMat = new THREE.MeshStandardMaterial({
    map: fenceTex,
    transparent: true,
    alphaTest: 0.15,
    side: THREE.DoubleSide,
    roughness: 0.4,
    metalness: 0.5,
  });
  const steelPostMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.34,
    metalness: 0.62,
  });

  const paletteIndexForWall = (id: string, kind: string, idx: number): number => {
    if (kind === 'pillar') {
      if (id.includes('nw')) return 0; // Sky blue
      if (id.includes('ne')) return 3; // Coral orange
      if (id.includes('sw')) return 1; // Mint green
      return 2; // Sunshine yellow
    }
    if (kind === 'cover') {
      if (id.includes('nw')) return 1; // Mint green L-mat
      if (id.includes('ne')) return 2; // Sunshine yellow L-mat
      if (id.includes('sw')) return 3; // Coral orange L-mat
      return 0; // Sky blue L-mat
    }
    return idx % 4;
  };

  for (let i = 0; i < ARENA_WALLS.length; i++) {
    const w = ARENA_WALLS[i];
    const width = w.maxX - w.minX;
    const depth = w.maxZ - w.minZ;
    const cx = (w.minX + w.maxX) / 2;
    const cz = (w.minZ + w.maxZ) / 2;

    if (w.kind === 'perimeter') {
      const boardH = 2.05;
      const boardGeo = new THREE.BoxGeometry(width, boardH, depth);
      const boardMesh = new THREE.Mesh(boardGeo, dasherMat);
      boardMesh.position.set(cx, boardH / 2, cz);
      boardMesh.receiveShadow = true;
      root.add(boardMesh);
      wallMeshes.push(boardMesh);

      const railGeo = new THREE.BoxGeometry(width + 0.08, 0.16, depth + 0.08);
      const railMat = w.accent === 'cyan' ? pastelBumperMats[0] : pastelBumperMats[3];
      const railMesh = new THREE.Mesh(railGeo, railMat);
      railMesh.position.set(cx, boardH + 0.08, cz);
      root.add(railMesh);

      const fenceH = Math.max(1.8, w.height - boardH);
      const isHorizontal = width > depth;
      const fenceLength = isHorizontal ? width : depth;
      const fenceGeo = new THREE.PlaneGeometry(fenceLength, fenceH);
      const fenceMesh = new THREE.Mesh(fenceGeo, fenceMat);
      fenceMesh.position.set(cx, boardH + 0.16 + fenceH / 2, cz);
      if (!isHorizontal) {
        fenceMesh.rotation.y = Math.PI / 2;
      }
      root.add(fenceMesh);

      const topBarGeo = new THREE.BoxGeometry(
        isHorizontal ? width : 0.12,
        0.12,
        isHorizontal ? 0.12 : depth,
      );
      const topBar = new THREE.Mesh(topBarGeo, steelPostMat);
      topBar.position.set(cx, boardH + 0.16 + fenceH, cz);
      root.add(topBar);

      const postGeo = new THREE.CylinderGeometry(0.085, 0.085, boardH + fenceH + 0.35, 8);
      const postCount = 9;
      for (let p = 0; p <= postCount; p++) {
        const t = p / postCount - 0.5;
        const px = isHorizontal ? cx + t * (width - 1.2) : cx;
        const pz = isHorizontal ? cz : cz + t * (depth - 1.2);
        const post = new THREE.Mesh(postGeo, steelPostMat);
        post.position.set(px, (boardH + fenceH + 0.35) / 2, pz);
        root.add(post);
      }
      continue;
    }

    // Interior Pillars, L-Shaped Sports Mats & Flanking Corridor Barriers
    const pIdx = paletteIndexForWall(w.id, w.kind, i);
    const bodyMat = pastelMats[pIdx];
    const trimMat = pastelBumperMats[pIdx];

    const coreGeo = new THREE.BoxGeometry(width, w.height, depth);
    const coreMesh = new THREE.Mesh(coreGeo, bodyMat);
    coreMesh.position.set(cx, w.height / 2, cz);
    coreMesh.castShadow = !isSoftwareGl;
    coreMesh.receiveShadow = true;
    root.add(coreMesh);
    wallMeshes.push(coreMesh);

    const cornerR = Math.min(0.18, Math.min(width, depth) * 0.16);
    const cornerGeo = new THREE.CylinderGeometry(cornerR, cornerR, w.height, 10);
    const offsets: Array<[number, number]> = [
      [-width / 2 + cornerR * 0.72, -depth / 2 + cornerR * 0.72],
      [width / 2 - cornerR * 0.72, -depth / 2 + cornerR * 0.72],
      [-width / 2 + cornerR * 0.72, depth / 2 - cornerR * 0.72],
      [width / 2 - cornerR * 0.72, depth / 2 - cornerR * 0.72],
    ];
    for (const [ox, oz] of offsets) {
      const bolster = new THREE.Mesh(cornerGeo, trimMat);
      bolster.position.set(cx + ox, w.height / 2, cz + oz);
      bolster.castShadow = !isSoftwareGl;
      root.add(bolster);
    }

    const capGeo = new THREE.BoxGeometry(width + 0.06, 0.2, depth + 0.06);
    const cap = new THREE.Mesh(capGeo, cushionWhiteMat);
    cap.position.set(cx, w.height + 0.08, cz);
    cap.castShadow = !isSoftwareGl;
    cap.receiveShadow = true;
    root.add(cap);

    const accentCapGeo = new THREE.BoxGeometry(Math.max(0.2, width - 0.18), 0.1, Math.max(0.2, depth - 0.18));
    const accentCap = new THREE.Mesh(accentCapGeo, trimMat);
    accentCap.position.set(cx, w.height + 0.21, cz);
    root.add(accentCap);

    const baseGeo = new THREE.BoxGeometry(width + 0.04, 0.14, depth + 0.04);
    const baseSkirt = new THREE.Mesh(baseGeo, rubberBaseMat);
    baseSkirt.position.set(cx, 0.07, cz);
    root.add(baseSkirt);
  }

  // ---------------------------------------------------------------------------
  // 2. Festival Perimeter: Stadium Bleachers, Corner Banner Poles & Pennant Flags
  // ---------------------------------------------------------------------------
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.38,
    metalness: 0.65,
  });
  const benchColors = [0xff6b81, 0x38bdf8, 0xfacc15, 0x4ade80];
  const benchMats = benchColors.map(
    (hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.68, metalness: 0.04 }),
  );
  const poleMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.35,
    metalness: 0.55,
  });
  const pennantColors = [0xff5978, 0xfacc15, 0x38bdf8, 0x4ade80, 0xfb923c, 0xa78bfa];
  const pennantMats = pennantColors.map(
    (hex) =>
      new THREE.MeshStandardMaterial({
        color: hex,
        roughness: 0.72,
        metalness: 0.0,
        side: THREE.DoubleSide,
      }),
  );

  const bleacherLen = 22;
  const tiers = 4;
  const buildBleacherBank = (x: number, z: number, rotY: number) => {
    const bank = new THREE.Group();
    bank.position.set(x, 0, z);
    bank.rotation.y = rotY;

    for (let t = 0; t < tiers; t++) {
      const y = 0.55 + t * 0.72;
      const zOff = t * 0.92;

      const plankGeo = new THREE.BoxGeometry(bleacherLen, 0.14, 0.62);
      const plank = new THREE.Mesh(plankGeo, benchMats[t % benchMats.length]);
      plank.position.set(0, y, zOff);
      plank.castShadow = !isSoftwareGl;
      plank.receiveShadow = true;
      bank.add(plank);

      const deckGeo = new THREE.BoxGeometry(bleacherLen, 0.08, 0.45);
      const deck = new THREE.Mesh(deckGeo, frameMat);
      deck.position.set(0, y - 0.24, zOff - 0.16);
      bank.add(deck);
    }

    const strutGeo = new THREE.BoxGeometry(0.18, 3.1, 0.18);
    for (let sx = -bleacherLen / 2 + 1.5; sx <= bleacherLen / 2 - 1.5; sx += 4.75) {
      const backPost = new THREE.Mesh(strutGeo, frameMat);
      backPost.position.set(sx, 1.55, (tiers - 1) * 0.92 + 0.2);
      bank.add(backPost);

      const midPost = new THREE.Mesh(strutGeo, frameMat);
      midPost.scale.y = 0.55;
      midPost.position.set(sx, 0.85, 1.35);
      bank.add(midPost);
    }

    bleachersGroup.add(bank);
  };

  buildBleacherBank(0, -25.8, Math.PI);
  buildBleacherBank(0, 25.8, 0);
  buildBleacherBank(-25.8, 0, -Math.PI / 2);
  buildBleacherBank(25.8, 0, Math.PI / 2);

  // Tall Festival Corner Banner Poles & Fluttering Vertical Banners
  const poleGeo = new THREE.CylinderGeometry(0.11, 0.14, 8.2, 10);
  const finialGeo = new THREE.SphereGeometry(0.24, 10, 8);
  const bannerGeo = new THREE.PlaneGeometry(1.15, 3.2);
  bannerGeo.translate(0.62, 0, 0);

  const poleCoords: Array<[number, number, number]> = [
    [-23.4, -23.4, 0],
    [23.4, -23.4, 1],
    [23.4, 23.4, 2],
    [-23.4, 23.4, 3],
    [-13.5, -23.6, 4],
    [13.5, -23.6, 5],
    [-13.5, 23.6, 2],
    [13.5, 23.6, 0],
    [-23.6, -13.5, 3],
    [-23.6, 13.5, 1],
    [23.6, -13.5, 5],
    [23.6, 13.5, 4],
  ];

  for (let i = 0; i < poleCoords.length; i++) {
    const [px, pz, colIdx] = poleCoords[i];
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.set(px, 4.1, pz);
    bannersGroup.add(pole);

    const finial = new THREE.Mesh(finialGeo, pennantMats[colIdx % pennantMats.length]);
    finial.position.set(px, 8.3, pz);
    bannersGroup.add(finial);

    const banner = new THREE.Mesh(bannerGeo, pennantMats[colIdx % pennantMats.length]);
    const baseRotY = Math.atan2(-px, -pz) + Math.PI * 0.25;
    banner.position.set(px, 6.3, pz);
    banner.rotation.y = baseRotY;
    bannersGroup.add(banner);
    flutterBanners.push({ mesh: banner, baseRotY, phase: i * 0.85 });
  }

  // Celebratory Triangular Pennant Flag Garlands strung around all 4 perimeter fences
  const triShape = new THREE.Shape();
  triShape.moveTo(-0.32, 0);
  triShape.lineTo(0.32, 0);
  triShape.lineTo(0, -0.68);
  triShape.closePath();
  const pennantGeo = new THREE.ShapeGeometry(triShape);

  const addGarlandSpan = (x1: number, z1: number, x2: number, z2: number, yTop: number) => {
    const count = 22;
    const dx = x2 - x1;
    const dz = z2 - z1;
    const rotY = Math.atan2(dx, dz) + Math.PI / 2;
    for (let k = 1; k < count; k++) {
      const t = k / count;
      const sag = Math.sin(t * Math.PI) * 0.7;
      const flag = new THREE.Mesh(pennantGeo, pennantMats[k % pennantMats.length]);
      flag.position.set(x1 + dx * t, yTop - sag, z1 + dz * t);
      flag.rotation.y = rotY;
      bannersGroup.add(flag);
      flutterBanners.push({ mesh: flag, baseRotY: rotY, phase: k * 0.55 + x1 * 0.1 });
    }
  };

  const edge = GAME_CONSTANTS.ARENA_HALF + 0.65;
  addGarlandSpan(-edge, -edge, edge, -edge, 5.4);
  addGarlandSpan(edge, -edge, edge, edge, 5.4);
  addGarlandSpan(edge, edge, -edge, edge, 5.4);
  addGarlandSpan(-edge, edge, -edge, -edge, 5.4);

  // ---------------------------------------------------------------------------
  // 3. Midnight Stadium Night-Only Map Props (Floodlights, Light Pools, String Lights)
  // ---------------------------------------------------------------------------
  const nightGroup = new THREE.Group();
  nightGroup.visible = false;

  const softGlowTex = createSoftGlowHaloTexture();
  const beamTex = createFloodlightBeamTexture();
  const groundPoolTex = createGroundLightPoolTexture();
  ownedTextures.push(softGlowTex, beamTex, groundPoolTex);

  const towerSteelMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.42,
    metalness: 0.68,
  });
  const towerAccentMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.36,
    metalness: 0.55,
  });
  const towerConcreteMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.86,
    metalness: 0.05,
  });
  const hoodDarkMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.45,
    metalness: 0.55,
  });
  const unlitLampFaceMat = new THREE.MeshStandardMaterial({
    color: 0x151e2e,
    roughness: 0.36,
    metalness: 0.45,
  });
  const floodBulbMat = new THREE.MeshBasicMaterial({
    color: 0xfff6cc,
    toneMapped: false,
  });
  const floodHaloSpriteMat = new THREE.SpriteMaterial({
    map: softGlowTex,
    color: 0xffd98a,
    transparent: true,
    opacity: 0.86,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const lightBeamMat = new THREE.MeshBasicMaterial({
    color: 0xffe8b5,
    map: beamTex,
    transparent: true,
    opacity: 0.18,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
    toneMapped: false,
  });

  const pedestalGeo = new THREE.CylinderGeometry(0.68, 0.88, 1.25, 10);
  const mastGeo = new THREE.CylinderGeometry(0.24, 0.42, 16.0, 10);
  const collarGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.24, 10);
  const crossArmGeo = new THREE.BoxGeometry(4.6, 0.26, 0.28);
  const headHousingGeo = new THREE.BoxGeometry(4.4, 2.1, 0.52);
  const hoodVisorGeo = new THREE.BoxGeometry(4.52, 0.12, 0.88);
  const unlitCellGeo = new THREE.BoxGeometry(0.76, 0.64, 0.08);
  const bulbCellGeo = new THREE.BoxGeometry(0.78, 0.66, 0.14);
  const beamGeo = new THREE.CylinderGeometry(1.6, 10.5, 22, 32, 1, true);
  beamGeo.translate(0, -11, 0); // narrow top at local (0, 0, 0), flaring down along -Y
  const beamDownAxis = new THREE.Vector3(0, -1, 0);
  const nightTowerGlowGroups: THREE.Group[] = [];
  const nightFloodBeams: THREE.Mesh[] = [];
  const nightFloorPools: THREE.Mesh[] = [];

  const cornerCoord = GAME_CONSTANTS.ARENA_HALF + 3.6; // 25.6
  const sideCoord = GAME_CONSTANTS.ARENA_HALF + 7.8; // 29.8
  const towerSpecs: Array<{
    x: number;
    z: number;
    mastYBoost: number;
    pointLight?: { x: number; y: number; z: number; intensity: number; distance: number };
  }> = [
    {
      x: -cornerCoord,
      z: -cornerCoord,
      mastYBoost: 0,
      pointLight: { x: -17.5, y: 11.2, z: -17.5, intensity: 66, distance: 54 },
    },
    {
      x: cornerCoord,
      z: -cornerCoord,
      mastYBoost: 0,
      pointLight: { x: 17.5, y: 11.2, z: -17.5, intensity: 66, distance: 54 },
    },
    {
      x: cornerCoord,
      z: cornerCoord,
      mastYBoost: 0,
      pointLight: { x: 17.5, y: 11.2, z: 17.5, intensity: 66, distance: 54 },
    },
    {
      x: -cornerCoord,
      z: cornerCoord,
      mastYBoost: 0,
      pointLight: { x: -17.5, y: 11.2, z: 17.5, intensity: 66, distance: 54 },
    },
    {
      x: 0,
      z: -sideCoord,
      mastYBoost: 1.5,
      pointLight: { x: 0, y: 11.5, z: -18.5, intensity: 51, distance: 46 },
    },
    {
      x: 0,
      z: sideCoord,
      mastYBoost: 1.5,
      pointLight: { x: 0, y: 11.5, z: 18.5, intensity: 51, distance: 46 },
    },
    { x: -sideCoord, z: 0, mastYBoost: 1.5 },
    { x: sideCoord, z: 0, mastYBoost: 1.5 },
  ];

  for (const spec of towerSpecs) {
    const { x: tx, z: tz, mastYBoost, pointLight } = spec;
    const tower = new THREE.Group();
    tower.position.set(tx, 0, tz);
    tower.rotation.y = Math.atan2(-tx, -tz);

    const pedestal = new THREE.Mesh(pedestalGeo, towerConcreteMat);
    pedestal.position.y = 0.625;
    tower.add(pedestal);

    const mast = new THREE.Mesh(mastGeo, towerSteelMat);
    mast.scale.y = (16.0 + mastYBoost) / 16.0;
    mast.position.y = 0.8 + (16.0 + mastYBoost) / 2;
    tower.add(mast);

    for (const cy of [4.4, 9.0, 13.6]) {
      const collar = new THREE.Mesh(collarGeo, towerAccentMat);
      collar.position.y = cy;
      tower.add(collar);
    }

    const topY = 16.5 + mastYBoost;
    const crossArm = new THREE.Mesh(crossArmGeo, towerAccentMat);
    crossArm.position.set(0, topY - 0.65, 0.1);
    tower.add(crossArm);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, topY, 0.35);
    headGroup.rotation.x = 0.5;

    const housing = new THREE.Mesh(headHousingGeo, hoodDarkMat);
    headGroup.add(housing);

    const topVisor = new THREE.Mesh(hoodVisorGeo, towerAccentMat);
    topVisor.position.set(0, 1.05, 0.34);
    headGroup.add(topVisor);

    // Night-only glowing bulbs & additive halo (hidden in Day Mode so towers look naturally unlit)
    const nightHeadGlow = new THREE.Group();
    nightHeadGlow.name = 'sports_yard:night_head_glow';
    nightHeadGlow.visible = false;

    for (let col = 0; col < 4; col++) {
      for (let row = 0; row < 2; row++) {
        const bx = -1.44 + col * 0.96;
        const by = -0.45 + row * 0.9;

        const unlitCell = new THREE.Mesh(unlitCellGeo, unlitLampFaceMat);
        unlitCell.position.set(bx, by, 0.25);
        headGroup.add(unlitCell);

        const bulb = new THREE.Mesh(bulbCellGeo, floodBulbMat);
        bulb.position.set(bx, by, 0.28);
        nightHeadGlow.add(bulb);
      }
    }

    const haloSprite = new THREE.Sprite(floodHaloSpriteMat);
    haloSprite.scale.set(11.4, 11.4, 1);
    haloSprite.position.set(0, 0, 0.48);
    haloSprite.renderOrder = 5;
    nightHeadGlow.add(haloSprite);

    headGroup.add(nightHeadGlow);
    nightTowerGlowGroups.push(nightHeadGlow);

    tower.add(headGroup);
    // Physical stadium floodlight tower stays visible in both Day (unlit) and Night (lit)
    floodTowersGroup.add(tower);

    // Volumetric light beam aimed from this pole's glowing lamp face inward onto the court (all 8 poles)
    const invTowerLen = 1 / Math.hypot(tx, tz);
    const inX = -tx * invTowerLen;
    const inZ = -tz * invTowerLen;
    const lampPos = new THREE.Vector3(tx + inX * 0.6, topY - 0.13, tz + inZ * 0.6);
    const aimTarget = new THREE.Vector3(tx * 0.5, 0, tz * 0.5);
    const beamDir = aimTarget.clone().sub(lampPos).normalize();

    const beamMesh = new THREE.Mesh(beamGeo, lightBeamMat);
    beamMesh.position.copy(lampPos);
    beamMesh.quaternion.setFromUnitVectors(beamDownAxis, beamDir);
    beamMesh.renderOrder = 4;
    beamMesh.frustumCulled = false;
    beamMesh.visible = false;
    nightGroup.add(beamMesh);
    nightFloodBeams.push(beamMesh);
    nightMedHighOnlyObjects.push(beamMesh);

    if (pointLight) {
      const fillLight = new THREE.PointLight(0xffcf82, pointLight.intensity, pointLight.distance, 1.45);
      fillLight.position.set(pointLight.x, pointLight.y, pointLight.z);
      fillLight.visible = false;
      nightGroup.add(fillLight);
      nightFloodLights.push(fillLight);
    }
  }

  // Soft warm central overhead stadium fill light (#ffe0a8)
  const centerWarmFill = new THREE.PointLight(0xffe0a8, 28, 48, 1.45);
  centerWarmFill.position.set(0, 14.5, 0);
  centerWarmFill.visible = false;
  nightGroup.add(centerWarmFill);
  nightFloodLights.push(centerWarmFill);

  // Subtle Additive Warm Golden Ground Light-Pool Decals on the court floor (all 8 floodlight aim targets)
  const poolGeo = new THREE.PlaneGeometry(19.5, 19.5);
  const poolMat = new THREE.MeshBasicMaterial({
    map: groundPoolTex,
    color: 0xffd580,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  for (const spec of towerSpecs) {
    const pool = new THREE.Mesh(poolGeo, poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(spec.x * 0.5, 0.018, spec.z * 0.5);
    pool.renderOrder = 2;
    pool.visible = false;
    nightGroup.add(pool);
    nightFloorPools.push(pool);
    nightMedHighOnlyObjects.push(pool);
  }

  // Clearly Visible Draped Festival String Lights slightly INSIDE/ABOVE the perimeter fence
  const innerEdge = GAME_CONSTANTS.ARENA_HALF - 0.35;
  const spans: Array<[number, number, number, number]> = [
    [-innerEdge, -innerEdge, innerEdge, -innerEdge],
    [innerEdge, -innerEdge, innerEdge, innerEdge],
    [innerEdge, innerEdge, -innerEdge, innerEdge],
    [-innerEdge, innerEdge, -innerEdge, -innerEdge],
  ];
  const swagsPerSide = 4;
  const bulbsPerSwag = 6;
  const bulbsPerSpan = swagsPerSide * bulbsPerSwag;
  const totalBulbs = spans.length * bulbsPerSpan;

  const bulbGeo = new THREE.SphereGeometry(0.16, 10, 8);
  const bulbMat = new THREE.MeshBasicMaterial({
    color: 0xffd875,
    toneMapped: false,
  });
  const bulbsInstanced = new THREE.InstancedMesh(bulbGeo, bulbMat, totalBulbs);

  const nightStringHaloEvenMat = new THREE.SpriteMaterial({
    map: softGlowTex,
    color: 0xffd97a,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const nightStringHaloOddMat = new THREE.SpriteMaterial({
    map: softGlowTex,
    color: 0xffe494,
    transparent: true,
    opacity: 0.66,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const wireMat = new THREE.LineBasicMaterial({ color: 0x1e293b });
  const dummy = new THREE.Object3D();
  let bulbIdx = 0;

  for (const [x1, z1, x2, z2] of spans) {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const wirePoints: THREE.Vector3[] = [];
    const wireSteps = swagsPerSide * 14;

    for (let s = 0; s <= wireSteps; s++) {
      const t = s / wireSteps;
      const swagPhase = (t * swagsPerSide) % 1;
      const sag = Math.sin(swagPhase * Math.PI) * 0.82;
      wirePoints.push(new THREE.Vector3(x1 + dx * t, 5.6 - sag, z1 + dz * t));
    }
    const wireGeo = new THREE.BufferGeometry().setFromPoints(wirePoints);
    const wireLine = new THREE.Line(wireGeo, wireMat);
    nightGroup.add(wireLine);
    nightMedHighOnlyObjects.push(wireLine);

    for (let swag = 0; swag < swagsPerSide; swag++) {
      for (let b = 1; b <= bulbsPerSwag; b++) {
        const localT = b / (bulbsPerSwag + 1);
        const globalT = (swag + localT) / swagsPerSide;
        const sag = Math.sin(localT * Math.PI) * 0.82;
        const bx = x1 + dx * globalT;
        const by = 5.6 - sag - 0.14;
        const bz = z1 + dz * globalT;

        dummy.position.set(bx, by, bz);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        bulbsInstanced.setMatrixAt(bulbIdx, dummy.matrix);

        const haloSprite = new THREE.Sprite(
          bulbIdx % 2 === 0 ? nightStringHaloEvenMat : nightStringHaloOddMat,
        );
        haloSprite.position.set(bx, by, bz);
        haloSprite.scale.set(1.28, 1.28, 1);
        haloSprite.renderOrder = 3;
        nightGroup.add(haloSprite);
        nightMedHighOnlyObjects.push(haloSprite);

        bulbIdx++;
      }
    }
  }

  bulbsInstanced.instanceMatrix.needsUpdate = true;
  bulbsInstanced.computeBoundingSphere();
  nightGroup.add(bulbsInstanced);

  // Ultra-cheap 1-draw-call merged festoon wire mesh for Low Night Mode
  let lowStringWiresMesh: THREE.Mesh | null = null;
  {
    const baseWireSeg = new THREE.CylinderGeometry(0.032, 0.032, 1, 4, 1, true).toNonIndexed();
    for (const key of Object.keys(baseWireSeg.attributes)) {
      if (key !== 'position') baseWireSeg.deleteAttribute(key);
    }
    const wireGeos: THREE.BufferGeometry[] = [];
    const wireUp = new THREE.Vector3(0, 1, 0);
    const wireQuat = new THREE.Quaternion();
    const wireScale = new THREE.Vector3(1, 1, 1);
    const wireMat4 = new THREE.Matrix4();
    const wireMid = new THREE.Vector3();
    const wireDelta = new THREE.Vector3();

    const lowSegsPerSwag = 8;
    const lowSteps = swagsPerSide * lowSegsPerSwag;
    for (const [x1, z1, x2, z2] of spans) {
      const dx = x2 - x1;
      const dz = z2 - z1;
      let prevPt: THREE.Vector3 | null = null;
      for (let s = 0; s <= lowSteps; s++) {
        const t = s / lowSteps;
        const swagPhase = (t * swagsPerSide) % 1;
        const sag = Math.sin(swagPhase * Math.PI) * 0.82;
        const pt = new THREE.Vector3(x1 + dx * t, 5.6 - sag, z1 + dz * t);
        if (prevPt) {
          wireDelta.subVectors(pt, prevPt);
          const len = wireDelta.length();
          if (len > 0.001) {
            wireMid.addVectors(prevPt, pt).multiplyScalar(0.5);
            wireQuat.setFromUnitVectors(wireUp, wireDelta.divideScalar(len));
            wireScale.set(1, len, 1);
            wireMat4.compose(wireMid, wireQuat, wireScale);
            const g = baseWireSeg.clone();
            g.applyMatrix4(wireMat4);
            wireGeos.push(g);
          }
        }
        prevPt = pt;
      }
    }
    baseWireSeg.dispose();
    if (wireGeos.length > 0) {
      const mergedWireGeo = mergeGeometries(wireGeos, false);
      for (const g of wireGeos) g.dispose();
      if (mergedWireGeo) {
        const lowWireMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
        lowStringWiresMesh = new THREE.Mesh(mergedWireGeo, lowWireMat);
        lowStringWiresMesh.castShadow = false;
        lowStringWiresMesh.receiveShadow = false;
        lowStringWiresMesh.matrixAutoUpdate = false;
        lowStringWiresMesh.visible = false;
        nightGroup.add(lowStringWiresMesh);
      }
    }
  }

  root.add(nightGroup);

  // ---------------------------------------------------------------------------
  // 3b. Decorative Park Perimeter: Low-Poly Park Trees & Trimmed Hedges (Day & Night, Zero Collision)
  // ---------------------------------------------------------------------------
  const parkPerimeterGroup = new THREE.Group();
  parkPerimeterGroup.name = 'sports_yard:park_perimeter';
  const parkDecorGroup = new THREE.Group();
  parkDecorGroup.name = 'sports_yard:park_decor';
  parkPerimeterGroup.add(parkDecorGroup);

  const parkTrunkDayHex = 0x7c5836;
  const parkTrunkNightHex = 0x3b2c22;
  const parkTreeDayHexes = [0x52b75b, 0x68c762, 0x3fa34d];
  const parkTreeNightHexes = [0x264a38, 0x2c523d, 0x1f3d2e];
  const parkHedgeDayHex = 0x49a852;
  const parkHedgeNightHex = 0x224432;
  const hedgeCurbDayHex = 0xd6d3cb;
  const hedgeCurbNightHex = 0x4e5c70;

  const parkTrunkMat = new THREE.MeshStandardMaterial({
    color: parkTrunkDayHex,
    roughness: 0.92,
    metalness: 0.0,
    flatShading: true,
  });
  const parkTreeMats = parkTreeDayHexes.map(
    (hex) =>
      new THREE.MeshStandardMaterial({
        color: hex,
        roughness: 0.88,
        metalness: 0.0,
        flatShading: true,
      }),
  );
  const parkHedgeMat = new THREE.MeshStandardMaterial({
    color: parkHedgeDayHex,
    roughness: 0.9,
    metalness: 0.0,
    flatShading: true,
  });
  const hedgeCurbMat = new THREE.MeshStandardMaterial({
    color: hedgeCurbDayHex,
    roughness: 0.86,
    metalness: 0.02,
  });

  // Stylized Low-Poly Park Trees (22 trees in a natural ring outside bleachers & floodlight poles)
  const treeBaseY = -0.06;
  const treeTrunkGeo = new THREE.CylinderGeometry(0.22, 0.38, 1.0, 7);
  const treeBranchGeo = new THREE.CylinderGeometry(0.11, 0.16, 1.0, 6);
  const treeCrownIcoGeo = new THREE.IcosahedronGeometry(1.55, 0);
  const treeCrownDodecGeo = new THREE.DodecahedronGeometry(1.42, 0);

  const treeSpecs: Array<{
    x: number;
    z: number;
    height: number;
    col: number;
    rot: number;
    crownScale: number;
  }> = [
    // North park grove
    { x: -24, z: -36, height: 6.4, col: 0, rot: 0.3, crownScale: 1.12 },
    { x: -12, z: -41, height: 5.5, col: 1, rot: 1.1, crownScale: 1.0 },
    { x: 11, z: -39, height: 7.1, col: 2, rot: 2.2, crownScale: 1.18 },
    { x: 25, z: -37, height: 5.8, col: 0, rot: 0.8, crownScale: 1.04 },
    { x: 0, z: -49, height: 7.4, col: 1, rot: 1.7, crownScale: 1.22 },
    // East park grove
    { x: 37, z: -24, height: 6.6, col: 2, rot: 2.6, crownScale: 1.14 },
    { x: 41, z: -10, height: 5.2, col: 0, rot: 0.5, crownScale: 0.96 },
    { x: 39, z: 12, height: 6.9, col: 1, rot: 1.9, crownScale: 1.16 },
    { x: 36, z: 26, height: 5.6, col: 2, rot: 2.9, crownScale: 1.02 },
    { x: 49, z: 2, height: 7.3, col: 0, rot: 1.3, crownScale: 1.2 },
    // South park grove
    { x: 23, z: 37, height: 6.2, col: 1, rot: 0.7, crownScale: 1.1 },
    { x: 10, z: 42, height: 4.9, col: 2, rot: 2.0, crownScale: 0.94 },
    { x: -11, z: 39, height: 6.8, col: 0, rot: 1.4, crownScale: 1.15 },
    { x: -24, z: 36, height: 5.7, col: 1, rot: 2.7, crownScale: 1.05 },
    { x: -2, z: 50, height: 7.5, col: 2, rot: 0.4, crownScale: 1.24 },
    // West park grove
    { x: -37, z: 23, height: 6.3, col: 0, rot: 1.8, crownScale: 1.12 },
    { x: -42, z: 9, height: 5.1, col: 1, rot: 0.9, crownScale: 0.95 },
    { x: -39, z: -12, height: 7.0, col: 2, rot: 2.5, crownScale: 1.18 },
    { x: -36, z: -25, height: 5.4, col: 0, rot: 1.2, crownScale: 1.0 },
    { x: -50, z: -2, height: 7.2, col: 1, rot: 2.1, crownScale: 1.2 },
    // Outer diagonal accent trees for fuller park skyline
    { x: -35, z: -38, height: 6.7, col: 2, rot: 0.6, crownScale: 1.16 },
    { x: 36, z: 38, height: 6.5, col: 0, rot: 1.5, crownScale: 1.14 },
  ];

  for (let i = 0; i < treeSpecs.length; i++) {
    const t = treeSpecs[i];
    const tree = new THREE.Group();
    tree.position.set(t.x, treeBaseY, t.z);
    tree.rotation.y = t.rot;

    const trunkH = t.height * 0.46;
    const trunk = new THREE.Mesh(treeTrunkGeo, parkTrunkMat);
    trunk.scale.set(1, trunkH, 1);
    trunk.position.y = trunkH / 2;
    trunk.castShadow = !isSoftwareGl;
    trunk.receiveShadow = true;
    tree.add(trunk);

    // Subtle angled side branch nub
    const branch = new THREE.Mesh(treeBranchGeo, parkTrunkMat);
    branch.scale.set(1, trunkH * 0.36, 1);
    branch.position.set(0.32, trunkH * 0.72, 0.08);
    branch.rotation.z = -0.68;
    tree.add(branch);

    const crownMatPrimary = parkTreeMats[t.col % parkTreeMats.length];
    const crownMatSecondary = parkTreeMats[(t.col + 1) % parkTreeMats.length];
    const primaryGeo = i % 2 === 0 ? treeCrownIcoGeo : treeCrownDodecGeo;
    const secondaryGeo = i % 2 === 0 ? treeCrownDodecGeo : treeCrownIcoGeo;

    const mainCrown = new THREE.Mesh(primaryGeo, crownMatPrimary);
    mainCrown.scale.set(t.crownScale * 1.12, t.crownScale * 0.92, t.crownScale * 1.08);
    mainCrown.position.set(0, trunkH + t.crownScale * 1.05, 0);
    mainCrown.castShadow = !isSoftwareGl;
    mainCrown.receiveShadow = true;
    tree.add(mainCrown);

    const upperPuff = new THREE.Mesh(secondaryGeo, crownMatSecondary);
    upperPuff.scale.set(t.crownScale * 0.78, t.crownScale * 0.72, t.crownScale * 0.78);
    upperPuff.position.set(-0.35 * t.crownScale, trunkH + t.crownScale * 1.85, 0.22 * t.crownScale);
    upperPuff.rotation.y = 0.8;
    upperPuff.castShadow = !isSoftwareGl;
    tree.add(upperPuff);

    const sidePuff = new THREE.Mesh(secondaryGeo, crownMatSecondary);
    sidePuff.scale.set(t.crownScale * 0.68, t.crownScale * 0.6, t.crownScale * 0.68);
    sidePuff.position.set(0.75 * t.crownScale, trunkH + t.crownScale * 0.82, -0.25 * t.crownScale);
    sidePuff.rotation.y = 1.4;
    tree.add(sidePuff);

    parkDecorGroup.add(tree);
  }

  // Trimmed Low-Poly Hedges arranged neatly along outer corners & sides outside the fence/bleachers
  const hedgeTuftGeo = new THREE.DodecahedronGeometry(0.62, 0);
  const buildHedgeRow = (cx: number, cz: number, length: number, rotY: number) => {
    const hedge = new THREE.Group();
    hedge.position.set(cx, treeBaseY, cz);
    hedge.rotation.y = rotY;

    // Low stone border curb
    const curbGeo = new THREE.BoxGeometry(length + 0.24, 0.16, 1.24);
    const curb = new THREE.Mesh(curbGeo, hedgeCurbMat);
    curb.position.y = 0.08;
    curb.receiveShadow = true;
    hedge.add(curb);

    // Main trimmed hedge block (height ~1.15)
    const bodyGeo = new THREE.BoxGeometry(length, 1.04, 1.05);
    const body = new THREE.Mesh(bodyGeo, parkHedgeMat);
    body.position.y = 0.14 + 0.52;
    body.castShadow = !isSoftwareGl;
    body.receiveShadow = true;
    hedge.add(body);

    // Subtle faceted top foliage crown puffs along the trimmed hedge so it reads lush & stylized
    const tuftCount = Math.max(3, Math.round(length / 1.45));
    for (let k = 0; k < tuftCount; k++) {
      const frac = tuftCount === 1 ? 0 : k / (tuftCount - 1) - 0.5;
      const tuft = new THREE.Mesh(hedgeTuftGeo, parkHedgeMat);
      tuft.scale.set(1.05, 0.42, 0.92);
      tuft.position.set(frac * (length - 0.9), 1.12 + (k % 2) * 0.04, ((k % 3) - 1) * 0.05);
      tuft.rotation.y = k * 0.7;
      hedge.add(tuft);
    }

    parkDecorGroup.add(hedge);
  };

  // Neat side hedge runs between the bleachers (±11) and corner floodlights (±25.6)
  buildHedgeRow(-17.8, -26.4, 7.6, 0);
  buildHedgeRow(17.8, -26.4, 7.6, 0);
  buildHedgeRow(-17.8, 26.4, 7.6, 0);
  buildHedgeRow(17.8, 26.4, 7.6, 0);
  buildHedgeRow(-26.4, -17.8, 7.6, Math.PI / 2);
  buildHedgeRow(-26.4, 17.8, 7.6, Math.PI / 2);
  buildHedgeRow(26.4, -17.8, 7.6, Math.PI / 2);
  buildHedgeRow(26.4, 17.8, 7.6, Math.PI / 2);

  // Outer corner L-hedges framing outside the corner floodlight towers
  buildHedgeRow(-26.2, -30.2, 6.4, 0);
  buildHedgeRow(-30.2, -26.2, 6.4, Math.PI / 2);
  buildHedgeRow(26.2, -30.2, 6.4, 0);
  buildHedgeRow(30.2, -26.2, 6.4, Math.PI / 2);
  buildHedgeRow(26.2, 30.2, 6.4, 0);
  buildHedgeRow(30.2, 26.2, 6.4, Math.PI / 2);
  buildHedgeRow(-26.2, 30.2, 6.4, 0);
  buildHedgeRow(-30.2, 26.2, 6.4, Math.PI / 2);

  // Far Outer Park Perimeter Hedge & Bush Boundary (instanced walls + low-poly bush clusters)
  const outerHedgeHalf = 58.0;
  const outerHedgeThick = 2.3;
  const outerHedgeHeight = 2.75;

  const outerHedgeWallDayHex = 0x244a2b;
  const outerHedgeWallNightHex = 0x14261f;
  const outerBushDayColors = [
    new THREE.Color(0x295330),
    new THREE.Color(0x2e582c),
    new THREE.Color(0x214428),
  ];
  const outerBushNightColors = [
    new THREE.Color(0x172c22),
    new THREE.Color(0x1a3021),
    new THREE.Color(0x12221c),
  ];

  const outerHedgeWallGeo = new THREE.BoxGeometry(1, 1, 1);
  const outerHedgeWallMat = new THREE.MeshStandardMaterial({
    color: outerHedgeWallDayHex,
    roughness: 0.9,
    metalness: 0.0,
    flatShading: true,
  });

  const outerHedgeWallInstanced = new THREE.InstancedMesh(
    outerHedgeWallGeo,
    outerHedgeWallMat,
    4,
  );
  outerHedgeWallInstanced.castShadow = false;
  outerHedgeWallInstanced.receiveShadow = !isSoftwareGl;

  const outerWallDummy = new THREE.Object3D();
  const outerWallY = treeBaseY + outerHedgeHeight / 2;
  const outerWallSpanX = outerHedgeHalf * 2 + outerHedgeThick;
  const outerWallSpanZ = outerHedgeHalf * 2 - outerHedgeThick;
  const outerWallSpecs: Array<[number, number, number, number]> = [
    [0, -outerHedgeHalf, outerWallSpanX, outerHedgeThick], // North
    [0, outerHedgeHalf, outerWallSpanX, outerHedgeThick], // South
    [-outerHedgeHalf, 0, outerHedgeThick, outerWallSpanZ], // West
    [outerHedgeHalf, 0, outerHedgeThick, outerWallSpanZ], // East
  ];

  for (let i = 0; i < outerWallSpecs.length; i++) {
    const [wx, wz, sx, sz] = outerWallSpecs[i];
    outerWallDummy.position.set(wx, outerWallY, wz);
    outerWallDummy.rotation.set(0, 0, 0);
    outerWallDummy.scale.set(sx, outerHedgeHeight, sz);
    outerWallDummy.updateMatrix();
    outerHedgeWallInstanced.setMatrixAt(i, outerWallDummy.matrix);
  }
  outerHedgeWallInstanced.instanceMatrix.needsUpdate = true;
  outerHedgeWallInstanced.computeBoundingSphere();
  parkPerimeterGroup.add(outerHedgeWallInstanced);

  const outerBushRand = (seed: number): number => {
    const v = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
    return v - Math.floor(v);
  };

  interface OuterBushSpec {
    x: number;
    y: number;
    z: number;
    rx: number;
    ry: number;
    rz: number;
    sx: number;
    sy: number;
    sz: number;
    shadeIdx: number;
  }

  const outerBushSpecs: OuterBushSpec[] = [];
  let bushSeed = 1;
  const nextBushRand = (): number => outerBushRand(bushSeed++);

  const pushOuterBush = (
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    shadeIdx: number,
  ) => {
    outerBushSpecs.push({
      x,
      y,
      z,
      rx: (nextBushRand() - 0.5) * 0.42,
      ry: nextBushRand() * Math.PI * 2,
      rz: (nextBushRand() - 0.5) * 0.42,
      sx,
      sy,
      sz,
      shadeIdx: shadeIdx % 3,
    });
  };

  // Top undulating bush line along all 4 sides
  const topStep = 2.25;
  const topSpanLimit = outerHedgeHalf - 0.8;
  for (let side = 0; side < 4; side++) {
    const isHoriz = side < 2;
    const sign = side % 2 === 0 ? -1 : 1;
    for (let along = -topSpanLimit; along <= topSpanLimit + 0.001; along += topStep) {
      const jitterAlong = (nextBushRand() - 0.5) * 0.55;
      const jitterCross = (nextBushRand() - 0.5) * 0.7;
      const jitterY = (nextBushRand() - 0.5) * 0.24;
      const sx = 1.24 + nextBushRand() * 0.42;
      const sy = 0.72 + nextBushRand() * 0.42;
      const sz = 1.18 + nextBushRand() * 0.42;

      const bx = isHoriz ? along + jitterAlong : sign * outerHedgeHalf + jitterCross;
      const bz = isHoriz ? sign * outerHedgeHalf + jitterCross : along + jitterAlong;
      const by = treeBaseY + outerHedgeHeight - 0.1 + jitterY;
      pushOuterBush(
        bx,
        by,
        bz,
        isHoriz ? sx : sz,
        sy,
        isHoriz ? sz : sx,
        Math.floor(nextBushRand() * 3),
      );
    }
  }

  // Inward-facing lower/mid flank clusters to break up vertical wall faces
  const flankStep = 4.6;
  const flankLimit = outerHedgeHalf - 2.6;
  for (let side = 0; side < 4; side++) {
    const isHoriz = side < 2;
    const sign = side % 2 === 0 ? -1 : 1;
    for (let along = -flankLimit; along <= flankLimit + 0.001; along += flankStep) {
      const jitterAlong = (nextBushRand() - 0.5) * 0.8;
      const inwardPos = sign * (outerHedgeHalf - outerHedgeThick * 0.55 - nextBushRand() * 0.45);
      const sx = 1.12 + nextBushRand() * 0.42;
      const sy = 0.78 + nextBushRand() * 0.38;
      const sz = 0.96 + nextBushRand() * 0.36;

      const bx = isHoriz ? along + jitterAlong : inwardPos;
      const bz = isHoriz ? inwardPos : along + jitterAlong;
      const by = treeBaseY + 0.75 + nextBushRand() * 1.1;
      pushOuterBush(
        bx,
        by,
        bz,
        isHoriz ? sx : sz,
        sy,
        isHoriz ? sz : sx,
        Math.floor(nextBushRand() * 3),
      );
    }
  }

  // 4 corner bush clusters to round the outer corners
  const cornerOffsets: Array<[number, number]> = [
    [-outerHedgeHalf, -outerHedgeHalf],
    [outerHedgeHalf, -outerHedgeHalf],
    [outerHedgeHalf, outerHedgeHalf],
    [-outerHedgeHalf, outerHedgeHalf],
  ];
  for (let c = 0; c < cornerOffsets.length; c++) {
    const [cx, cz] = cornerOffsets[c];
    pushOuterBush(
      cx,
      treeBaseY + outerHedgeHeight - 0.28,
      cz,
      1.65,
      1.12,
      1.65,
      c % 3,
    );
  }

  const outerBushGeo = new THREE.IcosahedronGeometry(1.0, 0);
  const outerBushMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.0,
    flatShading: true,
  });

  const outerBushInstanced = new THREE.InstancedMesh(
    outerBushGeo,
    outerBushMat,
    outerBushSpecs.length,
  );
  outerBushInstanced.castShadow = false;
  outerBushInstanced.receiveShadow = !isSoftwareGl;

  const outerBushShadeIndices = new Uint8Array(outerBushSpecs.length);
  const outerBushDummy = new THREE.Object3D();

  for (let i = 0; i < outerBushSpecs.length; i++) {
    const b = outerBushSpecs[i];
    outerBushDummy.position.set(b.x, b.y, b.z);
    outerBushDummy.rotation.set(b.rx, b.ry, b.rz);
    outerBushDummy.scale.set(b.sx, b.sy, b.sz);
    outerBushDummy.updateMatrix();
    outerBushInstanced.setMatrixAt(i, outerBushDummy.matrix);
    outerBushShadeIndices[i] = b.shadeIdx;
  }
  outerBushInstanced.instanceMatrix.needsUpdate = true;
  outerBushInstanced.computeBoundingSphere();

  const applyOuterBushPalette = (night: boolean): void => {
    const palette = night ? outerBushNightColors : outerBushDayColors;
    for (let i = 0; i < outerBushShadeIndices.length; i++) {
      outerBushInstanced.setColorAt(i, palette[outerBushShadeIndices[i]]);
    }
    if (outerBushInstanced.instanceColor) {
      outerBushInstanced.instanceColor.needsUpdate = true;
    }
  };
  applyOuterBushPalette(false);

  parkPerimeterGroup.add(outerBushInstanced);


  root.add(parkPerimeterGroup);

  // ---------------------------------------------------------------------------
  // 3c. Low-Tier Merged Backdrop Geometry (bleachers + floodlight towers + trees/hedges)
  // Collapses ~430 individual draw calls into ~16 merged meshes strictly for Low mode.
  // ---------------------------------------------------------------------------
  root.updateMatrixWorld(true);

  const normalizeGeoForMerge = (src: THREE.BufferGeometry, worldMatrix: THREE.Matrix4): THREE.BufferGeometry => {
    const g = src.index ? src.toNonIndexed() : src.clone();
    g.applyMatrix4(worldMatrix);
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal') {
        g.deleteAttribute(key);
      }
    }
    return g;
  };

  const lowBackdropGroup = new THREE.Group();
  lowBackdropGroup.name = 'sports_yard:low_backdrop';
  lowBackdropGroup.visible = false;

  const backdropBuckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const collectGroupMeshes = (
    container: THREE.Object3D,
    skipNames: Set<string> = new Set(),
  ): void => {
    container.traverse((obj) => {
      if (skipNames.has(obj.name)) return;
      let ancestor: THREE.Object3D | null = obj.parent;
      while (ancestor && ancestor !== container) {
        if (skipNames.has(ancestor.name)) return;
        ancestor = ancestor.parent;
      }
      if (!(obj instanceof THREE.Mesh) || obj instanceof THREE.InstancedMesh) return;
      if (Array.isArray(obj.material)) return;
      const list = backdropBuckets.get(obj.material) ?? [];
      list.push(normalizeGeoForMerge(obj.geometry, obj.matrixWorld));
      backdropBuckets.set(obj.material, list);
    });
  };

  collectGroupMeshes(bleachersGroup);
  collectGroupMeshes(floodTowersGroup, new Set(['sports_yard:night_head_glow']));
  collectGroupMeshes(parkDecorGroup);

  for (const [mat, geos] of backdropBuckets) {
    if (geos.length === 0) continue;
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    lowBackdropGroup.add(mesh);
  }
  root.add(lowBackdropGroup);

  // Merge the 64 night floodlight bulb cells into 1 draw call for Low Night Mode
  let lowNightFloodBulbsMesh: THREE.Mesh | null = null;
  const bulbGeos: THREE.BufferGeometry[] = [];
  for (const glowGroup of nightTowerGlowGroups) {
    glowGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh && !(obj instanceof THREE.InstancedMesh)) {
        bulbGeos.push(normalizeGeoForMerge(obj.geometry, obj.matrixWorld));
      }
    });
  }
  if (bulbGeos.length > 0) {
    const mergedBulbs = mergeGeometries(bulbGeos, false);
    for (const g of bulbGeos) g.dispose();
    if (mergedBulbs) {
      lowNightFloodBulbsMesh = new THREE.Mesh(mergedBulbs, floodBulbMat);
      lowNightFloodBulbsMesh.visible = false;
      root.add(lowNightFloodBulbsMesh);
    }
  }

  // ---------------------------------------------------------------------------
  // 4. Map Lifecycle Methods (setNightMode, setGraphicsTier, update, dispose)
  // ---------------------------------------------------------------------------
  const stdToLambert = new Map<THREE.MeshStandardMaterial, THREE.MeshLambertMaterial>();
  const lambertToStd = new Map<THREE.MeshLambertMaterial, THREE.MeshStandardMaterial>();
  let grassLambertMat: THREE.MeshLambertMaterial | null = null;
  let floorLambertMat: THREE.MeshLambertMaterial | null = null;
  let dasherLambertMat: THREE.MeshLambertMaterial | null = null;
  let fenceLambertMat: THREE.MeshLambertMaterial | null = null;
  let steelPostLambertMat: THREE.MeshLambertMaterial | null = null;
  const syncedColorMaterials: THREE.MeshStandardMaterial[] = [];

  const ensureLambertMaterials = (): void => {
    if (stdToLambert.size > 0) return;

    const registerLambert = (
      std: THREE.MeshStandardMaterial,
      opts: { untextured?: boolean } = {},
    ): THREE.MeshLambertMaterial => {
      const lam = new THREE.MeshLambertMaterial({
        color: std.color,
        map: opts.untextured ? null : std.map,
        emissive: std.emissive,
        emissiveMap: opts.untextured ? null : std.emissiveMap,
        emissiveIntensity: std.emissiveIntensity,
        transparent: std.transparent,
        alphaTest: std.alphaTest,
        side: std.side,
        flatShading: std.flatShading,
      });
      stdToLambert.set(std, lam);
      lambertToStd.set(lam, std);
      return lam;
    };

    grassLambertMat = registerLambert(grassMat, { untextured: true });
    floorLambertMat = registerLambert(floorMat);
    dasherLambertMat = registerLambert(dasherMat);
    fenceLambertMat = registerLambert(fenceMat);
    steelPostLambertMat = registerLambert(steelPostMat);
    registerLambert(cushionWhiteMat);
    registerLambert(rubberBaseMat);
    for (const pm of pastelMats) registerLambert(pm);
    for (const bm of pastelBumperMats) registerLambert(bm);

    // Bleachers, floodlight towers, park trees/hedges & outer perimeter bushes
    registerLambert(frameMat);
    for (const bm of benchMats) registerLambert(bm);
    registerLambert(towerSteelMat);
    registerLambert(towerAccentMat);
    registerLambert(towerConcreteMat);
    registerLambert(hoodDarkMat);
    registerLambert(unlitLampFaceMat);
    for (const m of [
      parkTrunkMat,
      ...parkTreeMats,
      parkHedgeMat,
      hedgeCurbMat,
      outerHedgeWallMat,
    ]) {
      registerLambert(m);
      syncedColorMaterials.push(m);
    }
    registerLambert(outerBushMat);
  };

  const syncLambertNightState = (): void => {
    if (stdToLambert.size === 0) return;
    if (grassLambertMat) {
      grassLambertMat.color.setHex(nightMode ? 0x1d352d : 0x5cc471);
    }
    if (floorLambertMat) {
      floorLambertMat.color.copy(floorMat.color);
    }
    if (dasherLambertMat) {
      dasherLambertMat.color.copy(dasherMat.color);
    }
    if (fenceLambertMat) {
      fenceLambertMat.color.copy(fenceMat.color);
    }
    if (steelPostLambertMat) {
      steelPostLambertMat.color.copy(steelPostMat.color);
    }
    for (const m of syncedColorMaterials) {
      const lam = stdToLambert.get(m);
      if (lam) {
        lam.color.copy(m.color);
      }
    }
    for (const pm of pastelMats) {
      const lam = stdToLambert.get(pm);
      if (lam) {
        lam.color.copy(pm.color);
        lam.emissive.copy(pm.emissive);
        lam.emissiveIntensity = nightMode ? pm.emissiveIntensity * 0.78 : 0;
      }
    }
  };

  const setNightMode = (enabled: boolean): void => {
    nightMode = enabled;

    if (enabled) {
      floorMat.color.setHex(0x8ea8cc);
      floorMat.emissiveIntensity = 0;
      floorMat.roughness = 0.36;
      floorMat.metalness = 0.08;
      grassMat.color.setHex(0x27403a);
      markingsMat.color.setHex(0x9ec5e6);
      dasherMat.color.setHex(0x9fb2cc);
      fenceMat.color.setHex(0xb8c7dc);
      steelPostMat.color.setHex(0xa6b7ce);
      parkTrunkMat.color.setHex(parkTrunkNightHex);
      parkHedgeMat.color.setHex(parkHedgeNightHex);
      hedgeCurbMat.color.setHex(hedgeCurbNightHex);
      outerHedgeWallMat.color.setHex(outerHedgeWallNightHex);
      applyOuterBushPalette(true);
      for (let i = 0; i < parkTreeMats.length; i++) {
        parkTreeMats[i].color.setHex(parkTreeNightHexes[i]);
      }
    } else {
      floorMat.color.setHex(0xdcd6c8);
      floorMat.emissiveIntensity = 0;
      floorMat.roughness = 0.92;
      floorMat.metalness = 0.0;
      grassMat.color.setHex(0xeaf5e8);
      markingsMat.color.setHex(0xffffff);
      dasherMat.color.setHex(0xffffff);
      fenceMat.color.setHex(0xffffff);
      steelPostMat.color.setHex(0xf1f5f9);
      parkTrunkMat.color.setHex(parkTrunkDayHex);
      parkHedgeMat.color.setHex(parkHedgeDayHex);
      hedgeCurbMat.color.setHex(hedgeCurbDayHex);
      outerHedgeWallMat.color.setHex(outerHedgeWallDayHex);
      applyOuterBushPalette(false);
      for (let i = 0; i < parkTreeMats.length; i++) {
        parkTreeMats[i].color.setHex(parkTreeDayHexes[i]);
      }
    }

    for (const item of nightEmissiveBarriers) {
      if (enabled) {
        item.mat.emissive.setHex(0xffffff);
        item.mat.emissiveIntensity = item.nightIntensity;
      } else {
        item.mat.emissiveIntensity = 0;
      }
      item.mat.color.setHex(enabled ? item.nightColorHex : 0xffffff);
    }
    for (const bumper of nightBumperMats) {
      bumper.mat.emissiveIntensity = 0;
    }

    syncLambertNightState();

    const isLow = graphicsTier === 'low';
    const showHighNightFX = enabled && !isLow;
    // Keep bulbsInstanced lit in Low Night Mode (1 draw call), hide heavy additive beams/pools/halos/wires
    nightGroup.visible = enabled;
    for (const obj of nightMedHighOnlyObjects) {
      obj.visible = showHighNightFX;
    }
    for (const glowGroup of nightTowerGlowGroups) {
      glowGroup.visible = showHighNightFX;
    }
    if (lowNightFloodBulbsMesh) {
      lowNightFloodBulbsMesh.visible = enabled && isLow;
    }
    if (lowStringWiresMesh) {
      lowStringWiresMesh.visible = enabled && isLow;
    }
    for (const light of nightFloodLights) {
      light.visible = showHighNightFX;
    }
    for (const beam of nightFloodBeams) {
      beam.visible = showHighNightFX;
    }
    for (const pool of nightFloorPools) {
      pool.visible = showHighNightFX;
    }
  };

  const setGraphicsTier = (tier: GraphicsQuality): void => {
    const prevTier = graphicsTier;
    graphicsTier = tier;
    const isLow = tier === 'low';
    const isMedOrLow = tier !== 'high';

    const receiveShadow = !isMedOrLow && !isSoftwareGl;
    outerHedgeWallInstanced.receiveShadow = receiveShadow;
    outerBushInstanced.receiveShadow = receiveShadow;

    // Low mode swaps unmerged bleachers/towers/trees for pre-merged backdrop meshes (banners stay hidden)
    bleachersGroup.visible = !isLow;
    bannersGroup.visible = !isLow;
    floodTowersGroup.visible = !isLow;
    parkDecorGroup.visible = !isLow;
    parkPerimeterGroup.visible = true;
    lowBackdropGroup.visible = isLow;

    // Anisotropy reduction strictly in Low mode
    const targetAniso = isLow ? 1 : Math.max(1, maxAnisotropy);
    for (const tex of ownedTextures) {
      tex.anisotropy = targetAniso;
    }

    if (isLow) {
      ensureLambertMaterials();
      syncLambertNightState();
    }

    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (isLow) {
        if (obj.material instanceof THREE.MeshStandardMaterial) {
          const lam = stdToLambert.get(obj.material);
          if (lam) obj.material = lam;
        }
        obj.updateMatrix();
        obj.matrixAutoUpdate = false;
      } else {
        if (obj.material instanceof THREE.MeshLambertMaterial) {
          const std = lambertToStd.get(obj.material);
          if (std) obj.material = std;
        }
        if (prevTier === 'low') {
          obj.matrixAutoUpdate = true;
        }
      }
    });

    // Re-sync Night props & lights cleanly whenever switching into/out of Low mode
    if ((prevTier === 'low') !== isLow) {
      setNightMode(nightMode);
    }
  };

  const setLowGraphics = (enabled: boolean): void => {
    setGraphicsTier(enabled ? 'medium' : 'high');
  };

  const update = (dt: number): void => {
    if (graphicsTier === 'low') return;
    elapsedSec += dt;

    // Gentle breezy flutter on festival banners & pennant garlands
    for (let i = 0; i < flutterBanners.length; i++) {
      const b = flutterBanners[i];
      b.mesh.rotation.y = b.baseRotY + Math.sin(elapsedSec * 3.2 + b.phase) * 0.16;
    }

    // Gentle twinkling festival string-light halos when Night Mode is active
    if (nightMode) {
      nightStringHaloEvenMat.opacity = 0.64 + Math.sin(elapsedSec * 2.6) * 0.1;
      nightStringHaloOddMat.opacity = 0.64 + Math.cos(elapsedSec * 2.6) * 0.1;
    }
  };

  const dispose = (): void => {
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const textures = new Set<THREE.Texture>(ownedTextures);

    for (const std of stdToLambert.keys()) materials.add(std);
    for (const lam of lambertToStd.keys()) materials.add(lam);

    const collectMaterialTextures = (mat: THREE.Material) => {
      const m = mat as unknown as Record<string, unknown>;
      const texKeys = [
        'map',
        'emissiveMap',
        'alphaMap',
        'roughnessMap',
        'metalnessMap',
        'normalMap',
        'aoMap',
        'bumpMap',
        'lightMap',
        'specularMap',
      ];
      for (const key of texKeys) {
        const val = m[key];
        if (val instanceof THREE.Texture) {
          textures.add(val);
        }
      }
    };

    root.traverse((obj) => {
      if (obj instanceof THREE.InstancedMesh) {
        obj.dispose();
      }
      if (
        obj instanceof THREE.Mesh ||
        obj instanceof THREE.Line ||
        obj instanceof THREE.Points
      ) {
        if (obj.geometry) {
          geometries.add(obj.geometry);
        }
        if (Array.isArray(obj.material)) {
          for (const mat of obj.material) {
            materials.add(mat);
            collectMaterialTextures(mat);
          }
        } else if (obj.material) {
          materials.add(obj.material);
          collectMaterialTextures(obj.material);
        }
      } else if (obj instanceof THREE.Sprite) {
        if (obj.material) {
          materials.add(obj.material);
          collectMaterialTextures(obj.material);
        }
      }
    });

    root.clear();

    for (const geo of geometries) geo.dispose();
    for (const mat of materials) mat.dispose();
    for (const tex of textures) tex.dispose();

    stdToLambert.clear();
    lambertToStd.clear();
    wallMeshes.length = 0;
    flutterBanners.length = 0;
    nightEmissiveBarriers.length = 0;
    nightBumperMats.length = 0;
    nightFloodLights.length = 0;
    nightTowerGlowGroups.length = 0;
    nightFloodBeams.length = 0;
    nightFloorPools.length = 0;
    ownedTextures.length = 0;
  };

  return {
    id: 'sports_yard',
    root,
    wallMeshes,
    setNightMode,
    setLowGraphics,
    setGraphicsTier,
    update,
    dispose,
  };
}
