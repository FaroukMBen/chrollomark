import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { Bento, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

type LibrarySkeletonProps = {
  section: 'Stories' | 'Collections' | 'Ranked';
  viewMode?: 'list' | 'grid' | 'compact';
};

export function LibrarySkeleton({ section, viewMode = 'list' }: LibrarySkeletonProps) {
  const colorScheme = useColorScheme();
  const isDark = (colorScheme ?? 'dark') === 'dark';
  const surface = isDark ? Bento.dark : Bento.light;
  const pulse = useRef(new Animated.Value(0.5)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.9, duration: 550, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.45, duration: 550, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  if (section === 'Collections') {
    return (
      <Animated.View style={[styles.wrap, styles.gridWrap, { opacity: pulse }]}>
        {[0, 1, 2, 3].map((idx) => (
          <View
            key={idx}
            style={[
              styles.collCard,
              { backgroundColor: surface.block, borderColor: surface.border },
            ]}>
            <View style={[styles.collMosaic, { backgroundColor: surface.blockRecessed, borderBottomColor: surface.border }]} />
            <View style={styles.collBody}>
              <View style={[styles.lineLg, { backgroundColor: surface.blockElevated }]} />
              <View style={[styles.lineSm, { backgroundColor: surface.blockRecessed }]} />
            </View>
          </View>
        ))}
      </Animated.View>
    );
  }

  if (section === 'Ranked') {
    return (
      <Animated.View style={[styles.wrap, { opacity: pulse }]}>
        {[0, 1, 2, 3, 4].map((idx) => (
          <View
            key={idx}
            style={[
              styles.rankedRow,
              { backgroundColor: surface.block, borderColor: surface.border },
            ]}>
            <View style={[styles.rankedLeft, { backgroundColor: surface.blockElevated, borderRightColor: surface.border }]} />
            <View style={styles.rankedCenter}>
              <View style={[styles.thumbSm, { backgroundColor: surface.blockRecessed }]} />
              <View style={styles.textLines}>
                <View style={[styles.lineLg, { backgroundColor: surface.blockElevated }]} />
                <View style={[styles.lineSm, { backgroundColor: surface.blockRecessed }]} />
              </View>
            </View>
            <View style={[styles.rankedRight, { backgroundColor: surface.blockElevated, borderLeftColor: surface.border }]} />
          </View>
        ))}
      </Animated.View>
    );
  }

  if (viewMode === 'grid' || viewMode === 'compact') {
    const count = viewMode === 'grid' ? 4 : 6;
    const itemWidth = viewMode === 'grid' ? '48%' : '31%';
    const coverHeight = viewMode === 'grid' ? 160 : 120;
    return (
      <Animated.View style={[styles.wrap, styles.gridWrap, { opacity: pulse }]}>
        {Array.from({ length: count }).map((_, idx) => (
          <View
            key={idx}
            style={[
              styles.gridCard,
              { width: itemWidth, backgroundColor: surface.block, borderColor: surface.border },
            ]}>
            <View style={[{ height: coverHeight, backgroundColor: surface.blockRecessed, borderBottomWidth: 1.5, borderBottomColor: surface.border }]} />
            <View style={styles.collBody}>
              <View style={[styles.lineLg, { backgroundColor: surface.blockElevated }]} />
            </View>
          </View>
        ))}
      </Animated.View>
    );
  }

  // Stories list mode
  return (
    <Animated.View style={[styles.wrap, { opacity: pulse }]}>
      {[0, 1, 2, 3, 4].map((idx) => (
        <View
          key={idx}
          style={[
            styles.listCard,
            { backgroundColor: surface.block, borderColor: surface.border },
          ]}>
          <View style={[styles.listLeft, { backgroundColor: surface.blockRecessed, borderRightColor: surface.border }]} />
          <View style={styles.listCenter}>
            <View style={[styles.lineLg, { backgroundColor: surface.blockElevated }]} />
            <View style={[styles.lineSm, { backgroundColor: surface.blockRecessed }]} />
            <View style={[styles.pillSm, { backgroundColor: surface.blockElevated }]} />
          </View>
          <View style={[styles.listRight, { backgroundColor: surface.blockElevated, borderLeftColor: surface.border }]} />
        </View>
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    maxWidth: 1100,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: Spacing.md,
    paddingTop: 6,
    gap: 10,
  },
  gridWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
  },
  listCard: {
    flexDirection: 'row',
    height: 120,
    borderRadius: 20,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  listLeft: {
    width: 112,
    borderRightWidth: 1.5,
  },
  listCenter: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 14,
    gap: 8,
  },
  listRight: {
    width: 48,
    borderLeftWidth: 1.5,
  },
  rankedRow: {
    flexDirection: 'row',
    height: 100,
    borderRadius: 12,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  rankedLeft: {
    width: 48,
    borderRightWidth: 1.5,
  },
  rankedCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 10,
  },
  rankedRight: {
    width: 44,
    borderLeftWidth: 1.5,
  },
  thumbSm: {
    width: 44,
    height: 58,
    borderRadius: 6,
  },
  textLines: {
    flex: 1,
    gap: 8,
  },
  collCard: {
    width: '48%',
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  collMosaic: {
    height: 128,
    borderBottomWidth: 1.5,
  },
  collBody: {
    padding: 12,
    gap: 8,
  },
  gridCard: {
    borderRadius: 14,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  lineLg: {
    height: 13,
    width: '78%',
    borderRadius: 4,
  },
  lineSm: {
    height: 10,
    width: '50%',
    borderRadius: 4,
  },
  pillSm: {
    height: 16,
    width: 72,
    borderRadius: 5,
  },
});
