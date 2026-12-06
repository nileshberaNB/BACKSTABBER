import * as THREE from 'three';

export interface AgentAvatar {
  group: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  backPlateMat: THREE.MeshBasicMaterial;
  backPlateTex: THREE.CanvasTexture;
  currentCode: string;
  accentColor: string;
  isDecoy: boolean;
  updateCode: (code: string) => void;
  setWalkCycle: (phase: number, speedFactor: number, stunned: boolean, timeSec: number) => void;
  dispose: () => void;
}

interface SportsKit {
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
    headwearStyle: 'visor',
    sneakerAccent: '#0EA5E9',
    skin: '#FCD5B5',
  },
  '#EC4899': {
    // Team Berry Red / Magenta
    hoodie: '#FF4769',
    secondary: '#FFF8FA',
    shorts: '#334155',
    headwear: '#FB7185',
    headwearStyle: 'cap',
    sneakerAccent: '#F43F5E',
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
    secondary: '#1E293B',
    shorts: '#1D4ED8',
    headwear: '#F59E0B',
    headwearStyle: 'visor',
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
    headwearStyle: 'visor',
    sneakerAccent: '#F97316',
    skin: '#F7C9A6',
  },
};

function resolveSportsKit(accentColor: string): SportsKit {
  const key = accentColor.toUpperCase();
  if (SPORTS_KIT_MAP[key]) return SPORTS_KIT_MAP[key];
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) | 0;
  }
  return {
    hoodie: accentColor,
    secondary: '#FFFDF7',
    shorts: '#1E293B',
    headwear: accentColor,
    headwearStyle: Math.abs(hash) % 2 === 0 ? 'cap' : 'visor',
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
  ctx.fillStyle = isDecoy ? 'rgba(10, 22, 42, 0.90)' : '#0B1326';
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
      transparent: isDecoy,
      opacity: isDecoy ? 0.68 : 1.0,
      emissive: isDecoy ? hoodieCol : new THREE.Color(0x000000),
      emissiveIntensity: isDecoy ? 0.28 : 0,
    }),
  );

  const whiteTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: secondaryCol,
      roughness: 0.62,
      metalness: 0.04,
      transparent: isDecoy,
      opacity: isDecoy ? 0.68 : 1.0,
    }),
  );

  const shortsMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: shortsCol,
      roughness: 0.84,
      metalness: 0.02,
      transparent: isDecoy,
      opacity: isDecoy ? 0.64 : 1.0,
    }),
  );

  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: skinCol,
      roughness: 0.72,
      metalness: 0.0,
      transparent: isDecoy,
      opacity: isDecoy ? 0.65 : 1.0,
    }),
  );

  const headwearMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: headwearCol,
      roughness: 0.52,
      metalness: 0.06,
      transparent: isDecoy,
      opacity: isDecoy ? 0.74 : 1.0,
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
      opacity: isDecoy ? 0.65 : 0.88,
    }),
  );

  const sneakerUpperMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: sneakerCol,
      roughness: 0.45,
      metalness: 0.05,
      transparent: isDecoy,
      opacity: isDecoy ? 0.7 : 1.0,
    }),
  );

  const soleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfffdf7,
      roughness: 0.42,
      metalness: 0.02,
      transparent: isDecoy,
      opacity: isDecoy ? 0.7 : 1.0,
    }),
  );

  const packMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.48,
      metalness: 0.18,
      transparent: isDecoy,
      opacity: isDecoy ? 0.72 : 1.0,
    }),
  );

  const eyeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.18,
      metalness: 0.1,
      transparent: isDecoy,
      opacity: isDecoy ? 0.75 : 1.0,
    }),
  );

  const blushMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff8fab,
      roughness: 0.75,
      metalness: 0.0,
      transparent: true,
      opacity: isDecoy ? 0.45 : 0.78,
    }),
  );

  // 1. Soft Daylight Contact Shadow grounded at y = 0.018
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

  // 2. Chunky Articulated Legs with Athletic Shorts & Cute Sneakers (grounded cleanly at y = 0)
  const buildLeg = (xOffset: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(xOffset, 0.68, 0);

    // Sporty short leg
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

    // Calf + crisp white athletic crew sock
    const calf = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.082, 0.078, 0.16, 10)),
      skinMat,
    );
    calf.position.y = -0.35;
    calf.castShadow = !isDecoy;
    pivot.add(calf);

    const sock = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.086, 0.084, 0.16, 10)),
      soleMat,
    );
    sock.position.y = -0.49;
    pivot.add(sock);

    // Chunky athletic sneaker: white rubber sole + colored upper + rounded toe cap
    const sole = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.22, 0.075, 0.34)),
      soleMat,
    );
    sole.position.set(0, -0.64, -0.05);
    sole.castShadow = !isDecoy;
    pivot.add(sole);

    const sneakerBody = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.2, 0.11, 0.28)),
      sneakerUpperMat,
    );
    sneakerBody.position.set(0, -0.565, -0.04);
    sneakerBody.castShadow = !isDecoy;
    pivot.add(sneakerBody);

    const toeCap = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.098, 10, 8)),
      soleMat,
    );
    toeCap.scale.set(1.0, 0.62, 0.9);
    toeCap.position.set(0, -0.585, -0.16);
    pivot.add(toeCap);

    return pivot;
  };

  const leftLeg = buildLeg(-0.155);
  const rightLeg = buildLeg(0.155);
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

  // 5. Chunky Rounded Arms with Hoodie Sleeves & Sport Gloves
  const buildArm = (xOffset: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(xOffset, 1.32, 0);

    const shoulderCap = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.115, 10, 10)),
      hoodieMat,
    );
    shoulderCap.castShadow = !isDecoy;
    pivot.add(shoulderCap);

    const sleeve = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.095, 0.28, 6, 10)),
      hoodieMat,
    );
    sleeve.position.y = -0.2;
    sleeve.castShadow = !isDecoy;
    pivot.add(sleeve);

    // Crisp white athletic wristband / cuff
    const cuff = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.096, 0.09, 0.07, 10)),
      whiteTrimMat,
    );
    cuff.position.y = -0.37;
    pivot.add(cuff);

    // Cute rounded gloved hand
    const glove = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.095, 10, 10)),
      sneakerUpperMat,
    );
    glove.position.set(0, -0.46, -0.01);
    pivot.add(glove);

    return pivot;
  };

  const leftArm = buildArm(-0.37);
  const rightArm = buildArm(0.37);
  bodyGroup.add(leftArm, rightArm);

  // 6. Cute Rounded Head, Expressive Face & Sports Headwear (Backward Cap OR Athletic Visor)
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.66;
  bodyGroup.add(headGroup);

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
    const hairMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b2f2f,
        roughness: 0.85,
        metalness: 0.0,
        transparent: isDecoy,
        opacity: isDecoy ? 0.65 : 1.0,
      }),
    );
    const hairTop = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.21, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55)),
      hairMat,
    );
    hairTop.position.y = 0.125;
    headGroup.add(hairTop);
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

  const codeCanvas = document.createElement('canvas');
  codeCanvas.width = 512;
  codeCanvas.height = 256;
  drawBackCodeCanvas(codeCanvas, initialCode, accentColor, isDecoy);

  const backPlateTex = new THREE.CanvasTexture(codeCanvas);
  backPlateTex.colorSpace = THREE.SRGBColorSpace;
  backPlateTex.anisotropy = Math.max(1, maxAnisotropy);
  backPlateTex.needsUpdate = true;

  // CRITICAL: THREE.FrontSide on +Z plane so the 5-digit ID tag is ONLY visible from behind!
  const backPlateMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: backPlateTex,
      side: THREE.FrontSide,
      toneMapped: false,
      transparent: true,
      opacity: isDecoy ? 0.94 : 1.0,
    }),
  );

  const backPlateMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.86, 0.44)),
    backPlateMat,
  );
  backPlateMesh.position.set(0, 0.08, 0.335);
  torsoGroup.add(backPlateMesh);

  let currentCode = initialCode;

  return {
    group,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    backPlateMat,
    backPlateTex,
    currentCode,
    accentColor,
    isDecoy,
    updateCode(code: string) {
      if (code === currentCode) return;
      currentCode = code;
      drawBackCodeCanvas(codeCanvas, code, accentColor, isDecoy);
      backPlateTex.needsUpdate = true;
    },
    setWalkCycle(phase: number, speedFactor: number, stunned: boolean, timeSec: number) {
      const moveFactor = Math.min(1, Math.max(0, speedFactor));
      const amp = moveFactor * 0.62;

      // Bouncy athletic stride synced to movement speed
      leftLeg.rotation.x = Math.sin(phase) * amp;
      rightLeg.rotation.x = -Math.sin(phase) * amp;
      leftArm.rotation.x = -Math.sin(phase) * amp * 0.82;
      rightArm.rotation.x = Math.sin(phase) * amp * 0.82;

      // Outward cute playful arm posture
      leftArm.rotation.z = 0.14 + moveFactor * 0.08;
      rightArm.rotation.z = -0.14 - moveFactor * 0.08;

      // Playful vertical stride hop + gentle idle breathing/bouncing
      const walkBounce = Math.abs(Math.sin(phase)) * 0.068 * moveFactor;
      const idleWeight = 1 - moveFactor;
      const idleBreath = (Math.sin(timeSec * 3.4) * 0.5 + 0.5) * 0.032 * idleWeight;
      bodyGroup.position.y = walkBounce + idleBreath;

      // Subtle squash-and-stretch breathing on torso + cheerful head bob
      const breathScale = 1 + Math.sin(timeSec * 3.4) * 0.02 * idleWeight;
      torsoGroup.scale.set(1 / Math.sqrt(breathScale), breathScale, 1 / Math.sqrt(breathScale));
      torsoGroup.rotation.z = Math.sin(phase) * 0.048 * moveFactor;
      headGroup.rotation.z = Math.sin(timeSec * 2.1) * 0.04 * idleWeight - Math.sin(phase) * 0.03 * moveFactor;

      if (stunned) {
        // Playful dizzy wobble when stunned by a decoy trap
        group.rotation.z = Math.sin(timeSec * 38) * 0.095;
      } else {
        group.rotation.z = 0;
      }

      if (isDecoy) {
        // Subtle holographic sports-tag shimmer
        const flicker = 0.64 + Math.sin(timeSec * 13) * 0.08;
        hoodieMat.opacity = flicker;
      }
    },
    dispose() {
      backPlateTex.dispose();
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
