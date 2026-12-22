import * as THREE from 'three';

export interface AgentAvatar {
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
  setWalkCycle: (
    phase: number,
    speedNorm: number,
    stunned: boolean,
    timeSec: number,
    turnRate?: number,
    fwdNorm?: number,
    strafeNorm?: number,
  ) => void;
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
    hoodie: '#FF7043',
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
    headwear: accentColor,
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
  grad.addColorStop(0, 'rgba(30, 58, 95, 0.42)');
  grad.addColorStop(0.55, 'rgba(30, 58, 95, 0.20)');
  grad.addColorStop(1, 'rgba(30, 58, 95, 0)');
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
 * Shared 128x128 transparent cartoon spiral eye texture (no white backing) drawn directly on skin.
 */
function getSpiralEyeTexture(): THREE.CanvasTexture {
  if (cachedSpiralEyeTex) return cachedSpiralEyeTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  ctx.strokeStyle = '#1E1B18';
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

  ctx.strokeStyle = '#1E1B18';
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
    color: 0x1e1b18,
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
  ctx.font = '800 124px "JetBrains Mono", ui-monospace, Menlo, monospace';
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
 * Forward is -Z (face + visor/cap front), Back is +Z (single-sided FrontSide glowing 5-digit sports ID tag).
 */
export function createAgentAvatar(
  accentColor: string,
  initialCode: string,
  isDecoy: boolean,
  maxAnisotropy: number,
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

  const kit = resolveSportsKit(accentColor);
  const hoodieCol = new THREE.Color(kit.hoodie);
  const secondaryCol = new THREE.Color(kit.secondary);
  const shortsCol = new THREE.Color(kit.shorts);
  const headwearCol = new THREE.Color(kit.headwear);
  const sneakerCol = new THREE.Color(kit.sneakerAccent);
  const skinCol = new THREE.Color(kit.skin);

  // Matte athletic fabric & crisp varied PBR finishes (roughness delta >= 0.25)
  const hoodieMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: hoodieCol,
      roughness: 0.78,
      metalness: 0.02,
      transparent: false,
      opacity: 1.0,
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0,
    }),
  );

  const whiteTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: secondaryCol,
      roughness: 0.62,
      metalness: 0.04,
      transparent: false,
      opacity: 1.0,
    }),
  );

  const shortsMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: shortsCol,
      roughness: 0.84,
      metalness: 0.02,
      transparent: false,
      opacity: 1.0,
    }),
  );

  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: skinCol,
      roughness: 0.72,
      metalness: 0.0,
      transparent: false,
      opacity: 1.0,
    }),
  );

  const headwearMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: headwearCol,
      roughness: 0.52,
      metalness: 0.06,
      transparent: false,
      opacity: 1.0,
    }),
  );

  const visorLensMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: hoodieCol,
      emissiveIntensity: 0.55,
      roughness: 0.14,
      metalness: 0.35,
      transparent: true,
      opacity: 0.88,
    }),
  );

  const sneakerUpperMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: sneakerCol,
      roughness: 0.45,
      metalness: 0.05,
      transparent: false,
      opacity: 1.0,
    }),
  );

  const soleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfffdf7,
      roughness: 0.42,
      metalness: 0.02,
      transparent: false,
      opacity: 1.0,
    }),
  );

  const outsoleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.9,
      metalness: 0.04,
      transparent: false,
      opacity: 1.0,
    }),
  );

  const packMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.48,
      metalness: 0.18,
      transparent: false,
      opacity: 1.0,
    }),
  );

  const eyeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.18,
      metalness: 0.1,
      transparent: false,
      opacity: 1.0,
    }),
  );

  const blushMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff8fab,
      roughness: 0.75,
      metalness: 0.0,
      transparent: true,
      opacity: 0.78,
    }),
  );

  // 1. Soft Daylight Contact Shadow grounded at y = 0.018 (real players only)
  if (!isDecoy) {
    const shadowGeo = trackGeo(new THREE.PlaneGeometry(1.18, 1.18));
    const shadowMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: getContactShadowTexture(),
        transparent: true,
        depthWrite: false,
        opacity: 0.7,
      }),
    );
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.y = 0.018;
    group.add(shadowMesh);
  }

  // Shared sculpted low-poly team sneaker geometries (grounded cleanly at y = 0)
  const outsoleGeo = trackGeo(new THREE.CapsuleGeometry(0.094, 0.105, 4, 10));
  const midsoleGeo = trackGeo(new THREE.CapsuleGeometry(0.096, 0.105, 4, 10));
  const toeBumperGeo = trackGeo(new THREE.BoxGeometry(0.138, 0.026, 0.044));

  // Side-silhouette shape (sx = forward toward -Z after +90deg Y rotation, sy = height above midsole)
  const upperShape = new THREE.Shape();
  upperShape.moveTo(-0.095, 0);
  upperShape.lineTo(0.142, 0);
  upperShape.lineTo(0.152, 0.024);
  upperShape.lineTo(0.118, 0.056);
  upperShape.lineTo(0.042, 0.088);
  upperShape.lineTo(0.012, 0.126);
  upperShape.lineTo(-0.026, 0.096);
  upperShape.lineTo(-0.072, 0.132);
  upperShape.lineTo(-0.096, 0.112);
  upperShape.lineTo(-0.1, 0.042);
  upperShape.closePath();

  const sneakerUpperGeo = trackGeo(
    new THREE.ExtrudeGeometry(upperShape, {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.01,
      bevelSegments: 1,
      curveSegments: 2,
    }),
  );
  // Center extrusion depth around X = 0 after rotating +90deg around Y
  sneakerUpperGeo.translate(0, 0, -0.08);
  sneakerUpperGeo.rotateY(Math.PI / 2);

  const heelCollarGeo = trackGeo(new THREE.CylinderGeometry(0.084, 0.092, 0.054, 10));
  const heelTabGeo = trackGeo(new THREE.BoxGeometry(0.064, 0.032, 0.018));
  const eyestayGeo = trackGeo(new THREE.BoxGeometry(0.084, 0.016, 0.122));
  const laceBarGeo = trackGeo(new THREE.BoxGeometry(0.092, 0.012, 0.015));
  const sideStripeGeo = trackGeo(new THREE.BoxGeometry(0.008, 0.022, 0.082));

  const kneeCapGeo = trackGeo(new THREE.SphereGeometry(0.102, 10, 8));

  // 2. Chunky Articulated Legs with Athletic Shorts, Knee Cap & Sculpted Team Sneakers (grounded cleanly at y = 0)
  const buildLeg = (xOffset: number): { hip: THREE.Group; knee: THREE.Group } => {
    const pivot = new THREE.Group();
    pivot.position.set(xOffset, 0.68, 0);

    // Sporty short leg (thigh)
    const shortLeg = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.115, 0.105, 0.28, 12)),
      shortsMat,
    );
    shortLeg.position.y = -0.14;
    shortLeg.castShadow = !isDecoy;
    pivot.add(shortLeg);

    // Side sport stripe on shorts
    const shortStripe = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.03, 0.24, 0.06)),
      whiteTrimMat,
    );
    shortStripe.position.set(xOffset > 0 ? 0.105 : -0.105, -0.14, 0);
    pivot.add(shortStripe);

    // Articulated knee sub-pivot for natural backward stride bend (-X rotation)
    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.28, 0);
    pivot.add(kneePivot);

    // Rounded knee cap sphere matching thigh/shorts material so no gap appears when bent
    const kneeCap = new THREE.Mesh(kneeCapGeo, shortsMat);
    kneeCap.scale.set(1.0, 0.85, 1.0);
    kneeCap.castShadow = !isDecoy;
    kneePivot.add(kneeCap);

    // Calf + crisp white athletic crew sock
    const calf = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.082, 0.078, 0.16, 10)),
      skinMat,
    );
    calf.position.y = -0.07;
    calf.castShadow = !isDecoy;
    kneePivot.add(calf);

    const sock = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.086, 0.084, 0.16, 10)),
      soleMat,
    );
    sock.position.y = -0.21;
    kneePivot.add(sock);

    // Dark rubber outsole tread (0.016 tall, grounded at y = 0 in avatar space)
    const outsole = new THREE.Mesh(outsoleGeo, outsoleMat);
    outsole.rotation.x = Math.PI / 2;
    outsole.scale.set(1.0, 0.95, 0.085);
    outsole.position.set(0, -0.392, -0.038);
    kneePivot.add(outsole);

    // Chunky bright white cushioned midsole (0.05 tall)
    const midsole = new THREE.Mesh(midsoleGeo, soleMat);
    midsole.rotation.x = Math.PI / 2;
    midsole.scale.set(1.0, 0.96, 0.26);
    midsole.position.set(0, -0.359, -0.038);
    midsole.castShadow = !isDecoy;
    kneePivot.add(midsole);

    // Dark rubber front toe bumper
    const toeBumper = new THREE.Mesh(toeBumperGeo, outsoleMat);
    toeBumper.position.set(0, -0.348, -0.164);
    toeBumper.rotation.x = 0.34;
    kneePivot.add(toeBumper);

    // Sculpted team-colored extruded sneaker upper
    const sneakerBody = new THREE.Mesh(sneakerUpperGeo, sneakerUpperMat);
    sneakerBody.position.set(0, -0.336, -0.02);
    sneakerBody.castShadow = !isDecoy;
    kneePivot.add(sneakerBody);

    // Team-colored ankle collar wrapping the bottom of the white sock + white heel counter tab
    const heelCollar = new THREE.Mesh(heelCollarGeo, sneakerUpperMat);
    heelCollar.position.set(0, -0.228, 0.026);
    heelCollar.castShadow = !isDecoy;
    kneePivot.add(heelCollar);

    const heelTab = new THREE.Mesh(heelTabGeo, whiteTrimMat);
    heelTab.position.set(0, -0.224, 0.078);
    kneePivot.add(heelTab);

    // Dark navy eyestay / tongue strip + 3 crisp horizontal white lace bars
    const eyestay = new THREE.Mesh(eyestayGeo, packMat);
    eyestay.position.set(0, -0.238, -0.074);
    eyestay.rotation.x = 0.51;
    kneePivot.add(eyestay);

    const lacePositions: Array<[number, number]> = [
      [-0.218, -0.038],
      [-0.236, -0.072],
      [-0.254, -0.106],
    ];
    for (let l = 0; l < lacePositions.length; l++) {
      const [ly, lz] = lacePositions[l];
      const lace = new THREE.Mesh(laceBarGeo, whiteTrimMat);
      lace.position.set(0, ly, lz);
      lace.rotation.x = 0.51;
      kneePivot.add(lace);
    }

    // Two angled athletic white side stripes flush on both outer and inner sides
    const stripeZ = [-0.014, -0.05];
    for (let s = 0; s < stripeZ.length; s++) {
      const leftStripe = new THREE.Mesh(sideStripeGeo, whiteTrimMat);
      leftStripe.position.set(-0.091, -0.292, stripeZ[s]);
      leftStripe.rotation.x = -0.62;
      const rightStripe = new THREE.Mesh(sideStripeGeo, whiteTrimMat);
      rightStripe.position.set(0.091, -0.292, stripeZ[s]);
      rightStripe.rotation.x = -0.62;
      kneePivot.add(leftStripe, rightStripe);
    }

    return { hip: pivot, knee: kneePivot };
  };

  const leftLegRig = buildLeg(-0.155);
  const rightLegRig = buildLeg(0.155);
  const leftLeg = leftLegRig.hip;
  const rightLeg = rightLegRig.hip;
  const leftKnee = leftLegRig.knee;
  const rightKnee = rightLegRig.knee;
  bodyGroup.add(leftLeg, rightLeg);

  // 3. Pelvis / Shorts Waistband
  const pelvis = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.26, 0.25, 0.18, 14)),
    shortsMat,
  );
  pelvis.scale.set(1.06, 1, 0.8);
  pelvis.position.y = 0.72;
  pelvis.castShadow = !isDecoy;
  bodyGroup.add(pelvis);

  // 4. Chunky Rounded Sports Hoodie / Jersey Torso (Primary Silhouette)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = 1.1;
  bodyGroup.add(torsoGroup);

  const hoodieBody = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.275, 0.3, 8, 14)),
    hoodieMat,
  );
  hoodieBody.scale.set(1.12, 1.0, 0.84);
  hoodieBody.castShadow = !isDecoy;
  hoodieBody.receiveShadow = !isDecoy;
  torsoGroup.add(hoodieBody);

  // Crisp white ribbed bottom hoodie hem
  const waistRib = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.275, 0.27, 0.09, 14)),
    whiteTrimMat,
  );
  waistRib.scale.set(1.1, 1, 0.82);
  waistRib.position.y = -0.28;
  torsoGroup.add(waistRib);

  // Bold sporty horizontal chest stripe across the hoodie
  const chestStripe = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.285, 0.285, 0.12, 14)),
    whiteTrimMat,
  );
  chestStripe.scale.set(1.12, 1, 0.84);
  chestStripe.position.y = 0.04;
  torsoGroup.add(chestStripe);

  // Cozy folded hoodie collar & white drawstrings on the front (-Z)
  const hoodieCollar = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.19, 0.068, 10, 16)),
    hoodieMat,
  );
  hoodieCollar.rotation.x = Math.PI / 2;
  hoodieCollar.position.set(0, 0.33, 0.02);
  torsoGroup.add(hoodieCollar);

  const stringGeo = trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 0.17, 6));
  const leftString = new THREE.Mesh(stringGeo, whiteTrimMat);
  leftString.position.set(-0.075, 0.18, -0.235);
  leftString.rotation.z = 0.08;
  const rightString = new THREE.Mesh(stringGeo, whiteTrimMat);
  rightString.position.set(0.075, 0.18, -0.235);
  rightString.rotation.z = -0.08;
  torsoGroup.add(leftString, rightString);

  // Front kangaroo pocket bump
  const pocket = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.32, 0.15, 0.06)),
    hoodieMat,
  );
  pocket.position.set(0, -0.14, -0.215);
  torsoGroup.add(pocket);

  // 5. Chunky Articulated Arms with Hoodie Sleeves, Elbow Bend & Sport Gloves
  const buildArm = (xOffset: number): { shoulder: THREE.Group; elbow: THREE.Group } => {
    const pivot = new THREE.Group();
    pivot.position.set(xOffset, 0.22, 0);

    const shoulderCap = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.115, 10, 10)),
      hoodieMat,
    );
    shoulderCap.castShadow = !isDecoy;
    pivot.add(shoulderCap);

    const upperSleeve = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.095, 0.14, 6, 10)),
      hoodieMat,
    );
    upperSleeve.position.y = -0.11;
    upperSleeve.castShadow = !isDecoy;
    pivot.add(upperSleeve);

    // Articulated elbow sub-pivot for natural athletic pump & follow-through
    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(0, -0.22, 0);
    pivot.add(elbowPivot);

    const lowerSleeve = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.09, 0.12, 6, 10)),
      hoodieMat,
    );
    lowerSleeve.position.y = -0.08;
    lowerSleeve.castShadow = !isDecoy;
    elbowPivot.add(lowerSleeve);

    // Crisp white athletic wristband / cuff
    const cuff = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.096, 0.09, 0.07, 10)),
      whiteTrimMat,
    );
    cuff.position.y = -0.15;
    elbowPivot.add(cuff);

    // Cute rounded gloved hand
    const glove = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.095, 10, 10)),
      sneakerUpperMat,
    );
    glove.position.set(0, -0.24, -0.01);
    elbowPivot.add(glove);

    return { shoulder: pivot, elbow: elbowPivot };
  };

  const leftArmRig = buildArm(-0.37);
  const rightArmRig = buildArm(0.37);
  const leftArm = leftArmRig.shoulder;
  const rightArm = rightArmRig.shoulder;
  const leftElbow = leftArmRig.elbow;
  const rightElbow = rightArmRig.elbow;
  torsoGroup.add(leftArm, rightArm);

  // 6. Cute Rounded Head, Expressive Face & Sports Headwear (Backward Cap OR Athletic Visor)
  const headGroup = new THREE.Group();
  headGroup.position.y = 0.56;
  torsoGroup.add(headGroup);

  const headMesh = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.245, 18, 14)),
    skinMat,
  );
  headMesh.scale.set(1.0, 0.96, 1.02);
  headMesh.castShadow = !isDecoy;
  headGroup.add(headMesh);

  // Cute ears
  const earGeo = trackGeo(new THREE.SphereGeometry(0.055, 8, 8));
  const leftEar = new THREE.Mesh(earGeo, skinMat);
  leftEar.position.set(-0.235, -0.01, 0.01);
  const rightEar = new THREE.Mesh(earGeo, skinMat);
  rightEar.position.set(0.235, -0.01, 0.01);
  headGroup.add(leftEar, rightEar);

  // Expressive playful eyes & rosy cheeks strictly on the FRONT (-Z)
  const eyeGeo = trackGeo(new THREE.SphereGeometry(0.036, 10, 8));
  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.scale.set(0.85, 1.25, 0.6);
  leftEye.position.set(-0.088, 0.02, -0.228);
  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.scale.set(0.85, 1.25, 0.6);
  rightEye.position.set(0.088, 0.02, -0.228);
  headGroup.add(leftEye, rightEye);

  // Tiny white sparkle highlights in the eyes
  const glintGeo = trackGeo(new THREE.SphereGeometry(0.012, 6, 6));
  const leftGlint = new THREE.Mesh(glintGeo, whiteTrimMat);
  leftGlint.position.set(-0.078, 0.035, -0.246);
  const rightGlint = new THREE.Mesh(glintGeo, whiteTrimMat);
  rightGlint.position.set(0.098, 0.035, -0.246);
  headGroup.add(leftGlint, rightGlint);

  // Rosy sporty cheek dots
  const blushGeo = trackGeo(new THREE.SphereGeometry(0.034, 8, 6));
  const leftBlush = new THREE.Mesh(blushGeo, blushMat);
  leftBlush.scale.set(1.2, 0.7, 0.4);
  leftBlush.position.set(-0.145, -0.045, -0.205);
  const rightBlush = new THREE.Mesh(blushGeo, blushMat);
  rightBlush.scale.set(1.2, 0.7, 0.4);
  rightBlush.position.set(0.145, -0.045, -0.205);
  headGroup.add(leftBlush, rightBlush);

  // Cartoon dazed/dizzy stun face (spinning spiral eyes, worried brows, wavy mouth) — hidden unless stunned
  const stunFaceGroup = new THREE.Group();
  stunFaceGroup.visible = false;
  headGroup.add(stunFaceGroup);

  const spiralEyeGeo = trackGeo(new THREE.PlaneGeometry(0.092, 0.092));
  const spiralEyeMat = getSpiralEyeMaterial();
  const eyeFaceZ = kit.headwearStyle === 'cap' ? -0.25 : -0.242;

  const leftEyePivot = new THREE.Group();
  leftEyePivot.position.set(-0.088, 0.012, eyeFaceZ);
  leftEyePivot.rotation.y = Math.atan2(-0.088, eyeFaceZ);
  const leftSwirlEye = new THREE.Mesh(spiralEyeGeo, spiralEyeMat);
  leftSwirlEye.renderOrder = 3;
  leftEyePivot.add(leftSwirlEye);

  const rightEyePivot = new THREE.Group();
  rightEyePivot.position.set(0.088, 0.012, eyeFaceZ);
  rightEyePivot.rotation.y = Math.atan2(0.088, eyeFaceZ);
  const rightSwirlEye = new THREE.Mesh(spiralEyeGeo, spiralEyeMat);
  rightSwirlEye.renderOrder = 3;
  rightEyePivot.add(rightSwirlEye);

  // Worried eyebrows angled upward toward the center
  const browGeo = trackGeo(new THREE.BoxGeometry(0.076, 0.017, 0.012));
  const browMat = getStunBrowMaterial();
  const leftBrow = new THREE.Mesh(browGeo, browMat);
  leftBrow.position.set(-0.088, 0.064, eyeFaceZ - 0.002);
  leftBrow.rotation.set(0, 0.34, 0.28);

  const rightBrow = new THREE.Mesh(browGeo, browMat);
  rightBrow.position.set(0.088, 0.064, eyeFaceZ - 0.002);
  rightBrow.rotation.set(0, -0.34, -0.28);

  // Small wavy/squiggly cartoon mouth on lower face
  const wavyMouthGeo = trackGeo(new THREE.PlaneGeometry(0.14, 0.07));
  const wavyMouth = new THREE.Mesh(wavyMouthGeo, getWavyMouthMaterial());
  wavyMouth.position.set(0, -0.092, -0.239);
  wavyMouth.rotation.set(-0.32, Math.PI, 0);
  wavyMouth.renderOrder = 3;

  stunFaceGroup.add(leftEyePivot, rightEyePivot, leftBrow, rightBrow, wavyMouth);

  let hairMat: THREE.MeshStandardMaterial | null = null;
  if (kit.headwearStyle === 'cap') {
    // Cute Backward Baseball Cap
    const capCrown = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.258, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56)),
      headwearMat,
    );
    capCrown.position.y = 0.025;
    capCrown.castShadow = !isDecoy;
    headGroup.add(capCrown);

    const capButton = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.032, 8, 6)),
      whiteTrimMat,
    );
    capButton.position.y = 0.285;
    headGroup.add(capButton);

    // Front emblem patch
    const emblem = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.025, 10)),
      whiteTrimMat,
    );
    emblem.rotation.x = Math.PI / 2;
    emblem.position.set(0, 0.14, -0.245);
    headGroup.add(emblem);

    // Chunky backward cap brim pointing toward +Z
    const brim = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.19, 0.21, 0.035, 14, 1, false, -Math.PI * 0.42, Math.PI * 0.84)),
      whiteTrimMat,
    );
    brim.position.set(0, 0.06, 0.22);
    brim.rotation.x = 0.14;
    headGroup.add(brim);
  } else {
    // Sporty Athletic Visor (Band + Glossy Sun Shield pointing toward -Z)
    const band = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.255, 0.255, 0.11, 18, 1, false)),
      headwearMat,
    );
    band.position.y = 0.105;
    band.castShadow = !isDecoy;
    headGroup.add(band);

    const bandStripe = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.26, 0.26, 0.03, 18, 1, false)),
      whiteTrimMat,
    );
    bandStripe.position.y = 0.105;
    headGroup.add(bandStripe);

    // Glossy athletic sun-visor shield extending forward (-Z)
    const visorBrim = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.36, 0.035, 0.22)),
      visorLensMat,
    );
    visorBrim.position.set(0, 0.075, -0.28);
    visorBrim.rotation.x = 0.16;
    headGroup.add(visorBrim);

    // Cute hair puff peeking above the open-top athletic visor
    hairMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b2f2f,
        roughness: 0.85,
        metalness: 0.0,
        transparent: false,
        opacity: 1.0,
      }),
    );
    const hairTop = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.21, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55)),
      hairMat,
    );
    hairTop.position.y = 0.125;
    headGroup.add(hairTop);
  }

  // 6b. Arcade Dizzy Stun Stars Halo (flat horizontal ring around upper head / helmet band)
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
  const backpack = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.56, 0.44, 0.16)),
    packMat,
  );
  backpack.position.set(0, 0.08, 0.24);
  backpack.castShadow = !isDecoy;
  torsoGroup.add(backpack);

  // Backpack top sport trim bar
  const packTrim = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.58, 0.06, 0.18)),
    whiteTrimMat,
  );
  packTrim.position.set(0, 0.28, 0.24);
  torsoGroup.add(packTrim);

  // Backpack shoulder harness straps wrapping over the front
  const strapGeo = trackGeo(new THREE.BoxGeometry(0.065, 0.42, 0.48));
  const leftStrap = new THREE.Mesh(strapGeo, packMat);
  leftStrap.position.set(-0.19, 0.11, 0.02);
  const rightStrap = new THREE.Mesh(strapGeo, packMat);
  rightStrap.position.set(0.19, 0.11, 0.02);
  torsoGroup.add(leftStrap, rightStrap);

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
    trackGeo(new THREE.PlaneGeometry(0.86 * 0.78, 0.44 * 0.78)),
    backPlateMat,
  );
  backPlateMesh.position.set(0, 0.08, 0.335);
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

  const glitchSourceSet = new Set<THREE.Material>([
    hoodieMat,
    whiteTrimMat,
    shortsMat,
    skinMat,
    headwearMat,
    sneakerUpperMat,
    soleMat,
    outsoleMat,
    packMat,
    backPlateMat,
  ]);

  if (isDecoy) {
    for (const mat of glitchSourceSet) {
      applyDecoyGlitchShader(mat);
    }
  }

  let lowModeActive = false;
  let stdToLambertMap: Map<THREE.MeshStandardMaterial, THREE.MeshLambertMaterial> | null = null;
  const lambertToStdMap = new Map<THREE.MeshLambertMaterial, THREE.MeshStandardMaterial>();
  const stdAvatarMats: THREE.MeshStandardMaterial[] = [
    hoodieMat,
    whiteTrimMat,
    shortsMat,
    skinMat,
    headwearMat,
    visorLensMat,
    sneakerUpperMat,
    soleMat,
    outsoleMat,
    packMat,
    eyeMat,
    blushMat,
    stunStarMat,
  ];
  if (hairMat) stdAvatarMats.push(hairMat);

  const ensureLambertClones = () => {
    if (stdToLambertMap) return;
    stdToLambertMap = new Map();
    for (const std of stdAvatarMats) {
      const lambert = trackMat(
        new THREE.MeshLambertMaterial({
          color: std.color,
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
  let prevTimeSec = -1;
  let smoothTurnRate = 0;
  let smoothMoveWeight = 0;
  let smoothStrafeActive = 0;
  let smoothLeftKnee = 0.05;
  let smoothRightKnee = 0.05;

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
    group,
    leftLeg,
    rightLeg,
    leftKnee,
    rightKnee,
    leftArm,
    rightArm,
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
    setWalkCycle(
      phase: number,
      speedNorm: number,
      stunned: boolean,
      timeSec: number,
      turnRate = 0,
      fwdNorm = speedNorm,
      strafeNorm = 0,
    ) {
      const dt =
        prevTimeSec >= 0 ? THREE.MathUtils.clamp(timeSec - prevTimeSec, 0.001, 0.1) : 0.016;
      prevTimeSec = timeSec;
      smoothTurnRate = THREE.MathUtils.damp(smoothTurnRate, turnRate, 11, dt);

      // 1. Directional velocity decomposition & smooth Idle-to-Walk/Run/Strafe blending
      const maxRunSpeed = 5.2;
      const rawDirLen = Math.hypot(fwdNorm, strafeNorm);
      const actualSpeed = Math.max(Math.abs(speedNorm), rawDirLen) * maxRunSpeed;
      const forwardSpeed = fwdNorm * maxRunSpeed;
      const strafeSpeed = strafeNorm * maxRunSpeed;
      const speedFactor = THREE.MathUtils.clamp(actualSpeed / maxRunSpeed, 0, 1);

      const dirLen = Math.max(0.001, rawDirLen);
      const fwdRatio = fwdNorm / dirLen;
      const strafeRatio = strafeNorm / dirLen;
      const fwdWeight = Math.abs(fwdRatio);
      const strafeWeight = Math.abs(strafeRatio);
      const fwdBlend = fwdRatio * fwdRatio;
      const strafeBlend = strafeRatio * strafeRatio;

      const targetMoveWeight =
        actualSpeed < 0.15 ? 0 : THREE.MathUtils.smoothstep(actualSpeed, 0.12, 0.95);
      smoothMoveWeight = THREE.MathUtils.damp(smoothMoveWeight, targetMoveWeight, 14, dt);
      const idleWeight = 1 - smoothMoveWeight;

      const targetStrafeActive =
        Math.abs(strafeSpeed) > 0.35
          ? THREE.MathUtils.smoothstep(Math.abs(strafeSpeed), 0.3, 1.05)
          : 0;
      smoothStrafeActive = THREE.MathUtils.damp(smoothStrafeActive, targetStrafeActive, 14, dt);

      const strideScale = 0.45 + 0.55 * speedFactor;
      const fwdStrideScale = fwdRatio >= 0 ? 1.0 : 0.78;
      const fwdAmp = smoothMoveWeight * fwdWeight * strideScale * fwdStrideScale;
      const strafeAmp =
        Math.max(smoothMoveWeight * strafeWeight, smoothStrafeActive * 0.85) *
        (0.55 + 0.45 * speedFactor);

      const t = timeSec + idlePhaseOffset;
      const s = Math.sin(phase);
      const sStrafe = Math.sin(phase * 1.35);

      // 2. Relaxed Idle breathing (~1.8 rad/s), gentle weight shift & look-around
      const breath = Math.sin(t * 1.8);
      const idleBreathY = (breath * 0.5 + 0.5) * 0.022 * idleWeight;
      const idleSway = Math.sin(t * 1.15) * 0.01 * idleWeight;
      const idleTorsoYaw = Math.sin(t * 0.82) * 0.03 * idleWeight;
      const idleHeadYaw =
        (Math.sin(t * 1.05) * 0.075 + Math.sin(t * 0.46) * 0.035) * idleWeight;

      // Subtle chest breathing expansion on hoodie (keeps backplate crisp and undistorted)
      const chestBreath = 1 + breath * 0.022 * idleWeight;
      const invBreath = 1 / Math.sqrt(chestBreath);
      hoodieBody.scale.set(
        1.12 * invBreath,
        1.0 * chestBreath,
        0.84 * (1 + breath * 0.016 * idleWeight),
      );

      // 3. Arcade stride bounce (grounded soles), forward/back pitch lean, side bank & counter-twist
      const fwdBounce = (Math.abs(s) * 0.075 - 0.03) * speedFactor * smoothMoveWeight;
      const strafeBounce = (Math.abs(sStrafe) * 0.045 - 0.016) * strafeAmp;
      bodyGroup.position.y = fwdBlend * fwdBounce + strafeBlend * strafeBounce + idleBreathY;
      bodyGroup.rotation.z = 0;

      // Forward (-Z) sprint lean (~0.105 rad) & slight backward lean (+Z) when backpedaling
      const torsoPitch = THREE.MathUtils.clamp(
        fwdNorm >= 0
          ? -0.105 * THREE.MathUtils.clamp(fwdNorm, 0, 1.1) * smoothMoveWeight
          : 0.055 * THREE.MathUtils.clamp(-fwdNorm, 0, 1) * smoothMoveWeight,
        -0.12,
        0.065,
      );

      // Counter-rotating torso yaw twist (+-0.085 rad) & side bank/roll (+-0.06 rad while strafing)
      const torsoTwist = s * 0.085 * fwdAmp;
      const turnBank = THREE.MathUtils.clamp(-smoothTurnRate * 0.032, -0.035, 0.035);
      const strafeBank = THREE.MathUtils.clamp(
        -strafeRatio * Math.max(speedFactor, smoothStrafeActive * 0.65) * 0.06 * smoothMoveWeight,
        -0.065,
        0.065,
      );

      torsoGroup.rotation.x = torsoPitch;
      torsoGroup.rotation.y = idleTorsoYaw + torsoTwist;
      torsoGroup.rotation.z = THREE.MathUtils.clamp(
        idleSway +
          s * 0.014 * fwdAmp +
          turnBank * (0.4 + 0.6 * smoothMoveWeight) +
          strafeBank,
        -0.075,
        0.075,
      );

      // Counter-rotate pelvis/hips opposite the upper torso yaw & angle toward strafe direction
      const hipStrafeYaw = -strafeRatio * 0.22 * strafeAmp;
      pelvis.position.x = Math.sin(t * 1.15) * 0.012 * idleWeight;
      pelvis.rotation.y = -s * 0.075 * fwdAmp + hipStrafeYaw;
      pelvis.rotation.z = THREE.MathUtils.clamp(
        s * 0.014 * fwdAmp - strafeRatio * 0.018 * strafeAmp,
        -0.035,
        0.035,
      );

      // 4. Directional leg locomotion: front-to-back stride + active lateral side-shuffle
      leftLeg.rotation.x = s * 0.8 * fwdAmp + sStrafe * 0.14 * strafeAmp * strafeBlend;
      rightLeg.rotation.x = -s * 0.8 * fwdAmp - sStrafe * 0.14 * strafeAmp * strafeBlend;

      // Crisp athletic side-shuffle (abduction/adduction + step lift)
      leftLeg.rotation.z = THREE.MathUtils.clamp(
        (-0.06 - Math.max(0, -sStrafe) * 0.26 + Math.max(0, sStrafe) * 0.05) * strafeAmp,
        -0.34,
        0.04,
      );
      rightLeg.rotation.z = THREE.MathUtils.clamp(
        (0.06 + Math.max(0, sStrafe) * 0.26 - Math.max(0, -sStrafe) * 0.05) * strafeAmp,
        -0.04,
        0.34,
      );

      leftLeg.rotation.y = hipStrafeYaw;
      rightLeg.rotation.y = hipStrafeYaw;

      // Vertical step clearance during side-shuffle
      leftLeg.position.y = 0.68 + Math.max(0, -sStrafe) * 0.075 * strafeAmp;
      rightLeg.position.y = 0.68 + Math.max(0, sStrafe) * 0.075 * strafeAmp;

      // 4b. Anatomically backward (-X) knee bend synced to each leg's stride phase
      // Avatar forward is -Z, leg extends along -Y => negative X rotation bends shin backward toward +Z (heel/backpack)
      const computeDirectionalKnee = (legPhase: number): number => {
        if (fwdRatio >= 0) {
          // Peak bend (~0.42 walk to ~1.06 sprint) on back-swing/lift (~5.16 rad), extends toward straight (~0.08-0.14) before foot-strike (~1.77 rad)
          const lift = Math.pow(0.5 + 0.5 * Math.cos(legPhase - 5.16), 1.2);
          const peakBend = THREE.MathUtils.lerp(0.42, 1.06, speedFactor);
          const strikeBend = THREE.MathUtils.lerp(0.08, 0.14, speedFactor);
          return strikeBend + (peakBend - strikeBend) * lift;
        }
        // Backpedal: softer defensive knee bend (~0.25-0.50 rad)
        const liftBack = 0.5 + 0.5 * Math.cos(legPhase - 2.4);
        const baseBack = THREE.MathUtils.lerp(0.24, 0.32, speedFactor);
        const extraBack = THREE.MathUtils.lerp(0.11, 0.18, speedFactor);
        return baseBack + extraBack * liftBack;
      };

      const leftFwdKnee = computeDirectionalKnee(phase);
      const rightFwdKnee = computeDirectionalKnee(phase + Math.PI);
      const strafeScaleKnee = 0.65 + 0.35 * speedFactor;
      const leftStrafeKnee = (0.14 + Math.max(0, -sStrafe) * 0.26) * strafeScaleKnee;
      const rightStrafeKnee = (0.14 + Math.max(0, sStrafe) * 0.26) * strafeScaleKnee;

      const locKneeWeight = Math.max(smoothMoveWeight, smoothStrafeActive * strafeBlend);
      const targetLeftKnee = THREE.MathUtils.clamp(
        (1 - locKneeWeight) * 0.05 +
          locKneeWeight * (fwdBlend * leftFwdKnee + strafeBlend * leftStrafeKnee),
        0.04,
        1.15,
      );
      const targetRightKnee = THREE.MathUtils.clamp(
        (1 - locKneeWeight) * 0.05 +
          locKneeWeight * (fwdBlend * rightFwdKnee + strafeBlend * rightStrafeKnee),
        0.04,
        1.15,
      );

      smoothLeftKnee = THREE.MathUtils.damp(smoothLeftKnee, targetLeftKnee, 20, dt);
      smoothRightKnee = THREE.MathUtils.damp(smoothRightKnee, targetRightKnee, 20, dt);
      leftKnee.rotation.x = -THREE.MathUtils.clamp(smoothLeftKnee, 0.04, 1.15);
      rightKnee.rotation.x = -THREE.MathUtils.clamp(smoothRightKnee, 0.04, 1.15);

      // 5. Natural opposite arm-to-leg swing, strafe counterbalance & relaxed idle arms closer to torso
      const idleArmSway = Math.sin(t * 1.8) * 0.028 * idleWeight;
      const strafeBalance = strafeAmp * strafeBlend;
      leftArm.rotation.x =
        idleArmSway +
        (-s * 0.72 + Math.max(0, -s) * 0.14 * (fwdRatio >= 0 ? 1 : 0)) * fwdAmp +
        sStrafe * 0.34 * strafeBalance;
      rightArm.rotation.x =
        -idleArmSway +
        (s * 0.72 + Math.max(0, s) * 0.14 * (fwdRatio >= 0 ? 1 : 0)) * fwdAmp -
        sStrafe * 0.34 * strafeBalance;

      // Arms rest close to sides during idle (~0.062 rad) without flaring in a stiff A-pose
      leftArm.rotation.z =
        (-0.062 - breath * 0.008) * idleWeight +
        (-0.11 - s * 0.035) * smoothMoveWeight * fwdBlend +
        (-0.16 - sStrafe * 0.075) * strafeBalance;
      rightArm.rotation.z =
        (0.062 + breath * 0.008) * idleWeight +
        (0.11 - s * 0.035) * smoothMoveWeight * fwdBlend +
        (0.16 - sStrafe * 0.075) * strafeBalance;
      leftArm.rotation.y = Math.max(0, -s) * 0.16 * smoothMoveWeight * fwdBlend + 0.09 * strafeBalance;
      rightArm.rotation.y = -Math.max(0, s) * 0.16 * smoothMoveWeight * fwdBlend - 0.09 * strafeBalance;

      leftElbow.rotation.x =
        0.16 * idleWeight +
        (0.54 + Math.max(0, -s) * 0.42 - Math.max(0, s) * 0.14) * smoothMoveWeight * fwdBlend +
        (0.58 + Math.max(0, sStrafe) * 0.22) * strafeBalance;
      rightElbow.rotation.x =
        0.16 * idleWeight +
        (0.54 + Math.max(0, s) * 0.42 - Math.max(0, -s) * 0.14) * smoothMoveWeight * fwdBlend +
        (0.58 + Math.max(0, -sStrafe) * 0.22) * strafeBalance;

      // 6. Head stabilization, subtle stride bob & turn look-ahead
      const headLead = THREE.MathUtils.clamp(smoothTurnRate * 0.085, -0.22, 0.22);
      headGroup.rotation.y = idleHeadYaw - torsoTwist * 0.75 + headLead;
      headGroup.rotation.x =
        -torsoPitch * 0.72 +
        Math.sin(phase * 2) * 0.032 * smoothMoveWeight * fwdBlend +
        Math.sin(phase * 2.7) * 0.016 * smoothMoveWeight * strafeBlend +
        Math.sin(t * 1.2) * 0.018 * idleWeight;
      headGroup.rotation.z =
        Math.sin(t * 1.55) * 0.028 * idleWeight -
        (turnBank + strafeBank) * 0.42 -
        s * 0.022 * fwdAmp;

      stunStarsGroup.visible = stunned;
      leftEye.visible = !stunned;
      rightEye.visible = !stunned;
      leftGlint.visible = !stunned;
      rightGlint.visible = !stunned;
      stunFaceGroup.visible = stunned;
      group.rotation.z = 0;
      if (stunned) {
        // Apply dizzy wobble to bodyGroup/headGroup only so root-parented stunStarsGroup orbits smoothly
        bodyGroup.rotation.z = Math.sin(timeSec * 38) * 0.095;
        headGroup.rotation.y = Math.sin(timeSec * 16) * 0.22;

        // Spin cartoon spiral eyes cleanly in opposite directions
        leftSwirlEye.rotation.z = timeSec * 6.5;
        rightSwirlEye.rotation.z = -timeSec * 6.5;

        // Completely flat, level horizontal orbit around helmet-band height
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

        bodyGroup.position.x = 0;
        bodyGroup.scale.set(1, 1, 1);

        if (isGlitching) {
          glitchUniforms.uGlitchStrength.value = 1.0;
          glitchUniforms.uGlitchTime.value = timeSec;
        } else {
          glitchUniforms.uGlitchStrength.value = 0.0;
        }
      }
    },
    dispose() {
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
