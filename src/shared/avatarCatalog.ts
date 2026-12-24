import type { AvatarConfig } from './types.ts';
export type { AvatarConfig } from './types.ts';

// Suit values also identify the existing sports kits and room color reservations.
export const suitColors = {
  blue: '#06B6D4',
  pink: '#EC4899',
  green: '#84CC16',
  purple: '#A855F7',
  red: '#EF4444',
  orange: '#FF882D',
  teal: '#129B99',
  yellow: '#F59E0B',
  navy: '#274583',
  coral: '#FB7185',
  mint: '#59DDA2',
  charcoal: '#334155',
};
export const skinTones = {
  fair: '#FFE0C9',
  peach: '#FCD5B5',
  olive: '#DDA573',
  warm_medium: '#BF7953',
  brown: '#8E4E36',
  deep_ebony: '#532D25',
};
export const hairColors = {
  black: '#211C29',
  dark_brown: '#392334',
  warm_brown: '#79422F',
  ginger: '#DF6020',
  blonde: '#FFE495',
  cyan: '#24DAF2',
};

function keys<T extends object>(obj: T) {
  return Object.keys(obj) as (keyof T & string)[];
}

export const avatarCatalog = {
  suitColor: keys(suitColors),
  skinTone: keys(skinTones),
  faceStyle: [
    'classic',
    'big_grin',
    'freckles_smirk',
    'buck_teeth',
    'chubby_puffed',
    'chubby_gap_grin',
    'unibrow_stern',
    'beard_stubble',
    'mustache_beard',
    'goatee_grin',
    'sleepy_chill',
    'cocky_smirk',
  ],
  hairStyle: [
    'bald',
    'buzz',
    'classic_tuft',
    'big_afro',
    'high_top_fade',
    'curly_puff',
    'braids_twists',
    'mohawk',
    'spiky',
    'bowl_cut',
    'curtains',
    'slick_undercut',
    'pompadour',
    'tousled',
  ],
  hairColor: keys(hairColors),
  headgear: [
    'none',
    'classic_headband',
    'knotted_bandana',
    'backwards_cap',
    'knit_beanie',
    'striped_beanie',
    'bucket_hat',
    'sports_visor',
    'propeller_cap',
    'gold_crown',
    'arcade_horns',
    'forehead_goggles',
  ],
  eyewear: [
    'none',
    'dark_shades',
    'yellow_visor_shades',
    'wrap_shades',
    'neon_retro_shades',
    'round_glasses',
    'round_tinted_shades',
    'square_glasses',
  ],
  audioGear: ['none', 'over_ear_headphones', 'neck_headphones'],
  facePatch: ['none', 'nose_bandaid', 'cheek_bandages', 'forehead_bandage'],
} as const;

export function displayName(id: AvatarConfig[keyof AvatarConfig]) {
  return id.replaceAll('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export const defaultAvatarConfig: AvatarConfig = {
  suitColor: 'blue',
  skinTone: 'peach',
  faceStyle: 'classic',
  hairStyle: 'classic_tuft',
  hairColor: 'dark_brown',
  headgear: 'classic_headband',
  eyewear: 'none',
  audioGear: 'none',
  facePatch: 'none',
};

export function sanitizeAvatarConfig(raw: unknown): AvatarConfig {
  const config = { ...defaultAvatarConfig };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return config;
  for (const key of keys(avatarCatalog)) {
    const value = (raw as Record<string, unknown>)[key];
    if (
      Object.hasOwn(raw, key) &&
      typeof value === 'string' &&
      (avatarCatalog[key] as readonly string[]).includes(value)
    ) {
      Object.assign(config, { [key]: value });
    }
  }
  return config;
}

export function randomizeAvatarConfig(): AvatarConfig {
  const config = { ...defaultAvatarConfig };
  for (const key of keys(avatarCatalog)) {
    const ids = avatarCatalog[key];
    Object.assign(config, { [key]: ids[Math.floor(Math.random() * ids.length)] });
  }
  return config;
}

export function suitId(color: string) {
  return avatarCatalog.suitColor.find((id) => id === color || suitColors[id] === color.toUpperCase()) ?? 'blue';
}

export const avatarStorageKey = 'backstabber_avatar_config_v1';
export function loadAvatarConfig(): AvatarConfig {
  try {
    const stored = localStorage.getItem(avatarStorageKey);
    if (stored) return sanitizeAvatarConfig(JSON.parse(stored));
    const old =
      localStorage.getItem('backstabber_suit_color') ??
      localStorage.getItem('backstabber_avatar_color') ??
      localStorage.getItem('backstabber_color');
    if (old) return { ...defaultAvatarConfig, suitColor: suitId(old.replaceAll('"', '')) };
  } catch {
    /* Storage can be disabled or corrupt. */
  }
  return { ...defaultAvatarConfig };
}
