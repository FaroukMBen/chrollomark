import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  FadeInUp,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { AppLogo } from '@/components/ui/app-logo';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { Bento, MatureTones, Spacing } from '@/constants/theme';
import { useAuth } from '@/store/AuthContext';
import { useUpdate } from '@/store/UpdateContext';

const HERO_PHONES = [
  {
    id: 'explore',
    label: 'EXPLORE',
    source: require('../../assets/images/showcase/screen-explore.jpg'),
    tone: MatureTones.terracotta,
  },
  {
    id: 'home',
    label: 'HOME',
    source: require('../../assets/images/showcase/screen-home.jpg'),
    tone: MatureTones.plum,
  },
  {
    id: 'library',
    label: 'LIBRARY',
    source: require('../../assets/images/showcase/screen-library.jpg'),
    tone: MatureTones.mineral,
  },
];

const QUICK_PILLARS = [
  {
    icon: 'books.vertical.fill' as const,
    title: '6 Formats',
    sub: 'Manga, Anime, Movies & TV',
    tone: MatureTones.plum,
  },
  {
    icon: 'globe' as const,
    title: '3 Live APIs',
    sub: 'MangaDex · AniList · TMDB',
    tone: MatureTones.terracotta,
  },
  {
    icon: 'list.number' as const,
    title: 'Ranked & Lists',
    sub: 'Drag tiering & collections',
    tone: MatureTones.umber,
  },
  {
    icon: 'person.2.fill' as const,
    title: 'Social & Reviews',
    sub: 'Live friends & replies',
    tone: MatureTones.mineral,
  },
];

function PhoneMockup({
  source,
  width,
  height,
  accentColor,
  slabShadow,
  isCenter = false,
  onPress,
}: {
  source: any;
  width: number;
  height: number;
  accentColor: string;
  slabShadow: string;
  isCenter?: boolean;
  onPress: () => void;
}) {
  const outerRadius = Math.round(width * 0.16);
  const innerRadius = Math.round(width * 0.12);
  const bezelBorder = isCenter ? accentColor : '#282832';
  const btnColor = isCenter ? accentColor : '#3E3E4A';

  return (
    <TouchableOpacity
      activeOpacity={0.92}
      onPress={onPress}
      style={[
        styles.phoneShell,
        {
          width,
          height,
          borderRadius: outerRadius,
          borderColor: bezelBorder,
          shadowColor: slabShadow,
        },
      ]}>
      {/* Right Power Button (btn1) */}
      <View
        style={[
          styles.phoneRightBtn,
          {
            backgroundColor: btnColor,
            top: Math.round(height * 0.3),
            height: Math.round(height * 0.11),
          },
        ]}
      />
      {/* Left Volume Up (btn2) */}
      <View
        style={[
          styles.phoneLeftBtn,
          {
            backgroundColor: btnColor,
            top: Math.round(height * 0.25),
            height: Math.round(height * 0.075),
          },
        ]}
      />
      {/* Left Volume Down (btn3) */}
      <View
        style={[
          styles.phoneLeftBtn,
          {
            backgroundColor: btnColor,
            top: Math.round(height * 0.35),
            height: Math.round(height * 0.075),
          },
        ]}
      />

      {/* Inner Padded Screen (card-int) */}
      <View style={[styles.phoneScreenInner, { borderRadius: innerRadius }]}>
        <Image source={source} style={styles.fanPhoneImg} contentFit="cover" />

        {/* Top Notch Assembly (.top -> .speaker + .camera -> .int) */}
        <View
          style={[
            styles.phoneTopNotch,
            {
              width: Math.round(width * 0.36),
            },
          ]}>
          <View style={styles.phoneSpeaker} />
          <View style={styles.phoneCamera}>
            <View style={styles.phoneCameraLens} />
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
}

export function LandingPage() {
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  const { releaseInfo, APP_VERSION } = useUpdate();
  const { width, height } = useWindowDimensions();
  const surface = Bento.dark;

  const isDesktop = width >= 980;
  const isTablet = width >= 680;
  const [activeShot, setActiveShot] = useState<(typeof HERO_PHONES)[number] | null>(null);

  // Subtle living float animation for the 3-phone centerpiece
  const floatVal = useSharedValue(0);
  useEffect(() => {
    floatVal.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 2400, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: 2400, easing: Easing.inOut(Easing.sin) })
      ),
      -1,
      false
    );
  }, [floatVal]);

  const centerFloatStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -6 * floatVal.value }],
  }));

  const leftFloatStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: 5 * floatVal.value }],
  }));

  const rightFloatStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: 5 * floatVal.value }],
  }));

  const handleDownloadApk = () => {
    const url = releaseInfo?.downloadUrl || 'https://github.com/FaroukMBen/chrollomark/releases/latest';
    Linking.openURL(url);
  };

  const displayVersion = releaseInfo?.version || APP_VERSION;
  const safeHeight = Math.max(560, height || 760);
  const heroMinHeight = Math.max(460, safeHeight - 94);

  // Size phones dynamically so the entire Hero + Fanned Phones fit above the fold without scrolling
  const phoneH = isDesktop
    ? Math.min(430, Math.max(270, Math.floor(heroMinHeight * 0.72)))
    : isTablet
      ? Math.min(310, Math.max(210, Math.floor((safeHeight - 360) * 0.88)))
      : Math.min(250, Math.max(170, Math.floor((safeHeight - 400) * 0.82)));
  const phoneW = Math.round(phoneH * 0.495);
  const sideOffset = Math.round(phoneW * 0.78);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: surface.canvas }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}>
      {/* ─── 1. TOP NAVIGATION BAR ─── */}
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
                    <Text style={[styles.navCellText, { color: '#fff5ff' }]}>GET STARTED</Text>
                  </TouchableOpacity>
                )}
              </>
            )}
          </View>
        </View>
      </View>

      {/* ─── 2. ABOVE-THE-FOLD HERO + 3-PHONE FANNED CENTERPIECE ─── */}
      <View style={styles.outerSection}>
        <View
          style={[
            styles.heroViewportWrap,
            isDesktop && { minHeight: heroMinHeight, justifyContent: 'center' },
          ]}>
          <View style={[styles.heroStageGrid, isDesktop && styles.heroStageGridDesktop]}>
            {/* Left / Top: Pitch + CTAs + Compact Pillars */}
            <Animated.View
              entering={FadeInDown.duration(420)}
              style={[
                styles.heroTextCol,
                isDesktop ? { flex: 1.05, alignItems: 'flex-start' } : { alignItems: 'center' },
              ]}>
              <View
                style={[
                  styles.freeBadge,
                  {
                    backgroundColor: MatureTones.plum.base,
                    borderColor: MatureTones.plum.accent,
                  },
                ]}>
                <View style={[styles.squareDot, { backgroundColor: MatureTones.mineral.highlight }]} />
                <Text style={[styles.freeBadgeText, { color: MatureTones.plum.text }]}>
                  100% FREE · AD-FREE · WEB & ANDROID
                </Text>
              </View>

              <Text
                style={[
                  styles.heroHeadline,
                  isDesktop && [styles.heroHeadlineDesktop, { textAlign: 'left' }],
                ]}>
                Track Every Story.{'\n'}
                <Text style={{ color: MatureTones.plum.highlight }}>Watch Every Frame.</Text>
              </Text>

              <Text
                style={[
                  styles.heroSub,
                  { color: surface.inkMuted },
                  isDesktop && { textAlign: 'left' },
                ]}>
                Manga, Webtoons, Anime, Movies & TV Series — unified in one fast library.
              </Text>

              <View
                style={[
                  styles.heroCtaRow,
                  isDesktop && { justifyContent: 'flex-start' },
                  !isTablet && { flexDirection: 'column', width: '100%' },
                ]}>
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => router.push((isAuthenticated ? '/(tabs)' : '/auth/register') as any)}
                  style={[
                    styles.ctaBtnPrimary,
                    {
                      backgroundColor: MatureTones.plum.highlight,
                      borderColor: surface.borderStrong,
                      shadowColor: surface.cardSlab,
                    },
                  ]}>
                  <IconSymbol name="sparkles" size={16} color="#fff5ff" />
                  <Text style={styles.ctaBtnPrimaryText}>
                    {isAuthenticated ? 'OPEN WEB APP' : 'START FREE ON WEB'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={handleDownloadApk}
                  style={[
                    styles.ctaBtnSecondary,
                    {
                      backgroundColor: surface.blockElevated,
                      borderColor: surface.borderStrong,
                      shadowColor: surface.cardSlab,
                    },
                  ]}>
                  <IconSymbol name="arrow.down.circle.fill" size={17} color={MatureTones.mineral.highlight} />
                  <Text style={[styles.ctaBtnSecondaryText, { color: surface.ink }]}>
                    DOWNLOAD APK v{displayVersion}
                  </Text>
                </TouchableOpacity>
              </View>
            </Animated.View>

            {/* Right / Bottom: Fanned 3-Screenshot Stage (Held at one bottom point) */}
            <View
              style={[
                styles.fanStage,
                isDesktop && { flex: 1, marginTop: 0 },
                { height: phoneH + 28 },
              ]}>
              {/* Left Phone (Leaning Left) */}
              <Animated.View
                entering={FadeInUp.delay(140).duration(480)}
                style={[
                  styles.fanPhoneAnchor,
                  {
                    zIndex: 1,
                    transform: [
                      { translateX: -sideOffset },
                      { translateY: 16 },
                      { rotate: '-9deg' },
                    ],
                  },
                ]}>
                <Animated.View style={leftFloatStyle}>
                  <PhoneMockup
                    source={HERO_PHONES[0].source}
                    width={phoneW}
                    height={phoneH}
                    accentColor={HERO_PHONES[0].tone.highlight}
                    slabShadow={surface.cardSlab}
                    onPress={() => setActiveShot(HERO_PHONES[0])}
                  />
                </Animated.View>
              </Animated.View>

              {/* Right Phone (Leaning Right) */}
              <Animated.View
                entering={FadeInUp.delay(220).duration(480)}
                style={[
                  styles.fanPhoneAnchor,
                  {
                    zIndex: 2,
                    transform: [
                      { translateX: sideOffset },
                      { translateY: 16 },
                      { rotate: '9deg' },
                    ],
                  },
                ]}>
                <Animated.View style={rightFloatStyle}>
                  <PhoneMockup
                    source={HERO_PHONES[2].source}
                    width={phoneW}
                    height={phoneH}
                    accentColor={HERO_PHONES[2].tone.highlight}
                    slabShadow={surface.cardSlab}
                    onPress={() => setActiveShot(HERO_PHONES[2])}
                  />
                </Animated.View>
              </Animated.View>

              {/* Center Phone (Upright Hero) */}
              <Animated.View
                entering={FadeInUp.delay(60).duration(450)}
                style={[styles.fanPhoneAnchor, { zIndex: 3 }]}>
                <Animated.View style={centerFloatStyle}>
                  <PhoneMockup
                    source={HERO_PHONES[1].source}
                    width={phoneW + 14}
                    height={phoneH + 16}
                    accentColor={HERO_PHONES[1].tone.highlight}
                    slabShadow={surface.cardSlab}
                    isCenter
                    onPress={() => setActiveShot(HERO_PHONES[1])}
                  />
                </Animated.View>
              </Animated.View>
            </View>
          </View>

          {/* Compact 4-Cell Feature Strip (Bottom of First Screen) */}
          <View
            style={[
              styles.pillarsSlab,
              !isTablet && { flexWrap: 'wrap' },
              {
                backgroundColor: surface.block,
                borderColor: surface.borderStrong,
                shadowColor: surface.cardSlab,
              },
            ]}>
            {QUICK_PILLARS.map((p, idx) => (
              <View
                key={p.title}
                style={[
                  styles.pillarCell,
                  !isTablet && { width: '50%', flex: undefined },
                  isTablet && idx < 3 && { borderRightWidth: 1.5, borderRightColor: surface.borderStrong },
                  !isTablet && idx % 2 === 0 && { borderRightWidth: 1.5, borderRightColor: surface.borderStrong },
                  !isTablet && idx < 2 && { borderBottomWidth: 1.5, borderBottomColor: surface.borderStrong },
                  { backgroundColor: p.tone.base },
                ]}>
                <IconSymbol name={p.icon} size={15} color={p.tone.highlight} />
                <Text style={[styles.pillarTitle, { color: surface.ink }]}>{p.title}</Text>
                <Text style={[styles.pillarSub, { color: p.tone.text }]} numberOfLines={1}>
                  {p.sub}
                </Text>
              </View>
            ))}
          </View>
        </View>
      </View>

      {/* ─── 3. ANDROID APK DISTRIBUTION & LIVE PATCH NOTES HUB ─── */}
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

      {/* ─── 4. FOOTER ─── */}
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
              · 100% Free Media Tracker · v{displayVersion}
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

      {/* ─── LIGHTBOX FOR SCREENSHOT PREVIEW ─── */}
      <Modal
        visible={!!activeShot}
        transparent
        animationType="fade"
        onRequestClose={() => setActiveShot(null)}>
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setActiveShot(null)}
          style={styles.lightboxOverlay}>
          {activeShot && (
            <View
              style={[
                styles.lightboxCard,
                {
                  backgroundColor: surface.block,
                  borderColor: activeShot.tone.highlight,
                  shadowColor: surface.cardSlab,
                },
              ]}>
              <View
                style={[
                  styles.lightboxHeader,
                  {
                    backgroundColor: activeShot.tone.base,
                    borderBottomColor: surface.borderStrong,
                  },
                ]}>
                <Text style={[styles.screenTagText, { color: activeShot.tone.text }]}>
                  {activeShot.label}
                </Text>
                <TouchableOpacity hitSlop={10} onPress={() => setActiveShot(null)}>
                  <IconSymbol name="xmark" size={16} color="#fff5ff" />
                </TouchableOpacity>
              </View>
              <Image source={activeShot.source} style={styles.lightboxImg} contentFit="contain" />
            </View>
          )}
        </TouchableOpacity>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: {
    paddingVertical: 12,
    paddingBottom: 56,
    gap: 28,
  },
  outerSection: {
    maxWidth: 1220,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: Spacing.md,
    gap: 14,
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

  // ─── Navbar ───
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
  navSpacer: { flex: 1 },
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

  // ─── Hero Centerpiece ───
  heroViewportWrap: {
    gap: 18,
  },
  heroStageGrid: {
    flexDirection: 'column',
    alignItems: 'center',
    gap: 16,
  },
  heroStageGridDesktop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 24,
  },
  heroTextCol: {
    gap: 12,
  },
  freeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1.5,
  },
  squareDot: {
    width: 7,
    height: 7,
    borderRadius: 2,
  },
  freeBadgeText: {
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.9,
  },
  heroHeadline: {
    color: '#F1F5F9',
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '900',
    letterSpacing: -0.9,
    textAlign: 'center',
  },
  heroHeadlineDesktop: {
    fontSize: 48,
    lineHeight: 54,
  },
  heroSub: {
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '600',
    textAlign: 'center',
    maxWidth: 580,
  },
  heroCtaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    marginTop: 4,
  },
  ctaBtnPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 22,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    shadowOffset: { width: 3, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 4,
  },
  ctaBtnPrimaryText: {
    color: '#fff5ff',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  ctaBtnSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    shadowOffset: { width: 3, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 4,
  },
  ctaBtnSecondaryText: {
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.5,
  },

  // ─── Fanned 3-Phone Stage ───
  fanStage: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: 18,
    marginBottom: 4,
    overflow: 'visible',
  },
  fanPhoneAnchor: {
    position: 'absolute',
    bottom: 0,
  },
  phoneShell: {
    position: 'relative',
    backgroundColor: '#050508',
    borderWidth: 2,
    padding: 6,
    shadowOffset: { width: 4, height: 6 },
    shadowOpacity: 0.9,
    shadowRadius: 10,
    elevation: 10,
  },
  phoneScreenInner: {
    flex: 1,
    overflow: 'hidden',
    position: 'relative',
    alignItems: 'center',
    backgroundColor: '#0B0B10',
  },
  phoneTopNotch: {
    position: 'absolute',
    top: 0,
    height: 15,
    backgroundColor: '#050508',
    borderBottomLeftRadius: 9,
    borderBottomRightRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  phoneSpeaker: {
    position: 'absolute',
    top: 3,
    width: '40%',
    height: 2,
    borderRadius: 2,
    backgroundColor: '#1E1E26',
  },
  phoneCamera: {
    position: 'absolute',
    top: 5,
    right: '16%',
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  phoneCameraLens: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: 'rgba(142, 108, 239, 0.55)',
  },
  phoneRightBtn: {
    position: 'absolute',
    right: -4,
    width: 2.5,
    borderTopRightRadius: 2,
    borderBottomRightRadius: 2,
  },
  phoneLeftBtn: {
    position: 'absolute',
    left: -4,
    width: 2.5,
    borderTopLeftRadius: 2,
    borderBottomLeftRadius: 2,
  },
  fanPhoneImg: {
    width: '100%',
    height: '100%',
  },

  // ─── Compact 4-Cell Pillars ───
  pillarsSlab: {
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 3, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 4,
  },
  pillarCell: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 14,
    gap: 4,
  },
  pillarTitle: {
    fontSize: 14,
    fontWeight: '900',
    marginTop: 2,
  },
  pillarSub: {
    fontSize: 11.5,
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

  // ─── Android APK Hub (Untouched) ───
  apkTopBand: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingRight: 16,
    minHeight: 42,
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
  eyebrowText: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.8,
    flexShrink: 1,
  },
  heroMainSplitDesktop: {
    flexDirection: 'row',
    alignItems: 'stretch',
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
  featDesc: {
    fontSize: 13.5,
    lineHeight: 20.5,
    fontWeight: '600',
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
  demoHeaderTitle: {
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.7,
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

  // ─── Lightbox ───
  screenTagText: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  lightboxOverlay: {
    flex: 1,
    backgroundColor: 'rgba(11, 11, 16, 0.86)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.lg,
  },
  lightboxCard: {
    width: '100%',
    maxWidth: 420,
    height: '86%',
    maxHeight: 780,
    borderRadius: 16,
    borderWidth: 2,
    overflow: 'hidden',
    shadowOffset: { width: 5, height: 5 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 8,
  },
  lightboxHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1.5,
  },
  lightboxImg: {
    flex: 1,
    width: '100%',
  },
});
