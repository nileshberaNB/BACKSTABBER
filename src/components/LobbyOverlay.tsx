import { AvatarCustomizer, AvatarPreview, OpeningPortrait } from './AvatarCustomizer.tsx';
import { suitId, type AvatarConfig } from '../shared/avatarCatalog.ts';
import React, { useEffect, useRef, useState } from 'react';
import { Shirt, Bell, BellOff, BookOpen, Check, Copy, GraduationCap, Hand, Lock, Moon, Pencil, Play, Plus, Sun, Users, Volume2, VolumeX, X } from 'lucide-react';
import type { ArenaMapId, GraphicsQuality } from '../game/maps/types.ts';
import { useModalAutoScale } from '../hooks/useViewportScale.ts';
import { AVATAR_COLOR_OPTIONS } from '../shared/arena.ts';
import { PLAYER_NAME_MAX_LENGTH, sanitizePlayerName } from '../shared/types.ts';
import type { RoomSnapshot } from '../shared/types.ts';
import { ViewportScaled } from './ViewportScaled.tsx';

import './opening.css';

interface LobbyOverlayProps {
  playerName: string;
  onPlayerNameChange: (name: string) => void;
  joinCode: string;
  onJoinCodeChange: (code: string) => void;
  mouseSensitivity: number;
  onMouseSensitivityChange: (value: number) => void;
  nightMode: boolean;
  onNightModeChange: (enabled: boolean) => void;
  graphicsQuality: GraphicsQuality;
  onGraphicsQualityChange: (quality: GraphicsQuality) => void;
  isSoftwareGl?: boolean;
  selectedMap: ArenaMapId;
  onSelectMap: (mapId: ArenaMapId) => void;
  error: string | null;
  connecting: boolean;
  muted: boolean;
  onToggleMute: () => void;
  uiSfxEnabled: boolean;
  onToggleUiSfx: () => void;
  onSensitivityRelease?: () => void;
  onCreateRoom: () => void;
  onJoinRoom: () => void;
  onStartSolo: () => void;
  onStartTutorial: () => void;
  // Staging lobby props (when inside a multiplayer room before match starts)
  stagingSnapshot: RoomSnapshot | null;
  localPlayerId: string | null;
  onToggleFillBots: (enabled: boolean) => void;
  onSetRoomMap: (mapId: ArenaMapId) => void;
  onSetRoomNightMode?: (enabled: boolean) => void;
  avatarConfig: AvatarConfig;
  onAvatarChange: (config: AvatarConfig) => void;
  onRenamePlayer?: (name: string) => void;
  onStartMatch: () => void;
  onLeaveRoom: () => void;
}

const MAP_THUMBNAIL_URLS: Record<ArenaMapId, { day: string; night: string }> = {
  sports_yard: {
    day: '/images/sports-yard-preview.webp',
    night: '/images/sports-yard-night.webp',
  },
  sunken_oasis: {
    day: '/images/sunken-oasis-preview.webp',
    night: '/images/sunken-oasis-night.webp',
  },
};

const ALL_THUMB_URLS = [
  MAP_THUMBNAIL_URLS.sports_yard.day,
  MAP_THUMBNAIL_URLS.sports_yard.night,
  MAP_THUMBNAIL_URLS.sunken_oasis.day,
  MAP_THUMBNAIL_URLS.sunken_oasis.night,
];

const preloadedThumbCache = new Map<string, HTMLImageElement>();
const loadedThumbUrls = new Set<string>();
const failedThumbUrls = new Set<string>();

function preloadMapThumbnails(): void {
  if (typeof window === 'undefined') return;
  for (const url of ALL_THUMB_URLS) {
    if (preloadedThumbCache.has(url)) continue;
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => loadedThumbUrls.add(url);
    img.onerror = () => failedThumbUrls.add(url);
    img.src = url;
    preloadedThumbCache.set(url, img);
    if (img.complete && img.naturalWidth > 0) {
      loadedThumbUrls.add(url);
    }
    img.decode?.().then(() => loadedThumbUrls.add(url)).catch(() => {});
  }
}

preloadMapThumbnails();

function isThumbInitiallyLoaded(url: string): boolean {
  if (loadedThumbUrls.has(url)) return true;
  const cached = preloadedThumbCache.get(url);
  if (cached && cached.complete && cached.naturalWidth > 0) {
    loadedThumbUrls.add(url);
    return true;
  }
  return false;
}

const SportsYardThumbnail: React.FC<{ nightMode: boolean }> = ({ nightMode }) => {
  const { day: daySrc, night: nightSrc } = MAP_THUMBNAIL_URLS.sports_yard;
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [nightFailed, setNightFailed] = useState(() => failedThumbUrls.has(nightSrc));
  const [dayFailed, setDayFailed] = useState(() => failedThumbUrls.has(daySrc));
  const src = nightMode && !nightFailed ? nightSrc : daySrc;
  const [hasLoadedAny, setHasLoadedAny] = useState(() => isThumbInitiallyLoaded(src));

  useEffect(() => {
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      loadedThumbUrls.add(src);
      setHasLoadedAny(true);
    }
  }, [src]);

  return (
    <div className="h-32 sm:h-34 w-full rounded-xl overflow-hidden bg-gradient-to-br from-sky-200 to-emerald-100">
      {dayFailed ? (
        <svg
          viewBox="0 0 320 160"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full block"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="sy-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#091534" />
              <stop offset="65%" stopColor="#1b3a70" />
              <stop offset="100%" stopColor="#356199" />
            </linearGradient>
            <linearGradient id="sy-court" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#265e73" />
              <stop offset="50%" stopColor="#357978" />
              <stop offset="100%" stopColor="#468366" />
            </linearGradient>
          </defs>
          <rect width="320" height="86" fill="url(#sy-sky)" />
          <circle cx="38" cy="20" r="1.6" fill="#fef08a" />
          <circle cx="94" cy="14" r="1.2" fill="#e0f2fe" />
          <circle cx="156" cy="24" r="1.5" fill="#fef08a" />
          <circle cx="218" cy="16" r="1.2" fill="#e0f2fe" />
          <circle cx="276" cy="22" r="1.6" fill="#fef08a" />
          {/* Clouds */}
          <ellipse cx="74" cy="36" rx="22" ry="8" fill="#475569" opacity="0.45" />
          <ellipse cx="242" cy="34" rx="26" ry="9" fill="#475569" opacity="0.45" />
          {/* Floodlight Towers */}
          <rect x="48" y="24" width="22" height="14" rx="2" fill="#fffbeb" opacity="0.95" />
          <rect x="58" y="38" width="3" height="32" fill="#64748b" />
          <rect x="248" y="24" width="22" height="14" rx="2" fill="#fffbeb" opacity="0.95" />
          <rect x="258" y="38" width="3" height="32" fill="#64748b" />
          {/* Perimeter Fence */}
          <rect x="0" y="66" width="320" height="18" fill="#1e293b" />
          <line x1="0" y1="70" x2="320" y2="70" stroke="#38bdf8" strokeWidth="1.5" opacity="0.55" />
          {/* Court Floor */}
          <polygon points="0,82 320,82 320,160 0,160" fill="url(#sy-court)" />
          <line x1="160" y1="82" x2="160" y2="160" stroke="#bae6fd" strokeWidth="2" opacity="0.45" />
          <ellipse cx="160" cy="120" rx="44" ry="18" fill="none" stroke="#bae6fd" strokeWidth="2" opacity="0.5" />
          <ellipse cx="160" cy="120" rx="22" ry="9" fill="none" stroke="#fde047" strokeWidth="2" opacity="0.6" />
          {/* Coral / Orange Right Wall with Chevrons */}
          <polygon points="244,74 320,62 320,126 244,116" fill="#ea580c" />
          <path
            d="M258 92 L267 96 L258 100 M277 89 L286 93 L277 97 M296 86 L305 90 L296 94"
            stroke="#fde047"
            strokeWidth="2.5"
            fill="none"
            strokeLinecap="round"
          />
          {/* Teal / Emerald Left L-Block */}
          <polygon points="26,68 72,72 72,126 26,134" fill="#0d9488" />
          <polygon points="72,72 90,75 90,122 72,126" fill="#0f766e" />
          <path
            d="M36 96 L45 100 L36 104 M50 97 L59 101 L50 105"
            stroke="#a7f3d0"
            strokeWidth="2.5"
            fill="none"
            strokeLinecap="round"
          />
          {/* Yellow Pillar */}
          <rect x="196" y="54" width="24" height="58" rx="2" fill="#eab308" />
          <rect x="220" y="56" width="10" height="54" fill="#ca8a04" />
          <rect x="196" y="66" width="24" height="4" fill="#fef08a" opacity="0.9" />
        </svg>
      ) : (
        <img
          ref={imgRef}
          src={src}
          alt="Sports Yard arena preview"
          loading="eager"
          decoding="async"
          fetchPriority="high"
          onLoad={() => {
            loadedThumbUrls.add(src);
            setHasLoadedAny(true);
          }}
          onError={() => {
            failedThumbUrls.add(src);
            if (src === nightSrc) {
              setNightFailed(true);
            } else {
              setDayFailed(true);
            }
          }}
          className={`w-full h-full object-cover block transition-opacity duration-200 ${
            hasLoadedAny || isThumbInitiallyLoaded(src) ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
};

const SunkenOasisThumbnail: React.FC<{ nightMode: boolean }> = ({ nightMode }) => {
  const { day: daySrc, night: nightSrc } = MAP_THUMBNAIL_URLS.sunken_oasis;
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [nightFailed, setNightFailed] = useState(() => failedThumbUrls.has(nightSrc));
  const [dayFailed, setDayFailed] = useState(() => failedThumbUrls.has(daySrc));
  const src = nightMode && !nightFailed ? nightSrc : daySrc;
  const [hasLoadedAny, setHasLoadedAny] = useState(() => isThumbInitiallyLoaded(src));

  useEffect(() => {
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      loadedThumbUrls.add(src);
      setHasLoadedAny(true);
    }
  }, [src]);

  return (
    <div className="h-32 sm:h-34 w-full rounded-xl overflow-hidden bg-gradient-to-br from-amber-200 to-cyan-200">
      {dayFailed ? (
        <svg
          viewBox="0 0 320 160"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full block"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="so-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#60b6e8" />
              <stop offset="65%" stopColor="#bae6fd" />
              <stop offset="100%" stopColor="#fef3c7" />
            </linearGradient>
            <linearGradient id="so-sand" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f3d59c" />
              <stop offset="100%" stopColor="#ddb068" />
            </linearGradient>
          </defs>
          <rect width="320" height="72" fill="url(#so-sky)" />
          {/* Desert Dunes */}
          <path d="M0 60 Q65 36 132 54 T248 48 T320 58 L320 74 L0 74 Z" fill="#e8c383" />
          {/* Courtyard Floor */}
          <rect x="0" y="58" width="320" height="102" fill="url(#so-sand)" />
          {/* Turquoise Canal Ring */}
          <ellipse cx="160" cy="110" rx="122" ry="42" fill="none" stroke="#14b8a6" strokeWidth="14" />
          <ellipse cx="160" cy="110" rx="122" ry="42" fill="none" stroke="#99f6e4" strokeWidth="2" opacity="0.7" />
          {/* 4 Sandstone Bridges */}
          <rect x="145" y="61" width="30" height="16" rx="2" fill="#d9ad6c" stroke="#9a6e38" strokeWidth="1.5" />
          <rect x="145" y="142" width="30" height="16" rx="2" fill="#d9ad6c" stroke="#9a6e38" strokeWidth="1.5" />
          <rect x="26" y="102" width="26" height="16" rx="2" fill="#d9ad6c" stroke="#9a6e38" strokeWidth="1.5" />
          <rect x="268" y="102" width="26" height="16" rx="2" fill="#d9ad6c" stroke="#9a6e38" strokeWidth="1.5" />
          {/* Royal-Blue Mosaic Center */}
          <ellipse cx="160" cy="110" rx="46" ry="20" fill="#1d4ed8" stroke="#f5d08a" strokeWidth="3.5" />
          <ellipse cx="160" cy="110" rx="26" ry="11" fill="#38bdf8" />
          <ellipse cx="160" cy="110" rx="10" ry="4.5" fill="#fbbf24" />
          {/* Inner Sandstone Walls & Market Stalls */}
          <rect x="100" y="88" width="22" height="14" rx="1.5" fill="#d4a76a" stroke="#855828" strokeWidth="1" />
          <rect x="198" y="88" width="22" height="14" rx="1.5" fill="#d4a76a" stroke="#855828" strokeWidth="1" />
          <rect x="66" y="72" width="26" height="12" rx="1.5" fill="#0d9488" />
          <rect x="228" y="72" width="26" height="12" rx="1.5" fill="#d97706" />
          {/* Palms */}
          <g transform="translate(34,62)">
            <line x1="0" y1="14" x2="3" y2="-6" stroke="#784b26" strokeWidth="3.5" />
            <path d="M3 -6 Q-12 -14 -18 -4 M3 -6 Q16 -14 21 -4 M3 -6 Q3 -20 -6 -20" stroke="#15803d" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          </g>
          <g transform="translate(286,62)">
            <line x1="0" y1="14" x2="-3" y2="-6" stroke="#784b26" strokeWidth="3.5" />
            <path d="M-3 -6 Q-16 -14 -21 -4 M-3 -6 Q12 -14 18 -4 M-3 -6 Q-3 -20 6 -20" stroke="#15803d" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          </g>
        </svg>
      ) : (
        <img
          ref={imgRef}
          src={src}
          alt="Sunken Oasis arena preview"
          loading="eager"
          decoding="async"
          fetchPriority="high"
          onLoad={() => {
            loadedThumbUrls.add(src);
            setHasLoadedAny(true);
          }}
          onError={() => {
            failedThumbUrls.add(src);
            if (src === nightSrc) {
              setNightFailed(true);
            } else {
              setDayFailed(true);
            }
          }}
          className={`w-full h-full object-cover block transition-opacity duration-200 ${
            hasLoadedAny || isThumbInitiallyLoaded(src) ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
};

const StagingMapThumbnail: React.FC<{ mapId: ArenaMapId; nightMode: boolean }> = ({
  mapId,
  nightMode,
}) => {
  const { day: daySrc, night: nightSrc } = MAP_THUMBNAIL_URLS[mapId];
  const [failedNightUrl, setFailedNightUrl] = useState<string | null>(() =>
    failedThumbUrls.has(nightSrc) ? nightSrc : null,
  );
  const [failedDayUrl, setFailedDayUrl] = useState<string | null>(() =>
    failedThumbUrls.has(daySrc) ? daySrc : null,
  );
  const nightUnavailable = failedNightUrl === nightSrc || failedThumbUrls.has(nightSrc);
  const dayUnavailable = failedDayUrl === daySrc || failedThumbUrls.has(daySrc);
  const src = nightMode && !nightUnavailable ? nightSrc : daySrc;

  if (dayUnavailable) {
    return (
      <div
        aria-hidden="true"
        className="w-[110px] h-[62px] border-2 border-[#84cdff] rounded-[9px] bg-[#09254C]"
      />
    );
  }

  return (
    <img
      src={src}
      alt=""
      decoding="async"
      onError={() => {
        failedThumbUrls.add(src);
        if (src === nightSrc) {
          setFailedNightUrl(nightSrc);
        } else {
          setFailedDayUrl(daySrc);
        }
      }}
    />
  );
};

export const LobbyOverlay: React.FC<LobbyOverlayProps> = ({
  playerName,
  onPlayerNameChange,
  joinCode,
  onJoinCodeChange,
  mouseSensitivity,
  onMouseSensitivityChange,
  nightMode,
  onNightModeChange,
  graphicsQuality,
  onGraphicsQualityChange,
  isSoftwareGl = false,
  selectedMap,
  onSelectMap,
  error,
  connecting,
  muted,
  onToggleMute,
  uiSfxEnabled,
  onToggleUiSfx,
  onSensitivityRelease,
  onCreateRoom,
  onJoinRoom,
  onStartSolo,
  onStartTutorial,
  stagingSnapshot,
  localPlayerId,
  onToggleFillBots,
  onSetRoomMap,
  onSetRoomNightMode,
  avatarConfig,
  onAvatarChange,
  onRenamePlayer,
  onStartMatch,
  onLeaveRoom,
}) => {
  const [customizing, setCustomizing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [rulesModalOpen, setRulesModalOpen] = useState(false);
  const [isEditingName, setIsEditingName] = useState(false);
  const [draftName, setDraftName] = useState('');
  const mainAreaRef = useRef<HTMLElement | null>(null);
  const lobbyCardRef = useRef<HTMLDivElement | null>(null);
  const rulesCardRef = useRef<HTMLDivElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const [isUltraShort, setIsUltraShort] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerHeight < 680 : false,
  );
  const [cardNaturalHeight, setCardNaturalHeight] = useState<number>(0);

  const rulesModalScale = useModalAutoScale(rulesCardRef, 0.84, 1.0, {
    reobserveKey: rulesModalOpen,
  });

  useEffect(() => {
    preloadMapThumbnails();
  }, []);

  useEffect(() => {
    if (!rulesModalOpen) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setRulesModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [rulesModalOpen]);

  useEffect(() => {
    if (!stagingSnapshot) {
      setIsEditingName(false);
    }
  }, [stagingSnapshot]);

  useEffect(() => {
    if (!isEditingName) return;
    const el = nameInputRef.current;
    if (el) {
      el.focus();
      el.select();
    }
  }, [isEditingName]);

  const reobserveKey = `${Boolean(stagingSnapshot)}-${stagingSnapshot?.players.length ?? 0}-${Boolean(error)}-${isSoftwareGl}-${graphicsQuality}`;

  const lobbyScale = useModalAutoScale(lobbyCardRef, 0.82, 1.22, {
    containerRef: mainAreaRef,
    minScale: isUltraShort ? 0.64 : 0.5,
    marginY: 20,
    shortViewportThreshold: 860,
    reobserveKey,
  });

  useEffect(() => {
    const syncViewportMetrics = () => {
      setIsUltraShort(window.innerHeight < 680);
      const cardEl = lobbyCardRef.current;
      if (cardEl && cardEl.offsetHeight > 0) {
        setCardNaturalHeight(cardEl.offsetHeight);
      }
    };
    syncViewportMetrics();
    window.addEventListener('resize', syncViewportMetrics);
    const cardEl = lobbyCardRef.current;
    const ro =
      typeof ResizeObserver !== 'undefined' && cardEl
        ? new ResizeObserver(() => syncViewportMetrics())
        : null;
    if (ro && cardEl) {
      ro.observe(cardEl);
    }
    return () => {
      window.removeEventListener('resize', syncViewportMetrics);
      ro?.disconnect();
    };
  }, [reobserveKey]);

  const handleCopyCode = () => {
    if (!stagingSnapshot) return;
    void navigator.clipboard?.writeText(stagingSnapshot.code);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const isHost = stagingSnapshot !== null && stagingSnapshot.hostId === localPlayerId;
  const stagingMapId: ArenaMapId = stagingSnapshot?.mapId ?? selectedMap;
  const stagingNightMode = stagingSnapshot?.nightMode ?? nightMode;
  const activeMapLabel = stagingMapId === 'sunken_oasis' ? 'Sunken Oasis' : 'Sports Yard';
  const localStagingPlayer =
    stagingSnapshot?.players.find((p) => p.id === localPlayerId) ?? null;
  const activeAvatar = localStagingPlayer?.avatarConfig ?? avatarConfig;
  const selectedColorUpper = localStagingPlayer?.color.toUpperCase() ?? '';
  const selectedColorLabel =
    AVATAR_COLOR_OPTIONS.find((opt) => opt.color.toUpperCase() === selectedColorUpper)?.label ?? '';

  const stagingLobby = stagingSnapshot && (
    <div className="stage-room">
      <header className="stage-top">
        <ViewportScaled
          targetHeightRatio={0.048}
          minScale={0.82}
          maxScale={1.25}
          maxWidthRatio={0.66}
          transformOrigin="top left"
        >
          <div className="stage-brand">
            <h1>
              BACKSTABBER
            </h1>
            <span>
              First-Person Stealth Arena · 5-Digit Back Codes
            </span>
          </div>
        </ViewportScaled>

        <ViewportScaled
          targetHeightRatio={0.042}
          minScale={0.8}
          maxScale={1.2}
          maxWidthRatio={0.32}
          transformOrigin="top right"
          className="stage-sound"
        >
          <div>
            <button
              type="button"
              data-sfx="none"
              aria-pressed={uiSfxEnabled}
              onClick={onToggleUiSfx}
              title="Toggle menu button sounds"
            >
              {uiSfxEnabled ? (
                <Bell strokeWidth={2.2} />
              ) : (
                <BellOff strokeWidth={2.2} />
              )}
              <span>{uiSfxEnabled ? 'UI SFX On' : 'UI SFX Off'}</span>
            </button>

            <button
              type="button"
              data-sfx="none"
              aria-pressed={!muted}
              onClick={onToggleMute}
            >
              {muted ? (
                <VolumeX strokeWidth={2.2} />
              ) : (
                <Volume2 strokeWidth={2.2} />
              )}
              <span>{muted ? 'Audio Muted' : 'Audio On'}</span>
            </button>
          </div>
        </ViewportScaled>
      </header>

      <main
        ref={mainAreaRef}
        className={`flex-1 flex flex-col items-center min-h-0 w-full ${
          isUltraShort ? 'overflow-y-auto py-3 pointer-events-auto' : 'justify-center pointer-events-none'
        }`}
      >
        <div
          className="my-auto shrink-0 w-full flex items-center justify-center"
          style={
            cardNaturalHeight > 0
              ? { height: `${Math.ceil(cardNaturalHeight * lobbyScale)}px` }
              : undefined
          }
        >
          <div
            ref={lobbyCardRef}
            style={{ transform: `scale(${lobbyScale})`, transformOrigin: 'center center' }}
            className="stage-layout"
          >
            <h2>Multiplayer Staging Room</h2>
            <section className="stage-panel stage-settings">
              <h3>Multiplayer Lobby</h3>
              <div className="stage-well stage-code">
                <div>
                  Room Code
                  <strong>{stagingSnapshot.code}</strong>
                </div>
                <button
                  type="button"
                  onClick={handleCopyCode}
                >
                  {copied ? <Check /> : <Copy />}
                  <span>{copied ? 'Copied' : 'Copy Code'}</span>
                </button>
              </div>
              <div className="stage-well stage-map">
                <StagingMapThumbnail mapId={stagingMapId} nightMode={stagingNightMode} />
                <div>
                  <strong>{isHost ? activeMapLabel : 'Arena Map'}</strong>
                  <div className="stage-note">
                    {isHost
                      ? 'Applies to everyone in this room'
                      : 'Selected by the room host'}
                  </div>
                </div>
                {isHost ? (
                  <div
                    role="group"
                    aria-label="Arena Map"
                    className="stage-options"
                  >
                    <button
                      type="button"
                      data-sfx="toggle"
                      aria-pressed={stagingMapId === 'sports_yard'}
                      onClick={() => onSetRoomMap('sports_yard')}
                    >
                      Sports Yard
                    </button>
                    <button
                      type="button"
                      data-sfx="toggle"
                      aria-pressed={stagingMapId === 'sunken_oasis'}
                      onClick={() => onSetRoomMap('sunken_oasis')}
                    >
                      Sunken Oasis
                    </button>
                  </div>
                ) : (
                  <strong className="stage-selected">{activeMapLabel}</strong>
                )}
              </div>
              <div className="stage-well stage-controls">
                <div className="stage-row">
                  <h4>Game Settings</h4>
                  <span className="stage-note">3:00 Deathmatch · First to 10</span>
                </div>
                {/* Host Bot Fill Option */}
                <div className="stage-row">
                  <div>
                    <div>
                      Fill empty slots with AI bots
                    </div>
                    <div className="stage-note">
                      Adds autonomous stealth bots up to 5 active agents
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-label="Fill empty slots with AI bots"
                    data-sfx="toggle"
                    aria-checked={stagingSnapshot.fillWithBots}
                    disabled={!isHost}
                    onClick={() => onToggleFillBots(!stagingSnapshot.fillWithBots)}
                  >
                    <span />
                  </button>
                </div>

                {/* Mouse Sensitivity Setting */}
                <div className="stage-row">
                  <label htmlFor="staging-mouse-sensitivity">
                    Mouse Sensitivity
                  </label>
                  <div className="stage-slider">
                    <input
                      id="staging-mouse-sensitivity"
                      type="range"
                      min={0.1}
                      max={3.0}
                      step={0.1}
                      value={mouseSensitivity}
                      onChange={(e) => onMouseSensitivityChange(Number.parseFloat(e.target.value))}
                      onPointerUp={onSensitivityRelease}
                    />
                    <span className="stage-selected">
                      {mouseSensitivity.toFixed(1)}x
                    </span>
                  </div>
                </div>

                <div className="stage-preferences">
                  {/* Left cell: MODE */}
                  <div>
                    <span>
                      MODE
                    </span>
                    <div
                      role="group"
                      aria-label="Mode"
                      className="stage-options"
                    >
                      <button
                        type="button"
                        data-sfx={isHost ? 'toggle' : 'none'}
                        disabled={!isHost}
                        title={isHost ? undefined : 'Controlled by room host'}
                        aria-pressed={!nightMode}
                        onClick={() => {
                          if (isHost) onSetRoomNightMode?.(false);
                        }}
                      >
                        <Sun />
                        <span>Day</span>
                      </button>
                      <button
                        type="button"
                        data-sfx={isHost ? 'toggle' : 'none'}
                        disabled={!isHost}
                        title={isHost ? undefined : 'Controlled by room host'}
                        aria-pressed={nightMode}
                        onClick={() => {
                          if (isHost) onSetRoomNightMode?.(true);
                        }}
                      >
                        <Moon />
                        <span>Night</span>
                      </button>
                    </div>
                  </div>

                  {/* Center vertical divider */}
                  <div aria-hidden="true" />

                  {/* Right cell: GRAPHICS */}
                  <div>
                    <span>
                      GRAPHICS
                    </span>
                    <div
                      role="group"
                      aria-label="Graphics Quality"
                      className="stage-options"
                    >
                      <button
                        type="button"
                        data-sfx="toggle"
                        aria-pressed={graphicsQuality === 'high'}
                        onClick={() => onGraphicsQualityChange('high')}
                      >
                        High
                      </button>
                      <button
                        type="button"
                        data-sfx="toggle"
                        aria-pressed={graphicsQuality === 'medium'}
                        onClick={() => onGraphicsQualityChange('medium')}
                      >
                        Mid
                      </button>
                      <button
                        type="button"
                        data-sfx="toggle"
                        aria-pressed={graphicsQuality === 'low'}
                        onClick={() => onGraphicsQualityChange('low')}
                      >
                        Low
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <section className="stage-panel stage-agents">
              <div className="stage-row">
                <h3>Connected Players ({stagingSnapshot.players.length}/6)</h3>
                <span className="stage-ready">{stagingSnapshot.players.length} / 6 Agents Ready</span>
              </div>
              <div className="stage-well stage-roster">
                {stagingSnapshot.players.map((p) => {
                  const isMe = p.id === localPlayerId;
                  const isRoomHost = p.id === stagingSnapshot.hostId;
                  const showInlineEdit = isMe && !p.isBot && isEditingName;
                  const cleanDraft = sanitizePlayerName(draftName);
                  const isDraftValid = cleanDraft.length > 0;

                  const startEditing = () => {
                    setDraftName(p.name);
                    setIsEditingName(true);
                  };

                  const cancelEditing = () => {
                    setIsEditingName(false);
                  };

                  const commitEditing = () => {
                    if (!isDraftValid) return;
                    if (cleanDraft !== p.name) {
                      onRenamePlayer?.(cleanDraft);
                    }
                    setIsEditingName(false);
                  };

                  return (
                    <div
                      key={p.id}
                      className="stage-player"
                      data-local={isMe}
                    >
                      <div className="stage-name">
                        <span
                          className="stage-color"
                          style={{ backgroundColor: p.color }}
                        >
                          <AvatarPreview config={p.avatarConfig} portrait />
                        </span>
                        {showInlineEdit ? (
                          <div className="stage-edit">
                            <input
                              ref={nameInputRef}
                              type="text"
                              maxLength={PLAYER_NAME_MAX_LENGTH}
                              value={draftName}
                              aria-label="Edit display name"
                              onChange={(e) => setDraftName(e.target.value)}
                              onKeyDown={(e) => {
                                e.stopPropagation();
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  commitEditing();
                                } else if (e.key === 'Escape') {
                                  e.preventDefault();
                                  cancelEditing();
                                }
                              }}
                              onKeyUp={(e) => e.stopPropagation()}
                              aria-invalid={!isDraftValid}
                            />
                            <button
                              type="button"
                              data-sfx="confirm"
                              disabled={!isDraftValid}
                              onClick={commitEditing}
                              title="Save display name"
                              aria-label="Save display name"
                            >
                              <Check />
                            </button>
                            <button
                              type="button"
                              data-sfx="back"
                              onClick={cancelEditing}
                              title="Cancel editing"
                              aria-label="Cancel editing"
                            >
                              <X />
                            </button>
                          </div>
                        ) : (
                          <>
                            <span>{p.name}</span>
                            {isMe && !p.isBot && onRenamePlayer && (
                              <button
                                type="button"
                                data-sfx="click"
                                onClick={startEditing}
                                title="Edit display name"
                                aria-label="Edit display name"
                              >
                                <Pencil />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                      <div className="stage-badges">
                        {isMe && <span className="stage-you">You</span>}
                        {isMe && (isRoomHost || p.isBot) && <span aria-hidden="true">·</span>}
                        {isRoomHost && <span className="stage-host">Host</span>}
                        {p.isBot && <span className="stage-bot">AI Bot</span>}
                        {!isMe && !isRoomHost && !p.isBot && <span>Player</span>}
                      </div>
                    </div>
                  );
                })}
                <div className="stage-share">Share room code with friends to join</div>
              </div>
              {/* FCFS Avatar Color Selector */}
              <div className="stage-well stage-palette">
                <div className="stage-row">
                  <div>
                    <button className="stage-customize" onClick={() => setCustomizing(true)}>
                      <Shirt /> Customize
                    </button>
                    <span className="stage-note">
                      First-Come, First-Served
                    </span>
                  </div>
                  {selectedColorLabel && (
                    <span className="stage-selected">
                      Selected: {selectedColorLabel}
                    </span>
                  )}
                </div>

                <div
                  role="group"
                  aria-label="Avatar Color (First-Come, First-Served)"
                  className="stage-swatches"
                >
                  {AVATAR_COLOR_OPTIONS.map((opt) => {
                    const optUpper = opt.color.toUpperCase();
                    const isSelected = optUpper === selectedColorUpper;
                    const takenBy =
                      stagingSnapshot.players.find(
                        (p) => !p.isBot && p.id !== localPlayerId && p.color.toUpperCase() === optUpper,
                      ) ?? null;
                    const isTaken = takenBy !== null;

                    return (
                      <button
                        key={opt.color}
                        type="button"
                        data-sfx="toggle"
                        disabled={isTaken}
                        aria-pressed={isSelected}
                        aria-label={
                          isTaken
                            ? `${opt.label} — Taken by ${takenBy.name}`
                            : isSelected
                              ? `${opt.label} (Selected)`
                              : `Select ${opt.label}`
                        }
                        title={
                          isTaken
                            ? `Taken by ${takenBy.name}`
                            : isSelected
                              ? `${opt.label} (Your Color)`
                              : `Select ${opt.label}`
                        }
                        onClick={() => {
                          if (!isTaken) onAvatarChange({ ...activeAvatar, suitColor: suitId(opt.color) });
                        }}
                        style={{ backgroundColor: opt.color }}
                      >
                        {isSelected && (
                          <Check />
                        )}
                        {!isSelected && isTaken && (
                          <Lock />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
            {isSoftwareGl && graphicsQuality === 'high' && (
              <div className="stage-warning">
                Software renderer detected — switch Graphics to Mid or Low for smoother FPS
              </div>
            )}

            {error && (
              <div className="stage-error">
                {error}
              </div>
            )}

            {/* Actions */}
            <div className="stage-actions">
              <button
                type="button"
                data-sfx="back"
                onClick={onLeaveRoom}
                className="stage-leave"
              >
                Leave Room
              </button>

              {isHost ? (
                <button
                  type="button"
                  data-sfx="confirm"
                  onClick={onStartMatch}
                  className="stage-start"
                >
                  <Play />
                  <span>Start Match</span>
                </button>
              ) : (
                <span className="stage-wait">
                  Waiting for host to start the match...
                </span>
              )}
            </div>
          </div>
        </div>
      </main>

      <footer className="stage-footer">
        <ViewportScaled
          targetHeightRatio={0.042}
          minScale={0.78}
          maxScale={1.18}
          maxWidthRatio={0.92}
          transformOrigin="bottom center"
        >
          <div className="stage-bindings">
            <span>
              <strong>WASD</strong>
              Move
            </span>
            <span aria-hidden="true">|</span>
            <span>
              <strong>Mouse</strong>
              Look
            </span>
            <span aria-hidden="true">|</span>
            <span>
              <strong>0–9</strong>
              Type Back Code
            </span>
            <span aria-hidden="true">|</span>
            <span>
              <strong>
                <svg
                  viewBox="0 0 18 24"
                  fill="none"
                  aria-label="Left Click"
                >
                  <rect
                    x="1.5"
                    y="1.5"
                    width="15"
                    height="21"
                    rx="7.5"
                    stroke="currentColor"
                    strokeWidth="2"
                    fill="#F8FAFC"
                  />
                  <path
                    d="M9 1.5H8.5C4.634 1.5 1.5 4.634 1.5 8.5V10.5H9V1.5Z"
                    fill="#0EA5E9"
                  />
                  <line x1="9" y1="1.5" x2="9" y2="10.5" stroke="currentColor" strokeWidth="1.75" />
                  <line x1="1.5" y1="10.5" x2="16.5" y2="10.5" stroke="currentColor" strokeWidth="1.75" />
                </svg>
              </strong>
              Punch (Flank Camper)
            </span>
            <span aria-hidden="true">|</span>
            <span>
              <strong>Shift</strong>
              Dash
            </span>
            <span aria-hidden="true">|</span>
            <span>
              <strong>Q</strong>
              Decoy Clone
            </span>
            <span aria-hidden="true">|</span>
            <span>
              <strong>E</strong>
              Smoke Bomb
            </span>
          </div>
        </ViewportScaled>
      </footer>
    </div>
  );

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between items-center p-4 overflow-hidden pointer-events-none">
      {stagingLobby || (
        <main className="opening" ref={mainAreaRef}>
          <div className="opening-rail">
            <div className="opening-stack" ref={lobbyCardRef}>
              <h1 className="opening-logo" aria-label="BACKSTABBER">
                <svg viewBox="0 0 560 112" aria-hidden="true">
                  <path fill="#073366" d="M8 9H532L515 41L560 63L503 99L0 109L30 57Z" />
                  <path fill="#2EE6FF" d="M8 3H279L236 84L0 104L29 54Z" />
                  <path fill="#FFE02E" d="M277 9L524 2L519 37L560 57L496 72L480 93L222 110L232 99L83 101L272 77Z" />
                  <path fill="#075298" d="M44 28L509 15L481 88L21 102Z" />
                  <path fill="white" d="M268 3H280L263 29ZM511 3L525 1L519 24Z" />
                  <text x="39" y="85" textLength="475" lengthAdjust="spacingAndGlyphs"
                    transform="skewX(-12)" stroke="#07244E" strokeWidth="13" strokeLinejoin="round"
                    paintOrder="stroke" fill="white">BACK<tspan fill="#FFE02E">STABBER</tspan></text>
                </svg>
              </h1>

              <button type="button" className="opening-play" data-sfx="confirm" onClick={onStartSolo}
                title="Play a 3-minute match against 4 AI bots">
                <Play fill="currentColor" /> Play vs AI Bots
              </button>

              <section className="opening-panel opening-room">
                <h2><Users fill="currentColor" /> Multiplayer Room</h2>
                <button type="button" data-sfx="confirm" disabled={connecting} onClick={onCreateRoom}>
                  <Plus /> {connecting ? 'Connecting...' : 'Create Room'}
                </button>
                <label className="opening-code">
                  Room Code
                  <input
                    type="text"
                    maxLength={4}
                    value={joinCode}
                    onChange={(e) =>
                      onJoinCodeChange(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && joinCode.length === 4) onJoinRoom();
                    }}
                    placeholder="CODE"
                    aria-label="4-letter room code"
                  />
                </label>
                <button type="button" className="opening-join" data-sfx="confirm"
                  disabled={connecting || joinCode.length < 4} onClick={onJoinRoom}>Join</button>
              </section>
              {error && <div className="opening-notice" role="alert">{error}</div>}

              <section className="opening-maps">
                <h2>Select Map</h2>
                <button type="button" data-sfx="toggle" aria-pressed={selectedMap === 'sports_yard'}
                  onClick={() => onSelectMap('sports_yard')}>
                  <SportsYardThumbnail nightMode={nightMode} />
                  <span>Sports Yard</span>
                  {selectedMap === 'sports_yard' && <Check />}
                </button>
                <button type="button" data-sfx="toggle" aria-pressed={selectedMap === 'sunken_oasis'}
                  onClick={() => onSelectMap('sunken_oasis')}>
                  <SunkenOasisThumbnail nightMode={nightMode} />
                  <span>Sunken Oasis</span>
                  {selectedMap === 'sunken_oasis' && <Check />}
                </button>
              </section>

              <div className="opening-options">
                <div className="opening-panel opening-player">
                  <OpeningPortrait config={avatarConfig} />
                  <div className="opening-name">
                    <input id="agent-name" type="text" maxLength={16} value={playerName}
                      aria-label="Player name" onChange={(e) => onPlayerNameChange(e.target.value)}
                      placeholder="Enter your name" />
                    <button type="button" aria-label="Edit player name"
                      onClick={() => document.querySelector<HTMLInputElement>('#agent-name')?.select()}>
                      <Pencil />
                    </button>
                  </div>
                  <button type="button" className="opening-customize" onClick={() => setCustomizing(true)}>
                    <Shirt fill="currentColor" /> Customize Avatar
                  </button>
                </div>
                <div className="opening-panel opening-mode" role="group" aria-label="Mode">
                  <span>Day / Night</span>
                  <button type="button" data-sfx="toggle" aria-label="Day" title="Day"
                    aria-pressed={!nightMode} onClick={() => onNightModeChange(false)}><Sun /></button>
                  <button type="button" data-sfx="toggle" aria-label="Night" title="Night"
                    aria-pressed={nightMode} onClick={() => onNightModeChange(true)}><Moon fill="currentColor" /></button>
                </div>
                <div className="opening-panel opening-quality" role="group" aria-label="Graphics Quality">
                  <span>Graphics</span>
                  <button type="button" data-sfx="toggle" aria-pressed={graphicsQuality === 'high'}
                    onClick={() => onGraphicsQualityChange('high')}>High</button>
                  <button type="button" data-sfx="toggle" aria-pressed={graphicsQuality === 'medium'}
                    onClick={() => onGraphicsQualityChange('medium')}>Mid</button>
                  <button type="button" data-sfx="toggle" aria-pressed={graphicsQuality === 'low'}
                    onClick={() => onGraphicsQualityChange('low')}>Low</button>
                </div>
              </div>
              {isSoftwareGl && graphicsQuality === 'high' && (
                <div className="opening-notice">
                  Software renderer detected — switch Graphics to Mid or Low for smoother FPS
                </div>
              )}
              <div className="opening-panel opening-sensitivity">
                <label htmlFor="lobby-mouse-sensitivity">Mouse Sensitivity</label>
                <input id="lobby-mouse-sensitivity" type="range" min={0.1} max={3.0} step={0.1}
                  value={mouseSensitivity}
                  onChange={(e) => onMouseSensitivityChange(Number.parseFloat(e.target.value))}
                  onPointerUp={onSensitivityRelease} />
                <span>{mouseSensitivity.toFixed(1)}x</span>
              </div>

              <div className="opening-tools">
                <button type="button" data-sfx="confirm" onClick={onStartTutorial}>
                  <GraduationCap /> How to Play
                </button>
                <button type="button" data-sfx="click" onClick={() => setRulesModalOpen(true)}>
                  <BookOpen /> Rules &amp; Tips
                </button>
                <button type="button" data-sfx="none" aria-pressed={!muted} onClick={onToggleMute}>
                  {muted ? <VolumeX /> : <Volume2 />} {muted ? 'Audio Muted' : 'Audio On'}
                </button>
                <button type="button" data-sfx="none" aria-pressed={uiSfxEnabled}
                  onClick={onToggleUiSfx} title="Toggle menu button sounds">
                  {uiSfxEnabled ? <Bell /> : <BellOff />} {uiSfxEnabled ? 'UI SFX On' : 'UI SFX Off'}
                </button>
              </div>
              <footer className="opening-keys">
                <span><b>WASD</b> Move</span><span><b>Mouse</b> Look</span><span><b>RMB</b> Auto-Run</span>
                <span><b>0–9</b> Code</span>
                <span><b>LMB</b> Punch</span><span><b>Shift</b> Dash</span>
                <span><b>Q</b> Decoy</span><span><b>E</b> Smoke</span>
              </footer>
            </div>
          </div>
        </main>
      )}

      {customizing && (
        <AvatarCustomizer
          config={activeAvatar}
          onChange={onAvatarChange}
          taken={stagingSnapshot?.players.filter(p => !p.isBot && p.id !== localPlayerId).map(p => p.color) ?? []}
          onClose={() => setCustomizing(false)}
        />
      )}
      {/* How to Play / Rules & Punch Guide Modal */}
      {rulesModalOpen && !stagingSnapshot && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="rules-modal-title"
          onClick={() => setRulesModalOpen(false)}
          className="arc-scrim z-40 pointer-events-auto"
        >
          <div
            ref={rulesCardRef}
            onClick={(e) => e.stopPropagation()}
            style={{ transform: `scale(${rulesModalScale})`, transformOrigin: 'center center' }}
            className="arc-card arc-rules"
          >
            <div className="arc-row">
              <div className="flex items-center gap-3">
                <div className="arc-book">
                  <BookOpen />
                </div>
                <div>
                  <h2 id="rules-modal-title">
                    How to Play &amp; Controls
                  </h2>
                  <p>
                    Read back codes, counter wall-campers, and control the Red Zone.
                  </p>
                </div>
              </div>
              <button
                type="button"
                data-sfx="back"
                aria-label="Close How to Play modal"
                onClick={() => setRulesModalOpen(false)}
                className="shrink-0"
              >
                <X />
              </button>
            </div>

            {/* Core Objective */}
            <div className="arc-well">
              <div className="arc-topic">
                Core Objective
              </div>
              <p>
                Every agent carries a glowing <strong>5-digit code</strong> on their back. Use <kbd>WASD</kbd> to sneak behind opponents and press <kbd>0–9</kbd> to eliminate them—and hug walls to guard your own back.
              </p>
              <p>
                <kbd>RMB</kbd> Auto-Run lets you steer with the mouse while typing. Right-click again or press <kbd>S</kbd> to stop.
              </p>
            </div>

            {/* Punch Mechanic Breakdown */}
            <div className="arc-well">
              <div className="arc-topic">
                <Hand />
                <span>Punch Mechanic <kbd>Left Click</kbd></span>
              </div>
              <ul className="space-y-1">
                <li>
                  <strong>Always-Active Punch (No Damage):</strong> You can punch at any time, but punching opponents in the open does nothing (no damage or knockback).
                </li>
                <li>
                  <strong>Countering Wall-Campers:</strong> Punching ONLY triggers displacement when an opponent is{' '}
                  <strong>wall-camping</strong> (backing against a wall to hide their code){' '}
                  <strong>and you flank them from either their left or right side</strong>.
                </li>
                <li>
                  <strong>Visual Cue:</strong> Watch for the{' '}
                  <strong className="arc-highlight">&quot;PUNCH TO DISPLACE&quot;</strong> prompt—punching while it&apos;s active shoves them off the wall and exposes their back code.
                </li>
              </ul>
            </div>

            {/* Abilities & Red Zone Quick Grid */}
            <div className="arc-grid">
              <div>
                <span><kbd>Shift</kbd> · Dash:</span> Burst forward to escape or flank behind cover.
              </div>
              <div>
                <span><kbd>Q</kbd> · Decoy Clone:</span> Bait rivals into typing a fake code to stun &amp; reveal them.
              </div>
              <div>
                <span><kbd>E</kbd> · Smoke Bomb:</span> Drop a smoke cloud to block line of sight to your back.
              </div>
              <div>
                <span className="text-[#ff8490]">Center Red Zone:</span> Step inside within 7s at 0:45, 1:30 &amp; 2:15 to survive.
              </div>
            </div>

            <div className="arc-actions">
              <button
                type="button"
                data-sfx="back"
                onClick={() => setRulesModalOpen(false)}
              >
                Close
              </button>
              <button
                type="button"
                data-sfx="confirm"
                onClick={() => {
                  setRulesModalOpen(false);
                  onStartTutorial();
                }}
                className="arc-primary"
              >
                <GraduationCap />
                <span>Start Interactive Tutorial</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
