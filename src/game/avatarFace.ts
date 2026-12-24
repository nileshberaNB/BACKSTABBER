import * as THREE from 'three';
import type { AvatarConfig } from '../shared/types.ts';

// Draw in thousandths of a head-local unit, with the origin between the eyes.
const width = 1024;
const height = 512;
const forehead = 215;

export function faceDecal(style: AvatarConfig['faceStyle'], rings: [number, number][]) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(width / 2, forehead);
  const ink = '#190f20';
  const mouth = '#350d21';
  const white = '#fffefa';
  const rosy = style.startsWith('chubby');

  function dot(x: number, y: number, rx: number, ry: number, color: string, tilt = 0) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, tilt, 0, Math.PI * 2);
    ctx.fill();
  }
  function stroke(path: string, color: string, size: number) {
    ctx.lineWidth = size;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = color;
    ctx.stroke(new Path2D(path));
  }
  function fill(path: string, color: string) {
    ctx.fillStyle = color;
    ctx.fill(new Path2D(path));
  }
  function grin(w: number, h: number, teeth: 'full' | 'buck' | 'gap', tilt = 0) {
    ctx.save();
    ctx.translate(0, 94);
    ctx.rotate(tilt);
    ctx.scale(w / 150, h / 84);
    const shape = new Path2D('M-150 -13 Q0 4 150 -13 C139 35 89 84 0 84 C-89 84 -139 35 -150 -13Z');
    ctx.fillStyle = mouth;
    ctx.fill(shape);
    ctx.clip(shape);
    dot(0, 82, 77, 22, '#fa5975');
    if (teeth === 'full') {
      fill('M-132 -5 Q0 12 132 -5 L119 29 Q0 61 -119 29Z', white);
      for (const x of [-74, 0, 74]) stroke(`M${x} 33 l0 10`, mouth, 6);
    } else if (teeth === 'gap') {
      for (const side of [-1, 1]) {
        ctx.fillStyle = white;
        ctx.beginPath();
        ctx.roundRect(side * 16, 2, side * 91, 44, 9);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    if (rosy) {
      dot(197, 89, 82, 51, '#ff657b99');
      dot(195, 89, 62, 38, '#ff708044');
    }
    if (style === 'chubby_puffed') {
      for (const [x, y, r] of [
        [154, 93, 11],
        [196, 70, 13],
        [224, 105, 10],
        [183, 118, 7],
        [240, 76, 6],
      ]) {
        dot(x, y, r, r, '#b51e40');
        dot(x - 2, y - 3, r * 0.48, r * 0.43, '#ff9190');
      }
    }
    if (['freckles_smirk', 'buck_teeth', 'chubby_gap_grin'].includes(style)) {
      const freckle = '#691f0c';
      for (const [x, y, r] of [
        [42, 71, 7],
        [70, 81, 8],
        [97, 76, 6],
        [131, 73, 7],
        [159, 89, 10],
        [188, 61, 10],
        [215, 92, 8],
        [195, 110, 7],
        [240, 68, 6],
      ]) {
        dot(x, y, r + 1.5, r + 1.5, '#ffac6655');
        dot(x, y, r, r, freckle);
      }
    }
    if (style === 'sleepy_chill') {
      dot(175, 83, 9, 8, '#ad4844bd');
      dot(207, 71, 6, 6, '#ad4844bd');
      dot(206, 101, 6, 6, '#ad4844bd');
    }

    switch (style) {
      case 'unibrow_stern':
        stroke('M-2 -34 L72 -47 L172 -79', ink, 42);
        break;
      case 'cocky_smirk':
        stroke(side === 1 ? 'M48 -63 Q105 -117 161 -69' : 'M40 -40 L163 -62', ink, 30);
        break;
      case 'freckles_smirk':
        stroke(side === 1 ? 'M48 -65 Q104 -99 164 -66' : 'M48 -54 Q105 -68 163 -55', ink, 24);
        break;
      case 'beard_stubble':
        stroke('M50 -68 Q116 -82 165 -49', ink, 28);
        break;
      case 'mustache_beard':
        stroke('M44 -52 Q116 -87 165 -58', ink, 34);
        break;
      case 'classic':
        dot(103, -64 + side * 5, 73, 17, ink, -0.18);
        break;
      case 'sleepy_chill':
        stroke('M51 -48 Q114 -47 159 -36', ink, 21);
        break;
      case 'chubby_puffed':
        stroke('M52 -60 Q102 -100 154 -65', ink, 21);
        break;
      default:
        stroke('M48 -59 Q104 -86 162 -56', ink, 24);
    }
    ctx.restore();
  }

  if (style === 'beard_stubble' || style === 'mustache_beard') {
    const stubble = style === 'beard_stubble';
    const jaw = stubble
      ? 'M-369 6 Q-259 58 -165 99 C-94 125 -94 74 0 80 C94 74 94 125 165 99 Q259 58 369 6 L345 216 H-345 Z'
      : 'M-363 15 Q-271 95 -183 119 Q0 192 183 119 Q271 95 363 15 L343 218 H-343 Z';
    fill(jaw, stubble ? '#291929' : '#160f1c');
    if (stubble) {
      ctx.save();
      ctx.clip(new Path2D(jaw));
      for (let row = 0; row < 9; row++) {
        for (let x = -327 + (row % 2) * 10; x < 340; x += 23) {
          // Fixed variations keep the same stubble across clients and redraws.
          const jitter = Math.sin(x * 13 + row * 57);
          dot(
            x + jitter * 6,
            48 + row * 18 + Math.cos(x + row) * 6,
            2.5 + jitter,
            5 + jitter,
            jitter > 0 ? '#63404a' : '#0e0914',
            x * 0.002,
          );
        }
      }
      ctx.restore();
    }
  }

  switch (style) {
    case 'chubby_puffed':
      dot(0, 132, 42, 41, mouth);
      dot(0, 149, 24, 13, '#f9647c');
      break;
    case 'chubby_gap_grin':
      grin(160, 82, 'gap');
      break;
    case 'big_grin':
      grin(178, 88, 'full');
      break;
    case 'freckles_smirk':
      grin(126, 52, 'full', -0.18);
      break;
    case 'buck_teeth':
      grin(151, 76, 'buck');
      break; // Front teeth are raised meshes.
    case 'unibrow_stern':
      stroke('M-94 153 Q-4 86 94 153', mouth, 22);
      break;
    case 'beard_stubble':
      fill('M-93 108 Q-17 139 93 108 Q11 189 -93 108', mouth);
      fill('M-82 111 Q0 133 82 111 Q0 161 -82 111', white);
      break;
    case 'mustache_beard':
      stroke('M-58 133 Q0 149 58 133', mouth, 14);
      break;
    case 'goatee_grin':
      fill('M-109 88 Q0 63 109 88 L83 163 L52 205 H-52 L-83 163Z', ink);
      grin(86, 56, 'full', -0.09);
      break;
    case 'sleepy_chill':
      stroke('M-76 134 Q0 153 76 131', mouth, 16);
      break;
    case 'cocky_smirk':
      stroke('M-75 129 Q58 155 119 89 M99 89 L132 88', mouth, 20);
      break;
    case 'classic':
      stroke('M-60 119 Q12 146 83 102', mouth, 17);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  // Match the skin's meridians exactly. Scale horizontal UVs by each ring's
  // arc length so the jaw taper doesn't squeeze the mouth into the chin.
  const points = rings.map(([r, y]) => new THREE.Vector2(r + 0.002, y));
  const geometry = new THREE.LatheGeometry(points, 20).scale(1, 1, 0.97);
  const { uv, position } = geometry.attributes;
  for (let i = 0; i < uv.count; i++) {
    const angle = (uv.getX(i) - 0.5) * Math.PI * 2;
    const radius = Math.max(0.176, points[i % points.length].x);
    uv.setXY(i, 0.5 + (angle * radius * 1000) / width, 1 - (forehead - position.getY(i) * 1000) / height);
  }
  return { geometry, map };
}
