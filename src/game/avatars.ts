import { defaultAvatarConfig, hairColors, skinTones, type AvatarConfig } from '../shared/avatarCatalog.ts';
import { faceDecal } from './avatarFace.ts';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as THREE from 'three';

export interface AgentAvatar {
  configKey: string;
  group: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  backPlateMat: THREE.MeshBasicMaterial;
  backPlateTex: THREE.CanvasTexture;
  realCodeCanvas: HTMLCanvasElement;
  realCodeTexture: THREE.CanvasTexture;
  cachedRealCode: string | null;
  isShowingMasked: boolean;
  currentCode: string;
  accentColor: string;
  isDecoy: boolean;
  setBackplateCode: (code: string) => void;
  updateCode: (code: string) => void;
  punch: (side: number) => void;
  setWalkCycle: (frameDist: number, forwardSpeed: number, strafeSpeed: number,
    stunned: boolean, timeSec: number, turnRate: number, dt: number) => void;
  setLowGraphicsMode?: (low: boolean) => void;
  dispose: () => void;
}

export interface SportsKit {
  hoodie: string;
  secondary: string;
  shorts: string;
  headwear: string;
  headwearStyle: 'cap' | 'visor';
  sneakerAccent: string;
  skin: string;
}

const SPORTS_KIT_MAP: Record<string, SportsKit> = {
  '#06B6D4': {
    // Team Sky Blue
    hoodie: '#2596FF',
    secondary: '#FFFDF7',
    shorts: '#1E3A8A',
    headwear: '#38BDF8',
    headwearStyle: 'cap',
    sneakerAccent: '#0EA5E9',
    skin: '#FCD5B5',
  },
  '#EC4899': {
    // Team Hot Pink
    hoodie: '#EC4899',
    secondary: '#FFF8FA',
    shorts: '#334155',
    headwear: '#F472B6',
    headwearStyle: 'cap',
    sneakerAccent: '#DB2777',
    skin: '#F3C19D',
  },
  '#84CC16': {
    // Team Mint / Park Green
    hoodie: '#22C55E',
    secondary: '#FFFDF7',
    shorts: '#1E293B',
    headwear: '#4ADE80',
    headwearStyle: 'cap',
    sneakerAccent: '#16A34A',
    skin: '#FFE0BD',
  },
  '#F59E0B': {
    // Team Sunshine Yellow
    hoodie: '#FACC15',
    secondary: '#FFFDF7',
    shorts: '#1E293B',
    headwear: '#F59E0B',
    headwearStyle: 'cap',
    sneakerAccent: '#EAB308',
    skin: '#E8B088',
  },
  '#A855F7': {
    // Team Grape Violet
    hoodie: '#8B5CF6',
    secondary: '#FFFDF7',
    shorts: '#1E293B',
    headwear: '#A78BFA',
    headwearStyle: 'cap',
    sneakerAccent: '#7C3AED',
    skin: '#FAD3B2',
  },
  '#FB7185': {
    // Team Coral Orange
    hoodie: '#FB7185',
    secondary: '#FFFDF7',
    shorts: '#0F766E',
    headwear: '#FB923C',
    headwearStyle: 'cap',
    sneakerAccent: '#F97316',
    skin: '#F7C9A6',
  },
  '#EF4444': {
    // Team Crimson Red
    hoodie: '#DC2626',
    secondary: '#FFFDF7',
    shorts: '#111827',
    headwear: '#EF4444',
    headwearStyle: 'cap',
    sneakerAccent: '#B91C1C',
    skin: '#FCD5B5',
  },
  '#334155': {
    // Team Stealth Slate / Onyx
    hoodie: '#334155',
    secondary: '#FFFDF7',
    shorts: '#0F172A',
    headwear: '#64748B',
    headwearStyle: 'cap',
    sneakerAccent: '#475569',
    skin: '#F3C19D',
  },
};

export function resolveSportsKit(accentColor: string): SportsKit {
  const key = accentColor.toUpperCase();
  if (SPORTS_KIT_MAP[key]) return SPORTS_KIT_MAP[key];
  return {
    hoodie: accentColor,
    secondary: '#FFFDF7',
    shorts: '#1E293B',
    headwear: '#' + new THREE.Color(accentColor).offsetHSL(0,0,.12).getHexString(),
    headwearStyle: 'cap',
    sneakerAccent: accentColor,
    skin: '#FCD5B5',
  };
}

let cachedShadowTex: THREE.CanvasTexture | null = null;

function getContactShadowTexture(): THREE.CanvasTexture {
  if (cachedShadowTex) return cachedShadowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(22, 34, 58, 0.56)');
  grad.addColorStop(0.55, 'rgba(22, 34, 58, 0.24)');
  grad.addColorStop(1, 'rgba(22, 34, 58, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  cachedShadowTex = new THREE.CanvasTexture(canvas);
  cachedShadowTex.colorSpace = THREE.SRGBColorSpace;
  return cachedShadowTex;
}

let cachedSpiralEyeTex: THREE.CanvasTexture | null = null;
let cachedSpiralEyeMat: THREE.MeshBasicMaterial | null = null;
let cachedWavyMouthTex: THREE.CanvasTexture | null = null;
let cachedWavyMouthMat: THREE.MeshBasicMaterial | null = null;
let cachedStunBrowMat: THREE.MeshBasicMaterial | null = null;

/**
 * Shared 128x128 transparent cartoon spiral eye texture (no white backing) drawn on the face.
 */
function getSpiralEyeTexture(): THREE.CanvasTexture {
  if (cachedSpiralEyeTex) return cachedSpiralEyeTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  ctx.strokeStyle = '#352333';
  ctx.lineWidth = 11;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const cx = 64;
  const cy = 64;
  const turns = 2.25;
  const maxRadius = 49;
  const steps = 96;

  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const angle = t * turns * Math.PI * 2;
    const r = 2 + t * maxRadius;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  cachedSpiralEyeTex = new THREE.CanvasTexture(canvas);
  cachedSpiralEyeTex.colorSpace = THREE.SRGBColorSpace;
  cachedSpiralEyeTex.needsUpdate = true;
  return cachedSpiralEyeTex;
}

function getSpiralEyeMaterial(): THREE.MeshBasicMaterial {
  if (cachedSpiralEyeMat) return cachedSpiralEyeMat;
  cachedSpiralEyeMat = new THREE.MeshBasicMaterial({
    map: getSpiralEyeTexture(),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    side: THREE.DoubleSide,
  });
  return cachedSpiralEyeMat;
}

/**
 * Shared 128x64 transparent cartoon wavy/squiggly dazed mouth texture.
 */
function getWavyMouthTexture(): THREE.CanvasTexture {
  if (cachedWavyMouthTex) return cachedWavyMouthTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 64);

  ctx.strokeStyle = '#352333';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const padX = 16;
  const spanX = 128 - padX * 2;
  const steps = 64;
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = padX + t * spanX;
    const y = 32 + Math.sin(t * Math.PI * 5) * 11;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  cachedWavyMouthTex = new THREE.CanvasTexture(canvas);
  cachedWavyMouthTex.colorSpace = THREE.SRGBColorSpace;
  cachedWavyMouthTex.needsUpdate = true;
  return cachedWavyMouthTex;
}

function getWavyMouthMaterial(): THREE.MeshBasicMaterial {
  if (cachedWavyMouthMat) return cachedWavyMouthMat;
  cachedWavyMouthMat = new THREE.MeshBasicMaterial({
    map: getWavyMouthTexture(),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    side: THREE.DoubleSide,
  });
  return cachedWavyMouthMat;
}

function getStunBrowMaterial(): THREE.MeshBasicMaterial {
  if (cachedStunBrowMat) return cachedStunBrowMat;
  cachedStunBrowMat = new THREE.MeshBasicMaterial({
    color: 0x352333,
  });
  return cachedStunBrowMat;
}

/**
 * Compact chunky low-poly 5-point star geometry for the arcade dizzy-stun halo.
 */
function createStunStarGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const outerR = 0.095;
  const innerR = 0.044;
  const spikes = 5;
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / spikes - Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.008,
    bevelSegments: 1,
  });
  geo.center();
  return geo;
}

const MASKED_BACK_CODE = '?????';
let cachedMaskedBackplateTex: THREE.CanvasTexture | null = null;

function getSharedMaskedBackplateTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const targetAniso = Math.max(1, maxAnisotropy);
  if (cachedMaskedBackplateTex) {
    if (cachedMaskedBackplateTex.anisotropy < targetAniso) {
      cachedMaskedBackplateTex.anisotropy = targetAniso;
      cachedMaskedBackplateTex.needsUpdate = true;
    }
    return cachedMaskedBackplateTex;
  }

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  drawBackCodeCanvas(canvas, MASKED_BACK_CODE, '#64748B', false);

  cachedMaskedBackplateTex = new THREE.CanvasTexture(canvas);
  cachedMaskedBackplateTex.colorSpace = THREE.SRGBColorSpace;
  cachedMaskedBackplateTex.anisotropy = targetAniso;
  cachedMaskedBackplateTex.needsUpdate = true;
  return cachedMaskedBackplateTex;
}

/**
 * Draws a razor-sharp 512x256 holographic sports-tag ID backplate.
 * Dark-backed high-contrast border with glowing white 5-digit numbers readable at medium range in bright daylight.
 */
function drawBackCodeCanvas(
  canvas: HTMLCanvasElement,
  code: string,
  accentColor: string,
  isDecoy: boolean,
): void {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  const kit = resolveSportsKit(accentColor);

  ctx.clearRect(0, 0, w, h);

  // Outer bold dark frame with rounded corners
  const drawRoundRect = (x: number, y: number, rw: number, rh: number, r: number) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + rw - r, y);
    ctx.quadraticCurveTo(x + rw, y, x + rw, y + r);
    ctx.lineTo(x + rw, y + rh - r);
    ctx.quadraticCurveTo(x + rw, y + rh, x + rw - r, y + rh);
    ctx.lineTo(x + r, y + rh);
    ctx.quadraticCurveTo(x, y + rh, x, y + rh - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  };

  // High-contrast deep navy/slate backing for instant legibility in bright sun
  drawRoundRect(6, 6, w - 12, h - 12, 26);
  ctx.fillStyle = '#0B1326';
  ctx.fill();

  // Subtle holographic diagonal sheen stripes
  ctx.save();
  drawRoundRect(18, 18, w - 36, h - 36, 18);
  ctx.clip();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
  for (let y = 20; y < h - 20; y += 10) {
    ctx.fillRect(18, y, w - 36, 3);
  }
  ctx.restore();

  // Crisp outer white trim border
  drawRoundRect(8, 8, w - 16, h - 16, 24);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 7;
  ctx.stroke();

  // Vibrant inner team-color holographic border
  drawRoundRect(20, 20, w - 40, h - 40, 16);
  ctx.strokeStyle = kit.hoodie;
  ctx.lineWidth = 8;
  ctx.stroke();

  // Top & bottom sporty corner accents
  ctx.fillStyle = kit.hoodie;
  ctx.fillRect(36, 32, 34, 7);
  ctx.fillRect(w - 70, 32, 34, 7);
  ctx.fillRect(36, h - 39, 34, 7);
  ctx.fillRect(w - 70, h - 39, 34, 7);

  // Subtle top ID TAG header micro-strip
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.font = '800 18px "Space Grotesk", ui-sans-serif, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TAG ID', w / 2, 42);

  // Ultra-crisp, oversized pure-white 5-digit number
  ctx.save();
  ctx.font = '900 142px "JetBrains Mono", ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Controlled team-colored holographic glow halo
  ctx.shadowColor = kit.hoodie;
  ctx.shadowBlur = 16;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(code, w / 2, h / 2 + 16);

  // Crisp dark stroke outline + pure white fill pass for razor-sharp distance contrast
  ctx.shadowBlur = 0;
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(7, 11, 20, 0.65)';
  ctx.strokeText(code, w / 2, h / 2 + 16);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(code, w / 2, h / 2 + 16);
  ctx.restore();
}

/**
 * Builds a cute, chunky, color-blocked sports-tag humanoid grounded at y = 0.
 * Forward is -Z (face), Back is +Z (single-sided FrontSide glowing 5-digit sports ID tag).
 */
export function createAgentAvatar(
  accentColor: string,
  initialCode: string,
  isDecoy: boolean,
  maxAnisotropy: number,
  config: AvatarConfig = defaultAvatarConfig,
): AgentAvatar {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const kit = { ...resolveSportsKit(accentColor), skin: skinTones[config.skinTone] };
  const suit = kit.hoodie;
  const trim = kit.secondary;
  const ink = '#182036';
  const slate = '#394661';
  const pants = kit.shorts;
  const light = kit.headwear;
  const cloth = trackMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }));
  const skin = trackMat(new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.92, emissive: kit.skin, emissiveIntensity: 0.085,
  }));
  const face = trackMat(new THREE.MeshBasicMaterial({ vertexColors: true }));
  const shadow = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.08, 1.03)),
    trackMat(new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(), transparent: true, depthWrite: false,
    })));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  group.add(shadow);

  function joint(parent: THREE.Group, x: number, y: number, z = 0) {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    parent.add(pivot);
    return pivot;
  }

  // Bake the panels of each rigid segment into one indexed, vertex-colored mesh.
  // Project a subdivided box onto a rounded core, then taper its lower edge.
  const parts: THREE.BufferGeometry[] = [];
  function panel(color: string, x: number, y: number, z: number,
    w: number, h: number, d: number, radius: number, taper = 1, roll = 0, pitch = 0) {
    // Small trim and joint caps need fewer subdivisions than the silhouette.
    const detail = Math.max(w, h, d) < 0.35 || radius < 0.04;
    const n = !radius ? 1 : detail ? 2 : 3;
    const geo = new THREE.BoxGeometry(w, h, d, n, n, n);
    const { position, normal } = geo.attributes;
    const tint = new THREE.Color(color);
    const colors = new Float32Array(position.count * 3);
    const point = new THREE.Vector3();
    const core = new THREE.Vector3();
    const r = Math.min(radius, w / 2, h / 2, d / 2);
    const half = new THREE.Vector3(w / 2 - r, h / 2 - r, d / 2 - r);
    const min = half.clone().negate();
    for (let i = 0; i < position.count; i++) {
      tint.toArray(colors, i * 3);
      if (!r) continue;
      point.fromBufferAttribute(position, i);
      core.copy(point).clamp(min, half);
      point.sub(core).normalize();
      normal.setXYZ(i, point.x, point.y, point.z);
      point.multiplyScalar(r).add(core);
      const scale = 1 + (taper - 1) * (0.5 - point.y / h);
      position.setXYZ(i, point.x * scale, point.y, point.z * scale);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.rotateX(pitch).rotateZ(roll).translate(x, y, z);
    parts.push(geo);
  }
  function finish(parent: THREE.Object3D, material: THREE.Material = cloth) {
    const mesh = new THREE.Mesh(trackGeo(mergeGeometries(parts)), material);
    mesh.castShadow = !isDecoy;
    mesh.receiveShadow = !isDecoy;
    parent.add(mesh);
    parts.length = 0;
    return mesh;
  }

  const pelvis = joint(bodyGroup, 0, 0.8);
  panel(pants, 0, 0.01, 0, 0.46, 0.21, 0.32, 0.09);
  panel(ink, 0, 0.087, 0, 0.49, 0.085, 0.35, 0.04);
  panel(slate, 0, 0.082, -0.18, 0.12, 0.069, 0.035, 0.015);
  panel(trim, 0, 0.082, -0.2, 0.064, 0.018, 0.008, 0);
  finish(pelvis);

  const torsoGroup = joint(pelvis, 0, 0.1);
  panel(suit, 0, 0.244, 0, 0.593, 0.534, 0.398, 0.103, 0.82);
  panel(light, 0, 0.03, 0, 0.505, 0.067, 0.346, 0.032);
  panel(ink, 0, 0.255, -0.189, 0.022, 0.43, 0.03, 0.009);
  panel(trim, 0, 0.342, -0.209, 0.033, 0.072, 0.016, 0.007);
  panel(ink, 0, 0.517, 0, 0.365, 0.175, 0.32, 0.076);
  panel(light, 0, 0.469, 0.054, 0.535, 0.184, 0.45, 0.09);
  for (const side of [-1, 1]) {
    panel(trim, side * 0.131, 0.294, -0.193, 0.248, 0.067, 0.025, 0.01, 1, side * 0.34);
    panel(ink, side * 0.196, 0.281, -0.184, 0.064, 0.419, 0.069, 0.026, 1, -side * 0.11);
    panel(slate, side * 0.192, 0.233, -0.22, 0.082, 0.077, 0.025, 0.012);
    panel(trim, side * 0.192, 0.241, -0.235, 0.048, 0.011, 0.007, 0);
  }
  panel(ink, 0, 0.222, 0.218, 0.708, 0.403, 0.215, 0.073);
  panel(light, 0, 0.222, 0.317, 0.748, 0.384, 0.062, 0.03);
  finish(torsoGroup);

  const headGroup = joint(torsoGroup, 0, 0.748, -0.028);
  function tintPart(geo: THREE.BufferGeometry, color: string) {
    const tint = new THREE.Color(color);
    const colors = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(geo);
  }

  function oval(color: string, x: number, y: number, z: number,
    rx: number, ry: number, rz: number, roll = 0, yaw = 0, segments = 8) {
    const shape = new THREE.SphereGeometry(1, segments, segments > 8 ? 6 : 4);
    shape.scale(rx, ry, rz).rotateZ(roll).rotateY(yaw).translate(x, y, z);
    tintPart(shape, color);
  }

  function profile(color: string, rings: [number, number][]) {
    const points = rings.map(([radius, height]) => new THREE.Vector2(radius, height));
    tintPart(new THREE.LatheGeometry(points, 20).scale(1, 1, 0.97), color);
  }

  const { hairStyle: style, headgear: hat, eyewear, audioGear, facePatch, faceStyle } = config;
  const hair = hairColors[config.hairColor];
  const sheen = '#' + new THREE.Color(hair).offsetHSL(0, 0, 0.065).getHexString();
  const sides = [-1, 1];
  const puff = faceStyle === 'chubby_puffed' ? 0.049 : faceStyle === 'chubby_gap_grin' ? 0.038 : 0;
  const rings: [number, number][] = [
    [0.075, -0.237],
    [0.084, -0.208],
    [0.144 + puff * 0.45, -0.19],
    [0.205 + puff, -0.137],
    [0.239 + puff, -0.066],
    [0.245, 0.015],
    [0.24, 0.105],
    [0.19, 0.184],
    [0, 0.21],
  ];
  if (puff) {
    // Round the lower silhouette without widening the temples or neck.
    rings.splice(3, 0, [0.18 + puff * 0.72, -0.165]);
    rings.splice(5, 0, [0.228 + puff * 1.16, -0.103]);
    rings.splice(7, 0, [0.243 + puff * 0.72, -0.036]);
  }
  profile(kit.skin, rings);
  for (const side of sides) {
    oval(kit.skin, side * 0.239, -0.045, -0.012, 0.049, 0.068, 0.044, -side * 0.22);
    oval(
      '#' + new THREE.Color(kit.skin).offsetHSL(-0.03, 0.04, -0.1).getHexString(),
      side * 0.258,
      -0.042,
      -0.042,
      0.019,
      0.035,
      0.012,
      -side * 0.2,
      -side * 0.55,
    );
  }
  oval(kit.skin, 0, -0.046, -0.23 - puff, 0.024, 0.043, 0.022);
  oval(kit.skin, 0, -0.066, -0.244 - puff, 0.031, 0.023, 0.025);
  finish(headGroup, skin);

  const decal = faceDecal(faceStyle, rings);
  const expression = new THREE.Mesh(
    trackGeo(decal.geometry),
    trackMat(
      new THREE.MeshBasicMaterial({
        map: decal.map,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    ),
  );
  headGroup.add(expression);

  // Raised details move with the expression and disappear on the stun face.
  if (['freckles_smirk', 'chubby_gap_grin', 'buck_teeth'].includes(faceStyle)) {
    for (const side of sides) oval('#702617', side * 0.015, -0.061, -0.266 - puff, 0.006, 0.005, 0.003);
    oval('#702617', 0, -0.074, -0.268 - puff, 0.005, 0.005, 0.003);
  }
  if (faceStyle === 'buck_teeth' || faceStyle === 'mustache_beard') {
    for (const side of sides) {
      if (faceStyle === 'buck_teeth') {
        panel('#fffef9', side * 0.041, -0.133, -0.219, 0.074, 0.085, 0.027, 0.01, 0.95, side * 0.05, -0.32);
      } else {
        oval('#160f1c', side * 0.062, -0.092, -0.229, 0.081, 0.034, 0.029, -side * 0.22, -side * 0.25, 16);
        oval('#160f1c', side * 0.118, -0.102, -0.196, 0.05, 0.024, 0.025, side * 0.32, -side * 0.54, 12);
      }
    }
  }
  if (parts.length) finish(expression, face);

  // Separate eye batch keeps the original blink and stun pivots.
  const sleepy = faceStyle === 'sleepy_chill';
  const stern = faceStyle === 'unibrow_stern';
  const wide = faceStyle === 'chubby_puffed';
  for (const side of sides) {
    const yaw = -side * 0.39;
    const z = -puff * 0.78;
    const squint = stern || (faceStyle === 'cocky_smirk' && side === 1);
    const radius = wide ? 0.074 : squint ? 0.049 : 0.064;
    const y = squint ? -0.018 : -0.01;
    const eyeStart = parts.length;
    oval('#fffdf7', side * 0.095, y, z - 0.219, wide ? 0.071 : 0.062, radius, 0.028, 0, yaw, 20);
    oval('#211626', side * 0.089, y, z - 0.241, wide ? 0.03 : 0.039, Math.min(radius - 0.006, 0.05), 0.014, 0, yaw, 16);
    if (sleepy) {
      // Compress the upper halves to a drooping lid line, preserving the
      // rounded lower eye and the original blink animation.
      for (const geo of parts.slice(-2)) {
        const pos = geo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const lid = -0.009 - (side * pos.getX(i) - 0.095) * 0.19;
          pos.setY(i, Math.min(lid, pos.getY(i)));
        }
      }
      oval('#201325', side * 0.094, -0.009, z - 0.248, 0.072, 0.014, 0.013, -side * 0.19, yaw, 16);
      oval('#ffffff', side * 0.085, -0.032, z - 0.256, 0.008, 0.007, 0.004, 0, yaw, 12);
    } else {
      oval('#ffffff', side * 0.084 + 0.01, y + 0.019, z - 0.254, 0.012, 0.014, 0.006, 0, yaw, 12);
      oval('#ffffff', side * 0.087 - 0.01, y - 0.019, z - 0.254, 0.005, 0.005, 0.004, 0, yaw);
    }
    if (puff) {
      // Bring the lower eye forward with the cheek to keep the sclera intact.
      for (const geo of parts.slice(eyeStart)) {
        const pos = geo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          pos.setZ(i, pos.getZ(i) + Math.min(0, pos.getY(i)) * puff * 4);
        }
      }
    }
  }
  const eyes = finish(headGroup, face);
  eyes.geometry.translate(0, 0.012, 0);
  eyes.position.y = -0.012;

  // Accessories share the same rigid vertex-color batch as the hair.
  function spike(color: string, x: number, y: number, z: number, r: number, h: number, roll: number) {
    tintPart(new THREE.ConeGeometry(r, h, 7).rotateZ(roll).translate(x, y, z), color);
  }
  function pipe(color: string, radius: number, ...points: number[][]) {
    const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    tintPart(new THREE.TubeGeometry(curve, 16, radius, 6), color);
  }
  function band(color: string, r: number, y: number, h: number) {
    profile(color, [
      [0.21, y],
      [r, y + 0.005],
      [r, y + h - 0.005],
      [0.21, y + h],
    ]);
  }

  const fullHat = ['backwards_cap', 'knit_beanie', 'striped_beanie', 'bucket_hat', 'propeller_cap'].includes(hat);
  const openBand = !fullHat && hat !== 'none' && hat !== 'gold_crown';

  function buildHair() {
    const hairStart = parts.length;
    if (style !== 'bald') {
      // Cropped nape and temples end below the shell of every closed hat.
      oval(hair, 0, 0.016, 0.13, 0.222, 0.151, 0.125, 0, 0, 16);
      for (const s of sides) {
        oval(hair, s * 0.183, 0.022, 0.083, 0.073, 0.119, 0.126, -s * 0.1);
        oval(hair, s * 0.222, 0.048, -0.076, 0.032, 0.082, 0.05, 0, -s * 0.4);
      }
      if (style === 'braids_twists') {
        for (let i = -5; i <= 5; i++) {
          const a = i * 0.36;
          for (let j = 0; j < 5; j++)
            oval(
              j % 2 ? sheen : hair,
              0.25 * Math.sin(a + j * 0.025),
              0.091 - j * 0.047,
              0.25 * Math.cos(a),
              0.034,
              0.043,
              0.033,
            );
        }
      }
      if (style === 'tousled' || style === 'curtains') {
        for (const s of sides)
          for (let i = 0; i < 3; i++)
            oval(i % 2 ? hair : sheen, s * (0.223 - i * 0.047), -0.036, 0.025 + i * 0.085, 0.047, 0.098, 0.065, s * 0.35);
      }
    }
    if (!fullHat && style !== 'bald') {
      const base = openBand ? 0.14 : 0.104;
      profile(hair, [
        [0.212, base],
        [0.257, base],
        [0.24, 0.173],
        [0.174, 0.225],
        [0, 0.236],
      ]);
      switch (style) {
        case 'buzz':
          break;
        case 'big_afro':
          oval(hair, 0, 0.249, 0, 0.316, 0.207, 0.302, 0, 0, 12);
          for (let i = 0; i < 15; i++) {
            const a = (i * Math.PI * 2) / 15;
            oval(hair, 0.239 * Math.cos(a), 0.231 + 0.017 * Math.sin(3 * a), 0.227 * Math.sin(a), 0.111, 0.117, 0.107);
            oval(
              hair,
              0.182 * Math.cos(a + 0.15),
              0.332 + 0.017 * Math.cos(4 * a),
              0.167 * Math.sin(a + 0.15),
              0.114,
              0.096,
              0.112,
            );
          }
          break;
        case 'high_top_fade':
          profile(hair, [
            [0.235, 0.15],
            [0.268, 0.195],
            [0.274, 0.4],
            [0.248, 0.424],
            [0, 0.43],
          ]);
          break;
        case 'curly_puff':
          for (let i = 0; i < 32; i++) {
            const a = i * 2.4,
              r = 0.193 * Math.sqrt(i / 32);
            oval(i % 5 ? hair : sheen, r * Math.cos(a), 0.361 - r * 0.65, r * Math.sin(a), 0.083, 0.091, 0.083);
          }
          break;
        case 'braids_twists':
        case 'slick_undercut':
          for (let i = -4; i <= 4; i++) {
            const x = i * 0.049,
              y = 0.273 - i * i * 0.004;
            pipe(
              i % 2 ? hair : sheen,
              style === 'braids_twists' ? 0.034 : 0.048,
              [x * 0.83, base + 0.036, -0.181],
              [x, y, -0.092],
              [x, y - 0.015, 0.085],
              [x * 0.82, 0.14, 0.177],
            );
          }
          break;
        case 'mohawk':
          for (let i = -3; i <= 3; i++) spike(i % 2 ? hair : sheen, 0, 0.296 - i * i * 0.006, i * 0.065, 0.086, 0.295, 0);
          break;
        case 'spiky':
          for (let i = -2; i <= 2; i++)
            for (let j = -1; j <= 1; j++)
              spike(
                (i + j) % 2 ? hair : sheen,
                i * 0.097,
                0.298 - 0.012 * i * i,
                j * 0.136,
                0.108,
                0.267,
                -i * 0.39 + j * 0.13,
              );
          break;
        case 'bowl_cut':
          profile(hair, [
            [0.217, base],
            [0.281, base],
            [0.286, 0.191],
            [0.241, 0.273],
            [0.142, 0.317],
            [0, 0.329],
          ]);
          break;
        case 'curtains':
          for (const s of sides)
            for (let i = 0; i < 4; i++)
              oval(
                i % 2 ? hair : sheen,
                s * (0.117 + i * 0.012),
                0.22,
                -0.158 + i * 0.083,
                0.161,
                0.103,
                0.115,
                -s * 0.52,
                0,
                12,
              );
          break;
        case 'pompadour':
          for (let i = 0; i < 4; i++)
            oval(i % 2 ? sheen : hair, 0.021, 0.323 - i * 0.024, -0.132 + i * 0.086, 0.251, 0.116, 0.112, 0.24, 0, 12);
          break;
        case 'tousled':
          for (let i = -3; i <= 3; i++)
            oval(
              i % 2 ? sheen : hair,
              i * 0.069,
              0.214 + 0.025 * Math.cos(i * 4),
              -0.149 + 0.01 * i * i,
              0.087,
              0.144,
              0.119,
              -0.6 + i * 0.13,
            );
          oval(hair, 0, 0.215, 0.063, 0.257, 0.138, 0.202, 0, 0, 16);
          break;
        case 'classic_tuft':
          oval(hair, 0, 0.18, 0.013, 0.266, 0.134, 0.25, 0, 0, 16);
          oval(sheen, 0.084, 0.234, -0.069, 0.206, 0.098, 0.149, 0.5, 0.18, 12);
          oval(hair, -0.132, 0.195, -0.128, 0.148, 0.093, 0.118, -0.54, 0.24, 12);
          oval(sheen, 0.019, 0.22, -0.185, 0.192, 0.076, 0.101, 0.49, -0.12, 12);
          break;
      }
    }
    // Clamp the fringe inside the band at the seam, and measure the actual
    // silhouette so the crown and headphone arc follow changing hair height.
    let top = 0.21;
    for (const geo of parts.slice(hairStart)) {
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        top = Math.max(top, y);
        if ((openBand && y < 0.16) || (fullHat && y > 0.08)) {
          const scale = Math.min(1, 0.258 / Math.hypot(pos.getX(i), pos.getZ(i)));
          pos.setXYZ(i, pos.getX(i) * scale, y, pos.getZ(i) * scale);
        }
      }
    }
    return top;
  }

  function buildHeadgear(top: number) {
    if (openBand) {
      band(suit, 0.277, 0.092, 0.071);
      if (hat === 'classic_headband')
        profile(trim, [
          [0.278, 0.105],
          [0.278, 0.116],
        ]);
      if (hat === 'sports_visor') oval(light, 0, 0.106, -0.266, 0.255, 0.019, 0.131, 0, 0, 16);
      if (hat === 'knotted_bandana') {
        oval(light, 0, 0.121, 0.271, 0.054, 0.042, 0.043);
        for (const s of sides) oval(suit, s * 0.065, 0.068, 0.282, 0.033, 0.094, 0.023, s * 0.82);
      }
      if (hat === 'arcade_horns')
        for (const s of sides) spike('#F83047', s * 0.228, 0.216, -0.209, 0.068, 0.19, -s * 0.4);
      if (hat === 'forehead_goggles')
        for (const s of sides) {
          panel(ink, s * 0.103, 0.133, -0.275, 0.216, 0.104, 0.066, 0.032);
          panel('#63D3FF', s * 0.103, 0.133, -0.308, 0.181, 0.073, 0.029, 0.014);
          panel(trim, s * 0.12, 0.146, -0.324, 0.069, 0.01, 0.005, 0);
        }
    }
    if (fullHat) {
      const beanie = hat === 'striped_beanie' || hat === 'knit_beanie';
      top = beanie ? 0.384 : 0.344;
      if (hat === 'bucket_hat') {
        profile(suit, [
          [0.216, 0.087],
          [0.358, 0.087],
          [0.276, 0.168],
          [0.243, 0.313],
          [0.214, 0.335],
          [0, 0.34],
        ]);
        profile(light, [
          [0.28, 0.167],
          [0.269, 0.214],
        ]);
      } else {
        const panels = beanie ? 20 : 8;
        const palette =
          hat === 'propeller_cap'
            ? ['#FF4657', '#FFCB2A', '#18BC87', '#3498FF']
            : hat === 'backwards_cap'
              ? [suit, trim, trim, suit]
              : hat === 'striped_beanie'
                ? [suit, light]
                : [suit];
        const dome = [
          [0.286, 0.112],
          [0.274, 0.21],
          [0.21, top - 0.062],
          [0.116, top - 0.018],
          [0, top],
        ];
        for (let i = 0; i < panels; i++) {
          tintPart(
            new THREE.LatheGeometry(
              dome.map(([r, y]) => new THREE.Vector2(r, y)),
              beanie ? 1 : 3,
              (i * 2 * Math.PI) / panels,
              (2 * Math.PI) / panels,
            ),
            palette[i % palette.length],
          );
        }
        band(light, 0.294, 0.087, beanie ? 0.085 : 0.045);
        if (beanie) {
          for (let i = 0; i < 32; i++)
            oval(light, 0.291 * Math.sin(i * 0.19635), 0.132, 0.282 * Math.cos(i * 0.19635), 0.01, 0.035, 0.01);
        } else {
          oval(suit, 0, 0.105, hat === 'backwards_cap' ? 0.28 : -0.28, 0.224, 0.022, 0.136, 0, 0, 16);
          oval(light, 0, top, 0, 0.035, 0.022, 0.035);
          if (hat === 'propeller_cap') {
            panel('#FFB120', 0, 0.39, 0, 0.022, 0.094, 0.022, 0.008);
            for (const s of sides) oval('#316AE8', s * 0.092, 0.435, 0, 0.11, 0.014, 0.044, s * 0.03);
            oval('#FFB120', 0, 0.438, 0, 0.028, 0.023, 0.028);
          }
        }
      }
    }
    if (hat === 'gold_crown') {
      const gold = '#FFB515';
      const start = parts.length;
      profile(gold, [
        [0, 0],
        [0.116, 0],
        [0.127, 0.071],
        [0.106, 0.071],
        [0.096, 0.019],
        [0, 0.019],
      ]);
      for (let i = 0; i < 7; i++) {
        const a = (i * 2 * Math.PI) / 7;
        spike(
          i % 2 ? gold : '#FFE158',
          0.116 * Math.sin(a),
          0.096,
          0.116 * Math.cos(a),
          0.057,
          0.118,
          -0.25 * Math.sin(a),
        );
      }
      oval('#FF3152', 0, 0.041, -0.126, 0.024, 0.027, 0.012);
      const inset = style === 'spiky' || style === 'mohawk' ? 0.085 : 0.046;
      for (const geo of parts.slice(start)) geo.rotateZ(0.29).translate(-0.055, top - inset, -0.079);
    }
    return top;
  }

  let glass: THREE.MeshBasicMaterial | undefined;
  function buildEyewear() {
    if (eyewear !== 'none') {
      const start = parts.length;
      const round = eyewear.startsWith('round');
      const neon = eyewear === 'neon_retro_shades';
      const yellow = eyewear === 'yellow_visor_shades';
      const frame = neon ? '#FF368F' : yellow ? '#FFBA16' : ink;
      const lens = yellow ? '#FFDC36' : eyewear === 'round_tinted_shades' ? '#783C51' : '#121A32';
      const clear = eyewear === 'round_glasses' || eyewear === 'square_glasses';
      const clearance = puff + (facePatch === 'nose_bandaid' ? 0.012 : 0);
      if (clear) {
        glass = trackMat(
          new THREE.MeshBasicMaterial({
            color: '#99e6ff',
            transparent: true,
            opacity: 0.22,
            depthWrite: false,
          }),
        );
        const lensGeometry = trackGeo(
          (round ? new THREE.CircleGeometry(0.086, 32) : new THREE.PlaneGeometry(0.173, 0.161)).rotateY(Math.PI),
        );
        for (const side of sides) {
          const pane = new THREE.Mesh(lensGeometry, glass);
          pane.position.set(side * 0.104, 0.013, -0.278 - clearance);
          pane.renderOrder = 2;
          headGroup.add(pane);
        }
      }
      panel(frame, 0, 0.009, -0.277, clear ? 0.04 : 0.091, clear ? 0.014 : 0.021, 0.024, clear ? 0.007 : 0.008);
      for (const s of sides) {
        const x = 0.104 * s;
        pipe(frame, 0.012, [s * 0.18, 0.013, -0.269], [s * 0.25, 0.01, -0.156], [s * 0.254, 0, -0.009]);
        if (round) {
          tintPart(
            new THREE.TorusGeometry(0.087, clear ? 0.007 : 0.011, 6, clear ? 32 : 24).translate(x, clear ? 0.013 : -0.008, -0.279),
            frame,
          );
          if (eyewear === 'round_tinted_shades') oval(lens, x, -0.008, -0.278, 0.087, 0.087, 0.012, 0, 0, 20);
        } else if (eyewear === 'square_glasses') {
          for (const edge of sides) {
            panel(frame, x, 0.081 * edge + 0.013, -0.277, 0.188, 0.013, 0.017, 0.006);
            panel(frame, x + 0.087 * edge, 0.013, -0.277, 0.013, 0.166, 0.017, 0.006);
          }
        } else {
          const tilt = eyewear === 'wrap_shades' ? s * 0.24 : 0;
          panel(lens, x, -0.009, -0.278, 0.202, 0.132, 0.045, 0.022, 0.8, tilt);
          panel(frame, x, 0.052, -0.298, 0.214, 0.024, 0.028, 0.01, 1, tilt);
          for (let i = 0; i < (neon ? 3 : 1); i++)
            panel(
              neon ? ['#21FFE8', '#FFBC39', '#EC43D9'][i] : '#FFFFFF',
              x + 0.031 - i * 0.042,
              0.001,
              -0.303,
              0.014,
              neon ? 0.102 : 0.042,
              0.004,
              0,
              1,
              -0.48,
            );
        }
      }
      // Allow for fuller cheeks and the bridge of a nose bandage.
      for (const geo of parts.slice(start)) geo.translate(0, 0, -clearance);
    }
  }

  function buildHeadphones(top: number) {
    if (audioGear === 'over_ear_headphones') {
      const broad = (style === 'big_afro' && !fullHat) || hat === 'bucket_hat';
      const narrow = !fullHat && ['mohawk', 'curly_puff'].includes(style);
      const w = broad ? 0.367 : narrow || (!fullHat && (style === 'bald' || style === 'buzz')) ? 0.278 : 0.31;
      const shoulder = narrow ? 0.15 : 0.216;
      const rise = narrow ? top - 0.045 : top - 0.008;
      const offset = hat === 'propeller_cap' || hat === 'gold_crown' ? 0.108 : 0.03;
      pipe(
        ink,
        0.026,
        [-0.292, 0, 0],
        [-w, top * 0.59, 0.015],
        [-shoulder, rise, offset * 0.8],
        [0, top + 0.027, offset],
        [shoulder, rise, offset * 0.8],
        [w, top * 0.59, 0.015],
        [0.292, 0, 0],
      );
      for (const s of sides) {
        oval(ink, s * 0.292, -0.032, 0, 0.068, 0.116, 0.105, 0, 0, 12);
        oval(light, s * 0.336, -0.032, 0, 0.043, 0.092, 0.083, 0, 0, 12);
        oval(suit, s * 0.354, -0.032, 0, 0.03, 0.066, 0.062);
      }
    }
  }

  function buildPatch() {
    if (facePatch !== 'none') {
      const patch = '#FFE0AA';
      function strip(x: number, y: number, z: number, tilt: number, yaw: number) {
        const start = parts.length;
        panel(patch, 0, 0, 0, 0.112, 0.038, 0.014, 0.007);
        panel('#EBAF7D', 0, 0, -0.008, 0.041, 0.035, 0.005, 0.002);
        for (const s of sides) oval('#B87750', s * 0.038, 0, -0.008, 0.005, 0.005, 0.002);
        for (const geo of parts.slice(start)) geo.rotateZ(tilt).rotateY(yaw).translate(x, y, z);
      }
      if (facePatch === 'nose_bandaid') strip(0, -0.064, -0.274 - puff, 0.04, 0);
      if (facePatch === 'forehead_bandage') {
        // Keep the patch just below the brim, on the temple opposite the parting.
        strip(0.144, 0.068, -0.201, -0.22, -0.62);
      }
      if (facePatch === 'cheek_bandages')
        for (const s of sides) strip(s * 0.15, -0.103, -0.176 - puff, s * 0.48, -s * 0.7);
    }
  }

  const hairTop = buildHair();
  const fittedTop = buildHeadgear(hairTop);
  buildEyewear();
  buildHeadphones(fittedTop);
  buildPatch();
  if (parts.length) finish(headGroup);
  if (audioGear === 'neck_headphones') {
    // Fixed to the front collar, wholly forward of the torso centerline.
    pipe(
      ink,
      0.026,
      [-0.213, 0.506, -0.192],
      [-0.127, 0.465, -0.235],
      [0, 0.454, -0.242],
      [0.127, 0.465, -0.235],
      [0.213, 0.506, -0.192],
    );
    for (const s of sides) {
      oval(ink, s * 0.215, 0.494, -0.195, 0.083, 0.105, 0.062);
      oval(light, s * 0.215, 0.494, -0.238, 0.071, 0.086, 0.041);
      oval(suit, s * 0.215, 0.494, -0.258, 0.055, 0.064, 0.032);
    }
    finish(torsoGroup);
  }

  const bone = 0.346;
  const ankleHeight = 0.119; // bottom of the outsole relative to the ankle
  function buildSide(side: number) {
    const hip = joint(pelvis, side * 0.133, 0);
    const knee = joint(hip, 0, -bone);
    const ankle = joint(knee, 0, -bone);
    panel(pants, 0, -0.143, 0, 0.237, 0.433, 0.263, 0.096, 0.78);
    panel(suit, side * 0.101, -0.142, 0, 0.031, 0.204, 0.086, 0.015);
    finish(hip);
    panel(ink, 0, 0, 0, 0.191, 0.2, 0.211, 0.094);
    panel(slate, 0, -0.013, -0.08, 0.167, 0.154, 0.089, 0.044);
    panel(pants, 0, -0.168, 0, 0.19, 0.308, 0.202, 0.073, 0.71);
    panel(trim, 0, -0.258, 0, 0.154, 0.066, 0.162, 0.03);
    finish(knee);
    panel(ink, 0, -0.098, -0.052, 0.214, 0.042, 0.355, 0.02);
    panel(trim, 0, -0.069, -0.052, 0.22, 0.057, 0.36, 0.028);
    panel(kit.sneakerAccent, 0, -0.008, -0.047, 0.204, 0.147, 0.327, 0.071);
    panel(trim, 0, -0.034, -0.175, 0.199, 0.073, 0.109, 0.036);
    panel(ink, 0, 0.046, 0, 0.194, 0.069, 0.21, 0.034);
    panel(trim, side * 0.098, -0.007, -0.034, 0.012, 0.036, 0.134, 0.006, 1, 0, -0.42);
    finish(ankle);

    const shoulder = joint(torsoGroup, side * 0.337, 0.38);
    const elbow = joint(shoulder, 0, -0.286);
    const hand = joint(elbow, 0, -0.256);
    panel(suit, 0, -0.104, 0, 0.21, 0.382, 0.229, 0.104, 0.78);
    panel(light, 0, -0.024, 0, 0.222, 0.222, 0.237, 0.109);
    panel(trim, 0, -0.139, 0, 0.197, 0.055, 0.212, 0.027);
    finish(shoulder);
    panel(ink, 0, 0, 0, 0.161, 0.169, 0.169, 0.08);
    panel(suit, 0, -0.124, 0, 0.183, 0.248, 0.195, 0.077, 0.82);
    panel(ink, 0, -0.217, 0, 0.17, 0.087, 0.175, 0.04);
    panel(trim, 0, -0.19, 0, 0.177, 0.029, 0.182, 0.014);
    finish(elbow);
    panel(ink, 0, -0.057, 0, 0.159, 0.184, 0.183, 0.073);
    panel(slate, side * 0.06, -0.057, 0, 0.055, 0.105, 0.147, 0.027);
    panel(ink, -side * 0.056, -0.04, -0.069, 0.088, 0.112, 0.088, 0.043);
    finish(hand);
    return { side, hip, knee, ankle, shoulder, elbow, hand };
  }
  const left = buildSide(-1);
  const right = buildSide(1);

  const stunFaceGroup = new THREE.Group();
  stunFaceGroup.visible = false;
  headGroup.add(stunFaceGroup);

  const spiralEyeGeo = trackGeo(new THREE.PlaneGeometry(0.092, 0.092));
  const spiralEyeMat = getSpiralEyeMaterial();
  const eyeFaceZ = -0.231 - puff;

  const leftEyePivot = new THREE.Group();
  leftEyePivot.position.set(-0.088, -0.01, eyeFaceZ);
  leftEyePivot.rotation.y = Math.atan2(-0.088, eyeFaceZ);
  const leftSwirlEye = new THREE.Mesh(spiralEyeGeo, spiralEyeMat);
  leftSwirlEye.renderOrder = 3;
  leftEyePivot.add(leftSwirlEye);

  const rightEyePivot = new THREE.Group();
  rightEyePivot.position.set(0.088, -0.01, eyeFaceZ);
  rightEyePivot.rotation.y = Math.atan2(0.088, eyeFaceZ);
  const rightSwirlEye = new THREE.Mesh(spiralEyeGeo, spiralEyeMat);
  rightSwirlEye.renderOrder = 3;
  rightEyePivot.add(rightSwirlEye);

  // Worried eyebrows angled upward toward the center
  const browGeo = trackGeo(new THREE.BoxGeometry(0.076, 0.017, 0.012));
  const browMat = getStunBrowMaterial();
  const leftBrow = new THREE.Mesh(browGeo, browMat);
  leftBrow.position.set(-0.088, 0.055, eyeFaceZ - 0.002);
  leftBrow.rotation.set(0, 0.34, 0.28);

  const rightBrow = new THREE.Mesh(browGeo, browMat);
  rightBrow.position.set(0.088, 0.055, eyeFaceZ - 0.002);
  rightBrow.rotation.set(0, -0.34, -0.28);

  // Small wavy/squiggly cartoon mouth on lower face
  const wavyMouthGeo = trackGeo(new THREE.PlaneGeometry(0.14, 0.07));
  const wavyMouth = new THREE.Mesh(wavyMouthGeo, getWavyMouthMaterial());
  wavyMouth.position.set(0, -0.123, -0.219 - puff);
  wavyMouth.rotation.set(-0.32, Math.PI, 0);
  wavyMouth.renderOrder = 3;

  stunFaceGroup.add(leftEyePivot, rightEyePivot, leftBrow, rightBrow, wavyMouth);

  const stunStarsGroup = new THREE.Group();
  stunStarsGroup.position.set(0, 1.74, 0);
  stunStarsGroup.rotation.set(0, 0, 0);
  stunStarsGroup.visible = false;
  group.add(stunStarsGroup);

  const stunStarMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffe63b,
      emissive: 0xffd700,
      emissiveIntensity: 0.5,
      roughness: 0.2,
      flatShading: true,
    }),
  );
  const stunStarGeo = trackGeo(createStunStarGeometry());

  const stunStars: THREE.Mesh[] = [];
  const starCount = 5;
  const starRingRadius = 0.52;

  // Faint translucent glowing motion ring lying completely flat on the XZ plane
  const orbitRingGeo = trackGeo(new THREE.TorusGeometry(starRingRadius, 0.012, 8, 32));
  const orbitRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfff5bd,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  const orbitRingMesh = new THREE.Mesh(orbitRingGeo, orbitRingMat);
  orbitRingMesh.rotation.set(Math.PI / 2, 0, 0);
  stunStarsGroup.add(orbitRingMesh);

  for (let i = 0; i < starCount; i++) {
    const angle = i * ((Math.PI * 2) / starCount);
    const sx = Math.cos(angle) * starRingRadius;
    const sz = Math.sin(angle) * starRingRadius;
    const star = new THREE.Mesh(stunStarGeo, stunStarMat);
    star.position.set(sx, 0, sz);
    star.rotation.set(0, Math.atan2(sx, sz), 0);
    stunStarsGroup.add(star);
    stunStars.push(star);
  }

  // 7. Sporty Backpack & Single-Sided Glowing Holographic 5-Digit ID Backplate strictly on BACK (+Z)
  const realCodeCanvas = document.createElement('canvas');
  realCodeCanvas.width = 512;
  realCodeCanvas.height = 256;

  const realCodeTexture = new THREE.CanvasTexture(realCodeCanvas);
  realCodeTexture.colorSpace = THREE.SRGBColorSpace;
  realCodeTexture.anisotropy = Math.max(1, maxAnisotropy);

  let cachedRealCode: string | null = null;
  let isShowingMasked = initialCode === MASKED_BACK_CODE;

  if (!isShowingMasked) {
    drawBackCodeCanvas(realCodeCanvas, initialCode, accentColor, isDecoy);
    realCodeTexture.needsUpdate = true;
    cachedRealCode = initialCode;
  }

  const initialMap = isShowingMasked
    ? getSharedMaskedBackplateTexture(maxAnisotropy)
    : realCodeTexture;

  // CRITICAL: THREE.FrontSide on +Z plane so the 5-digit ID tag is ONLY visible from behind!
  const backPlateMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: initialMap,
      side: THREE.FrontSide,
      toneMapped: false,
      transparent: true,
      opacity: 1.0,
    }),
  );

  const backPlateMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.73, 0.365)),
    backPlateMat,
  );
  backPlateMesh.position.set(0, 0.222, 0.35);
  torsoGroup.add(backPlateMesh);

  const glitchUniforms = {
    uGlitchStrength: { value: 0 },
    uGlitchTime: { value: 0 },
  };

  const applyDecoyGlitchShader = (mat: THREE.Material) => {
    mat.customProgramCacheKey = () => 'decoy-tv-glitch';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uGlitchStrength = glitchUniforms.uGlitchStrength;
      shader.uniforms.uGlitchTime = glitchUniforms.uGlitchTime;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
uniform float uGlitchStrength;
uniform float uGlitchTime;
varying float vGlitchY;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
vGlitchY = (modelMatrix * vec4(transformed, 1.0)).y;
if (uGlitchStrength > 0.001) {
  float band = floor(vGlitchY * 14.0 + floor(uGlitchTime * 24.0) * 1.7);
  float h = fract(sin(band * 127.1 + floor(uGlitchTime * 28.0) * 311.7) * 43758.5453);
  transformed.x += step(0.55, h) * (h - 0.77) * 0.28 * uGlitchStrength;
}`,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
uniform float uGlitchStrength;
uniform float uGlitchTime;
varying float vGlitchY;`,
        )
        .replace(
          '#include <dithering_fragment>',
          `if (uGlitchStrength > 0.001) {
  float scan = sin(vGlitchY * 95.0 + uGlitchTime * 45.0) * 0.5 + 0.5;
  float staticNoise = fract(sin(floor(vGlitchY * 40.0) * 91.7 + floor(uGlitchTime * 30.0) * 17.3) * 43758.5453);
  gl_FragColor.rgb = mix(
    gl_FragColor.rgb,
    gl_FragColor.rgb * (0.72 + 0.28 * scan) + vec3(staticNoise * 0.16, staticNoise * 0.22, staticNoise * 0.26),
    uGlitchStrength
  );
}
#include <dithering_fragment>`,
        );
    };
    mat.needsUpdate = true;
  };

  const glitchSourceSet = new Set<THREE.Material>([cloth, skin, face, expression.material, backPlateMat]);
  if (glass) glitchSourceSet.add(glass);
  if (isDecoy) {
    for (const mat of glitchSourceSet) {
      applyDecoyGlitchShader(mat);
    }
  }

  let lowModeActive = false;
  let stdToLambertMap: Map<THREE.MeshStandardMaterial, THREE.MeshLambertMaterial> | null = null;
  const lambertToStdMap = new Map<THREE.MeshLambertMaterial, THREE.MeshStandardMaterial>();
  const stdAvatarMats = [cloth, skin, stunStarMat];
  const ensureLambertClones = () => {
    if (stdToLambertMap) return;
    stdToLambertMap = new Map();
    for (const std of stdAvatarMats) {
      const lambert = trackMat(
        new THREE.MeshLambertMaterial({
          color: std.color,
          vertexColors: std.vertexColors,
          emissive: std.emissive,
          emissiveIntensity: std.emissiveIntensity,
          transparent: std.transparent,
          opacity: std.opacity,
          flatShading: std.flatShading,
        }),
      );
      if (isDecoy && glitchSourceSet.has(std)) {
        applyDecoyGlitchShader(lambert);
      }
      stdToLambertMap.set(std, lambert);
      lambertToStdMap.set(lambert, std);
    }
  };

  const setLowGraphicsMode = (low: boolean) => {
    if (low === lowModeActive) return;
    lowModeActive = low;
    if (low) {
      ensureLambertClones();
    }
    group.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (obj === backPlateMesh) return;
      if (low) {
        if (obj.material instanceof THREE.MeshStandardMaterial) {
          const lam = stdToLambertMap?.get(obj.material);
          if (lam) obj.material = lam;
        }
      } else {
        if (obj.material instanceof THREE.MeshLambertMaterial) {
          const std = lambertToStdMap.get(obj.material);
          if (std) obj.material = std;
        }
      }
    });
  };

 let currentCode = initialCode;
  const idlePhaseOffset = Math.random() * Math.PI * 2;
  let decoyStartTime = -1;
  let phase = Math.random(); // cycles, with left mid-stance at zero
  let direction = 1;
  let move = 0;
  let pitch = 0.025;
  let bank = 0;
  let previousForward = 0;
  let punchAge = 1;
  let punchSide = 1;
  let smoothLateral = 0;
  let smoothHipTurn = 0;
  let smoothPelvisDrop = 0;
  const { clamp, damp, smoothstep } = THREE.MathUtils;
  const tau = Math.PI * 2;
  const legLength = 2 * bone;
  const standingPelvisY = ankleHeight + legLength - 0.0015;

  let lookYaw = 0;
  let turnLead = 0;
  let blinkIn = 2.5 + Math.random() * 3;
  let repeatBlink = false;

  function updateBlink(dt: number, stunned: boolean) {
    eyes.visible = !stunned;
    if (stunned) {
      eyes.scale.y = 1;
      if (blinkIn <= 0 || repeatBlink) {
        repeatBlink = false;
        blinkIn = 2.5 + Math.random() * 3;
      }
      return;
    }
    blinkIn -= dt;
    if (blinkIn <= -0.15) {
      repeatBlink = !repeatBlink && Math.random() < 0.13;
      blinkIn = repeatBlink ? 0.115 : 2.5 + Math.random() * 3;
    }
    const age = -blinkIn;
    const closed = smoothstep(age, 0, 0.061) * (1 - smoothstep(age, 0.07, 0.15));
    eyes.scale.y = 1 - 0.92 * closed;
  }

  // Local -Z is forward. Cycle zero is mid-stance.
  // Forward-facing hips with bent-knee scissor strafing (wide bent split <-> clean Z-staggered cross).
  function poseSide(
    rig: typeof left,
    cycle: number,
    stride: number,
    support: number,
    forward: number,
    lateral: number,
    run: number,
    wave: number,
    punch: number,
    breath: number,
    turnStep: number,
  ) {
    const { side, hip, knee, ankle, shoulder, elbow, hand } = rig;
    const idleW = 1 - move;
    const walkW = move * (1 - run);
    const runW = move * run;

    const centered = cycle > 0.5 ? cycle - 1 : cycle;
    const distance = Math.abs(centered);
    const airborne = smoothstep(distance, support, 0.25);
    const sweep = -side * wave;
    const travel = -clamp(centered, -support, support) * stride * move;

    // Scissor strafing: alternating wide bent-knee stance and front/back Z-staggered crossover
    const shuffle = Math.abs(lateral) * move;
    const swingTime = clamp((cycle - support) / (1 - 2 * support), 0, 1);
    const lift = shuffle * Math.sin(Math.PI * swingTime) ** 2;
    const pivotLift = turnStep * Math.max(0, sweep) * 0.036;
    const sideTravel = distance <= support
      ? travel
      : -Math.cos(Math.PI * swingTime) * support * stride * move;

    const dx = side * 0.018 * (1 - shuffle * 0.85)
      + lateral * sideTravel - pelvis.position.x;
    const crossZ = side * smoothLateral * move * 0.095;
    const dz = -forward * travel + crossZ + hip.position.x * Math.sin(pelvis.rotation.y);
    const drop = pelvis.position.y - ankleHeight;
    const legDrop = drop - lift * (0.042 + 0.012 * run) - pivotLift;

    // Parallel on straight runs/idle, full inward scissor crossover during strafing
    const inwardLimit = -0.28 * shuffle + 0.012 * (1 - shuffle);
    const rawSpread = Math.atan2(dx, legDrop);
    const spread = side > 0
      ? clamp(rawSpread, inwardLimit, 0.30)
      : clamp(rawSpread, -0.30, -inwardLimit);
    const radial = legDrop / Math.cos(spread);
    const stanceLength = Math.sqrt(radial * radial + dz * dz);
    const stanceFold = 2 * Math.acos(clamp(stanceLength / legLength, -1, 1));
    const stanceAngle = Math.atan2(-dz, radial);

    // Alternating athletic stride for forward/back running
    const recovery = smoothstep(cycle, 0.11, 0.31) * (1 - smoothstep(cycle, 0.48, 0.74));
    const drive = Math.abs(forward);
    const swingFold = 0.10 + recovery * (0.42 + 0.48 * run);
    const swingHip = sweep * forward * (0.30 + 0.34 * run) + 0.045
      + recovery * (1 - Math.max(0, -sweep) * drive) * (0.24 + 0.24 * run)
      + (1 - drive) * 0.07;

    const blend = airborne * move * (1 - lateral * lateral) * (1 - turnStep * 0.7);
    const flightAngle = swingHip - swingFold / 2;
    const axis = stanceAngle + blend * (flightAngle - stanceAngle);
    const maxLength = (radial - 0.024 * blend) / Math.cos(axis);
    const minimumFold = maxLength >= legLength ? 0 : 2 * Math.acos(clamp(maxLength / legLength, -1, 1));

    // Guarantees a slight bent knee during strafing while staying tall/relaxed at idle
    const minStateFold = 0.03 * idleW + 0.08 * walkW + 0.12 * runW + 0.22 * shuffle;
    const fold = clamp(
      stanceFold + blend * (swingFold - stanceFold),
      Math.max(minimumFold, minStateFold),
      1.15,
    );
    const thigh = axis + fold / 2;
    // Slight natural outward knee/toe turnout (~6 deg) during strafe so bent knees never bow inward
    const kneeOutYaw = -side * 0.11 * shuffle;
    hip.rotation.set(thigh, -pelvis.rotation.y + smoothHipTurn * 0.4 + kneeOutYaw, spread, 'YZX');
    knee.rotation.x = -fold;
    ankle.rotation.set(fold - thigh, 0, -spread, 'XZY');
    const clearance = Math.max(
      0,
      drop - bone * (Math.cos(thigh) + Math.cos(thigh - fold)) * Math.cos(spread),
    );
    ankle.rotateX(clamp(sweep * forward * blend * 0.45, -clearance * 4, clearance * 7));

    // 3-state arm posture: loose hanging idle -> lively walk swing -> tight runner's pump
    const pump = side * wave * move * (1 - turnStep * 0.65);
    const strike = side === punchSide ? punch : 0;
    const armSwing = pump * (forward * (0.34 * walkW + 0.64 * runW) + lateral * 0.15);
    const baseArmX = -0.025 * idleW + 0.015 * walkW + 0.06 * runW + 0.02 * shuffle;
    const armX = baseArmX + armSwing;
    const baseShoulderZ = 0.068 * idleW + 0.088 * walkW + 0.105 * runW;
    shoulder.rotation.set(
      armX + (1.37 - armX) * strike + breath * 0.014,
      side * (-0.015 + 0.18 * strike),
      side * (baseShoulderZ + 0.045 * Math.max(0, -armSwing)),
      'YXZ',
    );
    const baseElbowBend = 0.11 * idleW + 0.26 * walkW + 0.72 * runW + 0.12 * shuffle * walkW;
    const elbowBend = baseElbowBend + Math.max(0, armSwing) * (0.16 * walkW + 0.26 * runW);
    elbow.rotation.set(
      elbowBend + (0.23 - elbowBend) * strike,
      0,
      -side * (0.015 * idleW + 0.025 * walkW + 0.055 * runW),
    );
    hand.rotation.set(0.02 + 0.05 * armSwing - 0.10 * strike, side * 0.03, 0);
  }

  const setBackplateCode = (code: string) => {
    if (code === MASKED_BACK_CODE) {
      if (!isShowingMasked) {
        backPlateMat.map = getSharedMaskedBackplateTexture(maxAnisotropy);
        isShowingMasked = true;
      }
    } else {
      if (code !== cachedRealCode) {
        drawBackCodeCanvas(realCodeCanvas, code, accentColor, isDecoy);
        realCodeTexture.needsUpdate = true;
        cachedRealCode = code;
      }
      if (isShowingMasked || backPlateMat.map !== realCodeTexture) {
        backPlateMat.map = realCodeTexture;
        isShowingMasked = false;
      }
    }
    currentCode = code;
    avatar.currentCode = currentCode;
    avatar.cachedRealCode = cachedRealCode;
    avatar.isShowingMasked = isShowingMasked;
  };

  const avatar: AgentAvatar = {
    configKey: JSON.stringify(config),
    group,
    leftLeg: left.hip,
    rightLeg: right.hip,
    leftKnee: left.knee,
    rightKnee: right.knee,
    leftArm: left.shoulder,
    rightArm: right.shoulder,
    backPlateMat,
    backPlateTex: realCodeTexture,
    realCodeCanvas,
    realCodeTexture,
    cachedRealCode,
    isShowingMasked,
    currentCode,
    accentColor,
    isDecoy,
    setBackplateCode,
    setLowGraphicsMode,
    updateCode(code: string) {
      setBackplateCode(code);
    },
    punch(side) {
      punchAge = 0;
      punchSide = side;
    },
    setWalkCycle(frameDist, forwardSpeed, strafeSpeed, stunned, timeSec, turnRate, dt) {
      const actualSpeed = Math.sqrt(forwardSpeed ** 2 + strafeSpeed ** 2);
      const run = smoothstep(actualSpeed, 2.4, 6.2);
      const speed = Math.min(1, actualSpeed / 6.4);
      const turnSpeed = Math.abs(turnRate);
      const turnStep = smoothstep(turnSpeed, 1.3, 4.2) * (1 - smoothstep(actualSpeed, 0.25, 1.4));

      // Smooth, grounded stops without snapping stiff on quick A<->D reversals
      const targetMove = Math.max(smoothstep(actualSpeed, 0.08, 0.55), turnStep * 0.45);
      move = damp(move, targetMove, targetMove < move ? 18 : 16, dt);

      const idleW = 1 - move;
      const walkW = move * (1 - run);
      const runW = move * run;

      const norm = Math.max(0.15, actualSpeed);
      const forward = forwardSpeed / norm;
      const sideSpeed = Math.abs(strafeSpeed);
      const strafeRatio = sideSpeed / (actualSpeed + 0.001);
      const activation = smoothstep(sideSpeed, 0.22, 0.7);
      const rawLateral = Math.sign(strafeSpeed) * strafeRatio * activation;
      smoothLateral = damp(smoothLateral, rawLateral, 14, dt);

      // Scissor stride width & cadence during lateral strafing
      const walk = 1 - smoothstep(actualSpeed, 0.3, 2);
      const stride = (0.64 + 1.86 * speed - 0.31 * walk) * (1 - 0.22 * Math.abs(smoothLateral));
      const supportTravel = THREE.MathUtils.lerp(
        0.122 + 0.033 * run,
        0.185 + 0.030 * run,
        smoothstep(Math.abs(smoothLateral), 0, 0.65),
      );
      const support = Math.min(0.24, supportTravel / stride);

      // Hysteresis prevents pure sideways strafing from flipping forward/back direction
      const nextDirection =
        forwardSpeed < -0.4 && Math.abs(forwardSpeed) > sideSpeed * 0.45
          ? -1
          : forwardSpeed > -0.12 || sideSpeed > Math.abs(forwardSpeed) * 2.2
            ? 1
            : direction;
      direction = nextDirection;

      if (actualSpeed >= 0.1) {
        phase = (phase + direction * frameDist / stride) % 1;
      } else if (turnStep > 0.02) {
        phase = (phase + turnSpeed * dt * 0.32) % 1;
      }

      const cycle = (phase + 1) % 1;
      const strideForward = actualSpeed < 0.1
        ? 0
        : 1 + activation * (direction * forward - 1);
      const strideLateral = actualSpeed < 0.1 ? 0 : direction * smoothLateral;
      const wave = -Math.sin(tau * phase);
      const t = timeSec + idlePhaseOffset;
      const breath = Math.sin(t * 2.35) * idleW;

      const acceleration = clamp((forwardSpeed - previousForward) / Math.max(dt, 0.001), -18, 18);
      previousForward = forwardSpeed;

      // 3-state upright torso posture:
      // 1) Idle: tall & relaxed (+0.025)
      // 2) Walk/Strafe: upright (-0.030 walk, +0.030 backpedal, -0.015 strafe)
      // 3) Forward sprint: athletic forward lean (-0.135)
      const fwdPos = Math.max(0, forward);
      const bwdPos = Math.max(0, -forward);
      const latAmt = Math.abs(smoothLateral);

      const idlePitch = 0.025;
      const walkPitch = -0.030 * fwdPos + 0.030 * bwdPos - 0.015 * latAmt * (1 - fwdPos);
      const runPitch = -0.135 * fwdPos + 0.012 * bwdPos - 0.035 * latAmt * (1 - fwdPos);
      const targetPitch =
        idlePitch * idleW + walkPitch * walkW + runPitch * runW - acceleration * 0.0016 * move;

      pitch = damp(pitch, clamp(targetPitch, -0.16, 0.06), 11, dt);
      bank = damp(
        bank,
        clamp(-0.032 * speed * smoothLateral + turnRate * speed * 0.006, -0.042, 0.042),
        14,
        dt,
      );

      punchAge += dt;
      const punch = stunned
        ? 0
        : smoothstep(punchAge, 0, 0.105) * (1 - smoothstep(punchAge, 0.12, 0.36));
      const twist = wave * move * (0.038 * walkW + 0.068 * runW) * strideForward;
      const sway = Math.cos(tau * phase);
      const bounce = move * wave * wave;

      shadow.scale.set(1 - 0.04 * bounce, 1 + 0.11 * bounce, 1);
      shadow.material.opacity = 0.93 - 0.13 * bounce;

      turnLead = damp(turnLead, clamp(turnRate * 0.011, -0.06, 0.06), 18, dt);

      // Keep hips facing forward (max ~8 deg subtle shift, zero sideways torso twist)
      const shuffle = Math.abs(smoothLateral) * move;
      const targetHipTurn = -smoothLateral * move * 0.14;
      smoothHipTurn = damp(smoothHipTurn, targetHipTurn, 14, dt);

      // Lower pelvis slightly during active strafing so IK knees stay cleanly bent (~24 deg)
      // even at the widest scissor split, without squatting at idle or forward walk.
      const normalDrop = 0.011 * walkW + 0.030 * runW;
      const strafeDrop = 0.065 * legLength * shuffle;
      const targetDrop = Math.max(normalDrop, strafeDrop);
      smoothPelvisDrop = damp(smoothPelvisDrop, targetDrop, 14, dt);

      const forwardArc = (1 - shuffle) * (
        (1 - wave * wave) * 0.009 * walkW + (wave * wave) * 0.018 * runW
      );
      const strafeArc = shuffle * (1 - wave * wave) * 0.007;

      pelvis.position.x = -sway * shuffle * 0.010;
      pelvis.position.y = standingPelvisY - smoothPelvisDrop + forwardArc + strafeArc;
      pelvis.rotation.y = -twist + smoothHipTurn;

      torsoGroup.position.y = 0.1 + breath * 0.008;
      torsoGroup.rotation.set(
        pitch - punch * 0.115,
        2 * twist - smoothHipTurn + turnLead + punchSide * punch * 0.37,
        bank + sway * move * 0.008 + (stunned ? Math.sin(timeSec * 38) * 0.095 : 0),
        'YXZ',
      );

      lookYaw = damp(
        lookYaw,
        clamp(turnRate * 0.024 - twist + Math.sin(t * 1.21) * 0.035 * idleW, -0.1, 0.1),
        14,
        dt,
      );
      headGroup.rotation.set(
        clamp(-pitch * 0.88 + breath * 0.006, -0.10, 0.14),
        lookYaw,
        clamp(-torsoGroup.rotation.z * 0.7, -0.035, 0.035),
        'YXZ',
      );

      poseSide(left, cycle, stride, support, strideForward, strideLateral, run, wave, punch, breath, turnStep);
      poseSide(right, (cycle + 0.5) % 1, stride, support, strideForward, strideLateral, run, wave, punch, breath, turnStep);
      updateBlink(dt, stunned);

      stunStarsGroup.visible = stunned;
      expression.visible = !stunned;
      stunFaceGroup.visible = stunned;
      if (stunned) {
        headGroup.rotation.y = Math.sin(timeSec * 16) * 0.22;

        // Spin cartoon spiral eyes cleanly in opposite directions
        leftSwirlEye.rotation.z = timeSec * 6.5;
        rightSwirlEye.rotation.z = -timeSec * 6.5;

        // Completely flat, level horizontal orbit around headband height
        stunStarsGroup.rotation.x = 0;
        stunStarsGroup.rotation.z = 0;
        stunStarsGroup.rotation.y = timeSec * 3.6;
      }

      if (isDecoy) {
        if (decoyStartTime < 0) {
          decoyStartTime = timeSec;
        }
        const decoyAge = timeSec - decoyStartTime;
        const isGlitching =
          (decoyAge >= 1.5 && decoyAge <= 1.66) || (decoyAge >= 4.0 && decoyAge <= 4.16);

        if (isGlitching) {
          glitchUniforms.uGlitchStrength.value = 1.0;
          glitchUniforms.uGlitchTime.value = timeSec;
        } else {
          glitchUniforms.uGlitchStrength.value = 0.0;
        }
      }
    },
    dispose() {
      decal.map.dispose();
      realCodeTexture.dispose();
      stunStarsGroup.clear();
      group.remove(stunStarsGroup);
      stunFaceGroup.clear();
      headGroup.remove(stunFaceGroup);
      stunStars.length = 0;
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };

  return avatar;
}