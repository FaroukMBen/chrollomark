/**
 * ChrolloMark Theme
 * Dark-first design with purple accent for manga/webtoon readers
 */

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#1A1A2E',
    textSecondary: '#64748B',
    background: '#F8FAFC',
    surface: '#FFFFFF',
    surfaceElevated: '#F1F5F9',
    primary: '#7C3AED',
    primaryLight: '#A78BFA',
    primaryDark: '#5B21B6',
    accent: '#F59E0B',
    accentLight: '#FDE68A',
    border: '#E2E8F0',
    borderLight: '#F1F5F9',
    success: '#10B981',
    error: '#EF4444',
    warning: '#F59E0B',
    tint: '#7C3AED',
    icon: '#64748B',
    tabIconDefault: '#94A3B8',
    tabIconSelected: '#7C3AED',
    card: '#FFFFFF',
    cardBorder: 'rgba(124, 58, 237, 0.1)',
    overlay: 'rgba(0, 0, 0, 0.5)',
    skeleton: '#E2E8F0',
  },
  dark: {
    text: '#F1F5F9',
    textSecondary: '#94A3B8',
    background: '#0B0B14',
    surface: '#151525',
    surfaceElevated: '#1E1E35',
    primary: '#8B5CF6',
    primaryLight: '#A78BFA',
    primaryDark: '#6D28D9',
    accent: '#F59E0B',
    accentLight: '#FDE68A',
    border: 'rgba(148, 163, 184, 0.15)',
    borderLight: 'rgba(148, 163, 184, 0.08)',
    success: '#34D399',
    error: '#F87171',
    warning: '#FBBF24',
    tint: '#A78BFA',
    icon: '#94A3B8',
    tabIconDefault: '#64748B',
    tabIconSelected: '#A78BFA',
    card: 'rgba(30, 30, 53, 0.8)',
    cardBorder: 'rgba(139, 92, 246, 0.15)',
    overlay: 'rgba(0, 0, 0, 0.7)',
    skeleton: '#1E1E35',
  },
};

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded:
      "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export const BorderRadius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 9999,
};

export const Shadows = {
  sm: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  md: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  lg: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 8,
  },
  glow: {
    shadowColor: '#8B5CF6',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 6,
  },
};

export const StoryTypes = ['Manga', 'Webtoon', 'Anime', 'Movie', 'Series', 'Book'] as const;

export const ReadingStatuses = [
  'Reading',
  'Completed',
  'Plan to Read',
  'On Hold',
  'Dropped',
] as const;

export const Genres = [
  'Action',
  'Adventure',
  'Comedy',
  'Drama',
  'Fantasy',
  'Horror',
  'Isekai',
  'Martial Arts',
  'Mystery',
  'Psychological',
  'Romance',
  'Sci-Fi',
  'Slice of Life',
  'Sports',
  'Supernatural',
  'Thriller',
  'Tragedy',
] as const;

/**
 * Mature, opaque tones used by faceted ("folded") surfaces.
 * base      → lower facet fill
 * accent    → pills / secondary blocks
 * highlight → strong accent (buttons, bars)
 * text      → tinted text on base/accent
 * crest     → thin light line on the fold ridge
 */
export type MatureTone = {
  base: string;
  accent: string;
  highlight: string;
  text: string;
  crest: string;
};

export const MatureTones = {
  plum: { base: '#3c2944', accent: '#4d4351', highlight: '#9f34d8', text: '#ffe8ff', crest: 'rgba(194, 159, 209, 0.28)' },
  mineral: { base: '#1F3A37', accent: '#4a817a', highlight: '#5fbaaf', text: '#c2fcf4', crest: 'rgba(194, 252, 244, 0.25)' },
  slate: { base: '#283E52', accent: '#345672', highlight: '#4f8ab7', text: '#d5e4f5', crest: 'rgba(213, 228, 245, 0.25)' },
  umber: { base: '#3B2C1A', accent: '#5C4424', highlight: '#e09f3e', text: '#F5E3C8', crest: 'rgba(245, 227, 200, 0.25)' },
  terracotta: { base: '#3D2422', accent: '#5C332C', highlight: '#ff631f', text: '#FFE0D1', crest: 'rgba(255, 224, 209, 0.25)' },
  crimson: { base: '#3D1D28', accent: '#5E283A', highlight: '#d12300', text: '#FFD6DE', crest: 'rgba(255, 214, 222, 0.25)' },
  graphite: { base: '#352D39', accent: '#4d4351', highlight: '#a387af', text: '#fff5ff', crest: 'rgba(255, 245, 255, 0.20)' },
} satisfies Record<string, MatureTone>;

/**
 * Brand Bento-Mosaic geometry & surface palette anchored on #9f34d8 / #3c2944 / #211825 / #4d4351 / #5fbaaf.
 * Distinct deck vs. results canvas so the top control section and feed have clear visual hierarchy.
 */
export const Bento = {
  outerRadius: 20,
  cardRadius: 18,
  innerCut: 5,
  seam: 6,
  microSeam: 4,
  dark: {
    canvas: '#211825',          // Results feed backdrop (Pin / Natural Palette deep plum)
    deckSurface: '#312238',     // Top section container backdrop (distinct from results canvas)
    deckBlock: '#3c2944',       // Top section tiles (Highlight / Cube Palette)
    deckBlockRecessed: '#291D2F',
    deckBorder: '#57475E',
    block: '#2D2133',           // Result card surface
    blockElevated: '#3c2944',   // Elevated result card surface
    blockRecessed: '#251B2A',
    border: '#4d4351',          // Classy / Grey Friends structural border
    borderStrong: '#695970',
    cardSlab: '#0D0910',        // Hard offset shadow slab
    ink: '#fff5ff',             // Natural Palette warm white
    inkMuted: '#b3a7b8',        // Classy / Dust Palette lavender-grey
    inkDim: '#8D7E94',
  },
  light: {
    canvas: '#F4EEF7',
    deckSurface: '#E7DCEF',
    deckBlock: '#FFFFFF',
    deckBlockRecessed: '#EFE6F5',
    deckBorder: '#C9B8D4',
    block: '#FFFFFF',
    blockElevated: '#FAF6FC',
    blockRecessed: '#EDE4F2',
    border: '#D6C8DF',
    borderStrong: '#B592C4',
    cardSlab: '#CFC3D9',
    ink: '#211825',
    inkMuted: '#4d4351',
    inkDim: '#7E6F85',
  },
} as const;

export const SourceTones = {
  local: MatureTones.plum,
  ext_manga: MatureTones.terracotta,
  ext_movies: MatureTones.mineral,
  ext_series: MatureTones.slate,
  ext_books: MatureTones.umber,
  openlibrary: MatureTones.umber,
  mangadex: MatureTones.terracotta,
  anilist: MatureTones.slate,
  tmdb: MatureTones.mineral,
} as const;

export const StatusTones: Record<string, MatureTone> = {
  Reading: MatureTones.plum,
  Completed: MatureTones.mineral,
  'Plan to Read': MatureTones.slate,
  'On Hold': MatureTones.umber,
  Dropped: MatureTones.crimson,
};

export const getMatureTone = (status?: string | null): MatureTone =>
  (status && StatusTones[status]) || MatureTones.graphite;

export const StatusColors: Record<string, string> = {
  Reading: '#8B5CF6',
  Completed: '#10B981',
  'Plan to Read': '#3B82F6',
  'On Hold': '#F59E0B',
  Dropped: '#EF4444',
};
