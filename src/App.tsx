import { loadAvatarConfig, avatarStorageKey, type AvatarConfig } from './shared/avatarCatalog.ts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud.tsx';
import type { DecoyRevealBanner } from './components/GameHud.tsx';
import { LeaderboardOverlay } from './components/LeaderboardOverlay.tsx';
import { LobbyOverlay } from './components/LobbyOverlay.tsx';
import { TutorialCompletionModal } from './components/TutorialHud.tsx';
import { BackstabberEngine } from './game/scene.ts';
import type { UiSfxType } from './game/scene.ts';
import type { ArenaMapId, GraphicsQuality } from './game/maps/types.ts';
import { useHudScale } from './hooks/useViewportScale.ts';
import { setActiveArenaMap } from './shared/arena.ts';
import { RoomSimulation } from './shared/simulation.ts';
import { TUTORIAL_STAGES } from './shared/tutorial.ts';
import type { TutorialHudState } from './shared/tutorial.ts';
import { GAME_CONSTANTS, sanitizePlayerName } from './shared/types.ts';
import type { ClientMessage, GameEvent, RoomSnapshot, ServerMessage } from './shared/types.ts';

type AppMode = 'menu' | 'solo' | 'multiplayer';

interface ReconnectSession {
  code: string;
  playerId: string;
  reconnectToken: string;
}

const RECONNECT_STORAGE_KEY = 'backstabber_reconnect';
const UI_SFX_STORAGE_KEY = 'backstabber_ui_sfx_enabled';

function readStoredReconnectSession(): ReconnectSession | null {
  try {
    const raw = window.sessionStorage.getItem(RECONNECT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ReconnectSession>;
    if (
      parsed &&
      typeof parsed.code === 'string' &&
      parsed.code.length === 4 &&
      typeof parsed.playerId === 'string' &&
      parsed.playerId.length > 0 &&
      typeof parsed.reconnectToken === 'string' &&
      parsed.reconnectToken.length > 0
    ) {
      return {
        code: parsed.code,
        playerId: parsed.playerId,
        reconnectToken: parsed.reconnectToken,
      };
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BackstabberEngine | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const soloSimRef = useRef<RoomSimulation | null>(null);
  const soloIntervalRef = useRef<number | null>(null);
  const hudScale = useHudScale();

  const [mode, setMode] = useState<AppMode>('menu');
  const [avatarConfig, setAvatarConfig] = useState(loadAvatarConfig);
  const [playerName, setPlayerName] = useState<string>(() => {
    try {
      return (
        window.localStorage.getItem('backstabber_name') ||
        window.sessionStorage.getItem('backstabber_name') ||
        'Guest'
      );
    } catch {
      return 'Guest';
    }
  });
  const [joinCode, setJoinCode] = useState('');
  const [mouseSensitivity, setMouseSensitivity] = useState<number>(() => {
    try {
      const saved = window.localStorage.getItem('backstabber_mouse_sensitivity');
      if (saved !== null) {
        const parsed = Number.parseFloat(saved);
        if (Number.isFinite(parsed)) {
          return Math.min(3.0, Math.max(0.1, Math.round(parsed * 10) / 10));
        }
      }
    } catch {
      // Ignore storage errors
    }
    return 1.0;
  });
  const [nightMode, setNightMode] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('backstabber_night_mode') === 'true';
    } catch {
      return false;
    }
  });
  const [graphicsQuality, setGraphicsQuality] = useState<GraphicsQuality>(() => {
    try {
      const saved = window.localStorage.getItem('backstabber_graphics_quality');
      if (saved === 'high' || saved === 'medium' || saved === 'low') {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return 'high';
  });
  const [selectedMap, setSelectedMap] = useState<ArenaMapId>(() => {
    try {
      const saved = window.localStorage.getItem('backstabber_arena_map');
      if (saved === 'sports_yard' || saved === 'sunken_oasis') {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return 'sports_yard';
  });
  const [error, setError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);

  const [localPlayerId, setLocalPlayerId] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [autoRun, setAutoRun] = useState(false);
  const [pointerLocked, setPointerLocked] = useState(false);
  const [muted, setMuted] = useState(false);
  const [uiSfxEnabled, setUiSfxEnabled] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(UI_SFX_STORAGE_KEY) !== 'false';
    } catch {
      return true;
    }
  });
  const [rearDanger, setRearDanger] = useState(0);
  const [hackBuffer, setHackBuffer] = useState('');
  const [hackFeedback, setHackFeedback] = useState<'idle' | 'error' | 'success'>('idle');
  const [dashFxKey, setDashFxKey] = useState(0);
  const [eliminatedBy, setEliminatedBy] = useState<string | null>(null);
  const [decoyReveal, setDecoyReveal] = useState<DecoyRevealBanner | null>(null);
  const [canPunchDisplace, setCanPunchDisplace] = useState(false);
  const [webglLost, setWebglLost] = useState(false);
  const [isSoftwareGl, setIsSoftwareGl] = useState(false);
  const [uiNow, setUiNow] = useState(() => Date.now());
  const [codeLockoutUntil, setCodeLockoutUntil] = useState<number>(0);

  // Interactive How-to-Play Tutorial state
  const [tutorialMode, setTutorialMode] = useState(false);
  const [tutorialStageIndex, setTutorialStageIndex] = useState(0);
  const [tutorialCleared, setTutorialCleared] = useState(false);
  const [tutorialCompleteOpen, setTutorialCompleteOpen] = useState(false);
  const [tutorialStatusText, setTutorialStatusText] = useState('Walk & look around');
  const [tutorialProgressPct, setTutorialProgressPct] = useState(0);
  const [tutorialTip, setTutorialTip] = useState<string | null>(null);
  const [tutorialMoveDone, setTutorialMoveDone] = useState(false);
  const [tutorialLookDone, setTutorialLookDone] = useState(false);
  const [tutorialDecoyStepB, setTutorialDecoyStepB] = useState(false);

  // Mutable refs for zero-stale-closure callbacks inside the persistent Three.js engine
  const modeRef = useRef<AppMode>(mode);
  const localIdRef = useRef<string | null>(localPlayerId);
  const snapshotRef = useRef<RoomSnapshot | null>(snapshot);
  const hackBufferRef = useRef<string>(hackBuffer);
  const codeLockoutUntilRef = useRef<number>(codeLockoutUntil);
  const mouseSensitivityRef = useRef<number>(mouseSensitivity);
  const nightModeRef = useRef<boolean>(nightMode);
  const graphicsQualityRef = useRef<GraphicsQuality>(graphicsQuality);
  const selectedMapRef = useRef<ArenaMapId>(selectedMap);
  const uiSfxEnabledRef = useRef<boolean>(uiSfxEnabled);
  const feedbackTimerRef = useRef<number | null>(null);
  const decoyRevealRef = useRef<DecoyRevealBanner | null>(decoyReveal);
  const decoyRevealTimerRef = useRef<number | null>(null);
  const reconnectSessionRef = useRef<ReconnectSession | null>(readStoredReconnectSession());
  const reconnectTimerRef = useRef<number | null>(null);
  const reconnectAttemptRef = useRef<number>(0);
  const serverTimeOffsetRef = useRef<number>(0);
  const hasServerClockSyncRef = useRef<boolean>(false);

  const tutorialModeRef = useRef<boolean>(tutorialMode);
  const tutorialStageIndexRef = useRef<number>(tutorialStageIndex);
  const tutorialClearedRef = useRef<boolean>(tutorialCleared);
  const tutorialCompleteOpenRef = useRef<boolean>(tutorialCompleteOpen);
  const tutorialClearTimerRef = useRef<number | null>(null);
  const tutorialTipTimerRef = useRef<number | null>(null);
  const tutorialStageEnteredAtRef = useRef<number>(0);
  const tutDecoyTrappedAtRef = useRef<number>(0);
  const tutMovedDistRef = useRef<number>(0);
  const tutLookedRadRef = useRef<number>(0);
  const tutReadHoldMsRef = useRef<number>(0);
  const tutLastPosRef = useRef<{ x: number; z: number } | null>(null);

  modeRef.current = mode;
  localIdRef.current = localPlayerId;
  snapshotRef.current = snapshot;
  hackBufferRef.current = hackBuffer;
  codeLockoutUntilRef.current = codeLockoutUntil;
  mouseSensitivityRef.current = mouseSensitivity;
  nightModeRef.current = nightMode;
  graphicsQualityRef.current = graphicsQuality;
  selectedMapRef.current = selectedMap;
  uiSfxEnabledRef.current = uiSfxEnabled;
  decoyRevealRef.current = decoyReveal;
  tutorialModeRef.current = tutorialMode;
  tutorialStageIndexRef.current = tutorialStageIndex;
  tutorialClearedRef.current = tutorialCleared;
  tutorialCompleteOpenRef.current = tutorialCompleteOpen;

  const handleNameChange = useCallback((name: string) => {
    setPlayerName(name);
    try {
      window.localStorage.setItem('backstabber_name', name);
      window.sessionStorage.setItem('backstabber_name', name);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleMouseSensitivityChange = useCallback((value: number) => {
    const clamped = Math.min(3.0, Math.max(0.1, Math.round(value * 10) / 10));
    mouseSensitivityRef.current = clamped;
    setMouseSensitivity(clamped);
    try {
      window.localStorage.setItem('backstabber_mouse_sensitivity', clamped.toFixed(1));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleNightModeChange = useCallback((enabled: boolean) => {
    nightModeRef.current = enabled;
    setNightMode(enabled);
    try {
      window.localStorage.setItem('backstabber_night_mode', enabled ? 'true' : 'false');
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleGraphicsQualityChange = useCallback((quality: GraphicsQuality) => {
    graphicsQualityRef.current = quality;
    setGraphicsQuality(quality);
    try {
      window.localStorage.setItem('backstabber_graphics_quality', quality);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleSelectMap = useCallback((mapId: ArenaMapId) => {
    selectedMapRef.current = mapId;
    setSelectedMap(mapId);
    setActiveArenaMap(mapId);
    engineRef.current?.loadMap(mapId);
    try {
      window.localStorage.setItem('backstabber_arena_map', mapId);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const sendWs = useCallback((msg: ClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  const getServerNow = useCallback(() => Date.now() + serverTimeOffsetRef.current, []);

  const syncServerClock = useCallback((serverTime: number) => {
    if (!Number.isFinite(serverTime)) return;
    const sampleOffset = serverTime - Date.now();
    if (!hasServerClockSyncRef.current || Math.abs(sampleOffset - serverTimeOffsetRef.current) > 2500) {
      serverTimeOffsetRef.current = sampleOffset;
      hasServerClockSyncRef.current = true;
    } else {
      serverTimeOffsetRef.current += (sampleOffset - serverTimeOffsetRef.current) * 0.15;
    }
  }, []);

  const flashHackBuffer = useCallback((kind: 'error' | 'success') => {
    if (feedbackTimerRef.current) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    setHackFeedback(kind);
    feedbackTimerRef.current = window.setTimeout(() => {
      setHackFeedback('idle');
      setHackBuffer('');
      hackBufferRef.current = '';
    }, kind === 'error' ? 260 : 220);
  }, []);

  const clearDecoyReveal = useCallback(() => {
    if (decoyRevealTimerRef.current !== null) {
      window.clearTimeout(decoyRevealTimerRef.current);
      decoyRevealTimerRef.current = null;
    }
    decoyRevealRef.current = null;
    setDecoyReveal(null);
  }, []);

  const showTutorialTip = useCallback((message: string) => {
    if (tutorialTipTimerRef.current !== null) {
      window.clearTimeout(tutorialTipTimerRef.current);
      tutorialTipTimerRef.current = null;
    }
    setTutorialTip(message);
    tutorialTipTimerRef.current = window.setTimeout(() => {
      tutorialTipTimerRef.current = null;
      setTutorialTip(null);
    }, 4500);
  }, []);

  const resetTutorialTimersAndProgress = useCallback(() => {
    if (tutorialClearTimerRef.current !== null) {
      window.clearTimeout(tutorialClearTimerRef.current);
      tutorialClearTimerRef.current = null;
    }
    if (tutorialTipTimerRef.current !== null) {
      window.clearTimeout(tutorialTipTimerRef.current);
      tutorialTipTimerRef.current = null;
    }
    tutorialStageIndexRef.current = 0;
    tutorialClearedRef.current = false;
    tutorialCompleteOpenRef.current = false;
    tutorialStageEnteredAtRef.current = Date.now();
    tutDecoyTrappedAtRef.current = 0;
    setTutorialStageIndex(0);
    setTutorialCleared(false);
    setTutorialCompleteOpen(false);
    setTutorialTip(null);
    setTutorialProgressPct(0);
    setTutorialMoveDone(false);
    setTutorialLookDone(false);
    setTutorialDecoyStepB(false);
    setTutorialStatusText('Walk & look around');
    tutMovedDistRef.current = 0;
    tutLookedRadRef.current = 0;
    tutReadHoldMsRef.current = 0;
    tutLastPosRef.current = null;
  }, []);

  const completeTutorialStage = useCallback((stageIdx: number) => {
    if (!tutorialModeRef.current || tutorialClearedRef.current) return;
    if (tutorialStageIndexRef.current !== stageIdx) return;
    if (Date.now() - tutorialStageEnteredAtRef.current < 600) return;

    tutorialClearedRef.current = true;
    setTutorialCleared(true);
    setTutorialProgressPct(100);
    setTutorialStatusText('STAGE CLEARED!');
    setTutorialTip(null);
    engineRef.current?.audio.playTutorialStageClear();

    if (tutorialClearTimerRef.current !== null) {
      window.clearTimeout(tutorialClearTimerRef.current);
      tutorialClearTimerRef.current = null;
    }

    tutorialClearTimerRef.current = window.setTimeout(() => {
      tutorialClearTimerRef.current = null;
      const sim = soloSimRef.current;
      if (!sim || !tutorialModeRef.current || !sim.tutorialMode) return;

      if (stageIdx >= TUTORIAL_STAGES.length - 1) {
        sim.setTutorialFrozen(true);
        tutorialCompleteOpenRef.current = true;
        setTutorialCompleteOpen(true);
        engineRef.current?.exitPointerLock();
        document.exitPointerLock?.();
        return;
      }

      const nextStageIdx = stageIdx + 1;
      const meta = TUTORIAL_STAGES[nextStageIdx];
      const now = Date.now();
      tutorialStageIndexRef.current = nextStageIdx;
      tutorialClearedRef.current = false;
      tutorialStageEnteredAtRef.current = now;
      tutDecoyTrappedAtRef.current = 0;
      setTutorialStageIndex(nextStageIdx);
      setTutorialCleared(false);
      setTutorialProgressPct(0);
      setTutorialMoveDone(false);
      setTutorialLookDone(false);
      setTutorialDecoyStepB(false);
      setHackBuffer('');
      hackBufferRef.current = '';
      setHackFeedback('idle');
      setCanPunchDisplace(false);
      clearDecoyReveal();
      tutMovedDistRef.current = 0;
      tutLookedRadRef.current = 0;
      tutReadHoldMsRef.current = 0;
      tutLastPosRef.current = null;

      sim.setTutorialStage(nextStageIdx, now, !meta.forceSnapOnEnter);
      const nextSnap = sim.getSnapshot(now);
      setSnapshot(nextSnap);
      snapshotRef.current = nextSnap;
      engineRef.current?.applySnapshot(nextSnap, meta.forceSnapOnEnter);
    }, 900);
  }, [clearDecoyReveal]);

  const processGameEvent = useCallback(
    (event: GameEvent) => {
      engineRef.current?.handleGameEvent(event);
      const myId = localIdRef.current;

      if (event.type === 'ELIMINATION') {
        if (event.attackerId === myId) {
          flashHackBuffer('success');
          if (tutorialModeRef.current) {
            if (tutorialStageIndexRef.current === 2) {
              completeTutorialStage(2);
            } else if (tutorialStageIndexRef.current === 5) {
              completeTutorialStage(5);
            } else if (tutorialStageIndexRef.current === 8) {
              completeTutorialStage(8);
            }
          }
        }
        if (event.victimId === myId) {
          if (tutorialModeRef.current && soloSimRef.current?.tutorialMode) {
            setHackBuffer('');
            hackBufferRef.current = '';
            clearDecoyReveal();
            setEliminatedBy(null);
            const now = Date.now();
            soloSimRef.current.setTutorialStage(tutorialStageIndexRef.current, now, false);
            const recovered = soloSimRef.current.getSnapshot(now);
            setSnapshot(recovered);
            snapshotRef.current = recovered;
            engineRef.current?.applySnapshot(recovered, true);
            showTutorialTip('Keep your back to cover and watch the Red Zone!');
          } else {
            setEliminatedBy(event.attackerName);
            setHackBuffer('');
            hackBufferRef.current = '';
            clearDecoyReveal();
          }
        } else if (decoyRevealRef.current?.typerId === event.victimId) {
          clearDecoyReveal();
        }
      } else if (event.type === 'PUNCH_DISPLACE') {
        if (
          tutorialModeRef.current &&
          event.attackerId === myId &&
          tutorialStageIndexRef.current === 3
        ) {
          completeTutorialStage(3);
        }
      } else if (event.type === 'GADGET_USED') {
        if (tutorialModeRef.current && event.playerId === myId) {
          if (event.gadget === 'dash' && tutorialStageIndexRef.current === 4) {
            completeTutorialStage(4);
          } else if (event.gadget === 'smoke' && tutorialStageIndexRef.current === 6) {
            completeTutorialStage(6);
          }
        }
      } else if (event.type === 'RED_ZONE_TAGGED') {
        if (
          tutorialModeRef.current &&
          event.playerId === myId &&
          tutorialStageIndexRef.current === 7
        ) {
          completeTutorialStage(7);
        }
      } else if (event.type === 'DECOY_HIT') {
        if (event.typerId === myId) {
          flashHackBuffer('error');
        }
        if (event.ownerId === myId && event.typerCode) {
          const now = getServerNow();
          if (tutorialModeRef.current && tutorialStageIndexRef.current === 5) {
            tutDecoyTrappedAtRef.current = Date.now();
          }
          const durationMs = Math.max(0, event.stunDurationMs || GAME_CONSTANTS.STUN_DURATION_MS);
          if (decoyRevealTimerRef.current !== null) {
            window.clearTimeout(decoyRevealTimerRef.current);
            decoyRevealTimerRef.current = null;
          }
          if (durationMs > 0) {
            const nextReveal: DecoyRevealBanner = {
              typerId: event.typerId,
              typerName: event.typerName,
              typerCode: event.typerCode,
              expiresAt: event.stunnedUntil,
              durationMs,
              serverHitAt: event.stunnedUntil - durationMs,
              serverStunnedUntil: event.stunnedUntil,
            };
            decoyRevealRef.current = nextReveal;
            setDecoyReveal(nextReveal);
            setUiNow(now);
            const timeoutMs = Math.max(50, event.stunnedUntil - now);
            decoyRevealTimerRef.current = window.setTimeout(() => {
              decoyRevealTimerRef.current = null;
              decoyRevealRef.current = null;
              setDecoyReveal(null);
            }, timeoutMs);
          } else {
            clearDecoyReveal();
          }
        }
      } else if (event.type === 'CODE_MISS') {
        if (event.playerId === myId) {
          flashHackBuffer('error');
        }
      } else if (event.type === 'CODE_LOCKOUT') {
        if (event.playerId === myId) {
          const now = getServerNow();
          const until = now + Math.max(0, event.lockoutMs);
          codeLockoutUntilRef.current = until;
          setCodeLockoutUntil(until);
          setUiNow(now);
          flashHackBuffer('error');
          setHackBuffer('');
          hackBufferRef.current = '';
        }
      } else if (event.type === 'RED_ZONE_PENALTY') {
        if (event.victimId === myId) {
          if (tutorialModeRef.current && soloSimRef.current?.tutorialMode) {
            setHackBuffer('');
            hackBufferRef.current = '';
            clearDecoyReveal();
            setEliminatedBy(null);
            const now = Date.now();
            soloSimRef.current.setTutorialStage(tutorialStageIndexRef.current, now, false);
            const recovered = soloSimRef.current.getSnapshot(now);
            setSnapshot(recovered);
            snapshotRef.current = recovered;
            engineRef.current?.applySnapshot(recovered, true);
            showTutorialTip(
              tutorialStageIndexRef.current === 7
                ? 'Rotate to the center Red Zone before the timer hits zero!'
                : 'Keep your back to cover and watch the Red Zone!',
            );
          } else {
            setEliminatedBy('Red Zone');
            setHackBuffer('');
            hackBufferRef.current = '';
            clearDecoyReveal();
          }
        } else if (decoyRevealRef.current?.typerId === event.victimId) {
          clearDecoyReveal();
        }
      }
    },
    [clearDecoyReveal, completeTutorialStage, flashHackBuffer, getServerNow, showTutorialTip],
  );

  const toggleMute = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const next = !engine.audio.isMuted();
    engine.audio.setMuted(next);
    setMuted(next);
    if (!next && uiSfxEnabledRef.current) {
      engine.playUiSfx('toggle');
    }
  }, []);

  const toggleUiSfx = useCallback(() => {
    const next = !uiSfxEnabledRef.current;
    uiSfxEnabledRef.current = next;
    setUiSfxEnabled(next);
    try {
      window.localStorage.setItem(UI_SFX_STORAGE_KEY, next ? 'true' : 'false');
    } catch {
      // Ignore storage errors
    }
    const engine = engineRef.current;
    if (next) {
      engine?.setUiSfxEnabled(true);
      engine?.playUiSfx('toggle');
    } else {
      engine?.setUiSfxEnabled(false);
    }
  }, []);

  const handleSensitivityRelease = useCallback(() => {
    if (!uiSfxEnabledRef.current || document.pointerLockElement) return;
    engineRef.current?.playUiSfx('toggle');
  }, []);

  const stopSoloLoop = useCallback(() => {
    if (soloIntervalRef.current !== null) {
      window.clearInterval(soloIntervalRef.current);
      soloIntervalRef.current = null;
    }
    soloSimRef.current = null;
  }, []);

  const saveReconnectSession = useCallback((session: ReconnectSession) => {
    reconnectSessionRef.current = session;
    try {
      window.sessionStorage.setItem(RECONNECT_STORAGE_KEY, JSON.stringify(session));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const clearReconnectSession = useCallback(() => {
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    reconnectAttemptRef.current = 0;
    reconnectSessionRef.current = null;
    try {
      window.sessionStorage.removeItem(RECONNECT_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const closeSocket = useCallback((sendLeave = true) => {
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    const ws = wsRef.current;
    if (ws) {
      wsRef.current = null;
      try {
        if (sendLeave && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'LEAVE_ROOM' } satisfies ClientMessage));
        }
        ws.close();
      } catch {
        // Ignore close errors
      }
    }
  }, []);

  // Mount Three.js engine ONCE in isolated ref container
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const engine = new BackstabberEngine(container, {
      onSendMove: (x, y, z, rotY) => {
        const currentMode = modeRef.current;
        const myId = localIdRef.current;
        if (!myId) return;
        if (currentMode === 'solo' && soloSimRef.current) {
          soloSimRef.current.updatePlayerTransform(myId, x, y, z, rotY, Date.now());
        } else if (currentMode === 'multiplayer') {
          sendWs({ type: 'MOVE', x, y, z, rotY });
        }
      },
      onAutoRunChange: setAutoRun,
      onPointerLockChange: (locked) => {
        setPointerLocked(locked);
      },
      onRearDangerChange: (intensity) => {
        setRearDanger(intensity);
      },
      onDashTrigger: () => {
        const snap = snapshotRef.current;
        const myId = localIdRef.current;
        if (!snap || !myId || snap.phase !== 'playing') return;
        const me = snap.players.find((p) => p.id === myId);
        const now = getServerNow();
        if (!me || !me.alive || me.stunnedUntil > now || me.dashReadyAt > now) return;

        if (modeRef.current === 'solo' && soloSimRef.current) {
          if (soloSimRef.current.useDash(myId, now)) {
            engine.triggerLocalDash();
            setDashFxKey((k) => k + 1);
            const nextSnap = soloSimRef.current.getSnapshot(now);
            setSnapshot(nextSnap);
            engine.applySnapshot(nextSnap);
          }
        } else if (modeRef.current === 'multiplayer') {
          sendWs({ type: 'USE_DASH' });
          engine.triggerLocalDash();
          setDashFxKey((k) => k + 1);
        }
      },
      onDecoyTrigger: () => {
        const snap = snapshotRef.current;
        const myId = localIdRef.current;
        if (!snap || !myId || snap.phase !== 'playing') return;
        const me = snap.players.find((p) => p.id === myId);
        const now = getServerNow();
        if (!me || !me.alive || me.stunnedUntil > now || me.decoyReadyAt > now) return;

        if (modeRef.current === 'solo' && soloSimRef.current) {
          if (soloSimRef.current.useDecoy(myId, now)) {
            const nextSnap = soloSimRef.current.getSnapshot(now);
            setSnapshot(nextSnap);
            engine.applySnapshot(nextSnap);
          }
        } else if (modeRef.current === 'multiplayer') {
          sendWs({ type: 'USE_DECOY' });
        }
      },
      onSmokeTrigger: () => {
        const snap = snapshotRef.current;
        const myId = localIdRef.current;
        if (!snap || !myId || snap.phase !== 'playing') return;
        const me = snap.players.find((p) => p.id === myId);
        const now = getServerNow();
        if (!me || !me.alive || me.stunnedUntil > now || me.smokeReadyAt > now) return;

        if (modeRef.current === 'solo' && soloSimRef.current) {
          if (soloSimRef.current.useSmoke(myId, now)) {
            const nextSnap = soloSimRef.current.getSnapshot(now);
            setSnapshot(nextSnap);
            engine.applySnapshot(nextSnap);
          }
        } else if (modeRef.current === 'multiplayer') {
          sendWs({ type: 'USE_SMOKE' });
        }
      },
      onPunchPromptChange: (visible) => {
        if (!GAME_CONSTANTS.ENABLE_PUNCH_DISPLACE) return;
        if (
          tutorialModeRef.current &&
          tutorialStageIndexRef.current !== 3 &&
          tutorialStageIndexRef.current !== 8
        ) {
          setCanPunchDisplace(false);
          return;
        }
        setCanPunchDisplace(visible);
      },
      onCameraLook: (deltaRad) => {
        if (
          tutorialModeRef.current &&
          tutorialStageIndexRef.current === 0 &&
          !tutorialClearedRef.current
        ) {
          tutLookedRadRef.current += deltaRad;
        }
      },
      onPunchTrigger: (targetId) => {
        if (!GAME_CONSTANTS.ENABLE_PUNCH_DISPLACE) return;
        const snap = snapshotRef.current;
        const myId = localIdRef.current;
        if (!snap || !myId || snap.phase !== 'playing') return;
        const me = snap.players.find((p) => p.id === myId);
        const now = getServerNow();
        if (!me || !me.alive || me.stunnedUntil > now || me.punchReadyAt > now) return;

        if (modeRef.current === 'solo' && soloSimRef.current) {
          if (soloSimRef.current.usePunch(myId, targetId, now)) {
            setCanPunchDisplace(false);
          }
          const nextSnap = soloSimRef.current.getSnapshot(now);
          setSnapshot(nextSnap);
          engine.applySnapshot(nextSnap);
        } else if (modeRef.current === 'multiplayer') {
          setCanPunchDisplace(false);
          sendWs({ type: 'USE_PUNCH', targetId });
        }
      },
      onDigitTyped: (digit) => {
        const snap = snapshotRef.current;
        const myId = localIdRef.current;
        if (!snap || !myId || snap.phase !== 'playing') return;
        const now = getServerNow();
        if (tutorialModeRef.current) {
          const stageIdx = tutorialStageIndexRef.current;
          const allowRevealedBotTyping =
            stageIdx === 5 &&
            (decoyRevealRef.current !== null ||
              snap.players.some((p) => p.isBot && p.alive && p.stunnedUntil > snap.serverTime));
          if (stageIdx !== 2 && stageIdx !== 8 && !allowRevealedBotTyping) {
            return;
          }
        }
        const me = snap.players.find((p) => p.id === myId);
        if (!me || !me.alive || me.stunnedUntil > now) return;

        if (now < codeLockoutUntilRef.current) {
          if (hackBufferRef.current.length > 0) {
            hackBufferRef.current = '';
            setHackBuffer('');
          }
          return;
        }

        // If a previous error/success flash is finishing, start fresh immediately
        let base = hackBufferRef.current;
        if (base.length >= 5) {
          base = '';
          if (feedbackTimerRef.current) {
            window.clearTimeout(feedbackTimerRef.current);
            feedbackTimerRef.current = null;
          }
          setHackFeedback('idle');
        }

        const next = (base + digit).slice(0, 5);
        hackBufferRef.current = next;
        setHackBuffer(next);
        engine.audio.playKeyClick(next.length - 1);

        if (next.length === 5) {
          if (modeRef.current === 'solo' && soloSimRef.current) {
            soloSimRef.current.submitCode(myId, next, now);
            const nextSnap = soloSimRef.current.getSnapshot(now);
            setSnapshot(nextSnap);
            engine.applySnapshot(nextSnap);
          } else if (modeRef.current === 'multiplayer') {
            sendWs({ type: 'TYPE_CODE', code: next });
          }
        }
      },
      onBackspace: () => {
        if (getServerNow() < codeLockoutUntilRef.current) {
          if (hackBufferRef.current.length > 0) {
            hackBufferRef.current = '';
            setHackBuffer('');
          }
          return;
        }
        const base = hackBufferRef.current;
        if (base.length === 0) return;
        const next = base.slice(0, -1);
        hackBufferRef.current = next;
        setHackBuffer(next);
        setHackFeedback('idle');
        engine.audio.playBackspace();
      },
      onMuteToggle: () => {
        const nextMuted = !engine.audio.isMuted();
        engine.audio.setMuted(nextMuted);
        setMuted(nextMuted);
        if (!nextMuted && uiSfxEnabledRef.current) {
          engine.playUiSfx('toggle');
        }
      },
      getMouseSensitivity: () => mouseSensitivityRef.current,
      onWebglContextChange: (lost) => {
        setWebglLost(lost);
      },
      initialNightMode: nightModeRef.current,
      initialMapId: selectedMapRef.current,
      initialGraphicsQuality: graphicsQualityRef.current,
      initialUiSfxEnabled: uiSfxEnabledRef.current,
    });

    engineRef.current = engine;
    setIsSoftwareGl(engine.isUsingSoftwareGl());

    return () => {
      if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
      if (decoyRevealTimerRef.current !== null) {
        window.clearTimeout(decoyRevealTimerRef.current);
        decoyRevealTimerRef.current = null;
      }
      if (tutorialClearTimerRef.current !== null) {
        window.clearTimeout(tutorialClearTimerRef.current);
        tutorialClearTimerRef.current = null;
      }
      if (tutorialTipTimerRef.current !== null) {
        window.clearTimeout(tutorialTipTimerRef.current);
        tutorialTipTimerRef.current = null;
      }
      stopSoloLoop();
      closeSocket();
      engine.dispose();
      engineRef.current = null;
    };
  }, [closeSocket, getServerNow, sendWs, stopSoloLoop]);

  const effectiveNightMode = tutorialMode
    ? false
    : mode === 'multiplayer' && snapshot
      ? snapshot.nightMode
      : nightMode;

  // Immediately sync Day / Night lighting (forced Day during Tutorial, server-synced in Multiplayer without overwriting guest preference)
  useEffect(() => {
    engineRef.current?.setNightMode(effectiveNightMode);
  }, [effectiveNightMode]);

  // Immediately sync High / Low graphics quality to the WebGL renderer
  useEffect(() => {
    engineRef.current?.setGraphicsQuality(graphicsQuality);
  }, [graphicsQuality]);

  // Sync UI SFX toggle to audio engine
  useEffect(() => {
    engineRef.current?.setUiSfxEnabled(uiSfxEnabled);
  }, [uiSfxEnabled]);

  // Delegated UI sound effects (clicks + desktop mouse hover ticks; never fires while pointer-locked)
  useEffect(() => {
    const isDisabledControl = (el: HTMLElement): boolean =>
      (el as HTMLButtonElement).disabled ||
      el.getAttribute('aria-disabled') === 'true' ||
      el.hasAttribute('disabled');

    const handlePointerDown = (e: PointerEvent) => {
      if (document.pointerLockElement) return;
      engineRef.current?.audio.unlock();
      if (!uiSfxEnabledRef.current) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      const target = (e.target as HTMLElement | null)?.closest(
        'button, [role="button"], [data-sfx]',
      ) as HTMLElement | null;
      if (!target || isDisabledControl(target)) return;

      const sfx = target.getAttribute('data-sfx');
      if (sfx === 'none') return;

      const sfxType: UiSfxType =
        sfx === 'confirm' || sfx === 'toggle' || sfx === 'back' || sfx === 'click'
          ? sfx
          : 'click';
      engineRef.current?.playUiSfx(sfxType);
    };

    const handlePointerOver = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || !uiSfxEnabledRef.current || document.pointerLockElement) {
        return;
      }

      const target = (e.target as HTMLElement | null)?.closest(
        'button, [role="button"], [data-sfx]',
      ) as HTMLElement | null;
      if (!target || isDisabledControl(target)) return;
      if (target.getAttribute('data-sfx') === 'none') return;
      if (e.relatedTarget instanceof Node && target.contains(e.relatedTarget)) return;

      engineRef.current?.playUiSfx('hover');
    };

    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('pointerover', handlePointerOver, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('pointerover', handlePointerOver, true);
    };
  }, []);

  // Immediately sync active arena map (forced Sports Yard during Tutorial without overwriting user preference)
  useEffect(() => {
    const activeMap = tutorialMode ? 'sports_yard' : selectedMap;
    setActiveArenaMap(activeMap);
    engineRef.current?.loadMap(activeMap);
  }, [selectedMap, tutorialMode]);

  // Smooth HUD countdown ticker (20Hz while decoy reveal is active, 5Hz otherwise)
  const hasActiveDecoyReveal = decoyReveal !== null;
  useEffect(() => {
    if (snapshot?.phase !== 'playing') return;
    const intervalMs = hasActiveDecoyReveal ? 50 : 200;
    setUiNow(getServerNow());
    const id = window.setInterval(() => setUiNow(getServerNow()), intervalMs);
    return () => window.clearInterval(id);
  }, [snapshot?.phase, hasActiveDecoyReveal, getServerNow]);

  // Keep Three.js engine active state synced with match phase & reconcile decoy reveal strictly with stun status
  const prevPhaseRef = useRef<string | null>(null);
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const phase = snapshot?.phase ?? null;
    const isPlaying = phase === 'playing';
    engine.setSession(isPlaying, localPlayerId);

    if (isPlaying && snapshot) {
      const justStarted = prevPhaseRef.current !== 'playing';
      if (justStarted) {
        engine.applySnapshot(snapshot, true);
        setHackBuffer('');
        hackBufferRef.current = '';
        setHackFeedback('idle');
        codeLockoutUntilRef.current = 0;
        setCodeLockoutUntil(0);
        setEliminatedBy(null);
        clearDecoyReveal();
        setCanPunchDisplace(false);
      } else if (decoyRevealRef.current) {
        const activeReveal = decoyRevealRef.current;
        const me = localPlayerId
          ? snapshot.players.find((p) => p.id === localPlayerId) ?? null
          : null;
        const trapped = snapshot.players.find((p) => p.id === activeReveal.typerId) ?? null;
        const isPostHitSnapshot = snapshot.serverTime >= activeReveal.serverHitAt;
        if (
          !me ||
          !me.alive ||
          (isPostHitSnapshot &&
            (!trapped || !trapped.alive || trapped.stunnedUntil <= snapshot.serverTime))
        ) {
          clearDecoyReveal();
        }
      }
    } else if (decoyRevealRef.current) {
      clearDecoyReveal();
    }
    prevPhaseRef.current = phase;
  }, [snapshot, localPlayerId, clearDecoyReveal]);

  const startSoloMatch = useCallback(() => {
    clearReconnectSession();
    closeSocket();
    stopSoloLoop();
    serverTimeOffsetRef.current = 0;
    hasServerClockSyncRef.current = false;
    tutorialModeRef.current = false;
    setTutorialMode(false);
    resetTutorialTimersAndProgress();
    setError(null);
    codeLockoutUntilRef.current = 0;
    setCodeLockoutUntil(0);
    engineRef.current?.audio.unlock();
    setActiveArenaMap(selectedMapRef.current);
    engineRef.current?.loadMap(selectedMapRef.current);
    engineRef.current?.setNightMode(nightModeRef.current);

    const myId = 'solo-human';
    const sim = new RoomSimulation('SOLO', (event) => {
      processGameEvent(event);
    }, true, selectedMapRef.current);

    sim.addHumanPlayer(myId, playerName.trim() || 'Guest', Date.now(), avatarConfig);
    sim.startMatch(Date.now(), GAME_CONSTANTS.SOLO_BOT_COUNT);
    soloSimRef.current = sim;

    setMode('solo');
    setLocalPlayerId(myId);
    localIdRef.current = myId;
    const firstSnap = sim.getSnapshot(Date.now());
    setSnapshot(firstSnap);
    snapshotRef.current = firstSnap;

    // 20Hz local simulation tick matching multiplayer cadence
    let lastTick = Date.now();
    soloIntervalRef.current = window.setInterval(() => {
      const activeSim = soloSimRef.current;
      if (!activeSim) return;
      const now = Date.now();
      const dt = (now - lastTick) / 1000;
      lastTick = now;

      if (activeSim.phase === 'playing') {
        activeSim.step(dt, now);
      }
      const nextSnap = activeSim.getSnapshot(now);
      setSnapshot(nextSnap);
      engineRef.current?.applySnapshot(nextSnap);
    }, GAME_CONSTANTS.TICK_INTERVAL_MS);

    // Request Pointer Lock right on user click
    engineRef.current?.requestPointerLock();
  }, [avatarConfig, closeSocket, playerName, processGameEvent, resetTutorialTimersAndProgress, stopSoloLoop]);

  const startTutorialMatch = useCallback(() => {
    clearReconnectSession();
    closeSocket();
    stopSoloLoop();
    serverTimeOffsetRef.current = 0;
    hasServerClockSyncRef.current = false;
    resetTutorialTimersAndProgress();
    setError(null);
    codeLockoutUntilRef.current = 0;
    setCodeLockoutUntil(0);
    engineRef.current?.audio.unlock();

    // Launch Tutorial strictly on Sports Yard (Day Mode) without mutating saved user preferences
    tutorialModeRef.current = true;
    setTutorialMode(true);
    tutorialStageEnteredAtRef.current = Date.now();
    tutDecoyTrappedAtRef.current = 0;
    setActiveArenaMap('sports_yard');
    engineRef.current?.loadMap('sports_yard');
    engineRef.current?.setNightMode(false);

    const myId = 'solo-human';
    const sim = new RoomSimulation(
      'TUTORIAL',
      (event) => {
        processGameEvent(event);
      },
      true,
      'sports_yard',
      true,
    );

    sim.addHumanPlayer(myId, playerName.trim() || 'Guest', Date.now(), avatarConfig);
    sim.startMatch(Date.now(), 1);
    soloSimRef.current = sim;

    setMode('solo');
    setLocalPlayerId(myId);
    localIdRef.current = myId;
    const firstSnap = sim.getSnapshot(Date.now());
    setSnapshot(firstSnap);
    snapshotRef.current = firstSnap;

    // 20Hz Tutorial simulation & strict stage-gated telemetry tick
    let lastTick = Date.now();
    soloIntervalRef.current = window.setInterval(() => {
      const activeSim = soloSimRef.current;
      if (!activeSim || !activeSim.tutorialMode) return;
      const now = Date.now();
      const dt = Math.min(0.1, Math.max(0.01, (now - lastTick) / 1000));
      lastTick = now;

      if (activeSim.phase === 'playing') {
        activeSim.step(dt, now);
      }

      const nextSnap = activeSim.getSnapshot(now);
      setSnapshot(nextSnap);
      engineRef.current?.applySnapshot(nextSnap);

      if (tutorialClearedRef.current || tutorialCompleteOpenRef.current) return;

      const stageIdx = tutorialStageIndexRef.current;
      const canClearStage = now - tutorialStageEnteredAtRef.current >= 600;
      const telemetry = activeSim.getTutorialTelemetry(myId, now);
      const human = activeSim.players.get(myId);

      if (stageIdx === 0 && human) {
        if (tutLastPosRef.current) {
          tutMovedDistRef.current += Math.hypot(
            human.x - tutLastPosRef.current.x,
            human.z - tutLastPosRef.current.z,
          );
        }
        tutLastPosRef.current = { x: human.x, z: human.z };

        const moveRatio = Math.min(1, tutMovedDistRef.current / 4.5);
        const lookRatio = Math.min(1, tutLookedRadRef.current / 0.75);
        const pct = ((moveRatio + lookRatio) * 0.5) * 100;
        setTutorialProgressPct(pct);
        setTutorialMoveDone(moveRatio >= 1);
        setTutorialLookDone(lookRatio >= 1);

        if (moveRatio < 1 && lookRatio < 1) {
          setTutorialStatusText('Walk & look around');
        } else if (moveRatio < 1) {
          setTutorialStatusText('Now walk with WASD');
        } else if (lookRatio < 1) {
          setTutorialStatusText('Now look with Mouse');
        } else if (canClearStage) {
          completeTutorialStage(0);
        }
      } else if (stageIdx === 1) {
        if (telemetry.botBackCodeReadable && canClearStage) {
          tutReadHoldMsRef.current += dt * 1000;
          const pct = Math.min(100, (tutReadHoldMsRef.current / 450) * 100);
          setTutorialProgressPct(pct);
          setTutorialStatusText('Clean view! Keep looking at its back...');
          if (tutReadHoldMsRef.current >= 450) {
            completeTutorialStage(1);
          }
        } else {
          tutReadHoldMsRef.current = Math.max(0, tutReadHoldMsRef.current - dt * 450);
          setTutorialProgressPct(0);
          if (!telemetry.botLineOfSight) {
            setTutorialStatusText('Blocked by pillar — walk around it');
          } else if (!telemetry.botBehindAngleOk) {
            setTutorialStatusText(
              telemetry.botDist > 14.5
                ? `Move closer (${telemetry.botDist.toFixed(1)}m)`
                : 'Walk behind the bot’s back',
            );
          } else {
            setTutorialStatusText('Look at the code on the bot’s back');
          }
        }
      } else if (stageIdx === 2) {
        setTutorialProgressPct(0);
        setTutorialStatusText(
          telemetry.botBackCodeReadable
            ? 'Type all 5 digits (0–9)'
            : 'Stand behind the bot to read its code',
        );
      } else if (stageIdx === 3) {
        setTutorialProgressPct(0);
        if (telemetry.punchCooldownMs > 0) {
          setTutorialStatusText('Punch recharging...');
        } else if (telemetry.punchPromptReady) {
          setTutorialStatusText('Punch Ready — Left Click!');
        } else {
          setTutorialStatusText(`Flank left/right (${telemetry.botDist.toFixed(1)}m)`);
        }
      } else if (stageIdx === 4) {
        setTutorialProgressPct(0);
        setTutorialStatusText(
          telemetry.dashCooldownMs > 0 ? 'Dash recharging...' : 'Press Shift to Dash',
        );
      } else if (stageIdx === 5) {
        const trappedAt = tutDecoyTrappedAtRef.current;
        if (trappedAt > 0) {
          const postTrapMs = now - trappedAt;
          setTutorialDecoyStepB(true);
          setTutorialProgressPct(Math.min(99, (postTrapMs / 2050) * 100));
          setTutorialStatusText('Bot stunned! Real code revealed!');
          if (
            canClearStage &&
            (postTrapMs >= 2050 ||
              (!telemetry.botStunned && decoyRevealRef.current === null && postTrapMs >= 400))
          ) {
            completeTutorialStage(5);
          }
        } else if (telemetry.activePlayerDecoyCount > 0 || telemetry.decoyBaitTaking) {
          setTutorialDecoyStepB(true);
          setTutorialProgressPct(55);
          setTutorialStatusText('Bot is falling for the Decoy...');
        } else if (telemetry.decoyCooldownMs > 0) {
          setTutorialDecoyStepB(false);
          setTutorialProgressPct(0);
          setTutorialStatusText('Decoy recharging...');
        } else if (telemetry.decoyExpiredWithoutTrap) {
          setTutorialDecoyStepB(false);
          setTutorialProgressPct(0);
          setTutorialStatusText('Missed — press Q closer to the bot');
        } else {
          setTutorialDecoyStepB(false);
          setTutorialProgressPct(0);
          setTutorialStatusText('Press Q near the bot');
        }
      } else if (stageIdx === 6) {
        setTutorialProgressPct(0);
        setTutorialStatusText(
          telemetry.smokeCooldownMs > 0 ? 'Smoke recharging...' : 'Press E to drop Smoke',
        );
      } else if (stageIdx === 7) {
        if (telemetry.redZoneTagged) {
          setTutorialProgressPct(100);
          setTutorialStatusText('Safe in the Red Zone ✓');
        } else {
          const pct = Math.max(0, Math.min(95, (1 - Math.max(0, telemetry.redZoneDist - 2.3) / 10) * 100));
          setTutorialProgressPct(pct);
          setTutorialStatusText(
            `${telemetry.redZoneDist.toFixed(1)}m away · ${telemetry.redZoneTimeLeft.toFixed(1)}s left`,
          );
        }
      } else if (stageIdx === 8) {
        setTutorialProgressPct(0);
        if (telemetry.botStunned && decoyRevealRef.current) {
          setTutorialStatusText('Bot stunned! Type its code now!');
        } else if (telemetry.redZoneActive && !telemetry.redZoneTagged) {
          setTutorialStatusText(
            `Red Zone active — reach center (${telemetry.redZoneTimeLeft.toFixed(1)}s)`,
          );
        } else if (telemetry.botBackCodeReadable) {
          setTutorialStatusText('Type the bot’s 5-digit code!');
        } else {
          setTutorialStatusText('Get behind the bot & beat it!');
        }
      }
    }, GAME_CONSTANTS.TICK_INTERVAL_MS);

    engineRef.current?.requestPointerLock();
  }, [
    clearReconnectSession,
    closeSocket,
    completeTutorialStage,
    avatarConfig,
    playerName,
    processGameEvent,
    resetTutorialTimersAndProgress,
    stopSoloLoop,
  ]);

  const openMultiplayerSocket = useCallback(
    (onOpenMsg: ClientMessage, isReconnectAttempt = false) => {
      stopSoloLoop();
      closeSocket(!isReconnectAttempt);
      if (!isReconnectAttempt) {
        reconnectAttemptRef.current = 0;
      }
      setError(isReconnectAttempt ? 'Connection lost. Reconnecting...' : null);
      setConnecting(true);
      engineRef.current?.audio.unlock();

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}`;

      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setConnecting(false);
        ws.send(JSON.stringify(onOpenMsg));
      };

      ws.onmessage = (e) => {
        let msg: ServerMessage;
        try {
          msg = JSON.parse(String(e.data)) as ServerMessage;
        } catch {
          return;
        }
        if (msg.type === 'JOINED_ROOM') {
          syncServerClock(msg.snapshot.serverTime);
          reconnectAttemptRef.current = 0;
          if (reconnectTimerRef.current !== null) {
            window.clearTimeout(reconnectTimerRef.current);
            reconnectTimerRef.current = null;
          }
          if (msg.reconnectToken) {
            saveReconnectSession({
              code: msg.snapshot.code,
              playerId: msg.playerId,
              reconnectToken: msg.reconnectToken,
            });
          }
          if (msg.snapshot.mapId !== selectedMapRef.current) {
            setActiveArenaMap(msg.snapshot.mapId);
            selectedMapRef.current = msg.snapshot.mapId;
            setSelectedMap(msg.snapshot.mapId);
            engineRef.current?.loadMap(msg.snapshot.mapId);
          }
          engineRef.current?.setNightMode(msg.snapshot.nightMode);
          setMode('multiplayer');
          setLocalPlayerId(msg.playerId);
          localIdRef.current = msg.playerId;
          setSnapshot(msg.snapshot);
          snapshotRef.current = msg.snapshot;
          if (msg.snapshot.phase !== 'playing') {
            codeLockoutUntilRef.current = 0;
            setCodeLockoutUntil(0);
          }
          setError(null);
        } else if (msg.type === 'ROOM_SNAPSHOT') {
          syncServerClock(msg.snapshot.serverTime);
          if (msg.snapshot.mapId !== selectedMapRef.current) {
            setActiveArenaMap(msg.snapshot.mapId);
            selectedMapRef.current = msg.snapshot.mapId;
            setSelectedMap(msg.snapshot.mapId);
            engineRef.current?.loadMap(msg.snapshot.mapId);
          }
          engineRef.current?.setNightMode(msg.snapshot.nightMode);
          setSnapshot(msg.snapshot);
          snapshotRef.current = msg.snapshot;
          engineRef.current?.applySnapshot(msg.snapshot);
        } else if (msg.type === 'GAME_EVENT') {
          processGameEvent(msg.event);
        } else if (msg.type === 'ERROR') {
          if (msg.message === 'Reconnect expired.') {
            clearReconnectSession();
            closeSocket(false);
            setConnecting(false);
            setMode('menu');
            setSnapshot(null);
            setLocalPlayerId(null);
          }
          setError(msg.message);
        }
      };

      ws.onerror = () => {
        if (!reconnectSessionRef.current) {
          setConnecting(false);
          setError('Unable to reach multiplayer server. Try Solo Arena or retry.');
        }
      };

      ws.onclose = () => {
        if (wsRef.current === ws) {
          wsRef.current = null;
          const saved = reconnectSessionRef.current;
          if (saved) {
            const backoffDelays = [1000, 2000, 4000];
            const attempt = reconnectAttemptRef.current;
            if (attempt < backoffDelays.length) {
              reconnectAttemptRef.current = attempt + 1;
              setConnecting(true);
              setError('Connection lost. Reconnecting...');
              reconnectTimerRef.current = window.setTimeout(() => {
                reconnectTimerRef.current = null;
                const latest = reconnectSessionRef.current;
                if (!latest) return;
                openMultiplayerSocket(
                  {
                    type: 'RECONNECT_ROOM',
                    code: latest.code,
                    playerId: latest.playerId,
                    reconnectToken: latest.reconnectToken,
                  },
                  true,
                );
              }, backoffDelays[attempt]);
              return;
            }
            clearReconnectSession();
          }

          setConnecting(false);
          if (modeRef.current === 'multiplayer') {
            serverTimeOffsetRef.current = 0;
            hasServerClockSyncRef.current = false;
            setMode('menu');
            setSnapshot(null);
            setLocalPlayerId(null);
            setError('Disconnected from room.');
          }
        }
      };
    },
    [clearReconnectSession, closeSocket, processGameEvent, saveReconnectSession, stopSoloLoop, syncServerClock],
  );

  // Resume active room session automatically after tab refresh (within 10s server grace window)
  useEffect(() => {
    const saved = reconnectSessionRef.current;
    if (!saved || wsRef.current || modeRef.current !== 'menu') return;
    openMultiplayerSocket(
      {
        type: 'RECONNECT_ROOM',
        code: saved.code,
        playerId: saved.playerId,
        reconnectToken: saved.reconnectToken,
      },
      true,
    );
  }, [openMultiplayerSocket]);

  const handleCreateRoom = useCallback(() => {
    clearReconnectSession();
    openMultiplayerSocket({
      type: 'CREATE_ROOM',
      avatarConfig,
      name: sanitizePlayerName(playerName) || 'Guest',
      mapId: selectedMapRef.current,
      nightMode: nightModeRef.current,
    });
  }, [clearReconnectSession, openMultiplayerSocket, playerName, avatarConfig]);

  const handleSetRoomMap = useCallback(
    (mapId: ArenaMapId) => {
      if (
        modeRef.current === 'multiplayer' &&
        snapshotRef.current?.phase === 'lobby' &&
        snapshotRef.current.hostId === localIdRef.current
      ) {
        sendWs({ type: 'SET_MAP', mapId });
      }
    },
    [sendWs],
  );

  const handleSetRoomNightMode = useCallback(
    (enabled: boolean) => {
      if (
        modeRef.current === 'multiplayer' &&
        snapshotRef.current?.phase === 'lobby' &&
        snapshotRef.current.hostId === localIdRef.current
      ) {
        handleNightModeChange(enabled);
        sendWs({ type: 'SET_NIGHT_MODE', nightMode: enabled });
      }
    },
    [handleNightModeChange, sendWs],
  );

  function handleAvatarChange(next: AvatarConfig) {
    const staging = mode === 'multiplayer' && snapshot?.phase === 'lobby';
    const current = staging && snapshot.players.find(p => p.id === localPlayerId);
    // Keep the preferred suit when a room temporarily assigned a free one.
    const saved = current && current.avatarConfig.suitColor === next.suitColor
      ? { ...next, suitColor: avatarConfig.suitColor } : next;
    setAvatarConfig(saved);
    try { localStorage.setItem(avatarStorageKey, JSON.stringify(saved)); } catch { /* Session only */ }
    if (staging) sendWs({ type: 'SET_AVATAR', avatarConfig: next });
  }

  const handleRenamePlayer = useCallback(
    (rawName: string) => {
      const cleanName = sanitizePlayerName(rawName);
      if (!cleanName) return;
      if (modeRef.current === 'multiplayer' && snapshotRef.current?.phase === 'lobby') {
        sendWs({ type: 'RENAME_PLAYER', name: cleanName });
        handleNameChange(cleanName);
      }
    },
    [handleNameChange, sendWs],
  );

  const handleJoinRoom = useCallback(() => {
    const clean = joinCode.trim().toUpperCase().slice(0, 4);
    if (clean.length !== 4) {
      setError('Enter a 4-letter room code.');
      return;
    }
    clearReconnectSession();
    openMultiplayerSocket({
      type: 'JOIN_ROOM',
      avatarConfig,
      code: clean,
      name: sanitizePlayerName(playerName) || 'Guest',
    });
  }, [clearReconnectSession, joinCode, openMultiplayerSocket, playerName, avatarConfig]);

  const handleLeaveToMenu = useCallback(() => {
    clearReconnectSession();
    stopSoloLoop();
    closeSocket();
    serverTimeOffsetRef.current = 0;
    hasServerClockSyncRef.current = false;
    tutorialModeRef.current = false;
    setTutorialMode(false);
    resetTutorialTimersAndProgress();
    setMode('menu');
    setSnapshot(null);
    setLocalPlayerId(null);
    setHackBuffer('');
    hackBufferRef.current = '';
    codeLockoutUntilRef.current = 0;
    setCodeLockoutUntil(0);
    setEliminatedBy(null);
    clearDecoyReveal();
    setCanPunchDisplace(false);
    setError(null);
  }, [clearDecoyReveal, clearReconnectSession, closeSocket, resetTutorialTimersAndProgress, stopSoloLoop]);

  const handlePlayAgain = useCallback(() => {
    if (mode === 'solo') {
      startSoloMatch();
    } else if (mode === 'multiplayer') {
      sendWs({ type: 'PLAY_AGAIN' });
    }
  }, [mode, sendWs, startSoloMatch]);

  const localPlayer =
    snapshot && localPlayerId
      ? snapshot.players.find((p) => p.id === localPlayerId) ?? null
      : null;

  const showLobby = mode === 'menu' || (mode === 'multiplayer' && snapshot?.phase === 'lobby');
  const showHud = snapshot?.phase === 'playing' && localPlayer !== null;
  const showLeaderboard = !tutorialMode && snapshot?.phase === 'ended';

  const activeTutorialHud: TutorialHudState | null = tutorialMode
    ? {
        stageIndex: tutorialStageIndex,
        totalStages: TUTORIAL_STAGES.length,
        stage: TUTORIAL_STAGES[tutorialStageIndex],
        stageCleared: tutorialCleared,
        statusText: tutorialStatusText,
        progressPct: tutorialProgressPct,
        tip: tutorialTip,
        moveDone: tutorialMoveDone,
        lookDone: tutorialLookDone,
        decoyStepB: tutorialDecoyStepB,
      }
    : null;

  return (
    <div className={`relative w-full h-dvh overflow-hidden bg-[#070B14]${graphicsQuality === 'low' ? ' low-gfx' : ''}`}>
      {/* Dedicated Isolated WebGL Canvas Container */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 w-full h-full"
        onClick={() => {
          if (showHud && !pointerLocked && !tutorialCompleteOpen) {
            engineRef.current?.requestPointerLock();
          }
        }}
      />

      {/* WebGL Context Lost Fallback */}
      {webglLost && (
        <div className="fixed inset-0 z-50 bg-[#070B14]/95 flex items-center justify-center p-6">
          <div className="max-w-sm text-center bg-[#0C1428] border border-slate-700 rounded-xl p-6">
            <h2 className="text-lg font-bold text-white" style={{ fontFamily: 'var(--font-display)' }}>
              Graphics Context Paused
            </h2>
            <p className="mt-2 text-xs text-slate-400">
              Your browser temporarily paused WebGL rendering. Reload the page if it does not restore automatically.
            </p>
          </div>
        </div>
      )}

      {/* Lobby & Staging Overlay */}
      {showLobby && (
        <LobbyOverlay
          playerName={playerName}
          onPlayerNameChange={handleNameChange}
          joinCode={joinCode}
          onJoinCodeChange={setJoinCode}
          mouseSensitivity={mouseSensitivity}
          onMouseSensitivityChange={handleMouseSensitivityChange}
          nightMode={effectiveNightMode}
          onNightModeChange={handleNightModeChange}
          graphicsQuality={graphicsQuality}
          onGraphicsQualityChange={handleGraphicsQualityChange}
          isSoftwareGl={isSoftwareGl}
          selectedMap={selectedMap}
          onSelectMap={handleSelectMap}
          error={error}
          connecting={connecting}
          muted={muted}
          onToggleMute={toggleMute}
          uiSfxEnabled={uiSfxEnabled}
          onToggleUiSfx={toggleUiSfx}
          onSensitivityRelease={handleSensitivityRelease}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onStartSolo={startSoloMatch}
          onStartTutorial={startTutorialMatch}
          stagingSnapshot={mode === 'multiplayer' && snapshot?.phase === 'lobby' ? snapshot : null}
          localPlayerId={localPlayerId}
          onToggleFillBots={(enabled) => sendWs({ type: 'SET_FILL_BOTS', enabled })}
          onSetRoomMap={handleSetRoomMap}
          onSetRoomNightMode={handleSetRoomNightMode}
          avatarConfig={avatarConfig}
          onAvatarChange={handleAvatarChange}
          onRenamePlayer={handleRenamePlayer}
          onStartMatch={() => {
            engineRef.current?.audio.unlock();
            sendWs({ type: 'START_MATCH' });
            engineRef.current?.requestPointerLock();
          }}
          onLeaveRoom={handleLeaveToMenu}
        />
      )}

      {/* Active First-Person Tactical HUD */}
      {showHud && snapshot && localPlayer && !tutorialCompleteOpen && (
        <GameHud
          snapshot={snapshot}
          localPlayer={localPlayer}
          isSolo={mode === 'solo'}
          autoRun={autoRun}
          pointerLocked={pointerLocked}
          hackBuffer={hackBuffer}
          hackFeedback={hackFeedback}
          rearDanger={rearDanger}
          dashFxKey={dashFxKey}
          muted={muted}
          mouseSensitivity={mouseSensitivity}
          onMouseSensitivityChange={handleMouseSensitivityChange}
          onSensitivityRelease={handleSensitivityRelease}
          graphicsQuality={graphicsQuality}
          onGraphicsQualityChange={handleGraphicsQualityChange}
          eliminatedBy={eliminatedBy}
          decoyReveal={decoyReveal}
          canPunchDisplace={canPunchDisplace}
          tutorialHud={activeTutorialHud}
          hudScale={hudScale}
          now={uiNow}
          onRequestLock={() => engineRef.current?.requestPointerLock()}
          onToggleMute={toggleMute}
          onLeaveMatch={handleLeaveToMenu}
        />
      )}

      {/* Tutorial Complete Summary Modal */}
      {tutorialMode && tutorialCompleteOpen && (
        <TutorialCompletionModal
          onPlaySolo={startSoloMatch}
          onBackToLobby={handleLeaveToMenu}
        />
      )}

      {/* Anti-Brute-Force Code Lockout Indicator */}
      {showHud && !tutorialCompleteOpen && localPlayer && localPlayer.alive && codeLockoutUntil > uiNow && (
        <div className="fixed bottom-[196px] sm:bottom-[124px] inset-x-0 z-10 flex justify-center px-4 pointer-events-none">
          <div
            style={{ transform: `scale(${hudScale})`, transformOrigin: 'bottom center' }}
            className="flex items-center gap-2 px-3.5 py-1 rounded-full bg-rose-600/95 text-white border-2 border-white shadow-[0_8px_20px_rgba(225,29,72,0.32)] backdrop-blur-md"
          >
            <span className="inline-block w-2 h-2 rounded-full bg-white animate-pulse" />
            <span className="text-xs font-extrabold tracking-wider uppercase">
              Code Locked
            </span>
            <span className="text-xs font-black tabular-nums bg-rose-950/45 px-2 py-0.5 rounded-full">
              {Math.max(0.1, (codeLockoutUntil - uiNow) / 1000).toFixed(1)}s
            </span>
          </div>
        </div>
      )}

      {/* End-of-Match Leaderboard */}
      {showLeaderboard && snapshot && (
        <LeaderboardOverlay
          snapshot={snapshot}
          localPlayerId={localPlayerId}
          isSolo={mode === 'solo'}
          onPlayAgain={handlePlayAgain}
          onMainMenu={handleLeaveToMenu}
        />
      )}
    </div>
  );
}
