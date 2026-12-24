import { useEffect, useRef, useState } from 'react';
import { Check, FlipHorizontal2, RotateCcw, Shuffle, ZoomIn, ZoomOut, X } from 'lucide-react';
import * as THREE from 'three';
import { createAgentAvatar } from '../game/avatars.ts';
import {
  avatarCatalog,
  defaultAvatarConfig,
  displayName,
  hairColors,
  randomizeAvatarConfig,
  skinTones,
  suitColors,
  type AvatarConfig,
} from '../shared/avatarCatalog.ts';
import './avatar.css';

// Share one on-demand WebGL context across the turntable and all roster portraits.
// Copy the result to each 2D canvas so static views cost no animation frames.
let renderer: THREE.WebGLRenderer | undefined;
let users = 0;
function usePreviewContext() {
  useEffect(() => {
    users++;
    return () => {
      if (--users === 0) {
        renderer?.dispose();
        renderer?.forceContextLoss();
        renderer = undefined;
      }
    };
  }, []);
}

function previewScene(config: AvatarConfig) {
  const gl = (renderer ??= new THREE.WebGLRenderer({ alpha: true, antialias: true }));
  const scene = new THREE.Scene();
  const lamp = new THREE.DirectionalLight(0xfff5e4, 2.15);
  lamp.position.set(-3, 5, 4);
  const rim = new THREE.DirectionalLight(0xcfeaff, 2.6);
  rim.position.set(2, 3, -3);
  const avatar = createAgentAvatar(suitColors[config.suitColor], '50741', false, 4, config);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xc4d4ff, 1.95), lamp, rim, avatar.group);
  return { gl, scene, avatar };
}

// One entry keeps the current portrait available across menu remounts.
let portraitCache: { key: string; url: string } | undefined;

export function OpeningPortrait({ config }: { config: AvatarConfig }) {
  usePreviewContext();
  const key = JSON.stringify(config);
  const [url, setUrl] = useState(() => portraitCache?.key === key ? portraitCache.url : undefined);
  useEffect(() => {
    if (portraitCache?.key !== key) {
      const { gl, scene, avatar } = previewScene(config);
      try {
        // Allow extra headroom for tall hairstyles and the tilted crown.
        const tall = config.headgear === 'gold_crown';
        const half = tall ? 0.57 : 0.51;
        const y = tall ? 1.71 : 1.66;
        const camera = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, 12);
        camera.position.set(0, y + 0.24, 5);
        camera.lookAt(0, y, 0);
        avatar.group.rotation.y = Math.PI + 0.32;
        gl.setSize(256, 256, false);
        gl.render(scene, camera);
        portraitCache = { key, url: gl.domElement.toDataURL() };
      } finally {
        avatar.dispose();
        gl.renderLists.dispose();
      }
    }
    setUrl(portraitCache.url);
  }, [key]);
  return <img className="opening-portrait" src={url} alt="Your avatar" />;
}

export function AvatarPreview({
  config,
  angle = 0,
  portrait = false,
  zoom = false,
}: {
  config: AvatarConfig;
  angle?: number;
  portrait?: boolean;
  zoom?: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const redraw = useRef<() => void>(() => {});
  const rotation = useRef(angle);
  // Preserve the current camera position across part swaps and rapid tab changes.
  const framing = useRef({ from: Number(zoom), to: Number(zoom), value: Number(zoom), start: 0 });
  const drag = useRef<number | null>(null);
  const key = JSON.stringify(config);
  usePreviewContext();
  useEffect(() => {
    const output = canvas.current!;
    const ctx = output.getContext('2d')!;
    const { gl, scene, avatar } = previewScene(config);
    let frame = 0;
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 12);
    const draw = (now: number) => {
      const width = output.clientWidth,
        height = output.clientHeight;
      if (!width || !height) return;
      const scale = Math.min(3, Math.max(1.5, devicePixelRatio));
      const pixelWidth = Math.round(width * scale);
      const pixelHeight = Math.round(height * scale);
      if (output.width !== pixelWidth || output.height !== pixelHeight) {
        output.width = pixelWidth;
        output.height = pixelHeight;
      }
      if (gl.domElement.width !== pixelWidth || gl.domElement.height !== pixelHeight) {
        gl.setSize(pixelWidth, pixelHeight, false);
      }
      const aspect = width / height;
      const motion = framing.current;
      const t = THREE.MathUtils.clamp((now - motion.start) / 320, 0, 1);
      motion.value = THREE.MathUtils.lerp(motion.from, motion.to, t * t * (3 - 2 * t));
      const full = Math.max(2.4, 1.18 / aspect);
      const close = Math.max(1.14, 0.86 / aspect);
      const h = portrait ? Math.max(1.04, 0.88 / aspect) : THREE.MathUtils.lerp(full, close, motion.value);
      const target = portrait ? 1.76 : THREE.MathUtils.lerp(1.12, 1.69, motion.value);
      camera.right = (h * aspect) / 2;
      camera.left = -camera.right;
      camera.top = h / 2;
      camera.bottom = -camera.top;
      camera.updateProjectionMatrix();
      camera.position.set(0, target + 0.38, 5);
      camera.lookAt(0, target, 0);
      avatar.group.rotation.y = Math.PI + rotation.current;
      gl.render(scene, camera);
      ctx.clearRect(0, 0, pixelWidth, pixelHeight);
      ctx.drawImage(gl.domElement, 0, 0);
      if (motion.from !== motion.to && t < 1) frame = requestAnimationFrame(draw);
    };
    redraw.current = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(draw);
    };
    const observer = new ResizeObserver(redraw.current);
    observer.observe(output);
    redraw.current();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      avatar.dispose();
      gl.renderLists.dispose();
    };
  }, [key, portrait]);
  useEffect(() => {
    const motion = framing.current;
    if (motion.to === Number(zoom)) return;
    motion.from = motion.value;
    motion.to = Number(zoom);
    motion.start = performance.now();
    redraw.current();
  }, [zoom]);
  useEffect(() => {
    rotation.current = angle;
    redraw.current();
  }, [angle]);
  return (
    <canvas
      ref={canvas}
      aria-label="Avatar preview"
      className={portrait ? 'av-portrait' : 'av-model'}
      onPointerDown={(e) => {
        if (portrait) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = e.clientX;
      }}
      onLostPointerCapture={() => {
        drag.current = null;
      }}
      onPointerMove={(e) => {
        if (drag.current === null) return;
        rotation.current += (e.clientX - drag.current) * 0.016;
        drag.current = e.clientX;
        redraw.current();
      }}
    />
  );
}

const categories = {
  Face: ['faceStyle', 'skinTone'],
  Hair: ['hairStyle', 'hairColor'],
  Headgear: ['headgear'],
  Eyewear: ['eyewear'],
  Gear: ['audioGear', 'facePatch'],
  Suit: ['suitColor'],
} as const satisfies Record<string, readonly (keyof AvatarConfig)[]>;
const labels = {
  faceStyle: 'Face style',
  skinTone: 'Skin tone',
  hairStyle: 'Hairstyle',
  hairColor: 'Hair color',
  headgear: 'Headgear',
  eyewear: 'Eyewear',
  audioGear: 'Audio gear',
  facePatch: 'Face patch',
  suitColor: 'Suit color',
};
const swatches: Partial<Record<keyof AvatarConfig, Record<string, string>>> = {
  suitColor: suitColors,
  hairColor: hairColors,
  skinTone: skinTones,
};

export function AvatarCustomizer({
  config: initial,
  onChange,
  onClose,
  taken,
}: {
  config: AvatarConfig;
  onChange: (config: AvatarConfig) => void;
  onClose: () => void;
  taken: string[];
}) {
  // Use the latest local choice for chained clicks while the room acknowledges edits.
  const [draft, setDraft] = useState(initial);
  const config = taken.includes(suitColors[draft.suitColor]) ? { ...draft, suitColor: initial.suitColor } : draft;
  const [tab, setTab] = useState<keyof typeof categories>('Face');
  const [back, setBack] = useState(false);
  const [zoom, setZoom] = useState(true);
  const modal = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    modal.current?.showModal();
  }, []);
  function apply(next: AvatarConfig) {
    if (taken.includes(suitColors[next.suitColor])) next = { ...next, suitColor: config.suitColor };
    setDraft(next);
    onChange(next);
  }
  return (
    <dialog ref={modal} className="av-dialog" aria-labelledby="av-title" onClose={onClose}>
      <header>
        <h2 id="av-title">
          Avatar <em>Customizer</em>
        </h2>
        <button aria-label="Close" onClick={onClose}>
          <X />
        </button>
      </header>
      <div className="av-layout">
        <section className="av-booth">
          <AvatarPreview config={config} angle={back ? Math.PI : 0} zoom={zoom} />
          <small>Drag to rotate</small>
          <div>
            <button onClick={() => setBack(!back)}>
              <FlipHorizontal2 />
              {back ? 'Front' : 'Back'}
            </button>
            <button aria-label={zoom ? 'Zoom out' : 'Zoom in'} onClick={() => setZoom(!zoom)}>
              {zoom ? <ZoomOut /> : <ZoomIn />}
            </button>
          </div>
        </section>
        <section className="av-picker">
          <nav>
            {(Object.keys(categories) as (keyof typeof categories)[]).map((name) => (
              <button
                key={name}
                aria-pressed={name === tab}
                onClick={() => {
                  setTab(name);
                  setZoom(name !== 'Suit');
                }}
              >
                {name}
              </button>
            ))}
          </nav>
          <div className="av-options" key={tab}>
            {categories[tab].map((slot) => (
              <fieldset key={slot}>
                <legend>
                  {labels[slot]} <span>{displayName(config[slot])}</span>
                </legend>
                <div className="av-grid" data-colors={!!swatches[slot]}>
                  {avatarCatalog[slot].map((id) => {
                    const color = swatches[slot]?.[id];
                    const locked = slot === 'suitColor' && taken.includes(color!);
                    return (
                      <button
                        key={id}
                        aria-pressed={config[slot] === id}
                        disabled={locked}
                        title={locked ? 'Taken in this room' : displayName(id)}
                        onClick={() => apply({ ...config, [slot]: id })}
                      >
                        {color && <i style={{ backgroundColor: color }} />}
                        {id === 'none' && <X />}
                        {displayName(id)}
                        {locked && ' · Taken'}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ))}
          </div>
          <footer>
            <button onClick={() => apply(randomizeAvatarConfig())}>
              <Shuffle />
              Randomize
            </button>
            <button onClick={() => apply(defaultAvatarConfig)}>
              <RotateCcw />
              Reset
            </button>
            <button className="av-done" onClick={onClose}>
              <Check />
              Done
            </button>
          </footer>
        </section>
      </div>
    </dialog>
  );
}
