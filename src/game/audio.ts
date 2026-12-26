import * as THREE from 'three';
import type { ArenaMapId } from './maps/types.ts';

export type UiSfxType = 'click' | 'confirm' | 'toggle' | 'back' | 'hover';
type UiSfxAssetKey = Exclude<UiSfxType, 'hover'>;

const UI_TOGGLE_EXTRA_TRIM_SEC = 0;

const UI_SFX_URLS: Record<UiSfxAssetKey, string> = {
  click: '/audio/ui-click.mp3',
  confirm: '/audio/ui-confirm.mp3',
  toggle: '/audio/ui-toggle.mp3',
  back: '/audio/ui-back.mp3',
};

const UI_SFX_CONFIG: Record<UiSfxAssetKey, { gain: number; jitter?: boolean }> = {
  click: { gain: 0.42, jitter: true },
  toggle: { gain: 0.46 },
  back: { gain: 0.42 },
  confirm: { gain: 0.55 },
};

const _camPos = new THREE.Vector3();
const _camForward = new THREE.Vector3();
const _camUp = new THREE.Vector3();

interface EntityPanner {
  panner: PannerNode;
  lastUsed: number;
}

interface StepSlice {
  offset: number;
  duration: number;
}

interface FootstepBank {
  url: string;
  buffer: AudioBuffer | null;
  slices: StepSlice[];
  lastSliceIndex: number;
  rawPromise: Promise<ArrayBuffer | null> | null;
}

function extractStepSlices(buffer: AudioBuffer): StepSlice[] {
  const channel = buffer.getChannelData(0);
  const sampleRate = buffer.sampleRate;
  const windowSamples = Math.max(1, Math.floor(sampleRate * 0.01)); // 10ms RMS windows
  const windowCount = Math.floor(channel.length / windowSamples);
  const rmsValues = new Float32Array(windowCount);
  let maxRms = 0;

  for (let w = 0; w < windowCount; w++) {
    const start = w * windowSamples;
    let sumSq = 0;
    for (let i = 0; i < windowSamples; i++) {
      const s = channel[start + i];
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / windowSamples);
    rmsValues[w] = rms;
    if (rms > maxRms) maxRms = rms;
  }

  const slices: StepSlice[] = [];
  const sliceDur = 0.24;
  if (maxRms > 0 && windowCount > 0) {
    const threshold = 0.15 * maxRms;
    let lastPeakTime = -1;
    for (let w = 0; w < windowCount; w++) {
      const rms = rmsValues[w];
      if (rms < threshold) continue;
      const prev = w > 0 ? rmsValues[w - 1] : 0;
      const next = w + 1 < windowCount ? rmsValues[w + 1] : 0;
      if (rms < prev || rms < next) continue;

      const peakTime = (w * windowSamples) / sampleRate;
      if (lastPeakTime >= 0 && peakTime - lastPeakTime < 0.26) continue;

      const offset = Math.max(0, Math.min(peakTime - 0.015, Math.max(0, buffer.duration - 0.08)));
      const duration = Math.min(sliceDur, Math.max(0.08, buffer.duration - offset));
      slices.push({ offset, duration });
      lastPeakTime = peakTime;
      if (slices.length >= 6) break;
    }
  }

  if (slices.length < 2 && buffer.duration > 0.05) {
    slices.length = 0;
    const count = 4;
    const usable = Math.max(0.05, buffer.duration - sliceDur);
    for (let i = 0; i < count; i++) {
      const offset = (usable * i) / Math.max(1, count - 1);
      const duration = Math.min(sliceDur, Math.max(0.05, buffer.duration - offset));
      slices.push({ offset, duration });
    }
  }

  return slices;
}

export class SpatialAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private panners: Map<string, EntityPanner> = new Map();
  private muted = false;
  private uiSfxEnabled = true;
  private lastUiHoverAt = 0;
  private stepParity = 0;
  private disposed = false;
  private activeMapId: ArenaMapId = 'sports_yard';
  private uiSfxRawPromises: Partial<Record<UiSfxAssetKey, Promise<ArrayBuffer | null>>> = {};
  private uiSfxBuffers: Partial<Record<UiSfxAssetKey, { buffer: AudioBuffer; trimStart: number }>> = {};
  private uiSfxDecodePromises: Partial<Record<UiSfxAssetKey, Promise<void>>> = {};
  private uiSfxDecodeStarted = false;
  private footstepDecodeStarted = false;
  private footstepBanks: Record<ArenaMapId, FootstepBank> = {
    sports_yard: {
      url: '/audio/footstep_sportsyard.mp3',
      buffer: null,
      slices: [],
      lastSliceIndex: -1,
      rawPromise: null,
    },
    sunken_oasis: {
      url: '/audio/footstep_sunken_oasis.mp3',
      buffer: null,
      slices: [],
      lastSliceIndex: -1,
      rawPromise: null,
    },
  };

  // Rear-danger continuous modulated pulse chain
  private rearOscMain: OscillatorNode | null = null;
  private rearOscSub: OscillatorNode | null = null;
  private rearLfo: OscillatorNode | null = null;
  private rearLfoDepth: GainNode | null = null;
  private rearPulseGain: GainNode | null = null;
  private rearMasterGain: GainNode | null = null;
  private rearActive = false;

  // Red Zone repeating voice line + escalating tactical siren
  private redZoneVoiceRawPromise: Promise<ArrayBuffer | null> | null = null;
  private redZoneVoiceBuffer: AudioBuffer | null = null;
  private redZoneVoiceDecodeStarted = false;
  private redZoneVoiceActive = false;
  private redZoneVoiceSource: AudioBufferSourceNode | null = null;
  private redZoneVoiceGain: GainNode | null = null;
  private redZoneVoiceRepeatTimer: number | null = null;

  private redZoneSirenActive = false;
  private redZoneSirenSteady = false;
  private lastSirenRampTime = -Infinity;
  private redZoneSirenOscMain: OscillatorNode | null = null;
  private redZoneSirenOscHarm: OscillatorNode | null = null;
  private redZoneSirenFilter: BiquadFilterNode | null = null;
  private redZoneSirenPulseGain: GainNode | null = null;
  private redZoneSirenLfo: OscillatorNode | null = null;
  private redZoneSirenLfoDepth: GainNode | null = null;
  private redZoneSirenMasterGain: GainNode | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      this.prefetchFootstepRaw();
      this.prefetchRedZoneVoiceRaw();
      this.prefetchUiSfxRaw();
    }
  }

  setActiveMap(mapId: ArenaMapId): void {
    this.activeMapId = mapId;
  }

  private prefetchFootstepRaw(): void {
    for (const key of ['sports_yard', 'sunken_oasis'] as const) {
      const bank = this.footstepBanks[key];
      if (!bank.rawPromise) {
        bank.rawPromise = fetch(bank.url)
          .then((res) => (res.ok ? res.arrayBuffer() : null))
          .catch(() => null);
      }
    }
  }

  private preloadFootstepSamples(): void {
    if (this.footstepDecodeStarted || !this.ctx) return;
    this.footstepDecodeStarted = true;
    this.prefetchFootstepRaw();
    const ctx = this.ctx;

    for (const key of ['sports_yard', 'sunken_oasis'] as const) {
      const bank = this.footstepBanks[key];
      void bank.rawPromise?.then(async (raw) => {
        if (!raw || this.disposed || this.ctx !== ctx) return;
        try {
          const decoded = await ctx.decodeAudioData(raw.slice(0));
          if (this.disposed || this.ctx !== ctx) return;
          bank.buffer = decoded;
          bank.slices = extractStepSlices(decoded);
        } catch {
          // Keep synth fallback active if audio decoding fails
        }
      });
    }
  }

  private prefetchRedZoneVoiceRaw(): void {
    if (!this.redZoneVoiceRawPromise) {
      this.redZoneVoiceRawPromise = fetch('/audio/redzone-voice.mp3')
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .catch(() => null);
    }
  }

  private preloadRedZoneVoiceSample(): void {
    if (this.redZoneVoiceDecodeStarted || !this.ctx) return;
    this.redZoneVoiceDecodeStarted = true;
    this.prefetchRedZoneVoiceRaw();
    const ctx = this.ctx;

    void this.redZoneVoiceRawPromise?.then(async (raw) => {
      if (!raw || this.disposed || this.ctx !== ctx) return;
      try {
        const decoded = await ctx.decodeAudioData(raw.slice(0));
        if (this.disposed || this.ctx !== ctx) return;
        this.redZoneVoiceBuffer = decoded;
        if (
          this.redZoneVoiceActive &&
          !this.muted &&
          !this.redZoneVoiceSource &&
          this.redZoneVoiceRepeatTimer === null
        ) {
          this.triggerRedZoneVoiceCycle();
        }
      } catch {
        // Ignore decode errors cleanly if asset is missing or unsupported
      }
    });
  }

  private prefetchUiSfxRaw(): void {
    for (const type of ['click', 'confirm', 'toggle', 'back'] as const) {
      if (!this.uiSfxRawPromises[type]) {
        this.uiSfxRawPromises[type] = fetch(UI_SFX_URLS[type])
          .then((res) => (res.ok ? res.arrayBuffer() : null))
          .catch(() => null);
      }
    }
  }

  private preloadUiSfxSamples(): void {
    if (this.uiSfxDecodeStarted || !this.ctx) return;
    this.uiSfxDecodeStarted = true;
    this.prefetchUiSfxRaw();
    const ctx = this.ctx;

    for (const type of ['click', 'confirm', 'toggle', 'back'] as const) {
      this.uiSfxDecodePromises[type] = (this.uiSfxRawPromises[type] ?? Promise.resolve(null)).then(async (raw) => {
        if (!raw || this.disposed || this.ctx !== ctx) return;
        try {
          const buffer = await ctx.decodeAudioData(raw.slice(0));
          if (this.disposed || this.ctx !== ctx) return;
          const chan = buffer.numberOfChannels > 0 ? buffer.getChannelData(0) : null;
          let firstIndex = 0;
          if (chan) {
            firstIndex = chan.length;
            for (let i = 0; i < chan.length; i++) {
              if (Math.abs(chan[i]) > 0.008) {
                firstIndex = i;
                break;
              }
            }
            if (firstIndex >= chan.length) firstIndex = 0;
          }
          let trimStart = Math.min(
            Math.max(0, firstIndex / buffer.sampleRate - 0.004),
            Math.max(0, buffer.duration - 0.015),
          );

          // Skip leading rattle on ui-toggle.mp3 so only the bubble pop plays
          if (type === 'toggle' && chan && chan.length > 0) {
            const windowSize = Math.max(1, Math.floor(buffer.sampleRate * 0.012));
            const step = Math.max(1, Math.floor(buffer.sampleRate * 0.002));
            const maxScanSample = Math.min(chan.length, Math.floor(buffer.sampleRate * 0.45));
            const rmsValues: number[] = [];
            let peakRms = 0;
            let peakIdx = 0;

            for (let start = 0; start + windowSize <= maxScanSample; start += step) {
              let sumSq = 0;
              for (let i = 0; i < windowSize; i++) {
                const s = chan[start + i];
                sumSq += s * s;
              }
              const rms = Math.sqrt(sumSq / windowSize);
              const idx = rmsValues.length;
              rmsValues.push(rms);
              if (rms > peakRms) {
                peakRms = rms;
                peakIdx = idx;
              }
            }

            let bubbleStart = trimStart + 0.085 + UI_TOGGLE_EXTRA_TRIM_SEC;
            if (peakRms > 0 && rmsValues.length > 0) {
              const peakStartSample = peakIdx * step;
              const minSampleAllowed = Math.max(0, peakStartSample - Math.floor(buffer.sampleRate * 0.025));
              let onsetIdx = peakIdx;
              while (
                onsetIdx > 0 &&
                (onsetIdx - 1) * step >= minSampleAllowed &&
                rmsValues[onsetIdx - 1] >= 0.2 * peakRms
              ) {
                onsetIdx--;
              }
              const detectedOnset = (onsetIdx * step) / buffer.sampleRate + UI_TOGGLE_EXTRA_TRIM_SEC;
              bubbleStart =
                detectedOnset >= trimStart + 0.065
                  ? detectedOnset
                  : trimStart + 0.085 + UI_TOGGLE_EXTRA_TRIM_SEC;
            }

            trimStart = Math.min(
              Math.max(0, bubbleStart),
              Math.max(0, buffer.duration - 0.05),
            );
          }

          this.uiSfxBuffers[type] = { buffer, trimStart };
        } catch {
          // Fail silently if a file is missing or unsupported
        }
      });
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  isUiSfxEnabled(): boolean {
    return this.uiSfxEnabled;
  }

  setUiSfxEnabled(enabled: boolean): void {
    this.uiSfxEnabled = enabled;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopRedZoneSiren();
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.85, this.ctx.currentTime, 0.03);
    }
  }

  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.85;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      this.initRearDangerSynth(this.ctx);
      this.preloadFootstepSamples();
      this.preloadRedZoneVoiceSample();
      this.preloadUiSfxSamples();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 1.2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private initRearDangerSynth(ctx: AudioContext): void {
    if (!this.masterGain) return;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 170;
    filter.Q.value = 2.4;

    const pulseGain = ctx.createGain();
    pulseGain.gain.value = 0.55;

    const rearMaster = ctx.createGain();
    rearMaster.gain.value = 0;

    const oscMain = ctx.createOscillator();
    oscMain.type = 'sawtooth';
    oscMain.frequency.value = 56;

    const oscSub = ctx.createOscillator();
    oscSub.type = 'sine';
    oscSub.frequency.value = 42;

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 2.2;

    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 0.42;

    oscMain.connect(filter);
    oscSub.connect(filter);
    filter.connect(pulseGain);
    pulseGain.connect(rearMaster);
    rearMaster.connect(this.masterGain);

    lfo.connect(lfoDepth);
    lfoDepth.connect(pulseGain.gain);

    oscMain.start();
    oscSub.start();
    lfo.start();

    this.rearOscMain = oscMain;
    this.rearOscSub = oscSub;
    this.rearLfo = lfo;
    this.rearLfoDepth = lfoDepth;
    this.rearPulseGain = pulseGain;
    this.rearMasterGain = rearMaster;
    this.rearActive = true;
  }

  /**
   * Syncs the Web Audio AudioListener transform to the Three.js camera every frame.
   */
  updateListener(camera: THREE.Camera): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const listener = this.ctx.listener;

    camera.getWorldPosition(_camPos);
    camera.getWorldDirection(_camForward);
    _camUp.set(0, 1, 0).applyQuaternion(camera.quaternion).normalize();

    const t = this.ctx.currentTime;
    if (listener.positionX) {
      listener.positionX.setValueAtTime(_camPos.x, t);
      listener.positionY.setValueAtTime(_camPos.y, t);
      listener.positionZ.setValueAtTime(_camPos.z, t);
      listener.forwardX.setValueAtTime(_camForward.x, t);
      listener.forwardY.setValueAtTime(_camForward.y, t);
      listener.forwardZ.setValueAtTime(_camForward.z, t);
      listener.upX.setValueAtTime(_camUp.x, t);
      listener.upY.setValueAtTime(_camUp.y, t);
      listener.upZ.setValueAtTime(_camUp.z, t);
    } else {
      listener.setPosition(_camPos.x, _camPos.y, _camPos.z);
      listener.setOrientation(
        _camForward.x,
        _camForward.y,
        _camForward.z,
        _camUp.x,
        _camUp.y,
        _camUp.z,
      );
    }
  }

  private getOrCreatePanner(entityId: string): PannerNode | null {
    if (!this.ctx || !this.masterGain) return null;
    const now = performance.now();
    const existing = this.panners.get(entityId);
    if (existing) {
      existing.lastUsed = now;
      return existing.panner;
    }

    const panner = this.ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 1.8;
    panner.maxDistance = 30;
    panner.rolloffFactor = 1.55;
    panner.coneInnerAngle = 360;
    panner.coneOuterAngle = 360;
    panner.connect(this.masterGain);

    this.panners.set(entityId, { panner, lastUsed: now });
    return panner;
  }

  updateEntityPosition(entityId: string, x: number, y: number, z: number): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const entry = this.panners.get(entityId);
    if (!entry) return;
    const t = this.ctx.currentTime;
    if (entry.panner.positionX) {
      entry.panner.positionX.setValueAtTime(x, t);
      entry.panner.positionY.setValueAtTime(y, t);
      entry.panner.positionZ.setValueAtTime(z, t);
    } else {
      entry.panner.setPosition(x, y, z);
    }
  }

  removeEntity(entityId: string): void {
    const entry = this.panners.get(entityId);
    if (entry) {
      try {
        entry.panner.disconnect();
      } catch {
        // Ignore disconnect errors on closed context
      }
      this.panners.delete(entityId);
    }
  }

  /**
   * Three-layer rubber-soled athletic sneaker footstep (purely noise-based):
   * 1) Muted heel impact: 70ms lowpass 180Hz (Q 0.8), 4ms attack, 65ms exponential decay
   * 2) Rubber sole grip: 50ms bandpass 750Hz (Q 1.0) offset +8ms
   * 3) Toe-off scuff: 35ms bandpass 1800Hz (Q 1.3) offset +22ms
   * With ±12% filter cutoff jitter and alternating left/right gain (0.85 vs 1.0).
   */
  private triggerSneakerFootstep(destination: AudioNode, scale: number): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;

    const isPrimaryFoot = this.stepParity++ % 2 === 0;
    const stepWeight = (isPrimaryFoot ? 1.0 : 0.85) * scale;
    const heelJitter = 0.88 + Math.random() * 0.24;
    const gripJitter = 0.88 + Math.random() * 0.24;
    const scuffJitter = 0.88 + Math.random() * 0.24;

    // Layer 1: Muted Heel Impact (70ms lowpass @ 180Hz)
    const heelSrc = this.ctx.createBufferSource();
    heelSrc.buffer = this.noiseBuffer;

    const heelFilter = this.ctx.createBiquadFilter();
    heelFilter.type = 'lowpass';
    heelFilter.frequency.setValueAtTime(180 * heelJitter, t);
    heelFilter.Q.setValueAtTime(0.8, t);

    const heelGain = this.ctx.createGain();
    heelGain.gain.setValueAtTime(0.001, t);
    heelGain.gain.linearRampToValueAtTime(0.18 * stepWeight, t + 0.004);
    heelGain.gain.exponentialRampToValueAtTime(0.001, t + 0.069);

    heelSrc.connect(heelFilter);
    heelFilter.connect(heelGain);
    heelGain.connect(destination);
    heelSrc.start(t, Math.random() * 0.5, 0.07);

    // Layer 2: Rubber Sole Grip (50ms bandpass @ 750Hz, offset +8ms)
    const gripTime = t + 0.008;
    const gripSrc = this.ctx.createBufferSource();
    gripSrc.buffer = this.noiseBuffer;

    const gripFilter = this.ctx.createBiquadFilter();
    gripFilter.type = 'bandpass';
    gripFilter.frequency.setValueAtTime(750 * gripJitter, gripTime);
    gripFilter.Q.setValueAtTime(1.0, gripTime);

    const gripGain = this.ctx.createGain();
    gripGain.gain.setValueAtTime(0.001, gripTime);
    gripGain.gain.linearRampToValueAtTime(0.08 * stepWeight, gripTime + 0.004);
    gripGain.gain.exponentialRampToValueAtTime(0.001, gripTime + 0.05);

    gripSrc.connect(gripFilter);
    gripFilter.connect(gripGain);
    gripGain.connect(destination);
    gripSrc.start(gripTime, Math.random() * 0.5, 0.052);

    // Layer 3: Toe-Off Scuff (35ms bandpass @ 1800Hz, offset +22ms)
    const scuffTime = t + 0.022;
    const scuffSrc = this.ctx.createBufferSource();
    scuffSrc.buffer = this.noiseBuffer;

    const scuffFilter = this.ctx.createBiquadFilter();
    scuffFilter.type = 'bandpass';
    scuffFilter.frequency.setValueAtTime(1800 * scuffJitter, scuffTime);
    scuffFilter.Q.setValueAtTime(1.3, scuffTime);

    const scuffGain = this.ctx.createGain();
    scuffGain.gain.setValueAtTime(0.001, scuffTime);
    scuffGain.gain.linearRampToValueAtTime(0.035 * stepWeight, scuffTime + 0.003);
    scuffGain.gain.exponentialRampToValueAtTime(0.001, scuffTime + 0.035);

    scuffSrc.connect(scuffFilter);
    scuffFilter.connect(scuffGain);
    scuffGain.connect(destination);
    scuffSrc.start(scuffTime, Math.random() * 0.5, 0.038);
  }

  private playFootstepSampleOrFallback(
    destination: AudioNode,
    volumeScale: number,
    mapId?: ArenaMapId,
    fallbackScale = volumeScale,
  ): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const resolvedMap = mapId ?? this.activeMapId;
    const bank = this.footstepBanks[resolvedMap] ?? this.footstepBanks.sports_yard;

    if (bank.buffer && bank.slices.length > 0) {
      let idx = Math.floor(Math.random() * bank.slices.length);
      if (bank.slices.length > 1 && idx === bank.lastSliceIndex) {
        idx = (idx + 1 + Math.floor(Math.random() * (bank.slices.length - 1))) % bank.slices.length;
      }
      bank.lastSliceIndex = idx;
      const slice = bank.slices[idx];

      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = bank.buffer;
      const rate = 0.94 + Math.random() * 0.12;
      src.playbackRate.value = rate;

      const stepWeight = this.stepParity++ % 2 === 0 ? 1.0 : 0.9;
      const peakGain = Math.max(0.001, 0.31 * volumeScale * stepWeight);
      const playDuration = slice.duration / rate;
      const fadeOutStart = Math.max(now + 0.008, now + playDuration - 0.035);
      const fadeOutEnd = now + playDuration;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peakGain, now + 0.005);
      gain.gain.setValueAtTime(peakGain, fadeOutStart);
      gain.gain.exponentialRampToValueAtTime(0.0001, fadeOutEnd);

      src.connect(gain);
      gain.connect(destination);
      src.start(now, slice.offset, slice.duration);
      return;
    }

    this.triggerSneakerFootstep(destination, fallbackScale);
  }

  /**
   * Plays a map-specific real sneaker footstep sample (with quiet synth fallback while loading).
   */
  playFootstep(mapId?: ArenaMapId, volumeScale = 1.0): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    this.playFootstepSampleOrFallback(this.masterGain, volumeScale, mapId, 0.9 * volumeScale);
  }

  /**
   * Plays a directional sneaker footstep via the entity's HRTF PannerNode.
   */
  playSpatialFootstep(
    entityId: string,
    x: number,
    y: number,
    z: number,
    volume = 0.72,
    mapId?: ArenaMapId,
  ): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const panner = this.getOrCreatePanner(entityId);
    if (!panner) return;

    const t = this.ctx.currentTime;
    if (panner.positionX) {
      panner.positionX.setValueAtTime(x, t);
      panner.positionY.setValueAtTime(y + 0.25, t);
      panner.positionZ.setValueAtTime(z, t);
    } else {
      panner.setPosition(x, y + 0.25, z);
    }

    this.playFootstepSampleOrFallback(panner, volume * 1.15, mapId, volume * 1.15);
  }

  playLocalFootstep(mapId?: ArenaMapId): void {
    this.playFootstep(mapId, 1.0);
  }

  /**
   * Modulates the rear-danger low-frequency hum and pulse rate based on enemy proximity (0..1).
   */
  setRearDanger(intensity: number): void {
    if (!this.ctx || !this.rearActive || !this.rearMasterGain || !this.rearLfo || !this.rearOscMain) {
      return;
    }
    const clamped = Math.max(0, Math.min(1, intensity));
    const t = this.ctx.currentTime;
    const targetGain = clamped > 0.02 ? 0.06 + clamped * 0.24 : 0;
    const targetPulseHz = 2.0 + clamped * 5.8;
    const targetFreq = 54 + clamped * 22;

    this.rearMasterGain.gain.setTargetAtTime(targetGain, t, 0.08);
    this.rearLfo.frequency.setTargetAtTime(targetPulseHz, t, 0.08);
    this.rearOscMain.frequency.setTargetAtTime(targetFreq, t, 0.1);
  }

  /**
   * Crisp mechanical key switch click when typing digits into the Hack Buffer.
   */
  playKeyClick(slotIndex: number): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;

    const clickSrc = this.ctx.createBufferSource();
    clickSrc.buffer = this.noiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(2400, t);

    const clickGain = this.ctx.createGain();
    clickGain.gain.setValueAtTime(0.24, t);
    clickGain.gain.exponentialRampToValueAtTime(0.001, t + 0.024);

    clickSrc.connect(hp);
    hp.connect(clickGain);
    clickGain.connect(this.masterGain);
    clickSrc.start(t, Math.random() * 0.2, 0.03);

    // Subtle cyber pitch progression across slots 0..4
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    const baseFreq = 680 + slotIndex * 95;
    osc.frequency.setValueAtTime(baseFreq, t);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.15, t + 0.035);

    const oscGain = this.ctx.createGain();
    oscGain.gain.setValueAtTime(0.11, t);
    oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);

    osc.connect(oscGain);
    oscGain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.05);
  }

  playBackspace(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, t);
    osc.frequency.exponentialRampToValueAtTime(240, t + 0.04);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.05);
  }

  playCodeError(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const start = t + i * 0.075;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(195 - i * 35, start);

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(900, start);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.14, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.065);

      osc.connect(lp);
      lp.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.07);
    }
  }

  playDash(): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(320, t);
    bp.frequency.exponentialRampToValueAtTime(2200, t + 0.11);
    bp.frequency.exponentialRampToValueAtTime(480, t + 0.28);
    bp.Q.setValueAtTime(1.4, t);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.01, t);
    gain.gain.exponentialRampToValueAtTime(0.36, t + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.29);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.masterGain);
    src.start(t, 0, 0.32);

    // Subtle pneumatic sub boost
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(160, t);
    sub.frequency.exponentialRampToValueAtTime(55, t + 0.16);
    const subGain = this.ctx.createGain();
    subGain.gain.setValueAtTime(0.22, t);
    subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    sub.connect(subGain);
    subGain.connect(this.masterGain);
    sub.start(t);
    sub.stop(t + 0.19);
  }

  playDecoyDeploy(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const freqs = [520, 780, 1040];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t + idx * 0.04);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.11, t + idx * 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.04 + 0.16);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t + idx * 0.04);
      osc.stop(t + idx * 0.04 + 0.17);
    });
  }

  playSmokeDeploy(): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2800, t);
    lp.frequency.exponentialRampToValueAtTime(550, t + 0.55);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.01, t);
    gain.gain.linearRampToValueAtTime(0.28, t + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.6);

    src.connect(lp);
    lp.connect(gain);
    gain.connect(this.masterGain);
    src.start(t, 0.1, 0.65);
  }

  playPunchDisplace(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;

    // Punchy low-mid cartoon thump
    const thump = this.ctx.createOscillator();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(215, t);
    thump.frequency.exponentialRampToValueAtTime(56, t + 0.16);

    const thumpGain = this.ctx.createGain();
    thumpGain.gain.setValueAtTime(0.42, t);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

    thump.connect(thumpGain);
    thumpGain.connect(this.masterGain);
    thump.start(t);
    thump.stop(t + 0.19);

    // Crisp comic impact pop
    const pop = this.ctx.createOscillator();
    pop.type = 'sine';
    pop.frequency.setValueAtTime(380, t);
    pop.frequency.exponentialRampToValueAtTime(135, t + 0.065);

    const popGain = this.ctx.createGain();
    popGain.gain.setValueAtTime(0.24, t);
    popGain.gain.exponentialRampToValueAtTime(0.001, t + 0.075);

    pop.connect(popGain);
    popGain.connect(this.masterGain);
    pop.start(t);
    pop.stop(t + 0.08);

    // Snappy air whoosh
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(520, t);
      bp.frequency.exponentialRampToValueAtTime(1850, t + 0.06);
      bp.frequency.exponentialRampToValueAtTime(420, t + 0.18);
      bp.Q.setValueAtTime(1.3, t);

      const whooshGain = this.ctx.createGain();
      whooshGain.gain.setValueAtTime(0.01, t);
      whooshGain.gain.exponentialRampToValueAtTime(0.32, t + 0.025);
      whooshGain.gain.exponentialRampToValueAtTime(0.001, t + 0.19);

      src.connect(bp);
      bp.connect(whooshGain);
      whooshGain.connect(this.masterGain);
      src.start(t, 0.05, 0.21);
    }
  }

  playPunchWhoosh(): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(620, t);
    bp.frequency.exponentialRampToValueAtTime(1450, t + 0.045);
    bp.frequency.exponentialRampToValueAtTime(480, t + 0.12);
    bp.Q.setValueAtTime(1.5, t);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.008, t);
    gain.gain.exponentialRampToValueAtTime(0.14, t + 0.022);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.125);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.masterGain);
    src.start(t, 0.08, 0.14);
  }

  playDecoyStun(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;

    const carrier = this.ctx.createOscillator();
    carrier.type = 'sawtooth';
    carrier.frequency.setValueAtTime(140, t);
    carrier.frequency.setValueAtTime(95, t + 0.12);
    carrier.frequency.setValueAtTime(165, t + 0.24);
    carrier.frequency.exponentialRampToValueAtTime(62, t + 0.55);

    const mod = this.ctx.createOscillator();
    mod.type = 'square';
    mod.frequency.setValueAtTime(34, t);

    const modGain = this.ctx.createGain();
    modGain.gain.setValueAtTime(85, t);
    mod.connect(modGain);
    modGain.connect(carrier.frequency);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.26, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.58);

    carrier.connect(gain);
    gain.connect(this.masterGain);

    carrier.start(t);
    mod.start(t);
    carrier.stop(t + 0.6);
    mod.stop(t + 0.6);
  }

  playCodeReveal(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    [880, 1320].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const start = t + idx * 0.09;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.16, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.2);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.22);
    });
  }

  playElimination(isLocalKill: boolean): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;

    // Digital glass shatter burst
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(1900, t);

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(isLocalKill ? 0.34 : 0.16, t);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);

    src.connect(hp);
    hp.connect(noiseGain);
    noiseGain.connect(this.masterGain);
    src.start(t, 0, 0.38);

    // Shimmering crystalline digital fracture tones
    const notes = isLocalKill ? [1480, 1175, 1760, 2217] : [640, 480, 320];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const start = t + i * 0.032;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.72, start + 0.18);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(isLocalKill ? 0.16 : 0.1, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.22);

      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.23);
    });
  }

  private triggerRedZoneVoiceCycle(): void {
    if (
      !this.redZoneVoiceActive ||
      this.muted ||
      this.disposed ||
      !this.ctx ||
      !this.masterGain ||
      !this.redZoneVoiceBuffer ||
      this.ctx.state !== 'running'
    ) {
      return;
    }

    if (this.redZoneVoiceRepeatTimer !== null) {
      window.clearTimeout(this.redZoneVoiceRepeatTimer);
      this.redZoneVoiceRepeatTimer = null;
    }

    if (this.redZoneVoiceSource) {
      return;
    }

    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.redZoneVoiceBuffer;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.88, t + 0.012);

    src.connect(gain);
    gain.connect(this.masterGain);

    this.redZoneVoiceSource = src;
    this.redZoneVoiceGain = gain;

    src.onended = () => {
      try {
        src.disconnect();
        gain.disconnect();
      } catch {
        // Ignore already disconnected nodes
      }
      if (this.redZoneVoiceSource !== src) {
        return;
      }
      this.redZoneVoiceSource = null;
      this.redZoneVoiceGain = null;

      if (this.redZoneVoiceActive && !this.muted && !this.disposed) {
        this.redZoneVoiceRepeatTimer = window.setTimeout(() => {
          this.redZoneVoiceRepeatTimer = null;
          this.triggerRedZoneVoiceCycle();
        }, 550);
      }
    };

    try {
      src.start(t);
    } catch {
      this.redZoneVoiceSource = null;
      this.redZoneVoiceGain = null;
    }
  }

  private startRedZoneSiren(): void {
    if (
      this.redZoneSirenActive ||
      this.muted ||
      this.disposed ||
      !this.ctx ||
      !this.masterGain ||
      this.ctx.state !== 'running'
    ) {
      return;
    }

    const ctx = this.ctx;
    const t = ctx.currentTime;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1320, t);
    filter.Q.setValueAtTime(1.2, t);

    const pulseGain = ctx.createGain();
    pulseGain.gain.setValueAtTime(0.54, t);

    const sirenMaster = ctx.createGain();
    sirenMaster.gain.setValueAtTime(0.0001, t);
    sirenMaster.gain.linearRampToValueAtTime(0.105, t + 0.045);

    const oscMain = ctx.createOscillator();
    oscMain.type = 'triangle';
    oscMain.frequency.setValueAtTime(420, t);

    const oscHarm = ctx.createOscillator();
    oscHarm.type = 'sine';
    oscHarm.frequency.setValueAtTime(630, t);

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(1.45, t);

    const lfoDepth = ctx.createGain();
    lfoDepth.gain.setValueAtTime(0.44, t);

    oscMain.connect(filter);
    oscHarm.connect(filter);
    filter.connect(pulseGain);
    pulseGain.connect(sirenMaster);
    sirenMaster.connect(this.masterGain);

    lfo.connect(lfoDepth);
    lfoDepth.connect(pulseGain.gain);

    oscMain.start(t);
    oscHarm.start(t);
    lfo.start(t);

    this.redZoneSirenOscMain = oscMain;
    this.redZoneSirenOscHarm = oscHarm;
    this.redZoneSirenFilter = filter;
    this.redZoneSirenPulseGain = pulseGain;
    this.redZoneSirenLfo = lfo;
    this.redZoneSirenLfoDepth = lfoDepth;
    this.redZoneSirenMasterGain = sirenMaster;
    this.redZoneSirenActive = true;
    this.redZoneSirenSteady = false;
    this.lastSirenRampTime = -Infinity;
  }

  stopRedZoneSiren(): void {
    this.redZoneSirenSteady = false;
    this.lastSirenRampTime = -Infinity;
    this.redZoneVoiceActive = false;

    if (this.redZoneVoiceRepeatTimer !== null) {
      window.clearTimeout(this.redZoneVoiceRepeatTimer);
      this.redZoneVoiceRepeatTimer = null;
    }

    const voiceSrc = this.redZoneVoiceSource;
    const voiceGain = this.redZoneVoiceGain;
    this.redZoneVoiceSource = null;
    this.redZoneVoiceGain = null;

    if (voiceSrc) {
      const ctx = this.ctx;
      if (ctx && voiceGain) {
        const t = ctx.currentTime;
        try {
          voiceGain.gain.cancelScheduledValues(t);
          voiceGain.gain.setValueAtTime(Math.max(0.0001, voiceGain.gain.value), t);
          voiceGain.gain.linearRampToValueAtTime(0.0001, t + 0.04);
          voiceSrc.stop(t + 0.045);
        } catch {
          try {
            voiceSrc.stop();
          } catch {
            // Ignore already stopped source
          }
        }
        window.setTimeout(() => {
          try {
            voiceSrc.disconnect();
            voiceGain.disconnect();
          } catch {
            // Ignore already disconnected nodes
          }
        }, 70);
      } else {
        try {
          voiceSrc.stop();
          voiceSrc.disconnect();
          voiceGain?.disconnect();
        } catch {
          // Ignore already stopped source
        }
      }
    }

    if (this.redZoneSirenActive) {
      this.redZoneSirenActive = false;
      const oscMain = this.redZoneSirenOscMain;
      const oscHarm = this.redZoneSirenOscHarm;
      const filter = this.redZoneSirenFilter;
      const pulseGain = this.redZoneSirenPulseGain;
      const lfo = this.redZoneSirenLfo;
      const lfoDepth = this.redZoneSirenLfoDepth;
      const sirenMaster = this.redZoneSirenMasterGain;

      this.redZoneSirenOscMain = null;
      this.redZoneSirenOscHarm = null;
      this.redZoneSirenFilter = null;
      this.redZoneSirenPulseGain = null;
      this.redZoneSirenLfo = null;
      this.redZoneSirenLfoDepth = null;
      this.redZoneSirenMasterGain = null;

      const cleanupNodes = () => {
        try {
          oscMain?.disconnect();
          oscHarm?.disconnect();
          filter?.disconnect();
          pulseGain?.disconnect();
          lfo?.disconnect();
          lfoDepth?.disconnect();
          sirenMaster?.disconnect();
        } catch {
          // Ignore already disconnected nodes
        }
      };

      const ctx = this.ctx;
      if (ctx && sirenMaster) {
        const t = ctx.currentTime;
        try {
          sirenMaster.gain.cancelScheduledValues(t);
          sirenMaster.gain.setValueAtTime(Math.max(0.0001, sirenMaster.gain.value), t);
          sirenMaster.gain.linearRampToValueAtTime(0.0001, t + 0.04);
          oscMain?.stop(t + 0.045);
          oscHarm?.stop(t + 0.045);
          lfo?.stop(t + 0.045);
        } catch {
          try {
            oscMain?.stop();
            oscHarm?.stop();
            lfo?.stop();
          } catch {
            // Ignore already stopped oscillators
          }
        }
        window.setTimeout(cleanupNodes, 70);
      } else {
        try {
          oscMain?.stop();
          oscHarm?.stop();
          lfo?.stop();
        } catch {
          // Ignore already stopped oscillators
        }
        cleanupNodes();
      }
    }
  }

  updateRedZoneSiren(active: boolean, timeLeftSec: number, isSafe: boolean, isAlive: boolean): void {
    if (!active || isSafe || !isAlive || this.muted || this.disposed) {
      this.stopRedZoneSiren();
      return;
    }

    this.redZoneVoiceActive = true;

    if (!this.ctx || this.ctx.state !== 'running') {
      return;
    }

    if (!this.redZoneSirenActive) {
      this.startRedZoneSiren();
    }

    if (!this.redZoneVoiceSource && this.redZoneVoiceRepeatTimer === null && this.redZoneVoiceBuffer) {
      this.triggerRedZoneVoiceCycle();
    }

    if (
      this.redZoneSirenActive &&
      this.redZoneSirenLfo &&
      this.redZoneSirenOscMain &&
      this.redZoneSirenOscHarm &&
      this.redZoneSirenFilter &&
      this.redZoneSirenMasterGain
    ) {
      const t = this.ctx.currentTime;
      const clampedLeft = Math.max(0, timeLeftSec);
      if (clampedLeft <= 2.5) {
        this.redZoneSirenSteady = false;
        if (t - this.lastSirenRampTime < 0.05) return;
        this.lastSirenRampTime = t;
        const panic = Math.min(1, (2.5 - clampedLeft) / 2.5);
        const pulseHz = 2.4 + panic * 2.2;
        const baseFreq = 475 + panic * 115;
        const harmFreq = baseFreq * 1.5;
        const filterFreq = 1450 + panic * 450;
        const gainTarget = 0.12 + panic * 0.03;

        this.redZoneSirenLfo.frequency.setTargetAtTime(pulseHz, t, 0.06);
        this.redZoneSirenOscMain.frequency.setTargetAtTime(baseFreq, t, 0.08);
        this.redZoneSirenOscHarm.frequency.setTargetAtTime(harmFreq, t, 0.08);
        this.redZoneSirenFilter.frequency.setTargetAtTime(filterFreq, t, 0.08);
        this.redZoneSirenMasterGain.gain.setTargetAtTime(gainTarget, t, 0.06);
      } else if (!this.redZoneSirenSteady) {
        this.redZoneSirenSteady = true;
        this.redZoneSirenLfo.frequency.setTargetAtTime(1.45, t, 0.08);
        this.redZoneSirenOscMain.frequency.setTargetAtTime(420, t, 0.08);
        this.redZoneSirenOscHarm.frequency.setTargetAtTime(630, t, 0.08);
        this.redZoneSirenFilter.frequency.setTargetAtTime(1320, t, 0.08);
        this.redZoneSirenMasterGain.gain.setTargetAtTime(0.105, t, 0.08);
      }
    }
  }

  playRedZoneAlert(): void {
    this.stopRedZoneSiren();
    if (this.muted || this.disposed) return;

    this.redZoneVoiceActive = true;
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;

    const t = this.ctx.currentTime;
    const pulses = [
      { offset: 0, startFreq: 440, endFreq: 660 },
      { offset: 0.16, startFreq: 520, endFreq: 780 },
    ];
    for (const p of pulses) {
      const start = t + p.offset;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(p.startFreq, start);
      osc.frequency.exponentialRampToValueAtTime(p.endFreq, start + 0.12);

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1500, start);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.14, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.14);

      osc.connect(lp);
      lp.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.15);
    }

    this.startRedZoneSiren();
    this.triggerRedZoneVoiceCycle();
  }

  playRedZoneTagged(): void {
    this.stopRedZoneSiren();
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const notes = [784, 1175, 1568];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const start = t + idx * 0.06;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.16, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.26);
    });
  }

  playTutorialStageClear(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const notes = [659.25, 987.77];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const start = t + idx * 0.075;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.15, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.24);
    });
  }

  playUiSfx(type: UiSfxType = 'click'): void {
    if (this.disposed || this.muted || !this.uiSfxEnabled) return;

    if (type === 'hover') {
      const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (nowPerf - this.lastUiHoverAt < 70) return;
      if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
      const clickEntry = this.uiSfxBuffers.click;
      if (!clickEntry) return;
      this.lastUiHoverAt = nowPerf;

      const ctx = this.ctx;
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = clickEntry.buffer;
      src.playbackRate.value = 1.38 + (Math.random() * 0.06 - 0.03);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.13, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

      src.connect(gain);
      gain.connect(this.masterGain);
      try {
        src.start(now, clickEntry.trimStart);
        src.stop(now + 0.05);
      } catch {
        // Ignore offset edge cases
      }
      return;
    }

    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    if (!this.uiSfxDecodeStarted) {
      this.preloadUiSfxSamples();
    }

    const assetKey: UiSfxAssetKey = type;
    const requestedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const ctx = this.ctx;

    const triggerBuffer = () => {
      if (this.disposed || this.muted || !this.uiSfxEnabled || this.ctx !== ctx || !this.masterGain) return;
      if (ctx.state !== 'running') return;
      const entry = this.uiSfxBuffers[assetKey];
      if (!entry) return;

      const now = ctx.currentTime;
      const cfg = UI_SFX_CONFIG[assetKey];
      const src = ctx.createBufferSource();
      src.buffer = entry.buffer;
      src.playbackRate.value = cfg.jitter ? 0.98 + Math.random() * 0.04 : 1.0;

      const gain = ctx.createGain();
      src.connect(gain);
      gain.connect(this.masterGain);

      try {
        if (assetKey === 'toggle') {
          gain.gain.setValueAtTime(0, now);
          gain.gain.linearRampToValueAtTime(0.46, now + 0.004);
          gain.gain.setValueAtTime(0.46, now + 0.185);
          gain.gain.linearRampToValueAtTime(0.0001, now + 0.22);
          src.start(now, entry.trimStart);
          src.stop(now + 0.225);
        } else if (assetKey === 'back') {
          gain.gain.setValueAtTime(0.42, now);
          gain.gain.setValueAtTime(0.42, now + 0.19);
          gain.gain.linearRampToValueAtTime(0.0001, now + 0.26);
          src.start(now, entry.trimStart);
          src.stop(now + 0.27);
        } else {
          gain.gain.setValueAtTime(cfg.gain, now);
          src.start(now, entry.trimStart);
        }
      } catch {
        // Ignore offset edge cases
      }
    };

    const schedulePlay = () => {
      if (this.uiSfxBuffers[assetKey]) {
        triggerBuffer();
        return;
      }
      const pending = this.uiSfxDecodePromises[assetKey];
      if (!pending) return;
      void pending.then(() => {
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (now - requestedAt < 250) {
          triggerBuffer();
        }
      });
    };

    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => {
          if (this.ctx === ctx && ctx.state === 'running') {
            schedulePlay();
          }
        })
        .catch(() => {});
      return;
    }

    if (ctx.state !== 'running') return;
    schedulePlay();
  }

  dispose(): void {
    this.disposed = true;
    this.stopRedZoneSiren();
    this.setRearDanger(0);
    for (const id of Array.from(this.panners.keys())) {
      this.removeEntity(id);
    }
    try {
      this.rearOscMain?.stop();
      this.rearOscSub?.stop();
      this.rearLfo?.stop();
    } catch {
      // Ignore already stopped oscillators
    }
    this.footstepBanks.sports_yard.buffer = null;
    this.footstepBanks.sports_yard.slices = [];
    this.footstepBanks.sunken_oasis.buffer = null;
    this.footstepBanks.sunken_oasis.slices = [];
    this.uiSfxBuffers = {};
    this.uiSfxDecodePromises = {};
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
