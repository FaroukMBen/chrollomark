import { Tabs, useSegments } from 'expo-router';
import React from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { Bento, MatureTones } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useAuth } from '@/store/AuthContext';

const TAB_META: Record<
  string,
  { label: string; icon: any; tone: typeof MatureTones.plum }
> = {
  index: { label: 'Home', icon: 'house.fill', tone: MatureTones.plum },
  library: { label: 'Library', icon: 'book.fill', tone: MatureTones.slate },
  explore: { label: 'Explore', icon: 'magnifyingglass', tone: MatureTones.terracotta },
  social: { label: 'Social', icon: 'person.2.fill', tone: MatureTones.mineral },
  profile: { label: 'Profile', icon: 'person.crop.circle', tone: MatureTones.umber },
};

function BrutalTabBar({ state, descriptors, navigation, emitter, navigateToTab }: any) {
  const colorScheme = useColorScheme();
  const isDark = (colorScheme ?? 'dark') === 'dark';
  const surface = isDark ? Bento.dark : Bento.light;
  const insets = useSafeAreaInsets();
  const { isAuthenticated } = useAuth();
  const segments = useSegments();

  const lastSegment = segments[segments.length - 1] as string | undefined;
  const isHomeTab = !lastSegment || lastSegment === '(tabs)' || lastSegment === 'index';
  if (Platform.OS === 'web' && !isAuthenticated && isHomeTab) {
    return null;
  }

  return (
    <View
      style={[
        styles.outerBar,
        {
          backgroundColor: surface.canvas,
          paddingBottom: Math.max(insets.bottom, 8),
        },
      ]}>
      <View
        style={[
          styles.brutalDock,
          {
            backgroundColor: surface.deckSurface,
            borderColor: surface.border,
            shadowColor: surface.cardSlab,
          },
        ]}>
        {state.routes.map((route: any, index: number) => {
          const { options } = descriptors[route.key];
          const isFocused = state.index === index;
          const meta = TAB_META[route.name] || {
            label: options.title || route.name,
            icon: 'house.fill',
            tone: MatureTones.plum,
          };

          const onPress = () => {
            const emitFn = emitter?.emit ?? navigation?.emit;
            const event = emitFn?.({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!isFocused && !event?.defaultPrevented) {
              if (navigateToTab) {
                navigateToTab(route.key);
              } else {
                navigation?.navigate(route.name, route.params);
              }
            }
          };

          const onLongPress = () => {
            const emitFn = emitter?.emit ?? navigation?.emit;
            emitFn?.({
              type: 'tabLongPress',
              target: route.key,
            });
          };

          const activeTextColor = meta.tone.highlight === '#ffc64d' ? '#141218' : '#fff5ff';

          return (
            <TouchableOpacity
              key={route.key}
              accessibilityRole="button"
              accessibilityState={isFocused ? { selected: true } : {}}
              accessibilityLabel={options.tabBarAccessibilityLabel}
              onPress={onPress}
              onLongPress={onLongPress}
              activeOpacity={0.85}
              style={[
                styles.tabCell,
                index < state.routes.length - 1 && {
                  borderRightWidth: 1.5,
                  borderRightColor: surface.border,
                },
                isFocused
                  ? { backgroundColor: meta.tone.highlight }
                  : { backgroundColor: surface.deckSurface },
              ]}>
              <IconSymbol
                name={meta.icon}
                size={18}
                color={isFocused ? activeTextColor : surface.inkMuted}
              />
              <Text
                style={[
                  styles.tabLabel,
                  { color: isFocused ? activeTextColor : surface.inkMuted },
                ]}
                numberOfLines={1}>
                {meta.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

export default function TabLayout() {
  return (
    <Tabs
      tabBar={(props) => <BrutalTabBar {...props} />}
      screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="library" options={{ title: 'Library' }} />
      <Tabs.Screen name="explore" options={{ title: 'Explore' }} />
      <Tabs.Screen name="social" options={{ title: 'Social' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  outerBar: {
    paddingHorizontal: 12,
    paddingTop: 6,
  },
  brutalDock: {
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    height: 56,
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 3, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 8,
  },
  tabCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: 2,
  },
  tabLabel: {
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: -0.1,
  },
});
