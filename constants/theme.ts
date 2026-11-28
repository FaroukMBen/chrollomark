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

export const StoryTypes = ['Manga', 'Webtoon'] as const;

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
  plum: { base: '#1D1628', accent: '#2A1F3D', highlight: '#8E6CEF', text: '#C8B6FF', crest: 'rgba(200, 182, 255, 0.30)' },
  mineral: { base: '#141F20', accent: '#1C2D2E', highlight: '#4FA38D', text: '#A3DFCF', crest: 'rgba(163, 223, 207, 0.28)' },
  slate: { base: '#161922', accent: '#212634', highlight: '#5B86D6', text: '#B6CCF5', crest: 'rgba(182, 204, 245, 0.28)' },
  umber: { base: '#211A16', accent: '#30241D', highlight: '#D49B54', text: '#F0CFA0', crest: 'rgba(240, 207, 160, 0.28)' },
  crimson: { base: '#231519', accent: '#331D23', highlight: '#C85A6A', text: '#F2B6BE', crest: 'rgba(242, 182, 190, 0.28)' },
  graphite: { base: '#14141D', accent: '#1F1F2B', highlight: '#8E92A4', text: '#C9CCD8', crest: 'rgba(255, 255, 255, 0.18)' },
} satisfies Record<string, MatureTone>;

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
