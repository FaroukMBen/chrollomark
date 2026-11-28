import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';

import { AppLogo } from '@/components/ui/app-logo';
import { FacetedMediaCard, facetStyles } from '@/components/ui/faceted-media-card';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { Bento, MatureTone, MatureTones, Spacing } from '@/constants/theme';
import { api } from '@/services/api';
import { useAuth } from '@/store/AuthContext';
import { useUpdate } from '@/store/UpdateContext';

interface DemoMediaItem {
  _id: string;
  title: string;
  author: string;
  type: 'Manga' | 'Manhwa' | 'Anime' | 'Movie' | 'Series';
  status: 'Reading' | 'Completed' | 'Plan to Read';
  currentChapter: number;
  totalChapters?: number;
  currentSeason?: number;
  rewatchCount?: number;
  isFavorite?: boolean;
  coverImage: string;
  toneKey: 'plum' | 'umber' | 'mineral' | 'terracotta' | 'crimson' | 'slate';
}

const CURATED_DEMO_ITEMS: DemoMediaItem[] = [
  {
    _id: 'sample-manga',
    title: 'Hunter × Hunter',
    author: 'Yoshihiro Togashi',
    type: 'Manga',
    status: 'Reading',
    currentChapter: 405,
    totalChapters: 410,
    isFavorite: true,
    coverImage: 'https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=600&q=80',
    toneKey: 'plum',
  },
  {
    _id: 'sample-anime',
    title: 'Frieren: Beyond Journey’s End',
    author: 'Keiichiro Saito · Madhouse',
    type: 'Anime',
    status: 'Reading',
    currentSeason: 1,
    currentChapter: 24,
    totalChapters: 28,
    isFavorite: true,
    coverImage: 'https://images.unsplash.com/photo-1560972550-aba3456b5564?auto=format&fit=crop&w=600&q=80',
    toneKey: 'mineral',
  },
  {
    _id: 'sample-movie',
    title: 'Dune: Part Two',
    author: 'Denis Villeneuve',
    type: 'Movie',
    status: 'Completed',
    currentChapter: 1,
    rewatchCount: 2,
    isFavorite: true,
    coverImage: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=600&q=80',
    toneKey: 'umber',
  },
  {
    _id: 'sample-series',
    title: 'Severance',
    author: 'Dan Erickson · Ben Stiller',
    type: 'Series',
    status: 'Reading',
    currentSeason: 2,
    currentChapter: 6,
    totalChapters: 10,
    isFavorite: false,
    coverImage: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=600&q=80',
    toneKey: 'slate',
  },
];

const FEATURE_MATRIX: Array<{
  num: string;
  eyebrow: string;
  title: string;
  description: string;
  icon: any;
  tone: MatureTone;
  specs: [string, string, string];
}> = [
  {
    num: '01',
    eyebrow: 'UNIFIED MEDIA ENGINE',
    title: 'Manga, Anime, Movies & TV Series',
    description:
      'Tailored progress mechanics per format: chapter scrubbing for Manga & Webtoons, Season/Episode roll-over for Anime & Series, and Watch/Rewatch counters with optional pause timestamps for Movies.',
    icon: 'books.vertical.fill',
    tone: MatureTones.plum,
    specs: ['Ch. & S# E# Tracking', 'Movie Rewatches (×N)', 'Optional Pause Minute'],
  },
  {
    num: '02',
    eyebrow: 'CHROLLOMARK + 3 APIS',
    title: 'Community Catalog & Instant Import',
    description:
      'Search ChrolloMark’s community database first with threaded reviews and rating distributions—or jump to MangaDex, AniList, and TMDB to import any missing title in one tap without duplicates.',
    icon: 'globe',
    tone: MatureTones.terracotta,
    specs: ['ChrolloMark Primary', 'MangaDex · AniList · TMDB', 'Smart Duplicate Guard'],
  },
  {
    num: '03',
    eyebrow: 'CURATION & TIERING',
    title: '3 Library Views & Drag-and-Drop Rank',
    description:
      'Switch seamlessly between wide Faceted Illustration Cards (2-per-row on PC), Soft-Brutalist Poster Grids, Compact 3/6-col Tiles, and Drag-and-Drop Ranked lists. Build & clone custom Collections.',
    icon: 'list.number',
    tone: MatureTones.umber,
    specs: ['Faceted · Grid · Compact', 'Drag & Drop Tiering', 'Clonable Collections'],
  },
  {
    num: '04',
    eyebrow: 'SOCIAL, PRIVACY & SHIELD',
    title: 'Live Friends, Threaded Reviews & Ad-Shield',
    description:
      'See friends’ chapter and watch updates live over Socket.io, debate in threaded review replies, lock private titles in Incognito mode, and read safely via the domain-blocking Ad-Shield Browser.',
    icon: 'shield.fill',
    tone: MatureTones.mineral,
    specs: ['Socket.io Friend Feed', 'Incognito Per-Title Lock', 'Ad-Shield Navigator'],
  },
];

const WORKFLOW_STEPS = [
  {
    step: 'STEP 01',
    title: 'Search or Import in 1 Tap',
    body: 'Browse the ChrolloMark catalog directly, or pull any Manga, Manhwa, Anime, Movie, or TV Series from MangaDex, AniList, and TMDB.',
    tone: MatureTones.plum,
    icon: 'magnifyingglass' as const,
  },
  {
    step: 'STEP 02',
    title: 'Log Chapters, Episodes & Watches',
    body: 'Increment chapters or S# E# episodes with a single tap, mark movies watched, log rewatches, or save an optional mid-movie pause minute.',
    tone: MatureTones.terracotta,
    icon: 'play.circle.fill' as const,
  },
  {
    step: 'STEP 03',
    title: 'Rank, Review & Sync Everywhere',
    body: 'Drag-rank your all-time favorites, post rated reviews with threaded replies, and stay synced across Web Desktop and Android.',
    tone: MatureTones.mineral,
    icon: 'arrow.triangle.2.circlepath' as const,
  },
];

export function LandingPage() {
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  const { releaseInfo, APP_VERSION } = useUpdate();
  const { width } = useWindowDimensions();
  const surface = Bento.dark;

  const isDesktop = width >= 980;
  const isTablet = width >= 680;

  const [demoItems, setDemoItems] = useState<DemoMediaItem[]>(CURATED_DEMO_ITEMS);
  const [demoFilter, setDemoFilter] = useState<'ALL' | 'READ' | 'WATCH'>('ALL');

  useEffect(() => {
    let mounted = true;
    api
      .getStories({ sort: 'popularity', limit: '6' })
      .then((res) => {
        if (!mounted || !Array.isArray(res?.stories) || res.stories.length === 0) return;
        const toneCycle: DemoMediaItem['toneKey'][] = ['plum', 'mineral', 'umber', 'terracotta'];
        const liveMapped: DemoMediaItem[] = res.stories.slice(0, 4).map((s: any, idx: number) => {
          const t: DemoMediaItem['type'] =
            s.type === 'Movie' || s.type === 'Series' || s.type === 'Anime' || s.type === 'Manhwa'
              ? s.type
              : 'Manga';
          const isMovie = t === 'Movie';
          const isEp = t === 'Anime' || t === 'Series';
          return {
            _id: s._id,
            title: s.title || CURATED_DEMO_ITEMS[idx]?.title || 'Untitled',
            author:
              s.author && s.author !== 'Unknown'
                ? s.author
                : s.genres?.[0] || t,
            type: t,
            status: isMovie ? 'Completed' : 'Reading',
            currentChapter: isMovie
              ? 1
              : s.totalChapters
                ? Math.max(1, Math.floor(s.totalChapters * 0.8))
                : isEp
                  ? 8 + idx * 3
                  : 42 + idx * 24,
            totalChapters: s.totalChapters || undefined,
            currentSeason: isEp ? 1 : undefined,
            rewatchCount: isMovie ? 1 : 0,
            isFavorite: idx % 2 === 0,
            coverImage: s.coverImage
              ? api.resolveImageUrl(s.coverImage)
              : CURATED_DEMO_ITEMS[idx % CURATED_DEMO_ITEMS.length].coverImage,
            toneKey: toneCycle[idx % toneCycle.length],
          };
        });

        // Ensure we also showcase a Movie & Series in the interactive demo if DB top 4 are all Manga
        const hasCinema = liveMapped.some((i) => i.type === 'Movie' || i.type === 'Series');
        const merged = hasCinema
          ? liveMapped
          : [liveMapped[0], liveMapped[1] || CURATED_DEMO_ITEMS[1], CURATED_DEMO_ITEMS[2], CURATED_DEMO_ITEMS[3]].filter(Boolean);

        setDemoItems(merged);
      })
      .catch(() => {
        // Keep curated demo items when offline
      });
    return () => {
      mounted = false;
    };
  }, []);

  const visibleDemoItems = useMemo(() => {
    if (demoFilter === 'READ') {
      const filtered = demoItems.filter((i) => i.type === 'Manga' || i.type === 'Manhwa');
      return filtered.length > 0 ? filtered : CURATED_DEMO_ITEMS.slice(0, 2);
    }
    if (demoFilter === 'WATCH') {
      const filtered = demoItems.filter(
        (i) => i.type === 'Anime' || i.type === 'Movie' || i.type === 'Series'
      );
      return filtered.length > 0 ? filtered : CURATED_DEMO_ITEMS.slice(1, 4);
    }
    return demoItems.slice(0, 3);
  }, [demoItems, demoFilter]);

  const handleDemoIncrement = (id: string) => {
    setDemoItems((prev) =>
      prev.map((item) => {
        if (item._id !== id) return item;
        if (item.type === 'Movie') {
          const nextWatches = (item.rewatchCount || 0) + 1;
          return { ...item, rewatchCount: nextWatches, status: 'Completed' };
        }
        const nextCh = item.totalChapters
          ? Math.min(item.totalChapters, item.currentChapter + 1)
          : item.currentChapter + 1;
        return { ...item, currentChapter: nextCh };
      })
    );
  };

  const handleDownloadApk = () => {
    const url = releaseInfo?.downloadUrl || 'https://github.com/FaroukMBen/chrollomark/releases/latest';
    Linking.openURL(url);
  };

  const displayVersion = releaseInfo?.version || APP_VERSION;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: surface.canvas }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}>
      {/* ─── 1. FLUSH SOFT-BRUTALIST TOP NAVIGATION DECK ─── */}
      <View style={styles.outerSection}>
        <View
          style={[
            styles.navSlab,
            {
              backgroundColor: surface.deckSurface,
              borderColor: surface.borderStrong,
              shadowColor: surface.cardSlab,
            },
          ]}>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => router.push('/(tabs)' as any)}
            style={[
              styles.navBrandCell,
              {
                backgroundColor: MatureTones.plum.base,
                borderRightColor: surface.borderStrong,
              },
            ]}>
            <AppLogo size={26} />
            <Text style={styles.navBrandText}>CHROLLOMARK</Text>
            <View style={[styles.versionTag, { borderColor: MatureTones.plum.highlight }]}>
              <Text style={[styles.versionTagText, { color: MatureTones.plum.text }]}>
                v{displayVersion}
              </Text>
            </View>
          </TouchableOpacity>

          <View style={styles.navSpacer} />

          <View style={[styles.navRightGroup, { borderLeftColor: surface.borderStrong }]}>
            {isTablet && (
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => router.push('/(tabs)/explore')}
                style={[
                  styles.navCellBtn,
                  {
                    backgroundColor: surface.blockElevated,
                    borderRightWidth: 1.5,
                    borderRightColor: surface.borderStrong,
                  },
                ]}>
                <IconSymbol name="magnifyingglass" size={14} color={MatureTones.terracotta.highlight} />
                <Text style={[styles.navCellText, { color: surface.ink }]}>CATALOG</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={handleDownloadApk}
              style={[
                styles.navCellBtn,
                {
                  backgroundColor: MatureTones.mineral.base,
                  borderRightWidth: 1.5,
                  borderRightColor: surface.borderStrong,
                },
              ]}>
              <IconSymbol name="arrow.down.circle.fill" size={15} color={MatureTones.mineral.highlight} />
              {isTablet && (
                <Text style={[styles.navCellText, { color: MatureTones.mineral.text }]}>
                  ANDROID APK
                </Text>
              )}
            </TouchableOpacity>

            {isAuthenticated ? (
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => router.replace('/(tabs)')}
                style={[styles.navCellBtn, { backgroundColor: MatureTones.plum.highlight }]}>
                <IconSymbol name="house.fill" size={14} color="#fff5ff" />
                <Text style={[styles.navCellText, { color: '#fff5ff' }]}>OPEN APP</Text>
              </TouchableOpacity>
            ) : (
              <>
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => router.push('/auth/login')}
                  style={[
                    styles.navCellBtn,
                    {
                      backgroundColor: surface.blockElevated,
                      borderRightWidth: isTablet ? 1.5 : 0,
                      borderRightColor: surface.borderStrong,
                    },
                  ]}>
                  <Text style={[styles.navCellText, { color: surface.ink }]}>SIGN IN</Text>
                </TouchableOpacity>
                {isTablet && (
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={() => router.push('/auth/register')}
                    style={[styles.navCellBtn, { backgroundColor: MatureTones.plum.highlight }]}>
                    <Text style={[styles.navCellText, { color: '#fff5ff' }]}>CREATE ACCOUNT</Text>
                  </TouchableOpacity>
                )}
              </>
            )}
          </View>
        </View>
      </View>

      {/* ─── 2. HERO MASTER SLAB (Soft-Brutalist Flush-Grid) ─── */}
      <View style={styles.outerSection}>
        <View
          style={[
            styles.brutalSlab,
            {
              backgroundColor: surface.block,
              borderColor: surface.borderStrong,
              shadowColor: surface.cardSlab,
            },
          ]}>
          {/* Top Eyebrow Strip */}
          <View
            style={[
              styles.heroEyebrowBand,
              {
                backgroundColor: surface.deckSurface,
                borderBottomColor: surface.borderStrong,
              },
            ]}>
            <View style={styles.eyebrowLeft}>
              <View style={[styles.squareDot, { backgroundColor: MatureTones.plum.highlight }]} />
              <Text style={[styles.eyebrowText, { color: surface.ink }]} numberOfLines={1}>
                MANGA · WEBTOON · ANIME · MOVIES · TV SERIES
              </Text>
            </View>
            {isTablet && (
              <View
                style={[
                  styles.eyebrowRightCell,
                  {
                    backgroundColor: MatureTones.plum.base,
                    borderLeftColor: surface.borderStrong,
                  },
                ]}>
                <Text style={[styles.eyebrowRightText, { color: MatureTones.plum.text }]}>
                  WEB DESKTOP + ANDROID
                </Text>
              </View>
            )}
          </View>

          {/* Main 2-Column Hero Split */}
          <View style={[styles.heroMainSplit, isDesktop && styles.heroMainSplitDesktop]}>
            {/* Left Editorial Pitch */}
            <View
              style={[
                styles.heroLeftCol,
                isDesktop
                  ? { flex: 1.08, borderRightWidth: 1.5, borderRightColor: surface.borderStrong }
                  : { borderBottomWidth: 1.5, borderBottomColor: surface.borderStrong },
              ]}>
              <View style={styles.heroPitchBody}>
                <Text style={[styles.heroHeadline, isDesktop && styles.heroHeadlineDesktop]}>
                  Every Story You Read & Watch.{'\n'}
                  <Text style={{ color: MatureTones.plum.highlight }}>Unified, Ranked & Synced.</Text>
                </Text>

                <Text style={[styles.heroLead, { color: surface.inkMuted }]}>
                  ChrolloMark brings your entire media life under one roof—from weekly Manga & Manhwa chapters to Anime seasons, Movies, and TV Series. Built in crisp Soft-Brutalist segments with zero clutter, live friend milestones, and seamless Web + Android continuity.
                </Text>

                <View style={styles.formatTagsWrap}>
                  {[
                    { label: 'MANGA & MANHWA', tone: MatureTones.plum },
                    { label: 'ANIME SERIES', tone: MatureTones.umber },
                    { label: 'MOVIES (WATCH ×N)', tone: MatureTones.mineral },
                    { label: 'TV SERIES (S# E#)', tone: MatureTones.slate },
                  ].map((tag) => (
                    <View
                      key={tag.label}
                      style={[
                        styles.formatBadge,
                        { backgroundColor: tag.tone.base, borderColor: tag.tone.accent },
                      ]}>
                      <View style={[styles.microDot, { backgroundColor: tag.tone.highlight }]} />
                      <Text style={[styles.formatBadgeText, { color: tag.tone.text }]}>
                        {tag.label}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>

              {/* Flush 2-Cell Hero CTA Strip */}
              <View
                style={[
                  styles.heroCtaBand,
                  !isTablet && { flexDirection: 'column' },
                  { borderTopColor: surface.borderStrong },
                ]}>
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() =>
                    router.push((isAuthenticated ? '/(tabs)' : '/auth/register') as any)
                  }
                  style={[
                    styles.heroCtaCell,
                    { backgroundColor: MatureTones.plum.highlight },
                    isTablet
                      ? { borderRightWidth: 1.5, borderRightColor: surface.borderStrong }
                      : { borderBottomWidth: 1.5, borderBottomColor: surface.borderStrong },
                  ]}>
                  <IconSymbol name="sparkles" size={17} color="#fff5ff" />
                  <View>
                    <Text style={styles.heroCtaPrimaryTitle}>
                      {isAuthenticated ? 'LAUNCH WEB DASHBOARD' : 'START ON WEB — FREE'}
                    </Text>
                    <Text style={styles.heroCtaPrimarySub}>
                      Instant access · Cloud library sync
                    </Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={handleDownloadApk}
                  style={[
                    styles.heroCtaCell,
                    { backgroundColor: MatureTones.mineral.base },
                  ]}>
                  <IconSymbol name="arrow.down.circle.fill" size={18} color={MatureTones.mineral.highlight} />
                  <View>
                    <Text style={[styles.heroCtaSecondaryTitle, { color: MatureTones.mineral.text }]}>
                      DOWNLOAD ANDROID APK
                    </Text>
                    <Text style={[styles.heroCtaSecondarySub, { color: surface.inkMuted }]}>
                      Release v{displayVersion} · Direct install
                    </Text>
                  </View>
                </TouchableOpacity>
              </View>
            </View>

            {/* Right Interactive Live FacetedMediaCard Preview */}
            <View
              style={[
                styles.heroRightCol,
                isDesktop && { flex: 1 },
                { backgroundColor: surface.blockRecessed },
              ]}>
              {/* Interactive Demo Switcher Strip */}
              <View
                style={[
                  styles.demoHeaderBand,
                  {
                    backgroundColor: surface.blockElevated,
                    borderBottomColor: surface.borderStrong,
                  },
                ]}>
                <View style={styles.demoHeaderTitleBox}>
                  <IconSymbol name="play.circle.fill" size={14} color={MatureTones.terracotta.highlight} />
                  <Text style={[styles.demoHeaderTitle, { color: surface.ink }]}>
                    INTERACTIVE PREVIEW — TAP + / ✓
                  </Text>
                </View>

                <View style={[styles.demoFilterGroup, { borderLeftColor: surface.borderStrong }]}>
                  {(['ALL', 'READ', 'WATCH'] as const).map((tab, idx) => {
                    const active = demoFilter === tab;
                    return (
                      <TouchableOpacity
                        key={tab}
                        activeOpacity={0.85}
                        onPress={() => setDemoFilter(tab)}
                        style={[
                          styles.demoFilterCell,
                          idx < 2 && { borderRightWidth: 1.5, borderRightColor: surface.borderStrong },
                          active
                            ? { backgroundColor: MatureTones.terracotta.highlight }
                            : { backgroundColor: surface.deckSurface },
                        ]}>
                        <Text
                          style={[
                            styles.demoFilterText,
                            { color: active ? '#fff5ff' : surface.inkMuted },
                          ]}>
                          {tab}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Real FacetedMediaCard Stack */}
              <View style={styles.demoCardsBody}>
                {visibleDemoItems.map((item) => {
                  const tone = MatureTones[item.toneKey];
                  const isMovie = item.type === 'Movie';
                  const isMovieWatched = isMovie && (item.rewatchCount || 0) > 0;
                  const isEpisodic = item.type === 'Anime' || item.type === 'Series';
                  const progressLabel = isMovie
                    ? isMovieWatched
                      ? `Watched ×${item.rewatchCount}`
                      : 'Unwatched'
                    : isEpisodic
                      ? `S${item.currentSeason || 1} E${item.currentChapter}${item.totalChapters ? ` / ${item.totalChapters}` : ''}`
                      : `Ch. ${item.currentChapter}${item.totalChapters ? ` / ${item.totalChapters}` : ''}`;

                  return (
                    <FacetedMediaCard
                      key={item._id}
                      coverUri={item.coverImage}
                      tone={tone}
                      onPress={() =>
                        item._id.startsWith('sample-')
                          ? router.push('/(tabs)/explore')
                          : router.push(`/story/${item._id}` as any)
                      }
                      rightRail={
                        <TouchableOpacity
                          activeOpacity={0.85}
                          onPress={(e) => {
                            e.stopPropagation();
                            handleDemoIncrement(item._id);
                          }}
                          style={[
                            styles.demoRailBtn,
                            {
                              backgroundColor: isMovie
                                ? isMovieWatched
                                  ? MatureTones.mineral.highlight
                                  : MatureTones.plum.highlight
                                : tone.highlight,
                            },
                          ]}>
                          <IconSymbol
                            name={
                              isMovie
                                ? isMovieWatched
                                  ? 'checkmark.circle.fill'
                                  : 'play.fill'
                                : 'plus'
                            }
                            size={18}
                            color="#fff5ff"
                          />
                        </TouchableOpacity>
                      }>
                      <View style={facetStyles.info}>
                        <Text style={facetStyles.title} numberOfLines={1}>
                          {item.title}
                        </Text>
                        <Text style={facetStyles.author} numberOfLines={1}>
                          {item.author} · {item.type}
                        </Text>
                        <View style={facetStyles.meta}>
                          <View style={[facetStyles.statusPill, { backgroundColor: tone.accent }]}>
                            <View style={[facetStyles.statusDot, { backgroundColor: tone.highlight }]} />
                            <Text style={[facetStyles.statusText, { color: tone.text }]}>
                              {(isMovie && isMovieWatched ? 'WATCHED' : item.status).toUpperCase()}
                            </Text>
                          </View>
                          <Text style={facetStyles.chapter} numberOfLines={1}>
                            {progressLabel}
                          </Text>
                        </View>
                      </View>
                    </FacetedMediaCard>
                  );
                })}
              </View>
            </View>
          </View>

          {/* Bottom 4-Cell Telemetry Strip */}
          <View
            style={[
              styles.telemetryBand,
              !isTablet && { flexWrap: 'wrap' },
              { borderTopColor: surface.borderStrong },
            ]}>
            {[
              { val: '6 FORMATS', lbl: 'Manga · Webtoon · Anime · Film · TV', tone: MatureTones.plum },
              { val: 'CHROLLO + 3 APIS', lbl: 'Native DB + MangaDex · AniList · TMDB', tone: MatureTones.terracotta },
              { val: '3 VIEWS + RANK', lbl: 'Faceted · Grid · Compact · Drag Tier', tone: MatureTones.umber },
              { val: 'ZERO ADS', lbl: 'Ad-Shield Browser & Incognito Lock', tone: MatureTones.mineral },
            ].map((cell, idx) => (
              <View
                key={cell.val}
                style={[
                  styles.telemetryCell,
                  !isTablet && { width: '50%', flex: undefined },
                  isTablet && idx < 3 && { borderRightWidth: 1.5, borderRightColor: surface.borderStrong },
                  !isTablet && idx % 2 === 0 && { borderRightWidth: 1.5, borderRightColor: surface.borderStrong },
                  !isTablet && idx < 2 && { borderBottomWidth: 1.5, borderBottomColor: surface.borderStrong },
                  { backgroundColor: cell.tone.base },
                ]}>
                <Text style={[styles.telemetryVal, { color: cell.tone.highlight }]}>{cell.val}</Text>
                <Text style={[styles.telemetryLbl, { color: cell.tone.text }]} numberOfLines={1}>
                  {cell.lbl}
                </Text>
              </View>
            ))}
          </View>
        </View>
      </View>

      {/* ─── 3. CORE ARCHITECTURE: 2×2 FLUSH FEATURE MATRIX ─── */}
      <View style={styles.outerSection}>
        <View style={styles.sectionHeaderRow}>
          <View style={[styles.sectionAccentBar, { backgroundColor: MatureTones.plum.highlight }]} />
          <View>
            <Text style={[styles.sectionEyebrow, { color: MatureTones.plum.highlight }]}>
              PLATFORM CAPABILITIES
            </Text>
            <Text style={[styles.sectionTitle, { color: surface.ink }]}>
              Built in Solid Segments for Serious Collectors
            </Text>
          </View>
        </View>

        <View style={[styles.featureGrid, isDesktop && styles.featureGridDesktop]}>
          {FEATURE_MATRIX.map((feat) => (
            <View
              key={feat.num}
              style={[
                styles.brutalSlab,
                isDesktop && styles.featureCardHalf,
                {
                  backgroundColor: surface.block,
                  borderColor: surface.borderStrong,
                  shadowColor: surface.cardSlab,
                },
              ]}>
              {/* Flush Feature Header */}
              <View
                style={[
                  styles.featHeaderBand,
                  {
                    backgroundColor: feat.tone.base,
                    borderBottomColor: surface.borderStrong,
                  },
                ]}>
                <View
                  style={[
                    styles.featNumCell,
                    {
                      backgroundColor: feat.tone.accent,
                      borderRightColor: surface.borderStrong,
                    },
                  ]}>
                  <Text style={[styles.featNumText, { color: feat.tone.highlight }]}>{feat.num}</Text>
                </View>
                <View style={styles.featEyebrowCell}>
                  <IconSymbol name={feat.icon} size={15} color={feat.tone.highlight} />
                  <Text style={[styles.featEyebrowText, { color: feat.tone.text }]}>
                    {feat.eyebrow}
                  </Text>
                </View>
              </View>

              {/* Feature Body */}
              <View style={styles.featBody}>
                <Text style={[styles.featTitle, { color: surface.ink }]}>{feat.title}</Text>
                <Text style={[styles.featDesc, { color: surface.inkMuted }]}>{feat.description}</Text>
              </View>

              {/* Flush 3-Cell Spec Strip */}
              <View
                style={[
                  styles.featSpecBand,
                  {
                    backgroundColor: surface.blockElevated,
                    borderTopColor: surface.borderStrong,
                  },
                ]}>
                {feat.specs.map((spec, idx) => (
                  <View
                    key={spec}
                    style={[
                      styles.featSpecCell,
                      idx < 2 && { borderRightWidth: 1.5, borderRightColor: surface.borderStrong },
                    ]}>
                    <Text style={[styles.featSpecText, { color: surface.ink }]} numberOfLines={1}>
                      {spec}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          ))}
        </View>
      </View>

      {/* ─── 4. HOW IT WORKS: 3-COLUMN FLUSH WORKFLOW SLAB ─── */}
      <View style={styles.outerSection}>
        <View
          style={[
            styles.brutalSlab,
            {
              backgroundColor: surface.block,
              borderColor: surface.borderStrong,
              shadowColor: surface.cardSlab,
            },
          ]}>
          <View
            style={[
              styles.workflowHeaderBand,
              {
                backgroundColor: surface.deckSurface,
                borderBottomColor: surface.borderStrong,
              },
            ]}>
            <IconSymbol name="sparkles" size={15} color={MatureTones.umber.highlight} />
            <Text style={[styles.workflowHeaderText, { color: surface.ink }]}>
              HOW CHROLLOMARK WORKS — ZERO FRICTION FROM DISCOVERY TO TIER LIST
            </Text>
          </View>

          <View style={[styles.workflowRow, !isDesktop && { flexDirection: 'column' }]}>
            {WORKFLOW_STEPS.map((w, idx) => (
              <View
                key={w.step}
                style={[
                  styles.workflowCell,
                  isDesktop && idx < 2 && { borderRightWidth: 1.5, borderRightColor: surface.borderStrong },
                  !isDesktop && idx < 2 && { borderBottomWidth: 1.5, borderBottomColor: surface.borderStrong },
                ]}>
                <View style={styles.workflowStepTop}>
                  <View style={[styles.workflowBadge, { backgroundColor: w.tone.base, borderColor: w.tone.accent }]}>
                    <Text style={[styles.workflowBadgeText, { color: w.tone.highlight }]}>{w.step}</Text>
                  </View>
                  <IconSymbol name={w.icon} size={18} color={w.tone.highlight} />
                </View>
                <Text style={[styles.workflowTitle, { color: surface.ink }]}>{w.title}</Text>
                <Text style={[styles.workflowBody, { color: surface.inkMuted }]}>{w.body}</Text>
              </View>
            ))}
          </View>
        </View>
      </View>

      {/* ─── 5. ANDROID APK DISTRIBUTION & LIVE PATCH NOTES HUB ─── */}
      <View style={styles.outerSection}>
        <View style={styles.sectionHeaderRow}>
          <View style={[styles.sectionAccentBar, { backgroundColor: MatureTones.mineral.highlight }]} />
          <View>
            <Text style={[styles.sectionEyebrow, { color: MatureTones.mineral.highlight }]}>
              NATIVE ANDROID BUILD · V{displayVersion}
            </Text>
            <Text style={[styles.sectionTitle, { color: surface.ink }]}>
              Direct APK Download & Live Release Notes
            </Text>
          </View>
        </View>

        <View
          style={[
            styles.brutalSlab,
            {
              backgroundColor: surface.block,
              borderColor: surface.borderStrong,
              shadowColor: surface.cardSlab,
            },
          ]}>
          {/* Top Release Strip */}
          <View
            style={[
              styles.apkTopBand,
              {
                backgroundColor: MatureTones.mineral.base,
                borderBottomColor: surface.borderStrong,
              },
            ]}>
            <View style={styles.eyebrowLeft}>
              <IconSymbol name="checkmark.shield.fill" size={16} color={MatureTones.mineral.highlight} />
              <Text style={[styles.eyebrowText, { color: MatureTones.mineral.text }]}>
                VERIFIED ANDROID APK · OTA + IN-APP AUTO-UPDATER
              </Text>
            </View>
            <View style={[styles.versionTag, { borderColor: MatureTones.mineral.highlight }]}>
              <Text style={[styles.versionTagText, { color: MatureTones.mineral.text }]}>
                v{displayVersion}
              </Text>
            </View>
          </View>

          <View style={[styles.apkMainSplit, isDesktop && styles.heroMainSplitDesktop]}>
            {/* Left: APK Download + Specs */}
            <View
              style={[
                styles.apkLeftCol,
                isDesktop
                  ? { flex: 1, borderRightWidth: 1.5, borderRightColor: surface.borderStrong }
                  : { borderBottomWidth: 1.5, borderBottomColor: surface.borderStrong },
              ]}>
              <View style={styles.apkPitchBody}>
                <Text style={[styles.apkHeadline, { color: surface.ink }]}>
                  Take ChrolloMark Everywhere on Android
                </Text>
                <Text style={[styles.featDesc, { color: surface.inkMuted }]}>
                  Install the native Android build for offline progress queueing, gesture-enabled chapter reading, Ad-Shield mobile browsing, and built-in OTA + APK self-updates directly from GitHub Releases.
                </Text>

                <View style={styles.apkButtonsCol}>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={handleDownloadApk}
                    style={[
                      styles.apkDownloadBtn,
                      {
                        backgroundColor: MatureTones.mineral.highlight,
                        borderColor: surface.borderStrong,
                      },
                    ]}>
                    <IconSymbol name="arrow.down.circle.fill" size={22} color="#0B0B10" />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.apkDownloadBtnTitle}>
                        DOWNLOAD ANDROID APK (v{displayVersion})
                      </Text>
                      <Text style={styles.apkDownloadBtnSub}>
                        Signed release binary · GitHub Releases
                      </Text>
                    </View>
                    <IconSymbol name="arrow.up.right" size={16} color="#0B0B10" />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Flush 4-Cell Build Telemetry */}
              <View
                style={[
                  styles.apkSpecsStrip,
                  {
                    backgroundColor: surface.blockElevated,
                    borderTopColor: surface.borderStrong,
                  },
                ]}>
                {[
                  { k: 'TARGET', v: 'Android 8.0+' },
                  { k: 'ARCH', v: 'ARM64 / Universal' },
                  { k: 'UPDATES', v: 'OTA + APK' },
                  { k: 'SYNC', v: 'Offline + Cloud' },
                ].map((spec, idx) => (
                  <View
                    key={spec.k}
                    style={[
                      styles.apkSpecCell,
                      idx < 3 && { borderRightWidth: 1.5, borderRightColor: surface.borderStrong },
                    ]}>
                    <Text style={[styles.apkSpecKey, { color: surface.inkDim }]}>{spec.k}</Text>
                    <Text style={[styles.apkSpecVal, { color: surface.ink }]} numberOfLines={1}>
                      {spec.v}
                    </Text>
                  </View>
                ))}
              </View>
            </View>

            {/* Right: Live Changelog Rows */}
            <View style={[styles.apkRightCol, isDesktop && { flex: 1 }]}>
              <View
                style={[
                  styles.changelogTitleBand,
                  {
                    backgroundColor: surface.blockElevated,
                    borderBottomColor: surface.borderStrong,
                  },
                ]}>
                <View style={styles.eyebrowLeft}>
                  <IconSymbol name="terminal.fill" size={14} color={MatureTones.plum.highlight} />
                  <Text style={[styles.demoHeaderTitle, { color: surface.ink }]}>
                    WHAT&apos;S NEW IN V{displayVersion}
                  </Text>
                </View>
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => router.push('/profile/dev-log' as any)}>
                  <Text style={[styles.devLogLink, { color: MatureTones.plum.highlight }]}>
                    DEV LOGS →
                  </Text>
                </TouchableOpacity>
              </View>

              <View>
                {(releaseInfo?.changelog || []).map((line, idx, arr) => (
                  <View
                    key={idx}
                    style={[
                      styles.changelogRow,
                      idx < arr.length - 1 && {
                        borderBottomWidth: 1.5,
                        borderBottomColor: surface.border,
                      },
                    ]}>
                    <View
                      style={[
                        styles.changelogIdxBox,
                        {
                          backgroundColor: MatureTones.plum.base,
                          borderColor: MatureTones.plum.accent,
                        },
                      ]}>
                      <Text style={[styles.changelogIdxText, { color: MatureTones.plum.highlight }]}>
                        0{idx + 1}
                      </Text>
                    </View>
                    <Text style={[styles.changelogLineText, { color: surface.ink }]}>{line}</Text>
                  </View>
                ))}
              </View>
            </View>
          </View>
        </View>
      </View>

      {/* ─── 6. FLUSH FOOTER SLAB ─── */}
      <View style={styles.outerSection}>
        <View
          style={[
            styles.footerSlab,
            !isTablet && { flexDirection: 'column', alignItems: 'flex-start', gap: 12 },
            {
              backgroundColor: surface.deckSurface,
              borderColor: surface.borderStrong,
            },
          ]}>
          <View style={styles.eyebrowLeft}>
            <AppLogo size={22} />
            <Text style={[styles.footerBrandText, { color: surface.ink }]}>CHROLLOMARK</Text>
            <Text style={[styles.footerSubText, { color: surface.inkMuted }]}>
              · Web & Android Media Tracker · v{displayVersion}
            </Text>
          </View>

          <View style={styles.footerLinksRow}>
            <TouchableOpacity onPress={() => router.push('/(tabs)/explore')}>
              <Text style={[styles.footerLink, { color: surface.inkMuted }]}>Catalog</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => router.push('/profile/dev-log' as any)}>
              <Text style={[styles.footerLink, { color: surface.inkMuted }]}>Dev Logs</Text>
            </TouchableOpacity>
            {!isAuthenticated && (
              <>
                <TouchableOpacity onPress={() => router.push('/auth/login')}>
                  <Text style={[styles.footerLink, { color: surface.inkMuted }]}>Sign In</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => router.push('/auth/register')}>
                  <Text style={[styles.footerLink, { color: MatureTones.plum.highlight }]}>
                    Create Account
                  </Text>
                </TouchableOpacity>
              </>
            )}
            <TouchableOpacity onPress={handleDownloadApk}>
              <Text style={[styles.footerLink, { color: MatureTones.mineral.highlight }]}>
                Android APK
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingVertical: 12,
    paddingBottom: 56,
    gap: 24,
  },
  outerSection: {
    maxWidth: 1220,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: Spacing.md,
    gap: 12,
  },
  brutalSlab: {
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 4, height: 5 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 5,
  },

  // ─── Top Navbar ───
  navSlab: {
    flexDirection: 'row',
    alignItems: 'stretch',
    height: 54,
    borderRadius: 14,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 3, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 4,
  },
  navBrandCell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 16,
    borderRightWidth: 1.5,
  },
  navBrandText: {
    color: '#fff5ff',
    fontSize: 13.5,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  versionTag: {
    borderWidth: 1,
    borderRadius: 5,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  versionTagText: {
    fontSize: 10,
    fontWeight: '900',
  },
  navSpacer: {
    flex: 1,
  },
  navRightGroup: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderLeftWidth: 1.5,
  },
  navCellBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 16,
  },
  navCellText: {
    fontSize: 11.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },

  // ─── Hero Slab ───
  heroEyebrowBand: {
    flexDirection: 'row',
    alignItems: 'stretch',
    justifyContent: 'space-between',
    minHeight: 40,
    borderBottomWidth: 1.5,
  },
  eyebrowLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  squareDot: {
    width: 8,
    height: 8,
    borderRadius: 2,
  },
  eyebrowText: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.8,
    flexShrink: 1,
  },
  eyebrowRightCell: {
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderLeftWidth: 1.5,
  },
  eyebrowRightText: {
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  heroMainSplit: {
    flexDirection: 'column',
  },
  heroMainSplitDesktop: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  heroLeftCol: {
    justifyContent: 'space-between',
  },
  heroPitchBody: {
    padding: 24,
    gap: 16,
  },
  heroHeadline: {
    color: '#F1F5F9',
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '900',
    letterSpacing: -0.8,
  },
  heroHeadlineDesktop: {
    fontSize: 40,
    lineHeight: 46,
  },
  heroLead: {
    fontSize: 14.5,
    lineHeight: 22,
    fontWeight: '600',
  },
  formatTagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  formatBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1.5,
  },
  microDot: {
    width: 6,
    height: 6,
    borderRadius: 1.5,
  },
  formatBadgeText: {
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  heroCtaBand: {
    flexDirection: 'row',
    borderTopWidth: 1.5,
  },
  heroCtaCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 16,
  },
  heroCtaPrimaryTitle: {
    color: '#fff5ff',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  heroCtaPrimarySub: {
    color: 'rgba(255,245,255,0.82)',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 1,
  },
  heroCtaSecondaryTitle: {
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  heroCtaSecondarySub: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 1,
  },

  // ─── Right Demo Column ───
  heroRightCol: {
    justifyContent: 'space-between',
  },
  demoHeaderBand: {
    flexDirection: 'row',
    alignItems: 'stretch',
    justifyContent: 'space-between',
    height: 40,
    borderBottomWidth: 1.5,
  },
  demoHeaderTitleBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 14,
  },
  demoHeaderTitle: {
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  demoFilterGroup: {
    flexDirection: 'row',
    borderLeftWidth: 1.5,
  },
  demoFilterCell: {
    paddingHorizontal: 11,
    justifyContent: 'center',
    alignItems: 'center',
  },
  demoFilterText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  demoCardsBody: {
    padding: 14,
    gap: 4,
    justifyContent: 'center',
    flex: 1,
  },
  demoRailBtn: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // ─── Telemetry Strip ───
  telemetryBand: {
    flexDirection: 'row',
    borderTopWidth: 1.5,
  },
  telemetryCell: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 2,
  },
  telemetryVal: {
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  telemetryLbl: {
    fontSize: 11,
    fontWeight: '700',
  },

  // ─── Section Headers ───
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 2,
  },
  sectionAccentBar: {
    width: 6,
    height: 36,
    borderRadius: 3,
  },
  sectionEyebrow: {
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 1,
  },
  sectionTitle: {
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.4,
  },

  // ─── 2x2 Feature Matrix ───
  featureGrid: {
    gap: 14,
  },
  featureGridDesktop: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  featureCardHalf: {
    width: '49.1%',
    justifyContent: 'space-between',
  },
  featHeaderBand: {
    flexDirection: 'row',
    alignItems: 'stretch',
    height: 42,
    borderBottomWidth: 1.5,
  },
  featNumCell: {
    width: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1.5,
  },
  featNumText: {
    fontSize: 13,
    fontWeight: '900',
  },
  featEyebrowCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  featEyebrowText: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  featBody: {
    padding: 18,
    gap: 8,
    flex: 1,
  },
  featTitle: {
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  featDesc: {
    fontSize: 13.5,
    lineHeight: 20.5,
    fontWeight: '600',
  },
  featSpecBand: {
    flexDirection: 'row',
    borderTopWidth: 1.5,
    minHeight: 36,
  },
  featSpecCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  featSpecText: {
    fontSize: 10.5,
    fontWeight: '800',
  },

  // ─── 3-Step Workflow Slab ───
  workflowHeaderBand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderBottomWidth: 1.5,
  },
  workflowHeaderText: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.7,
    flexShrink: 1,
  },
  workflowRow: {
    flexDirection: 'row',
  },
  workflowCell: {
    flex: 1,
    padding: 18,
    gap: 8,
  },
  workflowStepTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  workflowBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1.5,
  },
  workflowBadgeText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  workflowTitle: {
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: -0.2,
  },
  workflowBody: {
    fontSize: 13,
    lineHeight: 19.5,
    fontWeight: '600',
  },

  // ─── Android APK Hub ───
  apkTopBand: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingRight: 16,
    minHeight: 42,
    borderBottomWidth: 1.5,
  },
  apkMainSplit: {
    flexDirection: 'column',
  },
  apkLeftCol: {
    justifyContent: 'space-between',
  },
  apkPitchBody: {
    padding: 20,
    gap: 12,
  },
  apkHeadline: {
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  apkButtonsCol: {
    marginTop: 6,
  },
  apkDownloadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  apkDownloadBtnTitle: {
    color: '#0B0B10',
    fontSize: 13.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  apkDownloadBtnSub: {
    color: 'rgba(11,11,16,0.75)',
    fontSize: 11,
    fontWeight: '800',
    marginTop: 1,
  },
  apkSpecsStrip: {
    flexDirection: 'row',
    borderTopWidth: 1.5,
  },
  apkSpecCell: {
    flex: 1,
    paddingHorizontal: 10,
    paddingVertical: 10,
    alignItems: 'center',
    gap: 2,
  },
  apkSpecKey: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  apkSpecVal: {
    fontSize: 11.5,
    fontWeight: '900',
  },
  apkRightCol: {
    justifyContent: 'flex-start',
  },
  changelogTitleBand: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingRight: 16,
    height: 40,
    borderBottomWidth: 1.5,
  },
  devLogLink: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  changelogRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  changelogIdxBox: {
    width: 30,
    height: 26,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  changelogIdxText: {
    fontSize: 10.5,
    fontWeight: '900',
  },
  changelogLineText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18.5,
    fontWeight: '700',
  },

  // ─── Footer ───
  footerSlab: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  footerBrandText: {
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  footerSubText: {
    fontSize: 12,
    fontWeight: '700',
  },
  footerLinksRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 18,
    paddingHorizontal: 16,
  },
  footerLink: {
    fontSize: 12.5,
    fontWeight: '800',
  },
});
