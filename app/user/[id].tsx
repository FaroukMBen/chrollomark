import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Head from 'expo-router/head';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ConfirmModal } from '@/components/ui/confirm-modal';
import { FacetedMediaCard, facetStyles } from '@/components/ui/faceted-media-card';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { ReportModal, ReportTarget } from '@/components/ui/report-modal';
import { Bento, MatureTones, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { api } from '@/services/api';
import { useAuth } from '@/store/AuthContext';
import { useSocket } from '@/store/SocketContext';
import { useToast } from '@/store/ToastContext';

export default function UserProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colorScheme = useColorScheme();
  const surface = Bento[colorScheme ?? 'dark'];
  const { width } = useWindowDimensions();
  const isWide = width >= 900;
  const contentWidth = Math.min(width, 1220) - Spacing.md * 2;
  const listCardWidth = isWide ? Math.floor((contentWidth - 10) / 2) : undefined;
  const compactCols = width >= 768 ? 6 : 3;
  const compactCardWidth = Math.floor((contentWidth - 10 * (compactCols - 1)) / compactCols);
  const router = useRouter();
  const { showToast } = useToast();
  const { socket } = useSocket();
  const { user: currentUser } = useAuth();

  const [profile, setProfile] = useState<any>(null);
  const [collections, setCollections] = useState<any[]>([]);
  const [progress, setProgress] = useState<any[]>([]);
  const [mutualFriends, setMutualFriends] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'progress' | 'collections' | 'mutual'>('progress');
  const [viewMode, setViewMode] = useState<'list' | 'grid' | 'compact'>('list');
  const [showHidden, setShowHidden] = useState(false);
  const [addedStoryIds, setAddedStoryIds] = useState<Set<string>>(new Set());
  const [addingStoryId, setAddingStoryId] = useState<string | null>(null);
  const [isConfirmVisible, setIsConfirmVisible] = useState(false);
  const [confirmConfig, setConfirmConfig] = useState<{ title: string; message: string; onConfirm: () => void } | null>(null);
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [profileData, collectionsData] = await Promise.all([
        api.getUserProfile(id),
        api.getUserCollections(id),
      ]);
      setProfile(profileData);
      setCollections(collectionsData);
      setMutualFriends(profileData.mutualFriends || []);

      // Try to load progress (requires friendship)
      try {
        const progressData = await api.getUserProgress(id, showHidden);
        setProgress(progressData);
      } catch {
        // Not friends, can't see progress
      }
    } catch (error) {
      console.log('Error:', error);
    } finally {
      setIsLoading(false);
    }
  }, [id, showHidden]);

  const showConfirm = (title: string, message: string, onConfirm: () => void) => {
    setConfirmConfig({ title, message, onConfirm });
    setIsConfirmVisible(true);
  };

  const handleAction = async (action: 'send' | 'cancel' | 'accept' | 'decline' | 'remove') => {
    try {
      if (action === 'send') await api.sendFriendRequest(id);
      else if (action === 'cancel' || action === 'decline') await api.cancelFriendRequest(profile.requestStatus.requestId);
      else if (action === 'accept') await api.respondToFriendRequest(profile.requestStatus.requestId, 'accept');
      else if (action === 'remove') await api.removeFriend(id);

      await loadData();
    } catch (error: any) {
      showToast({ message: error.message, type: 'error' });
    }
  };

  const cloneCollection = async (collectionId: string, name: string) => {
    try {
      await api.cloneCollection(collectionId);
      showToast({ message: `Collection "${name}" cloned!`, type: 'success' });
      router.push('/(tabs)/library' as any);
    } catch (error: any) {
      showToast({ message: error.message, type: 'error' });
    }
  };

  const handleAddStoryToLibrary = async (storyId: string) => {
    if (!storyId || addingStoryId) return;
    try {
      setAddingStoryId(storyId);
      await api.updateProgress({ storyId, status: 'Plan to Read' });
      setAddedStoryIds((prev) => new Set(prev).add(storyId));
      showToast({ message: 'Added to your library!', type: 'success' });
    } catch (error: any) {
      showToast({ message: error.message || 'Failed to add story', type: 'error' });
    } finally {
      setAddingStoryId(null);
    }
  };

  useEffect(() => { loadData(); }, [loadData]);

  // Listen for real-time progress updates from this user
  useEffect(() => {
    if (socket && id) {
      const handleProgressUpdate = (update: any) => {
        if (update.userId === id) {
          // The user we are viewing updated their progress
          loadData();
        }
      };

      socket.on('progress_update', handleProgressUpdate);
      return () => {
        socket.off('progress_update', handleProgressUpdate);
      };
    }
  }, [socket, id, loadData]);

  if (isLoading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: surface.canvas }]}>
        <ActivityIndicator size="large" color={MatureTones.mineral.highlight} style={{ marginTop: 100 }} />
      </SafeAreaView>
    );
  }

  if (!profile) return null;

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.container, { backgroundColor: surface.canvas }]}>
      <Head>
        <title>{`@${profile.user?.username || 'Reader'} — ChrolloMark Profile`}</title>
        <meta
          name="description"
          content={
            profile.user?.bio
              ? profile.user.bio.slice(0, 155)
              : `View @${profile.user?.username || 'Reader'}'s tracked Manga, Anime, Movies & TV Series on ChrolloMark.`
          }
        />
      </Head>
      {/* ─── Flush Soft-Brutalist Top Header ─── */}
      <View style={styles.topHeaderWrap}>
        <View
          style={[
            styles.brutalTopBar,
            {
              backgroundColor: surface.deckBlock,
              borderColor: surface.borderStrong,
              shadowColor: surface.cardSlab,
            },
          ]}>
          <TouchableOpacity
            style={[styles.topBarIconCell, { borderRightColor: surface.borderStrong }]}
            onPress={() => router.back()}>
            <IconSymbol name="arrow.left" size={18} color={surface.ink} />
          </TouchableOpacity>

          <View style={styles.topBarCenter}>
            <Text style={[styles.topBarTitle, { color: surface.ink }]} numberOfLines={1}>
              @{profile.user?.username}
            </Text>
          </View>

          {currentUser?.role === 'admin' && (
            <TouchableOpacity
              style={[
                styles.topBarIconCellRight,
                {
                  borderLeftColor: surface.borderStrong,
                  backgroundColor: showHidden ? MatureTones.crimson.base : surface.deckBlockRecessed,
                },
              ]}
              onPress={() => setShowHidden(!showHidden)}>
              <IconSymbol
                name={showHidden ? 'eye.fill' : 'eye.slash.fill'}
                size={17}
                color={showHidden ? MatureTones.crimson.highlight : surface.inkMuted}
              />
            </TouchableOpacity>
          )}
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* ─── Unified Soft-Brutalist Hero Profile Card ─── */}
        <View
          style={[
            styles.brutalHeroCard,
            {
              backgroundColor: surface.block,
              borderColor: surface.borderStrong,
              shadowColor: surface.cardSlab,
            },
          ]}>
          {/* Band 1: Avatar + Name + Bio */}
          <View style={styles.heroTopBand}>
            {profile.user?.avatar ? (
              <Image
                source={{ uri: api.resolveImageUrl(profile.user.avatar) }}
                style={[styles.heroAvatarImg, { borderColor: surface.borderStrong }]}
                contentFit="cover"
              />
            ) : (
              <View style={[styles.heroAvatarBox, { backgroundColor: MatureTones.mineral.base, borderColor: surface.borderStrong }]}>
                <Text style={[styles.heroAvatarText, { color: MatureTones.mineral.text }]}>
                  {profile.user?.username?.[0]?.toUpperCase() || '?'}
                </Text>
              </View>
            )}

            <View style={styles.heroInfoCol}>
              <Text style={[styles.heroName, { color: surface.ink }]} numberOfLines={1}>
                {profile.user?.username}
              </Text>
              {profile.user?.bio ? (
                <Text style={[styles.heroBio, { color: surface.inkMuted }]} numberOfLines={3}>
                  {profile.user.bio}
                </Text>
              ) : (
                <Text style={[styles.heroBio, { color: surface.inkDim, fontStyle: 'italic' }]}>
                  No bio yet
                </Text>
              )}
            </View>
          </View>

          {/* Band 2: Flush 4-Cell Stats Strip */}
          <View style={[styles.statsBand, { borderTopColor: surface.borderStrong }]}>
            {[
              { label: 'STORIES', value: profile.stats.totalStories, color: MatureTones.slate.highlight },
              { label: 'FINISHED', value: profile.stats.completed, color: MatureTones.mineral.highlight },
              { label: 'CHAPTERS', value: profile.stats.totalChaptersRead, color: MatureTones.umber.highlight },
              { label: 'FRIENDS', value: profile.friendCount, color: MatureTones.plum.highlight },
            ].map((stat, idx) => (
              <View
                key={stat.label}
                style={[
                  styles.statCell,
                  idx < 3 && { borderRightWidth: 1.5, borderRightColor: surface.borderStrong },
                ]}>
                <Text style={[styles.statValue, { color: stat.color }]}>{stat.value}</Text>
                <Text style={[styles.statLabel, { color: surface.inkMuted }]}>{stat.label}</Text>
              </View>
            ))}
          </View>

          {/* Band 3: Flush Friendship Action */}
          {currentUser?._id !== id && (
            <View style={[styles.friendActionBand, { borderTopColor: surface.borderStrong }]}>
              {profile.isFriend ? (
                <TouchableOpacity
                  activeOpacity={0.85}
                  style={[styles.friendActionBtn, { backgroundColor: MatureTones.crimson.base }]}
                  onPress={() => showConfirm('Remove Friend', 'Are you sure you want to remove this friend?', () => handleAction('remove'))}>
                  <IconSymbol name="person.badge.minus" size={15} color={MatureTones.crimson.highlight} />
                  <Text style={[styles.friendActionText, { color: MatureTones.crimson.text }]}>REMOVE FRIEND</Text>
                </TouchableOpacity>
              ) : profile.requestStatus?.sent ? (
                <TouchableOpacity
                  activeOpacity={0.85}
                  style={[styles.friendActionBtn, { backgroundColor: surface.blockRecessed }]}
                  onPress={() => handleAction('cancel')}>
                  <Text style={[styles.friendActionText, { color: surface.inkMuted }]}>CANCEL REQUEST</Text>
                </TouchableOpacity>
              ) : profile.requestStatus?.received ? (
                <TouchableOpacity
                  activeOpacity={0.85}
                  style={[styles.friendActionBtn, { backgroundColor: MatureTones.mineral.accent }]}
                  onPress={() => handleAction('accept')}>
                  <IconSymbol name="checkmark.circle.fill" size={15} color={MatureTones.mineral.text} />
                  <Text style={[styles.friendActionText, { color: MatureTones.mineral.text }]}>ACCEPT REQUEST</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  activeOpacity={0.85}
                  style={[styles.friendActionBtn, { backgroundColor: MatureTones.mineral.accent }]}
                  onPress={() => handleAction('send')}>
                  <IconSymbol name="person.badge.plus" size={15} color={MatureTones.mineral.text} />
                  <Text style={[styles.friendActionText, { color: MatureTones.mineral.text }]}>ADD FRIEND</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                activeOpacity={0.85}
                style={[
                  styles.reportUserCell,
                  { borderLeftColor: surface.borderStrong, backgroundColor: surface.blockRecessed },
                ]}
                onPress={() =>
                  setReportTarget({
                    targetType: 'user',
                    targetId: String(id),
                    targetLabel: profile?.user?.username || 'User',
                  })
                }>
                <IconSymbol name="exclamationmark.triangle" size={16} color={surface.inkMuted} />
              </TouchableOpacity>
            </View>
          )}
        </View>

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
        <ReportModal target={reportTarget} onClose={() => setReportTarget(null)} />

        {/* ─── Flush 3-Tab Selector ─── */}
        <View
          style={[
            styles.brutalTabsBox,
            {
              backgroundColor: surface.block,
              borderColor: surface.borderStrong,
              shadowColor: surface.cardSlab,
            },
          ]}>
          {(
            [
              { id: 'progress' as const, label: 'Reading', icon: 'book.fill' as const, tone: MatureTones.slate },
              { id: 'collections' as const, label: 'Collections', icon: 'folder.fill' as const, tone: MatureTones.umber },
              { id: 'mutual' as const, label: mutualFriends.length > 0 ? `Mutual (${mutualFriends.length})` : 'Mutual', icon: 'person.2.fill' as const, tone: MatureTones.mineral },
            ] as const
          ).map((tab, idx) => {
            const isActive = activeTab === tab.id;
            const activeTextColor = tab.tone.highlight === '#ffc64d' ? '#141218' : '#fff5ff';
            return (
              <TouchableOpacity
                key={tab.id}
                style={[
                  styles.brutalTabCell,
                  idx < 2 && { borderRightWidth: 1.5, borderRightColor: surface.borderStrong },
                  isActive ? { backgroundColor: tab.tone.highlight } : { backgroundColor: surface.deckSurface },
                ]}
                onPress={() => setActiveTab(tab.id)}
                activeOpacity={0.85}>
                <IconSymbol
                  name={tab.icon}
                  size={14}
                  color={isActive ? activeTextColor : surface.inkMuted}
                />
                <Text style={[styles.brutalTabText, { color: isActive ? activeTextColor : surface.inkMuted }]}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* ─── Tab Content ─── */}
        <View style={styles.content}>
          {activeTab === 'progress' && (
            (profile.isFriend || currentUser?._id === id) ? (
              <View>
                <View style={styles.sectionTabHeader}>
                  <Text style={[styles.sectionTitleSmall, { color: surface.inkMuted }]}>
                    {progress.length} {progress.length === 1 ? 'TITLE' : 'TITLES'}
                  </Text>
                  <View style={[styles.viewToggle, { backgroundColor: surface.block, borderColor: surface.borderStrong }]}>
                    {(
                      [
                        { mode: 'list' as const, icon: 'list.bullet' as const },
                        { mode: 'grid' as const, icon: 'square.grid.2x2.fill' as const },
                        { mode: 'compact' as const, icon: 'square.grid.3x3.fill' as const },
                      ] as const
                    ).map((item, idx) => {
                      const active = viewMode === item.mode;
                      return (
                        <TouchableOpacity
                          key={item.mode}
                          style={[
                            styles.toggleBtn,
                            idx < 2 && { borderRightWidth: 1.5, borderRightColor: surface.borderStrong },
                            active && { backgroundColor: MatureTones.mineral.base },
                          ]}
                          onPress={() => setViewMode(item.mode)}>
                          <IconSymbol
                            name={item.icon}
                            size={15}
                            color={active ? MatureTones.mineral.highlight : surface.inkMuted}
                          />
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                {(() => {
                  const filteredProgress = showHidden
                    ? progress.filter(p => p.isPrivate)
                    : progress;

                  if (filteredProgress.length === 0) {
                    return (
                      <View style={[styles.emptyCard, { backgroundColor: surface.block, borderColor: surface.borderStrong }]}>
                        <IconSymbol
                          name={showHidden ? 'eye.slash.fill' : 'tray.fill'}
                          size={32}
                          color={surface.inkDim}
                        />
                        <Text style={[styles.emptyText, { color: surface.inkMuted }]}>
                          {showHidden ? 'This user has no hidden stories' : 'No public stories found'}
                        </Text>
                      </View>
                    );
                  }

                  return (
                    <View
                      style={
                        viewMode === 'grid'
                          ? styles.gridContainer
                          : viewMode === 'compact'
                            ? styles.compactGrid
                            : isWide
                              ? styles.gridContainer
                              : styles.listContainer
                      }>
                      {filteredProgress.map((item: any) => {
                        const statusTone =
                          item.status === 'Completed'
                            ? MatureTones.mineral
                            : item.status === 'On Hold'
                              ? MatureTones.umber
                              : item.status === 'Dropped'
                                ? MatureTones.crimson
                                : item.status === 'Plan to Read'
                                  ? MatureTones.plum
                                  : MatureTones.slate;
                        const isEpisodic = item.story?.type === 'Anime' || item.story?.type === 'Series';
                        const isInMyLibrary = item.isMutual || addedStoryIds.has(item.story?._id);
                        const progressLabel = isEpisodic
                          ? `S${item.currentSeason || 1} E${item.currentChapter || 0}${item.story?.totalChapters ? `/${item.story.totalChapters}` : ''}`
                          : `Ch. ${item.currentChapter || 0}${item.story?.totalChapters ? `/${item.story.totalChapters}` : ''}`;

                        if (viewMode === 'list') {
                          const showRightRail = currentUser?._id !== id && item.story?._id;
                          return (
                            <FacetedMediaCard
                              key={`list-${item._id}`}
                              style={listCardWidth ? { width: listCardWidth } : undefined}
                              coverUri={item.story?.coverImage ? api.resolveImageUrl(item.story.coverImage) : undefined}
                              tone={statusTone}
                              onPress={() => router.push(`/story/${item.story?._id}` as any)}
                              rightRail={
                                showRightRail ? (
                                  isInMyLibrary ? (
                                    <View style={[styles.railBtn, { backgroundColor: statusTone.accent }]}>
                                      <IconSymbol
                                        name={item.isMutual ? 'person.2.fill' : 'checkmark.circle.fill'}
                                        size={16}
                                        color={statusTone.text}
                                      />
                                    </View>
                                  ) : (
                                    <TouchableOpacity
                                      activeOpacity={0.85}
                                      style={[styles.railBtn, { backgroundColor: statusTone.highlight }]}
                                      disabled={addingStoryId === item.story?._id}
                                      onPress={(e) => {
                                        e.stopPropagation();
                                        handleAddStoryToLibrary(item.story?._id);
                                      }}>
                                      {addingStoryId === item.story?._id ? (
                                        <ActivityIndicator size="small" color="#fff5ff" />
                                      ) : (
                                        <IconSymbol name="plus" size={18} color="#fff5ff" />
                                      )}
                                    </TouchableOpacity>
                                  )
                                ) : undefined
                              }>
                              <View style={facetStyles.info}>
                                <Text style={facetStyles.title} numberOfLines={1}>
                                  {item.story?.title}
                                </Text>
                                <Text style={facetStyles.author} numberOfLines={1}>
                                  {item.story?.author || item.story?.type || 'Story'}
                                </Text>
                                <View style={facetStyles.meta}>
                                  <View style={[facetStyles.statusPill, { backgroundColor: statusTone.accent }]}>
                                    <View style={[facetStyles.statusDot, { backgroundColor: statusTone.highlight }]} />
                                    <Text style={[facetStyles.statusText, { color: statusTone.text }]} numberOfLines={1}>
                                      {(item.status || 'Reading').toUpperCase()}
                                    </Text>
                                  </View>
                                  {item.isPrivate && (
                                    <View style={[facetStyles.statusPill, { backgroundColor: statusTone.accent }]}>
                                      <IconSymbol name="lock.fill" size={9} color={statusTone.text} />
                                    </View>
                                  )}
                                  <Text style={facetStyles.chapter}>{progressLabel}</Text>
                                </View>
                              </View>
                            </FacetedMediaCard>
                          );
                        }

                        if (viewMode === 'grid') {
                          return (
                            <TouchableOpacity
                              key={`grid-${item._id}`}
                              activeOpacity={0.88}
                              style={[
                                styles.brutalGridCard,
                                {
                                  backgroundColor: surface.block,
                                  borderColor: surface.border,
                                  shadowColor: surface.cardSlab,
                                },
                              ]}
                              onPress={() => router.push(`/story/${item.story?._id}` as any)}>
                              {/* Cell 1: Cover */}
                              <View style={[styles.brutalGridCover, { backgroundColor: surface.blockRecessed, borderBottomColor: surface.border }]}>
                                {item.story?.coverImage ? (
                                  <Image
                                    source={{ uri: api.resolveImageUrl(item.story.coverImage) }}
                                    style={StyleSheet.absoluteFill}
                                    contentFit="cover"
                                  />
                                ) : (
                                  <View style={styles.coverFallback}>
                                    <IconSymbol name="book.fill" size={28} color={surface.inkDim} />
                                  </View>
                                )}

                                {item.isMutual && (
                                  <View style={[styles.cornerBadgeRight, { backgroundColor: MatureTones.mineral.base, borderColor: surface.cardSlab }]}>
                                    <IconSymbol name="person.2.fill" size={10} color={MatureTones.mineral.highlight} />
                                  </View>
                                )}
                                {item.isPrivate && (
                                  <View style={[styles.cornerBadgeLeft, { backgroundColor: MatureTones.crimson.base, borderColor: surface.cardSlab }]}>
                                    <IconSymbol name="lock.fill" size={10} color={MatureTones.crimson.highlight} />
                                  </View>
                                )}
                              </View>

                              {/* Cell 2: Split Status & Chapter */}
                              <View style={[styles.brutalSplitStrip, { borderBottomColor: surface.border }]}>
                                <View style={[styles.splitCellLeft, { backgroundColor: statusTone.base, borderRightColor: surface.border }]}>
                                  <Text style={[styles.splitCellText, { color: statusTone.text }]} numberOfLines={1}>
                                    {(item.status || 'Reading').toUpperCase()}
                                  </Text>
                                </View>
                                <View style={[styles.splitCellRight, { backgroundColor: surface.blockElevated }]}>
                                  <Text style={[styles.splitCellText, { color: surface.inkMuted }]} numberOfLines={1}>
                                    {isEpisodic ? `S${item.currentSeason || 1} E${item.currentChapter || 0}` : `CH.${item.currentChapter || 0}`}
                                  </Text>
                                </View>
                              </View>

                              {/* Cell 3: Title (without +1 incremental) */}
                              <View style={styles.brutalGridBody}>
                                <Text style={[styles.gridTitle, { color: surface.ink }]} numberOfLines={2}>
                                  {item.story?.title}
                                </Text>
                              </View>
                            </TouchableOpacity>
                          );
                        }

                        // Compact Mode (3-column flush tiles)
                        return (
                          <TouchableOpacity
                            key={`compact-${item._id}`}
                            activeOpacity={0.85}
                            style={[
                              styles.compactBrutalCard,
                              {
                                width: compactCardWidth,
                                backgroundColor: surface.block,
                                borderColor: surface.border,
                                shadowColor: surface.cardSlab,
                              },
                            ]}
                            onPress={() => router.push(`/story/${item.story?._id}` as any)}>
                            <View style={[styles.compactCoverCell, { backgroundColor: surface.blockRecessed, borderBottomColor: surface.border }]}>
                              {item.story?.coverImage ? (
                                <Image
                                  source={{ uri: api.resolveImageUrl(item.story.coverImage) }}
                                  style={StyleSheet.absoluteFill}
                                  contentFit="cover"
                                />
                              ) : (
                                <View style={styles.coverFallback}>
                                  <IconSymbol name="book.fill" size={20} color={surface.inkDim} />
                                </View>
                              )}

                              {item.isMutual && (
                                <View style={[styles.cornerBadgeRight, { backgroundColor: MatureTones.mineral.base, borderColor: surface.cardSlab }]}>
                                  <IconSymbol name="person.2.fill" size={8} color={MatureTones.mineral.highlight} />
                                </View>
                              )}
                              {item.isPrivate && (
                                <View style={[styles.cornerBadgeLeft, { backgroundColor: MatureTones.crimson.base, borderColor: surface.cardSlab }]}>
                                  <IconSymbol name="lock.fill" size={8} color={MatureTones.crimson.highlight} />
                                </View>
                              )}
                            </View>
                            <View style={styles.compactBody}>
                              <Text style={[styles.compactTitle, { color: surface.ink }]} numberOfLines={1}>
                                {item.story?.title}
                              </Text>
                            </View>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  );
                })()}
              </View>
            ) : (
              <View style={[styles.emptyCard, { backgroundColor: surface.block, borderColor: surface.borderStrong }]}>
                <IconSymbol name="lock.fill" size={28} color={MatureTones.umber.highlight} />
                <Text style={[styles.lockedText, { color: surface.inkMuted }]}>
                  Add as friend to see their reading progress
                </Text>
              </View>
            )
          )}

          {activeTab === 'collections' && (
            collections.length === 0 ? (
              <View style={[styles.emptyCard, { backgroundColor: surface.block, borderColor: surface.borderStrong }]}>
                <IconSymbol name="folder.fill" size={28} color={surface.inkDim} />
                <Text style={[styles.emptyText, { color: surface.inkMuted }]}>
                  No public collections
                </Text>
              </View>
            ) : (
              <View style={styles.listContainer}>
                {collections.map((collection: any) => (
                  <View
                    key={collection._id}
                    style={[
                      styles.collectionCard,
                      {
                        backgroundColor: surface.block,
                        borderColor: surface.borderStrong,
                        shadowColor: surface.cardSlab,
                      },
                    ]}>
                    <TouchableOpacity
                      style={styles.collectionMain}
                      activeOpacity={0.85}
                      onPress={() => router.push(`/collection/${collection._id}` as any)}>
                      <View style={[styles.collectionColorStrip, { backgroundColor: collection.color || MatureTones.mineral.highlight }]} />
                      <View style={styles.collectionInfo}>
                        <Text style={[styles.collectionName, { color: surface.ink }]} numberOfLines={1}>
                          {collection.name}
                        </Text>
                        <Text style={[styles.collectionCount, { color: surface.inkMuted }]}>
                          {collection.stories?.length || 0} stories
                        </Text>
                      </View>
                      <IconSymbol name="chevron.right" size={16} color={surface.inkDim} />
                    </TouchableOpacity>

                    <TouchableOpacity
                      activeOpacity={0.85}
                      style={[
                        styles.cloneCell,
                        { borderLeftColor: surface.borderStrong, backgroundColor: MatureTones.mineral.base },
                      ]}
                      onPress={() => cloneCollection(collection._id, collection.name)}>
                      <IconSymbol name="plus.square.on.square" size={16} color={MatureTones.mineral.highlight} />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )
          )}

          {activeTab === 'mutual' && (
            mutualFriends.length === 0 ? (
              <View style={[styles.emptyCard, { backgroundColor: surface.block, borderColor: surface.borderStrong }]}>
                <IconSymbol name="person.2.fill" size={28} color={surface.inkDim} />
                <Text style={[styles.emptyText, { color: surface.inkMuted }]}>
                  No mutual friends
                </Text>
              </View>
            ) : (
              <View style={styles.listContainer}>
                {mutualFriends.map((friend: any) => (
                  <TouchableOpacity
                    key={friend._id}
                    activeOpacity={0.85}
                    style={[
                      styles.userCard,
                      {
                        backgroundColor: surface.block,
                        borderColor: surface.borderStrong,
                        shadowColor: surface.cardSlab,
                      },
                    ]}
                    onPress={() => router.push(`/user/${friend._id}` as any)}>
                    {friend.avatar ? (
                      <Image
                        source={{ uri: api.resolveImageUrl(friend.avatar) }}
                        style={[styles.avatarMini, { borderColor: surface.borderStrong }]}
                        contentFit="cover"
                      />
                    ) : (
                      <View style={[styles.avatarMiniBox, { backgroundColor: MatureTones.mineral.base, borderColor: surface.borderStrong }]}>
                        <Text style={[styles.avatarMiniText, { color: MatureTones.mineral.text }]}>
                          {friend.username?.[0]?.toUpperCase() || '?'}
                        </Text>
                      </View>
                    )}
                    <View style={styles.userInfo}>
                      <Text style={[styles.userNameMini, { color: surface.ink }]} numberOfLines={1}>
                        {friend.username}
                      </Text>
                      <Text style={[styles.userBioMini, { color: surface.inkMuted }]} numberOfLines={1}>
                        {friend.bio || 'No bio'}
                      </Text>
                    </View>
                    <IconSymbol name="chevron.right" size={16} color={surface.inkDim} />
                  </TouchableOpacity>
                ))}
              </View>
            )
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: {
    maxWidth: 1220,
    width: '100%',
    alignSelf: 'center',
    paddingBottom: 60,
  },

  // ─── Top Header ───
  topHeaderWrap: {
    maxWidth: 1220,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: Spacing.md,
    paddingTop: 6,
    paddingBottom: 10,
  },
  brutalTopBar: {
    flexDirection: 'row',
    alignItems: 'stretch',
    height: 46,
    borderRadius: 14,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 2, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
  },
  topBarIconCell: {
    width: 44,
    borderRightWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBarCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  topBarTitle: {
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: -0.2,
  },
  topBarIconCellRight: {
    width: 44,
    borderLeftWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // ─── Hero Card ───
  brutalHeroCard: {
    marginHorizontal: Spacing.md,
    marginBottom: 14,
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 3, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 4,
  },
  heroTopBand: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    gap: 14,
  },
  heroAvatarImg: {
    width: 68,
    height: 68,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  heroAvatarBox: {
    width: 68,
    height: 68,
    borderRadius: 14,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  heroAvatarText: { fontSize: 26, fontWeight: '900' },
  heroInfoCol: { flex: 1, gap: 4 },
  heroName: { fontSize: 20, fontWeight: '900', letterSpacing: -0.4 },
  heroBio: { fontSize: 12.5, lineHeight: 17.5 },
  statsBand: {
    flexDirection: 'row',
    borderTopWidth: 1.5,
  },
  statCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    gap: 2,
  },
  statValue: { fontSize: 16, fontWeight: '900' },
  statLabel: { fontSize: 8.5, fontWeight: '900', letterSpacing: 0.7 },
  friendActionBand: {
    flexDirection: 'row',
    borderTopWidth: 1.5,
    height: 44,
  },
  reportUserCell: {
    width: 48,
    borderLeftWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  friendActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  friendActionText: { fontSize: 12, fontWeight: '900', letterSpacing: 0.8 },

  // ─── Tabs ───
  brutalTabsBox: {
    flexDirection: 'row',
    marginHorizontal: Spacing.md,
    marginBottom: 14,
    height: 42,
    borderRadius: 14,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 2, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
  },
  brutalTabCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  brutalTabText: { fontSize: 12, fontWeight: '900' },

  // ─── Content ───
  content: { paddingHorizontal: Spacing.md },
  sectionTabHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sectionTitleSmall: { fontSize: 10.5, fontWeight: '900', letterSpacing: 1 },
  viewToggle: {
    flexDirection: 'row',
    borderRadius: 10,
    borderWidth: 1.5,
    overflow: 'hidden',
    height: 34,
  },
  toggleBtn: { width: 36, justifyContent: 'center', alignItems: 'center' },
  listContainer: { gap: 10 },
  gridContainer: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  compactGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cardBadge: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listCardBody: { flex: 1, justifyContent: 'space-between', gap: 4 },
  listCardTitle: { fontSize: 15, fontWeight: '900', letterSpacing: -0.2 },
  listCardAuthor: { fontSize: 11.5, fontWeight: '600', opacity: 0.75 },
  listCardMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  listCardStatus: { fontSize: 9.5, fontWeight: '900', letterSpacing: 0.5 },
  listCardProg: { fontSize: 11.5, fontWeight: '800' },
  miniDot: { width: 6, height: 6, borderRadius: 2 },
  railBtn: {
    width: '100%',
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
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
  coverFallback: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  cornerBadgeRight: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cornerBadgeLeft: {
    position: 'absolute',
    top: 6,
    left: 6,
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  emptyCard: {
    padding: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  emptyText: { fontSize: 13, fontWeight: '700', textAlign: 'center' },
  lockedText: { fontSize: 13.5, fontWeight: '700', textAlign: 'center' },

  // ─── Collections ───
  collectionCard: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderRadius: 14,
    borderWidth: 1.5,
    overflow: 'hidden',
    minHeight: 58,
    shadowOffset: { width: 2, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
  },
  collectionMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 12,
    gap: 12,
  },
  collectionColorStrip: { width: 6, alignSelf: 'stretch' },
  collectionInfo: { flex: 1, paddingVertical: 10 },
  collectionName: { fontSize: 14.5, fontWeight: '800' },
  collectionCount: { fontSize: 11.5, fontWeight: '600', marginTop: 2 },
  cloneCell: {
    width: 46,
    borderLeftWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // ─── Mutual Friends ───
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1.5,
    gap: 12,
    shadowOffset: { width: 2, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
  },
  avatarMini: { width: 40, height: 40, borderRadius: 10, borderWidth: 1.5 },
  avatarMiniBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarMiniText: { fontSize: 16, fontWeight: '900' },
  userInfo: { flex: 1 },
  userNameMini: { fontSize: 14, fontWeight: '800' },
  userBioMini: { fontSize: 12, marginTop: 2 },
});
