import { Image } from 'expo-image';
import { Tabs, useRouter, useSegments } from 'expo-router';
import React from 'react';
import {
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppLogo } from '@/components/ui/app-logo';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { Bento, MatureTones } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { api } from '@/services/api';
import { useAuth } from '@/store/AuthContext';
import { useTheme } from '@/store/ThemeContext';
import { useUpdate } from '@/store/UpdateContext';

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
  const { user, isAuthenticated } = useAuth();
  const { toggleTheme } = useTheme();
  const { APP_VERSION } = useUpdate();
  const segments = useSegments();
  const router = useRouter();
  const { width } = useWindowDimensions();

  const isWeb = Platform.OS === 'web';
  const isDesktopWeb = isWeb && width >= 768;
  const showBrandCell = isDesktopWeb && width >= 768;
  const showUtilityCells = isDesktopWeb && width >= 920;

  const lastSegment = segments[segments.length - 1] as string | undefined;
  const isHomeTab = !lastSegment || lastSegment === '(tabs)' || lastSegment === 'index';
  if (isWeb && !isAuthenticated && isHomeTab) {
    return null;
  }

  if (isDesktopWeb) {
    return (
      <View
        style={[
          styles.webTopOuter,
          {
            backgroundColor: surface.canvas,
            borderBottomColor: surface.border,
          },
        ]}>
        <View
          style={[
            styles.webTopDeck,
            {
              backgroundColor: surface.deckSurface,
              borderColor: surface.borderStrong,
              shadowColor: surface.cardSlab,
            },
          ]}>
          {/* Left Brand Cell */}
          {showBrandCell && (
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => navigation?.navigate('index')}
              style={[
                styles.webBrandCell,
                {
                  backgroundColor: MatureTones.plum.base,
                  borderRightColor: surface.borderStrong,
                },
              ]}>
              <AppLogo size={24} />
              <Text style={styles.webBrandTitle}>CHROLLOMARK</Text>
              <View style={[styles.webVersionBadge, { borderColor: MatureTones.plum.highlight }]}>
                <Text style={[styles.webVersionText, { color: MatureTones.plum.text }]}>
                  v{APP_VERSION}
                </Text>
              </View>
            </TouchableOpacity>
          )}

          {/* Center Navigation Tabs */}
          <View style={styles.webTabsGroup}>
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

              const activeTextColor = meta.tone.highlight === '#ffc64d' ? '#141218' : '#fff5ff';

              return (
                <TouchableOpacity
                  key={route.key}
                  accessibilityRole="button"
                  accessibilityState={isFocused ? { selected: true } : {}}
                  accessibilityLabel={options.tabBarAccessibilityLabel}
                  onPress={onPress}
                  activeOpacity={0.85}
                  style={[
                    styles.webTabCell,
                    index < state.routes.length - 1 && {
                      borderRightWidth: 1.5,
                      borderRightColor: surface.borderStrong,
                    },
                    isFocused
                      ? {
                          backgroundColor: meta.tone.highlight,
                          borderBottomWidth: 3,
                          borderBottomColor: meta.tone.base,
                        }
                      : { backgroundColor: surface.deckSurface },
                  ]}>
                  <IconSymbol
                    name={meta.icon}
                    size={16}
                    color={isFocused ? activeTextColor : surface.inkMuted}
                  />
                  <Text
                    style={[
                      styles.webTabLabel,
                      { color: isFocused ? activeTextColor : surface.inkMuted },
                    ]}
                    numberOfLines={1}>
                    {meta.label.toUpperCase()}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Right Quick Utility Cells */}
          {showUtilityCells && (
            <View style={[styles.webUtilityGroup, { borderLeftColor: surface.borderStrong }]}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => router.push('/welcome' as any)}
                style={[
                  styles.webUtilCell,
                  {
                    backgroundColor: MatureTones.mineral.base,
                    borderRightColor: surface.borderStrong,
                  },
                ]}>
                <IconSymbol name="arrow.down.circle.fill" size={15} color={MatureTones.mineral.highlight} />
                <Text style={[styles.webUtilLabel, { color: MatureTones.mineral.text }]}>APK</Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() =>
                  isAuthenticated
                    ? navigation?.navigate('profile')
                    : router.push('/auth/login' as any)
                }
                style={[
                  styles.webUserCell,
                  { backgroundColor: surface.blockElevated },
                ]}>
                {isAuthenticated && user ? (
                  <>
                    {user.avatar ? (
                      <Image
                        source={{ uri: api.resolveImageUrl(user.avatar) }}
                        style={styles.webUserAvatar}
                        contentFit="cover"
                      />
                    ) : (
                      <View
                        style={[
                          styles.webUserAvatar,
                          {
                            backgroundColor: MatureTones.plum.highlight,
                            justifyContent: 'center',
                            alignItems: 'center',
                          },
                        ]}>
                        <Text style={styles.webUserInitial}>
                          {user.username?.[0]?.toUpperCase() || 'U'}
                        </Text>
                      </View>
                    )}
                    <Text style={[styles.webUserName, { color: surface.ink }]} numberOfLines={1}>
                      {user.username}
                    </Text>
                  </>
                ) : (
                  <Text style={[styles.webUserName, { color: MatureTones.plum.highlight }]}>
                    SIGN IN
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    );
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
  const { width } = useWindowDimensions();
  const isDesktopWeb = Platform.OS === 'web' && width >= 768;

  return (
    <Tabs
      tabBar={(props) => <BrutalTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarPosition: isDesktopWeb ? 'top' : 'bottom',
      }}>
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

  // ─── Web Top Navigation Bar ───
  webTopOuter: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 6,
  },
  webTopDeck: {
    maxWidth: 1220,
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'stretch',
    height: 54,
    borderRadius: 14,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 3, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 6,
  },
  webBrandCell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 16,
    borderRightWidth: 1.5,
  },
  webBrandTitle: {
    color: '#fff5ff',
    fontSize: 13.5,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  webVersionBadge: {
    borderWidth: 1,
    borderRadius: 5,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
  },
  webVersionText: {
    fontSize: 9.5,
    fontWeight: '900',
  },
  webTabsGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  webTabCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 8,
  },
  webTabLabel: {
    fontSize: 11.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  webUtilityGroup: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderLeftWidth: 1.5,
  },
  webUtilCell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    borderRightWidth: 1.5,
  },
  webUtilLabel: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  webUtilIconCell: {
    width: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1.5,
  },
  webUserCell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    maxWidth: 170,
  },
  webUserAvatar: {
    width: 26,
    height: 26,
    borderRadius: 7,
  },
  webUserInitial: {
    color: '#fff5ff',
    fontSize: 12,
    fontWeight: '900',
  },
  webUserName: {
    fontSize: 12,
    fontWeight: '900',
    flexShrink: 1,
  },
});
