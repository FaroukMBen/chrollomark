import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { Bento, MatureTone, MatureTones } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

const HOLD_DURATION_MS = 320;

type RankedStoryRowProps = {
  index: number;
  total: number;
  title: string;
  subtitle: string;
  coverUri?: string;
  tone: MatureTone;
  isActive: boolean;
  onPressStory: () => void;
  onPressRank: () => void;
  onMove: (direction: 'top' | 'up' | 'down') => void;
  onRemove?: () => void;
  drag: () => void;
};

export const RankedStoryRow = React.memo(function RankedStoryRow({
  index,
  total,
  title,
  subtitle,
  coverUri,
  tone,
  isActive,
  onPressStory,
  onPressRank,
  onMove,
  onRemove,
  drag,
}: RankedStoryRowProps) {
  const colorScheme = useColorScheme();
  const isDark = (colorScheme ?? 'dark') === 'dark';
  const surface = isDark ? Bento.dark : Bento.light;
  const isTopThree = index < 3;

  const [isHolding, setIsHolding] = useState(false);
  const holdAnim = useRef(new Animated.Value(0)).current;
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const highlighted = isActive || isHolding;

  const clearHoldTimer = () => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearHoldTimer();
  }, []);

  const handleDragPressIn = () => {
    if (isActive) return;
    clearHoldTimer();
    setIsHolding(true);
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
    holdAnim.setValue(0);
    Animated.timing(holdAnim, {
      toValue: 1,
      duration: HOLD_DURATION_MS,
      useNativeDriver: false,
    }).start();

    holdTimerRef.current = setTimeout(() => {
      holdTimerRef.current = null;
      if (Platform.OS !== 'web') {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      }
      holdAnim.setValue(0);
      drag();
      requestAnimationFrame(() => setIsHolding(false));
    }, HOLD_DURATION_MS);
  };

  const handleDragPressOut = () => {
    clearHoldTimer();
    setIsHolding(false);
    Animated.timing(holdAnim, {
      toValue: 0,
      duration: 120,
      useNativeDriver: false,
    }).start();
  };

  const fillHeight = holdAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <View
      style={[
        styles.rowCard,
        {
          backgroundColor: highlighted ? surface.blockElevated : surface.block,
          borderColor: highlighted ? tone.highlight : surface.border,
        },
      ]}>
      {/* Left Rank Cell (Tap to jump to any position) */}
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={onPressRank}
        style={[
          styles.rankCell,
          {
            backgroundColor: isTopThree ? tone.highlight : surface.blockElevated,
            borderRightColor: surface.border,
          },
        ]}>
        <Text style={[styles.rankNum, { color: isTopThree ? '#fff5ff' : surface.ink }]}>
          #{index + 1}
        </Text>
        <Text style={[styles.rankHint, { color: isTopThree ? 'rgba(255,245,255,0.82)' : surface.inkDim }]}>
          JUMP
        </Text>
      </TouchableOpacity>

      {/* Center Column: Cover + Full Title + Bottom Quick Move Strip */}
      <View style={styles.centerCol}>
        <TouchableOpacity activeOpacity={0.85} onPress={onPressStory} style={styles.infoCell}>
          <View style={[styles.thumbBox, { backgroundColor: surface.blockRecessed, borderColor: surface.border }]}>
            {coverUri ? (
              <Image source={{ uri: coverUri }} style={StyleSheet.absoluteFill} contentFit="cover" />
            ) : (
              <IconSymbol name="book.fill" size={16} color={surface.inkDim} />
            )}
          </View>
          <View style={styles.textCol}>
            <Text style={[styles.title, { color: surface.ink }]} numberOfLines={2}>
              {title}
            </Text>
            <View style={styles.metaRow}>
              <View style={[styles.toneDot, { backgroundColor: tone.highlight }]} />
              <Text style={[styles.subtitle, { color: surface.inkMuted }]} numberOfLines={1}>
                {subtitle}
              </Text>
            </View>
          </View>
        </TouchableOpacity>

        {/* Flush Bottom Quick-Move Strip */}
        <View style={[styles.quickBar, { borderTopColor: surface.border, backgroundColor: surface.blockRecessed }]}>
          <TouchableOpacity
            activeOpacity={0.75}
            disabled={index === 0}
            onPress={() => onMove('top')}
            style={[styles.quickBtn, { borderRightColor: surface.border }, index === 0 && styles.btnDisabled]}>
            <IconSymbol name="arrow.up.to.line" size={11} color={surface.ink} />
            <Text style={[styles.quickBtnText, { color: surface.inkMuted }]}>TOP</Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.75}
            disabled={index === 0}
            onPress={() => onMove('up')}
            style={[styles.quickBtn, { borderRightColor: surface.border }, index === 0 && styles.btnDisabled]}>
            <IconSymbol name="arrow.up" size={11} color={surface.ink} />
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.75}
            disabled={index === total - 1}
            onPress={() => onMove('down')}
            style={[
              styles.quickBtn,
              onRemove ? { borderRightColor: surface.border } : { borderRightWidth: 0 },
              index === total - 1 && styles.btnDisabled,
            ]}>
            <IconSymbol name="arrow.down" size={11} color={surface.ink} />
          </TouchableOpacity>

          {onRemove && (
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={onRemove}
              style={[styles.quickRemoveBtn, { backgroundColor: MatureTones.crimson.highlight }]}>
              <IconSymbol name="minus" size={12} color="#fff5ff" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Drag Handle with Hold-to-Fill Progress Bar */}
      <TouchableOpacity
        activeOpacity={0.9}
        onPressIn={handleDragPressIn}
        onPressOut={handleDragPressOut}
        disabled={isActive}
        style={[
          styles.dragCell,
          {
            backgroundColor: isActive ? tone.highlight : surface.blockElevated,
            borderLeftColor: highlighted ? tone.highlight : surface.border,
          },
        ]}>
        {!isActive && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.holdFillOverlay,
              {
                height: fillHeight,
                backgroundColor: tone.highlight,
              },
            ]}
          />
        )}
        <IconSymbol
          name="line.3.horizontal"
          size={18}
          color={isActive || isHolding ? '#fff5ff' : surface.inkMuted}
        />
        <Text style={[styles.dragLabel, { color: isActive || isHolding ? '#fff5ff' : surface.inkDim }]}>
          {isActive ? 'MOVE' : isHolding ? 'HOLD' : 'DRAG'}
        </Text>
      </TouchableOpacity>
    </View>
  );
});

const styles = StyleSheet.create({
  rowCard: {
    flexDirection: 'row',
    alignItems: 'stretch',
    height: 100,
    borderRadius: 12,
    borderWidth: 1.5,
    overflow: 'hidden',
    marginBottom: 8,
  },
  rankCell: {
    width: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1.5,
    gap: 2,
  },
  rankNum: {
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  rankHint: {
    fontSize: 7.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  centerCol: {
    flex: 1,
    justifyContent: 'space-between',
  },
  infoCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 10,
  },
  thumbBox: {
    width: 44,
    height: 58,
    borderRadius: 6,
    borderWidth: 1.5,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: {
    flex: 1,
    gap: 3,
  },
  title: {
    fontSize: 13.5,
    fontWeight: '900',
    lineHeight: 17,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  toneDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  subtitle: {
    flex: 1,
    fontSize: 11,
    fontWeight: '700',
  },
  quickBar: {
    flexDirection: 'row',
    height: 26,
    borderTopWidth: 1.5,
  },
  quickBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderRightWidth: 1.5,
  },
  quickBtnText: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  quickRemoveBtn: {
    width: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnDisabled: {
    opacity: 0.28,
  },
  dragCell: {
    width: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderLeftWidth: 1.5,
    overflow: 'hidden',
    gap: 2,
  },
  holdFillOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
  },
  dragLabel: {
    fontSize: 7,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
});
