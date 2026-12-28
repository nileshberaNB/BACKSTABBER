import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  evaluatePunchTarget,
  forwardFromRotY,
  hasWallLineOfSight,
  isBackPinnedAgainstBlocker,
  isOccludedBySmoke,
  normalizeAngle,
  resolveArenaCollision,
  resolvePlayerSeparation,
  setActiveArenaMap,
  shortestAngleDelta,
} from '../shared/arena.ts';
import { GAME_CONSTANTS } from '../shared/types.ts';
import type { DecoySnapshot, GameEvent, PlayerSnapshot, RoomSnapshot, SmokeSnapshot } from '../shared/types.ts';
import { SpatialAudioEngine } from './audio.ts';
import type { UiSfxType } from './audio.ts';
import { resolveFootstepBank } from './footsteps.ts';
import { createAgentAvatar, resolveSportsKit } from './avatars.ts';
import type { AgentAvatar } from './avatars.ts';
import { createCustomMapScene, createSportsYardScene } from './maps/index.ts';
import type { ArenaMapId, ArenaMapInstance, CustomMapInstance, GraphicsQuality } from './maps/types.ts';

export type { ArenaMapId, ArenaMapInstance, CustomMapInstance, GraphicsQuality } from './maps/types.ts';
export type { UiSfxType } from './audio.ts';

// Pre-allocated scratch math objects (zero GC in render loop)
const _worldUp = new THREE.Vector3(0, 1, 0);
const _dashForward = new THREE.Vector3();
const _dashRight = new THREE.Vector3();
const _dashDir = new THREE.Vector3();
const _sparkDummy = new THREE.Object3D();

interface RemoteVisual {
  avatar: AgentAvatar;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetRotY: number;
  lastSnapX: number;
  lastSnapZ: number;
  velX: number;
  velZ: number;
  lastSnapPerf: number;
  curX: number;
  curY: number;
  curZ: number;
  curRotY: number;
  smoothSpeed: number;
  smoothVx: number;
  smoothVz: number;
  stepAccum: number;
  stunned: boolean;
  alive: boolean;
}

interface SmokeVisual {
  id: string;
  group: THREE.Group;
  spheres: THREE.Mesh[];
  offsets: THREE.Vector3[];
  baseScales: number[];
  createdAt: number;
  expiresAt: number;
}

interface ConfettiParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  bornAt: number;
  lifeSec: number;
  isStar: boolean;
  flutterPhase: number;
}

interface CloudCluster {
  group: THREE.Group;
  orbitRadius: number;
  angle: number;
  speed: number;
  baseY: number;
  bobOffset: number;
}

interface RedZoneSpark {
  angle: number;
  radius: number;
  speed: number;
  phase: number;
  scale: number;
}

export interface EngineCallbacks {
  onSendMove: (x: number, y: number, z: number, rotY: number) => void;
  onAutoRunChange: (enabled: boolean) => void;
  onPointerLockChange: (locked: boolean) => void;
  onRearDangerChange: (intensity: number) => void;
  onDashTrigger: () => void;
  onDecoyTrigger: () => void;
  onSmokeTrigger: () => void;
  onPunchTrigger?: (targetId: string) => void;
  onPunchPromptChange?: (visible: boolean) => void;
  onDigitTyped: (digit: string) => void;
  onBackspace: () => void;
  onMuteToggle: () => void;
  onCameraLook?: (deltaRad: number) => void;
  getMouseSensitivity?: () => number;
  onWebglContextChange?: (lost: boolean) => void;
  initialNightMode?: boolean;
  initialMapId?: ArenaMapId;
  initialGraphicsQuality?: GraphicsQuality;
  initialUiSfxEnabled?: boolean;
}

function detectSoftwareGl(): boolean {
  const probe = document.createElement('canvas');
  const gl = probe.getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

/**
 * Clean sunny park daytime sky dome gradient: crisp azure zenith into bright pastel sky-blue
 * and a soft park-green-tinted horizon.
 */
function createSkyDomeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#1565D8');
  grad.addColorStop(0.25, '#3E9CF5');
  grad.addColorStop(0.44, '#9BD5FF');
  grad.addColorStop(0.52, '#FBE5C2');
  grad.addColorStop(0.6, '#A8DFB5');
  grad.addColorStop(1.0, '#72C680');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Warm golden-afternoon sun glow disc in the crisp blue sky
  const sunGrad = ctx.createRadialGradient(240, 165, 12, 240, 165, 175);
  sunGrad.addColorStop(0.0, 'rgba(255, 252, 232, 0.95)');
  sunGrad.addColorStop(0.24, 'rgba(255, 244, 200, 0.54)');
  sunGrad.addColorStop(0.6, 'rgba(255, 242, 208, 0.14)');
  sunGrad.addColorStop(1.0, 'rgba(255, 242, 208, 0)');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(0, 0, 1024, 512);

  // Soft white wispy clouds along the distant horizon
  ctx.fillStyle = 'rgba(255, 255, 255, 0.30)';
  for (let i = 0; i < 16; i++) {
    const cx = (i * 67 + 40) % 1024;
    const cy = 224 + Math.sin(i * 1.9) * 24;
    const rx = 56 + (i % 4) * 22;
    const ry = 11 + (i % 3) * 5;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Warm golden-hour desert sky dome gradient for Sunken Oasis:
 * clear cerulean zenith (#5f9cd4) transitioning into sunlit cream-gold (#f9e5c2) horizon.
 */
function createDesertSkyDomeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#2a6ec2');
  grad.addColorStop(0.28, '#4a93d6');
  grad.addColorStop(0.41, '#84bee4');
  grad.addColorStop(0.48, '#f0d8b2');
  grad.addColorStop(0.52, '#fae7c6');
  grad.addColorStop(0.62, '#e6c58e');
  grad.addColorStop(1.0, '#d5ac6e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  const sunGrad = ctx.createRadialGradient(260, 194, 14, 260, 194, 200);
  sunGrad.addColorStop(0.0, 'rgba(255, 251, 228, 0.94)');
  sunGrad.addColorStop(0.28, 'rgba(255, 234, 178, 0.46)');
  sunGrad.addColorStop(0.68, 'rgba(253, 218, 152, 0.12)');
  sunGrad.addColorStop(1.0, 'rgba(253, 218, 152, 0)');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(0, 0, 1024, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Deep midnight-navy stadium night sky dome gradient (#040a1a zenith to #13264d horizon)
 * with faint curved twilight bands near the horizon.
 */
function createNightSkyDomeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#050b1c');
  grad.addColorStop(0.24, '#08132d');
  grad.addColorStop(0.42, '#0e1f45');
  grad.addColorStop(0.5, '#14264f');
  grad.addColorStop(0.58, '#102042');
  grad.addColorStop(0.72, '#0a142c');
  grad.addColorStop(1.0, '#050b1c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Faint curved twilight atmospheric ribbons near the horizon
  const drawTwilightBand = (baseY: number, amp: number, thickness: number, alpha: number, hex: string) => {
    ctx.save();
    ctx.beginPath();
    for (let x = 0; x <= 1024; x += 32) {
      const t = (x / 1024) * Math.PI * 2;
      const y = baseY + Math.sin(t * 2 + baseY * 0.05) * amp;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = hex;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = thickness;
    ctx.lineCap = 'round';
    ctx.filter = 'blur(9px)';
    ctx.stroke();
    ctx.restore();
  };

  drawTwilightBand(228, 11, 24, 0.16, '#2a4888');
  drawTwilightBand(246, 8, 16, 0.18, '#3a5ea6');
  drawTwilightBand(210, 13, 20, 0.11, '#20386e');

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Reusable lightweight radial-gradient warm golden glow halo texture (#ffd98a -> transparent)
 * for additive THREE.Sprite halos on floodlights, moon, string bulbs, and subtle dots.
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
 * Delicate 4-point sparkle star texture (#fff6d6) for subtle night-sky accent stars.
 */
function createSparkleStarTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  const core = ctx.createRadialGradient(64, 64, 1, 64, 64, 26);
  core.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  core.addColorStop(0.35, 'rgba(255, 246, 214, 0.62)');
  core.addColorStop(1.0, 'rgba(255, 246, 214, 0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, 128, 128);

  ctx.fillStyle = '#fff7d6';
  ctx.beginPath();
  ctx.moveTo(64, 14);
  ctx.quadraticCurveTo(67, 59, 114, 64);
  ctx.quadraticCurveTo(67, 69, 64, 114);
  ctx.quadraticCurveTo(61, 69, 14, 64);
  ctx.quadraticCurveTo(61, 59, 64, 14);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Vertical fade alpha texture with subtle playful horizontal pulse bands for the Red Zone cylinder.
 */
function createVerticalFadeAlphaTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#000000');
  grad.addColorStop(0.25, '#3b3b3b');
  grad.addColorStop(0.65, '#b8b8b8');
  grad.addColorStop(0.9, '#ffffff');
  grad.addColorStop(1.0, '#ffffff');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 256);

  // Subtle glowing horizontal data bands rising up the hollow cylinder
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  for (let y = 32; y < 244; y += 26) {
    ctx.fillRect(0, y, 32, 5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Creates a chunky 3D 5-point star geometry for celebratory elimination explosions.
 */
function createCelebrationStarGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const outerR = 0.16;
  const innerR = 0.072;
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
    depth: 0.045,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.012,
    bevelSegments: 1,
  });
  geo.center();
  return geo;
}

export class BackstabberEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  readonly audio: SpatialAudioEngine;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private viewmodelScene: THREE.Scene;
  private viewmodelCamera: THREE.PerspectiveCamera;
  private vmHemiLight!: THREE.HemisphereLight;
  private vmSunLight!: THREE.DirectionalLight;
  private vmBounceFill!: THREE.DirectionalLight;
  private maxAnisotropy: number;

  // Lightweight Multi-Map Plugin Slot state
  private activeMapId: ArenaMapId = 'sports_yard';
  private sportsYardGroup = new THREE.Group();
  private sportsYardMap: ArenaMapInstance | null = null;
  private customMap: CustomMapInstance | null = null;
  private currentNightMode = false;
  private graphicsQuality: GraphicsQuality = 'high';

  // Lifecycle & loop
  private disposed = false;
  private frameId = 0;
  private lastFrameTime = performance.now();
  private lastMoveEmitAt = 0;
  private perfFrameCount = 0;
  private perfLastLogMs = performance.now();
  private perfLogEnabled = true;
  private togglePerfLog = (): boolean => {
    this.perfLogEnabled = !this.perfLogEnabled;
    return this.perfLogEnabled;
  };

  // Game mode & state
  private activePlaying = false;
  private localPlayerId: string | null = null;
  private latestSnapshot: RoomSnapshot | null = null;
  private serverTimeOffsetMs = 0;
  private hasServerClockSync = false;
  private autoRun = false;
  private pointerLocked = false;
  private orbitAngle = 0;

  private getServerNow(): number {
    return Date.now() + this.serverTimeOffsetMs;
  }

  // Local first-person kinematics
  private localX = 0;
  private localZ = 18;
  private localYaw = 0;
  private localPitch = 0;
  private localAlive = true;
  private localStunnedUntil = 0;
  private localWalkBob = 0;
  private localWalkBobWeight = 0;
  private localStepAccum = 0;
  private currentFov = 75;
  private currentRoll = 0;

  // Dash burst state
  private dashEndTime = 0;
  private dashDirX = 0;
  private dashDirZ = 0;

  // Contextual side-flank "Punch to displace" state & local knockback arc
  private localPunchReadyAt = 0;
  private activePunchTargetId: string | null = null;
  private activePunchHookHand: -1 | 1 = 1;
  private lastReportedPunchVisible = false;
  private punchGesture = 0;
  private punchHandSide: -1 | 1 = 1;
  private lastPunchSwingPerf = 0;
  private knockbackStartPerf = 0;
  private knockbackEndPerf = 0;
  private knockbackDirX = 0;
  private knockbackDirZ = 0;

  // Input keys
  private keys = new Set<string>();

  // Visual pools
  private remotePlayers: Map<string, RemoteVisual> = new Map();
  private remoteDecoys: Map<string, RemoteVisual> = new Map();
  private smokeVisuals: Map<string, SmokeVisual> = new Map();
  private confettiParticles: ConfettiParticle[] = [];
  private sharedConfettiGeo: THREE.PlaneGeometry;
  private sharedStarGeo: THREE.ExtrudeGeometry;
  private sharedSmokeGeo: THREE.SphereGeometry;
  private sharedSmokeLowGeo: THREE.SphereGeometry;
  private smokePaletteMats: THREE.MeshStandardMaterial[] = [];
  private smokeLowPaletteMats: THREE.MeshLambertMaterial[] = [];
  private arenaDisposables: Array<{ dispose: () => void }> = [];

  // Animated global sky accents
  private clouds: CloudCluster[] = [];
  private sportsYardCloudsGroup = new THREE.Group();
  private lowCloudMat: THREE.MeshLambertMaterial | null = null;
  private lowCloudsInstanced: THREE.InstancedMesh | null = null;

  // Global Day / Night sky & celestial references
  private envMapTex!: THREE.Texture;
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private bounceFill!: THREE.DirectionalLight;
  private daySkyTex!: THREE.CanvasTexture;
  private oasisDaySkyTex!: THREE.CanvasTexture;
  private nightSkyTex!: THREE.CanvasTexture;
  private skyMat!: THREE.MeshBasicMaterial;
  private skyDomeMesh!: THREE.Mesh;
  private lowSkyMat: THREE.ShaderMaterial | null = null;
  private lowSkyDomeMesh: THREE.Mesh | null = null;
  private cloudMat!: THREE.MeshStandardMaterial;
  private nightSkyGroup: THREE.Group | null = null;
  private nightStarsPrimaryMat: THREE.PointsMaterial | null = null;
  private nightStarsSecondaryMat: THREE.PointsMaterial | null = null;
  private nightStarsSparkleMat: THREE.PointsMaterial | null = null;
  private redZoneNightLight: THREE.PointLight | null = null;

  // First-person gloved viewmodel & comic dash lines (attached to camera)
  private viewmodelGroup: THREE.Group | null = null;
  private leftHandGroup: THREE.Group | null = null;
  private rightHandGroup: THREE.Group | null = null;
  private fpSleeveMat!: THREE.MeshStandardMaterial;
  private fpSleeveLow!: THREE.MeshLambertMaterial;
  private fpGloveLow!: THREE.MeshLambertMaterial;
  private fpGloveMat!: THREE.MeshStandardMaterial;
  private fpColorKey = '';
  private dashGesture = 0;
  private hackGestureLeft = 0;
  private hackGestureRight = 0;
  private hackGestureSide = false;
  private cheerGesture = 0;
  private handSwayX = 0;
  private handSwayY = 0;
  private smoothHandWalk = 0;
  private handPhase = 0;
  private handLagX = 0;
  private handLagY = 0;
  private smoothHandStrafe = 0;
  private dashLinesGroup: THREE.Group | null = null;
  private dashLineMats: THREE.MeshBasicMaterial[] = [];
  private dashLineIntensity = 0;

  // Rear danger tracking
  private lastReportedDanger = -1;

  // Timed anti-camping Red Zone marker at (0, 0)
  private sceneReady = false;
  private redZoneBeamAlphaTex: THREE.Texture | null = null;
  private redZoneGroup: THREE.Group | null = null;
  private redZoneOuterRingMat: THREE.MeshBasicMaterial | null = null;
  private redZoneInnerRingMat: THREE.MeshBasicMaterial | null = null;
  private redZoneBeamMat: THREE.MeshBasicMaterial | null = null;
  private redZoneBeamMesh: THREE.Mesh | null = null;
  private redZoneSparksMesh: THREE.InstancedMesh | null = null;
  private redZoneSparksMat: THREE.MeshBasicMaterial | null = null;
  private redZoneSparks: RedZoneSpark[] = [];
  private redZoneLocalSafe = false;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.audio = new SpatialAudioEngine();
    this.audio.setUiSfxEnabled(callbacks.initialUiSfxEnabled ?? true);

    const initialQuality = callbacks.initialGraphicsQuality ?? 'high';
    this.isSoftwareGl = detectSoftwareGl();
    this.renderer = new THREE.WebGLRenderer({
      antialias: initialQuality === 'low' ? false : !this.isSoftwareGl,
      powerPreference: initialQuality === 'low' ? 'default' : 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping =
      initialQuality === 'low' ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.setPixelRatio(
      initialQuality === 'low'
        ? Math.min(window.devicePixelRatio || 1, 0.72)
        : initialQuality === 'medium' || this.isSoftwareGl
          ? 1
          : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.shadowMap.enabled = initialQuality === 'high' && !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.autoClear = false;
    this.renderer.info.autoReset = false;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    this.maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();

    const canvas = this.renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    container.appendChild(canvas);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x4aa3f0);
    this.scene.fog = new THREE.FogExp2(0xdceeff, 0.0065);

    const initialAspect =
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(
      75,
      initialAspect,
      0.08,
      initialQuality === 'low' ? 220 : 260,
    );
    this.camera.rotation.order = 'YXZ';
    // Add camera to scene so attached dash speed lines render
    this.scene.add(this.camera);

    // Dedicated overlay scene & camera for first-person hands so arms/gloves never clip into walls
    this.viewmodelScene = new THREE.Scene();
    this.viewmodelCamera = new THREE.PerspectiveCamera(75, initialAspect, 0.04, 4);
    this.viewmodelCamera.rotation.order = 'YXZ';
    this.viewmodelScene.add(this.viewmodelCamera);

    // Mandatory studio environment map for clean highlights on visors, gloves, and stadium metal
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.envMapTex = envTex;
    this.scene.environment = initialQuality === 'low' ? null : envTex;
    this.scene.environmentIntensity = 0.22;
    this.viewmodelScene.environment = this.scene.environment;
    this.viewmodelScene.environmentIntensity = this.scene.environmentIntensity;
    this.arenaDisposables.push(envTex);
    pmrem.dispose();

    // Shared geometries/materials for celebratory confetti/stars & puffy pastel bubble smoke
    this.sharedConfettiGeo = new THREE.PlaneGeometry(0.18, 0.11);
    this.sharedStarGeo = createCelebrationStarGeometry();
    this.sharedSmokeGeo = new THREE.SphereGeometry(1.18, 16, 14);
    this.sharedSmokeLowGeo = new THREE.SphereGeometry(1.18, 12, 10);
    const smokeColors = [0xfbcfe8, 0xf9a8d4, 0xfff7ed, 0xfde2e4];
    for (const hex of smokeColors) {
      const mat = new THREE.MeshStandardMaterial({
        color: hex,
        emissive: hex,
        emissiveIntensity: 0.22,
        roughness: 0.92,
        metalness: 0.0,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      });
      this.smokePaletteMats.push(mat);

      const lowMat = new THREE.MeshLambertMaterial({
        color: hex,
        emissive: hex,
        emissiveIntensity: 0.2,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      });
      this.smokeLowPaletteMats.push(lowMat);
    }

    this.buildLighting();
    this.buildSkyAndClouds();
    this.buildNightSkyCelestials();
    this.sportsYardMap = createSportsYardScene({
      maxAnisotropy: this.maxAnisotropy,
      isSoftwareGl: this.isSoftwareGl,
    });
    this.sportsYardGroup.add(this.sportsYardMap.root);
    this.scene.add(this.sportsYardGroup);
    if (callbacks.initialMapId && callbacks.initialMapId !== 'sports_yard') {
      this.loadMap(callbacks.initialMapId);
    } else {
      setActiveArenaMap('sports_yard');
    }
    this.audio.setActiveMap(this.activeMapId);
    this.buildRedZoneMarker();
    this.buildFirstPersonViewmodel();
    this.buildDashSpeedLines();
    this.setNightMode(callbacks.initialNightMode ?? this.currentNightMode);
    if (initialQuality !== 'high') {
      this.setGraphicsQuality(initialQuality);
    }

    if (!this.isSoftwareGl) {
      if (this.redZoneBeamAlphaTex) this.renderer.initTexture(this.redZoneBeamAlphaTex);
      this.renderer.compile(this.viewmodelScene, this.viewmodelCamera);
    }
    this.precompileScene();
    this.sceneReady = true;

    this.bindEvents();
    this.lastFrameTime = performance.now();
    this.perfLastLogMs = this.lastFrameTime;
    (window as unknown as { __togglePerfLog?: () => boolean }).__togglePerfLog = this.togglePerfLog;
    this.tick();
  }

  private precompileScene(): void {
    if (this.isSoftwareGl || this.activePlaying) return;
    const marker = this.redZoneGroup;
    const hidden = marker && !marker.visible;
    if (hidden) marker.visible = true;
    try {
      this.renderer.compile(this.scene, this.camera);
      // compile() prepares materials only. Upload geometry and instance buffers
      // once, before the first lobby frame clears the canvas.
      if (!this.sceneReady) this.renderer.render(this.scene, this.camera);
    } finally {
      if (hidden) marker.visible = false;
    }
  }

  public isUsingSoftwareGl(): boolean {
    return this.isSoftwareGl;
  }

  public getGraphicsQuality(): GraphicsQuality {
    return this.graphicsQuality;
  }

  /**
   * Switches between High (full resolution + shadows), Mid (1x DPR + no shadows),
   * and Low (potato-PC mode: stripped scenery, Lambert mats, zero lights/fog/env).
   */
  public setGraphicsQuality(quality: GraphicsQuality): void {
    this.graphicsQuality = quality;
    const isLow = quality === 'low';
    const prevShadowEnabled = this.renderer.shadowMap.enabled;

    if (quality === 'high') {
      this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    } else if (quality === 'medium') {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
    } else {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 0.72));
      this.renderer.shadowMap.enabled = false;
    }
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.toneMapping = isLow ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    this.scene.environment = isLow ? null : this.envMapTex;
    this.viewmodelScene.environment = this.scene.environment;

    const targetFar = isLow ? 220 : 260;
    if (this.camera.far !== targetFar) {
      this.camera.far = targetFar;
      this.camera.updateProjectionMatrix();
    }

    if (this.renderer.shadowMap.enabled !== prevShadowEnabled) {
      this.scene.traverse((obj) => {
        if ('material' in obj && obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const mat of mats) {
            if (mat && typeof mat === 'object' && 'needsUpdate' in mat) {
              (mat as THREE.Material).needsUpdate = true;
            }
          }
        }
      });
      this.viewmodelScene.traverse((obj) => {
        if ('material' in obj && obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const mat of mats) {
            if (mat && typeof mat === 'object' && 'needsUpdate' in mat) {
              (mat as THREE.Material).needsUpdate = true;
            }
          }
        }
      });
    }

    this.setHandQuality(isLow);
    for (const vis of this.remotePlayers.values()) {
      vis.avatar.setLowGraphicsMode?.(isLow);
    }
    for (const vis of this.remoteDecoys.values()) {
      vis.avatar.setLowGraphicsMode?.(isLow);
    }

    this.handleResize();
    if (this.activeMapId === 'sports_yard') {
      this.sportsYardMap?.setGraphicsTier?.(quality);
    }
    this.customMap?.setGraphicsTier?.(quality);
    this.setNightMode(this.currentNightMode);
  }

  /**
   * Swaps between the built-in Sports Yard map and any custom plugin map,
   * disposing the previous custom map's GPU resources and syncing Day/Night state.
   */
  public loadMap(mapId: ArenaMapId): void {
    setActiveArenaMap(mapId);
    this.audio.setActiveMap(mapId);
    if (this.activeMapId === mapId) return;

    if (this.customMap) {
      this.scene.remove(this.customMap.root);
      this.customMap.dispose();
      this.customMap = null;
    }

    this.activeMapId = mapId;

    if (mapId === 'sports_yard') {
      this.sportsYardGroup.visible = true;
      this.sportsYardMap?.setNightMode(this.currentNightMode);
      this.sportsYardMap?.setGraphicsTier?.(this.graphicsQuality);
      this.setNightMode(this.currentNightMode);
      return;
    }

    this.sportsYardGroup.visible = false;
    this.sportsYardMap?.setNightMode(false);
    const nextMap = createCustomMapScene(mapId, {
      maxAnisotropy: this.maxAnisotropy,
      isSoftwareGl: this.isSoftwareGl,
    });
    this.customMap = nextMap;
    if (nextMap) {
      this.scene.add(nextMap.root);
      nextMap.setGraphicsTier?.(this.graphicsQuality);
    }
    this.setNightMode(this.currentNightMode);
  }

  private buildLighting(): void {
    // Low-wash golden-afternoon hemisphere with cool deep shadow bounce
    const hemi = new THREE.HemisphereLight(0xfff1dc, 0x3b5984, 0.42);
    hemi.position.set(0, 50, 0);
    this.scene.add(hemi);
    this.hemiLight = hemi;

    // Punchy low-angle golden-afternoon sunlight casting long, crisp diagonal shadows
    const sunLight = new THREE.DirectionalLight(0xffdda6, 2.2);
    sunLight.position.set(38, 19, 24);
    if (!this.isSoftwareGl) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(2048, 2048);
      sunLight.shadow.camera.near = 4;
      sunLight.shadow.camera.far = 95;
      sunLight.shadow.camera.left = -28;
      sunLight.shadow.camera.right = 28;
      sunLight.shadow.camera.top = 28;
      sunLight.shadow.camera.bottom = -28;
      sunLight.shadow.radius = 2.2;
      sunLight.shadow.bias = -0.0004;
      sunLight.shadow.normalBias = 0.025;
    }
    this.scene.add(sunLight);
    this.sunLight = sunLight;

    // Subtle cool sky fill light from opposite angle for deep warm/cool wall contrast
    const bounceFill = new THREE.DirectionalLight(0x8ec5ff, 0.12);
    bounceFill.position.set(-24, 14, -20);
    this.scene.add(bounceFill);
    this.bounceFill = bounceFill;

    // Matching light rig in the viewmodel overlay scene (zero shadow-map overhead)
    const vmHemi = new THREE.HemisphereLight(0xfff1dc, 0x3b5984, 0.42);
    vmHemi.position.set(0, 50, 0);
    this.viewmodelScene.add(vmHemi);
    this.vmHemiLight = vmHemi;

    const vmSun = new THREE.DirectionalLight(0xffdda6, 2.2);
    vmSun.position.set(38, 19, 24);
    this.viewmodelScene.add(vmSun);
    this.vmSunLight = vmSun;

    const vmBounce = new THREE.DirectionalLight(0x8ec5ff, 0.12);
    vmBounce.position.set(-24, 14, -20);
    this.viewmodelScene.add(vmBounce);
    this.vmBounceFill = vmBounce;
  }

  private buildSkyAndClouds(): void {
    // Vast bright blue sky dome (with swap-ready midnight night dome & desert oasis textures)
    this.daySkyTex = createSkyDomeTexture();
    this.oasisDaySkyTex = createDesertSkyDomeTexture();
    this.nightSkyTex = createNightSkyDomeTexture();
    const skyGeo = new THREE.SphereGeometry(195, 32, 20);
    this.skyMat = new THREE.MeshBasicMaterial({
      map: this.daySkyTex,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    const skyDome = new THREE.Mesh(skyGeo, this.skyMat);
    skyDome.renderOrder = -10;
    skyDome.visible = this.graphicsQuality !== 'low';
    this.skyDomeMesh = skyDome;
    this.scene.add(skyDome);
    this.arenaDisposables.push(this.daySkyTex, this.oasisDaySkyTex, this.nightSkyTex, skyGeo, this.skyMat);

    // 1-draw-call zero-texture gradient sky dome exclusively for Low mode
    const lowSkyGeo = new THREE.SphereGeometry(1, 14, 10);
    const lowSkyMat = new THREE.ShaderMaterial({
      uniforms: {
        topColor: { value: new THREE.Color(0x328be6) },
        midColor: { value: new THREE.Color(0x7ac3f7) },
        bottomColor: { value: new THREE.Color(0xe2f2ff) },
      },
      vertexShader: `
        varying float vHeight;
        void main() {
          vHeight = position.y;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 bottomColor;
        varying float vHeight;
        void main() {
          float h = clamp(vHeight, 0.0, 1.0);
          vec3 col = h < 0.34
            ? mix(bottomColor, midColor, smoothstep(0.0, 0.34, h))
            : mix(midColor, topColor, smoothstep(0.34, 1.0, h));
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    const lowSkyDome = new THREE.Mesh(lowSkyGeo, lowSkyMat);
    lowSkyDome.scale.setScalar(195);
    lowSkyDome.renderOrder = -10;
    lowSkyDome.frustumCulled = false;
    lowSkyDome.visible = this.graphicsQuality === 'low';
    this.lowSkyMat = lowSkyMat;
    this.lowSkyDomeMesh = lowSkyDome;
    this.scene.add(lowSkyDome);
    this.arenaDisposables.push(lowSkyGeo, lowSkyMat);

    // Soft puffy rounded cartoon clouds exclusively for Sports Yard
    this.scene.add(this.sportsYardCloudsGroup);
    this.cloudMat = new THREE.MeshStandardMaterial({
      color: 0xfffaf2,
      emissive: 0xfff3de,
      emissiveIntensity: 0.14,
      roughness: 0.95,
      metalness: 0.0,
      flatShading: false,
      fog: false,
    });
    const cloudMat = this.cloudMat;
    const puffGeo = new THREE.SphereGeometry(1, 14, 12);
    this.arenaDisposables.push(cloudMat, puffGeo);

    const puffLayouts: Array<[number, number, number, number, number, number]> = [
      [0, 0.3, 0, 2.7, 2.0, 2.3],
      [2.2, -0.1, 0.25, 2.1, 1.55, 1.85],
      [-2.1, -0.1, -0.25, 2.2, 1.65, 1.9],
      [0.95, 0.95, -0.3, 1.65, 1.4, 1.5],
      [-0.95, 0.85, 0.3, 1.6, 1.35, 1.45],
    ];

    const cloudCount = 10;
    for (let i = 0; i < cloudCount; i++) {
      const cluster = new THREE.Group();
      const angle = (i / cloudCount) * Math.PI * 2 + 0.18;
      const orbitRadius = 60 + (i % 3) * 14;
      const baseY = 22 + (i % 4) * 4;
      const scale = 1.05 + (i % 3) * 0.25;

      for (const [px, py, pz, sx, sy, sz] of puffLayouts) {
        const puff = new THREE.Mesh(puffGeo, cloudMat);
        puff.position.set(px, py, pz);
        puff.scale.set(sx, sy, sz);
        cluster.add(puff);
      }

      cluster.scale.setScalar(scale);
      cluster.position.set(Math.cos(angle) * orbitRadius, baseY, Math.sin(angle) * orbitRadius);
      cluster.rotation.y = -angle + Math.PI / 2;
      this.sportsYardCloudsGroup.add(cluster);

      this.clouds.push({
        group: cluster,
        orbitRadius,
        angle,
        speed: 0.008 + (i % 3) * 0.003,
        baseY,
        bobOffset: i * 1.15,
      });
    }

    // 1-draw-call static InstancedMesh stylized clouds for Sports Yard Low mode (6 clouds x 3 puffs = 18 instances)
    const lowCloudGeo = new THREE.IcosahedronGeometry(1, 1);
    const lowCloudMat = new THREE.MeshLambertMaterial({
      color: 0xfffaf2,
      emissive: 0xfff3de,
      emissiveIntensity: 0.24,
      fog: false,
    });
    const lowPuffLayouts: Array<[number, number, number, number, number, number]> = [
      [0, 0.3, 0, 2.8, 2.0, 2.3],
      [2.25, -0.1, 0.2, 2.15, 1.55, 1.85],
      [-2.15, -0.1, -0.2, 2.25, 1.65, 1.9],
    ];
    const lowCloudCount = 6;
    const lowCloudsInst = new THREE.InstancedMesh(
      lowCloudGeo,
      lowCloudMat,
      lowCloudCount * lowPuffLayouts.length,
    );
    const cloudDummy = new THREE.Object3D();
    const puffDummy = new THREE.Object3D();
    const composedMatrix = new THREE.Matrix4();
    let instIdx = 0;
    for (let i = 0; i < lowCloudCount; i++) {
      const angle = (i / lowCloudCount) * Math.PI * 2 + 0.22;
      const orbitRadius = 64 + (i % 2) * 14;
      const baseY = 23 + (i % 3) * 3.5;
      const scale = 1.15 + (i % 2) * 0.22;
      cloudDummy.position.set(Math.cos(angle) * orbitRadius, baseY, Math.sin(angle) * orbitRadius);
      cloudDummy.rotation.set(0, -angle + Math.PI / 2, 0);
      cloudDummy.scale.setScalar(scale);
      cloudDummy.updateMatrix();
      for (const [px, py, pz, sx, sy, sz] of lowPuffLayouts) {
        puffDummy.position.set(px, py, pz);
        puffDummy.rotation.set(0, 0, 0);
        puffDummy.scale.set(sx, sy, sz);
        puffDummy.updateMatrix();
        composedMatrix.multiplyMatrices(cloudDummy.matrix, puffDummy.matrix);
        lowCloudsInst.setMatrixAt(instIdx++, composedMatrix);
      }
    }
    lowCloudsInst.instanceMatrix.needsUpdate = true;
    lowCloudsInst.computeBoundingSphere();
    lowCloudsInst.matrixAutoUpdate = false;
    lowCloudsInst.frustumCulled = false;
    lowCloudsInst.visible = this.graphicsQuality === 'low' && this.activeMapId === 'sports_yard';
    this.lowCloudMat = lowCloudMat;
    this.lowCloudsInstanced = lowCloudsInst;
    this.scene.add(lowCloudsInst);
    this.arenaDisposables.push(lowCloudGeo, lowCloudMat);
  }

  /**
   * Builds global night-sky celestial objects (prominent pale-gold crescent moon + clean starfield)
   * shared across arena maps and toggled cleanly with Night Mode.
   */
  private buildNightSkyCelestials(): void {
    const nightSkyGroup = new THREE.Group();
    nightSkyGroup.visible = false;

    const softGlowTex = createSoftGlowHaloTexture();
    const sparkleStarTex = createSparkleStarTexture();
    this.arenaDisposables.push(softGlowTex, sparkleStarTex);

    // 1. Prominent Glowing Pale-Gold Crescent Moon (#fff2a6) high above far horizon
    const outerR = 7.6;
    const innerR = 6.2;
    const innerDx = 3.5;
    const ix = (outerR * outerR - innerR * innerR + innerDx * innerDx) / (2 * innerDx);
    const iy = Math.sqrt(Math.max(0.01, outerR * outerR - ix * ix));
    const outerTipAngle = Math.atan2(iy, ix);
    const innerBottomAngle = Math.atan2(-iy, ix - innerDx);
    const innerTopAngle = Math.atan2(iy, ix - innerDx);

    const crescentShape = new THREE.Shape();
    crescentShape.absarc(0, 0, outerR, outerTipAngle, Math.PI * 2 - outerTipAngle, false);
    crescentShape.absarc(innerDx, 0, innerR, innerBottomAngle, innerTopAngle, true);
    crescentShape.closePath();

    const moonGeo = new THREE.ExtrudeGeometry(crescentShape, {
      depth: 0.85,
      bevelEnabled: true,
      bevelThickness: 0.28,
      bevelSize: 0.2,
      bevelSegments: 2,
    });
    moonGeo.center();

    const moonMat = new THREE.MeshStandardMaterial({
      color: 0xfff1a8,
      emissive: 0xfff1a8,
      emissiveIntensity: 1.55,
      roughness: 0.28,
      metalness: 0.0,
      fog: false,
      toneMapped: false,
    });
    const moonMesh = new THREE.Mesh(moonGeo, moonMat);
    moonMesh.rotation.z = 0.42;

    const moonHaloMat = new THREE.SpriteMaterial({
      map: softGlowTex,
      color: 0xffe49c,
      transparent: true,
      opacity: 0.74,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    });
    const moonHaloSprite = new THREE.Sprite(moonHaloMat);
    moonHaloSprite.scale.set(38, 38, 1);
    moonHaloSprite.position.set(0, 0, -1.6);

    const moonHolder = new THREE.Group();
    moonHolder.add(moonMesh, moonHaloSprite);
    moonHolder.position.set(30, 38, -78);
    moonHolder.lookAt(0, 8, 0);
    nightSkyGroup.add(moonHolder);
    this.arenaDisposables.push(moonGeo, moonMat, moonHaloMat);

    // 2. Clean, Uncluttered Starfield: subtle tiny dots + delicate 4-point sparkle stars
    const buildStarLayer = (
      count: number,
      seedOffset: number,
      size: number,
      baseOpacity: number,
      mapTex: THREE.Texture,
      paletteHex: number[],
    ) => {
      const positions = new Float32Array(count * 3);
      const colors = new Float32Array(count * 3);
      const palette = paletteHex.map((hex) => new THREE.Color(hex));
      for (let i = 0; i < count; i++) {
        const u = ((i + seedOffset) * 0.61803398875) % 1;
        const v = (i + 0.5) / count;
        const theta = u * Math.PI * 2;
        const phi = Math.acos(0.2 + v * 0.78);
        const radius = 146 + ((i * 29) % 28);
        positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
        positions[i * 3 + 1] = radius * Math.cos(phi);
        positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);

        const col = palette[(i + seedOffset) % palette.length];
        colors[i * 3] = col.r;
        colors[i * 3 + 1] = col.g;
        colors[i * 3 + 2] = col.b;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      const mat = new THREE.PointsMaterial({
        size,
        map: mapTex,
        vertexColors: true,
        transparent: true,
        opacity: baseOpacity,
        depthWrite: false,
        fog: false,
        toneMapped: false,
        blending: THREE.AdditiveBlending,
      });
      const points = new THREE.Points(geo, mat);
      points.frustumCulled = false;
      nightSkyGroup.add(points);
      this.arenaDisposables.push(geo, mat);
      return mat;
    };

    this.nightStarsPrimaryMat = buildStarLayer(180, 19, 2.2, 0.92, softGlowTex, [0xffffff, 0xdceaff, 0xfff6d6]);
    this.nightStarsSecondaryMat = buildStarLayer(120, 83, 1.5, 0.78, softGlowTex, [0xffffff, 0xcbdfff]);
    this.nightStarsSparkleMat = buildStarLayer(68, 151, 5.6, 0.98, sparkleStarTex, [0xffffff, 0xfff6d6]);

    this.scene.add(nightSkyGroup);
    this.nightSkyGroup = nightSkyGroup;
  }

  /**
   * Cleanly toggles global sky/lighting and forwards Night Mode to the active map
   * without touching any gameplay state or hitboxes.
   */
  setNightMode(enabled: boolean): void {
    this.currentNightMode = enabled;
    const isOasis = this.activeMapId === 'sunken_oasis';
    const isLow = this.graphicsQuality === 'low';

    // Lock puffy spherical clouds strictly to Sports Yard (1-draw-call InstancedMesh in Low mode)
    this.sportsYardCloudsGroup.visible = this.activeMapId === 'sports_yard' && !isLow;
    if (this.lowCloudsInstanced) {
      this.lowCloudsInstanced.visible = this.activeMapId === 'sports_yard' && isLow;
    }
    if (this.skyDomeMesh) {
      this.skyDomeMesh.visible = !isLow;
    }
    if (this.lowSkyDomeMesh) {
      this.lowSkyDomeMesh.visible = isLow;
    }

    // Fit shadow frustum cleanly to each map's architecture
    if (!this.isSoftwareGl) {
      const shadowExtent = isOasis ? 42 : 28;
      this.sunLight.shadow.camera.left = -shadowExtent;
      this.sunLight.shadow.camera.right = shadowExtent;
      this.sunLight.shadow.camera.top = shadowExtent;
      this.sunLight.shadow.camera.bottom = -shadowExtent;
      this.sunLight.shadow.camera.far = isOasis ? 130 : 95;
      this.sunLight.shadow.camera.updateProjectionMatrix();
    }

    if (enabled) {
      // Deep midnight-blue sky dome, dark twilight fog, and soft moonlit periwinkle-blue clouds
      this.scene.background = new THREE.Color(isLow ? 0x13264a : 0x050b1c);
      this.scene.fog = isLow ? null : new THREE.FogExp2(0x0c1633, isOasis ? 0.01 : 0.012);
      this.skyMat.map = this.nightSkyTex;
      this.skyMat.needsUpdate = true;
      if (this.lowSkyMat) {
        (this.lowSkyMat.uniforms.topColor.value as THREE.Color).setHex(0x050b1c);
        (this.lowSkyMat.uniforms.midColor.value as THREE.Color).setHex(0x0d1c3e);
        (this.lowSkyMat.uniforms.bottomColor.value as THREE.Color).setHex(0x1f3a6d);
      }

      this.cloudMat.color.setHex(0x5a7cc4);
      this.cloudMat.emissive.setHex(0x2b4580);
      this.cloudMat.emissiveIntensity = 0.55;
      if (this.lowCloudMat) {
        this.lowCloudMat.color.setHex(0x698dd4);
        this.lowCloudMat.emissive.setHex(0x2d4885);
        this.lowCloudMat.emissiveIntensity = 0.55;
      }

      if (isLow) {
        // Boost moonlight & hemisphere bounce in Low Night mode (zero PointLights/env/tonemap)
        // so walls, stairs, cover, and enemy silhouettes remain crisp on both maps.
        if (isOasis) {
          this.hemiLight.color.setHex(0x6b93e6);
          this.hemiLight.groundColor.setHex(0x4e4238);
          this.hemiLight.intensity = 1.04;

          this.sunLight.color.setHex(0xaac8ff);
          this.sunLight.intensity = 1.24;
          this.sunLight.position.set(24, 34, -24);

          this.bounceFill.color.setHex(0xffe0aa);
          this.bounceFill.intensity = 0.34;
        } else {
          this.hemiLight.color.setHex(0x567ed6);
          this.hemiLight.groundColor.setHex(0x2c3c5e);
          this.hemiLight.intensity = 0.92;

          this.sunLight.color.setHex(0x9ac0ff);
          this.sunLight.intensity = 1.12;
          this.sunLight.position.set(20, 34, -28);

          this.bounceFill.color.setHex(0xffe0a8);
          this.bounceFill.intensity = 0.28;
        }
      } else {
        // High-contrast night lighting: balanced twilight hemisphere + cool moonlight + subtle warm bounce
        this.hemiLight.color.setHex(0x28437d);
        this.hemiLight.groundColor.setHex(0x162445);
        this.hemiLight.intensity = 0.42;

        this.sunLight.color.setHex(0x7ca6f7);
        this.sunLight.intensity = 0.58;
        this.sunLight.position.set(20, 34, -28);

        this.bounceFill.color.setHex(0xffe0a8);
        this.bounceFill.intensity = 0.18;
      }

      this.scene.environmentIntensity = 0.18;
      this.renderer.toneMappingExposure = 1.0;
    } else if (isOasis) {
      // Sunken Oasis crisp golden-hour desert sunlight with deep warm ochre shadow contrast
      this.scene.background = new THREE.Color(isLow ? 0xf5dec0 : 0x4a93d6);
      this.scene.fog = isLow ? null : new THREE.Fog(0xf5e0bc, 128, 270);
      this.skyMat.map = this.oasisDaySkyTex;
      this.skyMat.needsUpdate = true;
      if (this.lowSkyMat) {
        (this.lowSkyMat.uniforms.topColor.value as THREE.Color).setHex(0x3a84cc);
        (this.lowSkyMat.uniforms.midColor.value as THREE.Color).setHex(0x88c1e8);
        (this.lowSkyMat.uniforms.bottomColor.value as THREE.Color).setHex(0xf5dec0);
      }

      this.cloudMat.color.setHex(0xfffaf2);
      this.cloudMat.emissive.setHex(0xfff3de);
      this.cloudMat.emissiveIntensity = 0.14;
      if (this.lowCloudMat) {
        this.lowCloudMat.color.setHex(0xfffaf2);
        this.lowCloudMat.emissive.setHex(0xfff3de);
        this.lowCloudMat.emissiveIntensity = 0.24;
      }

      // Balanced ambient/bounce fill so sunlit sand vs shaded ochre shadows stay crisp without crushing backlit palms
      this.hemiLight.color.setHex(0xaad4ff);
      this.hemiLight.groundColor.setHex(0xb87e48);
      this.hemiLight.intensity = 0.42;

      // Punchy golden-hour directional sun casting crisp diagonal shadows
      this.sunLight.color.setHex(0xffe4b3);
      this.sunLight.intensity = 2.75;
      this.sunLight.position.set(46, 21, 28);
      this.sunLight.shadow.radius = 1.3;

      this.bounceFill.color.setHex(0x9bc8f5);
      this.bounceFill.intensity = 0.13;
      this.bounceFill.position.set(-28, 15, -22);

      this.scene.environmentIntensity = 0.12;
      this.renderer.toneMappingExposure = 1.04;
    } else {
      // Sports Yard rich golden-afternoon sky, crisp atmospheric fog, warm sunlit clouds, and deep cool shadow contrast
      this.scene.background = new THREE.Color(isLow ? 0xdbf0ff : 0x4aa3f0);
      this.scene.fog = isLow ? null : new THREE.FogExp2(0xdceeff, 0.0065);
      this.skyMat.map = this.daySkyTex;
      this.skyMat.needsUpdate = true;
      if (this.lowSkyMat) {
        (this.lowSkyMat.uniforms.topColor.value as THREE.Color).setHex(0x328be6);
        (this.lowSkyMat.uniforms.midColor.value as THREE.Color).setHex(0x7ac3f7);
        (this.lowSkyMat.uniforms.bottomColor.value as THREE.Color).setHex(0xe2f2ff);
      }

      this.cloudMat.color.setHex(0xfffaf2);
      this.cloudMat.emissive.setHex(0xfff3de);
      this.cloudMat.emissiveIntensity = 0.14;
      if (this.lowCloudMat) {
        this.lowCloudMat.color.setHex(0xfffaf2);
        this.lowCloudMat.emissive.setHex(0xfff3de);
        this.lowCloudMat.emissiveIntensity = 0.24;
      }

      this.hemiLight.color.setHex(0xfff1dc);
      this.hemiLight.groundColor.setHex(0x3b5984);
      this.hemiLight.intensity = 0.42;

      this.sunLight.color.setHex(0xffdda6);
      this.sunLight.intensity = 2.2;
      this.sunLight.position.set(38, 19, 24);
      this.sunLight.shadow.radius = 2.2;

      this.bounceFill.color.setHex(0x8ec5ff);
      this.bounceFill.intensity = 0.12;
      this.bounceFill.position.set(-24, 14, -20);

      this.scene.environmentIntensity = 0.22;
      this.renderer.toneMappingExposure = 1.04;
    }

    // Mirror exact Day/Night lighting & environment onto the FPS viewmodel overlay scene
    this.vmHemiLight.color.copy(this.hemiLight.color);
    this.vmHemiLight.groundColor.copy(this.hemiLight.groundColor);
    this.vmHemiLight.intensity = this.hemiLight.intensity;
    this.vmSunLight.color.copy(this.sunLight.color);
    this.vmSunLight.intensity = this.sunLight.intensity;
    this.vmSunLight.position.copy(this.sunLight.position);
    this.vmBounceFill.color.copy(this.bounceFill.color);
    this.vmBounceFill.intensity = this.bounceFill.intensity;
    this.vmBounceFill.position.copy(this.bounceFill.position);
    this.viewmodelScene.environment = this.scene.environment;
    this.viewmodelScene.environmentIntensity = this.scene.environmentIntensity;

    if (this.nightSkyGroup) {
      this.nightSkyGroup.visible = enabled && !isLow;
    }
    if (this.redZoneNightLight) {
      this.redZoneNightLight.visible = this.currentNightMode && this.graphicsQuality !== 'low';
      if (!this.redZoneNightLight.visible) this.redZoneNightLight.intensity = 0;
    }

    // Forward Day / Night toggle to Sports Yard (when active) and any loaded custom map
    if (this.activeMapId === 'sports_yard') {
      this.sportsYardMap?.setNightMode(enabled);
    }
    this.customMap?.setNightMode(enabled);

    // Refresh avatar 5-digit backplate contrast for all active players & decoys
    for (const vis of this.remotePlayers.values()) {
      this.applyAvatarNightContrast(vis.avatar);
    }
    for (const vis of this.remoteDecoys.values()) {
      this.applyAvatarNightContrast(vis.avatar);
    }

    // Both loadMap branches and quality changes finish here. Compile only once
    // after the constructor has finished configuring the initial scene.
    if (this.sceneReady && !this.activePlaying) this.precompileScene();
  }

  private applyAvatarNightContrast(avatar: AgentAvatar): void {
    const boost = this.currentNightMode ? 1.18 : 1.0;
    avatar.backPlateMat.color.setRGB(boost, boost, boost);
  }

  /**
   * Builds the vibrant hollow Red Zone beacon at (0, 0):
   * - Bold red & sunshine-yellow dual target ring on the floor
   * - Open-top glowing hollow cylinder rising 3.5 units
   * - 36 playful rising data/spark particles
   */
  private buildRedZoneMarker(): void {
    const group = new THREE.Group();
    group.position.set(0, 0, 0);
    group.visible = false;

    // 1. Bold Red & Yellow Floor Target Rings at y = 0.03 (zero z-fighting)
    const outerRingGeo = new THREE.RingGeometry(2.04, 2.42, 48);
    const outerRingMat = new THREE.MeshBasicMaterial({
      color: 0xff2e4c,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.03;
    outerRing.renderOrder = 5;
    group.add(outerRing);

    const innerRingGeo = new THREE.RingGeometry(1.74, 2.02, 48);
    const innerRingMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.032;
    innerRing.renderOrder = 5;
    group.add(innerRing);

    // 2. Open-top translucent glowing vertical cylinder rising 3.5 units
    const beamAlphaTex = createVerticalFadeAlphaTexture();
    this.redZoneBeamAlphaTex = beamAlphaTex;
    const beamGeo = new THREE.CylinderGeometry(2.3, 2.3, 3.5, 40, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xff3b54,
      alphaMap: beamAlphaTex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const beamMesh = new THREE.Mesh(beamGeo, beamMat);
    beamMesh.position.y = 0.03 + 3.5 / 2;
    beamMesh.renderOrder = 6;
    group.add(beamMesh);

    // 3. Playful rising data / spark particles spiraling upward inside the beacon
    const sparkCount = 36;
    const sparkGeo = new THREE.OctahedronGeometry(0.085, 0);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: 0xffe066,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sparksMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, sparkCount);
    sparksMesh.frustumCulled = false;
    sparksMesh.renderOrder = 7;

    const hiddenSpark = new THREE.Matrix4().makeScale(0, 0, 0);
    this.redZoneSparks = [];
    for (let i = 0; i < sparkCount; i++) {
      sparksMesh.setMatrixAt(i, hiddenSpark);
      this.redZoneSparks.push({
        angle: (i / sparkCount) * Math.PI * 2,
        radius: 1.88 + (i % 4) * 0.14,
        speed: 0.45 + (i % 5) * 0.14,
        phase: (i * 0.27) % 1,
        scale: 0.7 + (i % 3) * 0.35,
      });
    }
    sparksMesh.instanceMatrix.needsUpdate = true;
    group.add(sparksMesh);

    // Subtle night-only Red Zone ground/beam glow light
    const rzNightLight = new THREE.PointLight(0xff3b54, 0, 11, 1.5);
    rzNightLight.position.set(0, 1.6, 0);
    // Keep NUM_POINT_LIGHTS stable when the marker appears or disappears.
    this.scene.add(rzNightLight);

    this.scene.add(group);
    this.redZoneGroup = group;
    this.redZoneOuterRingMat = outerRingMat;
    this.redZoneInnerRingMat = innerRingMat;
    this.redZoneBeamMat = beamMat;
    this.redZoneBeamMesh = beamMesh;
    this.redZoneSparksMesh = sparksMesh;
    this.redZoneSparksMat = sparkMat;
    this.redZoneNightLight = rzNightLight;
    this.arenaDisposables.push(
      outerRingGeo,
      outerRingMat,
      innerRingGeo,
      innerRingMat,
      beamAlphaTex,
      beamGeo,
      beamMat,
      sparkGeo,
      sparkMat,
    );
  }

  private syncFirstPersonColors(accentColor: string): void {
    if (!accentColor || accentColor === this.fpColorKey) return;
    this.fpColorKey = accentColor;
    const kit = resolveSportsKit(accentColor);
    this.fpSleeveMat.color.set(kit.hoodie);
    this.fpSleeveLow.color.copy(this.fpSleeveMat.color);
  }

  private setHandQuality(low: boolean): void {
    this.viewmodelGroup?.traverse((part) => {
      if (!(part instanceof THREE.Mesh)) return;
      const sleeve = part.material === this.fpSleeveMat || part.material === this.fpSleeveLow;
      part.material = sleeve ? (low ? this.fpSleeveLow : this.fpSleeveMat)
        : (low ? this.fpGloveLow : this.fpGloveMat);
    });
  }

  private buildFirstPersonViewmodel(): void {
    const root = new THREE.Group();
    root.visible = false;
    this.fpSleeveMat = new THREE.MeshStandardMaterial({ roughness: 0.8, vertexColors: true });
    this.fpGloveMat = new THREE.MeshStandardMaterial({ roughness: 0.68, vertexColors: true });
    this.fpSleeveLow = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.fpGloveLow = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.arenaDisposables.push(this.fpSleeveMat, this.fpGloveMat, this.fpSleeveLow, this.fpGloveLow);
    this.syncFirstPersonColors('#06B6D4');

    // Wrist at the origin, fingertips towards -Z. Bake two batches per
    // hand so a suit change only updates the fabric and wrist strap tint.
    const buildGlovedHand = (side: number): THREE.Group => {
      const hand = new THREE.Group();
      const pieces: THREE.BufferGeometry[] = [];
      const ink = 0x182036;
      const slate = 0x394661;
      const add = (geo: THREE.BufferGeometry, tint: number) => {
        const color = new THREE.Color(tint);
        const colors = new Float32Array(geo.attributes.position.count * 3);
        for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        pieces.push(geo);
      };
      const band = (z: number, near: number, far: number, length: number, tint: number) => {
        const geo = new THREE.CylinderGeometry(near, far, length, 16).toNonIndexed();
        add(geo.rotateX(Math.PI / 2).scale(1, 0.93, 1).translate(0, 0, z), tint);
      };
      const pad = (color: number, x: number, y: number, z: number,
        w: number, h: number, d: number, radius: number, yaw = 0, pitch = 0) => {
        const geo = new RoundedBoxGeometry(w, h, d, 1, radius);
        add(geo.rotateX(pitch).rotateY(side * yaw).translate(side * x, y, z), color);
      };
      const batch = (material: THREE.Material) => {
        const geometry = mergeGeometries(pieces);
        this.arenaDisposables.push(geometry);
        hand.add(new THREE.Mesh(geometry, material));
        pieces.length = 0;
      };

      band(0.366, 0.121, 0.075, 0.64, 0xffffff);
      band(0.061, 0.08, 0.073, 0.035, 0xe1e8f6);
      band(0.016, 0.073, 0.073, 0.014, 0xffffff);
      pad(0xffffff, 0, 0.067, 0.016, 0.053, 0.009, 0.023, 0.004);
      batch(this.fpSleeveMat);

      // Piped seam, contrast stripe and a ribbed knit cuff.
      band(0.113, 0.083, 0.081, 0.026, 0xfffdf7);
      band(0.136, 0.084, 0.084, 0.006, ink);
      pad(slate, 0, 0.095, 0.395, 0.005, 0.004, 0.52, 0.002, 0, -0.067);
      band(0.01, 0.072, 0.066, 0.082, ink);
      for (let i = 0; i < 3; i++) band(0.03 + i * 0.007, 0.073, 0.073, 0.003, slate);

      // Palm, padded back, four curled fingers and an opposing thumb.
      pad(ink, 0, 0.008, -0.077, 0.153, 0.121, 0.144, 0.045);
      pad(slate, 0.003, 0.059, -0.08, 0.127, 0.039, 0.101, 0.018, 0, 0.13);
      for (let i = 0; i < 4; i++) {
        const x = (i - 1.5) * 0.037;
        const step = i * i * 0.0016;
        pad(0x344057, x, 0.04 - step, -0.138 + step, 0.036, 0.078, 0.067, 0.016, 0, 0.24);
        pad(ink, x, -0.02, -0.133 + step, 0.036, 0.058, 0.063, 0.016);
      }
      pad(0x27324b, -0.072, -0.01, -0.086, 0.061, 0.068, 0.11, 0.029, 0.25, 0.23);
      pad(ink, -0.071, -0.004, -0.134, 0.057, 0.058, 0.077, 0.025, -0.61);
      batch(this.fpGloveMat);
      return hand;
    };

    const leftHand = buildGlovedHand(-1);
    const rightHand = buildGlovedHand(1);
    root.add(leftHand, rightHand);
    this.viewmodelCamera.add(root);
    this.viewmodelGroup = root;
    this.leftHandGroup = leftHand;
    this.rightHandGroup = rightHand;
    this.setHandQuality(this.graphicsQuality === 'low');
  }

  /**
   * Builds crisp white comic-like radial dash speed lines around the camera periphery.
   */
  private buildDashSpeedLines(): void {
    const group = new THREE.Group();
    group.visible = false;

    const lineGeo = new THREE.PlaneGeometry(0.012, 0.24);
    this.arenaDisposables.push(lineGeo);
    this.dashLineMats = [];

    const count = 16;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (i % 2) * 0.08;
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      this.dashLineMats.push(mat);
      this.arenaDisposables.push(mat);

      const mesh = new THREE.Mesh(lineGeo, mat);
      const r = 0.44 + (i % 3) * 0.04;
      mesh.position.set(Math.cos(angle) * r, Math.sin(angle) * r * 0.68, -0.62);
      mesh.rotation.z = angle - Math.PI / 2;
      mesh.renderOrder = 20;
      group.add(mesh);
    }

    this.camera.add(group);
    this.dashLinesGroup = group;
  }

  private triggerHackGesture(): void {
    this.hackGestureSide = !this.hackGestureSide;
    if (this.hackGestureSide) {
      this.hackGestureLeft = 1.0;
    } else {
      this.hackGestureRight = 1.0;
    }
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('contextmenu', this.handleContextMenu);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('mousemove', this.handleMouseMove);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onWebglContextChange?.(true);
  };

  private handleContextRestored = (): void => {
    this.callbacks.onWebglContextChange?.(false);
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const aspect = width / height;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.viewmodelCamera.aspect = aspect;
    this.viewmodelCamera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private handleWindowBlur = (): void => {
    this.keys.clear();
    this.setAutoRun(false);
  };

  private handlePointerLockChange = (): void => {
    const locked = document.pointerLockElement === this.renderer.domElement;
    this.pointerLocked = locked;
    if (!locked) {
      this.keys.clear();
      this.setAutoRun(false);
    }
    this.callbacks.onPointerLockChange(locked);
  };

  private handleMouseMove = (e: MouseEvent): void => {
    if (!this.pointerLocked || !this.activePlaying || !this.localAlive) return;
    const now = this.getServerNow();
    const stunFactor = this.localStunnedUntil > now ? 0.25 : 1.0;
    const mouseSensitivity = this.callbacks.getMouseSensitivity?.() ?? 1.0;
    const sensitivity = 0.0022 * stunFactor;

    const dyaw = e.movementX * mouseSensitivity * sensitivity;
    const dpitch = e.movementY * mouseSensitivity * sensitivity;
    this.localYaw = normalizeAngle(this.localYaw - dyaw);
    this.localPitch = Math.max(
      -1.25,
      Math.min(1.25, this.localPitch - dpitch),
    );
    const lookDelta = Math.hypot(dyaw, dpitch);
    if (lookDelta > 0) {
      this.callbacks.onCameraLook?.(lookDelta);
    }
    this.handSwayX = THREE.MathUtils.clamp(this.handSwayX - e.movementX * 0.00028, -0.055, 0.055);
    this.handSwayY = THREE.MathUtils.clamp(this.handSwayY + e.movementY * 0.00022, -0.04, 0.04);
  };

  private get forwardPressed(): boolean {
    return this.autoRun || this.keys.has('KeyW') || this.keys.has('ArrowUp');
  }

  private setAutoRun(enabled: boolean): void {
    if (this.autoRun === enabled) return;
    this.autoRun = enabled;
    this.callbacks.onAutoRunChange(enabled);
  }

  private handleContextMenu = (e: MouseEvent): void => {
    if (this.activePlaying && (this.pointerLocked || e.target === this.renderer.domElement)) {
      e.preventDefault();
    }
  };

  private handleMouseDown = (e: MouseEvent): void => {
    if (
      (e.button !== 0 && e.button !== 2) ||
      !this.pointerLocked ||
      !this.activePlaying ||
      !this.localAlive
    ) {
      return;
    }

    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest('button, input, textarea, select, [role="button"], a')) {
      return;
    }
    const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
    if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') {
      return;
    }

    if (e.button === 2) {
      if (document.activeElement?.closest('[contenteditable="true"], [role="dialog"], dialog') ||
          document.querySelector('dialog[open], [aria-modal="true"]')) return;
      e.preventDefault();
      this.setAutoRun(!this.autoRun);
      return;
    }

    const nowEpoch = this.getServerNow();
    const nowPerf = performance.now();
    if (
      this.localStunnedUntil > nowEpoch ||
      nowPerf < this.knockbackEndPerf
    ) {
      return;
    }

    const canDisplace =
      GAME_CONSTANTS.ENABLE_PUNCH_DISPLACE &&
      this.activePunchTargetId !== null &&
      nowEpoch >= this.localPunchReadyAt;

    if (canDisplace) {
      const targetId = this.activePunchTargetId!;
      this.punchGesture = 1.0;
      this.punchHandSide = this.activePunchHookHand;
      this.lastPunchSwingPerf = nowPerf;
      this.localPunchReadyAt = nowEpoch + GAME_CONSTANTS.PUNCH_COOLDOWN_MS;
      this.activePunchTargetId = null;
      this.reportPunchPrompt(false);
      this.callbacks.onPunchTrigger?.(targetId);
      return;
    }

    // Purely cosmetic empty punch swing with a short visual throttle matching the 0.29s jab
    if (nowPerf - this.lastPunchSwingPerf < 300) {
      return;
    }
    this.lastPunchSwingPerf = nowPerf;
    this.punchHandSide = this.punchHandSide === 1 ? -1 : 1;
    this.punchGesture = 1.0;
    this.audio.playPunchWhoosh();
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.code === 'Escape' || e.code === 'KeyS' || e.code === 'ArrowDown') {
      this.setAutoRun(false);
    }
    // Never hijack typing inside lobby inputs
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    if (!this.activePlaying) return;

    if (e.code === 'KeyM') {
      this.callbacks.onMuteToggle();
      return;
    }

    // Live numeric Hack Buffer input (works seamlessly during movement & Pointer Lock!)
    if (e.key >= '0' && e.key <= '9') {
      if (!e.repeat) {
        this.callbacks.onDigitTyped(e.key);
        this.triggerHackGesture();
      }
      return;
    }

    if (e.code === 'Backspace') {
      e.preventDefault();
      this.callbacks.onBackspace();
      return;
    }

    this.keys.add(e.code);

    if (e.repeat) return;

    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      this.callbacks.onDashTrigger();
    } else if (e.code === 'KeyQ') {
      this.callbacks.onDecoyTrigger();
    } else if (e.code === 'KeyE') {
      this.callbacks.onSmokeTrigger();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  requestPointerLock(): void {
    this.audio.unlock();
    try {
      this.renderer.domElement.requestPointerLock();
    } catch {
      // Ignore browser pointer lock errors when user cancels quickly
    }
  }

  exitPointerLock(): void {
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock();
    }
  }

  setUiSfxEnabled(enabled: boolean): void {
    this.audio.setUiSfxEnabled(enabled);
  }

  playUiSfx(type: UiSfxType = 'click'): void {
    this.audio.playUiSfx(type);
  }

  setSession(playing: boolean, localPlayerId: string | null): void {
    const wasPlaying = this.activePlaying;
    this.activePlaying = playing;
    this.localPlayerId = localPlayerId;

    if (!playing) {
      this.hasServerClockSync = false;
      this.serverTimeOffsetMs = 0;
      this.keys.clear();
      this.setAutoRun(false);
      this.audio.setRearDanger(0);
      this.audio.stopRedZoneSiren();
      this.reportRearDanger(0);
      this.activePunchTargetId = null;
      this.punchGesture = 0;
      this.lastPunchSwingPerf = 0;
      this.knockbackEndPerf = 0;
      this.reportPunchPrompt(false);
      if (wasPlaying) {
        this.exitPointerLock();
      }
      this.clearDynamicEntities();
      if (this.viewmodelGroup) this.viewmodelGroup.visible = false;
      if (this.dashLinesGroup) this.dashLinesGroup.visible = false;
    }
  }

  private clearDynamicEntities(): void {
    this.audio.stopRedZoneSiren();
    for (const [id, r] of this.remotePlayers.entries()) {
      this.scene.remove(r.avatar.group);
      r.avatar.dispose();
      this.audio.removeEntity(id);
    }
    this.remotePlayers.clear();

    for (const [id, d] of this.remoteDecoys.entries()) {
      this.scene.remove(d.avatar.group);
      d.avatar.dispose();
      this.audio.removeEntity(id);
    }
    this.remoteDecoys.clear();

    for (const s of this.smokeVisuals.values()) {
      for (const sphere of s.spheres) {
        (sphere.material as THREE.Material).dispose();
      }
      this.scene.remove(s.group);
    }
    this.smokeVisuals.clear();

    if (this.redZoneGroup) {
      this.redZoneGroup.visible = false;
    }
    if (this.redZoneNightLight) this.redZoneNightLight.intensity = 0;
    this.redZoneLocalSafe = false;
  }

  triggerLocalDash(): void {
    const now = this.getServerNow();
    if (!this.localAlive || this.localStunnedUntil > now) return;

    // Derive camera's flat horizontal forward (y = 0, normalized) and right (cross(forward, up))
    this.camera.rotation.set(this.localPitch, this.localYaw, this.currentRoll, 'YXZ');
    this.camera.updateMatrixWorld();
    this.camera.getWorldDirection(_dashForward);
    _dashForward.y = 0;
    if (_dashForward.lengthSq() > 1e-6) {
      _dashForward.normalize();
    } else {
      const { fx, fz } = forwardFromRotY(this.localYaw);
      _dashForward.set(fx, 0, fz).normalize();
    }
    _dashRight.crossVectors(_dashForward, _worldUp).normalize();

    // Combine currently held movement keys into a single normalized dash direction
    _dashDir.set(0, 0, 0);
    if (this.forwardPressed) {
      _dashDir.add(_dashForward);
    }
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) {
      _dashDir.sub(_dashForward);
    }
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) {
      _dashDir.add(_dashRight);
    }
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) {
      _dashDir.sub(_dashRight);
    }

    if (_dashDir.lengthSq() > 1e-6) {
      _dashDir.normalize();
    } else {
      _dashDir.copy(_dashForward);
    }

    this.dashDirX = _dashDir.x;
    this.dashDirZ = _dashDir.z;
    this.dashEndTime = performance.now() + GAME_CONSTANTS.DASH_DURATION_MS;
    this.dashGesture = 1.0;
    this.audio.playDash();
  }

  /**
   * Reconciles incoming 20Hz authoritative snapshot (from WS server or solo local engine).
   */
  applySnapshot(snapshot: RoomSnapshot, forceLocalSnap = false): void {
    if (Number.isFinite(snapshot.serverTime)) {
      const sampleOffset = snapshot.serverTime - Date.now();
      if (!this.hasServerClockSync || Math.abs(sampleOffset - this.serverTimeOffsetMs) > 2500) {
        this.serverTimeOffsetMs = sampleOffset;
        this.hasServerClockSync = true;
      } else {
        this.serverTimeOffsetMs += (sampleOffset - this.serverTimeOffsetMs) * 0.15;
      }
    }
    this.latestSnapshot = snapshot;
    if (!this.activePlaying) return;

    const seenPlayers = new Set<string>();
    const seenDecoys = new Set<string>();
    const seenSmokes = new Set<string>();

    for (const p of snapshot.players) {
      if (p.id === this.localPlayerId) {
        this.syncFirstPersonColors(p.color);
        const wasAlive = this.localAlive;
        this.localAlive = p.alive;
        this.localStunnedUntil = p.stunnedUntil;
        this.localPunchReadyAt = p.punchReadyAt;
        if (!p.alive) {
          this.setAutoRun(false);
          this.knockbackEndPerf = 0;
        }

        // Snap camera position on match start, respawn, or big server correction
        const distDrift = Math.hypot(p.x - this.localX, p.z - this.localZ);
        if (forceLocalSnap || (!wasAlive && p.alive) || distDrift > 4.2) {
          this.localX = p.x;
          this.localZ = p.z;
          this.localYaw = p.rotY;
          this.localPitch = 0;
        }
        continue;
      }

      seenPlayers.add(p.id);
      this.syncRemoteVisual(this.remotePlayers, p.id, p.color, p.backCode, false, p, forceLocalSnap);
    }

    // Remove departed players
    for (const [id, vis] of this.remotePlayers.entries()) {
      if (!seenPlayers.has(id)) {
        this.scene.remove(vis.avatar.group);
        vis.avatar.dispose();
        this.audio.removeEntity(id);
        this.remotePlayers.delete(id);
      }
    }

    // Sync Decoy Clones
    for (const d of snapshot.decoys) {
      seenDecoys.add(d.id);
      this.syncDecoyVisual(d);
    }
    for (const [id, vis] of this.remoteDecoys.entries()) {
      if (!seenDecoys.has(id)) {
        this.scene.remove(vis.avatar.group);
        vis.avatar.dispose();
        this.audio.removeEntity(id);
        this.remoteDecoys.delete(id);
      }
    }

    // Sync Smoke Bomb Clouds
    for (const s of snapshot.smokes) {
      seenSmokes.add(s.id);
      if (!this.smokeVisuals.has(s.id)) {
        this.spawnSmokeVisual(s);
      }
    }
    for (const [id, sv] of this.smokeVisuals.entries()) {
      if (!seenSmokes.has(id)) {
        for (const sphere of sv.spheres) {
          (sphere.material as THREE.Material).dispose();
        }
        this.scene.remove(sv.group);
        this.smokeVisuals.delete(id);
      }
    }
  }

  private syncRemoteVisual(
    map: Map<string, RemoteVisual>,
    id: string,
    color: string,
    code: string,
    isDecoy: boolean,
    p: PlayerSnapshot,
    forceSnap = false,
  ): void {
    let vis = map.get(id);
    if (vis && vis.avatar.configKey !== JSON.stringify(p.avatarConfig)) {
      this.scene.remove(vis.avatar.group);
      vis.avatar.dispose();
      map.delete(id);
      vis = undefined;
    }
    const nowPerf = performance.now();
    const serverNow = this.getServerNow();
    if (!vis) {
      const avatar = createAgentAvatar(color, code, isDecoy, this.maxAnisotropy, p.avatarConfig);
      avatar.setLowGraphicsMode?.(this.graphicsQuality === 'low');
      this.applyAvatarNightContrast(avatar);
      avatar.group.position.set(p.x, p.y, p.z);
      avatar.group.rotation.y = p.rotY;
      this.scene.add(avatar.group);
      vis = {
        avatar,
        targetX: p.x,
        targetY: p.y,
        targetZ: p.z,
        targetRotY: p.rotY,
        lastSnapX: p.x,
        lastSnapZ: p.z,
        velX: 0,
        velZ: 0,
        lastSnapPerf: nowPerf,
        curX: p.x,
        curY: p.y,
        curZ: p.z,
        curRotY: p.rotY,
        smoothSpeed: 0,
        smoothVx: 0,
        smoothVz: 0,
        stepAccum: 0,
        stunned: p.stunnedUntil > serverNow,
        alive: p.alive,
      };
      map.set(id, vis);
    } else {
      // Snap cleanly on respawn, stage transition, or large teleport instead of sliding across the map
      const teleportDist = Math.hypot(p.x - vis.curX, p.z - vis.curZ);
      if (forceSnap || (!vis.alive && p.alive) || teleportDist > 6) {
        vis.curX = p.x;
        vis.curY = p.y;
        vis.curZ = p.z;
        vis.curRotY = p.rotY;
        vis.avatar.group.rotation.y = p.rotY;
        vis.velX = 0;
        vis.velZ = 0;
        vis.smoothSpeed = 0;
        vis.smoothVx = 0;
        vis.smoothVz = 0;
      } else {
        const dtSnap = Math.max(0.016, Math.min(0.25, (nowPerf - vis.lastSnapPerf) / 1000));
        let rawVx = (p.x - vis.lastSnapX) / dtSnap;
        let rawVz = (p.z - vis.lastSnapZ) / dtSnap;
        const speed = Math.hypot(rawVx, rawVz);
        if (speed > GAME_CONSTANTS.DASH_SPEED) {
          const scale = GAME_CONSTANTS.DASH_SPEED / speed;
          rawVx *= scale;
          rawVz *= scale;
        }
        vis.velX += (rawVx - vis.velX) * 0.55;
        vis.velZ += (rawVz - vis.velZ) * 0.55;
      }
      vis.lastSnapX = p.x;
      vis.lastSnapZ = p.z;
      vis.lastSnapPerf = nowPerf;
      vis.targetX = p.x;
      vis.targetY = p.y;
      vis.targetZ = p.z;
      vis.targetRotY = p.rotY;
      vis.alive = p.alive;
      vis.stunned = p.stunnedUntil > serverNow;
      vis.avatar.updateCode(code);
    }
    if (!p.alive) vis.avatar.group.visible = false;
  }

  private syncDecoyVisual(d: DecoySnapshot): void {
    let vis = this.remoteDecoys.get(d.id);
    if (vis && vis.avatar.configKey !== JSON.stringify(d.avatarConfig)) {
      this.scene.remove(vis.avatar.group);
      vis.avatar.dispose();
      this.remoteDecoys.delete(d.id);
      vis = undefined;
    }
    const nowPerf = performance.now();
    if (!vis) {
      const avatar = createAgentAvatar(d.color, d.fakeCode, true, this.maxAnisotropy, d.avatarConfig);
      avatar.setLowGraphicsMode?.(this.graphicsQuality === 'low');
      this.applyAvatarNightContrast(avatar);
      avatar.group.position.set(d.x, d.y, d.z);
      avatar.group.rotation.y = d.rotY;
      this.scene.add(avatar.group);
      vis = {
        avatar,
        targetX: d.x,
        targetY: d.y,
        targetZ: d.z,
        targetRotY: d.rotY,
        lastSnapX: d.x,
        lastSnapZ: d.z,
        velX: 0,
        velZ: 0,
        lastSnapPerf: nowPerf,
        curX: d.x,
        curY: d.y,
        curZ: d.z,
        curRotY: d.rotY,
        smoothSpeed: 0,
        smoothVx: 0,
        smoothVz: 0,
        stepAccum: 0,
        stunned: false,
        alive: true,
      };
      this.remoteDecoys.set(d.id, vis);
    } else {
      const dtSnap = Math.max(0.016, Math.min(0.25, (nowPerf - vis.lastSnapPerf) / 1000));
      let rawVx = (d.x - vis.lastSnapX) / dtSnap;
      let rawVz = (d.z - vis.lastSnapZ) / dtSnap;
      const speed = Math.hypot(rawVx, rawVz);
      if (speed > GAME_CONSTANTS.DASH_SPEED) {
        const scale = GAME_CONSTANTS.DASH_SPEED / speed;
        rawVx *= scale;
        rawVz *= scale;
      }
      vis.velX += (rawVx - vis.velX) * 0.55;
      vis.velZ += (rawVz - vis.velZ) * 0.55;
      vis.lastSnapX = d.x;
      vis.lastSnapZ = d.z;
      vis.lastSnapPerf = nowPerf;
      vis.targetX = d.x;
      vis.targetY = d.y;
      vis.targetZ = d.z;
      vis.targetRotY = d.rotY;
      vis.avatar.updateCode(d.fakeCode);
    }
  }

  /**
   * Spawns playful, puffy pastel-pink & warm-cream bubble cloud spheres that block vision cleanly.
   */
  private spawnSmokeVisual(s: SmokeSnapshot): void {
    const group = new THREE.Group();
    group.position.set(s.x, 0, s.z);

    const spheres: THREE.Mesh[] = [];
    const offsets: THREE.Vector3[] = [];
    const baseScales: number[] = [];
    const isLow = this.graphicsQuality === 'low';

    // Full 12-sphere cloud in High/Mid; 6 low-poly spheres in Low preserving full horizontal + vertical sightline footprint
    const layout = isLow
      ? [
          [0, 1.35, 0, 1.65],
          [1.45, 1.05, 0.72, 1.44],
          [-1.45, 1.08, 0.75, 1.46],
          [0.95, 1.12, -1.35, 1.42],
          [-1.12, 1.08, -1.22, 1.42],
          [0.05, 2.38, 0.12, 1.36],
        ]
      : [
          [0, 1.35, 0, 1.52],
          [1.32, 1.15, 0.65, 1.32],
          [-1.32, 1.18, 0.7, 1.36],
          [0.85, 1.25, -1.25, 1.28],
          [-1.05, 1.15, -1.1, 1.26],
          [0.2, 2.32, 0.25, 1.24],
          [-0.72, 2.12, -0.5, 1.18],
          [0.82, 2.05, 0.65, 1.12],
          [1.68, 0.88, -0.5, 1.08],
          [-1.62, 0.88, -0.3, 1.12],
          [0.1, 0.92, 1.55, 1.22],
          [0.0, 2.85, -0.1, 0.96],
        ];

    const smokeGeo = isLow ? this.sharedSmokeLowGeo : this.sharedSmokeGeo;
    const smokePalette = isLow ? this.smokeLowPaletteMats : this.smokePaletteMats;

    for (let i = 0; i < layout.length; i++) {
      const [ox, oy, oz, scale] = layout[i];
      const baseMat = smokePalette[i % smokePalette.length];
      const mat = baseMat.clone();
      const mesh = new THREE.Mesh(smokeGeo, mat);
      mesh.position.set(ox * 0.25, oy * 0.3, oz * 0.25);
      mesh.scale.setScalar(0.2);
      mesh.renderOrder = 6;
      group.add(mesh);
      spheres.push(mesh);
      offsets.push(new THREE.Vector3(ox, oy, oz));
      baseScales.push(scale);
    }

    this.scene.add(group);
    this.smokeVisuals.set(s.id, {
      id: s.id,
      group,
      spheres,
      offsets,
      baseScales,
      createdAt: s.createdAt,
      expiresAt: Math.min(s.expiresAt, s.createdAt + GAME_CONSTANTS.SMOKE_DURATION_MS),
    });
  }

  /**
   * Triggers celebratory 3D confetti/star bursts and sound effects for authoritative match events.
   */
  handleGameEvent(event: GameEvent): void {
    if (event.type === 'ELIMINATION') {
      this.spawnCelebrationBurst(event.x, event.y, event.z, event.victimColor);
      this.audio.playElimination(event.attackerId === this.localPlayerId);
      if (event.victimId === this.localPlayerId) {
        this.audio.stopRedZoneSiren();
      }
      if (event.attackerId === this.localPlayerId) {
        this.cheerGesture = 1.0;
      }
    } else if (event.type === 'DECOY_HIT') {
      this.spawnCelebrationBurst(event.x, event.y, event.z, '#FF5978');
      if (event.typerId === this.localPlayerId) {
        this.audio.playDecoyStun();
      } else if (event.ownerId === this.localPlayerId) {
        this.audio.playCodeReveal();
      }
    } else if (event.type === 'CODE_MISS') {
      if (event.playerId === this.localPlayerId) {
        this.audio.playCodeError();
      }
    } else if (event.type === 'GADGET_USED') {
      if (event.playerId === this.localPlayerId) {
        if (event.gadget === 'decoy') this.audio.playDecoyDeploy();
        else if (event.gadget === 'smoke') this.audio.playSmokeDeploy();
      }
    } else if (event.type === 'RED_ZONE_ACTIVATED') {
      this.redZoneLocalSafe = false;
      if (this.localAlive) {
        this.audio.playRedZoneAlert();
      }
    } else if (event.type === 'RED_ZONE_TAGGED') {
      if (event.playerId === this.localPlayerId) {
        this.redZoneLocalSafe = true;
        this.audio.stopRedZoneSiren();
        this.audio.playRedZoneTagged();
      }
    } else if (event.type === 'RED_ZONE_PENALTY') {
      this.spawnCelebrationBurst(event.x, event.y, event.z, event.victimColor);
      if (event.victimId === this.localPlayerId) {
        this.audio.stopRedZoneSiren();
      }
      this.audio.playElimination(false);
    } else if (event.type === 'PUNCH_DISPLACE') {
      const attacker = this.remotePlayers.get(event.attackerId);
      if (attacker) {
        const yaw = attacker.curRotY;
        attacker.avatar.punch(event.dirX * Math.cos(yaw) - event.dirZ * Math.sin(yaw) < 0 ? -1 : 1);
      }
      this.audio.playPunchDisplace();
      this.spawnPunchImpactBurst(event.x, event.y, event.z);
      if (event.victimId === this.localPlayerId) {
        this.dashEndTime = 0;
        this.knockbackStartPerf = performance.now();
        this.knockbackEndPerf = this.knockbackStartPerf + GAME_CONSTANTS.PUNCH_KNOCKBACK_MS;
        this.knockbackDirX = event.dirX;
        this.knockbackDirZ = event.dirZ;
      }
    }
  }

  /**
   * Celebratory digital confetti ribbons & 3D star burst on player elimination.
   */
  private spawnCelebrationBurst(x: number, y: number, z: number, teamColorHex: string): void {
    const palette = [
      new THREE.Color(teamColorHex),
      new THREE.Color(0xfacc15), // Sunshine yellow
      new THREE.Color(0x38bdf8), // Sky blue
      new THREE.Color(0xff5978), // Coral pink
      new THREE.Color(0x4ade80), // Mint green
      new THREE.Color(0xffffff), // Crisp white
    ];
    const now = performance.now();
    const isLow = this.graphicsQuality === 'low';
    const count = isLow ? 10 : 46;

    for (let i = 0; i < count; i++) {
      const isStar = !isLow && i % 3 === 0;
      const color = palette[i % palette.length];
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 1,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(isStar ? this.sharedStarGeo : this.sharedConfettiGeo, mat);
      mesh.position.set(
        x + (Math.random() - 0.5) * 0.65,
        y + 0.35 + (Math.random() - 0.35) * 0.9,
        z + (Math.random() - 0.5) * 0.65,
      );
      mesh.scale.setScalar(isStar ? 0.8 + Math.random() * 0.8 : 0.85 + Math.random() * 0.95);
      this.scene.add(mesh);

      const angle = Math.random() * Math.PI * 2;
      const speed = 2.2 + Math.random() * 4.8;
      this.confettiParticles.push({
        mesh,
        vel: new THREE.Vector3(
          Math.cos(angle) * speed,
          2.6 + Math.random() * 4.8,
          Math.sin(angle) * speed,
        ),
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
        ),
        bornAt: now,
        lifeSec: 0.95 + Math.random() * 0.55,
        isStar,
        flutterPhase: Math.random() * Math.PI * 2,
      });
    }
  }

  /**
   * Crisp 14-star cartoon impact burst (5 flat confetti planes in Low mode) on side-flank "Punch to displace".
   */
  private spawnPunchImpactBurst(x: number, y: number, z: number): void {
    const palette = [
      new THREE.Color(0xffe63b), // Bright arcade yellow
      new THREE.Color(0xffffff), // Crisp white
      new THREE.Color(0xfb923c), // Punchy orange
    ];
    const now = performance.now();
    const isLow = this.graphicsQuality === 'low';
    const count = isLow ? 5 : 14;

    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: palette[i % palette.length],
        transparent: true,
        opacity: 1,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(isLow ? this.sharedConfettiGeo : this.sharedStarGeo, mat);
      mesh.position.set(
        x + (Math.random() - 0.5) * 0.4,
        y + (Math.random() - 0.35) * 0.55,
        z + (Math.random() - 0.5) * 0.4,
      );
      mesh.scale.setScalar(0.75 + Math.random() * 0.65);
      this.scene.add(mesh);

      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const speed = 2.6 + Math.random() * 3.4;
      this.confettiParticles.push({
        mesh,
        vel: new THREE.Vector3(
          Math.cos(angle) * speed,
          1.8 + Math.random() * 3.2,
          Math.sin(angle) * speed,
        ),
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 16,
          (Math.random() - 0.5) * 16,
          (Math.random() - 0.5) * 16,
        ),
        bornAt: now,
        lifeSec: 0.55 + Math.random() * 0.25,
        isStar: !isLow,
        flutterPhase: Math.random() * Math.PI * 2,
      });
    }
  }

  private reportPunchPrompt(visible: boolean): void {
    if (visible !== this.lastReportedPunchVisible) {
      this.lastReportedPunchVisible = visible;
      this.callbacks.onPunchPromptChange?.(visible);
    }
  }

  private updatePunchPrompt(nowEpoch: number, nowPerf: number): void {
    if (
      !GAME_CONSTANTS.ENABLE_PUNCH_DISPLACE ||
      !this.localAlive ||
      this.localStunnedUntil > nowEpoch ||
      nowEpoch < this.localPunchReadyAt ||
      nowPerf < this.knockbackEndPerf
    ) {
      this.activePunchTargetId = null;
      this.reportPunchPrompt(false);
      return;
    }

    let bestId: string | null = null;
    let bestDist = Infinity;
    let bestHookHand: -1 | 1 = 1;
    const attacker = { x: this.localX, z: this.localZ, rotY: this.localYaw };

    for (const [id, vis] of this.remotePlayers.entries()) {
      if (!vis.alive) continue;
      if (!isBackPinnedAgainstBlocker(vis.curX, vis.curZ, vis.curRotY, this.activeMapId)) continue;
      const res = evaluatePunchTarget(
        attacker,
        {
          x: vis.curX,
          z: vis.curZ,
          rotY: vis.curRotY,
        },
        { mapId: this.activeMapId },
      );
      if (!res) continue;
      const dist = Math.hypot(vis.curX - this.localX, vis.curZ - this.localZ);
      if (dist < bestDist) {
        bestDist = dist;
        bestId = id;
        bestHookHand = res.hookHand;
      }
    }

    this.activePunchTargetId = bestId;
    if (bestId !== null) {
      this.activePunchHookHand = bestHookHand;
    }
    this.reportPunchPrompt(bestId !== null);
  }

  private reportRearDanger(intensity: number): void {
    const rounded = Math.round(intensity * 25) / 25;
    if (rounded !== this.lastReportedDanger) {
      this.lastReportedDanger = rounded;
      this.callbacks.onRearDangerChange(rounded);
    }
  }

  private updateLocalController(dt: number, nowPerf: number, nowEpoch: number): void {
    const stunned = this.localStunnedUntil > nowEpoch;
    const isKnockedBack = nowPerf < this.knockbackEndPerf && this.localAlive;
    const isDashing = !isKnockedBack && nowPerf < this.dashEndTime && this.localAlive && !stunned;

    let moveX = 0;
    let moveZ = 0;
    let knockbackY = 0;
    let knockbackRoll = 0;

    if (isKnockedBack) {
      const progress = Math.min(
        1,
        Math.max(0, (nowPerf - this.knockbackStartPerf) / GAME_CONSTANTS.PUNCH_KNOCKBACK_MS),
      );
      moveX = this.knockbackDirX * GAME_CONSTANTS.PUNCH_KNOCKBACK_SPEED * dt;
      moveZ = this.knockbackDirZ * GAME_CONSTANTS.PUNCH_KNOCKBACK_SPEED * dt;
      const arc = Math.sin(progress * Math.PI);
      knockbackY = arc * GAME_CONSTANTS.PUNCH_ARC_HEIGHT;

      const { fx, fz } = forwardFromRotY(this.localYaw);
      const rx = -fz;
      const rz = fx;
      const lateralDot = this.knockbackDirX * rx + this.knockbackDirZ * rz;
      knockbackRoll = -Math.sign(lateralDot || 1) * arc * 0.14;
    } else if (this.localAlive && !stunned) {
      if (isDashing) {
        moveX = this.dashDirX * GAME_CONSTANTS.DASH_SPEED * dt;
        moveZ = this.dashDirZ * GAME_CONSTANTS.DASH_SPEED * dt;
      } else {
        const { fx, fz } = forwardFromRotY(this.localYaw);
        const rx = -fz;
        const rz = fx;
        let ix = 0;
        let iz = 0;
        if (this.forwardPressed) {
          ix += fx;
          iz += fz;
        }
        if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) {
          ix -= fx;
          iz -= fz;
        }
        if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) {
          ix += rx;
          iz += rz;
        }
        if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) {
          ix -= rx;
          iz -= rz;
        }

        const mag = Math.hypot(ix, iz);
        if (mag > 0.001) {
          moveX = (ix / mag) * GAME_CONSTANTS.PLAYER_SPEED * dt;
          moveZ = (iz / mag) * GAME_CONSTANTS.PLAYER_SPEED * dt;
        }
      }
    }

    const otherPositions: Array<{ x: number; z: number }> = [];
    if (this.localAlive) {
      for (const vis of this.remotePlayers.values()) {
        if (vis.alive) {
          otherPositions.push({ x: vis.curX, z: vis.curZ });
        }
      }
    }

    const prevX = this.localX;
    const prevZ = this.localZ;
    if (isDashing || isKnockedBack) {
      // Sub-step high-speed dash/knockback displacement through arena (& body for dash) collision checks
      const totalStep = Math.hypot(moveX, moveZ);
      const steps = Math.max(1, Math.ceil(totalStep / 0.35));
      const stepX = moveX / steps;
      const stepZ = moveZ / steps;
      let curX = this.localX;
      let curZ = this.localZ;
      for (let i = 0; i < steps; i++) {
        const resolved = resolveArenaCollision(curX + stepX, curZ + stepZ);
        if (!isKnockedBack && otherPositions.length > 0) {
          const separated = resolvePlayerSeparation(resolved.x, resolved.z, otherPositions);
          const clamped = resolveArenaCollision(separated.x, separated.z);
          curX = clamped.x;
          curZ = clamped.z;
        } else {
          curX = resolved.x;
          curZ = resolved.z;
        }
      }
      this.localX = curX;
      this.localZ = curZ;
    } else {
      const resolved = resolveArenaCollision(this.localX + moveX, this.localZ + moveZ);
      if (otherPositions.length > 0) {
        const separated = resolvePlayerSeparation(resolved.x, resolved.z, otherPositions);
        const clamped = resolveArenaCollision(separated.x, separated.z);
        this.localX = clamped.x;
        this.localZ = clamped.z;
      } else {
        this.localX = resolved.x;
        this.localZ = resolved.z;
      }
    }

    const movedDist = Math.hypot(this.localX - prevX, this.localZ - prevZ);
    if (movedDist > 0.002 && this.localAlive && !isKnockedBack && !isDashing) {
      this.localWalkBob = (this.localWalkBob + movedDist * 3.1) % (Math.PI * 2);
      this.localWalkBobWeight = THREE.MathUtils.damp(this.localWalkBobWeight, 1, 12, dt);
      this.localStepAccum += movedDist;
      if (this.localStepAccum >= 2.12) {
        this.localStepAccum = 0;
        this.audio.playFootstep(resolveFootstepBank(this.activeMapId, this.localX, this.localZ));
      }
    } else {
      this.localStepAccum = 0;
      this.localWalkBobWeight = THREE.MathUtils.damp(this.localWalkBobWeight, 0, 10, dt);
      if (this.localWalkBobWeight < 0.001) {
        this.localWalkBobWeight = 0;
        this.localWalkBob = 0;
      }
    }

    // Subtle weaponless head bob + camera roll tilt on strafe/knockback + FOV kick on dash
    const bobY = this.localAlive && !isKnockedBack
      ? Math.sin(this.localWalkBob) * 0.042 * this.localWalkBobWeight
      : 0;
    const targetFov = isDashing ? 89 : 75;
    this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 11, dt);
    if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    const strafeTilt = isKnockedBack
      ? knockbackRoll
      : (this.keys.has('KeyA') ? 0.022 : 0) + (this.keys.has('KeyD') ? -0.022 : 0);
    this.currentRoll = THREE.MathUtils.damp(this.currentRoll, this.localAlive ? strafeTilt : 0, 10, dt);

    // Subtle glitch jitter if stunned by a decoy trap
    const stunShakeX = stunned ? (Math.random() - 0.5) * 0.035 : 0;
    const stunShakeY = stunned ? (Math.random() - 0.5) * 0.035 : 0;

    this.camera.position.set(
      this.localX + stunShakeX,
      (this.localAlive ? GAME_CONSTANTS.EYE_HEIGHT : 2.6) + bobY + knockbackY + stunShakeY,
      this.localZ,
    );
    this.camera.rotation.set(this.localPitch, this.localYaw, this.currentRoll, 'YXZ');

    // Animate first-person gloved viewmodel & comic dash lines
    this.updateViewmodelAndDashLines(dt, nowPerf / 1000, isKnockedBack ? 0 : movedDist, isDashing);

    // Emit local transform at 20Hz only while alive
    if (this.localAlive && nowPerf - this.lastMoveEmitAt >= GAME_CONSTANTS.TICK_INTERVAL_MS) {
      this.lastMoveEmitAt = nowPerf;
      this.callbacks.onSendMove(this.localX, knockbackY, this.localZ, this.localYaw);
    }
  }

  private updateViewmodelAndDashLines(
    dt: number,
    timeSec: number,
    distance: number,
    isDashing: boolean,
  ): void {
    if (this.viewmodelGroup && this.leftHandGroup && this.rightHandGroup) {
      const showHands = this.activePlaying && this.localAlive;
      this.viewmodelGroup.visible = showHands;

      if (showHands) {
        // Decay spring gestures & mouse-look inertia sway smoothly
        this.dashGesture = THREE.MathUtils.damp(this.dashGesture, 0, 10, dt);
        this.hackGestureLeft = THREE.MathUtils.damp(this.hackGestureLeft, 0, 14, dt);
        this.hackGestureRight = THREE.MathUtils.damp(this.hackGestureRight, 0, 14, dt);
        this.cheerGesture = THREE.MathUtils.damp(this.cheerGesture, 0, 6.5, dt);
        this.punchGesture = Math.max(0, this.punchGesture - dt / 0.29);
        this.handLagX = THREE.MathUtils.damp(this.handLagX, this.handSwayX, 18, dt);
        this.handLagY = THREE.MathUtils.damp(this.handLagY, this.handSwayY, 18, dt);
        this.handSwayX = THREE.MathUtils.damp(this.handSwayX, 0, 10, dt);
        this.handSwayY = THREE.MathUtils.damp(this.handSwayY, 0, 10, dt);

        const speed = distance / Math.max(dt, 0.001);
        const intensity = Math.min(1, speed / GAME_CONSTANTS.PLAYER_SPEED);
        this.smoothHandWalk = THREE.MathUtils.damp(this.smoothHandWalk, intensity, 11, dt);
        this.handPhase = (this.handPhase + distance * 2.85) % (2 * Math.PI);
        const rawStrafe = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
        const rawFwd = (this.forwardPressed ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
        this.smoothHandStrafe = THREE.MathUtils.damp(this.smoothHandStrafe, rawStrafe, 10, dt);

        const w = this.smoothHandWalk * this.localWalkBobWeight;
        const idleW = 1 - this.smoothHandWalk;
        const swing = Math.sin(this.handPhase) * w * (rawFwd < 0 ? -0.7 : 1);
        const lift = Math.sin(2 * this.handPhase) * w;

        // A fast extension and small undershoot before settling back at rest.
        const elapsed = 1 - this.punchGesture;
        const jab = THREE.MathUtils.smoothstep(elapsed, 0, 0.22)
          * (1 - THREE.MathUtils.smoothstep(elapsed, 0.31, 0.79))
          - 0.075 * Math.sin(Math.PI * THREE.MathUtils.smoothstep(elapsed, 0.69, 1));
        const width = Math.min(0.55, this.camera.aspect * 0.32);
        for (let side = -1; side <= 1; side += 2) {
          const hand = side < 0 ? this.leftHandGroup : this.rightHandGroup;
          const tap = side < 0 ? this.hackGestureLeft : this.hackGestureRight;
          const strike = this.punchHandSide === side ? jab : 0;
          const breath = Math.sin(timeSec * 2.35 + side * 0.18) * 0.005 * (0.4 + 0.6 * idleW);
          const dash = this.dashGesture;
          const cheer = Math.sin(this.cheerGesture * Math.PI);
          const armForward = -side * swing * (1 - strike * 0.75);
          const armLiftY = Math.max(0, armForward) * 0.026;
          const armPushZ = armForward > 0 ? armForward * 0.068 : armForward * 0.028;
          hand.position.set(
            side * width * (1 - strike * 0.64)
              + 0.008 * swing - this.smoothHandStrafe * 0.015 + this.handLagX * 0.45,
            -0.402 + armLiftY + 0.004 * lift + breath + this.handLagY * 0.28
              + tap * 0.009 + cheer * 0.013 + strike * 0.258,
            -0.53 - armPushZ - dash * 0.025 - tap * 0.017 - strike * 0.272,
          );
          hand.rotation.set(
            0.075 + armForward * 0.11 + this.handLagY + tap * 0.06 + cheer * 0.05 + strike * 0.245,
            side * (0.34 + strike * 0.16) + this.handLagX - swing * 0.045,
            side * (0.44 + breath * 2 - armForward * 0.04 - strike * 0.36)
              - this.smoothHandStrafe * 0.055 + this.currentRoll + this.handLagX,
          );
        }
      }
    }

    // Playful white comic-like speed lines during Dash burst
    if (this.dashLinesGroup) {
      const targetIntensity = isDashing ? 1 : 0;
      this.dashLineIntensity = THREE.MathUtils.damp(this.dashLineIntensity, targetIntensity, 14, dt);
      const visible = this.activePlaying && this.dashLineIntensity > 0.02;
      this.dashLinesGroup.visible = visible;

      if (visible) {
        this.dashLinesGroup.rotation.z = Math.sin(timeSec * 28) * 0.04;
        for (let i = 0; i < this.dashLineMats.length; i++) {
          const pulse = 0.55 + 0.45 * Math.sin(timeSec * 36 + i * 1.7);
          this.dashLineMats[i].opacity = this.dashLineIntensity * 0.72 * pulse;
        }
      }
    }
  }

  private updateRemoteInterpolation(
    map: Map<string, RemoteVisual>,
    dt: number,
    timeSec: number,
    nowPerf: number,
  ): void {
    const posAlpha = 1 - Math.exp(-14 * dt);
    const rotAlpha = 1 - Math.exp(-13 * dt);
    const visualAlpha = 1 - Math.exp(-Math.LN2 * dt / 0.09);

    for (const [id, vis] of map.entries()) {
      if (!vis.alive) continue;

      const prevX = vis.curX;
      const prevZ = vis.curZ;
      const root = vis.avatar.group;
      const prevRotY = root.rotation.y;

      const sinceSnapSec = Math.max(0, (nowPerf - vis.lastSnapPerf) / 1000);
      if (sinceSnapSec <= 0.1) {
        if (Math.hypot(vis.velX, vis.velZ) > 0.05) {
          const pred = resolveArenaCollision(vis.targetX + vis.velX * dt, vis.targetZ + vis.velZ * dt);
          vis.targetX = pred.x;
          vis.targetZ = pred.z;
        }
      } else {
        const decay = Math.exp(-14 * dt);
        vis.velX *= decay;
        vis.velZ *= decay;
      }

      const snapped = Math.hypot(vis.targetX - vis.curX, vis.targetZ - vis.curZ) > 6;
      if (snapped) {
        vis.curX = vis.targetX;
        vis.curY = vis.targetY;
        vis.curZ = vis.targetZ;
        vis.curRotY = vis.targetRotY;
      } else {
        vis.curX += (vis.targetX - vis.curX) * posAlpha;
        vis.curY += (vis.targetY - vis.curY) * posAlpha;
        vis.curZ += (vis.targetZ - vis.curZ) * posAlpha;
        vis.curRotY = normalizeAngle(
          vis.curRotY + shortestAngleDelta(vis.curRotY, vis.targetRotY) * rotAlpha,
        );
      }

      root.position.set(vis.curX, vis.curY, vis.curZ);
      // Follow the target independently of curRotY, which also drives punch checks.
      root.rotation.y = snapped ? vis.curRotY : normalizeAngle(
        prevRotY + shortestAngleDelta(prevRotY, vis.targetRotY) * visualAlpha,
      );
      // Horizontal camera clearance with hysteresis, independent of collision
      // and gameplay visibility. Never leave a hidden model stuck on respawn.
      const cameraX = vis.curX - this.camera.position.x;
      const cameraZ = vis.curZ - this.camera.position.z;
      const clearance = root.visible ? 0.85 : 1;
      root.visible = !this.localAlive || cameraX * cameraX + cameraZ * cameraZ >= clearance * clearance;

      const dx = snapped ? 0 : vis.curX - prevX;
      const dz = snapped ? 0 : vis.curZ - prevZ;
      const frameDist = Math.hypot(dx, dz);
      const invDt = dt > 0.0001 ? 1 / dt : 0;
      const vx = dx * invDt;
      const vz = dz * invDt;
      const rawSpeed = Math.hypot(vx, vz);

      if (snapped) {
        vis.smoothSpeed = 0;
        vis.smoothVx = 0;
        vis.smoothVz = 0;
      } else {
        const speedDamp = rawSpeed < vis.smoothSpeed ? 14 : 10;
        vis.smoothSpeed = THREE.MathUtils.damp(vis.smoothSpeed, rawSpeed, speedDamp, dt);
        vis.smoothVx = THREE.MathUtils.damp(vis.smoothVx, vx, 16, dt);
        vis.smoothVz = THREE.MathUtils.damp(vis.smoothVz, vz, 16, dt);
      }
      const sinYaw = Math.sin(root.rotation.y);
      const cosYaw = Math.cos(root.rotation.y);
      const forwardSpeed = -vis.smoothVx * sinYaw - vis.smoothVz * cosYaw;
      const strafeSpeed = vis.smoothVx * cosYaw - vis.smoothVz * sinYaw;

      const frameRotDelta = snapped ? 0 : shortestAngleDelta(prevRotY, root.rotation.y);
      const turnRate = frameRotDelta / Math.max(dt, 0.016);

      if (!snapped && (vis.smoothSpeed > 0.12 || rawSpeed > 0.12)) {
        if (frameDist > 1e-5) {
          vis.stepAccum += frameDist;
          if (vis.stepAccum >= 2.12) {
            vis.stepAccum = 0;
            this.audio.playSpatialFootstep(
              id,
              vis.curX,
              vis.curY,
              vis.curZ,
              vis.avatar.isDecoy ? 0.55 : 0.78,
              resolveFootstepBank(this.activeMapId, vis.curX, vis.curZ, vis.curY),
            );
          }
        }
      }

      this.audio.updateEntityPosition(id, vis.curX, vis.curY + 0.3, vis.curZ);
      vis.avatar.setWalkCycle(
        frameDist, forwardSpeed, strafeSpeed, vis.stunned, timeSec, turnRate, dt,
      );
    }
  }

  private updateSmokes(nowEpoch: number, timeSec: number): void {
    const totalDurationSec = GAME_CONSTANTS.SMOKE_DURATION_MS / 1000;
    const fadeDurationSec = 0.9; // Dense for first ~2.6s, smooth dissipation over final ~0.9s

    for (const sv of this.smokeVisuals.values()) {
      const ageSec = Math.max(0, (nowEpoch - sv.createdAt) / 1000);
      const remainSec = Math.max(0, Math.min(totalDurationSec, (sv.expiresAt - nowEpoch) / 1000));
      // Playful bouncy bubble pop-in scaling
      const pop = ageSec < 0.45 ? 1 + Math.sin((ageSec / 0.45) * Math.PI) * 0.12 : 1;
      const expand = Math.min(1, 0.25 + ageSec * 1.55) * pop;
      const fadeLinear = remainSec < fadeDurationSec ? remainSec / fadeDurationSec : 1;
      const fadeOut = fadeLinear * fadeLinear * (3 - 2 * fadeLinear);
      const dissipateScale = 0.78 + 0.22 * fadeOut;
      const dissipateLift = (1 - fadeOut) * 0.35;

      for (let i = 0; i < sv.spheres.length; i++) {
        const mesh = sv.spheres[i];
        const off = sv.offsets[i];
        const swayX = Math.sin(timeSec * 1.15 + i * 1.4) * 0.16;
        const swayY = Math.cos(timeSec * 1.35 + i * 1.1) * 0.1;
        const bubbleSquish = 1 + Math.sin(timeSec * 2.4 + i) * 0.04;
        mesh.position.set(
          off.x * expand + swayX,
          off.y * expand + swayY + dissipateLift,
          off.z * expand,
        );
        mesh.scale.setScalar(sv.baseScales[i] * expand * bubbleSquish * dissipateScale);
        const mat = mesh.material as THREE.MeshStandardMaterial;
        mat.opacity = 0.92 * fadeOut;
      }
    }
  }

  private updateRedZoneVisual(timeSec: number): void {
    if (
      !this.redZoneGroup ||
      !this.redZoneOuterRingMat ||
      !this.redZoneInnerRingMat ||
      !this.redZoneBeamMat ||
      !this.redZoneBeamMesh ||
      !this.redZoneSparksMesh ||
      !this.redZoneSparksMat
    ) {
      return;
    }

    const redZone = this.latestSnapshot?.redZone;
    if (!this.activePlaying || !redZone || !redZone.active) {
      this.redZoneGroup.visible = false;
      if (this.redZoneNightLight) this.redZoneNightLight.intensity = 0;
      this.redZoneLocalSafe = false;
      this.audio.updateRedZoneSiren(false, 0, false, this.localAlive);
      return;
    }

    this.redZoneGroup.visible = true;

    if (this.localAlive && Math.hypot(this.localX, this.localZ) <= GAME_CONSTANTS.RED_ZONE_RADIUS) {
      this.redZoneLocalSafe = true;
    }

    const isSafe =
      this.redZoneLocalSafe ||
      (this.localPlayerId !== null && redZone.taggedIds.includes(this.localPlayerId));

    this.audio.updateRedZoneSiren(
      Boolean(this.activePlaying && redZone?.active),
      redZone?.timeLeft ?? 0,
      isSafe,
      this.localAlive,
    );

    // Switch vibrant red/yellow beacon to translucent green once local player tags in
    const outerColor = isSafe ? 0x22c55e : 0xff2e4c;
    const innerColor = isSafe ? 0x86efac : 0xfacc15;
    const beamColor = isSafe ? 0x22c55e : 0xff3b54;
    const sparkColor = isSafe ? 0xbbf7d0 : 0xffe066;

    this.redZoneOuterRingMat.color.setHex(outerColor);
    this.redZoneInnerRingMat.color.setHex(innerColor);
    this.redZoneBeamMat.color.setHex(beamColor);
    this.redZoneSparksMat.color.setHex(sparkColor);

    const pulse = Math.sin(timeSec * 5.2);
    const nightBoost = this.currentNightMode ? 0.14 : 0;
    this.redZoneOuterRingMat.opacity = Math.min(1, 0.86 + pulse * 0.12 + nightBoost * 0.6);
    this.redZoneInnerRingMat.opacity = Math.min(1, 0.82 - pulse * 0.1 + nightBoost * 0.6);
    const cameraRadius = Math.hypot(this.camera.position.x, this.camera.position.z);
    const edgeDistance = Math.abs(cameraRadius - GAME_CONSTANTS.RED_ZONE_RADIUS);
    const wallFade = THREE.MathUtils.smoothstep(edgeDistance, 0.28, 2.2);
    this.redZoneBeamMat.opacity = wallFade * Math.min(0.92, (isSafe ? 0.48 : 0.6) + pulse * 0.12 + nightBoost);
    this.redZoneBeamMesh.visible = wallFade > 0;
    this.redZoneSparksMat.opacity = this.currentNightMode ? 1.0 : 0.92;

    if (this.redZoneNightLight) {
      if (this.redZoneNightLight.visible) {
        this.redZoneNightLight.color.setHex(beamColor);
        this.redZoneNightLight.intensity = 7.5 + pulse * 1.4;
      } else {
        this.redZoneNightLight.intensity = 0;
      }
    }

    const scaleY = 1.0 + Math.sin(timeSec * 3.8) * 0.04;
    this.redZoneBeamMesh.scale.set(1, scaleY, 1);
    this.redZoneBeamMesh.position.y = 0.03 + (3.5 * scaleY) / 2;

    // Animate playful rising spark/data particles spiraling upward inside the 3.5-unit beacon
    for (let i = 0; i < this.redZoneSparks.length; i++) {
      const sp = this.redZoneSparks[i];
      const progress = (sp.phase + timeSec * sp.speed) % 1;
      const y = 0.1 + progress * 3.45;
      const swirlAngle = sp.angle + timeSec * 1.15 + progress * 1.6;
      const fadeScale = Math.sin(progress * Math.PI) * sp.scale;

      _sparkDummy.position.set(
        Math.cos(swirlAngle) * sp.radius,
        y,
        Math.sin(swirlAngle) * sp.radius,
      );
      _sparkDummy.rotation.set(timeSec * 3 + i, timeSec * 2.2 + i, 0);
      // Keep nearby particles from flashing across the screen as the wall fades.
      const sparkDistanceSq = _sparkDummy.position.distanceToSquared(this.camera.position);
      _sparkDummy.scale.setScalar(fadeScale * THREE.MathUtils.smoothstep(sparkDistanceSq, 0.16, 1.44));
      _sparkDummy.updateMatrix();
      this.redZoneSparksMesh.setMatrixAt(i, _sparkDummy.matrix);
    }
    this.redZoneSparksMesh.instanceMatrix.needsUpdate = true;
  }

  private updateEnvironmentMotion(dt: number, timeSec: number): void {
    if (this.graphicsQuality === 'low') return;
    // Gently drift puffy Sports Yard clouds when Sports Yard is active
    if (this.sportsYardCloudsGroup.visible) {
      for (let i = 0; i < this.clouds.length; i++) {
        const c = this.clouds[i];
        c.angle += c.speed * dt;
        c.group.position.set(
          Math.cos(c.angle) * c.orbitRadius,
          c.baseY + Math.sin(timeSec * 0.35 + c.bobOffset) * 0.35,
          Math.sin(c.angle) * c.orbitRadius,
        );
        c.group.rotation.y = -c.angle + Math.PI / 2;
      }
    }

    // Gentle twinkling starlight when Night Mode is active
    if (this.currentNightMode) {
      if (this.nightStarsPrimaryMat && this.nightStarsSecondaryMat) {
        this.nightStarsPrimaryMat.opacity = 0.88 + Math.sin(timeSec * 2.1) * 0.12;
        this.nightStarsSecondaryMat.opacity = 0.78 + Math.cos(timeSec * 2.9 + 1.2) * 0.16;
      }
      if (this.nightStarsSparkleMat) {
        this.nightStarsSparkleMat.opacity = 0.88 + Math.sin(timeSec * 3.4 + 0.6) * 0.12;
      }
    }
  }

  private updateParticles(dt: number, nowPerf: number): void {
    for (let i = this.confettiParticles.length - 1; i >= 0; i--) {
      const p = this.confettiParticles[i];
      const age = (nowPerf - p.bornAt) / 1000;
      if (age >= p.lifeSec) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.confettiParticles.splice(i, 1);
        continue;
      }

      // Lighter floaty gravity + sideways air flutter for confetti ribbons
      const gravity = p.isStar ? 7.8 : 4.2;
      p.vel.y -= gravity * dt;
      const drag = p.isStar ? 0.985 : 0.955;
      p.vel.x *= drag;
      p.vel.z *= drag;

      p.mesh.position.addScaledVector(p.vel, dt);
      if (!p.isStar) {
        p.mesh.position.x += Math.sin(age * 9 + p.flutterPhase) * 0.42 * dt;
        p.mesh.position.z += Math.cos(age * 8 + p.flutterPhase) * 0.42 * dt;
      }

      if (p.mesh.position.y < 0.06) {
        p.mesh.position.y = 0.06;
        p.vel.y *= -0.35;
        p.vel.x *= 0.7;
        p.vel.z *= 0.7;
      }

      p.mesh.rotation.x += p.rotVel.x * dt;
      p.mesh.rotation.y += p.rotVel.y * dt;
      p.mesh.rotation.z += p.rotVel.z * dt;

      const t = 1 - age / p.lifeSec;
      const fade = Math.min(1, t * 2.2);
      p.mesh.scale.setScalar(Math.max(0.01, (p.isStar ? 1.15 : 1.0) * (0.45 + 0.55 * fade)));
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = fade;
    }
  }

  /**
   * Rear-Danger check:
   * Every frame checks if any live enemy is within 9 units behind the player
   * (dot product between forward vector and direction-to-enemy < -0.35)
   * and has an unobstructed raycast line-of-sight (no walls or smoke blocking).
   */
  private updateRearDanger(nowEpoch: number): void {
    if (!this.activePlaying || !this.localAlive || !this.latestSnapshot) {
      this.audio.setRearDanger(0);
      this.reportRearDanger(0);
      return;
    }

    const { fx, fz } = forwardFromRotY(this.localYaw);
    let maxIntensity = 0;
    const smokes = this.latestSnapshot.smokes;

    for (const vis of this.remotePlayers.values()) {
      if (!vis.alive) continue;

      const dx = vis.curX - this.localX;
      const dz = vis.curZ - this.localZ;
      const dist = Math.hypot(dx, dz);

      if (dist > GAME_CONSTANTS.REAR_DANGER_RANGE || dist < 0.15) continue;

      const dirX = dx / dist;
      const dirZ = dz / dist;
      const dot = fx * dirX + fz * dirZ;
      if (dot >= GAME_CONSTANTS.REAR_DANGER_DOT_THRESHOLD) continue;

      // Smoke cloud physically breaks rear line-of-sight
      if (isOccludedBySmoke(this.localX, this.localZ, vis.curX, vis.curZ, smokes, nowEpoch)) {
        continue;
      }

      // Fast analytical 2D line-of-sight check against active arena walls
      if (hasWallLineOfSight(this.localX, this.localZ, vis.curX, vis.curZ)) {
        const proximity = Math.max(
          0.18,
          Math.min(1, 1 - (dist - 1.5) / (GAME_CONSTANTS.REAR_DANGER_RANGE - 1.5)),
        );
        if (proximity > maxIntensity) {
          maxIntensity = proximity;
        }
      }
    }

    this.audio.setRearDanger(maxIntensity);
    this.reportRearDanger(maxIntensity);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const nowPerf = performance.now();
    const dt = Math.min(0.08, Math.max(0.001, (nowPerf - this.lastFrameTime) / 1000));
    this.lastFrameTime = nowPerf;
    const serverNow = this.getServerNow();
    const timeSec = nowPerf / 1000;

    this.updateEnvironmentMotion(dt, timeSec);
    if (this.activeMapId === 'sports_yard') {
      this.sportsYardMap?.update?.(dt);
    }
    this.customMap?.update?.(dt);

    if (this.activePlaying) {
      this.updateLocalController(dt, nowPerf, serverNow);
      this.updateRemoteInterpolation(this.remotePlayers, dt, timeSec, nowPerf);
      this.updateRemoteInterpolation(this.remoteDecoys, dt, timeSec, nowPerf);
      this.updateSmokes(serverNow, timeSec);
      this.updateRedZoneVisual(timeSec);
      this.updateParticles(dt, nowPerf);
      this.audio.updateListener(this.camera);
      this.updateRearDanger(serverNow);
      this.updatePunchPrompt(serverNow, nowPerf);
    } else {
      // Aerial orbit preview over the active arena while in Lobby / Ended
      this.orbitAngle += dt * 0.14;
      const isOasis = this.activeMapId === 'sunken_oasis';
      const radius = isOasis ? 17.6 : 20.5;
      const baseY = isOasis ? 11.4 : 10.2;
      this.camera.position.set(
        Math.cos(this.orbitAngle) * radius,
        baseY + Math.sin(this.orbitAngle * 1.5) * 0.85,
        Math.sin(this.orbitAngle) * radius,
      );
      this.camera.lookAt(0, 1.6, 0);
      this.updateParticles(dt, nowPerf);
    }

    if (this.lowSkyDomeMesh?.visible) {
      this.lowSkyDomeMesh.position.set(this.camera.position.x, 0, this.camera.position.z);
    }

    this.renderer.info.reset();
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    if (this.viewmodelGroup?.visible) {
      this.viewmodelCamera.rotation.copy(this.camera.rotation);
      if (this.viewmodelCamera.fov !== this.camera.fov) {
        this.viewmodelCamera.fov = this.camera.fov;
        this.viewmodelCamera.updateProjectionMatrix();
      }
      this.renderer.clearDepth();
      this.renderer.render(this.viewmodelScene, this.viewmodelCamera);
    }

    this.perfFrameCount++;
    const nowMs = performance.now();
    const elapsed = nowMs - this.perfLastLogMs;
    if (elapsed >= 1000) {
      const fps = Math.round((this.perfFrameCount * 1000) / elapsed);
      if (this.perfLogEnabled) {
        const { calls, triangles } = this.renderer.info.render;
        const { geometries, textures } = this.renderer.info.memory;
        console.log(
          `[PERF] map=${this.activeMapId} mode=${this.currentNightMode ? 'night' : 'day'} gfx=${this.graphicsQuality} | FPS: ${fps} | calls: ${calls} | tris: ${triangles} | geos: ${geometries} | tex: ${textures}`,
        );
      }

      this.perfFrameCount = 0;
      this.perfLastLogMs = nowMs;
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  dispose(): void {
    this.disposed = true;
    const win = window as unknown as { __togglePerfLog?: () => boolean };
    if (win.__togglePerfLog === this.togglePerfLog) {
      delete win.__togglePerfLog;
    }
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('contextmenu', this.handleContextMenu);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('mousemove', this.handleMouseMove);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.exitPointerLock();
    this.clearDynamicEntities();

    for (const p of this.confettiParticles) {
      this.scene.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    this.confettiParticles = [];

    if (this.customMap) {
      this.scene.remove(this.customMap.root);
      this.customMap.dispose();
      this.customMap = null;
    }

    if (this.sportsYardMap) {
      this.sportsYardGroup.remove(this.sportsYardMap.root);
      this.scene.remove(this.sportsYardGroup);
      this.sportsYardMap.dispose();
      this.sportsYardMap = null;
    }

    this.sharedConfettiGeo.dispose();
    this.sharedStarGeo.dispose();
    this.sharedSmokeGeo.dispose();
    this.sharedSmokeLowGeo.dispose();
    for (const m of this.smokePaletteMats) m.dispose();
    for (const m of this.smokeLowPaletteMats) m.dispose();
    for (const d of this.arenaDisposables) d.dispose();
    this.lowCloudsInstanced?.dispose();

    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
