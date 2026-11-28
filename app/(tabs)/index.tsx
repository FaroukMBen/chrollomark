import { Image } from 'expo-image';
import { useFocusEffect } from 'expo-router';
import { useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppLogo } from '@/components/ui/app-logo';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { LandingPage } from '@/components/web/LandingPage';
import { Bento, MatureTones, Spacing, StatusTones } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { api } from '@/services/api';
import { useAuth } from '@/store/AuthContext';
import { useUpdate } from '@/store/UpdateContext';

export default function HomeScreen() {
  const { user, isAuthenticated } = useAuth();
  const { updateInfo } = useUpdate();
  const colorScheme = useColorScheme();
  const isDark = (colorScheme ?? 'dark') === 'dark';
  const surface = isDark ? Bento.dark : Bento.light;
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isWideWeb = Platform.OS === 'web' && width >= 920;

  const [stats, setStats] = useState<any>(null);
  const [currentlyReading, setCurrentlyReading] = useState<any[]>([]);
  const [trendingStories, setTrendingStories] = useState<any[]>([]);
  const [recentlyUpdated, setRecentlyUpdated] = useState<any[]>([]);
  const [latestLog, setLatestLog] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good Morning';
    if (hour < 18) return 'Good Afternoon';
    return 'Good Evening';
  };

  const loadData = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const [statsData, readingData, allProgressData, trendingData, logsData] = await Promise.all([
        api.getProgressStats(),
        api.getMyProgress({ status: 'Reading' }),
        api.getMyProgress({}),
        api.getStories({ sort: 'popularity', limit: '10' }),
        api.getDevLogs(),
      ]);
      setStats(statsData);
      setLatestLog(logsData?.[0] || null);
      setCurrentlyReading(readingData.slice(0, 8));
      setTrendingStories(trendingData.stories);
      const sorted = allProgressData
        .filter((p: any) => p.status !== 'Reading')
        .slice(0, 5);
      setRecentlyUpdated(sorted);
    } catch (error) {
      console.log('Error loading home data:', error);
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated]);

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

  if (!isAuthenticated) {
    if (Platform.OS === 'web') {
      return (
        <SafeAreaView edges={['top', 'left', 'right']} style={[styles.container, { backgroundColor: surface.canvas }]}>
          <LandingPage />
        </SafeAreaView>
      );
    }

    return (
      <SafeAreaView edges={['top', 'left', 'right']} style={[styles.container, { backgroundColor: surface.canvas }]}>
        <View style={styles.welcomeContainer}>
          <View
            style={[
              styles.welcomeBrutalCard,
              { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab },
            ]}>
            <View style={[styles.welcomeTopCell, { backgroundColor: MatureTones.plum.base, borderBottomColor: surface.border }]}>
              <AppLogo size={76} />
              <Text style={styles.appName}>ChrolloMark</Text>
              <Text style={styles.tagline}>
                Track manga, webtoons, anime, movies & series in one unified library.
              </Text>
            </View>
            <View style={styles.welcomeActionsRow}>
              <TouchableOpacity
                style={[styles.welcomeBtnLeft, { backgroundColor: MatureTones.plum.highlight, borderRightColor: surface.border }]}
                onPress={() => router.push('/auth/login')}
                activeOpacity={0.85}>
                <Text style={styles.welcomeBtnPrimaryText}>Sign In</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.welcomeBtnRight, { backgroundColor: surface.blockElevated }]}
                onPress={() => router.push('/auth/register')}
                activeOpacity={0.85}>
                <Text style={[styles.welcomeBtnSecondaryText, { color: surface.ink }]}>Create Account</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  if (isLoading) {
    return (
      <SafeAreaView edges={['top', 'left', 'right']} style={[styles.container, { backgroundColor: surface.canvas }]}>
        <ActivityIndicator size="large" color={MatureTones.plum.highlight} style={{ marginTop: 100 }} />
      </SafeAreaView>
    );
  }

  const heroItem = currentlyReading[0];
  const heroIsEpisodic = heroItem?.story?.type === 'Anime' || heroItem?.story?.type === 'Series';
  const heroPct =
    heroItem?.story?.totalChapters > 0
      ? Math.min(100, Math.round((heroItem.currentChapter / heroItem.story.totalChapters) * 100))
      : 0;

  const statCells = [
    { label: 'Reading', value: stats?.reading ?? 0, tone: MatureTones.plum },
    { label: 'Completed', value: stats?.completed ?? 0, tone: MatureTones.mineral },
    { label: 'Chapters', value: stats?.totalChaptersRead ?? 0, tone: MatureTones.umber },
    { label: 'Planned', value: stats?.planToRead ?? 0, tone: MatureTones.slate },
  ];

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.container, { backgroundColor: surface.canvas }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={MatureTones.plum.highlight} />}
        contentContainerStyle={styles.scrollContent}>

        {/* ─── TOP BENTO ZONE (2-Col Split on Wide Web, Stacked on Mobile) ─── */}
        <View style={isWideWeb ? styles.webTopGrid : styles.mobileTopStack}>
          {/* Left / Secondary Column on Wide Web: Greeting + Stats Matrix */}
          <View style={isWideWeb ? styles.webTopLeftCol : styles.mobileTopStack}>
            {/* HEADER BENTO BOX: [ Greeting & Username ] | [ Avatar ] */}
            <View
              style={[
                styles.brutalCard,
                { backgroundColor: surface.deckSurface, borderColor: surface.border, shadowColor: surface.cardSlab },
              ]}>
              <View style={styles.headerRow}>
                <View style={[styles.headerLeftCell, { borderRightColor: surface.border }]}>
                  <Text style={[styles.greetingText, { color: surface.inkMuted }]}>{getGreeting()}</Text>
                  <Text style={[styles.usernameText, { color: surface.ink }]} numberOfLines={1}>
                    {user?.username}
                  </Text>
                </View>

                <TouchableOpacity
                  style={[styles.headerAvatarCell, { backgroundColor: surface.blockElevated }]}
                  onPress={() => router.push('/(tabs)/profile')}
                  activeOpacity={0.85}>
                  {user?.avatar ? (
                    <Image
                      source={{ uri: api.resolveImageUrl(user.avatar) }}
                      style={styles.avatarThumb}
                      contentFit="cover"
                    />
                  ) : (
                    <View style={[styles.avatarThumb, { backgroundColor: MatureTones.plum.highlight, justifyContent: 'center', alignItems: 'center' }]}>
                      <Text style={styles.avatarFallbackText}>{user?.username?.[0]?.toUpperCase()}</Text>
                    </View>
                  )}
                  {updateInfo && <View style={styles.updateDot} />}
                </TouchableOpacity>
              </View>
            </View>

            {/* 4-CELL STATS MATRIX + QUICK ACTIONS */}
            {stats && (
              <View
                style={[
                  styles.brutalCard,
                  { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab },
                ]}>
                <View style={styles.statsRow}>
                  {statCells.map((cell, idx) => (
                    <View
                      key={cell.label}
                      style={[
                        styles.statCell,
                        idx < 3 && { borderRightWidth: 1.5, borderRightColor: surface.border },
                        { backgroundColor: cell.tone.base },
                      ]}>
                      <Text style={[styles.statVal, { color: cell.tone.highlight }]}>{cell.value}</Text>
                      <Text style={[styles.statLbl, { color: cell.tone.text }]} numberOfLines={1}>
                        {cell.label}
                      </Text>
                    </View>
                  ))}
                </View>

                <View style={[styles.quickActionsBar, { borderTopColor: surface.border }]}>
                  <TouchableOpacity
                    style={[styles.quickActionCell, { backgroundColor: surface.blockElevated, borderRightColor: surface.border }]}
                    onPress={() => router.push('/(tabs)/explore')}>
                    <IconSymbol name="globe" size={15} color={MatureTones.terracotta.highlight} />
                    <Text style={[styles.quickActionLbl, { color: surface.ink }]}>Discover</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.quickActionCell,
                      { backgroundColor: surface.blockElevated },
                      Platform.OS === 'web' && { borderRightWidth: 1.5, borderRightColor: surface.border },
                    ]}
                    onPress={() => router.push('/(tabs)/social')}>
                    <IconSymbol name="person.2.fill" size={15} color={MatureTones.mineral.highlight} />
                    <Text style={[styles.quickActionLbl, { color: surface.ink }]}>Friends</Text>
                  </TouchableOpacity>

                  {Platform.OS === 'web' && (
                    <TouchableOpacity
                      style={[styles.quickActionCell, { backgroundColor: MatureTones.mineral.base }]}
                      onPress={() => router.push('/welcome' as any)}>
                      <IconSymbol name="arrow.down.circle" size={15} color="#5fbaaf" />
                      <Text style={[styles.quickActionLbl, { color: '#c2fcf4' }]}>Android APK</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            )}
          </View>

          {/* Right / Primary Hero Column on Wide Web: Continue Reading */}
          <View style={isWideWeb ? styles.webTopRightCol : undefined}>
            {heroItem ? (
              <View
                style={[
                  styles.brutalCard,
                  isWideWeb && { flex: 1 },
                  { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab },
                ]}>
                <View style={[styles.heroSplitRow, isWideWeb && { flex: 1 }]}>
                  <TouchableOpacity
                    activeOpacity={0.9}
                    onPress={() => router.push(`/story/${heroItem.story._id}` as any)}
                    style={[styles.heroPosterCell, { backgroundColor: surface.blockRecessed, borderRightColor: surface.border }]}>
                    {heroItem.story.coverImage ? (
                      <Image
                        source={{ uri: api.resolveImageUrl(heroItem.story.coverImage) }}
                        style={StyleSheet.absoluteFill}
                        contentFit="cover"
                      />
                    ) : (
                      <View style={styles.centerEmpty}>
                        <IconSymbol name="book.fill" size={28} color={surface.inkDim} />
                      </View>
                    )}
                  </TouchableOpacity>

                  <View style={styles.heroRightCol}>
                    <View style={[styles.heroBadgeBar, { backgroundColor: MatureTones.plum.base, borderBottomColor: surface.border }]}>
                      <View style={styles.heroBadgeLeft}>
                        <View style={[styles.brutalDot, { backgroundColor: MatureTones.plum.highlight }]} />
                        <Text style={[styles.heroBadgeLabel, { color: MatureTones.plum.text }]}>
                          CONTINUE READING
                        </Text>
                      </View>
                      {heroItem.story.totalChapters > 0 && (
                        <Text style={[styles.heroBadgePct, { color: MatureTones.plum.text }]}>
                          {heroPct}%
                        </Text>
                      )}
                    </View>

                    <TouchableOpacity
                      activeOpacity={0.9}
                      onPress={() => router.push(`/story/${heroItem.story._id}` as any)}
                      style={styles.heroInfoBody}>
                      <Text style={[styles.heroStoryTitle, { color: surface.ink }]} numberOfLines={2}>
                        {heroItem.story.title}
                      </Text>
                      <Text style={[styles.heroStoryMeta, { color: surface.inkMuted }]}>
                        {heroIsEpisodic
                          ? `S${heroItem.currentSeason || 1} E${heroItem.currentChapter}`
                          : `Chapter ${heroItem.currentChapter}`}
                        {heroItem.story.totalChapters ? ` / ${heroItem.story.totalChapters}` : ''} · {heroItem.story.type}
                      </Text>
                      {heroItem.story.totalChapters > 0 && (
                        <View style={[styles.heroTrack, { backgroundColor: surface.blockRecessed, borderColor: surface.border }]}>
                          <View
                            style={[
                              styles.heroFill,
                              { width: `${heroPct}%`, backgroundColor: MatureTones.plum.highlight },
                            ]}
                          />
                        </View>
                      )}
                    </TouchableOpacity>

                    <TouchableOpacity
                      activeOpacity={0.85}
                      onPress={async () => {
                        try {
                          const updated = await api.incrementChapter(heroItem._id);
                          setCurrentlyReading((prev) => prev.map((p) => (p._id === heroItem._id ? updated : p)));
                        } catch (err) {
                          console.log(err);
                        }
                      }}
                      style={[styles.heroActionBar, { backgroundColor: MatureTones.plum.highlight, borderTopColor: surface.border }]}>
                      <IconSymbol name="plus" size={14} color="#fff5ff" />
                      <Text style={styles.heroActionText}>
                        {heroIsEpisodic ? 'Next Episode' : 'Next Chapter'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            ) : (
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => router.push('/(tabs)/explore')}
                style={[
                  styles.brutalCard,
                  isWideWeb && { flex: 1, justifyContent: 'center' },
                  { backgroundColor: MatureTones.plum.base, borderColor: surface.border, shadowColor: surface.cardSlab, padding: 20, gap: 6 },
                ]}>
                <Text style={[styles.heroBadgeLabel, { color: MatureTones.plum.text }]}>DISCOVER</Text>
                <Text style={[styles.heroStoryTitle, { color: '#fff5ff' }]}>Find your next favorite story</Text>
                <Text style={[styles.heroStoryMeta, { color: MatureTones.plum.text }]}>
                  Explore manga, webtoons, anime, movies and TV series.
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* ─── TRENDING NOW ─── */}
        {trendingStories.length > 0 && (
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionTitleRow}>
                <View style={[styles.sectionAccentBar, { backgroundColor: MatureTones.terracotta.highlight }]} />
                <Text style={[styles.sectionTitle, { color: surface.ink }]}>Trending Now</Text>
              </View>
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => router.push('/(tabs)/explore')}
                style={[styles.sectionActionPill, { backgroundColor: surface.blockElevated, borderColor: surface.border }]}>
                <Text style={[styles.seeAllText, { color: surface.ink }]}>Explore</Text>
                <IconSymbol name="arrow.right" size={12} color={MatureTones.terracotta.highlight} />
              </TouchableOpacity>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.horizontalRow}>
              {trendingStories.map((story) => (
                <TouchableOpacity
                  key={story._id}
                  activeOpacity={0.88}
                  onPress={() => router.push(`/story/${story._id}` as any)}
                  style={[
                    styles.trendingBrutalCard,
                    { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab },
                  ]}>
                  <View style={[styles.trendingCoverCell, { backgroundColor: surface.blockRecessed, borderBottomColor: surface.border }]}>
                    {story.coverImage ? (
                      <Image
                        source={{ uri: api.resolveImageUrl(story.coverImage) }}
                        style={StyleSheet.absoluteFill}
                        contentFit="cover"
                      />
                    ) : (
                      <View style={styles.centerEmpty}>
                        <IconSymbol name="book.fill" size={24} color={surface.inkDim} />
                      </View>
                    )}
                    <View style={[styles.trendingScoreTag, { backgroundColor: MatureTones.terracotta.base, borderColor: surface.border }]}>
                      <IconSymbol name="flame.fill" size={10} color={MatureTones.terracotta.highlight} />
                      <Text style={[styles.trendingScoreText, { color: MatureTones.terracotta.text }]}>
                        {Math.round(story.popularityScore)}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.trendingBody}>
                    <Text style={[styles.trendingTitle, { color: surface.ink }]} numberOfLines={2}>
                      {story.title}
                    </Text>
                    <Text style={[styles.trendingGenre, { color: surface.inkMuted }]} numberOfLines={1}>
                      {story.genres?.[0] || story.type}
                    </Text>
                  </View>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {/* ─── CURRENTLY READING ─── */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleRow}>
              <View style={[styles.sectionAccentBar, { backgroundColor: MatureTones.plum.highlight }]} />
              <Text style={[styles.sectionTitle, { color: surface.ink }]}>Currently Reading</Text>
            </View>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => router.push('/(tabs)/library')}
              style={[styles.sectionActionPill, { backgroundColor: surface.blockElevated, borderColor: surface.border }]}>
              <Text style={[styles.seeAllText, { color: surface.ink }]}>Library</Text>
              <IconSymbol name="arrow.right" size={12} color={MatureTones.plum.highlight} />
            </TouchableOpacity>
          </View>

          {currentlyReading.length === 0 ? (
            <View
              style={[
                styles.brutalCard,
                { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab, padding: 24, alignItems: 'center', gap: 8 },
              ]}>
              <IconSymbol name="books.vertical.fill" size={28} color={surface.inkDim} />
              <Text style={[styles.emptySubText, { color: surface.inkMuted }]}>
                Your reading list is empty. Explore the catalog to add a story.
              </Text>
            </View>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.horizontalRow}>
              {currentlyReading.map((progress) => {
                const isEpisodic = progress.story?.type === 'Anime' || progress.story?.type === 'Series';
                const pct =
                  progress.story?.totalChapters > 0
                    ? Math.min(100, Math.round((progress.currentChapter / progress.story.totalChapters) * 100))
                    : 0;
                return (
                  <View
                    key={progress._id}
                    style={[
                      styles.readingBrutalCard,
                      { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab },
                    ]}>
                    <TouchableOpacity
                      activeOpacity={0.88}
                      onPress={() => router.push(`/story/${progress.story._id}` as any)}
                      style={[styles.readingCoverCell, { backgroundColor: surface.blockRecessed, borderBottomColor: surface.border }]}>
                      <Image
                        source={{ uri: api.resolveImageUrl(progress.story.coverImage) }}
                        style={StyleSheet.absoluteFill}
                        contentFit="cover"
                      />
                    </TouchableOpacity>

                    <TouchableOpacity
                      activeOpacity={0.9}
                      onPress={() => router.push(`/story/${progress.story._id}` as any)}
                      style={styles.readingBody}>
                      <Text style={[styles.readingTitle, { color: surface.ink }]} numberOfLines={1}>
                        {progress.story.title}
                      </Text>
                      <Text style={[styles.readingCh, { color: surface.inkMuted }]}>
                        {isEpisodic
                          ? `S${progress.currentSeason || 1} E${progress.currentChapter}`
                          : `Ch. ${progress.currentChapter}`}
                        {progress.story.totalChapters ? ` / ${progress.story.totalChapters}` : ''}
                      </Text>
                      {pct > 0 && (
                        <View style={[styles.miniTrack, { backgroundColor: surface.blockRecessed }]}>
                          <View style={[styles.miniFill, { width: `${pct}%`, backgroundColor: MatureTones.plum.highlight }]} />
                        </View>
                      )}
                    </TouchableOpacity>

                    <TouchableOpacity
                      activeOpacity={0.85}
                      onPress={async () => {
                        try {
                          const updated = await api.incrementChapter(progress._id);
                          setCurrentlyReading((prev) => prev.map((p) => (p._id === progress._id ? updated : p)));
                        } catch (err) {
                          console.log(err);
                        }
                      }}
                      style={[styles.readingPlusCell, { backgroundColor: MatureTones.plum.highlight, borderTopColor: surface.border }]}>
                      <IconSymbol name="plus" size={13} color="#fff5ff" />
                      <Text style={styles.readingPlusText}>+1</Text>
                    </TouchableOpacity>
                  </View>
                );
              })}
            </ScrollView>
          )}
        </View>

        {/* ─── RECENT ACTIVITY & LATEST DEV LOG ─── */}
        {(latestLog || recentlyUpdated.length > 0) && (
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionTitleRow}>
                <View style={[styles.sectionAccentBar, { backgroundColor: MatureTones.mineral.highlight }]} />
                <Text style={[styles.sectionTitle, { color: surface.ink }]}>Recent Activity</Text>
              </View>
            </View>

            <View style={isWideWeb ? styles.webActivitySplit : styles.mobileTopStack}>
              {latestLog && (
                <TouchableOpacity
                  activeOpacity={0.88}
                  onPress={() => router.push('/profile/dev-log')}
                  style={[
                    styles.brutalCard,
                    isWideWeb ? { flex: 1 } : { marginBottom: 4 },
                    { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab },
                  ]}>
                  <View style={[styles.devLogTopStrip, { backgroundColor: MatureTones.plum.base, borderBottomColor: surface.border }]}>
                    <Text style={[styles.devLogTag, { color: MatureTones.plum.text }]}>
                      {latestLog.category.toUpperCase()}
                    </Text>
                    <Text style={[styles.devLogDate, { color: surface.inkMuted }]}>
                      {new Date(latestLog.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                    </Text>
                  </View>
                  <View style={styles.devLogBody}>
                    <Text style={[styles.devLogTitle, { color: surface.ink }]} numberOfLines={2}>
                      {latestLog.title}
                    </Text>
                    <View style={styles.devLogLinkRow}>
                      <Text style={[styles.devLogLink, { color: MatureTones.plum.highlight }]}>
                        View Patch Notes
                      </Text>
                      <IconSymbol name="arrow.right" size={12} color={MatureTones.plum.highlight} />
                    </View>
                  </View>
                </TouchableOpacity>
              )}

              {recentlyUpdated.length > 0 && (
                <View
                  style={[
                    styles.brutalCard,
                    isWideWeb && { flex: 1.45 },
                    { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab },
                  ]}>
                  {recentlyUpdated.map((item, idx) => {
                    const sTone = StatusTones[item.status] || MatureTones.graphite;
                    const isEpisodic = item.story?.type === 'Anime' || item.story?.type === 'Series';
                    return (
                      <TouchableOpacity
                        key={item._id}
                        activeOpacity={0.85}
                        onPress={() => router.push(`/story/${item.story?._id}` as any)}
                        style={[
                          styles.activityCellRow,
                          idx < recentlyUpdated.length - 1 && { borderBottomWidth: 1.5, borderBottomColor: surface.border },
                        ]}>
                        <View style={[styles.activityThumbBox, { backgroundColor: surface.blockRecessed, borderColor: surface.border }]}>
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
                        <View style={styles.activityInfo}>
                          <Text style={[styles.activityTitle, { color: surface.ink }]} numberOfLines={1}>
                            {item.story?.title}
                          </Text>
                          <View style={styles.activityMetaRow}>
                            <View style={[styles.activityStatusPill, { backgroundColor: sTone.base, borderColor: surface.border }]}>
                              <Text style={[styles.activityStatusText, { color: sTone.text }]}>{item.status}</Text>
                            </View>
                            <Text style={[styles.activitySub, { color: surface.inkMuted }]}>
                              {isEpisodic ? `S${item.currentSeason || 1} E${item.currentChapter}` : `Ch. ${item.currentChapter}`}
                              {item.story?.totalChapters ? ` / ${item.story.totalChapters}` : ''}
                            </Text>
                          </View>
                        </View>
                        <IconSymbol name="chevron.right" size={14} color={surface.inkMuted} />
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </View>
          </View>
        )}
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
    paddingHorizontal: Spacing.md,
    paddingTop: 10,
    paddingBottom: 100,
    gap: 14,
  },
  mobileTopStack: {
    gap: 14,
  },
  webTopGrid: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 14,
  },
  webTopLeftCol: {
    flex: 1,
    gap: 14,
    justifyContent: 'space-between',
  },
  webTopRightCol: {
    flex: 1.25,
  },
  webActivitySplit: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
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
  brutalDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  centerEmpty: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Header
  headerRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    minHeight: 68,
  },
  headerLeftCell: {
    flex: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    justifyContent: 'center',
    borderRightWidth: 1.5,
  },
  greetingText: {
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  usernameText: {
    fontSize: 23,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  headerAvatarCell: {
    width: 72,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarThumb: {
    width: 46,
    height: 46,
    borderRadius: 10,
  },
  avatarFallbackText: {
    color: '#fff5ff',
    fontSize: 18,
    fontWeight: '900',
  },
  updateDot: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#ff631f',
  },

  // Hero Continue Reading
  heroSplitRow: {
    flexDirection: 'row',
    minHeight: 168,
  },
  heroPosterCell: {
    width: 116,
    borderRightWidth: 1.5,
  },
  heroRightCol: {
    flex: 1,
    justifyContent: 'space-between',
  },
  heroBadgeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    height: 28,
    borderBottomWidth: 1.5,
  },
  heroBadgeLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  heroBadgeLabel: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  heroBadgePct: {
    fontSize: 10,
    fontWeight: '900',
  },
  heroInfoBody: {
    flex: 1,
    padding: 12,
    justifyContent: 'center',
    gap: 6,
  },
  heroStoryTitle: {
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: -0.3,
    lineHeight: 21,
  },
  heroStoryMeta: {
    fontSize: 12,
    fontWeight: '700',
  },
  heroTrack: {
    height: 7,
    borderRadius: 4,
    borderWidth: 1,
    overflow: 'hidden',
    marginTop: 4,
  },
  heroFill: {
    height: '100%',
  },
  heroActionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 38,
    borderTopWidth: 1.5,
  },
  heroActionText: {
    color: '#fff5ff',
    fontSize: 12,
    fontWeight: '900',
  },

  // 4-Cell Stats + Quick Actions
  statsRow: {
    flexDirection: 'row',
  },
  statCell: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 2,
  },
  statVal: {
    fontSize: 19,
    fontWeight: '900',
  },
  statLbl: {
    fontSize: 9.5,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  quickActionsBar: {
    flexDirection: 'row',
    borderTopWidth: 1.5,
    height: 42,
  },
  quickActionCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  quickActionLbl: {
    fontSize: 12,
    fontWeight: '800',
  },

  // Sections
  sectionBlock: {
    gap: 10,
    marginTop: 4,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionAccentBar: {
    width: 4,
    height: 16,
    borderRadius: 2,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  sectionActionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1.5,
  },
  seeAllText: {
    fontSize: 12,
    fontWeight: '900',
  },
  horizontalRow: {
    gap: 10,
    paddingBottom: 4,
  },

  // Trending Horizontal Cards
  trendingBrutalCard: {
    width: 132,
    borderRadius: 14,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 2, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 4,
  },
  trendingCoverCell: {
    width: '100%',
    height: 168,
    borderBottomWidth: 1.5,
  },
  trendingScoreTag: {
    position: 'absolute',
    top: 6,
    right: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2.5,
    borderRadius: 6,
    borderWidth: 1.5,
  },
  trendingScoreText: {
    fontSize: 9.5,
    fontWeight: '900',
  },
  trendingBody: {
    padding: 9,
    gap: 3,
    minHeight: 60,
    justifyContent: 'space-between',
  },
  trendingTitle: {
    fontSize: 12.5,
    fontWeight: '900',
    lineHeight: 16,
  },
  trendingGenre: {
    fontSize: 10,
    fontWeight: '700',
  },

  // Currently Reading Horizontal Cards
  readingBrutalCard: {
    width: 152,
    borderRadius: 14,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 2, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 4,
  },
  readingCoverCell: {
    width: '100%',
    height: 112,
    borderBottomWidth: 1.5,
  },
  readingBody: {
    padding: 10,
    gap: 3,
    minHeight: 62,
    justifyContent: 'space-between',
  },
  readingTitle: {
    fontSize: 13,
    fontWeight: '900',
  },
  readingCh: {
    fontSize: 11,
    fontWeight: '700',
  },
  miniTrack: {
    height: 4,
    borderRadius: 2,
    marginTop: 5,
    overflow: 'hidden',
  },
  miniFill: {
    height: '100%',
  },
  readingPlusCell: {
    height: 32,
    borderTopWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  readingPlusText: {
    color: '#fff5ff',
    fontSize: 11,
    fontWeight: '900',
  },

  // Dev Log & Recent Activity
  devLogTopStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: 1.5,
  },
  devLogTag: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  devLogDate: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  devLogBody: {
    padding: 14,
    gap: 6,
  },
  devLogTitle: {
    fontSize: 15.5,
    fontWeight: '900',
  },
  devLogLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  devLogLink: {
    fontSize: 12,
    fontWeight: '800',
  },
  activityCellRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 12,
  },
  activityThumbBox: {
    width: 36,
    height: 48,
    borderRadius: 6,
    borderWidth: 1.5,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityInfo: {
    flex: 1,
    gap: 4,
  },
  activityTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  activityMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  activityStatusPill: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
    borderWidth: 1,
  },
  activityStatusText: {
    fontSize: 9.5,
    fontWeight: '900',
    textTransform: 'uppercase',
  },
  activitySub: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  emptySubText: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },

  // Welcome Unauthenticated Mobile
  welcomeContainer: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
    maxWidth: 440,
    width: '100%',
    alignSelf: 'center',
  },
  welcomeBrutalCard: {
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 3, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
  },
  welcomeTopCell: {
    padding: 28,
    alignItems: 'center',
    borderBottomWidth: 1.5,
    gap: 12,
  },
  appName: {
    color: '#fff5ff',
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: -0.7,
  },
  tagline: {
    color: '#b3a7b8',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  welcomeActionsRow: {
    flexDirection: 'row',
    height: 48,
  },
  welcomeBtnLeft: {
    flex: 1,
    borderRightWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  welcomeBtnPrimaryText: {
    color: '#fff5ff',
    fontSize: 13.5,
    fontWeight: '900',
  },
  welcomeBtnRight: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  welcomeBtnSecondaryText: {
    fontSize: 13.5,
    fontWeight: '900',
  },
});
