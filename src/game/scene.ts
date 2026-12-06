import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ARENA_WALLS,
  forwardFromRotY,
  isOccludedBySmoke,
  normalizeAngle,
  resolveArenaCollision,
  shortestAngleDelta,
} from '../shared/arena.ts';
import { GAME_CONSTANTS } from '../shared/types.ts';
import type { DecoySnapshot, GameEvent, PlayerSnapshot, RoomSnapshot, SmokeSnapshot } from '../shared/types.ts';
import { SpatialAudioEngine } from './audio.ts';
import { createAgentAvatar } from './avatars.ts';
import type { AgentAvatar } from './avatars.ts';

// Pre-allocated scratch math objects (zero GC in render loop)
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _vecA = new THREE.Vector3();
const _worldUp = new THREE.Vector3(0, 1, 0);
const _dashForward = new THREE.Vector3();
const _dashRight = new THREE.Vector3();
const _dashDir = new THREE.Vector3();

interface RemoteVisual {
  avatar: AgentAvatar;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetRotY: number;
  curX: number;
  curY: number;
  curZ: number;
  curRotY: number;
  walkPhase: number;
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

interface ShatterParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  bornAt: number;
  lifeSec: number;
}

export interface EngineCallbacks {
  onSendMove: (x: number, y: number, z: number, rotY: number) => void;
  onPointerLockChange: (locked: boolean) => void;
  onRearDangerChange: (intensity: number) => void;
  onDashTrigger: () => void;
  onDecoyTrigger: () => void;
  onSmokeTrigger: () => void;
  onDigitTyped: (digit: string) => void;
  onBackspace: () => void;
  onMuteToggle: () => void;
  getMouseSensitivity?: () => number;
  onWebglContextChange?: (lost: boolean) => void;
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

function createFloorGridTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0B1120';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle recessed dark tiles
  ctx.fillStyle = '#0E1629';
  ctx.fillRect(8, 8, 240, 240);
  ctx.fillRect(264, 8, 240, 240);
  ctx.fillRect(8, 264, 240, 240);
  ctx.fillRect(264, 264, 240, 240);

  // Fine sub-grid lines
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 254, 254);
  ctx.strokeRect(257, 1, 254, 254);
  ctx.strokeRect(1, 257, 254, 254);
  ctx.strokeRect(257, 257, 254, 254);

  // Main glowing cyan grid border
  ctx.strokeStyle = 'rgba(6, 182, 212, 0.28)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 508, 508);

  // Corner intersection accents
  ctx.fillStyle = 'rgba(6, 182, 212, 0.6)';
  ctx.fillRect(0, 0, 10, 10);
  ctx.fillRect(502, 0, 10, 10);
  ctx.fillRect(0, 502, 10, 10);
  ctx.fillRect(502, 502, 10, 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(11, 11);
  tex.anisotropy = Math.max(1, maxAnisotropy);
  return tex;
}

function createWallPanelTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#121A2C';
  ctx.fillRect(0, 0, 512, 512);

  // Architectural beveled panels
  ctx.fillStyle = '#162036';
  ctx.fillRect(16, 18, 226, 220);
  ctx.fillRect(270, 18, 226, 220);
  ctx.fillRect(16, 272, 226, 220);
  ctx.fillRect(270, 272, 226, 220);

  // Panel seams
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
  ctx.lineWidth = 3;
  ctx.strokeRect(16, 18, 226, 220);
  ctx.strokeRect(270, 18, 226, 220);
  ctx.strokeRect(16, 272, 226, 220);
  ctx.strokeRect(270, 272, 226, 220);

  // Subtle horizontal vent lines
  ctx.fillStyle = '#0A101E';
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(36, 300 + i * 16, 186, 6);
    ctx.fillRect(290, 300 + i * 16, 186, 6);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  return tex;
}

function createVerticalFadeAlphaTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Canvas y=0 maps to cylinder top (transparent), y=256 maps to bottom ring (bright)
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#000000');
  grad.addColorStop(0.32, '#2a2a2a');
  grad.addColorStop(0.7, '#999999');
  grad.addColorStop(0.92, '#ffffff');
  grad.addColorStop(1.0, '#ffffff');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 16, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

export class BackstabberEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  readonly audio: SpatialAudioEngine;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private wallMeshes: THREE.Mesh[] = [];
  private maxAnisotropy: number;

  // Lifecycle & loop
  private disposed = false;
  private frameId = 0;
  private lastFrameTime = performance.now();
  private lastMoveEmitAt = 0;

  // Game mode & state
  private activePlaying = false;
  private localPlayerId: string | null = null;
  private latestSnapshot: RoomSnapshot | null = null;
  private pointerLocked = false;
  private orbitAngle = 0;

  // Local first-person kinematics
  private localX = 0;
  private localZ = 18;
  private localYaw = 0;
  private localPitch = 0;
  private localAlive = true;
  private localStunnedUntil = 0;
  private localWalkBob = 0;
  private localStepAccum = 0;
  private currentFov = 75;
  private currentRoll = 0;

  // Dash burst state
  private dashEndTime = 0;
  private dashDirX = 0;
  private dashDirZ = 0;

  // Input keys
  private keys = new Set<string>();

  // Visual pools
  private remotePlayers: Map<string, RemoteVisual> = new Map();
  private remoteDecoys: Map<string, RemoteVisual> = new Map();
  private smokeVisuals: Map<string, SmokeVisual> = new Map();
  private shatterParticles: ShatterParticle[] = [];
  private sharedShardGeo: THREE.OctahedronGeometry;
  private sharedSmokeGeo: THREE.IcosahedronGeometry;
  private sharedSmokeMat: THREE.MeshStandardMaterial;
  private arenaDisposables: Array<{ dispose: () => void }> = [];

  // Rear danger tracking
  private lastReportedDanger = -1;

  // Timed anti-camping Red Zone marker at (0, 0)
  private redZoneGroup: THREE.Group | null = null;
  private redZoneRingMat: THREE.MeshBasicMaterial | null = null;
  private redZoneBeamMat: THREE.MeshBasicMaterial | null = null;
  private redZoneBeamMesh: THREE.Mesh | null = null;
  private redZoneLocalSafe = false;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.audio = new SpatialAudioEngine();

    this.isSoftwareGl = detectSoftwareGl();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    this.maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();

    const canvas = this.renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    container.appendChild(canvas);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x070b14);
    this.scene.fog = new THREE.FogExp2(0x090e1a, 0.022);

    this.camera = new THREE.PerspectiveCamera(
      75,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.1,
      110,
    );
    this.camera.rotation.order = 'YXZ';

    // Mandatory RoomEnvironment studio reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    this.arenaDisposables.push(envTex);
    pmrem.dispose();

    // Shared geometries/materials for particles & smoke
    this.sharedShardGeo = new THREE.OctahedronGeometry(0.14, 0);
    this.sharedSmokeGeo = new THREE.IcosahedronGeometry(1.15, 2);
    this.sharedSmokeMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      emissive: 0x0e2a3d,
      emissiveIntensity: 0.45,
      roughness: 0.92,
      metalness: 0.05,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    });

    this.buildLighting();
    this.buildArena();
    this.buildRedZoneMarker();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.lastFrameTime = performance.now();
    this.tick();
  }

  private buildLighting(): void {
    // Cool sky / deep slate ground hemisphere fill
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.85);
    this.scene.add(hemi);

    // Warm/crisp key directional light with tight orthographic shadow frustum
    const keyLight = new THREE.DirectionalLight(0xfff1e0, 1.35);
    keyLight.position.set(16, 28, 12);
    if (!this.isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 70;
      keyLight.shadow.camera.left = -26;
      keyLight.shadow.camera.right = 26;
      keyLight.shadow.camera.top = 26;
      keyLight.shadow.camera.bottom = -26;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(keyLight);

    // Subtle cyan & magenta rim lights on opposite arena edges
    const cyanFill = new THREE.DirectionalLight(0x06b6d4, 0.5);
    cyanFill.position.set(-20, 10, -20);
    this.scene.add(cyanFill);

    const magentaFill = new THREE.DirectionalLight(0xec4899, 0.42);
    magentaFill.position.set(20, 10, 20);
    this.scene.add(magentaFill);
  }

  private buildArena(): void {
    const size = GAME_CONSTANTS.ARENA_HALF * 2;

    // 1. Cyber Grid Floor
    const floorTex = createFloorGridTexture(this.maxAnisotropy);
    const floorGeo = new THREE.PlaneGeometry(size, size);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.42,
      metalness: 0.35,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);
    this.arenaDisposables.push(floorTex, floorGeo, floorMat);

    // 2. Subtle Glowing Center Floor Emblem (polygonOffset prevents Z-fighting)
    const ringGeo = new THREE.RingGeometry(2.6, 2.82, 48);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      transparent: true,
      opacity: 0.45,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.01;
    this.scene.add(ring);
    this.arenaDisposables.push(ringGeo, ringMat);

    // 3. Shared Wall & Neon Accent Materials
    const wallTex = createWallPanelTexture(this.maxAnisotropy);
    const wallMat = new THREE.MeshStandardMaterial({
      map: wallTex,
      color: 0x94a3b8,
      roughness: 0.64,
      metalness: 0.32,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.32,
      metalness: 0.72,
    });
    const cyanNeonMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.8,
      roughness: 0.2,
      metalness: 0.1,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const magentaNeonMat = new THREE.MeshStandardMaterial({
      color: 0xec4899,
      emissive: 0xec4899,
      emissiveIntensity: 1.8,
      roughness: 0.2,
      metalness: 0.1,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.arenaDisposables.push(wallTex, wallMat, capMat, cyanNeonMat, magentaNeonMat);

    // Build all arena walls, pillars, L-blocks, and flanking corridor partitions
    for (const w of ARENA_WALLS) {
      const width = w.maxX - w.minX;
      const depth = w.maxZ - w.minZ;
      const cx = (w.minX + w.maxX) / 2;
      const cz = (w.minZ + w.maxZ) / 2;

      const geo = new THREE.BoxGeometry(width, w.height, depth);
      const mesh = new THREE.Mesh(geo, wallMat);
      mesh.position.set(cx, w.height / 2, cz);
      mesh.castShadow = !this.isSoftwareGl && w.kind !== 'perimeter';
      mesh.receiveShadow = true;
      this.scene.add(mesh);
      this.wallMeshes.push(mesh);
      this.arenaDisposables.push(geo);

      // Metallic top cornice cap
      const capGeo = new THREE.BoxGeometry(width + 0.08, 0.14, depth + 0.08);
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.set(cx, w.height + 0.07, cz);
      this.scene.add(cap);
      this.arenaDisposables.push(capGeo);

      // Neon trim bands (top + low floor skirting)
      const trimMat = w.accent === 'cyan' ? cyanNeonMat : magentaNeonMat;
      const topStripGeo = new THREE.BoxGeometry(width + 0.05, 0.09, depth + 0.05);
      const topStrip = new THREE.Mesh(topStripGeo, trimMat);
      topStrip.position.set(cx, w.height - 0.14, cz);
      this.scene.add(topStrip);
      this.arenaDisposables.push(topStripGeo);

      const baseStripGeo = new THREE.BoxGeometry(width + 0.05, 0.07, depth + 0.05);
      const baseStrip = new THREE.Mesh(baseStripGeo, trimMat);
      baseStrip.position.set(cx, 0.06, cz);
      this.scene.add(baseStrip);
      this.arenaDisposables.push(baseStripGeo);
    }

    // 4. Overhead Architectural Cyber Beams & Light Rails (adds indoor cyberpunk scale)
    const beamMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.45,
      metalness: 0.65,
    });
    this.arenaDisposables.push(beamMat);

    const beamPositions = [-14, -5.5, 5.5, 14];
    for (const pos of beamPositions) {
      const beamGeoX = new THREE.BoxGeometry(size + 1, 0.35, 0.55);
      const beamX = new THREE.Mesh(beamGeoX, beamMat);
      beamX.position.set(0, 6.2, pos);
      this.scene.add(beamX);
      this.arenaDisposables.push(beamGeoX);

      const railGeo = new THREE.BoxGeometry(size - 2, 0.06, 0.12);
      const rail = new THREE.Mesh(railGeo, Math.abs(pos) < 8 ? cyanNeonMat : magentaNeonMat);
      rail.position.set(0, 5.99, pos);
      this.scene.add(rail);
      this.arenaDisposables.push(railGeo);
    }
  }

  private buildRedZoneMarker(): void {
    const group = new THREE.Group();
    group.position.set(0, 0, 0);
    group.visible = false;

    // 1. Flat glowing hollow ring on the floor at y = 0.03 (zero z-fighting)
    const ringGeo = new THREE.RingGeometry(2.1, 2.4, 48);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.03;
    ringMesh.renderOrder = 5;
    group.add(ringMesh);

    // 2. Hollow open-ended translucent vertical cylinder rising from the floor ring
    const beamAlphaTex = createVerticalFadeAlphaTexture();
    const beamGeo = new THREE.CylinderGeometry(2.3, 2.3, 3.2, 32, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      alphaMap: beamAlphaTex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const beamMesh = new THREE.Mesh(beamGeo, beamMat);
    beamMesh.position.y = 0.03 + 3.2 / 2;
    beamMesh.renderOrder = 5;
    group.add(beamMesh);

    this.scene.add(group);
    this.redZoneGroup = group;
    this.redZoneRingMat = ringMat;
    this.redZoneBeamMat = beamMat;
    this.redZoneBeamMesh = beamMesh;
    this.arenaDisposables.push(ringGeo, ringMat, beamAlphaTex, beamGeo, beamMat);
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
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
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private handleWindowBlur = (): void => {
    this.keys.clear();
  };

  private handlePointerLockChange = (): void => {
    const locked = document.pointerLockElement === this.renderer.domElement;
    this.pointerLocked = locked;
    if (!locked) {
      this.keys.clear();
    }
    this.callbacks.onPointerLockChange(locked);
  };

  private handleMouseMove = (e: MouseEvent): void => {
    if (!this.pointerLocked || !this.activePlaying) return;
    const now = Date.now();
    const stunFactor = this.localStunnedUntil > now ? 0.25 : 1.0;
    const mouseSensitivity = this.callbacks.getMouseSensitivity?.() ?? 1.0;
    const sensitivity = 0.0022 * stunFactor;

    this.localYaw = normalizeAngle(this.localYaw - e.movementX * mouseSensitivity * sensitivity);
    this.localPitch = Math.max(
      -1.25,
      Math.min(1.25, this.localPitch - e.movementY * mouseSensitivity * sensitivity),
    );
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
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

  setSession(playing: boolean, localPlayerId: string | null): void {
    const wasPlaying = this.activePlaying;
    this.activePlaying = playing;
    this.localPlayerId = localPlayerId;

    if (!playing) {
      this.keys.clear();
      this.audio.setRearDanger(0);
      this.reportRearDanger(0);
      if (wasPlaying) {
        this.exitPointerLock();
      }
      this.clearDynamicEntities();
    }
  }

  private clearDynamicEntities(): void {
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
      this.scene.remove(s.group);
    }
    this.smokeVisuals.clear();

    if (this.redZoneGroup) {
      this.redZoneGroup.visible = false;
    }
    this.redZoneLocalSafe = false;
  }

  triggerLocalDash(): void {
    const now = Date.now();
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
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) {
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
    this.audio.playDash();
  }

  /**
   * Reconciles incoming 20Hz authoritative snapshot (from WS server or solo local engine).
   */
  applySnapshot(snapshot: RoomSnapshot, forceLocalSnap = false): void {
    this.latestSnapshot = snapshot;
    if (!this.activePlaying) return;

    const seenPlayers = new Set<string>();
    const seenDecoys = new Set<string>();
    const seenSmokes = new Set<string>();

    for (const p of snapshot.players) {
      if (p.id === this.localPlayerId) {
        const wasAlive = this.localAlive;
        this.localAlive = p.alive;
        this.localStunnedUntil = p.stunnedUntil;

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
      this.syncRemoteVisual(this.remotePlayers, p.id, p.color, p.backCode, false, p);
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
  ): void {
    let vis = map.get(id);
    if (!vis) {
      const avatar = createAgentAvatar(color, code, isDecoy, this.maxAnisotropy);
      avatar.group.position.set(p.x, p.y, p.z);
      avatar.group.rotation.y = p.rotY;
      this.scene.add(avatar.group);
      vis = {
        avatar,
        targetX: p.x,
        targetY: p.y,
        targetZ: p.z,
        targetRotY: p.rotY,
        curX: p.x,
        curY: p.y,
        curZ: p.z,
        curRotY: p.rotY,
        walkPhase: Math.random() * Math.PI * 2,
        stepAccum: 0,
        stunned: p.stunnedUntil > Date.now(),
        alive: p.alive,
      };
      map.set(id, vis);
    } else {
      // Snap cleanly on respawn instead of sliding across the map
      if (!vis.alive && p.alive) {
        vis.curX = p.x;
        vis.curZ = p.z;
        vis.curRotY = p.rotY;
      }
      vis.targetX = p.x;
      vis.targetY = p.y;
      vis.targetZ = p.z;
      vis.targetRotY = p.rotY;
      vis.alive = p.alive;
      vis.stunned = p.stunnedUntil > Date.now();
      vis.avatar.updateCode(code);
    }
    vis.avatar.group.visible = p.alive;
  }

  private syncDecoyVisual(d: DecoySnapshot): void {
    let vis = this.remoteDecoys.get(d.id);
    if (!vis) {
      const avatar = createAgentAvatar(d.color, d.fakeCode, true, this.maxAnisotropy);
      avatar.group.position.set(d.x, d.y, d.z);
      avatar.group.rotation.y = d.rotY;
      this.scene.add(avatar.group);
      vis = {
        avatar,
        targetX: d.x,
        targetY: d.y,
        targetZ: d.z,
        targetRotY: d.rotY,
        curX: d.x,
        curY: d.y,
        curZ: d.z,
        curRotY: d.rotY,
        walkPhase: 0,
        stepAccum: 0,
        stunned: false,
        alive: true,
      };
      this.remoteDecoys.set(d.id, vis);
    } else {
      vis.targetX = d.x;
      vis.targetY = d.y;
      vis.targetZ = d.z;
      vis.targetRotY = d.rotY;
      vis.avatar.updateCode(d.fakeCode);
    }
  }

  private spawnSmokeVisual(s: SmokeSnapshot): void {
    const group = new THREE.Group();
    group.position.set(s.x, 0, s.z);

    const spheres: THREE.Mesh[] = [];
    const offsets: THREE.Vector3[] = [];
    const baseScales: number[] = [];

    // Dense 10-sphere volumetric cluster that physically blocks sightlines and back codes
    const layout = [
      [0, 1.35, 0, 1.45],
      [1.35, 1.1, 0.65, 1.28],
      [-1.35, 1.15, 0.7, 1.32],
      [0.85, 1.2, -1.25, 1.25],
      [-1.05, 1.1, -1.1, 1.22],
      [0.2, 2.25, 0.3, 1.18],
      [-0.7, 2.05, -0.5, 1.12],
      [1.7, 0.85, -0.5, 1.05],
      [-1.65, 0.85, -0.3, 1.08],
      [0.1, 0.9, 1.55, 1.18],
    ];

    for (const [ox, oy, oz, scale] of layout) {
      const mat = this.sharedSmokeMat.clone();
      const mesh = new THREE.Mesh(this.sharedSmokeGeo, mat);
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
      expiresAt: s.expiresAt,
    });
  }

  /**
   * Triggers 3D particle bursts and sound effects for authoritative match events.
   */
  handleGameEvent(event: GameEvent): void {
    if (event.type === 'ELIMINATION') {
      this.spawnShatterBurst(event.x, event.y, event.z, event.victimColor);
      this.audio.playElimination(event.attackerId === this.localPlayerId);
    } else if (event.type === 'DECOY_HIT') {
      this.spawnShatterBurst(event.x, event.y, event.z, '#EF4444');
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
      this.audio.playRedZoneAlert();
    } else if (event.type === 'RED_ZONE_TAGGED') {
      if (event.playerId === this.localPlayerId) {
        this.redZoneLocalSafe = true;
        this.audio.playRedZoneTagged();
      }
    } else if (event.type === 'RED_ZONE_PENALTY') {
      this.spawnShatterBurst(event.x, event.y, event.z, event.victimColor);
      this.audio.playElimination(false);
    }
  }

  private spawnShatterBurst(x: number, y: number, z: number, colorHex: string): void {
    const color = new THREE.Color(colorHex);
    const now = performance.now();

    for (let i = 0; i < 32; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xffffff : color,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this.sharedShardGeo, mat);
      mesh.position.set(
        x + (Math.random() - 0.5) * 0.5,
        y + (Math.random() - 0.5) * 0.9,
        z + (Math.random() - 0.5) * 0.5,
      );
      mesh.scale.setScalar(0.65 + Math.random() * 1.15);
      this.scene.add(mesh);

      const angle = Math.random() * Math.PI * 2;
      const speed = 2.4 + Math.random() * 5.2;
      this.shatterParticles.push({
        mesh,
        vel: new THREE.Vector3(
          Math.cos(angle) * speed,
          1.8 + Math.random() * 4.2,
          Math.sin(angle) * speed,
        ),
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 12,
          (Math.random() - 0.5) * 12,
          (Math.random() - 0.5) * 12,
        ),
        bornAt: now,
        lifeSec: 0.72 + Math.random() * 0.32,
      });
    }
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
    const isDashing = nowPerf < this.dashEndTime && this.localAlive && !stunned;

    let moveX = 0;
    let moveZ = 0;

    if (this.localAlive && !stunned) {
      if (isDashing) {
        moveX = this.dashDirX * GAME_CONSTANTS.DASH_SPEED * dt;
        moveZ = this.dashDirZ * GAME_CONSTANTS.DASH_SPEED * dt;
      } else {
        const { fx, fz } = forwardFromRotY(this.localYaw);
        const rx = -fz;
        const rz = fx;
        let ix = 0;
        let iz = 0;
        if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) {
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

    const prevX = this.localX;
    const prevZ = this.localZ;
    if (isDashing) {
      // Sub-step dash displacement through arena collision checks to prevent wall/pillar clipping
      const totalStep = Math.hypot(moveX, moveZ);
      const steps = Math.max(1, Math.ceil(totalStep / 0.35));
      const stepX = moveX / steps;
      const stepZ = moveZ / steps;
      let curX = this.localX;
      let curZ = this.localZ;
      for (let i = 0; i < steps; i++) {
        const resolved = resolveArenaCollision(curX + stepX, curZ + stepZ);
        curX = resolved.x;
        curZ = resolved.z;
      }
      this.localX = curX;
      this.localZ = curZ;
    } else {
      const resolved = resolveArenaCollision(this.localX + moveX, this.localZ + moveZ);
      this.localX = resolved.x;
      this.localZ = resolved.z;
    }

    const movedDist = Math.hypot(this.localX - prevX, this.localZ - prevZ);
    if (movedDist > 0.002 && this.localAlive) {
      this.localWalkBob += movedDist * 3.1;
      this.localStepAccum += movedDist;
      if (this.localStepAccum >= 2.05) {
        this.localStepAccum = 0;
        this.audio.playLocalFootstep();
      }
    } else {
      this.localWalkBob = THREE.MathUtils.damp(this.localWalkBob, 0, 8, dt);
    }

    // Subtle weaponless head bob + camera roll tilt on strafe + FOV kick on dash
    const bobY = this.localAlive ? Math.sin(this.localWalkBob) * 0.042 : 0;
    const targetFov = isDashing ? 89 : 75;
    this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 11, dt);
    if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    const strafeTilt =
      (this.keys.has('KeyA') ? 0.022 : 0) + (this.keys.has('KeyD') ? -0.022 : 0);
    this.currentRoll = THREE.MathUtils.damp(this.currentRoll, this.localAlive ? strafeTilt : 0, 10, dt);

    // Subtle glitch jitter if stunned by a decoy trap
    const stunShakeX = stunned ? (Math.random() - 0.5) * 0.035 : 0;
    const stunShakeY = stunned ? (Math.random() - 0.5) * 0.035 : 0;

    this.camera.position.set(
      this.localX + stunShakeX,
      (this.localAlive ? GAME_CONSTANTS.EYE_HEIGHT : 2.6) + bobY + stunShakeY,
      this.localZ,
    );
    this.camera.rotation.set(this.localPitch, this.localYaw, this.currentRoll, 'YXZ');

    // Emit local transform at 20Hz
    if (nowPerf - this.lastMoveEmitAt >= GAME_CONSTANTS.TICK_INTERVAL_MS) {
      this.lastMoveEmitAt = nowPerf;
      this.callbacks.onSendMove(this.localX, 0, this.localZ, this.localYaw);
    }
  }

  private updateRemoteInterpolation(
    map: Map<string, RemoteVisual>,
    dt: number,
    timeSec: number,
  ): void {
    const posAlpha = 1 - Math.exp(-15 * dt);
    const rotAlpha = 1 - Math.exp(-16 * dt);

    for (const [id, vis] of map.entries()) {
      if (!vis.alive) continue;

      const prevX = vis.curX;
      const prevZ = vis.curZ;

      vis.curX += (vis.targetX - vis.curX) * posAlpha;
      vis.curY += (vis.targetY - vis.curY) * posAlpha;
      vis.curZ += (vis.targetZ - vis.curZ) * posAlpha;
      vis.curRotY = normalizeAngle(
        vis.curRotY + shortestAngleDelta(vis.curRotY, vis.targetRotY) * rotAlpha,
      );

      vis.avatar.group.position.set(vis.curX, vis.curY, vis.curZ);
      vis.avatar.group.rotation.y = vis.curRotY;

      const frameDist = Math.hypot(vis.curX - prevX, vis.curZ - prevZ);
      const speedEst = dt > 0.0001 ? frameDist / dt : 0;

      if (frameDist > 0.002) {
        vis.walkPhase += frameDist * 3.2;
        vis.stepAccum += frameDist;
        if (vis.stepAccum >= 1.75) {
          vis.stepAccum = 0;
          this.audio.playSpatialFootstep(id, vis.curX, vis.curY, vis.curZ, vis.avatar.isDecoy ? 0.55 : 0.78);
        }
      }

      this.audio.updateEntityPosition(id, vis.curX, vis.curY + 0.3, vis.curZ);
      vis.avatar.setWalkCycle(vis.walkPhase, speedEst / 5.2, vis.stunned, timeSec);
    }
  }

  private updateSmokes(nowEpoch: number, timeSec: number): void {
    for (const sv of this.smokeVisuals.values()) {
      const ageSec = Math.max(0, (nowEpoch - sv.createdAt) / 1000);
      const remainSec = Math.max(0, (sv.expiresAt - nowEpoch) / 1000);
      const expand = Math.min(1, 0.25 + ageSec * 1.35);
      const fadeOut = remainSec < 1.1 ? remainSec / 1.1 : 1;

      for (let i = 0; i < sv.spheres.length; i++) {
        const mesh = sv.spheres[i];
        const off = sv.offsets[i];
        const swayX = Math.sin(timeSec * 0.9 + i * 1.4) * 0.14;
        const swayY = Math.cos(timeSec * 0.7 + i * 1.1) * 0.08;
        mesh.position.set(off.x * expand + swayX, off.y * expand + swayY, off.z * expand);
        mesh.scale.setScalar(sv.baseScales[i] * expand);
        const mat = mesh.material as THREE.MeshStandardMaterial;
        mat.opacity = 0.86 * fadeOut;
      }
    }
  }

  private updateRedZoneVisual(timeSec: number): void {
    if (
      !this.redZoneGroup ||
      !this.redZoneRingMat ||
      !this.redZoneBeamMat ||
      !this.redZoneBeamMesh
    ) {
      return;
    }

    const redZone = this.latestSnapshot?.redZone;
    if (!this.activePlaying || !redZone || !redZone.active) {
      this.redZoneGroup.visible = false;
      this.redZoneLocalSafe = false;
      return;
    }

    this.redZoneGroup.visible = true;

    if (this.localAlive && Math.hypot(this.localX, this.localZ) <= GAME_CONSTANTS.RED_ZONE_RADIUS) {
      this.redZoneLocalSafe = true;
    }

    const isSafe =
      this.redZoneLocalSafe ||
      (this.localPlayerId !== null && redZone.taggedIds.includes(this.localPlayerId));

    const targetColor = isSafe ? 0x22c55e : 0xef4444;
    this.redZoneRingMat.color.setHex(targetColor);
    this.redZoneBeamMat.color.setHex(targetColor);

    const pulse = Math.sin(timeSec * 5.2);
    this.redZoneRingMat.opacity = 0.82 + pulse * 0.14;
    this.redZoneBeamMat.opacity = (isSafe ? 0.44 : 0.54) + pulse * 0.12;

    const scaleY = 1.0 + Math.sin(timeSec * 3.8) * 0.045;
    this.redZoneBeamMesh.scale.set(1, scaleY, 1);
    this.redZoneBeamMesh.position.y = 0.03 + (3.2 * scaleY) / 2;
  }

  private updateParticles(dt: number, nowPerf: number): void {
    for (let i = this.shatterParticles.length - 1; i >= 0; i--) {
      const p = this.shatterParticles[i];
      const age = (nowPerf - p.bornAt) / 1000;
      if (age >= p.lifeSec) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.shatterParticles.splice(i, 1);
        continue;
      }
      p.vel.y -= 9.5 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.mesh.position.y < 0.08) {
        p.mesh.position.y = 0.08;
        p.vel.y *= -0.35;
      }
      p.mesh.rotation.x += p.rotVel.x * dt;
      p.mesh.rotation.y += p.rotVel.y * dt;
      p.mesh.rotation.z += p.rotVel.z * dt;
      const t = 1 - age / p.lifeSec;
      p.mesh.scale.setScalar(Math.max(0.01, t * 1.1));
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = t;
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

      // Unobstructed 3D raycast against arena walls
      _rayOrigin.set(this.localX, 1.35, this.localZ);
      _vecA.set(vis.curX, 1.35, vis.curZ);
      _rayDir.subVectors(_vecA, _rayOrigin).normalize();
      _raycaster.set(_rayOrigin, _rayDir);
      _raycaster.near = 0.1;
      _raycaster.far = dist - 0.2;

      const hits = _raycaster.intersectObjects(this.wallMeshes, false);
      if (hits.length === 0) {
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
    const nowEpoch = Date.now();
    const timeSec = nowPerf / 1000;

    if (this.activePlaying) {
      this.updateLocalController(dt, nowPerf, nowEpoch);
      this.updateRemoteInterpolation(this.remotePlayers, dt, timeSec);
      this.updateRemoteInterpolation(this.remoteDecoys, dt, timeSec);
      this.updateSmokes(nowEpoch, timeSec);
      this.updateRedZoneVisual(timeSec);
      this.updateParticles(dt, nowPerf);
      this.audio.updateListener(this.camera);
      this.updateRearDanger(nowEpoch);
    } else {
      // Atmospheric slow orbit preview over the neon stealth arena while in Lobby / Ended
      this.orbitAngle += dt * 0.14;
      const radius = 19.5;
      this.camera.position.set(
        Math.cos(this.orbitAngle) * radius,
        9.2 + Math.sin(this.orbitAngle * 1.5) * 0.8,
        Math.sin(this.orbitAngle) * radius,
      );
      this.camera.lookAt(0, 1.4, 0);
      this.updateParticles(dt, nowPerf);
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('mousemove', this.handleMouseMove);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.exitPointerLock();
    this.clearDynamicEntities();

    for (const p of this.shatterParticles) {
      this.scene.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    this.shatterParticles = [];

    this.sharedShardGeo.dispose();
    this.sharedSmokeGeo.dispose();
    this.sharedSmokeMat.dispose();
    for (const d of this.arenaDisposables) d.dispose();

    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
