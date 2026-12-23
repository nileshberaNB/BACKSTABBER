import React, { useEffect, useRef, useState } from 'react';
import { Bell, BellOff, BookOpen, Bot, Check, Copy, GraduationCap, Hand, Lock, LogIn, Moon, Pencil, Play, Plus, Sun, Users, Volume2, VolumeX, X } from 'lucide-react';
import type { ArenaMapId, GraphicsQuality } from '../game/maps/types.ts';
import { useModalAutoScale } from '../hooks/useViewportScale.ts';
import { AVATAR_COLOR_OPTIONS } from '../shared/arena.ts';
import { PLAYER_NAME_MAX_LENGTH, sanitizePlayerName } from '../shared/types.ts';
import type { RoomSnapshot } from '../shared/types.ts';
import { ViewportScaled } from './ViewportScaled.tsx';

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
  onSelectColor: (color: string) => void;
  onRenamePlayer?: (name: string) => void;
  onStartMatch: () => void;
  onLeaveRoom: () => void;
}

const MAP_THUMBNAIL_URLS = {
  sports_yard: '/images/sports-yard-preview.webp',
  sunken_oasis: '/images/sunken-oasis-preview.webp',
} as const;

const preloadedThumbCache = new Map<string, HTMLImageElement>();
const loadedThumbUrls = new Set<string>();
const failedThumbUrls = new Set<string>();

if (typeof window !== 'undefined') {
  for (const url of Object.values(MAP_THUMBNAIL_URLS)) {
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

function isThumbInitiallyLoaded(url: string): boolean {
  if (loadedThumbUrls.has(url)) return true;
  const cached = preloadedThumbCache.get(url);
  if (cached && cached.complete && cached.naturalWidth > 0) {
    loadedThumbUrls.add(url);
    return true;
  }
  return false;
}

const SportsYardThumbnail: React.FC = () => {
  const src = MAP_THUMBNAIL_URLS.sports_yard;
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [imgFailed, setImgFailed] = useState(() => failedThumbUrls.has(src));
  const [imgLoaded, setImgLoaded] = useState(() => isThumbInitiallyLoaded(src));

  useEffect(() => {
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      loadedThumbUrls.add(src);
      setImgLoaded(true);
    }
  }, [src]);

  return (
    <div className="h-32 sm:h-34 w-full rounded-xl overflow-hidden bg-gradient-to-br from-sky-200 to-emerald-100">
      {imgFailed ? (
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
            setImgLoaded(true);
          }}
          onError={() => {
            failedThumbUrls.add(src);
            setImgFailed(true);
          }}
          className={`w-full h-full object-cover block transition-opacity duration-200 ${
            imgLoaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
};

const SunkenOasisThumbnail: React.FC = () => {
  const src = MAP_THUMBNAIL_URLS.sunken_oasis;
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [imgFailed, setImgFailed] = useState(() => failedThumbUrls.has(src));
  const [imgLoaded, setImgLoaded] = useState(() => isThumbInitiallyLoaded(src));

  useEffect(() => {
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      loadedThumbUrls.add(src);
      setImgLoaded(true);
    }
  }, [src]);

  return (
    <div className="h-32 sm:h-34 w-full rounded-xl overflow-hidden bg-gradient-to-br from-amber-200 to-cyan-200">
      {imgFailed ? (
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
            setImgLoaded(true);
          }}
          onError={() => {
            failedThumbUrls.add(src);
            setImgFailed(true);
          }}
          className={`w-full h-full object-cover block transition-opacity duration-200 ${
            imgLoaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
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
  onSelectColor,
  onRenamePlayer,
  onStartMatch,
  onLeaveRoom,
}) => {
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
  const activeMapLabel = stagingMapId === 'sunken_oasis' ? 'Sunken Oasis' : 'Sports Yard';
  const localStagingPlayer =
    stagingSnapshot?.players.find((p) => p.id === localPlayerId) ?? null;
  const selectedColorUpper = localStagingPlayer?.color.toUpperCase() ?? '';
  const selectedColorLabel =
    AVATAR_COLOR_OPTIONS.find((opt) => opt.color.toUpperCase() === selectedColorUpper)?.label ?? '';

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between items-center p-4 overflow-hidden pointer-events-none">
      {/* Zone 1: Top Bar (Brand + Audio Toggle) */}
      <header className="w-full flex justify-between items-start gap-4 shrink-0 pointer-events-none">
        <ViewportScaled
          targetHeightRatio={0.048}
          minScale={0.82}
          maxScale={1.25}
          maxWidthRatio={0.66}
          transformOrigin="top left"
          className="pointer-events-auto"
        >
          <div className="flex items-baseline gap-3 px-4 py-2 bg-gradient-to-b from-white/90 to-sky-100/85 backdrop-blur-md border-[3px] border-white shadow-[0_8px_24px_rgba(14,116,144,0.18)] rounded-full whitespace-nowrap">
            <h1 className="text-base sm:text-lg font-extrabold tracking-wide text-slate-900 whitespace-nowrap">
              BACKSTABBER
            </h1>
            <span className="hidden sm:inline text-xs sm:text-sm font-semibold text-slate-600 whitespace-nowrap">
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
          className="shrink-0 pointer-events-auto"
        >
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-sfx="none"
              aria-pressed={uiSfxEnabled}
              onClick={onToggleUiSfx}
              title="Toggle menu button sounds"
              className={`flex items-center gap-2 px-4 py-2 text-sm font-bold bg-gradient-to-b border-[3px] border-white shadow-[0_8px_24px_rgba(14,116,144,0.18)] backdrop-blur-md rounded-full active:translate-y-0.5 transition-all cursor-pointer whitespace-nowrap ${
                uiSfxEnabled
                  ? 'text-slate-800 from-white/90 to-sky-100/85 hover:from-white hover:to-sky-50'
                  : 'text-slate-500 from-slate-100/85 to-slate-200/80 hover:from-white/90 hover:to-slate-100 opacity-75'
              }`}
            >
              {uiSfxEnabled ? (
                <Bell className="w-[17px] h-[17px] text-sky-600" strokeWidth={2.2} />
              ) : (
                <BellOff className="w-[17px] h-[17px] text-slate-500" strokeWidth={2.2} />
              )}
              <span>{uiSfxEnabled ? 'UI SFX On' : 'UI SFX Off'}</span>
            </button>

            <button
              type="button"
              data-sfx="none"
              aria-pressed={!muted}
              onClick={onToggleMute}
              className="flex items-center gap-2 px-4 py-2 text-sm font-bold text-slate-800 bg-gradient-to-b from-white/90 to-sky-100/85 hover:from-white hover:to-sky-50 backdrop-blur-md border-[3px] border-white shadow-[0_8px_24px_rgba(14,116,144,0.18)] rounded-full active:translate-y-0.5 transition-all cursor-pointer whitespace-nowrap"
            >
              {muted ? (
                <VolumeX className="w-[17px] h-[17px] text-rose-600" strokeWidth={2.2} />
              ) : (
                <Volume2 className="w-[17px] h-[17px] text-sky-600" strokeWidth={2.2} />
              )}
              <span>{muted ? 'Audio Muted' : 'Audio On'}</span>
            </button>
          </div>
        </ViewportScaled>
      </header>

      {/* Zone 2: Centered Lobby Card (dynamically scaled to available space between header & footer) */}
      <main
        ref={mainAreaRef}
        className={`flex-1 flex flex-col items-center min-h-0 w-full ${
          isUltraShort ? 'overflow-y-auto py-3 pointer-events-auto' : 'justify-center pointer-events-none'
        }`}
      >
        <div
          className="my-auto shrink-0 w-full flex items-center justify-center"
          style={
            isUltraShort && cardNaturalHeight > 0
              ? { height: `${Math.ceil(cardNaturalHeight * lobbyScale)}px` }
              : undefined
          }
        >
          {stagingSnapshot ? (
            /* Multiplayer Staging Lobby */
            <div
              ref={lobbyCardRef}
              style={{ transform: `scale(${lobbyScale})`, transformOrigin: 'center center' }}
              className="w-full max-w-[620px] p-5 sm:p-6 rounded-3xl bg-gradient-to-b from-slate-100/92 via-slate-100/90 to-slate-200/88 backdrop-blur-xl border-[3px] border-white shadow-[0_24px_60px_rgba(15,23,42,0.32)] pointer-events-auto"
            >
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200/90">
                <div>
                  <div className="flex items-center gap-2.5 mb-1.5">
                    <p className="text-sm sm:text-[15px] font-bold text-slate-700">Multiplayer Staging Room</p>
                    <span className="px-3 py-1 rounded-full bg-sky-100 border border-sky-200 text-sky-800 text-xs sm:text-[13px] font-extrabold">
                      Map: {activeMapLabel}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-3xl sm:text-4xl font-extrabold tracking-[0.18em] text-sky-600 tabular-nums">
                      {stagingSnapshot.code}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="h-11 flex items-center gap-1.5 px-4 text-sm sm:text-base font-bold text-slate-800 bg-white hover:bg-slate-50 border-2 border-sky-200 border-b-4 border-b-sky-300 active:translate-y-0.5 rounded-2xl transition-all cursor-pointer whitespace-nowrap"
                    >
                      {copied ? <Check className="w-4 h-4 text-emerald-600 stroke-[2.75]" /> : <Copy className="w-4 h-4 text-sky-600 stroke-[2.5]" />}
                      <span>{copied ? 'Copied' : 'Copy Code'}</span>
                    </button>
                  </div>
                </div>

                <div className="text-right text-slate-600 tabular-nums">
                  <div className="text-slate-900 font-extrabold text-base sm:text-lg">
                    {stagingSnapshot.players.length} / 6 Agents Ready
                  </div>
                  <div className="mt-0.5 text-xs sm:text-[13px] font-semibold text-slate-600">
                    3:00 Deathmatch · First to 10
                  </div>
                </div>
              </div>

              {/* Connected Roster */}
              <div className="py-3.5">
                <div className="flex items-center justify-between mb-2">
                  <h2 className="text-sm sm:text-[15px] font-bold text-slate-900">Active Roster</h2>
                  <span className="text-xs sm:text-[13px] font-semibold text-slate-600">
                    Share room code with friends to join
                  </span>
                </div>

                <div className="divide-y divide-slate-200/80 border-2 border-white rounded-2xl overflow-hidden bg-white/95 shadow-sm">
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
                        className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm sm:text-[15px]"
                      >
                        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                          <span
                            className="w-3.5 h-6 rounded-full shrink-0 border border-white shadow-xs transition-colors duration-150"
                            style={{ backgroundColor: p.color }}
                          />
                          {showInlineEdit ? (
                            <div className="flex items-center gap-1.5 min-w-0 flex-1 max-w-[260px]">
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
                                className={`min-w-0 flex-1 h-7 -my-0.5 px-2 text-sm font-bold text-slate-900 bg-slate-50 focus:bg-white border-2 rounded-lg outline-none transition-colors ${
                                  isDraftValid
                                    ? 'border-sky-300 focus:border-sky-500'
                                    : 'border-rose-300 focus:border-rose-500'
                                }`}
                              />
                              <button
                                type="button"
                                data-sfx="confirm"
                                disabled={!isDraftValid}
                                onClick={commitEditing}
                                title="Save display name"
                                aria-label="Save display name"
                                className="w-6 h-6 rounded-md bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer shadow-xs"
                              >
                                <Check className="w-3.5 h-3.5 stroke-[3]" />
                              </button>
                              <button
                                type="button"
                                data-sfx="back"
                                onClick={cancelEditing}
                                title="Cancel editing"
                                aria-label="Cancel editing"
                                className="w-6 h-6 rounded-md bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-600 border border-slate-200 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5 stroke-[2.5]" />
                              </button>
                            </div>
                          ) : (
                            <>
                              <span className="font-bold text-slate-800 truncate">{p.name}</span>
                              {isMe && !p.isBot && onRenamePlayer && (
                                <button
                                  type="button"
                                  data-sfx="click"
                                  onClick={startEditing}
                                  title="Edit display name"
                                  aria-label="Edit display name"
                                  className="w-6 h-6 rounded-md text-slate-400 hover:text-sky-600 hover:bg-sky-50 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5 stroke-[2.25]" />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-600 shrink-0">
                          {isMe && <span className="text-sky-600 font-bold">You</span>}
                          {isMe && (isRoomHost || p.isBot) && <span aria-hidden="true">·</span>}
                          {isRoomHost && <span>Host</span>}
                          {p.isBot && <span>AI Bot</span>}
                          {!isMe && !isRoomHost && !p.isBot && <span>Player</span>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* FCFS Avatar Color Selector */}
              <div className="py-3 px-4 rounded-2xl bg-white/90 border-2 border-white shadow-sm mb-3">
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <div className="flex items-baseline gap-2.5">
                    <span className="text-sm sm:text-[15px] font-bold uppercase tracking-wide text-slate-900">
                      Avatar Color
                    </span>
                    <span className="text-xs sm:text-[13px] font-bold uppercase tracking-wider text-slate-600">
                      First-Come, First-Served
                    </span>
                  </div>
                  {selectedColorLabel && (
                    <span className="text-xs sm:text-[13px] font-extrabold text-sky-700 whitespace-nowrap">
                      Selected: {selectedColorLabel}
                    </span>
                  )}
                </div>

                <div
                  role="group"
                  aria-label="Avatar Color (First-Come, First-Served)"
                  className="flex items-center justify-between gap-2"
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
                          if (!isTaken) onSelectColor(opt.color);
                        }}
                        style={{ backgroundColor: opt.color }}
                        className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center transition-all ${
                          isSelected
                            ? 'ring-[3px] ring-slate-900 ring-offset-2 ring-offset-white scale-105 shadow-md cursor-pointer'
                            : isTaken
                              ? 'opacity-40 cursor-not-allowed border-2 border-white/70'
                              : 'border-2 border-white shadow-sm hover:scale-110 active:scale-95 cursor-pointer'
                        }`}
                      >
                        {isSelected && (
                          <Check className="w-[18px] h-[18px] text-white stroke-[3] drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)]" />
                        )}
                        {!isSelected && isTaken && (
                          <Lock className="w-4 h-4 text-white stroke-[2.5] drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Room Arena Map Selector (host editable, guest read-only) */}
              <div className="flex flex-wrap items-center justify-between gap-3 py-3 px-4 rounded-2xl bg-white/90 border-2 border-white shadow-sm mb-3">
                <div>
                  <div className="text-sm sm:text-[15px] font-bold text-slate-900">Arena Map</div>
                  <div className="text-xs sm:text-[13px] font-medium text-slate-600">
                    {isHost
                      ? 'Applies to everyone in this room'
                      : 'Selected by the room host'}
                  </div>
                </div>
                {isHost ? (
                  <div
                    role="group"
                    aria-label="Arena Map"
                    className="h-10 p-1 rounded-full bg-slate-100 border border-slate-200 inline-flex items-center gap-1"
                  >
                    <button
                      type="button"
                      data-sfx="toggle"
                      aria-pressed={stagingMapId === 'sports_yard'}
                      onClick={() => onSetRoomMap('sports_yard')}
                      className={`h-full px-4 rounded-full text-sm font-bold flex items-center justify-center transition-all cursor-pointer whitespace-nowrap ${
                        stagingMapId === 'sports_yard'
                          ? 'bg-gradient-to-b from-sky-400 to-cyan-500 text-white shadow-sm'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                      }`}
                    >
                      Sports Yard
                    </button>
                    <button
                      type="button"
                      data-sfx="toggle"
                      aria-pressed={stagingMapId === 'sunken_oasis'}
                      onClick={() => onSetRoomMap('sunken_oasis')}
                      className={`h-full px-4 rounded-full text-sm font-bold flex items-center justify-center transition-all cursor-pointer whitespace-nowrap ${
                        stagingMapId === 'sunken_oasis'
                          ? 'bg-gradient-to-b from-amber-300 to-orange-400 text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                      }`}
                    >
                      Sunken Oasis
                    </button>
                  </div>
                ) : (
                  <span className="h-10 px-4 rounded-full bg-sky-100 border border-sky-200 text-sky-800 text-sm font-bold inline-flex items-center whitespace-nowrap">
                    {activeMapLabel}
                  </span>
                )}
              </div>

              {/* Host Bot Fill Option */}
              <div className="flex items-center justify-between gap-4 py-3 px-4 rounded-2xl bg-white/90 border-2 border-white shadow-sm mb-3">
                <div>
                  <div className="text-sm sm:text-[15px] font-bold text-slate-900">
                    Fill empty slots with AI bots
                  </div>
                  <div className="text-xs sm:text-[13px] font-medium text-slate-600">
                    Adds autonomous stealth bots up to 5 active agents
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  data-sfx="toggle"
                  aria-checked={stagingSnapshot.fillWithBots}
                  disabled={!isHost}
                  onClick={() => onToggleFillBots(!stagingSnapshot.fillWithBots)}
                  className={`relative inline-flex h-8 w-14 shrink-0 rounded-full border-2 transition-colors ${
                    stagingSnapshot.fillWithBots
                      ? 'bg-sky-500 border-sky-400'
                      : 'bg-slate-200 border-slate-300'
                  } ${isHost ? 'cursor-pointer' : 'opacity-50 cursor-not-allowed'}`}
                >
                  <span
                    className={`pointer-events-none inline-block h-6 w-6 rounded-full bg-white shadow transition-transform mt-0.5 ${
                      stagingSnapshot.fillWithBots ? 'translate-x-6.5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>

              {/* Mouse Sensitivity Setting */}
              <div className="flex items-center justify-between gap-4 py-3 px-4 rounded-2xl bg-white/90 border-2 border-white shadow-sm mb-3">
                <label htmlFor="staging-mouse-sensitivity" className="text-sm sm:text-[15px] font-bold text-slate-900 whitespace-nowrap">
                  Mouse Sensitivity
                </label>
                <div className="flex items-center gap-3 flex-1 max-w-xs">
                  <input
                    id="staging-mouse-sensitivity"
                    type="range"
                    min={0.1}
                    max={3.0}
                    step={0.1}
                    value={mouseSensitivity}
                    onChange={(e) => onMouseSensitivityChange(Number.parseFloat(e.target.value))}
                    onPointerUp={onSensitivityRelease}
                    className="w-full accent-sky-500 cursor-pointer"
                  />
                  <span className="w-12 text-right text-sm sm:text-[15px] font-extrabold text-sky-600 tabular-nums shrink-0">
                    {mouseSensitivity.toFixed(1)}x
                  </span>
                </div>
              </div>

              {/* Symmetrical MODE & GRAPHICS Row */}
              <div className="py-3 px-4 rounded-2xl bg-white/90 border-2 border-white shadow-sm">
                <div className="grid grid-cols-[1fr_auto_1fr] items-stretch gap-3">
                  {/* Left cell: MODE */}
                  <div className="flex flex-col items-center justify-center gap-1.5 min-w-0">
                    <span className="text-sm font-bold tracking-wider uppercase text-slate-900 leading-none text-center">
                      MODE
                    </span>
                    <div
                      role="group"
                      aria-label="Mode"
                      className="w-full h-10 p-1 rounded-full grid grid-cols-2 items-center gap-1 bg-slate-100 border border-slate-200"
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
                        className={`h-full w-full flex items-center justify-center gap-1.5 rounded-full text-sm font-bold whitespace-nowrap transition-all ${
                          isHost ? 'cursor-pointer' : 'cursor-not-allowed opacity-75'
                        } ${
                          !nightMode
                            ? 'bg-gradient-to-b from-sky-400 to-cyan-500 text-white shadow-sm'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                        }`}
                      >
                        <Sun className="w-4 h-4 stroke-[2.5] shrink-0" />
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
                        className={`h-full w-full flex items-center justify-center gap-1.5 rounded-full text-sm font-bold whitespace-nowrap transition-all ${
                          isHost ? 'cursor-pointer' : 'cursor-not-allowed opacity-75'
                        } ${
                          nightMode
                            ? 'bg-gradient-to-b from-amber-200 via-yellow-300 to-amber-400 text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                        }`}
                      >
                        <Moon className="w-4 h-4 stroke-[2.5] shrink-0" />
                        <span>Night</span>
                      </button>
                    </div>
                  </div>

                  {/* Center vertical divider */}
                  <div aria-hidden="true" className="w-px self-stretch bg-slate-200/90" />

                  {/* Right cell: GRAPHICS */}
                  <div className="flex flex-col items-center justify-center gap-1.5 min-w-0">
                    <span className="text-sm font-bold tracking-wider uppercase text-slate-900 leading-none text-center">
                      GRAPHICS
                    </span>
                    <div
                      role="group"
                      aria-label="Graphics Quality"
                      className="w-full h-10 p-1 rounded-full grid grid-cols-3 items-center gap-1 bg-slate-100 border border-slate-200"
                    >
                      <button
                        type="button"
                        data-sfx="toggle"
                        aria-pressed={graphicsQuality === 'high'}
                        onClick={() => onGraphicsQualityChange('high')}
                        className={`h-full w-full flex items-center justify-center rounded-full text-sm font-bold whitespace-nowrap transition-all cursor-pointer ${
                          graphicsQuality === 'high'
                            ? 'bg-gradient-to-b from-sky-400 to-cyan-500 text-white shadow-sm'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                        }`}
                      >
                        High
                      </button>
                      <button
                        type="button"
                        data-sfx="toggle"
                        aria-pressed={graphicsQuality === 'medium'}
                        onClick={() => onGraphicsQualityChange('medium')}
                        className={`h-full w-full flex items-center justify-center rounded-full text-sm font-bold whitespace-nowrap transition-all cursor-pointer ${
                          graphicsQuality === 'medium'
                            ? 'bg-gradient-to-b from-sky-400 to-cyan-500 text-white shadow-sm'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                        }`}
                      >
                        Mid
                      </button>
                      <button
                        type="button"
                        data-sfx="toggle"
                        aria-pressed={graphicsQuality === 'low'}
                        onClick={() => onGraphicsQualityChange('low')}
                        className={`h-full w-full flex items-center justify-center rounded-full text-sm font-bold whitespace-nowrap transition-all cursor-pointer ${
                          graphicsQuality === 'low'
                            ? 'bg-gradient-to-b from-sky-400 to-cyan-500 text-white shadow-sm'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                        }`}
                      >
                        Low
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {isSoftwareGl && graphicsQuality === 'high' && (
                <div className="mt-2.5 px-3.5 py-1.5 rounded-xl bg-amber-50/90 border border-amber-200 text-xs font-semibold text-amber-800 text-center">
                  Software renderer detected — switch Graphics to Mid or Low for smoother FPS
                </div>
              )}

              {error && (
                <div className="mt-3 px-4 py-2.5 rounded-2xl bg-rose-50 border-2 border-rose-200 text-sm font-semibold text-rose-600">
                  {error}
                </div>
              )}

              {/* Actions */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  data-sfx="back"
                  onClick={onLeaveRoom}
                  className="h-11 px-6 text-sm sm:text-base font-bold text-rose-600 bg-white hover:bg-rose-50 border-2 border-rose-200 border-b-4 border-b-rose-300 active:translate-y-0.5 rounded-full transition-all cursor-pointer"
                >
                  Leave Room
                </button>

                {isHost ? (
                  <button
                    type="button"
                    data-sfx="confirm"
                    onClick={onStartMatch}
                    className="h-11 flex items-center gap-2 px-7 text-sm sm:text-base font-bold text-white bg-gradient-to-b from-sky-400 to-cyan-500 hover:from-sky-300 hover:to-cyan-400 border-b-4 border-sky-600/80 active:translate-y-0.5 shadow-md shadow-sky-500/25 rounded-full transition-all cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Start Match</span>
                  </button>
                ) : (
                  <span className="text-sm font-semibold text-slate-600">
                    Waiting for host to start the match...
                  </span>
                )}
              </div>
            </div>
          ) : (
            /* Entry Title & 2-Map Matchmaker Card */
            <div
              ref={lobbyCardRef}
              style={{ transform: `scale(${lobbyScale})`, transformOrigin: 'center center' }}
              className="w-full max-w-[min(720px,92vw)] p-5 sm:p-6 rounded-3xl space-y-3.5 bg-gradient-to-b from-white/92 via-sky-50/90 to-sky-100/88 backdrop-blur-md border-[3px] border-white shadow-[0_14px_38px_rgba(14,116,144,0.24)] pointer-events-auto"
            >
              {/* Hero Title & Subtitle */}
              <div className="text-center">
                <h2 className="text-2xl sm:text-[26px] md:text-[29px] font-extrabold tracking-normal text-slate-900 text-center uppercase leading-tight sm:whitespace-nowrap">
                  READ THEIR BACK CODE. TYPE IT FIRST!
                </h2>
                <p className="mt-1.5 text-sm font-medium text-slate-600 text-center max-w-[580px] mx-auto leading-snug">
                  Every agent carries a glowing 5-digit code on their back. Hug walls to guard yours. Type their digits to eliminate them.
                </p>
              </div>

              {/* SELECT ARENA MAP Section */}
              <div className="p-3.5 rounded-2xl bg-sky-100/55 border-2 border-white shadow-inner">
                <div className="text-sm font-bold tracking-wider uppercase text-slate-800 mb-2.5 px-1">
                  SELECT ARENA MAP
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  {/* Sports Yard Card */}
                  <button
                    type="button"
                    data-sfx="toggle"
                    aria-pressed={selectedMap === 'sports_yard'}
                    onClick={() => onSelectMap('sports_yard')}
                    className={
                      selectedMap === 'sports_yard'
                        ? 'rounded-2xl p-2 bg-sky-50/95 border-[3px] border-sky-400 shadow-md shadow-sky-500/15 transition-all cursor-pointer flex flex-col items-center text-center'
                        : 'rounded-2xl p-2 bg-white border-2 border-slate-300/90 hover:border-sky-400 shadow-sm transition-all cursor-pointer flex flex-col items-center text-center'
                    }
                  >
                    <SportsYardThumbnail />
                    <div className="mt-2.5 text-sm sm:text-[15px] font-extrabold uppercase tracking-wide text-slate-900">
                      SPORTS YARD
                    </div>
                    <div className="mt-1.5 flex justify-center">
                      {selectedMap === 'sports_yard' ? (
                        <span className="px-3 py-0.5 rounded-full bg-emerald-500 text-white text-xs font-extrabold tracking-wide shadow-xs inline-flex items-center gap-1.5 whitespace-nowrap">
                          <span className="w-1.5 h-1.5 rounded-full bg-white" />
                          CURRENTLY SELECTED
                        </span>
                      ) : (
                        <span className="px-3 py-0.5 rounded-full bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap">
                          <Play className="w-3 h-3 fill-current" />
                          Click to Select
                        </span>
                      )}
                    </div>
                  </button>

                  {/* Sunken Oasis Card */}
                  <button
                    type="button"
                    data-sfx="toggle"
                    aria-pressed={selectedMap === 'sunken_oasis'}
                    onClick={() => onSelectMap('sunken_oasis')}
                    className={
                      selectedMap === 'sunken_oasis'
                        ? 'rounded-2xl p-2 bg-sky-50/95 border-[3px] border-sky-400 shadow-md shadow-sky-500/15 transition-all cursor-pointer flex flex-col items-center text-center'
                        : 'rounded-2xl p-2 bg-white border-2 border-slate-300/90 hover:border-sky-400 shadow-sm transition-all cursor-pointer flex flex-col items-center text-center'
                    }
                  >
                    <SunkenOasisThumbnail />
                    <div className="mt-2.5 text-sm sm:text-[15px] font-extrabold uppercase tracking-wide text-slate-900">
                      SUNKEN OASIS
                    </div>
                    <div className="mt-1.5 flex justify-center">
                      {selectedMap === 'sunken_oasis' ? (
                        <span className="px-3 py-0.5 rounded-full bg-emerald-500 text-white text-xs font-extrabold tracking-wide shadow-xs inline-flex items-center gap-1.5 whitespace-nowrap">
                          <span className="w-1.5 h-1.5 rounded-full bg-white" />
                          CURRENTLY SELECTED
                        </span>
                      ) : (
                        <span className="px-3 py-0.5 rounded-full bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap">
                          <Play className="w-3 h-3 fill-current" />
                          Click to Select
                        </span>
                      )}
                    </div>
                  </button>
                </div>
              </div>

              {/* Symmetrical MODE & GRAPHICS Row */}
              <div className="py-3 px-4 rounded-2xl bg-white/90 border-2 border-sky-200 shadow-xs">
                <div className="grid grid-cols-[1fr_auto_1fr] items-stretch gap-3">
                  {/* Left cell: MODE */}
                  <div className="flex flex-col items-center justify-center gap-1.5 min-w-0">
                    <span className="text-sm font-bold tracking-wider uppercase text-slate-800 leading-none text-center">
                      MODE
                    </span>
                    <div
                      role="group"
                      aria-label="Mode"
                      className="w-full h-10 p-1 rounded-full grid grid-cols-2 items-center gap-1 bg-sky-100/90 border border-sky-200 shadow-inner"
                    >
                      <button
                        type="button"
                        data-sfx="toggle"
                        aria-pressed={!nightMode}
                        onClick={() => onNightModeChange(false)}
                        className={`h-full w-full flex items-center justify-center gap-1.5 rounded-full text-sm font-bold whitespace-nowrap transition-all cursor-pointer ${
                          !nightMode
                            ? 'bg-gradient-to-b from-sky-400 to-cyan-500 text-white shadow-sm'
                            : 'text-slate-700 hover:text-slate-900 hover:bg-white/85'
                        }`}
                      >
                        <Sun className="w-4 h-4 stroke-[2.5] shrink-0" />
                        <span>Day</span>
                      </button>
                      <button
                        type="button"
                        data-sfx="toggle"
                        aria-pressed={nightMode}
                        onClick={() => onNightModeChange(true)}
                        className={`h-full w-full flex items-center justify-center gap-1.5 rounded-full text-sm font-bold whitespace-nowrap transition-all cursor-pointer ${
                          nightMode
                            ? 'bg-gradient-to-b from-amber-300 via-yellow-400 to-amber-500 text-slate-900 shadow-sm'
                            : 'text-slate-700 hover:text-slate-900 hover:bg-white/85'
                        }`}
                      >
                        <Moon className="w-4 h-4 stroke-[2.5] shrink-0" />
                        <span>Night</span>
                      </button>
                    </div>
                  </div>

                  {/* Center vertical divider */}
                  <div aria-hidden="true" className="w-px self-stretch bg-slate-200/90" />

                  {/* Right cell: GRAPHICS */}
                  <div className="flex flex-col items-center justify-center gap-1.5 min-w-0">
                    <span className="text-sm font-bold tracking-wider uppercase text-slate-800 leading-none text-center">
                      GRAPHICS
                    </span>
                    <div
                      role="group"
                      aria-label="Graphics Quality"
                      className="w-full h-10 p-1 rounded-full grid grid-cols-3 items-center gap-1 bg-sky-100/90 border border-sky-200 shadow-inner"
                    >
                      <button
                        type="button"
                        data-sfx="toggle"
                        aria-pressed={graphicsQuality === 'high'}
                        onClick={() => onGraphicsQualityChange('high')}
                        className={`h-full w-full flex items-center justify-center rounded-full text-sm font-bold whitespace-nowrap transition-all cursor-pointer ${
                          graphicsQuality === 'high'
                            ? 'bg-gradient-to-b from-sky-400 to-cyan-500 text-white shadow-sm'
                            : 'text-slate-700 hover:text-slate-900 hover:bg-white/85'
                        }`}
                      >
                        High
                      </button>
                      <button
                        type="button"
                        data-sfx="toggle"
                        aria-pressed={graphicsQuality === 'medium'}
                        onClick={() => onGraphicsQualityChange('medium')}
                        className={`h-full w-full flex items-center justify-center rounded-full text-sm font-bold whitespace-nowrap transition-all cursor-pointer ${
                          graphicsQuality === 'medium'
                            ? 'bg-gradient-to-b from-sky-400 to-cyan-500 text-white shadow-sm'
                            : 'text-slate-700 hover:text-slate-900 hover:bg-white/85'
                        }`}
                      >
                        Mid
                      </button>
                      <button
                        type="button"
                        data-sfx="toggle"
                        aria-pressed={graphicsQuality === 'low'}
                        onClick={() => onGraphicsQualityChange('low')}
                        className={`h-full w-full flex items-center justify-center rounded-full text-sm font-bold whitespace-nowrap transition-all cursor-pointer ${
                          graphicsQuality === 'low'
                            ? 'bg-gradient-to-b from-sky-400 to-cyan-500 text-white shadow-sm'
                            : 'text-slate-700 hover:text-slate-900 hover:bg-white/85'
                        }`}
                      >
                        Low
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {isSoftwareGl && graphicsQuality === 'high' && (
                <div className="px-3.5 py-1.5 rounded-xl bg-amber-50/95 border border-amber-200 text-xs font-semibold text-amber-800 text-center">
                  Software renderer detected — switch Graphics to Mid or Low for smoother FPS
                </div>
              )}

              {/* PLAYER NAME & SENS Row */}
              <div className="py-2.5 px-4 rounded-2xl bg-white/90 border-2 border-sky-200 shadow-xs flex items-center gap-3">
                <div className="flex-1 flex items-center gap-2.5 min-w-0">
                  <label
                    htmlFor="agent-name"
                    className="text-sm font-bold uppercase tracking-wide text-slate-800 whitespace-nowrap"
                  >
                    PLAYER NAME:
                  </label>
                  <input
                    id="agent-name"
                    type="text"
                    maxLength={16}
                    value={playerName}
                    onChange={(e) => onPlayerNameChange(e.target.value)}
                    placeholder="Enter your name"
                    className="flex-1 min-w-0 h-11 px-3.5 text-sm sm:text-base font-bold text-slate-800 placeholder:text-slate-400 bg-slate-50 focus:bg-white border-2 border-sky-200 focus:border-sky-400 rounded-xl outline-none transition-colors"
                  />
                </div>

                <div className="flex items-center gap-2 shrink-0 pl-3 border-l-2 border-sky-200">
                  <label
                    htmlFor="lobby-mouse-sensitivity"
                    className="text-sm font-bold uppercase text-slate-700 whitespace-nowrap"
                  >
                    SENS
                  </label>
                  <input
                    id="lobby-mouse-sensitivity"
                    type="range"
                    min={0.1}
                    max={3.0}
                    step={0.1}
                    value={mouseSensitivity}
                    onChange={(e) => onMouseSensitivityChange(Number.parseFloat(e.target.value))}
                    onPointerUp={onSensitivityRelease}
                    className="w-24 accent-sky-500 cursor-pointer"
                  />
                  <span className="text-sm sm:text-[15px] font-extrabold text-sky-600 tabular-nums w-10 text-right">
                    {mouseSensitivity.toFixed(1)}x
                  </span>
                </div>
              </div>

              {/* Bottom 2-Column Action Cards */}
              <div className="grid grid-cols-2 gap-3.5">
                {/* Solo Arena */}
                <div className="flex flex-col justify-between p-4 rounded-2xl bg-white/95 border-2 border-sky-200/85 shadow-sm">
                  <div>
                    <h3 className="flex items-center gap-2 text-base sm:text-lg font-extrabold text-slate-900">
                      <Bot className="w-4.5 h-4.5 text-sky-500 stroke-[2.5]" />
                      <span>Solo Arena</span>
                    </h3>
                    <p className="mt-1.5 text-xs sm:text-[13px] font-medium text-slate-600 leading-relaxed">
                      Jump into a 3-minute match vs. 4 AI bots that patrol, hug walls, and flank.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-sfx="confirm"
                    onClick={onStartSolo}
                    className="mt-3 w-full h-11 flex items-center justify-center gap-2 px-4 text-sm sm:text-base font-bold text-white bg-gradient-to-b from-sky-400 to-cyan-500 hover:from-sky-300 hover:to-cyan-400 border-b-4 border-sky-600/80 active:translate-y-0.5 shadow-md shadow-sky-500/25 rounded-xl transition-all cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Play vs. AI Bots</span>
                  </button>
                </div>

                {/* Multiplayer Room */}
                <div className="flex flex-col justify-between p-4 rounded-2xl bg-white/95 border-2 border-sky-200/85 shadow-sm">
                  <div>
                    <h3 className="flex items-center gap-2 text-base sm:text-lg font-extrabold text-slate-900">
                      <Users className="w-4.5 h-4.5 text-orange-500 stroke-[2.5]" />
                      <span>Multiplayer Room</span>
                    </h3>
                    <p className="mt-1.5 text-xs sm:text-[13px] font-medium text-slate-600 leading-relaxed">
                      Create a private lobby or enter a room code to play live with friends.
                    </p>
                  </div>

                  <div className="mt-3">
                    <button
                      type="button"
                      data-sfx="confirm"
                      disabled={connecting}
                      onClick={onCreateRoom}
                      className="w-full h-11 flex items-center justify-center gap-2 px-4 text-sm sm:text-base font-bold text-white bg-gradient-to-b from-orange-400 to-rose-500 hover:from-orange-300 hover:to-rose-400 disabled:opacity-50 border-b-4 border-rose-600/80 active:translate-y-0.5 shadow-md shadow-orange-500/25 rounded-xl transition-all cursor-pointer"
                    >
                      <Plus className="w-4 h-4 stroke-[2.75]" />
                      <span>{connecting ? 'Connecting...' : 'Create Room'}</span>
                    </button>

                    <div className="mt-2 flex items-center gap-2">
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
                        className="w-24 sm:w-26 h-11 px-2.5 text-sm sm:text-base font-extrabold uppercase tracking-[0.18em] text-center text-slate-800 placeholder:text-slate-400 bg-slate-50 focus:bg-white border-2 border-sky-200 focus:border-orange-400 rounded-xl outline-none transition-colors"
                      />
                      <button
                        type="button"
                        data-sfx="confirm"
                        disabled={connecting || joinCode.length < 4}
                        onClick={onJoinRoom}
                        className="flex-1 h-11 flex items-center justify-center gap-1.5 px-3 text-sm sm:text-base font-bold text-slate-800 bg-white hover:bg-sky-50 disabled:opacity-45 border-2 border-sky-200 border-b-4 border-b-sky-300 active:translate-y-0.5 rounded-xl transition-all cursor-pointer whitespace-nowrap"
                      >
                        <LogIn className="w-4 h-4 text-sky-600 stroke-[2.5]" />
                        <span>Join Room</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* How to Play Interactive Tutorial Strip */}
              <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-gradient-to-r from-emerald-50/95 via-teal-50/90 to-sky-50/95 border-2 border-emerald-200/90 shadow-xs">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                    <GraduationCap className="w-5 h-5 stroke-[2.5]" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm sm:text-[15px] font-extrabold text-slate-900">
                      New to Backstabber?
                    </div>
                    <div className="text-xs sm:text-[13px] font-medium text-slate-600">
                      Learn back codes, flanking punches, abilities &amp; Red Zone.
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    data-sfx="click"
                    onClick={() => setRulesModalOpen(true)}
                    className="h-11 flex items-center justify-center gap-1.5 px-3.5 text-sm font-bold text-slate-800 bg-white hover:bg-sky-50 border-2 border-emerald-200 border-b-4 border-b-emerald-300 active:translate-y-0.5 rounded-xl transition-all cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <BookOpen className="w-4 h-4 text-emerald-600 stroke-[2.5]" />
                    <span>Rules &amp; Tips</span>
                  </button>
                  <button
                    type="button"
                    data-sfx="confirm"
                    onClick={onStartTutorial}
                    className="h-11 flex items-center justify-center gap-1.5 px-4 text-sm sm:text-base font-bold text-white bg-gradient-to-b from-emerald-400 to-teal-500 hover:from-emerald-300 hover:to-teal-400 border-b-4 border-teal-600/80 active:translate-y-0.5 shadow-sm shadow-emerald-500/20 rounded-xl transition-all cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <GraduationCap className="w-4 h-4 stroke-[2.5]" />
                    <span>How to Play</span>
                  </button>
                </div>
              </div>

              {error && (
                <div className="px-4 py-2.5 rounded-xl bg-rose-50 border-2 border-rose-200 text-sm font-semibold text-rose-600">
                  {error}
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      {/* Zone 3: Detached Bottom Keybind Pill */}
      <footer className="shrink-0 pb-1 w-full flex justify-center pointer-events-none">
        <ViewportScaled
          targetHeightRatio={0.042}
          minScale={0.78}
          maxScale={1.18}
          maxWidthRatio={0.92}
          transformOrigin="bottom center"
          className="pointer-events-auto"
        >
          <div className="flex flex-wrap md:flex-nowrap items-center justify-center gap-x-2.5 gap-y-1 max-w-[94vw] md:max-w-none px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-white/90 backdrop-blur-md border-[3px] border-white rounded-full shadow-[0_8px_24px_rgba(14,116,144,0.18)] md:whitespace-nowrap">
            <span>
              <strong className="px-2 py-0.5 mr-1 rounded-md bg-sky-50 border border-sky-200 text-sky-900 text-xs sm:text-sm font-bold">WASD</strong>
              Move
            </span>
            <span aria-hidden="true" className="text-slate-300">|</span>
            <span>
              <strong className="px-2 py-0.5 mr-1 rounded-md bg-sky-50 border border-sky-200 text-sky-900 text-xs sm:text-sm font-bold">Mouse</strong>
              Look
            </span>
            <span aria-hidden="true" className="text-slate-300">|</span>
            <span>
              <strong className="px-2 py-0.5 mr-1 rounded-md bg-sky-100 border border-sky-300 text-sky-950 text-xs sm:text-sm font-bold">0–9</strong>
              Type Back Code
            </span>
            <span aria-hidden="true" className="text-slate-300">|</span>
            <span className="inline-flex items-center">
              <strong className="inline-flex items-center justify-center px-2 py-0.5 mr-1 rounded-md bg-sky-50 border border-sky-200 text-sky-900 text-xs sm:text-sm font-bold">
                <svg
                  className="w-3.5 h-3.5 text-slate-700 shrink-0"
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
            <span aria-hidden="true" className="text-slate-300">|</span>
            <span>
              <strong className="px-2 py-0.5 mr-1 rounded-md bg-sky-50 border border-sky-200 text-sky-900 text-xs sm:text-sm font-bold">Shift</strong>
              Dash
            </span>
            <span aria-hidden="true" className="text-slate-300">|</span>
            <span>
              <strong className="px-2 py-0.5 mr-1 rounded-md bg-sky-50 border border-sky-200 text-sky-900 text-xs sm:text-sm font-bold">Q</strong>
              Decoy Clone
            </span>
            <span aria-hidden="true" className="text-slate-300">|</span>
            <span>
              <strong className="px-2 py-0.5 mr-1 rounded-md bg-sky-50 border border-sky-200 text-sky-900 text-xs sm:text-sm font-bold">E</strong>
              Smoke Bomb
            </span>
          </div>
        </ViewportScaled>
      </footer>

      {/* How to Play / Rules & Punch Guide Modal */}
      {rulesModalOpen && !stagingSnapshot && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="rules-modal-title"
          onClick={() => setRulesModalOpen(false)}
          className="fixed inset-0 z-40 bg-slate-900/45 backdrop-blur-sm flex items-center justify-center p-4 pointer-events-auto"
        >
          <div
            ref={rulesCardRef}
            onClick={(e) => e.stopPropagation()}
            style={{ transform: `scale(${rulesModalScale})`, transformOrigin: 'center center' }}
            className="w-[min(92vw,540px)] bg-gradient-to-b from-white/95 to-sky-50/95 backdrop-blur-xl border-[3px] border-white rounded-3xl p-5 sm:p-6 shadow-2xl text-left"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-b from-sky-400 to-cyan-500 border-2 border-white shadow-sm flex items-center justify-center text-white shrink-0">
                  <BookOpen className="w-5 h-5 stroke-[2.5]" />
                </div>
                <div>
                  <h2 id="rules-modal-title" className="text-lg sm:text-xl font-extrabold text-slate-900 leading-tight">
                    How to Play &amp; Controls
                  </h2>
                  <p className="text-xs sm:text-[13px] font-medium text-slate-600">
                    Read back codes, counter wall-campers, and control the Red Zone.
                  </p>
                </div>
              </div>
              <button
                type="button"
                data-sfx="back"
                aria-label="Close How to Play modal"
                onClick={() => setRulesModalOpen(false)}
                className="w-9 h-9 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4 stroke-[2.5]" />
              </button>
            </div>

            {/* Core Objective */}
            <div className="mt-4 p-3.5 rounded-2xl bg-white/90 border border-sky-200/80 shadow-xs space-y-1">
              <div className="text-xs font-extrabold uppercase tracking-wider text-sky-700">
                Core Objective
              </div>
              <p className="text-xs sm:text-[13px] font-medium text-slate-700 leading-relaxed">
                Every agent carries a glowing <strong className="font-bold text-slate-900">5-digit code</strong> on their back. Sneak behind opponents and press <strong className="font-bold text-slate-900">0–9</strong> to eliminate them—and hug walls to guard your own back.
              </p>
            </div>

            {/* Punch Mechanic Breakdown */}
            <div className="mt-3 p-3.5 rounded-2xl bg-gradient-to-br from-amber-50/95 to-yellow-50/90 border-2 border-amber-200/90 shadow-xs space-y-2">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-800">
                <Hand className="w-4 h-4 text-amber-600 stroke-[2.5]" />
                <span>Punch Mechanic (Left Click)</span>
              </div>
              <ul className="space-y-1.5 text-xs sm:text-[13px] font-medium text-slate-700 leading-snug">
                <li>
                  <strong className="font-bold text-slate-900">Always-Active Punch (No Damage):</strong> You can punch at any time, but punching opponents in the open does nothing (no damage or knockback).
                </li>
                <li>
                  <strong className="font-bold text-slate-900">Countering Wall-Campers:</strong> Punching ONLY triggers displacement when an opponent is{' '}
                  <strong className="font-bold text-slate-900">wall-camping</strong> (backing against a wall to hide their code){' '}
                  <strong className="font-bold text-slate-900">and you flank them from either their left or right side</strong>.
                </li>
                <li>
                  <strong className="font-bold text-slate-900">Visual Cue:</strong> Watch for the{' '}
                  <strong className="font-extrabold text-amber-800">&quot;PUNCH TO DISPLACE&quot;</strong> prompt—punching while it&apos;s active shoves them off the wall and exposes their back code.
                </li>
              </ul>
            </div>

            {/* Abilities & Red Zone Quick Grid */}
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-medium text-slate-700 bg-white/90 border border-sky-200/80 rounded-2xl p-3 shadow-xs leading-snug">
              <div>
                <span className="font-bold text-sky-600">Shift · Dash:</span> Burst forward to escape or flank behind cover.
              </div>
              <div>
                <span className="font-bold text-sky-600">Q · Decoy Clone:</span> Bait rivals into typing a fake code to stun &amp; reveal them.
              </div>
              <div>
                <span className="font-bold text-sky-600">E · Smoke Bomb:</span> Drop a smoke cloud to block line of sight to your back.
              </div>
              <div>
                <span className="font-bold text-rose-600">Center Red Zone:</span> Step inside within 7s at 0:45, 1:30 &amp; 2:15 to survive.
              </div>
            </div>

            <div className="mt-4 flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                data-sfx="back"
                onClick={() => setRulesModalOpen(false)}
                className="flex-1 h-10 px-4 text-sm font-bold text-slate-700 bg-white hover:bg-slate-50 border-2 border-slate-200 border-b-4 border-b-slate-300 active:translate-y-0.5 rounded-xl transition-all cursor-pointer"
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
                className="flex-1 h-10 flex items-center justify-center gap-1.5 px-4 text-sm font-bold text-white bg-gradient-to-b from-emerald-400 to-teal-500 hover:from-emerald-300 hover:to-teal-400 border-b-4 border-teal-600/80 active:translate-y-0.5 shadow-sm rounded-xl transition-all cursor-pointer"
              >
                <GraduationCap className="w-4 h-4 stroke-[2.5]" />
                <span>Start Interactive Tutorial</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
