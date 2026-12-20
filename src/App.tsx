import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud.tsx';
import type { DecoyRevealBanner } from './components/GameHud.tsx';
import { LeaderboardOverlay } from './components/LeaderboardOverlay.tsx';
import { LobbyOverlay } from './components/LobbyOverlay.tsx';
import { BackstabberEngine } from './game/scene.ts';
import type { ArenaMapId } from './game/maps/types.ts';
import { setActiveArenaMap } from './shared/arena.ts';
import { RoomSimulation } from './shared/simulation.ts';
import { GAME_CONSTANTS } from './shared/types.ts';
import type { ClientMessage, GameEvent, RoomSnapshot, ServerMessage } from './shared/types.ts';

type AppMode = 'menu' | 'solo' | 'multiplayer';

interface ReconnectSession {
  code: string;
  playerId: string;
  reconnectToken: string;
}

const RECONNECT_STORAGE_KEY = 'backstabber_reconnect';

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

  const [mode, setMode] = useState<AppMode>('menu');
  const [playerName, setPlayerName] = useState<string>(() => {
    try {
      return window.sessionStorage.getItem('backstabber_name') || 'Guest';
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
  const [graphicsQuality, setGraphicsQuality] = useState<'high' | 'low'>(() => {
    try {
      const saved = window.localStorage.getItem('backstabber_graphics_quality');
      if (saved === 'high' || saved === 'low') {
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
  const [pointerLocked, setPointerLocked] = useState(false);
  const [muted, setMuted] = useState(false);
  const [rearDanger, setRearDanger] = useState(0);
  const [hackBuffer, setHackBuffer] = useState('');
  const [hackFeedback, setHackFeedback] = useState<'idle' | 'error' | 'success'>('idle');
  const [dashFxKey, setDashFxKey] = useState(0);
  const [eliminatedBy, setEliminatedBy] = useState<string | null>(null);
  const [decoyReveal, setDecoyReveal] = useState<DecoyRevealBanner | null>(null);
  const [canPunchDisplace, setCanPunchDisplace] = useState(false);
  const [webglLost, setWebglLost] = useState(false);
  const [uiNow, setUiNow] = useState(() => Date.now());
  const [codeLockoutUntil, setCodeLockoutUntil] = useState<number>(0);

  // Mutable refs for zero-stale-closure callbacks inside the persistent Three.js engine
  const modeRef = useRef<AppMode>(mode);
  const localIdRef = useRef<string | null>(localPlayerId);
  const snapshotRef = useRef<RoomSnapshot | null>(snapshot);
  const hackBufferRef = useRef<string>(hackBuffer);
  const codeLockoutUntilRef = useRef<number>(codeLockoutUntil);
  const mouseSensitivityRef = useRef<number>(mouseSensitivity);
  const nightModeRef = useRef<boolean>(nightMode);
  const graphicsQualityRef = useRef<'high' | 'low'>(graphicsQuality);
  const selectedMapRef = useRef<ArenaMapId>(selectedMap);
  const feedbackTimerRef = useRef<number | null>(null);
  const decoyRevealRef = useRef<DecoyRevealBanner | null>(decoyReveal);
  const decoyRevealTimerRef = useRef<number | null>(null);
  const reconnectSessionRef = useRef<ReconnectSession | null>(readStoredReconnectSession());
  const reconnectTimerRef = useRef<number | null>(null);
  const reconnectAttemptRef = useRef<number>(0);

  modeRef.current = mode;
  localIdRef.current = localPlayerId;
  snapshotRef.current = snapshot;
  hackBufferRef.current = hackBuffer;
  codeLockoutUntilRef.current = codeLockoutUntil;
  mouseSensitivityRef.current = mouseSensitivity;
  nightModeRef.current = nightMode;
  graphicsQualityRef.current = graphicsQuality;
  selectedMapRef.current = selectedMap;
  decoyRevealRef.current = decoyReveal;

  const handleNameChange = useCallback((name: string) => {
    setPlayerName(name);
    try {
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

  const handleGraphicsQualityChange = useCallback((quality: 'high' | 'low') => {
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

  const processGameEvent = useCallback(
    (event: GameEvent) => {
      engineRef.current?.handleGameEvent(event);
      const myId = localIdRef.current;

      if (event.type === 'ELIMINATION') {
        if (event.attackerId === myId) {
          flashHackBuffer('success');
        }
        if (event.victimId === myId) {
          setEliminatedBy(event.attackerName);
          setHackBuffer('');
          hackBufferRef.current = '';
          clearDecoyReveal();
        } else if (decoyRevealRef.current?.typerId === event.victimId) {
          clearDecoyReveal();
        }
      } else if (event.type === 'DECOY_HIT') {
        if (event.typerId === myId) {
          flashHackBuffer('error');
        }
        if (event.ownerId === myId && event.typerCode) {
          const now = Date.now();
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
              expiresAt: now + durationMs,
              durationMs,
              serverHitAt: event.stunnedUntil - durationMs,
              serverStunnedUntil: event.stunnedUntil,
            };
            decoyRevealRef.current = nextReveal;
            setDecoyReveal(nextReveal);
            setUiNow(now);
            decoyRevealTimerRef.current = window.setTimeout(() => {
              decoyRevealTimerRef.current = null;
              decoyRevealRef.current = null;
              setDecoyReveal(null);
            }, durationMs);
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
          const now = Date.now();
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
          setEliminatedBy('Red Zone');
          setHackBuffer('');
          hackBufferRef.current = '';
          clearDecoyReveal();
        } else if (decoyRevealRef.current?.typerId === event.victimId) {
          clearDecoyReveal();
        }
      }
    },
    [clearDecoyReveal, flashHackBuffer],
  );

  const toggleMute = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const next = !engine.audio.isMuted();
    engine.audio.setMuted(next);
    setMuted(next);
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
        const now = Date.now();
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
        const now = Date.now();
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
        const now = Date.now();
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
        setCanPunchDisplace(visible);
      },
      onPunchTrigger: (targetId) => {
        if (!GAME_CONSTANTS.ENABLE_PUNCH_DISPLACE) return;
        const snap = snapshotRef.current;
        const myId = localIdRef.current;
        if (!snap || !myId || snap.phase !== 'playing') return;
        const me = snap.players.find((p) => p.id === myId);
        const now = Date.now();
        if (!me || !me.alive || me.stunnedUntil > now || me.punchReadyAt > now) return;

        if (modeRef.current === 'solo' && soloSimRef.current) {
          if (soloSimRef.current.usePunch(myId, targetId, now)) {
            setCanPunchDisplace(false);
            const nextSnap = soloSimRef.current.getSnapshot(now);
            setSnapshot(nextSnap);
            engine.applySnapshot(nextSnap);
          }
        } else if (modeRef.current === 'multiplayer') {
          setCanPunchDisplace(false);
          sendWs({ type: 'USE_PUNCH', targetId });
        }
      },
      onDigitTyped: (digit) => {
        const snap = snapshotRef.current;
        const myId = localIdRef.current;
        if (!snap || !myId || snap.phase !== 'playing') return;
        const me = snap.players.find((p) => p.id === myId);
        const now = Date.now();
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
        if (Date.now() < codeLockoutUntilRef.current) {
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
      },
      getMouseSensitivity: () => mouseSensitivityRef.current,
      onWebglContextChange: (lost) => {
        setWebglLost(lost);
      },
      initialNightMode: nightModeRef.current,
      initialMapId: selectedMapRef.current,
      initialGraphicsQuality: graphicsQualityRef.current,
    });

    engineRef.current = engine;

    return () => {
      if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
      if (decoyRevealTimerRef.current !== null) {
        window.clearTimeout(decoyRevealTimerRef.current);
        decoyRevealTimerRef.current = null;
      }
      stopSoloLoop();
      closeSocket();
      engine.dispose();
      engineRef.current = null;
    };
  }, [closeSocket, sendWs, stopSoloLoop]);

  // Immediately sync Day / Night lighting to the live 3D arena when toggled in the Main Menu
  useEffect(() => {
    engineRef.current?.setNightMode(nightMode);
  }, [nightMode]);

  // Immediately sync High / Low graphics quality to the WebGL renderer
  useEffect(() => {
    engineRef.current?.setGraphicsQuality(graphicsQuality);
  }, [graphicsQuality]);

  // Immediately sync active arena map between shared collision state & 3D engine
  useEffect(() => {
    setActiveArenaMap(selectedMap);
    engineRef.current?.loadMap(selectedMap);
  }, [selectedMap]);

  // Smooth HUD countdown ticker (20Hz while decoy reveal is active, 10Hz otherwise)
  const hasActiveDecoyReveal = decoyReveal !== null;
  useEffect(() => {
    if (snapshot?.phase !== 'playing') return;
    const intervalMs = hasActiveDecoyReveal ? 50 : 100;
    const id = window.setInterval(() => setUiNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [snapshot?.phase, hasActiveDecoyReveal]);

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
      engine.applySnapshot(snapshot, justStarted);
      if (justStarted) {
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
    setError(null);
    codeLockoutUntilRef.current = 0;
    setCodeLockoutUntil(0);
    engineRef.current?.audio.unlock();
    setActiveArenaMap(selectedMapRef.current);
    engineRef.current?.loadMap(selectedMapRef.current);

    const myId = 'solo-human';
    const sim = new RoomSimulation('SOLO', (event) => {
      processGameEvent(event);
    }, true, selectedMapRef.current);

    sim.addHumanPlayer(myId, playerName.trim() || 'Guest', Date.now());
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
  }, [closeSocket, playerName, processGameEvent, stopSoloLoop]);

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
          if (msg.snapshot.mapId !== selectedMapRef.current) {
            setActiveArenaMap(msg.snapshot.mapId);
            selectedMapRef.current = msg.snapshot.mapId;
            setSelectedMap(msg.snapshot.mapId);
            engineRef.current?.loadMap(msg.snapshot.mapId);
          }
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
            setMode('menu');
            setSnapshot(null);
            setLocalPlayerId(null);
            setError('Disconnected from room.');
          }
        }
      };
    },
    [clearReconnectSession, closeSocket, processGameEvent, saveReconnectSession, stopSoloLoop],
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
      name: playerName.trim() || 'Guest',
      mapId: selectedMapRef.current,
    });
  }, [clearReconnectSession, openMultiplayerSocket, playerName]);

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

  const handleJoinRoom = useCallback(() => {
    const clean = joinCode.trim().toUpperCase().slice(0, 4);
    if (clean.length !== 4) {
      setError('Enter a 4-letter room code.');
      return;
    }
    clearReconnectSession();
    openMultiplayerSocket({ type: 'JOIN_ROOM', code: clean, name: playerName.trim() || 'Guest' });
  }, [clearReconnectSession, joinCode, openMultiplayerSocket, playerName]);

  const handleLeaveToMenu = useCallback(() => {
    clearReconnectSession();
    stopSoloLoop();
    closeSocket();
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
  }, [clearDecoyReveal, clearReconnectSession, closeSocket, stopSoloLoop]);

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
  const showLeaderboard = snapshot?.phase === 'ended';

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#070B14]">
      {/* Dedicated Isolated WebGL Canvas Container */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 w-full h-full"
        onClick={() => {
          if (showHud && !pointerLocked) {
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
          nightMode={nightMode}
          onNightModeChange={handleNightModeChange}
          graphicsQuality={graphicsQuality}
          onGraphicsQualityChange={handleGraphicsQualityChange}
          selectedMap={selectedMap}
          onSelectMap={handleSelectMap}
          error={error}
          connecting={connecting}
          muted={muted}
          onToggleMute={toggleMute}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onStartSolo={startSoloMatch}
          stagingSnapshot={mode === 'multiplayer' && snapshot?.phase === 'lobby' ? snapshot : null}
          localPlayerId={localPlayerId}
          onToggleFillBots={(enabled) => sendWs({ type: 'SET_FILL_BOTS', enabled })}
          onSetRoomMap={handleSetRoomMap}
          onStartMatch={() => {
            engineRef.current?.audio.unlock();
            sendWs({ type: 'START_MATCH' });
            engineRef.current?.requestPointerLock();
          }}
          onLeaveRoom={handleLeaveToMenu}
        />
      )}

      {/* Active First-Person Tactical HUD */}
      {showHud && snapshot && localPlayer && (
        <GameHud
          snapshot={snapshot}
          localPlayer={localPlayer}
          isSolo={mode === 'solo'}
          pointerLocked={pointerLocked}
          hackBuffer={hackBuffer}
          hackFeedback={hackFeedback}
          rearDanger={rearDanger}
          dashFxKey={dashFxKey}
          muted={muted}
          mouseSensitivity={mouseSensitivity}
          onMouseSensitivityChange={handleMouseSensitivityChange}
          graphicsQuality={graphicsQuality}
          onGraphicsQualityChange={handleGraphicsQualityChange}
          eliminatedBy={eliminatedBy}
          decoyReveal={decoyReveal}
          canPunchDisplace={canPunchDisplace}
          now={uiNow}
          onRequestLock={() => engineRef.current?.requestPointerLock()}
          onToggleMute={toggleMute}
          onLeaveMatch={handleLeaveToMenu}
        />
      )}

      {/* Anti-Brute-Force Code Lockout Indicator */}
      {showHud && localPlayer && localPlayer.alive && codeLockoutUntil > uiNow && (
        <div className="fixed bottom-[276px] sm:bottom-[156px] inset-x-0 z-10 flex justify-center px-4 pointer-events-none">
          <div className="flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-rose-600/95 text-white border-2 border-white shadow-[0_8px_22px_rgba(225,29,72,0.35)] backdrop-blur-md">
            <span className="inline-block w-2 h-2 rounded-full bg-white animate-pulse" />
            <span className="text-xs sm:text-sm font-extrabold tracking-wider uppercase">
              Code Locked
            </span>
            <span className="text-xs sm:text-sm font-black tabular-nums bg-rose-950/45 px-2 py-0.5 rounded-full">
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
