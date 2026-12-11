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
const _sparkDummy = new THREE.Object3D();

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

interface FlutterBanner {
  mesh: THREE.Mesh;
  baseRotY: number;
  phase: number;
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

/**
 * Vast sunny daytime sky dome gradient with crisp azure zenith and breezy pastel horizon.
 */
function createSkyDomeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#1D8CF8');
  grad.addColorStop(0.28, '#3FB4FF');
  grad.addColorStop(0.46, '#8CD7FF');
  grad.addColorStop(0.54, '#D2F1FF');
  grad.addColorStop(0.62, '#B5E8C8');
  grad.addColorStop(1.0, '#6BC47D');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Soft warm sunlit glow disc in upper sky
  const sunGrad = ctx.createRadialGradient(230, 138, 12, 230, 138, 170);
  sunGrad.addColorStop(0.0, 'rgba(255, 253, 230, 0.95)');
  sunGrad.addColorStop(0.22, 'rgba(255, 248, 200, 0.55)');
  sunGrad.addColorStop(0.6, 'rgba(255, 245, 210, 0.14)');
  sunGrad.addColorStop(1.0, 'rgba(255, 245, 210, 0)');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(0, 0, 1024, 512);

  // Soft high-altitude wispy painted clouds along the distant horizon
  ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
  for (let i = 0; i < 16; i++) {
    const cx = (i * 67 + 40) % 1024;
    const cy = 228 + Math.sin(i * 1.9) * 26;
    const rx = 55 + (i % 4) * 22;
    const ry = 12 + (i % 3) * 6;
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
 * Deep midnight-blue stadium night sky dome gradient (#050b1c top to #14264f horizon)
 * with subtle soft curved twilight bands near the horizon.
 */
function createNightSkyDomeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#050b1c');
  grad.addColorStop(0.24, '#09132e');
  grad.addColorStop(0.42, '#102046');
  grad.addColorStop(0.5, '#14264f');
  grad.addColorStop(0.57, '#112042');
  grad.addColorStop(0.7, '#0b142c');
  grad.addColorStop(1.0, '#060c1b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle soft curved twilight atmospheric ribbons near the horizon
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
    ctx.filter = 'blur(8px)';
    ctx.stroke();
    ctx.restore();
  };

  drawTwilightBand(228, 12, 26, 0.22, '#2d4b8c');
  drawTwilightBand(246, 9, 18, 0.24, '#3e62ab');
  drawTwilightBand(210, 14, 22, 0.14, '#243c73');

  // Subtle moonlit horizon haze
  const moonGlow = ctx.createRadialGradient(740, 142, 10, 740, 142, 210);
  moonGlow.addColorStop(0.0, 'rgba(255, 241, 168, 0.22)');
  moonGlow.addColorStop(0.35, 'rgba(120, 162, 232, 0.14)');
  moonGlow.addColorStop(1.0, 'rgba(20, 38, 79, 0)');
  ctx.fillStyle = moonGlow;
  ctx.fillRect(0, 0, 1024, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Reusable lightweight radial-gradient soft glow halo texture (bright white-gold center
 * fading smoothly to transparent edges) for additive THREE.Sprite halos.
 */
function createSoftGlowHaloTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0.0, 'rgba(255, 255, 245, 1.0)');
  grad.addColorStop(0.22, 'rgba(255, 244, 198, 0.78)');
  grad.addColorStop(0.52, 'rgba(255, 214, 118, 0.28)');
  grad.addColorStop(0.8, 'rgba(255, 194, 82, 0.08)');
  grad.addColorStop(1.0, 'rgba(255, 180, 60, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Crisp 4-point cartoon sparkle star sprite texture (#fff7d6) for hero night-sky stars.
 */
function createSparkleStarTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  // Soft warm core glow
  const core = ctx.createRadialGradient(64, 64, 1, 64, 64, 34);
  core.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  core.addColorStop(0.35, 'rgba(255, 247, 214, 0.65)');
  core.addColorStop(1.0, 'rgba(255, 247, 214, 0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, 128, 128);

  // Crisp 4-point tapered diamond sparkle rays
  ctx.fillStyle = '#fff7d6';
  ctx.beginPath();
  ctx.moveTo(64, 6);
  ctx.quadraticCurveTo(68, 56, 122, 64);
  ctx.quadraticCurveTo(68, 72, 64, 122);
  ctx.quadraticCurveTo(60, 72, 6, 64);
  ctx.quadraticCurveTo(60, 56, 64, 6);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Soft vertical gradient alpha map for stadium floodlight light-beam cones.
 */
function createFloodlightConeAlphaTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#ffffff');
  grad.addColorStop(0.18, '#d4d4d4');
  grad.addColorStop(0.58, '#525252');
  grad.addColorStop(1.0, '#000000');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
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
    // Clean geometric sports target rings centered on pillars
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
    // Crisp energetic track chevron arrows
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
    // Diagonal playful sports-mat diagonal bands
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
 * Dedicated emissive mask for sports barriers so ONLY the white chevron stripes (>>>),
 * circular target rings (O), and yellow diagonal stripes glow with a soft bloom halo in Night mode,
 * while the surrounding colored wall stays richly shaded (and zero glow in Day mode).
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
    // ONLY the white circular target rings (O) glow with layered soft bloom halo
    const cx = 256;
    const cy = 262;
    ctx.save();
    // Pass 1: wide soft bloom halo
    ctx.shadowColor = '#FFFFFF';
    ctx.shadowBlur = 34;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 30;
    ctx.beginPath();
    ctx.arc(cx, cy, 83, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.arc(cx, cy, 27, 0, Math.PI * 2);
    ctx.stroke();

    // Pass 2: razor-bright luminous core
    ctx.shadowBlur = 10;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 24;
    ctx.beginPath();
    ctx.arc(cx, cy, 83, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 17;
    ctx.beginPath();
    ctx.arc(cx, cy, 27, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  } else if (pattern === 'chevrons') {
    // ONLY the white chevron arrows (>>>) glow with layered soft bloom halo
    const strokeChevrons = (width: number, blur: number, style: string) => {
      ctx.save();
      ctx.shadowColor = '#FFFFFF';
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
    strokeChevrons(30, 34, 'rgba(255, 255, 255, 0.9)');
    strokeChevrons(22, 10, '#FFFFFF');
  } else {
    // ONLY the diagonal center stripes glow on yellow blocks with soft bloom halo
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 152, 512, 214);
    ctx.clip();
    const fillStripes = (blur: number, style: string) => {
      ctx.shadowColor = '#FFFFFF';
      ctx.shadowBlur = blur;
      ctx.fillStyle = style;
      for (let x = -256; x < 768; x += 88) {
        ctx.beginPath();
        ctx.moveTo(x + 4, 366);
        ctx.lineTo(x + 38, 366);
        ctx.lineTo(x + 142, 152);
        ctx.lineTo(x + 108, 152);
        ctx.closePath();
        ctx.fill();
      }
    };
    fillStripes(30, 'rgba(255, 255, 255, 0.78)');
    fillStripes(10, 'rgba(255, 255, 255, 0.95)');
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
  private confettiParticles: ConfettiParticle[] = [];
  private sharedConfettiGeo: THREE.PlaneGeometry;
  private sharedStarGeo: THREE.ExtrudeGeometry;
  private sharedSmokeGeo: THREE.SphereGeometry;
  private smokePaletteMats: THREE.MeshStandardMaterial[] = [];
  private arenaDisposables: Array<{ dispose: () => void }> = [];

  // Animated environment accents
  private clouds: CloudCluster[] = [];
  private flutterBanners: FlutterBanner[] = [];

  // Day / Night ("Midnight Stadium") theme references
  private nightMode = false;
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private bounceFill!: THREE.DirectionalLight;
  private daySkyTex!: THREE.CanvasTexture;
  private nightSkyTex!: THREE.CanvasTexture;
  private skyMat!: THREE.MeshBasicMaterial;
  private cloudMat!: THREE.MeshStandardMaterial;
  private floorMat!: THREE.MeshStandardMaterial;
  private grassMat!: THREE.MeshStandardMaterial;
  private markingsMat!: THREE.MeshBasicMaterial;
  private nightEmissiveBarriers: Array<{
    mat: THREE.MeshStandardMaterial;
    nightIntensity: number;
    nightColorHex: number;
  }> = [];
  private nightBumperMats: Array<{ mat: THREE.MeshStandardMaterial; emissiveHex: number }> = [];
  private nightGroup: THREE.Group | null = null;
  private nightFloodLights: THREE.PointLight[] = [];
  private nightStarsPrimaryMat: THREE.PointsMaterial | null = null;
  private nightStarsSecondaryMat: THREE.PointsMaterial | null = null;
  private nightStarsSparkleMat: THREE.PointsMaterial | null = null;
  private nightStringHaloEvenMat: THREE.SpriteMaterial | null = null;
  private nightStringHaloOddMat: THREE.SpriteMaterial | null = null;
  private redZoneNightLight: THREE.PointLight | null = null;

  // First-person gloved viewmodel & comic dash lines (attached to camera)
  private viewmodelGroup: THREE.Group | null = null;
  private leftHandGroup: THREE.Group | null = null;
  private rightHandGroup: THREE.Group | null = null;
  private dashGesture = 0;
  private hackGestureLeft = 0;
  private hackGestureRight = 0;
  private hackGestureSide = false;
  private cheerGesture = 0;
  private dashLinesGroup: THREE.Group | null = null;
  private dashLineMats: THREE.MeshBasicMaterial[] = [];
  private dashLineIntensity = 0;

  // Rear danger tracking
  private lastReportedDanger = -1;

  // Timed anti-camping Red Zone marker at (0, 0)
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

    this.isSoftwareGl = detectSoftwareGl();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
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
    this.scene.background = new THREE.Color(0x87cefa);
    this.scene.fog = new THREE.FogExp2(0xd2f1ff, 0.012);

    this.camera = new THREE.PerspectiveCamera(
      75,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.08,
      260,
    );
    this.camera.rotation.order = 'YXZ';
    // Add camera to scene so attached first-person gloved viewmodel & dash speed lines render
    this.scene.add(this.camera);

    // Mandatory studio environment map for clean highlights on visors, gloves, and stadium metal
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    this.scene.environmentIntensity = 0.42;
    this.arenaDisposables.push(envTex);
    pmrem.dispose();

    // Shared geometries/materials for celebratory confetti/stars & puffy pastel bubble smoke
    this.sharedConfettiGeo = new THREE.PlaneGeometry(0.18, 0.11);
    this.sharedStarGeo = createCelebrationStarGeometry();
    this.sharedSmokeGeo = new THREE.SphereGeometry(1.18, 16, 14);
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
    }

    this.buildLighting();
    this.buildSkyAndClouds();
    this.buildArena();
    this.buildFestivalPerimeter();
    this.buildNightProps();
    this.buildRedZoneMarker();
    this.buildFirstPersonViewmodel();
    this.buildDashSpeedLines();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.lastFrameTime = performance.now();
    this.tick();
  }

  private buildLighting(): void {
    // Warm sunlit sky + crisp sky-blue ground bounce ambient fill
    const hemi = new THREE.HemisphereLight(0xffffff, 0x55aaff, 0.9);
    hemi.position.set(0, 50, 0);
    this.scene.add(hemi);
    this.hemiLight = hemi;

    // Crisp natural sunlight casting soft drop-shadows across the sports court
    const sunLight = new THREE.DirectionalLight(0xfff5e0, 1.5);
    sunLight.position.set(24, 38, 18);
    if (!this.isSoftwareGl) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(2048, 2048);
      sunLight.shadow.camera.near = 4;
      sunLight.shadow.camera.far = 95;
      sunLight.shadow.camera.left = -28;
      sunLight.shadow.camera.right = 28;
      sunLight.shadow.camera.top = 28;
      sunLight.shadow.camera.bottom = -28;
      sunLight.shadow.radius = 3;
      sunLight.shadow.bias = -0.0004;
      sunLight.shadow.normalBias = 0.025;
    }
    this.scene.add(sunLight);
    this.sunLight = sunLight;

    // Gentle warm sky-bounce fill light from opposite direction so shadows stay cheerful and pastel
    const bounceFill = new THREE.DirectionalLight(0xffe9c7, 0.35);
    bounceFill.position.set(-22, 16, -20);
    this.scene.add(bounceFill);
    this.bounceFill = bounceFill;
  }

  private buildSkyAndClouds(): void {
    // Vast bright blue sky dome (with swap-ready midnight night dome texture)
    this.daySkyTex = createSkyDomeTexture();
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
    this.scene.add(skyDome);
    this.arenaDisposables.push(this.daySkyTex, this.nightSkyTex, skyGeo, this.skyMat);

    // Soft, fluffy 3D procedural cloud clusters drifting gently overhead
    this.cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xe6f6ff,
      emissiveIntensity: 0.42,
      roughness: 0.96,
      metalness: 0.0,
      fog: false,
    });
    const cloudMat = this.cloudMat;
    const puffGeo = new THREE.SphereGeometry(1, 12, 10);
    this.arenaDisposables.push(cloudMat, puffGeo);

    const puffLayouts: Array<[number, number, number, number]> = [
      [0, 0, 0, 3.2],
      [2.6, -0.35, 0.4, 2.5],
      [-2.5, -0.3, -0.3, 2.6],
      [1.2, 0.95, -0.6, 2.2],
      [-1.1, 0.85, 0.7, 2.1],
      [4.5, -0.7, 0.1, 1.8],
    ];

    const cloudCount = 18;
    for (let i = 0; i < cloudCount; i++) {
      const cluster = new THREE.Group();
      const angle = (i / cloudCount) * Math.PI * 2 + (i % 3) * 0.18;
      const orbitRadius = 48 + (i % 4) * 24;
      const baseY = 25 + (i % 5) * 4.5;
      const scale = 0.85 + (i % 4) * 0.38;

      for (const [px, py, pz, r] of puffLayouts) {
        const puff = new THREE.Mesh(puffGeo, cloudMat);
        puff.position.set(px, py, pz);
        puff.scale.set(r * 1.15, r * 0.76, r * 0.95);
        cluster.add(puff);
      }

      cluster.scale.setScalar(scale);
      cluster.position.set(Math.cos(angle) * orbitRadius, baseY, Math.sin(angle) * orbitRadius);
      cluster.rotation.y = -angle;
      this.scene.add(cluster);

      this.clouds.push({
        group: cluster,
        orbitRadius,
        angle,
        speed: 0.012 + (i % 3) * 0.004,
        baseY,
        bobOffset: i * 1.3,
      });
    }
  }

  private buildArena(): void {
    const size = GAME_CONSTANTS.ARENA_HALF * 2;

    // 1. Sunlit Park Grass Ground Extending Beyond Playable Court (zero floating void)
    const grassTex = createParkGrassTexture(this.maxAnisotropy);
    const grassGeo = new THREE.PlaneGeometry(280, 280);
    this.grassMat = new THREE.MeshStandardMaterial({
      map: grassTex,
      roughness: 0.95,
      metalness: 0.0,
    });
    const grassMat = this.grassMat;
    const grassPlane = new THREE.Mesh(grassGeo, grassMat);
    grassPlane.rotation.x = -Math.PI / 2;
    grassPlane.position.y = -0.06;
    grassPlane.receiveShadow = true;
    this.scene.add(grassPlane);
    this.arenaDisposables.push(grassTex, grassGeo, grassMat);

    // 2. Clean Light Cream / Off-White Matte Sports-Court Tiled Grid Floor
    const floorTex = createSportsCourtTileTexture(this.maxAnisotropy);
    const floorGeo = new THREE.PlaneGeometry(size, size);
    this.floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.9,
      metalness: 0.0,
    });
    const floorMat = this.floorMat;
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);
    this.arenaDisposables.push(floorTex, floorGeo, floorMat);

    // 3. Bold Colorful Track Boundary Markings Overlay (pastel teal, yellow, sky blue)
    const markingsTex = createCourtMarkingsTexture(this.maxAnisotropy);
    const markingsGeo = new THREE.PlaneGeometry(size, size);
    this.markingsMat = new THREE.MeshBasicMaterial({
      map: markingsTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const markingsMat = this.markingsMat;
    const markingsMesh = new THREE.Mesh(markingsGeo, markingsMat);
    markingsMesh.rotation.x = -Math.PI / 2;
    markingsMesh.position.y = 0.012;
    markingsMesh.renderOrder = 1;
    this.scene.add(markingsMesh);
    this.arenaDisposables.push(markingsTex, markingsGeo, markingsMat);

    // 4. Cheerful Matte Pastel Sports-Recreation Barrier Materials (with Night-mode glowing markings)
    const skyBarrierTex = createSportsBarrierTexture('#56CCF2', '#FFFDF7', '#0284C7', 'target', this.maxAnisotropy);
    const mintBarrierTex = createSportsBarrierTexture('#5CE092', '#FFFDF7', '#10B981', 'chevrons', this.maxAnisotropy);
    const yellowBarrierTex = createSportsBarrierTexture('#FDE047', '#FFFDF7', '#F59E0B', 'stripes', this.maxAnisotropy);
    const coralBarrierTex = createSportsBarrierTexture('#FF9B6A', '#FFFDF7', '#F97316', 'chevrons', this.maxAnisotropy);
    const dasherTex = createSportsBarrierTexture('#F4F6FA', '#38BDF8', '#FACC15', 'stripes', this.maxAnisotropy);
    const fenceTex = createMeshFenceTexture(this.maxAnisotropy);

    const targetEmissiveTex = createSportsBarrierEmissiveTexture('target', this.maxAnisotropy);
    const chevronEmissiveTex = createSportsBarrierEmissiveTexture('chevrons', this.maxAnisotropy);
    const stripesEmissiveTex = createSportsBarrierEmissiveTexture('stripes', this.maxAnisotropy);

    const pastelMats = [
      new THREE.MeshStandardMaterial({
        map: skyBarrierTex,
        emissive: new THREE.Color(0x88f5ff), // Luminous ice-cyan glow on blue target rings at night
        emissiveMap: targetEmissiveTex,
        emissiveIntensity: 0,
        roughness: 0.86,
        metalness: 0.02,
      }),
      new THREE.MeshStandardMaterial({
        map: mintBarrierTex,
        emissive: new THREE.Color(0xa6ffd4), // Luminous mint-white glow on green chevrons at night
        emissiveMap: chevronEmissiveTex,
        emissiveIntensity: 0,
        roughness: 0.86,
        metalness: 0.02,
      }),
      new THREE.MeshStandardMaterial({
        map: yellowBarrierTex,
        emissive: new THREE.Color(0xffe994), // Warm glowing amber-white on yellow stripes at night
        emissiveMap: stripesEmissiveTex,
        emissiveIntensity: 0,
        roughness: 0.86,
        metalness: 0.02,
      }),
      new THREE.MeshStandardMaterial({
        map: coralBarrierTex,
        emissive: new THREE.Color(0xffd699), // Warm glowing amber-white on orange chevrons at night
        emissiveMap: chevronEmissiveTex,
        emissiveIntensity: 0,
        roughness: 0.86,
        metalness: 0.02,
      }),
    ];
    this.nightEmissiveBarriers.push(
      { mat: pastelMats[0], nightIntensity: 1.65, nightColorHex: 0xa8e8ff },
      { mat: pastelMats[1], nightIntensity: 1.72, nightColorHex: 0xa4ffd0 },
      { mat: pastelMats[2], nightIntensity: 1.48, nightColorHex: 0xffe878 },
      { mat: pastelMats[3], nightIntensity: 1.72, nightColorHex: 0xffba85 },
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
      this.nightBumperMats.push({ mat, emissiveHex: col });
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

    this.arenaDisposables.push(
      skyBarrierTex,
      mintBarrierTex,
      yellowBarrierTex,
      coralBarrierTex,
      dasherTex,
      fenceTex,
      targetEmissiveTex,
      chevronEmissiveTex,
      stripesEmissiveTex,
      ...pastelMats,
      ...pastelBumperMats,
      cushionWhiteMat,
      rubberBaseMat,
      dasherMat,
      fenceMat,
      steelPostMat,
    );

    // Deterministic vibrant pastel color-blocking per obstacle id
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

    // Build all arena walls, pillars, L-shaped mats, and corridor barriers at EXACT ARENA_WALLS bounds
    for (let i = 0; i < ARENA_WALLS.length; i++) {
      const w = ARENA_WALLS[i];
      const width = w.maxX - w.minX;
      const depth = w.maxZ - w.minZ;
      const cx = (w.minX + w.maxX) / 2;
      const cz = (w.minZ + w.maxZ) / 2;

      if (w.kind === 'perimeter') {
        // Cheerful low rebound sports dasher board + see-through athletic mesh fencing above
        const boardH = 2.05;
        const boardGeo = new THREE.BoxGeometry(width, boardH, depth);
        const boardMesh = new THREE.Mesh(boardGeo, dasherMat);
        boardMesh.position.set(cx, boardH / 2, cz);
        boardMesh.receiveShadow = true;
        this.scene.add(boardMesh);
        this.wallMeshes.push(boardMesh);
        this.arenaDisposables.push(boardGeo);

        // Colorful padded top rail on dasher board
        const railGeo = new THREE.BoxGeometry(width + 0.08, 0.16, depth + 0.08);
        const railMat = w.accent === 'cyan' ? pastelBumperMats[0] : pastelBumperMats[3];
        const railMesh = new THREE.Mesh(railGeo, railMat);
        railMesh.position.set(cx, boardH + 0.08, cz);
        this.scene.add(railMesh);
        this.arenaDisposables.push(railGeo);

        // Open chain-link / mesh fence panel above the dasher board so players see the sky & bleachers
        const fenceH = Math.max(1.8, w.height - boardH);
        const isHorizontal = width > depth;
        const fenceLength = isHorizontal ? width : depth;
        const fenceGeo = new THREE.PlaneGeometry(fenceLength, fenceH);
        const fenceMesh = new THREE.Mesh(fenceGeo, fenceMat);
        fenceMesh.position.set(cx, boardH + 0.16 + fenceH / 2, cz);
        if (!isHorizontal) {
          fenceMesh.rotation.y = Math.PI / 2;
        }
        this.scene.add(fenceMesh);
        this.arenaDisposables.push(fenceGeo);

        // Top steel fence crossbar
        const topBarGeo = new THREE.BoxGeometry(
          isHorizontal ? width : 0.12,
          0.12,
          isHorizontal ? 0.12 : depth,
        );
        const topBar = new THREE.Mesh(topBarGeo, steelPostMat);
        topBar.position.set(cx, boardH + 0.16 + fenceH, cz);
        this.scene.add(topBar);
        this.arenaDisposables.push(topBarGeo);

        // Evenly spaced painted stadium fence posts along perimeter
        const postGeo = new THREE.CylinderGeometry(0.085, 0.085, boardH + fenceH + 0.35, 8);
        this.arenaDisposables.push(postGeo);
        const postCount = 9;
        for (let p = 0; p <= postCount; p++) {
          const t = p / postCount - 0.5;
          const px = isHorizontal ? cx + t * (width - 1.2) : cx;
          const pz = isHorizontal ? cz : cz + t * (depth - 1.2);
          const post = new THREE.Mesh(postGeo, steelPostMat);
          post.position.set(px, (boardH + fenceH + 0.35) / 2, pz);
          this.scene.add(post);
        }
        continue;
      }

      // Interior Pillars, L-Shaped Sports Mats & Flanking Corridor Barriers
      const pIdx = paletteIndexForWall(w.id, w.kind, i);
      const bodyMat = pastelMats[pIdx];
      const trimMat = pastelBumperMats[pIdx];

      // Core hitbox-exact matte sports barrier (registered in wallMeshes for rear-danger raycasts)
      const coreGeo = new THREE.BoxGeometry(width, w.height, depth);
      const coreMesh = new THREE.Mesh(coreGeo, bodyMat);
      coreMesh.position.set(cx, w.height / 2, cz);
      coreMesh.castShadow = !this.isSoftwareGl;
      coreMesh.receiveShadow = true;
      this.scene.add(coreMesh);
      this.wallMeshes.push(coreMesh);
      this.arenaDisposables.push(coreGeo);

      // Smooth rounded vertical corner bolsters flush with the barrier corners for bulky padded silhouette
      const cornerR = Math.min(0.18, Math.min(width, depth) * 0.16);
      const cornerGeo = new THREE.CylinderGeometry(cornerR, cornerR, w.height, 10);
      this.arenaDisposables.push(cornerGeo);
      const offsets: Array<[number, number]> = [
        [-width / 2 + cornerR * 0.72, -depth / 2 + cornerR * 0.72],
        [width / 2 - cornerR * 0.72, -depth / 2 + cornerR * 0.72],
        [-width / 2 + cornerR * 0.72, depth / 2 - cornerR * 0.72],
        [width / 2 - cornerR * 0.72, depth / 2 - cornerR * 0.72],
      ];
      for (const [ox, oz] of offsets) {
        const bolster = new THREE.Mesh(cornerGeo, trimMat);
        bolster.position.set(cx + ox, w.height / 2, cz + oz);
        bolster.castShadow = !this.isSoftwareGl;
        this.scene.add(bolster);
      }

      // Bulky cushioned off-white sports-mat top pad + pastel collar accent
      const capGeo = new THREE.BoxGeometry(width + 0.06, 0.2, depth + 0.06);
      const cap = new THREE.Mesh(capGeo, cushionWhiteMat);
      cap.position.set(cx, w.height + 0.08, cz);
      cap.castShadow = !this.isSoftwareGl;
      cap.receiveShadow = true;
      this.scene.add(cap);
      this.arenaDisposables.push(capGeo);

      // Clean rounded top accent rail
      const accentCapGeo = new THREE.BoxGeometry(Math.max(0.2, width - 0.18), 0.1, Math.max(0.2, depth - 0.18));
      const accentCap = new THREE.Mesh(accentCapGeo, trimMat);
      accentCap.position.set(cx, w.height + 0.21, cz);
      this.scene.add(accentCap);
      this.arenaDisposables.push(accentCapGeo);

      // Soft dark-slate rubber bumper skirting grounded cleanly at y = 0.07
      const baseGeo = new THREE.BoxGeometry(width + 0.04, 0.14, depth + 0.04);
      const baseSkirt = new THREE.Mesh(baseGeo, rubberBaseMat);
      baseSkirt.position.set(cx, 0.07, cz);
      this.scene.add(baseSkirt);
      this.arenaDisposables.push(baseGeo);
    }
  }

  /**
   * Builds festive outdoor sports-yard bleachers, corner banner poles, and fluttering bunting flags
   * strictly outside the playable arena perimeter (|x| > 22.8 or |z| > 22.8).
   */
  private buildFestivalPerimeter(): void {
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

    this.arenaDisposables.push(frameMat, poleMat, ...benchMats, ...pennantMats);

    // 1. 3D Multi-Tier Stadium Bleachers on all 4 sides outside the fence
    const bleacherLen = 22;
    const tiers = 4;
    const buildBleacherBank = (x: number, z: number, rotY: number) => {
      const bank = new THREE.Group();
      bank.position.set(x, 0, z);
      bank.rotation.y = rotY;

      for (let t = 0; t < tiers; t++) {
        const y = 0.55 + t * 0.72;
        const zOff = t * 0.92;

        // Colorful stadium seat plank
        const plankGeo = new THREE.BoxGeometry(bleacherLen, 0.14, 0.62);
        const plank = new THREE.Mesh(plankGeo, benchMats[t % benchMats.length]);
        plank.position.set(0, y, zOff);
        plank.castShadow = !this.isSoftwareGl;
        plank.receiveShadow = true;
        bank.add(plank);
        this.arenaDisposables.push(plankGeo);

        // Metal foot deck
        const deckGeo = new THREE.BoxGeometry(bleacherLen, 0.08, 0.45);
        const deck = new THREE.Mesh(deckGeo, frameMat);
        deck.position.set(0, y - 0.24, zOff - 0.16);
        bank.add(deck);
        this.arenaDisposables.push(deckGeo);
      }

      // Metallic angled support struts
      const strutGeo = new THREE.BoxGeometry(0.18, 3.1, 0.18);
      this.arenaDisposables.push(strutGeo);
      for (let sx = -bleacherLen / 2 + 1.5; sx <= bleacherLen / 2 - 1.5; sx += 4.75) {
        const backPost = new THREE.Mesh(strutGeo, frameMat);
        backPost.position.set(sx, 1.55, (tiers - 1) * 0.92 + 0.2);
        bank.add(backPost);

        const midPost = new THREE.Mesh(strutGeo, frameMat);
        midPost.scale.y = 0.55;
        midPost.position.set(sx, 0.85, 1.35);
        bank.add(midPost);
      }

      this.scene.add(bank);
    };

    buildBleacherBank(0, -25.8, Math.PI);
    buildBleacherBank(0, 25.8, 0);
    buildBleacherBank(-25.8, 0, -Math.PI / 2);
    buildBleacherBank(25.8, 0, Math.PI / 2);

    // 2. Tall Festival Corner Banner Poles & Fluttering Vertical Banners
    const poleGeo = new THREE.CylinderGeometry(0.11, 0.14, 8.2, 10);
    const finialGeo = new THREE.SphereGeometry(0.24, 10, 8);
    const bannerGeo = new THREE.PlaneGeometry(1.15, 3.2);
    bannerGeo.translate(0.62, 0, 0);
    this.arenaDisposables.push(poleGeo, finialGeo, bannerGeo);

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
      this.scene.add(pole);

      const finial = new THREE.Mesh(finialGeo, pennantMats[colIdx % pennantMats.length]);
      finial.position.set(px, 8.3, pz);
      this.scene.add(finial);

      const banner = new THREE.Mesh(bannerGeo, pennantMats[colIdx % pennantMats.length]);
      const baseRotY = Math.atan2(-px, -pz) + Math.PI * 0.25;
      banner.position.set(px, 6.3, pz);
      banner.rotation.y = baseRotY;
      this.scene.add(banner);
      this.flutterBanners.push({ mesh: banner, baseRotY, phase: i * 0.85 });
    }

    // 3. Celebratory Triangular Pennant Flag Garlands strung around all 4 perimeter fences
    const triShape = new THREE.Shape();
    triShape.moveTo(-0.32, 0);
    triShape.lineTo(0.32, 0);
    triShape.lineTo(0, -0.68);
    triShape.closePath();
    const pennantGeo = new THREE.ShapeGeometry(triShape);
    this.arenaDisposables.push(pennantGeo);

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
        this.scene.add(flag);
        this.flutterBanners.push({ mesh: flag, baseRotY: rotY, phase: k * 0.55 + x1 * 0.1 });
      }
    };

    const edge = GAME_CONSTANTS.ARENA_HALF + 0.65;
    addGarlandSpan(-edge, -edge, edge, -edge, 5.4);
    addGarlandSpan(edge, -edge, edge, edge, 5.4);
    addGarlandSpan(edge, edge, -edge, edge, 5.4);
    addGarlandSpan(-edge, edge, -edge, -edge, 5.4);
  }

  /**
   * Builds all Midnight Stadium night-only props inside `nightGroup` (hidden in Day mode):
   * - Reusable soft additive Sprite glow halo texture
   * - Large glowing cartoon crescent moon (#fff1a8) + warm Sprite halo in upper center-right sky
   * - Mixed crisp dot starfield + 4-point cartoon sparkle stars (#fff7d6)
   * - 8 tall stadium floodlight towers (4 corners + 4 side midpoints) with warm bulb grids,
   *   large Sprite halos, wide translucent ConeGeometry light beams, and warm corner glow pools
   * - Curving catenary festival string lights draped along the full inside perimeter fence
   *   with golden-amber bulbs (#ffd875) and twinkling additive glow sprites
   */
  private buildNightProps(): void {
    const nightGroup = new THREE.Group();
    nightGroup.visible = false;

    // Reusable soft radial-gradient glow texture shared by all additive night glow sprites
    const softGlowTex = createSoftGlowHaloTexture();
    const sparkleStarTex = createSparkleStarTexture();
    this.arenaDisposables.push(softGlowTex, sparkleStarTex);

    // 1. Large Prominent Glowing Cartoon Crescent Moon (#fff1a8) in upper center-right sky
    const outerR = 7.8;
    const innerR = 6.4;
    const innerDx = 3.6;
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
      depth: 0.9,
      bevelEnabled: true,
      bevelThickness: 0.3,
      bevelSize: 0.22,
      bevelSegments: 2,
    });
    moonGeo.center();

    const moonMat = new THREE.MeshStandardMaterial({
      color: 0xfff1a8,
      emissive: 0xfff1a8,
      emissiveIntensity: 1.6,
      roughness: 0.3,
      metalness: 0.0,
      fog: false,
      toneMapped: false,
    });
    const moonMesh = new THREE.Mesh(moonGeo, moonMat);
    moonMesh.rotation.z = 0.4;

    const moonHaloMat = new THREE.SpriteMaterial({
      map: softGlowTex,
      color: 0xfff1a8,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    });
    const moonHaloSprite = new THREE.Sprite(moonHaloMat);
    moonHaloSprite.scale.set(38, 38, 1);
    moonHaloSprite.position.set(0, 0, -1.6);

    const moonHolder = new THREE.Group();
    moonHolder.add(moonMesh, moonHaloSprite);
    // Prominently positioned above center-right horizon from arena center
    moonHolder.position.set(38, 42, -74);
    moonHolder.lookAt(0, 8, 0);
    nightGroup.add(moonHolder);
    this.arenaDisposables.push(moonGeo, moonMat, moonHaloMat);

    // 2. Upgraded Starfield: crisp tiny white/gold dots + brighter 4-point cartoon sparkle stars
    const buildStarLayer = (
      count: number,
      seedOffset: number,
      size: number,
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
        const phi = Math.acos(0.16 + v * 0.82); // Keep stars clearly above horizon
        const radius = 142 + ((i * 31) % 32);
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
        opacity: 0.92,
        depthWrite: false,
        fog: false,
        blending: THREE.AdditiveBlending,
      });
      const points = new THREE.Points(geo, mat);
      points.frustumCulled = false;
      nightGroup.add(points);
      this.arenaDisposables.push(geo, mat);
      return mat;
    };

    this.nightStarsPrimaryMat = buildStarLayer(260, 17, 2.0, softGlowTex, [0xffffff, 0xe2efff, 0xfff7d6]);
    this.nightStarsSecondaryMat = buildStarLayer(180, 91, 1.4, softGlowTex, [0xffffff, 0xdbeafe, 0xfff2be]);
    this.nightStarsSparkleMat = buildStarLayer(72, 151, 5.4, sparkleStarTex, [0xfff7d6, 0xffffff, 0xfff1a8]);

    // 3. 8 Tall Stadium Floodlight Towers (4 corners + 4 side midpoints) with Beams & Sprite Halos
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
    const floodBulbMat = new THREE.MeshBasicMaterial({
      color: 0xfff6cc,
      toneMapped: false,
    });
    const coneAlphaTex = createFloodlightConeAlphaTexture();
    const lightConeMat = new THREE.MeshBasicMaterial({
      color: 0xffe29a,
      alphaMap: coneAlphaTex,
      transparent: true,
      opacity: 0.12,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    const floodHaloSpriteMat = new THREE.SpriteMaterial({
      map: softGlowTex,
      color: 0xfff2ba,
      transparent: true,
      opacity: 0.76,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });

    const pedestalGeo = new THREE.CylinderGeometry(0.68, 0.88, 1.25, 10);
    const mastGeo = new THREE.CylinderGeometry(0.24, 0.42, 16.0, 10);
    const collarGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.24, 10);
    const crossArmGeo = new THREE.BoxGeometry(4.6, 0.26, 0.28);
    const headHousingGeo = new THREE.BoxGeometry(4.4, 2.1, 0.52);
    const hoodVisorGeo = new THREE.BoxGeometry(4.52, 0.12, 0.88);
    const bulbCellGeo = new THREE.BoxGeometry(0.78, 0.66, 0.14);
    const coneHeight = 24.5;
    const coneGeo = new THREE.ConeGeometry(8.6, coneHeight, 22, 1, true);

    this.arenaDisposables.push(
      towerSteelMat,
      towerAccentMat,
      towerConcreteMat,
      hoodDarkMat,
      floodBulbMat,
      coneAlphaTex,
      lightConeMat,
      floodHaloSpriteMat,
      pedestalGeo,
      mastGeo,
      collarGeo,
      crossArmGeo,
      headHousingGeo,
      hoodVisorGeo,
      bulbCellGeo,
      coneGeo,
    );

    const cornerCoord = GAME_CONSTANTS.ARENA_HALF + 3.6; // 25.6 — cleanly outside fence & poles
    const sideCoord = GAME_CONSTANTS.ARENA_HALF + 7.8; // 29.8 — towering cleanly behind bleachers
    const towerSpecs: Array<{ x: number; z: number; mastYBoost: number; hasPointLight: boolean }> = [
      { x: -cornerCoord, z: -cornerCoord, mastYBoost: 0, hasPointLight: true },
      { x: cornerCoord, z: -cornerCoord, mastYBoost: 0, hasPointLight: true },
      { x: cornerCoord, z: cornerCoord, mastYBoost: 0, hasPointLight: true },
      { x: -cornerCoord, z: cornerCoord, mastYBoost: 0, hasPointLight: true },
      { x: 0, z: -sideCoord, mastYBoost: 1.5, hasPointLight: false },
      { x: 0, z: sideCoord, mastYBoost: 1.5, hasPointLight: false },
      { x: -sideCoord, z: 0, mastYBoost: 1.5, hasPointLight: false },
      { x: sideCoord, z: 0, mastYBoost: 1.5, hasPointLight: false },
    ];

    for (const spec of towerSpecs) {
      const { x: tx, z: tz, mastYBoost, hasPointLight } = spec;
      const tower = new THREE.Group();
      tower.position.set(tx, 0, tz);
      // Face +Z of tower directly toward arena center (0, 0)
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

      // Angled floodlight lamp bank tilted downward into the arena
      const headGroup = new THREE.Group();
      headGroup.position.set(0, topY, 0.35);
      headGroup.rotation.x = 0.52;

      const housing = new THREE.Mesh(headHousingGeo, hoodDarkMat);
      headGroup.add(housing);

      const topVisor = new THREE.Mesh(hoodVisorGeo, towerAccentMat);
      topVisor.position.set(0, 1.05, 0.34);
      headGroup.add(topVisor);

      // 4 x 2 grid of bright warm-white glowing floodlight bulbs (#fff6cc)
      for (let col = 0; col < 4; col++) {
        for (let row = 0; row < 2; row++) {
          const bx = -1.44 + col * 0.96;
          const by = -0.45 + row * 0.9;
          const bulb = new THREE.Mesh(bulbCellGeo, floodBulbMat);
          bulb.position.set(bx, by, 0.28);
          headGroup.add(bulb);
        }
      }

      // Big soft warm additive glow sprite covering the lamp face
      const haloSprite = new THREE.Sprite(floodHaloSpriteMat);
      haloSprite.scale.set(13.5, 13.5, 1);
      haloSprite.position.set(0, 0, 0.55);
      haloSprite.renderOrder = 5;
      headGroup.add(haloSprite);

      // Wide translucent additive light-beam cone angled downward into the arena
      const lightCone = new THREE.Mesh(coneGeo, lightConeMat);
      lightCone.rotation.x = -Math.PI / 2; // Apex (+Y) at lamp face, wide base (-Y) projecting along +Z
      lightCone.position.set(0, 0, 0.35 + coneHeight / 2);
      lightCone.renderOrder = 4;
      headGroup.add(lightCone);

      tower.add(headGroup);
      nightGroup.add(tower);

      if (hasPointLight) {
        // Soft warm corner floodlight glow pool near the perimeter fence
        const fillLight = new THREE.PointLight(0xffdf9a, 24, 42, 1.35);
        fillLight.position.set(tx * 0.75, 10.8, tz * 0.75);
        fillLight.visible = false;
        nightGroup.add(fillLight);
        this.nightFloodLights.push(fillLight);
      }
    }

    // 4. Curving Catenary Festival String Lights along the Full Inside Perimeter Fence
    const innerEdge = GAME_CONSTANTS.ARENA_HALF - 0.14;
    const spans: Array<[number, number, number, number]> = [
      [-innerEdge, -innerEdge, innerEdge, -innerEdge],
      [innerEdge, -innerEdge, innerEdge, innerEdge],
      [innerEdge, innerEdge, -innerEdge, innerEdge],
      [-innerEdge, innerEdge, -innerEdge, -innerEdge],
    ];
    const swagsPerSide = 3;
    const bulbsPerSwag = 7;
    const bulbsPerSpan = swagsPerSide * bulbsPerSwag;
    const totalBulbs = spans.length * bulbsPerSpan;

    const bulbGeo = new THREE.SphereGeometry(0.15, 10, 8);
    const bulbMat = new THREE.MeshBasicMaterial({
      color: 0xffd875,
      toneMapped: false,
    });
    const bulbsInstanced = new THREE.InstancedMesh(bulbGeo, bulbMat, totalBulbs);

    this.nightStringHaloEvenMat = new THREE.SpriteMaterial({
      map: softGlowTex,
      color: 0xffd875,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.nightStringHaloOddMat = new THREE.SpriteMaterial({
      map: softGlowTex,
      color: 0xffe28a,
      transparent: true,
      opacity: 0.62,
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
      const wireSteps = swagsPerSide * 16;

      for (let s = 0; s <= wireSteps; s++) {
        const t = s / wireSteps;
        const swagPhase = (t * swagsPerSide) % 1;
        const sag = Math.sin(swagPhase * Math.PI) * 0.72;
        wirePoints.push(new THREE.Vector3(x1 + dx * t, 5.45 - sag, z1 + dz * t));
      }
      const wireGeo = new THREE.BufferGeometry().setFromPoints(wirePoints);
      const wireLine = new THREE.Line(wireGeo, wireMat);
      nightGroup.add(wireLine);
      this.arenaDisposables.push(wireGeo);

      for (let swag = 0; swag < swagsPerSide; swag++) {
        for (let b = 1; b <= bulbsPerSwag; b++) {
          const localT = b / (bulbsPerSwag + 1);
          const globalT = (swag + localT) / swagsPerSide;
          const sag = Math.sin(localT * Math.PI) * 0.72;
          const bx = x1 + dx * globalT;
          const by = 5.45 - sag - 0.14;
          const bz = z1 + dz * globalT;

          dummy.position.set(bx, by, bz);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          bulbsInstanced.setMatrixAt(bulbIdx, dummy.matrix);

          const haloSprite = new THREE.Sprite(
            bulbIdx % 2 === 0 ? this.nightStringHaloEvenMat : this.nightStringHaloOddMat,
          );
          haloSprite.position.set(bx, by, bz);
          haloSprite.scale.set(1.15, 1.15, 1);
          haloSprite.renderOrder = 3;
          nightGroup.add(haloSprite);

          bulbIdx++;
        }
      }
    }

    bulbsInstanced.instanceMatrix.needsUpdate = true;
    bulbsInstanced.computeBoundingSphere();
    nightGroup.add(bulbsInstanced);

    this.arenaDisposables.push(
      bulbGeo,
      bulbMat,
      this.nightStringHaloEvenMat,
      this.nightStringHaloOddMat,
      wireMat,
    );
    this.scene.add(nightGroup);
    this.nightGroup = nightGroup;
  }

  /**
   * Cleanly toggles between the sunlit daytime sports-yard and the Midnight Stadium night theme
   * without touching any arena geometry, hitboxes, or gameplay state.
   */
  setNightMode(enabled: boolean): void {
    this.nightMode = enabled;

    if (enabled) {
      // Deep midnight-blue sky dome, twilight fog, and soft lit moonlit periwinkle-blue clouds
      this.scene.background = new THREE.Color(0x050b1c);
      this.scene.fog = new THREE.FogExp2(0x0c1736, 0.012);
      this.skyMat.map = this.nightSkyTex;
      this.skyMat.needsUpdate = true;

      this.cloudMat.color.setHex(0x5d7ab0);
      this.cloudMat.emissive.setHex(0x24365c);
      this.cloudMat.emissiveIntensity = 0.72;

      // Deepen night floor & park grass to cool twilight slate-blue for crisp shadow contrast
      this.floorMat.color.setHex(0x6c84ae);
      this.grassMat.color.setHex(0x37594e);
      this.markingsMat.color.setHex(0xbce8ff);

      // High-contrast night lighting: cool moonlight + twilight hemisphere + subtle warm fill
      this.hemiLight.color.setHex(0x4c74cc);
      this.hemiLight.groundColor.setHex(0x16223e);
      this.hemiLight.intensity = 0.52;

      this.sunLight.color.setHex(0xc2daff);
      this.sunLight.intensity = 0.76;
      this.sunLight.position.set(22, 34, -28);

      this.bounceFill.color.setHex(0xffe6b8);
      this.bounceFill.intensity = 0.28;

      this.scene.environmentIntensity = 0.16;
      this.renderer.toneMappingExposure = 1.04;
    } else {
      // Restore exact original sunlit daytime sky, fog, clouds, floor, and lighting
      this.scene.background = new THREE.Color(0x87cefa);
      this.scene.fog = new THREE.FogExp2(0xd2f1ff, 0.012);
      this.skyMat.map = this.daySkyTex;
      this.skyMat.needsUpdate = true;

      this.cloudMat.color.setHex(0xffffff);
      this.cloudMat.emissive.setHex(0xe6f6ff);
      this.cloudMat.emissiveIntensity = 0.42;

      this.floorMat.color.setHex(0xffffff);
      this.grassMat.color.setHex(0xffffff);
      this.markingsMat.color.setHex(0xffffff);

      this.hemiLight.color.setHex(0xffffff);
      this.hemiLight.groundColor.setHex(0x55aaff);
      this.hemiLight.intensity = 0.9;

      this.sunLight.color.setHex(0xfff5e0);
      this.sunLight.intensity = 1.5;
      this.sunLight.position.set(24, 38, 18);

      this.bounceFill.color.setHex(0xffe9c7);
      this.bounceFill.intensity = 0.35;

      this.scene.environmentIntensity = 0.42;
      this.renderer.toneMappingExposure = 1.0;
    }

    // Toggle glowing chevrons (>>>) & circular target rings (O) + vibrant saturated night block colors
    for (const item of this.nightEmissiveBarriers) {
      item.mat.emissiveIntensity = enabled ? item.nightIntensity : 0;
      item.mat.color.setHex(enabled ? item.nightColorHex : 0xffffff);
    }
    for (const bumper of this.nightBumperMats) {
      bumper.mat.emissiveIntensity = enabled ? 0.14 : 0;
    }

    // Show/hide night-only props, beams, halos, moon & corner floodlights
    if (this.nightGroup) {
      this.nightGroup.visible = enabled;
    }
    for (const light of this.nightFloodLights) {
      light.visible = enabled;
    }
    if (this.redZoneNightLight && !enabled) {
      this.redZoneNightLight.visible = false;
    }

    // Refresh avatar 5-digit backplate contrast for all active players & decoys
    for (const vis of this.remotePlayers.values()) {
      this.applyAvatarNightContrast(vis.avatar);
    }
    for (const vis of this.remoteDecoys.values()) {
      this.applyAvatarNightContrast(vis.avatar);
    }
  }

  private applyAvatarNightContrast(avatar: AgentAvatar): void {
    const boost = this.nightMode ? 1.18 : 1.0;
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

    this.redZoneSparks = [];
    for (let i = 0; i < sparkCount; i++) {
      this.redZoneSparks.push({
        angle: (i / sparkCount) * Math.PI * 2,
        radius: 1.88 + (i % 4) * 0.14,
        speed: 0.45 + (i % 5) * 0.14,
        phase: (i * 0.27) % 1,
        scale: 0.7 + (i % 3) * 0.35,
      });
    }
    group.add(sparksMesh);

    // Subtle night-only Red Zone ground/beam glow light
    const rzNightLight = new THREE.PointLight(0xff3b54, 7.5, 11, 1.5);
    rzNightLight.position.set(0, 1.6, 0);
    rzNightLight.visible = false;
    group.add(rzNightLight);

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

  /**
   * Builds chunky, colorful fingerless-gloved first-person forearms/hands attached to camera.
   */
  private buildFirstPersonViewmodel(): void {
    const root = new THREE.Group();
    root.visible = false;

    // Vibrant Teal & Coral-Orange Fingerless Tactical Sports Gloves
    const sleeveMat = new THREE.MeshStandardMaterial({
      color: 0x2596ff,
      roughness: 0.78,
      metalness: 0.02,
    });
    const cuffMat = new THREE.MeshStandardMaterial({
      color: 0xfffdf7,
      roughness: 0.65,
      metalness: 0.04,
    });
    const gloveTealMat = new THREE.MeshStandardMaterial({
      color: 0x14b8a6,
      roughness: 0.62,
      metalness: 0.06,
    });
    const knuckleOrangeMat = new THREE.MeshStandardMaterial({
      color: 0xfb923c,
      roughness: 0.3,
      metalness: 0.12,
    });
    const accentYellowMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.35,
      metalness: 0.1,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xfcd5b5,
      roughness: 0.72,
      metalness: 0.0,
    });

    this.arenaDisposables.push(
      sleeveMat,
      cuffMat,
      gloveTealMat,
      knuckleOrangeMat,
      accentYellowMat,
      skinMat,
    );

    const buildGlovedHand = (side: -1 | 1): THREE.Group => {
      const hand = new THREE.Group();

      // Hoodie forearm sleeve entering from bottom corner
      const forearmGeo = new THREE.CylinderGeometry(0.052, 0.064, 0.34, 10);
      const forearm = new THREE.Mesh(forearmGeo, sleeveMat);
      forearm.rotation.x = Math.PI * 0.44;
      forearm.position.set(0, -0.04, 0.16);
      hand.add(forearm);

      // Crisp white athletic wristband cuff
      const cuffGeo = new THREE.CylinderGeometry(0.056, 0.054, 0.055, 10);
      const cuff = new THREE.Mesh(cuffGeo, cuffMat);
      cuff.rotation.x = Math.PI * 0.44;
      cuff.position.set(0, -0.015, 0.015);
      hand.add(cuff);

      // Chunky teal fingerless glove palm & backhand wrap
      const palmGeo = new THREE.BoxGeometry(0.115, 0.078, 0.135);
      const palm = new THREE.Mesh(palmGeo, gloveTealMat);
      palm.position.set(0, 0.0, -0.07);
      hand.add(palm);

      // Bright orange sports knuckle bumper guard across the back of the glove
      const knuckleGeo = new THREE.BoxGeometry(0.122, 0.032, 0.05);
      const knuckle = new THREE.Mesh(knuckleGeo, knuckleOrangeMat);
      knuckle.position.set(0, 0.032, -0.105);
      hand.add(knuckle);

      // Sunshine yellow velcro wrist strap accent
      const strapGeo = new THREE.BoxGeometry(0.12, 0.025, 0.032);
      const strap = new THREE.Mesh(strapGeo, accentYellowMat);
      strap.position.set(0, 0.028, -0.02);
      hand.add(strap);

      // 4 chunky curled fingers peeking out of the fingerless glove
      const fingerGeo = new THREE.CapsuleGeometry(0.0145, 0.035, 5, 8);
      for (let f = 0; f < 4; f++) {
        const fx = -0.039 + f * 0.026;
        const finger = new THREE.Mesh(fingerGeo, skinMat);
        finger.position.set(fx, -0.008, -0.155);
        finger.rotation.x = Math.PI * 0.32;
        hand.add(finger);
      }

      // Chunky inner thumb peeking out of fingerless glove
      const thumbGeo = new THREE.CapsuleGeometry(0.016, 0.036, 5, 8);
      const thumb = new THREE.Mesh(thumbGeo, skinMat);
      thumb.position.set(-side * 0.068, 0.005, -0.1);
      thumb.rotation.z = side * 0.65;
      thumb.rotation.x = Math.PI * 0.35;
      hand.add(thumb);

      this.arenaDisposables.push(forearmGeo, cuffGeo, palmGeo, knuckleGeo, strapGeo, fingerGeo, thumbGeo);
      return hand;
    };

    const leftHand = buildGlovedHand(-1);
    leftHand.position.set(-0.34, -0.31, -0.52);
    leftHand.rotation.set(0.18, 0.24, -0.14);

    const rightHand = buildGlovedHand(1);
    rightHand.position.set(0.34, -0.31, -0.52);
    rightHand.rotation.set(0.18, -0.24, 0.14);

    root.add(leftHand, rightHand);
    this.camera.add(root);

    this.viewmodelGroup = root;
    this.leftHandGroup = leftHand;
    this.rightHandGroup = rightHand;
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
      if (this.viewmodelGroup) this.viewmodelGroup.visible = false;
      if (this.dashLinesGroup) this.dashLinesGroup.visible = false;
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
      for (const sphere of s.spheres) {
        (sphere.material as THREE.Material).dispose();
      }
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
    this.dashGesture = 1.0;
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
  ): void {
    let vis = map.get(id);
    if (!vis) {
      const avatar = createAgentAvatar(color, code, isDecoy, this.maxAnisotropy);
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

  /**
   * Spawns playful, puffy pastel-pink & warm-cream bubble cloud spheres that block vision cleanly.
   */
  private spawnSmokeVisual(s: SmokeSnapshot): void {
    const group = new THREE.Group();
    group.position.set(s.x, 0, s.z);

    const spheres: THREE.Mesh[] = [];
    const offsets: THREE.Vector3[] = [];
    const baseScales: number[] = [];

    // Dense 12-sphere puffy bubble cloud cluster (blocks sightlines and backplate codes cleanly)
    const layout = [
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

    for (let i = 0; i < layout.length; i++) {
      const [ox, oy, oz, scale] = layout[i];
      const baseMat = this.smokePaletteMats[i % this.smokePaletteMats.length];
      const mat = baseMat.clone();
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
   * Triggers celebratory 3D confetti/star bursts and sound effects for authoritative match events.
   */
  handleGameEvent(event: GameEvent): void {
    if (event.type === 'ELIMINATION') {
      this.spawnCelebrationBurst(event.x, event.y, event.z, event.victimColor);
      this.audio.playElimination(event.attackerId === this.localPlayerId);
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
      this.audio.playRedZoneAlert();
    } else if (event.type === 'RED_ZONE_TAGGED') {
      if (event.playerId === this.localPlayerId) {
        this.redZoneLocalSafe = true;
        this.audio.playRedZoneTagged();
      }
    } else if (event.type === 'RED_ZONE_PENALTY') {
      this.spawnCelebrationBurst(event.x, event.y, event.z, event.victimColor);
      this.audio.playElimination(false);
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

    for (let i = 0; i < 46; i++) {
      const isStar = i % 3 === 0;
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

    // Animate first-person gloved viewmodel & comic dash lines
    this.updateViewmodelAndDashLines(dt, nowPerf / 1000, movedDist > 0.002, isDashing);

    // Emit local transform at 20Hz
    if (nowPerf - this.lastMoveEmitAt >= GAME_CONSTANTS.TICK_INTERVAL_MS) {
      this.lastMoveEmitAt = nowPerf;
      this.callbacks.onSendMove(this.localX, 0, this.localZ, this.localYaw);
    }
  }

  private updateViewmodelAndDashLines(
    dt: number,
    timeSec: number,
    isMoving: boolean,
    isDashing: boolean,
  ): void {
    if (this.viewmodelGroup && this.leftHandGroup && this.rightHandGroup) {
      const showHands = this.activePlaying && this.localAlive;
      this.viewmodelGroup.visible = showHands;

      if (showHands) {
        // Decay spring gestures smoothly
        this.dashGesture = THREE.MathUtils.damp(this.dashGesture, 0, 10, dt);
        this.hackGestureLeft = THREE.MathUtils.damp(this.hackGestureLeft, 0, 14, dt);
        this.hackGestureRight = THREE.MathUtils.damp(this.hackGestureRight, 0, 14, dt);
        this.cheerGesture = THREE.MathUtils.damp(this.cheerGesture, 0, 6.5, dt);

        const walkWeight = isMoving ? 1 : 0;
        const bobX = Math.cos(this.localWalkBob * 0.5) * 0.022 * walkWeight;
        const bobY = Math.abs(Math.sin(this.localWalkBob * 0.5)) * 0.028 * walkWeight;
        const idleBreath = Math.sin(timeSec * 3.1) * 0.008;

        const strafeShift =
          (this.keys.has('KeyA') ? 0.028 : 0) + (this.keys.has('KeyD') ? -0.028 : 0);

        // Dash shove burst (pushes both gloved hands energetically forward & slightly inward)
        const shoveZ = -this.dashGesture * 0.14;
        const shoveY = this.dashGesture * 0.04;
        const shoveIn = this.dashGesture * 0.055;

        // Playful fist-pump cheer lift on elimination
        const cheerLift = Math.sin(this.cheerGesture * Math.PI) * 0.09;

        // Alternating bouncy ready-hand tap on backplate digit entry
        const leftTapZ = -this.hackGestureLeft * 0.08;
        const leftTapY = this.hackGestureLeft * 0.045;
        const rightTapZ = -this.hackGestureRight * 0.08;
        const rightTapY = this.hackGestureRight * 0.045;

        this.leftHandGroup.position.set(
          -0.34 + bobX + strafeShift + shoveIn,
          -0.31 + bobY + idleBreath + shoveY + leftTapY + cheerLift,
          -0.52 + shoveZ + leftTapZ,
        );
        this.leftHandGroup.rotation.set(
          0.18 + this.dashGesture * 0.28 + this.hackGestureLeft * 0.25 + cheerLift * 2.0,
          0.24 - this.dashGesture * 0.22,
          -0.14 + this.currentRoll * 1.4 - this.dashGesture * 0.18,
        );

        this.rightHandGroup.position.set(
          0.34 + bobX + strafeShift - shoveIn,
          -0.31 + (walkWeight ? Math.abs(Math.cos(this.localWalkBob * 0.5)) * 0.028 : 0) + idleBreath + shoveY + rightTapY + cheerLift,
          -0.52 + shoveZ + rightTapZ,
        );
        this.rightHandGroup.rotation.set(
          0.18 + this.dashGesture * 0.28 + this.hackGestureRight * 0.25 + cheerLift * 2.0,
          -0.24 + this.dashGesture * 0.22,
          0.14 + this.currentRoll * 1.4 + this.dashGesture * 0.18,
        );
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
      // Playful bouncy bubble pop-in scaling
      const pop = ageSec < 0.45 ? 1 + Math.sin((ageSec / 0.45) * Math.PI) * 0.12 : 1;
      const expand = Math.min(1, 0.25 + ageSec * 1.55) * pop;
      const fadeOut = remainSec < 1.1 ? remainSec / 1.1 : 1;

      for (let i = 0; i < sv.spheres.length; i++) {
        const mesh = sv.spheres[i];
        const off = sv.offsets[i];
        const swayX = Math.sin(timeSec * 1.15 + i * 1.4) * 0.16;
        const swayY = Math.cos(timeSec * 1.35 + i * 1.1) * 0.1;
        const bubbleSquish = 1 + Math.sin(timeSec * 2.4 + i) * 0.04;
        mesh.position.set(off.x * expand + swayX, off.y * expand + swayY, off.z * expand);
        mesh.scale.setScalar(sv.baseScales[i] * expand * bubbleSquish);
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
    const nightBoost = this.nightMode ? 0.14 : 0;
    this.redZoneOuterRingMat.opacity = Math.min(1, 0.86 + pulse * 0.12 + nightBoost * 0.6);
    this.redZoneInnerRingMat.opacity = Math.min(1, 0.82 - pulse * 0.1 + nightBoost * 0.6);
    this.redZoneBeamMat.opacity = Math.min(0.92, (isSafe ? 0.48 : 0.6) + pulse * 0.12 + nightBoost);
    this.redZoneSparksMat.opacity = this.nightMode ? 1.0 : 0.92;

    if (this.redZoneNightLight) {
      this.redZoneNightLight.visible = this.nightMode;
      if (this.nightMode) {
        this.redZoneNightLight.color.setHex(beamColor);
        this.redZoneNightLight.intensity = 7.5 + pulse * 1.4;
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
      _sparkDummy.scale.setScalar(Math.max(0.01, fadeScale));
      _sparkDummy.updateMatrix();
      this.redZoneSparksMesh.setMatrixAt(i, _sparkDummy.matrix);
    }
    this.redZoneSparksMesh.instanceMatrix.needsUpdate = true;
  }

  private updateEnvironmentMotion(dt: number, timeSec: number): void {
    // Gently drift fluffy clouds across the sky
    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      c.angle += c.speed * dt;
      c.group.position.set(
        Math.cos(c.angle) * c.orbitRadius,
        c.baseY + Math.sin(timeSec * 0.45 + c.bobOffset) * 0.45,
        Math.sin(c.angle) * c.orbitRadius,
      );
      c.group.rotation.y = -c.angle;
    }

    // Gentle breezy flutter on festival banners & pennant garlands
    for (let i = 0; i < this.flutterBanners.length; i++) {
      const b = this.flutterBanners[i];
      b.mesh.rotation.y = b.baseRotY + Math.sin(timeSec * 3.2 + b.phase) * 0.16;
    }

    // Gentle twinkling starlight & festival string-light halos when Night Mode is active
    if (this.nightMode) {
      if (this.nightStarsPrimaryMat && this.nightStarsSecondaryMat) {
        this.nightStarsPrimaryMat.opacity = 0.82 + Math.sin(timeSec * 2.1) * 0.14;
        this.nightStarsSecondaryMat.opacity = 0.72 + Math.cos(timeSec * 2.9 + 1.2) * 0.2;
      }
      if (this.nightStarsSparkleMat) {
        this.nightStarsSparkleMat.opacity = 0.8 + Math.sin(timeSec * 3.4 + 0.6) * 0.18;
      }
      if (this.nightStringHaloEvenMat && this.nightStringHaloOddMat) {
        this.nightStringHaloEvenMat.opacity = 0.64 + Math.sin(timeSec * 2.6) * 0.1;
        this.nightStringHaloOddMat.opacity = 0.64 + Math.cos(timeSec * 2.6) * 0.1;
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

    this.updateEnvironmentMotion(dt, timeSec);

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
      // Sunny aerial orbit preview over the festival sports-yard while in Lobby / Ended
      this.orbitAngle += dt * 0.14;
      const radius = 20.5;
      this.camera.position.set(
        Math.cos(this.orbitAngle) * radius,
        10.2 + Math.sin(this.orbitAngle * 1.5) * 0.85,
        Math.sin(this.orbitAngle) * radius,
      );
      this.camera.lookAt(0, 1.6, 0);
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

    for (const p of this.confettiParticles) {
      this.scene.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    this.confettiParticles = [];

    this.sharedConfettiGeo.dispose();
    this.sharedStarGeo.dispose();
    this.sharedSmokeGeo.dispose();
    for (const m of this.smokePaletteMats) m.dispose();
    for (const d of this.arenaDisposables) d.dispose();

    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
