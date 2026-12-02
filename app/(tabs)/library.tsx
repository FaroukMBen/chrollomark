import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import {
  ActivityIndicator,
  FlatList,
  Modal,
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

import { AuthGateCard } from '@/components/ui/auth-gate-card';
import { DraggableRankedList, RankedItemData } from '@/components/ui/draggable-ranked-list';
import { FacetedMediaCard, facetStyles } from '@/components/ui/faceted-media-card';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { LibrarySkeleton } from '@/components/ui/library-skeleton';
import { Bento, getMatureTone, MatureTones, ReadingStatuses, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { api } from '@/services/api';
import { useAuth } from '@/store/AuthContext';

export default function LibraryScreen() {
  const { isAuthenticated } = useAuth();
  const colorScheme = useColorScheme();
  const isDark = (colorScheme ?? 'dark') === 'dark';
  const surface = isDark ? Bento.dark : Bento.light;
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isUltraWide = width >= 1380;
  const isWide = width >= 880;
  const isMedium = width >= 680;

  const [progress, setProgress] = useState<any[]>([]);
  const [collections, setCollections] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeSection, setActiveSection] = useState<'Stories' | 'Collections' | 'Ranked'>('Stories');
  const [renderedSection, setRenderedSection] = useState<'Stories' | 'Collections' | 'Ranked'>('Stories');
  const [isPendingTab, startTransition] = useTransition();
  const activeSectionRef = useRef(activeSection);
  activeSectionRef.current = activeSection;
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [mediaTypeFilter, setMediaTypeFilter] = useState<'All' | 'Manga' | 'Anime' | 'Movie' | 'Series'>('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid' | 'compact' | 'slim'>('list');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'az' | 'za'>('newest');
  const [isSearchVisible, setIsSearchVisible] = useState(false);
  const [isFiltersExpanded, setIsFiltersExpanded] = useState(false);
  const [librarySearchQuery, setLibrarySearchQuery] = useState('');
  const [showPrivateOnly, setShowPrivateOnly] = useState(false);
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [isRankModalVisible, setIsRankModalVisible] = useState(false);
  const [selectedProgressId, setSelectedProgressId] = useState<string | null>(null);
  const [rankInputText, setRankInputText] = useState('');
  const [savingRankId, setSavingRankId] = useState<string | null>(null);

  const [deckMode, setDeckMode] = useState<'base' | 'minimal' | 'micro'>('base');
  const lastScrollYRef = useRef(0);
  const scrollAccRef = useRef(0);

  const upperDeckAnim = useSharedValue(1);
  const mainDeckAnim = useSharedValue(1);
  const microDeckAnim = useSharedValue(0);

  useEffect(() => {
    const timing = { duration: 220, easing: Easing.out(Easing.cubic) };
    upperDeckAnim.value = withTiming(deckMode === 'base' ? 1 : 0, timing);
    mainDeckAnim.value = withTiming(deckMode === 'micro' ? 0 : 1, timing);
    microDeckAnim.value = withTiming(deckMode === 'micro' ? 1 : 0, timing);
  }, [deckMode, upperDeckAnim, mainDeckAnim, microDeckAnim]);

  const upperDeckStyle = useAnimatedStyle(() => ({
    maxHeight: upperDeckAnim.value * 115,
    opacity: upperDeckAnim.value,
    overflow: 'hidden',
  }));

  const mainDeckStyle = useAnimatedStyle(() => ({
    maxHeight: mainDeckAnim.value * 165,
    opacity: mainDeckAnim.value,
    overflow: 'hidden',
  }));

  const microDeckStyle = useAnimatedStyle(() => ({
    maxHeight: microDeckAnim.value * 38,
    opacity: microDeckAnim.value,
    overflow: 'hidden',
  }));

  const quickIncTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const quickIncSeqRef = useRef<Record<string, number>>({});

  useEffect(() => {
    return () => {
      Object.values(quickIncTimersRef.current).forEach(clearTimeout);
    };
  }, []);

  const handleQuickIncrement = useCallback((item: any) => {
    const itemId = item._id;
    const isMovie = item.story?.type === 'Movie';
    const isEpisodic = item.story?.type === 'Anime' || item.story?.type === 'Series';

    let targetChapter = item.currentChapter || 0;
    let targetSeason = item.currentSeason || 1;
    let targetRewatch = item.rewatchCount || 0;
    let targetStatus = item.status;

    setProgress((prev) =>
      prev.map((p) => {
        if (p._id !== itemId) return p;
        if (isMovie) {
          targetRewatch = (p.rewatchCount || 0) + 1;
          targetStatus = 'Completed';
          return { ...p, rewatchCount: targetRewatch, currentMinute: 0, status: targetStatus };
        }
        targetChapter = (p.currentChapter || 0) + 1;
        targetSeason = p.currentSeason || 1;
        if (isEpisodic && p.story?.totalChapters && targetChapter > p.story.totalChapters) {
          targetChapter = 1;
          targetSeason += 1;
        }
        if (p.status === 'Plan to Read') targetStatus = 'Reading';
        return { ...p, currentChapter: targetChapter, currentSeason: targetSeason, status: targetStatus };
      })
    );

    if (quickIncTimersRef.current[itemId]) {
      clearTimeout(quickIncTimersRef.current[itemId]);
    }
    const seq = (quickIncSeqRef.current[itemId] = (quickIncSeqRef.current[itemId] || 0) + 1);

    quickIncTimersRef.current[itemId] = setTimeout(async () => {
      try {
        const updated = await api.updateProgress({
          storyId: item.story?._id,
          ...(isMovie
            ? { rewatchCount: targetRewatch, currentMinute: 0, status: targetStatus }
            : { currentChapter: targetChapter, currentSeason: isEpisodic ? targetSeason : undefined, status: targetStatus }),
        });
        if (quickIncSeqRef.current[itemId] !== seq) return;
        setProgress((prev) => prev.map((p) => (p._id === itemId ? updated : p)));
      } catch (err) {
        console.log(err);
      }
    }, 220);
  }, []);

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

      if (isSearchVisible || isFiltersExpanded) {
        transitionDeckMode('base');
        return;
      }

      if (y <= 32) {
        scrollAccRef.current = 0;
        transitionDeckMode('base');
        return;
      }

      if (Math.abs(dy) < 1) return;

      if (dy * scrollAccRef.current < 0) {
        scrollAccRef.current = dy;
      } else {
        scrollAccRef.current += dy;
      }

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
    [isSearchVisible, isFiltersExpanded, deckMode, transitionDeckMode]
  );

  const numColumns =
    viewMode === 'list'
      ? isUltraWide
        ? 3
        : isWide
          ? 2
          : 1
      : viewMode === 'slim'
        ? 1
        : viewMode === 'grid'
          ? isUltraWide
            ? 6
            : isWide
              ? 5
              : isMedium
                ? 4
                : 2
          : isUltraWide
            ? 8
            : isWide
              ? 7
              : isMedium
                ? 5
                : 3;
  const contentContainerWidth = Math.min(width, 1560) - Spacing.md * 2;
  const cardWidth =
    numColumns > 1 ? Math.floor((contentContainerWidth - 10 * (numColumns - 1)) / numColumns) : undefined;
  const collColumns = isUltraWide ? 4 : isWide ? 3 : 2;
  const collCardWidth = Math.floor((contentContainerWidth - 10 * (collColumns - 1)) / collColumns);

  const loadData = useCallback(async () => {
    if (!isAuthenticated) {
      setIsLoading(false);
      return;
    }
    const requestSection = activeSection;
    try {
      if (requestSection === 'Collections') {
        const collectionsData = await api.getMyCollections();
        if (activeSectionRef.current !== requestSection) return;
        setCollections(collectionsData);
      } else {
        const params: any = {};
        if (requestSection === 'Ranked') params.sort = 'preferenceOrder';
        if (statusFilter !== 'All') params.status = statusFilter;
        if (mediaTypeFilter !== 'All') params.type = mediaTypeFilter;

        const [progressData, statsData] = await Promise.all([
          api.getMyProgress(Object.keys(params).length > 0 ? params : undefined),
          api.getProgressStats(),
        ]);
        if (activeSectionRef.current !== requestSection) return;

        setProgress(progressData);
        setStats(statsData);
      }
    } catch (error) {
      console.log('Error:', error);
    } finally {
      if (activeSectionRef.current === requestSection) {
        setIsLoading(false);
      }
    }
  }, [isAuthenticated, activeSection, statusFilter, mediaTypeFilter]);

  const handleSaveRank = async () => {
    if (!selectedProgressId) return;
    const newRank = parseInt(rankInputText, 10);
    if (isNaN(newRank) || newRank < 1 || newRank > progress.length) return;

    const index = progress.findIndex((p) => p._id === selectedProgressId);
    if (index === -1) return;

    const newProgress = [...progress];
    const [item] = newProgress.splice(index, 1);
    newProgress.splice(newRank - 1, 0, item);

    setProgress(newProgress);
    setIsRankModalVisible(false);
    setSelectedProgressId(null);
    setRankInputText('');

    try {
      await api.reorderProgress(newProgress.map((p) => p._id));
    } catch (err) {
      console.error('Failed to save progress order:', err);
      loadData();
    }
  };

  const handleToggleFavorite = async (storyId: string) => {
    try {
      const result = await api.toggleFavorite(storyId);
      setProgress((prev) =>
        prev.map((p) => (p.story?._id === storyId ? { ...p, isFavorite: result.isFavorite } : p))
      );
      setStats((prev: any) =>
        prev ? { ...prev, favorites: prev.favorites + (result.isFavorite ? 1 : -1) } : prev
      );
    } catch (err) {
      console.log('Error toggling favorite:', err);
    }
  };

  const handleMoveProgress = async (progressId: string, direction: 'up' | 'down' | 'top') => {
    const index = progress.findIndex((p) => p._id === progressId);
    if (index === -1) return;

    const newProgress = [...progress];
    if (direction === 'up' && index > 0) {
      [newProgress[index], newProgress[index - 1]] = [newProgress[index - 1], newProgress[index]];
    } else if (direction === 'down' && index < newProgress.length - 1) {
      [newProgress[index], newProgress[index + 1]] = [newProgress[index + 1], newProgress[index]];
    } else if (direction === 'top' && index > 0) {
      const [item] = newProgress.splice(index, 1);
      newProgress.unshift(item);
    } else {
      return;
    }

    setProgress(newProgress);
    try {
      await api.reorderProgress(newProgress.map((p) => p._id));
    } catch (err) {
      console.error('Failed to save progress order:', err);
      loadData();
    }
  };

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const sortedProgress = React.useMemo(() => {
    if (!progress) return [];
    let items = [...progress];

    if (librarySearchQuery.trim()) {
      const q = librarySearchQuery.toLowerCase();
      items = items.filter((p) => p.story?.title?.toLowerCase().includes(q));
    }
    if (mediaTypeFilter !== 'All') {
      items = items.filter((p) => p.story?.type === mediaTypeFilter);
    }
    if (showPrivateOnly) items = items.filter((p) => p.isPrivate === true);
    if (showFavoritesOnly) items = items.filter((p) => p.isFavorite === true);

    switch (sortBy) {
      case 'az':
        return items.sort((a, b) => (a.story?.title || '').localeCompare(b.story?.title || ''));
      case 'za':
        return items.sort((a, b) => (b.story?.title || '').localeCompare(a.story?.title || ''));
      case 'oldest':
        return items.reverse();
      case 'newest':
      default:
        return items;
    }
  }, [progress, sortBy, librarySearchQuery, mediaTypeFilter, showPrivateOnly, showFavoritesOnly]);

  const filteredCollections = React.useMemo(() => {
    if (!collections) return [];
    if (!librarySearchQuery.trim()) return collections;
    const q = librarySearchQuery.toLowerCase();
    return collections.filter((c) => c.name?.toLowerCase().includes(q));
  }, [collections, librarySearchQuery]);

  const toggleSort = () => {
    const options: Array<'newest' | 'oldest' | 'az' | 'za'> = ['newest', 'oldest', 'az', 'za'];
    setSortBy(options[(options.indexOf(sortBy) + 1) % options.length]);
  };

  const getSortIcon = () => {
    if (sortBy === 'az' || sortBy === 'za') return 'abc';
    if (sortBy === 'newest') return 'arrow.down';
    return 'arrow.up';
  };

  const handleStatusFilterToggle = (filter: string) => {
    if (statusFilter === filter) {
      if (filter === 'All') return;
      setStatusFilter('All');
    } else {
      setStatusFilter(filter);
    }
    setIsLoading(true);
  };

  const SECTION_TONES = {
    Stories: MatureTones.slate,
    Collections: MatureTones.umber,
    Ranked: MatureTones.crimson,
  } as const;

  const SECTION_ICONS = {
    Stories: 'books.vertical.fill',
    Collections: 'folder.fill',
    Ranked: 'list.bullet',
  } as const;

  const getStatusCount = (status: string) => {
    if (!stats) return 0;
    const countMap: Record<string, number> = {
      All: stats.totalStories || 0,
      Reading: stats.reading || 0,
      Completed: stats.completed || 0,
      'Plan to Read': stats.planToRead || 0,
      'On Hold': stats.onHold || 0,
      Dropped: stats.dropped || 0,
    };
    return countMap[status] ?? 0;
  };

  const renderCollectionCard = (coll: any) => {
    const accentColor = coll.color || MatureTones.umber.highlight;
    const storyCount = coll.stories?.length || 0;
    return (
      <TouchableOpacity
        key={coll._id}
        activeOpacity={0.88}
        onPress={() => router.push(`/collection/${coll._id}` as any)}
        style={[
          styles.brutalCollCard,
          { width: collCardWidth },
          { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab },
        ]}>
        {/* Cover Mosaic Cell */}
        <View style={[styles.collPreviewCell, { backgroundColor: surface.blockRecessed, borderBottomColor: surface.border }]}>
          {storyCount > 0 ? (
            <View style={styles.previewGrid}>
              {coll.stories.slice(0, 4).map((story: any, idx: number) => (
                <Image
                  key={story._id || idx}
                  source={{ uri: api.resolveImageUrl(story.coverImage) }}
                  style={[
                    styles.previewImg,
                    { borderColor: surface.border },
                    storyCount === 1 && styles.previewImgFull,
                    storyCount === 2 && styles.previewImgHalf,
                    storyCount === 3 && idx === 0 && styles.previewImgHalfHeight,
                  ]}
                  contentFit="cover"
                />
              ))}
              {storyCount > 4 && (
                <View style={styles.previewMoreOverlay}>
                  <Text style={styles.previewMoreText}>+{storyCount - 4}</Text>
                </View>
              )}
            </View>
          ) : (
            <View style={styles.previewEmpty}>
              <IconSymbol name="folder.fill" size={32} color={accentColor} />
            </View>
          )}

          {/* Visibility Pill */}
          <View style={[styles.collVisPill, { backgroundColor: surface.block, borderColor: surface.border }]}>
            <IconSymbol name={coll.isPublic ? 'globe' : 'lock.fill'} size={10} color={accentColor} />
            <Text style={[styles.collVisText, { color: surface.ink }]}>
              {coll.isPublic ? 'PUBLIC' : 'PRIVATE'}
            </Text>
          </View>
        </View>

        {/* Accent Color Strip */}
        <View style={[styles.collAccentBar, { backgroundColor: accentColor, borderBottomColor: surface.border }]} />

        {/* Info Cell */}
        <View style={styles.collInfoCell}>
          <Text style={[styles.collName, { color: surface.ink }]} numberOfLines={1}>
            {coll.name}
          </Text>
          {coll.description ? (
            <Text style={[styles.collDesc, { color: surface.inkMuted }]} numberOfLines={1}>
              {coll.description}
            </Text>
          ) : (
            <Text style={[styles.collDesc, { color: surface.inkDim }]} numberOfLines={1}>
              Curated collection
            </Text>
          )}
        </View>

        {/* Flush 2-cell Footer */}
        <View style={[styles.collFooterRow, { borderTopColor: surface.border }]}>
          <View style={[styles.collCountCell, { borderRightColor: surface.border }]}>
            <Text style={[styles.collCount, { color: surface.inkMuted }]}>
              {storyCount} {storyCount === 1 ? 'title' : 'titles'}
            </Text>
          </View>
          <View style={[styles.collOpenCell, { backgroundColor: surface.blockElevated }]}>
            <Text style={[styles.collOpenText, { color: surface.ink }]}>Open</Text>
            <IconSymbol name="arrow.right" size={11} color={accentColor} />
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const renderStoryItem = (item: any) => {
    const itemKey = `${viewMode}-${item._id}`;
    const tone = getMatureTone(item.status);
    const isMovie = item.story?.type === 'Movie';
    const isBook = item.story?.type === 'Book';
    const isMovieWatched = isMovie && (item.rewatchCount || 0) > 0;
    const isCompleted = item.status === 'Completed' || isMovieWatched;
    const hideCompletedProgress = isCompleted && !isMovie;
    const isEpisodic = item.story?.type === 'Anime' || item.story?.type === 'Series';
    const listProgressLabel = isMovie
      ? item.rewatchCount > 0
        ? `Watched ×${item.rewatchCount}`
        : item.currentMinute > 0
          ? `Paused ${item.currentMinute}m`
          : 'Unwatched'
      : isEpisodic
        ? `S${item.currentSeason || 1} E${item.currentChapter}`
        : isBook
          ? `Pg. ${item.currentChapter}`
          : `Ch. ${item.currentChapter}`;
    const gridProgressLabel = isMovie
      ? item.rewatchCount > 0
        ? `SEEN ×${item.rewatchCount}`
        : item.currentMinute > 0
          ? `${item.currentMinute} MIN`
          : 'UNSEEN'
      : isEpisodic
        ? `S${item.currentSeason || 1} E${item.currentChapter}`
        : isBook
          ? `PG.${item.currentChapter}`
          : `CH.${item.currentChapter}`;
    const gridPlusLabel = isMovie
      ? isMovieWatched
        ? `WATCHED · +1`
        : 'MARK WATCHED'
      : isEpisodic
        ? '+1 EP'
        : isBook
          ? '+1 PG'
          : '+1 CH';
    const movieActionBg = isMovieWatched ? MatureTones.mineral.highlight : MatureTones.plum.highlight;

    // 4th Mode: 1-per-line Flush Soft-Brutalist Ledger Row
    if (viewMode === 'slim') {
      return (
        <View
          key={itemKey}
          style={[
            styles.slimBrutalRow,
            {
              backgroundColor: surface.block,
              borderColor: surface.border,
              shadowColor: surface.cardSlab,
            },
          ]}>
          {/* Cell 1-4: Clickable Cover + Title + Status + Progress */}
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => router.push(`/story/${item.story?._id}` as any)}
            style={styles.slimMainTouch}>
            <View style={[styles.slimThumbBox, { backgroundColor: surface.blockRecessed, borderRightColor: surface.border }]}>
              {item.story?.coverImage ? (
                <Image
                  source={{ uri: api.resolveImageUrl(item.story.coverImage) }}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                />
              ) : (
                <IconSymbol name="book.fill" size={14} color={surface.inkDim} />
              )}
            </View>

            <View style={styles.slimTitleCol}>
              <Text style={[styles.slimTitleText, { color: surface.ink }]} numberOfLines={1}>
                {item.story?.title}
              </Text>
              <Text style={[styles.slimSubText, { color: surface.inkMuted }]} numberOfLines={1}>
                {item.story?.author
                  ? `${item.story.author} · ${item.story?.type || 'Story'}`
                  : item.story?.type || 'Story'}
              </Text>
            </View>

            {isWide && (
              <View style={[styles.slimStatusCell, { backgroundColor: tone.base, borderLeftColor: surface.border }]}>
                <View style={[styles.slimStatusDot, { backgroundColor: tone.highlight }]} />
                <Text style={[styles.slimStatusText, { color: tone.text }]} numberOfLines={1}>
                  {item.status.toUpperCase()}
                </Text>
              </View>
            )}

            {!hideCompletedProgress && (
              <View style={[styles.slimProgressCell, { backgroundColor: surface.blockRecessed, borderLeftColor: surface.border }]}>
                <Text style={[styles.slimProgressText, { color: surface.ink }]} numberOfLines={1}>
                  {listProgressLabel}
                </Text>
              </View>
            )}
          </TouchableOpacity>

          {/* Cell 5: Favorite Toggle */}
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => handleToggleFavorite(item.story?._id)}
            style={[
              styles.slimFavCell,
              {
                backgroundColor: item.isFavorite ? 'rgba(200, 90, 106, 0.14)' : surface.block,
                borderLeftColor: surface.border,
              },
            ]}>
            <IconSymbol
              name={item.isFavorite ? 'heart.fill' : 'heart'}
              size={14}
              color={item.isFavorite ? '#FF5C77' : surface.inkMuted}
            />
          </TouchableOpacity>

          {/* Cell 6: Quick +1 / Watch Cell */}
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => handleQuickIncrement(item)}
            style={[
              styles.slimPlusCell,
              {
                backgroundColor: surface.blockElevated,
                borderLeftColor: surface.border,
              },
            ]}>
            <IconSymbol
              name={isMovie ? (isMovieWatched ? 'checkmark.circle.fill' : 'play.fill') : 'plus'}
              size={15}
              color={isMovie ? movieActionBg : tone.highlight}
            />
          </TouchableOpacity>
        </View>
      );
    }

    if (viewMode === 'list') {
      return (
        <FacetedMediaCard
          key={itemKey}
          style={cardWidth ? { width: cardWidth } : undefined}
          coverUri={item.story?.coverImage ? api.resolveImageUrl(item.story.coverImage) : undefined}
          tone={tone}
          onPress={() => router.push(`/story/${item.story?._id}` as any)}
          rightRail={
            <View style={styles.cardActionRail}>
              <TouchableOpacity
                activeOpacity={0.8}
                style={[
                  styles.cardHeartCell,
                  {
                    backgroundColor: item.isFavorite ? 'rgba(200, 90, 106, 0.18)' : 'rgba(255, 255, 255, 0.05)',
                    borderBottomColor: tone.accent,
                  },
                ]}
                onPress={(e) => {
                  e.stopPropagation();
                  handleToggleFavorite(item.story?._id);
                }}>
                <IconSymbol
                  name={item.isFavorite ? 'heart.fill' : 'heart'}
                  size={15}
                  color={item.isFavorite ? '#FF5C77' : tone.text}
                />
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.85}
                style={[styles.cardPlusCell, { backgroundColor: isMovie ? movieActionBg : tone.highlight }]}
                onPress={(e) => {
                  e.stopPropagation();
                  handleQuickIncrement(item);
                }}>
                <IconSymbol
                  name={isMovie ? (isMovieWatched ? 'checkmark.circle.fill' : 'play.fill') : 'plus'}
                  size={18}
                  color="#fff5ff"
                />
              </TouchableOpacity>
            </View>
          }>
          <View style={facetStyles.info}>
            <Text style={facetStyles.title} numberOfLines={1}>
              {item.story?.title}
            </Text>
            <Text style={facetStyles.author} numberOfLines={1}>
              {item.story?.author || item.story?.type || 'Story'}
            </Text>
            <View style={facetStyles.meta}>
              <View style={[facetStyles.statusPill, { backgroundColor: tone.accent }]}>
                <View style={[facetStyles.statusDot, { backgroundColor: tone.highlight }]} />
                <Text style={[facetStyles.statusText, { color: tone.text }]} numberOfLines={1}>
                  {item.status.toUpperCase()}
                </Text>
              </View>
              {item.isPrivate && (
                <View style={[facetStyles.statusPill, { backgroundColor: tone.accent }]}>
                  <IconSymbol name="lock.fill" size={9} color={tone.text} />
                </View>
              )}
              {!hideCompletedProgress && (
                <Text style={facetStyles.chapter} numberOfLines={1}>
                  {listProgressLabel}
                </Text>
              )}
            </View>
          </View>
        </FacetedMediaCard>
      );
    }

    if (viewMode === 'grid') {
      return (
        <View
          key={itemKey}
          style={[
            styles.brutalGridCard,
            cardWidth ? { width: cardWidth } : undefined,
            {
              backgroundColor: surface.block,
              borderColor: surface.border,
              shadowColor: surface.cardSlab,
            },
          ]}>
          {/* Cell 1: Cover */}
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={() => router.push(`/story/${item.story?._id}` as any)}
            style={[styles.brutalGridCover, { backgroundColor: surface.blockRecessed, borderBottomColor: surface.border }]}>
            {item.story?.coverImage ? (
              <Image
                source={{ uri: api.resolveImageUrl(item.story.coverImage) }}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
              />
            ) : (
              <View style={styles.centerEmpty}>
                <IconSymbol name="book.fill" size={28} color={surface.inkDim} />
              </View>
            )}
            <TouchableOpacity
              style={[styles.gridFavTag, { backgroundColor: tone.base, borderColor: surface.cardSlab }]}
              onPress={() => handleToggleFavorite(item.story?._id)}>
              <IconSymbol
                name={item.isFavorite ? 'heart.fill' : 'heart'}
                size={11}
                color={item.isFavorite ? '#ff4b7b' : '#fff5ff'}
              />
            </TouchableOpacity>
          </TouchableOpacity>

          {/* Cell 2: Split Status & Chapter */}
          <View style={[styles.brutalSplitStrip, { borderBottomColor: surface.border }]}>
            <View
              style={[
                styles.splitCellLeft,
                {
                  backgroundColor: tone.base,
                  borderRightColor: surface.border,
                  borderRightWidth: hideCompletedProgress ? 0 : 1.5,
                },
              ]}>
              <Text
                style={[styles.splitCellText, { color: tone.text }]}
                numberOfLines={1}>
                {item.status.toUpperCase()}
              </Text>
            </View>
            {!hideCompletedProgress && (
              <View style={[styles.splitCellRight, { backgroundColor: surface.blockElevated }]}>
                <Text style={[styles.splitCellText, { color: surface.inkMuted }]} numberOfLines={1}>
                  {gridProgressLabel}
                </Text>
              </View>
            )}
          </View>

          {/* Cell 3: Title */}
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={() => router.push(`/story/${item.story?._id}` as any)}
            style={styles.brutalGridBody}>
            <Text style={[styles.gridTitle, { color: surface.ink }]} numberOfLines={2}>
              {item.story?.title}
            </Text>
          </TouchableOpacity>

          {/* Cell 4: +1 / Watch Action */}
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => handleQuickIncrement(item)}
            style={[
              styles.gridPlusCell,
              { backgroundColor: surface.blockElevated, borderTopColor: surface.border },
            ]}>
            <IconSymbol
              name={isMovie ? (isMovieWatched ? 'checkmark.circle.fill' : 'play.fill') : 'plus'}
              size={13}
              color={isMovie ? movieActionBg : tone.highlight}
            />
            <Text style={[styles.gridPlusText, { color: surface.ink }]}>{gridPlusLabel}</Text>
          </TouchableOpacity>
        </View>
      );
    }

    // Compact Mode (Clean Flush Poster Tiles)
    return (
      <TouchableOpacity
        key={itemKey}
        activeOpacity={0.85}
        onPress={() => router.push(`/story/${item.story?._id}` as any)}
        style={[
          styles.compactBrutalCard,
          cardWidth ? { width: cardWidth } : undefined,
          {
            backgroundColor: surface.block,
            borderColor: surface.border,
            shadowColor: surface.cardSlab,
          },
        ]}>
        <View style={[styles.compactCoverCell, { backgroundColor: surface.blockRecessed, borderBottomColor: surface.border }]}>
          {item.story?.coverImage ? (
            <Image
              source={{ uri: api.resolveImageUrl(item.story.coverImage) }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
            />
          ) : (
            <View style={styles.centerEmpty}>
              <IconSymbol name="book.fill" size={20} color={surface.inkDim} />
            </View>
          )}
        </View>
        <View style={styles.compactBody}>
          <Text style={[styles.compactTitle, { color: surface.ink }]} numberOfLines={1}>
            {item.story?.title}
          </Text>
          {!hideCompletedProgress && (
            <Text style={[styles.compactSubText, { color: surface.inkMuted }]} numberOfLines={1}>
              {gridProgressLabel}
            </Text>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  const handleReorderRanked = useCallback(
    async (fromIndex: number, toIndex: number) => {
      const next = [...progress];
      const [moved] = next.splice(fromIndex, 1);
      if (!moved) return;
      next.splice(toIndex, 0, moved);
      setProgress(next);
      setSavingRankId(moved._id);
      const minPulse = new Promise((resolve) => setTimeout(resolve, 650));
      try {
        await Promise.all([api.reorderProgress(next.map((p: any) => p._id)), minPulse]);
      } catch (err) {
        console.error('Failed to save progress order:', err);
        loadData();
      } finally {
        setSavingRankId(null);
      }
    },
    [progress, loadData]
  );

  const rankedItems: RankedItemData[] = React.useMemo(
    () =>
      progress.map((item, index) => {
        const tone = getMatureTone(item.status);
        const isMovie = item.story?.type === 'Movie';
        const isEpisodic = item.story?.type === 'Anime' || item.story?.type === 'Series';
        const progressLabel = isMovie
          ? item.rewatchCount > 0
            ? `Watched ×${item.rewatchCount}`
            : item.currentMinute > 0
              ? `Paused ${item.currentMinute}m`
              : 'Unwatched'
          : isEpisodic
            ? `S${item.currentSeason || 1} E${item.currentChapter}`
            : `Ch. ${item.currentChapter}`;
        return {
          id: item._id,
          title: item.story?.title || 'Untitled',
          subtitle: `${item.status} · ${progressLabel}`,
          coverUri: item.story?.coverImage ? api.resolveImageUrl(item.story.coverImage) : undefined,
          tone,
          onPressStory: () => router.push(`/story/${item.story?._id}` as any),
          onPressRank: () => {
            setSelectedProgressId(item._id);
            setRankInputText((index + 1).toString());
            setIsRankModalVisible(true);
          },
          onMove: (dir) => handleMoveProgress(item._id, dir),
        };
      }),
    [progress]
  );

  const renderEmptyState = (type: 'Stories' | 'Collections') => {
    const isSearch = librarySearchQuery.trim().length > 0;
    const isPrivateEmpty = type === 'Stories' && showPrivateOnly && !isSearch;

    const title =
      type === 'Collections'
        ? isSearch
          ? 'No results found'
          : 'No collections yet'
        : isPrivateEmpty
        ? 'No private media registered'
        : isSearch
        ? 'No results found'
        : statusFilter === 'All'
        ? 'Library is empty'
        : `No titles in "${statusFilter}"`;

    const subtitle =
      type === 'Collections'
        ? isSearch
          ? `No collection matches "${librarySearchQuery}"`
          : 'Create collections to organize your stories'
        : isPrivateEmpty
        ? 'Private mode hides selected titles from your public profile, friends’ activity feeds, and standard library views. Open any story and mark it as Private to keep it visible only to you here.'
        : isSearch
        ? `No stories match "${librarySearchQuery}"`
        : statusFilter === 'All'
        ? 'Start by exploring and adding stories'
        : `You don't have any stories with "${statusFilter}" status`;

    return (
      <View
        style={[
          styles.emptyBrutalCard,
          { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab },
        ]}>
        <IconSymbol
          name={isPrivateEmpty ? 'lock.fill' : type === 'Collections' ? 'folder.fill' : 'books.vertical.fill'}
          size={34}
          color={isPrivateEmpty ? MatureTones.umber.highlight : surface.inkDim}
        />
        <Text style={[styles.emptyTitle, { color: surface.ink }]}>{title}</Text>
        <Text style={[styles.emptyText, { color: surface.inkMuted }]}>{subtitle}</Text>
        {isPrivateEmpty && (
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => setShowPrivateOnly(false)}
            style={[styles.emptyActionBtn, { backgroundColor: MatureTones.umber.base, borderColor: surface.border }]}>
            <IconSymbol name="eye.fill" size={14} color={MatureTones.umber.highlight} />
            <Text style={[styles.emptyActionText, { color: MatureTones.umber.text }]}>Back to all stories</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  const activeTone = SECTION_TONES[activeSection];
  const visibleCount =
    activeSection === 'Collections'
      ? filteredCollections.length
      : activeSection === 'Ranked'
      ? progress.length
      : sortedProgress.length;

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.container, { backgroundColor: surface.canvas }]}>
      {/* ──── SOFT-BRUTALIST 3-STATE RETRACTABLE LIBRARY DECK ──── */}
      <View style={[styles.headerOuterWrapper, deckMode === 'micro' && styles.headerOuterMicro]}>
        {/* STATE 3: Micro Flush Dock Strip */}
        <Animated.View style={microDeckStyle} pointerEvents={deckMode === 'micro' ? 'auto' : 'none'}>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => transitionDeckMode('base')}
            style={[
              styles.microFlushBar,
              {
                backgroundColor: surface.deckSurface,
                borderColor: surface.border,
                shadowColor: surface.cardSlab,
              },
            ]}>
            <View
              style={[
                styles.microSectionCell,
                {
                  backgroundColor: activeTone.accent,
                  borderRightColor: surface.border,
                  borderBottomWidth: 2,
                  borderBottomColor: activeTone.highlight,
                },
              ]}>
              <IconSymbol name={SECTION_ICONS[activeSection] as any} size={11} color={activeTone.highlight} />
              <Text style={[styles.microSectionText, { color: activeTone.text }]}>
                {activeSection.toUpperCase()}
              </Text>
            </View>

            <View style={styles.microCenterCell}>
              <Text style={[styles.microPeekText, { color: surface.inkMuted }]} numberOfLines={1}>
                {librarySearchQuery.trim()
                  ? `"${librarySearchQuery.trim()}"`
                  : showPrivateOnly
                    ? `PRIVATE · ${visibleCount}`
                    : `${visibleCount} TITLES`}
              </Text>
            </View>

            <View
              style={[
                styles.microExpandCell,
                {
                  backgroundColor: surface.blockElevated,
                  borderLeftColor: surface.border,
                },
              ]}>
              <IconSymbol name="chevron.down" size={12} color={surface.inkMuted} />
            </View>
          </TouchableOpacity>
        </Animated.View>

        {/* STATES 1 & 2: Base & Minimalistic Deck */}
        <Animated.View style={mainDeckStyle} pointerEvents={deckMode === 'micro' ? 'none' : 'auto'}>
        <View
          style={[
            styles.brutalHeaderBox,
            deckMode === 'minimal' && styles.brutalHeaderMinimal,
            { backgroundColor: surface.deckSurface, borderColor: surface.border, shadowColor: surface.cardSlab },
          ]}>
          <Animated.View style={upperDeckStyle} pointerEvents={deckMode === 'base' ? 'auto' : 'none'}>
          {/* Band 1: Title + Quick Icon Cells (or Search Well) */}
          <View style={[styles.brutalHeaderBand, { borderBottomColor: surface.border }]}>
            {isSearchVisible ? (
              <View style={[styles.searchBandInner, { backgroundColor: surface.deckBlockRecessed }]}>
                <IconSymbol name="magnifyingglass" size={16} color={surface.inkMuted} />
                <TextInput
                  style={[styles.searchInput, { color: surface.ink }]}
                  placeholder="Search in library..."
                  placeholderTextColor={surface.inkDim}
                  value={librarySearchQuery}
                  onChangeText={setLibrarySearchQuery}
                  autoFocus
                />
                <TouchableOpacity
                  onPress={() => {
                    setIsSearchVisible(false);
                    setLibrarySearchQuery('');
                  }}>
                  <IconSymbol name="xmark" size={16} color={surface.ink} />
                </TouchableOpacity>
              </View>
            ) : (
              <>
                <View style={[styles.headerTitleCell, { borderRightColor: surface.border }]}>
                  <Text style={[styles.title, { color: surface.ink }]}>My Library</Text>
                  <View style={[styles.countTag, { backgroundColor: activeTone.base, borderColor: surface.border }]}>
                    <Text style={[styles.countTagText, { color: activeTone.text }]}>{visibleCount}</Text>
                  </View>
                </View>

                <TouchableOpacity
                  style={[
                    styles.headerIconCell,
                    { borderRightColor: surface.border },
                    showPrivateOnly && { backgroundColor: MatureTones.umber.base },
                  ]}
                  onPress={() => {
                    if (activeSection !== 'Stories') {
                      setShowPrivateOnly(true);
                      setActiveSection('Stories');
                      startTransition(() => setRenderedSection('Stories'));
                    } else {
                      setShowPrivateOnly(!showPrivateOnly);
                    }
                  }}>
                  <IconSymbol
                    name={showPrivateOnly ? 'eye.slash.fill' : 'eye.fill'}
                    size={18}
                    color={showPrivateOnly ? MatureTones.umber.highlight : surface.inkMuted}
                  />
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.headerIconCell, { borderRightColor: surface.border }]}
                  onPress={() => (isAuthenticated ? router.push('/user/stats') : router.push('/auth/login'))}>
                  <IconSymbol name="chart.bar.fill" size={18} color={MatureTones.plum.highlight} />
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.headerIconCell}
                  onPress={() => setIsSearchVisible(true)}>
                  <IconSymbol name="magnifyingglass" size={18} color={surface.ink} />
                </TouchableOpacity>
              </>
            )}
          </View>

          {/* Band 2: 3 Flush Section Tabs */}
          <View style={[styles.sectionTabsBand, activeSection === 'Stories' && { borderBottomWidth: 1.5, borderBottomColor: surface.border }]}>
            {(['Stories', 'Collections', 'Ranked'] as const).map((section, idx) => {
              const isActive = activeSection === section;
              const sTone = SECTION_TONES[section];
              const activeTextColor = sTone.highlight === '#ffc64d' ? '#141218' : '#fff5ff';
              return (
                <TouchableOpacity
                  key={section}
                  activeOpacity={0.85}
                  onPress={() => {
                    if (section === activeSection) return;
                    transitionDeckMode('base');
                    setActiveSection(section);
                    startTransition(() => {
                      setRenderedSection(section);
                    });
                  }}
                  style={[
                    styles.sectionTabCell,
                    idx < 2 && { borderRightWidth: 1.5, borderRightColor: surface.border },
                    isActive ? { backgroundColor: sTone.highlight } : { backgroundColor: surface.deckSurface },
                  ]}>
                  <IconSymbol
                    name={SECTION_ICONS[section] as any}
                    size={14}
                    color={isActive ? activeTextColor : surface.inkMuted}
                  />
                  <Text style={[styles.sectionTabText, { color: isActive ? activeTextColor : surface.inkMuted }]}>
                    {section}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          </Animated.View>

          {/* Band 3: Flush Toolbar (Base on Stories, or Compact Minimalistic Bar) */}
          {(activeSection === 'Stories' || deckMode === 'minimal') && (
            <View style={styles.toolbarBand}>
              {deckMode === 'minimal' && (
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => transitionDeckMode('base')}
                  style={[
                    styles.minimalSectionCell,
                    {
                      backgroundColor: activeTone.accent,
                      borderRightColor: surface.border,
                      borderBottomWidth: 2.5,
                      borderBottomColor: activeTone.highlight,
                    },
                  ]}>
                  <IconSymbol name={SECTION_ICONS[activeSection] as any} size={12} color={activeTone.highlight} />
                  <Text style={[styles.minimalSectionText, { color: activeTone.text }]}>
                    {activeSection.toUpperCase()}
                  </Text>
                  <IconSymbol name="chevron.down" size={11} color={activeTone.text} />
                </TouchableOpacity>
              )}

              {activeSection === 'Stories' ? (
                <>
                  <TouchableOpacity
                    style={[
                      styles.toolbarBtnCell,
                      { borderRightColor: surface.border },
                      isFiltersExpanded && { backgroundColor: MatureTones.slate.base },
                    ]}
                    onPress={() => setIsFiltersExpanded(!isFiltersExpanded)}>
                    <IconSymbol
                      name="line.3.horizontal.decrease"
                      size={13}
                      color={isFiltersExpanded ? MatureTones.slate.highlight : surface.ink}
                    />
                    <Text
                      style={[styles.toolbarBtnText, { color: isFiltersExpanded ? MatureTones.slate.text : surface.ink }]}
                      numberOfLines={1}>
                      Filters
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.toolbarIconCell,
                      deckMode === 'minimal' && !isWide && styles.toolbarIconCellCompact,
                      { borderRightColor: surface.border },
                      showFavoritesOnly && { backgroundColor: MatureTones.crimson.base },
                    ]}
                    onPress={() => setShowFavoritesOnly(!showFavoritesOnly)}>
                    <IconSymbol
                      name={showFavoritesOnly ? 'heart.fill' : 'heart'}
                      size={14}
                      color={showFavoritesOnly ? '#ff4b7b' : surface.inkMuted}
                    />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.toolbarIconCell,
                      deckMode === 'minimal' && !isWide && styles.toolbarIconCellCompact,
                      { borderRightColor: surface.border },
                    ]}
                    onPress={toggleSort}>
                    <IconSymbol
                      name={getSortIcon() as any}
                      size={14}
                      color={surface.ink}
                      style={sortBy === 'za' ? { transform: [{ rotate: '180deg' }] } : undefined}
                    />
                  </TouchableOpacity>

                  {deckMode === 'minimal' && !isWide ? (
                    <TouchableOpacity
                      onPress={() => {
                        const order: ('list' | 'grid' | 'compact' | 'slim')[] = ['list', 'grid', 'compact', 'slim'];
                        const next = order[(order.indexOf(viewMode) + 1) % order.length];
                        setViewMode(next);
                      }}
                      style={[
                        styles.toolbarIconCell,
                        styles.toolbarIconCellCompact,
                        { borderRightWidth: 1.5, borderRightColor: surface.border, backgroundColor: MatureTones.plum.base },
                      ]}>
                      <IconSymbol
                        name={
                          (
                            {
                              list: 'list.bullet',
                              grid: 'square.grid.2x2.fill',
                              compact: 'square.grid.3x3.fill',
                              slim: 'line.3.horizontal',
                            } as const
                          )[viewMode] as any
                        }
                        size={14}
                        color={MatureTones.plum.highlight}
                      />
                    </TouchableOpacity>
                  ) : (
                    (['list', 'grid', 'compact', 'slim'] as const).map((mode, idx) => {
                      const isModeActive = viewMode === mode;
                      const modeIcons = {
                        list: 'list.bullet',
                        grid: 'square.grid.2x2.fill',
                        compact: 'square.grid.3x3.fill',
                        slim: 'line.3.horizontal',
                      };
                      return (
                        <TouchableOpacity
                          key={mode}
                          onPress={() => setViewMode(mode)}
                          style={[
                            styles.toolbarIconCell,
                            (idx < 3 || deckMode === 'minimal') && { borderRightWidth: 1.5, borderRightColor: surface.border },
                            isModeActive && { backgroundColor: MatureTones.plum.highlight },
                          ]}>
                          <IconSymbol
                            name={modeIcons[mode] as any}
                            size={14}
                            color={isModeActive ? '#fff5ff' : surface.inkMuted}
                          />
                        </TouchableOpacity>
                      );
                    })
                  )}

                  {deckMode === 'minimal' && (
                    <TouchableOpacity
                      style={[
                        styles.toolbarIconCell,
                        !isWide && styles.toolbarIconCellCompact,
                      ]}
                      onPress={() => {
                        transitionDeckMode('base');
                        setIsSearchVisible(true);
                      }}>
                      <IconSymbol name="magnifyingglass" size={14} color={surface.ink} />
                    </TouchableOpacity>
                  )}
                </>
              ) : (
                <>
                  <View style={styles.minimalCountCell}>
                    <Text style={[styles.microPeekText, { color: surface.inkMuted }]}>
                      {visibleCount} {activeSection.toUpperCase()}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={[styles.toolbarIconCell, { borderLeftWidth: 1.5, borderLeftColor: surface.border }]}
                    onPress={() => {
                      transitionDeckMode('base');
                      setIsSearchVisible(true);
                    }}>
                    <IconSymbol name="magnifyingglass" size={14} color={surface.ink} />
                  </TouchableOpacity>
                </>
              )}
            </View>
          )}
        </View>
        </Animated.View>

        {/* Collapsible Filter Drawer (always visible below deck regardless of scroll position) */}
        {activeSection === 'Stories' && isFiltersExpanded && deckMode !== 'micro' && (
          <View
            style={[
              styles.filterBrutalBox,
              { marginTop: 8, marginBottom: 2, backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab },
            ]}>
            {/* Media Type */}
            <Text style={[styles.filterLabel, { color: surface.inkMuted }]}>MEDIA TYPE</Text>
            <View style={styles.filterWrapRow}>
              {(['All', 'Manga', 'Anime', 'Movie', 'Series'] as const).map((type) => {
                const isActive = mediaTypeFilter === type;
                return (
                  <TouchableOpacity
                    key={type}
                    style={[
                      styles.filterChip,
                      isActive
                        ? { backgroundColor: MatureTones.slate.highlight, borderColor: surface.border }
                        : { backgroundColor: surface.blockRecessed, borderColor: surface.border },
                    ]}
                    onPress={() => {
                      setMediaTypeFilter(type);
                      setIsLoading(true);
                    }}>
                    <Text style={[styles.filterChipText, { color: isActive ? '#fff5ff' : surface.ink }]}>
                      {type}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Status */}
            <Text style={[styles.filterLabel, { color: surface.inkMuted, marginTop: 8 }]}>STATUS</Text>
            <View style={styles.filterWrapRow}>
              {['All', ...ReadingStatuses].map((filter) => {
                const isActive = statusFilter === filter;
                const fTone = getMatureTone(filter === 'All' ? null : filter);
                const count = getStatusCount(filter);
                return (
                  <TouchableOpacity
                    key={filter}
                    style={[
                      styles.filterChip,
                      isActive
                        ? { backgroundColor: fTone.highlight, borderColor: surface.border }
                        : { backgroundColor: surface.blockRecessed, borderColor: surface.border },
                    ]}
                    onPress={() => handleStatusFilterToggle(filter)}>
                    <Text style={[styles.filterChipText, { color: isActive ? '#fff5ff' : surface.ink }]}>
                      {filter} {count > 0 ? `(${count})` : ''}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}
      </View>

      {/* ──── CONTENT ──── */}
      {!isAuthenticated ? (
        <AuthGateCard
          icon="books.vertical.fill"
          eyebrow="PERSONAL LIBRARY"
          title="Sign In to Access Your Library"
          subtitle="Track your reading & watch progress, organize custom collections, and build your ranked list."
          tone={MatureTones.slate}
        />
      ) : isPendingTab ||
        activeSection !== renderedSection ||
        (isLoading &&
          ((renderedSection === 'Collections' && collections.length === 0) ||
            (renderedSection !== 'Collections' && progress.length === 0))) ? (
        <LibrarySkeleton section={activeSection} viewMode={viewMode === 'slim' ? 'list' : viewMode} />
      ) : renderedSection === 'Ranked' ? (
        progress.length === 0 ? (
          <View style={styles.listWrapper}>{renderEmptyState('Stories')}</View>
        ) : (
          <View style={styles.rankedWrapper}>
            <View
              style={[
                styles.rankedHintBar,
                { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab },
              ]}>
              <View style={[styles.rankedHintCell, { borderRightColor: surface.border }]}>
                <View style={[styles.rankedHintBadge, { backgroundColor: MatureTones.umber.base, borderColor: surface.border }]}>
                  <Text style={[styles.rankedHintBadgeText, { color: MatureTones.umber.highlight }]}>#</Text>
                </View>
                <Text style={[styles.rankedHintText, { color: surface.inkMuted }]}>Jump</Text>
              </View>
              <View style={[styles.rankedHintCell, { borderRightColor: surface.border }]}>
                <IconSymbol name="arrow.up" size={11} color={MatureTones.slate.highlight} />
                <IconSymbol name="arrow.down" size={11} color={MatureTones.slate.highlight} />
                <Text style={[styles.rankedHintText, { color: surface.inkMuted }]}>Step</Text>
              </View>
              <View style={[styles.rankedHintCell, { borderRightWidth: 0 }]}>
                <IconSymbol name="line.3.horizontal" size={12} color={MatureTones.plum.highlight} />
                <Text style={[styles.rankedHintText, { color: surface.inkMuted }]}>Hold Drag</Text>
              </View>
            </View>
            <DraggableRankedList
              items={rankedItems}
              onReorder={handleReorderRanked}
              savingItemId={savingRankId}
              contentContainerStyle={styles.listContent}
            />
          </View>
        )
      ) : renderedSection === 'Collections' ? (
        <ScrollView
          showsVerticalScrollIndicator={false}
          onScroll={handleFeedScroll}
          scrollEventThrottle={16}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={MatureTones.slate.highlight} />}
          contentContainerStyle={styles.listContent}>
          <View style={{ gap: 12 }}>
            <View style={styles.collectionHeader}>
              <Text style={[styles.sectionTitle, { color: surface.ink }]}>My Collections</Text>
              <TouchableOpacity
                style={[styles.newCollBtn, { backgroundColor: MatureTones.umber.highlight, borderColor: surface.border }]}
                onPress={() => router.push('/collection/create')}
                activeOpacity={0.85}>
                <IconSymbol name="plus" size={14} color="#141218" />
                <Text style={styles.newCollBtnText}>New Collection</Text>
              </TouchableOpacity>
            </View>
            {filteredCollections.length === 0 ? (
              renderEmptyState('Collections')
            ) : (
              <View style={styles.gridContainer}>{filteredCollections.map(renderCollectionCard)}</View>
            )}
          </View>
        </ScrollView>
      ) : (
        <FlatList
          key={`stories-${viewMode}-${numColumns}`}
          data={sortedProgress}
          keyExtractor={(item) => `${viewMode}-${item._id}`}
          numColumns={numColumns}
          columnWrapperStyle={numColumns > 1 ? styles.gridColumnRow : undefined}
          renderItem={({ item }) => renderStoryItem(item)}
          showsVerticalScrollIndicator={false}
          onScroll={handleFeedScroll}
          scrollEventThrottle={16}
          contentContainerStyle={styles.listContent}
          initialNumToRender={12}
          maxToRenderPerBatch={10}
          windowSize={5}
          removeClippedSubviews={Platform.OS !== 'web'}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={MatureTones.slate.highlight} />
          }
          ListEmptyComponent={renderEmptyState('Stories')}
        />
      )}

      {/* ──── SOFT-BRUTALIST RANK INPUT MODAL ──── */}
      <Modal
        visible={isRankModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => {
          setIsRankModalVisible(false);
          setSelectedProgressId(null);
        }}>
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => {
            setIsRankModalVisible(false);
            setSelectedProgressId(null);
          }}>
          <View
            style={[
              styles.rankModalContent,
              { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab },
            ]}>
            <View style={{ padding: 18, gap: 10 }}>
              <Text style={[styles.rankModalTitle, { color: surface.ink }]}>Change Rank</Text>
              <Text style={[styles.rankModalLabel, { color: surface.inkMuted }]}>
                Enter new position (1 - {progress.length}):
              </Text>
              <TextInput
                style={[
                  styles.rankModalInput,
                  { color: surface.ink, borderColor: surface.border, backgroundColor: surface.blockRecessed },
                ]}
                keyboardType="number-pad"
                value={rankInputText}
                onChangeText={setRankInputText}
                autoFocus
                maxLength={4}
              />
            </View>
            <View style={[styles.rankModalFooter, { borderTopColor: surface.border }]}>
              <TouchableOpacity
                style={[styles.rankModalBtn, { backgroundColor: surface.blockElevated, borderRightWidth: 1.5, borderRightColor: surface.border }]}
                onPress={() => {
                  setIsRankModalVisible(false);
                  setSelectedProgressId(null);
                }}>
                <Text style={{ color: surface.ink, fontWeight: '800' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.rankModalBtn, { backgroundColor: MatureTones.plum.highlight }]}
                onPress={handleSaveRank}>
                <Text style={{ color: '#fff5ff', fontWeight: '900' }}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centerEmpty: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  // Header Bento Box
  headerOuterWrapper: {
    position: 'relative',
    zIndex: 50,
    elevation: 50,
    maxWidth: 1560,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: Spacing.md,
    paddingTop: 8,
    paddingBottom: 6,
  },
  brutalHeaderBox: {
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 3, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 6,
  },
  brutalHeaderBand: {
    flexDirection: 'row',
    borderBottomWidth: 1.5,
    minHeight: 54,
  },
  headerTitleCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderRightWidth: 1.5,
  },
  title: {
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  countTag: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 7,
    borderWidth: 1.5,
  },
  countTagText: {
    fontSize: 11,
    fontWeight: '900',
  },
  headerIconCell: {
    width: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBandInner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    gap: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    height: '100%',
  },
  sectionTabsBand: {
    flexDirection: 'row',
    height: 42,
  },
  sectionTabCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  sectionTabText: {
    fontSize: 12,
    fontWeight: '900',
  },
  toolbarBand: {
    flexDirection: 'row',
    height: 38,
  },
  toolbarBtnCell: {
    flex: 1,
    minWidth: 74,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRightWidth: 1.5,
  },
  toolbarBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  toolbarIconCell: {
    width: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolbarIconCellCompact: {
    width: 38,
  },
  headerOuterMicro: {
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
  microSectionCell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    borderRightWidth: 1.5,
  },
  microSectionText: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  microCenterCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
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
  minimalSectionCell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    borderRightWidth: 1.5,
    justifyContent: 'center',
  },
  minimalSectionText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  minimalCountCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactSubText: {
    fontSize: 9.5,
    fontWeight: '800',
    marginTop: 1,
  },
  slimBrutalRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    height: 48,
    marginBottom: 8,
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
  slimProgressCell: {
    minWidth: 88,
    height: '100%',
    paddingHorizontal: 10,
    borderLeftWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  slimProgressText: {
    fontSize: 10.5,
    fontWeight: '900',
  },
  slimFavCell: {
    width: 40,
    borderLeftWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slimPlusCell: {
    width: 44,
    borderLeftWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Content
  listWrapper: {
    maxWidth: 1560,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: Spacing.md,
  },
  listContent: {
    maxWidth: 1560,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: Spacing.md,
    paddingTop: 8,
    paddingBottom: 100,
  },

  // Filters Bento Box
  filterBrutalBox: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    marginBottom: 14,
    gap: 8,
    shadowOffset: { width: 3, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
  },
  filterLabel: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  filterWrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  filterChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1.5,
  },
  filterChipText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  cardActionRail: {
    flex: 1,
    width: '100%',
  },
  cardHeartCell: {
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 1.5,
  },
  cardPlusCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Grid & Compact Cards
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  gridColumnRow: {
    gap: 10,
    marginBottom: 10,
  },
  brutalGridCard: {
    width: '48.5%',
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 3, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  brutalGridCover: {
    width: '100%',
    height: 184,
    borderBottomWidth: 1.5,
  },
  gridFavTag: {
    position: 'absolute',
    top: 7,
    right: 7,
    width: 26,
    height: 26,
    borderRadius: 7,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brutalSplitStrip: {
    flexDirection: 'row',
    height: 28,
    borderBottomWidth: 1.5,
  },
  splitCellLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    borderRightWidth: 1.5,
  },
  splitCellRight: {
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  splitCellText: {
    fontSize: 9,
    fontWeight: '900',
  },
  brutalGridBody: {
    padding: 10,
    minHeight: 54,
    justifyContent: 'center',
  },
  gridTitle: {
    fontSize: 13.5,
    fontWeight: '900',
    lineHeight: 17.5,
  },
  gridPlusCell: {
    height: 34,
    borderTopWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  gridPlusText: {
    color: '#fff5ff',
    fontSize: 11,
    fontWeight: '900',
  },

  // Compact Cards
  compactBrutalCard: {
    width: '31.4%',
    borderRadius: 12,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 2, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
  },
  compactCoverCell: {
    width: '100%',
    height: 136,
    borderBottomWidth: 1.5,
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

  // Collections
  collectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '900',
  },
  newCollBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1.5,
  },
  newCollBtnText: {
    color: '#141218',
    fontSize: 12,
    fontWeight: '900',
  },
  brutalCollCard: {
    width: '48.5%',
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 3, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
  },
  collPreviewCell: {
    width: '100%',
    height: 128,
    borderBottomWidth: 1.5,
  },
  previewGrid: { flex: 1, flexDirection: 'row', flexWrap: 'wrap' },
  previewImg: { width: '50%', height: '50%', borderWidth: 0.5 },
  previewImgFull: { width: '100%', height: '100%' },
  previewImgHalf: { width: '50%', height: '100%' },
  previewImgHalfHeight: { width: '100%', height: '50%' },
  previewMoreOverlay: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: '50%',
    height: '50%',
    backgroundColor: 'rgba(20, 18, 24, 0.76)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  previewMoreText: { color: '#fff5ff', fontSize: 13.5, fontWeight: '900' },
  previewEmpty: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  collVisPill: {
    position: 'absolute',
    top: 7,
    left: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1.5,
  },
  collVisText: { fontSize: 8.5, fontWeight: '900', letterSpacing: 0.5 },
  collAccentBar: {
    height: 4,
    borderBottomWidth: 1.5,
  },
  collInfoCell: { paddingHorizontal: 11, paddingVertical: 10, gap: 2 },
  collName: { fontSize: 14, fontWeight: '900' },
  collDesc: { fontSize: 11, fontWeight: '600' },
  collFooterRow: {
    flexDirection: 'row',
    borderTopWidth: 1.5,
    height: 32,
  },
  collCountCell: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 11,
    borderRightWidth: 1.5,
  },
  collCount: { fontSize: 11, fontWeight: '800' },
  collOpenCell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
  },
  collOpenText: { fontSize: 11, fontWeight: '900' },

  // Ranked Controls
  rankedWrapper: {
    flex: 1,
    overflow: 'hidden',
    zIndex: 1,
  },
  rankedHintBar: {
    flexDirection: 'row',
    alignItems: 'stretch',
    height: 32,
    maxWidth: 1560,
    width: '92%',
    alignSelf: 'center',
    borderRadius: 10,
    borderWidth: 1.5,
    overflow: 'hidden',
    marginBottom: 8,
    shadowOffset: { width: 2, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
  },
  rankedHintCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderRightWidth: 1.5,
  },
  rankedHintBadge: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    borderWidth: 1,
  },
  rankedHintBadgeText: { fontSize: 9.5, fontWeight: '900' },
  rankedHintText: { fontSize: 10.5, fontWeight: '800' },
  wishlistControls: { flexDirection: 'column', gap: 4 },
  controlBtn: { width: 26, height: 26, borderRadius: 6, justifyContent: 'center', alignItems: 'center' },
  controlBtnDisabled: { opacity: 0.3 },

  // Empty
  emptyBrutalCard: {
    marginTop: 20,
    padding: 28,
    borderRadius: 16,
    borderWidth: 1.5,
    alignItems: 'center',
    gap: 8,
    shadowOffset: { width: 3, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
  },
  emptyTitle: { fontSize: 17, fontWeight: '900' },
  emptyText: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
  emptyActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1.5,
  },
  emptyActionText: { fontSize: 12.5, fontWeight: '900' },

  // Auth Gate
  authGateWrapper: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
    maxWidth: 440,
    width: '100%',
    alignSelf: 'center',
  },
  authGateCard: {
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 3, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 6,
  },
  authGateTop: {
    padding: 28,
    alignItems: 'center',
    borderBottomWidth: 1.5,
    gap: 10,
  },
  authGateTitle: {
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.4,
    textAlign: 'center',
  },
  authGateSub: {
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 20,
    fontWeight: '600',
  },
  authGateActions: {
    flexDirection: 'row',
    height: 48,
  },
  authGateBtnLeft: {
    flex: 1,
    borderRightWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authGatePrimaryText: {
    color: '#fff5ff',
    fontSize: 13.5,
    fontWeight: '900',
  },
  authGateBtnRight: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authGateSecondaryText: {
    fontSize: 13.5,
    fontWeight: '900',
  },

  // Rank Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(10, 9, 13, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.lg,
  },
  rankModalContent: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 3, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
  },
  rankModalTitle: { fontSize: 18, fontWeight: '900' },
  rankModalLabel: { fontSize: 13, fontWeight: '600' },
  rankModalInput: {
    height: 46,
    borderRadius: 10,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    fontSize: 18,
    fontWeight: '900',
    textAlign: 'center',
  },
  rankModalFooter: { flexDirection: 'row', height: 46, borderTopWidth: 1.5 },
  rankModalBtn: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
