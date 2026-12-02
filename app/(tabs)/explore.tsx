import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useFocusEffect, useRouter } from 'expo-router';
import Head from 'expo-router/head';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AddToLibraryModal, AddToLibraryPayload } from '@/components/ui/add-to-library-modal';
import { AuthGateCard } from '@/components/ui/auth-gate-card';
import { IconSymbol } from '@/components/ui/icon-symbol';
import {
  Bento,
  MatureTone,
  MatureTones,
  SourceTones,
  Spacing,
} from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { api } from '@/services/api';
import { useAuth } from '@/store/AuthContext';
import { useToast } from '@/store/ToastContext';

type SourceTab = 'local' | 'ext_manga' | 'ext_movies' | 'ext_series' | 'ext_books';
type ExternalOrigin = 'mangadex' | 'anilist' | 'tmdb' | 'openlibrary';

const normalizeTitleKey = (raw: string) =>
  String(raw || '')
    .toLowerCase()
    .replace(/['’`:!?.,\-()[\]]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const stripSeasonSuffixKey = (raw: string) => {
  const cleaned = String(raw || '')
    .replace(/\s*\(TV\)\s*$/i, '')
    .replace(/[\s:\-–]+(?:Season\s+\d+|\d+(?:st|nd|rd|th)\s+Season|Part\s+\d+|Cour\s+\d+|Final\s+Season(?:\s+Part\s+\d+)?)\s*$/i, '')
    .replace(/\s+(?:II|III|IV|V|VI)\s*$/, '')
    .trim();
  return normalizeTitleKey(cleaned);
};

const mergeWithPriority = (
  primary: any[],
  secondary: any[],
  primaryOrigin: ExternalOrigin,
  secondaryOrigin: ExternalOrigin
) => {
  const seen = new Map<string, number | null>();
  const seenBase = new Map<string, number | null>();
  const merged: any[] = [];

  for (const item of primary) {
    const key = normalizeTitleKey(item.title);
    const baseKey = stripSeasonSuffixKey(item.title);
    if (key) seen.set(key, item.year || null);
    if (baseKey) seenBase.set(baseKey, item.year || null);
    if (Array.isArray(item.altTitles)) {
      for (const alt of item.altTitles) {
        const altKey = normalizeTitleKey(alt);
        const altBase = stripSeasonSuffixKey(alt);
        if (altKey) seen.set(altKey, item.year || null);
        if (altBase) seenBase.set(altBase, item.year || null);
      }
    }
    merged.push({ ...item, _origin: primaryOrigin });
  }

  for (const item of secondary) {
    const titles = [item.title, ...(Array.isArray(item.altTitles) ? item.altTitles : [])].filter(Boolean);
    const isDup = titles.some((t: string) => {
      const k = normalizeTitleKey(t);
      if (k && seen.has(k)) {
        const seenYear = seen.get(k);
        if (seenYear && item.year) {
          return Math.abs(Number(seenYear) - Number(item.year)) <= 1;
        }
        return true;
      }
      const bk = stripSeasonSuffixKey(t);
      if (bk && bk !== k && seenBase.has(bk)) {
        const baseYear = seenBase.get(bk);
        return !baseYear || !item.year || Number(item.year) >= Number(baseYear);
      }
      return false;
    });
    if (!isDup) {
      merged.push({ ...item, _origin: secondaryOrigin });
    }
  }
  return merged;
};

const ORDER_OPTIONS = [
  { label: 'Popular', value: 'popularity', icon: 'flame.fill' as const },
  { label: 'Latest', value: 'latestUploadedChapter', icon: 'clock.fill' as const },
  { label: 'New', value: 'createdAt', icon: 'sparkles' as const },
  { label: 'Title', value: 'title', icon: 'textformat' as const },
];

const STATUS_OPTIONS = [
  { label: 'All', value: '', tone: MatureTones.plum },
  { label: 'Ongoing', value: 'ongoing', tone: MatureTones.mineral },
  { label: 'Completed', value: 'completed', tone: MatureTones.slate },
  { label: 'Hiatus', value: 'hiatus', tone: MatureTones.umber },
];

const CONTENT_RATINGS = [
  { label: 'Safe', value: 'safe', tone: MatureTones.mineral },
  { label: 'Suggestive', value: 'suggestive', tone: MatureTones.umber },
  { label: '18+ Mature', value: 'nsfw', tone: MatureTones.crimson },
];

const COMMON_GENRES = [
  'Action', 'Adventure', 'Comedy', 'Drama', 'Fantasy', 'Horror', 'Mystery',
  'Romance', 'Sci-Fi', 'Slice of Life', 'Supernatural', 'Sports', 'Psychological', 'Thriller',
];

const getReleaseTone = (status?: string): MatureTone => {
  switch ((status || '').toLowerCase()) {
    case 'ongoing':
      return MatureTones.mineral;
    case 'completed':
      return MatureTones.slate;
    case 'hiatus':
      return MatureTones.umber;
    case 'cancelled':
      return MatureTones.crimson;
    default:
      return MatureTones.graphite;
  }
};

type BentoRow =
  | { key: string; kind: 'spotlight'; items: Array<{ item: any; globalIndex: number }> }
  | { key: string; kind: 'grid'; columns: number; items: Array<{ item: any; globalIndex: number }> }
  | { key: string; kind: 'compact'; columns: number; items: Array<{ item: any; globalIndex: number }> }
  | { key: string; kind: 'slim'; item: any; globalIndex: number };

export default function ExploreScreen() {
  const { isAuthenticated } = useAuth();
  const colorScheme = useColorScheme();
  const isDark = (colorScheme ?? 'dark') === 'dark';
  const surface = isDark ? Bento.dark : Bento.light;
  const router = useRouter();
  const { showToast } = useToast();
  const { width } = useWindowDimensions();

  const isUltraWideWeb = width >= 1400;
  const isWideWeb = width >= 1040;
  const isTablet = width >= 700;
  const gridColumns = isUltraWideWeb ? 6 : isWideWeb ? 5 : isTablet ? 3 : 2;
  const compactColumns = isUltraWideWeb ? 8 : isWideWeb ? 7 : isTablet ? 5 : 3;
  const spotlightColumns = isUltraWideWeb ? 3 : isWideWeb ? 2 : 1;

  // Shared state
  const [viewMode, setViewMode] = useState<'mosaic' | 'grid' | 'compact' | 'slim'>('mosaic');
  const [search, setSearch] = useState('');
  const searchRef = useRef('');
  const [source, setSource] = useState<SourceTab>('local');
  const [lastExternalSource, setLastExternalSource] = useState<Exclude<SourceTab, 'local'>>('ext_manga');
  const [extTipDismissed, setExtTipDismissed] = useState(true);
  const [deckMode, setDeckMode] = useState<'base' | 'minimal' | 'micro'>('base');
  const lastScrollYRef = useRef(0);
  const scrollAccRef = useRef(0);
  const feedListRef = useRef<FlatList<BentoRow>>(null);
  const isExternalMode = source !== 'local';

  const scrollFeedToTop = useCallback(() => {
    lastScrollYRef.current = 0;
    scrollAccRef.current = 0;
    feedListRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, []);

  useEffect(() => {
    AsyncStorage.getItem('chrollomark_explore_ext_tip_seen')
      .then((val) => {
        if (val !== '1') setExtTipDismissed(false);
      })
      .catch(() => { });
  }, []);

  const dismissExtTip = () => {
    setExtTipDismissed(true);
    AsyncStorage.setItem('chrollomark_explore_ext_tip_seen', '1').catch(() => { });
  };

  const activeSourceIcon =
    source === 'ext_books'
      ? ('book.fill' as const)
      : source === 'ext_manga'
        ? ('book.fill' as const)
        : source === 'ext_series'
          ? ('desktopcomputer' as const)
          : source === 'ext_movies'
            ? ('play.circle.fill' as const)
            : ('books.vertical.fill' as const);

  const selectSource = (next: SourceTab) => {
    if (next !== 'local') {
      setLastExternalSource(next);
    }
    setSource(next);
  };
  const [refreshing, setRefreshing] = useState(false);

  // User library lookup
  const [userLibraryIds, setUserLibraryIds] = useState<Set<string>>(new Set());

  // Local stories state (Chrollomark)
  const [localResults, setLocalResults] = useState<any[]>([]);
  const [localLoading, setLocalLoading] = useState(false);
  const [localTotal, setLocalTotal] = useState(0);
  const [localPage, setLocalPage] = useState(1);
  const [localTotalPages, setLocalTotalPages] = useState(1);

  // Unified External Format State (ext_manga, ext_movies, ext_series, ext_books)
  const [extMangaResults, setExtMangaResults] = useState<any[]>([]);
  const [extMangaPage, setExtMangaPage] = useState(1);
  const [extMangaHasMore, setExtMangaHasMore] = useState(false);
  const [extMangaTotal, setExtMangaTotal] = useState(0);
  const [extMangaLoading, setExtMangaLoading] = useState(false);

  const [extMoviesResults, setExtMoviesResults] = useState<any[]>([]);
  const [extMoviesPage, setExtMoviesPage] = useState(1);
  const [extMoviesHasMore, setExtMoviesHasMore] = useState(false);
  const [extMoviesTotal, setExtMoviesTotal] = useState(0);
  const [extMoviesLoading, setExtMoviesLoading] = useState(false);

  const [extSeriesResults, setExtSeriesResults] = useState<any[]>([]);
  const [extSeriesPage, setExtSeriesPage] = useState(1);
  const [extSeriesHasMore, setExtSeriesHasMore] = useState(false);
  const [extSeriesTotal, setExtSeriesTotal] = useState(0);
  const [extSeriesLoading, setExtSeriesLoading] = useState(false);

  const [olResults, setOlResults] = useState<any[]>([]);
  const [olPage, setOlPage] = useState(1);
  const [olHasNextPage, setOlHasNextPage] = useState(false);
  const [olTotal, setOlTotal] = useState(0);
  const [olLoading, setOlLoading] = useState(false);
  const [tmdbMissingKey, setTmdbMissingKey] = useState(false);

  // Genre & Filters
  const [selectedGenres, setSelectedGenres] = useState<string[]>([]);
  const [mdTags, setMdTags] = useState<any[]>([]);
  const [order, setOrder] = useState('popularity');
  const [statusFilter, setStatusFilter] = useState('');
  const [contentRating, setContentRating] = useState('safe,suggestive');
  const [showFilters, setShowFilters] = useState(false);

  const upperDeckAnim = useSharedValue(1);
  const searchDeckAnim = useSharedValue(1);
  const microDeckAnim = useSharedValue(0);

  useEffect(() => {
    const timing = { duration: 220, easing: Easing.out(Easing.cubic) };
    upperDeckAnim.value = withTiming(deckMode === 'base' ? 1 : 0, timing);
    searchDeckAnim.value = withTiming(deckMode === 'micro' ? 0 : 1, timing);
    microDeckAnim.value = withTiming(deckMode === 'micro' ? 1 : 0, timing);
  }, [deckMode, upperDeckAnim, searchDeckAnim, microDeckAnim]);

  const upperDeckStyle = useAnimatedStyle(() => ({
    maxHeight: upperDeckAnim.value * 300,
    opacity: upperDeckAnim.value,
    overflow: 'hidden',
  }));

  const mainDeckStyle = useAnimatedStyle(() => ({
    maxHeight: searchDeckAnim.value * 360,
    opacity: searchDeckAnim.value,
    overflow: 'hidden',
  }));

  const microDeckStyle = useAnimatedStyle(() => ({
    maxHeight: microDeckAnim.value * 38,
    opacity: microDeckAnim.value,
    overflow: 'hidden',
  }));

  const transitionDeckMode = useCallback((next: 'base' | 'minimal' | 'micro') => {
    setDeckMode((prev) => {
      if (prev === next) return prev;
      scrollAccRef.current = 0;
      return next;
    });
  }, []);

  const handleFeedScroll = useCallback(
    (e: any) => {
      const y = e?.nativeEvent?.contentOffset?.y ?? 0;
      const dy = y - lastScrollYRef.current;
      lastScrollYRef.current = y;

      if (y <= 32) {
        scrollAccRef.current = 0;
        transitionDeckMode('base');
        return;
      }

      if (Math.abs(dy) < 1) return;

      // Reset directional accumulator when scroll direction reverses
      if (dy * scrollAccRef.current < 0) {
        scrollAccRef.current = dy;
      } else {
        scrollAccRef.current += dy;
      }

      if (showFilters) {
        if (deckMode === 'micro') transitionDeckMode('minimal');
        return;
      }

      // Strict step-by-step state machine:
      // - base -> minimal -> micro on scroll down
      // - micro -> minimal on scroll up
      // - base only at top (y <= 32) or via expand button
      if (deckMode === 'base') {
        if (scrollAccRef.current > 45 && y > 48) {
          transitionDeckMode('minimal');
        }
      } else if (deckMode === 'minimal') {
        if (scrollAccRef.current > 130 && y > 200) {
          transitionDeckMode('micro');
        }
      } else if (deckMode === 'micro') {
        if (scrollAccRef.current < -32) {
          transitionDeckMode('minimal');
        }
      }
    },
    [showFilters, deckMode, transitionDeckMode]
  );

  // Sync & Privacy Modals
  const [syncTarget, setSyncTarget] = useState<{ external: any; local: any; source: ExternalOrigin | SourceTab } | null>(null);
  const [syncLoading, setSyncLoading] = useState(false);
  const [selectedCover, setSelectedCover] = useState<'local' | 'external'>('external');
  const [syncedIds, setSyncedIds] = useState<Set<string>>(new Set());
  const [syncPhase, setSyncPhase] = useState<number>(0);
  const [syncProgress, setSyncProgress] = useState(0);
  const [addTarget, setAddTarget] = useState<{ item: any; sourceTab: SourceTab } | null>(null);

  const activeSourceTone = SourceTones[source];

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (order !== 'popularity') count++;
    if (statusFilter !== '') count++;
    if (contentRating !== 'safe,suggestive') count++;
    if (selectedGenres.length > 0) count += selectedGenres.length;
    return count;
  }, [order, statusFilter, contentRating, selectedGenres]);

  const resetFilters = () => {
    setOrder('popularity');
    setStatusFilter('');
    setContentRating('safe,suggestive');
    setSelectedGenres([]);
  };

  const handleSearchChange = useCallback((text: string) => {
    setSearch(text);
    searchRef.current = text;
  }, []);

  const loadUserLibrary = useCallback(async () => {
    try {
      const progress = await api.getMyProgress({});
      const ids = new Set<string>();
      progress.forEach((p: any) => {
        if (p.story?._id) ids.add(p.story._id);
        if (p.story?.mangadexId) ids.add(p.story.mangadexId);
        if (p.story?.anilistId) ids.add(String(p.story.anilistId));
        if (p.story?.tmdbId) ids.add(`tmdb-${p.story.tmdbId}`);
      });
      setUserLibraryIds(ids);
    } catch {
      /* ignore */
    }
  }, []);

  // --- Local stories (Chrollomark) ---
  const loadLocal = useCallback(async (pageNum = 1, append = false) => {
    setLocalLoading(true);
    try {
      let sortParam = `-${order}`;
      if (order === 'popularity') sortParam = 'popularity';
      else if (order === 'latestUploadedChapter') sortParam = '-updatedAt';
      else if (order === 'title') sortParam = 'title';

      const params: any = {
        page: String(pageNum),
        limit: '20',
        sort: sortParam,
        contentRating: contentRating.replace('nsfw', 'erotica,pornographic'),
      };

      if (searchRef.current.trim()) params.search = searchRef.current.trim();
      if (selectedGenres.length > 0) params.genre = selectedGenres.join(',');
      if (statusFilter) {
        const sMap: Record<string, string> = {
          ongoing: 'Ongoing',
          completed: 'Completed',
          hiatus: 'Hiatus',
          cancelled: 'Cancelled',
        };
        params.status = sMap[statusFilter] || statusFilter;
      }

      const data = await api.getStories(params);
      setLocalResults((prev) => {
        if (!append) return data.stories;
        const existingIds = new Set(prev.map((p) => p._id));
        return [...prev, ...data.stories.filter((p: any) => !existingIds.has(p._id))];
      });
      setLocalTotalPages(data.totalPages);
      setLocalTotal(data.total);
      setLocalPage(pageNum);
    } catch (error) {
      console.log('Load local error:', error);
    } finally {
      setLocalLoading(false);
    }
  }, [order, statusFilter, contentRating, selectedGenres]);

  // --- Unified Manga / Manhwa (AniList priority + MangaDex complementary) ---
  const loadExtManga = useCallback(async (pageNum = 1, append = false) => {
    setExtMangaLoading(true);
    try {
      const q = searchRef.current.trim();
      const ratingParam = contentRating ? contentRating.replace('nsfw', 'erotica,pornographic') : undefined;

      const alParams: any = {
        page: String(pageNum),
        perPage: '20',
        type: 'MANGA',
      };
      if (q) alParams.search = q;
      if (ratingParam) alParams.contentRating = ratingParam;
      if (selectedGenres.length > 0) alParams.genres = selectedGenres.join(',');

      const mdParams: any = {
        limit: '15',
        offset: String((pageNum - 1) * 15),
        order,
        orderDir: order === 'title' ? 'asc' : 'desc',
        contentRating: ratingParam || 'safe,suggestive',
      };
      if (q) mdParams.title = q;
      if (statusFilter) mdParams.status = statusFilter;
      if (selectedGenres.length > 0 && mdTags.length > 0) {
        const tagIds = selectedGenres
          .map((gName) => mdTags.find((t) => t.name.toLowerCase() === gName.toLowerCase())?.id)
          .filter(Boolean);
        if (tagIds.length > 0) mdParams.tags = tagIds.join(',');
      }

      const [alRes, mdRes] = await Promise.allSettled([
        api.getAniListMedia(alParams),
        api.getMangaDexManga(mdParams),
      ]);

      const alItems = alRes.status === 'fulfilled' ? alRes.value.results || [] : [];
      const mdItems = mdRes.status === 'fulfilled' ? mdRes.value.results || [] : [];
      const merged = mergeWithPriority(alItems, mdItems, 'anilist', 'mangadex');

      setExtMangaResults((prev) => {
        if (!append) return merged;
        const seenKeys = new Set(prev.map((i) => `${i._origin}-${i.id}`));
        return [...prev, ...merged.filter((i) => !seenKeys.has(`${i._origin}-${i.id}`))];
      });
      setExtMangaPage(pageNum);
      const alHasMore = alRes.status === 'fulfilled' && Boolean(alRes.value.pageInfo?.hasNextPage);
      const mdHasMore = mdRes.status === 'fulfilled' && (pageNum * 15 < (mdRes.value.total || 0));
      setExtMangaHasMore(alHasMore || mdHasMore);
      const alTotal = alRes.status === 'fulfilled' ? (alRes.value.pageInfo?.total || 0) : 0;
      const mdTotal = mdRes.status === 'fulfilled' ? (mdRes.value.total || 0) : 0;
      setExtMangaTotal(Math.max(alTotal, mdTotal));
    } catch (error) {
      console.log('External Manga error:', error);
      if (!append) setExtMangaResults([]);
    } finally {
      setExtMangaLoading(false);
    }
  }, [order, statusFilter, contentRating, mdTags, selectedGenres]);

  // --- Unified Movies (TMDB Movie priority + AniList Anime Movie complementary) ---
  const loadExtMovies = useCallback(async (pageNum = 1, append = false) => {
    setExtMoviesLoading(true);
    try {
      const q = searchRef.current.trim();
      const ratingParam = contentRating ? contentRating.replace('nsfw', 'erotica,pornographic') : undefined;

      const tmdbParams: any = {
        page: String(pageNum),
        type: 'movie',
        includeAdult: contentRating.includes('nsfw') ? 'true' : 'false',
      };
      if (q) tmdbParams.search = q;

      const alParams: any = {
        page: String(pageNum),
        perPage: '15',
        type: 'ANIME',
        format: 'MOVIE',
      };
      if (q) alParams.search = q;
      if (ratingParam) alParams.contentRating = ratingParam;
      if (selectedGenres.length > 0) alParams.genres = selectedGenres.join(',');

      const [tmdbRes, alRes] = await Promise.allSettled([
        api.getTmdbMedia(tmdbParams),
        api.getAniListMedia(alParams),
      ]);

      if (tmdbRes.status === 'fulfilled') {
        setTmdbMissingKey(Boolean(tmdbRes.value.missingKey));
      }
      const tmdbItems = tmdbRes.status === 'fulfilled' ? tmdbRes.value.results || [] : [];
      const alItems = alRes.status === 'fulfilled' ? alRes.value.results || [] : [];
      const merged = mergeWithPriority(tmdbItems, alItems, 'tmdb', 'anilist');

      setExtMoviesResults((prev) => {
        if (!append) return merged;
        const seenKeys = new Set(prev.map((i) => `${i._origin}-${i.id}`));
        return [...prev, ...merged.filter((i) => !seenKeys.has(`${i._origin}-${i.id}`))];
      });
      setExtMoviesPage(pageNum);
      const tmdbMore = tmdbRes.status === 'fulfilled' && Boolean(tmdbRes.value.pageInfo?.hasNextPage);
      const alMore = alRes.status === 'fulfilled' && Boolean(alRes.value.pageInfo?.hasNextPage);
      setExtMoviesHasMore(tmdbMore || alMore);
      const tmdbTot = tmdbRes.status === 'fulfilled' ? (tmdbRes.value.pageInfo?.total || 0) : 0;
      const alTot = alRes.status === 'fulfilled' ? (alRes.value.pageInfo?.total || 0) : 0;
      setExtMoviesTotal(tmdbTot || alTot);
    } catch (error) {
      console.log('External Movies error:', error);
      if (!append) setExtMoviesResults([]);
    } finally {
      setExtMoviesLoading(false);
    }
  }, [contentRating, selectedGenres]);

  // --- Unified Series (TMDB TV priority + AniList Anime Series complementary) ---
  const loadExtSeries = useCallback(async (pageNum = 1, append = false) => {
    setExtSeriesLoading(true);
    try {
      const q = searchRef.current.trim();
      const ratingParam = contentRating ? contentRating.replace('nsfw', 'erotica,pornographic') : undefined;

      const tmdbParams: any = {
        page: String(pageNum),
        type: 'tv',
        includeAdult: contentRating.includes('nsfw') ? 'true' : 'false',
      };
      if (q) tmdbParams.search = q;

      const alParams: any = {
        page: String(pageNum),
        perPage: '15',
        type: 'ANIME',
        format: 'SERIES',
      };
      if (q) alParams.search = q;
      if (ratingParam) alParams.contentRating = ratingParam;
      if (selectedGenres.length > 0) alParams.genres = selectedGenres.join(',');

      const [tmdbRes, alRes] = await Promise.allSettled([
        api.getTmdbMedia(tmdbParams),
        api.getAniListMedia(alParams),
      ]);

      if (tmdbRes.status === 'fulfilled') {
        setTmdbMissingKey(Boolean(tmdbRes.value.missingKey));
      }
      const tmdbItems = tmdbRes.status === 'fulfilled' ? tmdbRes.value.results || [] : [];
      const alItems = alRes.status === 'fulfilled' ? alRes.value.results || [] : [];
      const merged = mergeWithPriority(tmdbItems, alItems, 'tmdb', 'anilist');

      setExtSeriesResults((prev) => {
        if (!append) return merged;
        const seenKeys = new Set(prev.map((i) => `${i._origin}-${i.id}`));
        return [...prev, ...merged.filter((i) => !seenKeys.has(`${i._origin}-${i.id}`))];
      });
      setExtSeriesPage(pageNum);
      const tmdbMore = tmdbRes.status === 'fulfilled' && Boolean(tmdbRes.value.pageInfo?.hasNextPage);
      const alMore = alRes.status === 'fulfilled' && Boolean(alRes.value.pageInfo?.hasNextPage);
      setExtSeriesHasMore(tmdbMore || alMore);
      const tmdbTot = tmdbRes.status === 'fulfilled' ? (tmdbRes.value.pageInfo?.total || 0) : 0;
      const alTot = alRes.status === 'fulfilled' ? (alRes.value.pageInfo?.total || 0) : 0;
      setExtSeriesTotal(tmdbTot || alTot);
    } catch (error) {
      console.log('External Series error:', error);
      if (!append) setExtSeriesResults([]);
    } finally {
      setExtSeriesLoading(false);
    }
  }, [contentRating, selectedGenres]);

  // --- Open Library (Books CC0) ---
  const loadOpenLibrary = useCallback(async (pageNum = 1, append = false) => {
    setOlLoading(true);
    try {
      const data = await api.getOpenLibraryBooks({
        q: searchRef.current.trim(),
        page: String(pageNum),
      });
      setOlResults((prev) => {
        const newData = (data.results || []).map((i: any) => ({ ...i, _origin: 'openlibrary' }));
        if (!append) return newData;
        const existingIds = new Set(prev.map((item) => String(item.id)));
        return [...prev, ...newData.filter((item) => !existingIds.has(String(item.id)))];
      });
      setOlPage(pageNum);
      setOlHasNextPage(data.pageInfo?.hasNextPage || false);
      setOlTotal(data.pageInfo?.total || 0);
    } catch (error) {
      console.log('Open Library error:', error);
      if (!append) setOlResults([]);
    } finally {
      setOlLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!isAuthenticated) return;
      loadUserLibrary();
    }, [isAuthenticated, loadUserLibrary])
  );

  useEffect(() => {
    if (!isAuthenticated) return;
    api.getMangaDexTags().then((res) => setMdTags(res.tags || []));
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) return;
    scrollFeedToTop();
    if (source === 'local') {
      loadLocal(1);
    } else if (source === 'ext_books') {
      loadOpenLibrary(1);
    } else if (source === 'ext_manga') {
      loadExtManga(1);
    } else if (source === 'ext_movies') {
      loadExtMovies(1);
    } else {
      loadExtSeries(1);
    }
  }, [isAuthenticated, source, loadLocal, loadOpenLibrary, loadExtManga, loadExtMovies, loadExtSeries, scrollFeedToTop]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadUserLibrary();
    if (source === 'local') await loadLocal(1);
    else if (source === 'ext_books') await loadOpenLibrary(1);
    else if (source === 'ext_manga') await loadExtManga(1);
    else if (source === 'ext_movies') await loadExtMovies(1);
    else await loadExtSeries(1);
    setRefreshing(false);
  };

  const loadMore = () => {
    if (source === 'local') {
      if (localPage < localTotalPages && !localLoading) loadLocal(localPage + 1, true);
    } else if (source === 'ext_books') {
      if (olHasNextPage && !olLoading) loadOpenLibrary(olPage + 1, true);
    } else if (source === 'ext_manga') {
      if (extMangaHasMore && !extMangaLoading) loadExtManga(extMangaPage + 1, true);
    } else if (source === 'ext_movies') {
      if (extMoviesHasMore && !extMoviesLoading) loadExtMovies(extMoviesPage + 1, true);
    } else {
      if (extSeriesHasMore && !extSeriesLoading) loadExtSeries(extSeriesPage + 1, true);
    }
  };

  const doSearch = useCallback(() => {
    scrollFeedToTop();
    if (source === 'local') loadLocal(1);
    else if (source === 'ext_books') loadOpenLibrary(1);
    else if (source === 'ext_manga') loadExtManga(1);
    else if (source === 'ext_movies') loadExtMovies(1);
    else loadExtSeries(1);
  }, [source, loadLocal, loadOpenLibrary, loadExtManga, loadExtMovies, loadExtSeries, scrollFeedToTop]);

  const handleAddToLibrary = (item: any, sourceTab: SourceTab) => {
    setAddTarget({ item, sourceTab });
  };

  const confirmAddToLibrary = async (payload: AddToLibraryPayload) => {
    if (!addTarget) return;
    const { item, sourceTab } = addTarget;

    try {
      let storyId = item._id;
      const origin: ExternalOrigin | 'local' =
        sourceTab === 'local'
          ? 'local'
          : item._origin ||
          (sourceTab === 'ext_books'
            ? 'openlibrary'
            : sourceTab === 'ext_manga'
              ? 'anilist'
              : 'tmdb');

      if (origin === 'openlibrary') {
        const result = await api.cloneOpenLibrary({
          openLibraryId: item.openLibraryId || item.id,
          title: item.title,
          description: item.description,
          coverImage: item.coverUrl,
          author: item.author,
          genres: item.genres,
          totalChapters: item.totalChapters,
          year: item.year,
        });
        storyId = result.story._id;
        setUserLibraryIds((prev) => new Set([...prev, item.id, storyId]));
      } else if (origin === 'mangadex') {
        const result = await api.cloneMangaDex({
          mangadexId: item.id,
          title: item.title,
          description: item.description,
          coverImage: item.coverUrlHQ || item.coverUrl,
          author: item.author,
          status: item.status,
          totalChapters: item.lastChapter,
          genres: item.tags,
          year: item.year,
          contentRating: item.contentRating,
        });
        storyId = result.story._id;
        setUserLibraryIds((prev) => new Set([...prev, item.id, storyId]));
      } else if (origin === 'anilist') {
        const result = await api.cloneAniList({
          anilistId: item.id,
          title: item.title,
          author: item.author,
          description: item.description,
          coverImage: item.coverUrl,
          type: item.type,
          genres: item.genres,
          status: item.status,
          totalChapters: item.totalChapters,
          year: item.year,
          contentRating: item.genres?.includes('Hentai') ? 'pornographic' : 'safe',
        });
        storyId = result.story._id;
        setUserLibraryIds((prev) => new Set([...prev, String(item.id), storyId]));
      } else if (origin === 'tmdb') {
        const result = await api.cloneTmdb({
          tmdbId: item.id,
          title: item.title,
          author: item.author,
          description: item.description,
          coverImage: item.coverUrl,
          type: item.type,
          genres: item.genres,
          status: item.status,
          totalChapters: item.totalChapters,
          totalSeasons: item.totalSeasons,
          year: item.year,
          contentRating: item.contentRating || 'safe',
        });
        storyId = result.story._id;
        setUserLibraryIds((prev) => new Set([...prev, `tmdb-${item.id}`, storyId]));
      } else {
        setUserLibraryIds((prev) => new Set([...prev, storyId]));
      }

      await api.updateProgress({
        storyId,
        status: payload.status,
        currentChapter: payload.currentChapter,
        currentSeason: payload.currentSeason,
        rewatchCount: payload.rewatchCount,
        currentMinute: payload.currentMinute,
        rating: payload.rating > 0 ? payload.rating : undefined,
        notes: payload.notes || undefined,
        isFavorite: payload.isFavorite,
        isPrivate: payload.isPrivate,
      });

      if (payload.review) {
        await api.createReview({
          storyId,
          rating: payload.rating > 0 ? payload.rating : 5,
          title: payload.review.title,
          text: payload.review.text,
          spoiler: payload.review.spoiler,
        });
      }

      showToast({
        message: payload.review
          ? `"${item.title}" added with review!`
          : `"${item.title}" added to library!`,
        type: 'success',
      });
      setAddTarget(null);
    } catch (e: any) {
      showToast({ message: e.message || 'Failed to add', type: 'error' });
    }
  };

  const handleOpenSyncCheck = async (item: any) => {
    const isAlreadyInSync = syncedIds.has(item.chrollomarkId) || item.alreadyInSync;
    if (isAlreadyInSync) {
      showToast({ message: 'This story is already fully synchronized.', type: 'success' });
      return;
    }
    setSyncLoading(true);
    try {
      const res = await api.getStory(item.chrollomarkId);
      const local = res.story;

      const extGenres = item.tags || item.genres || [];
      const locGenres = local.genres || [];
      const newGenres = extGenres.filter((g: string) => !locGenres.includes(g));
      const isDescLonger = (item.description?.length || 0) > (local.description?.length || 0);
      const isTypeUpdated = item.type === 'Manhwa' && local.type === 'Manga';
      const origin: ExternalOrigin = item._origin || 'anilist';
      const isIdsMissing =
        (origin === 'anilist' && !local.anilistId) ||
        (origin === 'mangadex' && !local.mangadexId) ||
        (origin === 'tmdb' && !local.tmdbId);

      if (newGenres.length === 0 && !isDescLonger && !isTypeUpdated && !isIdsMissing) {
        showToast({ message: 'Already in Sync', type: 'success' });
        setSyncedIds((prev) => new Set([...prev, item.chrollomarkId]));
      } else {
        setSelectedCover('external');
        setSyncTarget({ external: item, local, source: origin });
      }
    } catch {
      showToast({ message: 'Failed to fetch local data', type: 'error' });
    } finally {
      setSyncLoading(false);
    }
  };

  const isInLibrary = (item: any, sourceTab: SourceTab) => {
    if (item.chrollomarkId && userLibraryIds.has(item.chrollomarkId)) return true;
    if (sourceTab === 'local') return userLibraryIds.has(item._id);
    const origin: ExternalOrigin | undefined = item._origin;
    if (origin === 'openlibrary') return userLibraryIds.has(item.id);
    if (origin === 'mangadex') return userLibraryIds.has(item.id);
    if (origin === 'anilist') return userLibraryIds.has(String(item.id));
    if (origin === 'tmdb') return userLibraryIds.has(`tmdb-${item.id}`);
    return userLibraryIds.has(item._id);
  };

  const currentData =
    source === 'local'
      ? localResults
      : source === 'ext_books'
        ? olResults
        : source === 'ext_manga'
          ? extMangaResults
          : source === 'ext_movies'
            ? extMoviesResults
            : extSeriesResults;

  const currentLoading =
    source === 'local'
      ? localLoading
      : source === 'ext_books'
        ? olLoading
        : source === 'ext_manga'
          ? extMangaLoading
          : source === 'ext_movies'
            ? extMoviesLoading
            : extSeriesLoading;

  const totalCount =
    source === 'local'
      ? localTotal
      : source === 'ext_books'
        ? olTotal
        : source === 'ext_manga'
          ? extMangaTotal
          : source === 'ext_movies'
            ? extMoviesTotal
            : extSeriesTotal;

  /**
   * Group items into Bento-Mosaic rows:
   * - Cycle starts with `spotlightColumns` Featured Wide Bento Cards (3-piece horizontal mosaic)
   * - Followed by 2 rows of `gridColumns` vertical 3-piece Bento Cards
   */
  const bentoRows = useMemo<BentoRow[]>(() => {
    const rows: BentoRow[] = [];

    if (viewMode === 'slim') {
      currentData.forEach((item, idx) => {
        rows.push({
          key: `slim-${source}-${idx}`,
          kind: 'slim',
          item,
          globalIndex: idx,
        });
      });
      return rows;
    }

    if (viewMode === 'compact') {
      for (let cursor = 0; cursor < currentData.length; cursor += compactColumns) {
        const slice = currentData
          .slice(cursor, cursor + compactColumns)
          .map((item, offset) => ({ item, globalIndex: cursor + offset }));
        rows.push({
          key: `compact-${source}-${cursor}`,
          kind: 'compact',
          columns: compactColumns,
          items: slice,
        });
      }
      return rows;
    }

    if (viewMode === 'grid') {
      for (let cursor = 0; cursor < currentData.length; cursor += gridColumns) {
        const slice = currentData
          .slice(cursor, cursor + gridColumns)
          .map((item, offset) => ({ item, globalIndex: cursor + offset }));
        rows.push({
          key: `grid-only-${source}-${cursor}`,
          kind: 'grid',
          columns: gridColumns,
          items: slice,
        });
      }
      return rows;
    }

    let cursor = 0;
    let blockIndex = 0;

    while (cursor < currentData.length) {
      // 1. Spotlight row (1 wide hero card on mobile/tablet, 2-3 side-by-side on wide desktop)
      const spotSlice = currentData
        .slice(cursor, cursor + spotlightColumns)
        .map((item, offset) => ({ item, globalIndex: cursor + offset }));
      if (spotSlice.length > 0) {
        rows.push({
          key: `spot-${source}-${blockIndex}-${cursor}`,
          kind: 'spotlight',
          items: spotSlice,
        });
        cursor += spotSlice.length;
      }

      // 2. Two standard multi-column mosaic rows
      for (let r = 0; r < 2 && cursor < currentData.length; r++) {
        const gridSlice = currentData
          .slice(cursor, cursor + gridColumns)
          .map((item, offset) => ({ item, globalIndex: cursor + offset }));
        rows.push({
          key: `grid-${source}-${blockIndex}-${r}-${cursor}`,
          kind: 'grid',
          columns: gridColumns,
          items: gridSlice,
        });
        cursor += gridSlice.length;
      }

      blockIndex++;
    }

    return rows;
  }, [currentData, source, viewMode, spotlightColumns, gridColumns, compactColumns]);

  const extractCardMeta = (item: any) => {
    const origin: ExternalOrigin | 'local' = source === 'local' ? 'local' : item._origin || 'local';
    const isOL = origin === 'openlibrary';
    const isMD = origin === 'mangadex';
    const isAL = origin === 'anilist';
    const isTMDB = origin === 'tmdb';

    const title = item.title || 'Untitled';
    const rawCover = isOL || isMD || isAL || isTMDB ? item.coverUrl : item.coverImage;
    const coverUri = rawCover ? api.resolveImageUrl(rawCover) : '';
    const author = item.author || (isOL || isMD || isAL || isTMDB ? '' : item.addedBy?.username) || '';
    const status = (isOL || isMD || isAL || isTMDB ? item.status : item.status || 'Ongoing') || 'Ongoing';
    const year = item.year;
    const tags: string[] = (isMD ? item.tags : item.genres) || [];
    const inLib = isInLibrary(item, source);
    const storyId = item.chrollomarkId || (isOL || isMD || isAL || isTMDB ? item.id : item._id);
    const tmdbKind = item.type === 'Series' ? 'tv' : 'movie';
    const detailRoute = item.chrollomarkId
      ? `/story/${item.chrollomarkId}?source=local`
      : isTMDB
        ? `/story/${storyId}?source=tmdb&mediaType=${tmdbKind}`
        : isOL
          ? `/story/${storyId}?source=local`
          : `/story/${storyId}?source=${origin}`;

    const sourceLabel = isOL
      ? 'BOOK'
      : isMD
        ? 'MANGADEX'
        : isAL
          ? item.type?.toUpperCase() || 'ANILIST'
          : isTMDB
            ? item.type === 'Series'
              ? 'TV SERIES'
              : 'MOVIE'
            : item.type?.toUpperCase() || 'CHROLLO';

    const ratingBadge =
      item.contentRating === 'erotica' || item.contentRating === 'pornographic'
        ? { label: '18+', tone: MatureTones.crimson }
        : item.contentRating === 'suggestive'
          ? { label: '16+', tone: MatureTones.umber }
          : null;

    return {
      title,
      coverUri,
      author,
      status,
      releaseTone: getReleaseTone(status),
      year,
      tags,
      inLib,
      detailRoute,
      sourceLabel,
      ratingBadge,
    };
  };

  const renderCardActionSlice = (item: any, inLib: boolean, compact = false) => {
    const isExistingChrollo = source === 'local' || Boolean(item.chrollomarkId);
    const targetItem =
      item.chrollomarkId && source !== 'local'
        ? { ...item, _id: item.chrollomarkId }
        : item;
    const targetSource: SourceTab = item.chrollomarkId ? 'local' : source;
    const label = inLib
      ? 'IN LIBRARY'
      : isExistingChrollo
        ? 'ADD TO LIBRARY'
        : 'IMPORT & ADD';

    return (
      <TouchableOpacity
        style={[
          styles.cardFooterBtn,
          compact && styles.cardFooterBtnCompact,
          {
            borderTopColor: surface.borderStrong,
            backgroundColor: inLib ? MatureTones.mineral.base : activeSourceTone.accent,
          },
        ]}
        onPress={() => !inLib && handleAddToLibrary(targetItem, targetSource)}
        disabled={inLib}
        activeOpacity={inLib ? 1 : 0.85}>
        <IconSymbol
          name={inLib ? 'checkmark.circle.fill' : isExistingChrollo ? 'plus' : 'arrow.down.circle.fill'}
          size={13}
          color={inLib ? MatureTones.mineral.text : activeSourceTone.text}
        />
        <Text
          style={[
            styles.bentoActionText,
            { color: inLib ? MatureTones.mineral.text : activeSourceTone.text },
          ]}
          numberOfLines={1}>
          {label}
        </Text>
      </TouchableOpacity>
    );
  };

  /**
   * Unified Soft-Brutalist Horizontal Spotlight Card
   */
  const renderSpotlightTile = (item: any, globalIndex: number) => {
    const meta = extractCardMeta(item);
    const rankNum = String(globalIndex + 1).padStart(2, '0');

    return (
      <View
        key={`spot-tile-${globalIndex}`}
        style={[
          styles.unifiedSpotlightCard,
          {
            backgroundColor: surface.block,
            borderColor: surface.borderStrong,
            shadowColor: surface.cardSlab,
          },
        ]}>
        {/* Left Flush Poster */}
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => router.push(meta.detailRoute as any)}
          style={[
            styles.spotlightPosterSlice,
            { backgroundColor: surface.blockElevated, borderRightColor: surface.borderStrong },
          ]}>
          {meta.coverUri ? (
            <Image source={{ uri: meta.coverUri }} style={StyleSheet.absoluteFill} contentFit="cover" />
          ) : (
            <View style={styles.coverEmpty}>
              <IconSymbol name="book.fill" size={30} color={surface.inkDim} />
            </View>
          )}
          <View style={[styles.solidCornerIndex, { backgroundColor: '#121217', borderColor: '#2A2A35' }]}>
            <Text style={[styles.solidCornerIndexText, { color: '#D4D6E0' }]}>
              #{rankNum}
            </Text>
          </View>
          {meta.ratingBadge && (
            <View
              style={[
                styles.solidCornerMaturity,
                { backgroundColor: meta.ratingBadge.tone.base, borderColor: meta.ratingBadge.tone.accent },
              ]}>
              <Text style={[styles.solidCornerMaturityText, { color: meta.ratingBadge.tone.text }]}>
                {meta.ratingBadge.label}
              </Text>
            </View>
          )}
        </TouchableOpacity>

        {/* Right Info + Flush Action Footer */}
        <View style={styles.spotlightRightCol}>
          <TouchableOpacity
            activeOpacity={0.88}
            onPress={() => router.push(meta.detailRoute as any)}
            style={styles.spotlightInfoBody}>
            <View style={styles.inlineStatusRow}>
              <View style={[styles.microSquareDot, { backgroundColor: meta.releaseTone.highlight }]} />
              <Text style={[styles.inlineMetaAccent, { color: meta.releaseTone.highlight }]}>
                {meta.status.toUpperCase()}
              </Text>
              <Text style={[styles.inlineMetaMuted, { color: surface.inkMuted }]}>
                · {meta.sourceLabel}
              </Text>
              {meta.year ? (
                <Text style={[styles.spotlightYear, { color: surface.inkMuted }]}>
                  {meta.year}
                </Text>
              ) : null}
            </View>

            <Text style={[styles.spotlightTitle, { color: surface.ink }]} numberOfLines={2}>
              {meta.title}
            </Text>

            {meta.author ? (
              <Text style={[styles.spotlightAuthor, { color: surface.inkMuted }]} numberOfLines={1}>
                {meta.author}
              </Text>
            ) : null}

            {item.description ? (
              <Text style={[styles.spotlightDesc, { color: surface.inkMuted }]} numberOfLines={2}>
                {item.description}
              </Text>
            ) : null}

            {meta.tags.length > 0 && (
              <Text style={[styles.inlineGenresText, { color: surface.inkDim }]} numberOfLines={1}>
                {meta.tags.slice(0, 3).join(' · ')}
              </Text>
            )}
          </TouchableOpacity>

          {renderCardActionSlice(item, meta.inLib)}
        </View>
      </View>
    );
  };

  /**
   * Unified Soft-Brutalist Vertical Grid Card
   */
  const renderGridTile = (item: any, globalIndex: number) => {
    const meta = extractCardMeta(item);

    return (
      <View
        key={`grid-tile-${globalIndex}`}
        style={[
          styles.unifiedGridCard,
          {
            backgroundColor: surface.block,
            borderColor: surface.borderStrong,
            shadowColor: surface.cardSlab,
          },
        ]}>
        {/* Top Flush Cover */}
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => router.push(meta.detailRoute as any)}
          style={[
            styles.mosaicCoverSlice,
            { backgroundColor: surface.blockElevated, borderBottomColor: surface.borderStrong },
          ]}>
          {meta.coverUri ? (
            <Image source={{ uri: meta.coverUri }} style={StyleSheet.absoluteFill} contentFit="cover" />
          ) : (
            <View style={styles.coverEmpty}>
              <IconSymbol name="book.fill" size={28} color={surface.inkDim} />
            </View>
          )}

          <View
            style={[
              styles.mosaicTopLeftTag,
              { backgroundColor: activeSourceTone.base, borderColor: activeSourceTone.accent },
            ]}>
            <View style={[styles.microSquareDot, { backgroundColor: activeSourceTone.highlight }]} />
            <Text style={[styles.mosaicTagText, { color: activeSourceTone.text }]}>
              {meta.sourceLabel}
            </Text>
          </View>

          {meta.ratingBadge ? (
            <View
              style={[
                styles.mosaicTopRightTag,
                { backgroundColor: meta.ratingBadge.tone.base, borderColor: meta.ratingBadge.tone.accent },
              ]}>
              <Text style={[styles.mosaicTagText, { color: meta.ratingBadge.tone.text }]}>
                {meta.ratingBadge.label}
              </Text>
            </View>
          ) : meta.year ? (
            <View
              style={[
                styles.mosaicTopRightTag,
                { backgroundColor: '#0E0E15', borderColor: '#29293A' },
              ]}>
              <Text style={[styles.mosaicTagText, { color: '#D8DBE6' }]}>{meta.year}</Text>
            </View>
          ) : null}
        </TouchableOpacity>

        {/* Middle Info Body */}
        <TouchableOpacity
          activeOpacity={0.88}
          onPress={() => router.push(meta.detailRoute as any)}
          style={styles.gridInfoBody}>
          <View style={styles.inlineStatusRow}>
            <View style={[styles.microSquareDot, { backgroundColor: meta.releaseTone.highlight }]} />
            <Text style={[styles.inlineMetaAccent, { color: meta.releaseTone.highlight }]}>
              {meta.status.toUpperCase()}
            </Text>
            {meta.year && meta.ratingBadge ? (
              <Text style={[styles.spotlightYear, { color: surface.inkDim }]}>{meta.year}</Text>
            ) : null}
          </View>

          <Text style={[styles.mosaicTitle, { color: surface.ink }]} numberOfLines={2}>
            {meta.title}
          </Text>

          <Text style={[styles.mosaicAuthor, { color: surface.inkMuted }]} numberOfLines={1}>
            {meta.author || (meta.tags[0] ? meta.tags.slice(0, 2).join(' · ') : 'Catalog Entry')}
          </Text>
        </TouchableOpacity>

        {/* Bottom Flush Action Footer */}
        {renderCardActionSlice(item, meta.inLib, true)}
      </View>
    );
  };

  const renderCompactTile = (item: any, globalIndex: number) => {
    const meta = extractCardMeta(item);
    return (
      <TouchableOpacity
        key={`compact-tile-${globalIndex}`}
        activeOpacity={0.85}
        onPress={() => router.push(meta.detailRoute as any)}
        style={[
          styles.compactBrutalCard,
          {
            backgroundColor: surface.block,
            borderColor: surface.borderStrong,
            shadowColor: surface.cardSlab,
          },
        ]}>
        <View style={[styles.compactCoverCell, { backgroundColor: surface.blockElevated, borderBottomColor: surface.borderStrong }]}>
          {meta.coverUri ? (
            <Image source={{ uri: meta.coverUri }} style={StyleSheet.absoluteFill} contentFit="cover" />
          ) : (
            <View style={styles.coverEmpty}>
              <IconSymbol name="book.fill" size={20} color={surface.inkDim} />
            </View>
          )}
          {meta.inLib && (
            <View style={[styles.compactInLibBadge, { backgroundColor: MatureTones.mineral.base, borderColor: MatureTones.mineral.accent }]}>
              <IconSymbol name="checkmark" size={9} color={MatureTones.mineral.text} />
            </View>
          )}
        </View>
        <View style={styles.compactBody}>
          <Text style={[styles.compactTitle, { color: surface.ink }]} numberOfLines={1}>
            {meta.title}
          </Text>
          <Text style={[styles.compactSubText, { color: surface.inkMuted }]} numberOfLines={1}>
            {meta.sourceLabel}
            {meta.year ? ` · ${meta.year}` : ''}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  const renderSlimRow = (item: any, globalIndex: number) => {
    const meta = extractCardMeta(item);
    const isExistingChrollo = source === 'local' || Boolean(item.chrollomarkId);
    const targetItem =
      item.chrollomarkId && source !== 'local'
        ? { ...item, _id: item.chrollomarkId }
        : item;
    const targetSource: SourceTab = item.chrollomarkId ? 'local' : source;

    return (
      <View
        key={`slim-row-${globalIndex}`}
        style={[
          styles.slimBrutalRow,
          {
            backgroundColor: surface.block,
            borderColor: surface.borderStrong,
            shadowColor: surface.cardSlab,
          },
        ]}>
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => router.push(meta.detailRoute as any)}
          style={styles.slimMainTouch}>
          <View style={[styles.slimThumbBox, { backgroundColor: surface.blockRecessed, borderRightColor: surface.borderStrong }]}>
            {meta.coverUri ? (
              <Image source={{ uri: meta.coverUri }} style={StyleSheet.absoluteFill} contentFit="cover" />
            ) : (
              <IconSymbol name="book.fill" size={14} color={surface.inkDim} />
            )}
          </View>

          <View style={styles.slimTitleCol}>
            <Text style={[styles.slimTitleText, { color: surface.ink }]} numberOfLines={1}>
              {meta.title}
            </Text>
            <Text style={[styles.slimSubText, { color: surface.inkMuted }]} numberOfLines={1}>
              {meta.author ? `${meta.author} · ` : ''}
              {meta.sourceLabel}
              {meta.year ? ` · ${meta.year}` : ''}
            </Text>
          </View>

          {isWideWeb && (
            <View style={[styles.slimStatusCell, { backgroundColor: meta.releaseTone.base, borderLeftColor: surface.borderStrong }]}>
              <View style={[styles.slimStatusDot, { backgroundColor: meta.releaseTone.highlight }]} />
              <Text style={[styles.slimStatusText, { color: meta.releaseTone.text }]} numberOfLines={1}>
                {meta.status.toUpperCase()}
              </Text>
            </View>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={meta.inLib ? 1 : 0.85}
          disabled={meta.inLib}
          onPress={() => !meta.inLib && handleAddToLibrary(targetItem, targetSource)}
          style={[
            styles.slimActionCell,
            {
              backgroundColor: meta.inLib ? MatureTones.mineral.base : activeSourceTone.accent,
              borderLeftColor: surface.borderStrong,
            },
          ]}>
          <IconSymbol
            name={meta.inLib ? 'checkmark.circle.fill' : isExistingChrollo ? 'plus' : 'arrow.down.circle.fill'}
            size={14}
            color={meta.inLib ? MatureTones.mineral.text : activeSourceTone.text}
          />
          {isTablet && (
            <Text
              style={[
                styles.slimActionText,
                { color: meta.inLib ? MatureTones.mineral.text : activeSourceTone.text },
              ]}
              numberOfLines={1}>
              {meta.inLib ? 'SAVED' : isExistingChrollo ? 'ADD' : 'IMPORT'}
            </Text>
          )}
        </TouchableOpacity>
      </View>
    );
  };

  const renderBentoRow = ({ item: row }: { item: BentoRow }) => {
    if (row.kind === 'slim') {
      return renderSlimRow(row.item, row.globalIndex);
    }

    if (row.kind === 'compact') {
      const emptySlots = Math.max(0, row.columns - row.items.length);
      return (
        <View style={styles.bentoRowContainer}>
          {row.items.map(({ item, globalIndex }) => renderCompactTile(item, globalIndex))}
          {Array.from({ length: emptySlots }).map((_, idx) => (
            <View key={`cspacer-${idx}`} style={{ flex: 1 }} />
          ))}
        </View>
      );
    }

    if (row.kind === 'spotlight') {
      return (
        <View style={styles.bentoRowContainer}>
          {row.items.map(({ item, globalIndex }) => renderSpotlightTile(item, globalIndex))}
        </View>
      );
    }

    // Pad missing slots with invisible spacers so last partial row keeps exact column widths
    const emptySlots = Math.max(0, row.columns - row.items.length);
    return (
      <View style={styles.bentoRowContainer}>
        {row.items.map(({ item, globalIndex }) => renderGridTile(item, globalIndex))}
        {Array.from({ length: emptySlots }).map((_, idx) => (
          <View key={`spacer-${idx}`} style={{ flex: 1 }} />
        ))}
      </View>
    );
  };

  const renderEmpty = () => (
    <View
      style={[
        styles.emptyBentoBox,
        { backgroundColor: surface.block, borderColor: surface.border },
      ]}>
      <View style={[styles.emptyIconTile, { backgroundColor: activeSourceTone.base, borderColor: activeSourceTone.accent }]}>
        <IconSymbol name="tray.fill" size={28} color={activeSourceTone.highlight} />
      </View>
      <Text style={[styles.emptyTitle, { color: surface.ink }]}>
        {(source === 'ext_movies' || source === 'ext_series') && tmdbMissingKey && currentData.length === 0
          ? 'TMDB Credentials Required'
          : 'No Matching Entries'}
      </Text>
      <Text style={[styles.emptyText, { color: surface.inkMuted }]}>
        {(source === 'ext_movies' || source === 'ext_series') && tmdbMissingKey && currentData.length === 0
          ? 'Add TMDB_ACCESS_TOKEN or TMDB_API_KEY in server/.env and restart the server to browse Movies & Series.'
          : search.trim()
            ? `Nothing matched "${search}". Try adjusting your query or filters.`
            : 'No titles matched your active filter blocks.'}
      </Text>
      {activeFilterCount > 0 && (
        <TouchableOpacity
          style={[styles.emptyResetBtn, { backgroundColor: activeSourceTone.highlight }]}
          onPress={resetFilters}>
          <Text style={styles.emptyResetBtnText}>RESET FILTERS</Text>
        </TouchableOpacity>
      )}
      {source === 'local' && (
        <View style={[styles.emptyFallbackBox, { borderTopColor: surface.border }]}>
          <Text style={[styles.emptyFallbackLabel, { color: surface.inkMuted }]}>
            NOT IN CHROLLOMARK YET? SEARCH BY MEDIA FORMAT:
          </Text>
          <View style={styles.emptyFallbackRow}>
            {(
              [
                { key: 'ext_manga' as const, label: 'MANGA / MANHWA' },
                { key: 'ext_movies' as const, label: 'MOVIES' },
                { key: 'ext_series' as const, label: 'SERIES' },
                { key: 'ext_books' as const, label: 'BOOKS' },
              ] as const
            ).map((ext) => (
              <TouchableOpacity
                key={ext.key}
                activeOpacity={0.85}
                onPress={() => selectSource(ext.key)}
                style={[
                  styles.emptyFallbackBtn,
                  {
                    backgroundColor: SourceTones[ext.key].accent,
                    borderColor: SourceTones[ext.key].highlight,
                  },
                ]}>
                <Text style={[styles.emptyFallbackBtnText, { color: SourceTones[ext.key].text }]}>
                  {ext.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}
    </View>
  );

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.container, { backgroundColor: surface.canvas }]}>
      <Head>
        <title>Explore Catalog — ChrolloMark</title>
        <meta
          name="description"
          content="Search and import Manga, Webtoons, Anime, Movies, and TV Series from ChrolloMark, MangaDex, AniList, and TMDB."
        />
      </Head>
      {/* ──── SOFT-BRUTALIST 3-STATE RETRACTABLE CONTROL DECK ──── */}
      <View style={[styles.deckOuterWrapper, deckMode === 'micro' && styles.deckOuterMicro]}>
        {/* STATE 3: Micro Flush Dock Strip (Smoothly expands/collapses via Reanimated) */}
        <Animated.View style={microDeckStyle} pointerEvents={deckMode === 'micro' ? 'auto' : 'none'}>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => transitionDeckMode('base')}
            style={[
              styles.microFlushBar,
              {
                backgroundColor: surface.deckBlock,
                borderColor: surface.borderStrong,
                shadowColor: surface.cardSlab,
              },
            ]}>
            <View
              style={[
                styles.microSourceCell,
                {
                  backgroundColor: activeSourceTone.accent,
                  borderRightColor: surface.borderStrong,
                  borderBottomWidth: 2,
                  borderBottomColor: activeSourceTone.highlight,
                },
              ]}>
              <IconSymbol name={activeSourceIcon} size={11} color={activeSourceTone.highlight} />
              <Text style={[styles.microSourceText, { color: activeSourceTone.text }]}>
                {source === 'local'
                  ? 'CHROLLO'
                  : source === 'ext_manga'
                    ? 'MANGA'
                    : source === 'ext_movies'
                      ? 'MOVIES'
                      : source === 'ext_series'
                        ? 'SERIES'
                        : 'BOOKS'}
              </Text>
            </View>

            <View style={styles.microCenterCell}>
              <Text style={[styles.microPeekText, { color: surface.inkMuted }]} numberOfLines={1}>
                {search.trim() ? `"${search.trim()}"` : `${totalCount.toLocaleString()} TITLES`}
              </Text>
              {activeFilterCount > 0 && (
                <View style={[styles.microFilterBadge, { backgroundColor: MatureTones.mineral.highlight }]}>
                  <Text style={styles.filterBadgeCount}>{activeFilterCount}</Text>
                </View>
              )}
            </View>

            <View
              style={[
                styles.microExpandCell,
                {
                  backgroundColor: surface.blockElevated,
                  borderLeftColor: surface.borderStrong,
                },
              ]}>
              <IconSymbol name="chevron.down" size={12} color={surface.inkMuted} />
            </View>
          </TouchableOpacity>
        </Animated.View>

        {/* STATES 1 & 2: Base & Minimalistic Deck (Upper bands animate smoothly on Web & Native) */}
        <Animated.View style={mainDeckStyle} pointerEvents={deckMode === 'micro' ? 'none' : 'auto'}>
          <View
            style={[
              styles.brutalHeaderBox,
              deckMode === 'minimal' && styles.brutalHeaderMinimal,
              {
                backgroundColor: surface.deckBlock,
                borderColor: surface.borderStrong,
                shadowColor: surface.cardSlab,
              },
            ]}>
            <Animated.View style={upperDeckStyle} pointerEvents={deckMode === 'base' ? 'auto' : 'none'}>
              {/* BAND 1: Title + Safe Browser Cell */}
              <View style={styles.brutalTopBand}>
                <View style={styles.brutalTitleBlock}>
                  <Text style={[styles.deckMainTitle, { color: surface.ink }]}>Explore</Text>
                  <Text style={[styles.deckSubLine, { color: surface.inkMuted }]}>
                    {totalCount.toLocaleString()} titles · {source.toUpperCase()}
                  </Text>
                </View>

                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => router.push('/navigator')}
                  style={[
                    styles.brutalBrowserCell,
                    {
                      backgroundColor: MatureTones.mineral.base,
                      borderLeftColor: surface.borderStrong,
                    },
                  ]}>
                  <IconSymbol name="shield.fill" size={17} color={MatureTones.mineral.highlight} />
                  <Text style={[styles.deckBrowserLabel, { color: MatureTones.mineral.text }]}>
                    BROWSER
                  </Text>
                </TouchableOpacity>
              </View>

              {/* BAND 2: Primary Two-Tier Source Switcher (ChrolloMark First, External APIs Secondary) */}
              <View style={[styles.brutalSourceBand, { borderTopColor: surface.borderStrong }]}>
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => selectSource('local')}
                  style={[
                    styles.brutalSourceCell,
                    { flex: 1.25, borderRightWidth: 1.5, borderRightColor: surface.borderStrong },
                    !isExternalMode
                      ? {
                        backgroundColor: SourceTones.local.highlight,
                        borderBottomWidth: 3,
                        borderBottomColor: SourceTones.local.base,
                      }
                      : {
                        backgroundColor: surface.deckBlockRecessed,
                      },
                  ]}>
                  <IconSymbol
                    name="books.vertical.fill"
                    size={13}
                    color={!isExternalMode ? '#fff5ff' : surface.inkMuted}
                  />
                  <Text
                    style={[
                      styles.sourceMosaicText,
                      { color: !isExternalMode ? '#fff5ff' : surface.inkMuted },
                    ]}>
                    CHROLLOMARK
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => selectSource(isExternalMode ? source : lastExternalSource)}
                  style={[
                    styles.brutalSourceCell,
                    { flex: 1 },
                    isExternalMode
                      ? {
                        backgroundColor: activeSourceTone.highlight,
                        borderBottomWidth: 3,
                        borderBottomColor: activeSourceTone.base,
                      }
                      : {
                        backgroundColor: surface.deckBlockRecessed,
                      },
                  ]}>
                  <IconSymbol
                    name="globe"
                    size={13}
                    color={isExternalMode ? '#fff5ff' : surface.inkMuted}
                  />
                  <Text
                    style={[
                      styles.sourceMosaicText,
                      { color: isExternalMode ? '#fff5ff' : surface.inkMuted },
                    ]}>
                    EXTERNAL APIS
                  </Text>
                </TouchableOpacity>
              </View>

              {/* BAND 2.2: Unified Format Selector (only when in External Search mode) */}
              {isExternalMode && (
                <View style={[styles.brutalSourceBand, { borderTopColor: surface.borderStrong }]}>
                  {(
                    [
                      { key: 'ext_manga' as const, label: 'MANGA', icon: 'book.fill' as const },
                      { key: 'ext_movies' as const, label: 'MOVIES', icon: 'play.circle.fill' as const },
                      { key: 'ext_series' as const, label: 'SERIES', icon: 'desktopcomputer' as const },
                      { key: 'ext_books' as const, label: 'BOOKS', icon: 'books.vertical.fill' as const },
                    ] as const
                  ).map(({ key, label, icon }, idx) => {
                    const isActive = source === key;
                    const sTone = SourceTones[key];
                    return (
                      <TouchableOpacity
                        key={key}
                        activeOpacity={0.85}
                        onPress={() => selectSource(key)}
                        style={[
                          styles.brutalSubModeCell,
                          idx < 3 && { borderRightWidth: 1.5, borderRightColor: surface.borderStrong },
                          isActive
                            ? {
                              backgroundColor: sTone.accent,
                              borderBottomWidth: 2.5,
                              borderBottomColor: sTone.highlight,
                            }
                            : {
                              backgroundColor: surface.deckBlockRecessed,
                            },
                        ]}>
                        <IconSymbol
                          name={icon}
                          size={12}
                          color={isActive ? sTone.text : surface.inkMuted}
                        />
                        <Text
                          style={[
                            styles.subModeText,
                            { color: isActive ? sTone.text : surface.inkMuted },
                          ]}>
                          {label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}

              {/* Dismissible 1-line External Search Callout */}
              {isExternalMode && !extTipDismissed && (
                <View
                  style={[
                    styles.extTipBand,
                    {
                      backgroundColor: surface.blockElevated,
                      borderTopColor: surface.borderStrong,
                    },
                  ]}>
                  <IconSymbol name="info.circle.fill" size={14} color={activeSourceTone.highlight} />
                  <Text style={[styles.extTipText, { color: surface.inkMuted }]} numberOfLines={2}>
                    External Search — Import Manga/Manhwa, Movies, Series (incl. Anime), or Books directly into Chrollomark.
                  </Text>
                  <TouchableOpacity
                    onPress={dismissExtTip}
                    activeOpacity={0.8}
                    style={[styles.extTipBtn, { borderColor: surface.borderStrong }]}>
                    <Text style={[styles.extTipBtnText, { color: surface.ink }]}>Got it</Text>
                  </TouchableOpacity>
                </View>
              )}
            </Animated.View>

            {/* BAND 3: Flush Search Input + Filter Matrix Trigger (shown in Base and Minimalistic) */}
            <View
              style={[
                styles.brutalSearchBand,
                deckMode === 'base'
                  ? { borderTopWidth: 1.5, borderTopColor: surface.borderStrong }
                  : { borderTopWidth: 0 },
              ]}>
              {deckMode === 'minimal' && (
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => transitionDeckMode('base')}
                  style={[
                    styles.minimalSourceCell,
                    {
                      backgroundColor: activeSourceTone.accent,
                      borderRightColor: surface.borderStrong,
                      borderBottomWidth: 2.5,
                      borderBottomColor: activeSourceTone.highlight,
                    },
                  ]}>
                  <IconSymbol name={activeSourceIcon} size={12} color={activeSourceTone.highlight} />
                  <Text style={[styles.minimalSourceText, { color: activeSourceTone.text }]}>
                    {source === 'local'
                      ? 'CHROLLO'
                      : source === 'ext_manga'
                        ? 'MANGA'
                        : source === 'ext_movies'
                          ? 'MOVIES'
                          : source === 'ext_series'
                            ? 'SERIES'
                            : 'BOOKS'}
                  </Text>
                  <IconSymbol name="chevron.down" size={11} color={activeSourceTone.text} />
                </TouchableOpacity>
              )}
              <View
                style={[
                  styles.brutalSearchCell,
                  { backgroundColor: surface.deckBlockRecessed },
                ]}>
                <IconSymbol name="magnifyingglass" size={16} color={surface.inkMuted} />
                <TextInput
                  style={[styles.deckSearchInput, { color: surface.ink }]}
                  placeholder={
                    source === 'ext_books'
                      ? 'Search Books (title, author, ISBN)...'
                      : source === 'ext_manga'
                        ? 'Search Manga, Manhwa & Webtoons...'
                        : source === 'ext_movies'
                          ? 'Search Movies & Anime Films...'
                          : source === 'ext_series'
                            ? 'Search TV & Anime Series...'
                            : 'Search Chrollomark library...'
                  }
                  placeholderTextColor={surface.inkMuted}
                  value={search}
                  onChangeText={handleSearchChange}
                  onSubmitEditing={doSearch}
                  returnKeyType="search"
                />
                {search.length > 0 && (
                  <TouchableOpacity
                    hitSlop={8}
                    onPress={() => {
                      handleSearchChange('');
                      doSearch();
                    }}>
                    <IconSymbol name="xmark.circle.fill" size={16} color={surface.inkMuted} />
                  </TouchableOpacity>
                )}
              </View>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => setShowFilters(!showFilters)}
                style={[
                  styles.brutalFilterCell,
                  { borderLeftColor: surface.borderStrong },
                  showFilters || activeFilterCount > 0
                    ? {
                      backgroundColor: MatureTones.mineral.accent,
                      borderBottomWidth: 3,
                      borderBottomColor: MatureTones.mineral.base,
                    }
                    : {
                      backgroundColor: surface.deckBlock,
                    },
                ]}>
                <IconSymbol
                  name="line.3.horizontal.decrease"
                  size={15}
                  color={showFilters || activeFilterCount > 0 ? MatureTones.mineral.text : surface.ink}
                />
                <Text
                  style={[
                    styles.deckFilterText,
                    { color: showFilters || activeFilterCount > 0 ? MatureTones.mineral.text : surface.ink },
                  ]}>
                  {activeFilterCount > 0 ? `FILTERS (${activeFilterCount})` : 'FILTERS'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </Animated.View>
      </View>

      {/* ──── RESULTS SECTION & UNIFIED FILTER DRAWER ──── */}
      {(deckMode !== 'micro' || showFilters) && (
        <View style={styles.resultsTopWrapper}>
          <View style={styles.resultsSectionBar}>
            <View style={styles.resultsLeftCluster}>
              <Text style={[styles.resultsSectionLabel, { color: surface.inkMuted }]}>
                RESULTS
              </Text>
              <Text style={[styles.resultsSectionRight, { color: surface.inkDim }]}>
                {totalCount.toLocaleString()} TITLES
              </Text>
            </View>

            <View style={[styles.viewModeGroup, { backgroundColor: surface.deckSurface, borderColor: surface.borderStrong }]}>
              {(
                [
                  { key: 'mosaic' as const, icon: 'rectangle.grid.1x2.fill' },
                  { key: 'grid' as const, icon: 'square.grid.2x2.fill' },
                  { key: 'compact' as const, icon: 'square.grid.3x3.fill' },
                  { key: 'slim' as const, icon: 'line.3.horizontal' },
                ] as const
              ).map(({ key, icon }, idx) => {
                const active = viewMode === key;
                return (
                  <TouchableOpacity
                    key={key}
                    activeOpacity={0.85}
                    onPress={() => setViewMode(key)}
                    style={[
                      styles.viewModeCell,
                      idx < 3 && { borderRightWidth: 1.5, borderRightColor: surface.borderStrong },
                      active && { backgroundColor: activeSourceTone.highlight },
                    ]}>
                    <IconSymbol
                      name={icon as any}
                      size={13}
                      color={active ? '#fff5ff' : surface.inkMuted}
                    />
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {showFilters && (
            <View
              style={[
                styles.brutalFilterBox,
                {
                  backgroundColor: surface.block,
                  borderColor: surface.borderStrong,
                  shadowColor: surface.cardSlab,
                },
              ]}>
              <View style={[styles.filterDrawerHeader, { borderBottomColor: surface.borderStrong }]}>
                <Text style={[styles.filterDrawerTitle, { color: surface.ink }]}>
                  Sort & Filters
                </Text>
                {activeFilterCount > 0 && (
                  <TouchableOpacity onPress={resetFilters} hitSlop={6}>
                    <Text style={[styles.resetTextBtn, { color: MatureTones.crimson.highlight }]}>
                      Reset all
                    </Text>
                  </TouchableOpacity>
                )}
              </View>

              <ScrollView style={styles.filterMatrixScroll} showsVerticalScrollIndicator={false}>
                {/* Sort Order */}
                <View style={[styles.filterSection, { borderBottomColor: surface.border }]}>
                  <Text style={[styles.filterBlockLabel, { color: surface.inkMuted }]}>SORT ORDER</Text>
                  <View style={styles.filterPillRow}>
                    {ORDER_OPTIONS.map((opt) => {
                      const active = order === opt.value;
                      return (
                        <TouchableOpacity
                          key={opt.value}
                          onPress={() => setOrder(opt.value)}
                          style={[
                            styles.filterFlatPill,
                            active
                              ? { backgroundColor: activeSourceTone.accent, borderColor: activeSourceTone.highlight }
                              : { backgroundColor: surface.blockRecessed, borderColor: surface.border },
                          ]}>
                          <IconSymbol
                            name={opt.icon}
                            size={12}
                            color={active ? activeSourceTone.text : surface.inkMuted}
                          />
                          <Text
                            style={[
                              styles.filterFlatPillText,
                              { color: active ? activeSourceTone.text : surface.ink },
                            ]}>
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                {/* Release Status */}
                <View style={[styles.filterSection, { borderBottomColor: surface.border }]}>
                  <Text style={[styles.filterBlockLabel, { color: surface.inkMuted }]}>RELEASE STATUS</Text>
                  <View style={styles.filterPillRow}>
                    {STATUS_OPTIONS.map((opt) => {
                      const active = statusFilter === opt.value;
                      return (
                        <TouchableOpacity
                          key={opt.label}
                          onPress={() => setStatusFilter(opt.value)}
                          style={[
                            styles.filterFlatPill,
                            active
                              ? { backgroundColor: opt.tone.accent, borderColor: opt.tone.highlight }
                              : { backgroundColor: surface.blockRecessed, borderColor: surface.border },
                          ]}>
                          <View style={[styles.microSquareDot, { backgroundColor: opt.tone.highlight }]} />
                          <Text
                            style={[
                              styles.filterFlatPillText,
                              { color: active ? opt.tone.text : surface.ink },
                            ]}>
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                {/* Content Rating */}
                <View style={[styles.filterSection, { borderBottomColor: surface.border }]}>
                  <Text style={[styles.filterBlockLabel, { color: surface.inkMuted }]}>CONTENT RATING</Text>
                  <View style={styles.filterPillRow}>
                    {CONTENT_RATINGS.map((opt) => {
                      const active = contentRating.includes(opt.value);
                      return (
                        <TouchableOpacity
                          key={opt.value}
                          onPress={() => {
                            const arr = contentRating.split(',').filter(Boolean);
                            setContentRating(
                              active
                                ? arr.filter((r) => r !== opt.value).join(',') || 'safe'
                                : [...arr, opt.value].join(',')
                            );
                          }}
                          style={[
                            styles.filterFlatPill,
                            active
                              ? { backgroundColor: opt.tone.accent, borderColor: opt.tone.highlight }
                              : { backgroundColor: surface.blockRecessed, borderColor: surface.border },
                          ]}>
                          <View style={[styles.microSquareDot, { backgroundColor: opt.tone.highlight }]} />
                          <Text
                            style={[
                              styles.filterFlatPillText,
                              { color: active ? opt.tone.text : surface.ink },
                            ]}>
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                {/* Genres */}
                <View style={styles.filterSectionLast}>
                  <Text style={[styles.filterBlockLabel, { color: surface.inkMuted }]}>GENRES</Text>
                  <View style={styles.filterPillRow}>
                    {COMMON_GENRES.map((genre) => {
                      const active = selectedGenres.includes(genre);
                      return (
                        <TouchableOpacity
                          key={genre}
                          onPress={() =>
                            setSelectedGenres((prev) =>
                              active ? prev.filter((g) => g !== genre) : [...prev, genre]
                            )
                          }
                          style={[
                            styles.filterFlatPill,
                            active
                              ? { backgroundColor: activeSourceTone.accent, borderColor: activeSourceTone.highlight }
                              : { backgroundColor: surface.blockRecessed, borderColor: surface.border },
                          ]}>
                          <Text
                            style={[
                              styles.filterFlatPillText,
                              { color: active ? activeSourceTone.text : surface.inkMuted },
                            ]}>
                            {genre}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              </ScrollView>
            </View>
          )}
        </View>
      )}

      {/* ──── BENTO-MOSAIC RESULTS FEED ──── */}
      {!isAuthenticated ? (
        <AuthGateCard
          icon="magnifyingglass"
          eyebrow="CHROLLOMARK DISCOVERY"
          title="Unlock the Multi-Source Catalog"
          subtitle="Sign in to search and track Manga, Webtoons, Anime, Movies, and TV Series across Local, MangaDex, AniList & TMDB."
          tone={MatureTones.terracotta}
        />
      ) : currentLoading && currentData.length === 0 ? (
        <View style={styles.loaderCenter}>
          <ActivityIndicator size="large" color={activeSourceTone.highlight} />
          <Text style={[styles.loaderLabel, { color: surface.inkMuted }]}>
            LOADING {source === 'local' ? 'CHROLLOMARK' : source.replace('ext_', '').toUpperCase()} CATALOG...
          </Text>
        </View>
      ) : (
        <FlatList
          ref={feedListRef}
          data={bentoRows}
          renderItem={renderBentoRow}
          keyExtractor={(row) => row.key}
          ListEmptyComponent={renderEmpty}
          onEndReached={loadMore}
          onEndReachedThreshold={0.35}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={activeSourceTone.highlight}
            />
          }
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.bentoListContent}
          keyboardShouldPersistTaps="handled"
          onScroll={handleFeedScroll}
          scrollEventThrottle={16}
          ListFooterComponent={
            (source === 'local' && localPage < localTotalPages) ||
              (source === 'ext_books' && olHasNextPage) ||
              (source === 'ext_manga' && extMangaHasMore) ||
              (source === 'ext_movies' && extMoviesHasMore) ||
              (source === 'ext_series' && extSeriesHasMore) ? (
              <ActivityIndicator
                size="small"
                color={activeSourceTone.highlight}
                style={{ padding: Spacing.lg }}
              />
            ) : undefined
          }
        />
      )}

      {/* ──── BENTO METADATA SYNC MODAL (Zero Fade) ──── */}
      {syncTarget && (() => {
        const extGenres = syncTarget.external.tags || syncTarget.external.genres || [];
        const locGenres = syncTarget.local.genres || [];
        const newGenres = extGenres.filter((g: string) => !locGenres.includes(g));

        const isDescLonger =
          (syncTarget.external.description?.length || 0) > (syncTarget.local.description?.length || 0);
        const isTypeUpdated = syncTarget.external.type === 'Manhwa' && syncTarget.local.type === 'Manga';
        const syncOrigin = syncTarget.source as string;
        const isIdsMissing =
          (syncOrigin === 'anilist' && !syncTarget.local.anilistId) ||
          (syncOrigin === 'mangadex' && !syncTarget.local.mangadexId) ||
          (syncOrigin === 'tmdb' && !syncTarget.local.tmdbId);

        const extChapters =
          syncOrigin === 'mangadex'
            ? syncTarget.external.lastChapter || 0
            : syncTarget.external.totalChapters || 0;
        const isChaptersBetter = Number(extChapters) > (syncTarget.local.totalChapters || 0);
        const isAuthorDifferent =
          syncTarget.external.author &&
          syncTarget.local.author &&
          !syncTarget.local.author.includes(syncTarget.external.author);

        const hasChanges =
          newGenres.length > 0 ||
          isDescLonger ||
          isTypeUpdated ||
          isIdsMissing ||
          isChaptersBetter ||
          isAuthorDifferent;

        return (
          <View style={StyleSheet.absoluteFill}>
            <TouchableOpacity
              activeOpacity={1}
              style={styles.solidBackdrop}
              onPress={() => setSyncTarget(null)}
            />
            <View style={styles.modalCenter}>
              <View style={[styles.bentoModalShell, { backgroundColor: surface.canvas, borderColor: surface.borderStrong }]}>
                {/* Modal Top Slice */}
                <View style={[styles.bentoModalTopSlice, { backgroundColor: MatureTones.umber.base, borderColor: MatureTones.umber.accent }]}>
                  <IconSymbol
                    name={hasChanges ? 'arrow.triangle.2.circlepath' : 'checkmark.shield.fill'}
                    size={22}
                    color={MatureTones.umber.highlight}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.bentoModalEyebrow, { color: MatureTones.umber.text }]}>
                      METADATA FUSION // {syncTarget.source.toUpperCase()}
                    </Text>
                    <Text style={styles.bentoModalTitle}>
                      {hasChanges ? 'Synchronize Entry' : 'Already in Sync'}
                    </Text>
                  </View>
                </View>

                {/* Modal Body Slice */}
                <ScrollView
                  style={[styles.bentoModalBodySlice, { backgroundColor: surface.block, borderColor: surface.border }]}
                  contentContainerStyle={{ padding: 18, gap: 14 }}
                  showsVerticalScrollIndicator={false}>
                  <View style={styles.comparisonContainer}>
                    <TouchableOpacity
                      activeOpacity={hasChanges ? 0.8 : 1}
                      onPress={() => hasChanges && setSelectedCover('local')}
                      style={[
                        styles.compBentoTile,
                        {
                          backgroundColor: surface.blockRecessed,
                          borderColor: selectedCover === 'local' ? MatureTones.plum.highlight : surface.border,
                        },
                      ]}>
                      <Text style={[styles.compLabel, { color: selectedCover === 'local' ? MatureTones.plum.text : surface.inkMuted }]}>
                        LOCAL COVER
                      </Text>
                      <Image
                        source={{ uri: api.resolveImageUrl(syncTarget.local.coverImage) }}
                        style={styles.compCover}
                        contentFit="cover"
                      />
                    </TouchableOpacity>

                    <IconSymbol name="arrow.right" size={18} color={MatureTones.umber.highlight} />

                    <TouchableOpacity
                      activeOpacity={hasChanges ? 0.8 : 1}
                      onPress={() => hasChanges && setSelectedCover('external')}
                      style={[
                        styles.compBentoTile,
                        {
                          backgroundColor: surface.blockRecessed,
                          borderColor: selectedCover === 'external' ? MatureTones.umber.highlight : surface.border,
                        },
                      ]}>
                      <Text style={[styles.compLabel, { color: selectedCover === 'external' ? MatureTones.umber.text : surface.inkMuted }]}>
                        PROPOSED HQ
                      </Text>
                      <Image
                        source={{
                          uri: api.resolveImageUrl(
                            syncTarget.external.coverUrlHQ || syncTarget.external.coverUrl
                          ),
                        }}
                        style={styles.compCover}
                        contentFit="cover"
                      />
                    </TouchableOpacity>
                  </View>

                  {hasChanges && (
                    <View style={[styles.diffBentoBox, { backgroundColor: surface.blockRecessed, borderColor: surface.border }]}>
                      <Text style={[styles.filterBlockLabel, { color: MatureTones.umber.text }]}>
                        DETECTED UPGRADES
                      </Text>
                      {isDescLonger && (
                        <View style={styles.diffItemRow}>
                          <IconSymbol name="doc.text.fill" size={12} color={MatureTones.umber.highlight} />
                          <Text style={[styles.diffLabel, { color: surface.ink }]}>
                            Expanded synopsis (+{syncTarget.external.description.length - syncTarget.local.description.length} chars)
                          </Text>
                        </View>
                      )}
                      {newGenres.length > 0 && (
                        <View style={styles.diffItemRow}>
                          <IconSymbol name="tag.fill" size={12} color={MatureTones.plum.highlight} />
                          <Text style={[styles.diffLabel, { color: surface.ink }]}>
                            Adds {newGenres.length} missing genre tags
                          </Text>
                        </View>
                      )}
                      {isChaptersBetter && (
                        <View style={styles.diffItemRow}>
                          <IconSymbol name="list.number" size={12} color={MatureTones.mineral.highlight} />
                          <Text style={[styles.diffLabel, { color: surface.ink }]}>
                            Chapter count: {syncTarget.local.totalChapters || 0} → {extChapters}
                          </Text>
                        </View>
                      )}
                      {isIdsMissing && (
                        <View style={styles.diffItemRow}>
                          <IconSymbol name="link" size={12} color={MatureTones.slate.highlight} />
                          <Text style={[styles.diffLabel, { color: surface.ink }]}>
                            Links official {syncTarget.source.toUpperCase()} ID
                          </Text>
                        </View>
                      )}
                      {isAuthorDifferent && (
                        <View style={styles.diffItemRow}>
                          <IconSymbol name="person.2.fill" size={12} color={MatureTones.umber.highlight} />
                          <Text style={[styles.diffLabel, { color: surface.ink }]}>
                            Merges creator: {syncTarget.external.author}
                          </Text>
                        </View>
                      )}
                    </View>
                  )}

                  <View style={[styles.safeLockBanner, { backgroundColor: MatureTones.mineral.base, borderColor: MatureTones.mineral.accent }]}>
                    <IconSymbol name="lock.fill" size={13} color={MatureTones.mineral.highlight} />
                    <Text style={[styles.safeLockText, { color: MatureTones.mineral.text }]}>
                      Reading progress and user reviews remain untouched.
                    </Text>
                  </View>
                </ScrollView>

                {/* Modal Bottom Action Slice */}
                <View style={styles.bentoModalFooterRow}>
                  <TouchableOpacity
                    style={[styles.bentoModalSecondaryBtn, { backgroundColor: surface.block, borderColor: surface.border }]}
                    onPress={() => setSyncTarget(null)}>
                    <Text style={[styles.bentoModalSecondaryText, { color: surface.inkMuted }]}>
                      CLOSE
                    </Text>
                  </TouchableOpacity>

                  {hasChanges && (
                    <TouchableOpacity
                      style={[styles.bentoModalPrimaryBtn, { backgroundColor: MatureTones.umber.highlight }]}
                      onPress={() => {
                        const t = syncTarget;
                        setSyncPhase(1);
                        let p = 0;
                        const interval = setInterval(() => {
                          p += Math.random() * 18;
                          if (p >= 100) {
                            setSyncProgress(100);
                            clearInterval(interval);
                            setTimeout(() => {
                              setSyncTarget(null);
                              setSyncPhase(0);
                              setSyncProgress(0);
                              const keepCover = selectedCover === 'local' ? '&keepCover=true' : '';
                              router.push(
                                `/story/${t.local._id}?source=local&syncWith=${t.external.id}&syncSrc=${t.source}${keepCover}` as any
                              );
                            }, 350);
                          } else {
                            setSyncProgress(p);
                          }
                        }, 140);
                      }}>
                      <Text style={styles.bentoModalPrimaryText}>APPLY FUSION</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            </View>

            {syncPhase === 1 && (
              <Animated.View
                entering={FadeInDown}
                style={[StyleSheet.absoluteFill, styles.syncOverlayScreen]}>
                <View style={[styles.syncProgressTile, { backgroundColor: MatureTones.umber.base, borderColor: MatureTones.umber.highlight }]}>
                  <IconSymbol name="arrow.triangle.2.circlepath" size={36} color={MatureTones.umber.highlight} />
                  <Text style={styles.syncProgressTitle}>
                    {syncProgress < 45
                      ? 'FETCHING HQ METADATA'
                      : syncProgress < 85
                        ? 'MERGING CATALOG FIELDS'
                        : 'FINALIZING FUSION'}
                  </Text>
                  <View style={styles.syncTrack}>
                    <View
                      style={[
                        styles.syncFill,
                        { backgroundColor: MatureTones.umber.highlight, width: `${syncProgress}%` },
                      ]}
                    />
                  </View>
                  <Text style={[styles.syncPercent, { color: MatureTones.umber.text }]}>
                    {Math.round(syncProgress)}%
                  </Text>
                </View>
              </Animated.View>
            )}
          </View>
        );
      })()}

      {/* ──── ADD TO LIBRARY DIALOG ──── */}
      <AddToLibraryModal
        visible={Boolean(addTarget)}
        item={addTarget?.item || null}
        sourceLabel={addTarget?.sourceTab?.toUpperCase()}
        onClose={() => setAddTarget(null)}
        onConfirm={confirmAddToLibrary}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },

  // ─── Control Deck (Sliced Header Assembly — Distinct Top Zone) ───
  deckOuterWrapper: {
    maxWidth: 1560,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: Spacing.md,
    paddingTop: 6,
    paddingBottom: 6,
  },
  brutalHeaderBox: {
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 3, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 4,
  },
  brutalTopBand: {
    flexDirection: 'row',
    alignItems: 'stretch',
    minHeight: 62,
  },
  brutalTitleBlock: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    justifyContent: 'center',
    gap: 2,
  },
  deckSubLine: {
    fontSize: 11,
    fontWeight: '700',
  },
  brutalBrowserCell: {
    width: 88,
    borderLeftWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 8,
  },
  brutalSourceBand: {
    flexDirection: 'row',
    borderTopWidth: 1.5,
  },
  brutalSourceCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    height: 40,
    paddingHorizontal: 4,
  },
  brutalSubModeBand: {
    flexDirection: 'row',
    borderTopWidth: 1.5,
  },
  brutalSubModeCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 36,
  },
  brutalSearchBand: {
    flexDirection: 'row',
    borderTopWidth: 1.5,
  },
  deckOuterMicro: {
    paddingTop: 2,
    paddingBottom: 4,
  },
  brutalHeaderMinimal: {
    borderRadius: 12,
    shadowOffset: { width: 2, height: 3 },
  },
  microFlushBar: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'stretch',
    height: 30,
    borderRadius: 10,
    borderWidth: 1.5,
    overflow: 'hidden',
    opacity: 0.92,
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
  },
  microSourceCell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    borderRightWidth: 1.5,
  },
  microSourceText: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  microCenterCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  microPeekText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  microExpandCell: {
    width: 34,
    borderLeftWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  microFilterBadge: {
    minWidth: 16,
    height: 16,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  filterBadgeCount: {
    color: '#fff5ff',
    fontSize: 9.5,
    fontWeight: '900',
  },
  minimalSourceCell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    borderRightWidth: 1.5,
    justifyContent: 'center',
  },
  minimalSourceText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  extTipBand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopWidth: 1.5,
  },
  extTipText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '600',
    lineHeight: 16,
  },
  extTipBtn: {
    borderWidth: 1.5,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  extTipBtnText: {
    fontSize: 11,
    fontWeight: '800',
  },
  emptyFallbackBox: {
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1.5,
    width: '100%',
    alignItems: 'center',
    gap: 10,
  },
  emptyFallbackLabel: {
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.7,
    textAlign: 'center',
  },
  emptyFallbackRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  emptyFallbackBtn: {
    borderWidth: 1.5,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  emptyFallbackBtnText: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  brutalSearchCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 46,
    paddingHorizontal: 14,
  },
  brutalFilterCell: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 46,
    paddingHorizontal: 15,
    borderLeftWidth: 1.5,
  },
  resultsTopWrapper: {
    maxWidth: 1560,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: Spacing.md,
    paddingTop: 8,
    paddingBottom: 4,
  },
  resultsSectionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    paddingBottom: 4,
  },
  resultsSectionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  resultsSectionDot: {
    width: 7,
    height: 7,
    borderRadius: 2,
  },
  resultsSectionLabel: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.1,
  },
  resultsSectionRight: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  deckAccentBar: {
    width: 5,
    alignSelf: 'stretch',
  },
  deckTitleContent: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 2,
  },
  deckEyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  deckEyebrow: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  deckCountPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
  },
  deckCountText: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  deckMainTitle: {
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: -0.7,
    lineHeight: 28,
  },
  deckBrowserLabel: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  sourceMosaicText: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  subModeText: {
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  deckSearchInput: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '600',
    height: '100%',
  },
  clearQueryBtn: {
    width: 22,
    height: 22,
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deckFilterText: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  filterCountSquare: {
    backgroundColor: '#0B0B10',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  filterCountSquareText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '900',
  },

  // ─── Unified Filter Drawer ───
  brutalFilterBox: {
    marginTop: 6,
    borderRadius: 14,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 3, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 4,
  },
  filterDrawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1.5,
  },
  filterDrawerTitle: {
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: -0.2,
  },
  resetTextBtn: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  filterMatrixScroll: {
    maxHeight: 330,
  },
  filterSection: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1.5,
    gap: 8,
  },
  filterSectionLast: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 8,
  },
  filterBlockLabel: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 1,
  },
  filterPillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  filterFlatPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  filterFlatPillText: {
    fontSize: 11,
    fontWeight: '700',
  },

  // ─── Bento Results Feed ───
  bentoListContent: {
    maxWidth: 1560,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: Spacing.md,
    paddingTop: 4,
    paddingBottom: 110,
    gap: 10,
  },
  bentoRowContainer: {
    flexDirection: 'row',
    gap: 10,
  },
  resultsLeftCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  viewModeGroup: {
    flexDirection: 'row',
    alignItems: 'stretch',
    height: 28,
    borderRadius: 8,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  viewModeCell: {
    width: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // ─── Compact Poster Tile ───
  compactBrutalCard: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 2, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  compactCoverCell: {
    width: '100%',
    height: 136,
    borderBottomWidth: 1.5,
    overflow: 'hidden',
  },
  compactInLibBadge: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactBody: {
    padding: 6,
    alignItems: 'center',
  },
  compactTitle: {
    fontSize: 10.5,
    fontWeight: '800',
    textAlign: 'center',
  },
  compactSubText: {
    fontSize: 9,
    fontWeight: '700',
    marginTop: 1,
  },

  // ─── 1-per-line Slim Ledger Row ───
  slimBrutalRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    height: 48,
    borderRadius: 10,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  slimMainTouch: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  slimThumbBox: {
    width: 38,
    height: '100%',
    borderRightWidth: 1.5,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  slimTitleCol: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 11,
    gap: 1,
  },
  slimTitleText: {
    fontSize: 13.5,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  slimSubText: {
    fontSize: 11,
    fontWeight: '600',
  },
  slimStatusCell: {
    width: 112,
    height: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 8,
    borderLeftWidth: 1.5,
  },
  slimStatusDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  slimStatusText: {
    fontSize: 8.5,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  slimActionCell: {
    minWidth: 44,
    paddingHorizontal: 12,
    borderLeftWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  slimActionText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.6,
  },

  // ─── Unified Spotlight Card ───
  unifiedSpotlightCard: {
    flex: 1,
    flexDirection: 'row',
    minHeight: 184,
    borderRadius: 14,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 2, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
  },
  spotlightPosterSlice: {
    width: 118,
    borderRightWidth: 1.5,
    overflow: 'hidden',
  },
  solidCornerIndex: {
    position: 'absolute',
    top: 7,
    left: 7,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 5,
    borderWidth: 1,
  },
  solidCornerIndexText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  solidCornerMaturity: {
    position: 'absolute',
    bottom: 7,
    left: 7,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
  },
  solidCornerMaturityText: {
    fontSize: 9,
    fontWeight: '900',
  },
  spotlightRightCol: {
    flex: 1,
  },
  spotlightInfoBody: {
    flex: 1,
    padding: 12,
    justifyContent: 'space-between',
    gap: 4,
  },
  inlineStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  inlineMetaAccent: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  inlineMetaMuted: {
    fontSize: 9.5,
    fontWeight: '700',
  },
  inlineGenresText: {
    fontSize: 10,
    fontWeight: '700',
    marginTop: 2,
  },
  microSquareDot: {
    width: 5,
    height: 5,
    borderRadius: 1.5,
  },
  spotlightYear: {
    fontSize: 10,
    fontWeight: '800',
    marginLeft: 'auto',
  },
  spotlightTitle: {
    fontSize: 15.5,
    fontWeight: '900',
    letterSpacing: -0.3,
    lineHeight: 19,
  },
  spotlightAuthor: {
    fontSize: 11,
    fontWeight: '700',
  },
  spotlightDesc: {
    fontSize: 11,
    lineHeight: 15.5,
    fontWeight: '500',
  },

  // ─── Unified Vertical Grid Card ───
  unifiedGridCard: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 2, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
  },
  mosaicCoverSlice: {
    width: '100%',
    height: 184,
    borderBottomWidth: 1.5,
    overflow: 'hidden',
  },
  coverEmpty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mosaicTopLeftTag: {
    position: 'absolute',
    top: 7,
    left: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 4,
    borderWidth: 1,
  },
  mosaicTopRightTag: {
    position: 'absolute',
    top: 7,
    right: 7,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 4,
    borderWidth: 1,
  },
  mosaicTagText: {
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  gridInfoBody: {
    flex: 1,
    padding: 10,
    gap: 4,
    justifyContent: 'space-between',
  },
  mosaicTitle: {
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: -0.2,
    lineHeight: 17,
  },
  mosaicAuthor: {
    fontSize: 10.5,
    fontWeight: '700',
  },

  // ─── Flush Card Footer Action ───
  cardFooterBtn: {
    height: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderTopWidth: 1.5,
    paddingHorizontal: 10,
  },
  cardFooterBtnCompact: {
    height: 34,
  },
  bentoActionText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.7,
  },

  // ─── Loader & Empty Bento States ───
  loaderCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loaderLabel: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
  },
  emptyBentoBox: {
    marginTop: 28,
    padding: 28,
    borderRadius: Bento.outerRadius,
    borderWidth: 1,
    alignItems: 'center',
    gap: 10,
  },
  emptyIconTile: {
    width: 56,
    height: 56,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  emptyText: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    maxWidth: 420,
  },
  emptyResetBtn: {
    marginTop: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
  },
  emptyResetBtnText: {
    color: '#0B0B10',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.8,
  },

  // ─── Unauthenticated Bento Prompt ───
  unauthWrapper: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
    maxWidth: 480,
    width: '100%',
    alignSelf: 'center',
    gap: Bento.seam,
  },
  unauthBentoTop: {
    padding: 26,
    borderTopLeftRadius: Bento.outerRadius,
    borderTopRightRadius: Bento.outerRadius,
    borderBottomLeftRadius: Bento.innerCut,
    borderBottomRightRadius: Bento.innerCut,
    borderWidth: 1,
    gap: 10,
  },
  unauthEyebrow: {
    color: MatureTones.plum.text,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
  },
  unauthTitle: {
    color: '#F4F5FA',
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: -0.6,
    lineHeight: 29,
  },
  unauthSub: {
    color: '#A1A5B8',
    fontSize: 13.5,
    lineHeight: 20,
  },
  unauthActionsRow: {
    flexDirection: 'row',
    gap: Bento.seam,
  },
  unauthActionLeft: {
    flex: 1.2,
    height: 48,
    borderTopLeftRadius: Bento.innerCut,
    borderTopRightRadius: Bento.innerCut,
    borderBottomLeftRadius: Bento.outerRadius,
    borderBottomRightRadius: Bento.innerCut,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unauthActionPrimaryText: {
    color: '#0B0B10',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  unauthActionRight: {
    flex: 1,
    height: 48,
    borderTopLeftRadius: Bento.innerCut,
    borderTopRightRadius: Bento.innerCut,
    borderBottomLeftRadius: Bento.innerCut,
    borderBottomRightRadius: Bento.outerRadius,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unauthActionSecondaryText: {
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.8,
  },

  // ─── Sliced Bento Modals ───
  solidBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(6, 6, 10, 0.88)',
  },
  modalCenter: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.lg,
  },
  bentoModalShell: {
    maxWidth: 480,
    width: '100%',
    maxHeight: '88%',
    padding: Bento.seam,
    borderRadius: Bento.outerRadius + 4,
    borderWidth: 1.5,
    gap: Bento.seam,
  },
  bentoModalTopSlice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 18,
    borderTopLeftRadius: Bento.outerRadius,
    borderTopRightRadius: Bento.outerRadius,
    borderBottomLeftRadius: Bento.innerCut,
    borderBottomRightRadius: Bento.innerCut,
    borderWidth: 1,
  },
  bentoModalEyebrow: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1,
  },
  bentoModalTitle: {
    color: '#F4F5FA',
    fontSize: 19,
    fontWeight: '900',
    letterSpacing: -0.4,
    marginTop: 2,
  },
  bentoModalBodySlice: {
    borderRadius: Bento.innerCut,
    borderWidth: 1,
  },
  comparisonContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  compBentoTile: {
    flex: 1,
    padding: 8,
    borderRadius: 10,
    borderWidth: 2,
    gap: 6,
  },
  compLabel: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.8,
    textAlign: 'center',
  },
  compCover: {
    width: '100%',
    height: 148,
    borderRadius: 6,
  },
  diffBentoBox: {
    padding: 14,
    borderRadius: 8,
    borderWidth: 1,
    gap: 8,
  },
  diffItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  diffLabel: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
  },
  safeLockBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
  },
  safeLockText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '700',
  },
  privacyBodySlice: {
    padding: 18,
    borderRadius: Bento.innerCut,
    borderWidth: 1,
  },
  privacyDesc: {
    fontSize: 13.5,
    lineHeight: 20,
    fontWeight: '600',
  },
  bentoModalFooterRow: {
    flexDirection: 'row',
    gap: Bento.seam,
  },
  bentoModalSecondaryBtn: {
    flex: 0.85,
    height: 46,
    borderTopLeftRadius: Bento.innerCut,
    borderTopRightRadius: Bento.innerCut,
    borderBottomLeftRadius: Bento.outerRadius,
    borderBottomRightRadius: Bento.innerCut,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bentoModalSecondaryText: {
    fontSize: 11.5,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  bentoModalPrimaryBtn: {
    flex: 1.15,
    height: 46,
    flexDirection: 'row',
    gap: 6,
    borderTopLeftRadius: Bento.innerCut,
    borderTopRightRadius: Bento.innerCut,
    borderBottomLeftRadius: Bento.innerCut,
    borderBottomRightRadius: Bento.outerRadius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bentoModalPrimaryText: {
    color: '#0B0B10',
    fontSize: 11.5,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  syncOverlayScreen: {
    backgroundColor: 'rgba(6, 6, 10, 0.94)',
    zIndex: 999,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  syncProgressTile: {
    maxWidth: 380,
    width: '100%',
    padding: 28,
    borderRadius: Bento.outerRadius,
    borderWidth: 1.5,
    alignItems: 'center',
    gap: 16,
  },
  syncProgressTitle: {
    color: '#F4F5FA',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 1,
    textAlign: 'center',
  },
  syncTrack: {
    width: '100%',
    height: 8,
    backgroundColor: '#12121A',
    borderRadius: 4,
    overflow: 'hidden',
  },
  syncFill: {
    height: '100%',
  },
  syncPercent: {
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 1,
  },
});
