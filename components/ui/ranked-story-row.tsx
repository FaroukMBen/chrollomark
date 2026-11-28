import { Image } from 'expo-image';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { Bento, MatureTone, MatureTones } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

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

export function RankedStoryRow({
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

  return (
    <View
      style={[
        styles.rowCard,
        {
          backgroundColor: isActive ? surface.blockElevated : surface.block,
          borderColor: isActive ? tone.highlight : surface.border,
          shadowColor: surface.cardSlab,
        },
        isActive && styles.activeLift,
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
        <Text style={[styles.rankHint, { color: isTopThree ? 'rgba(255,245,255,0.78)' : surface.inkDim }]}>
          JUMP
        </Text>
      </TouchableOpacity>

      {/* Center Info (Tap to open story) */}
      <TouchableOpacity activeOpacity={0.85} onPress={onPressStory} style={styles.infoCell}>
        <View style={[styles.thumbBox, { backgroundColor: surface.blockRecessed, borderColor: surface.border }]}>
          {coverUri ? (
            <Image source={{ uri: coverUri }} style={StyleSheet.absoluteFill} contentFit="cover" />
          ) : (
            <IconSymbol name="book.fill" size={14} color={surface.inkDim} />
          )}
        </View>
        <View style={styles.textCol}>
          <Text style={[styles.title, { color: surface.ink }]} numberOfLines={1}>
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

      {/* Quick Move Buttons */}
      <View style={styles.controlsCluster}>
        <TouchableOpacity
          activeOpacity={0.75}
          disabled={index === 0}
          onPress={() => onMove('top')}
          style={[
            styles.moveBtn,
            { backgroundColor: surface.blockRecessed, borderColor: surface.border },
            index === 0 && styles.moveBtnDisabled,
          ]}>
          <IconSymbol name="arrow.up.to.line" size={12} color={surface.ink} />
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.75}
          disabled={index === 0}
          onPress={() => onMove('up')}
          style={[
            styles.moveBtn,
            { backgroundColor: surface.blockRecessed, borderColor: surface.border },
            index === 0 && styles.moveBtnDisabled,
          ]}>
          <IconSymbol name="arrow.up" size={12} color={surface.ink} />
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.75}
          disabled={index === total - 1}
          onPress={() => onMove('down')}
          style={[
            styles.moveBtn,
            { backgroundColor: surface.blockRecessed, borderColor: surface.border },
            index === total - 1 && styles.moveBtnDisabled,
          ]}>
          <IconSymbol name="arrow.down" size={12} color={surface.ink} />
        </TouchableOpacity>
        {onRemove && (
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={onRemove}
            style={[
              styles.moveBtn,
              { backgroundColor: MatureTones.crimson.highlight, borderColor: surface.border },
            ]}>
            <IconSymbol name="minus" size={12} color="#fff5ff" />
          </TouchableOpacity>
        )}
      </View>

      {/* Instant Drag Handle */}
      <TouchableOpacity
        activeOpacity={0.7}
        onPressIn={drag}
        onLongPress={drag}
        disabled={isActive}
        style={[
          styles.dragCell,
          {
            backgroundColor: isActive ? tone.base : surface.blockElevated,
            borderLeftColor: surface.border,
          },
        ]}>
        <IconSymbol name="line.3.horizontal" size={17} color={isActive ? tone.highlight : surface.inkMuted} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  rowCard: {
    flexDirection: 'row',
    alignItems: 'stretch',
    height: 70,
    borderRadius: 12,
    borderWidth: 1.5,
    overflow: 'hidden',
    marginBottom: 8,
    shadowOffset: { width: 2, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 4,
  },
  activeLift: {
    shadowOffset: { width: 4, height: 6 },
    elevation: 10,
  },
  rankCell: {
    width: 50,
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1.5,
    gap: 1,
  },
  rankNum: {
    fontSize: 13.5,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  rankHint: {
    fontSize: 7.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  infoCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    gap: 10,
  },
  thumbBox: {
    width: 38,
    height: 52,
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
  controlsCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingRight: 8,
  },
  moveBtn: {
    width: 28,
    height: 28,
    borderRadius: 7,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moveBtnDisabled: {
    opacity: 0.28,
  },
  dragCell: {
    width: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderLeftWidth: 1.5,
  },
});
