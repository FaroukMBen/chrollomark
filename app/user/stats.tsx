import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AuthGateCard } from '@/components/ui/auth-gate-card';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { Bento, getMatureTone, MatureTones, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { api } from '@/services/api';
import { useAuth } from '@/store/AuthContext';

const GENRE_TONES = [
  MatureTones.plum,
  MatureTones.mineral,
  MatureTones.slate,
  MatureTones.umber,
  MatureTones.terracotta,
  MatureTones.crimson,
];

function getReaderRank(totalChapters: number) {
  if (totalChapters >= 5000) return { label: 'GRANDMASTER', tone: MatureTones.umber };
  if (totalChapters >= 1500) return { label: 'ARCHIVIST', tone: MatureTones.plum };
  if (totalChapters >= 500) return { label: 'VETERAN', tone: MatureTones.mineral };
  if (totalChapters >= 100) return { label: 'EXPLORER', tone: MatureTones.slate };
  return { label: 'INITIATE', tone: MatureTones.terracotta };
}

export default function InsightsScreen() {
  const { isAuthenticated } = useAuth();
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = (colorScheme ?? 'dark') === 'dark';
  const surface = isDark ? Bento.dark : Bento.light;
  const { width } = useWindowDimensions();
  const isWide = width >= 820;

  const [stats, setStats] = useState<any>(null);
  const [progressList, setProgressList] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadStats = useCallback(async () => {
    if (!isAuthenticated) {
      setIsLoading(false);
      setRefreshing(false);
      return;
    }
    try {
      const [statsData, progData] = await Promise.all([
        api.getUserStats(),
        api.getMyProgress().catch(() => []),
      ]);
      setStats(statsData);
      setProgressList(Array.isArray(progData) ? progData : []);
    } catch (error) {
      console.error('Stats loading error:', error);
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const insights = useMemo(() => {
    const totalTitles = stats?.totalStories ?? progressList.length ?? 0;
    const completed = stats?.completed ?? 0;
    const reading = stats?.reading ?? 0;
    const favorites = stats?.favorites ?? 0;
    const totalChapters = stats?.totalChaptersRead ?? 0;
    const readThisWeek = stats?.readThisWeek ?? 0;

    const completionRate = totalTitles > 0 ? Math.round((completed / totalTitles) * 100) : 0;

    // Status counts from progressList (with stats fallback)
    const statusCounts: Record<string, number> = {
      Reading: 0,
      Completed: 0,
      'Plan to Read': 0,
      'On Hold': 0,
      Dropped: 0,
    };
    const mediaCounts: Record<string, number> = {
      Manga: 0,
      Anime: 0,
      Movie: 0,
      Series: 0,
    };

    const ratedItems: any[] = [];
    let ratingSum = 0;

    progressList.forEach((p) => {
      if (p.status && statusCounts[p.status] !== undefined) {
        statusCounts[p.status] += 1;
      }
      const mType = p.story?.type || 'Manga';
      if (mediaCounts[mType] !== undefined) {
        mediaCounts[mType] += 1;
      }
      if (typeof p.rating === 'number' && p.rating > 0) {
        ratedItems.push(p);
        ratingSum += p.rating;
      }
    });

    if (progressList.length === 0 && stats) {
      statusCounts.Reading = reading;
      statusCounts.Completed = completed;
      statusCounts['Plan to Read'] = stats.planToRead ?? 0;
      mediaCounts.Manga = stats.mangaCount ?? 0;
      mediaCounts.Anime = stats.animeCount ?? 0;
    }

    const avgRating = ratedItems.length > 0 ? (ratingSum / ratedItems.length).toFixed(1) : null;
    const topRated =
      ratedItems.length > 0
        ? [...ratedItems].sort((a, b) => (b.rating || 0) - (a.rating || 0))[0]
        : null;

    const topActive = [...progressList]
      .sort((a, b) => (b.currentChapter || 0) - (a.currentChapter || 0))
      .slice(0, 3);

    return {
      totalTitles,
      completed,
      reading,
      favorites,
      totalChapters,
      readThisWeek,
      completionRate,
      statusCounts,
      mediaCounts,
      avgRating,
      ratedCount: ratedItems.length,
      topRated,
      topActive,
      rank: getReaderRank(totalChapters),
    };
  }, [stats, progressList]);

  if (!isAuthenticated) {
    return (
      <SafeAreaView edges={['top', 'left', 'right']} style={[styles.container, { backgroundColor: surface.canvas }]}>
        <AuthGateCard
          icon="chart.bar.fill"
          eyebrow="READING INSIGHTS"
          title="Sign In to View Your Stats"
          subtitle="See your reading streaks, chapters completed, genre breakdown, and personal insights."
          tone={MatureTones.plum}
        />
      </SafeAreaView>
    );
  }

  const onRefresh = () => {
    setRefreshing(true);
    loadStats();
  };

  if (isLoading) {
    return (
      <SafeAreaView edges={['top', 'left', 'right']} style={[styles.loadingContainer, { backgroundColor: surface.canvas }]}>
        <ActivityIndicator size="large" color={MatureTones.plum.highlight} />
      </SafeAreaView>
    );
  }

  const kpiCells = [
    { label: 'Total Titles', value: insights.totalTitles, icon: 'books.vertical.fill', tone: MatureTones.plum },
    { label: 'Completed', value: insights.completed, icon: 'checkmark.circle.fill', tone: MatureTones.mineral },
    { label: 'Reading', value: insights.reading, icon: 'book.fill', tone: MatureTones.slate },
    { label: 'Favorites', value: insights.favorites, icon: 'heart.fill', tone: MatureTones.crimson },
  ];

  const mediaCells = [
    { key: 'Manga', label: 'Manga', icon: 'book.fill', tone: MatureTones.plum },
    { key: 'Anime', label: 'Anime', icon: 'play.fill', tone: MatureTones.terracotta },
    { key: 'Movie', label: 'Movies', icon: 'sparkles', tone: MatureTones.umber },
    { key: 'Series', label: 'Series', icon: 'play.circle.fill', tone: MatureTones.mineral },
  ];

  const statusEntries = Object.entries(insights.statusCounts);
  const totalStatusCount = statusEntries.reduce((acc, [, v]) => acc + v, 0);

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.container, { backgroundColor: surface.canvas }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={MatureTones.plum.highlight} />
        }>
        <View style={styles.innerColumn}>
          {/* ─── HEADER BENTO BAR ─── */}
          <View
            style={[
              styles.brutalCard,
              { backgroundColor: surface.deckSurface, borderColor: surface.border, shadowColor: surface.cardSlab },
            ]}>
            <View style={styles.headerRow}>
              <TouchableOpacity
                activeOpacity={0.8}
                style={[styles.headerIconCell, { backgroundColor: surface.blockElevated, borderRightColor: surface.border }]}
                onPress={() => router.back()}>
                <IconSymbol name="arrow.left" size={18} color={surface.ink} />
              </TouchableOpacity>
              <View style={styles.headerTitleCell}>
                <View style={[styles.headerDot, { backgroundColor: MatureTones.plum.highlight }]} />
                <Text style={[styles.headerTitle, { color: surface.ink }]}>INSIGHTS & STATS</Text>
              </View>
              <TouchableOpacity
                activeOpacity={0.8}
                style={[styles.headerIconCell, { backgroundColor: surface.blockElevated, borderLeftWidth: 1.5, borderLeftColor: surface.border, borderRightWidth: 0 }]}
                onPress={onRefresh}>
                <IconSymbol name="arrow.triangle.2.circlepath" size={16} color={MatureTones.plum.highlight} />
              </TouchableOpacity>
            </View>
          </View>

          {/* ─── HERO COMPLETION & READER RANK CARD ─── */}
          <View
            style={[
              styles.brutalCard,
              { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab },
            ]}>
            <View style={[styles.heroTopBar, { backgroundColor: insights.rank.tone.base, borderBottomColor: surface.border }]}>
              <Text style={[styles.heroRankEyebrow, { color: insights.rank.tone.text }]}>
                READER TIER · {insights.rank.label}
              </Text>
              <Text style={[styles.heroPctText, { color: insights.rank.tone.highlight }]}>
                {insights.completionRate}% COMPLETED
              </Text>
            </View>

            <View style={styles.heroBody}>
              <View style={styles.heroNumbersRow}>
                <View style={styles.heroStatCol}>
                  <Text style={[styles.heroBigNum, { color: surface.ink }]}>
                    {insights.totalChapters.toLocaleString()}
                  </Text>
                  <Text style={[styles.heroStatLbl, { color: surface.inkMuted }]}>
                    TOTAL CHAPTERS / EPS
                  </Text>
                </View>
                <View style={[styles.heroDivider, { backgroundColor: surface.border }]} />
                <View style={styles.heroStatCol}>
                  <Text style={[styles.heroBigNum, { color: MatureTones.mineral.highlight }]}>
                    {insights.readThisWeek}
                  </Text>
                  <Text style={[styles.heroStatLbl, { color: surface.inkMuted }]}>
                    UPDATED THIS WEEK
                  </Text>
                </View>
              </View>

              <View style={[styles.progressTrack, { backgroundColor: surface.blockRecessed, borderColor: surface.border }]}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${insights.completionRate}%`, backgroundColor: insights.rank.tone.highlight },
                  ]}
                />
              </View>
            </View>
          </View>

          {/* ─── 4-CELL KPI MATRIX ─── */}
          <View
            style={[
              styles.brutalCard,
              { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab },
            ]}>
            <View style={[styles.kpiGrid, isWide && { flexWrap: 'nowrap' }]}>
              {kpiCells.map((cell, idx) => (
                <View
                  key={cell.label}
                  style={[
                    styles.kpiCell,
                    isWide ? { width: '25%' } : { width: '50%' },
                    { backgroundColor: cell.tone.base, borderColor: surface.border },
                    !isWide && idx % 2 === 0 && { borderRightWidth: 1.5 },
                    !isWide && idx < 2 && { borderBottomWidth: 1.5 },
                    isWide && idx < 3 && { borderRightWidth: 1.5 },
                  ]}>
                  <View style={styles.kpiTopRow}>
                    <IconSymbol name={cell.icon as any} size={15} color={cell.tone.highlight} />
                    <Text style={[styles.kpiLabel, { color: cell.tone.text }]}>{cell.label}</Text>
                  </View>
                  <Text style={[styles.kpiValue, { color: '#fff5ff' }]}>{cell.value}</Text>
                </View>
              ))}
            </View>
          </View>

          {/* ─── STATUS DISTRIBUTION BAR + BREAKDOWN ─── */}
          <View
            style={[
              styles.brutalCard,
              { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab },
            ]}>
            <View style={[styles.sectionStrip, { backgroundColor: surface.deckSurface, borderBottomColor: surface.border }]}>
              <Text style={[styles.sectionStripTitle, { color: surface.ink }]}>STATUS BREAKDOWN</Text>
              <Text style={[styles.sectionStripSub, { color: surface.inkMuted }]}>{totalStatusCount} TITLES</Text>
            </View>

            <View style={styles.sectionBody}>
              {totalStatusCount > 0 && (
                <View style={[styles.stackedBar, { borderColor: surface.border, backgroundColor: surface.blockRecessed }]}>
                  {statusEntries.map(([status, count]) => {
                    if (count <= 0) return null;
                    const sTone = getMatureTone(status);
                    const pct = (count / totalStatusCount) * 100;
                    return (
                      <View
                        key={status}
                        style={{ width: `${pct}%`, height: '100%', backgroundColor: sTone.highlight }}
                      />
                    );
                  })}
                </View>
              )}

              <View style={styles.statusList}>
                {statusEntries.map(([status, count]) => {
                  const sTone = getMatureTone(status);
                  const pct = totalStatusCount > 0 ? Math.round((count / totalStatusCount) * 100) : 0;
                  return (
                    <View key={status} style={styles.statusRow}>
                      <View style={styles.statusLeft}>
                        <View style={[styles.statusDot, { backgroundColor: sTone.highlight }]} />
                        <Text style={[styles.statusName, { color: surface.ink }]}>{status}</Text>
                      </View>
                      <Text style={[styles.statusMeta, { color: surface.inkMuted }]}>
                        {count} ({pct}%)
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>
          </View>

          {/* ─── MEDIA FORMAT BREAKDOWN ─── */}
          <View
            style={[
              styles.brutalCard,
              { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab },
            ]}>
            <View style={[styles.sectionStrip, { backgroundColor: surface.deckSurface, borderBottomColor: surface.border }]}>
              <Text style={[styles.sectionStripTitle, { color: surface.ink }]}>MEDIA FORMATS</Text>
            </View>
            <View style={styles.mediaMatrixRow}>
              {mediaCells.map((m, idx) => {
                const val = insights.mediaCounts[m.key] ?? 0;
                return (
                  <View
                    key={m.key}
                    style={[
                      styles.mediaMatrixCell,
                      idx < 3 && { borderRightWidth: 1.5, borderRightColor: surface.border },
                      { backgroundColor: m.tone.base },
                    ]}>
                    <IconSymbol name={m.icon as any} size={15} color={m.tone.highlight} />
                    <Text style={[styles.mediaMatrixVal, { color: '#fff5ff' }]}>{val}</Text>
                    <Text style={[styles.mediaMatrixLbl, { color: m.tone.text }]} numberOfLines={1}>
                      {m.label}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>

          {/* ─── RATINGS INSIGHT (if any rated) ─── */}
          {insights.avgRating && (
            <View
              style={[
                styles.brutalCard,
                { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab },
              ]}>
              <View style={[styles.sectionStrip, { backgroundColor: MatureTones.umber.base, borderBottomColor: surface.border }]}>
                <Text style={[styles.sectionStripTitle, { color: MatureTones.umber.text }]}>RATING INSIGHTS</Text>
                <Text style={[styles.sectionStripSub, { color: MatureTones.umber.highlight }]}>
                  {insights.ratedCount} RATED
                </Text>
              </View>
              <View style={styles.ratingSplitRow}>
                <View style={[styles.ratingAvgCell, { borderRightColor: surface.border }]}>
                  <IconSymbol name="star.fill" size={20} color={MatureTones.umber.highlight} />
                  <Text style={[styles.ratingAvgVal, { color: surface.ink }]}>{insights.avgRating}</Text>
                  <Text style={[styles.ratingAvgLbl, { color: surface.inkMuted }]}>AVERAGE SCORE</Text>
                </View>
                {insights.topRated?.story && (
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={() => router.push(`/story/${insights.topRated.story._id}` as any)}
                    style={styles.topRatedCell}>
                    <Text style={[styles.topRatedEyebrow, { color: MatureTones.umber.highlight }]}>HIGHEST RATED</Text>
                    <Text style={[styles.topRatedTitle, { color: surface.ink }]} numberOfLines={2}>
                      {insights.topRated.story.title}
                    </Text>
                    <Text style={[styles.topRatedScore, { color: surface.inkMuted }]}>
                      ★ {insights.topRated.rating}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          )}

          {/* ─── TOP GENRES ─── */}
          <View
            style={[
              styles.brutalCard,
              { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab },
            ]}>
            <View style={[styles.sectionStrip, { backgroundColor: surface.deckSurface, borderBottomColor: surface.border }]}>
              <Text style={[styles.sectionStripTitle, { color: surface.ink }]}>TOP GENRES</Text>
            </View>
            <View style={styles.sectionBody}>
              {stats?.genreDistribution && stats.genreDistribution.length > 0 ? (
                stats.genreDistribution.map((genre: any, idx: number) => {
                  const pct = insights.totalTitles > 0 ? Math.min(100, Math.round((genre.count / insights.totalTitles) * 100)) : 0;
                  const gTone = GENRE_TONES[idx % GENRE_TONES.length];
                  return (
                    <View key={genre.name} style={styles.genreRow}>
                      <View style={styles.genreHeader}>
                        <Text style={[styles.genreName, { color: surface.ink }]}>{genre.name}</Text>
                        <Text style={[styles.genreCount, { color: surface.inkMuted }]}>
                          {genre.count} {genre.count === 1 ? 'title' : 'titles'} · {pct}%
                        </Text>
                      </View>
                      <View style={[styles.barBg, { backgroundColor: surface.blockRecessed, borderColor: surface.border }]}>
                        <View style={[styles.barFill, { width: `${pct}%`, backgroundColor: gTone.highlight }]} />
                      </View>
                    </View>
                  );
                })
              ) : (
                <Text style={[styles.emptyText, { color: surface.inkMuted }]}>No genre data available yet.</Text>
              )}
            </View>
          </View>

          {/* ─── MOST PROGRESSED TITLES ─── */}
          {insights.topActive.length > 0 && (
            <View
              style={[
                styles.brutalCard,
                { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab },
              ]}>
              <View style={[styles.sectionStrip, { backgroundColor: surface.deckSurface, borderBottomColor: surface.border }]}>
                <Text style={[styles.sectionStripTitle, { color: surface.ink }]}>MOST PROGRESSED</Text>
              </View>
              {insights.topActive.map((item, idx) => {
                const sTone = getMatureTone(item.status);
                const isEpisodic = item.story?.type === 'Anime' || item.story?.type === 'Series';
                return (
                  <TouchableOpacity
                    key={item._id}
                    activeOpacity={0.85}
                    onPress={() => item.story?._id && router.push(`/story/${item.story._id}` as any)}
                    style={[
                      styles.topProgRow,
                      idx < insights.topActive.length - 1 && { borderBottomWidth: 1.5, borderBottomColor: surface.border },
                    ]}>
                    <View style={[styles.topProgThumb, { backgroundColor: surface.blockRecessed, borderColor: surface.border }]}>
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
                    <View style={styles.topProgInfo}>
                      <Text style={[styles.topProgTitle, { color: surface.ink }]} numberOfLines={1}>
                        {item.story?.title}
                      </Text>
                      <Text style={[styles.topProgSub, { color: sTone.highlight }]}>
                        {isEpisodic ? `S${item.currentSeason || 1} E${item.currentChapter}` : `Ch. ${item.currentChapter}`} · {item.status}
                      </Text>
                    </View>
                    <IconSymbol name="chevron.right" size={14} color={surface.inkMuted} />
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scrollContent: {
    paddingHorizontal: Spacing.md,
    paddingTop: 10,
    paddingBottom: 60,
  },
  innerColumn: {
    maxWidth: 1100,
    width: '100%',
    alignSelf: 'center',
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

  // Header
  headerRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    height: 46,
  },
  headerIconCell: {
    width: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1.5,
  },
  headerTitleCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  headerDot: { width: 8, height: 8, borderRadius: 4 },
  headerTitle: { fontSize: 13, fontWeight: '900', letterSpacing: 0.7 },

  // Hero Completion & Rank
  heroTopBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    height: 32,
    borderBottomWidth: 1.5,
  },
  heroRankEyebrow: { fontSize: 10, fontWeight: '900', letterSpacing: 0.7 },
  heroPctText: { fontSize: 10.5, fontWeight: '900' },
  heroBody: { padding: 16, gap: 14 },
  heroNumbersRow: { flexDirection: 'row', alignItems: 'center' },
  heroStatCol: { flex: 1, alignItems: 'center', gap: 3 },
  heroBigNum: { fontSize: 28, fontWeight: '900', letterSpacing: -0.6 },
  heroStatLbl: { fontSize: 9.5, fontWeight: '800', letterSpacing: 0.5 },
  heroDivider: { width: 1.5, height: 42 },
  progressTrack: {
    height: 10,
    borderRadius: 5,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  progressFill: { height: '100%' },

  // 4-Cell KPI Matrix
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  kpiCell: {
    padding: 14,
    gap: 6,
  },
  kpiTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  kpiLabel: { fontSize: 10.5, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.4 },
  kpiValue: { fontSize: 26, fontWeight: '900', letterSpacing: -0.5 },

  // Section Strips
  sectionStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    height: 34,
    borderBottomWidth: 1.5,
  },
  sectionStripTitle: { fontSize: 10.5, fontWeight: '900', letterSpacing: 0.7 },
  sectionStripSub: { fontSize: 10, fontWeight: '800' },
  sectionBody: { padding: 14, gap: 12 },

  // Status Breakdown
  stackedBar: {
    flexDirection: 'row',
    height: 12,
    borderRadius: 6,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  statusList: { gap: 8 },
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statusLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusName: { fontSize: 13, fontWeight: '800' },
  statusMeta: { fontSize: 12, fontWeight: '700' },

  // Media Matrix
  mediaMatrixRow: { flexDirection: 'row' },
  mediaMatrixCell: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 4,
  },
  mediaMatrixVal: { fontSize: 20, fontWeight: '900' },
  mediaMatrixLbl: { fontSize: 9.5, fontWeight: '800', textTransform: 'uppercase' },

  // Rating Insights
  ratingSplitRow: { flexDirection: 'row', minHeight: 88 },
  ratingAvgCell: {
    width: 130,
    padding: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1.5,
    gap: 3,
  },
  ratingAvgVal: { fontSize: 24, fontWeight: '900' },
  ratingAvgLbl: { fontSize: 9, fontWeight: '800', letterSpacing: 0.4 },
  topRatedCell: {
    flex: 1,
    padding: 14,
    justifyContent: 'center',
    gap: 4,
  },
  topRatedEyebrow: { fontSize: 9.5, fontWeight: '900', letterSpacing: 0.6 },
  topRatedTitle: { fontSize: 14.5, fontWeight: '900' },
  topRatedScore: { fontSize: 12, fontWeight: '800' },

  // Genres
  genreRow: { gap: 5 },
  genreHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  genreName: { fontSize: 13, fontWeight: '800' },
  genreCount: { fontSize: 11.5, fontWeight: '700' },
  barBg: {
    height: 9,
    borderRadius: 5,
    borderWidth: 1,
    overflow: 'hidden',
  },
  barFill: { height: '100%' },
  emptyText: { textAlign: 'center', fontSize: 13, paddingVertical: 12 },

  // Most Progressed
  topProgRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 12,
  },
  topProgThumb: {
    width: 36,
    height: 48,
    borderRadius: 6,
    borderWidth: 1.5,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topProgInfo: { flex: 1, gap: 2 },
  topProgTitle: { fontSize: 13.5, fontWeight: '900' },
  topProgSub: { fontSize: 11.5, fontWeight: '800' },
});
