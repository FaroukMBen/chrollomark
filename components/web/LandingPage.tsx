import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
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
import { IconSymbol } from '@/components/ui/icon-symbol';
import { BorderRadius, Spacing } from '@/constants/theme';
import { api } from '@/services/api';
import { useAuth } from '@/store/AuthContext';
import { useUpdate } from '@/store/UpdateContext';

/**
 * Mature, opaque editorial palette (No glassmorphism / no translucent milky overlays)
 */
const MATURE = {
  bg: '#0B0B10',
  seam: '#0B0B10',
  navbar: '#111118',
  graphite: '#14141D',
  graphiteElevated: '#1B1B26',
  plum: '#1D1628',
  plumAccent: '#2A1F3D',
  plumHighlight: '#8E6CEF',
  plumText: '#C8B6FF',
  umber: '#211A16',
  umberAccent: '#30241D',
  umberHighlight: '#D49B54',
  umberText: '#F0CFA0',
  mineral: '#141F20',
  mineralAccent: '#1C2D2E',
  mineralHighlight: '#4FA38D',
  mineralText: '#A3DFCF',
  crimson: '#231519',
  crimsonAccent: '#331D23',
  crimsonHighlight: '#C85A6A',
  crimsonText: '#F2B6BE',
  slate: '#161922',
  slateAccent: '#212634',
  slateHighlight: '#5B86D6',
  slateText: '#B6CCF5',
  text: '#ECEEF4',
  textMuted: '#8E92A4',
  textDim: '#5E6275',
  border: '#232331',
};

interface SampleStory {
  _id: string;
  title: string;
  author: string;
  type: 'Manga' | 'Manhwa' | 'Webtoon' | 'Anime';
  status: 'Reading' | 'Completed' | 'Plan to Read';
  currentChapter: number;
  totalChapters?: number;
  currentSeason?: number;
  rank?: number;
  isFavorite?: boolean;
  coverImage: string;
  tone: 'plum' | 'umber' | 'mineral' | 'crimson';
}

const FALLBACK_SAMPLES: SampleStory[] = [
  {
    _id: 'sample-1',
    title: 'Hunter × Hunter',
    author: 'Yoshihiro Togashi',
    type: 'Manga',
    status: 'Reading',
    currentChapter: 405,
    totalChapters: 410,
    rank: 1,
    isFavorite: true,
    coverImage: 'https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=600&q=80',
    tone: 'plum',
  },
  {
    _id: 'sample-2',
    title: 'Solo Leveling: Ragnarok',
    author: 'Daul • REDICE Studio',
    type: 'Manhwa',
    status: 'Reading',
    currentChapter: 48,
    totalChapters: 120,
    rank: 2,
    isFavorite: true,
    coverImage: 'https://images.unsplash.com/photo-1618336753974-aae8e04506aa?auto=format&fit=crop&w=600&q=80',
    tone: 'umber',
  },
  {
    _id: 'sample-3',
    title: 'Frieren: Beyond Journey’s End',
    author: 'Kanehito Yamada',
    type: 'Anime',
    status: 'Completed',
    currentSeason: 1,
    currentChapter: 28,
    totalChapters: 28,
    rank: 3,
    isFavorite: false,
    coverImage: 'https://images.unsplash.com/photo-1560972550-aba3456b5564?auto=format&fit=crop&w=600&q=80',
    tone: 'mineral',
  },
  {
    _id: 'sample-4',
    title: 'Berserk',
    author: 'Kentaro Miura',
    type: 'Manga',
    status: 'Reading',
    currentChapter: 376,
    totalChapters: 380,
    rank: 4,
    isFavorite: true,
    coverImage: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=600&q=80',
    tone: 'crimson',
  },
];

const TONE_MAP = {
  plum: {
    base: MATURE.plum,
    accent: MATURE.plumAccent,
    highlight: MATURE.plumHighlight,
    text: MATURE.plumText,
    gradient: ['rgba(29, 22, 40, 0.35)', 'rgba(29, 22, 40, 0.88)', '#1D1628'] as const,
  },
  umber: {
    base: MATURE.umber,
    accent: MATURE.umberAccent,
    highlight: MATURE.umberHighlight,
    text: MATURE.umberText,
    gradient: ['rgba(33, 26, 22, 0.35)', 'rgba(33, 26, 22, 0.88)', '#211A16'] as const,
  },
  mineral: {
    base: MATURE.mineral,
    accent: MATURE.mineralAccent,
    highlight: MATURE.mineralHighlight,
    text: MATURE.mineralText,
    gradient: ['rgba(20, 31, 32, 0.35)', 'rgba(20, 31, 32, 0.88)', '#141F20'] as const,
  },
  crimson: {
    base: MATURE.crimson,
    accent: MATURE.crimsonAccent,
    highlight: MATURE.crimsonHighlight,
    text: MATURE.crimsonText,
    gradient: ['rgba(35, 21, 25, 0.35)', 'rgba(35, 21, 25, 0.88)', '#231519'] as const,
  },
};

/**
 * 1-Line Media Card inspired by `libListCard` in `library.tsx`,
 * sliced into 3 distinct "sampling" pieces with mature opaque colors.
 */
function SampledMediaCard({
  item,
  onPress,
}: {
  item: SampleStory;
  onPress?: () => void;
}) {
  const palette = TONE_MAP[item.tone];
  const progressText =
    item.type === 'Anime'
      ? `S${item.currentSeason || 1} E${item.currentChapter}`
      : `Ch. ${item.currentChapter}${item.totalChapters ? ` / ${item.totalChapters}` : ''}`;

  return (
    <TouchableOpacity
      activeOpacity={0.88}
      onPress={onPress}
      style={styles.sampledCardRow}>
      {/* PIECE 1: Left Thumbnail Sample Slice */}
      <View style={[styles.sampledPieceLeft, { backgroundColor: palette.base, borderColor: palette.accent }]}>
        <Image
          source={{ uri: item.coverImage }}
          style={[StyleSheet.absoluteFillObject, { opacity: 0.22 }]}
          contentFit="cover"
        />
        <View style={styles.sampledThumbWrap}>
          <Image
            source={{ uri: item.coverImage }}
            style={[styles.sampledThumb, { borderColor: palette.highlight }]}
            contentFit="cover"
          />
          <View style={[styles.sampledThumbBar, { backgroundColor: palette.highlight }]} />
        </View>
      </View>

      {/* PIECE 2: Center Cinematic Banner Slice (Library 1-line card style) */}
      <View style={[styles.sampledPieceCenter, { backgroundColor: palette.base, borderColor: palette.accent }]}>
        <Image
          source={{ uri: item.coverImage }}
          style={StyleSheet.absoluteFillObject}
          contentFit="cover"
        />
        <LinearGradient
          colors={[palette.gradient[0], palette.gradient[1], palette.gradient[2]]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0.9, y: 0 }}
          style={StyleSheet.absoluteFillObject}
        />

        <View style={styles.sampledCenterContent}>
          <View style={styles.sampledTitleRow}>
            <Text style={styles.sampledTitle} numberOfLines={1}>
              {item.title}
            </Text>
            {item.isFavorite && (
              <View style={[styles.sampledFavDot, { backgroundColor: MATURE.crimsonAccent }]}>
                <IconSymbol name="heart.fill" size={10} color={MATURE.crimsonHighlight} />
              </View>
            )}
          </View>

          <Text style={[styles.sampledAuthor, { color: MATURE.textMuted }]} numberOfLines={1}>
            {item.author}
          </Text>

          <View style={styles.sampledMetaRow}>
            <View style={[styles.sampledStatusPill, { backgroundColor: palette.accent }]}>
              <View style={[styles.sampledStatusDot, { backgroundColor: palette.highlight }]} />
              <Text style={[styles.sampledStatusText, { color: palette.text }]}>
                {item.status.toUpperCase()}
              </Text>
            </View>

            <View style={[styles.sampledTypePill, { backgroundColor: MATURE.graphite }]}>
              <Text style={[styles.sampledTypeText, { color: MATURE.textMuted }]}>
                {item.type.toUpperCase()}
              </Text>
            </View>
          </View>
        </View>
      </View>

      {/* PIECE 3: Right Chapter & Rank Sampling Slice */}
      <View style={[styles.sampledPieceRight, { backgroundColor: palette.accent, borderColor: palette.base }]}>
        {item.rank ? (
          <View style={[styles.sampledRankBadge, { backgroundColor: palette.base }]}>
            <Text style={[styles.sampledRankText, { color: palette.highlight }]}>#{item.rank}</Text>
          </View>
        ) : null}

        <Text style={[styles.sampledChapterValue, { color: MATURE.text }]} numberOfLines={1}>
          {progressText}
        </Text>

        <View style={[styles.sampledPlusCircle, { backgroundColor: palette.highlight }]}>
          <IconSymbol name="plus" size={14} color="#0B0B10" />
        </View>
      </View>
    </TouchableOpacity>
  );
}

/**
 * Feature block sliced into 3 distinct pieces (Index/Title + Specs + Visual Sample)
 */
const SAMPLED_FEATURES = [
  {
    num: '01',
    tag: 'UNIFIED TRACKER',
    title: 'Manga, Manhwa, Webtoon & Anime',
    description:
      'Track chapters, seasons, and episodes with precision. Automatic metadata fusion combines AniList and MangaDex into a single clean library entry.',
    pills: ['Chapter & Season Scrubbing', 'AniList + MangaDex Fusion', 'Offline Queue Sync'],
    icon: 'book.fill' as const,
    tone: 'plum' as const,
    sampleIdx: 0,
  },
  {
    num: '02',
    tag: 'CURATION & TIERING',
    title: 'Ranked Lists & Custom Collections',
    description:
      'Organize your library in 1-line cinematic banners, 2-column grids, or ranked drag-and-drop tier lists. Share public collections or lock private lists.',
    pills: ['1-Line Banner View', 'Drag & Drop Ranking', 'Public & Private Lists'],
    icon: 'list.number' as const,
    tone: 'umber' as const,
    sampleIdx: 1,
  },
  {
    num: '03',
    tag: 'BUILT-IN READER',
    title: 'Native Reader & Ad-Shield Browser',
    description:
      'Read chapters directly inside ChrolloMark with frame-synced zoom or browse external sources protected by our domain-blocking Safe Navigator.',
    pills: ['Zero-Ad Reading', 'Pop-Up Domain Blocker', 'Speed Dial Bookmarks'],
    icon: 'shield.fill' as const,
    tone: 'mineral' as const,
    sampleIdx: 2,
  },
  {
    num: '04',
    tag: 'LIVE COMMUNITY',
    title: 'Real-Time Friend Activity & Reviews',
    description:
      'Follow your friends’ reading milestones as they happen via Socket.io. Compare completion stats, write reviews, and send direct story recommendations.',
    pills: ['Live Chapter Alerts', 'Friend Progress Comparison', 'Story Recommendations'],
    icon: 'person.2.fill' as const,
    tone: 'crimson' as const,
    sampleIdx: 3,
  },
];

export function LandingPage() {
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  const { releaseInfo } = useUpdate();
  const { width } = useWindowDimensions();

  const isDesktop = width >= 960;
  const isTablet = width >= 680;

  const [samples, setSamples] = useState<SampleStory[]>(FALLBACK_SAMPLES);

  useEffect(() => {
    let mounted = true;
    api
      .getStories({ sort: 'popularity', limit: '4' })
      .then((res) => {
        if (!mounted || !res?.stories || res.stories.length === 0) return;
        const tones: Array<'plum' | 'umber' | 'mineral' | 'crimson'> = [
          'plum',
          'umber',
          'mineral',
          'crimson',
        ];
        const mapped: SampleStory[] = res.stories.slice(0, 4).map((s: any, idx: number) => ({
          _id: s._id,
          title: s.title || FALLBACK_SAMPLES[idx].title,
          author: s.author || s.genres?.[0] || s.type || 'Story',
          type: (s.type as any) || 'Manga',
          status: idx === 2 ? 'Completed' : 'Reading',
          currentChapter: s.totalChapters ? Math.max(1, Math.floor(s.totalChapters * 0.85)) : 42 + idx * 19,
          totalChapters: s.totalChapters || undefined,
          currentSeason: 1,
          rank: idx + 1,
          isFavorite: idx !== 2,
          coverImage: s.coverImage ? api.resolveImageUrl(s.coverImage) : FALLBACK_SAMPLES[idx].coverImage,
          tone: tones[idx % tones.length],
        }));
        while (mapped.length < 4) {
          mapped.push(FALLBACK_SAMPLES[mapped.length]);
        }
        setSamples(mapped);
      })
      .catch(() => {
        // Keep curated fallback samples if offline
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleDownloadApk = () => {
    const url = releaseInfo?.downloadUrl || 'https://github.com/FaroukMBen/chrollomark/releases/latest';
    Linking.openURL(url);
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}>
      {/* ─── TOP NAVBAR (Solid Mature Slate) ─── */}
      <View style={styles.navbarWrapper}>
        <View style={styles.navbar}>
          <View style={styles.brandRow}>
            <AppLogo size={36} />
            <Text style={styles.brandName}>ChrolloMark</Text>
            <View style={styles.versionPill}>
              <Text style={styles.versionPillText}>v{releaseInfo.version}</Text>
            </View>
          </View>

          <View style={styles.navActions}>
            {isTablet && (
              <TouchableOpacity
                style={styles.navLinkBtn}
                onPress={() => router.push('/(tabs)/explore')}>
                <Text style={styles.navLinkText}>Catalog</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity style={styles.navApkBtn} onPress={handleDownloadApk}>
              <IconSymbol name="arrow.down.circle" size={15} color={MATURE.mineralHighlight} />
              {isTablet && <Text style={styles.navApkBtnText}>Android APK</Text>}
            </TouchableOpacity>

            {isAuthenticated ? (
              <TouchableOpacity
                style={styles.navPrimaryBtn}
                onPress={() => router.replace('/(tabs)')}>
                <Text style={styles.navPrimaryBtnText}>Dashboard</Text>
              </TouchableOpacity>
            ) : (
              <>
                <TouchableOpacity
                  style={styles.navSecondaryBtn}
                  onPress={() => router.push('/auth/login')}>
                  <Text style={styles.navSecondaryBtnText}>Sign In</Text>
                </TouchableOpacity>
                {isTablet && (
                  <TouchableOpacity
                    style={styles.navPrimaryBtn}
                    onPress={() => router.push('/auth/register')}>
                    <Text style={styles.navPrimaryBtnText}>Create Account</Text>
                  </TouchableOpacity>
                )}
              </>
            )}
          </View>
        </View>
      </View>

      {/* ─── HERO COMPONENT: SLICED INTO 4 SAMPLING PIECES ─── */}
      <View style={styles.sectionContainer}>
        <View style={[styles.heroMosaicShell, isDesktop && styles.heroMosaicShellDesktop]}>
          {/* LEFT COLUMN (Pieces 1 & 2) */}
          <View style={[styles.heroColLeft, isDesktop && { flex: 1.08 }]}>
            {/* PIECE 1: Main Editorial Pitch (Top-Left Slice) */}
            <View
              style={[
                styles.heroPieceMain,
                isDesktop ? styles.cutTopLeft : styles.cutTopFull,
              ]}>
              <View style={styles.eyebrowRow}>
                <View style={styles.eyebrowTag}>
                  <View style={styles.eyebrowDot} />
                  <Text style={styles.eyebrowTagText}>MANGA • WEBTOON • ANIME</Text>
                </View>
                <View style={styles.eyebrowPlatformTag}>
                  <Text style={styles.eyebrowPlatformText}>WEB + ANDROID</Text>
                </View>
              </View>

              <Text style={[styles.heroHeadline, isDesktop && styles.heroHeadlineDesktop]}>
                Your Reading Library,{'\n'}
                <Text style={{ color: MATURE.plumHighlight }}>Sampled & Ranked.</Text>
              </Text>

              <Text style={styles.heroLead}>
                A mature, distraction-free tracker built for manga, manhwa, and anime readers. Organize your library with cinematic 1-line media banners, rank your top series, and sync seamlessly between Web and Android.
              </Text>

              <View style={[styles.heroButtonsRow, !isTablet && { flexDirection: 'column' }]}>
                <TouchableOpacity
                  style={styles.ctaPrimary}
                  activeOpacity={0.85}
                  onPress={() => router.push(isAuthenticated ? '/(tabs)/explore' : '/auth/register')}>
                  <IconSymbol name="globe" size={18} color="#FFF" />
                  <Text style={styles.ctaPrimaryText}>
                    {isAuthenticated ? 'Open Web Catalog' : 'Start on Web — Free'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.ctaApk}
                  activeOpacity={0.85}
                  onPress={handleDownloadApk}>
                  <IconSymbol name="arrow.down.circle" size={18} color={MATURE.umberHighlight} />
                  <View>
                    <Text style={styles.ctaApkTitle}>Download Android APK</Text>
                    <Text style={styles.ctaApkSub}>Release v{releaseInfo.version} • Direct APK</Text>
                  </View>
                </TouchableOpacity>
              </View>
            </View>

            {/* PIECE 2: 3-Segment Stats Strip (Bottom-Left Slice, itself cut into 3 solid blocks) */}
            <View style={styles.heroStatsStrip}>
              <View
                style={[
                  styles.heroStatSlice,
                  { backgroundColor: MATURE.umber, borderColor: MATURE.umberAccent },
                  isDesktop ? styles.cutBottomLeftCorner : { borderRadius: 6 },
                ]}>
                <Text style={[styles.heroStatValue, { color: MATURE.umberText }]}>1-LINE</Text>
                <Text style={styles.heroStatLabel}>Cinematic Banner Cards</Text>
              </View>

              <View
                style={[
                  styles.heroStatSlice,
                  { backgroundColor: MATURE.mineral, borderColor: MATURE.mineralAccent },
                ]}>
                <Text style={[styles.heroStatValue, { color: MATURE.mineralText }]}>2 SOURCES</Text>
                <Text style={styles.heroStatLabel}>AniList + MangaDex Fusion</Text>
              </View>

              <View
                style={[
                  styles.heroStatSlice,
                  { backgroundColor: MATURE.crimson, borderColor: MATURE.crimsonAccent },
                ]}>
                <Text style={[styles.heroStatValue, { color: MATURE.crimsonText }]}>AD-SHIELD</Text>
                <Text style={styles.heroStatLabel}>Built-In Reader & Browser</Text>
              </View>
            </View>
          </View>

          {/* RIGHT COLUMN (Pieces 3 & 4: Library Media Card Sampling Showcase) */}
          <View style={[styles.heroColRight, isDesktop && { flex: 0.98 }]}>
            {/* PIECE 3: Top-Right Header Slice */}
            <View
              style={[
                styles.heroShowcaseHeaderSlice,
                isDesktop ? styles.cutTopRight : { borderRadius: 6 },
              ]}>
              <View style={styles.showcaseHeaderLeft}>
                <View style={styles.showcaseIconBox}>
                  <IconSymbol name="books.vertical.fill" size={16} color={MATURE.plumHighlight} />
                </View>
                <View>
                  <Text style={styles.showcaseTitle}>LIBRARY MEDIA SAMPLING</Text>
                  <Text style={styles.showcaseSubtitle}>
                    1-Line Banner Style • Sliced 3-Part Architecture
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                style={styles.showcaseExploreBtn}
                onPress={() => router.push('/(tabs)/explore')}>
                <Text style={styles.showcaseExploreText}>EXPLORE</Text>
                <IconSymbol name="arrow.up.right" size={12} color={MATURE.plumText} />
              </TouchableOpacity>
            </View>

            {/* PIECE 4: Stack of Sampled 1-Line Media Cards + Bottom Status Slice */}
            <View
              style={[
                styles.heroShowcaseBodySlice,
                isDesktop ? styles.cutBottomRight : styles.cutBottomFull,
              ]}>
              <View style={styles.sampledCardsStack}>
                {samples.slice(0, 3).map((item) => (
                  <SampledMediaCard
                    key={item._id}
                    item={item}
                    onPress={() =>
                      item._id.startsWith('sample-')
                        ? router.push('/(tabs)/explore')
                        : router.push(`/story/${item._id}` as any)
                    }
                  />
                ))}
              </View>

              {/* Bottom Solid Bar inside Piece 4 */}
              <View style={styles.showcaseFooterBar}>
                <View style={styles.showcaseFooterItem}>
                  <View style={[styles.solidDot, { backgroundColor: MATURE.mineralHighlight }]} />
                  <Text style={styles.showcaseFooterText}>Real-Time Socket.io Progress</Text>
                </View>
                <Text style={styles.showcaseFooterRight}>RANKED & SYNCED</Text>
              </View>
            </View>
          </View>
        </View>
      </View>

      {/* ─── PRESENTATION SECTION: EACH FEATURE CUT INTO 3 SAMPLING PIECES ─── */}
      <View style={styles.sectionContainer}>
        <View style={styles.sectionTitleBlock}>
          <View style={styles.sectionIndexTag}>
            <Text style={styles.sectionIndexText}>ARCHITECTURE & FEATURES</Text>
          </View>
          <Text style={styles.sectionMainTitle}>
            Designed in Solid Segments, Built for Daily Tracking
          </Text>
          <Text style={styles.sectionMainSub}>
            Every module in ChrolloMark is crafted for fast chapter updates, visual clarity, and cross-platform continuity.
          </Text>
        </View>

        <View style={styles.featuresStack}>
          {SAMPLED_FEATURES.map((feat) => {
            const palette = TONE_MAP[feat.tone];
            const sampleStory = samples[feat.sampleIdx] || FALLBACK_SAMPLES[feat.sampleIdx];

            return (
              <View
                key={feat.num}
                style={[styles.featureMosaicRow, isDesktop && styles.featureMosaicRowDesktop]}>
                {/* PIECE A: Left Identity & Number Slice */}
                <View
                  style={[
                    styles.featureSliceA,
                    { backgroundColor: palette.base, borderColor: palette.accent },
                    isDesktop ? styles.rowCutLeft : styles.colCutTop,
                  ]}>
                  <View style={styles.featureSliceATop}>
                    <View style={[styles.featureNumBox, { backgroundColor: palette.accent }]}>
                      <Text style={[styles.featureNumText, { color: palette.highlight }]}>
                        {feat.num}
                      </Text>
                    </View>
                    <View style={[styles.featureTagBox, { backgroundColor: MATURE.bg }]}>
                      <Text style={[styles.featureTagText, { color: palette.text }]}>
                        {feat.tag}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.featureSliceABottom}>
                    <IconSymbol name={feat.icon} size={22} color={palette.highlight} />
                    <Text style={styles.featureSliceTitle}>{feat.title}</Text>
                  </View>
                </View>

                {/* PIECE B: Center Explanation & Solid Spec Pills Slice */}
                <View style={styles.featureSliceB}>
                  <Text style={styles.featureSliceDesc}>{feat.description}</Text>
                  <View style={styles.featurePillsRow}>
                    {feat.pills.map((pill) => (
                      <View
                        key={pill}
                        style={[
                          styles.featureSolidPill,
                          { backgroundColor: palette.base, borderColor: palette.accent },
                        ]}>
                        <View
                          style={[styles.featurePillSquare, { backgroundColor: palette.highlight }]}
                        />
                        <Text style={[styles.featurePillText, { color: palette.text }]}>
                          {pill}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>

                {/* PIECE C: Right Live Media Card Sample Slice */}
                <View
                  style={[
                    styles.featureSliceC,
                    { backgroundColor: MATURE.graphiteElevated, borderColor: MATURE.border },
                    isDesktop ? styles.rowCutRight : styles.colCutBottom,
                  ]}>
                  <Text style={styles.featureSampleLabel}>LIVE COMPONENT SAMPLE</Text>
                  <SampledMediaCard
                    item={sampleStory}
                    onPress={() =>
                      sampleStory._id.startsWith('sample-')
                        ? router.push('/(tabs)/explore')
                        : router.push(`/story/${sampleStory._id}` as any)
                    }
                  />
                </View>
              </View>
            );
          })}
        </View>
      </View>

      {/* ─── ANDROID APK DOWNLOAD COMPONENT: SLICED INTO 4 MATURE PIECES ─── */}
      <View style={styles.sectionContainer}>
        <View style={styles.sectionTitleBlock}>
          <View style={[styles.sectionIndexTag, { backgroundColor: MATURE.mineral, borderColor: MATURE.mineralAccent }]}>
            <Text style={[styles.sectionIndexText, { color: MATURE.mineralText }]}>
              ANDROID RELEASE • V{releaseInfo.version}
            </Text>
          </View>
          <Text style={styles.sectionMainTitle}>Native Android APK Distribution</Text>
        </View>

        <View style={styles.apkMosaicContainer}>
          {/* TOP ROW OF APK COMPONENT (Pieces 1 & 2) */}
          <View style={[styles.apkTopRow, isDesktop && styles.apkTopRowDesktop]}>
            {/* PIECE 1: Main APK Pitch & Download Action (Top-Left) */}
            <View
              style={[
                styles.apkPieceMain,
                isDesktop ? styles.cutTopLeft : styles.cutTopFull,
              ]}>
              <View style={styles.apkBadgeRow}>
                <View style={styles.apkSolidBadge}>
                  <IconSymbol name="checkmark.shield.fill" size={14} color={MATURE.mineralHighlight} />
                  <Text style={styles.apkSolidBadgeText}>VERIFIED APK BUILD</Text>
                </View>
                <View style={styles.apkSolidVersion}>
                  <Text style={styles.apkSolidVersionText}>v{releaseInfo.version}</Text>
                </View>
              </View>

              <Text style={styles.apkHeadline}>
                Install ChrolloMark on Android
              </Text>
              <Text style={styles.apkSubtext}>
                Get the complete mobile experience with offline progress queueing, native gesture manga reader, Ad-Shield browser, and built-in OTA + APK auto-updater.
              </Text>

              <View style={[styles.apkButtonGroup, !isTablet && { flexDirection: 'column' }]}>
                <TouchableOpacity
                  style={styles.apkPrimaryDownloadBtn}
                  activeOpacity={0.85}
                  onPress={handleDownloadApk}>
                  <IconSymbol name="arrow.down.circle" size={22} color="#0B0B10" />
                  <View>
                    <Text style={styles.apkPrimaryDownloadTitle}>
                      Download Android APK (v{releaseInfo.version})
                    </Text>
                    <Text style={styles.apkPrimaryDownloadSub}>
                      Direct Download from GitHub Releases
                    </Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.apkSecondaryBtn}
                  activeOpacity={0.85}
                  onPress={handleDownloadApk}>
                  <IconSymbol name="arrow.up.right" size={16} color={MATURE.text} />
                  <Text style={styles.apkSecondaryBtnText}>GitHub Release Page</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* PIECE 2: Technical Specs & Build Telemetry (Top-Right) */}
            <View
              style={[
                styles.apkPieceSpecs,
                isDesktop ? styles.cutTopRight : { borderRadius: 6 },
              ]}>
              <Text style={styles.apkSpecsTitle}>BUILD TELEMETRY</Text>

              <View style={styles.apkSpecRow}>
                <Text style={styles.apkSpecKey}>VERSION</Text>
                <Text style={[styles.apkSpecVal, { color: MATURE.umberText }]}>
                  v{releaseInfo.version}
                </Text>
              </View>
              <View style={styles.apkSpecDivider} />

              <View style={styles.apkSpecRow}>
                <Text style={styles.apkSpecKey}>PLATFORM</Text>
                <Text style={styles.apkSpecVal}>Android 8.0+ (ARM64)</Text>
              </View>
              <View style={styles.apkSpecDivider} />

              <View style={styles.apkSpecRow}>
                <Text style={styles.apkSpecKey}>UPDATER</Text>
                <Text style={[styles.apkSpecVal, { color: MATURE.mineralText }]}>
                  OTA + In-App APK
                </Text>
              </View>
              <View style={styles.apkSpecDivider} />

              <View style={styles.apkSpecRow}>
                <Text style={styles.apkSpecKey}>SOURCE</Text>
                <Text style={[styles.apkSpecVal, { color: MATURE.plumText }]}>
                  version.json Sync
                </Text>
              </View>
            </View>
          </View>

          {/* BOTTOM ROW OF APK COMPONENT (Pieces 3 & 4) */}
          <View style={[styles.apkBottomRow, isDesktop && styles.apkBottomRowDesktop]}>
            {/* PIECE 3: Live Changelog from version.json (Bottom-Left) */}
            <View
              style={[
                styles.apkPieceChangelog,
                isDesktop ? styles.cutBottomLeft : { borderRadius: 6 },
              ]}>
              <View style={styles.changelogHeaderRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <IconSymbol name="terminal.fill" size={16} color={MATURE.plumHighlight} />
                  <Text style={styles.changelogHeaderTitle}>
                    PATCH NOTES • V{releaseInfo.version}
                  </Text>
                </View>
                <View style={styles.changelogSourceTag}>
                  <Text style={styles.changelogSourceText}>LIVE FROM GITHUB</Text>
                </View>
              </View>

              <View style={styles.changelogList}>
                {(releaseInfo.changelog || []).map((line, index) => (
                  <View key={index} style={styles.changelogItemRow}>
                    <View style={styles.changelogIndexBox}>
                      <Text style={styles.changelogIndexText}>0{index + 1}</Text>
                    </View>
                    <Text style={styles.changelogItemText}>{line}</Text>
                  </View>
                ))}
              </View>
            </View>

            {/* PIECE 4: 3-Piece Installation Sampling (Bottom-Right) */}
            <View
              style={[
                styles.apkPieceInstall,
                isDesktop ? styles.cutBottomRight : styles.cutBottomFull,
              ]}>
              <Text style={styles.installHeaderTitle}>INSTALLATION FLOW</Text>

              <View style={styles.installSlicesCol}>
                <View style={[styles.installMiniSlice, { backgroundColor: MATURE.plum, borderColor: MATURE.plumAccent }]}>
                  <Text style={[styles.installStepBadge, { color: MATURE.plumHighlight }]}>STEP 01</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.installStepTitle}>Download the APK File</Text>
                    <Text style={styles.installStepDesc}>
                      Fetch the latest signed build from GitHub Releases.
                    </Text>
                  </View>
                </View>

                <View style={[styles.installMiniSlice, { backgroundColor: MATURE.umber, borderColor: MATURE.umberAccent }]}>
                  <Text style={[styles.installStepBadge, { color: MATURE.umberHighlight }]}>STEP 02</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.installStepTitle}>Allow Browser Install</Text>
                    <Text style={styles.installStepDesc}>
                      Open the APK and confirm installation on your Android device.
                    </Text>
                  </View>
                </View>

                <View style={[styles.installMiniSlice, { backgroundColor: MATURE.mineral, borderColor: MATURE.mineralAccent }]}>
                  <Text style={[styles.installStepBadge, { color: MATURE.mineralHighlight }]}>STEP 03</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.installStepTitle}>Sign In & Auto-Sync</Text>
                    <Text style={styles.installStepDesc}>
                      Your Web library, collections, and updates sync immediately.
                    </Text>
                  </View>
                </View>
              </View>
            </View>
          </View>
        </View>
      </View>

      {/* ─── FOOTER ─── */}
      <View style={styles.footer}>
        <View style={styles.footerInner}>
          <View style={styles.brandRow}>
            <AppLogo size={26} />
            <Text style={styles.footerBrand}>ChrolloMark</Text>
            <Text style={styles.footerMeta}>• Web & Android v{releaseInfo.version}</Text>
          </View>

          <View style={styles.footerLinks}>
            <TouchableOpacity onPress={() => router.push('/(tabs)/explore')}>
              <Text style={styles.footerLinkText}>Explore</Text>
            </TouchableOpacity>
            {!isAuthenticated && (
              <>
                <TouchableOpacity onPress={() => router.push('/auth/login')}>
                  <Text style={styles.footerLinkText}>Sign In</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => router.push('/auth/register')}>
                  <Text style={styles.footerLinkText}>Register</Text>
                </TouchableOpacity>
              </>
            )}
            <TouchableOpacity onPress={handleDownloadApk}>
              <Text style={[styles.footerLinkText, { color: MATURE.umberHighlight }]}>
                Android APK
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

const OUTER_RADIUS = 24;
const INNER_CUT = 5;
const SEAM_GAP = 6;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: MATURE.bg,
  },
  scrollContent: {
    paddingBottom: 48,
    backgroundColor: MATURE.bg,
  },

  // ─── Outer vs Inner Cut Radii (gives the "1 component sliced into 3-4 pieces" look) ───
  cutTopLeft: {
    borderTopLeftRadius: OUTER_RADIUS,
    borderTopRightRadius: INNER_CUT,
    borderBottomLeftRadius: INNER_CUT,
    borderBottomRightRadius: INNER_CUT,
  },
  cutTopRight: {
    borderTopLeftRadius: INNER_CUT,
    borderTopRightRadius: OUTER_RADIUS,
    borderBottomLeftRadius: INNER_CUT,
    borderBottomRightRadius: INNER_CUT,
  },
  cutBottomLeft: {
    borderTopLeftRadius: INNER_CUT,
    borderTopRightRadius: INNER_CUT,
    borderBottomLeftRadius: OUTER_RADIUS,
    borderBottomRightRadius: INNER_CUT,
  },
  cutBottomLeftCorner: {
    borderTopLeftRadius: INNER_CUT,
    borderTopRightRadius: INNER_CUT,
    borderBottomLeftRadius: OUTER_RADIUS,
    borderBottomRightRadius: INNER_CUT,
  },
  cutBottomRight: {
    borderTopLeftRadius: INNER_CUT,
    borderTopRightRadius: INNER_CUT,
    borderBottomLeftRadius: INNER_CUT,
    borderBottomRightRadius: OUTER_RADIUS,
  },
  cutTopFull: {
    borderTopLeftRadius: OUTER_RADIUS,
    borderTopRightRadius: OUTER_RADIUS,
    borderBottomLeftRadius: INNER_CUT,
    borderBottomRightRadius: INNER_CUT,
  },
  cutBottomFull: {
    borderTopLeftRadius: INNER_CUT,
    borderTopRightRadius: INNER_CUT,
    borderBottomLeftRadius: OUTER_RADIUS,
    borderBottomRightRadius: OUTER_RADIUS,
  },
  rowCutLeft: {
    borderTopLeftRadius: OUTER_RADIUS,
    borderBottomLeftRadius: OUTER_RADIUS,
    borderTopRightRadius: INNER_CUT,
    borderBottomRightRadius: INNER_CUT,
  },
  rowCutRight: {
    borderTopLeftRadius: INNER_CUT,
    borderBottomLeftRadius: INNER_CUT,
    borderTopRightRadius: OUTER_RADIUS,
    borderBottomRightRadius: OUTER_RADIUS,
  },
  colCutTop: {
    borderTopLeftRadius: OUTER_RADIUS,
    borderTopRightRadius: OUTER_RADIUS,
    borderBottomLeftRadius: INNER_CUT,
    borderBottomRightRadius: INNER_CUT,
  },
  colCutBottom: {
    borderTopLeftRadius: INNER_CUT,
    borderTopRightRadius: INNER_CUT,
    borderBottomLeftRadius: OUTER_RADIUS,
    borderBottomRightRadius: OUTER_RADIUS,
  },

  // ─── Navbar ───
  navbarWrapper: {
    backgroundColor: MATURE.navbar,
    borderBottomWidth: 1,
    borderBottomColor: MATURE.border,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 14,
  },
  navbar: {
    maxWidth: 1220,
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandName: {
    color: MATURE.text,
    fontSize: 19,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  versionPill: {
    backgroundColor: MATURE.plum,
    borderColor: MATURE.plumAccent,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  versionPillText: {
    color: MATURE.plumText,
    fontSize: 11,
    fontWeight: '800',
  },
  navActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  navLinkBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  navLinkText: {
    color: MATURE.textMuted,
    fontSize: 13,
    fontWeight: '700',
  },
  navApkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: MATURE.mineral,
    borderColor: MATURE.mineralAccent,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  navApkBtnText: {
    color: MATURE.mineralText,
    fontSize: 12,
    fontWeight: '800',
  },
  navSecondaryBtn: {
    backgroundColor: MATURE.graphiteElevated,
    borderColor: MATURE.border,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  navSecondaryBtnText: {
    color: MATURE.text,
    fontSize: 12,
    fontWeight: '800',
  },
  navPrimaryBtn: {
    backgroundColor: MATURE.plumHighlight,
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: 8,
  },
  navPrimaryBtnText: {
    color: '#0B0B10',
    fontSize: 12,
    fontWeight: '900',
  },

  // ─── Section Container ───
  sectionContainer: {
    maxWidth: 1220,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: Spacing.lg,
    marginTop: 36,
  },

  // ─── HERO 4-PIECE SLICED COMPONENT ───
  heroMosaicShell: {
    gap: SEAM_GAP,
  },
  heroMosaicShellDesktop: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  heroColLeft: {
    gap: SEAM_GAP,
  },
  heroColRight: {
    gap: SEAM_GAP,
  },
  heroPieceMain: {
    flex: 1,
    backgroundColor: MATURE.graphite,
    borderWidth: 1,
    borderColor: MATURE.border,
    padding: 28,
    justifyContent: 'space-between',
    gap: 20,
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  eyebrowTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: MATURE.plum,
    borderColor: MATURE.plumAccent,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  eyebrowDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: MATURE.plumHighlight,
  },
  eyebrowTagText: {
    color: MATURE.plumText,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  eyebrowPlatformTag: {
    backgroundColor: MATURE.umber,
    borderColor: MATURE.umberAccent,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  eyebrowPlatformText: {
    color: MATURE.umberText,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  heroHeadline: {
    color: MATURE.text,
    fontSize: 34,
    fontWeight: '900',
    letterSpacing: -1,
    lineHeight: 40,
  },
  heroHeadlineDesktop: {
    fontSize: 46,
    lineHeight: 52,
  },
  heroLead: {
    color: MATURE.textMuted,
    fontSize: 15,
    lineHeight: 23,
  },
  heroButtonsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 4,
  },
  ctaPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: MATURE.plumHighlight,
    paddingHorizontal: 22,
    paddingVertical: 15,
    borderRadius: 10,
  },
  ctaPrimaryText: {
    color: '#0B0B10',
    fontSize: 14,
    fontWeight: '900',
  },
  ctaApk: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: MATURE.umber,
    borderColor: MATURE.umberAccent,
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 10,
  },
  ctaApkTitle: {
    color: MATURE.umberText,
    fontSize: 13,
    fontWeight: '900',
  },
  ctaApkSub: {
    color: MATURE.textMuted,
    fontSize: 10,
    fontWeight: '700',
  },

  // Piece 2: 3-Segment Stats Strip
  heroStatsStrip: {
    flexDirection: 'row',
    gap: SEAM_GAP,
  },
  heroStatSlice: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: INNER_CUT,
    borderWidth: 1,
    gap: 3,
  },
  heroStatValue: {
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  heroStatLabel: {
    color: MATURE.textMuted,
    fontSize: 11,
    fontWeight: '600',
    lineHeight: 15,
  },

  // Piece 3 & 4: Right Column Showcase
  heroShowcaseHeaderSlice: {
    backgroundColor: MATURE.plum,
    borderColor: MATURE.plumAccent,
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  showcaseHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  showcaseIconBox: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: MATURE.plumAccent,
    justifyContent: 'center',
    alignItems: 'center',
  },
  showcaseTitle: {
    color: MATURE.text,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  showcaseSubtitle: {
    color: MATURE.plumText,
    fontSize: 11,
    fontWeight: '600',
    marginTop: 1,
  },
  showcaseExploreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: MATURE.plumAccent,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  showcaseExploreText: {
    color: MATURE.plumText,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.6,
  },

  heroShowcaseBodySlice: {
    flex: 1,
    backgroundColor: MATURE.graphite,
    borderColor: MATURE.border,
    borderWidth: 1,
    padding: 14,
    justifyContent: 'space-between',
    gap: 12,
  },
  sampledCardsStack: {
    gap: 10,
  },
  showcaseFooterBar: {
    backgroundColor: MATURE.graphiteElevated,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  showcaseFooterItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  solidDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  showcaseFooterText: {
    color: MATURE.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  showcaseFooterRight: {
    color: MATURE.mineralText,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.8,
  },

  // ─── SAMPLED 1-LINE MEDIA CARD (3-Piece Library Card Architecture) ───
  sampledCardRow: {
    flexDirection: 'row',
    height: 104,
    gap: 5,
  },
  sampledPieceLeft: {
    width: 78,
    borderTopLeftRadius: 16,
    borderBottomLeftRadius: 16,
    borderTopRightRadius: 4,
    borderBottomRightRadius: 4,
    borderWidth: 1,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  sampledThumbWrap: {
    alignItems: 'center',
    gap: 5,
  },
  sampledThumb: {
    width: 52,
    height: 70,
    borderRadius: 8,
    borderWidth: 1.5,
  },
  sampledThumbBar: {
    width: 26,
    height: 3.5,
    borderRadius: 2,
  },
  sampledPieceCenter: {
    flex: 1,
    borderRadius: 4,
    borderWidth: 1,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  sampledCenterContent: {
    paddingHorizontal: 14,
    gap: 3,
  },
  sampledTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sampledTitle: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  sampledFavDot: {
    width: 20,
    height: 20,
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sampledAuthor: {
    fontSize: 11,
    fontWeight: '700',
  },
  sampledMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
  },
  sampledStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
  },
  sampledStatusDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  sampledStatusText: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  sampledTypePill: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 4,
  },
  sampledTypeText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  sampledPieceRight: {
    width: 82,
    borderTopLeftRadius: 4,
    borderBottomLeftRadius: 4,
    borderTopRightRadius: 16,
    borderBottomRightRadius: 16,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sampledRankBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
  },
  sampledRankText: {
    fontSize: 10,
    fontWeight: '900',
  },
  sampledChapterValue: {
    fontSize: 11,
    fontWeight: '900',
    textAlign: 'center',
  },
  sampledPlusCircle: {
    width: 26,
    height: 26,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // ─── FEATURES: 3-PIECE SLICED COMPONENTS ───
  sectionTitleBlock: {
    marginBottom: 20,
    gap: 8,
  },
  sectionIndexTag: {
    alignSelf: 'flex-start',
    backgroundColor: MATURE.plum,
    borderColor: MATURE.plumAccent,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  sectionIndexText: {
    color: MATURE.plumText,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
  },
  sectionMainTitle: {
    color: MATURE.text,
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: -0.6,
  },
  sectionMainSub: {
    color: MATURE.textMuted,
    fontSize: 14,
    lineHeight: 21,
    maxWidth: 640,
  },
  featuresStack: {
    gap: 14,
  },
  featureMosaicRow: {
    gap: SEAM_GAP,
  },
  featureMosaicRowDesktop: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  featureSliceA: {
    flex: 0.75,
    padding: 20,
    borderWidth: 1,
    justifyContent: 'space-between',
    gap: 16,
  },
  featureSliceATop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  featureNumBox: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 6,
  },
  featureNumText: {
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  featureTagBox: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 5,
  },
  featureTagText: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  featureSliceABottom: {
    gap: 8,
  },
  featureSliceTitle: {
    color: MATURE.text,
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: -0.4,
    lineHeight: 23,
  },
  featureSliceB: {
    flex: 1.05,
    backgroundColor: MATURE.graphite,
    borderColor: MATURE.border,
    borderWidth: 1,
    borderRadius: INNER_CUT,
    padding: 20,
    justifyContent: 'space-between',
    gap: 14,
  },
  featureSliceDesc: {
    color: MATURE.textMuted,
    fontSize: 13.5,
    lineHeight: 21,
  },
  featurePillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  featureSolidPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 5,
    borderWidth: 1,
  },
  featurePillSquare: {
    width: 5,
    height: 5,
    borderRadius: 1.5,
  },
  featurePillText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  featureSliceC: {
    flex: 1.2,
    padding: 14,
    borderWidth: 1,
    justifyContent: 'center',
    gap: 8,
  },
  featureSampleLabel: {
    color: MATURE.textDim,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1,
  },

  // ─── ANDROID APK 4-PIECE SLICED COMPONENT ───
  apkMosaicContainer: {
    gap: SEAM_GAP,
  },
  apkTopRow: {
    gap: SEAM_GAP,
  },
  apkTopRowDesktop: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  apkBottomRow: {
    gap: SEAM_GAP,
  },
  apkBottomRowDesktop: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  apkPieceMain: {
    flex: 1.35,
    backgroundColor: MATURE.graphite,
    borderColor: MATURE.border,
    borderWidth: 1,
    padding: 26,
    justifyContent: 'space-between',
    gap: 16,
  },
  apkBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  apkSolidBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: MATURE.mineral,
    borderColor: MATURE.mineralAccent,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  apkSolidBadgeText: {
    color: MATURE.mineralText,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  apkSolidVersion: {
    backgroundColor: MATURE.umber,
    borderColor: MATURE.umberAccent,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  apkSolidVersionText: {
    color: MATURE.umberText,
    fontSize: 10,
    fontWeight: '900',
  },
  apkHeadline: {
    color: MATURE.text,
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: -0.6,
  },
  apkSubtext: {
    color: MATURE.textMuted,
    fontSize: 14,
    lineHeight: 22,
  },
  apkButtonGroup: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 4,
  },
  apkPrimaryDownloadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    backgroundColor: MATURE.mineralHighlight,
    paddingHorizontal: 22,
    paddingVertical: 14,
    borderRadius: 10,
  },
  apkPrimaryDownloadTitle: {
    color: '#0B0B10',
    fontSize: 14,
    fontWeight: '900',
  },
  apkPrimaryDownloadSub: {
    color: '#0B0B10',
    fontSize: 10.5,
    fontWeight: '700',
    opacity: 0.8,
  },
  apkSecondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: MATURE.graphiteElevated,
    borderColor: MATURE.border,
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 10,
  },
  apkSecondaryBtnText: {
    color: MATURE.text,
    fontSize: 13,
    fontWeight: '800',
  },

  apkPieceSpecs: {
    flex: 0.65,
    backgroundColor: MATURE.umber,
    borderColor: MATURE.umberAccent,
    borderWidth: 1,
    padding: 24,
    justifyContent: 'space-between',
    gap: 10,
  },
  apkSpecsTitle: {
    color: MATURE.umberHighlight,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
    marginBottom: 4,
  },
  apkSpecRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  apkSpecKey: {
    color: MATURE.textMuted,
    fontSize: 11,
    fontWeight: '800',
  },
  apkSpecVal: {
    color: MATURE.text,
    fontSize: 12,
    fontWeight: '900',
  },
  apkSpecDivider: {
    height: 1,
    backgroundColor: MATURE.umberAccent,
  },

  apkPieceChangelog: {
    flex: 1.1,
    backgroundColor: MATURE.graphite,
    borderColor: MATURE.border,
    borderWidth: 1,
    padding: 24,
    gap: 16,
  },
  changelogHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  changelogHeaderTitle: {
    color: MATURE.text,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  changelogSourceTag: {
    backgroundColor: MATURE.plum,
    borderColor: MATURE.plumAccent,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
  },
  changelogSourceText: {
    color: MATURE.plumText,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  changelogList: {
    gap: 8,
  },
  changelogItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: MATURE.graphiteElevated,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 6,
  },
  changelogIndexBox: {
    backgroundColor: MATURE.plum,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  changelogIndexText: {
    color: MATURE.plumHighlight,
    fontSize: 10,
    fontWeight: '900',
  },
  changelogItemText: {
    flex: 1,
    color: MATURE.text,
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 18,
  },

  apkPieceInstall: {
    flex: 0.9,
    backgroundColor: MATURE.graphite,
    borderColor: MATURE.border,
    borderWidth: 1,
    padding: 24,
    gap: 14,
  },
  installHeaderTitle: {
    color: MATURE.textMuted,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1,
  },
  installSlicesCol: {
    gap: 8,
  },
  installMiniSlice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
  },
  installStepBadge: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.6,
    marginTop: 2,
  },
  installStepTitle: {
    color: MATURE.text,
    fontSize: 13,
    fontWeight: '900',
    marginBottom: 2,
  },
  installStepDesc: {
    color: MATURE.textMuted,
    fontSize: 11.5,
    lineHeight: 16,
  },

  // ─── Footer ───
  footer: {
    marginTop: 56,
    borderTopWidth: 1,
    borderTopColor: MATURE.border,
    paddingHorizontal: Spacing.lg,
    paddingTop: 24,
  },
  footerInner: {
    maxWidth: 1220,
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 16,
  },
  footerBrand: {
    color: MATURE.text,
    fontSize: 15,
    fontWeight: '900',
  },
  footerMeta: {
    color: MATURE.textDim,
    fontSize: 12,
    fontWeight: '700',
  },
  footerLinks: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
  },
  footerLinkText: {
    color: MATURE.textMuted,
    fontSize: 12.5,
    fontWeight: '800',
  },
});
