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

let cachedShadowTex: THREE.CanvasTexture | null = null;

function getContactShadowTexture(): THREE.CanvasTexture {
  if (cachedShadowTex) return cachedShadowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.35)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  cachedShadowTex = new THREE.CanvasTexture(canvas);
  cachedShadowTex.colorSpace = THREE.SRGBColorSpace;
  return cachedShadowTex;
}

/**
 * Draws the crisp 512x256 high-contrast glowing holographic 5-digit back plate.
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

  ctx.clearRect(0, 0, w, h);

  // Dark obsidian plate backing
  ctx.fillStyle = isDecoy ? 'rgba(8, 22, 34, 0.9)' : '#060B16';
  ctx.fillRect(8, 8, w - 16, h - 16);

  // Subtle scanlines across the holographic plate
  ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
  for (let y = 14; y < h - 14; y += 8) {
    ctx.fillRect(14, y, w - 28, 2);
  }

  // Glowing outer frame
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  // Inner technical corner ticks
  ctx.fillStyle = accentColor;
  const tick = 22;
  ctx.fillRect(20, 20, tick, 5);
  ctx.fillRect(20, 20, 5, tick);
  ctx.fillRect(w - 20 - tick, 20, tick, 5);
  ctx.fillRect(w - 25, 20, 5, tick);
  ctx.fillRect(20, h - 25, tick, 5);
  ctx.fillRect(20, h - 20 - tick, 5, tick);
  ctx.fillRect(w - 20 - tick, h - 25, tick, 5);
  ctx.fillRect(w - 25, h - 20 - tick, 5, tick);

  // Crisp ultra-legible 5-digit code
  ctx.save();
  ctx.font = '700 116px "JetBrains Mono", ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Controlled neon glow halo
  ctx.shadowColor = accentColor;
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillText(code, w / 2, h / 2 + 8);

  // Second crisp pass for maximum distance readability
  ctx.shadowBlur = 4;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(code, w / 2, h / 2 + 8);
  ctx.restore();
}

/**
 * Builds a composite multi-part low-poly cyber-agent grounded at y = 0.
 * Forward is -Z (directional visor), Back is +Z (single-sided FrontSide glowing 5-digit plate).
 */
export function createAgentAvatar(
  accentColor: string,
  initialCode: string,
  isDecoy: boolean,
  maxAnisotropy: number,
): AgentAvatar {
  const group = new THREE.Group();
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

  const accentHex = new THREE.Color(accentColor);

  // Varied PBR materials (roughness delta >= 0.25 between matte armor & metallic trim)
  const armorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isDecoy ? accentHex.clone().multiplyScalar(0.35) : 0x161f33,
      roughness: 0.68,
      metalness: 0.28,
      transparent: isDecoy,
      opacity: isDecoy ? 0.56 : 1.0,
      emissive: isDecoy ? accentHex : new THREE.Color(0x000000),
      emissiveIntensity: isDecoy ? 0.35 : 0,
    }),
  );

  const jointMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0b101d,
      roughness: 0.82,
      metalness: 0.15,
      transparent: isDecoy,
      opacity: isDecoy ? 0.45 : 1.0,
    }),
  );

  const metalTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.26,
      metalness: 0.85,
      transparent: isDecoy,
      opacity: isDecoy ? 0.55 : 1.0,
    }),
  );

  const neonMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: isDecoy ? 1.5 : 1.9,
      roughness: 0.2,
      metalness: 0.1,
      transparent: isDecoy,
      opacity: isDecoy ? 0.82 : 1.0,
    }),
  );

  const visorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: accentHex,
      emissiveIntensity: 2.3,
      roughness: 0.12,
      metalness: 0.4,
      transparent: isDecoy,
      opacity: isDecoy ? 0.85 : 1.0,
    }),
  );

  // 1. Contact shadow plane grounded at y = 0.015
  if (!isDecoy) {
    const shadowGeo = trackGeo(new THREE.PlaneGeometry(1.15, 1.15));
    const shadowMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: getContactShadowTexture(),
        transparent: true,
        depthWrite: false,
        opacity: 0.65,
      }),
    );
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.y = 0.018;
    group.add(shadowMesh);
  }

  // 2. Articulated Legs (grounded cleanly at y = 0)
  const buildLeg = (xOffset: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(xOffset, 0.74, 0);

    const thigh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.2, 0.42, 0.22)), armorMat);
    thigh.position.y = -0.21;
    thigh.castShadow = !isDecoy;
    pivot.add(thigh);

    const shin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.17, 0.34, 0.2)), jointMat);
    shin.position.set(0, -0.54, 0.01);
    shin.castShadow = !isDecoy;
    pivot.add(shin);

    const boot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.21, 0.12, 0.3)), metalTrimMat);
    boot.position.set(0, -0.68, -0.04);
    pivot.add(boot);

    const shinStrip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.05, 0.22, 0.22)), neonMat);
    shinStrip.position.set(xOffset > 0 ? 0.08 : -0.08, -0.52, 0);
    pivot.add(shinStrip);

    return pivot;
  };

  const leftLeg = buildLeg(-0.16);
  const rightLeg = buildLeg(0.16);
  group.add(leftLeg, rightLeg);

  // 3. Pelvis / Waist Core
  const waist = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.16, 0.28)), jointMat);
  waist.position.y = 0.8;
  group.add(waist);

  // 4. Armored Torso Chestplate (Primary Silhouette)
  const torso = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.58, 0.56, 0.36)), armorMat);
  torso.position.y = 1.15;
  torso.castShadow = !isDecoy;
  torso.receiveShadow = !isDecoy;
  group.add(torso);

  // Front chest V-accent (faces -Z)
  const chestCore = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.12, 0.05)), neonMat);
  chestCore.position.set(0, 1.24, -0.18);
  group.add(chestCore);

  // 5. Angled Shoulder Pauldrons (Secondary Silhouette)
  const pauldronGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.18, 0.36));
  const leftPauldron = new THREE.Mesh(pauldronGeo, metalTrimMat);
  leftPauldron.position.set(-0.37, 1.38, 0);
  leftPauldron.rotation.z = 0.22;
  group.add(leftPauldron);

  const rightPauldron = new THREE.Mesh(pauldronGeo, metalTrimMat);
  rightPauldron.position.set(0.37, 1.38, 0);
  rightPauldron.rotation.z = -0.22;
  group.add(rightPauldron);

  const shoulderTrimGeo = trackGeo(new THREE.BoxGeometry(0.25, 0.04, 0.38));
  const leftShoulderTrim = new THREE.Mesh(shoulderTrimGeo, neonMat);
  leftShoulderTrim.position.set(-0.37, 1.46, 0);
  leftShoulderTrim.rotation.z = 0.22;
  group.add(leftShoulderTrim);

  const rightShoulderTrim = new THREE.Mesh(shoulderTrimGeo, neonMat);
  rightShoulderTrim.position.set(0.37, 1.46, 0);
  rightShoulderTrim.rotation.z = -0.22;
  group.add(rightShoulderTrim);

  // 6. Articulated Arms
  const buildArm = (xOffset: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(xOffset, 1.32, 0);

    const upper = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.15, 0.32, 0.16)), jointMat);
    upper.position.y = -0.16;
    pivot.add(upper);

    const forearm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.3, 0.18)), armorMat);
    forearm.position.set(0, -0.44, -0.02);
    pivot.add(forearm);

    const cuff = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.17, 0.05, 0.19)), neonMat);
    cuff.position.set(0, -0.54, -0.02);
    pivot.add(cuff);

    return pivot;
  };

  const leftArm = buildArm(-0.4);
  const rightArm = buildArm(0.4);
  group.add(leftArm, rightArm);

  // 7. Neck Collar & Helmeted Head with Directional Front Visor (-Z)
  const collar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.18, 0.12, 8)), metalTrimMat);
  collar.position.y = 1.47;
  group.add(collar);

  const head = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.34, 0.34, 0.36)), armorMat);
  head.position.y = 1.68;
  head.castShadow = !isDecoy;
  group.add(head);

  // Sleek helmet crest
  const crest = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.06, 0.34)), neonMat);
  crest.position.set(0, 1.87, 0.02);
  group.add(crest);

  // Directional glowing front visor strictly on the FRONT (-Z)
  const visor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.1, 0.06)), visorMat);
  visor.position.set(0, 1.7, -0.17);
  group.add(visor);

  // 8. Holographic Back Plate Housing & Single-Sided 512x256 Code Plate strictly on the BACK (+Z)
  const backMount = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.68, 0.36, 0.08)), metalTrimMat);
  backMount.position.set(0, 1.24, 0.22);
  group.add(backMount);

  const codeCanvas = document.createElement('canvas');
  codeCanvas.width = 512;
  codeCanvas.height = 256;
  drawBackCodeCanvas(codeCanvas, initialCode, accentColor, isDecoy);

  const backPlateTex = new THREE.CanvasTexture(codeCanvas);
  backPlateTex.colorSpace = THREE.SRGBColorSpace;
  backPlateTex.anisotropy = Math.max(1, maxAnisotropy);
  backPlateTex.needsUpdate = true;

  // CRITICAL: THREE.FrontSide on +Z plane so the 5-digit code is ONLY visible from behind!
  const backPlateMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: backPlateTex,
      side: THREE.FrontSide,
      toneMapped: false,
      transparent: isDecoy,
      opacity: isDecoy ? 0.92 : 1.0,
    }),
  );

  const backPlateMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.84, 0.42)), backPlateMat);
  backPlateMesh.position.set(0, 1.24, 0.275);
  group.add(backPlateMesh);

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
      const amp = Math.min(1, speedFactor) * 0.52;
      leftLeg.rotation.x = Math.sin(phase) * amp;
      rightLeg.rotation.x = -Math.sin(phase) * amp;
      leftArm.rotation.x = -Math.sin(phase) * amp * 0.7;
      rightArm.rotation.x = Math.sin(phase) * amp * 0.7;

      if (stunned) {
        // Subtle jitter when stunned by a decoy trap
        group.rotation.z = Math.sin(timeSec * 42) * 0.08;
      } else {
        group.rotation.z = 0;
      }

      if (isDecoy) {
        // Subtle holographic scan flicker
        const flicker = 0.52 + Math.sin(timeSec * 14) * 0.07;
        armorMat.opacity = flicker;
      }
    },
    dispose() {
      backPlateTex.dispose();
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
