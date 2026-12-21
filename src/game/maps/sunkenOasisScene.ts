import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  SUNKEN_OASIS_ARCS,
  SUNKEN_OASIS_MOSAIC_RADIUS,
  SUNKEN_OASIS_RADIUS,
} from '../../shared/arena.ts';
import type { ArenaMapInstance, GraphicsQuality, MapSceneOptions } from './types.ts';

const ENABLE_CAMEL_NECK_LIGHTS = true;

// -----------------------------------------------------------------------------
// Procedural Canvas Textures & Bump Maps (Zero External Assets)
// -----------------------------------------------------------------------------

function createOrganicDesertSandTextures(
  maxAnisotropy: number,
): { colorTex: THREE.CanvasTexture; bumpTex: THREE.CanvasTexture } {
  const size = 512;

  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bctx = b.getContext('2d')!;

  // Uniform seamless base color (ZERO linear gradient across tile boundaries)
  ctx.fillStyle = '#e7c992';
  ctx.fillRect(0, 0, size, size);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Helper to paint any shape seamlessly across all 9 toroidal wrap offsets
  const drawWrapped = (
    target: CanvasRenderingContext2D,
    px: number,
    py: number,
    drawFn: (wx: number, wy: number) => void,
  ) => {
    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        drawFn(px + ox * size, py + oy * size);
      }
    }
  };

  // 1. Soft, large seamless painterly desert sand drifts (wrapped cleanly across edges)
  for (let i = 0; i < 44; i++) {
    const px = (i * 151 + 37) % size;
    const py = (i * 239 + 61) % size;
    const r = 64 + (i % 5) * 24;
    const isHighlight = i % 2 === 0;

    drawWrapped(ctx, px, py, (wx, wy) => {
      if (wx + r < 0 || wx - r > size || wy + r < 0 || wy - r > size) return;
      const g = ctx.createRadialGradient(wx, wy, 4, wx, wy, r);
      g.addColorStop(
        0,
        isHighlight ? 'rgba(247, 226, 182, 0.24)' : 'rgba(205, 162, 102, 0.17)',
      );
      g.addColorStop(1, 'rgba(231, 201, 146, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(wx, wy, r, 0, Math.PI * 2);
      ctx.fill();
    });

    // Gentle low-frequency sand undulation on bump map
    drawWrapped(bctx, px, py, (wx, wy) => {
      if (wx + r < 0 || wx - r > size || wy + r < 0 || wy - r > size) return;
      const bg = bctx.createRadialGradient(wx, wy, 4, wx, wy, r);
      bg.addColorStop(
        0,
        isHighlight ? 'rgba(182, 182, 182, 0.20)' : 'rgba(84, 84, 84, 0.18)',
      );
      bg.addColorStop(1, 'rgba(128, 128, 128, 0)');
      bctx.fillStyle = bg;
      bctx.beginPath();
      bctx.arc(wx, wy, r, 0, Math.PI * 2);
      bctx.fill();
    });
  }

  // 2. Subtle, short, feathered organic sand wind-wisps (NO full-width parallel stripes)
  for (let i = 0; i < 28; i++) {
    const px = (i * 179 + 29) % size;
    const py = (i * 131 + 83) % size;
    const rx = 34 + (i % 4) * 16;
    const ry = 7 + (i % 3) * 3.5;
    const rot = ((i % 7) - 3) * 0.08 + 0.18;
    const warm = i % 2 === 0;

    drawWrapped(ctx, px, py, (wx, wy) => {
      if (wx + rx < 0 || wx - rx > size || wy + rx < 0 || wy - rx > size) return;
      ctx.save();
      ctx.translate(wx, wy);
      ctx.rotate(rot);
      ctx.scale(1, ry / rx);
      const wg = ctx.createRadialGradient(0, 0, 2, 0, 0, rx);
      wg.addColorStop(
        0,
        warm ? 'rgba(255, 244, 214, 0.16)' : 'rgba(186, 142, 86, 0.11)',
      );
      wg.addColorStop(1, 'rgba(231, 201, 146, 0)');
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    drawWrapped(bctx, px, py, (wx, wy) => {
      if (wx + rx < 0 || wx - rx > size || wy + rx < 0 || wy - rx > size) return;
      bctx.save();
      bctx.translate(wx, wy);
      bctx.rotate(rot);
      bctx.scale(1, ry / rx);
      const bwg = bctx.createRadialGradient(0, 0, 2, 0, 0, rx);
      bwg.addColorStop(
        0,
        warm ? 'rgba(170, 170, 170, 0.18)' : 'rgba(92, 92, 92, 0.16)',
      );
      bwg.addColorStop(1, 'rgba(128, 128, 128, 0)');
      bctx.fillStyle = bwg;
      bctx.beginPath();
      bctx.arc(0, 0, rx, 0, Math.PI * 2);
      bctx.fill();
      bctx.restore();
    });
  }

  // 3. Fine matte desert sand grain
  for (let i = 0; i < 2200; i++) {
    const px = (i * 197 + 13) % size;
    const py = (i * 313 + 29) % size;
    const isLight = i % 2 === 0;
    ctx.fillStyle = isLight ? 'rgba(255, 248, 224, 0.14)' : 'rgba(174, 130, 74, 0.09)';
    ctx.fillRect(px, py, 2, 2);
    bctx.fillStyle = isLight ? 'rgba(164, 164, 164, 0.18)' : 'rgba(96, 96, 96, 0.16)';
    bctx.fillRect(px, py, 2, 2);
  }

  const colorTex = new THREE.CanvasTexture(c);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.wrapS = THREE.RepeatWrapping;
  colorTex.wrapT = THREE.RepeatWrapping;
  colorTex.repeat.set(3.6, 3.6);
  colorTex.anisotropy = maxAnisotropy;
  colorTex.needsUpdate = true;

  const bumpTex = new THREE.CanvasTexture(b);
  bumpTex.wrapS = THREE.RepeatWrapping;
  bumpTex.wrapT = THREE.RepeatWrapping;
  bumpTex.repeat.set(3.6, 3.6);
  bumpTex.anisotropy = maxAnisotropy;
  bumpTex.needsUpdate = true;

  return { colorTex, bumpTex };
}

/**
 * Carved sandstone ashlar block color + matching recessed-mortar bump texture.
 * When `includeBaseTrim` is true, adds a weathered, angular stepped turquoise plaster band
 * along the lower stone blocks (following masonry joints, not a smooth sine stripe).
 */
function createWeatheredSandstoneTextures(
  maxAnisotropy: number,
  includeBaseTrim = true,
): { colorTex: THREE.CanvasTexture; bumpTex: THREE.CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = 512;
  b.height = 512;
  const bctx = b.getContext('2d')!;

  // Smooth warm cream desert plaster base
  const plasterGrad = ctx.createLinearGradient(0, 0, 0, 512);
  plasterGrad.addColorStop(0.0, '#f0dbb2');
  plasterGrad.addColorStop(0.55, '#ebd3a8');
  plasterGrad.addColorStop(1.0, '#e0c290');
  ctx.fillStyle = plasterGrad;
  ctx.fillRect(0, 0, 512, 512);

  bctx.fillStyle = '#c8c8c8';
  bctx.fillRect(0, 0, 512, 512);

  // Soft painterly sun-bleached stucco washes
  for (let i = 0; i < 36; i++) {
    const px = (i * 113 + 24) % 512;
    const py = (i * 173 + 18) % 420;
    const rad = 34 + (i % 5) * 16;
    const g = ctx.createRadialGradient(px, py, 4, px, py, rad);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(255, 248, 228, 0.24)' : 'rgba(198, 156, 102, 0.14)');
    g.addColorStop(1, 'rgba(235, 211, 168, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Distinct warm exposed sandstone blocks peeking through desert plaster
  const sparseStones: Array<[number, number, number, number, string]> = [
    [42, 74, 98, 48, '#dec08c'],
    [146, 76, 62, 46, '#d4b078'],
    [318, 152, 114, 52, '#e0c08b'],
    [88, 226, 86, 46, '#d8b47c'],
    [262, 268, 104, 48, '#dfc08b'],
    [372, 270, 68, 46, '#d2ae76'],
  ];
  for (const [sx, sy, sw, sh, hex] of sparseStones) {
    ctx.fillStyle = hex;
    ctx.fillRect(sx, sy, sw, sh);

    ctx.fillStyle = 'rgba(255, 249, 232, 0.30)';
    ctx.fillRect(sx + 1, sy + 1, sw - 2, 4);
    ctx.fillRect(sx + 1, sy + 1, 4, sh - 2);
    ctx.strokeStyle = 'rgba(154, 114, 68, 0.28)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(sx, sy, sw, sh);

    bctx.fillStyle = '#e0e0e0';
    bctx.fillRect(sx + 2, sy + 2, sw - 4, sh - 4);
    bctx.strokeStyle = '#686868';
    bctx.lineWidth = 3;
    bctx.strokeRect(sx, sy, sw, sh);
  }

  for (let i = 0; i < 600; i++) {
    const px = (i * 211) % 512;
    const py = (i * 307) % 512;
    bctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.08)' : 'rgba(70, 70, 70, 0.08)';
    bctx.fillRect(px, py, 3, 2);
  }

  if (includeBaseTrim) {
    const stepPoints: Array<[number, number]> = [
      [0, 410], [54, 412], [68, 422], [126, 420], [140, 400], [204, 402],
      [218, 415], [286, 414], [302, 426], [362, 424], [376, 404], [442, 405],
      [456, 416], [512, 410],
    ];
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 512);
    for (const [sx, sy] of stepPoints) ctx.lineTo(sx, sy);
    ctx.lineTo(512, 512);
    ctx.closePath();

    const tealGrad = ctx.createLinearGradient(0, 398, 0, 512);
    tealGrad.addColorStop(0, '#5bc4ba');
    tealGrad.addColorStop(0.55, '#4cb2a8');
    tealGrad.addColorStop(1, '#3d968d');
    ctx.fillStyle = tealGrad;
    ctx.fill();

    ctx.strokeStyle = 'rgba(218, 252, 246, 0.34)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();

    bctx.save();
    bctx.beginPath();
    for (let i = 0; i < stepPoints.length; i++) {
      const [sx, sy] = stepPoints[i];
      if (i === 0) bctx.moveTo(sx, sy);
      else bctx.lineTo(sx, sy);
    }
    bctx.strokeStyle = '#686868';
    bctx.lineWidth = 4;
    bctx.stroke();
    bctx.restore();
  }

  const colorTex = new THREE.CanvasTexture(c);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.wrapS = THREE.RepeatWrapping;
  colorTex.wrapT = includeBaseTrim ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  colorTex.anisotropy = maxAnisotropy;
  colorTex.needsUpdate = true;

  const bumpTex = new THREE.CanvasTexture(b);
  bumpTex.wrapS = THREE.RepeatWrapping;
  bumpTex.wrapT = includeBaseTrim ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  bumpTex.anisotropy = maxAnisotropy;
  bumpTex.needsUpdate = true;

  return { colorTex, bumpTex };
}

function createSingleCourseRuinTextures(
  maxAnisotropy: number,
): { colorTex: THREE.CanvasTexture; bumpTex: THREE.CanvasTexture } {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bctx = b.getContext('2d')!;

  const blockPalette = ['#e7cb98', '#ddb97f', '#e2c28b', '#d4ad71'];
  const blockBumpVals = [212, 222, 206, 218];
  const blockW = size / 4; // 4 equal 128px carved blocks across X

  for (let i = 0; i < 4; i++) {
    const bx = i * blockW;
    ctx.fillStyle = blockPalette[i];
    ctx.fillRect(bx, 0, blockW, size);

    const bv = blockBumpVals[i];
    bctx.fillStyle = `rgb(${bv}, ${bv}, ${bv})`;
    bctx.fillRect(bx, 0, blockW, size);

    // Subtle painterly stucco/sandstone tonal washes across each block
    const wash = ctx.createRadialGradient(
      bx + blockW * (0.35 + (i % 2) * 0.3),
      size * (0.28 + (i % 3) * 0.22),
      12,
      bx + blockW * 0.5,
      size * 0.5,
      blockW * 0.95,
    );
    wash.addColorStop(0.0, i % 2 === 0 ? 'rgba(255, 246, 224, 0.16)' : 'rgba(182, 134, 78, 0.12)');
    wash.addColorStop(1.0, 'rgba(230, 198, 146, 0.0)');
    ctx.fillStyle = wash;
    ctx.fillRect(bx, 0, blockW, size);
  }

  // Light sand-grain speckles for weathered desert stone texture
  for (let i = 0; i < 400; i++) {
    const gx = (i * 293 + 17) % size;
    const gy = (i * 467 + 31) % size;
    const isDark = i % 3 === 0;
    ctx.fillStyle = isDark ? 'rgba(128, 90, 50, 0.11)' : 'rgba(255, 248, 228, 0.12)';
    ctx.fillRect(gx, gy, 2 + (i % 2), 2);
    bctx.fillStyle = isDark ? 'rgba(140, 140, 140, 0.14)' : 'rgba(236, 236, 236, 0.10)';
    bctx.fillRect(gx, gy, 2, 2);
  }

  // Soft horizontal edge bevel ONLY along top (y=0..6) and bottom (y=506..512) borders
  const topBevel = ctx.createLinearGradient(0, 0, 0, 6);
  topBevel.addColorStop(0.0, 'rgba(128, 90, 50, 0.22)');
  topBevel.addColorStop(1.0, 'rgba(128, 90, 50, 0.0)');
  ctx.fillStyle = topBevel;
  ctx.fillRect(0, 0, size, 6);

  const botBevel = ctx.createLinearGradient(0, size - 6, 0, size);
  botBevel.addColorStop(0.0, 'rgba(128, 90, 50, 0.0)');
  botBevel.addColorStop(1.0, 'rgba(128, 90, 50, 0.22)');
  ctx.fillStyle = botBevel;
  ctx.fillRect(0, size - 6, size, 6);

  bctx.fillStyle = '#9a9a9a';
  bctx.fillRect(0, 0, size, 3);
  bctx.fillRect(0, size - 3, size, 3);

  // Subtle warm vertical mortar joints at x = 0, 128, 256, 384 (and 512 seamless wrap)
  for (const xJoint of [0, 128, 256, 384, 512]) {
    ctx.fillStyle = 'rgba(128, 90, 50, 0.28)';
    ctx.fillRect(xJoint - 1.5, 0, 3, size);

    ctx.fillStyle = 'rgba(255, 248, 228, 0.24)';
    ctx.fillRect(xJoint + 1.5, 0, 2.5, size);

    bctx.fillStyle = '#8a8a8a';
    bctx.fillRect(xJoint - 1.5, 0, 3, size);
  }

  const colorTex = new THREE.CanvasTexture(c);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.wrapS = THREE.RepeatWrapping;
  colorTex.wrapT = THREE.ClampToEdgeWrapping;
  colorTex.anisotropy = maxAnisotropy;
  colorTex.needsUpdate = true;

  const bumpTex = new THREE.CanvasTexture(b);
  bumpTex.wrapS = THREE.RepeatWrapping;
  bumpTex.wrapT = THREE.ClampToEdgeWrapping;
  bumpTex.anisotropy = maxAnisotropy;
  bumpTex.needsUpdate = true;

  return { colorTex, bumpTex };
}

function createStoneStepPaverTextures(
  maxAnisotropy: number,
): { colorTex: THREE.CanvasTexture; bumpTex: THREE.CanvasTexture } {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bctx = b.getContext('2d')!;

  // Soft sun-washed sandstone mortar base
  ctx.fillStyle = '#dcc094';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = 'rgba(142, 104, 62, 0.24)';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#747474';
  bctx.fillRect(0, 0, size, size);

  const slabPalette = ['#efd6a6', '#e5c48c', '#dcb67a', '#ebd09c'];
  const rowWidths: number[][] = [
    [136, 118, 142, 116],
    [122, 140, 114, 136],
    [144, 112, 132, 124],
    [118, 134, 142, 118],
  ];
  const rowOffsets = [0, 66, 28, 92];
  const rowH = size / 4;
  const gap = 3;

  for (let row = 0; row < 4; row++) {
    const sy = row * rowH + gap;
    const sh = rowH - gap * 2;
    let cursorX = rowOffsets[row];
    const widths = rowWidths[row];

    for (let col = 0; col < widths.length; col++) {
      const fullW = widths[col];
      const sw = fullW - gap * 2;
      const slabHex = slabPalette[(row * 3 + col * 5) % slabPalette.length];
      const bumpLevel = 212 + ((row * 7 + col * 11) % 24);
      const bumpHex = `rgb(${bumpLevel}, ${bumpLevel}, ${bumpLevel})`;

      const drawSlab = (drawX: number) => {
        ctx.fillStyle = slabHex;
        ctx.fillRect(drawX, sy, sw, sh);

        // Subtle sunlit top/left bevel and soft warm bottom/right edge
        ctx.fillStyle = 'rgba(255, 249, 232, 0.34)';
        ctx.fillRect(drawX + 1, sy + 1, sw - 2, 3);
        ctx.fillRect(drawX + 1, sy + 1, 3, sh - 2);
        ctx.fillStyle = 'rgba(136, 92, 48, 0.16)';
        ctx.fillRect(drawX + 1, sy + sh - 3, sw - 2, 2);
        ctx.fillRect(drawX + sw - 3, sy + 1, 2, sh - 2);

        // Soft sun-washed sandstone slab joint border
        ctx.strokeStyle = 'rgba(142, 104, 62, 0.24)';
        ctx.lineWidth = 2.0;
        ctx.strokeRect(drawX, sy, sw, sh);

        bctx.fillStyle = bumpHex;
        bctx.fillRect(drawX + 1, sy + 1, sw - 2, sh - 2);
        bctx.fillStyle = '#efefef';
        bctx.fillRect(drawX + 1, sy + 1, sw - 2, 2);
        bctx.fillRect(drawX + 1, sy + 1, 2, sh - 2);
        bctx.strokeStyle = '#787878';
        bctx.lineWidth = 2.5;
        bctx.strokeRect(drawX, sy, sw, sh);
      };

      const sx = (cursorX + gap) % size;
      drawSlab(sx);
      if (sx + sw > size) {
        drawSlab(sx - size);
      }
      cursorX += fullW;
    }
  }

  // Light desert sand grain across slabs
  for (let i = 0; i < 480; i++) {
    const gx = (i * 199 + 17) % size;
    const gy = (i * 293 + 31) % size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 248, 228, 0.10)' : 'rgba(138, 96, 52, 0.08)';
    ctx.fillRect(gx, gy, 3, 2);
    bctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.07)' : 'rgba(65, 65, 65, 0.08)';
    bctx.fillRect(gx, gy, 3, 2);
  }

  const colorTex = new THREE.CanvasTexture(c);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.wrapS = THREE.RepeatWrapping;
  colorTex.wrapT = THREE.RepeatWrapping;
  colorTex.anisotropy = maxAnisotropy;
  colorTex.needsUpdate = true;

  const bumpTex = new THREE.CanvasTexture(b);
  bumpTex.wrapS = THREE.RepeatWrapping;
  bumpTex.wrapT = THREE.RepeatWrapping;
  bumpTex.anisotropy = maxAnisotropy;
  bumpTex.needsUpdate = true;

  return { colorTex, bumpTex };
}

function createSingleCourseStairTextures(
  maxAnisotropy: number,
): { colorTex: THREE.CanvasTexture; bumpTex: THREE.CanvasTexture } {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bctx = b.getContext('2d')!;

  const slabColors = ['#efd7a8', '#e6c892', '#ebd19e', '#dfbe84'];
  const slabWidths = [132, 120, 134, 126];
  const bumpLevels = [220, 212, 224, 214];

  let cursorX = 0;
  for (let i = 0; i < slabWidths.length; i++) {
    const sw = slabWidths[i];
    ctx.fillStyle = slabColors[i];
    ctx.fillRect(cursorX, 0, sw, size);

    // Subtle vertical tonal sandstone wash spanning full height (zero horizontal seams)
    const wash = ctx.createLinearGradient(cursorX, 0, cursorX + sw, 0);
    wash.addColorStop(0.0, 'rgba(255, 249, 232, 0.14)');
    wash.addColorStop(0.55, 'rgba(255, 249, 232, 0.0)');
    wash.addColorStop(1.0, 'rgba(148, 108, 62, 0.08)');
    ctx.fillStyle = wash;
    ctx.fillRect(cursorX, 0, sw, size);

    const bl = bumpLevels[i];
    bctx.fillStyle = `rgb(${bl}, ${bl}, ${bl})`;
    bctx.fillRect(cursorX, 0, sw, size);

    cursorX += sw;
  }

  // Subtle desert sand grain spanning full height
  for (let i = 0; i < 420; i++) {
    const gx = (i * 193 + 11) % size;
    const gy = (i * 281 + 23) % size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 248, 228, 0.09)' : 'rgba(138, 96, 52, 0.07)';
    ctx.fillRect(gx, gy, 3, 2);
    bctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.06)' : 'rgba(90, 90, 90, 0.07)';
    bctx.fillRect(gx, gy, 3, 2);
  }

  // Subtle warm vertical slab joints only (seamless wrap at x = 0 / 512)
  const seamPositions = [0, 132, 252, 386];
  for (const sx of seamPositions) {
    const drawSeam = (px: number) => {
      ctx.fillStyle = 'rgba(255, 249, 232, 0.28)';
      ctx.fillRect(px + 1.5, 0, 2, size);
      ctx.fillStyle = 'rgba(136, 98, 56, 0.28)';
      ctx.fillRect(px - 1.5, 0, 3, size);

      bctx.fillStyle = '#ebebeb';
      bctx.fillRect(px + 1.5, 0, 2, size);
      bctx.fillStyle = '#888888';
      bctx.fillRect(px - 1.5, 0, 3, size);
    };

    drawSeam(sx);
    if (sx === 0) drawSeam(size);
  }

  const colorTex = new THREE.CanvasTexture(c);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.wrapS = THREE.RepeatWrapping;
  colorTex.wrapT = THREE.ClampToEdgeWrapping;
  colorTex.anisotropy = maxAnisotropy;
  colorTex.needsUpdate = true;

  const bumpTex = new THREE.CanvasTexture(b);
  bumpTex.wrapS = THREE.RepeatWrapping;
  bumpTex.wrapT = THREE.ClampToEdgeWrapping;
  bumpTex.anisotropy = maxAnisotropy;
  bumpTex.needsUpdate = true;

  return { colorTex, bumpTex };
}

/**
 * High-resolution 2048x2048 concentric stone-slab central mosaic with physically separated slabs.
 */
function createRoyalMosaicTextures(
  maxAnisotropy: number,
): { colorTex: THREE.CanvasTexture; bumpTex: THREE.CanvasTexture } {
  const size = 2048;
  const cx = 1024;
  const cy = 1024;

  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bctx = b.getContext('2d')!;

  // Warm sun-washed pale sandstone mortar bed + deep recessed bump grooves
  ctx.fillStyle = '#d6c8ad';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#1c1c1c';
  bctx.fillRect(0, 0, size, size);

  // Distinct sun-washed cerulean/cobalt stone tones so neighboring slabs never fuse together
  const blueSlabs = ['#3963ab', '#5280c9', '#436fb8', '#608ed4', '#335a9e', '#4c79c2'];
  const innerBlueSlabs = ['#3b65ad', '#507ec7', '#4470b9', '#345c9f'];
  const tealSlabs = ['#4493a3', '#55a6b5', '#3c8594', '#5fb0bf'];
  const skySlabs = ['#5a89c9', '#4977bd', '#4c96a6', '#6796d4'];

  const drawSlabRing = (
    rIn: number,
    rOut: number,
    count: number,
    palette: string[],
    angleOffset = 0,
    groutPx = 14,
    seed = 1,
  ) => {
    const step = (Math.PI * 2) / count;
    const rMid = (rIn + rOut) * 0.5;
    const halfRadialGap = groutPx * 0.5;
    const halfAngleGap = (groutPx * 0.5) / Math.max(48, rMid);
    const ri = rIn + halfRadialGap;
    const ro = rOut - halfRadialGap;

    for (let i = 0; i < count; i++) {
      const a0 = angleOffset + i * step + halfAngleGap;
      const a1 = angleOffset + (i + 1) * step - halfAngleGap;
      if (a1 <= a0 || ro <= ri) continue;

      const fill = palette[(i * 5 + seed * 7 + (i % 3) * 2) % palette.length];

      // Individual carved stone slab face
      ctx.beginPath();
      ctx.arc(cx, cy, ro, a0, a1);
      ctx.arc(cx, cy, ri, a1, a0, true);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();

      // Sunlit inner-arc stone bevel highlight
      ctx.beginPath();
      ctx.arc(cx, cy, ri + 3.5, a0 + 0.002, a1 - 0.002);
      ctx.strokeStyle = 'rgba(232, 245, 255, 0.28)';
      ctx.lineWidth = 4;
      ctx.stroke();

      // Shaded outer-arc stone bevel lip
      ctx.beginPath();
      ctx.arc(cx, cy, ro - 3.5, a0 + 0.002, a1 - 0.002);
      ctx.strokeStyle = 'rgba(16, 32, 70, 0.28)';
      ctx.lineWidth = 4.5;
      ctx.stroke();

      // Crisp recessed edge outline separating every slab from the mortar bed
      ctx.beginPath();
      ctx.arc(cx, cy, ro, a0, a1);
      ctx.arc(cx, cy, ri, a1, a0, true);
      ctx.closePath();
      ctx.strokeStyle = 'rgba(20, 38, 76, 0.30)';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Raised individual slab height with beveled edge on bump map
      const bv = 182 + ((i * 29 + seed * 17) % 48);
      bctx.beginPath();
      bctx.arc(cx, cy, ro, a0, a1);
      bctx.arc(cx, cy, ri, a1, a0, true);
      bctx.closePath();
      bctx.fillStyle = `rgb(${bv}, ${bv}, ${bv})`;
      bctx.fill();
      bctx.strokeStyle = '#505050';
      bctx.lineWidth = 5;
      bctx.stroke();
    }
  };

  // 4 outer concentric cerulean stone-slab rings (6 / 5 / 4 / 3 slabs per 45° sector):
  // angleOffset = 0 keeps natural running-bond staggering while ending every slab cleanly at the 8 radial dividers
  drawSlabRing(856, 996, 48, blueSlabs, 0, 14, 1);
  drawSlabRing(704, 844, 40, blueSlabs, 0, 14, 2);
  drawSlabRing(524, 692, 32, blueSlabs, 0, 14, 3);
  drawSlabRing(356, 512, 24, blueSlabs, 0, 14, 4);

  // 8 crisp pale-sandstone radial divider seams aligned cleanly with all 4 rings
  for (let i = 0; i < 8; i++) {
    const a = i * (Math.PI / 4);
    const x0 = cx + 340 * Math.cos(a);
    const y0 = cy + 340 * Math.sin(a);
    const x1 = cx + 1004 * Math.cos(a);
    const y1 = cy + 1004 * Math.sin(a);

    ctx.strokeStyle = '#d8cab0';
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();

    bctx.strokeStyle = '#1c1c1c';
    bctx.lineWidth = 18;
    bctx.beginPath();
    bctx.moveTo(x0, y0);
    bctx.lineTo(x1, y1);
    bctx.stroke();
  }

  // 8 square turquoise-framed medallions (exact same placement in each 45° sector, sharper at 2048)
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) * (Math.PI / 4);
    const dist = 608;
    for (const [target, isBump] of [
      [ctx, false],
      [bctx, true],
    ] as Array<[CanvasRenderingContext2D, boolean]>) {
      target.save();
      target.translate(cx, cy);
      target.rotate(a);
      target.translate(dist, 0);
      target.rotate(Math.PI / 4);

      target.fillStyle = isBump ? '#1e1e1e' : '#d6c8ad';
      target.fillRect(-72, -72, 144, 144);

      target.fillStyle = isBump ? '#d4d4d4' : '#4a95a6';
      target.fillRect(-58, -58, 116, 116);
      if (!isBump) {
        target.strokeStyle = 'rgba(20, 48, 66, 0.28)';
        target.lineWidth = 3;
        target.strokeRect(-58, -58, 116, 116);
      }

      target.fillStyle = isBump ? '#222222' : '#d6c8ad';
      target.fillRect(-34, -34, 68, 68);

      target.fillStyle = isBump ? '#e0e0e0' : '#426eb6';
      target.fillRect(-23, -23, 46, 46);
      if (!isBump) {
        target.strokeStyle = 'rgba(20, 38, 76, 0.28)';
        target.lineWidth = 2.5;
        target.strokeRect(-23, -23, 46, 46);
      }

      target.restore();
    }
  }

  // 3 inner concentric separated stone-slab rings
  drawSlabRing(262, 332, 24, innerBlueSlabs, 0, 12, 5);
  drawSlabRing(190, 254, 20, tealSlabs, Math.PI / 20, 12, 6);
  drawSlabRing(96, 174, 16, skySlabs, 0, 11, 7);

  // Center carved stone disc + inner mortar groove
  ctx.beginPath();
  ctx.arc(cx, cy, 84, 0, Math.PI * 2);
  ctx.fillStyle = '#5c8bc9';
  ctx.fill();
  ctx.strokeStyle = 'rgba(20, 38, 76, 0.26)';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 44, 0, Math.PI * 2);
  ctx.strokeStyle = '#d6c8ad';
  ctx.lineWidth = 9;
  ctx.stroke();

  bctx.beginPath();
  bctx.arc(cx, cy, 84, 0, Math.PI * 2);
  bctx.fillStyle = '#d6d6d6';
  bctx.fill();
  bctx.beginPath();
  bctx.arc(cx, cy, 44, 0, Math.PI * 2);
  bctx.strokeStyle = '#202020';
  bctx.lineWidth = 9;
  bctx.stroke();

  // Subtle matte stone grain & fine sun-bleached desert dust flecks
  for (let i = 0; i < 4200; i++) {
    const gx = (i * 733 + 19) % size;
    const gy = (i * 1117 + 37) % size;
    const isDust = i % 3 === 0;
    ctx.fillStyle = isDust
      ? 'rgba(232, 214, 182, 0.09)'
      : i % 2 === 0
        ? 'rgba(255, 255, 255, 0.05)'
        : 'rgba(18, 34, 68, 0.06)';
    ctx.fillRect(gx, gy, isDust ? 5 : 4, 4);
    bctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.05)' : 'rgba(30, 30, 30, 0.06)';
    bctx.fillRect(gx, gy, 4, 4);
  }

  const colorTex = new THREE.CanvasTexture(c);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.anisotropy = maxAnisotropy;
  colorTex.needsUpdate = true;

  const bumpTex = new THREE.CanvasTexture(b);
  bumpTex.anisotropy = maxAnisotropy;
  bumpTex.needsUpdate = true;

  return { colorTex, bumpTex };
}

/**
 * Ornate square stone-slab mini mosaic matching the central plaza.
 */
function createMiniMosaicTextures(
  maxAnisotropy: number,
): { colorTex: THREE.CanvasTexture; bumpTex: THREE.CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = 256;
  b.height = 256;
  const bctx = b.getContext('2d')!;

  ctx.fillStyle = '#cfc3a8';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#282828';
  bctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#4f79bd';
  ctx.fillRect(14, 14, 228, 228);
  bctx.fillStyle = '#cccccc';
  bctx.fillRect(14, 14, 228, 228);

  ctx.save();
  ctx.translate(128, 128);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#cfc3a8';
  ctx.fillRect(-74, -74, 148, 148);
  ctx.fillStyle = '#4c8da0';
  ctx.fillRect(-62, -62, 124, 124);
  ctx.fillStyle = '#cfc3a8';
  ctx.fillRect(-34, -34, 68, 68);
  ctx.fillStyle = '#4772b2';
  ctx.fillRect(-24, -24, 48, 48);
  ctx.restore();

  bctx.save();
  bctx.translate(128, 128);
  bctx.rotate(Math.PI / 4);
  bctx.fillStyle = '#303030';
  bctx.fillRect(-74, -74, 148, 148);
  bctx.fillStyle = '#d8d8d8';
  bctx.fillRect(-62, -62, 124, 124);
  bctx.fillStyle = '#383838';
  bctx.fillRect(-34, -34, 68, 68);
  bctx.fillStyle = '#dedede';
  bctx.fillRect(-24, -24, 48, 48);
  bctx.restore();

  const colorTex = new THREE.CanvasTexture(c);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.anisotropy = maxAnisotropy;
  colorTex.needsUpdate = true;

  const bumpTex = new THREE.CanvasTexture(b);
  bumpTex.anisotropy = maxAnisotropy;
  bumpTex.needsUpdate = true;

  return { colorTex, bumpTex };
}

function createCanalWaterTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Shallow-aqua edges grading into deep turquoise center channel
  const channelGrad = ctx.createLinearGradient(0, 0, 0, 512);
  channelGrad.addColorStop(0.0, '#72e8ef');
  channelGrad.addColorStop(0.22, '#3ccad8');
  channelGrad.addColorStop(0.5, '#25a7b8');
  channelGrad.addColorStop(0.78, '#3ccad8');
  channelGrad.addColorStop(1.0, '#72e8ef');
  ctx.fillStyle = channelGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Stylized sunlit caustic web loops & shimmer pools
  for (let i = 0; i < 48; i++) {
    const x = (i * 97) % 512;
    const y = 48 + ((i * 137) % 416);
    const r = 24 + (i % 5) * 12;
    const grad = ctx.createRadialGradient(x, y, 3, x, y, r);
    grad.addColorStop(0, 'rgba(214, 253, 255, 0.36)');
    grad.addColorStop(0.6, 'rgba(116, 238, 245, 0.16)');
    grad.addColorStop(1, 'rgba(37, 167, 184, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(220, 254, 255, 0.34)';
  ctx.lineWidth = 2.6;
  for (let i = 0; i < 36; i++) {
    const cx = (i * 79) % 512;
    const cy = 54 + ((i * 113) % 404);
    const rad = 18 + (i % 4) * 10;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0.2 + (i % 3) * 0.4, 2.3 + (i % 3) * 0.4);
    ctx.stroke();
  }

  // Sparkling ripple arcs
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.46)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 24; i++) {
    const sx = (i * 107) % 512;
    const sy = 44 + ((i * 89) % 424);
    ctx.beginPath();
    ctx.arc(sx, sy, 14 + (i % 3) * 8, -0.35, 1.35);
    ctx.stroke();
  }

  // Crisp wavy white shoreline foam hugging both retaining walls
  const drawShorelineFoam = (isTop: boolean) => {
    ctx.save();
    ctx.beginPath();
    if (isTop) {
      ctx.moveTo(0, 0);
      for (let x = 0; x <= 512; x += 16) {
        const y = 20 + Math.sin((x / 512) * Math.PI * 6) * 7 + Math.cos((x / 512) * Math.PI * 10) * 4;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(512, 0);
    } else {
      ctx.moveTo(0, 512);
      for (let x = 0; x <= 512; x += 16) {
        const y = 492 - Math.sin((x / 512) * Math.PI * 6 + 1.2) * 7 - Math.cos((x / 512) * Math.PI * 10) * 4;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(512, 512);
    }
    ctx.closePath();
    const foamGrad = isTop
      ? ctx.createLinearGradient(0, 0, 0, 34)
      : ctx.createLinearGradient(0, 478, 0, 512);
    if (isTop) {
      foamGrad.addColorStop(0, 'rgba(248, 255, 255, 0.86)');
      foamGrad.addColorStop(0.65, 'rgba(224, 252, 255, 0.52)');
      foamGrad.addColorStop(1, 'rgba(200, 248, 255, 0.14)');
    } else {
      foamGrad.addColorStop(0, 'rgba(200, 248, 255, 0.14)');
      foamGrad.addColorStop(0.35, 'rgba(224, 252, 255, 0.52)');
      foamGrad.addColorStop(1, 'rgba(248, 255, 255, 0.86)');
    }
    ctx.fillStyle = foamGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  };
  drawShorelineFoam(true);
  drawShorelineFoam(false);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(16, 1);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createCanalBedCausticsTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const base = ctx.createLinearGradient(0, 0, 0, 256);
  base.addColorStop(0, '#227c88');
  base.addColorStop(0.5, '#196671');
  base.addColorStop(1, '#227c88');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(152, 244, 252, 0.28)';
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 34; i++) {
    const cx = (i * 53) % 256;
    const cy = 18 + ((i * 71) % 220);
    const r = 14 + (i % 4) * 7;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 1.65);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(214, 253, 255, 0.18)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 22; i++) {
    const cx = (i * 67 + 20) % 256;
    const cy = 24 + ((i * 83) % 208);
    ctx.beginPath();
    ctx.ellipse(cx, cy, 18 + (i % 3) * 6, 9 + (i % 2) * 4, (i * 0.5) % Math.PI, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(14, 1);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createContactShadowTexture(
  isRadial: boolean,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  if (isRadial) {
    const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
    g.addColorStop(0.0, 'rgba(116, 70, 30, 0.44)');
    g.addColorStop(0.48, 'rgba(116, 70, 30, 0.24)');
    g.addColorStop(0.8, 'rgba(116, 70, 30, 0.08)');
    g.addColorStop(1.0, 'rgba(116, 70, 30, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  } else {
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0.0, 'rgba(116, 70, 30, 0)');
    g.addColorStop(0.24, 'rgba(116, 70, 30, 0.36)');
    g.addColorStop(0.5, 'rgba(116, 70, 30, 0.44)');
    g.addColorStop(0.76, 'rgba(116, 70, 30, 0.36)');
    g.addColorStop(1.0, 'rgba(116, 70, 30, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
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
  bg.addColorStop(0, '#3ec5d2');
  bg.addColorStop(0.5, '#6de4ee');
  bg.addColorStop(1, '#3ec5d2');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  // 36 silky feathered vertical water ribbons with soft alpha fades (zero hard rectangles)
  for (let i = 0; i < 36; i++) {
    const x = 14 + ((i * 43) % 228);
    const y = (i * 59) % 256;
    const w = 6 + (i % 5) * 4;
    const h = 76 + (i % 4) * 32;
    const isBright = i % 3 === 0;
    const peakAlpha = isBright ? 0.56 : 0.34;
    const colRgb = isBright ? '244, 254, 255' : '174, 246, 252';

    const drawRibbon = (ry: number) => {
      const vGrad = ctx.createLinearGradient(x, ry, x, ry + h);
      vGrad.addColorStop(0, `rgba(${colRgb}, 0)`);
      vGrad.addColorStop(0.28, `rgba(${colRgb}, ${peakAlpha * 0.65})`);
      vGrad.addColorStop(0.5, `rgba(${colRgb}, ${peakAlpha})`);
      vGrad.addColorStop(0.75, `rgba(${colRgb}, ${peakAlpha * 0.6})`);
      vGrad.addColorStop(1, `rgba(${colRgb}, 0)`);
      ctx.fillStyle = vGrad;
      ctx.beginPath();
      ctx.ellipse(x + w * 0.5, ry + h * 0.5, w * 0.5, h * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
    };

    drawRibbon(y);
    if (y + h > 256) drawRibbon(y - 256);
    if (y < 0) drawRibbon(y + 256);
  }

  // Soft feathered left/right edge alpha fade so curtain edges blend naturally
  ctx.save();
  ctx.globalCompositeOperation = 'destination-in';
  const edgeFade = ctx.createLinearGradient(0, 0, 256, 0);
  edgeFade.addColorStop(0, 'rgba(0, 0, 0, 0)');
  edgeFade.addColorStop(0.08, 'rgba(0, 0, 0, 1)');
  edgeFade.addColorStop(0.92, 'rgba(0, 0, 0, 1)');
  edgeFade.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = edgeFade;
  ctx.fillRect(0, 0, 256, 256);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3.2);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createWaterfallFoamMaskTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  // Keep channel top (0..50%) and mid-cascade (65..86%) clear so turquoise water streaks shine through;
  // concentrate bright foam strictly on the spillway crest lip (52..62%) and canal splash (88..100%).
  const vMask = ctx.createLinearGradient(0, 0, 0, 256);
  vMask.addColorStop(0.0, 'rgba(240, 253, 255, 0.01)');
  vMask.addColorStop(0.49, 'rgba(240, 253, 255, 0.02)');
  vMask.addColorStop(0.54, 'rgba(255, 254, 250, 0.84)');
  vMask.addColorStop(0.59, 'rgba(255, 255, 255, 0.90)');
  vMask.addColorStop(0.65, 'rgba(240, 253, 255, 0.02)');
  vMask.addColorStop(0.86, 'rgba(240, 253, 255, 0.02)');
  vMask.addColorStop(0.92, 'rgba(246, 254, 255, 0.68)');
  vMask.addColorStop(1.0, 'rgba(255, 255, 255, 0.92)');
  ctx.fillStyle = vMask;
  ctx.fillRect(0, 0, 256, 256);

  // Soft frothy crest & bottom spray puffs
  for (let i = 0; i < 20; i++) {
    const px = 22 + ((i * 37) % 212);
    const crestR = 11 + (i % 4) * 4;
    const crestY = 143 + (i % 3) * 5;
    const crestG = ctx.createRadialGradient(px, crestY, 2, px, crestY, crestR);
    crestG.addColorStop(0, 'rgba(255, 255, 255, 0.56)');
    crestG.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = crestG;
    ctx.beginPath();
    ctx.arc(px, crestY, crestR, 0, Math.PI * 2);
    ctx.fill();

    const botR = 16 + (i % 4) * 6;
    const botY = 236 + (i % 3) * 5;
    const botG = ctx.createRadialGradient(px, botY, 2, px, botY, botR);
    botG.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
    botG.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = botG;
    ctx.beginPath();
    ctx.arc(px, botY, botR, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft feathered left/right edges (0..8% and 92..100%)
  ctx.save();
  ctx.globalCompositeOperation = 'destination-in';
  const edgeFade = ctx.createLinearGradient(0, 0, 256, 0);
  edgeFade.addColorStop(0, 'rgba(0, 0, 0, 0)');
  edgeFade.addColorStop(0.08, 'rgba(0, 0, 0, 1)');
  edgeFade.addColorStop(0.92, 'rgba(0, 0, 0, 1)');
  edgeFade.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = edgeFade;
  ctx.fillRect(0, 0, 256, 256);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createSplashRippleTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  const cx = 128;
  const cy = 128;

  // Bright frothy white impact core (r = 0..54)
  const coreGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, 56);
  coreGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.96)');
  coreGrad.addColorStop(0.55, 'rgba(245, 254, 255, 0.88)');
  coreGrad.addColorStop(0.85, 'rgba(220, 251, 255, 0.42)');
  coreGrad.addColorStop(1.0, 'rgba(200, 246, 255, 0.0)');
  ctx.fillStyle = coreGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 56, 0, Math.PI * 2);
  ctx.fill();

  // Scalloped/bubbly organic froth edge (18 overlapping white/ice-aqua foam blobs at r = 38..62)
  const blobCount = 18;
  for (let i = 0; i < blobCount; i++) {
    const a = (i / blobCount) * Math.PI * 2 + (i % 3) * 0.08;
    const rad = 38 + ((i * 7) % 25); // 38..62
    const blobR = 14 + ((i * 5) % 9);
    const bx = cx + rad * Math.cos(a);
    const by = cy + rad * Math.sin(a);
    const bGrad = ctx.createRadialGradient(bx, by, 2, bx, by, blobR);
    bGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.88)');
    bGrad.addColorStop(0.55, 'rgba(232, 252, 255, 0.56)');
    bGrad.addColorStop(1.0, 'rgba(210, 248, 255, 0.0)');
    ctx.fillStyle = bGrad;
    ctx.beginPath();
    ctx.arc(bx, by, blobR, 0, Math.PI * 2);
    ctx.fill();
  }

  // Inner broken painterly white-aqua ripple arcs around r = 76..86
  ctx.lineCap = 'round';
  const innerSegs = 7;
  for (let i = 0; i < innerSegs; i++) {
    const a0 = (i / innerSegs) * Math.PI * 2 + 0.08;
    const span = ((Math.PI * 2) / innerSegs) * (0.58 + (i % 3) * 0.08);
    const r = 76 + ((i * 5) % 11);
    ctx.strokeStyle = 'rgba(242, 254, 255, 0.56)';
    ctx.lineWidth = 3 + (i % 4);
    ctx.beginPath();
    ctx.arc(cx, cy, r, a0, a0 + span);
    ctx.stroke();
  }

  // Outer softer broken concentric wavelets around r = 100..112 (fading cleanly before r = 124)
  const outerSegs = 8;
  for (let i = 0; i < outerSegs; i++) {
    const a0 = (i / outerSegs) * Math.PI * 2 + 0.24;
    const span = ((Math.PI * 2) / outerSegs) * (0.48 + (i % 2) * 0.14);
    const r = 100 + ((i * 7) % 13);
    ctx.strokeStyle = 'rgba(218, 250, 255, 0.34)';
    ctx.lineWidth = 2.5 + (i % 3);
    ctx.beginPath();
    ctx.arc(cx, cy, r, a0, a0 + span);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createCanopyClothTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#65cbb4';
  ctx.fillRect(0, 0, 256, 256);

  for (let x = 0; x < 256; x += 32) {
    ctx.fillStyle = (x / 32) % 2 === 0 ? 'rgba(255, 255, 255, 0.11)' : 'rgba(32, 108, 94, 0.07)';
    ctx.fillRect(x, 0, 16, 256);
  }
  const foldGrad = ctx.createLinearGradient(0, 0, 0, 256);
  foldGrad.addColorStop(0, 'rgba(34, 102, 88, 0.14)');
  foldGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.10)');
  foldGrad.addColorStop(1, 'rgba(30, 92, 80, 0.18)');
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

  ctx.strokeStyle = '#efd584';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 8, 108, 224);

  ctx.save();
  ctx.translate(64, 120);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#f8df94';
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

/**
 * Crisp 1024x1024 Night-mode emissive mask for the central circular mosaic:
 * illuminates only the turquoise/cyan ring tracks, 8 diamond medallions, and center disc lines.
 */
function createMosaicNightEmissiveTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const cx = 512;
  const cy = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);

  const drawGlowRing = (rIn: number, rOut: number, count: number, color: string, angleOffset = 0, groutPx = 7) => {
    const step = (Math.PI * 2) / count;
    const rMid = (rIn + rOut) * 0.5;
    const halfRadialGap = groutPx * 0.5;
    const halfAngleGap = (groutPx * 0.5) / Math.max(24, rMid);
    const ri = rIn + halfRadialGap;
    const ro = rOut - halfRadialGap;

    ctx.fillStyle = color;
    for (let i = 0; i < count; i++) {
      const a0 = angleOffset + i * step + halfAngleGap;
      const a1 = angleOffset + (i + 1) * step - halfAngleGap;
      if (a1 <= a0 || ro <= ri) continue;
      ctx.beginPath();
      ctx.arc(cx, cy, ro, a0, a1);
      ctx.arc(cx, cy, ri, a1, a0, true);
      ctx.closePath();
      ctx.fill();
    }
  };

  // Subtle outer cerulean ring accents
  drawGlowRing(428, 498, 48, '#286f8c', 0, 7);
  drawGlowRing(262, 346, 32, '#2d7f9e', 0, 7);

  // Inner luminous turquoise & sky-cyan rings
  drawGlowRing(131, 166, 24, '#42b8d4', 0, 6);
  drawGlowRing(95, 127, 20, '#8ff5ff', Math.PI / 20, 6);
  drawGlowRing(48, 87, 16, '#bdfbff', 0, 5.5);

  // 8 diamond medallions
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) * (Math.PI / 4);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);
    ctx.translate(304, 0);
    ctx.rotate(Math.PI / 4);

    ctx.fillStyle = '#8ef5ff';
    ctx.fillRect(-29, -29, 58, 58);
    ctx.fillStyle = '#000000';
    ctx.fillRect(-17, -17, 34, 34);
    ctx.fillStyle = '#d4fdff';
    ctx.fillRect(-11.5, -11.5, 23, 23);
    ctx.restore();
  }

  // Center medallion disc & glowing inner ring
  ctx.beginPath();
  ctx.arc(cx, cy, 41, 0, Math.PI * 2);
  ctx.fillStyle = '#74ecff';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, 22, 0, Math.PI * 2);
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 4.5;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 16, 0, Math.PI * 2);
  ctx.fillStyle = '#e0feff';
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createMiniMosaicNightEmissiveTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#52c8e0';
  ctx.lineWidth = 10;
  ctx.strokeRect(20, 20, 216, 216);

  ctx.save();
  ctx.translate(128, 128);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#8ef5ff';
  ctx.fillRect(-62, -62, 124, 124);
  ctx.fillStyle = '#000000';
  ctx.fillRect(-34, -34, 68, 68);
  ctx.fillStyle = '#d4fdff';
  ctx.fillRect(-24, -24, 48, 48);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createOasisGlowHaloTexture(tint: 'warm' | 'cyan'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  if (tint === 'cyan') {
    grad.addColorStop(0.0, 'rgba(224, 253, 255, 1.0)');
    grad.addColorStop(0.26, 'rgba(84, 236, 255, 0.72)');
    grad.addColorStop(0.58, 'rgba(32, 198, 245, 0.22)');
    grad.addColorStop(1.0, 'rgba(16, 165, 224, 0)');
  } else {
    grad.addColorStop(0.0, 'rgba(255, 249, 224, 1.0)');
    grad.addColorStop(0.24, 'rgba(255, 222, 145, 0.80)');
    grad.addColorStop(0.54, 'rgba(255, 196, 100, 0.28)');
    grad.addColorStop(0.82, 'rgba(255, 174, 72, 0.06)');
    grad.addColorStop(1.0, 'rgba(255, 160, 52, 0)');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createOasisFlameTexture(variant: 'outer' | 'core' = 'outer'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  if (variant === 'outer') {
    const outer = ctx.createRadialGradient(64, 78, 3, 64, 74, 52);
    outer.addColorStop(0.0, 'rgba(255, 198, 76, 0.85)');
    outer.addColorStop(0.38, 'rgba(255, 118, 24, 0.65)');
    outer.addColorStop(0.72, 'rgba(232, 58, 12, 0.22)');
    outer.addColorStop(1.0, 'rgba(200, 36, 6, 0)');
    ctx.fillStyle = outer;
    ctx.fillRect(0, 0, 128, 128);

    // Organic outer flame tongue fading smoothly toward tip
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(64, 14);
    ctx.bezierCurveTo(88, 48, 94, 84, 64, 108);
    ctx.bezierCurveTo(34, 84, 40, 48, 64, 14);
    ctx.closePath();
    const tongueGrad = ctx.createLinearGradient(0, 14, 0, 108);
    tongueGrad.addColorStop(0.0, 'rgba(255, 224, 122, 0.0)');
    tongueGrad.addColorStop(0.18, 'rgba(255, 192, 72, 0.68)');
    tongueGrad.addColorStop(0.55, 'rgba(255, 128, 28, 0.82)');
    tongueGrad.addColorStop(0.88, 'rgba(240, 74, 16, 0.56)');
    tongueGrad.addColorStop(1.0, 'rgba(200, 42, 8, 0.0)');
    ctx.fillStyle = tongueGrad;
    ctx.fill();
    ctx.restore();
  } else {
    // Bright yellow-white inner core flame tongue
    const halo = ctx.createRadialGradient(64, 78, 2, 64, 76, 36);
    halo.addColorStop(0.0, 'rgba(255, 255, 236, 0.96)');
    halo.addColorStop(0.45, 'rgba(255, 232, 138, 0.7)');
    halo.addColorStop(0.82, 'rgba(255, 182, 64, 0.16)');
    halo.addColorStop(1.0, 'rgba(255, 150, 36, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, 128, 128);

    ctx.beginPath();
    ctx.moveTo(64, 24);
    ctx.bezierCurveTo(80, 54, 82, 84, 64, 102);
    ctx.bezierCurveTo(46, 84, 48, 54, 64, 24);
    ctx.closePath();
    const coreGrad = ctx.createLinearGradient(0, 24, 0, 102);
    coreGrad.addColorStop(0.0, 'rgba(255, 252, 214, 0.0)');
    coreGrad.addColorStop(0.24, 'rgba(255, 248, 192, 0.86)');
    coreGrad.addColorStop(0.66, 'rgba(255, 254, 232, 0.96)');
    coreGrad.addColorStop(1.0, 'rgba(255, 218, 110, 0.0)');
    ctx.fillStyle = coreGrad;
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createCanalUnderwaterGlowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0.0, 'rgba(205, 254, 255, 0.96)');
  grad.addColorStop(0.28, 'rgba(56, 236, 255, 0.78)');
  grad.addColorStop(0.62, 'rgba(34, 216, 245, 0.30)');
  grad.addColorStop(0.86, 'rgba(20, 188, 224, 0.07)');
  grad.addColorStop(1.0, 'rgba(12, 160, 200, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createOasisFloodBeamTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, 'rgba(255, 246, 214, 0.82)');
  grad.addColorStop(0.24, 'rgba(255, 236, 184, 0.36)');
  grad.addColorStop(0.58, 'rgba(255, 224, 160, 0.08)');
  grad.addColorStop(1.0, 'rgba(255, 214, 142, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createOasisLightPoolTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 4, 128, 128, 124);
  grad.addColorStop(0.0, 'rgba(255, 220, 146, 1.0)');
  grad.addColorStop(0.35, 'rgba(255, 206, 118, 0.56)');
  grad.addColorStop(0.7, 'rgba(255, 192, 98, 0.16)');
  grad.addColorStop(1.0, 'rgba(255, 182, 84, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createCyanVerticalHazeTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const data = img.data;

  // Smoothly feathered plume that fades cleanly to 0 alpha at top, bottom, and both sides
  for (let y = 0; y < h; y++) {
    const v = y / (h - 1); // 0 = top, 1 = bottom
    const topFade = Math.sin(Math.min(1, v / 0.55) * (Math.PI * 0.5));
    const botFade = v > 0.72 ? Math.cos(((v - 0.72) / 0.28) * (Math.PI * 0.5)) : 1.0;
    const vertProfile = Math.pow(Math.max(0, topFade), 1.75) * Math.pow(Math.max(0, botFade), 1.5);

    for (let x = 0; x < w; x++) {
      const u = x / (w - 1); // 0 = left edge, 1 = right edge
      const sideFade = Math.pow(Math.sin(u * Math.PI), 2.1);
      const alpha = Math.max(0, Math.min(1, vertProfile * sideFade));
      const idx = (y * w + x) * 4;
      data[idx] = 118;
      data[idx + 1] = 242;
      data[idx + 2] = 255;
      data[idx + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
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

function createCarvedFracturedArcCourseGeometry(
  rIn: number,
  rOut: number,
  startAngle: number,
  endAngle: number,
  yBot: number,
  yTopFn: (t: number) => number,
  targetBlockLen = 0.96,
  blockPhase = 0,
  topChamfer = 0.025,
  subdivsPerBlock = 2,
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
  const arcLen = Math.max(0.5, ((rIn + rOut) * 0.5) * span);
  const blockCount = Math.max(2, Math.round(arcLen / targetBlockLen));
  const segments = blockCount * subdivsPerBlock;
  const uStart = (blockPhase % 4) * 0.25;
  const uSpan = blockCount * 0.25;
  const rInTop = rIn + topChamfer;
  const rOutTop = rOut - topChamfer;

  for (let i = 0; i < segments; i++) {
    const t0 = i / segments;
    const t1 = (i + 1) / segments;
    const a0 = startAngle + t0 * span;
    const a1 = startAngle + t1 * span;

    const c0 = Math.cos(a0);
    const s0 = Math.sin(a0);
    const c1 = Math.cos(a1);
    const s1 = Math.sin(a1);

    const yT0 = yTopFn(t0);
    const yT1 = yTopFn(t1);

    const i0B: [number, number, number] = [rIn * c0, yBot, rIn * s0];
    const i0T: [number, number, number] = [rInTop * c0, yT0, rInTop * s0];
    const i1B: [number, number, number] = [rIn * c1, yBot, rIn * s1];
    const i1T: [number, number, number] = [rInTop * c1, yT1, rInTop * s1];

    const o0B: [number, number, number] = [rOut * c0, yBot, rOut * s0];
    const o0T: [number, number, number] = [rOutTop * c0, yT0, rOutTop * s0];
    const o1B: [number, number, number] = [rOut * c1, yBot, rOut * s1];
    const o1T: [number, number, number] = [rOutTop * c1, yT1, rOutTop * s1];

    const u0 = uStart + t0 * uSpan;
    const u1 = uStart + t1 * uSpan;

    // Lip-aligned UVs: continuous u0..u1 from inner side over top ridge to outer side
    pushQuad(o0B, o0T, o1T, o1B, [u0, 0], [u0, 1], [u1, 1], [u1, 0]);
    pushQuad(i0B, i1B, i1T, i0T, [u0, 0], [u1, 0], [u1, 1], [u0, 1]);
    pushQuad(i0T, i1T, o1T, o0T, [u0, 0], [u1, 0], [u1, 1], [u0, 1]);
    pushQuad(i0B, o0B, o1B, i1B, [u0, 0], [u0, 1], [u1, 1], [u1, 0]);
  }

  // End caps mapped strictly inside Block 0's solid center (u = 0.05..0.20, v = 0..1)
  const cs = Math.cos(startAngle);
  const ss = Math.sin(startAngle);
  const yStartTop = yTopFn(0);
  pushQuad(
    [rIn * cs, yBot, rIn * ss],
    [rInTop * cs, yStartTop, rInTop * ss],
    [rOutTop * cs, yStartTop, rOutTop * ss],
    [rOut * cs, yBot, rOut * ss],
    [0.05, 0],
    [0.05, 1],
    [0.2, 1],
    [0.2, 0],
  );

  const ce = Math.cos(endAngle);
  const se = Math.sin(endAngle);
  const yEndTop = yTopFn(1);
  pushQuad(
    [rIn * ce, yBot, rIn * se],
    [rOut * ce, yBot, rOut * se],
    [rOutTop * ce, yEndTop, rOutTop * se],
    [rInTop * ce, yEndTop, rInTop * se],
    [0.05, 0],
    [0.2, 0],
    [0.2, 1],
    [0.05, 1],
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

function createAnnularArcGeometry(
  rIn: number,
  rOut: number,
  startAngle: number,
  endAngle: number,
  y = 0,
  segments = 24,
  uvTile = 6,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const span = endAngle - startAngle;

  for (let i = 0; i < segments; i++) {
    const a0 = startAngle + (i / segments) * span;
    const a1 = startAngle + ((i + 1) / segments) * span;
    const c0 = Math.cos(a0);
    const s0 = Math.sin(a0);
    const c1 = Math.cos(a1);
    const s1 = Math.sin(a1);

    const p0i: [number, number, number] = [rIn * c0, y, rIn * s0];
    const p1i: [number, number, number] = [rIn * c1, y, rIn * s1];
    const p1o: [number, number, number] = [rOut * c1, y, rOut * s1];
    const p0o: [number, number, number] = [rOut * c0, y, rOut * s0];

    positions.push(...p0i, ...p1i, ...p1o, ...p0i, ...p1o, ...p0o);
    for (let k = 0; k < 6; k++) normals.push(0, 1, 0);
    uvs.push(
      p0i[0] / uvTile, p0i[2] / uvTile,
      p1i[0] / uvTile, p1i[2] / uvTile,
      p1o[0] / uvTile, p1o[2] / uvTile,
      p0i[0] / uvTile, p0i[2] / uvTile,
      p1o[0] / uvTile, p1o[2] / uvTile,
      p0o[0] / uvTile, p0o[2] / uvTile,
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geo;
}

function createArcContactShadowGeometry(
  rIn: number,
  rOut: number,
  startAngle: number,
  endAngle: number,
  y = 0.009,
  segments = 14,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const span = endAngle - startAngle;

  for (let i = 0; i < segments; i++) {
    const a0 = startAngle + (i / segments) * span;
    const a1 = startAngle + ((i + 1) / segments) * span;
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
    uvs.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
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
    const v = (z + depth * 0.5) / depth;

    const slopeY = (v - 0.35) * 0.42;
    const centerBell = (1 - u * u) * Math.sin(v * Math.PI);
    const sag = -0.2 * centerBell;
    const frontDrop = v < 0.12 ? -(1 - v / 0.12) * 0.1 : 0;

    pos.setY(i, slopeY + sag + frontDrop);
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
  if (archCenterY > botY) shape.lineTo(-safeR, archCenterY);
  shape.absarc(0, archCenterY, safeR, Math.PI, 0, true);
  if (archCenterY > botY) shape.lineTo(safeR, botY);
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
  const scale = 1 / 2.8;
  for (let i = 0; i < posAttr.count; i++) {
    const nx = Math.abs(normAttr.getX(i));
    const nz = Math.abs(normAttr.getZ(i));
    const px = posAttr.getX(i);
    const py = posAttr.getY(i);
    const pz = posAttr.getZ(i);
    if (nz >= nx) uvAttr.setXY(i, px * scale, py * scale);
    else uvAttr.setXY(i, pz * scale, py * scale);
  }
  uvAttr.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function createWorldScaledBoxGeometry(
  w: number,
  h: number,
  d: number,
  tileSize = 5.5,
  uOffset = 0,
  vOffset = 0,
  normalizeVertical = false,
): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const norm = geo.attributes.normal as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));

    if (ny > 0.5) {
      const v = normalizeVertical
        ? 0.72 + ((pz + d * 0.5) / tileSize) * 0.24
        : (pz + d * 0.5) / tileSize + vOffset;
      uv.setXY(i, (px + w * 0.5) / tileSize + uOffset, v);
    } else if (nx > 0.5) {
      const v = normalizeVertical ? (py + h * 0.5) / h : (py + h * 0.5) / tileSize + vOffset;
      uv.setXY(i, (pz + d * 0.5) / tileSize + uOffset, v);
    } else {
      const v = normalizeVertical ? (py + h * 0.5) / h : (py + h * 0.5) / tileSize + vOffset;
      uv.setXY(i, (px + w * 0.5) / tileSize + uOffset, v);
    }
  }

  uv.needsUpdate = true;
  return geo;
}

function createCarvedStairStepGeometry(
  width: number,
  height: number,
  depth: number,
  uTileWidth = 3.2,
  uOffset = 0,
): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(width, height, depth);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const norm = geo.attributes.normal as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const wideAlongZ = depth > width;

  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));

    if (wideAlongZ) {
      if (ny > 0.5) {
        uv.setXY(i, (pz + depth * 0.5) / uTileWidth + uOffset, (px + width * 0.5) / width);
      } else if (nx > 0.5) {
        uv.setXY(i, (pz + depth * 0.5) / uTileWidth + uOffset, (py + height * 0.5) / height);
      } else {
        uv.setXY(i, (px + width * 0.5) / uTileWidth + uOffset, (py + height * 0.5) / height);
      }
    } else if (ny > 0.5) {
      uv.setXY(i, (px + width * 0.5) / uTileWidth + uOffset, (pz + depth * 0.5) / depth);
    } else if (nx > 0.5) {
      uv.setXY(i, (pz + depth * 0.5) / uTileWidth + uOffset, (py + height * 0.5) / height);
    } else {
      uv.setXY(i, (px + width * 0.5) / uTileWidth + uOffset, (py + height * 0.5) / height);
    }
  }

  uv.needsUpdate = true;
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

function createCreasedPalmFrondGeometry(
  length = 3.1,
  width = 0.92,
  droopScale = 1.0,
): THREE.BufferGeometry {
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

function createCanyonRockGeometry(seed: number): THREE.BufferGeometry {
  const base = new THREE.BoxGeometry(1.0, 1.0, 1.0, 3, 2, 3);
  const geo = base.toNonIndexed();
  base.dispose();

  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const yNorm = y + 0.5;
    const taper = 1.18 - yNorm * 0.34;
    x *= taper;
    z *= taper;

    const hashA = Math.sin(x * 7.3 + z * 5.9 + seed * 3.1);
    const hashB = Math.cos(z * 6.7 - x * 4.8 + y * 5.2 + seed * 2.3);
    const edgeFactor = Math.max(Math.abs(x), Math.abs(z));
    if (edgeFactor > 0.25) {
      x += hashA * 0.14;
      z += hashB * 0.14;
    }
    if (yNorm > 0.85) {
      y += hashA * 0.055;
    } else if (yNorm > 0.2 && yNorm < 0.8) {
      const stepOut = hashB > 0 ? 1.08 : 0.94;
      x *= stepOut;
      z *= stepOut;
    }

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

const DUNE_R_MIN = 33.8;
const DUNE_WF_ANGLES = [0, Math.PI, (3 * Math.PI) / 2];

function angularDist(a: number, b: number): number {
  let d = Math.abs((a - b) % (Math.PI * 2));
  if (d > Math.PI) d = Math.PI * 2 - d;
  return d;
}

function sampleDuneHeight(r: number, a: number): number {
  const distFromTerrace = Math.max(0, r - DUNE_R_MIN);
  const blend = Math.min(1, distFromTerrace / 24);
  const farScale = 1 + Math.max(0, r - 62) / 150;
  const x = r * Math.cos(a);
  const z = r * Math.sin(a);
  const duneA = Math.sin(x * 0.038 + Math.cos(z * 0.028) * 1.6);
  const duneB = Math.cos(z * 0.044 - x * 0.024);
  const ridge = Math.abs(Math.sin(a * 5 + r * 0.02)) * 1.1;
  const h = (duneA * 1.35 + duneB * 1.05 + ridge + 0.9) * farScale * blend;
  let y = 1.56 + Math.max(-0.1, h);

  // Depress dune lip smoothly around each waterfall aqueduct channel so water flows unobstructed
  if (r < 38.5) {
    let minD = Math.PI;
    for (const wa of DUNE_WF_ANGLES) {
      const d = angularDist(a, wa);
      if (d < minD) minD = d;
    }
    if (minD < 0.14) {
      const rWeight = Math.min(1, Math.max(0, (38.5 - r) / 2.2));
      const aWeight = Math.min(1, Math.max(0, (0.14 - minD) / 0.05));
      const cut = rWeight * aWeight;
      y = y * (1 - cut) + 1.15 * cut;
    }
  }
  return y;
}

function createRollingDunesGeometry(): THREE.BufferGeometry {
  const rSegs = 28;
  const aSegs = 96;
  const rMin = DUNE_R_MIN;
  const rMax = 235;

  const positions: number[] = [];
  const colors: number[] = [];
  const brightSand = new THREE.Color(0xf2d9a8);
  const midSand = new THREE.Color(0xe7c58d);
  const warmShadowSand = new THREE.Color(0xd4a96e);

  for (let ir = 0; ir < rSegs; ir++) {
    const t0 = ir / rSegs;
    const t1 = (ir + 1) / rSegs;
    const r0 = rMin + (rMax - rMin) * Math.pow(t0, 1.42);
    const r1 = rMin + (rMax - rMin) * Math.pow(t1, 1.42);

    for (let ia = 0; ia < aSegs; ia++) {
      const a0 = (ia / aSegs) * Math.PI * 2;
      const a1 = ((ia + 1) / aSegs) * Math.PI * 2;

      const p00: [number, number, number] = [r0 * Math.cos(a0), sampleDuneHeight(r0, a0), r0 * Math.sin(a0)];
      const p10: [number, number, number] = [r1 * Math.cos(a0), sampleDuneHeight(r1, a0), r1 * Math.sin(a0)];
      const p11: [number, number, number] = [r1 * Math.cos(a1), sampleDuneHeight(r1, a1), r1 * Math.sin(a1)];
      const p01: [number, number, number] = [r0 * Math.cos(a1), sampleDuneHeight(r0, a1), r0 * Math.sin(a1)];

      const pushTri = (v1: [number, number, number], v2: [number, number, number], v3: [number, number, number]) => {
        positions.push(...v1, ...v2, ...v3);
        const avgY = (v1[1] + v2[1] + v3[1]) / 3;
        const mix = Math.min(1, Math.max(0, (avgY - 1.5) / 8));
        const col = midSand.clone().lerp(mix > 0.45 ? brightSand : warmShadowSand, Math.abs(mix - 0.45) * 1.35);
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

function createFacetedCloudPuffGeometry(): THREE.BufferGeometry {
  const base = new THREE.IcosahedronGeometry(1, 1);
  const geo = base.toNonIndexed();
  base.dispose();

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const topCol = new THREE.Color(0xfffaf0);
  const botCol = new THREE.Color(0xf6d8bc);
  const tmpCol = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const flatY = y < -0.1 ? y * 0.42 - 0.08 : y;
    pos.setXYZ(i, x, flatY, z);

    const t = Math.min(1, Math.max(0, (flatY + 0.5) / 1.38));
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
  const lowGraphicsKeepLights = new Set<THREE.PointLight>();
  const nightLightBaseIntensities = new Map<THREE.PointLight, number>();
  const nightHighDetailObjects: THREE.Object3D[] = [];
  const nightMedHighOnlyObjects: THREE.Object3D[] = [];
  const lowDetailObjects: THREE.Object3D[] = [];
  const ultraLowObjects: THREE.Object3D[] = [];
  const lowMergeMesasAndCliffs: THREE.Object3D[] = [];
  const lowMergePalms: THREE.Group[] = [];
  let lowGraphics = false;
  let graphicsTier: GraphicsQuality = 'high';
  let isNightMode = false;

  interface PalmRig {
    crown: THREE.Group;
    phase: number;
    speed: number;
    amp: number;
  }
  interface FoamRig {
    mesh: THREE.Mesh;
    baseY: number;
    baseScaleX: number;
    baseScaleY: number;
    baseScaleZ: number;
    phase: number;
    isRipple?: boolean;
    kind?: 'puff' | 'ripple' | 'rippleOuter' | 'spray';
    speed?: number;
    hopHeight?: number;
  }
  interface DesertCloudRig {
    group: THREE.Group;
    orbitRadius: number;
    angle: number;
    speed: number;
    baseY: number;
    bobOffset: number;
  }
  interface CamelRig {
    group: THREE.Group;
    orbitRadius: number;
    angle: number;
    angularSpeed: number;
    direction: 1 | -1;
    phase: number;
    legs: THREE.Group[]; // [frontLeft, frontRight, backLeft, backRight]
    neckGroup: THREE.Group;
  }

  const palmRigs: PalmRig[] = [];
  const foamRigs: FoamRig[] = [];
  const desertCloudRigs: DesertCloudRig[] = [];
  const camelRigs: CamelRig[] = [];
  const _camelNextTarget = new THREE.Vector3();

  let elapsedSec = 0;

  // Procedural Textures + Bump Maps
  const sandFloorTextures = createOrganicDesertSandTextures(maxAnisotropy);
  const sandstoneTrim = createWeatheredSandstoneTextures(maxAnisotropy, true);
  const sandstonePlain = createWeatheredSandstoneTextures(maxAnisotropy, false);
  const ruinMasonry = createSingleCourseRuinTextures(maxAnisotropy);
  const stepPaverTextures = createStoneStepPaverTextures(maxAnisotropy);
  const singleCourseStairTextures = createSingleCourseStairTextures(maxAnisotropy);
  const mosaicTextures = createRoyalMosaicTextures(maxAnisotropy);
  const miniMosaicTextures = createMiniMosaicTextures(maxAnisotropy);
  const waterTex = createCanalWaterTexture(maxAnisotropy);
  const canalBedCausticsTex = createCanalBedCausticsTexture(maxAnisotropy);
  const waterfallTex = createWaterfallTexture(maxAnisotropy);
  const waterfallFoamMaskTex = createWaterfallFoamMaskTexture(maxAnisotropy);
  const splashRippleTex = createSplashRippleTexture(maxAnisotropy);
  const contactLinearTex = createContactShadowTexture(false, maxAnisotropy);
  const contactRadialTex = createContactShadowTexture(true, maxAnisotropy);
  const canopyTex = createCanopyClothTexture(maxAnisotropy);
  const blueBannerTex = createBannerTexture('#2554ad', maxAnisotropy);
  const tealBannerTex = createBannerTexture('#42ada3', maxAnisotropy);

  ownedTextures.push(
    sandFloorTextures.colorTex,
    sandFloorTextures.bumpTex,
    sandstoneTrim.colorTex,
    sandstoneTrim.bumpTex,
    sandstonePlain.colorTex,
    sandstonePlain.bumpTex,
    ruinMasonry.colorTex,
    ruinMasonry.bumpTex,
    stepPaverTextures.colorTex,
    stepPaverTextures.bumpTex,
    singleCourseStairTextures.colorTex,
    singleCourseStairTextures.bumpTex,
    mosaicTextures.colorTex,
    mosaicTextures.bumpTex,
    miniMosaicTextures.colorTex,
    miniMosaicTextures.bumpTex,
    waterTex,
    canalBedCausticsTex,
    waterfallTex,
    waterfallFoamMaskTex,
    splashRippleTex,
    contactLinearTex,
    contactRadialTex,
    canopyTex,
    blueBannerTex,
    tealBannerTex,
  );

  // Materials
  const floorMat = new THREE.MeshStandardMaterial({
    map: sandFloorTextures.colorTex,
    bumpMap: sandFloorTextures.bumpTex,
    bumpScale: 0.016,
    color: 0xffffff,
    roughness: 0.95,
    metalness: 0.0,
  });
  const terraceSandMat = new THREE.MeshStandardMaterial({
    map: sandFloorTextures.colorTex,
    bumpMap: sandFloorTextures.bumpTex,
    bumpScale: 0.014,
    color: 0xf7e3c2,
    roughness: 0.95,
    metalness: 0.0,
  });
  const paverMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.86,
    metalness: 0.0,
    flatShading: true,
  });
  const masonryTrimMat = new THREE.MeshStandardMaterial({
    map: sandstoneTrim.colorTex,
    bumpMap: sandstoneTrim.bumpTex,
    bumpScale: 0.08,
    color: 0xfaf0dc,
    roughness: 0.86,
    metalness: 0.0,
  });
  const masonryPlainMat = new THREE.MeshStandardMaterial({
    map: sandstonePlain.colorTex,
    bumpMap: sandstonePlain.bumpTex,
    bumpScale: 0.075,
    color: 0xfaf0dc,
    roughness: 0.86,
    metalness: 0.0,
  });
  const ruinStoneMat = new THREE.MeshStandardMaterial({
    map: ruinMasonry.colorTex,
    bumpMap: ruinMasonry.bumpTex,
    bumpScale: 0.052,
    color: 0xf5e6cc,
    roughness: 0.88,
    metalness: 0.0,
  });
  const stepPaverMat = new THREE.MeshStandardMaterial({
    map: stepPaverTextures.colorTex,
    bumpMap: stepPaverTextures.bumpTex,
    bumpScale: 0.05,
    color: 0xfbf2e0,
    roughness: 0.86,
    metalness: 0.0,
  });
  const stairStepMat = new THREE.MeshStandardMaterial({
    map: singleCourseStairTextures.colorTex,
    bumpMap: singleCourseStairTextures.bumpTex,
    bumpScale: 0.055,
    color: 0xfbf2e0,
    roughness: 0.86,
    metalness: 0.0,
  });
  const capStoneMat = new THREE.MeshStandardMaterial({
    color: 0xe9cb9b,
    roughness: 0.84,
    metalness: 0.0,
    flatShading: true,
  });
  const turquoiseTrimMat = new THREE.MeshStandardMaterial({
    color: 0x50b8ad,
    emissive: 0x20756e,
    emissiveIntensity: 0.12,
    roughness: 0.62,
    metalness: 0.02,
  });
  const canopyMat = new THREE.MeshStandardMaterial({
    map: canopyTex,
    color: 0xffffff,
    emissive: 0x358c7a,
    emissiveIntensity: 0.3,
    roughness: 0.88,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: 0x724b2d,
    roughness: 0.88,
    metalness: 0.0,
  });
  const crateSlatMat = new THREE.MeshStandardMaterial({
    color: 0x946640,
    roughness: 0.86,
    metalness: 0.0,
  });
  const clayTerracottaMat = new THREE.MeshStandardMaterial({
    color: 0xc26a42,
    roughness: 0.78,
    metalness: 0.0,
  });
  const clayDarkMat = new THREE.MeshStandardMaterial({
    color: 0xa65432,
    roughness: 0.8,
    metalness: 0.0,
  });
  const mosaicEmissiveTex = createMosaicNightEmissiveTexture(maxAnisotropy);
  const miniMosaicEmissiveTex = createMiniMosaicNightEmissiveTexture(maxAnisotropy);
  ownedTextures.push(mosaicEmissiveTex, miniMosaicEmissiveTex);

  // Matte carved stone-slab mosaic — zero plastic mirror glare in Day; glowing cyan tracks in Night
  const mosaicMat = new THREE.MeshStandardMaterial({
    map: mosaicTextures.colorTex,
    bumpMap: mosaicTextures.bumpTex,
    bumpScale: 0.11,
    emissive: 0x000000,
    emissiveMap: mosaicEmissiveTex,
    emissiveIntensity: 0,
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const miniMosaicMat = new THREE.MeshStandardMaterial({
    map: miniMosaicTextures.colorTex,
    bumpMap: miniMosaicTextures.bumpTex,
    bumpScale: 0.1,
    emissive: 0x000000,
    emissiveMap: miniMosaicEmissiveTex,
    emissiveIntensity: 0,
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const waterMat = new THREE.MeshStandardMaterial({
    map: waterTex,
    color: 0x5ee3ed,
    emissive: 0x1a909b,
    emissiveIntensity: 0.2,
    roughness: 0.18,
    metalness: 0.1,
    transparent: true,
    opacity: 0.76,
  });
  const waterfallMat = new THREE.MeshStandardMaterial({
    map: waterfallTex,
    color: 0xbaf6fc,
    emissive: 0x2cb5c4,
    emissiveIntensity: 0.18,
    roughness: 0.22,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
  });
  const waterfallFoamOverlayMat = new THREE.MeshStandardMaterial({
    map: waterfallFoamMaskTex,
    color: 0xffffff,
    emissive: 0xdffbff,
    emissiveIntensity: 0.24,
    roughness: 0.55,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const splashRippleMat = new THREE.MeshStandardMaterial({
    map: splashRippleTex,
    color: 0xffffff,
    emissive: 0xd8faff,
    emissiveIntensity: 0.28,
    roughness: 0.45,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const contactLinearMat = new THREE.MeshBasicMaterial({
    map: contactLinearTex,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const contactRadialMat = new THREE.MeshBasicMaterial({
    map: contactRadialTex,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const foamMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xdffbff,
    emissiveIntensity: 0.34,
    roughness: 0.72,
    metalness: 0.0,
    flatShading: true,
    transparent: true,
    opacity: 0.94,
    depthWrite: true,
  });
  const foamMistMat = new THREE.MeshStandardMaterial({
    color: 0xf4feff,
    emissive: 0xc2f6fc,
    emissiveIntensity: 0.26,
    roughness: 0.82,
    flatShading: true,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });
  const canalBedMat = new THREE.MeshStandardMaterial({
    map: canalBedCausticsTex,
    color: 0xffffff,
    roughness: 0.94,
    metalness: 0.0,
  });
  const wetStoneMat = new THREE.MeshStandardMaterial({
    color: 0xa68963,
    roughness: 0.78,
    metalness: 0.0,
    flatShading: true,
  });
  const grassBladeMat = new THREE.MeshStandardMaterial({
    color: 0xa29656,
    roughness: 0.92,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  const reedMat = new THREE.MeshStandardMaterial({
    color: 0x529248,
    roughness: 0.85,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  const agaveMat = new THREE.MeshStandardMaterial({
    color: 0x529a4b,
    roughness: 0.76,
    flatShading: true,
  });
  const cactusMat = new THREE.MeshStandardMaterial({
    color: 0x569146,
    roughness: 0.82,
    flatShading: true,
  });
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0xc49564,
    emissive: 0x4a2f15,
    emissiveIntensity: 0.15,
    roughness: 0.86,
    flatShading: true,
  });
  const trunkDarkMat = new THREE.MeshStandardMaterial({
    color: 0xaf8152,
    emissive: 0x4a2f15,
    emissiveIntensity: 0.12,
    roughness: 0.88,
    flatShading: true,
  });
  const frondMatA = new THREE.MeshStandardMaterial({
    color: 0x519638,
    roughness: 0.74,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  const frondMatB = new THREE.MeshStandardMaterial({
    color: 0x6eb54a,
    roughness: 0.72,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  const coconutMat = new THREE.MeshStandardMaterial({
    color: 0x543520,
    roughness: 0.86,
    flatShading: true,
  });
  const mesaMats = [
    new THREE.MeshStandardMaterial({ color: 0xde925e, roughness: 0.88, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: 0xca7c4a, roughness: 0.9, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: 0xe8a874, roughness: 0.86, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: 0xb66a3d, roughness: 0.9, flatShading: true }),
  ];
  const duneTerrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.0,
    flatShading: true,
  });
  const desertCloudMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    emissive: 0xffecd4,
    emissiveIntensity: 0.26,
    roughness: 0.95,
    metalness: 0.0,
    flatShading: true,
    fog: false,
  });
  const camelFurMat = new THREE.MeshStandardMaterial({
    color: 0xd8a86e,
    roughness: 0.9,
    metalness: 0.0,
    flatShading: true,
  });
  const camelDarkMat = new THREE.MeshStandardMaterial({
    color: 0xb6824c,
    roughness: 0.92,
    metalness: 0.0,
    flatShading: true,
  });
  const camelBlanketBlueMat = new THREE.MeshStandardMaterial({
    color: 0x2b5ab0,
    roughness: 0.85,
    flatShading: true,
  });
  const camelBlanketTealMat = new THREE.MeshStandardMaterial({
    color: 0x3fa89e,
    roughness: 0.85,
    flatShading: true,
  });
  const camelGoldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xebd07a,
    roughness: 0.78,
    flatShading: true,
  });
  const camelShadowMat = new THREE.MeshBasicMaterial({
    map: contactRadialTex,
    color: 0x5c3618,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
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

  // ---------------------------------------------------------------------------
  // 1. Desert Sand Courtyard (y = 0), Rim Pavers & 3D Stone-Slab Central Mosaic
  // ---------------------------------------------------------------------------
  const courtyardDisc = new THREE.Mesh(
    new THREE.CircleGeometry(SUNKEN_OASIS_RADIUS + 0.65, 64),
    floorMat,
  );
  courtyardDisc.rotation.x = -Math.PI / 2;
  courtyardDisc.position.y = 0;
  courtyardDisc.receiveShadow = !isSoftwareGl;
  root.add(courtyardDisc);

  const rimBridgeAngles = [
    Math.PI / 4,
    (3 * Math.PI) / 4,
    (5 * Math.PI) / 4,
    (7 * Math.PI) / 4,
  ];
  const rimPaverSlotCount = 72;
  const rimPaverSlots: Array<{ idx: number; a: number }> = [];
  for (let i = 0; i < rimPaverSlotCount; i++) {
    const a = (i / rimPaverSlotCount) * Math.PI * 2;
    const nearBridge = rimBridgeAngles.some((ba) => {
      let d = Math.abs((a - ba) % (Math.PI * 2));
      if (d > Math.PI) d = Math.PI * 2 - d;
      return d < 0.175;
    });
    if (!nearBridge) rimPaverSlots.push({ idx: i, a });
  }

  const rimPaverGeo = new THREE.BoxGeometry(0.84, 0.032, 1.22);
  const rimPaverUv = rimPaverGeo.attributes.uv as THREE.BufferAttribute;
  for (let k = 0; k < rimPaverUv.count; k++) {
    rimPaverUv.setXY(k, 0.05 + rimPaverUv.getX(k) * 0.15, 0.08 + rimPaverUv.getY(k) * 0.84);
  }
  rimPaverUv.needsUpdate = true;

  const rimPaverInst = new THREE.InstancedMesh(rimPaverGeo, ruinStoneMat, rimPaverSlots.length);
  rimPaverInst.receiveShadow = !isSoftwareGl;
  const dummy = new THREE.Object3D();
  const cLight = new THREE.Color(0xffffff);
  const cWarm = new THREE.Color(0xefe0c6);
  const tmpColor = new THREE.Color();

  for (let s = 0; s < rimPaverSlots.length; s++) {
    const { idx, a } = rimPaverSlots[s];
    const radJitter = 19.76 + ((idx * 7) % 4) * 0.03;
    dummy.position.set(radJitter * Math.cos(a), 0.014, radJitter * Math.sin(a));
    dummy.rotation.set(0, -a + ((idx % 3) - 1) * 0.02, 0);
    dummy.scale.set(0.92 + (idx % 3) * 0.05, 1, 0.88 + (idx % 3) * 0.06);
    dummy.updateMatrix();
    rimPaverInst.setMatrixAt(s, dummy.matrix);
    tmpColor.copy(cLight).lerp(cWarm, ((idx * 19) % 10) / 10);
    rimPaverInst.setColorAt(s, tmpColor);
  }
  rimPaverInst.instanceMatrix.needsUpdate = true;
  if (rimPaverInst.instanceColor) rimPaverInst.instanceColor.needsUpdate = true;
  root.add(rimPaverInst);

  // Matte carved stone-slab central mosaic
  const mosaicDisc = new THREE.Mesh(
    new THREE.CircleGeometry(SUNKEN_OASIS_MOSAIC_RADIUS, 64),
    mosaicMat,
  );
  mosaicDisc.rotation.x = -Math.PI / 2;
  mosaicDisc.position.y = 0.02;
  mosaicDisc.receiveShadow = !isSoftwareGl;
  root.add(mosaicDisc);

  // Inner sandstone separator material + 48 tightly fitted curved sandstone curb blocks
  const mosaicTrimMat = new THREE.MeshStandardMaterial({
    color: 0xdfd0b2,
    roughness: 0.86,
    metalness: 0.0,
    flatShading: true,
  });

  const mosaicCurbCount = 48;
  const mosaicCurbHalfSpan = (Math.PI * 2) / mosaicCurbCount * 0.5 - 0.0025;
  const mosaicCurbGeo = createCurvedArcPrismGeometry(
    SUNKEN_OASIS_MOSAIC_RADIUS - 0.02,
    SUNKEN_OASIS_MOSAIC_RADIUS + 0.44,
    -mosaicCurbHalfSpan,
    mosaicCurbHalfSpan,
    0,
    0.055,
    2,
    2.5,
  );
  const mosaicCurbInst = new THREE.InstancedMesh(mosaicCurbGeo, mosaicTrimMat, mosaicCurbCount);
  mosaicCurbInst.receiveShadow = !isSoftwareGl;
  mosaicCurbInst.castShadow = !isSoftwareGl;
  const curbShadeWarm = new THREE.Color(0xf0dfc4);
  for (let i = 0; i < mosaicCurbCount; i++) {
    const a = (i / mosaicCurbCount) * Math.PI * 2;
    dummy.position.set(0, 0, 0);
    dummy.rotation.set(0, -a, 0);
    dummy.scale.set(1, 0.94 + (i % 3) * 0.06, 1);
    dummy.updateMatrix();
    mosaicCurbInst.setMatrixAt(i, dummy.matrix);
    tmpColor.setHex(0xffffff).lerp(curbShadeWarm, ((i * 13) % 8) / 8);
    mosaicCurbInst.setColorAt(i, tmpColor);
  }
  mosaicCurbInst.instanceMatrix.needsUpdate = true;
  if (mosaicCurbInst.instanceColor) mosaicCurbInst.instanceColor.needsUpdate = true;
  root.add(mosaicCurbInst);

  // Inner sandstone separator rings aligned cleanly inside texture mortar gaps
  const innerMosaicRing = new THREE.Mesh(
    createCurvedArcPrismGeometry(
      SUNKEN_OASIS_MOSAIC_RADIUS * 0.324,
      SUNKEN_OASIS_MOSAIC_RADIUS * 0.348,
      0,
      Math.PI * 2,
      0.015,
      0.036,
      48,
      3.5,
    ),
    mosaicTrimMat,
  );
  innerMosaicRing.receiveShadow = !isSoftwareGl;
  innerMosaicRing.castShadow = !isSoftwareGl;
  root.add(innerMosaicRing);

  const centerMedallionRing = new THREE.Mesh(
    createCurvedArcPrismGeometry(
      SUNKEN_OASIS_MOSAIC_RADIUS * 0.17,
      SUNKEN_OASIS_MOSAIC_RADIUS * 0.186,
      0,
      Math.PI * 2,
      0.015,
      0.036,
      32,
      2.5,
    ),
    mosaicTrimMat,
  );
  centerMedallionRing.receiveShadow = !isSoftwareGl;
  centerMedallionRing.castShadow = !isSoftwareGl;
  root.add(centerMedallionRing);

  // 4 Sunken mini-mosaic square slabs with beveled sandstone borders
  const miniTileGeo = new THREE.PlaneGeometry(1.16, 1.16);
  const borderBarGeo = new THREE.BoxGeometry(1.42, 0.045, 0.14);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const inlayGroup = new THREE.Group();
    inlayGroup.position.set(8.9 * Math.cos(a), 0, 8.9 * Math.sin(a));
    inlayGroup.rotation.y = -a + Math.PI / 4;

    const tile = new THREE.Mesh(miniTileGeo, miniMosaicMat);
    tile.rotation.x = -Math.PI / 2;
    tile.position.y = 0.016;
    tile.receiveShadow = !isSoftwareGl;
    inlayGroup.add(tile);

    for (const s of [-0.64, 0.64]) {
      const barH = new THREE.Mesh(borderBarGeo, capStoneMat);
      barH.position.set(0, 0.02, s);
      barH.receiveShadow = !isSoftwareGl;
      inlayGroup.add(barH);

      const barV = new THREE.Mesh(borderBarGeo, capStoneMat);
      barV.rotation.y = Math.PI / 2;
      barV.position.set(s, 0.02, 0);
      barV.receiveShadow = !isSoftwareGl;
      inlayGroup.add(barV);
    }

    root.add(inlayGroup);
  }

  // ---------------------------------------------------------------------------
  // 2. Sculpted Curved Sandstone Cover Walls & Bright Draped Market Stalls
  // ---------------------------------------------------------------------------
  const sharedAmphoraTallGeo = createAmphoraGeometry(true);
  const sharedAmphoraRoundGeo = createAmphoraGeometry(false);
  const sharedCanopyGeo = createDrapedCanopyGeometry(3.4, 2.15);
  const sharedFrontValanceGeo = (() => {
    const g = new THREE.PlaneGeometry(3.44, 0.28, 12, 1);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) < 0) {
        p.setY(i, p.getY(i) + Math.sin((p.getX(i) / 1.72) * Math.PI * 3) * 0.025);
      }
    }
    g.computeVertexNormals();
    return g;
  })();
  const sharedSideValanceGeo = (() => {
    const g = new THREE.PlaneGeometry(2.05, 0.22);
    g.rotateY(Math.PI / 2);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      p.setY(i, p.getY(i) + p.getZ(i) * 0.195);
    }
    g.computeVertexNormals();
    return g;
  })();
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

    const bladeGeo = new THREE.ConeGeometry(0.085, 0.48, 4);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const blade = new THREE.Mesh(bladeGeo, agaveMat);
      blade.position.set(Math.cos(a) * 0.09, 0.42, Math.sin(a) * 0.09);
      blade.rotation.z = -0.58 * Math.cos(a);
      blade.rotation.x = 0.58 * Math.sin(a);
      blade.castShadow = !isSoftwareGl;
      potGroup.add(blade);
    }
    lowDetailObjects.push(potGroup);
    return potGroup;
  };

  for (let arcIdx = 0; arcIdx < SUNKEN_OASIS_ARCS.length; arcIdx++) {
    const arc = SUNKEN_OASIS_ARCS[arcIdx];
    const isOuterWall = arc.radius > 10;
    const rIn = arc.radius - arc.thickness * 0.5;
    const rOut = arc.radius + arc.thickness * 0.5;
    let endA = arc.endAngle;
    if (endA < arc.startAngle) endA += Math.PI * 2;
    const span = endA - arc.startAngle;

    const wallContact = new THREE.Mesh(
      createArcContactShadowGeometry(rIn - 0.26, rOut + 0.26, arc.startAngle, arc.endAngle, 0.009, 14),
      contactLinearMat,
    );
    ultraLowObjects.push(wallContact);
    root.add(wallContact);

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

    const capSegs = isOuterWall ? 6 : 4;
    for (let c = 0; c < capSegs; c++) {
      const a0 = arc.startAngle + (c / capSegs) * span + 0.005;
      const a1 = arc.startAngle + ((c + 1) / capSegs) * span - 0.005;
      const stepOffset = (((c + arcIdx) % 3) - 1) * 0.065;
      const capGeo = createCurvedArcPrismGeometry(
        rIn - 0.06,
        rOut + 0.06,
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

    const pierW = arc.thickness + 0.34;
    const pierH = arc.height + 0.22;
    for (const endA of [arc.startAngle, arc.endAngle]) {
      const pierGroup = new THREE.Group();
      pierGroup.position.set(arc.radius * Math.cos(endA), 0, arc.radius * Math.sin(endA));
      pierGroup.rotation.y = -endA;

      const pierContact = new THREE.Mesh(
        new THREE.PlaneGeometry(pierW + 1.05, 1.85),
        contactRadialMat,
      );
      pierContact.rotation.x = -Math.PI / 2;
      pierContact.position.y = 0.01;
      ultraLowObjects.push(pierContact);
      pierGroup.add(pierContact);

      const plinth = new THREE.Mesh(new THREE.BoxGeometry(pierW + 0.16, 0.24, 0.94), capStoneMat);
      plinth.position.y = 0.12;
      plinth.receiveShadow = !isSoftwareGl;
      pierGroup.add(plinth);

      const pierBody = new THREE.Mesh(
        createWorldScaledBoxGeometry(pierW, pierH, 0.78, 5.5, 0, 0, true),
        masonryTrimMat,
      );
      pierBody.position.y = pierH * 0.5;
      pierBody.castShadow = !isSoftwareGl;
      pierBody.receiveShadow = !isSoftwareGl;
      pierGroup.add(pierBody);

      const collar = new THREE.Mesh(new THREE.BoxGeometry(pierW + 0.03, 0.18, 0.82), turquoiseTrimMat);
      collar.position.y = pierH - 0.36;
      pierGroup.add(collar);

      const pierCap = new THREE.Mesh(new THREE.BoxGeometry(pierW + 0.18, 0.16, 0.94), capStoneMat);
      pierCap.position.y = pierH + 0.06;
      pierCap.castShadow = !isSoftwareGl;
      pierGroup.add(pierCap);

      root.add(pierGroup);

      // Keep grass tufts safely clear of pier corners (zero wall clipping)
      const sign = endA === arc.startAngle ? -1 : 1;
      const gA = endA + sign * 0.075;
      const gR = arc.radius + pierW * 0.5 + 0.42;
      grassTuftAnchors.push({
        x: gR * Math.cos(gA),
        z: gR * Math.sin(gA),
        seed: arcIdx * 7 + (sign < 0 ? 1 : 3),
      });
      // Subtle courtyard life: tuck 1 clay pot + 1 small wooden crate tightly against 2 inner pier corners
      if (!isOuterWall && endA === arc.startAngle && (arcIdx === 0 || arcIdx === 2)) {
        const propR = rOut + 0.26;
        const propCrate = buildStylizedCrate(0.54);
        const crateA = endA + 0.1;
        propCrate.position.set(propR * Math.cos(crateA), 0, propR * Math.sin(crateA));
        propCrate.rotation.y = -crateA + 0.25;
        lowDetailObjects.push(propCrate);
        root.add(propCrate);

        const propPot = new THREE.Mesh(sharedAmphoraRoundGeo, clayTerracottaMat);
        const potA = endA + 0.155;
        propPot.position.set(propR * Math.cos(potA), 0, propR * Math.sin(potA));
        propPot.scale.setScalar(0.72);
        propPot.castShadow = !isSoftwareGl;
        lowDetailObjects.push(propPot);
        root.add(propPot);
      }
    }

    if (isOuterWall) {
      const midA = (arc.startAngle + endA) * 0.5;
      const stallR = rIn - 1.02;
      const stallGroup = new THREE.Group();
      stallGroup.position.set(stallR * Math.cos(midA), 0, stallR * Math.sin(midA));
      stallGroup.rotation.y = -midA + Math.PI / 2;

      const stallContact = new THREE.Mesh(new THREE.PlaneGeometry(4.3, 2.9), contactRadialMat);
      stallContact.rotation.x = -Math.PI / 2;
      stallContact.position.set(0, 0.011, -0.05);
      ultraLowObjects.push(stallContact);
      stallGroup.add(stallContact);

      const canopy = new THREE.Mesh(sharedCanopyGeo, canopyMat);
      canopy.position.set(0, 2.3, -0.02);
      canopy.castShadow = !isSoftwareGl;
      canopy.receiveShadow = !isSoftwareGl;
      stallGroup.add(canopy);

      const frontValance = new THREE.Mesh(sharedFrontValanceGeo, canopyMat);
      frontValance.position.set(0, 2.0, -1.06);
      frontValance.castShadow = !isSoftwareGl;
      stallGroup.add(frontValance);

      for (const sideX of [-1.68, 1.68]) {
        const sideValance = new THREE.Mesh(sharedSideValanceGeo, canopyMat);
        sideValance.position.set(sideX, 2.24, -0.04);
        sideValance.castShadow = !isSoftwareGl;
        stallGroup.add(sideValance);
      }

      const frontBeam = new THREE.Mesh(new THREE.BoxGeometry(3.48, 0.13, 0.11), darkWoodMat);
      frontBeam.position.set(0, 2.04, -0.99);
      frontBeam.castShadow = !isSoftwareGl;
      stallGroup.add(frontBeam);

      for (const sideX of [-1.54, 1.54]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.115, 2.08, 7), darkWoodMat);
        post.position.set(sideX, 1.04, -1.02);
        post.castShadow = !isSoftwareGl;
        stallGroup.add(post);

        const brace = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.09, 0.09), darkWoodMat);
        brace.position.set(sideX - Math.sign(sideX) * 0.2, 1.84, -1.02);
        brace.rotation.z = Math.sign(sideX) * 0.72;
        stallGroup.add(brace);

        const rafter = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 2.0), darkWoodMat);
        rafter.position.set(sideX, 2.26, -0.06);
        rafter.rotation.x = -0.18;
        stallGroup.add(rafter);
      }

      const crateA = buildStylizedCrate(1.0);
      crateA.position.set(-0.82, 0, 0.42);
      crateA.rotation.y = 0.18;
      ultraLowObjects.push(crateA);
      stallGroup.add(crateA);

      const crateB = buildStylizedCrate(0.76);
      crateB.position.set(-0.22, 0, 0.56);
      crateB.rotation.y = -0.24;
      ultraLowObjects.push(crateB);
      stallGroup.add(crateB);

      const crateTop = buildStylizedCrate(0.62);
      crateTop.position.set(-0.78, 0.54, 0.44);
      crateTop.rotation.y = 0.45;
      ultraLowObjects.push(crateTop);
      stallGroup.add(crateTop);

      const jarTall = new THREE.Mesh(sharedAmphoraTallGeo, clayTerracottaMat);
      jarTall.position.set(0.68, 0, 0.46);
      jarTall.castShadow = !isSoftwareGl;
      lowDetailObjects.push(jarTall);
      stallGroup.add(jarTall);

      const jarRound = new THREE.Mesh(sharedAmphoraRoundGeo, clayDarkMat);
      jarRound.position.set(1.12, 0, 0.54);
      jarRound.scale.setScalar(0.85);
      jarRound.castShadow = !isSoftwareGl;
      lowDetailObjects.push(jarRound);
      stallGroup.add(jarRound);

      const jarSmall = new THREE.Mesh(sharedAmphoraRoundGeo, clayTerracottaMat);
      jarSmall.position.set(0.32, 0, 0.62);
      jarSmall.scale.setScalar(0.68);
      jarSmall.castShadow = !isSoftwareGl;
      lowDetailObjects.push(jarSmall);
      stallGroup.add(jarSmall);

      root.add(stallGroup);
    }
  }

  // ---------------------------------------------------------------------------
  // 3. Open-View Low Inner Parapet (Clear Waterfall Sightlines), Canal & Stones
  // ---------------------------------------------------------------------------
  const canalInnerR = 21.0;
  const canalOuterR = 26.8;

  const canalBed = new THREE.Mesh(
    createAnnularWaterGeometry(canalInnerR - 0.1, canalOuterR + 0.1, -2.4, 72),
    canalBedMat,
  );
  ultraLowObjects.push(canalBed);
  root.add(canalBed);

  const canalWater = new THREE.Mesh(
    createAnnularWaterGeometry(canalInnerR - 0.05, canalOuterR + 0.05, -1.35, 72),
    waterMat,
  );
  root.add(canalWater);

  const innerCanalLining = new THREE.Mesh(
    createCurvedArcPrismGeometry(canalInnerR - 0.4, canalInnerR + 0.05, 0, Math.PI * 2, -2.45, -0.02, 72, 6),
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
  const waterfallAngles = [0, Math.PI, (3 * Math.PI) / 2];
  const bridgeHalfGaps = [0.108, 0.145, 0.108, 0.145];

  const rimInnerR = canalInnerR - 0.56;
  const rimOuterR = canalInnerR + 0.04;

  for (let q = 0; q < 4; q++) {
    const nextQ = (q + 1) % 4;
    const aStart = bridgeAngles[q] + bridgeHalfGaps[q];
    const aEnd =
      (q < 3 ? bridgeAngles[nextQ] : bridgeAngles[0] + Math.PI * 2) - bridgeHalfGaps[nextQ];

    const lowCurb = new THREE.Mesh(
      createCarvedFracturedArcCourseGeometry(
        rimInnerR,
        rimOuterR,
        aStart,
        aEnd,
        0,
        () => 0.26,
        1.05,
        q,
        0.02,
        1,
      ),
      ruinStoneMat,
    );
    lowCurb.castShadow = !isSoftwareGl;
    lowCurb.receiveShadow = !isSoftwareGl;
    root.add(lowCurb);
  }

  const buildCrumblingRimRuin = (
    a0: number,
    a1: number,
    peakSide: -1 | 1,
    isTall: boolean,
    seed: number,
  ) => {
    const rIn = rimInnerR - 0.015;
    const rOut = rimOuterR + 0.015;

    // 1. Lower organically sloped sandstone course
    const lowerTopFn = (t: number): number => {
      const ramp = t < 0.16 ? t / 0.16 : t > 0.84 ? (1 - t) / 0.16 : 1;
      const chip =
        Math.sin(t * Math.PI * 5 + seed * 1.9) * 0.028 +
        Math.cos(t * Math.PI * 9 + seed * 3.1) * 0.017;
      const midHeight = 0.61 + ((seed % 3) - 1) * 0.03 + chip;
      return 0.3 + (midHeight - 0.3) * ramp;
    };

    const lowerCourse = new THREE.Mesh(
      createCarvedFracturedArcCourseGeometry(
        rIn,
        rOut,
        a0,
        a1,
        0.0,
        lowerTopFn,
        0.96,
        seed,
        0.02,
        2,
      ),
      ruinStoneMat,
    );
    lowerCourse.castShadow = !isSoftwareGl;
    lowerCourse.receiveShadow = !isSoftwareGl;
    root.add(lowerCourse);

    // 2. Upper fractured asymmetrical parapet crest (~66% of arc shifted toward peakSide)
    const span = a1 - a0;
    const upperSpan = span * 0.66;
    const edgePad = 0.02;
    const ua0 = peakSide === 1 ? a1 - edgePad - upperSpan : a0 + edgePad;
    const ua1 = peakSide === 1 ? a1 - edgePad : a0 + edgePad + upperSpan;
    const peakH = isTall ? 1.24 : 0.98;

    const upperTopFn = (t: number): number => {
      const u = peakSide === 1 ? t : 1 - t; // 0 = decayed end, 1 = intact crest
      const chip =
        Math.sin(u * Math.PI * 6 + seed * 2.3) * 0.045 +
        Math.cos(u * Math.PI * 10 + seed * 1.1) * 0.025;
      if (u < 0.22) {
        const k = u / 0.22;
        return 0.62 + k * (0.22 + (seed % 2) * 0.04) + chip * 0.4;
      }
      if (u < 0.46) {
        const k = (u - 0.22) / 0.24;
        const midStart = 0.84 + (seed % 2) * 0.04;
        return midStart + k * (peakH - midStart) + chip * 0.7;
      }
      const endTaper = u > 0.88 ? ((u - 0.88) / 0.12) * 0.05 : 0;
      return peakH + chip - endTaper;
    };

    const upperCourse = new THREE.Mesh(
      createCarvedFracturedArcCourseGeometry(
        rIn + 0.015,
        rOut - 0.015,
        ua0,
        ua1,
        0.44,
        upperTopFn,
        0.92,
        seed * 2 + 1,
        0.042,
        2,
      ),
      ruinStoneMat,
    );
    upperCourse.castShadow = !isSoftwareGl;
    upperCourse.receiveShadow = !isSoftwareGl;
    root.add(upperCourse);

    const rimContact = new THREE.Mesh(
      createArcContactShadowGeometry(rIn - 0.24, rIn + 0.03, a0, a1, 0.009, 10),
      contactLinearMat,
    );
    root.add(rimContact);

    const grassR = rIn - 0.3;
    const ga0 = a0 - 0.025;
    grassTuftAnchors.push({
      x: grassR * Math.cos(ga0),
      z: grassR * Math.sin(ga0),
      seed: seed * 1.7,
    });
    if (seed % 2 === 1) {
      const ga1 = a1 + 0.025;
      grassTuftAnchors.push({
        x: grassR * Math.cos(ga1),
        z: grassR * Math.sin(ga1),
        seed: seed * 2.3 + 0.8,
      });
    }
  };

  // East Waterfall Quadrant (midA = 0)
  buildCrumblingRimRuin(0.27, 0.51, 1, true, 1);
  buildCrumblingRimRuin(-0.46, -0.28, -1, false, 2);

  // South Canal Quadrant (midA = Math.PI / 2)
  buildCrumblingRimRuin(Math.PI / 2 - 0.5, Math.PI / 2 - 0.25, -1, true, 3);
  buildCrumblingRimRuin(Math.PI / 2 + 0.27, Math.PI / 2 + 0.46, 1, false, 4);

  // West Waterfall Quadrant (midA = Math.PI)
  buildCrumblingRimRuin(Math.PI - 0.47, Math.PI - 0.28, -1, false, 5);
  buildCrumblingRimRuin(Math.PI + 0.27, Math.PI + 0.51, 1, true, 6);

  // North Waterfall Quadrant (midA = 1.5 * Math.PI)
  buildCrumblingRimRuin(1.5 * Math.PI - 0.47, 1.5 * Math.PI - 0.28, -1, false, 7);
  buildCrumblingRimRuin(1.5 * Math.PI + 0.26, 1.5 * Math.PI + 0.5, 1, true, 8);

  // Natural 2-stone / 3-stone weathered sandstone stepping clusters clear of waterfalls and bridges
  const stonePositions: Array<{ x: number; z: number; scale: number; capY: number }> = [];
  const angleDist = (a: number, b: number) => {
    let d = Math.abs((a - b) % (Math.PI * 2));
    if (d > Math.PI) d = Math.PI * 2 - d;
    return d;
  };
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 + 0.06;
    if (waterfallAngles.some((wa) => angleDist(a, wa) < 0.28)) continue;
    if (bridgeAngles.some((ba) => angleDist(a, ba) < 0.24)) continue;

    const mainR = 23.75 + (i % 2 === 0 ? -0.68 : 0.65);
    const mainScale = 0.72 + (i % 3) * 0.09;
    stonePositions.push({
      x: mainR * Math.cos(a),
      z: mainR * Math.sin(a),
      scale: mainScale,
      capY: -1.22 + (i % 2) * 0.02,
    });

    // 1 or 2 smaller offset companion stones forming organic clusters
    const extraCount = i % 2 === 0 ? 2 : 1;
    for (let k = 0; k < extraCount; k++) {
      const sideSign = k === 0 ? 1 : -1;
      const subA = a + sideSign * (0.042 + ((i + k) % 3) * 0.009);
      const subR = Math.min(25.65, Math.max(22.15, mainR + (k === 0 ? 0.78 : -0.72)));
      const subScale = 0.45 + ((i + k) % 4) * 0.06;
      stonePositions.push({
        x: subR * Math.cos(subA),
        z: subR * Math.sin(subA),
        scale: subScale,
        capY: -1.28 + ((i + k) % 3) * 0.025,
      });
    }
  }
  const stoneShaftGeo = new THREE.CylinderGeometry(0.76, 1.02, 1.12, 7);
  const stoneCapGeo = new THREE.CylinderGeometry(0.68, 0.78, 0.22, 7);
  const stoneRippleGeo = new THREE.PlaneGeometry(2.3, 2.3);
  const stoneShaftInst = new THREE.InstancedMesh(stoneShaftGeo, wetStoneMat, stonePositions.length);
  const stoneCapInst = new THREE.InstancedMesh(stoneCapGeo, capStoneMat, stonePositions.length);
  const stoneRippleInst = new THREE.InstancedMesh(stoneRippleGeo, splashRippleMat, stonePositions.length);
  stoneCapInst.receiveShadow = !isSoftwareGl;
  stoneCapInst.castShadow = !isSoftwareGl;
  stonePositions.forEach((st, idx) => {
    const rotY = idx * 0.9;
    dummy.position.set(st.x, st.capY - 0.61, st.z);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.set(st.scale, 1, st.scale * 0.92);
    dummy.updateMatrix();
    stoneShaftInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(st.x, st.capY, st.z);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.set(st.scale, 1, st.scale * 0.92);
    dummy.updateMatrix();
    stoneCapInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(st.x, -1.33, st.z);
    dummy.rotation.set(-Math.PI / 2, 0, rotY);
    dummy.scale.set(st.scale, st.scale * 0.92, 1);
    dummy.updateMatrix();
    stoneRippleInst.setMatrixAt(idx, dummy.matrix);
  });
  stoneShaftInst.instanceMatrix.needsUpdate = true;
  stoneCapInst.instanceMatrix.needsUpdate = true;
  stoneRippleInst.instanceMatrix.needsUpdate = true;
  lowDetailObjects.push(stoneRippleInst);
  root.add(stoneShaftInst, stoneCapInst, stoneRippleInst);

  // Canal reeds
  const reedCount = 48;
  const reedGeo = new THREE.ConeGeometry(0.055, 0.9, 4);
  const reedInst = new THREE.InstancedMesh(reedGeo, reedMat, reedCount);
  let reedIdx = 0;
  for (let c = 0; c < 12; c++) {
    const ca = (c / 12) * Math.PI * 2 + 0.22;
    const cr = 21.38 + (c % 2) * 0.22;
    for (let b = 0; b < 4; b++) {
      const ang = (b / 4) * Math.PI * 2;
      dummy.position.set(
        cr * Math.cos(ca) + Math.cos(ang) * 0.12,
        -1.06,
        cr * Math.sin(ca) + Math.sin(ang) * 0.12,
      );
      dummy.rotation.set((b % 2 === 0 ? 1 : -1) * 0.14, ang, ((b % 3) - 1) * 0.12);
      dummy.scale.setScalar(0.85 + (b % 3) * 0.15);
      dummy.updateMatrix();
      reedInst.setMatrixAt(reedIdx++, dummy.matrix);
    }
  }
  reedInst.instanceMatrix.needsUpdate = true;
  lowDetailObjects.push(reedInst);
  root.add(reedInst);

  // Dry desert grass tufts
  const grassBladeGeo = new THREE.ConeGeometry(0.048, 0.4, 3);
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
      dummy.position.set(anchor.x + Math.cos(a) * 0.08, 0.16, anchor.z + Math.sin(a) * 0.08);
      dummy.rotation.set(Math.sin(a) * 0.36, a, -Math.cos(a) * 0.36);
      dummy.scale.set(0.9, 0.8 + (b % 3) * 0.18, 0.9);
      dummy.updateMatrix();
      grassInst.setMatrixAt(gIdx++, dummy.matrix);
    }
  }
  grassInst.instanceMatrix.needsUpdate = true;
  lowDetailObjects.push(grassInst);
  root.add(grassInst);

  // ---------------------------------------------------------------------------
  // 4. Precision Arched Bridges (135° & 315°) & Raised Causeways (45° & 225°)
  //    Zero skewed cheek boxes — every stair cheek is cleanly stepped
  // ---------------------------------------------------------------------------
  const balusterPositions: Array<{ pos: THREE.Vector3; rotY: number }> = [];
  const bridgeArchSpanGeo = createArchSpanGeometry(5.8, 1.5, -2.4, 1.95, -1.05, 4.45);
  const causewayArchSpanGeo = createArchSpanGeometry(4.8, -0.02, -2.42, 1.55, -1.78, 4.32);
  const portalArchGeo = createArchSpanGeometry(4.4, 4.62, 1.64, 1.38, 3.02, 0.74);

  const buildGatewayBridge = (angleRad: number) => {
    const bridge = new THREE.Group();
    const midR = 23.9;
    bridge.position.set(midR * Math.cos(angleRad), 0, midR * Math.sin(angleRad));
    bridge.rotation.y = -angleRad;

    const widthZ = 4.55;

    const stairAbutment = new THREE.Mesh(
      createWorldScaledBoxGeometry(2.2, 2.45, widthZ, 2.6),
      masonryPlainMat,
    );
    stairAbutment.position.set(-2.72, -1.25, 0);
    bridge.add(stairAbutment);

    const entryContact = new THREE.Mesh(
      new THREE.PlaneGeometry(2.8, widthZ + 1.1),
      contactRadialMat,
    );
    entryContact.rotation.x = -Math.PI / 2;
    entryContact.position.set(-3.25, 0.01, 0);
    ultraLowObjects.push(entryContact);
    bridge.add(entryContact);

    const stepCount = 6;
    for (let s = 0; s < stepCount; s++) {
      const stepH = ((s + 1) / (stepCount + 1)) * 1.64;
      const sx = -3.63 + s * 0.36;
      const step = new THREE.Mesh(
        createCarvedStairStepGeometry(0.37, stepH, widthZ - 0.68, 3.2, s * 0.37),
        stairStepMat,
      );
      step.position.set(sx, stepH * 0.5, 0);
      step.castShadow = !isSoftwareGl;
      step.receiveShadow = !isSoftwareGl;
      bridge.add(step);

      // Clean stepped stone cheek walls (zero diagonal clipping)
      for (const sideZ of [-widthZ * 0.5 + 0.18, widthZ * 0.5 - 0.18]) {
        const cheekH = stepH + 0.46;
        const cheekBlock = new THREE.Mesh(
          createWorldScaledBoxGeometry(0.38, cheekH, 0.36, 2.6, (s * 0.36) / 2.6, 0),
          masonryPlainMat,
        );
        cheekBlock.position.set(sx, cheekH * 0.5, sideZ);
        cheekBlock.castShadow = !isSoftwareGl;
        cheekBlock.receiveShadow = !isSoftwareGl;
        bridge.add(cheekBlock);

        const cheekCap = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.08, 0.42), capStoneMat);
        cheekCap.position.set(sx, cheekH + 0.04, sideZ);
        bridge.add(cheekCap);
      }
    }

    const archBody = new THREE.Mesh(bridgeArchSpanGeo, masonryPlainMat);
    archBody.position.set(1.25, 0, 0);
    archBody.castShadow = !isSoftwareGl;
    archBody.receiveShadow = !isSoftwareGl;
    bridge.add(archBody);

    const deck = new THREE.Mesh(
      createWorldScaledBoxGeometry(5.85, 0.14, widthZ + 0.16, 2.5),
      stepPaverMat,
    );
    deck.position.set(1.25, 1.57, 0);
    deck.castShadow = !isSoftwareGl;
    deck.receiveShadow = !isSoftwareGl;
    bridge.add(deck);

    const cosA = Math.cos(angleRad);
    const sinA = Math.sin(angleRad);
    for (const sideZ of [-widthZ * 0.5 + 0.2, widthZ * 0.5 - 0.2]) {
      const botRail = new THREE.Mesh(
        createWorldScaledBoxGeometry(5.8, 0.2, 0.36, 2.6),
        masonryPlainMat,
      );
      botRail.position.set(1.25, 1.74, sideZ);
      bridge.add(botRail);

      const topRail = new THREE.Mesh(new THREE.BoxGeometry(5.88, 0.14, 0.44), capStoneMat);
      topRail.position.set(1.25, 2.42, sideZ);
      topRail.castShadow = !isSoftwareGl;
      bridge.add(topRail);

      for (const nx of [-1.62, 4.02]) {
        const newel = new THREE.Mesh(
          createWorldScaledBoxGeometry(0.48, 0.94, 0.48, 2.6),
          masonryPlainMat,
        );
        newel.position.set(nx, 2.11, sideZ);
        newel.castShadow = !isSoftwareGl;
        bridge.add(newel);

        const newelCap = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.56), capStoneMat);
        newelCap.position.set(nx, 2.62, sideZ);
        bridge.add(newelCap);
      }

      const entryAgave = buildPottedAgave();
      entryAgave.position.set(-4.0, 0, sideZ + Math.sign(sideZ) * 0.46);
      bridge.add(entryAgave);

      for (let b = 0; b < 10; b++) {
        const bx = -1.1 + b * 0.52;
        if (Math.abs(bx - 0.85) < 0.48) continue;
        const wx = (midR + bx) * cosA - sideZ * sinA;
        const wz = (midR + bx) * sinA + sideZ * cosA;
        balusterPositions.push({ pos: new THREE.Vector3(wx, 2.09, wz), rotY: -angleRad });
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
      impost.position.set(0.85, 3.02, sideZ);
      bridge.add(impost);
    }

    const portalCap = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.22, widthZ + 0.44), capStoneMat);
    portalCap.position.set(0.85, 4.73, 0);
    portalCap.castShadow = !isSoftwareGl;
    bridge.add(portalCap);

    const keystone = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.46, 0.48), capStoneMat);
    keystone.position.set(0.85, 4.42, 0);
    bridge.add(keystone);

    root.add(bridge);
  };

  const buildCausewayBridge = (angleRad: number) => {
    const bridge = new THREE.Group();
    const midR = 23.9;
    bridge.position.set(midR * Math.cos(angleRad), 0, midR * Math.sin(angleRad));
    bridge.rotation.y = -angleRad;

    const widthZ = 4.4;

    const entryContact = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, widthZ + 1.0),
      contactRadialMat,
    );
    entryContact.rotation.x = -Math.PI / 2;
    entryContact.position.set(-3.45, 0.01, 0);
    ultraLowObjects.push(entryContact);
    bridge.add(entryContact);

    const innerAbutment = new THREE.Mesh(
      createWorldScaledBoxGeometry(0.95, 2.42, widthZ - 0.24, 2.6),
      masonryPlainMat,
    );
    innerAbutment.position.set(-3.02, -1.24, 0);
    bridge.add(innerAbutment);

    const archSub = new THREE.Mesh(causewayArchSpanGeo, masonryPlainMat);
    archSub.position.set(-0.65, 0, 0);
    archSub.castShadow = !isSoftwareGl;
    archSub.receiveShadow = !isSoftwareGl;
    bridge.add(archSub);

    const deck = new THREE.Mesh(
      createWorldScaledBoxGeometry(5.18, 0.16, widthZ - 0.36, 2.5),
      stepPaverMat,
    );
    deck.position.set(-0.89, -0.03, 0);
    deck.castShadow = !isSoftwareGl;
    deck.receiveShadow = !isSoftwareGl;
    bridge.add(deck);

    for (const sideZ of [-2.02, 2.02]) {
      const curb = new THREE.Mesh(
        createCarvedStairStepGeometry(4.22, 0.28, 0.36, 3.2, sideZ > 0 ? 0.25 : 0),
        ruinStoneMat,
      );
      curb.position.set(-1.1, 0.14, sideZ);
      curb.castShadow = !isSoftwareGl;
      curb.receiveShadow = !isSoftwareGl;
      bridge.add(curb);

      const cornerPlinth = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.46), capStoneMat);
      cornerPlinth.position.set(-3.46, 0.17, sideZ);
      cornerPlinth.castShadow = !isSoftwareGl;
      cornerPlinth.receiveShadow = !isSoftwareGl;
      bridge.add(cornerPlinth);

      const curbShoulder = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.44), capStoneMat);
      curbShoulder.position.set(1.25, 0.28, sideZ);
      curbShoulder.castShadow = !isSoftwareGl;
      curbShoulder.receiveShadow = !isSoftwareGl;
      bridge.add(curbShoulder);
    }

    const outerAbutment = new THREE.Mesh(
      createWorldScaledBoxGeometry(2.26, 2.45, 3.8, 2.6),
      masonryPlainMat,
    );
    outerAbutment.position.set(2.76, -1.23, 0);
    bridge.add(outerAbutment);

    const outerSteps = 6;
    for (let s = 0; s < outerSteps; s++) {
      const stepH = ((s + 1) / outerSteps) * 1.61;
      const sx = 1.66 + (s + 0.5) * 0.35;
      const step = new THREE.Mesh(
        createCarvedStairStepGeometry(0.36, stepH, 3.84, 3.2, s * 0.37),
        stairStepMat,
      );
      step.position.set(sx, stepH * 0.5, 0);
      step.castShadow = !isSoftwareGl;
      step.receiveShadow = !isSoftwareGl;
      bridge.add(step);
    }

    for (const sideZ of [-2.26, 2.26]) {
      const stairPier = new THREE.Mesh(
        createWorldScaledBoxGeometry(2.44, 4.18, 0.78, 5.5, 0, 0, true),
        masonryTrimMat,
      );
      stairPier.position.set(2.72, -0.35, sideZ);
      stairPier.castShadow = !isSoftwareGl;
      stairPier.receiveShadow = !isSoftwareGl;
      bridge.add(stairPier);

      const stairPierTrim = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.22, 0.74), turquoiseTrimMat);
      stairPierTrim.position.set(2.72, 0.34, sideZ + Math.sign(sideZ) * 0.05);
      bridge.add(stairPierTrim);

      const stairPierCap = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.16, 0.92), capStoneMat);
      stairPierCap.position.set(2.72, 1.82, sideZ);
      stairPierCap.castShadow = !isSoftwareGl;
      stairPierCap.receiveShadow = !isSoftwareGl;
      bridge.add(stairPierCap);
    }

    root.add(bridge);
  };

  buildCausewayBridge(Math.PI / 4);
  buildGatewayBridge((3 * Math.PI) / 4);
  buildCausewayBridge((5 * Math.PI) / 4);
  buildGatewayBridge((7 * Math.PI) / 4);

  if (balusterPositions.length > 0) {
    const balusterGeo = new THREE.CylinderGeometry(0.085, 0.11, 0.54, 6);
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
    ultraLowObjects.push(balusterInst);
    root.add(balusterInst);
  }

  // ---------------------------------------------------------------------------
  // 5. Outer Canal Retaining Wall (Wide Clean Cutouts for Stairs & Waterfalls)
  // ---------------------------------------------------------------------------
  const outerCanalBaseWall = new THREE.Mesh(
    createCurvedArcPrismGeometry(canalOuterR - 0.1, canalOuterR + 1.0, 0, Math.PI * 2, -2.45, -1.39, 72, 6),
    masonryPlainMat,
  );
  root.add(outerCanalBaseWall);

  const wfGap = 0.084;
  const cwGap = 0.094;
  const outerWallArcs: Array<[number, number]> = [
    [wfGap, Math.PI / 4 - cwGap],
    [Math.PI / 4 + cwGap, Math.PI - wfGap],
    [Math.PI + wfGap, (5 * Math.PI) / 4 - cwGap],
    [(5 * Math.PI) / 4 + cwGap, (3 * Math.PI) / 2 - wfGap],
    [(3 * Math.PI) / 2 + wfGap, Math.PI * 2 - wfGap],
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

  // 3 XZ-plane annular terrace arcs leaving exact ±0.078 rad open water channels at 0°, 180°, 270°
  const terraceSectorArcs: Array<[number, number]> = [
    [0.078, Math.PI - 0.078],
    [Math.PI + 0.078, (3 * Math.PI) / 2 - 0.078],
    [(3 * Math.PI) / 2 + 0.078, Math.PI * 2 - 0.078],
  ];
  for (const [tStart, tEnd] of terraceSectorArcs) {
    const segs = Math.max(12, Math.round(((tEnd - tStart) / (Math.PI * 2)) * 72));
    const terraceSector = new THREE.Mesh(
      createAnnularArcGeometry(canalOuterR + 1.06, 36.2, tStart, tEnd, 1.6, segs),
      terraceSandMat,
    );
    terraceSector.receiveShadow = !isSoftwareGl;
    root.add(terraceSector);
  }

  // ---------------------------------------------------------------------------
  // 6. Grand East Fortress Gatehouse (45°) & West Triple-Bay Arch (225°)
  // ---------------------------------------------------------------------------
  {
    const gate = new THREE.Group();
    const angle = Math.PI / 4;
    const gateR = 31.8;
    gate.position.set(gateR * Math.cos(angle), 1.6, gateR * Math.sin(angle));
    gate.rotation.y = -angle + Math.PI / 2;

    const landing = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.14, 4.64), capStoneMat);
    landing.position.set(0, -0.055, -1.72);
    landing.receiveShadow = !isSoftwareGl;
    gate.add(landing);

    const bastionWallGeo = createArchSpanGeometry(11.4, 5.6, 0, 1.75, 2.45, 2.8);
    const bastionWall = new THREE.Mesh(bastionWallGeo, masonryTrimMat);
    bastionWall.castShadow = !isSoftwareGl;
    bastionWall.receiveShadow = !isSoftwareGl;
    gate.add(bastionWall);

    const tunnelFloor = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.14, 3.0), capStoneMat);
    tunnelFloor.position.set(0, -0.055, 0);
    tunnelFloor.receiveShadow = !isSoftwareGl;
    gate.add(tunnelFloor);

    const topFrieze = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.24, 2.88), turquoiseTrimMat);
    topFrieze.position.set(0, 5.25, 0);
    gate.add(topFrieze);

    const parapetLedge = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.34, 3.1), capStoneMat);
    parapetLedge.position.set(0, 5.75, 0);
    parapetLedge.castShadow = !isSoftwareGl;
    gate.add(parapetLedge);

    for (let m = -5; m <= 5; m += 2) {
      const mx = m * 1.0;

      // 1. Carved sandstone crown base seated flush on parapetLedge (y = 5.92)
      const merlonBase = new THREE.Mesh(
        createCarvedStairStepGeometry(1.18, 0.56, 0.76, 1.6, (m + 5) * 0.17),
        ruinStoneMat,
      );
      merlonBase.position.set(mx, 6.2, -1.08);
      merlonBase.castShadow = !isSoftwareGl;
      merlonBase.receiveShadow = !isSoftwareGl;
      gate.add(merlonBase);

      // 2. Centered turquoise accent inlay (proud front & back)
      const merlonInlay = new THREE.Mesh(
        new THREE.BoxGeometry(0.44, 0.22, 0.8),
        turquoiseTrimMat,
      );
      merlonInlay.position.set(mx, 6.22, -1.08);
      gate.add(merlonInlay);

      // 3. Overhanging beveled sandstone cap ledge
      const merlonCap = new THREE.Mesh(
        new THREE.BoxGeometry(1.28, 0.12, 0.86),
        capStoneMat,
      );
      merlonCap.position.set(mx, 6.54, -1.08);
      merlonCap.castShadow = !isSoftwareGl;
      merlonCap.receiveShadow = !isSoftwareGl;
      gate.add(merlonCap);

      // 4. Twin stepped crenellation teeth on top of each crown
      for (const toothOffset of [-0.36, 0.36]) {
        const tooth = new THREE.Mesh(
          new THREE.BoxGeometry(0.4, 0.24, 0.74),
          capStoneMat,
        );
        tooth.position.set(mx + toothOffset, 6.72, -1.08);
        tooth.castShadow = !isSoftwareGl;
        tooth.receiveShadow = !isSoftwareGl;
        gate.add(tooth);
      }
    }

    for (const px of [-2.45, 2.45, -5.3, 5.3]) {
      const pilaster = new THREE.Mesh(
        createWorldScaledBoxGeometry(1.02, 5.8, 3.18, 2.6),
        masonryPlainMat,
      );
      pilaster.position.set(px, 2.9, 0);
      pilaster.castShadow = !isSoftwareGl;
      gate.add(pilaster);
    }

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
      ultraLowObjects.push(banner);
      gate.add(banner);

      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.2, 6), darkWoodMat);
      rod.rotation.z = Math.PI / 2;
      rod.position.set(bx, 4.98, -1.66);
      ultraLowObjects.push(rod);
      gate.add(rod);
    }

    const gateContact = new THREE.Mesh(new THREE.PlaneGeometry(14.5, 5.4), contactRadialMat);
    gateContact.rotation.x = -Math.PI / 2;
    gateContact.position.set(0, 0.012, -0.2);
    ultraLowObjects.push(gateContact);
    gate.add(gateContact);

    // Crisp wide flanking staircases with exposed treads and low stepped front curbs
    for (const sideSign of [-1, 1]) {
      const stairContact = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 3.8), contactRadialMat);
      stairContact.rotation.x = -Math.PI / 2;
      stairContact.position.set(sideSign * 8.0, 0.012, 0);
      ultraLowObjects.push(stairContact);
      gate.add(stairContact);

      const steps = 10;
      for (let s = 0; s < steps; s++) {
        const sh = ((s + 1) / steps) * 5.2;
        const sx = sideSign * (10.1 - s * 0.46);
        const step = new THREE.Mesh(new THREE.BoxGeometry(0.48, sh, 2.55), capStoneMat);
        step.position.set(sx, sh * 0.5, 0);
        step.castShadow = !isSoftwareGl;
        step.receiveShadow = !isSoftwareGl;
        gate.add(step);

        const curbH = sh + 0.12;
        const stepCurb = new THREE.Mesh(new THREE.BoxGeometry(0.49, curbH, 0.22), capStoneMat);
        stepCurb.position.set(sx, curbH * 0.5, -1.24);
        stepCurb.castShadow = !isSoftwareGl;
        stepCurb.receiveShadow = !isSoftwareGl;
        gate.add(stepCurb);
      }
    }

    const potL = buildPottedAgave();
    potL.position.set(-2.3, 0.015, -2.0);
    gate.add(potL);
    const potR = buildPottedAgave();
    potR.position.set(2.3, 0.015, -2.0);
    gate.add(potR);

    root.add(gate);
  }

  // West Secondary Triple-Bay Gateway Arch (225°)
  {
    const westGate = new THREE.Group();
    const angle = (5 * Math.PI) / 4;
    const gateR = 31.6;
    westGate.position.set(gateR * Math.cos(angle), 1.6, gateR * Math.sin(angle));
    westGate.rotation.y = -angle + Math.PI / 2;

    const westContact = new THREE.Mesh(new THREE.PlaneGeometry(13.2, 4.2), contactRadialMat);
    westContact.rotation.x = -Math.PI / 2;
    westContact.position.set(0, 0.012, -0.2);
    ultraLowObjects.push(westContact);
    westGate.add(westContact);

    const landing = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.14, 4.34), capStoneMat);
    landing.position.set(0, -0.055, -1.67);
    landing.receiveShadow = !isSoftwareGl;
    westGate.add(landing);

    const centerArch = new THREE.Mesh(createArchSpanGeometry(5.0, 5.1, 0, 1.55, 2.2, 1.5), masonryPlainMat);
    centerArch.castShadow = !isSoftwareGl;
    centerArch.receiveShadow = !isSoftwareGl;
    westGate.add(centerArch);

    for (const sideX of [-4.2, 4.2]) {
      const sideArch = new THREE.Mesh(createArchSpanGeometry(3.6, 4.2, 0, 0.95, 1.85, 1.3), masonryPlainMat);
      sideArch.position.x = sideX;
      sideArch.castShadow = !isSoftwareGl;
      sideArch.receiveShadow = !isSoftwareGl;
      westGate.add(sideArch);

      const pier = new THREE.Mesh(
        createWorldScaledBoxGeometry(1.15, 5.3, 1.7, 2.6),
        masonryPlainMat,
      );
      pier.position.set(sideX * 0.64, 2.65, 0);
      pier.castShadow = !isSoftwareGl;
      westGate.add(pier);

      const collar = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.24, 1.74), turquoiseTrimMat);
      collar.position.set(sideX * 0.64, 4.7, 0);
      westGate.add(collar);

      const px = sideX * 0.64;

      // 1. Overhanging beveled sandstone cornice directly above the pier
      const pierCornice = new THREE.Mesh(
        new THREE.BoxGeometry(1.38, 0.16, 1.84),
        capStoneMat,
      );
      pierCornice.position.set(px, 5.34, 0);
      pierCornice.castShadow = !isSoftwareGl;
      pierCornice.receiveShadow = !isSoftwareGl;
      westGate.add(pierCornice);

      // 2. Sculpted upper crown block (stepped slightly inward)
      const crownBase = new THREE.Mesh(
        createCarvedStairStepGeometry(1.22, 0.44, 1.62, 1.6, sideX > 0 ? 0.25 : 0.05),
        ruinStoneMat,
      );
      crownBase.position.set(px, 5.64, 0);
      crownBase.castShadow = !isSoftwareGl;
      crownBase.receiveShadow = !isSoftwareGl;
      westGate.add(crownBase);

      // 3. Recessed turquoise accent inlay centered on the front & back of the crown
      const crownInlay = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.22, 1.66),
        turquoiseTrimMat,
      );
      crownInlay.position.set(px, 5.64, 0);
      westGate.add(crownInlay);

      // 4. Twin stepped crenellation teeth crowning the left & right corners of each pier
      for (const toothOffset of [-0.38, 0.38]) {
        const tooth = new THREE.Mesh(
          new THREE.BoxGeometry(0.42, 0.24, 1.56),
          capStoneMat,
        );
        tooth.position.set(px + toothOffset, 5.98, 0);
        tooth.castShadow = !isSoftwareGl;
        tooth.receiveShadow = !isSoftwareGl;
        westGate.add(tooth);
      }
    }

    const centerCap = new THREE.Mesh(new THREE.BoxGeometry(4.24, 0.22, 1.58), capStoneMat);
    centerCap.position.set(0, 5.19, 0);
    centerCap.castShadow = !isSoftwareGl;
    centerCap.receiveShadow = !isSoftwareGl;
    westGate.add(centerCap);

    const smallBannerGeo = createPointedBannerGeometry(0.8, 2.35);
    for (const bx of [-2.68, 2.68]) {
      const b = new THREE.Mesh(smallBannerGeo, blueBannerMat);
      b.position.set(bx, 4.4, -0.94);
      ultraLowObjects.push(b);
      westGate.add(b);
    }

    for (const px of [-2.2, 2.2]) {
      const p = buildPottedAgave();
      p.position.set(px, 0.015, -1.35);
      westGate.add(p);
    }

    root.add(westGate);
  }

  // ---------------------------------------------------------------------------
  // 7. 3 Canyon-Framed Animated Waterfalls (0°, 180°, 270°)
  // ---------------------------------------------------------------------------
  const cliffRockGeos = [
    createCanyonRockGeometry(1),
    createCanyonRockGeometry(2),
    createCanyonRockGeometry(3),
  ];

  const buildContinuousWaterfallGeometry = (): {
    waterGeo: THREE.BufferGeometry;
    foamGeo: THREE.BufferGeometry;
  } => {
    const width = 3.22;
    const uSegs = 6;
    const vSegs = 28;
    const waterGeo = new THREE.PlaneGeometry(width, 1, uSegs, vSegs);
    const pos = waterGeo.attributes.position as THREE.BufferAttribute;
    const uv = waterGeo.attributes.uv as THREE.BufferAttribute;
    const cols = uSegs + 1;
    const rows = vSegs + 1;

    for (let iv = 0; iv < rows; iv++) {
      const s = iv / vSegs;
      for (let iu = 0; iu < cols; iu++) {
        const idx = iv * cols + iu;
        const u = iu / uSegs;
        const x = (u - 0.5) * width;
        let y = 1.6;
        let z = 9.0;

        if (s <= 0.52) {
          // Stage A: upper trough stream flowing forward toward spillway
          const t = s / 0.52;
          z = 9.0 - t * (9.0 - 0.48);
          y = 1.6 + Math.sin(s * 26) * 0.025 * Math.sin(u * Math.PI) * Math.sin(t * Math.PI);
        } else if (s <= 0.64) {
          // Stage B: smooth quarter-circle crest bend over sandstone sill
          const t = (s - 0.52) / 0.12;
          const theta = t * (Math.PI * 0.5);
          z = 0.48 - Math.sin(theta) * (0.48 - -0.18);
          y = 1.12 + Math.cos(theta) * (1.6 - 1.12);
        } else {
          // Stage C: bowed vertical cascade into canal
          const fallFactor = (s - 0.64) / 0.36;
          y = 1.12 - Math.pow(fallFactor, 1.06) * (1.12 - -1.36);
          z = -0.18 - Math.pow(fallFactor, 0.74) * (-0.18 - -0.96);
          z -= Math.cos((x / (width * 0.5)) * (Math.PI * 0.5)) * 0.12 * fallFactor;
        }

        pos.setXYZ(idx, x, y, z);
      }
    }

    // Arc-length proportional uv.y so scrolling water streaks stay uniform across bend & drop
    for (let iu = 0; iu < cols; iu++) {
      const cumLen = new Float32Array(rows);
      for (let iv = 1; iv < rows; iv++) {
        const prevIdx = (iv - 1) * cols + iu;
        const currIdx = iv * cols + iu;
        const dx = pos.getX(currIdx) - pos.getX(prevIdx);
        const dy = pos.getY(currIdx) - pos.getY(prevIdx);
        const dz = pos.getZ(currIdx) - pos.getZ(prevIdx);
        cumLen[iv] = cumLen[iv - 1] + Math.sqrt(dx * dx + dy * dy + dz * dz);
      }
      const totalLen = cumLen[rows - 1] || 1;
      const u = iu / uSegs;
      for (let iv = 0; iv < rows; iv++) {
        const idx = iv * cols + iu;
        uv.setXY(idx, u, 1.0 - cumLen[iv] / totalLen);
      }
    }

    waterGeo.computeVertexNormals();

    // Clone geometry for non-scrolling foam overlay, offset slightly outward along normals,
    // and assign normalized s-based UVs so crest & splash bands lock accurately to the bend & impact.
    const foamGeo = waterGeo.clone();
    const foamPos = foamGeo.attributes.position as THREE.BufferAttribute;
    const foamNorm = foamGeo.attributes.normal as THREE.BufferAttribute;
    const foamUv = foamGeo.attributes.uv as THREE.BufferAttribute;
    for (let iv = 0; iv < rows; iv++) {
      const s = iv / vSegs;
      for (let iu = 0; iu < cols; iu++) {
        const idx = iv * cols + iu;
        const u = iu / uSegs;
        foamPos.setXYZ(
          idx,
          foamPos.getX(idx) + foamNorm.getX(idx) * 0.03,
          foamPos.getY(idx) + foamNorm.getY(idx) * 0.03,
          foamPos.getZ(idx) + foamNorm.getZ(idx) * 0.03,
        );
        foamUv.setXY(idx, u, 1.0 - s);
      }
    }

    return { waterGeo, foamGeo };
  };
  const { waterGeo: sharedWaterfallGeo, foamGeo: sharedWaterfallFoamGeo } =
    buildContinuousWaterfallGeometry();
  const sharedSplashRippleGeo = new THREE.PlaneGeometry(5.6, 3.6);
  const foamPuffGeo = new THREE.IcosahedronGeometry(0.42, 1);
  const sprayDropGeo = new THREE.IcosahedronGeometry(0.11, 0);
  // Plump churning core white foam clouds along the curtain impact line (x = -1.65..+1.65, z = -0.92..-1.18)
  const organicFoamPuffs: Array<[number, number, number, number, number, number]> = [
    [-1.55, -1.24, -0.96, 0.88, 0.44, 0.84],
    [-1.16, -1.19, -1.08, 1.18, 0.58, 1.04],
    [-0.74, -1.15, -0.96, 1.32, 0.68, 1.18],
    [-0.32, -1.12, -1.12, 1.44, 0.74, 1.26],
    [0.12, -1.12, -0.98, 1.48, 0.76, 1.28],
    [0.56, -1.15, -1.12, 1.34, 0.68, 1.16],
    [0.98, -1.18, -0.96, 1.22, 0.60, 1.06],
    [1.38, -1.23, -1.08, 0.96, 0.48, 0.88],
    [1.60, -1.26, -0.94, 0.78, 0.38, 0.76],
    [-0.54, -1.24, -1.32, 1.12, 0.42, 1.04],
    [0.02, -1.22, -1.38, 1.24, 0.46, 1.12],
    [0.62, -1.24, -1.30, 1.06, 0.40, 0.98],
  ];
  // Softer outer rim collar mist puffs spreading into the canal water
  const outerMistPuffs: Array<[number, number, number, number, number, number]> = [
    [-1.72, -1.31, -1.32, 0.92, 0.24, 0.88],
    [-1.18, -1.31, -1.56, 1.10, 0.26, 1.04],
    [-0.48, -1.30, -1.72, 1.22, 0.28, 1.14],
    [0.26, -1.30, -1.74, 1.18, 0.26, 1.10],
    [0.98, -1.31, -1.58, 1.06, 0.24, 1.02],
    [1.64, -1.31, -1.34, 0.88, 0.22, 0.84],
  ];
  // Small hopping white spray droplets popping out of the churning boil
  const sprayDroplets: Array<[number, number, number, number, number, number]> = [
    [-1.42, -1.25, -1.02, 0.92, 0.30, 5.4],
    [-1.02, -1.22, -1.24, 1.08, 0.38, 6.1],
    [-0.64, -1.20, -1.05, 1.18, 0.44, 5.0],
    [-0.22, -1.18, -1.32, 1.24, 0.48, 5.8],
    [0.18, -1.18, -1.10, 1.20, 0.46, 6.4],
    [0.54, -1.20, -1.36, 1.12, 0.40, 5.2],
    [0.92, -1.22, -1.06, 1.04, 0.36, 6.0],
    [1.28, -1.24, -1.26, 0.96, 0.32, 5.6],
    [-0.08, -1.24, -1.54, 0.88, 0.28, 4.7],
    [0.72, -1.25, -1.50, 0.84, 0.26, 4.9],
  ];

  for (let wIdx = 0; wIdx < waterfallAngles.length; wIdx++) {
    const wfAngle = waterfallAngles[wIdx];
    const wfGroup = new THREE.Group();
    const wallR = canalOuterR + 0.3;
    wfGroup.position.set(wallR * Math.cos(wfAngle), 0, wallR * Math.sin(wfAngle));
    wfGroup.rotation.y = -wfAngle + Math.PI / 2;

    const channelBed = new THREE.Mesh(
      createWorldScaledBoxGeometry(3.5, 2.5, 9.0),
      masonryPlainMat,
    );
    channelBed.position.set(0, -0.09, 4.9);
    channelBed.receiveShadow = !isSoftwareGl;
    wfGroup.add(channelBed);

    const channelWetLiner = new THREE.Mesh(new THREE.PlaneGeometry(3.24, 8.9), canalBedMat);
    channelWetLiner.rotation.x = -Math.PI / 2;
    channelWetLiner.position.set(0, 1.17, 4.92);
    channelWetLiner.receiveShadow = !isSoftwareGl;
    wfGroup.add(channelWetLiner);

    const spillwaySill = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 3.24, 12),
      capStoneMat,
    );
    spillwaySill.rotation.z = Math.PI / 2;
    spillwaySill.position.set(0, 1.08, 0.34);
    spillwaySill.castShadow = !isSoftwareGl;
    spillwaySill.receiveShadow = !isSoftwareGl;
    wfGroup.add(spillwaySill);

    for (const sx of [-1.92, 1.92]) {
      const sideSign = Math.sign(sx);
      const chuteWall = new THREE.Mesh(
        createWorldScaledBoxGeometry(0.76, 3.6, 9.16, 5.5, 0, 0, true),
        masonryTrimMat,
      );
      chuteWall.position.set(sx, 0.35, 4.74);
      chuteWall.castShadow = !isSoftwareGl;
      chuteWall.receiveShadow = !isSoftwareGl;
      wfGroup.add(chuteWall);

      const chuteCollar = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.22, 9.22), turquoiseTrimMat);
      chuteCollar.position.set(sx, 1.92, 4.74);
      wfGroup.add(chuteCollar);

      const chuteCap = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.22, 9.34), capStoneMat);
      chuteCap.position.set(sx, 2.22, 4.74);
      chuteCap.castShadow = !isSoftwareGl;
      wfGroup.add(chuteCap);

      // Sculpted sandstone front spillway pier with beveled cap and potted agave
      const pierX = sideSign * 2.02;
      const frontPier = new THREE.Mesh(
        createWorldScaledBoxGeometry(1.04, 4.1, 1.24, 5.5, 0, 0, true),
        masonryTrimMat,
      );
      frontPier.position.set(pierX, 0.5, -0.46);
      frontPier.castShadow = !isSoftwareGl;
      frontPier.receiveShadow = !isSoftwareGl;
      wfGroup.add(frontPier);

      const frontPierCollar = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.24, 1.3),
        turquoiseTrimMat,
      );
      frontPierCollar.position.set(pierX, 2.08, -0.46);
      wfGroup.add(frontPierCollar);

      const frontPierCap = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.22, 1.4), capStoneMat);
      frontPierCap.position.set(pierX, 2.66, -0.46);
      frontPierCap.castShadow = !isSoftwareGl;
      wfGroup.add(frontPierCap);

      const pierAgave = buildPottedAgave();
      pierAgave.position.set(pierX, 2.77, -0.46);
      wfGroup.add(pierAgave);

      // 5 clean wide terrace steps descending gracefully beside each spillway
      for (let st = 0; st < 5; st++) {
        const stepH = 1.62 + ((st + 1) / 5) * 0.68;
        const stepX = sideSign * (4.58 - st * 0.49);
        const step = new THREE.Mesh(
          createCarvedStairStepGeometry(0.52, stepH, 3.1, 3.2, st * 0.37),
          stairStepMat,
        );
        step.position.set(stepX, stepH * 0.5, 1.65);
        step.castShadow = !isSoftwareGl;
        step.receiveShadow = !isSoftwareGl;
        wfGroup.add(step);
      }

      // Canyon cliff buttresses positioned cleanly BEHIND the stairs
      const rockBack = new THREE.Mesh(
        cliffRockGeos[(wIdx + (sideSign > 0 ? 1 : 0)) % cliffRockGeos.length],
        mesaMats[(wIdx + (sideSign > 0 ? 0 : 1)) % mesaMats.length],
      );
      rockBack.position.set(sideSign * 5.4, 3.4, 6.8);
      rockBack.scale.set(5.4, 4.6, 5.0);
      rockBack.rotation.y = sideSign * 0.45 + wIdx * 0.5;
      rockBack.castShadow = !isSoftwareGl;
      rockBack.receiveShadow = !isSoftwareGl;
      ultraLowObjects.push(rockBack);
      lowMergeMesasAndCliffs.push(rockBack);
      wfGroup.add(rockBack);

      const rockCap = new THREE.Mesh(
        cliffRockGeos[(wIdx + 2) % cliffRockGeos.length],
        mesaMats[(wIdx + 2) % mesaMats.length],
      );
      rockCap.position.set(sideSign * 6.2, 4.9, 8.2);
      rockCap.scale.set(4.2, 3.4, 4.0);
      rockCap.rotation.y = -sideSign * 0.35;
      rockCap.castShadow = !isSoftwareGl;
      ultraLowObjects.push(rockCap);
      lowMergeMesasAndCliffs.push(rockCap);
      wfGroup.add(rockCap);
    }

    const ribbon = new THREE.Mesh(sharedWaterfallGeo, waterfallMat);
    ribbon.receiveShadow = !isSoftwareGl;
    wfGroup.add(ribbon);

    // Non-scrolling crest-and-bottom foam overlay hugging the sculpted water volume
    const foamOverlay = new THREE.Mesh(sharedWaterfallFoamGeo, waterfallFoamOverlayMat);
    ultraLowObjects.push(foamOverlay);
    wfGroup.add(foamOverlay);

    // Scalloped frothy splash apron + inner ripple ring lying flat on the canal surface
    const splashRipple = new THREE.Mesh(sharedSplashRippleGeo, splashRippleMat);
    splashRipple.rotation.x = -Math.PI / 2;
    splashRipple.position.set(0, -1.31, -1.15);
    ultraLowObjects.push(splashRipple);
    wfGroup.add(splashRipple);
    foamRigs.push({
      mesh: splashRipple,
      baseY: -1.31,
      baseScaleX: 1.0,
      baseScaleY: 1.0,
      baseScaleZ: 1.0,
      phase: wfAngle * 2.1,
      isRipple: true,
      kind: 'ripple',
      speed: 3.6,
    });

    // Secondary wider expanding outer wavelet ripple ring
    const outerRipple = new THREE.Mesh(sharedSplashRippleGeo, splashRippleMat);
    outerRipple.rotation.x = -Math.PI / 2;
    outerRipple.position.set(0, -1.32, -1.32);
    outerRipple.scale.set(1.18, 1.24, 1.0);
    ultraLowObjects.push(outerRipple);
    wfGroup.add(outerRipple);
    foamRigs.push({
      mesh: outerRipple,
      baseY: -1.32,
      baseScaleX: 1.18,
      baseScaleY: 1.24,
      baseScaleZ: 1.0,
      phase: wfAngle * 2.1 + 1.55,
      isRipple: true,
      kind: 'rippleOuter',
      speed: 2.7,
    });

    // Plump churning bank of sculpted low-poly white foam clouds along the impact zone
    for (let p = 0; p < organicFoamPuffs.length; p++) {
      const [px, baseY, pz, bsx, bsy, bsz] = organicFoamPuffs[p];
      const puff = new THREE.Mesh(foamPuffGeo, foamMat);
      puff.position.set(px, baseY, pz);
      puff.rotation.set((p * 0.7) % 3, (p * 1.1) % 3, 0);
      puff.scale.set(bsx, bsy, bsz);
      ultraLowObjects.push(puff);
      wfGroup.add(puff);
      foamRigs.push({
        mesh: puff,
        baseY,
        baseScaleX: bsx,
        baseScaleY: bsy,
        baseScaleZ: bsz,
        phase: wfAngle + p * 0.83,
        kind: 'puff',
        speed: 4.5 + (p % 3) * 0.45,
      });
    }

    // Soft outer collar mist puffs fading around the perimeter of the boil
    for (let m = 0; m < outerMistPuffs.length; m++) {
      const [mx, baseY, mz, bsx, bsy, bsz] = outerMistPuffs[m];
      const mist = new THREE.Mesh(foamPuffGeo, foamMistMat);
      mist.position.set(mx, baseY, mz);
      mist.rotation.set(0, (m * 1.3) % 3, 0);
      mist.scale.set(bsx, bsy, bsz);
      lowDetailObjects.push(mist);
      wfGroup.add(mist);
      foamRigs.push({
        mesh: mist,
        baseY,
        baseScaleX: bsx,
        baseScaleY: bsy,
        baseScaleZ: bsz,
        phase: wfAngle + m * 1.05,
        kind: 'puff',
        speed: 3.3 + (m % 2) * 0.5,
      });
    }

    // Small hopping white spray droplets popping out of the churning boil
    for (let s = 0; s < sprayDroplets.length; s++) {
      const [sx, baseY, sz, sc, hopHeight, speed] = sprayDroplets[s];
      const drop = new THREE.Mesh(sprayDropGeo, foamMat);
      drop.position.set(sx, baseY, sz);
      drop.rotation.set(s * 0.8, s * 1.2, 0);
      drop.scale.setScalar(sc);
      lowDetailObjects.push(drop);
      wfGroup.add(drop);
      foamRigs.push({
        mesh: drop,
        baseY,
        baseScaleX: sc,
        baseScaleY: sc,
        baseScaleZ: sc,
        phase: wfAngle * 1.7 + s * 0.94,
        kind: 'spray',
        speed,
        hopHeight,
      });
    }

    root.add(wfGroup);
  }

  // ---------------------------------------------------------------------------
  // 8. Faceted Terracotta Canyon Mesas, Cacti & Low Layered Horizon Dunes
  // ---------------------------------------------------------------------------
  const cliffClusters: Array<[number, number, number, number]> = [
    [22, 41.0, 1.15, 1.05],
    [72, 41.0, 1.35, 1.25],
    [106, 40.0, 1.3, 1.15],
    [154, 40.5, 1.3, 1.2],
    [202, 41.0, 1.2, 1.0],
    [246, 41.0, 1.3, 1.25],
    [294, 41.0, 1.35, 1.3],
    [336, 40.5, 1.25, 1.15],
    [90, 50.0, 1.7, 1.45],
    [128, 51.0, 1.6, 1.35],
    [256, 51.0, 1.7, 1.55],
    [284, 51.5, 1.75, 1.5],
    [168, 51.0, 1.55, 1.35],
    [348, 50.5, 1.6, 1.4],
  ];

  cliffClusters.forEach(([deg, rad, ws, hs], idx) => {
    const a = (deg * Math.PI) / 180;
    const mesa = new THREE.Group();
    mesa.position.set(rad * Math.cos(a), 1.35, rad * Math.sin(a));
    mesa.rotation.y = -a + idx * 0.55;

    const blocks: Array<[number, number, number, number, number, number, number]> = [
      [0, 3.0, 0, 7.6, 6.0, 6.4, 0],
      [-4.2, 2.0, 1.1, 5.4, 4.0, 5.0, 1],
      [4.3, 2.3, -0.7, 5.8, 4.6, 5.2, 2],
      [0.6, 5.6, 0.3, 4.8, 3.0, 4.2, 2],
      [-2.1, 4.2, -1.4, 3.8, 2.6, 3.6, 3],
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
    ultraLowObjects.push(mesa);
    lowMergeMesasAndCliffs.push(mesa);
    root.add(mesa);
  });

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

    ultraLowObjects.push(cactus);
    root.add(cactus);
  };

  buildSaguaro(33.4 * Math.cos(4.42), 33.4 * Math.sin(4.42), 1.05, 0.4);
  buildSaguaro(34.6 * Math.cos(4.94), 34.6 * Math.sin(4.94), 0.92, 1.5);
  buildSaguaro(35.8 * Math.cos(4.62), 35.8 * Math.sin(4.62), 0.84, -0.7);

  const duneTerrain = new THREE.Mesh(createRollingDunesGeometry(), duneTerrainMat);
  duneTerrain.receiveShadow = !isSoftwareGl;
  root.add(duneTerrain);

  // ---------------------------------------------------------------------------
  // 9. 16 Lush Two-Tier Swaying Palm Trees + Soft Arching Ground Foliage
  // ---------------------------------------------------------------------------
  const sharedUpperFrondGeo = createCreasedPalmFrondGeometry(2.85, 0.96, 0.82);
  const sharedLowerFrondGeo = createCreasedPalmFrondGeometry(3.35, 1.12, 1.12);
  const sharedBaseFrondGeo = createCreasedPalmFrondGeometry(1.15, 0.42, 0.65);
  const sharedCoconutGeo = new THREE.IcosahedronGeometry(0.19, 0);

  const buildPalmTree = (x: number, z: number, scale: number, seed: number) => {
    const palm = new THREE.Group();
    palm.position.set(x, 1.58, z);
    palm.scale.setScalar(scale);

    const palmContact = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), contactRadialMat);
    palmContact.name = 'sunken_oasis:palm_contact';
    palmContact.rotation.x = -Math.PI / 2;
    palmContact.position.y = 0.029;
    palm.add(palmContact);

    for (let b = 0; b < 6; b++) {
      const ba = (b / 6) * Math.PI * 2 + seed;
      const leaf = new THREE.Mesh(sharedBaseFrondGeo, b % 2 === 0 ? frondMatA : agaveMat);
      leaf.position.set(Math.cos(ba) * 0.18, 0.14, Math.sin(ba) * 0.18);
      leaf.rotation.y = ba;
      leaf.rotation.z = 0.45;
      palm.add(leaf);
    }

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

    const crown = new THREE.Group();
    crown.position.set(leanX, curY + 0.06, leanZ);

    for (let c = 0; c < 3; c++) {
      const ca = (c / 3) * Math.PI * 2 + seed;
      const coconut = new THREE.Mesh(sharedCoconutGeo, coconutMat);
      coconut.position.set(Math.cos(ca) * 0.24, -0.14, Math.sin(ca) * 0.24);
      crown.add(coconut);
    }

    for (let f = 0; f < 6; f++) {
      const fa = (f / 6) * Math.PI * 2 + seed * 0.4;
      const lowerFrond = new THREE.Mesh(sharedLowerFrondGeo, frondMatA);
      lowerFrond.rotation.y = fa;
      lowerFrond.rotation.z = -0.05;
      lowerFrond.castShadow = !isSoftwareGl;
      crown.add(lowerFrond);

      const upperFrond = new THREE.Mesh(sharedUpperFrondGeo, frondMatB);
      upperFrond.rotation.y = fa + Math.PI / 6;
      upperFrond.rotation.z = 0.28;
      upperFrond.position.y = 0.16;
      upperFrond.castShadow = !isSoftwareGl;
      crown.add(upperFrond);
    }

    palm.add(crown);
    ultraLowObjects.push(palm);
    lowMergePalms.push(palm);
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
    [158, 31.2, 1.06],
    [198, 31.4, 1.14],
    [212, 33.4, 1.05],
    [238, 32.2, 1.16],
    [249, 31.6, 1.08],
    [289, 31.6, 1.16],
    [300, 31.4, 1.1],
    [328, 31.2, 1.22],
    [338, 31.2, 1.06],
    [17, 31.4, 1.12],
    [96, 33.8, 1.12],
  ];
  palmPlacements.forEach(([deg, r, sc], idx) => {
    const a = (deg * Math.PI) / 180;
    buildPalmTree(r * Math.cos(a), r * Math.sin(a), sc, idx + 1);
  });

  // ---------------------------------------------------------------------------
  // 10. 8 Heroic Billowy Faceted Low-Poly Desert Clouds Framing the Skyline
  // ---------------------------------------------------------------------------
  const sharedCloudPuffGeo = createFacetedCloudPuffGeometry();
  const cloudPuffParts: Array<[number, number, number, number, number, number]> = [
    [0, 0.5, 0, 5.4, 3.6, 3.6],
    [4.0, -0.05, 0.45, 4.1, 2.7, 2.8],
    [-3.9, -0.1, -0.35, 4.2, 2.8, 2.9],
    [1.6, 2.1, -0.4, 3.3, 2.5, 2.5],
    [-1.8, 1.85, 0.5, 3.0, 2.3, 2.3],
    [7.0, -0.45, 0.1, 2.8, 1.75, 2.0],
  ];

  for (let i = 0; i < 8; i++) {
    const cloudGroup = new THREE.Group();
    const angle = (i / 8) * Math.PI * 2 + 0.24;
    const orbitRadius = 70 + (i % 3) * 14;
    const baseY = 25 + (i % 3) * 4.6;
    const scale = 1.62 + (i % 3) * 0.32;

    for (const [cx, cy, cz, sx, sy, sz] of cloudPuffParts) {
      const puff = new THREE.Mesh(sharedCloudPuffGeo, desertCloudMat);
      puff.position.set(cx, cy, cz);
      puff.scale.set(sx, sy, sz);
      cloudGroup.add(puff);
    }

    cloudGroup.scale.setScalar(scale);
    cloudGroup.position.set(Math.cos(angle) * orbitRadius, baseY, Math.sin(angle) * orbitRadius);
    cloudGroup.rotation.y = -angle + Math.PI / 2;
    ultraLowObjects.push(cloudGroup);
    root.add(cloudGroup);

    desertCloudRigs.push({
      group: cloudGroup,
      orbitRadius,
      angle,
      speed: 0.007 + (i % 3) * 0.0025,
      baseY,
      bobOffset: i * 1.15,
    });
  }

  // Stylized Low-Poly Desert Camel Caravans Strolling the Outer Dunes
  const camelTorsoGeo = new THREE.BoxGeometry(0.76, 0.72, 1.56);
  const camelHumpGeo = new THREE.DodecahedronGeometry(0.42, 0);
  const camelBlanketGeo = new THREE.BoxGeometry(0.84, 0.46, 0.88);
  const camelTrimGeo = new THREE.BoxGeometry(0.86, 0.08, 0.92);
  const camelLowerNeckGeo = new THREE.BoxGeometry(0.3, 0.74, 0.34);
  const camelUpperNeckGeo = new THREE.BoxGeometry(0.26, 0.68, 0.28);
  const camelHeadGeo = new THREE.BoxGeometry(0.28, 0.28, 0.56);
  const camelEarGeo = new THREE.BoxGeometry(0.08, 0.12, 0.08);
  const camelTailGeo = new THREE.BoxGeometry(0.08, 0.46, 0.08);
  const camelUpperLegGeo = new THREE.BoxGeometry(0.16, 0.58, 0.18);
  const camelLowerLegGeo = new THREE.BoxGeometry(0.12, 0.58, 0.14);
  const camelHoofGeo = new THREE.BoxGeometry(0.18, 0.09, 0.22);
  const camelContactShadowGeo = new THREE.PlaneGeometry(1.45, 2.45);
  const camelCastShadowGeo = new THREE.PlaneGeometry(1.75, 3.15);

  const buildLowPolyCamel = (
    scale: number,
    useBlueBlanket: boolean,
  ): { group: THREE.Group; legs: THREE.Group[]; neckGroup: THREE.Group } => {
    const group = new THREE.Group();

    const torso = new THREE.Mesh(camelTorsoGeo, camelFurMat);
    torso.position.set(0, 1.38, 0);
    torso.castShadow = !isSoftwareGl;
    torso.receiveShadow = !isSoftwareGl;
    group.add(torso);

    const hump = new THREE.Mesh(camelHumpGeo, camelDarkMat);
    hump.position.set(0, 1.88, -0.04);
    hump.scale.set(0.85, 1.05, 1.05);
    hump.castShadow = !isSoftwareGl;
    hump.receiveShadow = !isSoftwareGl;
    group.add(hump);

    const blanket = new THREE.Mesh(
      camelBlanketGeo,
      useBlueBlanket ? camelBlanketBlueMat : camelBlanketTealMat,
    );
    blanket.position.set(0, 1.5, -0.04);
    blanket.castShadow = !isSoftwareGl;
    group.add(blanket);

    const blanketTrim = new THREE.Mesh(camelTrimGeo, camelGoldTrimMat);
    blanketTrim.position.set(0, 1.28, -0.04);
    group.add(blanketTrim);

    const neckGroup = new THREE.Group();
    neckGroup.position.set(0, 1.48, 0.72);

    const lowerNeck = new THREE.Mesh(camelLowerNeckGeo, camelFurMat);
    lowerNeck.position.set(0, 0.12, 0.28);
    lowerNeck.rotation.x = 0.55;
    lowerNeck.castShadow = !isSoftwareGl;
    lowerNeck.receiveShadow = !isSoftwareGl;
    neckGroup.add(lowerNeck);

    const upperNeck = new THREE.Mesh(camelUpperNeckGeo, camelFurMat);
    upperNeck.position.set(0, 0.56, 0.52);
    upperNeck.rotation.x = -0.12;
    upperNeck.castShadow = !isSoftwareGl;
    upperNeck.receiveShadow = !isSoftwareGl;
    neckGroup.add(upperNeck);

    const head = new THREE.Mesh(camelHeadGeo, camelFurMat);
    head.position.set(0, 0.86, 0.72);
    head.castShadow = !isSoftwareGl;
    head.receiveShadow = !isSoftwareGl;
    neckGroup.add(head);

    for (const earX of [-0.14, 0.14]) {
      const ear = new THREE.Mesh(camelEarGeo, camelDarkMat);
      ear.position.set(earX, 1.02, 0.54);
      neckGroup.add(ear);
    }
    group.add(neckGroup);

    const tail = new THREE.Mesh(camelTailGeo, camelDarkMat);
    tail.position.set(0, 1.24, -0.82);
    tail.rotation.x = 0.25;
    tail.castShadow = !isSoftwareGl;
    group.add(tail);

    const legs: THREE.Group[] = [];
    const legPivots: Array<[number, number, number]> = [
      [0.26, 1.12, 0.56],
      [-0.26, 1.12, 0.56],
      [0.26, 1.12, -0.56],
      [-0.26, 1.12, -0.56],
    ];
    for (const [lx, ly, lz] of legPivots) {
      const legGroup = new THREE.Group();
      legGroup.position.set(lx, ly, lz);

      const upperLeg = new THREE.Mesh(camelUpperLegGeo, camelFurMat);
      upperLeg.position.set(0, -0.28, 0);
      upperLeg.castShadow = !isSoftwareGl;
      legGroup.add(upperLeg);

      const lowerLeg = new THREE.Mesh(camelLowerLegGeo, camelDarkMat);
      lowerLeg.position.set(0, -0.8, 0);
      lowerLeg.castShadow = !isSoftwareGl;
      legGroup.add(lowerLeg);

      const hoof = new THREE.Mesh(camelHoofGeo, camelDarkMat);
      hoof.position.set(0, -1.08, 0.02);
      hoof.castShadow = !isSoftwareGl;
      legGroup.add(hoof);

      group.add(legGroup);
      legs.push(legGroup);
    }

    // Tight contact shadow directly beneath the camel's body and hooves
    const contactShadow = new THREE.Mesh(camelContactShadowGeo, camelShadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.set(0, 0.08, 0.08);
    group.add(contactShadow);

    // Elongated sunlit cast shadow offset slightly to the side/rear on the dune
    const castShadow = new THREE.Mesh(camelCastShadowGeo, camelShadowMat);
    castShadow.rotation.x = -Math.PI / 2;
    castShadow.position.set(0.55, 0.07, -0.22);
    castShadow.rotation.z = 0.24;
    group.add(castShadow);

    group.scale.setScalar(scale);
    return { group, legs, neckGroup };
  };

  const camelSpawns: Array<{
    orbitRadius: number;
    angle: number;
    angularSpeed: number;
    direction: 1 | -1;
    scale: number;
    useBlueBlanket: boolean;
    phase: number;
  }> = [
    // Loose pair 1 — Northeast / East Fortress dunes (clockwise)
    { orbitRadius: 57, angle: 0.48, angularSpeed: 0.015, direction: 1, scale: 1.3, useBlueBlanket: true, phase: 0.0 },
    { orbitRadius: 60.5, angle: 0.34, angularSpeed: 0.015, direction: 1, scale: 1.18, useBlueBlanket: false, phase: 1.4 },

    // Solo wanderer — Southeast dunes (counter-clockwise, slightly farther out)
    { orbitRadius: 74, angle: 1.48, angularSpeed: 0.011, direction: -1, scale: 1.34, useBlueBlanket: false, phase: 2.3 },

    // Solo wanderer — South / Southwest dunes (clockwise)
    { orbitRadius: 63, angle: 2.52, angularSpeed: 0.014, direction: 1, scale: 1.24, useBlueBlanket: true, phase: 0.9 },

    // Loose pair 2 — West Triple-Bay Arch dunes (counter-clockwise)
    { orbitRadius: 66, angle: 3.68, angularSpeed: 0.013, direction: -1, scale: 1.28, useBlueBlanket: false, phase: 1.8 },
    { orbitRadius: 70.5, angle: 3.84, angularSpeed: 0.013, direction: -1, scale: 1.16, useBlueBlanket: true, phase: 3.1 },

    // Solo wanderer — Northwest high dunes (clockwise, silhouette on outer ridge)
    { orbitRadius: 82, angle: 4.82, angularSpeed: 0.01, direction: 1, scale: 1.36, useBlueBlanket: true, phase: 2.6 },

    // Solo wanderer — North / Northeast dunes (counter-clockwise)
    { orbitRadius: 60, angle: 5.65, angularSpeed: 0.014, direction: -1, scale: 1.2, useBlueBlanket: false, phase: 0.5 },
  ];

  for (const cfg of camelSpawns) {
    const { group, legs, neckGroup } = buildLowPolyCamel(cfg.scale, cfg.useBlueBlanket);
    group.position.set(
      cfg.orbitRadius * Math.cos(cfg.angle),
      sampleDuneHeight(cfg.orbitRadius, cfg.angle) - 0.04,
      cfg.orbitRadius * Math.sin(cfg.angle),
    );
    const nextA = cfg.angle + cfg.direction * 0.02;
    _camelNextTarget.set(
      cfg.orbitRadius * Math.cos(nextA),
      sampleDuneHeight(cfg.orbitRadius, nextA) - 0.04,
      cfg.orbitRadius * Math.sin(nextA),
    );
    group.lookAt(_camelNextTarget);
    ultraLowObjects.push(group);
    root.add(group);
    camelRigs.push({
      group,
      orbitRadius: cfg.orbitRadius,
      angle: cfg.angle,
      angularSpeed: cfg.angularSpeed,
      direction: cfg.direction,
      phase: cfg.phase,
      legs,
      neckGroup,
    });
  }

  // ---------------------------------------------------------------------------
  // 11. Night-Only Lighting & Atmospheric Props (nightGroup, hidden in Day Mode)
  // ---------------------------------------------------------------------------
  const nightGroup = new THREE.Group();
  nightGroup.name = 'sunken_oasis:night_props';
  nightGroup.visible = false;

  const warmHaloTex = createOasisGlowHaloTexture('warm');
  const cyanHaloTex = createOasisGlowHaloTexture('cyan');
  const canalUnderwaterGlowTex = createCanalUnderwaterGlowTexture();
  const flameOuterTex = createOasisFlameTexture('outer');
  const flameCoreTex = createOasisFlameTexture('core');
  const floodBeamTex = createOasisFloodBeamTexture();
  const lightPoolTex = createOasisLightPoolTexture();
  const cyanHazeTex = createCyanVerticalHazeTexture();
  ownedTextures.push(
    warmHaloTex,
    cyanHaloTex,
    canalUnderwaterGlowTex,
    flameOuterTex,
    flameCoreTex,
    floodBeamTex,
    lightPoolTex,
    cyanHazeTex,
  );

  // 11a. Center Cyan Mosaic Smooth Light-Haze & Ground Aura (renderOrder strictly below smoke clouds)
  const centerCyanHazeMat = new THREE.SpriteMaterial({
    map: cyanHazeTex,
    color: 0x52ebff,
    transparent: true,
    opacity: 0.17,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const centerCyanHazeSprite = new THREE.Sprite(centerCyanHazeMat);
  centerCyanHazeSprite.position.set(0, 1.25, 0);
  centerCyanHazeSprite.scale.set(4.8, 2.7, 1);
  centerCyanHazeSprite.renderOrder = 2;
  nightGroup.add(centerCyanHazeSprite);
  nightHighDetailObjects.push(centerCyanHazeSprite);

  const centerCyanDiscMat = new THREE.SpriteMaterial({
    map: cyanHaloTex,
    color: 0x38e8ff,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const centerCyanFloorGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(7.2, 7.2),
    new THREE.MeshBasicMaterial({
      map: cyanHaloTex,
      color: 0x38e8ff,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  centerCyanFloorGlow.rotation.x = -Math.PI / 2;
  centerCyanFloorGlow.position.set(0, 0.024, 0);
  centerCyanFloorGlow.renderOrder = 1;
  nightGroup.add(centerCyanFloorGlow);
  nightMedHighOnlyObjects.push(centerCyanFloorGlow);

  const centerMedallionSprite = new THREE.Sprite(centerCyanDiscMat);
  centerMedallionSprite.position.set(0, 0.42, 0);
  centerMedallionSprite.scale.set(4.0, 2.0, 1);
  centerMedallionSprite.renderOrder = 2;
  nightGroup.add(centerMedallionSprite);
  nightMedHighOnlyObjects.push(centerMedallionSprite);

  const centerCyanPointLight = new THREE.PointLight(0x38e8ff, 12, 18, 1.45);
  centerCyanPointLight.position.set(0, 3.6, 0);
  nightGroup.add(centerCyanPointLight);
  nightAccentLights.push(centerCyanPointLight);
  lowGraphicsKeepLights.add(centerCyanPointLight);
  nightLightBaseIntensities.set(centerCyanPointLight, 12);

  // 11a-2. Majestic Underwater Turquoise-Cyan Canal Glow Pools & Warm Canal-Edge Lanterns
  interface CanalGlowRig {
    mesh: THREE.Mesh;
    baseScale: number;
    phase: number;
  }
  const canalGlowRigs: CanalGlowRig[] = [];
  const canalGlowMats = [0, 1, 2].map(
    () =>
      new THREE.MeshBasicMaterial({
        map: canalUnderwaterGlowTex,
        color: 0x22f0ff,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
  );
  const canalSplashGlowMat = new THREE.MeshBasicMaterial({
    map: canalUnderwaterGlowTex,
    color: 0x38e8ff,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const sharedCanalGlowGeo = new THREE.PlaneGeometry(1, 1);

  const addCanalGlowPool = (
    x: number,
    z: number,
    size: number,
    phase: number,
    isSplash = false,
  ) => {
    const mat = isSplash ? canalSplashGlowMat : canalGlowMats[canalGlowRigs.length % canalGlowMats.length];
    const pool = new THREE.Mesh(sharedCanalGlowGeo, mat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(x, -1.336, z);
    pool.scale.set(size, size, 1);
    pool.renderOrder = 2;
    nightGroup.add(pool);
    if (!isSplash) {
      nightHighDetailObjects.push(pool);
    } else {
      nightMedHighOnlyObjects.push(pool);
    }
    canalGlowRigs.push({ mesh: pool, baseScale: size, phase });
  };

  // Bright splash glows directly at the base of the 3 waterfalls
  for (let w = 0; w < waterfallAngles.length; w++) {
    const wa = waterfallAngles[w];
    addCanalGlowPool(25.1 * Math.cos(wa), 25.1 * Math.sin(wa), 8.2, w * 1.4, true);
    addCanalGlowPool(22.9 * Math.cos(wa), 22.9 * Math.sin(wa), 6.0, w * 1.4 + 0.9, true);
  }

  // Luminous pools beneath all 4 stone bridges
  for (let b = 0; b < bridgeAngles.length; b++) {
    const ba = bridgeAngles[b];
    addCanalGlowPool(23.9 * Math.cos(ba), 23.9 * Math.sin(ba), 6.6, b * 1.15, true);
    addCanalGlowPool(22.0 * Math.cos(ba + 0.045), 22.0 * Math.sin(ba + 0.045), 4.6, b * 1.15 + 0.6);
    addCanalGlowPool(25.5 * Math.cos(ba - 0.045), 25.5 * Math.sin(ba - 0.045), 4.6, b * 1.15 + 1.2);
  }

  // Glows around stepping stone clusters & organically scattered along the canal stretches
  for (let i = 0; i < stonePositions.length; i += 3) {
    const st = stonePositions[i];
    addCanalGlowPool(st.x, st.z, 4.7 + (i % 3) * 0.45, i * 0.55);
  }
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2 + 0.14;
    if (waterfallAngles.some((wa) => angleDist(a, wa) < 0.16)) continue;
    const r = i % 2 === 0 ? 22.75 : 25.15;
    addCanalGlowPool(r * Math.cos(a), r * Math.sin(a), 5.0 + (i % 3) * 0.55, i * 0.72);
  }

  // Small warm golden canal-edge lanterns along the low inner stone rim (clear of crumbling ruins & bridges)
  const canalEdgeLanternAngles = [
    -0.14, 0.14,
    0.59, 0.98,
    1.42, 1.72,
    2.16, 2.55,
    2.98, 3.30,
    3.74, 4.12,
    4.56, 4.86,
    5.30, 5.69,
  ];
  const edgeBaseGeo = new THREE.CylinderGeometry(0.14, 0.18, 0.18, 6);
  const edgeCoreGeo = new THREE.CylinderGeometry(0.1, 0.085, 0.24, 6);
  const edgeCapGeo = new THREE.ConeGeometry(0.16, 0.12, 6);
  const edgeStoneMat = new THREE.MeshStandardMaterial({
    color: 0x5c576e,
    roughness: 0.86,
    metalness: 0.04,
    flatShading: true,
  });
  const edgeCoreMat = new THREE.MeshBasicMaterial({
    color: 0xffe38a,
    toneMapped: false,
  });
  const edgeHaloMat = new THREE.SpriteMaterial({
    map: warmHaloTex,
    color: 0xffcc68,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const edgeWaterReflectMat = new THREE.MeshBasicMaterial({
    map: lightPoolTex,
    color: 0xffca6a,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const edgeReflectGeo = new THREE.PlaneGeometry(2.9, 2.9);

  const edgeBaseInst = new THREE.InstancedMesh(edgeBaseGeo, edgeStoneMat, canalEdgeLanternAngles.length);
  const edgeCoreInst = new THREE.InstancedMesh(edgeCoreGeo, edgeCoreMat, canalEdgeLanternAngles.length);
  const edgeCapInst = new THREE.InstancedMesh(edgeCapGeo, edgeStoneMat, canalEdgeLanternAngles.length);

  for (let i = 0; i < canalEdgeLanternAngles.length; i++) {
    const a = canalEdgeLanternAngles[i];
    const rx = 20.76 * Math.cos(a);
    const rz = 20.76 * Math.sin(a);
    const curbTopY = 0.26;

    dummy.position.set(rx, curbTopY + 0.09, rz);
    dummy.rotation.set(0, -a, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    edgeBaseInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(rx, curbTopY + 0.3, rz);
    dummy.updateMatrix();
    edgeCoreInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(rx, curbTopY + 0.48, rz);
    dummy.updateMatrix();
    edgeCapInst.setMatrixAt(i, dummy.matrix);

    const halo = new THREE.Sprite(edgeHaloMat);
    halo.position.set(rx, curbTopY + 0.32, rz);
    halo.scale.set(1.55, 1.55, 1);
    halo.renderOrder = 4;
    nightGroup.add(halo);
    nightHighDetailObjects.push(halo);

    // Subtle warm golden reflection on the adjacent turquoise canal water
    const reflect = new THREE.Mesh(edgeReflectGeo, edgeWaterReflectMat);
    reflect.rotation.x = -Math.PI / 2;
    reflect.position.set(21.45 * Math.cos(a), -1.334, 21.45 * Math.sin(a));
    reflect.renderOrder = 2;
    nightGroup.add(reflect);
    nightHighDetailObjects.push(reflect);
  }
  edgeBaseInst.instanceMatrix.needsUpdate = true;
  edgeCoreInst.instanceMatrix.needsUpdate = true;
  edgeCapInst.instanceMatrix.needsUpdate = true;
  edgeBaseInst.computeBoundingSphere();
  edgeCoreInst.computeBoundingSphere();
  edgeCapInst.computeBoundingSphere();
  nightGroup.add(edgeBaseInst, edgeCoreInst, edgeCapInst);

  // 11b. Draped Warm Festival String Lights (Visible 3D Catenary Cords + InstancedMesh Bulbs + Halos)
  const cordTransforms: Array<{ mid: THREE.Vector3; dir: THREE.Vector3; len: number }> = [];
  const stringBulbGeo = new THREE.SphereGeometry(0.125, 8, 6);
  const stringBulbMat = new THREE.MeshBasicMaterial({
    color: 0xffd875,
    toneMapped: false,
  });
  const nightStringHaloEvenMat = new THREE.SpriteMaterial({
    map: warmHaloTex,
    color: 0xffd472,
    transparent: true,
    opacity: 0.76,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const nightStringHaloOddMat = new THREE.SpriteMaterial({
    map: warmHaloTex,
    color: 0xffe296,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const bulbTransforms: THREE.Vector3[] = [];
  const pillarBaseTransforms: THREE.Vector3[] = [];
  const pillarShaftTransforms: THREE.Vector3[] = [];
  const pillarFinialTransforms: THREE.Vector3[] = [];
  const shortPostTransforms: Array<{ pos: THREE.Vector3; h: number }> = [];

  const addCatenaryPoints = (pts: THREE.Vector3[]) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
      const delta = new THREE.Vector3().subVectors(b, a);
      const len = delta.length();
      if (len > 0.001) {
        cordTransforms.push({ mid, dir: delta.normalize(), len });
      }
    }
  };

  const addCatenaryArcString = (
    r: number,
    a0: number,
    a1: number,
    yEnd: number,
    sag: number,
    bulbCount: number,
    pillarMode: 'none' | 'shortFinial' | 'fullPillar' = 'none',
    anchorBaseY = 1.65,
  ) => {
    const steps = Math.max(12, bulbCount * 2);
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const a = a0 + (a1 - a0) * t;
      const y = yEnd - Math.sin(t * Math.PI) * sag;
      pts.push(new THREE.Vector3(r * Math.cos(a), y, r * Math.sin(a)));
    }
    addCatenaryPoints(pts);

    if (pillarMode === 'fullPillar') {
      for (const a of [a0, a1]) {
        const px = r * Math.cos(a);
        const pz = r * Math.sin(a);
        const h = yEnd - anchorBaseY;
        pillarBaseTransforms.push(new THREE.Vector3(px, anchorBaseY + 0.16, pz));
        pillarShaftTransforms.push(new THREE.Vector3(px, anchorBaseY + h * 0.5, pz));
        pillarFinialTransforms.push(new THREE.Vector3(px, yEnd + 0.06, pz));
      }
    } else if (pillarMode === 'shortFinial') {
      for (const a of [a0, a1]) {
        const h = Math.max(0.35, yEnd - anchorBaseY);
        shortPostTransforms.push({
          pos: new THREE.Vector3(r * Math.cos(a), anchorBaseY + h * 0.5, r * Math.sin(a)),
          h,
        });
      }
    }

    for (let b = 1; b <= bulbCount; b++) {
      const t = b / (bulbCount + 1);
      const a = a0 + (a1 - a0) * t;
      const y = yEnd - Math.sin(t * Math.PI) * sag - 0.095;
      bulbTransforms.push(new THREE.Vector3(r * Math.cos(a), y, r * Math.sin(a)));
    }
  };

  const addCatenaryLineString = (
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    sag: number,
    bulbCount: number,
  ) => {
    const steps = Math.max(10, bulbCount * 2);
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const p = new THREE.Vector3().lerpVectors(p0, p1, t);
      p.y -= Math.sin(t * Math.PI) * sag;
      pts.push(p);
    }
    addCatenaryPoints(pts);

    for (let b = 1; b <= bulbCount; b++) {
      const t = b / (bulbCount + 1);
      const p = new THREE.Vector3().lerpVectors(p0, p1, t);
      p.y -= Math.sin(t * Math.PI) * sag + 0.095;
      bulbTransforms.push(p);
    }
  };

  // String lights draped along inner cover walls & outer market walls anchored cleanly to pier caps
  for (let i = 0; i < SUNKEN_OASIS_ARCS.length; i++) {
    const arc = SUNKEN_OASIS_ARCS[i];
    const isOuter = arc.radius > 10;
    const pierTopY = arc.height + 0.22 + 0.14; // top of pier cap
    const yEnd = pierTopY + (isOuter ? 0.5 : 0.56);
    addCatenaryArcString(
      arc.radius,
      arc.startAngle,
      arc.endAngle,
      yEnd,
      isOuter ? 0.44 : 0.42,
      isOuter ? 7 : 6,
      'shortFinial',
      pierTopY - 0.04,
    );

    // Warm up the sandy mid-ring courtyard around inner cover walls
    if (!isOuter) {
      const midA = (arc.startAngle + arc.endAngle) * 0.5;
      const courtPoolPos = new THREE.Vector3(8.75 * Math.cos(midA), 0.022, 8.75 * Math.sin(midA));
      const courtPool = new THREE.Mesh(
        new THREE.PlaneGeometry(5.6, 5.6),
        new THREE.MeshBasicMaterial({
          map: lightPoolTex,
          color: 0xffcf7a,
          transparent: true,
          opacity: 0.16,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        }),
      );
      courtPool.rotation.x = -Math.PI / 2;
      courtPool.position.copy(courtPoolPos);
      courtPool.renderOrder = 2;
      nightGroup.add(courtPool);
      nightMedHighOnlyObjects.push(courtPool);

      const courtLight = new THREE.PointLight(0xffcf82, 8.2, 14.5, 1.45);
      courtLight.position.set(courtPoolPos.x, 2.45, courtPoolPos.z);
      nightGroup.add(courtLight);
      nightAccentLights.push(courtLight);
    }
  }

  // Outer perimeter string lights anchored cleanly onto stone pillars on the outer canal coping (clear of palms)
  for (const [aStart, aEnd] of outerWallArcs) {
    const span = aEnd - aStart;
    const subSpans = span > 1.15 ? 2 : 1;
    for (let s = 0; s < subSpans; s++) {
      const sa0 = aStart + 0.025 + (s / subSpans) * (span - 0.05);
      const sa1 = aStart + 0.025 + ((s + 1) / subSpans) * (span - 0.05);
      addCatenaryArcString(27.32, sa0, sa1, 3.92, 0.58, 6, 'fullPillar', 1.68);
    }
  }

  // String lights along the 2 Gateway Bridges (135° & 315°)
  const bridgeToWorld = (bridgeR: number, angleRad: number, lx: number, ly: number, lz: number): THREE.Vector3 => {
    const c = Math.cos(angleRad);
    const s = Math.sin(angleRad);
    return new THREE.Vector3(
      bridgeR * c + lx * c - lz * s,
      ly,
      bridgeR * s + lx * s + lz * c,
    );
  };
  for (const ga of [(3 * Math.PI) / 4, (7 * Math.PI) / 4]) {
    for (const sideZ of [-2.07, 2.07]) {
      const archShoulder = bridgeToWorld(23.9, ga, 0.85, 4.55, sideZ);
      const innerNewel = bridgeToWorld(23.9, ga, -1.62, 2.74, sideZ);
      const outerNewel = bridgeToWorld(23.9, ga, 4.02, 2.74, sideZ);
      addCatenaryLineString(innerNewel, archShoulder, 0.3, 4);
      addCatenaryLineString(archShoulder, outerNewel, 0.3, 4);
    }
  }

  // String lights anchored cleanly across the East Fortress Gatehouse (45°) & West Triple-Bay Arch (225°)
  const gateToWorld = (gateR: number, angleRad: number, lx: number, ly: number, lz: number): THREE.Vector3 => {
    const ry = -angleRad + Math.PI / 2;
    const v = new THREE.Vector3(lx, ly, lz).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry);
    v.x += gateR * Math.cos(angleRad);
    v.y += 1.6;
    v.z += gateR * Math.sin(angleRad);
    return v;
  };
  addCatenaryLineString(
    gateToWorld(31.8, Math.PI / 4, -5.2, 5.42, -1.52),
    gateToWorld(31.8, Math.PI / 4, 5.2, 5.42, -1.52),
    0.58,
    8,
  );
  addCatenaryLineString(
    gateToWorld(31.6, (5 * Math.PI) / 4, -4.4, 5.25, -0.92),
    gateToWorld(31.6, (5 * Math.PI) / 4, 4.4, 5.25, -0.92),
    0.48,
    7,
  );

  // Build visible 3D catenary cord segments
  const cordGeo = new THREE.CylinderGeometry(0.026, 0.026, 1, 5);
  const cordMat = new THREE.MeshStandardMaterial({
    color: 0x3b2d2a,
    roughness: 0.72,
    metalness: 0.15,
  });
  const cordsInst = new THREE.InstancedMesh(cordGeo, cordMat, cordTransforms.length);
  const upAxis = new THREE.Vector3(0, 1, 0);
  const tmpQuat = new THREE.Quaternion();
  for (let i = 0; i < cordTransforms.length; i++) {
    const c = cordTransforms[i];
    tmpQuat.setFromUnitVectors(upAxis, c.dir);
    dummy.position.copy(c.mid);
    dummy.quaternion.copy(tmpQuat);
    dummy.scale.set(1, c.len, 1);
    dummy.updateMatrix();
    cordsInst.setMatrixAt(i, dummy.matrix);
  }
  cordsInst.instanceMatrix.needsUpdate = true;
  cordsInst.computeBoundingSphere();
  nightGroup.add(cordsInst);
  nightMedHighOnlyObjects.push(cordsInst);
  dummy.quaternion.set(0, 0, 0, 1);

  // Build stone perimeter light pillars & pier finials
  const copingPillarStoneMat = new THREE.MeshStandardMaterial({
    color: 0x6b6f8c,
    roughness: 0.86,
    metalness: 0.04,
    flatShading: true,
  });
  const copingPillarBronzeMat = new THREE.MeshStandardMaterial({
    color: 0x3a2c2b,
    roughness: 0.55,
    metalness: 0.5,
  });

  if (pillarBaseTransforms.length > 0) {
    const pBaseGeo = new THREE.BoxGeometry(0.38, 0.32, 0.38);
    const pShaftGeo = new THREE.CylinderGeometry(0.11, 0.145, 2.24, 6);
    const pFinialGeo = new THREE.ConeGeometry(0.16, 0.2, 6);
    const pBaseInst = new THREE.InstancedMesh(pBaseGeo, copingPillarStoneMat, pillarBaseTransforms.length);
    const pShaftInst = new THREE.InstancedMesh(pShaftGeo, copingPillarStoneMat, pillarShaftTransforms.length);
    const pFinialInst = new THREE.InstancedMesh(pFinialGeo, copingPillarBronzeMat, pillarFinialTransforms.length);
    for (let i = 0; i < pillarBaseTransforms.length; i++) {
      dummy.position.copy(pillarBaseTransforms[i]);
      dummy.rotation.set(0, i * 0.4, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      pBaseInst.setMatrixAt(i, dummy.matrix);

      dummy.position.copy(pillarShaftTransforms[i]);
      dummy.updateMatrix();
      pShaftInst.setMatrixAt(i, dummy.matrix);

      dummy.position.copy(pillarFinialTransforms[i]);
      dummy.updateMatrix();
      pFinialInst.setMatrixAt(i, dummy.matrix);
    }
    pBaseInst.instanceMatrix.needsUpdate = true;
    pShaftInst.instanceMatrix.needsUpdate = true;
    pFinialInst.instanceMatrix.needsUpdate = true;
    pBaseInst.computeBoundingSphere();
    pShaftInst.computeBoundingSphere();
    pFinialInst.computeBoundingSphere();
    nightGroup.add(pBaseInst, pShaftInst, pFinialInst);
    nightMedHighOnlyObjects.push(pBaseInst, pShaftInst, pFinialInst);
  }

  if (shortPostTransforms.length > 0) {
    const sPostGeo = new THREE.CylinderGeometry(0.055, 0.075, 1, 6);
    const sPostInst = new THREE.InstancedMesh(sPostGeo, copingPillarBronzeMat, shortPostTransforms.length);
    for (let i = 0; i < shortPostTransforms.length; i++) {
      const sp = shortPostTransforms[i];
      dummy.position.copy(sp.pos);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, sp.h, 1);
      dummy.updateMatrix();
      sPostInst.setMatrixAt(i, dummy.matrix);
    }
    sPostInst.instanceMatrix.needsUpdate = true;
    sPostInst.computeBoundingSphere();
    nightGroup.add(sPostInst);
    nightMedHighOnlyObjects.push(sPostInst);
  }

  const stringBulbsInstanced = new THREE.InstancedMesh(
    stringBulbGeo,
    stringBulbMat,
    bulbTransforms.length,
  );
  for (let i = 0; i < bulbTransforms.length; i++) {
    const p = bulbTransforms[i];
    dummy.position.copy(p);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    stringBulbsInstanced.setMatrixAt(i, dummy.matrix);

    const halo = new THREE.Sprite(
      i % 2 === 0 ? nightStringHaloEvenMat : nightStringHaloOddMat,
    );
    halo.position.copy(p);
    halo.scale.set(1.12, 1.12, 1);
    halo.renderOrder = 4;
    nightGroup.add(halo);
    nightHighDetailObjects.push(halo);
  }
  stringBulbsInstanced.instanceMatrix.needsUpdate = true;
  stringBulbsInstanced.computeBoundingSphere();
  nightGroup.add(stringBulbsInstanced);

  // 11c. Glowing Market Canopy Lanterns (Front + Under-Canopy) & Archway Lanterns
  const lanternCoords: THREE.Vector3[] = [];
  for (const arc of SUNKEN_OASIS_ARCS) {
    if (arc.radius <= 10) continue;
    const midA = (arc.startAngle + arc.endAngle) * 0.5;
    const stallR = arc.radius - arc.thickness * 0.5 - 1.02;
    const ry = -midA + Math.PI / 2;
    const up = new THREE.Vector3(0, 1, 0);
    // Front corner lanterns
    for (const lx of [-1.14, 1.14]) {
      const p = new THREE.Vector3(lx, 1.84, -0.96).applyAxisAngle(up, ry);
      p.x += stallR * Math.cos(midA);
      p.z += stallR * Math.sin(midA);
      lanternCoords.push(p);
    }
    // Brighter under-canopy lanterns hanging directly beneath the green market canopy
    for (const lx of [-0.62, 0.62]) {
      const p = new THREE.Vector3(lx, 1.96, 0.04).applyAxisAngle(up, ry);
      p.x += stallR * Math.cos(midA);
      p.z += stallR * Math.sin(midA);
      lanternCoords.push(p);
    }

    // Soft additive warm golden ground light-pool decal directly underneath the green market canopy
    const stallPoolPos = new THREE.Vector3(0, 0.023, -0.15).applyAxisAngle(up, ry);
    stallPoolPos.x += stallR * Math.cos(midA);
    stallPoolPos.z += stallR * Math.sin(midA);
    const stallPool = new THREE.Mesh(
      new THREE.PlaneGeometry(6.4, 6.4),
      new THREE.MeshBasicMaterial({
        map: lightPoolTex,
        color: 0xffd278,
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    stallPool.rotation.x = -Math.PI / 2;
    stallPool.position.copy(stallPoolPos);
    stallPool.renderOrder = 2;
    nightGroup.add(stallPool);
    nightMedHighOnlyObjects.push(stallPool);

    const stallLight = new THREE.PointLight(0xffcf82, 12.5, 16.5, 1.45);
    stallLight.position.set(stallPoolPos.x, 1.92, stallPoolPos.z);
    nightGroup.add(stallLight);
    nightAccentLights.push(stallLight);
  }

  // Gateway Bridge portal arch lanterns (2) + East/West Gatehouse arch lanterns (4)
  lanternCoords.push(
    bridgeToWorld(23.9, (3 * Math.PI) / 4, 0.85, 3.88, 0),
    bridgeToWorld(23.9, (7 * Math.PI) / 4, 0.85, 3.88, 0),
    gateToWorld(31.8, Math.PI / 4, 0, 3.74, -0.55),
    gateToWorld(31.6, (5 * Math.PI) / 4, 0, 3.32, 0),
    gateToWorld(31.6, (5 * Math.PI) / 4, -4.2, 2.42, 0),
    gateToWorld(31.6, (5 * Math.PI) / 4, 4.2, 2.42, 0),
  );

  const lanternCapGeo = new THREE.CylinderGeometry(0.05, 0.15, 0.1, 6);
  const lanternCoreGeo = new THREE.CylinderGeometry(0.11, 0.085, 0.24, 6);
  const lanternCordGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.26, 4);
  const lanternMetalMat = new THREE.MeshStandardMaterial({
    color: 0x2c2329,
    roughness: 0.45,
    metalness: 0.65,
  });
  const lanternCoreMat = new THREE.MeshBasicMaterial({
    color: 0xffe89e,
    toneMapped: false,
  });
  const lanternHaloMat = new THREE.SpriteMaterial({
    map: warmHaloTex,
    color: 0xffd275,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const lanternCapsInst = new THREE.InstancedMesh(lanternCapGeo, lanternMetalMat, lanternCoords.length * 2);
  const lanternCoresInst = new THREE.InstancedMesh(lanternCoreGeo, lanternCoreMat, lanternCoords.length);
  const lanternCordsInst = new THREE.InstancedMesh(lanternCordGeo, lanternMetalMat, lanternCoords.length);

  for (let i = 0; i < lanternCoords.length; i++) {
    const p = lanternCoords[i];
    dummy.position.copy(p);
    dummy.rotation.set(0, (i * 0.4) % Math.PI, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    lanternCoresInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(p.x, p.y + 0.15, p.z);
    dummy.updateMatrix();
    lanternCapsInst.setMatrixAt(i * 2, dummy.matrix);

    dummy.position.set(p.x, p.y - 0.14, p.z);
    dummy.rotation.set(Math.PI, 0, 0);
    dummy.scale.set(0.78, 0.78, 0.78);
    dummy.updateMatrix();
    lanternCapsInst.setMatrixAt(i * 2 + 1, dummy.matrix);

    dummy.position.set(p.x, p.y + 0.28, p.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    lanternCordsInst.setMatrixAt(i, dummy.matrix);

    const halo = new THREE.Sprite(lanternHaloMat);
    halo.position.copy(p);
    halo.scale.set(2.35, 2.35, 1);
    halo.renderOrder = 4;
    nightGroup.add(halo);
    nightMedHighOnlyObjects.push(halo);
  }
  lanternCapsInst.instanceMatrix.needsUpdate = true;
  lanternCoresInst.instanceMatrix.needsUpdate = true;
  lanternCordsInst.instanceMatrix.needsUpdate = true;
  lanternCapsInst.computeBoundingSphere();
  lanternCoresInst.computeBoundingSphere();
  lanternCordsInst.computeBoundingSphere();
  nightGroup.add(lanternCapsInst, lanternCoresInst, lanternCordsInst);
  nightMedHighOnlyObjects.push(lanternCordsInst);

  // 11d. Stylized Low-Poly Stone Fire Braziers with Multi-Layered Flickering Flames
  interface BrazierRig {
    outerFlame: THREE.Sprite;
    midFlame: THREE.Sprite;
    coreFlame: THREE.Sprite;
    glowSprite: THREE.Sprite;
    pointLight?: THREE.PointLight;
    baseLightIntensity: number;
    baseX: number;
    baseY: number;
    baseZ: number;
    phase: number;
  }
  const brazierRigs: BrazierRig[] = [];
  const sharedBrazierLights: THREE.PointLight[] = [];

  const brazierSpecs: Array<{ pos: THREE.Vector3; withLight?: boolean; withPool?: boolean }> = [];
  // 6 braziers flanking the 3 Waterfalls (0°, 180°, 270°) on the outer canal coping
  for (const wfAngle of waterfallAngles) {
    for (const sideSign of [-1, 1]) {
      const a = wfAngle + sideSign * 0.125;
      brazierSpecs.push({
        pos: new THREE.Vector3(27.3 * Math.cos(a), 1.72, 27.3 * Math.sin(a)),
        withLight: true,
        withPool: true,
      });
    }
  }
  // 4 courtyard corner rim braziers flanking the 2 Causeway entrances (45° & 225°)
  for (const ca of [Math.PI / 4, (5 * Math.PI) / 4]) {
    for (const sideSign of [-1, 1]) {
      const a = ca + sideSign * 0.135;
      brazierSpecs.push({
        pos: new THREE.Vector3(20.68 * Math.cos(a), 0.26, 20.68 * Math.sin(a)),
        withLight: false,
        withPool: true,
      });
    }
  }
  // 4 gatehouse flanking braziers (East Fortress Gatehouse & West Arch)
  brazierSpecs.push(
    { pos: gateToWorld(31.8, Math.PI / 4, -3.35, 0.01, -2.35), withLight: false, withPool: true },
    { pos: gateToWorld(31.8, Math.PI / 4, 3.35, 0.01, -2.35), withLight: false, withPool: true },
    { pos: gateToWorld(31.6, (5 * Math.PI) / 4, -3.35, 0.01, -1.95), withLight: false, withPool: true },
    { pos: gateToWorld(31.6, (5 * Math.PI) / 4, 3.35, 0.01, -1.95), withLight: false, withPool: true },
  );

  const brazierPedestalGeo = new THREE.CylinderGeometry(0.32, 0.42, 0.56, 7);
  const brazierBowlGeo = new THREE.CylinderGeometry(0.5, 0.28, 0.34, 7);
  const brazierRimGeo = new THREE.CylinderGeometry(0.54, 0.54, 0.09, 7);
  const brazierEmberGeo = new THREE.CylinderGeometry(0.38, 0.28, 0.14, 7);

  const brazierStoneMat = new THREE.MeshStandardMaterial({
    color: 0x5d576e,
    roughness: 0.88,
    metalness: 0.04,
    flatShading: true,
  });
  const brazierIronMat = new THREE.MeshStandardMaterial({
    color: 0x2a2634,
    roughness: 0.55,
    metalness: 0.55,
    flatShading: true,
  });
  const brazierEmberMat = new THREE.MeshBasicMaterial({
    color: 0xff5a14,
    toneMapped: false,
  });
  const baseBrazierOuterFlameMat = new THREE.SpriteMaterial({
    map: flameOuterTex,
    color: 0xff8c2c,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const baseBrazierMidFlameMat = new THREE.SpriteMaterial({
    map: flameOuterTex,
    color: 0xffc648,
    transparent: true,
    opacity: 0.76,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const baseBrazierCoreFlameMat = new THREE.SpriteMaterial({
    map: flameCoreTex,
    color: 0xfff5cc,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const brazierGlowMat = new THREE.SpriteMaterial({
    map: warmHaloTex,
    color: 0xffa640,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const brazierPedInst = new THREE.InstancedMesh(brazierPedestalGeo, brazierStoneMat, brazierSpecs.length);
  const brazierBowlInst = new THREE.InstancedMesh(brazierBowlGeo, brazierStoneMat, brazierSpecs.length);
  const brazierRimInst = new THREE.InstancedMesh(brazierRimGeo, brazierIronMat, brazierSpecs.length);
  const brazierEmberInst = new THREE.InstancedMesh(brazierEmberGeo, brazierEmberMat, brazierSpecs.length);

  const brazierPoolMat = new THREE.MeshBasicMaterial({
    map: lightPoolTex,
    color: 0xffb454,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const brazierPoolGeo = new THREE.PlaneGeometry(4.4, 4.4);

  for (let i = 0; i < brazierSpecs.length; i++) {
    const spec = brazierSpecs[i];
    const { x, y, z } = spec.pos;

    dummy.position.set(x, y + 0.28, z);
    dummy.rotation.set(0, i * 0.45, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    brazierPedInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(x, y + 0.72, z);
    dummy.updateMatrix();
    brazierBowlInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(x, y + 0.88, z);
    dummy.updateMatrix();
    brazierRimInst.setMatrixAt(i, dummy.matrix);

    // Flat recessed glowing deep-orange ember bed seated inside the bowl
    dummy.position.set(x, y + 0.82, z);
    dummy.scale.set(1.0, 0.85, 1.0);
    dummy.updateMatrix();
    brazierEmberInst.setMatrixAt(i, dummy.matrix);

    // 3 overlapping translucent additive flame sprites
    const outerFlame = new THREE.Sprite(baseBrazierOuterFlameMat.clone());
    outerFlame.position.set(x, y + 1.24, z);
    outerFlame.scale.set(1.02, 1.28, 1);
    outerFlame.renderOrder = 4;
    nightGroup.add(outerFlame);
    nightMedHighOnlyObjects.push(outerFlame);

    const midFlame = new THREE.Sprite(baseBrazierMidFlameMat.clone());
    midFlame.position.set(x + 0.05, y + 1.18, z - 0.04);
    midFlame.scale.set(0.84, 1.1, 1);
    midFlame.renderOrder = 5;
    nightGroup.add(midFlame);
    nightHighDetailObjects.push(midFlame);

    const coreFlame = new THREE.Sprite(baseBrazierCoreFlameMat.clone());
    coreFlame.position.set(x, y + 1.08, z);
    coreFlame.scale.set(0.58, 0.82, 1);
    coreFlame.renderOrder = 5;
    nightGroup.add(coreFlame);
    nightHighDetailObjects.push(coreFlame);

    const glowSprite = new THREE.Sprite(brazierGlowMat);
    glowSprite.position.set(x, y + 1.15, z);
    glowSprite.scale.set(2.9, 2.9, 1);
    glowSprite.renderOrder = 3;
    nightGroup.add(glowSprite);
    nightHighDetailObjects.push(glowSprite);

    if (spec.withPool) {
      const pool = new THREE.Mesh(brazierPoolGeo, brazierPoolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(x, y + 0.025, z);
      pool.renderOrder = 2;
      nightGroup.add(pool);
      nightMedHighOnlyObjects.push(pool);
    }

    let pLight: THREE.PointLight | undefined;
    const baseLightIntensity = 11.5;
    if (spec.withLight) {
      pLight = new THREE.PointLight(0xffb456, baseLightIntensity, 16, 1.5);
      pLight.position.set(x, y + 1.45, z);
      nightGroup.add(pLight);
      nightAccentLights.push(pLight);
    }

    brazierRigs.push({
      outerFlame,
      midFlame,
      coreFlame,
      glowSprite,
      pointLight: pLight,
      baseLightIntensity,
      baseX: x,
      baseY: y + 1.18,
      baseZ: z,
      phase: i * 1.37,
    });
  }
  baseBrazierOuterFlameMat.dispose();
  baseBrazierMidFlameMat.dispose();
  baseBrazierCoreFlameMat.dispose();
  brazierPedInst.instanceMatrix.needsUpdate = true;
  brazierBowlInst.instanceMatrix.needsUpdate = true;
  brazierRimInst.instanceMatrix.needsUpdate = true;
  brazierEmberInst.instanceMatrix.needsUpdate = true;
  brazierPedInst.computeBoundingSphere();
  brazierBowlInst.computeBoundingSphere();
  brazierRimInst.computeBoundingSphere();
  brazierEmberInst.computeBoundingSphere();
  nightGroup.add(brazierPedInst, brazierBowlInst, brazierRimInst, brazierEmberInst);

  // 2 Symmetrical Shared PointLights centered between each gatehouse brazier pair
  const sharedBrazierLightPositions: THREE.Vector3[] = [
    gateToWorld(31.8, Math.PI / 4, 0, 1.85, -2.35),
    gateToWorld(31.6, (5 * Math.PI) / 4, 0, 1.85, -1.95),
  ];
  for (const pos of sharedBrazierLightPositions) {
    const sharedLight = new THREE.PointLight(0xffb456, 14, 21, 1.45);
    sharedLight.position.copy(pos);
    nightGroup.add(sharedLight);
    nightAccentLights.push(sharedLight);
    sharedBrazierLights.push(sharedLight);
  }

  // 11e. 4 Elevated Perimeter Floodlights with Soft Volumetric Light Cones & Ground Pools
  const pylonBaseGeo = new THREE.CylinderGeometry(0.65, 0.92, 1.2, 8);
  const pylonShaftGeo = new THREE.CylinderGeometry(0.32, 0.48, 9.6, 8);
  const pylonCapGeo = new THREE.BoxGeometry(1.75, 0.28, 0.72);
  const floodHousingGeo = new THREE.BoxGeometry(2.1, 1.05, 0.44);
  const floodBulbFaceGeo = new THREE.PlaneGeometry(1.72, 0.76);
  const oasisFloodBeamGeo = new THREE.CylinderGeometry(1.05, 7.4, 24.5, 24, 1, true);
  oasisFloodBeamGeo.translate(0, -12.25, 0);
  const oasisBeamDownAxis = new THREE.Vector3(0, -1, 0);

  const pylonStoneMat = new THREE.MeshStandardMaterial({
    color: 0x5c5b75,
    roughness: 0.88,
    metalness: 0.04,
    flatShading: true,
  });
  const floodLampMat = new THREE.MeshBasicMaterial({
    color: 0xfff3c4,
    toneMapped: false,
  });
  const floodConeMat = new THREE.MeshBasicMaterial({
    map: floodBeamTex,
    color: 0xffe4a8,
    transparent: true,
    opacity: 0.16,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
    toneMapped: false,
  });
  const floodHaloMat = new THREE.SpriteMaterial({
    map: warmHaloTex,
    color: 0xffd98a,
    transparent: true,
    opacity: 0.86,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const floodFloorPoolGeo = new THREE.PlaneGeometry(15.5, 15.5);
  const floodFloorPoolMat = new THREE.MeshBasicMaterial({
    map: lightPoolTex,
    color: 0xffd47a,
    transparent: true,
    opacity: 0.15,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const floodDegs = [66, 162, 244, 322];
  for (const deg of floodDegs) {
    const a = (deg * Math.PI) / 180;
    const towerR = 34.8;
    const tx = towerR * Math.cos(a);
    const tz = towerR * Math.sin(a);
    const baseY = 1.6;

    const pylon = new THREE.Group();
    pylon.position.set(tx, baseY, tz);
    pylon.rotation.y = Math.atan2(-tx, -tz);

    const pBase = new THREE.Mesh(pylonBaseGeo, pylonStoneMat);
    pBase.position.y = 0.6;
    pylon.add(pBase);

    const pShaft = new THREE.Mesh(pylonShaftGeo, pylonStoneMat);
    pShaft.position.y = 5.4;
    pylon.add(pShaft);

    const pCap = new THREE.Mesh(pylonCapGeo, brazierIronMat);
    pCap.position.set(0, 10.25, 0.12);
    pylon.add(pCap);

    const head = new THREE.Group();
    head.position.set(0, 10.75, 0.25);
    head.rotation.x = 0.48;

    const housing = new THREE.Mesh(floodHousingGeo, brazierIronMat);
    head.add(housing);

    const lampFace = new THREE.Mesh(floodBulbFaceGeo, floodLampMat);
    lampFace.position.z = 0.23;
    head.add(lampFace);

    const halo = new THREE.Sprite(floodHaloMat);
    halo.scale.set(7.6, 7.6, 1);
    halo.position.z = 0.4;
    halo.renderOrder = 5;
    head.add(halo);
    nightMedHighOnlyObjects.push(halo);

    pylon.add(head);
    nightGroup.add(pylon);

    // Aim volumetric cone inward toward courtyard ring (r = 12.2)
    const targetX = 12.2 * Math.cos(a);
    const targetZ = 12.2 * Math.sin(a);
    const lampWorldPos = new THREE.Vector3(
      tx - Math.cos(a) * 0.45,
      baseY + 10.65,
      tz - Math.sin(a) * 0.45,
    );
    const aimTarget = new THREE.Vector3(targetX, 0, targetZ);
    const beamDir = aimTarget.clone().sub(lampWorldPos).normalize();

    const beam = new THREE.Mesh(oasisFloodBeamGeo, floodConeMat);
    beam.position.copy(lampWorldPos);
    beam.quaternion.setFromUnitVectors(oasisBeamDownAxis, beamDir);
    beam.renderOrder = 4;
    beam.frustumCulled = false;
    nightGroup.add(beam);
    nightHighDetailObjects.push(beam);

    const floorPool = new THREE.Mesh(floodFloorPoolGeo, floodFloorPoolMat);
    floorPool.rotation.x = -Math.PI / 2;
    floorPool.position.set(targetX, 0.022, targetZ);
    floorPool.renderOrder = 2;
    nightGroup.add(floorPool);
    nightMedHighOnlyObjects.push(floorPool);
  }

  // 11f. High Overhead Perimeter String Lights Connecting Outer Floodlight Poles (360° Rim)
  interface RimRigNode {
    pos: THREE.Vector3;
    kind: 'flood' | 'archSpire' | 'cliffMast';
    baseY?: number;
  }
  const rimAnchorNodes: RimRigNode[] = [
    { pos: new THREE.Vector3(35.8 * Math.cos((12 * Math.PI) / 180), 11.15, 35.8 * Math.sin((12 * Math.PI) / 180)), kind: 'cliffMast', baseY: Math.max(1.6, sampleDuneHeight(35.8, (12 * Math.PI) / 180) - 0.06) },
    { pos: gateToWorld(31.8, Math.PI / 4, 0, 8.75, 0), kind: 'archSpire', baseY: 1.6 + 5.9 },
    { pos: new THREE.Vector3(34.8 * Math.cos((66 * Math.PI) / 180), 11.55, 34.8 * Math.sin((66 * Math.PI) / 180)), kind: 'flood' },
    { pos: new THREE.Vector3(36.2 * Math.cos((102 * Math.PI) / 180), 11.2, 36.2 * Math.sin((102 * Math.PI) / 180)), kind: 'cliffMast', baseY: Math.max(1.6, sampleDuneHeight(36.2, (102 * Math.PI) / 180) - 0.06) },
    { pos: new THREE.Vector3(35.6 * Math.cos((135 * Math.PI) / 180), 11.2, 35.6 * Math.sin((135 * Math.PI) / 180)), kind: 'cliffMast', baseY: Math.max(1.6, sampleDuneHeight(35.6, (135 * Math.PI) / 180) - 0.06) },
    { pos: new THREE.Vector3(34.8 * Math.cos((162 * Math.PI) / 180), 11.55, 34.8 * Math.sin((162 * Math.PI) / 180)), kind: 'flood' },
    { pos: new THREE.Vector3(36.2 * Math.cos((196 * Math.PI) / 180), 11.1, 36.2 * Math.sin((196 * Math.PI) / 180)), kind: 'cliffMast', baseY: Math.max(1.6, sampleDuneHeight(36.2, (196 * Math.PI) / 180) - 0.06) },
    { pos: gateToWorld(31.6, (5 * Math.PI) / 4, 0, 8.2, 0), kind: 'archSpire', baseY: 1.6 + 5.28 },
    { pos: new THREE.Vector3(34.8 * Math.cos((244 * Math.PI) / 180), 11.55, 34.8 * Math.sin((244 * Math.PI) / 180)), kind: 'flood' },
    { pos: new THREE.Vector3(36.2 * Math.cos((284 * Math.PI) / 180), 11.2, 36.2 * Math.sin((284 * Math.PI) / 180)), kind: 'cliffMast', baseY: Math.max(1.6, sampleDuneHeight(36.2, (284 * Math.PI) / 180) - 0.06) },
    { pos: new THREE.Vector3(34.8 * Math.cos((322 * Math.PI) / 180), 11.55, 34.8 * Math.sin((322 * Math.PI) / 180)), kind: 'flood' },
    { pos: new THREE.Vector3(35.8 * Math.cos((350 * Math.PI) / 180), 11.2, 35.8 * Math.sin((350 * Math.PI) / 180)), kind: 'cliffMast', baseY: Math.max(1.6, sampleDuneHeight(35.8, (350 * Math.PI) / 180) - 0.06) },
  ];

  // Physical anchor hardware: collar rings on floodlight poles, spires on archways, and slim rigging masts on cliff rim
  const floodCollarGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.22, 8);
  const archSpireShaftGeo = new THREE.CylinderGeometry(0.08, 0.14, 1, 6);
  const rimMastBaseGeo = new THREE.CylinderGeometry(0.48, 0.66, 0.9, 7);
  const rimMastShaftGeo = new THREE.CylinderGeometry(0.18, 0.3, 1, 7);
  const rimMastFinialGeo = new THREE.ConeGeometry(0.24, 0.34, 7);

  for (const node of rimAnchorNodes) {
    if (node.kind === 'flood') {
      const collar = new THREE.Mesh(floodCollarGeo, brazierIronMat);
      collar.position.copy(node.pos);
      nightGroup.add(collar);
      nightMedHighOnlyObjects.push(collar);
    } else if (node.kind === 'archSpire' && node.baseY !== undefined) {
      const h = Math.max(1.0, node.pos.y - node.baseY);
      const spire = new THREE.Mesh(archSpireShaftGeo, brazierIronMat);
      spire.position.set(node.pos.x, node.baseY + h * 0.5, node.pos.z);
      spire.scale.set(1, h, 1);
      nightGroup.add(spire);
      nightMedHighOnlyObjects.push(spire);

      const finial = new THREE.Mesh(rimMastFinialGeo, brazierIronMat);
      finial.position.set(node.pos.x, node.pos.y + 0.17, node.pos.z);
      nightGroup.add(finial);
      nightMedHighOnlyObjects.push(finial);
    } else if (node.kind === 'cliffMast' && node.baseY !== undefined) {
      const h = Math.max(2.0, node.pos.y - node.baseY);
      const base = new THREE.Mesh(rimMastBaseGeo, pylonStoneMat);
      base.position.set(node.pos.x, node.baseY + 0.45, node.pos.z);
      nightGroup.add(base);
      nightMedHighOnlyObjects.push(base);

      const shaft = new THREE.Mesh(rimMastShaftGeo, pylonStoneMat);
      shaft.position.set(node.pos.x, node.baseY + h * 0.5, node.pos.z);
      shaft.scale.set(1, h, 1);
      nightGroup.add(shaft);
      nightMedHighOnlyObjects.push(shaft);

      const collar = new THREE.Mesh(floodCollarGeo, brazierIronMat);
      collar.position.copy(node.pos);
      collar.scale.set(0.65, 0.9, 0.65);
      nightGroup.add(collar);
      nightMedHighOnlyObjects.push(collar);

      const finial = new THREE.Mesh(rimMastFinialGeo, brazierIronMat);
      finial.position.set(node.pos.x, node.pos.y + 0.24, node.pos.z);
      nightGroup.add(finial);
      nightMedHighOnlyObjects.push(finial);
    }
  }

  const overheadLineMat = new THREE.LineBasicMaterial({ color: 0x262a3d });
  const overheadBulbs: THREE.Vector3[] = [];
  const overheadCordTransforms: Array<{ mid: THREE.Vector3; dir: THREE.Vector3; len: number }> = [];
  for (let i = 0; i < rimAnchorNodes.length; i++) {
    const p0 = rimAnchorNodes[i].pos;
    const p1 = rimAnchorNodes[(i + 1) % rimAnchorNodes.length].pos;
    const dist = p0.distanceTo(p1);
    const sag = Math.min(1.25, Math.max(0.68, dist * 0.052));
    const bulbCount = Math.max(7, Math.min(11, Math.round(dist / 2.2)));
    const steps = bulbCount * 2;
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const pt = new THREE.Vector3().lerpVectors(p0, p1, t);
      pt.y -= Math.sin(t * Math.PI) * sag;
      pts.push(pt);
    }
    const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
    const overheadLine = new THREE.Line(lineGeo, overheadLineMat);
    nightGroup.add(overheadLine);
    nightMedHighOnlyObjects.push(overheadLine);

    for (let s = 0; s < pts.length - 1; s++) {
      const delta = new THREE.Vector3().subVectors(pts[s + 1], pts[s]);
      const len = delta.length();
      if (len > 0.001) {
        overheadCordTransforms.push({
          mid: new THREE.Vector3().addVectors(pts[s], pts[s + 1]).multiplyScalar(0.5),
          dir: delta.divideScalar(len),
          len,
        });
      }
    }

    for (let b = 1; b <= bulbCount; b++) {
      const t = b / (bulbCount + 1);
      const pt = new THREE.Vector3().lerpVectors(p0, p1, t);
      pt.y -= Math.sin(t * Math.PI) * sag + 0.12;
      overheadBulbs.push(pt);
    }
  }

  const overheadBulbGeo = new THREE.SphereGeometry(0.165, 8, 6);
  const overheadBulbsInst = new THREE.InstancedMesh(
    overheadBulbGeo,
    stringBulbMat,
    overheadBulbs.length,
  );
  for (let i = 0; i < overheadBulbs.length; i++) {
    const p = overheadBulbs[i];
    dummy.position.copy(p);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    overheadBulbsInst.setMatrixAt(i, dummy.matrix);

    const halo = new THREE.Sprite(
      i % 2 === 0 ? nightStringHaloEvenMat : nightStringHaloOddMat,
    );
    halo.position.copy(p);
    halo.scale.set(1.75, 1.75, 1);
    halo.renderOrder = 4;
    nightGroup.add(halo);
    nightHighDetailObjects.push(halo);
  }
  overheadBulbsInst.instanceMatrix.needsUpdate = true;
  overheadBulbsInst.computeBoundingSphere();
  nightGroup.add(overheadBulbsInst);

  // Ultra-cheap 1-draw-call merged cable mesh (4-sided unlit tubes) connecting lower & overhead bulbs in Low mode
  let lowStringCablesMesh: THREE.Mesh | null = null;
  {
    const baseCableSeg = new THREE.CylinderGeometry(0.032, 0.032, 1, 4, 1, true).toNonIndexed();
    for (const key of Object.keys(baseCableSeg.attributes)) {
      if (key !== 'position') baseCableSeg.deleteAttribute(key);
    }
    const cableGeos: THREE.BufferGeometry[] = [];
    const cableScale = new THREE.Vector3();
    const cableMat4 = new THREE.Matrix4();

    const appendCableList = (
      list: Array<{ mid: THREE.Vector3; dir: THREE.Vector3; len: number }>,
      thicknessScale: number,
    ) => {
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        tmpQuat.setFromUnitVectors(upAxis, c.dir);
        cableScale.set(thicknessScale, c.len, thicknessScale);
        cableMat4.compose(c.mid, tmpQuat, cableScale);
        const g = baseCableSeg.clone();
        g.applyMatrix4(cableMat4);
        cableGeos.push(g);
      }
    };
    appendCableList(cordTransforms, 1.0);
    appendCableList(overheadCordTransforms, 1.35);
    baseCableSeg.dispose();

    if (cableGeos.length > 0) {
      const mergedCableGeo = mergeGeometries(cableGeos, false);
      for (const g of cableGeos) g.dispose();
      if (mergedCableGeo) {
        const lowCableMat = new THREE.MeshBasicMaterial({ color: 0x2b242c });
        lowStringCablesMesh = new THREE.Mesh(mergedCableGeo, lowCableMat);
        lowStringCablesMesh.castShadow = false;
        lowStringCablesMesh.receiveShadow = false;
        lowStringCablesMesh.matrixAutoUpdate = false;
        lowStringCablesMesh.visible = false;
        nightGroup.add(lowStringCablesMesh);
      }
    }
  }

  // 11g. Subtle Outer Cliff & Palm Rim Warmth (Sparse Cliff-Edge Lantern/Torch Accents)
  const cliffAccentPlacements: Array<{ deg: number; r: number; yOffset: number }> = [
    { deg: 20, r: 37.5, yOffset: 0 },
    { deg: 70, r: 37.6, yOffset: 0 },
    { deg: 108, r: 37.4, yOffset: 0 },
    { deg: 128, r: 45.8, yOffset: 0.3 },
    { deg: 152, r: 37.6, yOffset: 0 },
    { deg: 184, r: 37.5, yOffset: 0 },
    { deg: 204, r: 37.8, yOffset: 0 },
    { deg: 248, r: 37.4, yOffset: 0 },
    { deg: 282, r: 46.2, yOffset: 0.35 },
    { deg: 294, r: 37.6, yOffset: 0 },
    { deg: 338, r: 37.5, yOffset: 0 },
    { deg: 354, r: 37.4, yOffset: 0 },
  ];
  const cliffPostGeo = new THREE.CylinderGeometry(0.14, 0.22, 1.15, 6);
  const cliffCoreGeo = new THREE.CylinderGeometry(0.12, 0.1, 0.32, 6);
  const cliffCapGeo = new THREE.ConeGeometry(0.22, 0.16, 6);
  const cliffCoreMat = new THREE.MeshBasicMaterial({
    color: 0xffd676,
    toneMapped: false,
  });
  const cliffRimHaloMat = new THREE.SpriteMaterial({
    map: warmHaloTex,
    color: 0xffb854,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const cliffPostInst = new THREE.InstancedMesh(cliffPostGeo, brazierStoneMat, cliffAccentPlacements.length);
  const cliffCoreInst = new THREE.InstancedMesh(cliffCoreGeo, cliffCoreMat, cliffAccentPlacements.length);
  const cliffCapInst = new THREE.InstancedMesh(cliffCapGeo, brazierIronMat, cliffAccentPlacements.length);

  for (let i = 0; i < cliffAccentPlacements.length; i++) {
    const spec = cliffAccentPlacements[i];
    const a = (spec.deg * Math.PI) / 180;
    const cx = spec.r * Math.cos(a);
    const cz = spec.r * Math.sin(a);
    const groundY = sampleDuneHeight(spec.r, a) + spec.yOffset - 0.08;

    dummy.position.set(cx, groundY + 0.56, cz);
    dummy.rotation.set(0, -a, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    cliffPostInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(cx, groundY + 1.28, cz);
    dummy.updateMatrix();
    cliffCoreInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(cx, groundY + 1.5, cz);
    dummy.updateMatrix();
    cliffCapInst.setMatrixAt(i, dummy.matrix);

    const rimHalo = new THREE.Sprite(cliffRimHaloMat);
    rimHalo.position.set(cx, groundY + 1.32, cz);
    rimHalo.scale.set(4.5, 4.5, 1);
    rimHalo.renderOrder = 3;
    nightGroup.add(rimHalo);
    nightHighDetailObjects.push(rimHalo);
  }
  cliffPostInst.instanceMatrix.needsUpdate = true;
  cliffCoreInst.instanceMatrix.needsUpdate = true;
  cliffCapInst.instanceMatrix.needsUpdate = true;
  cliffPostInst.computeBoundingSphere();
  cliffCoreInst.computeBoundingSphere();
  cliffCapInst.computeBoundingSphere();
  nightGroup.add(cliffPostInst, cliffCoreInst, cliffCapInst);

  // 4 warm golden courtyard/bridge PointLights (#ffcf82) + pools
  for (const a of bridgeAngles) {
    const px = 21.8 * Math.cos(a);
    const pz = 21.8 * Math.sin(a);
    const pLight = new THREE.PointLight(0xffcf82, 8.5, 22, 1.5);
    pLight.position.set(px, 3.6, pz);
    nightGroup.add(pLight);
    nightAccentLights.push(pLight);
    lowGraphicsKeepLights.add(pLight);
    nightLightBaseIntensities.set(pLight, 8.5);

    const bridgePool = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 5.6),
      brazierPoolMat,
    );
    bridgePool.rotation.x = -Math.PI / 2;
    bridgePool.position.set(19.2 * Math.cos(a), 0.021, 19.2 * Math.sin(a));
    bridgePool.renderOrder = 2;
    nightGroup.add(bridgePool);
    nightMedHighOnlyObjects.push(bridgePool);
  }

  // 11h. Night-Only Festive Camel Neck-Light Collars (Zero PointLight Cost)
  const camelNeckLightGroups: THREE.Group[] = [];
  let camelNeckHaloGoldMat: THREE.SpriteMaterial | null = null;
  let camelNeckHaloWhiteMat: THREE.SpriteMaterial | null = null;
  let camelNeckHaloCyanMat: THREE.SpriteMaterial | null = null;

  if (ENABLE_CAMEL_NECK_LIGHTS) {
    const collarCordGeo = new THREE.TorusGeometry(0.214, 0.014, 5, 16);
    const collarCordMat = new THREE.MeshStandardMaterial({
      color: 0x261d1c,
      roughness: 0.82,
      metalness: 0.1,
    });
    const collarBulbGeo = new THREE.SphereGeometry(0.05, 6, 5);
    const collarBulbGoldMat = new THREE.MeshBasicMaterial({
      color: 0xffd875,
      toneMapped: false,
    });
    const collarBulbWhiteMat = new THREE.MeshBasicMaterial({
      color: 0xfff3cc,
      toneMapped: false,
    });
    const collarBulbCyanMat = new THREE.MeshBasicMaterial({
      color: 0x6ef3ff,
      toneMapped: false,
    });

    camelNeckHaloGoldMat = new THREE.SpriteMaterial({
      map: warmHaloTex,
      color: 0xffd875,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    camelNeckHaloWhiteMat = new THREE.SpriteMaterial({
      map: warmHaloTex,
      color: 0xfff0c4,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    camelNeckHaloCyanMat = new THREE.SpriteMaterial({
      map: cyanHaloTex,
      color: 0x5ef2ff,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const collarBulbCount = 10;
    for (let cIdx = 0; cIdx < camelRigs.length; cIdx++) {
      const neckGroup = camelRigs[cIdx].neckGroup;
      const collarGroup = new THREE.Group();
      collarGroup.name = `camel_neck_lights_${cIdx}`;
      collarGroup.position.set(0, 0.36, 0.46);
      collarGroup.rotation.x = 0.16;
      collarGroup.visible = false;

      const cordRing = new THREE.Mesh(collarCordGeo, collarCordMat);
      cordRing.rotation.x = Math.PI / 2 + 0.09;
      collarGroup.add(cordRing);

      for (let b = 0; b < collarBulbCount; b++) {
        const theta = (b / collarBulbCount) * Math.PI * 2;
        const bx = Math.cos(theta) * 0.22;
        const bz = Math.sin(theta) * 0.22;
        const by = -Math.sin(theta) * 0.019;

        const isCyan = b % 5 === 3;
        const isWhite = b % 5 === 1;
        const bulbMat = isCyan
          ? collarBulbCyanMat
          : isWhite
            ? collarBulbWhiteMat
            : collarBulbGoldMat;
        const haloMat = isCyan
          ? camelNeckHaloCyanMat
          : isWhite
            ? camelNeckHaloWhiteMat
            : camelNeckHaloGoldMat;

        const bulb = new THREE.Mesh(collarBulbGeo, bulbMat);
        bulb.position.set(bx, by, bz);
        collarGroup.add(bulb);

        const halo = new THREE.Sprite(haloMat);
        halo.position.set(bx, by, bz);
        halo.scale.set(0.36, 0.36, 1);
        halo.renderOrder = 4;
        collarGroup.add(halo);
      }

      neckGroup.add(collarGroup);
      camelNeckLightGroups.push(collarGroup);
    }
  }

  root.add(nightGroup);

  // ---------------------------------------------------------------------------
  // 11i. Low-Tier Merged Backdrop Geometry (canyon mesas, cliff buttresses & 16 palm trees)
  // Collapses ~544 individual draw calls into ~10 merged meshes strictly for Low mode.
  // ---------------------------------------------------------------------------
  root.updateMatrixWorld(true);

  const normalizeGeoForMerge = (
    src: THREE.BufferGeometry,
    worldMatrix: THREE.Matrix4,
  ): THREE.BufferGeometry => {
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
  lowBackdropGroup.name = 'sunken_oasis:low_backdrop';
  lowBackdropGroup.visible = false;

  const backdropBuckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const collectForBackdrop = (container: THREE.Object3D): void => {
    container.traverse((obj) => {
      if (obj.name === 'sunken_oasis:palm_contact') return;
      if (!(obj instanceof THREE.Mesh) || obj instanceof THREE.InstancedMesh) return;
      if (Array.isArray(obj.material)) return;
      const list = backdropBuckets.get(obj.material) ?? [];
      list.push(normalizeGeoForMerge(obj.geometry, obj.matrixWorld));
      backdropBuckets.set(obj.material, list);
    });
  };
  for (const obj of lowMergeMesasAndCliffs) collectForBackdrop(obj);
  for (const palm of lowMergePalms) collectForBackdrop(palm);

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

  // ---------------------------------------------------------------------------
  // 12. Lifecycle Methods (setNightMode, setLowGraphics, update, dispose)
  // ---------------------------------------------------------------------------
  const stdToLambert = new Map<THREE.MeshStandardMaterial, THREE.MeshLambertMaterial>();
  const lambertToStd = new Map<THREE.MeshLambertMaterial, THREE.MeshStandardMaterial>();
  let waterLambertMat: THREE.MeshLambertMaterial | null = null;
  let waterfallLambertMat: THREE.MeshLambertMaterial | null = null;
  let mosaicLambertMat: THREE.MeshLambertMaterial | null = null;
  let miniMosaicLambertMat: THREE.MeshLambertMaterial | null = null;
  let canopyLambertMat: THREE.MeshLambertMaterial | null = null;
  let turquoiseLambertMat: THREE.MeshLambertMaterial | null = null;
  let duneTerrainLambertMat: THREE.MeshLambertMaterial | null = null;
  let trunkLambertMat: THREE.MeshLambertMaterial | null = null;
  let trunkDarkLambertMat: THREE.MeshLambertMaterial | null = null;

  const ensureLambertMaterials = (): void => {
    if (stdToLambert.size > 0) return;

    const registerLambert = (
      std: THREE.MeshStandardMaterial,
      opts: {
        untextured?: boolean;
        opaque?: boolean;
        colorHex?: number;
        side?: THREE.Side;
        vertexColors?: boolean;
      } = {},
    ): THREE.MeshLambertMaterial => {
      const lam = new THREE.MeshLambertMaterial({
        color: opts.colorHex !== undefined ? opts.colorHex : std.color,
        map: opts.untextured ? null : std.map,
        emissive: opts.opaque ? new THREE.Color(0x000000) : std.emissive,
        emissiveMap: opts.untextured ? null : std.emissiveMap,
        emissiveIntensity: opts.opaque ? 0 : std.emissiveIntensity,
        transparent: opts.opaque ? false : std.transparent,
        opacity: opts.opaque ? 1.0 : std.opacity,
        depthWrite: opts.opaque ? true : std.depthWrite,
        side: opts.side ?? std.side,
        flatShading: std.flatShading,
        vertexColors: opts.vertexColors ?? std.vertexColors,
        polygonOffset: std.polygonOffset,
        polygonOffsetFactor: std.polygonOffsetFactor,
        polygonOffsetUnits: std.polygonOffsetUnits,
      });
      stdToLambert.set(std, lam);
      lambertToStd.set(lam, std);
      return lam;
    };

    registerLambert(floorMat);
    registerLambert(terraceSandMat);
    registerLambert(paverMat);
    registerLambert(masonryTrimMat);
    registerLambert(masonryPlainMat);
    registerLambert(ruinStoneMat);
    registerLambert(stepPaverMat);
    registerLambert(stairStepMat);
    registerLambert(capStoneMat);
    registerLambert(darkWoodMat);
    registerLambert(wetStoneMat);
    turquoiseLambertMat = registerLambert(turquoiseTrimMat);
    canopyLambertMat = registerLambert(canopyMat);
    mosaicLambertMat = registerLambert(mosaicMat);
    miniMosaicLambertMat = registerLambert(miniMosaicMat);

    // Horizon dunes, canyon mesas/cliffs, palm trees, and Low-Night fixture stone/iron
    duneTerrainLambertMat = registerLambert(duneTerrainMat, { vertexColors: true });
    for (const mm of mesaMats) registerLambert(mm);
    trunkLambertMat = registerLambert(trunkMat);
    trunkDarkLambertMat = registerLambert(trunkDarkMat);
    registerLambert(frondMatA);
    registerLambert(frondMatB);
    registerLambert(agaveMat);
    registerLambert(coconutMat);
    registerLambert(edgeStoneMat);
    registerLambert(brazierStoneMat);
    registerLambert(brazierIronMat);
    registerLambert(pylonStoneMat);

    waterLambertMat = registerLambert(waterMat, {
      untextured: true,
      opaque: true,
      colorHex: 0x3ecad6,
    });
    waterfallLambertMat = registerLambert(waterfallMat, {
      untextured: true,
      opaque: true,
      colorHex: 0x8de8f2,
      side: THREE.DoubleSide,
    });
  };

  const syncLambertNightState = (): void => {
    if (stdToLambert.size === 0) return;
    for (const [std, lam] of stdToLambert.entries()) {
      if (lam === waterLambertMat) {
        lam.color.setHex(isNightMode ? 0x168e9e : 0x3ecad6);
        lam.emissive.setHex(isNightMode ? 0x0d5d6b : 0x000000);
        lam.emissiveIntensity = isNightMode ? 0.55 : 0;
        continue;
      }
      if (lam === waterfallLambertMat) {
        lam.color.setHex(isNightMode ? 0x26b2c6 : 0x8de8f2);
        lam.emissive.setHex(isNightMode ? 0x126d7c : 0x000000);
        lam.emissiveIntensity = isNightMode ? 0.48 : 0;
        continue;
      }
      if (lam === duneTerrainLambertMat) {
        // Lift Night-mode horizon dunes slightly under Lambert so silhouettes read clearly
        lam.color.setHex(isNightMode ? 0x5a658e : 0xffffff);
        continue;
      }
      lam.color.copy(std.color);
      if (lam === mosaicLambertMat || lam === miniMosaicLambertMat) {
        lam.emissive.copy(std.emissive);
        lam.emissiveIntensity = isNightMode ? std.emissiveIntensity * 0.78 : 0;
      } else if (
        lam === canopyLambertMat ||
        lam === turquoiseLambertMat ||
        lam === trunkLambertMat ||
        lam === trunkDarkLambertMat
      ) {
        lam.emissive.copy(std.emissive);
        lam.emissiveIntensity = std.emissiveIntensity;
      }
    }
  };

  const applyNightLights = (): void => {
    const isUltraLow = graphicsTier === 'low';
    for (let i = 0; i < nightAccentLights.length; i++) {
      const light = nightAccentLights[i];
      const isKept = !isUltraLow && (!lowGraphics || lowGraphicsKeepLights.has(light));
      light.visible = isNightMode && isKept;
      if (isKept) {
        const baseIntensity = nightLightBaseIntensities.get(light);
        if (baseIntensity !== undefined) {
          light.intensity = lowGraphics ? baseIntensity * 1.25 : baseIntensity;
        }
      }
    }
  };

  const syncNightGraphicsState = (): void => {
    const isUltraLow = graphicsTier === 'low';
    nightGroup.visible = isNightMode;
    for (let i = 0; i < nightHighDetailObjects.length; i++) {
      nightHighDetailObjects[i].visible = !lowGraphics;
    }
    for (let i = 0; i < nightMedHighOnlyObjects.length; i++) {
      nightMedHighOnlyObjects[i].visible = !isUltraLow;
    }
    if (lowStringCablesMesh) {
      lowStringCablesMesh.visible = isUltraLow;
    }
    if (ENABLE_CAMEL_NECK_LIGHTS) {
      for (let i = 0; i < camelNeckLightGroups.length; i++) {
        camelNeckLightGroups[i].visible = isNightMode && !lowGraphics && !isUltraLow;
      }
    }
    applyNightLights();
  };

  const setGraphicsTier = (tier: GraphicsQuality): void => {
    const prevTier = graphicsTier;
    graphicsTier = tier;
    const isLow = tier === 'low';
    lowGraphics = tier !== 'high';

    for (let i = 0; i < lowDetailObjects.length; i++) {
      lowDetailObjects[i].visible = !lowGraphics;
    }
    for (let i = 0; i < ultraLowObjects.length; i++) {
      ultraLowObjects[i].visible = !isLow;
    }
    lowBackdropGroup.visible = isLow;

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

    syncNightGraphicsState();

    waterMat.depthWrite = !lowGraphics;
    waterfallMat.depthWrite = !lowGraphics;
    foamMat.depthWrite = !lowGraphics;
    waterMat.needsUpdate = true;
    waterfallMat.needsUpdate = true;
    foamMat.needsUpdate = true;
  };

  const setLowGraphics = (enabled: boolean): void => {
    setGraphicsTier(enabled ? 'medium' : 'high');
  };

  const setNightMode = (enabled: boolean): void => {
    isNightMode = enabled;
    syncNightGraphicsState();

    if (enabled) {
      // Cool moonlit sand-slate courtyard & dunes
      floorMat.color.setHex(0x6e7898);
      terraceSandMat.color.setHex(0x5e6886);
      duneTerrainMat.color.setHex(0x464f70);

      // Deep moonlit slate-sandstone walls, ruins, bridges & cliffs
      paverMat.color.setHex(0x7c84a2);
      masonryTrimMat.color.setHex(0x7e85a2);
      masonryPlainMat.color.setHex(0x7c83a0);
      ruinStoneMat.color.setHex(0x7b829e);
      stepPaverMat.color.setHex(0x6e7590);
      stairStepMat.color.setHex(0x6e7590);
      capStoneMat.color.setHex(0x737a96);
      mosaicTrimMat.color.setHex(0x757f9c);
      wetStoneMat.color.setHex(0x545d78);

      // Deep cool midnight-oasis foliage & palms
      frondMatA.color.setHex(0x1b4737);
      frondMatB.color.setHex(0x235842);
      agaveMat.color.setHex(0x20523f);
      cactusMat.color.setHex(0x224e3c);
      reedMat.color.setHex(0x204a3a);
      grassBladeMat.color.setHex(0x414c54);
      trunkMat.color.setHex(0x6b5d56);
      trunkMat.emissiveIntensity = 0;
      trunkDarkMat.color.setHex(0x5c4f49);
      trunkDarkMat.emissiveIntensity = 0;
      coconutMat.color.setHex(0x362a28);

      // Cool moonlit slate-canyon mesas & props
      mesaMats[0].color.setHex(0x524c66);
      mesaMats[1].color.setHex(0x47425c);
      mesaMats[2].color.setHex(0x5d5773);
      mesaMats[3].color.setHex(0x3d3952);
      canopyMat.color.setHex(0x417a72);
      canopyMat.emissive.setHex(0x3a5236);
      canopyMat.emissiveIntensity = 0.16;
      darkWoodMat.color.setHex(0x4a3836);
      crateSlatMat.color.setHex(0x5e4842);
      clayTerracottaMat.color.setHex(0x6e4a49);
      clayDarkMat.color.setHex(0x5a3c3c);
      blueBannerMat.color.setHex(0x4c6088);
      tealBannerMat.color.setHex(0x457c84);

      // Dial back outer stone wall trim so glowing turquoise water & underwater lights carry the cyan glow
      turquoiseTrimMat.color.setHex(0x3b6c75);
      turquoiseTrimMat.emissive.setHex(0x0b2a30);
      turquoiseTrimMat.emissiveIntensity = 0.08;
      canalBedMat.color.setHex(0x78e8f5);
      canalBedMat.emissive.setHex(0x0b5b6b);
      canalBedMat.emissiveIntensity = 0.42;
      waterMat.color.setHex(0x38e8dc);
      waterMat.emissive.setHex(0x16c8d8);
      waterMat.emissiveIntensity = 0.92;
      waterfallMat.color.setHex(0x9ff7ff);
      waterfallMat.emissive.setHex(0x22d8ec);
      waterfallMat.emissiveIntensity = 0.88;
      waterfallFoamOverlayMat.emissive.setHex(0x9af6ff);
      waterfallFoamOverlayMat.emissiveIntensity = 0.64;
      splashRippleMat.emissive.setHex(0x7ef2ff);
      splashRippleMat.emissiveIntensity = 0.68;
      foamMat.color.setHex(0xc8f9ff);
      foamMat.emissive.setHex(0x38d8ff);
      foamMat.emissiveIntensity = 0.58;
      foamMistMat.color.setHex(0x9af3ff);
      foamMistMat.emissive.setHex(0x26c4ea);
      foamMistMat.emissiveIntensity = 0.52;

      // Crisp cyan/turquoise night emissive glow on center & mini mosaics
      mosaicMat.color.setHex(0x8899bc);
      mosaicMat.emissive.setHex(0x2ce8ff);
      mosaicMat.emissiveIntensity = 1.05;
      miniMosaicMat.color.setHex(0x8899bc);
      miniMosaicMat.emissive.setHex(0x2ce8ff);
      miniMosaicMat.emissiveIntensity = 0.85;

      desertCloudMat.color.setHex(0x4b68a6);
      desertCloudMat.emissive.setHex(0x203566);
      desertCloudMat.emissiveIntensity = 0.32;
      camelFurMat.color.setHex(0x5f5568);
      camelDarkMat.color.setHex(0x494154);
      camelBlanketBlueMat.color.setHex(0x1d3464);
      camelBlanketTealMat.color.setHex(0x21585a);
      camelGoldTrimMat.color.setHex(0x84764c);
      camelShadowMat.color.setHex(0x121224);
      camelShadowMat.opacity = 0.34;
    } else {
      // Exact original Day Mode values
      floorMat.color.setHex(0xffffff);
      terraceSandMat.color.setHex(0xf7e3c2);
      duneTerrainMat.color.setHex(0xffffff);

      paverMat.color.setHex(0xffffff);
      masonryTrimMat.color.setHex(0xfaf0dc);
      masonryPlainMat.color.setHex(0xfaf0dc);
      ruinStoneMat.color.setHex(0xf5e6cc);
      stepPaverMat.color.setHex(0xfbf2e0);
      stairStepMat.color.setHex(0xfbf2e0);
      capStoneMat.color.setHex(0xe9cb9b);
      mosaicTrimMat.color.setHex(0xdfd0b2);
      wetStoneMat.color.setHex(0xa68963);

      frondMatA.color.setHex(0x519638);
      frondMatB.color.setHex(0x6eb54a);
      agaveMat.color.setHex(0x529a4b);
      cactusMat.color.setHex(0x569146);
      reedMat.color.setHex(0x529248);
      grassBladeMat.color.setHex(0xa29656);
      trunkMat.color.setHex(0xc49564);
      trunkMat.emissiveIntensity = 0.15;
      trunkDarkMat.color.setHex(0xaf8152);
      trunkDarkMat.emissiveIntensity = 0.12;
      coconutMat.color.setHex(0x543520);

      mesaMats[0].color.setHex(0xde925e);
      mesaMats[1].color.setHex(0xca7c4a);
      mesaMats[2].color.setHex(0xe8a874);
      mesaMats[3].color.setHex(0xb66a3d);
      canopyMat.color.setHex(0xffffff);
      canopyMat.emissive.setHex(0x358c7a);
      canopyMat.emissiveIntensity = 0.3;
      darkWoodMat.color.setHex(0x724b2d);
      crateSlatMat.color.setHex(0x946640);
      clayTerracottaMat.color.setHex(0xc26a42);
      clayDarkMat.color.setHex(0xa65432);
      blueBannerMat.color.setHex(0xffffff);
      tealBannerMat.color.setHex(0xffffff);

      turquoiseTrimMat.color.setHex(0x50b8ad);
      turquoiseTrimMat.emissive.setHex(0x20756e);
      turquoiseTrimMat.emissiveIntensity = 0.12;
      canalBedMat.color.setHex(0xffffff);
      canalBedMat.emissive.setHex(0x000000);
      canalBedMat.emissiveIntensity = 0;
      waterMat.color.setHex(0x5ee3ed);
      waterMat.emissive.setHex(0x1a909b);
      waterMat.emissiveIntensity = 0.2;
      waterfallMat.color.setHex(0xbaf6fc);
      waterfallMat.emissive.setHex(0x2cb5c4);
      waterfallMat.emissiveIntensity = 0.18;
      waterfallFoamOverlayMat.emissive.setHex(0xdffbff);
      waterfallFoamOverlayMat.emissiveIntensity = 0.24;
      splashRippleMat.emissive.setHex(0xd8faff);
      splashRippleMat.emissiveIntensity = 0.28;
      foamMat.color.setHex(0xffffff);
      foamMat.emissive.setHex(0xdffbff);
      foamMat.emissiveIntensity = 0.34;
      foamMistMat.color.setHex(0xf4feff);
      foamMistMat.emissive.setHex(0xc2f6fc);
      foamMistMat.emissiveIntensity = 0.26;

      // Zero glow on mosaics in Day Mode
      mosaicMat.color.setHex(0xffffff);
      mosaicMat.emissive.setHex(0x000000);
      mosaicMat.emissiveIntensity = 0;
      miniMosaicMat.color.setHex(0xffffff);
      miniMosaicMat.emissive.setHex(0x000000);
      miniMosaicMat.emissiveIntensity = 0;

      desertCloudMat.color.setHex(0xffffff);
      desertCloudMat.emissive.setHex(0xffecd4);
      desertCloudMat.emissiveIntensity = 0.26;
      camelFurMat.color.setHex(0xd8a86e);
      camelDarkMat.color.setHex(0xb6824c);
      camelBlanketBlueMat.color.setHex(0x2b5ab0);
      camelBlanketTealMat.color.setHex(0x3fa89e);
      camelGoldTrimMat.color.setHex(0xebd07a);
      camelShadowMat.color.setHex(0x5c3618);
      camelShadowMat.opacity = 0.52;
    }

    syncLambertNightState();
  };

  const update = (dt: number): void => {
    if (graphicsTier === 'low') return;
    elapsedSec += dt;

    waterTex.offset.x = (elapsedSec * 0.022) % 1;
    canalBedCausticsTex.offset.x = (elapsedSec * 0.012) % 1;
    waterfallTex.offset.y = (elapsedSec * 0.95) % 1;

    for (let i = 0; i < foamRigs.length; i++) {
      const f = foamRigs[i];
      const spd = f.speed ?? 4.2;
      if (f.kind === 'ripple' || f.isRipple) {
        const pulseX = 1 + Math.sin(elapsedSec * spd + f.phase) * 0.09;
        const pulseY = 1 + Math.cos(elapsedSec * (spd * 0.9) + f.phase) * 0.08;
        f.mesh.scale.set(f.baseScaleX * pulseX, f.baseScaleY * pulseY, 1);
      } else if (f.kind === 'spray') {
        const arc = Math.abs(Math.sin(elapsedSec * spd * 0.5 + f.phase));
        const lift = arc * (f.hopHeight ?? 0.34);
        const popScale = 0.35 + arc * 0.78;
        f.mesh.position.y = f.baseY + lift;
        f.mesh.scale.set(
          f.baseScaleX * popScale,
          f.baseScaleY * (0.35 + arc * 0.92),
          f.baseScaleZ * popScale,
        );
      } else {
        const pulse = 1 + Math.sin(elapsedSec * spd + f.phase) * 0.11;
        f.mesh.position.y = f.baseY + Math.sin(elapsedSec * (spd * 1.08) + f.phase) * 0.036;
        f.mesh.scale.set(
          f.baseScaleX * pulse,
          f.baseScaleY * (2 - pulse),
          f.baseScaleZ * pulse,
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

    for (let i = 0; i < camelRigs.length; i++) {
      const c = camelRigs[i];
      c.angle += c.angularSpeed * c.direction * dt;
      c.group.position.set(
        c.orbitRadius * Math.cos(c.angle),
        sampleDuneHeight(c.orbitRadius, c.angle) - 0.04,
        c.orbitRadius * Math.sin(c.angle),
      );
      const nextA = c.angle + c.direction * 0.02;
      _camelNextTarget.set(
        c.orbitRadius * Math.cos(nextA),
        sampleDuneHeight(c.orbitRadius, nextA) - 0.04,
        c.orbitRadius * Math.sin(nextA),
      );
      c.group.lookAt(_camelNextTarget);

      const gait = elapsedSec * 3.4 + c.phase;
      c.legs[0].rotation.x = Math.sin(gait) * 0.34;
      c.legs[2].rotation.x = Math.sin(gait + 0.35) * 0.32;
      c.legs[1].rotation.x = -Math.sin(gait) * 0.34;
      c.legs[3].rotation.x = -Math.sin(gait + 0.35) * 0.32;
      c.neckGroup.rotation.x = Math.sin(gait * 2) * 0.06;
    }

    if (isNightMode) {
      if (!lowGraphics) {
        // Gently twinkle festival string-light halos
        nightStringHaloEvenMat.opacity = 0.68 + Math.sin(elapsedSec * 2.5) * 0.1;
        nightStringHaloOddMat.opacity = 0.66 + Math.cos(elapsedSec * 2.7 + 1.1) * 0.1;

        // Gently shimmer secondary underwater turquoise-cyan canal glow pools
        for (let i = 0; i < canalGlowMats.length; i++) {
          canalGlowMats[i].opacity = 0.48 + Math.sin(elapsedSec * 1.9 + i * 2.1) * 0.07;
        }
      }
      canalSplashGlowMat.opacity = 0.54 + Math.cos(elapsedSec * 2.4) * 0.06;
      for (let i = 0; i < canalGlowRigs.length; i++) {
        const g = canalGlowRigs[i];
        if (!g.mesh.visible) continue;
        const s = g.baseScale * (1 + Math.sin(elapsedSec * 2.1 + g.phase) * 0.045);
        g.mesh.scale.set(s, s, 1);
      }

      // Multi-layered stylized brazier fire flicker (tightened for even paired brightness)
      for (let i = 0; i < brazierRigs.length; i++) {
        const b = brazierRigs[i];
        const f1 = Math.sin(elapsedSec * 7.6 + b.phase);
        const f2 = Math.cos(elapsedSec * 12.1 + b.phase * 1.7);
        const f3 = Math.sin(elapsedSec * 16.4 + b.phase * 2.3);

        const outerH = 1.28 * (1 + f1 * 0.032 + f2 * 0.018);
        const outerW = 1.02 * (1 - f1 * 0.018 + f3 * 0.012);
        b.outerFlame.scale.set(outerW, outerH, 1);
        b.outerFlame.position.set(b.baseX + f2 * 0.016, b.baseY + 0.06 + (outerH - 1.28) * 0.35, b.baseZ - f3 * 0.014);
        (b.outerFlame.material as THREE.SpriteMaterial).opacity = 0.76 + f1 * 0.04 + f2 * 0.025;

        if (!lowGraphics) {
          const midH = 1.1 * (1 + f2 * 0.035 + f3 * 0.02);
          const midW = 0.84 * (1 + f1 * 0.03);
          b.midFlame.scale.set(midW, midH, 1);
          b.midFlame.position.set(b.baseX + 0.045 + f3 * 0.018, b.baseY + (midH - 1.1) * 0.32, b.baseZ - 0.035 + f1 * 0.014);
          (b.midFlame.material as THREE.SpriteMaterial).opacity = 0.78 + f2 * 0.045 + f3 * 0.025;

          const coreH = 0.82 * (1 + f3 * 0.03 + f1 * 0.015);
          const coreW = 0.58 * (1 + f2 * 0.03);
          b.coreFlame.scale.set(coreW, coreH, 1);
          b.coreFlame.position.set(b.baseX - f1 * 0.01, b.baseY - 0.1 + (coreH - 0.82) * 0.25, b.baseZ + f2 * 0.01);
          (b.coreFlame.material as THREE.SpriteMaterial).opacity = 0.89 + f3 * 0.04;

          b.glowSprite.scale.setScalar(2.9 + f1 * 0.09 + f2 * 0.05);

          if (b.pointLight && b.pointLight.visible) {
            b.pointLight.intensity = b.baseLightIntensity * (1 + Math.sin(elapsedSec * 4.8 + b.phase) * 0.04);
          }
        }
      }

      if (!lowGraphics) {
        for (let i = 0; i < sharedBrazierLights.length; i++) {
          sharedBrazierLights[i].intensity = 14 * (1 + Math.sin(elapsedSec * 4.8 + i * 1.9) * 0.04);
        }
      }

      // Lightly pulse center cyan mosaic glow & luminous turquoise water shimmer
      const mosaicPulse = Math.sin(elapsedSec * 2.1);
      mosaicMat.emissiveIntensity = 1.04 + mosaicPulse * 0.14;
      miniMosaicMat.emissiveIntensity = 0.84 + mosaicPulse * 0.1;
      if (!lowGraphics) {
        centerCyanHazeMat.opacity = 0.17 + mosaicPulse * 0.025;
      }
      centerCyanDiscMat.opacity = 0.22 + mosaicPulse * 0.03;
      centerCyanPointLight.intensity = (12 + mosaicPulse * 1.4) * (lowGraphics ? 1.25 : 1);
      waterMat.emissiveIntensity = 0.9 + Math.sin(elapsedSec * 1.8) * 0.08;
      waterfallMat.emissiveIntensity = 0.86 + Math.cos(elapsedSec * 2.3) * 0.08;

      if (ENABLE_CAMEL_NECK_LIGHTS && !lowGraphics) {
        if (camelNeckHaloGoldMat) {
          camelNeckHaloGoldMat.opacity = 0.54 + Math.sin(elapsedSec * 3.1) * 0.08;
        }
        if (camelNeckHaloWhiteMat) {
          camelNeckHaloWhiteMat.opacity = 0.5 + Math.cos(elapsedSec * 2.8 + 1.2) * 0.08;
        }
        if (camelNeckHaloCyanMat) {
          camelNeckHaloCyanMat.opacity = 0.48 + Math.sin(elapsedSec * 2.4 + 2.1) * 0.07;
        }
      }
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
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
        if (obj.geometry) geometries.add(obj.geometry);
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
    nightAccentLights.length = 0;
    lowGraphicsKeepLights.clear();
    nightLightBaseIntensities.clear();
    nightHighDetailObjects.length = 0;
    lowDetailObjects.length = 0;
    ultraLowObjects.length = 0;
    palmRigs.length = 0;
    foamRigs.length = 0;
    desertCloudRigs.length = 0;
    camelRigs.length = 0;
    camelNeckLightGroups.length = 0;
    brazierRigs.length = 0;
    sharedBrazierLights.length = 0;
    canalGlowRigs.length = 0;
    ownedTextures.length = 0;
  };

  return {
    id: 'sunken_oasis',
    root,
    wallMeshes,
    setNightMode,
    setLowGraphics,
    setGraphicsTier,
    update,
    dispose,
  };
}