import { Image } from 'expo-image';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useFocusEffect } from 'expo-router';
import { useRouter } from 'expo-router';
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

type SourceTab = 'local' | 'mangadex' | 'anilist' | 'tmdb';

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
  | { key: string; kind: 'grid'; columns: number; items: Array<{ item: any; globalIndex: number }> };

export default function ExploreScreen() {
  const { isAuthenticated } = useAuth();
  const colorScheme = useColorScheme();
  const isDark = (colorScheme ?? 'dark') === 'dark';
  const surface = isDark ? Bento.dark : Bento.light;
  const router = useRouter();
  const { showToast } = useToast();
  const { width } = useWindowDimensions();

  const isWideWeb = width >= 1040;
  const isTablet = width >= 700;
  const gridColumns = isWideWeb ? 4 : isTablet ? 3 : 2;
  const spotlightColumns = isWideWeb ? 2 : 1;

  // Shared state
  const [search, setSearch] = useState('');
  const searchRef = useRef('');
  const [source, setSource] = useState<SourceTab>('local');
  const [refreshing, setRefreshing] = useState(false);

  // User library lookup
  const [userLibraryIds, setUserLibraryIds] = useState<Set<string>>(new Set());

  // Local stories state (Chrollomark)
  const [localResults, setLocalResults] = useState<any[]>([]);
  const [localLoading, setLocalLoading] = useState(false);
  const [localTotal, setLocalTotal] = useState(0);
  const [localPage, setLocalPage] = useState(1);
  const [localTotalPages, setLocalTotalPages] = useState(1);

  // MangaDex state
  const [mdResults, setMdResults] = useState<any[]>([]);
  const [mdTotal, setMdTotal] = useState(0);
  const [mdOffset, setMdOffset] = useState(0);
  const [mdLoading, setMdLoading] = useState(false);

  // AniList state
  const [alResults, setAlResults] = useState<any[]>([]);
  const [alPage, setAlPage] = useState(1);
  const [alHasNextPage, setAlHasNextPage] = useState(false);
  const [alTotal, setAlTotal] = useState(0);
  const [alLoading, setAlLoading] = useState(false);
  const [alType, setAlType] = useState<'ANIME' | 'MANGA'>('MANGA');

  // TMDB state (Movies & Series)
  const [tmdbResults, setTmdbResults] = useState<any[]>([]);
  const [tmdbPage, setTmdbPage] = useState(1);
  const [tmdbHasNextPage, setTmdbHasNextPage] = useState(false);
  const [tmdbTotal, setTmdbTotal] = useState(0);
  const [tmdbLoading, setTmdbLoading] = useState(false);
  const [tmdbType, setTmdbType] = useState<'movie' | 'tv'>('movie');
  const [tmdbMissingKey, setTmdbMissingKey] = useState(false);

  // Genre & Filters
  const [selectedGenres, setSelectedGenres] = useState<string[]>([]);
  const [mdTags, setMdTags] = useState<any[]>([]);
  const [order, setOrder] = useState('popularity');
  const [statusFilter, setStatusFilter] = useState('');
  const [contentRating, setContentRating] = useState('safe,suggestive');
  const [showFilters, setShowFilters] = useState(false);

  // Sync & Privacy Modals
  const [syncTarget, setSyncTarget] = useState<{ external: any; local: any; source: SourceTab } | null>(null);
  const [syncLoading, setSyncLoading] = useState(false);
  const [selectedCover, setSelectedCover] = useState<'local' | 'external'>('external');
  const [syncedIds, setSyncedIds] = useState<Set<string>>(new Set());
  const [syncPhase, setSyncPhase] = useState<number>(0);
  const [syncProgress, setSyncProgress] = useState(0);
  const [privacyTarget, setPrivacyTarget] = useState<any>(null);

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

  // --- MangaDex ---
  const loadMangaDex = useCallback(async (offset = 0, append = false) => {
    setMdLoading(true);
    try {
      const params: any = {
        limit: '20',
        offset: String(offset),
        order,
        orderDir: order === 'title' ? 'asc' : 'desc',
        contentRating: contentRating.replace('nsfw', 'erotica,pornographic'),
      };
      if (searchRef.current.trim()) params.title = searchRef.current.trim();
      if (statusFilter) params.status = statusFilter;
      if (selectedGenres.length > 0 && mdTags.length > 0) {
        const tagIds = selectedGenres
          .map((gName) => mdTags.find((t) => t.name.toLowerCase() === gName.toLowerCase())?.id)
          .filter(Boolean);
        if (tagIds.length > 0) params.tags = tagIds.join(',');
      }

      const data = await api.getMangaDexManga(params);
      setMdResults((prev) => {
        const newData = data.results || [];
        if (!append) return newData;
        const existingIds = new Set(prev.map((item) => item.id));
        return [...prev, ...newData.filter((item) => !existingIds.has(item.id))];
      });
      setMdTotal(data.total || 0);
      setMdOffset(offset);
    } catch (error) {
      console.log('MangaDex error:', error);
      if (!append) setMdResults([]);
    } finally {
      setMdLoading(false);
    }
  }, [order, statusFilter, contentRating, mdTags, selectedGenres]);

  // --- AniList ---
  const loadAniList = useCallback(async (pageNum = 1, append = false) => {
    setAlLoading(true);
    try {
      const params: any = {
        page: String(pageNum),
        perPage: '20',
        type: alType,
      };
      if (searchRef.current.trim()) params.search = searchRef.current.trim();
      if (contentRating) params.contentRating = contentRating.replace('nsfw', 'erotica,pornographic');
      if (selectedGenres.length > 0) params.genres = selectedGenres.join(',');

      const data = await api.getAniListMedia(params);
      setAlResults((prev) => {
        const newData = data.results || [];
        if (!append) return newData;
        const existingIds = new Set(prev.map((item) => String(item.id)));
        return [...prev, ...newData.filter((item) => !existingIds.has(String(item.id)))];
      });
      setAlPage(pageNum);
      setAlHasNextPage(data.pageInfo?.hasNextPage || false);
      setAlTotal(data.pageInfo?.total || 0);
    } catch (error) {
      console.log('AniList error:', error);
      if (!append) setAlResults([]);
    } finally {
      setAlLoading(false);
    }
  }, [contentRating, alType, selectedGenres]);

  // --- TMDB (Movies & Series) ---
  const loadTmdb = useCallback(async (pageNum = 1, append = false) => {
    setTmdbLoading(true);
    try {
      const params: any = {
        page: String(pageNum),
        type: tmdbType,
        includeAdult: contentRating.includes('nsfw') ? 'true' : 'false',
      };
      if (searchRef.current.trim()) params.search = searchRef.current.trim();

      const data = await api.getTmdbMedia(params);
      setTmdbMissingKey(Boolean(data.missingKey));
      setTmdbResults((prev) => {
        const newData = data.results || [];
        if (!append) return newData;
        const existingIds = new Set(prev.map((item) => String(item.id)));
        return [...prev, ...newData.filter((item) => !existingIds.has(String(item.id)))];
      });
      setTmdbPage(pageNum);
      setTmdbHasNextPage(data.pageInfo?.hasNextPage || false);
      setTmdbTotal(data.pageInfo?.total || 0);
    } catch (error) {
      console.log('TMDB error:', error);
      if (!append) setTmdbResults([]);
    } finally {
      setTmdbLoading(false);
    }
  }, [contentRating, tmdbType]);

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
    if (source === 'local') {
      loadLocal(1);
    } else if (source === 'mangadex') {
      loadMangaDex(0);
    } else if (source === 'tmdb') {
      loadTmdb(1);
    } else {
      loadAniList(1);
    }
  }, [isAuthenticated, source, loadLocal, loadMangaDex, loadAniList, loadTmdb]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadUserLibrary();
    if (source === 'local') await loadLocal(1);
    else if (source === 'mangadex') await loadMangaDex(0);
    else if (source === 'tmdb') await loadTmdb(1);
    else await loadAniList(1);
    setRefreshing(false);
  };

  const loadMore = () => {
    if (source === 'local') {
      if (localPage < localTotalPages && !localLoading) loadLocal(localPage + 1, true);
    } else if (source === 'mangadex') {
      if (mdResults.length < mdTotal && !mdLoading) loadMangaDex(mdOffset + 20, true);
    } else if (source === 'tmdb') {
      if (tmdbHasNextPage && !tmdbLoading) loadTmdb(tmdbPage + 1, true);
    } else {
      if (alHasNextPage && !alLoading) loadAniList(alPage + 1, true);
    }
  };

  const doSearch = useCallback(() => {
    if (source === 'local') loadLocal(1);
    else if (source === 'mangadex') loadMangaDex(0);
    else if (source === 'tmdb') loadTmdb(1);
    else loadAniList(1);
  }, [source, loadLocal, loadMangaDex, loadAniList, loadTmdb]);

  const handleAddToLibrary = async (item: any, sourceTab: SourceTab, forcePrivate?: boolean) => {
    const isMature =
      item.contentRating === 'erotica' ||
      item.contentRating === 'pornographic' ||
      item.contentRating === 'suggestive';
    if (isMature && forcePrivate === undefined && !privacyTarget) {
      setPrivacyTarget({ item, sourceTab });
      return;
    }

    try {
      const finalPrivate = Boolean(forcePrivate);
      if (sourceTab === 'mangadex') {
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
        await api.updateProgress({
          storyId: result.story._id,
          status: 'Plan to Read',
          isPrivate: finalPrivate,
        });
        setUserLibraryIds((prev) => new Set([...prev, item.id, result.story._id]));
      } else if (sourceTab === 'anilist') {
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
        await api.updateProgress({
          storyId: result.story._id,
          status: 'Plan to Read',
          isPrivate: finalPrivate,
        });
        setUserLibraryIds((prev) => new Set([...prev, String(item.id), result.story._id]));
      } else if (sourceTab === 'tmdb') {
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
        await api.updateProgress({
          storyId: result.story._id,
          status: 'Plan to Read',
          isPrivate: finalPrivate,
        });
        setUserLibraryIds((prev) => new Set([...prev, `tmdb-${item.id}`, result.story._id]));
      } else {
        await api.updateProgress({
          storyId: item._id,
          status: 'Plan to Read',
          isPrivate: finalPrivate,
        });
        setUserLibraryIds((prev) => new Set([...prev, item._id]));
      }

      showToast({ message: `"${item.title}" added to library!`, type: 'success' });
      setPrivacyTarget(null);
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
      const isIdsMissing =
        (source === 'anilist' && !local.anilistId) ||
        (source === 'mangadex' && !local.mangadexId) ||
        (source === 'tmdb' && !local.tmdbId);

      if (newGenres.length === 0 && !isDescLonger && !isTypeUpdated && !isIdsMissing) {
        showToast({ message: 'Already in Sync', type: 'success' });
        setSyncedIds((prev) => new Set([...prev, item.chrollomarkId]));
      } else {
        setSelectedCover('external');
        setSyncTarget({ external: item, local, source });
      }
    } catch {
      showToast({ message: 'Failed to fetch local data', type: 'error' });
    } finally {
      setSyncLoading(false);
    }
  };

  const isInLibrary = (item: any, sourceTab: SourceTab) => {
    if (sourceTab === 'mangadex') return userLibraryIds.has(item.id);
    if (sourceTab === 'anilist') return userLibraryIds.has(String(item.id));
    if (sourceTab === 'tmdb') return userLibraryIds.has(`tmdb-${item.id}`);
    return userLibraryIds.has(item._id);
  };

  const currentData =
    source === 'local'
      ? localResults
      : source === 'mangadex'
      ? mdResults
      : source === 'tmdb'
      ? tmdbResults
      : alResults;

  const currentLoading =
    source === 'local'
      ? localLoading
      : source === 'mangadex'
      ? mdLoading
      : source === 'tmdb'
      ? tmdbLoading
      : alLoading;

  const totalCount =
    source === 'local'
      ? localTotal
      : source === 'mangadex'
      ? mdTotal
      : source === 'tmdb'
      ? tmdbTotal
      : alTotal;

  /**
   * Group items into Bento-Mosaic rows:
   * - Cycle starts with `spotlightColumns` Featured Wide Bento Cards (3-piece horizontal mosaic)
   * - Followed by 2 rows of `gridColumns` vertical 3-piece Bento Cards
   */
  const bentoRows = useMemo<BentoRow[]>(() => {
    const rows: BentoRow[] = [];
    let cursor = 0;
    let blockIndex = 0;

    while (cursor < currentData.length) {
      // 1. Spotlight row (1 wide hero card on mobile/tablet, 2 side-by-side on wide desktop)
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
  }, [currentData, source, spotlightColumns, gridColumns]);

  const extractCardMeta = (item: any) => {
    const isMD = source === 'mangadex';
    const isAL = source === 'anilist';
    const isTMDB = source === 'tmdb';

    const title = item.title || 'Untitled';
    const rawCover = isMD || isAL || isTMDB ? item.coverUrl : item.coverImage;
    const coverUri = rawCover ? api.resolveImageUrl(rawCover) : '';
    const author = item.author || (isMD || isAL || isTMDB ? '' : item.addedBy?.username) || '';
    const status = (isMD || isAL || isTMDB ? item.status : item.status || 'Ongoing') || 'Ongoing';
    const year = item.year;
    const tags: string[] = (isMD ? item.tags : item.genres) || [];
    const inLib = isInLibrary(item, source);
    const storyId = isMD || isAL || isTMDB ? item.id : item._id;
    const detailRoute = isTMDB
      ? `/story/${storyId}?source=tmdb&mediaType=${tmdbType}`
      : `/story/${storyId}?source=${source}`;

    const sourceLabel = isMD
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
    if (item.chrollomarkId) {
      const isAlreadyInSync = syncedIds.has(item.chrollomarkId) || item.alreadyInSync;
      const syncTone = isAlreadyInSync ? MatureTones.mineral : MatureTones.umber;
      return (
        <TouchableOpacity
          style={[
            styles.bentoActionSlice,
            compact && styles.bentoActionSliceCompact,
            {
              backgroundColor: isAlreadyInSync ? syncTone.base : syncTone.accent,
              borderColor: surface.borderStrong,
              borderBottomColor: syncTone.highlight,
            },
          ]}
          onPress={() => handleOpenSyncCheck(item)}
          activeOpacity={0.85}
          disabled={syncLoading}>
          {syncLoading ? (
            <ActivityIndicator size="small" color={syncTone.text} />
          ) : (
            <>
              <IconSymbol
                name={isAlreadyInSync ? 'checkmark.circle.fill' : 'arrow.triangle.2.circlepath'}
                size={13}
                color={syncTone.text}
              />
              <Text
                style={[styles.bentoActionText, { color: syncTone.text }]}
                numberOfLines={1}>
                {isAlreadyInSync ? 'SYNCED' : 'SYNC DATA'}
              </Text>
            </>
          )}
        </TouchableOpacity>
      );
    }

    return (
      <TouchableOpacity
        style={[
          styles.bentoActionSlice,
          compact && styles.bentoActionSliceCompact,
          inLib
            ? {
                backgroundColor: MatureTones.mineral.base,
                borderColor: MatureTones.mineral.accent,
                borderBottomColor: MatureTones.mineral.highlight,
              }
            : {
                backgroundColor: activeSourceTone.accent,
                borderColor: surface.borderStrong,
                borderBottomColor: activeSourceTone.highlight,
              },
        ]}
        onPress={() => !inLib && handleAddToLibrary(item, source)}
        disabled={inLib}
        activeOpacity={inLib ? 1 : 0.85}>
        <IconSymbol
          name={inLib ? 'checkmark.circle.fill' : 'plus'}
          size={13}
          color={inLib ? MatureTones.mineral.text : activeSourceTone.text}
        />
        <Text
          style={[
            styles.bentoActionText,
            { color: inLib ? MatureTones.mineral.text : activeSourceTone.text },
          ]}
          numberOfLines={1}>
          {inLib ? 'IN LIBRARY' : 'ADD TO LIBRARY'}
        </Text>
      </TouchableOpacity>
    );
  };

  /**
   * 3-Piece Horizontal Spotlight Bento Card (Zero Fade!)
   * Piece 1: Left Unobstructed Poster
   * Piece 2: Top-Right Editorial Info Compartment (Solid Mature Tone)
   * Piece 3: Bottom-Right Tactile Action Slice
   */
  const renderSpotlightTile = (item: any, globalIndex: number) => {
    const meta = extractCardMeta(item);
    const rankNum = String(globalIndex + 1).padStart(2, '0');

    return (
      <View key={`spot-tile-${globalIndex}`} style={styles.spotlightShell}>
        {/* PIECE 1: Left Poster Block (Pure Cover, Zero Fade) */}
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => router.push(meta.detailRoute as any)}
          style={[
            styles.spotlightPosterSlice,
            { backgroundColor: surface.blockElevated, borderColor: surface.border },
          ]}>
          {meta.coverUri ? (
            <Image source={{ uri: meta.coverUri }} style={StyleSheet.absoluteFill} contentFit="cover" />
          ) : (
            <View style={styles.coverEmpty}>
              <IconSymbol name="book.fill" size={30} color={surface.inkDim} />
            </View>
          )}
          {/* Solid Index Corner Block */}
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

        {/* RIGHT STACK: Piece 2 (Info) + Piece 3 (Action) */}
        <View style={styles.spotlightRightCol}>
          {/* PIECE 2: Editorial Info Compartment */}
          <TouchableOpacity
            activeOpacity={0.88}
            onPress={() => router.push(meta.detailRoute as any)}
            style={[
              styles.spotlightInfoSlice,
              {
                backgroundColor: isDark ? activeSourceTone.base : surface.block,
                borderColor: isDark ? activeSourceTone.accent : surface.border,
              },
            ]}>
            {/* Stepped Top Accent Bar */}
            <View style={[styles.steppedCrestBar, { backgroundColor: activeSourceTone.highlight }]} />

            <View style={styles.spotlightTagRow}>
              <View style={[styles.solidMicroTag, { backgroundColor: activeSourceTone.accent }]}>
                <Text style={[styles.solidMicroTagText, { color: activeSourceTone.text }]}>
                  {meta.sourceLabel}
                </Text>
              </View>
              <View style={[styles.solidMicroTag, { backgroundColor: meta.releaseTone.base, borderColor: meta.releaseTone.accent, borderWidth: 1 }]}>
                <View style={[styles.microSquareDot, { backgroundColor: meta.releaseTone.highlight }]} />
                <Text style={[styles.solidMicroTagText, { color: meta.releaseTone.text }]}>
                  {meta.status.toUpperCase()}
                </Text>
              </View>
              {meta.year ? (
                <Text style={[styles.spotlightYear, { color: isDark ? activeSourceTone.text : surface.inkMuted }]}>
                  {meta.year}
                </Text>
              ) : null}
            </View>

            <Text
              style={[styles.spotlightTitle, { color: isDark ? '#F4F5FA' : surface.ink }]}
              numberOfLines={2}>
              {meta.title}
            </Text>

            {meta.author ? (
              <Text
                style={[styles.spotlightAuthor, { color: isDark ? '#A3A7BA' : surface.inkMuted }]}
                numberOfLines={1}>
                {meta.author}
              </Text>
            ) : null}

            {item.description ? (
              <Text
                style={[styles.spotlightDesc, { color: isDark ? '#8B8FA3' : surface.inkMuted }]}
                numberOfLines={2}>
                {item.description}
              </Text>
            ) : null}

            {meta.tags.length > 0 && (
              <View style={styles.genreBlocksRow}>
                {meta.tags.slice(0, 3).map((tag: string) => (
                  <View
                    key={tag}
                    style={[
                      styles.solidGenreChip,
                      {
                        backgroundColor: isDark ? '#111119' : surface.blockElevated,
                        borderColor: isDark ? activeSourceTone.accent : surface.border,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.solidGenreChipText,
                        { color: isDark ? activeSourceTone.text : surface.inkMuted },
                      ]}
                      numberOfLines={1}>
                      {tag}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </TouchableOpacity>

          {/* PIECE 3: Bottom-Right Action Slice */}
          <View style={styles.spotlightActionWrap}>{renderCardActionSlice(item, meta.inLib)}</View>
        </View>
      </View>
    );
  };

  /**
   * 3-Piece Vertical Mosaic Card (Zero Fade!)
   * Piece 1: Pure Cover Block + Solid Corner Tags
   * Piece 2: Solid Stepped Info Block
   * Piece 3: Tactile Bottom Action Block
   */
  const renderGridTile = (item: any, globalIndex: number) => {
    const meta = extractCardMeta(item);

    return (
      <View key={`grid-tile-${globalIndex}`} style={styles.mosaicCardShell}>
        {/* PIECE 1: Unobstructed Cover Compartment */}
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => router.push(meta.detailRoute as any)}
          style={[
            styles.mosaicCoverSlice,
            { backgroundColor: surface.blockElevated, borderColor: surface.border },
          ]}>
          {meta.coverUri ? (
            <Image source={{ uri: meta.coverUri }} style={StyleSheet.absoluteFill} contentFit="cover" />
          ) : (
            <View style={styles.coverEmpty}>
              <IconSymbol name="book.fill" size={28} color={surface.inkDim} />
            </View>
          )}

          {/* Solid Top-Left Source Tag */}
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

          {/* Solid Top-Right Year or Maturity Tag */}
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

        {/* PIECE 2: Solid Info Compartment with Stepped Status Bar */}
        <TouchableOpacity
          activeOpacity={0.88}
          onPress={() => router.push(meta.detailRoute as any)}
          style={[
            styles.mosaicInfoSlice,
            { backgroundColor: surface.block, borderColor: surface.border },
          ]}>
          {/* Crisp Status Accent Strip at the cut seam */}
          <View style={[styles.mosaicStatusStrip, { backgroundColor: meta.releaseTone.highlight }]} />

          <View style={styles.mosaicMetaTop}>
            <View
              style={[
                styles.solidStatusChip,
                { backgroundColor: meta.releaseTone.base, borderColor: meta.releaseTone.accent },
              ]}>
              <Text style={[styles.solidStatusChipText, { color: meta.releaseTone.text }]}>
                {meta.status.toUpperCase()}
              </Text>
            </View>
            {meta.year && meta.ratingBadge ? (
              <Text style={[styles.mosaicYearInline, { color: surface.inkDim }]}>{meta.year}</Text>
            ) : null}
          </View>

          <Text style={[styles.mosaicTitle, { color: surface.ink }]} numberOfLines={2}>
            {meta.title}
          </Text>

          <Text style={[styles.mosaicAuthor, { color: surface.inkMuted }]} numberOfLines={1}>
            {meta.author || (meta.tags[0] ? meta.tags.slice(0, 2).join(' · ') : 'Catalog Entry')}
          </Text>

          {meta.tags.length > 0 && (
            <View style={styles.mosaicGenreRow}>
              {meta.tags.slice(0, 2).map((t: string) => (
                <View
                  key={t}
                  style={[
                    styles.mosaicGenreBlock,
                    { backgroundColor: surface.blockElevated, borderColor: surface.border },
                  ]}>
                  <Text style={[styles.mosaicGenreText, { color: surface.inkMuted }]} numberOfLines={1}>
                    {t}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </TouchableOpacity>

        {/* PIECE 3: Sliced Bottom Action Block */}
        {renderCardActionSlice(item, meta.inLib, true)}
      </View>
    );
  };

  const renderBentoRow = ({ item: row }: { item: BentoRow }) => {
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
        {source === 'tmdb' && tmdbMissingKey ? 'TMDB Credentials Required' : 'No Matching Entries'}
      </Text>
      <Text style={[styles.emptyText, { color: surface.inkMuted }]}>
        {source === 'tmdb' && tmdbMissingKey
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
    </View>
  );

  if (!isAuthenticated) {
    return (
      <SafeAreaView edges={['top', 'left', 'right']} style={[styles.container, { backgroundColor: surface.canvas }]}>
        <View style={styles.unauthWrapper}>
          <View style={[styles.unauthBentoTop, { backgroundColor: MatureTones.plum.base, borderColor: MatureTones.plum.accent }]}>
            <IconSymbol name="magnifyingglass" size={32} color={MatureTones.plum.highlight} />
            <Text style={styles.unauthEyebrow}>CHROLLOMARK DISCOVERY</Text>
            <Text style={styles.unauthTitle}>Sign In to Unlock the Multi-Source Catalog</Text>
            <Text style={styles.unauthSub}>
              Search and track Manga, Webtoons, Anime, Movies, and TV Series in one unified Bento workspace.
            </Text>
          </View>
          <View style={styles.unauthActionsRow}>
            <TouchableOpacity
              style={[styles.unauthActionLeft, { backgroundColor: MatureTones.plum.highlight }]}
              onPress={() => router.push('/auth/login')}>
              <Text style={styles.unauthActionPrimaryText}>SIGN IN</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.unauthActionRight, { backgroundColor: surface.block, borderColor: surface.border }]}
              onPress={() => router.push('/auth/register')}>
              <Text style={[styles.unauthActionSecondaryText, { color: surface.ink }]}>REGISTER</Text>
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.container, { backgroundColor: surface.canvas }]}>
      {/* ──── TOP CONTROL DECK BAND (Distinct Palette Zone: #312238 / #3c2944 / #4d4351) ──── */}
      <View
        style={[
          styles.topDeckZone,
          { backgroundColor: surface.deckSurface, borderBottomColor: surface.deckBorder },
        ]}>
        <View style={styles.deckOuterWrapper}>
          <View style={styles.deckShell}>
            {/* ROW 1: Title Block + Safe Browser Tile */}
            <View style={styles.deckTopRow}>
              <View
                style={[
                  styles.deckTitleCell,
                  { backgroundColor: surface.deckBlock, borderColor: surface.deckBorder },
                ]}>
                <View style={[styles.deckAccentBar, { backgroundColor: activeSourceTone.highlight }]} />
                <View style={styles.deckTitleContent}>
                  <View style={styles.deckEyebrowRow}>
                    <Text style={[styles.deckEyebrow, { color: surface.inkMuted }]}>
                      DISCOVERY // BENTO
                    </Text>
                    <View
                      style={[
                        styles.deckCountPill,
                        { backgroundColor: activeSourceTone.accent, borderColor: activeSourceTone.highlight },
                      ]}>
                      <Text style={[styles.deckCountText, { color: activeSourceTone.text }]}>
                        {totalCount.toLocaleString()} TITLES
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.deckMainTitle, { color: surface.ink }]}>Explore</Text>
                </View>
              </View>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => router.push('/navigator')}
                style={[
                  styles.deckBrowserCell,
                  {
                    backgroundColor: MatureTones.mineral.base,
                    borderColor: MatureTones.mineral.accent,
                    borderBottomColor: MatureTones.mineral.highlight,
                  },
                ]}>
                <IconSymbol name="shield.fill" size={18} color={MatureTones.mineral.highlight} />
                <Text style={[styles.deckBrowserLabel, { color: MatureTones.mineral.text }]}>
                  BROWSER
                </Text>
              </TouchableOpacity>
            </View>

            {/* ROW 2: 4-Piece Source Mosaic Selector */}
            <View style={styles.sourceMosaicRow}>
              {(
                [
                  { key: 'local' as SourceTab, label: 'CHROLLO', icon: 'books.vertical.fill' as const },
                  { key: 'mangadex' as SourceTab, label: 'MANGADEX', icon: 'book.fill' as const },
                  { key: 'anilist' as SourceTab, label: 'ANILIST', icon: 'sparkles' as const },
                  { key: 'tmdb' as SourceTab, label: 'MOVIES/TV', icon: 'play.circle.fill' as const },
                ] as const
              ).map(({ key, label, icon }) => {
                const isActive = source === key;
                const sTone = SourceTones[key];
                return (
                  <TouchableOpacity
                    key={key}
                    activeOpacity={0.85}
                    onPress={() => setSource(key)}
                    style={[
                      styles.sourceMosaicTile,
                      isActive
                        ? {
                            backgroundColor: sTone.highlight,
                            borderColor: sTone.text,
                            borderBottomWidth: 3,
                            borderBottomColor: sTone.base,
                          }
                        : {
                            backgroundColor: surface.deckBlockRecessed,
                            borderColor: surface.deckBorder,
                          },
                    ]}>
                    <IconSymbol
                      name={icon}
                      size={13}
                      color={isActive ? '#fff5ff' : surface.inkMuted}
                    />
                    <Text
                      style={[
                        styles.sourceMosaicText,
                        { color: isActive ? '#fff5ff' : surface.inkMuted },
                      ]}
                      numberOfLines={1}>
                      {label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* ROW 2.5: Sub-Mode Bento Strip for AniList (Manga/Anime) or TMDB (Movies/Series) */}
            {source === 'anilist' && (
              <View style={styles.subModeRow}>
                {(
                  [
                    { key: 'MANGA' as const, label: 'MANGA & MANHWA', icon: 'book.fill' as const, tone: MatureTones.slate },
                    { key: 'ANIME' as const, label: 'ANIME SERIES', icon: 'play.fill' as const, tone: MatureTones.umber },
                  ] as const
                ).map((m) => {
                  const active = alType === m.key;
                  return (
                    <TouchableOpacity
                      key={m.key}
                      activeOpacity={0.85}
                      onPress={() => setAlType(m.key)}
                      style={[
                        styles.subModeTile,
                        active
                          ? { backgroundColor: m.tone.accent, borderColor: m.tone.highlight }
                          : { backgroundColor: surface.deckBlockRecessed, borderColor: surface.deckBorder },
                      ]}>
                      <View
                        style={[
                          styles.microSquareDot,
                          { backgroundColor: active ? m.tone.highlight : surface.inkDim },
                        ]}
                      />
                      <IconSymbol name={m.icon} size={13} color={active ? m.tone.text : surface.inkMuted} />
                      <Text style={[styles.subModeText, { color: active ? m.tone.text : surface.inkMuted }]}>
                        {m.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            {source === 'tmdb' && (
              <View style={styles.subModeRow}>
                {(
                  [
                    { key: 'movie' as const, label: 'MOVIES', icon: 'play.fill' as const, tone: MatureTones.mineral },
                    { key: 'tv' as const, label: 'TV SERIES', icon: 'desktopcomputer' as const, tone: MatureTones.plum },
                  ] as const
                ).map((m) => {
                  const active = tmdbType === m.key;
                  return (
                    <TouchableOpacity
                      key={m.key}
                      activeOpacity={0.85}
                      onPress={() => setTmdbType(m.key)}
                      style={[
                        styles.subModeTile,
                        active
                          ? { backgroundColor: m.tone.accent, borderColor: m.tone.highlight }
                          : { backgroundColor: surface.deckBlockRecessed, borderColor: surface.deckBorder },
                      ]}>
                      <View
                        style={[
                          styles.microSquareDot,
                          { backgroundColor: active ? m.tone.highlight : surface.inkDim },
                        ]}
                      />
                      <IconSymbol name={m.icon} size={13} color={active ? m.tone.text : surface.inkMuted} />
                      <Text style={[styles.subModeText, { color: active ? m.tone.text : surface.inkMuted }]}>
                        {m.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            {/* ROW 3: Search Input Slice + Filter Matrix Trigger Slice */}
            <View style={styles.deckBottomRow}>
              <View
                style={[
                  styles.deckSearchSlice,
                  { backgroundColor: surface.deckBlockRecessed, borderColor: surface.deckBorder },
                ]}>
                <IconSymbol name="magnifyingglass" size={16} color={ surface.inkMuted } />
                <TextInput
                  style={[styles.deckSearchInput, { color: surface.ink }]}
                  placeholder={
                    source === 'mangadex'
                      ? 'Search MangaDex catalog...'
                      : source === 'anilist'
                      ? `Search AniList ${alType.toLowerCase()}...`
                      : source === 'tmdb'
                      ? `Search ${tmdbType === 'tv' ? 'TV series' : 'movies'}...`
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
                    style={[styles.clearQueryBtn, { backgroundColor: surface.deckBlock }]}
                    onPress={() => {
                      handleSearchChange('');
                      doSearch();
                    }}>
                    <IconSymbol name="xmark" size={12} color={surface.ink} />
                  </TouchableOpacity>
                )}
              </View>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => setShowFilters(!showFilters)}
                style={[
                  styles.deckFilterSlice,
                  showFilters || activeFilterCount > 0
                    ? {
                        backgroundColor: MatureTones.mineral.accent,
                        borderColor: MatureTones.mineral.highlight,
                        borderBottomColor: MatureTones.mineral.base,
                      }
                    : {
                        backgroundColor: surface.deckBlock,
                        borderColor: surface.deckBorder,
                        borderBottomColor: surface.borderStrong,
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
                  FILTERS
                </Text>
                {activeFilterCount > 0 && (
                  <View style={[styles.filterCountSquare, { backgroundColor: MatureTones.mineral.base }]}>
                    <Text style={[styles.filterCountSquareText, { color: MatureTones.mineral.text }]}>
                      {activeFilterCount}
                    </Text>
                  </View>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </View>

      {/* ──── RESULTS SECTION DIVIDER & COLLAPSIBLE FILTER MATRIX ──── */}
      <View style={styles.resultsTopWrapper}>
        <View style={styles.resultsSectionBar}>
          <View style={styles.resultsSectionLeft}>
            <View style={[styles.resultsSectionDot, { backgroundColor: activeSourceTone.highlight }]} />
            <Text style={[styles.resultsSectionLabel, { color: surface.inkMuted }]}>
              CATALOG FEED // {source.toUpperCase()}
            </Text>
          </View>
          <Text style={[styles.resultsSectionRight, { color: surface.inkDim }]}>
            BENTO MOSAIC VIEW
          </Text>
        </View>

        {/* ──── COLLAPSIBLE BENTO FILTER MATRIX ──── */}
        {showFilters && (
          <ScrollView
            style={styles.filterMatrixScroll}
            contentContainerStyle={styles.filterMatrixContent}
            showsVerticalScrollIndicator={false}>
            {/* Top Pair: Sort + Release Status */}
            <View style={[styles.filterBentoPair, isTablet && { flexDirection: 'row' }]}>
              {/* Block 01: Sort */}
              <View
                style={[
                  styles.filterBentoBlock,
                  isTablet && { flex: 1 },
                  { backgroundColor: surface.block, borderColor: surface.border },
                ]}>
                <View style={styles.filterBlockHeader}>
                  <Text style={[styles.filterBlockLabel, { color: surface.inkMuted }]}>
                    01 // SORT ORDER
                  </Text>
                  {activeFilterCount > 0 && (
                    <TouchableOpacity
                      style={[styles.resetSolidBtn, { backgroundColor: MatureTones.crimson.base, borderColor: MatureTones.crimson.accent }]}
                      onPress={resetFilters}>
                      <IconSymbol name="arrow.counterclockwise" size={11} color={MatureTones.crimson.highlight} />
                      <Text style={[styles.resetSolidBtnText, { color: MatureTones.crimson.text }]}>
                        RESET
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>

                <View style={styles.filterKeycapGrid}>
                  {ORDER_OPTIONS.map((opt) => {
                    const active = order === opt.value;
                    return (
                      <TouchableOpacity
                        key={opt.value}
                        onPress={() => setOrder(opt.value)}
                        style={[
                          styles.filterKeycap,
                          active
                            ? {
                                backgroundColor: activeSourceTone.accent,
                                borderColor: surface.borderStrong,
                                borderBottomColor: activeSourceTone.highlight,
                              }
                            : {
                                backgroundColor: surface.blockRecessed,
                                borderColor: surface.border,
                                borderBottomColor: surface.borderStrong,
                              },
                        ]}>
                        <IconSymbol
                          name={opt.icon}
                          size={12}
                          color={active ? activeSourceTone.text : surface.inkMuted}
                        />
                        <Text
                          style={[
                            styles.filterKeycapText,
                            { color: active ? activeSourceTone.text : surface.ink },
                          ]}>
                          {opt.label.toUpperCase()}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Block 02: Release Status */}
              <View
                style={[
                  styles.filterBentoBlock,
                  isTablet && { flex: 1 },
                  { backgroundColor: surface.block, borderColor: surface.border },
                ]}>
                <Text style={[styles.filterBlockLabel, { color: surface.inkMuted }]}>
                  02 // RELEASE STATUS
                </Text>
                <View style={styles.filterKeycapGrid}>
                  {STATUS_OPTIONS.map((opt) => {
                    const active = statusFilter === opt.value;
                    return (
                      <TouchableOpacity
                        key={opt.label}
                        onPress={() => setStatusFilter(opt.value)}
                        style={[
                          styles.filterKeycap,
                          active
                            ? {
                                backgroundColor: opt.tone.accent,
                                borderColor: surface.borderStrong,
                                borderBottomColor: opt.tone.highlight,
                              }
                            : {
                                backgroundColor: surface.blockRecessed,
                                borderColor: surface.border,
                                borderBottomColor: surface.borderStrong,
                              },
                        ]}>
                        <View
                          style={[
                            styles.microSquareDot,
                            { backgroundColor: opt.tone.highlight },
                          ]}
                        />
                        <Text
                          style={[
                            styles.filterKeycapText,
                            { color: active ? opt.tone.text : surface.ink },
                          ]}>
                          {opt.label.toUpperCase()}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            </View>

            {/* Block 03: Maturity */}
            <View
              style={[
                styles.filterBentoBlock,
                { backgroundColor: surface.block, borderColor: surface.border },
              ]}>
              <Text style={[styles.filterBlockLabel, { color: surface.inkMuted }]}>
                03 // CONTENT RATING
              </Text>
              <View style={styles.filterKeycapGrid}>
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
                        styles.filterKeycap,
                        { flex: 1 },
                        active
                          ? {
                              backgroundColor: opt.tone.accent,
                              borderColor: surface.borderStrong,
                              borderBottomColor: opt.tone.highlight,
                            }
                          : {
                              backgroundColor: surface.blockRecessed,
                              borderColor: surface.border,
                              borderBottomColor: surface.borderStrong,
                            },
                      ]}>
                      <View style={[styles.microSquareDot, { backgroundColor: opt.tone.highlight }]} />
                      <Text
                        style={[
                          styles.filterKeycapText,
                          { color: active ? opt.tone.text : surface.ink },
                        ]}>
                        {opt.label.toUpperCase()}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Block 04: Genres */}
            <View
              style={[
                styles.filterBentoBlock,
                { backgroundColor: surface.block, borderColor: surface.border },
              ]}>
              <Text style={[styles.filterBlockLabel, { color: surface.inkMuted }]}>
                04 // GENRES (STRICT MATCH)
              </Text>
              <View style={styles.filterKeycapGrid}>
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
                        styles.genreKeycap,
                        active
                          ? {
                              backgroundColor: activeSourceTone.accent,
                              borderColor: surface.borderStrong,
                            }
                          : {
                              backgroundColor: surface.blockRecessed,
                              borderColor: surface.border,
                            },
                      ]}>
                      <Text
                        style={[
                          styles.genreKeycapText,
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
        )}
      </View>

      {/* ──── BENTO-MOSAIC RESULTS FEED ──── */}
      {currentLoading && currentData.length === 0 ? (
        <View style={styles.loaderCenter}>
          <ActivityIndicator size="large" color={activeSourceTone.highlight} />
          <Text style={[styles.loaderLabel, { color: surface.inkMuted }]}>
            LOADING {source.toUpperCase()} CATALOG...
          </Text>
        </View>
      ) : (
        <FlatList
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
          ListFooterComponent={
            (source === 'local' && localPage < localTotalPages) ||
            (source === 'mangadex' && mdResults.length < mdTotal) ||
            (source === 'tmdb' && tmdbHasNextPage) ||
            (source === 'anilist' && alHasNextPage) ? (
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
        const isIdsMissing =
          (syncTarget.source === 'anilist' && !syncTarget.local.anilistId) ||
          (syncTarget.source === 'mangadex' && !syncTarget.local.mangadexId) ||
          (syncTarget.source === 'tmdb' && !syncTarget.local.tmdbId);

        const extChapters =
          syncTarget.source === 'mangadex'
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

      {/* ──── BENTO MATURE PRIVACY MODAL (Zero Fade) ──── */}
      {privacyTarget && (
        <View style={StyleSheet.absoluteFill}>
          <TouchableOpacity
            activeOpacity={1}
            style={styles.solidBackdrop}
            onPress={() => setPrivacyTarget(null)}
          />
          <View style={styles.modalCenter}>
            <View style={[styles.bentoModalShell, { backgroundColor: surface.canvas, borderColor: surface.borderStrong }]}>
              <View style={[styles.bentoModalTopSlice, { backgroundColor: MatureTones.crimson.base, borderColor: MatureTones.crimson.accent }]}>
                <IconSymbol name="exclamationmark.shield.fill" size={24} color={MatureTones.crimson.highlight} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.bentoModalEyebrow, { color: MatureTones.crimson.text }]}>
                    MATURE ENTRY // VISIBILITY
                  </Text>
                  <Text style={styles.bentoModalTitle}>Add Silently to Library?</Text>
                </View>
              </View>

              <View style={[styles.privacyBodySlice, { backgroundColor: surface.block, borderColor: surface.border }]}>
                <Text style={[styles.privacyDesc, { color: surface.inkMuted }]}>
                  "{privacyTarget.item.title}" is flagged as mature content. Choose whether this entry stays hidden from your public profile and friend feed.
                </Text>
              </View>

              <View style={styles.bentoModalFooterRow}>
                <TouchableOpacity
                  style={[styles.bentoModalSecondaryBtn, { backgroundColor: surface.block, borderColor: surface.border }]}
                  onPress={() => handleAddToLibrary(privacyTarget.item, privacyTarget.sourceTab, false)}>
                  <Text style={[styles.bentoModalSecondaryText, { color: surface.ink }]}>
                    PUBLIC
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.bentoModalPrimaryBtn, { backgroundColor: MatureTones.crimson.highlight }]}
                  onPress={() => handleAddToLibrary(privacyTarget.item, privacyTarget.sourceTab, true)}>
                  <IconSymbol name="lock.fill" size={13} color="#0B0B10" />
                  <Text style={styles.bentoModalPrimaryText}>ADD PRIVATELY</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },

  // ─── Control Deck (Sliced Header Assembly — Distinct Top Zone) ───
  topDeckZone: {
    borderBottomWidth: 1.5,
    paddingBottom: 12,
    paddingTop: 4,
  },
  deckOuterWrapper: {
    maxWidth: 1220,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: Spacing.md,
  },
  resultsTopWrapper: {
    maxWidth: 1220,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: Spacing.md,
    paddingTop: 10,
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
  deckShell: {
    gap: Bento.seam,
  },
  deckTopRow: {
    flexDirection: 'row',
    gap: Bento.seam,
  },
  deckTitleCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderTopLeftRadius: Bento.outerRadius,
    borderTopRightRadius: Bento.innerCut,
    borderBottomLeftRadius: Bento.innerCut,
    borderBottomRightRadius: Bento.innerCut,
    borderWidth: 1,
    overflow: 'hidden',
    minHeight: 62,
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
  deckBrowserCell: {
    width: 92,
    borderTopLeftRadius: Bento.innerCut,
    borderTopRightRadius: Bento.outerRadius,
    borderBottomLeftRadius: Bento.innerCut,
    borderBottomRightRadius: Bento.innerCut,
    borderWidth: 1,
    borderBottomWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 8,
  },
  deckBrowserLabel: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.8,
  },

  // Row 2: 4-Piece Source Mosaic
  sourceMosaicRow: {
    flexDirection: 'row',
    gap: Bento.microSeam,
  },
  sourceMosaicTile: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 40,
    borderRadius: Bento.innerCut,
    borderWidth: 1,
    paddingHorizontal: 6,
  },
  sourceMosaicText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
  },

  // Row 2.5: Sub-Mode Switcher
  subModeRow: {
    flexDirection: 'row',
    gap: Bento.seam,
  },
  subModeTile: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 36,
    borderRadius: Bento.innerCut,
    borderWidth: 1.5,
  },
  subModeText: {
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.7,
  },

  // Row 3: Search + Filter Trigger
  deckBottomRow: {
    flexDirection: 'row',
    gap: Bento.seam,
  },
  deckSearchSlice: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 46,
    paddingHorizontal: 14,
    borderTopLeftRadius: Bento.innerCut,
    borderTopRightRadius: Bento.innerCut,
    borderBottomLeftRadius: Bento.outerRadius,
    borderBottomRightRadius: Bento.innerCut,
    borderWidth: 1,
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
  deckFilterSlice: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 46,
    paddingHorizontal: 15,
    borderTopLeftRadius: Bento.innerCut,
    borderTopRightRadius: Bento.innerCut,
    borderBottomLeftRadius: Bento.innerCut,
    borderBottomRightRadius: Bento.outerRadius,
    borderWidth: 1,
    borderBottomWidth: 3,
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

  // ─── Filter Bento Matrix ───
  filterMatrixScroll: {
    marginTop: Bento.seam,
    maxHeight: 370,
  },
  filterMatrixContent: {
    gap: Bento.seam,
    paddingBottom: 4,
  },
  filterBentoPair: {
    gap: Bento.seam,
  },
  filterBentoBlock: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
  },
  filterBlockHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  filterBlockLabel: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 1.1,
  },
  resetSolidBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 5,
    borderWidth: 1,
  },
  resetSolidBtnText: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  filterKeycapGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  filterKeycap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: 7,
    borderWidth: 1,
    borderBottomWidth: 2.5,
    minWidth: '47%',
    flexGrow: 1,
  },
  filterKeycapText: {
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  genreKeycap: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 6,
    borderWidth: 1,
  },
  genreKeycapText: {
    fontSize: 11,
    fontWeight: '800',
  },

  // ─── Bento Results Feed ───
  bentoListContent: {
    maxWidth: 1220,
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

  // ─── Spotlight 3-Piece Horizontal Bento Tile ───
  spotlightShell: {
    flex: 1,
    flexDirection: 'row',
    minHeight: 184,
    gap: Bento.microSeam,
  },
  spotlightPosterSlice: {
    width: 124,
    borderTopLeftRadius: Bento.outerRadius,
    borderBottomLeftRadius: Bento.outerRadius,
    borderTopRightRadius: Bento.innerCut,
    borderBottomRightRadius: Bento.innerCut,
    borderWidth: 1,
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
    gap: Bento.microSeam,
  },
  spotlightInfoSlice: {
    flex: 1,
    borderTopLeftRadius: Bento.innerCut,
    borderBottomLeftRadius: Bento.innerCut,
    borderTopRightRadius: Bento.outerRadius,
    borderBottomRightRadius: Bento.innerCut,
    borderWidth: 1,
    padding: 13,
    paddingTop: 15,
    justifyContent: 'space-between',
    overflow: 'hidden',
    gap: 4,
  },
  steppedCrestBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 56,
    height: 3.5,
  },
  spotlightTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
  },
  solidMicroTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2.5,
    borderRadius: 4,
  },
  solidMicroTagText: {
    fontSize: 8.5,
    fontWeight: '900',
    letterSpacing: 0.5,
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
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: -0.4,
    lineHeight: 20,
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
  genreBlocksRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 2,
  },
  solidGenreChip: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
  },
  solidGenreChipText: {
    fontSize: 9,
    fontWeight: '800',
  },
  spotlightActionWrap: {
    // Bottom-right piece of the 3-piece spotlight bento
  },

  // ─── Standard 3-Piece Vertical Mosaic Card ───
  mosaicCardShell: {
    flex: 1,
    gap: Bento.microSeam,
  },
  mosaicCoverSlice: {
    width: '100%',
    height: 186,
    borderTopLeftRadius: Bento.cardRadius,
    borderTopRightRadius: Bento.cardRadius,
    borderBottomLeftRadius: Bento.innerCut,
    borderBottomRightRadius: Bento.innerCut,
    borderWidth: 1,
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
  mosaicInfoSlice: {
    flex: 1,
    borderRadius: Bento.innerCut,
    borderWidth: 1,
    padding: 10,
    paddingTop: 12,
    gap: 4,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  mosaicStatusStrip: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 38,
    height: 3,
  },
  mosaicMetaTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  solidStatusChip: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
  },
  solidStatusChipText: {
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  mosaicYearInline: {
    fontSize: 9.5,
    fontWeight: '800',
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
  mosaicGenreRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 2,
  },
  mosaicGenreBlock: {
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 3,
    borderWidth: 1,
    maxWidth: '48%',
  },
  mosaicGenreText: {
    fontSize: 8.5,
    fontWeight: '800',
  },

  // ─── Action Slice (Shared by Spotlight & Mosaic Cards) ───
  bentoActionSlice: {
    height: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderTopLeftRadius: Bento.innerCut,
    borderTopRightRadius: Bento.innerCut,
    borderBottomLeftRadius: Bento.innerCut,
    borderBottomRightRadius: Bento.outerRadius,
    borderWidth: 1,
    borderBottomWidth: 3,
    paddingHorizontal: 10,
  },
  bentoActionSliceCompact: {
    height: 34,
    borderBottomLeftRadius: Bento.cardRadius,
    borderBottomRightRadius: Bento.cardRadius,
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
