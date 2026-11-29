import { Image } from 'expo-image';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import Head from 'expo-router/head';
import React, { useCallback, useState, useTransition } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ConfirmModal } from '@/components/ui/confirm-modal';
import { DraggableRankedList, RankedItemData } from '@/components/ui/draggable-ranked-list';
import { FacetedMediaCard, facetStyles } from '@/components/ui/faceted-media-card';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { LibrarySkeleton } from '@/components/ui/library-skeleton';
import { Bento, getMatureTone, MatureTones, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { api } from '@/services/api';
import { useAuth } from '@/store/AuthContext';
import { useToast } from '@/store/ToastContext';

type SortOption = 'custom' | 'newest' | 'oldest' | 'az' | 'za';

export default function CollectionDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colorScheme = useColorScheme();
  const isDark = (colorScheme ?? 'dark') === 'dark';
  const surface = isDark ? Bento.dark : Bento.light;
  const router = useRouter();
  const { user } = useAuth();
  const { showToast } = useToast();
  const { width } = useWindowDimensions();
  const isWide = width >= 900;

  const [collection, setCollection] = useState<any>(null);
  const [userProgressMap, setUserProgressMap] = useState<Record<string, any>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [sortBy, setSortBy] = useState<SortOption>('custom');
  const [viewMode, setViewMode] = useState<'list' | 'grid' | 'compact'>('list');
  const [isRankedMode, setIsRankedMode] = useState(false);
  const [renderedRankedMode, setRenderedRankedMode] = useState(false);
  const [isPendingRanked, startTransition] = useTransition();

  const [isManageModalVisible, setIsManageModalVisible] = useState(false);
  const [libraryStories, setLibraryStories] = useState<any[]>([]);
  const [isLibraryLoading, setIsLibraryLoading] = useState(false);
  const [modalSearchQuery, setModalSearchQuery] = useState('');
  const [modalStatusFilter, setModalStatusFilter] = useState<'All' | 'Reading' | 'Completed' | 'Favorites'>('All');
  const [selectedStoryIds, setSelectedStoryIds] = useState<string[]>([]);
  const [isAddingSelected, setIsAddingSelected] = useState(false);
  const [isRankModalVisible, setIsRankModalVisible] = useState(false);
  const [selectedRankStoryId, setSelectedRankStoryId] = useState<string | null>(null);
  const [rankInputText, setRankInputText] = useState('');
  const [savingRankId, setSavingRankId] = useState<string | null>(null);
  const [isConfirmVisible, setIsConfirmVisible] = useState(false);
  const [confirmConfig, setConfirmConfig] = useState<{ title: string; message: string; onConfirm: () => void } | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [collData, progData] = await Promise.all([
        api.getCollection(id),
        api.getMyProgress().catch(() => []),
      ]);
      setCollection(collData);

      const progMap: Record<string, any> = {};
      progData.forEach((p: any) => {
        if (p.story?._id) progMap[p.story._id] = p;
      });
      setUserProgressMap(progMap);
    } catch (error: any) {
      Alert.alert('Error', error.message);
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const loadLibrary = async () => {
    setIsLibraryLoading(true);
    setModalSearchQuery('');
    setModalStatusFilter('All');
    setSelectedStoryIds([]);
    try {
      const data = await api.getMyProgress();
      const existingIds = new Set((collection?.stories || []).map((s: any) => s._id));
      setLibraryStories(data.filter((p: any) => !existingIds.has(p.story._id)));
    } catch (err) {
      console.log(err);
    } finally {
      setIsLibraryLoading(false);
    }
  };

  const handleReorderCollectionStories = useCallback(
    async (fromIndex: number, toIndex: number) => {
      if (!collection?.stories) return;
      const next = [...collection.stories];
      const [moved] = next.splice(fromIndex, 1);
      if (!moved) return;
      next.splice(toIndex, 0, moved);
      setCollection((prev: any) => ({ ...prev, stories: next }));
      setSavingRankId(moved._id);
      const minPulse = new Promise((resolve) => setTimeout(resolve, 650));
      try {
        await Promise.all([api.updateCollection(id, { stories: next.map((s: any) => s._id) }), minPulse]);
      } catch (err: any) {
        showToast({ message: 'Failed to save order: ' + err.message, type: 'error' });
        loadData();
      } finally {
        setSavingRankId(null);
      }
    },
    [collection?.stories, id, loadData, showToast]
  );

  const handleMoveCollectionStory = async (storyId: string, direction: 'top' | 'up' | 'down') => {
    if (!collection?.stories) return;
    const stories = [...collection.stories];
    const index = stories.findIndex((s: any) => s._id === storyId);
    if (index === -1) return;

    if (direction === 'top' && index > 0) {
      const [item] = stories.splice(index, 1);
      stories.unshift(item);
    } else if (direction === 'up' && index > 0) {
      [stories[index], stories[index - 1]] = [stories[index - 1], stories[index]];
    } else if (direction === 'down' && index < stories.length - 1) {
      [stories[index], stories[index + 1]] = [stories[index + 1], stories[index]];
    } else {
      return;
    }

    setCollection((prev: any) => ({ ...prev, stories }));
    try {
      await api.updateCollection(id, { stories: stories.map((s: any) => s._id) });
    } catch (err: any) {
      showToast({ message: 'Failed to save order: ' + err.message, type: 'error' });
      loadData();
    }
  };

  const handleSaveCollectionRank = async () => {
    if (!selectedRankStoryId || !collection?.stories) return;
    const newRank = parseInt(rankInputText, 10);
    if (isNaN(newRank) || newRank < 1 || newRank > collection.stories.length) return;

    const stories = [...collection.stories];
    const index = stories.findIndex((s: any) => s._id === selectedRankStoryId);
    if (index === -1) return;

    const [item] = stories.splice(index, 1);
    stories.splice(newRank - 1, 0, item);

    setCollection((prev: any) => ({ ...prev, stories }));
    setIsRankModalVisible(false);
    setSelectedRankStoryId(null);
    setRankInputText('');

    try {
      await api.updateCollection(id, { stories: stories.map((s: any) => s._id) });
    } catch (err: any) {
      showToast({ message: 'Failed to save order: ' + err.message, type: 'error' });
      loadData();
    }
  };

  const showConfirm = (title: string, message: string, onConfirm: () => void) => {
    setConfirmConfig({ title, message, onConfirm });
    setIsConfirmVisible(true);
  };

  const filteredLibraryStories = React.useMemo(() => {
    let items = libraryStories;
    if (modalSearchQuery.trim()) {
      const q = modalSearchQuery.toLowerCase();
      items = items.filter((p) => p.story?.title?.toLowerCase().includes(q));
    }
    if (modalStatusFilter === 'Favorites') {
      items = items.filter((p) => p.isFavorite === true);
    } else if (modalStatusFilter !== 'All') {
      items = items.filter((p) => p.status === modalStatusFilter);
    }
    return items;
  }, [libraryStories, modalSearchQuery, modalStatusFilter]);

  const toggleStorySelection = (storyId: string) => {
    setSelectedStoryIds((prev) =>
      prev.includes(storyId) ? prev.filter((idItem) => idItem !== storyId) : [...prev, storyId]
    );
  };

  const handleToggleSelectAllVisible = () => {
    const visibleIds = filteredLibraryStories.map((p) => p.story._id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((vid) => selectedStoryIds.includes(vid));
    if (allSelected) {
      setSelectedStoryIds((prev) => prev.filter((idItem) => !visibleIds.includes(idItem)));
    } else {
      setSelectedStoryIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const handleBatchAddToCollection = async () => {
    if (selectedStoryIds.length === 0) return;
    setIsAddingSelected(true);
    try {
      const existingIds = (collection?.stories || []).map((s: any) => s._id);
      const updatedIds = Array.from(new Set([...existingIds, ...selectedStoryIds]));
      await api.updateCollection(id, { stories: updatedIds });
      await loadData();
      showToast({
        message: `Added ${selectedStoryIds.length} ${selectedStoryIds.length === 1 ? 'story' : 'stories'}`,
        type: 'success',
      });
      setIsManageModalVisible(false);
    } catch (error: any) {
      showToast({ message: error.message || 'Failed to add stories', type: 'error' });
    } finally {
      setIsAddingSelected(false);
    }
  };

  const handleToggleFavorite = async (storyId: string) => {
    try {
      const updated = await api.toggleFavorite(storyId);
      setUserProgressMap((prev) => ({
        ...prev,
        [storyId]: updated,
      }));
    } catch (error: any) {
      showToast({ message: error.message, type: 'error' });
    }
  };

  const handleRemoveFromCollection = async (storyId: string) => {
    showConfirm('Remove Story', 'Are you sure you want to remove this story from the collection?', async () => {
      try {
        await api.removeFromCollection(id, storyId);
        setCollection((prev: any) => ({
          ...prev,
          stories: prev.stories.filter((s: any) => s._id !== storyId),
        }));
        showToast({ message: 'Story removed', type: 'info' });
      } catch (error: any) {
        showToast({ message: error.message, type: 'error' });
      }
    });
  };

  const sortedStories = React.useMemo(() => {
    if (!collection?.stories) return [];
    const stories = [...collection.stories];
    switch (sortBy) {
      case 'az':
        return stories.sort((a, b) => a.title.localeCompare(b.title));
      case 'za':
        return stories.sort((a, b) => b.title.localeCompare(a.title));
      case 'newest':
        return stories.reverse();
      case 'oldest':
      case 'custom':
      default:
        return stories;
    }
  }, [collection?.stories, sortBy]);

  const toggleSort = () => {
    const options: SortOption[] = ['custom', 'newest', 'oldest', 'az', 'za'];
    const nextIndex = (options.indexOf(sortBy) + 1) % options.length;
    setSortBy(options[nextIndex]);
  };

  const getSortIcon = () => {
    switch (sortBy) {
      case 'custom':
        return 'list.bullet';
      case 'az':
      case 'za':
        return 'textformat.abc';
      case 'newest':
        return 'arrow.down';
      case 'oldest':
        return 'arrow.up';
    }
  };

  const isOwner = Boolean(
    collection && (collection.user?._id === user?._id || collection.user === user?._id)
  );

  const rankedCollectionItems: RankedItemData[] = React.useMemo(
    () =>
      (collection?.stories || []).map((story: any, index: number) => {
        const userProg = userProgressMap[story._id];
        const tone = getMatureTone(userProg?.status);
        return {
          id: story._id,
          title: story.title,
          subtitle: userProg?.status || story.author || story.type || 'Story',
          coverUri: story.coverImage ? api.resolveImageUrl(story.coverImage) : undefined,
          tone,
          onPressStory: () => router.push(`/story/${story._id}` as any),
          onPressRank: () => {
            setSelectedRankStoryId(story._id);
            setRankInputText((index + 1).toString());
            setIsRankModalVisible(true);
          },
          onMove: (dir: 'top' | 'up' | 'down') => handleMoveCollectionStory(story._id, dir),
          onRemove: isOwner ? () => handleRemoveFromCollection(story._id) : undefined,
        };
      }),
    [collection?.stories, userProgressMap, isOwner]
  );

  if (isLoading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: surface.canvas }]}>
        <ActivityIndicator size="large" color={MatureTones.plum.highlight} style={{ marginTop: 100 }} />
      </SafeAreaView>
    );
  }

  if (!collection) return null;

  const accentColor = collection.color || MatureTones.umber.highlight;
  const storyCount = collection.stories?.length || 0;
  const numColumns =
    viewMode === 'list' ? (isWide ? 2 : 1) : viewMode === 'grid' ? (isWide ? 4 : 2) : isWide ? 6 : 3;
  const contentContainerWidth = Math.min(width, 1220) - Spacing.md * 2;
  const cardWidth =
    numColumns > 1 ? Math.floor((contentContainerWidth - 10 * (numColumns - 1)) / numColumns) : undefined;

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.container, { backgroundColor: surface.canvas }]}>
      <Head>
        <title>{`${collection.name} — ChrolloMark Collection`}</title>
        <meta
          name="description"
          content={
            collection.description
              ? collection.description.slice(0, 155)
              : `Explore the ${collection.name} collection (${storyCount} titles) on ChrolloMark.`
          }
        />
      </Head>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scrollContent, isRankedMode && { paddingBottom: 10 }]}
        style={isRankedMode ? { flexGrow: 0, zIndex: 50, elevation: 50 } : undefined}>
        <View style={styles.innerColumn}>
          {/* ─── HEADER BENTO BOX ─── */}
          <View
            style={[
              styles.brutalCard,
              { backgroundColor: surface.deckSurface, borderColor: surface.border, shadowColor: surface.cardSlab },
            ]}>
            {/* Top Bar: Back | Label | Actions */}
            <View style={[styles.topNavRow, { borderBottomColor: surface.border }]}>
              <TouchableOpacity
                activeOpacity={0.8}
                style={[styles.topNavIconCell, { backgroundColor: surface.blockElevated, borderRightColor: surface.border }]}
                onPress={() => router.back()}>
                <IconSymbol name="arrow.left" size={18} color={surface.ink} />
              </TouchableOpacity>

              <View style={styles.topNavTitleCell}>
                <View style={[styles.colorDot, { backgroundColor: accentColor }]} />
                <Text style={[styles.topNavLabel, { color: surface.inkMuted }]} numberOfLines={1}>
                  COLLECTION
                </Text>
              </View>

              <View style={styles.topNavRightGroup}>
                {isOwner ? (
                  <>
                    <TouchableOpacity
                      activeOpacity={0.85}
                      style={[styles.topNavIconCell, { backgroundColor: MatureTones.slate.highlight, borderLeftWidth: 1.5, borderLeftColor: surface.border }]}
                      onPress={() => router.push({ pathname: '/collection/edit', params: { id } })}>
                      <IconSymbol name="pencil" size={16} color="#fff5ff" />
                    </TouchableOpacity>
                    <TouchableOpacity
                      activeOpacity={0.85}
                      style={[styles.topNavIconCell, { backgroundColor: MatureTones.crimson.highlight, borderLeftWidth: 1.5, borderLeftColor: surface.border }]}
                      onPress={() => {
                        showConfirm('Delete Collection', 'This action cannot be undone. Are you sure?', async () => {
                          try {
                            await api.deleteCollection(id);
                            showToast({ message: 'Collection deleted', type: 'info' });
                            router.back();
                          } catch (error: any) {
                            showToast({ message: error.message, type: 'error' });
                          }
                        });
                      }}>
                      <IconSymbol name="trash" size={16} color="#fff5ff" />
                    </TouchableOpacity>
                  </>
                ) : (
                  <TouchableOpacity
                    activeOpacity={0.8}
                    style={[styles.topNavCloneCell, { backgroundColor: MatureTones.plum.base, borderLeftColor: surface.border }]}
                    onPress={async () => {
                      try {
                        await api.cloneCollection(id);
                        showToast({ message: 'Collection cloned successfully!', type: 'success' });
                        router.push('/(tabs)/library' as any);
                      } catch (error: any) {
                        showToast({ message: error.message, type: 'error' });
                      }
                    }}>
                    <IconSymbol name="plus.square.on.square" size={15} color={MatureTones.plum.highlight} />
                    <Text style={[styles.topNavCloneText, { color: MatureTones.plum.text }]}>CLONE</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>

            {/* Hero Split: Cover Mosaic | Title & Description */}
            <View style={styles.heroSplitRow}>
              <View style={[styles.heroMosaicCell, { backgroundColor: surface.blockRecessed, borderRightColor: surface.border }]}>
                {storyCount > 0 ? (
                  <View style={styles.mosaicGrid}>
                    {collection.stories.slice(0, 4).map((story: any, idx: number) => (
                      <Image
                        key={story._id || idx}
                        source={{ uri: api.resolveImageUrl(story.coverImage) }}
                        style={[
                          styles.mosaicImg,
                          { borderColor: surface.border },
                          storyCount === 1 && styles.mosaicImgFull,
                          storyCount === 2 && styles.mosaicImgHalf,
                          storyCount === 3 && idx === 0 && styles.mosaicImgHalfHeight,
                        ]}
                        contentFit="cover"
                      />
                    ))}
                  </View>
                ) : (
                  <View style={styles.centerEmpty}>
                    <IconSymbol name="folder.fill" size={32} color={accentColor} />
                  </View>
                )}
              </View>

              <View style={styles.heroInfoCell}>
                <View style={[styles.heroAccentStrip, { backgroundColor: accentColor }]} />
                <Text style={[styles.heroName, { color: surface.ink }]} numberOfLines={2}>
                  {collection.name}
                </Text>
                {collection.description ? (
                  <Text style={[styles.heroDescription, { color: surface.inkMuted }]} numberOfLines={3}>
                    {collection.description}
                  </Text>
                ) : (
                  <Text style={[styles.heroDescription, { color: surface.inkDim }]} numberOfLines={2}>
                    No description provided.
                  </Text>
                )}
              </View>
            </View>

            {/* 3-Cell Flush Stats Row */}
            <View style={[styles.statsRow, { borderTopColor: surface.border }]}>
              <View style={[styles.statCell, { backgroundColor: surface.block, borderRightColor: surface.border }]}>
                <IconSymbol name={collection.isPublic ? 'globe' : 'lock.fill'} size={13} color={accentColor} />
                <Text style={[styles.statText, { color: surface.ink }]}>
                  {collection.isPublic ? 'PUBLIC' : 'PRIVATE'}
                </Text>
              </View>
              <View style={[styles.statCell, { backgroundColor: surface.block, borderRightColor: surface.border }]}>
                <IconSymbol name="books.vertical.fill" size={13} color={MatureTones.plum.highlight} />
                <Text style={[styles.statText, { color: surface.ink }]}>
                  {storyCount} {storyCount === 1 ? 'STORY' : 'STORIES'}
                </Text>
              </View>
              <View style={[styles.statCell, { backgroundColor: surface.block }]}>
                <IconSymbol name="person.fill" size={13} color={MatureTones.mineral.highlight} />
                <Text style={[styles.statText, { color: surface.ink }]} numberOfLines={1}>
                  {collection.user?.username?.toUpperCase() || 'USER'}
                </Text>
              </View>
            </View>
          </View>

          {/* ─── CONTROLS BENTO BOX (Mode Tabs + Sort / Add) ─── */}
          <View
            style={[
              styles.brutalCard,
              { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab },
            ]}>
            {isOwner && (
              <View style={[styles.modeTabsRow, { borderBottomColor: surface.border }]}>
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => {
                    if (!isRankedMode) return;
                    setIsRankedMode(false);
                    startTransition(() => setRenderedRankedMode(false));
                  }}
                  style={[
                    styles.modeTabCell,
                    { borderRightColor: surface.border },
                    { backgroundColor: !isRankedMode ? MatureTones.slate.highlight : surface.deckSurface },
                  ]}>
                  <IconSymbol
                    name="books.vertical.fill"
                    size={13}
                    color={!isRankedMode ? '#fff5ff' : surface.inkMuted}
                  />
                  <Text style={[styles.modeTabText, { color: !isRankedMode ? '#fff5ff' : surface.inkMuted }]}>
                    Stories
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => {
                    if (isRankedMode) return;
                    setIsRankedMode(true);
                    startTransition(() => setRenderedRankedMode(true));
                  }}
                  style={[
                    styles.modeTabCell,
                    { borderRightWidth: 0 },
                    { backgroundColor: isRankedMode ? MatureTones.umber.highlight : surface.deckSurface },
                  ]}>
                  <IconSymbol
                    name="list.number"
                    size={13}
                    color={isRankedMode ? '#141218' : surface.inkMuted}
                  />
                  <Text style={[styles.modeTabText, { color: isRankedMode ? '#141218' : surface.inkMuted }]}>
                    Reorder
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            <View style={styles.toolbarRow}>
              {!isRankedMode && (
                <>
                  <TouchableOpacity
                    style={[
                      styles.toolbarCell,
                      { backgroundColor: surface.blockElevated, borderRightWidth: 1.5, borderRightColor: surface.border },
                    ]}
                    onPress={toggleSort}
                    activeOpacity={0.8}>
                    <IconSymbol name={getSortIcon() as any} size={13} color={MatureTones.slate.highlight} />
                    <Text style={[styles.toolbarText, { color: surface.ink }]}>
                      {sortBy === 'az' ? 'A–Z' : sortBy === 'za' ? 'Z–A' : sortBy.charAt(0).toUpperCase() + sortBy.slice(1)}
                    </Text>
                  </TouchableOpacity>

                  {(['list', 'grid', 'compact'] as const).map((mode, idx) => {
                    const isModeActive = viewMode === mode;
                    const modeIcons = {
                      list: 'list.bullet',
                      grid: 'square.grid.2x2.fill',
                      compact: 'square.grid.3x3.fill',
                    };
                    return (
                      <TouchableOpacity
                        key={mode}
                        activeOpacity={0.85}
                        onPress={() => setViewMode(mode)}
                        style={[
                          styles.toolbarIconCell,
                          (idx < 2 || isOwner) && { borderRightWidth: 1.5, borderRightColor: surface.border },
                          { backgroundColor: isModeActive ? MatureTones.plum.highlight : surface.blockElevated },
                        ]}>
                        <IconSymbol
                          name={modeIcons[mode] as any}
                          size={14}
                          color={isModeActive ? '#fff5ff' : surface.inkMuted}
                        />
                      </TouchableOpacity>
                    );
                  })}
                </>
              )}

              {isOwner && (
                <TouchableOpacity
                  style={[styles.toolbarAddCell, { backgroundColor: MatureTones.plum.highlight }]}
                  onPress={() => {
                    loadLibrary();
                    setIsManageModalVisible(true);
                  }}
                  activeOpacity={0.85}>
                  <IconSymbol name="plus" size={14} color="#fff5ff" />
                  <Text style={styles.toolbarAddText}>Add Stories</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          {/* ─── STORIES LIST ─── */}
          {!isRankedMode && (
            <View style={viewMode !== 'list' || isWide ? styles.gridContainer : styles.storiesListWrap}>
              {sortedStories.length === 0 ? (
                <View
                  style={[
                    styles.emptyBrutalCard,
                    { width: '100%', backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab },
                  ]}>
                  <IconSymbol name="folder.fill" size={34} color={accentColor} />
                  <Text style={[styles.emptyTitle, { color: surface.ink }]}>Collection is empty</Text>
                  <Text style={[styles.emptyText, { color: surface.inkMuted }]}>
                    {isOwner
                      ? 'Tap "Add Stories" above to start organizing titles in this collection.'
                      : 'This collection does not have any stories yet.'}
                  </Text>
                </View>
              ) : (
                sortedStories.map((story: any) => {
                  const userProg = userProgressMap[story._id];
                  const tone = getMatureTone(userProg?.status);
                  const isEpisodic = story.type === 'Anime' || story.type === 'Series';

                  if (viewMode === 'grid') {
                    return (
                      <View
                        key={story._id}
                        style={[
                          styles.brutalGridCard,
                          cardWidth ? { width: cardWidth } : undefined,
                          { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab },
                        ]}>
                        <TouchableOpacity
                          activeOpacity={0.9}
                          onPress={() => router.push(`/story/${story._id}` as any)}
                          style={[styles.brutalGridCover, { backgroundColor: surface.blockRecessed, borderBottomColor: surface.border }]}>
                          {story.coverImage ? (
                            <Image
                              source={{ uri: api.resolveImageUrl(story.coverImage) }}
                              style={StyleSheet.absoluteFill}
                              contentFit="cover"
                            />
                          ) : (
                            <View style={styles.centerEmpty}>
                              <IconSymbol name="book.fill" size={28} color={surface.inkDim} />
                            </View>
                          )}
                          {userProg && (
                            <TouchableOpacity
                              style={[styles.gridFavTag, { backgroundColor: tone.base, borderColor: surface.cardSlab }]}
                              onPress={() => handleToggleFavorite(story._id)}>
                              <IconSymbol
                                name={userProg.isFavorite ? 'heart.fill' : 'heart'}
                                size={11}
                                color={userProg.isFavorite ? '#ff4b7b' : '#fff5ff'}
                              />
                            </TouchableOpacity>
                          )}
                        </TouchableOpacity>

                        <View style={[styles.brutalSplitStrip, { borderBottomColor: surface.border }]}>
                          <View style={[styles.splitCellLeft, { backgroundColor: tone.base, borderRightColor: surface.border }]}>
                            <Text style={[styles.splitCellText, { color: tone.text }]} numberOfLines={1}>
                              {(userProg?.status || story.type || 'STORY').toUpperCase()}
                            </Text>
                          </View>
                          <View style={[styles.splitCellRight, { backgroundColor: surface.blockElevated }]}>
                            <Text style={[styles.splitCellText, { color: surface.inkMuted }]} numberOfLines={1}>
                              {userProg
                                ? isEpisodic
                                  ? `S${userProg.currentSeason || 1} E${userProg.currentChapter || 0}`
                                  : `CH.${userProg.currentChapter || 0}`
                                : story.totalChapters
                                ? `${story.totalChapters} CH`
                                : '—'}
                            </Text>
                          </View>
                        </View>

                        <TouchableOpacity
                          activeOpacity={0.9}
                          onPress={() => router.push(`/story/${story._id}` as any)}
                          style={styles.brutalGridBody}>
                          <Text style={[styles.gridTitle, { color: surface.ink }]} numberOfLines={2}>
                            {story.title}
                          </Text>
                        </TouchableOpacity>

                        {isOwner && (
                          <TouchableOpacity
                            activeOpacity={0.85}
                            onPress={() => handleRemoveFromCollection(story._id)}
                            style={[styles.gridRemoveCell, { backgroundColor: MatureTones.crimson.highlight, borderTopColor: surface.border }]}>
                            <IconSymbol name="minus" size={13} color="#fff5ff" />
                            <Text style={styles.gridRemoveText}>Remove</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    );
                  }

                  if (viewMode === 'compact') {
                    return (
                      <TouchableOpacity
                        key={story._id}
                        activeOpacity={0.85}
                        onPress={() => router.push(`/story/${story._id}` as any)}
                        style={[
                          styles.compactBrutalCard,
                          cardWidth ? { width: cardWidth } : undefined,
                          { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab },
                        ]}>
                        <View style={[styles.compactCoverCell, { backgroundColor: surface.blockRecessed, borderBottomColor: surface.border }]}>
                          {story.coverImage ? (
                            <Image
                              source={{ uri: api.resolveImageUrl(story.coverImage) }}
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
                            {story.title}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    );
                  }

                  return (
                    <FacetedMediaCard
                      key={story._id}
                      style={cardWidth ? { width: cardWidth } : undefined}
                      coverUri={story.coverImage ? api.resolveImageUrl(story.coverImage) : undefined}
                      tone={tone}
                      onPress={() => router.push(`/story/${story._id}` as any)}
                      rightRail={
                        isOwner || userProg ? (
                          <View style={styles.cardActionRail}>
                            {userProg && (
                              <TouchableOpacity
                                activeOpacity={0.8}
                                style={[
                                  styles.cardHeartCell,
                                  {
                                    backgroundColor: userProg.isFavorite
                                      ? 'rgba(200, 90, 106, 0.18)'
                                      : 'rgba(255, 255, 255, 0.05)',
                                    borderBottomColor: tone.accent,
                                    borderBottomWidth: isOwner ? 1.5 : 0,
                                  },
                                  !isOwner && { flex: 1, height: undefined },
                                ]}
                                onPress={(e) => {
                                  e.stopPropagation();
                                  handleToggleFavorite(story._id);
                                }}>
                                <IconSymbol
                                  name={userProg.isFavorite ? 'heart.fill' : 'heart'}
                                  size={15}
                                  color={userProg.isFavorite ? '#FF5C77' : tone.text}
                                />
                              </TouchableOpacity>
                            )}
                            {isOwner && (
                              <TouchableOpacity
                                activeOpacity={0.85}
                                style={[styles.cardRemoveCell, { backgroundColor: MatureTones.crimson.highlight }]}
                                onPress={(e) => {
                                  e.stopPropagation();
                                  handleRemoveFromCollection(story._id);
                                }}>
                                <IconSymbol name="minus" size={18} color="#fff5ff" />
                              </TouchableOpacity>
                            )}
                          </View>
                        ) : undefined
                      }>
                      <View style={facetStyles.info}>
                        <Text style={facetStyles.title} numberOfLines={1}>
                          {story.title}
                        </Text>
                        <Text style={facetStyles.author} numberOfLines={1}>
                          {story.author || story.type || 'Story'}
                        </Text>
                        <View style={facetStyles.meta}>
                          <View style={[facetStyles.statusPill, { backgroundColor: tone.accent }]}>
                            <View style={[facetStyles.statusDot, { backgroundColor: tone.highlight }]} />
                            <Text style={[facetStyles.statusText, { color: tone.text }]} numberOfLines={1}>
                              {(userProg?.status || 'NOT IN LIBRARY').toUpperCase()}
                            </Text>
                          </View>
                          {userProg?.isPrivate && (
                            <View style={[facetStyles.statusPill, { backgroundColor: tone.accent }]}>
                              <IconSymbol name="lock.fill" size={9} color={tone.text} />
                            </View>
                          )}
                          <Text style={facetStyles.chapter} numberOfLines={1}>
                            {isEpisodic
                              ? `S${userProg?.currentSeason || 1} E${userProg?.currentChapter || 0}`
                              : `Ch. ${userProg?.currentChapter || 0}`}
                            {story.totalChapters ? ` / ${story.totalChapters}` : ''}
                          </Text>
                        </View>
                      </View>
                    </FacetedMediaCard>
                  );
                })
              )}
            </View>
          )}
        </View>
      </ScrollView>

      {/* ─── RANKED MODE (outside ScrollView) ─── */}
      {isRankedMode && (
        <View style={{ flex: 1, overflow: 'hidden', zIndex: 1 }}>
          <View style={styles.rankedOuterWrap}>
            {isPendingRanked || isRankedMode !== renderedRankedMode ? (
              <LibrarySkeleton section="Ranked" />
            ) : storyCount === 0 ? (
              <View
                style={[
                  styles.emptyBrutalCard,
                  { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab, marginHorizontal: Spacing.md },
                ]}>
                <IconSymbol name="folder.fill" size={34} color={accentColor} />
                <Text style={[styles.emptyTitle, { color: surface.ink }]}>Collection is empty</Text>
                <Text style={[styles.emptyText, { color: surface.inkMuted }]}>
                  Add stories first, then rank them here.
                </Text>
              </View>
            ) : (
              <>
                <View
                  style={[
                    styles.rankedHintBar,
                    { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab },
                  ]}>
                  <View style={[styles.rankedHintCell, { borderRightColor: surface.border }]}>
                    <View style={[styles.rankedHintBadge, { backgroundColor: MatureTones.plum.base, borderColor: surface.border }]}>
                      <Text style={[styles.rankedHintBadgeText, { color: MatureTones.plum.highlight }]}>#</Text>
                    </View>
                    <Text style={[styles.rankedHintText, { color: surface.inkMuted }]}>Jump</Text>
                  </View>
                  <View style={[styles.rankedHintCell, { borderRightColor: surface.border }]}>
                    <IconSymbol name="arrow.up" size={11} color={MatureTones.slate.highlight} />
                    <IconSymbol name="arrow.down" size={11} color={MatureTones.slate.highlight} />
                    <Text style={[styles.rankedHintText, { color: surface.inkMuted }]}>Step</Text>
                  </View>
                  <View style={[styles.rankedHintCell, { borderRightWidth: 0 }]}>
                    <IconSymbol name="line.3.horizontal" size={12} color={MatureTones.umber.highlight} />
                    <Text style={[styles.rankedHintText, { color: surface.inkMuted }]}>Hold Drag</Text>
                  </View>
                </View>
                <DraggableRankedList
                  items={rankedCollectionItems}
                  onReorder={handleReorderCollectionStories}
                  savingItemId={savingRankId}
                  contentContainerStyle={{ paddingBottom: 40, paddingTop: 4, paddingHorizontal: Spacing.md }}
                />
              </>
            )}
          </View>
        </View>
      )}

      {/* ─── ADD STORIES MODAL (Search + Filter + Multi-Select) ─── */}
      <Modal
        visible={isManageModalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setIsManageModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: surface.block, borderColor: surface.border }]}>
            {/* Header */}
            <View style={[styles.modalHeader, { backgroundColor: surface.deckSurface, borderBottomColor: surface.border }]}>
              <View style={styles.modalTitleGroup}>
                <Text style={[styles.modalTitle, { color: surface.ink }]}>Add to Collection</Text>
                {selectedStoryIds.length > 0 && (
                  <View style={[styles.modalSelBadge, { backgroundColor: MatureTones.plum.highlight }]}>
                    <Text style={styles.modalSelBadgeText}>{selectedStoryIds.length} SELECTED</Text>
                  </View>
                )}
              </View>
              <TouchableOpacity
                style={[styles.modalCloseBtn, { backgroundColor: surface.blockElevated, borderColor: surface.border }]}
                onPress={() => setIsManageModalVisible(false)}>
                <IconSymbol name="xmark" size={16} color={surface.ink} />
              </TouchableOpacity>
            </View>

            {/* Search & Quick Filters */}
            {!isLibraryLoading && libraryStories.length > 0 && (
              <View style={[styles.modalControlsBox, { backgroundColor: surface.deckSurface, borderBottomColor: surface.border }]}>
                <View style={[styles.modalSearchRow, { backgroundColor: surface.blockRecessed, borderColor: surface.border }]}>
                  <IconSymbol name="magnifyingglass" size={15} color={surface.inkMuted} />
                  <TextInput
                    style={[styles.modalSearchInput, { color: surface.ink }]}
                    placeholder="Search your library..."
                    placeholderTextColor={surface.inkDim}
                    value={modalSearchQuery}
                    onChangeText={setModalSearchQuery}
                  />
                  {modalSearchQuery.length > 0 && (
                    <TouchableOpacity onPress={() => setModalSearchQuery('')}>
                      <IconSymbol name="xmark.circle.fill" size={15} color={surface.inkMuted} />
                    </TouchableOpacity>
                  )}
                </View>

                <View style={[styles.modalFilterTabs, { borderColor: surface.border }]}>
                  {(['All', 'Reading', 'Completed', 'Favorites'] as const).map((tab, idx) => {
                    const isActive = modalStatusFilter === tab;
                    return (
                      <TouchableOpacity
                        key={tab}
                        activeOpacity={0.8}
                        onPress={() => setModalStatusFilter(tab)}
                        style={[
                          styles.modalFilterTab,
                          idx < 3 && { borderRightWidth: 1.5, borderRightColor: surface.border },
                          { backgroundColor: isActive ? MatureTones.plum.base : surface.blockRecessed },
                        ]}>
                        <Text
                          style={[
                            styles.modalFilterTabText,
                            { color: isActive ? MatureTones.plum.text : surface.inkMuted },
                          ]}
                          numberOfLines={1}>
                          {tab.toUpperCase()}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <View style={styles.modalSubBar}>
                  <Text style={[styles.modalAvailText, { color: surface.inkMuted }]}>
                    {filteredLibraryStories.length} available
                  </Text>
                  {filteredLibraryStories.length > 0 && (
                    <TouchableOpacity onPress={handleToggleSelectAllVisible}>
                      <Text style={[styles.modalSelectAllText, { color: MatureTones.plum.highlight }]}>
                        {filteredLibraryStories.every((p) => selectedStoryIds.includes(p.story._id))
                          ? 'Deselect visible'
                          : 'Select all visible'}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            )}

            {/* List */}
            {isLibraryLoading ? (
              <ActivityIndicator size="small" color={MatureTones.plum.highlight} style={{ margin: 28 }} />
            ) : libraryStories.length === 0 ? (
              <View style={styles.modalEmpty}>
                <IconSymbol name="checkmark.circle.fill" size={32} color={MatureTones.mineral.highlight} />
                <Text style={[styles.modalEmptyText, { color: surface.inkMuted }]}>
                  All stories from your library are already in this collection.
                </Text>
              </View>
            ) : filteredLibraryStories.length === 0 ? (
              <View style={styles.modalEmpty}>
                <IconSymbol name="magnifyingglass" size={30} color={surface.inkDim} />
                <Text style={[styles.modalEmptyText, { color: surface.inkMuted }]}>
                  No matching stories found in your library.
                </Text>
              </View>
            ) : (
              <FlatList
                data={filteredLibraryStories}
                keyExtractor={(item) => item._id}
                contentContainerStyle={styles.modalList}
                renderItem={({ item }) => {
                  const isSelected = selectedStoryIds.includes(item.story._id);
                  const sTone = getMatureTone(item.status);
                  const isEpisodic = item.story.type === 'Anime' || item.story.type === 'Series';

                  return (
                    <TouchableOpacity
                      activeOpacity={0.82}
                      style={[
                        styles.modalItem,
                        { borderBottomColor: surface.border },
                        isSelected && { backgroundColor: MatureTones.plum.base },
                      ]}
                      onPress={() => toggleStorySelection(item.story._id)}>
                      <View style={[styles.modalCoverBox, { backgroundColor: surface.blockRecessed, borderColor: surface.border }]}>
                        <Image
                          source={{ uri: api.resolveImageUrl(item.story.coverImage) }}
                          style={StyleSheet.absoluteFill}
                          contentFit="cover"
                        />
                      </View>
                      <View style={styles.modalItemInfo}>
                        <Text style={[styles.modalItemTitle, { color: surface.ink }]} numberOfLines={1}>
                          {item.story.title}
                        </Text>
                        <View style={styles.modalItemMetaRow}>
                          <View style={[styles.modalStatusChip, { backgroundColor: sTone.base, borderColor: surface.border }]}>
                            <Text style={[styles.modalStatusChipText, { color: sTone.text }]}>{item.status}</Text>
                          </View>
                          <Text style={[styles.modalItemSub, { color: surface.inkMuted }]}>
                            {isEpisodic ? `S${item.currentSeason || 1} E${item.currentChapter}` : `Ch. ${item.currentChapter}`}
                          </Text>
                        </View>
                      </View>
                      <View
                        style={[
                          styles.modalCheckBox,
                          {
                            backgroundColor: isSelected ? MatureTones.plum.highlight : surface.blockRecessed,
                            borderColor: isSelected ? MatureTones.plum.highlight : surface.border,
                          },
                        ]}>
                        {isSelected && <IconSymbol name="checkmark" size={14} color="#fff5ff" />}
                      </View>
                    </TouchableOpacity>
                  );
                }}
              />
            )}

            {/* Sticky 2-Cell Flush Footer */}
            {!isLibraryLoading && libraryStories.length > 0 && (
              <View style={[styles.modalFooterRow, { borderTopColor: surface.border }]}>
                <TouchableOpacity
                  activeOpacity={0.8}
                  style={[styles.modalCancelBtn, { backgroundColor: surface.blockElevated, borderRightColor: surface.border }]}
                  onPress={() => setIsManageModalVisible(false)}>
                  <Text style={[styles.modalCancelText, { color: surface.ink }]}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  activeOpacity={0.85}
                  disabled={selectedStoryIds.length === 0 || isAddingSelected}
                  style={[
                    styles.modalConfirmBtn,
                    {
                      backgroundColor:
                        selectedStoryIds.length > 0 ? MatureTones.plum.highlight : surface.blockRecessed,
                      opacity: selectedStoryIds.length === 0 || isAddingSelected ? 0.5 : 1,
                    },
                  ]}
                  onPress={handleBatchAddToCollection}>
                  <IconSymbol name="plus" size={14} color="#fff5ff" />
                  <Text style={styles.modalConfirmText}>
                    {isAddingSelected
                      ? 'Adding...'
                      : selectedStoryIds.length === 0
                        ? 'Select Stories'
                        : `Add ${selectedStoryIds.length} ${selectedStoryIds.length === 1 ? 'Story' : 'Stories'}`}
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* ─── JUMP TO RANK MODAL ─── */}
      <Modal
        visible={isRankModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setIsRankModalVisible(false)}>
        <View style={styles.rankModalOverlay}>
          <View
            style={[
              styles.rankModalCard,
              { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab },
            ]}>
            <View style={[styles.rankModalHeader, { backgroundColor: MatureTones.plum.base, borderBottomColor: surface.border }]}>
              <Text style={[styles.rankModalTitle, { color: MatureTones.plum.text }]}>MOVE TO RANK</Text>
            </View>
            <View style={styles.rankModalBody}>
              <Text style={[styles.rankModalSub, { color: surface.inkMuted }]}>
                Enter a position between 1 and {storyCount}
              </Text>
              <TextInput
                style={[
                  styles.rankModalInput,
                  { backgroundColor: surface.blockRecessed, borderColor: surface.border, color: surface.ink },
                ]}
                keyboardType="number-pad"
                value={rankInputText}
                onChangeText={setRankInputText}
                autoFocus
                selectTextOnFocus
              />
            </View>
            <View style={[styles.rankModalActions, { borderTopColor: surface.border }]}>
              <TouchableOpacity
                style={[styles.rankModalBtn, { backgroundColor: surface.blockElevated, borderRightColor: surface.border, borderRightWidth: 1.5 }]}
                onPress={() => setIsRankModalVisible(false)}>
                <Text style={[styles.rankModalBtnText, { color: surface.ink }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.rankModalBtn, { backgroundColor: MatureTones.plum.highlight }]}
                onPress={handleSaveCollectionRank}>
                <Text style={[styles.rankModalBtnText, { color: '#fff5ff' }]}>Move</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <ConfirmModal
        visible={isConfirmVisible}
        title={confirmConfig?.title || ''}
        message={confirmConfig?.message || ''}
        onConfirm={() => {
          confirmConfig?.onConfirm();
          setIsConfirmVisible(false);
        }}
        onCancel={() => setIsConfirmVisible(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: {
    paddingHorizontal: Spacing.md,
    paddingTop: 10,
    paddingBottom: 60,
  },
  innerColumn: {
    maxWidth: 1220,
    width: '100%',
    alignSelf: 'center',
    gap: 12,
  },
  brutalCard: {
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 3, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 6,
  },
  centerEmpty: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  // Top Nav Row
  topNavRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    height: 44,
    borderBottomWidth: 1.5,
  },
  topNavIconCell: {
    width: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1.5,
  },
  topNavTitleCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
  },
  colorDot: { width: 8, height: 8, borderRadius: 4 },
  topNavLabel: { fontSize: 11, fontWeight: '900', letterSpacing: 0.8 },
  topNavRightGroup: { flexDirection: 'row', alignItems: 'stretch' },
  topNavCloneCell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    borderLeftWidth: 1.5,
  },
  topNavCloneText: { fontSize: 10.5, fontWeight: '900', letterSpacing: 0.5 },

  // Hero Split
  heroSplitRow: {
    flexDirection: 'row',
    minHeight: 116,
  },
  heroMosaicCell: {
    width: 116,
    borderRightWidth: 1.5,
  },
  mosaicGrid: { flex: 1, flexDirection: 'row', flexWrap: 'wrap' },
  mosaicImg: { width: '50%', height: '50%', borderWidth: 0.5 },
  mosaicImgFull: { width: '100%', height: '100%' },
  mosaicImgHalf: { width: '50%', height: '100%' },
  mosaicImgHalfHeight: { width: '100%', height: '50%' },
  heroInfoCell: {
    flex: 1,
    padding: 14,
    justifyContent: 'center',
    gap: 6,
  },
  heroAccentStrip: {
    width: 32,
    height: 4,
    borderRadius: 2,
  },
  heroName: {
    fontSize: 21,
    fontWeight: '900',
    letterSpacing: -0.4,
    lineHeight: 25,
  },
  heroDescription: {
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 17,
  },

  // 3-Cell Stats Row
  statsRow: {
    flexDirection: 'row',
    borderTopWidth: 1.5,
    height: 36,
  },
  statCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 6,
    borderRightWidth: 1.5,
  },
  statText: { fontSize: 10, fontWeight: '900', letterSpacing: 0.4 },

  // Controls Bento Box (Mode Tabs + Action Bar)
  modeTabsRow: {
    flexDirection: 'row',
    height: 40,
    borderBottomWidth: 1.5,
  },
  modeTabCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRightWidth: 1.5,
  },
  modeTabText: {
    fontSize: 12.5,
    fontWeight: '900',
  },
  toolbarRow: {
    flexDirection: 'row',
    height: 42,
  },
  toolbarCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  toolbarText: { fontSize: 12, fontWeight: '800' },
  toolbarIconCell: {
    width: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolbarAddCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  toolbarAddText: { color: '#fff5ff', fontSize: 12, fontWeight: '900' },

  // Grid & Compact Cards
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  brutalGridCard: {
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
    justifyContent: 'center',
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
  gridRemoveCell: {
    height: 32,
    borderTopWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  gridRemoveText: {
    color: '#fff5ff',
    fontSize: 11,
    fontWeight: '900',
  },
  compactBrutalCard: {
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

  // Stories List & Ranked
  storiesListWrap: { gap: 2 },
  cardActionRail: {
    flex: 1,
    width: '100%',
  },
  cardHeartCell: {
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardRemoveCell: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankedOuterWrap: {
    maxWidth: 1220,
    width: '100%',
    alignSelf: 'center',
    flex: 1,
  },
  rankedHintBar: {
    flexDirection: 'row',
    alignItems: 'stretch',
    height: 32,
    marginHorizontal: Spacing.md,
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
  rankedCardMargin: { marginHorizontal: Spacing.md },
  rankModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(13, 9, 16, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.lg,
  },
  rankModalCard: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 3, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 10,
  },
  rankModalHeader: { paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1.5 },
  rankModalTitle: { fontSize: 11, fontWeight: '900', letterSpacing: 0.7 },
  rankModalBody: { padding: 16, gap: 10 },
  rankModalSub: { fontSize: 13, fontWeight: '600' },
  rankModalInput: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1.5,
    fontSize: 16,
    fontWeight: '900',
    textAlign: 'center',
  },
  rankModalActions: { flexDirection: 'row', height: 44, borderTopWidth: 1.5 },
  rankModalBtn: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  rankModalBtnText: { fontSize: 13, fontWeight: '900' },
  rankedRightControls: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  removePillBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dragHandleBtn: { paddingHorizontal: 6, paddingVertical: 12 },

  // Empty
  emptyBrutalCard: {
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 28,
    alignItems: 'center',
    gap: 8,
    shadowOffset: { width: 3, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
  },
  emptyTitle: { fontSize: 16, fontWeight: '900' },
  emptyText: { fontSize: 13, textAlign: 'center', lineHeight: 19 },

  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(13, 9, 16, 0.72)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    height: '80%',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1.5,
    borderLeftWidth: 1.5,
    borderRightWidth: 1.5,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: 1.5,
  },
  modalTitleGroup: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  modalTitle: { fontSize: 17, fontWeight: '900' },
  modalSelBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  modalSelBadgeText: { color: '#fff5ff', fontSize: 9.5, fontWeight: '900', letterSpacing: 0.4 },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalControlsBox: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1.5,
    gap: 8,
  },
  modalSearchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    height: 38,
    borderRadius: 9,
    borderWidth: 1.5,
  },
  modalSearchInput: { flex: 1, fontSize: 13.5, fontWeight: '700' },
  modalFilterTabs: {
    flexDirection: 'row',
    height: 32,
    borderRadius: 8,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  modalFilterTab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  modalFilterTabText: { fontSize: 9.5, fontWeight: '900', letterSpacing: 0.4 },
  modalSubBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 2,
  },
  modalAvailText: { fontSize: 11, fontWeight: '700' },
  modalSelectAllText: { fontSize: 11.5, fontWeight: '900' },
  modalList: { paddingBottom: 16 },
  modalItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1.5,
    gap: 12,
  },
  modalCoverBox: {
    width: 42,
    height: 58,
    borderRadius: 8,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  modalItemInfo: { flex: 1, gap: 4 },
  modalItemTitle: { fontSize: 14, fontWeight: '900' },
  modalItemMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  modalStatusChip: { paddingHorizontal: 6, paddingVertical: 1.5, borderRadius: 4, borderWidth: 1 },
  modalStatusChipText: { fontSize: 9.5, fontWeight: '900', textTransform: 'uppercase' },
  modalItemSub: { fontSize: 11.5, fontWeight: '700' },
  modalCheckBox: {
    width: 26,
    height: 26,
    borderRadius: 7,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalFooterRow: {
    flexDirection: 'row',
    height: 48,
    borderTopWidth: 1.5,
  },
  modalCancelBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1.5,
  },
  modalCancelText: { fontSize: 13, fontWeight: '800' },
  modalConfirmBtn: {
    flex: 1.6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  modalConfirmText: { color: '#fff5ff', fontSize: 13, fontWeight: '900' },
  modalEmpty: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 10 },
  modalEmptyText: { textAlign: 'center', fontSize: 13.5, lineHeight: 19 },
});
