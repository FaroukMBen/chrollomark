import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Animated as RNAnimated,
  FlatList,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  interpolateColor,
  runOnJS,
  SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { Bento, MatureTone, MatureTones } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

const CARD_HEIGHT = 100;
const CARD_GAP = 8;
const ITEM_STRIDE = CARD_HEIGHT + CARD_GAP;
const HOLD_MS = 280;
const EDGE_ZONE = 88;
const AUTO_SCROLL_STEP = 10;

export type RankedItemData = {
  id: string;
  title: string;
  subtitle: string;
  coverUri?: string;
  tone: MatureTone;
  onPressStory: () => void;
  onPressRank: () => void;
  onMove: (direction: 'top' | 'up' | 'down') => void;
  onRemove?: () => void;
};

type DraggableRankedListProps = {
  items: RankedItemData[];
  onReorder: (fromIndex: number, toIndex: number) => void;
  savingItemId?: string | null;
  contentContainerStyle?: any;
};

type RowProps = {
  item: RankedItemData;
  index: number;
  total: number;
  isSaving: boolean;
  activeIndex: SharedValue<number>;
  targetIndex: SharedValue<number>;
  isAutoScrolling: SharedValue<number>;
  onDragStart: (index: number, absoluteY: number) => void;
  onDragUpdate: (absoluteY: number) => void;
  onDragFinish: (from: number, to: number) => void;
};

function CardContent({
  item,
  index,
  total,
  isTopThree,
  surface,
  highlighted,
  isActiveState,
  rankCellStyle,
}: {
  item: RankedItemData;
  index: number;
  total: number;
  isTopThree: boolean;
  surface: typeof Bento.dark | typeof Bento.light;
  highlighted: boolean;
  isActiveState: boolean;
  rankCellStyle?: any;
}) {
  return (
    <>
      {/* Left Rank Cell */}
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={item.onPressRank}
        disabled={isActiveState}
        style={[
          styles.rankCellWrap,
          { borderRightColor: surface.border },
        ]}>
        <Animated.View
          style={[
            styles.rankCellInner,
            {
              backgroundColor: isTopThree ? item.tone.highlight : surface.blockElevated,
            },
            rankCellStyle,
          ]}>
          <Text style={[styles.rankNum, { color: isTopThree ? '#fff5ff' : surface.ink }]}>
            #{index + 1}
          </Text>
          <Text style={[styles.rankHint, { color: isTopThree ? 'rgba(255,245,255,0.82)' : surface.inkDim }]}>
            JUMP
          </Text>
        </Animated.View>
      </TouchableOpacity>

      {/* Center Column */}
      <View style={styles.centerCol}>
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={item.onPressStory}
          disabled={isActiveState}
          style={styles.infoCell}>
          <View style={[styles.thumbBox, { backgroundColor: surface.blockRecessed, borderColor: surface.border }]}>
            {item.coverUri ? (
              <Image source={{ uri: item.coverUri }} style={StyleSheet.absoluteFill} contentFit="cover" />
            ) : (
              <IconSymbol name="book.fill" size={16} color={surface.inkDim} />
            )}
          </View>
          <View style={styles.textCol}>
            <Text style={[styles.title, { color: surface.ink }]} numberOfLines={2}>
              {item.title}
            </Text>
            <View style={styles.metaRow}>
              <View style={[styles.toneDot, { backgroundColor: item.tone.highlight }]} />
              <Text style={[styles.subtitle, { color: surface.inkMuted }]} numberOfLines={1}>
                {item.subtitle}
              </Text>
            </View>
          </View>
        </TouchableOpacity>

        {/* Bottom Quick-Move Strip */}
        <View style={[styles.quickBar, { borderTopColor: surface.border, backgroundColor: surface.blockRecessed }]}>
          <TouchableOpacity
            activeOpacity={0.75}
            disabled={isActiveState || index === 0}
            onPress={() => item.onMove('top')}
            style={[styles.quickBtn, { borderRightColor: surface.border }, index === 0 && styles.btnDisabled]}>
            <IconSymbol name="arrow.up.to.line" size={11} color={surface.ink} />
            <Text style={[styles.quickBtnText, { color: surface.inkMuted }]}>TOP</Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.75}
            disabled={isActiveState || index === 0}
            onPress={() => item.onMove('up')}
            style={[styles.quickBtn, { borderRightColor: surface.border }, index === 0 && styles.btnDisabled]}>
            <IconSymbol name="arrow.up" size={11} color={surface.ink} />
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.75}
            disabled={isActiveState || index === total - 1}
            onPress={() => item.onMove('down')}
            style={[
              styles.quickBtn,
              item.onRemove ? { borderRightColor: surface.border } : { borderRightWidth: 0 },
              index === total - 1 && styles.btnDisabled,
            ]}>
            <IconSymbol name="arrow.down" size={11} color={surface.ink} />
          </TouchableOpacity>

          {item.onRemove && (
            <TouchableOpacity
              activeOpacity={0.8}
              disabled={isActiveState}
              onPress={item.onRemove}
              style={[styles.quickRemoveBtn, { backgroundColor: MatureTones.crimson.highlight }]}>
              <IconSymbol name="minus" size={12} color="#fff5ff" />
            </TouchableOpacity>
          )}
        </View>
      </View>
    </>
  );
}

const DraggableRankedRow = React.memo(function DraggableRankedRow({
  item,
  index,
  total,
  isSaving,
  activeIndex,
  targetIndex,
  isAutoScrolling,
  onDragStart,
  onDragUpdate,
  onDragFinish,
}: RowProps) {
  const colorScheme = useColorScheme();
  const isDark = (colorScheme ?? 'dark') === 'dark';
  const surface = isDark ? Bento.dark : Bento.light;
  const isTopThree = index < 3;

  const [isHolding, setIsHolding] = useState(false);
  const holdAnim = useRef(new RNAnimated.Value(0)).current;
  const breathAnim = useSharedValue(0);
  const waveAnim = useSharedValue(0);
  const indexSV = useSharedValue(index);
  const isSavingSV = useSharedValue(isSaving ? 1 : 0);
  const isHoldingSV = useSharedValue(0);
  const isTopThreeSV = useSharedValue(isTopThree ? 1 : 0);

  useEffect(() => {
    indexSV.value = index;
    isTopThreeSV.value = isTopThree ? 1 : 0;
  }, [index, isTopThree, indexSV, isTopThreeSV]);

  useEffect(() => {
    isHoldingSV.value = isHolding ? 1 : 0;
  }, [isHolding, isHoldingSV]);

  useEffect(() => {
    isSavingSV.value = isSaving ? 1 : 0;
    if (isSaving) {
      breathAnim.value = 0;
      breathAnim.value = withRepeat(
        withSequence(
          withTiming(1, { duration: 280 }),
          withTiming(0, { duration: 280 })
        ),
        -1,
        true
      );
      waveAnim.value = 0;
      waveAnim.value = withRepeat(withTiming(1, { duration: 680 }), -1, false);
    } else {
      breathAnim.value = withTiming(0, { duration: 150 });
      waveAnim.value = 0;
    }
  }, [isSaving, isSavingSV, breathAnim, waveAnim]);

  const startHoldVisual = useCallback(() => {
    setIsHolding(true);
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
    holdAnim.setValue(0);
    RNAnimated.timing(holdAnim, {
      toValue: 1,
      duration: HOLD_MS,
      useNativeDriver: false,
    }).start();
  }, [holdAnim]);

  const stopHoldVisual = useCallback(() => {
    setIsHolding(false);
    RNAnimated.timing(holdAnim, {
      toValue: 0,
      duration: 100,
      useNativeDriver: false,
    }).start();
  }, [holdAnim]);

  const notifyDragStart = useCallback(
    (absY: number) => {
      setIsHolding(false);
      holdAnim.setValue(0);
      if (Platform.OS !== 'web') {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      }
      onDragStart(index, absY);
    },
    [holdAnim, index, onDragStart]
  );

  const notifyDragEnd = useCallback(
    (from: number, to: number) => {
      setIsHolding(false);
      holdAnim.setValue(0);
      onDragFinish(from, to);
    },
    [holdAnim, onDragFinish]
  );

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .activateAfterLongPress(HOLD_MS)
        .onTouchesDown(() => {
          runOnJS(startHoldVisual)();
        })
        .onTouchesCancelled(() => {
          runOnJS(stopHoldVisual)();
        })
        .onStart((e) => {
          activeIndex.value = index;
          targetIndex.value = index;
          runOnJS(notifyDragStart)(e.absoluteY);
        })
        .onUpdate((e) => {
          if (activeIndex.value !== index) return;
          runOnJS(onDragUpdate)(e.absoluteY);
        })
        .onFinalize(() => {
          if (activeIndex.value !== index) {
            runOnJS(stopHoldVisual)();
            return;
          }
          const from = index;
          const to = targetIndex.value;
          runOnJS(notifyDragEnd)(from, to);
        }),
    [
      index,
      activeIndex,
      targetIndex,
      startHoldVisual,
      stopHoldVisual,
      notifyDragStart,
      onDragUpdate,
      notifyDragEnd,
    ]
  );

  const animatedRowStyle = useAnimatedStyle(() => {
    const active = activeIndex.value;
    const target = targetIndex.value;
    const myIdx = indexSV.value;
    const saving = isSavingSV.value === 1;
    const holding = isHoldingSV.value === 1;

    if (active === myIdx) {
      return {
        opacity: 0,
        transform: [{ translateY: 0 }],
      };
    }

    if (active === -1) {
      return {
        opacity: 1,
        backgroundColor: holding ? surface.blockElevated : surface.block,
        borderColor: saving
          ? interpolateColor(breathAnim.value, [0, 1], [item.tone.base, item.tone.highlight])
          : holding
          ? item.tone.highlight
          : surface.border,
        transform: [{ translateY: 0 }],
      };
    }

    // Freeze neighbor shuffle animations while auto-scrolling at the edge to prevent vibration
    if (isAutoScrolling.value === 1) {
      return {
        opacity: 1,
        backgroundColor: surface.block,
        borderColor: surface.border,
        transform: [{ translateY: 0 }],
      };
    }

    let shift = 0;
    if (target !== -1) {
      if (active < target && myIdx > active && myIdx <= target) {
        shift = -ITEM_STRIDE;
      } else if (active > target && myIdx >= target && myIdx < active) {
        shift = ITEM_STRIDE;
      }
    }

    return {
      opacity: 1,
      backgroundColor: holding ? surface.blockElevated : surface.block,
      borderColor: surface.border,
      transform: [{ translateY: withTiming(shift, { duration: 140 }) }],
    };
  });

  const waveStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -160 + waveAnim.value * 560 }],
  }));

  const savingCellStyle = useAnimatedStyle(() => ({
    backgroundColor:
      isSavingSV.value === 1
        ? interpolateColor(breathAnim.value, [0, 1], [item.tone.base, item.tone.highlight])
        : isTopThreeSV.value === 1
        ? item.tone.highlight
        : surface.blockElevated,
  }));

  const savingDragCellStyle = useAnimatedStyle(() => ({
    backgroundColor:
      isSavingSV.value === 1
        ? interpolateColor(breathAnim.value, [0, 1], [item.tone.base, item.tone.highlight])
        : surface.blockElevated,
  }));

  const fillHeight = holdAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <Animated.View
      style={[
        styles.rowCard,
        animatedRowStyle,
      ]}>
      {isSaving && (
        <Animated.View pointerEvents="none" style={[styles.waveOverlay, waveStyle]}>
          <LinearGradient
            colors={['transparent', `${item.tone.highlight}44`, 'transparent']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      )}
      <CardContent
        item={item}
        index={index}
        total={total}
        isTopThree={isTopThree}
        surface={surface}
        highlighted={isHolding}
        isActiveState={false}
        rankCellStyle={savingCellStyle}
      />

      {/* Drag Handle with Hold-to-Fill Bar */}
      <GestureDetector gesture={panGesture}>
        <Animated.View
          style={[
            styles.dragCell,
            {
              borderLeftColor: isHolding || isSaving ? item.tone.highlight : surface.border,
            },
            savingDragCellStyle,
          ]}>
          <RNAnimated.View
            pointerEvents="none"
            style={[
              styles.holdFillOverlay,
              {
                height: fillHeight,
                backgroundColor: item.tone.highlight,
              },
            ]}
          />
          <IconSymbol
            name="line.3.horizontal"
            size={18}
            color={isHolding || isSaving ? '#fff5ff' : surface.inkMuted}
          />
          <Text style={[styles.dragLabel, { color: isHolding || isSaving ? '#fff5ff' : surface.inkDim }]}>
            {isSaving ? 'SYNC' : isHolding ? 'HOLD' : 'DRAG'}
          </Text>
        </Animated.View>
      </GestureDetector>
    </Animated.View>
  );
});

export function DraggableRankedList({
  items,
  onReorder,
  savingItemId,
  contentContainerStyle,
}: DraggableRankedListProps) {
  const colorScheme = useColorScheme();
  const isDark = (colorScheme ?? 'dark') === 'dark';
  const surface = isDark ? Bento.dark : Bento.light;

  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const activeIndex = useSharedValue(-1);
  const targetIndex = useSharedValue(-1);
  const isAutoScrolling = useSharedValue(0);
  const floatingTop = useSharedValue(0);

  const scrollRef = useRef<any>(null);
  const outerRef = useRef<any>(null);
  const scrollOffsetRef = useRef(0);
  const viewportHeightRef = useRef(0);
  const contentHeightRef = useRef(0);
  const containerTopYRef = useRef(0);
  const lastAbsYRef = useRef(0);
  const dragStartAbsYRef = useRef(0);
  const dragStartCardTopRef = useRef(0);
  const scrollDirRef = useRef<-1 | 0 | 1>(0);
  const autoScrollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopAutoScroll = useCallback(() => {
    scrollDirRef.current = 0;
    isAutoScrolling.value = 0;
    if (autoScrollTimerRef.current) {
      clearInterval(autoScrollTimerRef.current);
      autoScrollTimerRef.current = null;
    }
  }, [isAutoScrolling]);

  useEffect(() => {
    return () => stopAutoScroll();
  }, [stopAutoScroll]);

  useLayoutEffect(() => {
    activeIndex.value = -1;
    targetIndex.value = -1;
    isAutoScrolling.value = 0;
    setDraggingIdx(null);
  }, [items, activeIndex, targetIndex, isAutoScrolling]);

  const updateTargetFromScreenY = useCallback(
    (absoluteY: number) => {
      const localY = absoluteY - containerTopYRef.current;
      const listY = localY + scrollOffsetRef.current;
      const nextTarget = Math.max(
        0,
        Math.min(items.length - 1, Math.floor(listY / ITEM_STRIDE))
      );
      if (nextTarget !== targetIndex.value) {
        targetIndex.value = nextTarget;
      }
    },
    [items.length, targetIndex]
  );

  const startAutoScrollLoop = useCallback(() => {
    if (autoScrollTimerRef.current) return;
    isAutoScrolling.value = 1;
    autoScrollTimerRef.current = setInterval(() => {
      const dir = scrollDirRef.current;
      if (dir === 0) return;

      const maxScroll = Math.max(0, contentHeightRef.current - viewportHeightRef.current);
      const nextOffset = Math.max(
        0,
        Math.min(maxScroll, scrollOffsetRef.current + dir * AUTO_SCROLL_STEP)
      );
      if (nextOffset === scrollOffsetRef.current) return;

      scrollOffsetRef.current = nextOffset;
      scrollRef.current?.scrollToOffset({ offset: nextOffset, animated: false });
      updateTargetFromScreenY(lastAbsYRef.current);
    }, 16);
  }, [isAutoScrolling, updateTargetFromScreenY]);

  const handleDragStart = useCallback(
    (idx: number, absoluteY: number) => {
      const listTopPad = contentContainerStyle?.paddingTop ?? 0;
      const initialCardTop = listTopPad + idx * ITEM_STRIDE - scrollOffsetRef.current;
      dragStartAbsYRef.current = absoluteY;
      dragStartCardTopRef.current = initialCardTop;
      lastAbsYRef.current = absoluteY;
      // Set exact initial card Y synchronously before mounting the floating overlay (zero teleport)
      floatingTop.value = initialCardTop;
      setDraggingIdx(idx);
      outerRef.current?.measureInWindow((_x: number, y: number) => {
        containerTopYRef.current = y;
      });
    },
    [contentContainerStyle?.paddingTop, floatingTop]
  );

  const handleDragUpdate = useCallback(
    (absoluteY: number) => {
      lastAbsYRef.current = absoluteY;
      const top = containerTopYRef.current;
      const height = viewportHeightRef.current;

      const nextTop = dragStartCardTopRef.current + (absoluteY - dragStartAbsYRef.current);
      const clampedLocalY = Math.max(
        0,
        Math.min(Math.max(0, height - CARD_HEIGHT), nextTop)
      );
      floatingTop.value = clampedLocalY;

      updateTargetFromScreenY(absoluteY);

      if (height <= 0) return;
      if (absoluteY < top + EDGE_ZONE) {
        scrollDirRef.current = -1;
        startAutoScrollLoop();
      } else if (absoluteY > top + height - EDGE_ZONE) {
        scrollDirRef.current = 1;
        startAutoScrollLoop();
      } else {
        stopAutoScroll();
      }
    },
    [floatingTop, startAutoScrollLoop, stopAutoScroll, updateTargetFromScreenY]
  );

  const handleDragFinish = useCallback(
    (from: number, to: number) => {
      stopAutoScroll();
      if (from !== to && from >= 0 && to >= 0) {
        const listTopPad = contentContainerStyle?.paddingTop ?? 0;
        const targetLocalY = listTopPad + to * ITEM_STRIDE - scrollOffsetRef.current;
        floatingTop.value = withTiming(targetLocalY, { duration: 100 });
        setTimeout(() => {
          onReorder(from, to);
        }, 90);
      } else {
        activeIndex.value = -1;
        targetIndex.value = -1;
        setDraggingIdx(null);
      }
    },
    [activeIndex, contentContainerStyle?.paddingTop, floatingTop, onReorder, stopAutoScroll, targetIndex]
  );

  const floatingOverlayStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: floatingTop.value }],
  }));

  const activeItem = draggingIdx !== null ? items[draggingIdx] : null;
  const horizontalPad = contentContainerStyle?.paddingHorizontal ?? 16;

  const renderRankedRow = useCallback(
    ({ item, index }: { item: RankedItemData; index: number }) => (
      <DraggableRankedRow
        item={item}
        index={index}
        total={items.length}
        isSaving={savingItemId === item.id}
        activeIndex={activeIndex}
        targetIndex={targetIndex}
        isAutoScrolling={isAutoScrolling}
        onDragStart={handleDragStart}
        onDragUpdate={handleDragUpdate}
        onDragFinish={handleDragFinish}
      />
    ),
    [
      items.length,
      savingItemId,
      activeIndex,
      targetIndex,
      isAutoScrolling,
      handleDragStart,
      handleDragUpdate,
      handleDragFinish,
    ]
  );

  const getItemLayout = useCallback(
    (_: any, index: number) => ({
      length: ITEM_STRIDE,
      offset: ITEM_STRIDE * index,
      index,
    }),
    []
  );

  return (
    <View
      ref={outerRef}
      style={styles.outerWrap}
      onLayout={(e) => {
        viewportHeightRef.current = e.nativeEvent.layout.height;
        outerRef.current?.measureInWindow((_x: number, y: number) => {
          containerTopYRef.current = y;
        });
      }}>
      <FlatList
        ref={scrollRef}
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={renderRankedRow}
        getItemLayout={getItemLayout}
        initialNumToRender={8}
        maxToRenderPerBatch={6}
        windowSize={5}
        removeClippedSubviews={false}
        scrollEnabled={draggingIdx === null}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onContentSizeChange={(_w, h) => {
          contentHeightRef.current = h;
        }}
        onScroll={(e) => {
          scrollOffsetRef.current = e.nativeEvent.contentOffset.y;
        }}
        contentContainerStyle={contentContainerStyle}
      />

      {/* Pinned Floating Active Card (immune to ScrollView scroll jitter) */}
      {activeItem && draggingIdx !== null && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.floatingCard,
            {
              left: horizontalPad,
              right: horizontalPad,
              backgroundColor: surface.blockElevated,
              borderColor: activeItem.tone.highlight,
              shadowColor: surface.cardSlab,
            },
            floatingOverlayStyle,
          ]}>
          <CardContent
            item={activeItem}
            index={draggingIdx}
            total={items.length}
            isTopThree={draggingIdx < 3}
            surface={surface}
            highlighted={true}
            isActiveState={true}
          />
          <View
            style={[
              styles.dragCell,
              {
                backgroundColor: activeItem.tone.highlight,
                borderLeftColor: activeItem.tone.highlight,
              },
            ]}>
            <IconSymbol name="line.3.horizontal" size={18} color="#fff5ff" />
            <Text style={[styles.dragLabel, { color: '#fff5ff' }]}>MOVE</Text>
          </View>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  outerWrap: {
    flex: 1,
    position: 'relative',
    overflow: 'hidden',
    zIndex: 1,
  },
  floatingCard: {
    position: 'absolute',
    top: 0,
    flexDirection: 'row',
    alignItems: 'stretch',
    height: CARD_HEIGHT,
    borderRadius: 12,
    borderWidth: 2,
    overflow: 'hidden',
    zIndex: 999,
    shadowOffset: { width: 3, height: 5 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 12,
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'stretch',
    height: CARD_HEIGHT,
    borderRadius: 12,
    borderWidth: 1.5,
    overflow: 'hidden',
    marginBottom: CARD_GAP,
  },
  rankCellWrap: {
    width: 48,
    borderRightWidth: 1.5,
  },
  rankCellInner: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  waveOverlay: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 140,
    zIndex: 5,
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
