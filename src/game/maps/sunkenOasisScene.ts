import * as THREE from 'three';
import {
  SUNKEN_OASIS_ARCS,
  SUNKEN_OASIS_MOSAIC_RADIUS,
  SUNKEN_OASIS_RADIUS,
} from '../../shared/arena.ts';
import type { ArenaMapInstance, MapSceneOptions } from './types.ts';

// -----------------------------------------------------------------------------
// Procedural Canvas Textures (Zero External Assets)
// -----------------------------------------------------------------------------

function createOrganicDesertSandTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const baseGrad = ctx.createLinearGradient(0, 0, 512, 512);
  baseGrad.addColorStop(0, '#edd3a0');
  baseGrad.addColorStop(0.5, '#e5c58a');
  baseGrad.addColorStop(1, '#ddb87b');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Soft tonal desert sand drifts (zero grid lines)
  for (let i = 0; i < 42; i++) {
    const px = (i * 137) % 512;
    const py = (i * 223) % 512;
    const r = 48 + (i % 5) * 18;
    const g = ctx.createRadialGradient(px, py, 4, px, py, r);
    const warm = i % 2 === 0;
    g.addColorStop(0, warm ? 'rgba(248, 226, 180, 0.30)' : 'rgba(202, 158, 96, 0.20)');
    g.addColorStop(1, 'rgba(232, 198, 142, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Gentle wind-swept sand ripple bands
  for (let row = 0; row < 22; row++) {
    const baseY = (row / 22) * 512;
    ctx.beginPath();
    for (let x = 0; x <= 512; x += 16) {
      const wave = Math.sin((x / 512) * Math.PI * 4 + row * 0.9) * 5.0;
      if (x === 0) ctx.moveTo(x, baseY + wave);
      else ctx.lineTo(x, baseY + wave);
    }
    ctx.strokeStyle = row % 2 === 0 ? 'rgba(255, 246, 220, 0.16)' : 'rgba(182, 138, 78, 0.10)';
    ctx.lineWidth = 4;
    ctx.stroke();
  }

  // Subtle fine organic sand grain
  for (let i = 0; i < 800; i++) {
    const px = (i * 197) % 512;
    const py = (i * 313) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 248, 226, 0.16)' : 'rgba(174, 130, 74, 0.10)';
    ctx.fillRect(px, py, 2, 1.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4.5, 4.5);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Warm stylized carved sandstone masonry with soft mortar seams and a weathered
 * matte turquoise-teal plaster band along the bottom ~22%.
 */
function createWeatheredSandstoneTexture(
  maxAnisotropy: number,
  includeBaseTrim = true,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#e6c896';
  ctx.fillRect(0, 0, 512, 512);

  // Soft large ashlar stone blocks (gentle contrast, no harsh cartoon outlines)
  const rows = 4;
  const rowH = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    const offset = (r % 2) * 128;
    for (let x = -128; x < 512; x += 256) {
      const shade = ((r * 31 + (x + 128) * 7) % 14) - 7;
      ctx.fillStyle = `rgb(${232 + shade}, ${201 + shade}, ${152 + shade})`;
      ctx.fillRect(x + offset + 3, y + 3, 250, rowH - 6);

      // Sunlit upper bevel
      ctx.fillStyle = 'rgba(255, 247, 226, 0.24)';
      ctx.fillRect(x + offset + 4, y + 4, 248, 5);

      // Soft warm mortar seam
      ctx.strokeStyle = 'rgba(164, 124, 78, 0.20)';
      ctx.lineWidth = 3;
      ctx.strokeRect(x + offset + 2, y + 2, 252, rowH - 4);
    }
  }

  // Gentle sun-baked tonal weathering
  for (let i = 0; i < 24; i++) {
    const bx = (i * 113) % 512;
    const by = (i * 179) % 395;
    const r = 24 + (i % 4) * 12;
    const g = ctx.createRadialGradient(bx, by, 2, bx, by, r);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(255, 242, 214, 0.16)' : 'rgba(182, 138, 86, 0.11)');
    g.addColorStop(1, 'rgba(232, 200, 150, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();
  }

  if (includeBaseTrim) {
    // Clean, subtly weathered turquoise-teal plaster band along bottom ~21%
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 512);
    for (let x = 0; x <= 512; x += 8) {
      const wave =
        Math.sin((x / 512) * Math.PI * 4) * 7 +
        Math.cos((x / 512) * Math.PI * 8 + 0.6) * 4;
      ctx.lineTo(x, 408 + wave);
    }
    ctx.lineTo(512, 512);
    ctx.closePath();

    const tealGrad = ctx.createLinearGradient(0, 398, 0, 512);
    tealGrad.addColorStop(0, '#59bab0');
    tealGrad.addColorStop(0.55, '#4ca99f');
    tealGrad.addColorStop(1, '#3d9087');
    ctx.fillStyle = tealGrad;
    ctx.fill();

    ctx.strokeStyle = 'rgba(204, 248, 242, 0.28)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();

    // Subtle aged stone chips near base
    ctx.fillStyle = 'rgba(218, 182, 130, 0.45)';
    for (const [cx, cy, rx, ry] of [
      [74, 442, 10, 4.5],
      [230, 470, 12, 5],
      [386, 438, 9, 4],
    ]) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0.08, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = includeBaseTrim ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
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

  ctx.fillStyle = '#244798';
  ctx.fillRect(0, 0, 512, 512);

  ctx.beginPath();
  ctx.arc(cx, cy, 250, 0, Math.PI * 2);
  ctx.fillStyle = '#d8b67f';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, 238, 0, Math.PI * 2);
  ctx.fillStyle = '#2b55b5';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, 220, 0, Math.PI * 2);
  ctx.strokeStyle = '#ead3a4';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 216, 0, Math.PI * 2);
  ctx.fillStyle = '#3365cc';
  ctx.fill();

  for (const r of [184, 148, 114]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(235, 213, 168, 0.56)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 8; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 4);

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 216, -Math.PI / 8, Math.PI / 8);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? 'rgba(30, 64, 175, 0.34)' : 'rgba(56, 189, 248, 0.16)';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(64, 0);
    ctx.lineTo(238, 0);
    ctx.strokeStyle = '#ead4a6';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    ctx.save();
    ctx.rotate(Math.PI / 8);
    ctx.fillStyle = '#4aa89e';
    ctx.strokeStyle = '#efe0b9';
    ctx.lineWidth = 2.5;
    ctx.fillRect(142, -16, 32, 32);
    ctx.strokeRect(142, -16, 32, 32);
    ctx.fillStyle = '#244796';
    ctx.fillRect(150, -8, 16, 16);
    ctx.restore();

    ctx.restore();
  }
  ctx.restore();

  for (const [r, hex] of [
    [94, '#ead3a3'],
    [84, '#1e3f8f'],
    [68, '#4aa89e'],
    [52, '#ead3a3'],
    [44, '#2d5cc4'],
    [24, '#6ec4cc'],
    [12, '#254a9e'],
  ] as Array<[number, string]>) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = hex;
    ctx.fill();
  }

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

  ctx.fillStyle = '#3cc4d1';
  ctx.fillRect(0, 0, 256, 256);

  const topFoam = ctx.createLinearGradient(0, 0, 0, 34);
  topFoam.addColorStop(0, 'rgba(232, 252, 255, 0.58)');
  topFoam.addColorStop(1, 'rgba(60, 196, 209, 0)');
  ctx.fillStyle = topFoam;
  ctx.fillRect(0, 0, 256, 34);

  const botFoam = ctx.createLinearGradient(0, 222, 0, 256);
  botFoam.addColorStop(0, 'rgba(60, 196, 209, 0)');
  botFoam.addColorStop(1, 'rgba(232, 252, 255, 0.58)');
  ctx.fillStyle = botFoam;
  ctx.fillRect(0, 222, 256, 34);

  for (let i = 0; i < 42; i++) {
    const x = (i * 59) % 256;
    const y = 32 + ((i * 89) % 192);
    const r = 14 + (i % 5) * 7;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0, 'rgba(218, 253, 255, 0.42)');
    grad.addColorStop(0.6, 'rgba(116, 236, 240, 0.16)');
    grad.addColorStop(1, 'rgba(60, 196, 209, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(236, 254, 255, 0.34)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 20; i++) {
    const sx = (i * 73) % 256;
    const sy = 36 + ((i * 47) % 184);
    ctx.beginPath();
    ctx.arc(sx, sy, 12 + (i % 3) * 6, 0.15, 1.9);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(16, 1);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createWaterfallTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 256, 0);
  bg.addColorStop(0, '#4bc9d4');
  bg.addColorStop(0.5, '#72e3ed');
  bg.addColorStop(1, '#4bc9d4');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 52; i++) {
    const x = (i * 23) % 256;
    const y = (i * 53) % 256;
    const h = 44 + (i % 5) * 28;
    const w = 4 + (i % 4) * 3;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(242, 254, 255, 0.72)' : 'rgba(176, 245, 250, 0.45)';
    ctx.fillRect(x, y, w, h);
    if (y + h > 256) {
      ctx.fillRect(x, y - 256, w, h);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 1.35);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createCanopyClothTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#56b59f';
  ctx.fillRect(0, 0, 256, 256);

  for (let x = 0; x < 256; x += 32) {
    ctx.fillStyle = (x / 32) % 2 === 0 ? 'rgba(255, 255, 255, 0.08)' : 'rgba(20, 78, 66, 0.08)';
    ctx.fillRect(x, 0, 16, 256);
  }
  const foldGrad = ctx.createLinearGradient(0, 0, 0, 256);
  foldGrad.addColorStop(0, 'rgba(32, 90, 78, 0.16)');
  foldGrad.addColorStop(0.55, 'rgba(255, 255, 255, 0.07)');
  foldGrad.addColorStop(1, 'rgba(24, 72, 62, 0.22)');
  ctx.fillStyle = foldGrad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createBannerTexture(primaryHex: string, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, 128, 256);

  ctx.strokeStyle = '#ebd07e';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 8, 108, 224);

  ctx.save();
  ctx.translate(64, 120);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#f5da8c';
  ctx.fillRect(-20, -20, 40, 40);
  ctx.fillStyle = primaryHex;
  ctx.fillRect(-12, -12, 24, 24);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

// -----------------------------------------------------------------------------
// Custom Low-Poly Stylized Geometry Helpers
// -----------------------------------------------------------------------------

function createCurvedArcPrismGeometry(
  rIn: number,
  rOut: number,
  startAngle: number,
  endAngle: number,
  yBot: number,
  yTop: number,
  segments = 14,
  uTileScale = 5.5,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];

  const pushQuad = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
    ua: [number, number],
    ub: [number, number],
    uc: [number, number],
    ud: [number, number],
  ) => {
    positions.push(...a, ...b, ...c, ...a, ...c, ...d);
    uvs.push(...ua, ...ub, ...uc, ...ua, ...uc, ...ud);
  };

  const span = endAngle - startAngle;
  const rMid = (rIn + rOut) * 0.5;
  const arcLen = Math.max(0.5, rMid * span);

  for (let i = 0; i < segments; i++) {
    const t0 = i / segments;
    const t1 = (i + 1) / segments;
    const a0 = startAngle + t0 * span;
    const a1 = startAngle + t1 * span;

    const c0 = Math.cos(a0);
    const s0 = Math.sin(a0);
    const c1 = Math.cos(a1);
    const s1 = Math.sin(a1);

    const i0B: [number, number, number] = [rIn * c0, yBot, rIn * s0];
    const i0T: [number, number, number] = [rIn * c0, yTop, rIn * s0];
    const i1B: [number, number, number] = [rIn * c1, yBot, rIn * s1];
    const i1T: [number, number, number] = [rIn * c1, yTop, rIn * s1];

    const o0B: [number, number, number] = [rOut * c0, yBot, rOut * s0];
    const o0T: [number, number, number] = [rOut * c0, yTop, rOut * s0];
    const o1B: [number, number, number] = [rOut * c1, yBot, rOut * s1];
    const o1T: [number, number, number] = [rOut * c1, yTop, rOut * s1];

    const u0 = (t0 * arcLen) / uTileScale;
    const u1 = (t1 * arcLen) / uTileScale;

    pushQuad(o0B, o0T, o1T, o1B, [u0, 0], [u0, 1], [u1, 1], [u1, 0]);
    pushQuad(i0B, i1B, i1T, i0T, [u0, 0], [u1, 0], [u1, 1], [u0, 1]);
    pushQuad(i0T, i1T, o1T, o0T, [u0, 0.72], [u1, 0.72], [u1, 0.96], [u0, 0.96]);
    pushQuad(i0B, o0B, o1B, i1B, [u0, 0.72], [u0, 0.96], [u1, 0.96], [u1, 0.72]);
  }

  const cs = Math.cos(startAngle);
  const ss = Math.sin(startAngle);
  pushQuad(
    [rIn * cs, yBot, rIn * ss],
    [rIn * cs, yTop, rIn * ss],
    [rOut * cs, yTop, rOut * ss],
    [rOut * cs, yBot, rOut * ss],
    [0, 0],
    [0, 1],
    [0.25, 1],
    [0.25, 0],
  );

  const ce = Math.cos(endAngle);
  const se = Math.sin(endAngle);
  pushQuad(
    [rIn * ce, yBot, rIn * se],
    [rOut * ce, yBot, rOut * se],
    [rOut * ce, yTop, rOut * se],
    [rIn * ce, yTop, rIn * se],
    [0, 0],
    [0.25, 0],
    [0.25, 1],
    [0, 1],
  );

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

function createAnnularWaterGeometry(
  rIn: number,
  rOut: number,
  y: number,
  segments = 72,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];

  for (let i = 0; i < segments; i++) {
    const t0 = i / segments;
    const t1 = (i + 1) / segments;
    const a0 = t0 * Math.PI * 2;
    const a1 = t1 * Math.PI * 2;
    const c0 = Math.cos(a0);
    const s0 = Math.sin(a0);
    const c1 = Math.cos(a1);
    const s1 = Math.sin(a1);

    positions.push(
      rIn * c0, y, rIn * s0,
      rIn * c1, y, rIn * s1,
      rOut * c1, y, rOut * s1,
      rIn * c0, y, rIn * s0,
      rOut * c1, y, rOut * s1,
      rOut * c0, y, rOut * s0,
    );
    for (let k = 0; k < 6; k++) normals.push(0, 1, 0);
    uvs.push(t0, 0, t1, 0, t1, 1, t0, 0, t1, 1, t0, 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geo;
}

function createDrapedCanopyGeometry(width: number, depth: number): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(width, depth, 10, 8);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const u = x / (width * 0.5);
    const v = (z + depth * 0.5) / depth; // 0 (front edge) .. 1 (back at wall)

    const slopeY = (v - 0.35) * 0.44;
    const centerBell = (1 - u * u) * Math.sin(v * Math.PI);
    const sag = -0.22 * centerBell;
    const frontRipple = v < 0.2 ? Math.cos(u * Math.PI * 2.5) * 0.03 * (1 - v / 0.2) : 0;

    pos.setY(i, slopeY + sag + frontRipple);
  }

  geo.computeVertexNormals();
  return geo;
}

function createAmphoraGeometry(tall = false): THREE.LatheGeometry {
  const pts = tall
    ? [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.14, 0.0),
        new THREE.Vector2(0.24, 0.16),
        new THREE.Vector2(0.26, 0.34),
        new THREE.Vector2(0.16, 0.5),
        new THREE.Vector2(0.13, 0.58),
        new THREE.Vector2(0.17, 0.64),
        new THREE.Vector2(0.14, 0.64),
        new THREE.Vector2(0.1, 0.52),
      ]
    : [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.16, 0.0),
        new THREE.Vector2(0.28, 0.15),
        new THREE.Vector2(0.27, 0.3),
        new THREE.Vector2(0.17, 0.41),
        new THREE.Vector2(0.2, 0.46),
        new THREE.Vector2(0.16, 0.46),
        new THREE.Vector2(0.12, 0.36),
      ];
  return new THREE.LatheGeometry(pts, 12);
}

/**
 * Extruded sandstone arch span along X with semicircular cutout underneath.
 * Guaranteed valid whenever `archCenterY + archRadius < topY` and `archRadius < spanWidth * 0.5`.
 */
function createArchSpanGeometry(
  spanWidth: number,
  topY: number,
  botY: number,
  archRadius: number,
  archCenterY: number,
  depth: number,
): THREE.ExtrudeGeometry {
  const half = spanWidth * 0.5;
  const safeR = Math.min(archRadius, half - 0.2, topY - archCenterY - 0.12);
  const shape = new THREE.Shape();
  shape.moveTo(-half, botY);
  shape.lineTo(-safeR, botY);
  if (archCenterY > botY) {
    shape.lineTo(-safeR, archCenterY);
  }
  shape.absarc(0, archCenterY, safeR, Math.PI, 0, true);
  if (archCenterY > botY) {
    shape.lineTo(safeR, botY);
  }
  shape.lineTo(half, botY);
  shape.lineTo(half, topY);
  shape.lineTo(-half, topY);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    curveSegments: 14,
  });
  geo.translate(0, 0, -depth * 0.5);

  const uvAttr = geo.attributes.uv as THREE.BufferAttribute;
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const normAttr = geo.attributes.normal as THREE.BufferAttribute;
  const scale = 1 / 4.2;
  for (let i = 0; i < posAttr.count; i++) {
    const nx = Math.abs(normAttr.getX(i));
    const nz = Math.abs(normAttr.getZ(i));
    const px = posAttr.getX(i);
    const py = posAttr.getY(i);
    const pz = posAttr.getZ(i);
    if (nz >= nx) {
      uvAttr.setXY(i, px * scale, py * scale);
    } else {
      uvAttr.setXY(i, pz * scale, py * scale);
    }
  }
  uvAttr.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function createPointedBannerGeometry(width: number, height: number): THREE.BufferGeometry {
  const hw = width * 0.5;
  const tipY = -height;
  const shoulderY = -height * 0.78;
  const positions = new Float32Array([
    -hw, 0, 0,
    -hw, shoulderY, 0,
    hw, shoulderY, 0,
    -hw, 0, 0,
    hw, shoulderY, 0,
    hw, 0, 0,
    -hw, shoulderY, 0,
    0, tipY, 0,
    hw, shoulderY, 0,
  ]);
  const uvs = new Float32Array([
    0, 1,
    0, 0.22,
    1, 0.22,
    0, 1,
    1, 0.22,
    1, 1,
    0, 0.22,
    0.5, 0,
    1, 0.22,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

function createCreasedPalmFrondGeometry(length = 3.1, width = 0.92, droopScale = 1.0): THREE.BufferGeometry {
  const segs = 8;
  const positions: number[] = [];

  const sampleAt = (t: number) => {
    const x = t * length;
    const archY = Math.sin(t * Math.PI * 0.75) * 0.85 - t * t * 1.35 * droopScale;
    const halfW = width * 0.5 * Math.sin(Math.min(1, t * 1.05 + 0.14) * Math.PI * 0.86);
    const vCrease = 0.08 + t * 0.16;
    return {
      center: [x, archY, 0] as [number, number, number],
      left: [x, archY - vCrease, -halfW] as [number, number, number],
      right: [x, archY - vCrease, halfW] as [number, number, number],
    };
  };

  for (let i = 0; i < segs; i++) {
    const p0 = sampleAt(i / segs);
    const p1 = sampleAt((i + 1) / segs);

    positions.push(...p0.center, ...p0.left, ...p1.left);
    positions.push(...p0.center, ...p1.left, ...p1.center);

    positions.push(...p0.center, ...p1.center, ...p1.right);
    positions.push(...p0.center, ...p1.right, ...p0.right);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Angular, craggy, flat-topped desert canyon mesa block (replaces smooth cylinders).
 */
function createCanyonRockGeometry(seed: number): THREE.BufferGeometry {
  const base = new THREE.BoxGeometry(1.0, 1.0, 1.0, 3, 2, 3);
  const geo = base.toNonIndexed();
  base.dispose();

  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Taper slightly toward top plateau (wider grounded base, flat sculpted mesa top)
    const yNorm = y + 0.5; // 0 at bottom .. 1 at top
    const taper = 1.18 - yNorm * 0.34;
    x *= taper;
    z *= taper;

    // Deterministic angular crag facets along horizontal edges & mid-strata ledge
    const hashA = Math.sin(x * 7.3 + z * 5.9 + seed * 3.1);
    const hashB = Math.cos(z * 6.7 - x * 4.8 + y * 5.2 + seed * 2.3);
    const edgeFactor = Math.max(Math.abs(x), Math.abs(z));
    if (edgeFactor > 0.25) {
      x += hashA * 0.14;
      z += hashB * 0.14;
    }
    // Keep top slightly terraced & uneven rather than razor flat
    if (yNorm > 0.85) {
      y += hashA * 0.055;
    } else if (yNorm > 0.2 && yNorm < 0.8) {
      // Mid-height rock strata step
      const stepOut = hashB > 0 ? 1.08 : 0.94;
      x *= stepOut;
      z *= stepOut;
    }

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

function createRollingDunesGeometry(): THREE.BufferGeometry {
  const rSegs = 28;
  const aSegs = 90;
  const rMin = 33.8;
  const rMax = 230;

  const positions: number[] = [];
  const colors: number[] = [];
  const brightSand = new THREE.Color(0xf0d5a1);
  const midSand = new THREE.Color(0xe6c289);
  const warmShadowSand = new THREE.Color(0xd2a467);

  const sampleHeight = (r: number, a: number): number => {
    const distFromTerrace = Math.max(0, r - rMin);
    const blend = Math.min(1, distFromTerrace / 20);
    const farScale = 1 + Math.max(0, r - 54) / 68;
    const x = r * Math.cos(a);
    const z = r * Math.sin(a);
    const duneA = Math.sin(x * 0.042 + Math.cos(z * 0.031) * 1.8);
    const duneB = Math.cos(z * 0.048 - x * 0.026);
    const ridge = Math.abs(Math.sin(a * 5 + r * 0.022)) * 3.1;
    const h = (duneA * 3.2 + duneB * 2.5 + ridge + 2.2) * farScale * blend;
    return 1.56 + Math.max(-0.15, h);
  };

  for (let ir = 0; ir < rSegs; ir++) {
    const t0 = ir / rSegs;
    const t1 = (ir + 1) / rSegs;
    const r0 = rMin + (rMax - rMin) * Math.pow(t0, 1.42);
    const r1 = rMin + (rMax - rMin) * Math.pow(t1, 1.42);

    for (let ia = 0; ia < aSegs; ia++) {
      const a0 = (ia / aSegs) * Math.PI * 2;
      const a1 = ((ia + 1) / aSegs) * Math.PI * 2;

      const p00: [number, number, number] = [r0 * Math.cos(a0), sampleHeight(r0, a0), r0 * Math.sin(a0)];
      const p10: [number, number, number] = [r1 * Math.cos(a0), sampleHeight(r1, a0), r1 * Math.sin(a0)];
      const p11: [number, number, number] = [r1 * Math.cos(a1), sampleHeight(r1, a1), r1 * Math.sin(a1)];
      const p01: [number, number, number] = [r0 * Math.cos(a1), sampleHeight(r0, a1), r0 * Math.sin(a1)];

      const pushTri = (v1: [number, number, number], v2: [number, number, number], v3: [number, number, number]) => {
        positions.push(...v1, ...v2, ...v3);
        const avgY = (v1[1] + v2[1] + v3[1]) / 3;
        const mix = Math.min(1, Math.max(0, (avgY - 1.6) / 14));
        const col = midSand.clone().lerp(mix > 0.45 ? brightSand : warmShadowSand, Math.abs(mix - 0.45) * 1.4);
        for (let k = 0; k < 3; k++) colors.push(col.r, col.g, col.b);
      };

      pushTri(p00, p01, p11);
      pushTri(p00, p11, p10);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Wide flat-bottomed faceted low-poly desert cloud puff with warm sunlit cream-white top (#fff6e6)
 * blending into a soft peach/apricot underside (#ecc4a6).
 */
function createFacetedCloudPuffGeometry(): THREE.BufferGeometry {
  const base = new THREE.IcosahedronGeometry(1, 1);
  const geo = base.toNonIndexed();
  base.dispose();

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const topCol = new THREE.Color(0xfff6e6);
  const botCol = new THREE.Color(0xecc4a6);
  const tmpCol = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const flatY = y < -0.1 ? y * 0.45 - 0.08 : y;
    pos.setXYZ(i, x, flatY, z);

    const t = Math.min(1, Math.max(0, (flatY + 0.52) / 1.4));
    tmpCol.copy(botCol).lerp(topCol, t);
    colors[i * 3] = tmpCol.r;
    colors[i * 3 + 1] = tmpCol.g;
    colors[i * 3 + 2] = tmpCol.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

// -----------------------------------------------------------------------------
// Main Sunken Oasis Builder
// -----------------------------------------------------------------------------

export function createSunkenOasisScene(options: MapSceneOptions = {}): ArenaMapInstance {
  const maxAnisotropy = options.maxAnisotropy ?? 4;
  const isSoftwareGl = options.isSoftwareGl ?? false;

  const root = new THREE.Group();
  root.name = 'sunken_oasis_root';

  const wallMeshes: THREE.Mesh[] = [];
  const ownedTextures: THREE.Texture[] = [];
  const nightAccentLights: THREE.PointLight[] = [];

  interface PalmRig {
    crown: THREE.Group;
    phase: number;
    speed: number;
    amp: number;
  }
  interface FoamRig {
    mesh: THREE.Mesh;
    baseScale: number;
    phase: number;
  }
  interface DesertCloudRig {
    group: THREE.Group;
    orbitRadius: number;
    angle: number;
    speed: number;
    baseY: number;
    bobOffset: number;
  }

  const palmRigs: PalmRig[] = [];
  const foamRigs: FoamRig[] = [];
  const desertCloudRigs: DesertCloudRig[] = [];

  let elapsedSec = 0;

  // Procedural Canvas Textures
  const sandFloorTex = createOrganicDesertSandTexture(maxAnisotropy);
  const sandstoneTrimTex = createWeatheredSandstoneTexture(maxAnisotropy, true);
  const sandstonePlainTex = createWeatheredSandstoneTexture(maxAnisotropy, false);
  const mosaicTex = createRoyalMosaicTexture(maxAnisotropy);
  const waterTex = createCanalWaterTexture(maxAnisotropy);
  const waterfallTex = createWaterfallTexture(maxAnisotropy);
  const canopyTex = createCanopyClothTexture(maxAnisotropy);
  const blueBannerTex = createBannerTexture('#2552a8', maxAnisotropy);
  const tealBannerTex = createBannerTexture('#3ea69d', maxAnisotropy);
  ownedTextures.push(
    sandFloorTex,
    sandstoneTrimTex,
    sandstonePlainTex,
    mosaicTex,
    waterTex,
    waterfallTex,
    canopyTex,
    blueBannerTex,
    tealBannerTex,
  );

  // Materials
  const floorMat = new THREE.MeshStandardMaterial({
    map: sandFloorTex,
    color: 0xffffff,
    roughness: 0.94,
    metalness: 0.01,
  });
  const terraceSandMat = new THREE.MeshStandardMaterial({
    map: sandFloorTex,
    color: 0xf7e1be,
    roughness: 0.94,
    metalness: 0.01,
  });
  const paverMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.85,
    metalness: 0.02,
    flatShading: true,
  });
  const masonryTrimMat = new THREE.MeshStandardMaterial({
    map: sandstoneTrimTex,
    color: 0xf7e3be,
    roughness: 0.85,
    metalness: 0.02,
  });
  const masonryPlainMat = new THREE.MeshStandardMaterial({
    map: sandstonePlainTex,
    color: 0xf8e5c2,
    roughness: 0.84,
    metalness: 0.02,
  });
  const capStoneMat = new THREE.MeshStandardMaterial({
    color: 0xe6c796,
    roughness: 0.8,
    metalness: 0.02,
    flatShading: true,
  });
  const warmBrickMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.86,
    metalness: 0.02,
    flatShading: true,
  });
  const turquoiseTrimMat = new THREE.MeshStandardMaterial({
    color: 0x4ca99f,
    emissive: 0x1e6b65,
    emissiveIntensity: 0.06,
    roughness: 0.56,
    metalness: 0.06,
  });
  const canopyMat = new THREE.MeshStandardMaterial({
    map: canopyTex,
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.01,
    side: THREE.DoubleSide,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: 0x5c3e27,
    roughness: 0.9,
    metalness: 0.02,
  });
  const shadowRecessMat = new THREE.MeshStandardMaterial({
    color: 0x3b2a1d,
    roughness: 0.96,
    metalness: 0.0,
  });
  const crateSlatMat = new THREE.MeshStandardMaterial({
    color: 0x875c3a,
    roughness: 0.88,
    metalness: 0.02,
  });
  const clayTerracottaMat = new THREE.MeshStandardMaterial({
    color: 0xb8633d,
    roughness: 0.76,
    metalness: 0.03,
  });
  const clayDarkMat = new THREE.MeshStandardMaterial({
    color: 0x9e4f2f,
    roughness: 0.78,
    metalness: 0.03,
  });
  const mosaicMat = new THREE.MeshStandardMaterial({
    map: mosaicTex,
    color: 0xffffff,
    roughness: 0.4,
    metalness: 0.1,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const blueInlayMat = new THREE.MeshStandardMaterial({
    color: 0x2b59bd,
    roughness: 0.42,
    metalness: 0.1,
  });
  const waterMat = new THREE.MeshStandardMaterial({
    map: waterTex,
    color: 0x5ce0ea,
    emissive: 0x168a94,
    emissiveIntensity: 0.18,
    roughness: 0.16,
    metalness: 0.14,
    transparent: true,
    opacity: 0.88,
  });
  const waterfallMat = new THREE.MeshStandardMaterial({
    map: waterfallTex,
    color: 0xe8fdff,
    emissive: 0x42cbd6,
    emissiveIntensity: 0.28,
    roughness: 0.2,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
  });
  const foamMat = new THREE.MeshStandardMaterial({
    color: 0xf4feff,
    emissive: 0xbef5fa,
    emissiveIntensity: 0.24,
    roughness: 0.7,
    flatShading: true,
  });
  const canalBedMat = new THREE.MeshStandardMaterial({
    color: 0x1d6873,
    roughness: 0.94,
    metalness: 0.0,
  });
  const grassBladeMat = new THREE.MeshStandardMaterial({
    color: 0x9a8f52,
    roughness: 0.92,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  const reedMat = new THREE.MeshStandardMaterial({
    color: 0x4f8c46,
    roughness: 0.85,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  const agaveMat = new THREE.MeshStandardMaterial({
    color: 0x4d9448,
    roughness: 0.75,
    flatShading: true,
  });
  const cactusMat = new THREE.MeshStandardMaterial({
    color: 0x538c44,
    roughness: 0.82,
    flatShading: true,
  });
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x8e633b,
    roughness: 0.9,
    flatShading: true,
  });
  const trunkDarkMat = new THREE.MeshStandardMaterial({
    color: 0x764f2d,
    roughness: 0.92,
    flatShading: true,
  });
  const frondMatA = new THREE.MeshStandardMaterial({
    color: 0x4f9136,
    roughness: 0.74,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  const frondMatB = new THREE.MeshStandardMaterial({
    color: 0x6ab046,
    roughness: 0.72,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  const coconutMat = new THREE.MeshStandardMaterial({
    color: 0x4e311d,
    roughness: 0.86,
    flatShading: true,
  });
  const mesaMats = [
    new THREE.MeshStandardMaterial({ color: 0xd98d59, roughness: 0.88, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: 0xc47644, roughness: 0.9, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: 0xe3a26e, roughness: 0.86, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: 0xae6338, roughness: 0.92, flatShading: true }),
  ];
  const duneTerrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.0,
    flatShading: true,
  });
  const blueBannerMat = new THREE.MeshStandardMaterial({
    map: blueBannerTex,
    roughness: 0.84,
    side: THREE.DoubleSide,
  });
  const tealBannerMat = new THREE.MeshStandardMaterial({
    map: tealBannerTex,
    roughness: 0.84,
    side: THREE.DoubleSide,
  });
  const desertCloudMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    color: 0xffffff,
    emissive: 0xffe6c8,
    emissiveIntensity: 0.16,
    roughness: 0.95,
    metalness: 0.0,
    flatShading: true,
    fog: false,
  });

  // ---------------------------------------------------------------------------
  // 1. Organic Wind-Swept Sand Courtyard (y = 0), Rim Pavers & Center Mosaic
  // ---------------------------------------------------------------------------
  const courtyardDisc = new THREE.Mesh(
    new THREE.CircleGeometry(SUNKEN_OASIS_RADIUS + 0.65, 64),
    floorMat,
  );
  courtyardDisc.rotation.x = -Math.PI / 2;
  courtyardDisc.position.y = 0;
  courtyardDisc.receiveShadow = !isSoftwareGl;
  root.add(courtyardDisc);

  const rimPaverCount = 72;
  const rimPaverGeo = new THREE.BoxGeometry(1.12, 0.036, 1.56);
  const rimPaverInst = new THREE.InstancedMesh(rimPaverGeo, paverMat, rimPaverCount);
  rimPaverInst.receiveShadow = !isSoftwareGl;
  const dummy = new THREE.Object3D();
  const cLight = new THREE.Color(0xe6cba0);
  const cWarm = new THREE.Color(0xd2ad7c);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < rimPaverCount; i++) {
    const a = (i / rimPaverCount) * Math.PI * 2;
    const radJitter = 20.18 + ((i * 7) % 5) * 0.045;
    dummy.position.set(radJitter * Math.cos(a), 0.014, radJitter * Math.sin(a));
    dummy.rotation.set(0, -a + Math.PI / 2 + ((i % 3) - 1) * 0.02, 0);
    dummy.scale.set(0.92 + (i % 4) * 0.06, 1, 0.88 + (i % 3) * 0.08);
    dummy.updateMatrix();
    rimPaverInst.setMatrixAt(i, dummy.matrix);
    tmpColor.copy(cLight).lerp(cWarm, ((i * 19) % 10) / 10);
    rimPaverInst.setColorAt(i, tmpColor);
  }
  rimPaverInst.instanceMatrix.needsUpdate = true;
  if (rimPaverInst.instanceColor) rimPaverInst.instanceColor.needsUpdate = true;
  root.add(rimPaverInst);

  const mosaicDisc = new THREE.Mesh(
    new THREE.CircleGeometry(SUNKEN_OASIS_MOSAIC_RADIUS, 64),
    mosaicMat,
  );
  mosaicDisc.rotation.x = -Math.PI / 2;
  mosaicDisc.position.y = 0.02;
  mosaicDisc.receiveShadow = !isSoftwareGl;
  root.add(mosaicDisc);

  const mosaicCurb = new THREE.Mesh(
    createCurvedArcPrismGeometry(
      SUNKEN_OASIS_MOSAIC_RADIUS - 0.04,
      SUNKEN_OASIS_MOSAIC_RADIUS + 0.48,
      0,
      Math.PI * 2,
      0,
      0.065,
      56,
      4,
    ),
    capStoneMat,
  );
  mosaicCurb.receiveShadow = !isSoftwareGl;
  root.add(mosaicCurb);

  const tileFrameGeo = new THREE.BoxGeometry(1.22, 0.018, 1.22);
  const tileInlayGeo = new THREE.BoxGeometry(0.9, 0.022, 0.9);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const tx = 8.9 * Math.cos(a);
    const tz = 8.9 * Math.sin(a);
    const frame = new THREE.Mesh(tileFrameGeo, capStoneMat);
    frame.position.set(tx, 0.008, tz);
    frame.rotation.y = -a + Math.PI / 4;
    frame.receiveShadow = !isSoftwareGl;
    root.add(frame);

    const inlay = new THREE.Mesh(tileInlayGeo, blueInlayMat);
    inlay.position.set(tx, 0.011, tz);
    inlay.rotation.y = -a + Math.PI / 4;
    root.add(inlay);
  }

  // ---------------------------------------------------------------------------
  // 2. Sculpted Curved Sandstone Cover Walls + Subtle Relief + Draped Stalls
  // ---------------------------------------------------------------------------
  const sharedAmphoraTallGeo = createAmphoraGeometry(true);
  const sharedAmphoraRoundGeo = createAmphoraGeometry(false);
  const sharedCanopyGeo = createDrapedCanopyGeometry(3.35, 2.12);
  const brickReliefTransforms: Array<{
    pos: THREE.Vector3;
    rotY: number;
    scale: THREE.Vector3;
    shade: number;
  }> = [];
  const grassTuftAnchors: Array<{ x: number; z: number; seed: number }> = [];

  const buildStylizedCrate = (scale = 1): THREE.Group => {
    const crate = new THREE.Group();
    const s = 0.62 * scale;
    const h = 0.54 * scale;

    const core = new THREE.Mesh(new THREE.BoxGeometry(s * 0.88, h * 0.88, s * 0.88), crateSlatMat);
    core.position.y = h * 0.5;
    core.castShadow = !isSoftwareGl;
    core.receiveShadow = !isSoftwareGl;
    crate.add(core);

    const rimH = 0.08 * scale;
    for (const ry of [rimH * 0.5, h - rimH * 0.5]) {
      const rim = new THREE.Mesh(new THREE.BoxGeometry(s, rimH, s), darkWoodMat);
      rim.position.y = ry;
      rim.castShadow = !isSoftwareGl;
      crate.add(rim);
    }
    const postW = 0.09 * scale;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(postW, h, postW), darkWoodMat);
        post.position.set(sx * (s * 0.5 - postW * 0.5), h * 0.5, sz * (s * 0.5 - postW * 0.5));
        crate.add(post);
      }
    }
    const diag = new THREE.Mesh(new THREE.BoxGeometry(s * 0.92, 0.06 * scale, s * 0.96), darkWoodMat);
    diag.position.y = h * 0.5;
    diag.rotation.z = 0.52;
    crate.add(diag);
    return crate;
  };

  const buildPottedAgave = (): THREE.Group => {
    const potGroup = new THREE.Group();
    const pot = new THREE.Mesh(sharedAmphoraRoundGeo, clayTerracottaMat);
    pot.scale.set(0.85, 0.78, 0.85);
    pot.castShadow = !isSoftwareGl;
    potGroup.add(pot);

    const bladeGeo = new THREE.ConeGeometry(0.08, 0.52, 4);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const blade = new THREE.Mesh(bladeGeo, agaveMat);
      blade.position.set(Math.cos(a) * 0.08, 0.44, Math.sin(a) * 0.08);
      blade.rotation.z = -0.45 * Math.cos(a);
      blade.rotation.x = 0.45 * Math.sin(a);
      blade.castShadow = !isSoftwareGl;
      potGroup.add(blade);
    }
    return potGroup;
  };

  for (let arcIdx = 0; arcIdx < SUNKEN_OASIS_ARCS.length; arcIdx++) {
    const arc = SUNKEN_OASIS_ARCS[arcIdx];
    const rIn = arc.radius - arc.thickness * 0.5;
    const rOut = arc.radius + arc.thickness * 0.5;
    const span = arc.endAngle - arc.startAngle;

    const wallGeo = createCurvedArcPrismGeometry(
      rIn,
      rOut,
      arc.startAngle,
      arc.endAngle,
      0,
      arc.height - 0.14,
      14,
      5.5,
    );
    const wallMesh = new THREE.Mesh(wallGeo, masonryTrimMat);
    wallMesh.castShadow = !isSoftwareGl;
    wallMesh.receiveShadow = !isSoftwareGl;
    root.add(wallMesh);
    wallMeshes.push(wallMesh);

    const capSegs = arc.kind === 'pillar' ? 6 : 4;
    for (let c = 0; c < capSegs; c++) {
      const a0 = arc.startAngle + (c / capSegs) * span + 0.004;
      const a1 = arc.startAngle + ((c + 1) / capSegs) * span - 0.004;
      const stepOffset = (((c + arcIdx) % 3) - 1) * 0.065;
      const capGeo = createCurvedArcPrismGeometry(
        rIn - 0.055,
        rOut + 0.055,
        a0,
        a1,
        arc.height - 0.18,
        arc.height + 0.05 + stepOffset,
        4,
        4,
      );
      const cap = new THREE.Mesh(capGeo, capStoneMat);
      cap.castShadow = !isSoftwareGl;
      cap.receiveShadow = !isSoftwareGl;
      root.add(cap);
    }

    // Subtle, low-profile masonry stone accents (flush, matching sandstone palette)
    const brickSpots = arc.kind === 'pillar' ? 4 : 2;
    for (let b = 0; b < brickSpots; b++) {
      const a = arc.startAngle + (0.2 + (b / Math.max(1, brickSpots - 1)) * 0.6) * span;
      const onOuter = (b + arcIdx) % 2 === 0;
      const br = onOuter ? rOut + 0.005 : rIn - 0.005;
      const by = 0.95 + ((b * 3 + arcIdx) % 3) * 0.44;
      brickReliefTransforms.push({
        pos: new THREE.Vector3(br * Math.cos(a), by, br * Math.sin(a)),
        rotY: -a,
        scale: new THREE.Vector3(0.055, 0.24 + (b % 2) * 0.06, 0.58 + (b % 3) * 0.12),
        shade: ((b + arcIdx) % 4) / 3,
      });
    }

    const pierW = arc.thickness + 0.34;
    const pierH = arc.height + 0.22;
    for (const endA of [arc.startAngle, arc.endAngle]) {
      const px = arc.radius * Math.cos(endA);
      const pz = arc.radius * Math.sin(endA);
      const pierGroup = new THREE.Group();
      pierGroup.position.set(px, 0, pz);
      pierGroup.rotation.y = -endA;

      const plinth = new THREE.Mesh(new THREE.BoxGeometry(pierW + 0.16, 0.24, 0.94), capStoneMat);
      plinth.position.y = 0.12;
      plinth.receiveShadow = !isSoftwareGl;
      pierGroup.add(plinth);

      const pierBody = new THREE.Mesh(new THREE.BoxGeometry(pierW, pierH, 0.78), masonryTrimMat);
      pierBody.position.y = pierH * 0.5;
      pierBody.castShadow = !isSoftwareGl;
      pierBody.receiveShadow = !isSoftwareGl;
      pierGroup.add(pierBody);

      const collar = new THREE.Mesh(new THREE.BoxGeometry(pierW + 0.03, 0.17, 0.81), turquoiseTrimMat);
      collar.position.y = pierH - 0.36;
      pierGroup.add(collar);

      const pierCap = new THREE.Mesh(new THREE.BoxGeometry(pierW + 0.18, 0.15, 0.94), capStoneMat);
      pierCap.position.y = pierH + 0.05;
      pierCap.castShadow = !isSoftwareGl;
      pierGroup.add(pierCap);

      root.add(pierGroup);

      grassTuftAnchors.push({
        x: (arc.radius + 0.85) * Math.cos(endA),
        z: (arc.radius + 0.85) * Math.sin(endA),
        seed: arcIdx * 7 + (endA === arc.startAngle ? 1 : 3),
      });
    }

    // 4 Draped Teal Market Stalls (rotation.y = -midA + PI/2 => local +Z outward, -Z inward)
    if (arc.kind === 'pillar') {
      const midA = (arc.startAngle + arc.endAngle) * 0.5;
      const stallGroup = new THREE.Group();
      stallGroup.position.set(12.2 * Math.cos(midA), 0, 12.2 * Math.sin(midA));
      stallGroup.rotation.y = -midA + Math.PI / 2;

      const canopy = new THREE.Mesh(sharedCanopyGeo, canopyMat);
      canopy.position.set(0, 2.28, -0.02);
      canopy.castShadow = !isSoftwareGl;
      canopy.receiveShadow = !isSoftwareGl;
      stallGroup.add(canopy);

      const frontBeam = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 0.12), darkWoodMat);
      frontBeam.position.set(0, 2.04, -1.04);
      frontBeam.castShadow = !isSoftwareGl;
      stallGroup.add(frontBeam);

      for (const sideX of [-1.52, 1.52]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.095, 2.08, 7), darkWoodMat);
        post.position.set(sideX, 1.04, -1.02);
        post.castShadow = !isSoftwareGl;
        stallGroup.add(post);

        const brace = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.08), darkWoodMat);
        brace.position.set(sideX - Math.sign(sideX) * 0.2, 1.86, -1.02);
        brace.rotation.z = Math.sign(sideX) * 0.72;
        stallGroup.add(brace);
      }

      const crateA = buildStylizedCrate(1.0);
      crateA.position.set(-0.82, 0, 0.42);
      crateA.rotation.y = 0.18;
      stallGroup.add(crateA);

      const crateB = buildStylizedCrate(0.76);
      crateB.position.set(-0.22, 0, 0.56);
      crateB.rotation.y = -0.24;
      stallGroup.add(crateB);

      const crateTop = buildStylizedCrate(0.62);
      crateTop.position.set(-0.78, 0.54, 0.44);
      crateTop.rotation.y = 0.45;
      stallGroup.add(crateTop);

      const jarTall = new THREE.Mesh(sharedAmphoraTallGeo, clayTerracottaMat);
      jarTall.position.set(0.68, 0, 0.46);
      jarTall.castShadow = !isSoftwareGl;
      stallGroup.add(jarTall);

      const jarRound = new THREE.Mesh(sharedAmphoraRoundGeo, clayDarkMat);
      jarRound.position.set(1.12, 0, 0.54);
      jarRound.scale.setScalar(0.85);
      jarRound.castShadow = !isSoftwareGl;
      stallGroup.add(jarRound);

      const jarSmall = new THREE.Mesh(sharedAmphoraRoundGeo, clayTerracottaMat);
      jarSmall.position.set(0.32, 0, 0.62);
      jarSmall.scale.setScalar(0.68);
      jarSmall.castShadow = !isSoftwareGl;
      stallGroup.add(jarSmall);

      root.add(stallGroup);
    }
  }

  if (brickReliefTransforms.length > 0) {
    const brickInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      warmBrickMat,
      brickReliefTransforms.length,
    );
    brickInst.receiveShadow = !isSoftwareGl;
    const bColA = new THREE.Color(0xe5c38e);
    const bColB = new THREE.Color(0xd5ad74);

    brickReliefTransforms.forEach((b, idx) => {
      dummy.position.copy(b.pos);
      dummy.rotation.set(0, b.rotY, 0);
      dummy.scale.copy(b.scale);
      dummy.updateMatrix();
      brickInst.setMatrixAt(idx, dummy.matrix);
      tmpColor.copy(bColA).lerp(bColB, b.shade);
      brickInst.setColorAt(idx, tmpColor);
    });
    brickInst.instanceMatrix.needsUpdate = true;
    if (brickInst.instanceColor) brickInst.instanceColor.needsUpdate = true;
    root.add(brickInst);
  }

  // ---------------------------------------------------------------------------
  // 3. Open-View Low Inner Parapet, Turquoise Canal, Stepping Stones & Reeds
  // ---------------------------------------------------------------------------
  const canalInnerR = 21.0;
  const canalOuterR = 26.8;

  const canalBed = new THREE.Mesh(
    createAnnularWaterGeometry(canalInnerR - 0.1, canalOuterR + 0.1, -2.4, 72),
    canalBedMat,
  );
  root.add(canalBed);

  const canalWater = new THREE.Mesh(
    createAnnularWaterGeometry(canalInnerR - 0.05, canalOuterR + 0.05, -1.35, 72),
    waterMat,
  );
  root.add(canalWater);

  const innerCanalLining = new THREE.Mesh(
    createCurvedArcPrismGeometry(canalInnerR - 0.4, canalInnerR + 0.05, 0, Math.PI * 2, -2.45, 0.04, 72, 6),
    masonryPlainMat,
  );
  innerCanalLining.receiveShadow = !isSoftwareGl;
  root.add(innerCanalLining);

  const innerWaterTrim = new THREE.Mesh(
    createCurvedArcPrismGeometry(canalInnerR - 0.02, canalInnerR + 0.09, 0, Math.PI * 2, -1.42, -0.82, 72, 6),
    turquoiseTrimMat,
  );
  root.add(innerWaterTrim);

  const bridgeAngles = [
    Math.PI / 4,
    (3 * Math.PI) / 4,
    (5 * Math.PI) / 4,
    (7 * Math.PI) / 4,
  ];
  const bridgeHalfGap = 0.135;

  for (let q = 0; q < 4; q++) {
    const aStart = bridgeAngles[q] + bridgeHalfGap;
    const aEnd = (q < 3 ? bridgeAngles[q + 1] : bridgeAngles[0] + Math.PI * 2) - bridgeHalfGap;
    const aMid = (aStart + aEnd) * 0.5;

    const lowCurb = new THREE.Mesh(
      createCurvedArcPrismGeometry(SUNKEN_OASIS_RADIUS + 0.05, canalInnerR + 0.04, aStart, aEnd, 0, 0.32, 18, 5),
      capStoneMat,
    );
    lowCurb.castShadow = !isSoftwareGl;
    lowCurb.receiveShadow = !isSoftwareGl;
    root.add(lowCurb);

    const ruinSpan = 0.15;
    const ruinLeft = new THREE.Mesh(
      createCurvedArcPrismGeometry(SUNKEN_OASIS_RADIUS + 0.08, canalInnerR + 0.02, aMid - ruinSpan, aMid - 0.02, 0.28, 0.88, 6, 4),
      masonryTrimMat,
    );
    ruinLeft.castShadow = !isSoftwareGl;
    root.add(ruinLeft);

    const ruinRight = new THREE.Mesh(
      createCurvedArcPrismGeometry(SUNKEN_OASIS_RADIUS + 0.08, canalInnerR + 0.02, aMid + 0.02, aMid + ruinSpan, 0.28, 1.12, 6, 4),
      masonryTrimMat,
    );
    ruinRight.castShadow = !isSoftwareGl;
    root.add(ruinRight);

    grassTuftAnchors.push({
      x: (SUNKEN_OASIS_RADIUS - 0.2) * Math.cos(aMid + 0.24),
      z: (SUNKEN_OASIS_RADIUS - 0.2) * Math.sin(aMid + 0.24),
      seed: q * 11 + 5,
    });

    for (const pa of [aStart + 0.04, aStart + 0.34, aEnd - 0.34, aEnd - 0.04]) {
      const pr = SUNKEN_OASIS_RADIUS + 0.32;
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.65, 0.68), masonryPlainMat);
      pier.position.set(pr * Math.cos(pa), 0.325, pr * Math.sin(pa));
      pier.rotation.y = -pa;
      pier.castShadow = !isSoftwareGl;
      pier.receiveShadow = !isSoftwareGl;
      root.add(pier);

      const pierCap = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.1, 0.76), capStoneMat);
      pierCap.position.set(pr * Math.cos(pa), 0.68, pr * Math.sin(pa));
      pierCap.rotation.y = -pa;
      root.add(pierCap);
    }
  }

  // Octagonal sandstone stepping stones emerging above canal water
  const stonePositions: Array<[number, number, number]> = [];
  for (let q = 0; q < 4; q++) {
    const aBase = q * (Math.PI / 2);
    for (let s = -2; s <= 2; s++) {
      const a = aBase + s * 0.085 + (q % 2 === 0 ? 0.02 : -0.02);
      const r = 23.8 + (s % 2 === 0 ? -0.85 : 0.75);
      stonePositions.push([r * Math.cos(a), r * Math.sin(a), 0.56 + (Math.abs(s) % 2) * 0.14]);
    }
  }
  const steppingStoneGeo = new THREE.CylinderGeometry(0.75, 0.82, 0.36, 8);
  const steppingStoneInst = new THREE.InstancedMesh(steppingStoneGeo, capStoneMat, stonePositions.length);
  steppingStoneInst.receiveShadow = !isSoftwareGl;
  stonePositions.forEach(([sx, sz, sc], idx) => {
    dummy.position.set(sx, -1.33, sz);
    dummy.rotation.set(0, idx * 0.9, 0);
    dummy.scale.set(sc, 1, sc * 0.92);
    dummy.updateMatrix();
    steppingStoneInst.setMatrixAt(idx, dummy.matrix);
  });
  steppingStoneInst.instanceMatrix.needsUpdate = true;
  root.add(steppingStoneInst);

  // Green canal reeds
  const reedCount = 48;
  const reedGeo = new THREE.ConeGeometry(0.055, 0.92, 4);
  const reedInst = new THREE.InstancedMesh(reedGeo, reedMat, reedCount);
  let reedIdx = 0;
  for (let c = 0; c < 12; c++) {
    const ca = (c / 12) * Math.PI * 2 + 0.22;
    const cr = 21.35 + (c % 2) * 0.25;
    for (let b = 0; b < 4; b++) {
      const ang = (b / 4) * Math.PI * 2;
      dummy.position.set(cr * Math.cos(ca) + Math.cos(ang) * 0.12, -1.05, cr * Math.sin(ca) + Math.sin(ang) * 0.12);
      dummy.rotation.set((b % 2 === 0 ? 1 : -1) * 0.14, ang, ((b % 3) - 1) * 0.12);
      dummy.scale.setScalar(0.85 + (b % 3) * 0.15);
      dummy.updateMatrix();
      reedInst.setMatrixAt(reedIdx++, dummy.matrix);
    }
  }
  reedInst.instanceMatrix.needsUpdate = true;
  root.add(reedInst);

  // Dry desert grass tufts
  const grassBladeGeo = new THREE.ConeGeometry(0.05, 0.44, 3);
  const bladesPerTuft = 4;
  const grassInst = new THREE.InstancedMesh(
    grassBladeGeo,
    grassBladeMat,
    grassTuftAnchors.length * bladesPerTuft,
  );
  let gIdx = 0;
  for (const anchor of grassTuftAnchors) {
    for (let b = 0; b < bladesPerTuft; b++) {
      const a = anchor.seed + (b / bladesPerTuft) * Math.PI * 2;
      dummy.position.set(anchor.x + Math.cos(a) * 0.08, 0.18, anchor.z + Math.sin(a) * 0.08);
      dummy.rotation.set(Math.sin(a) * 0.36, a, -Math.cos(a) * 0.36);
      dummy.scale.set(0.9, 0.8 + (b % 3) * 0.2, 0.9);
      dummy.updateMatrix();
      grassInst.setMatrixAt(gIdx++, dummy.matrix);
    }
  }
  grassInst.instanceMatrix.needsUpdate = true;
  root.add(grassInst);

  // ---------------------------------------------------------------------------
  // 4. Sculpted Arched Gateway Bridges (135° & 315°) & Solid Causeways (45° & 225°)
  // ---------------------------------------------------------------------------
  const balusterPositions: Array<{ pos: THREE.Vector3; rotY: number }> = [];
  // Valid non-self-intersecting arch geometries: archCenterY + archRadius < topY
  const bridgeArchSpanGeo = createArchSpanGeometry(5.8, 1.56, -2.4, 2.0, -1.0, 4.45);
  const causewayArchSpanGeo = createArchSpanGeometry(6.4, 0.14, -2.4, 1.75, -1.85, 4.3);
  const portalArchGeo = createArchSpanGeometry(4.4, 4.55, 1.56, 1.38, 2.95, 0.72);

  const buildGatewayBridge = (angleRad: number) => {
    const bridge = new THREE.Group();
    const midR = 23.9;
    bridge.position.set(midR * Math.cos(angleRad), 0, midR * Math.sin(angleRad));
    // Local +X runs radially outward: courtyard rim at x ~ -3.5, outer terrace at x ~ +2.9
    bridge.rotation.y = -angleRad;

    const widthZ = 4.55;

    // Grounded stone stair abutment down into canal bed so steps never float
    const stairAbutment = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.45, widthZ), masonryPlainMat);
    stairAbutment.position.set(-2.6, -1.22, 0);
    bridge.add(stairAbutment);

    // 6 wide sandstone steps ascending from courtyard (x = -3.55, y = 0) to deck (x = -1.75, y = 1.56)
    const stepCount = 6;
    for (let s = 0; s < stepCount; s++) {
      const stepH = ((s + 1) / stepCount) * 1.56;
      const sx = -3.55 + s * 0.34;
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.38, stepH, widthZ), capStoneMat);
      step.position.set(sx, stepH * 0.5, 0);
      step.castShadow = !isSoftwareGl;
      step.receiveShadow = !isSoftwareGl;
      bridge.add(step);
    }

    const archBody = new THREE.Mesh(bridgeArchSpanGeo, masonryPlainMat);
    archBody.position.set(1.15, 0, 0);
    archBody.castShadow = !isSoftwareGl;
    archBody.receiveShadow = !isSoftwareGl;
    bridge.add(archBody);

    const deck = new THREE.Mesh(new THREE.BoxGeometry(5.9, 0.14, widthZ + 0.18), capStoneMat);
    deck.position.set(1.15, 1.58, 0);
    deck.castShadow = !isSoftwareGl;
    deck.receiveShadow = !isSoftwareGl;
    bridge.add(deck);

    const cosA = Math.cos(angleRad);
    const sinA = Math.sin(angleRad);
    for (const sideZ of [-widthZ * 0.5 + 0.2, widthZ * 0.5 - 0.2]) {
      const botRail = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.2, 0.34), masonryPlainMat);
      botRail.position.set(1.15, 1.72, sideZ);
      bridge.add(botRail);

      const topRail = new THREE.Mesh(new THREE.BoxGeometry(5.9, 0.14, 0.42), capStoneMat);
      topRail.position.set(1.15, 2.38, sideZ);
      topRail.castShadow = !isSoftwareGl;
      bridge.add(topRail);

      const cheek = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.88, 0.36), masonryPlainMat);
      cheek.position.set(-2.65, 1.05, sideZ);
      cheek.rotation.z = 0.62;
      cheek.castShadow = !isSoftwareGl;
      bridge.add(cheek);

      const entryAgave = buildPottedAgave();
      entryAgave.position.set(-3.82, 0, sideZ + Math.sign(sideZ) * 0.52);
      bridge.add(entryAgave);

      for (let b = 0; b < 11; b++) {
        const bx = -1.4 + b * 0.5;
        if (Math.abs(bx - 0.85) < 0.4) continue;
        const wx = (midR + bx) * cosA - sideZ * sinA;
        const wz = (midR + bx) * sinA + sideZ * cosA;
        balusterPositions.push({ pos: new THREE.Vector3(wx, 2.06, wz), rotY: -angleRad });
      }
    }

    const portalArch = new THREE.Mesh(portalArchGeo, masonryPlainMat);
    portalArch.rotation.y = Math.PI / 2;
    portalArch.position.set(0.85, 0, 0);
    portalArch.castShadow = !isSoftwareGl;
    portalArch.receiveShadow = !isSoftwareGl;
    bridge.add(portalArch);

    for (const sideZ of [-1.84, 1.84]) {
      const impost = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.22, 0.88), capStoneMat);
      impost.position.set(0.85, 2.95, sideZ);
      bridge.add(impost);
    }

    const portalCap = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.22, widthZ + 0.44), capStoneMat);
    portalCap.position.set(0.85, 4.66, 0);
    portalCap.castShadow = !isSoftwareGl;
    bridge.add(portalCap);

    const keystone = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.46, 0.48), capStoneMat);
    keystone.position.set(0.85, 4.35, 0);
    bridge.add(keystone);

    root.add(bridge);
  };

  const buildCausewayBridge = (angleRad: number) => {
    const bridge = new THREE.Group();
    const midR = 23.9;
    bridge.position.set(midR * Math.cos(angleRad), 0, midR * Math.sin(angleRad));
    // Local +X runs radially outward: courtyard rim x = -3.5, canal outer wall x = +2.9
    bridge.rotation.y = -angleRad;

    const widthZ = 4.3;

    // Solid arched stone substructure spanning cleanly across the canal (x = -3.5 .. +2.9)
    const archSub = new THREE.Mesh(causewayArchSpanGeo, masonryPlainMat);
    archSub.position.set(-0.3, 0, 0);
    archSub.castShadow = !isSoftwareGl;
    archSub.receiveShadow = !isSoftwareGl;
    bridge.add(archSub);

    // Continuous sandstone causeway deck flush with courtyard floor
    const deck = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.22, widthZ + 0.2), capStoneMat);
    deck.position.set(-0.3, 0.08, 0);
    deck.castShadow = !isSoftwareGl;
    deck.receiveShadow = !isSoftwareGl;
    bridge.add(deck);

    // Stepped stone stair climbing smoothly up from bridge end (x = 2.4) onto outer terrace (x = 4.2, y = 1.62)
    const outerAbutment = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.5, widthZ + 0.2), masonryPlainMat);
    outerAbutment.position.set(3.4, -1.2, 0);
    bridge.add(outerAbutment);

    for (let s = 0; s < 6; s++) {
      const stepH = ((s + 1) / 6) * 1.62;
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.36, stepH, widthZ), capStoneMat);
      step.position.set(2.45 + s * 0.34, stepH * 0.5, 0);
      step.castShadow = !isSoftwareGl;
      step.receiveShadow = !isSoftwareGl;
      bridge.add(step);
    }

    // Continuous low curbs + corner bollards + outer stair cheeks
    for (const sideZ of [-widthZ * 0.5 + 0.18, widthZ * 0.5 - 0.18]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.36, 0.38), masonryPlainMat);
      curb.position.set(-0.4, 0.35, sideZ);
      curb.castShadow = !isSoftwareGl;
      bridge.add(curb);

      const stairCheek = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.72, 0.38), masonryPlainMat);
      stairCheek.position.set(3.35, 1.05, sideZ);
      stairCheek.rotation.z = 0.64;
      stairCheek.castShadow = !isSoftwareGl;
      bridge.add(stairCheek);

      for (const bx of [-3.35, 2.35]) {
        const bollard = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.76, 0.52), masonryPlainMat);
        bollard.position.set(bx, 0.55, sideZ);
        bollard.castShadow = !isSoftwareGl;
        bridge.add(bollard);

        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.14, 0.6), capStoneMat);
        cap.position.set(bx, 0.98, sideZ);
        bridge.add(cap);
      }
    }

    root.add(bridge);
  };

  buildCausewayBridge(Math.PI / 4);        // 45° -> Grand East Fortress Gatehouse
  buildGatewayBridge((3 * Math.PI) / 4);  // 135° -> Arched Bridge
  buildCausewayBridge((5 * Math.PI) / 4);  // 225° -> West Triple-Bay Arch
  buildGatewayBridge((7 * Math.PI) / 4);  // 315° -> Arched Bridge

  if (balusterPositions.length > 0) {
    const balusterGeo = new THREE.CylinderGeometry(0.085, 0.11, 0.56, 6);
    const balusterInst = new THREE.InstancedMesh(balusterGeo, capStoneMat, balusterPositions.length);
    balusterInst.castShadow = !isSoftwareGl;
    balusterPositions.forEach((b, idx) => {
      dummy.position.copy(b.pos);
      dummy.rotation.set(0, b.rotY, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      balusterInst.setMatrixAt(idx, dummy.matrix);
    });
    balusterInst.instanceMatrix.needsUpdate = true;
    root.add(balusterInst);
  }

  // ---------------------------------------------------------------------------
  // 5. Outer Canal Retaining Wall (With Clean Cutouts for Waterfalls & Causeways)
  // ---------------------------------------------------------------------------
  const outerCanalBaseWall = new THREE.Mesh(
    createCurvedArcPrismGeometry(canalOuterR - 0.1, canalOuterR + 1.0, 0, Math.PI * 2, -2.45, -1.34, 72, 6),
    masonryPlainMat,
  );
  root.add(outerCanalBaseWall);

  // 5 arc segments leaving open channels at 0° (WF), 45° (Causeway), 180° (WF), 225° (Causeway), 270° (WF)
  const outerWallArcs: Array<[number, number]> = [
    [0.075, Math.PI / 4 - 0.088],
    [Math.PI / 4 + 0.088, Math.PI - 0.075],
    [Math.PI + 0.075, (5 * Math.PI) / 4 - 0.088],
    [(5 * Math.PI) / 4 + 0.088, (3 * Math.PI) / 2 - 0.075],
    [(3 * Math.PI) / 2 + 0.075, Math.PI * 2 - 0.075],
  ];

  for (const [aStart, aEnd] of outerWallArcs) {
    const segs = Math.max(8, Math.round(((aEnd - aStart) / (Math.PI * 2)) * 72));
    const wallSeg = new THREE.Mesh(
      createCurvedArcPrismGeometry(canalOuterR - 0.1, canalOuterR + 1.0, aStart, aEnd, -1.38, 1.62, segs, 6),
      masonryTrimMat,
    );
    wallSeg.castShadow = !isSoftwareGl;
    wallSeg.receiveShadow = !isSoftwareGl;
    root.add(wallSeg);

    const trimSeg = new THREE.Mesh(
      createCurvedArcPrismGeometry(canalOuterR - 0.14, canalOuterR - 0.04, aStart, aEnd, 0.24, 0.44, segs, 6),
      turquoiseTrimMat,
    );
    root.add(trimSeg);

    const copingSeg = new THREE.Mesh(
      createCurvedArcPrismGeometry(canalOuterR - 0.18, canalOuterR + 1.08, aStart, aEnd, 1.54, 1.72, segs, 6),
      capStoneMat,
    );
    copingSeg.receiveShadow = !isSoftwareGl;
    root.add(copingSeg);
  }

  const outerTerrace = new THREE.Mesh(
    new THREE.RingGeometry(canalOuterR + 0.9, 36.2, 72),
    terraceSandMat,
  );
  outerTerrace.rotation.x = -Math.PI / 2;
  outerTerrace.position.y = 1.6;
  outerTerrace.receiveShadow = !isSoftwareGl;
  root.add(outerTerrace);

  // ---------------------------------------------------------------------------
  // 6. Grand East Fortress Gatehouse (45°) & West Triple-Bay Arch (225°)
  //    CRITICAL ORIENTATION: rotation.y = -angle + Math.PI / 2
  //    => local -Z faces INWARD toward courtyard (0,0), local +Z faces OUTWARD!
  // ---------------------------------------------------------------------------
  {
    const gate = new THREE.Group();
    const angle = Math.PI / 4;
    const gateR = 31.6;
    gate.position.set(gateR * Math.cos(angle), 1.6, gateR * Math.sin(angle));
    gate.rotation.y = -angle + Math.PI / 2;

    // Paved sandstone forecourt landing facing inward toward the causeway stairs
    const landing = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.14, 5.2), capStoneMat);
    landing.position.set(0, 0.07, -2.1);
    landing.receiveShadow = !isSoftwareGl;
    gate.add(landing);

    // Main arched bastion gatehouse facade
    const bastionWallGeo = createArchSpanGeometry(11.4, 5.6, 0, 1.75, 2.45, 2.8);
    const bastionWall = new THREE.Mesh(bastionWallGeo, masonryTrimMat);
    bastionWall.castShadow = !isSoftwareGl;
    bastionWall.receiveShadow = !isSoftwareGl;
    gate.add(bastionWall);

    // Recessed shadowed tunnel backing at rear (+Z)
    const recessBack = new THREE.Mesh(new THREE.BoxGeometry(4.0, 4.4, 0.45), shadowRecessMat);
    recessBack.position.set(0, 2.2, 1.15);
    gate.add(recessBack);

    // Turquoise frieze stripe along top wall cornice
    const topFrieze = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.24, 2.88), turquoiseTrimMat);
    topFrieze.position.set(0, 5.25, 0);
    gate.add(topFrieze);

    // Cornice ledge + 7 crenellated merlon battlements along inner-facing parapet (-Z)
    const parapetLedge = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.34, 3.1), capStoneMat);
    parapetLedge.position.set(0, 5.75, 0);
    parapetLedge.castShadow = !isSoftwareGl;
    gate.add(parapetLedge);

    for (let m = -5; m <= 5; m += 2) {
      const merlon = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.86, 0.72), masonryPlainMat);
      merlon.position.set(m * 1.0, 6.32, -1.08);
      merlon.castShadow = !isSoftwareGl;
      gate.add(merlon);
    }

    // Flanking buttress pilasters
    for (const px of [-2.45, 2.45, -5.3, 5.3]) {
      const pilaster = new THREE.Mesh(new THREE.BoxGeometry(1.02, 5.8, 3.18), masonryPlainMat);
      pilaster.position.set(px, 2.9, 0);
      pilaster.castShadow = !isSoftwareGl;
      gate.add(pilaster);
    }

    // 4 Prominent pointed royal-blue & teal banners hanging on the arena-facing facade (-Z)
    const bannerGeo = createPointedBannerGeometry(0.98, 2.95);
    const bannerConfigs: Array<[number, boolean]> = [
      [-4.0, false],
      [-2.45, true],
      [2.45, true],
      [4.0, false],
    ];
    for (const [bx, isBlue] of bannerConfigs) {
      const banner = new THREE.Mesh(bannerGeo, isBlue ? blueBannerMat : tealBannerMat);
      banner.position.set(bx, 4.95, -1.68);
      banner.castShadow = !isSoftwareGl;
      gate.add(banner);

      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.2, 6), darkWoodMat);
      rod.rotation.z = Math.PI / 2;
      rod.position.set(bx, 4.98, -1.66);
      gate.add(rod);
    }

    // Wide flanking stone staircases climbing up both sides of the fortress bastion
    for (const sideSign of [-1, 1]) {
      const steps = 11;
      for (let s = 0; s < steps; s++) {
        const sh = ((s + 1) / steps) * 5.4;
        const sx = sideSign * (10.5 - s * 0.44);
        const step = new THREE.Mesh(new THREE.BoxGeometry(0.48, sh, 2.6), capStoneMat);
        step.position.set(sx, sh * 0.5, 0);
        step.castShadow = !isSoftwareGl;
        step.receiveShadow = !isSoftwareGl;
        gate.add(step);
      }
      const cheek = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.9, 0.34), masonryPlainMat);
      cheek.position.set(sideSign * 8.3, 2.85, -1.2);
      cheek.rotation.z = -sideSign * 0.81;
      cheek.castShadow = !isSoftwareGl;
      gate.add(cheek);
    }

    const potL = buildPottedAgave();
    potL.position.set(-2.3, 0, -2.0);
    gate.add(potL);
    const potR = buildPottedAgave();
    potR.position.set(2.3, 0, -2.0);
    gate.add(potR);

    root.add(gate);
  }

  // West Secondary Triple-Bay Gateway Arch (225°, facing INWARD)
  {
    const westGate = new THREE.Group();
    const angle = (5 * Math.PI) / 4;
    const gateR = 31.2;
    westGate.position.set(gateR * Math.cos(angle), 1.6, gateR * Math.sin(angle));
    westGate.rotation.y = -angle + Math.PI / 2;

    const landing = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.14, 4.6), capStoneMat);
    landing.position.set(0, 0.07, -1.8);
    landing.receiveShadow = !isSoftwareGl;
    westGate.add(landing);

    const centerArch = new THREE.Mesh(createArchSpanGeometry(5.0, 5.1, 0, 1.55, 2.2, 1.5), masonryTrimMat);
    centerArch.castShadow = !isSoftwareGl;
    centerArch.receiveShadow = !isSoftwareGl;
    westGate.add(centerArch);

    for (const sideX of [-4.2, 4.2]) {
      const sideArch = new THREE.Mesh(createArchSpanGeometry(3.6, 4.2, 0, 0.95, 1.85, 1.3), masonryTrimMat);
      sideArch.position.x = sideX;
      sideArch.castShadow = !isSoftwareGl;
      westGate.add(sideArch);

      const pier = new THREE.Mesh(new THREE.BoxGeometry(1.15, 5.3, 1.7), masonryPlainMat);
      pier.position.set(sideX * 0.64, 2.65, 0);
      pier.castShadow = !isSoftwareGl;
      westGate.add(pier);

      const collar = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.24, 1.74), turquoiseTrimMat);
      collar.position.set(sideX * 0.64, 4.7, 0);
      westGate.add(collar);

      const merlon = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.62, 1.58), capStoneMat);
      merlon.position.set(sideX * 0.64, 5.55, 0);
      westGate.add(merlon);
    }

    const centerCap = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.28, 1.74), capStoneMat);
    centerCap.position.set(0, 5.2, 0);
    westGate.add(centerCap);

    // 2 Royal-blue banners facing inward (-Z)
    const smallBannerGeo = createPointedBannerGeometry(0.8, 2.35);
    for (const bx of [-2.68, 2.68]) {
      const b = new THREE.Mesh(smallBannerGeo, blueBannerMat);
      b.position.set(bx, 4.4, -0.94);
      westGate.add(b);
    }

    for (const px of [-2.2, 2.2]) {
      const p = buildPottedAgave();
      p.position.set(px, 0, -1.35);
      westGate.add(p);
    }

    root.add(westGate);
  }

  // ---------------------------------------------------------------------------
  // 7. 3 Animated Cascading Waterfalls on OUTER Canal Wall (0°, 180°, 270°)
  //    rotation.y = -wfAngle + Math.PI / 2
  //    => local -Z pours INWARD into canal; +Z extends OUTWARD onto outer terrace!
  // ---------------------------------------------------------------------------
  const buildWaterfallRibbonGeometry = (): THREE.PlaneGeometry => {
    const geo = new THREE.PlaneGeometry(3.2, 3.8, 4, 14);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i); // +1.9 (top lip) down to -1.9 (canal surface)
      const t = (1.9 - y) / 3.8; // 0 at top -> 1 at bottom
      // Curves smoothly inward (-Z) over the outer canal lip into the canal water
      const curveZ = 0.25 - Math.sin(t * Math.PI * 0.5) * 1.15;
      const worldY = 2.08 - Math.pow(t, 1.2) * 3.45;
      pos.setY(i, worldY);
      pos.setZ(i, curveZ);
    }
    geo.computeVertexNormals();
    return geo;
  };
  const sharedWaterfallRibbonGeo = buildWaterfallRibbonGeometry();
  const foamPuffGeo = new THREE.IcosahedronGeometry(0.42, 0);

  for (const wfAngle of [0, Math.PI, (3 * Math.PI) / 2]) {
    const wfGroup = new THREE.Group();
    const wallR = canalOuterR + 0.3;
    wfGroup.position.set(wallR * Math.cos(wfAngle), 0, wallR * Math.sin(wfAngle));
    wfGroup.rotation.y = -wfAngle + Math.PI / 2;

    // Stone spillway bed beneath upper aqueduct (+Z = outward onto terrace)
    const channelBed = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.3, 8.6), masonryPlainMat);
    channelBed.position.set(0, 0.32, 4.4);
    channelBed.receiveShadow = !isSoftwareGl;
    wfGroup.add(channelBed);

    // Upper aqueduct flowing water strictly OUTSIDE the canal (z = +0.2 .. +8.4)
    const upperWater = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 8.3), waterMat);
    upperWater.position.set(0, 2.04, 4.35);
    wfGroup.add(upperWater);

    // Spillway flanking stone walls + turquoise rim + tangential side stairs climbing up from terrace
    for (const sx of [-1.95, 1.95]) {
      const sideSign = Math.sign(sx);
      const chuteWall = new THREE.Mesh(new THREE.BoxGeometry(0.76, 4.6, 8.8), masonryTrimMat);
      chuteWall.position.set(sx, 0.9, 4.2);
      chuteWall.castShadow = !isSoftwareGl;
      chuteWall.receiveShadow = !isSoftwareGl;
      wfGroup.add(chuteWall);

      const chuteCollar = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.22, 8.86), turquoiseTrimMat);
      chuteCollar.position.set(sx, 2.8, 4.2);
      wfGroup.add(chuteCollar);

      const chuteCap = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.22, 9.0), capStoneMat);
      chuteCap.position.set(sx, 3.28, 4.2);
      chuteCap.castShadow = !isSoftwareGl;
      wfGroup.add(chuteCap);

      // Flanking stone stairs rising sideways (tangentially along ±X) up to aqueduct walls
      for (let st = 0; st < 6; st++) {
        const stepH = 1.62 + ((st + 1) / 6) * 1.55;
        const stepX = sideSign * (4.75 - st * 0.42);
        const step = new THREE.Mesh(new THREE.BoxGeometry(0.46, stepH, 2.6), capStoneMat);
        step.position.set(stepX, stepH * 0.5, 2.0);
        step.castShadow = !isSoftwareGl;
        step.receiveShadow = !isSoftwareGl;
        wfGroup.add(step);
      }
    }

    // Vertical cascading waterfall curtain pouring into canal (-Z)
    const ribbon = new THREE.Mesh(sharedWaterfallRibbonGeo, waterfallMat);
    ribbon.position.set(0, 0, -0.02);
    wfGroup.add(ribbon);

    // Animated splash foam right on the canal surface at z = -0.95
    const splashRing = new THREE.Mesh(new THREE.RingGeometry(0.6, 1.85, 16), foamMat);
    splashRing.rotation.x = -Math.PI / 2;
    splashRing.position.set(0, -1.31, -0.95);
    wfGroup.add(splashRing);
    foamRigs.push({ mesh: splashRing, baseScale: 1.0, phase: wfAngle * 2.1 });

    for (let p = 0; p < 7; p++) {
      const puff = new THREE.Mesh(foamPuffGeo, foamMat);
      const px = (p - 3) * 0.48;
      const pz = -0.92 + ((p % 2) - 0.5) * 0.34;
      const baseScale = 0.68 + (p % 3) * 0.24;
      puff.position.set(px, -1.24, pz);
      puff.scale.set(baseScale * 1.25, baseScale * 0.65, baseScale);
      puff.rotation.y = p * 0.8;
      wfGroup.add(puff);
      foamRigs.push({ mesh: puff, baseScale, phase: wfAngle + p * 0.85 });
    }

    root.add(wfGroup);
  }

  // ---------------------------------------------------------------------------
  // 8. Faceted Canyon Rock Mesas (Angular Sculpted Cliffs), Cacti & Rolling Dunes
  // ---------------------------------------------------------------------------
  const cliffRockGeos = [
    createCanyonRockGeometry(1),
    createCanyonRockGeometry(2),
    createCanyonRockGeometry(3),
  ];

  const cliffClusters: Array<[number, number, number, number]> = [
    // Inner canyon rim formations tucked naturally between bridges, fortresses & waterfalls
    [20, 39.5, 1.15, 1.05],
    [72, 40.5, 1.35, 1.25],
    [106, 39.5, 1.3, 1.15],
    [154, 39.5, 1.3, 1.2],
    [202, 40.5, 1.2, 1.0],
    [248, 39.5, 1.35, 1.3],
    [292, 40.0, 1.4, 1.35],
    [336, 39.5, 1.25, 1.15],
    // Taller background canyon backdrop mesas
    [90, 49.0, 1.75, 1.55],
    [128, 50.0, 1.65, 1.45],
    [256, 50.0, 1.8, 1.7],
    [284, 51.0, 1.85, 1.65],
    [170, 50.0, 1.6, 1.4],
    [348, 49.5, 1.65, 1.45],
  ];

  cliffClusters.forEach(([deg, rad, ws, hs], idx) => {
    const a = (deg * Math.PI) / 180;
    const mesa = new THREE.Group();
    mesa.position.set(rad * Math.cos(a), 1.35, rad * Math.sin(a));
    mesa.rotation.y = -a + idx * 0.55;

    const blocks: Array<[number, number, number, number, number, number, number]> = [
      [0, 3.0, 0, 7.6, 6.2, 6.4, 0],
      [-4.2, 2.0, 1.1, 5.4, 4.2, 5.0, 1],
      [4.3, 2.3, -0.7, 5.8, 4.8, 5.2, 2],
      [0.6, 5.8, 0.3, 4.8, 3.2, 4.2, 2],
      [-2.1, 4.3, -1.4, 3.8, 2.8, 3.6, 3],
      [2.5, 1.1, 2.8, 3.4, 2.2, 3.0, 3],
    ];
    for (let bi = 0; bi < blocks.length; bi++) {
      const [bx, by, bz, sx, sy, sz, matIdx] = blocks[bi];
      const rockGeo = cliffRockGeos[(bi + idx) % cliffRockGeos.length];
      const rock = new THREE.Mesh(rockGeo, mesaMats[(matIdx + idx) % mesaMats.length]);
      rock.position.set(bx * ws, by * hs * 0.5, bz * ws);
      rock.scale.set(sx * ws, sy * hs, sz * ws);
      rock.rotation.y = (bi * 0.65 + idx * 0.3) % (Math.PI * 2);
      rock.castShadow = !isSoftwareGl;
      rock.receiveShadow = !isSoftwareGl;
      mesa.add(rock);
    }
    root.add(mesa);
  });

  // 3 Low-poly Saguaro cacti near northern cliffs
  const buildSaguaro = (x: number, z: number, scale: number, rotY: number) => {
    const cactus = new THREE.Group();
    cactus.position.set(x, 1.58, z);
    cactus.rotation.y = rotY;
    cactus.scale.setScalar(scale);

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 3.1, 7), cactusMat);
    trunk.position.y = 1.55;
    trunk.castShadow = !isSoftwareGl;
    cactus.add(trunk);

    const topCap = new THREE.Mesh(new THREE.SphereGeometry(0.24, 7, 5), cactusMat);
    topCap.position.y = 3.1;
    cactus.add(topCap);

    for (const [side, ay, ah] of [
      [-1, 1.45, 0.95],
      [1, 1.78, 0.8],
    ] as Array<[number, number, number]>) {
      const elbow = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.72, 6), cactusMat);
      elbow.rotation.z = Math.PI / 2;
      elbow.position.set(side * 0.42, ay, 0);
      cactus.add(elbow);

      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, ah, 6), cactusMat);
      arm.position.set(side * 0.74, ay + ah * 0.5, 0);
      arm.castShadow = !isSoftwareGl;
      cactus.add(arm);

      const armCap = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 4), cactusMat);
      armCap.position.set(side * 0.74, ay + ah, 0);
      cactus.add(armCap);
    }

    root.add(cactus);
  };

  buildSaguaro(33.4 * Math.cos(4.42), 33.4 * Math.sin(4.42), 1.05, 0.4);
  buildSaguaro(34.6 * Math.cos(4.94), 34.6 * Math.sin(4.94), 0.92, 1.5);
  buildSaguaro(35.8 * Math.cos(4.62), 35.8 * Math.sin(4.62), 0.84, -0.7);

  const duneTerrain = new THREE.Mesh(createRollingDunesGeometry(), duneTerrainMat);
  duneTerrain.receiveShadow = !isSoftwareGl;
  root.add(duneTerrain);

  // ---------------------------------------------------------------------------
  // 9. 16 Lush Two-Tier Low-Poly Swaying Palm Trees + Ground Bushes
  // ---------------------------------------------------------------------------
  const sharedUpperFrondGeo = createCreasedPalmFrondGeometry(2.75, 0.82, 0.85);
  const sharedLowerFrondGeo = createCreasedPalmFrondGeometry(3.25, 0.94, 1.15);
  const sharedCoconutGeo = new THREE.IcosahedronGeometry(0.19, 0);
  const bushLeafGeo = new THREE.ConeGeometry(0.16, 0.92, 4);

  const buildPalmTree = (x: number, z: number, scale: number, seed: number) => {
    const palm = new THREE.Group();
    palm.position.set(x, 1.58, z);
    palm.scale.setScalar(scale);

    // Small cluster of oasis fronds around trunk base so palms sit naturally in sand
    for (let b = 0; b < 5; b++) {
      const ba = (b / 5) * Math.PI * 2 + seed;
      const leaf = new THREE.Mesh(bushLeafGeo, b % 2 === 0 ? frondMatA : agaveMat);
      leaf.position.set(Math.cos(ba) * 0.35, 0.32, Math.sin(ba) * 0.35);
      leaf.rotation.z = -Math.cos(ba) * 0.65;
      leaf.rotation.x = Math.sin(ba) * 0.65;
      palm.add(leaf);
    }

    // Smooth curved tapered segmented trunk
    const segments = 7;
    let curY = 0;
    let leanX = 0;
    let leanZ = 0;
    const leanAngle = seed * 1.9;
    const dx = Math.cos(leanAngle);
    const dz = Math.sin(leanAngle);

    for (let s = 0; s < segments; s++) {
      const segH = 0.96;
      const rBot = 0.38 - s * 0.036;
      const rTop = 0.33 - s * 0.034;
      const seg = new THREE.Mesh(
        new THREE.CylinderGeometry(rTop, rBot, segH, 7),
        s % 2 === 0 ? trunkMat : trunkDarkMat,
      );
      const step = 0.06 + s * 0.032;
      leanX += dx * step;
      leanZ += dz * step;
      seg.position.set(leanX, curY + segH * 0.5, leanZ);
      seg.rotation.z = -dx * (0.05 + s * 0.022);
      seg.rotation.x = dz * (0.05 + s * 0.022);
      seg.castShadow = !isSoftwareGl;
      palm.add(seg);
      curY += segH - 0.06;
    }

    // Two-tier lush swaying crown (5 lower drooping fronds + 5 upper arching fronds)
    const crown = new THREE.Group();
    crown.position.set(leanX, curY + 0.06, leanZ);

    for (let c = 0; c < 3; c++) {
      const ca = (c / 3) * Math.PI * 2 + seed;
      const coconut = new THREE.Mesh(sharedCoconutGeo, coconutMat);
      coconut.position.set(Math.cos(ca) * 0.24, -0.14, Math.sin(ca) * 0.24);
      crown.add(coconut);
    }

    for (let f = 0; f < 5; f++) {
      const fa = (f / 5) * Math.PI * 2 + seed * 0.4;
      const lowerFrond = new THREE.Mesh(sharedLowerFrondGeo, frondMatA);
      lowerFrond.rotation.y = fa;
      lowerFrond.rotation.z = -0.05;
      lowerFrond.castShadow = !isSoftwareGl;
      crown.add(lowerFrond);

      const upperFrond = new THREE.Mesh(sharedUpperFrondGeo, frondMatB);
      upperFrond.rotation.y = fa + Math.PI / 5;
      upperFrond.rotation.z = 0.28;
      upperFrond.position.y = 0.16;
      upperFrond.castShadow = !isSoftwareGl;
      crown.add(upperFrond);
    }

    palm.add(crown);
    root.add(palm);
    palmRigs.push({
      crown,
      phase: seed * 1.4,
      speed: 1.15 + (seed % 3) * 0.22,
      amp: 0.045 + (seed % 4) * 0.008,
    });
  };

  const palmPlacements: Array<[number, number, number]> = [
    [28, 31.4, 1.16],
    [62, 31.8, 1.08],
    [76, 33.4, 1.18],
    [118, 31.0, 1.1],
    [150, 31.6, 1.2],
    [164, 33.2, 1.04],
    [198, 31.4, 1.14],
    [212, 33.4, 1.05],
    [238, 32.2, 1.16],
    [254, 34.0, 1.08],
    [284, 33.6, 1.18],
    [300, 31.4, 1.1],
    [328, 31.2, 1.22],
    [344, 33.5, 1.04],
    [12, 33.2, 1.12],
    [96, 33.8, 1.12],
  ];
  palmPlacements.forEach(([deg, r, sc], idx) => {
    const a = (deg * Math.PI) / 180;
    buildPalmTree(r * Math.cos(a), r * Math.sin(a), sc, idx + 1);
  });

  // Baseline Night Mode warm accent lights near bridges (expanded in Pass 3)
  for (const a of bridgeAngles) {
    const pLight = new THREE.PointLight(0xffb85c, 2.8, 24, 1.6);
    pLight.position.set(22.2 * Math.cos(a), 3.4, 22.2 * Math.sin(a));
    pLight.visible = false;
    root.add(pLight);
    nightAccentLights.push(pLight);
  }

  // ---------------------------------------------------------------------------
  // 10. 8 Wide Flat-Bottomed Faceted Low-Poly Desert Clouds
  // ---------------------------------------------------------------------------
  {
    const cloudPuffGeo = createFacetedCloudPuffGeometry();
    const desertPuffLayouts: Array<[number, number, number, number, number, number]> = [
      [0, 0.25, 0, 5.2, 2.2, 3.2],
      [3.8, -0.12, 0.35, 3.8, 1.65, 2.5],
      [-3.7, -0.12, -0.35, 3.9, 1.7, 2.6],
      [1.6, 1.15, -0.4, 2.9, 1.5, 2.1],
      [-1.6, 1.05, 0.4, 2.8, 1.45, 2.1],
      [6.4, -0.35, 0.1, 2.4, 1.1, 1.7],
    ];

    const cloudCount = 8;
    for (let i = 0; i < cloudCount; i++) {
      const cluster = new THREE.Group();
      const angle = (i / cloudCount) * Math.PI * 2 + 0.24;
      const orbitRadius = 66 + (i % 3) * 16;
      const baseY = 22 + (i % 4) * 4.2;
      const scale = 1.05 + (i % 3) * 0.22;

      for (const [px, py, pz, sx, sy, sz] of desertPuffLayouts) {
        const puff = new THREE.Mesh(cloudPuffGeo, desertCloudMat);
        puff.position.set(px, py, pz);
        puff.scale.set(sx, sy, sz);
        cluster.add(puff);
      }

      cluster.scale.setScalar(scale);
      cluster.position.set(Math.cos(angle) * orbitRadius, baseY, Math.sin(angle) * orbitRadius);
      cluster.rotation.y = -angle + Math.PI / 2;
      root.add(cluster);

      desertCloudRigs.push({
        group: cluster,
        orbitRadius,
        angle,
        speed: 0.008 + (i % 3) * 0.003,
        baseY,
        bobOffset: i * 1.15,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 11. Lifecycle Methods (setNightMode, update, dispose)
  // ---------------------------------------------------------------------------
  const setNightMode = (enabled: boolean): void => {
    if (enabled) {
      floorMat.color.setHex(0x88849e);
      terraceSandMat.color.setHex(0x76728c);
      paverMat.color.setHex(0x9a94aa);
      masonryTrimMat.color.setHex(0x988ea6);
      masonryPlainMat.color.setHex(0x988ea6);
      capStoneMat.color.setHex(0x7a708a);
      warmBrickMat.color.setHex(0x8a7e96);
      turquoiseTrimMat.color.setHex(0x2dd4bf);
      turquoiseTrimMat.emissiveIntensity = 0.48;
      canopyMat.color.setHex(0x3a6e66);
      blueInlayMat.color.setHex(0x3b82f6);
      waterMat.color.setHex(0x2dd4bf);
      waterMat.emissiveIntensity = 0.65;
      waterfallMat.emissiveIntensity = 0.62;
      duneTerrainMat.color.setHex(0x525270);
      frondMatA.color.setHex(0x26543a);
      frondMatB.color.setHex(0x316645);
      for (const mm of mesaMats) mm.color.setHex(0x694e5a);
      desertCloudMat.color.setHex(0x5a77b5);
      desertCloudMat.emissive.setHex(0x2b4580);
      desertCloudMat.emissiveIntensity = 0.65;
      for (const l of nightAccentLights) l.visible = true;
    } else {
      floorMat.color.setHex(0xffffff);
      terraceSandMat.color.setHex(0xf7e1be);
      paverMat.color.setHex(0xffffff);
      masonryTrimMat.color.setHex(0xf7e3be);
      masonryPlainMat.color.setHex(0xf8e5c2);
      capStoneMat.color.setHex(0xe6c796);
      warmBrickMat.color.setHex(0xffffff);
      turquoiseTrimMat.color.setHex(0x4ca99f);
      turquoiseTrimMat.emissiveIntensity = 0.06;
      canopyMat.color.setHex(0xffffff);
      blueInlayMat.color.setHex(0x2b59bd);
      waterMat.color.setHex(0x5ce0ea);
      waterMat.emissiveIntensity = 0.18;
      waterfallMat.emissiveIntensity = 0.28;
      duneTerrainMat.color.setHex(0xffffff);
      frondMatA.color.setHex(0x4f9136);
      frondMatB.color.setHex(0x6ab046);
      mesaMats[0].color.setHex(0xd98d59);
      mesaMats[1].color.setHex(0xc47644);
      mesaMats[2].color.setHex(0xe3a26e);
      mesaMats[3].color.setHex(0xae6338);
      desertCloudMat.color.setHex(0xffffff);
      desertCloudMat.emissive.setHex(0xffe6c8);
      desertCloudMat.emissiveIntensity = 0.16;
      for (const l of nightAccentLights) l.visible = false;
    }
  };

  const update = (dt: number): void => {
    elapsedSec += dt;

    waterTex.offset.x = (elapsedSec * 0.025) % 1;
    waterfallTex.offset.y = (elapsedSec * 0.95) % 1;

    for (let i = 0; i < foamRigs.length; i++) {
      const f = foamRigs[i];
      const pulse = 1 + Math.sin(elapsedSec * 4.5 + f.phase) * 0.12;
      if (f.mesh.geometry instanceof THREE.RingGeometry) {
        f.mesh.scale.setScalar(pulse);
      } else {
        f.mesh.scale.set(
          f.baseScale * 1.25 * pulse,
          f.baseScale * 0.65 * (2 - pulse),
          f.baseScale * pulse,
        );
      }
    }

    for (let i = 0; i < palmRigs.length; i++) {
      const p = palmRigs[i];
      p.crown.rotation.z = Math.sin(elapsedSec * p.speed + p.phase) * p.amp;
      p.crown.rotation.x = Math.cos(elapsedSec * (p.speed * 0.85) + p.phase) * p.amp * 0.7;
    }

    for (let i = 0; i < desertCloudRigs.length; i++) {
      const c = desertCloudRigs[i];
      c.angle += c.speed * dt;
      c.group.position.set(
        Math.cos(c.angle) * c.orbitRadius,
        c.baseY + Math.sin(elapsedSec * 0.35 + c.bobOffset) * 0.35,
        Math.sin(c.angle) * c.orbitRadius,
      );
      c.group.rotation.y = -c.angle + Math.PI / 2;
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
    nightAccentLights.length = 0;
    palmRigs.length = 0;
    foamRigs.length = 0;
    desertCloudRigs.length = 0;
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