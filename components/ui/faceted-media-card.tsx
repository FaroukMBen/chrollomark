import { Image } from 'expo-image';
import React, { useEffect, useState } from 'react';
import {
  StyleProp,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';

import { FacetLayer } from '@/components/ui/facet-surface';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { MatureTone, Shadows, Spacing } from '@/constants/theme';

/** Fold position (px from the left, at mid-height). */
export const FACET_RIDGE = 112;
export const FACET_RIDGE_PC = 152;
const FACET_ANGLE = 12;
/** Content starts after the fold's highest point (ridge + slant + breathing room). */
const CONTENT_LEFT = 142;
const CONTENT_LEFT_PC = 178;

type Props = {
  coverUri?: string;
  tone: MatureTone;
  onPress?: () => void;
  /** Rendered over the top-left of the raised side (e.g. rank badge). */
  leading?: React.ReactNode;
  /** Rendered at the top-right corner (e.g. favorite / lock). */
  badges?: React.ReactNode;
  /** Optional flush right-edge Bento action column. */
  rightRail?: React.ReactNode;
  /** Optional subtle motif overlay rendered inside the thumbnail frame. */
  thumbOverlay?: React.ReactNode;
  /** Optional full-width strip along the top edge of the lower facet. */
  topStrip?: React.ReactNode;
  /** Content of the lower facet (info + actions), laid out in a row. */
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
};

export function FacetedMediaCard({
  coverUri,
  tone,
  onPress,
  leading,
  badges,
  rightRail,
  thumbOverlay,
  topStrip,
  children,
  style,
}: Props) {
  const Container: React.ElementType = onPress ? TouchableOpacity : View;
  const [imgError, setImgError] = useState(false);
  const { width } = useWindowDimensions();
  const isPC = width >= 900;

  const ridgeAt = isPC ? FACET_RIDGE_PC : FACET_RIDGE;
  const contentLeft = isPC ? CONTENT_LEFT_PC : CONTENT_LEFT;

  useEffect(() => {
    setImgError(false);
  }, [coverUri]);

  const showCover = Boolean(coverUri) && !imgError;
  const lowerFacetColor = showCover ? `${tone.base}BF` : tone.base;

  return (
    <Container
      style={[
        styles.card,
        isPC && styles.cardPC,
        { backgroundColor: tone.base, borderColor: tone.accent },
        style,
      ]}
      {...(onPress ? { onPress, activeOpacity: 0.85 } : {})}>
      {/* Raised side background illustration */}
      {showCover ? (
        <Image
          source={{ uri: coverUri }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          blurRadius={isPC ? 0 : 1}
          transition={180}
          onError={() => setImgError(true)}
        />
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: tone.accent }]} />
      )}
      <View
        style={[
          StyleSheet.absoluteFill,
          isPC ? styles.coverTintPC : styles.coverTint,
        ]}
      />

      {/* The fold */}
      <FacetLayer
        ridgeAt={ridgeAt}
        angle={FACET_ANGLE}
        lowerColor={lowerFacetColor}
        crestColor={tone.crest}
        lowerBackground={
          showCover ? (
            <Image
              source={{ uri: coverUri }}
              style={[
                styles.lowerBlurImage,
                { left: -ridgeAt - 40 },
              ]}
              contentFit="cover"
              blurRadius={24}
              transition={180}
            />
          ) : null
        }
      />

      {/* Thumbnail on the raised side */}
      <View style={[styles.thumbZone, { width: ridgeAt }, isPC && styles.thumbZonePC]}>
        <View style={[styles.thumb, isPC && styles.thumbPC, { overflow: 'hidden' }]}>
          {showCover ? (
            <Image
              source={{ uri: coverUri }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              transition={180}
              onError={() => setImgError(true)}
            />
          ) : (
            <View style={[StyleSheet.absoluteFill, styles.thumbEmpty]}>
              <IconSymbol name="book.fill" size={20} color="rgba(255,255,255,0.5)" />
            </View>
          )}
          {thumbOverlay}
        </View>
        <View style={[styles.thumbBar, { backgroundColor: tone.highlight }]} />
      </View>

      {/* Lower side content */}
      <View
        style={[
          styles.content,
          { left: contentLeft },
          rightRail ? styles.contentWithRail : null,
        ]}>
        <View style={styles.contentMainCol}>
          {topStrip}
          <View style={styles.contentInner}>{children}</View>
        </View>
        {rightRail ? (
          <View style={[styles.rightRail, { borderLeftColor: tone.accent }]}>{rightRail}</View>
        ) : null}
      </View>

      {leading ? <View style={styles.leading}>{leading}</View> : null}
      {badges ? <View style={styles.badges}>{badges}</View> : null}
    </Container>
  );
}

/** Shared styles for content placed inside a FacetedMediaCard. */
export const facetStyles = StyleSheet.create({
  info: { flex: 1, justifyContent: 'center' },
  title: { color: '#ECEEF4', fontSize: 16, fontWeight: '900', letterSpacing: -0.3 },
  author: { color: '#8E92A4', fontSize: 12, fontWeight: '700', marginTop: 2 },
  meta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 8,
    rowGap: 4,
    marginTop: 6,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 4,
  },
  statusDot: { width: 5, height: 5, borderRadius: 2.5 },
  statusText: { fontSize: 8, fontWeight: '900', letterSpacing: 0.5 },
  chapter: { color: 'rgba(236,238,244,0.85)', fontSize: 12, fontWeight: '800' },
  actionBtn: { width: 36, height: 36, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  badge: { width: 22, height: 22, borderRadius: 6, justifyContent: 'center', alignItems: 'center' },
  rankBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  rankBadgeText: { color: '#0B0B10', fontSize: 12, fontWeight: '900' },
  activeLift: {
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
});

const styles = StyleSheet.create({
  card: {
    height: 120,
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: Spacing.sm,
    ...Shadows.md,
  },
  cardPC: {
    height: 126,
  },
  lowerBlurImage: {
    position: 'absolute',
    top: '20%',
    height: '60%',
    left: -FACET_RIDGE - 40,
    width: '36%',
    transform: [{ rotate: `-${FACET_ANGLE}deg` }],
  },
  coverTint: { backgroundColor: 'rgba(8, 8, 12, 0.38)' },
  coverTintPC: { backgroundColor: 'rgba(8, 8, 12, 0.18)' },
  thumbZone: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: FACET_RIDGE,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingRight: 8,
  },
  thumbZonePC: {
    alignItems: 'flex-start',
    paddingLeft: 16,
  },
  thumb: {
    width: 62,
    height: 88,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  thumbPC: {
    width: 66,
    height: 94,
    borderRadius: 10,
  },
  thumbEmpty: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  thumbBar: { width: 28, height: 3.5, borderRadius: 2, marginLeft: 4 },
  content: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: CONTENT_LEFT,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 10,
    gap: 8,
  },
  contentWithRail: {
    paddingRight: 0,
    gap: 0,
  },
  contentMainCol: {
    flex: 1,
    height: '100%',
    flexDirection: 'column',
  },
  contentInner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingRight: 10,
  },
  rightRail: {
    width: 48,
    height: '100%',
    borderLeftWidth: 1.5,
  },
  leading: { position: 'absolute', top: 8, left: 8 },
  badges: { position: 'absolute', top: 8, right: 8, flexDirection: 'row', gap: 6 },
});
