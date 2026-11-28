import { WebView, WebViewNavigation } from 'react-native-webview';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState, useMemo } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  Dimensions,
  Platform,
  Alert,
  Modal,
  ScrollView,
  Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  SlideInDown,
  SlideOutDown,
} from 'react-native-reanimated';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { Bento, BorderRadius, Colors, MatureTones, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { api } from '@/services/api';
import { ADBLOCK_DOMAIN_LIST, ADBLOCK_INJECTED_JS } from '@/services/adblock';
import { useToast } from '@/store/ToastContext';
import { useAuth } from '@/store/AuthContext';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const MAX_TABS = 5;

interface Tab {
  id: string;
  url: string;
  title: string;
  isLoading: boolean;
  progress: number;
  canGoBack: boolean;
  canGoForward: boolean;
}

interface Bookmark {
  _id: string;
  title: string;
  url: string;
  icon?: string;
}

export default function NavigatorScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'dark'];
  const surface = Bento[colorScheme ?? 'dark'];
  const router = useRouter();
  const { showToast } = useToast();
  const { user, updateUser } = useAuth();
  
  // Tab Management
  const [tabs, setTabs] = useState<Tab[]>([{
    id: 'initial',
    url: '',
    title: 'New Tab',
    isLoading: false,
    progress: 0,
    canGoBack: false,
    canGoForward: false,
  }]);
  const [activeTabId, setActiveTabId] = useState('initial');
  const [showTabManager, setShowTabManager] = useState(false);
  
  // Browser UI State
  const [inputUrl, setInputUrl] = useState('');
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [isSyncingBookmarks, setIsSyncingBookmarks] = useState(false);
  const [isAdBlockEnabled, setIsAdBlockEnabled] = useState(true);

  // Pop-up Shield State
  const [popupRequest, setPopupRequest] = useState<{ url: string; origin: string } | null>(null);

  const activeTab = useMemo(() => tabs.find(t => t.id === activeTabId)!, [tabs, activeTabId]);
  const isBookmarked = useMemo(() => {
    if (!activeTab.url) return false;
    return bookmarks.some(b => {
        // Simple domain matching or path matching
        const bUrl = b.url.replace(/\/$/, '');
        const aUrl = activeTab.url.replace(/\/$/, '');
        return aUrl.startsWith(bUrl);
    });
  }, [bookmarks, activeTab.url]);

  useEffect(() => {
    loadBookmarks();
    if (activeTab.url) setInputUrl(activeTab.url);
  }, []);

  const loadBookmarks = async () => {
    setIsSyncingBookmarks(true);
    try {
      const data = await api.getBookmarks();
      setBookmarks(data);
    } catch (err) {
      console.log('Load bookmarks error:', err);
    } finally {
      setIsSyncingBookmarks(false);
    }
  };

  // ─── Tab Operations ───
  const createTab = (targetUrl: string = '') => {
    if (tabs.length >= MAX_TABS) {
      showToast({ message: 'Max tabs reached', type: 'error' });
      return;
    }
    const newId = Math.random().toString(36).substring(7);
    const newTab = {
      id: newId,
      url: targetUrl,
      title: 'New Tab',
      isLoading: false,
      progress: 0,
      canGoBack: false,
      canGoForward: false,
    };
    setTabs([...tabs, newTab]);
    setActiveTabId(newId);
    setInputUrl(targetUrl);
    setShowTabManager(false);
  };

  const closeTab = (id: string) => {
    if (tabs.length === 1) {
      // If closing last tab, reset it
      setTabs([{
        id: 'initial',
        url: '',
        title: 'New Tab',
        isLoading: false,
        progress: 0,
        canGoBack: false,
        canGoForward: false,
      }]);
      setActiveTabId('initial');
      setInputUrl('');
      return;
    }

    const index = tabs.findIndex(t => t.id === id);
    const newTabs = tabs.filter(t => t.id !== id);
    setTabs(newTabs);

    if (id === activeTabId) {
      const nextTab = newTabs[Math.min(index, newTabs.length - 1)];
      setActiveTabId(nextTab.id);
      setInputUrl(nextTab.url);
    }
  };

  const updateTab = (id: string, updates: Partial<Tab>) => {
    setTabs(prev => prev.map(t => t.id === id ? { ...t, ...updates } : t));
  };

  const navigateTo = (newUrl: string) => {
    let target = newUrl;
    if (!target.startsWith('http')) {
      target = `https://${target}`;
    }
    updateTab(activeTabId, { url: target });
    setInputUrl(target);
    Keyboard.dismiss();
  };

  const handleUrlSubmit = () => {
    if (inputUrl.trim()) {
      let finalUrl = inputUrl.trim();
      if (!finalUrl.includes('.') && !finalUrl.startsWith('http')) {
        // Google search logic
        finalUrl = `https://www.google.com/search?q=${encodeURIComponent(finalUrl)}`;
      } else if (!finalUrl.startsWith('http')) {
        finalUrl = `https://${finalUrl}`;
      }
      updateTab(activeTabId, { url: finalUrl });
      setInputUrl(finalUrl);
      Keyboard.dismiss();
    }
  };

  // ─── Pop-up & Shield Logic ───
  const handleOpenWindow = (event: any) => {
    const { targetUrl } = event.nativeEvent;
    if (!targetUrl) return;

    // 1. Auto-block obvious ad redirects
    const isKnownAd = ADBLOCK_DOMAIN_LIST.some(d => targetUrl.includes(d));
    if (isKnownAd) return;

    // 2. Check if host is pre-blocked
    let domain = '';
    const match = activeTab.url.match(/^(?:https?:\/\/)?(?:www\.)?([^/]+)/i);
    if (match) domain = match[1];
    
    if (user?.blockedDomains?.includes(domain)) {
        console.log('Pop-up auto-blocked for:', domain);
        return;
    }

    // 3. Request confirmation
    setPopupRequest({ url: targetUrl, origin: domain });
  };

  const handleBlockDomain = async (domain: string) => {
    try {
        const newList = [...(user?.blockedDomains || []), domain];
        await api.updateProfile({ blockedDomains: newList });
        updateUser({ blockedDomains: newList });
        setPopupRequest(null);
        showToast({ message: `Pop-ups blocked for ${domain}`, type: 'info' });
    } catch (err) {
        showToast({ message: 'Failed to block domain', type: 'error' });
    }
  };

  // ─── Browser UI Helpers ───
  const handleAddBookmark = async () => {
    if (!activeTab.url) return;
    try {
      const title = activeTab.title !== 'New Tab' ? activeTab.title : activeTab.url.replace(/https?:\/\/(www\.)?/, '').split('/')[0];
      await api.addBookmark({ title, url: activeTab.url });
      showToast({ message: 'Added to Speed Dial', type: 'success' });
      loadBookmarks();
    } catch (err: any) {
      showToast({ message: err.message || 'Failed to add', type: 'error' });
    }
  };

  const webViewRefs = useRef<Record<string, any>>({});

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.container, { backgroundColor: surface.canvas }]}>
      {/* ─── Soft-Brutalist Flush Browser Header ─── */}
      <View style={styles.headerWrap}>
        <View
          style={[
            styles.brutalHeaderBox,
            {
              backgroundColor: surface.deckBlock,
              borderColor: surface.borderStrong,
              shadowColor: surface.cardSlab,
            },
          ]}>
          <TouchableOpacity
            style={[styles.headerActionCell, { borderRightColor: surface.borderStrong }]}
            onPress={() => (activeTab.url ? updateTab(activeTabId, { url: '' }) : router.back())}>
            <IconSymbol name={activeTab.url ? 'xmark' : 'chevron.left'} size={18} color={surface.ink} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.headerActionCell,
              {
                borderRightColor: surface.borderStrong,
                backgroundColor: isAdBlockEnabled ? MatureTones.mineral.base : surface.deckBlockRecessed,
              },
            ]}
            onPress={() => {
              setIsAdBlockEnabled(!isAdBlockEnabled);
              showToast({
                message: isAdBlockEnabled ? 'Ad-Shield Disabled' : 'Ad-Shield Enabled',
                type: isAdBlockEnabled ? 'info' : 'success',
              });
            }}>
            <IconSymbol
              name={isAdBlockEnabled ? 'shield.fill' : 'shield'}
              size={17}
              color={isAdBlockEnabled ? MatureTones.mineral.highlight : surface.inkMuted}
            />
          </TouchableOpacity>

          <View style={[styles.urlBarCell, { backgroundColor: surface.deckBlockRecessed }]}>
            <IconSymbol name="lock.fill" size={11} color={MatureTones.mineral.highlight} />
            <TextInput
              style={[styles.urlInput, { color: surface.ink }]}
              value={inputUrl}
              onChangeText={setInputUrl}
              onSubmitEditing={handleUrlSubmit}
              placeholder="Search or enter URL..."
              placeholderTextColor={surface.inkMuted}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              selectTextOnFocus
            />
          </View>

          <TouchableOpacity
            style={[styles.headerActionCellRight, { borderLeftColor: surface.borderStrong }]}
            onPress={handleAddBookmark}>
            <IconSymbol
              name={isBookmarked ? 'star.fill' : 'star'}
              size={18}
              color={isBookmarked ? MatureTones.umber.highlight : surface.inkMuted}
            />
          </TouchableOpacity>
        </View>
      </View>

      {/* ─── WebView Stack (Multi-Tab) ─── */}
      <View style={{ flex: 1 }}>
        {tabs.map((tab) => (
          <View 
            key={tab.id} 
            style={[
              StyleSheet.absoluteFill, 
              { zIndex: tab.id === activeTabId ? 1 : 0, opacity: tab.id === activeTabId ? 1 : 0 },
              tab.id !== activeTabId && { pointerEvents: 'none' }
            ]}
          >
            {tab.url ? (
              Platform.OS === 'web' ? (
                <View style={[styles.webFallbackWrap, { backgroundColor: surface.canvas }]}>
                  <View
                    style={[
                      styles.webFallbackCard,
                      {
                        backgroundColor: surface.block,
                        borderColor: surface.borderStrong,
                        shadowColor: surface.cardSlab,
                      },
                    ]}>
                    <View style={styles.webFallbackBody}>
                      <IconSymbol name="globe" size={32} color={MatureTones.mineral.highlight} />
                      <Text style={[styles.webFallbackTitle, { color: surface.ink }]}>
                        External Reader Link
                      </Text>
                      <Text style={[styles.webFallbackUrl, { color: surface.inkMuted }]} numberOfLines={2}>
                        {tab.url}
                      </Text>
                    </View>
                    <View style={[styles.webFallbackFooter, { borderTopColor: surface.borderStrong }]}>
                      <TouchableOpacity
                        style={[
                          styles.webFallbackBtn,
                          { borderRightWidth: 1.5, borderRightColor: surface.borderStrong, backgroundColor: surface.blockRecessed },
                        ]}
                        onPress={() => updateTab(tab.id, { url: '' })}>
                        <Text style={[styles.webFallbackBtnText, { color: surface.ink }]}>Speed Dial</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.webFallbackBtn, { backgroundColor: MatureTones.mineral.base }]}
                        onPress={() => Linking.openURL(tab.url)}>
                        <IconSymbol name="arrow.up.right" size={14} color={MatureTones.mineral.text} />
                        <Text style={[styles.webFallbackBtnText, { color: MatureTones.mineral.text }]}>
                          Open Tab
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              ) : (
                <WebView
                  ref={el => { webViewRefs.current[tab.id] = el; }}
                  source={{ uri: tab.url }}
                  style={{ flex: 1, backgroundColor: surface.canvas }}
                  onNavigationStateChange={(s) => {
                    if (tab.id === activeTabId) {
                        updateTab(tab.id, { 
                            canGoBack: s.canGoBack, 
                            canGoForward: s.canGoForward, 
                            title: s.title || tab.title 
                        });
                        setInputUrl(s.url);
                    }
                  }}
                  onLoadStart={() => updateTab(tab.id, { isLoading: true, progress: 0 })}
                  onLoadProgress={(e) => updateTab(tab.id, { progress: e.nativeEvent.progress })}
                  onLoadEnd={() => updateTab(tab.id, { isLoading: false })}
                  onShouldStartLoadWithRequest={(request) => {
                    if (!isAdBlockEnabled) return true;
                    const isAd = ADBLOCK_DOMAIN_LIST.some(d => request.url.includes(d));
                    return !isAd;
                  }}
                  setSupportMultipleWindows={true}
                  javaScriptCanOpenWindowsAutomatically={true}
                  onOpenWindow={handleOpenWindow}
                  injectedJavaScript={isAdBlockEnabled ? ADBLOCK_INJECTED_JS : ""}
                  allowsBackForwardNavigationGestures={true}
                  userAgent="Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
                />
              )
            ) : (
              /* Soft-Brutalist Speed Dial View */
              <View style={styles.homeContent}>
                <View
                  style={[
                    styles.heroCard,
                    {
                      backgroundColor: surface.block,
                      borderColor: surface.borderStrong,
                      shadowColor: surface.cardSlab,
                    },
                  ]}>
                  <View style={styles.heroTopBand}>
                    <View style={styles.heroTextContainer}>
                      <Text style={[styles.homeTitle, { color: surface.ink }]}>Safe Navigator</Text>
                      <Text style={[styles.heroSubtitle, { color: isAdBlockEnabled ? MatureTones.mineral.highlight : surface.inkMuted }]}>
                        {isAdBlockEnabled ? 'Ad-Shield Active · Blocking trackers' : 'Ad-Shield Dormant · Tap shield to enable'}
                      </Text>
                    </View>

                    <TouchableOpacity
                      activeOpacity={0.85}
                      onPress={() => setIsAdBlockEnabled(!isAdBlockEnabled)}
                      style={[
                        styles.heroShieldCell,
                        {
                          borderLeftColor: surface.borderStrong,
                          backgroundColor: isAdBlockEnabled ? MatureTones.mineral.base : surface.blockRecessed,
                        },
                      ]}>
                      <IconSymbol
                        name={isAdBlockEnabled ? 'shield.fill' : 'shield'}
                        size={26}
                        color={isAdBlockEnabled ? MatureTones.mineral.highlight : surface.inkMuted}
                      />
                    </TouchableOpacity>
                  </View>

                  {/* Flush Quick Navigation Band */}
                  <View style={[styles.quickActionsBand, { borderTopColor: surface.borderStrong }]}>
                    {(
                      [
                        { label: 'Library', icon: 'books.vertical.fill' as const, route: '/(tabs)/library' },
                        { label: 'Explore', icon: 'magnifyingglass' as const, route: '/(tabs)/explore' },
                        { label: 'Profile', icon: 'person.crop.circle' as const, route: '/(tabs)/profile' },
                      ] as const
                    ).map((q, idx) => (
                      <TouchableOpacity
                        key={q.label}
                        activeOpacity={0.85}
                        onPress={() => router.push(q.route as any)}
                        style={[
                          styles.quickActionCell,
                          idx < 2 && { borderRightWidth: 1.5, borderRightColor: surface.borderStrong },
                        ]}>
                        <IconSymbol name={q.icon} size={18} color={MatureTones.mineral.highlight} />
                        <Text style={[styles.quickActionLabel, { color: surface.ink }]}>{q.label}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>

                <View style={styles.bookmarkSection}>
                  <FlatList
                    data={bookmarks}
                    keyExtractor={item => item._id}
                    numColumns={4}
                    columnWrapperStyle={styles.bookmarkRow}
                    renderItem={({ item }) => (
                      <TouchableOpacity
                        style={styles.bookmarkItem}
                        onPress={() => navigateTo(item.url)}
                        activeOpacity={0.8}>
                        <View
                          style={[
                            styles.bookmarkIconContainer,
                            {
                              backgroundColor: surface.block,
                              borderColor: surface.borderStrong,
                              shadowColor: surface.cardSlab,
                            },
                          ]}>
                          <Text style={[styles.bookmarkInitial, { color: MatureTones.mineral.highlight }]}>
                            {item.title.charAt(0).toUpperCase()}
                          </Text>
                        </View>
                        <Text style={[styles.bookmarkTitle, { color: surface.ink }]} numberOfLines={1}>
                          {item.title}
                        </Text>
                      </TouchableOpacity>
                    )}
                    ListHeaderComponent={
                      <Text style={[styles.sectionTitle, { color: surface.inkMuted }]}>SPEED DIAL</Text>
                    }
                  />
                </View>
              </View>
            )}
            
            {/* Progress bar per tab */}
            {tab.isLoading && tab.url && tab.id === activeTabId && (
              <View style={[styles.progressBarContainer, { backgroundColor: surface.border }]}>
                <View style={[styles.progressBar, { width: `${tab.progress * 100}%`, backgroundColor: MatureTones.mineral.highlight }]} />
              </View>
            )}
          </View>
        ))}
      </View>

      {/* ─── Tab Manager Modal ─── */}
      <Modal visible={showTabManager} transparent animationType="none">
        <View style={styles.modalBackdrop}>
          <SafeAreaView style={styles.tabManagerOverlay}>
            <Animated.View
              entering={SlideInDown}
              exiting={SlideOutDown}
              style={[
                styles.tabManagerContainer,
                { backgroundColor: surface.canvas, borderColor: surface.borderStrong },
              ]}>
              <View style={[styles.tabManagerHeader, { borderBottomColor: surface.borderStrong }]}>
                <Text style={[styles.tabManagerTitle, { color: surface.ink }]}>
                  Tabs ({tabs.length}/{MAX_TABS})
                </Text>
                <TouchableOpacity onPress={() => setShowTabManager(false)} hitSlop={8}>
                  <IconSymbol name="xmark" size={22} color={surface.ink} />
                </TouchableOpacity>
              </View>

              <ScrollView contentContainerStyle={styles.tabGrid}>
                {tabs.map((tab) => {
                  const isCurrent = tab.id === activeTabId;
                  return (
                    <TouchableOpacity
                      key={tab.id}
                      style={[
                        styles.tabCard,
                        {
                          backgroundColor: surface.block,
                          borderColor: isCurrent ? MatureTones.mineral.highlight : surface.borderStrong,
                          shadowColor: surface.cardSlab,
                        },
                      ]}
                      onPress={() => { setActiveTabId(tab.id); setShowTabManager(false); }}>
                      <View
                        style={[
                          styles.tabCardHeader,
                          {
                            backgroundColor: isCurrent ? MatureTones.mineral.base : surface.deckBlock,
                            borderBottomColor: surface.borderStrong,
                          },
                        ]}>
                        <Text
                          style={[
                            styles.tabCardTitle,
                            { color: isCurrent ? MatureTones.mineral.text : surface.ink },
                          ]}
                          numberOfLines={1}>
                          {tab.title}
                        </Text>
                        <TouchableOpacity onPress={() => closeTab(tab.id)} hitSlop={6}>
                          <IconSymbol
                            name="xmark.circle.fill"
                            size={16}
                            color={isCurrent ? MatureTones.mineral.text : surface.inkMuted}
                          />
                        </TouchableOpacity>
                      </View>
                      <View style={styles.tabCardPreview}>
                        <IconSymbol name="globe" size={28} color={surface.inkMuted} />
                        <Text style={[styles.tabCardUrl, { color: surface.inkMuted }]} numberOfLines={1}>
                          {tab.url || 'Speed Dial'}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
                
                {tabs.length < MAX_TABS && (
                  <TouchableOpacity
                    style={[styles.newTabCard, { borderColor: surface.borderStrong, backgroundColor: surface.blockRecessed }]}
                    onPress={() => createTab()}>
                    <IconSymbol name="plus" size={28} color={MatureTones.mineral.highlight} />
                    <Text style={[styles.newTabText, { color: surface.ink }]}>New Tab</Text>
                  </TouchableOpacity>
                )}
              </ScrollView>
            </Animated.View>
          </SafeAreaView>
        </View>
      </Modal>

      {/* ─── Pop-up Confirmation Modal ─── */}
      <Modal visible={!!popupRequest} transparent animationType="fade">
        <View style={styles.popupOverlay}>
          <View
            style={[
              styles.popupDialog,
              {
                backgroundColor: surface.block,
                borderColor: surface.borderStrong,
                shadowColor: surface.cardSlab,
              },
            ]}>
            <View style={styles.popupBody}>
              <View style={styles.popupHeader}>
                <IconSymbol name="exclamationmark.shield.fill" size={22} color={MatureTones.umber.highlight} />
                <Text style={[styles.popupTitle, { color: surface.ink }]}>Pop-up Blocked</Text>
              </View>
              <Text style={[styles.popupText, { color: surface.inkMuted }]}>
                The website <Text style={{ fontWeight: '800', color: surface.ink }}>{popupRequest?.origin}</Text> is trying to open a new tab.
              </Text>
              <View style={[styles.urlBox, { backgroundColor: surface.blockRecessed, borderColor: surface.border }]}>
                <Text style={[styles.urlText, { color: surface.inkMuted }]} numberOfLines={1}>{popupRequest?.url}</Text>
              </View>
              <TouchableOpacity style={styles.popupBlockAll} onPress={() => handleBlockDomain(popupRequest!.origin)}>
                <Text style={[styles.popupBlockAllText, { color: MatureTones.crimson.highlight }]}>
                  Always Block for this Site
                </Text>
              </TouchableOpacity>
            </View>

            <View style={[styles.popupActionsBand, { borderTopColor: surface.borderStrong }]}>
              <TouchableOpacity
                style={[styles.popupBtnCell, { borderRightWidth: 1.5, borderRightColor: surface.borderStrong, backgroundColor: surface.blockRecessed }]}
                onPress={() => setPopupRequest(null)}>
                <Text style={[styles.popupBtnText, { color: surface.ink }]}>Deny</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.popupBtnCell, { backgroundColor: MatureTones.mineral.base }]}
                onPress={() => { createTab(popupRequest!.url); setPopupRequest(null); }}>
                <Text style={[styles.popupBtnText, { color: MatureTones.mineral.text }]}>Allow Once</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ─── Flush Soft-Brutalist Footer Controls ─── */}
      <View style={[styles.footer, { backgroundColor: surface.deckBlock, borderTopColor: surface.borderStrong }]}>
        <TouchableOpacity
          disabled={!activeTab.canGoBack}
          onPress={() => webViewRefs.current[activeTabId]?.goBack()}
          style={[styles.footerCell, { borderRightColor: surface.borderStrong }, !activeTab.canGoBack && { opacity: 0.35 }]}>
          <IconSymbol name="chevron.left" size={20} color={surface.ink} />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setShowTabManager(true)}
          style={[styles.footerCell, { borderRightColor: surface.borderStrong }]}>
          <View style={[styles.tabCountBox, { borderColor: surface.ink }]}>
            <Text style={[styles.tabCountText, { color: surface.ink }]}>{tabs.length}</Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => updateTab(activeTabId, { url: '' })}
          style={[styles.footerCell, { borderRightColor: surface.borderStrong, backgroundColor: MatureTones.mineral.base }]}>
          <IconSymbol name="house.fill" size={19} color={MatureTones.mineral.highlight} />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => webViewRefs.current[activeTabId]?.reload()}
          style={[styles.footerCell, { borderRightColor: surface.borderStrong }]}>
          <IconSymbol name="arrow.clockwise" size={19} color={surface.ink} />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => webViewRefs.current[activeTabId]?.goForward()}
          disabled={!activeTab.canGoForward}
          style={[styles.footerCellLast, !activeTab.canGoForward && { opacity: 0.35 }]}>
          <IconSymbol name="chevron.right" size={20} color={surface.ink} />
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerWrap: {
    paddingHorizontal: Spacing.md,
    paddingTop: 6,
    paddingBottom: 8,
  },
  brutalHeaderBox: {
    flexDirection: 'row',
    alignItems: 'stretch',
    height: 46,
    borderRadius: 14,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 2, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
  },
  headerActionCell: {
    width: 44,
    borderRightWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerActionCellRight: {
    width: 44,
    borderLeftWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  urlBarCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    gap: 8,
  },
  urlInput: { flex: 1, fontSize: 13, height: '100%', fontWeight: '600' },
  progressBarContainer: { height: 2.5, width: '100%', position: 'absolute', top: 0 },
  progressBar: { height: '100%' },

  // ─── Speed Dial Home ───
  homeContent: { flex: 1, padding: Spacing.md, gap: 18 },
  heroCard: {
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 3, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 4,
  },
  heroTopBand: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  heroTextContainer: {
    flex: 1,
    paddingHorizontal: 16,
    paddingVertical: 16,
    justifyContent: 'center',
    gap: 4,
  },
  homeTitle: { fontSize: 22, fontWeight: '900', letterSpacing: -0.4 },
  heroSubtitle: { fontSize: 11.5, fontWeight: '700' },
  heroShieldCell: {
    width: 76,
    borderLeftWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickActionsBand: {
    flexDirection: 'row',
    borderTopWidth: 1.5,
  },
  quickActionCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 12,
  },
  quickActionLabel: {
    fontSize: 12,
    fontWeight: '800',
  },
  sectionTitle: { fontSize: 10, fontWeight: '900', letterSpacing: 1.2, marginBottom: 12 },
  bookmarkSection: { flex: 1 },
  bookmarkRow: { justifyContent: 'flex-start', gap: (SCREEN_WIDTH - Spacing.md * 2 - 64 * 4) / 3, marginBottom: 16 },
  bookmarkItem: { width: 64, alignItems: 'center', gap: 6 },
  bookmarkIconContainer: {
    width: 60,
    height: 60,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  bookmarkInitial: { fontSize: 22, fontWeight: '900' },
  bookmarkTitle: { fontSize: 11, fontWeight: '700', textAlign: 'center' },

  // ─── Web Fallback ───
  webFallbackWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: Spacing.xl },
  webFallbackCard: {
    maxWidth: 440,
    width: '100%',
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 3, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 4,
  },
  webFallbackBody: { padding: Spacing.xl, alignItems: 'center', gap: 10 },
  webFallbackTitle: { fontSize: 18, fontWeight: '900', textAlign: 'center' },
  webFallbackUrl: { fontSize: 12.5, textAlign: 'center', lineHeight: 18 },
  webFallbackFooter: { flexDirection: 'row', borderTopWidth: 1.5 },
  webFallbackBtn: { flex: 1, height: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  webFallbackBtnText: { fontSize: 13, fontWeight: '800' },

  // ─── Flush Footer ───
  footer: {
    flexDirection: 'row',
    alignItems: 'stretch',
    height: 54,
    borderTopWidth: 1.5,
  },
  footerCell: {
    flex: 1,
    borderRightWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerCellLast: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabCountBox: { width: 20, height: 20, borderWidth: 1.5, borderRadius: 4, justifyContent: 'center', alignItems: 'center' },
  tabCountText: { fontSize: 10, fontWeight: '900' },

  // ─── Tab Manager Modal ───
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(10, 8, 14, 0.72)' },
  tabManagerOverlay: { flex: 1, justifyContent: 'flex-end' },
  tabManagerContainer: {
    height: SCREEN_HEIGHT * 0.84,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1.5,
    borderBottomWidth: 0,
    overflow: 'hidden',
  },
  tabManagerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: 14,
    borderBottomWidth: 1.5,
  },
  tabManagerTitle: { fontSize: 18, fontWeight: '900' },
  tabGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, padding: Spacing.lg, paddingBottom: 40 },
  tabCard: {
    width: (SCREEN_WIDTH - Spacing.lg * 2 - 14) / 2,
    height: 200,
    borderRadius: 14,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 2, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
  },
  tabCardHeader: {
    height: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    borderBottomWidth: 1.5,
  },
  tabCardTitle: { fontSize: 11.5, fontWeight: '800', flex: 1, marginRight: 6 },
  tabCardPreview: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 12 },
  tabCardUrl: { fontSize: 10, marginTop: 8, textAlign: 'center', fontWeight: '600' },
  newTabCard: {
    width: (SCREEN_WIDTH - Spacing.lg * 2 - 14) / 2,
    height: 200,
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  newTabText: { fontSize: 13, fontWeight: '800' },

  // ─── Pop-up Modal ───
  popupOverlay: { flex: 1, backgroundColor: 'rgba(10, 8, 14, 0.72)', justifyContent: 'center', alignItems: 'center', padding: Spacing.xl },
  popupDialog: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 3, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 5,
  },
  popupBody: { padding: Spacing.lg, gap: 10 },
  popupHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  popupTitle: { fontSize: 18, fontWeight: '900' },
  popupText: { fontSize: 13.5, lineHeight: 19 },
  urlBox: { padding: 10, borderRadius: 8, borderWidth: 1 },
  urlText: { fontSize: 11.5, fontWeight: '600' },
  popupBlockAll: { alignSelf: 'flex-start', paddingTop: 2 },
  popupBlockAllText: { fontSize: 12, fontWeight: '800', textDecorationLine: 'underline' },
  popupActionsBand: { flexDirection: 'row', borderTopWidth: 1.5 },
  popupBtnCell: { flex: 1, height: 46, justifyContent: 'center', alignItems: 'center' },
  popupBtnText: { fontSize: 14, fontWeight: '800' },
});
