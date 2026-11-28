import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ConfirmModal } from '@/components/ui/confirm-modal';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { Bento, getMatureTone, MatureTone, MatureTones, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { api } from '@/services/api';
import { useAuth } from '@/store/AuthContext';
import { useSocket } from '@/store/SocketContext';
import { useToast } from '@/store/ToastContext';

const timeAgo = (date: string) => {
  const now = new Date();
  const d = new Date(date);
  const diffMin = Math.floor((now.getTime() - d.getTime()) / 60000);

  if (now.toDateString() === d.toDateString()) {
    if (diffMin < 1) return 'Just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  return d.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: d.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  });
};

export default function SocialScreen() {
  const { isAuthenticated, user: currentUser } = useAuth();
  const colorScheme = useColorScheme();
  const isDark = (colorScheme ?? 'dark') === 'dark';
  const surface = isDark ? Bento.dark : Bento.light;
  const router = useRouter();
  const { showToast } = useToast();
  const { socket } = useSocket();
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());

  const toggleGroup = (groupId: string) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  const [friends, setFriends] = useState<any[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [sentRequests, setSentRequests] = useState<any[]>([]);
  const [feed, setFeed] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<'activity' | 'friends' | 'requests'>('activity');
  const [requestsTab, setRequestsTab] = useState<'received' | 'sent'>('received');
  const [isInviteModalVisible, setIsInviteModalVisible] = useState(false);
  const [seenFriendIds, setSeenFriendIds] = useState<Set<string>>(new Set());
  const [isConfirmVisible, setIsConfirmVisible] = useState(false);
  const [confirmConfig, setConfirmConfig] = useState<{ title: string; message: string; onConfirm: () => void } | null>(
    null
  );

  useEffect(() => {
    AsyncStorage.getItem('seen_friend_ids')
      .then((stored) => {
        if (stored) setSeenFriendIds(new Set(JSON.parse(stored)));
      })
      .catch(() => {});
  }, []);

  const markFriendAsSeen = async (friendId: string) => {
    if (seenFriendIds.has(friendId)) return;
    const next = new Set(seenFriendIds).add(friendId);
    setSeenFriendIds(next);
    try {
      await AsyncStorage.setItem('seen_friend_ids', JSON.stringify(Array.from(next)));
    } catch {}
  };

  const loadData = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const [friendsData, requestsData, sentRequestsData, feedData] = await Promise.all([
        api.getFriends(),
        api.getFriendRequests(),
        api.getSentFriendRequests(),
        api.getFeed().catch(() => ({ feed: [] })),
      ]);
      setFriends(friendsData);
      setRequests(requestsData);
      setSentRequests(sentRequestsData);
      setFeed(feedData.feed || []);
    } catch (error) {
      console.log('Error:', error);
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  useEffect(() => {
    if (socket && isAuthenticated) {
      const refreshSignals = [
        'progress_update',
        'review_update',
        'collection_update',
        'recommendation_update',
        'friend_request_received',
        'friend_request_accepted',
        'user_updated',
      ];
      const handleUpdate = () => loadData();
      refreshSignals.forEach((s) => socket.on(s, handleUpdate));
      return () => {
        refreshSignals.forEach((s) => socket.off(s, handleUpdate));
      };
    }
  }, [socket, isAuthenticated, loadData]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const searchUsers = async () => {
    if (searchQuery.length < 2) return;
    try {
      const data = await api.searchUsers(searchQuery);
      setSearchResults(data);
    } catch (error) {
      console.log('Search error:', error);
    }
  };

  const sendRequest = async (userId: string) => {
    try {
      await api.sendFriendRequest(userId);
      showToast({ message: 'Friend request sent!', type: 'success' });
      setSearchResults((prev) => prev.filter((u) => u._id !== userId));
    } catch (error: any) {
      showToast({ message: error.message, type: 'error' });
    }
  };

  const respondToRequest = async (requestId: string, action: 'accept' | 'decline') => {
    try {
      await api.respondToFriendRequest(requestId, action);
      showToast({
        message: action === 'accept' ? 'Friend added!' : 'Request declined',
        type: action === 'accept' ? 'success' : 'info',
      });
      await loadData();
    } catch (error: any) {
      showToast({ message: error.message, type: 'error' });
    }
  };

  const cancelRequest = async (requestId: string) => {
    try {
      await api.cancelFriendRequest(requestId);
      showToast({ message: 'Request cancelled', type: 'info' });
      await loadData();
    } catch (error: any) {
      showToast({ message: error.message, type: 'error' });
    }
  };

  const showConfirm = (title: string, message: string, onConfirm: () => void) => {
    setConfirmConfig({ title, message, onConfirm });
    setIsConfirmVisible(true);
  };

  const removeFriend = async (friendId: string, username: string) => {
    try {
      await api.removeFriend(friendId);
      showToast({ message: `${username} removed from friends`, type: 'info' });
      await loadData();
    } catch (error: any) {
      showToast({ message: error.message, type: 'error' });
    }
  };

  if (!isAuthenticated) {
    return (
      <SafeAreaView edges={['top', 'left', 'right']} style={[styles.container, { backgroundColor: surface.canvas }]}>
        <View style={styles.unauthCenter}>
          <View style={[styles.brutalCard, { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab, padding: 26, alignItems: 'center', gap: 10 }]}>
            <IconSymbol name="person.2.fill" size={38} color={MatureTones.mineral.highlight} />
            <Text style={[styles.emptyTitle, { color: surface.ink }]}>Social Feed</Text>
            <Text style={[styles.emptyText, { color: surface.inkMuted }]}>
              Sign in to connect with friends and see live reading updates.
            </Text>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const newFriendsCount = friends.filter((f) => !seenFriendIds.has(f._id)).length;

  const tabs = [
    { key: 'activity' as const, label: 'Activity', count: null, icon: 'flame.fill', tone: MatureTones.mineral },
    { key: 'friends' as const, label: 'Friends', count: newFriendsCount > 0 ? newFriendsCount : null, icon: 'person.2.fill', tone: MatureTones.plum },
    { key: 'requests' as const, label: 'Requests', count: requests.length > 0 ? requests.length : null, icon: 'envelope.fill', tone: MatureTones.umber },
  ];

  const ACTIVITY_TONES = {
    review: { tone: MatureTones.plum, icon: 'star.fill' as const, label: 'REVIEW' },
    recommendation: { tone: MatureTones.umber, icon: 'sparkles' as const, label: 'RECOMMENDED' },
    grouped_progress: { tone: MatureTones.slate, icon: 'list.bullet' as const, label: 'BULK UPDATE' },
    collection_update: { tone: MatureTones.terracotta, icon: 'folder.fill' as const, label: 'COLLECTION' },
  } as const;

  const ActivityHeaderRow = ({
    item,
    tone,
    badgeLabel,
    subtitle,
  }: {
    item: any;
    tone: MatureTone;
    badgeLabel?: string;
    subtitle?: string;
  }) => (
    <TouchableOpacity
      style={[styles.actHeaderCell, { borderBottomColor: surface.border }]}
      onPress={() => item.user?._id && router.push(`/user/${item.user._id}` as any)}
      activeOpacity={0.8}>
      {item.user?.avatar ? (
        <Image source={{ uri: api.resolveImageUrl(item.user.avatar) }} style={styles.feedAvatar} contentFit="cover" />
      ) : (
        <View style={[styles.feedAvatar, { backgroundColor: tone.base, borderColor: tone.highlight, borderWidth: 1.5 }]}>
          <Text style={[styles.feedAvatarText, { color: tone.text }]}>
            {item.user?.username?.[0]?.toUpperCase()}
          </Text>
        </View>
      )}
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text style={[styles.actUsername, { color: surface.ink }]}>{item.user?.username}</Text>
          {item.user?._id === currentUser?._id && (
            <View style={[styles.meTag, { backgroundColor: tone.base, borderColor: surface.border }]}>
              <Text style={[styles.meTagText, { color: tone.text }]}>YOU</Text>
            </View>
          )}
        </View>
        {subtitle ? (
          <Text style={[styles.actSubline, { color: surface.inkMuted }]}>{subtitle}</Text>
        ) : badgeLabel ? (
          <View style={[styles.actTypeTag, { backgroundColor: tone.base }]}>
            <Text style={[styles.actTypeLabel, { color: tone.highlight }]}>{badgeLabel}</Text>
          </View>
        ) : null}
      </View>
      <Text style={[styles.actTime, { color: surface.inkDim }]}>{timeAgo(item.timestamp)}</Text>
    </TouchableOpacity>
  );

  const renderReviewItem = (item: any) => {
    const cfg = ACTIVITY_TONES.review;
    const isEpisodic = item.story?.type === 'Anime' || item.story?.type === 'Series';
    return (
      <View
        key={item.id}
        style={[styles.brutalCard, { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab }]}>
        <ActivityHeaderRow item={item} tone={cfg.tone} badgeLabel={cfg.label} />
        <TouchableOpacity
          activeOpacity={0.88}
          onPress={() => item.story && router.push(`/story/${item.story._id}` as any)}
          style={styles.splitStoryBody}>
          <View style={[styles.splitPosterCell, { backgroundColor: surface.blockRecessed, borderRightColor: surface.border }]}>
            {item.story?.coverImage ? (
              <Image source={{ uri: api.resolveImageUrl(item.story.coverImage) }} style={StyleSheet.absoluteFill} contentFit="cover" />
            ) : (
              <IconSymbol name="book.fill" size={22} color={surface.inkDim} />
            )}
          </View>
          <View style={styles.splitInfoCell}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ fontSize: 13, color: '#ffc64d', fontWeight: '900' }}>
                {'★'.repeat(item.rating)}{'☆'.repeat(Math.max(0, 5 - item.rating))} ({item.rating}/5)
              </Text>
              {(item.currentChapter > 0 || item.status === 'Completed') && (
                <Text style={[styles.miniMetaTag, { color: cfg.tone.text, backgroundColor: cfg.tone.base }]}>
                  {item.status === 'Completed' ? 'DONE' : isEpisodic ? `S${item.currentSeason || 1} E${item.currentChapter}` : `CH.${item.currentChapter}`}
                </Text>
              )}
            </View>
            <Text style={[styles.storyCardTitle, { color: surface.ink }]} numberOfLines={1}>
              {item.story?.title || 'Unknown'}
            </Text>
            {item.text ? (
              <Text style={[styles.quoteText, { color: surface.inkMuted }]} numberOfLines={3}>
                "{item.text}"
              </Text>
            ) : null}
          </View>
        </TouchableOpacity>
      </View>
    );
  };

  const renderProgressItem = (item: any) => {
    const sTone = getMatureTone(item.status);
    const isEpisodic = item.story?.type === 'Anime' || item.story?.type === 'Series';
    const actionVerb =
      item.status === 'Completed'
        ? isEpisodic ? 'finished watching' : 'finished reading'
        : item.status === 'Reading'
        ? isEpisodic ? 'is now watching' : 'is now reading'
        : item.status === 'Plan to Read'
        ? isEpisodic ? 'added to watchlist' : 'added to list'
        : item.status === 'On Hold'
        ? 'put on hold'
        : 'dropped';

    const totalCh = item.story?.totalChapters;
    const curCh = item.currentChapter || 0;
    const pct = totalCh ? Math.min(Math.round((curCh / totalCh) * 100), 100) : 0;

    return (
      <View
        key={item.id}
        style={[styles.brutalCard, { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab }]}>
        <ActivityHeaderRow item={item} tone={sTone} subtitle={actionVerb} />
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => item.story && router.push(`/story/${item.story._id}` as any)}
          style={styles.progressStoryRow}>
          <View style={[styles.progressCoverBox, { backgroundColor: surface.blockRecessed, borderColor: surface.border }]}>
            {item.story?.coverImage ? (
              <Image source={{ uri: api.resolveImageUrl(item.story.coverImage) }} style={StyleSheet.absoluteFill} contentFit="cover" />
            ) : (
              <IconSymbol name="book.fill" size={18} color={surface.inkDim} />
            )}
          </View>
          <View style={styles.progressInfo}>
            <Text style={[styles.storyCardTitle, { color: surface.ink }]} numberOfLines={1}>
              {item.story?.title || 'Unknown'}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={[styles.statusChip, { backgroundColor: sTone.base, borderColor: surface.border }]}>
                <Text style={[styles.statusChipText, { color: sTone.text }]}>{item.status}</Text>
              </View>
              {curCh > 0 && (
                <Text style={[styles.chText, { color: surface.inkMuted }]}>
                  {isEpisodic ? `S${item.currentSeason || 1} E${curCh}` : `Ch. ${curCh}`}
                  {totalCh ? ` / ${totalCh}` : ''}
                </Text>
              )}
            </View>
            {totalCh ? (
              <View style={[styles.progressTrack, { backgroundColor: surface.blockRecessed }]}>
                <View style={[styles.progressFill, { width: `${pct}%` as any, backgroundColor: sTone.highlight }]} />
              </View>
            ) : null}
          </View>
          <IconSymbol name="chevron.right" size={14} color={surface.inkMuted} />
        </TouchableOpacity>
      </View>
    );
  };

  const renderRecommendationItem = (item: any) => {
    const cfg = ACTIVITY_TONES.recommendation;
    return (
      <View
        key={item.id}
        style={[styles.brutalCard, { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab }]}>
        <ActivityHeaderRow item={item} tone={cfg.tone} badgeLabel={cfg.label} />
        <TouchableOpacity
          activeOpacity={0.88}
          onPress={() => item.story && router.push(`/story/${item.story._id}` as any)}
          style={styles.splitStoryBody}>
          <View style={[styles.splitPosterCell, { backgroundColor: surface.blockRecessed, borderRightColor: surface.border }]}>
            {item.story?.coverImage ? (
              <Image source={{ uri: api.resolveImageUrl(item.story.coverImage) }} style={StyleSheet.absoluteFill} contentFit="cover" />
            ) : (
              <IconSymbol name="book.fill" size={22} color={surface.inkDim} />
            )}
          </View>
          <View style={styles.splitInfoCell}>
            <View style={[styles.actTypeTag, { backgroundColor: cfg.tone.base, alignSelf: 'flex-start' }]}>
              <Text style={[styles.actTypeLabel, { color: cfg.tone.highlight }]}>MUST READ</Text>
            </View>
            <Text style={[styles.storyCardTitle, { color: surface.ink }]} numberOfLines={2}>
              {item.story?.title || 'Unknown'}
            </Text>
            {item.message ? (
              <Text style={[styles.quoteText, { color: surface.inkMuted }]} numberOfLines={3}>
                "{item.message}"
              </Text>
            ) : null}
          </View>
        </TouchableOpacity>
      </View>
    );
  };

  const renderGroupedProgressItem = (item: any) => {
    const cfg = ACTIVITY_TONES.grouped_progress;
    return (
      <View
        key={item.id}
        style={[styles.brutalCard, { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab }]}>
        <ActivityHeaderRow item={item} tone={cfg.tone} badgeLabel={`${item.itemsCount} TITLES UPDATED`} />
        <View style={styles.groupGrid}>
          {(item.stories || []).slice(0, expandedGroups.has(item.id) ? undefined : 4).map((subItem: any, idx: number) => {
            const isEpisodic = subItem.story?.type === 'Anime' || subItem.story?.type === 'Series';
            return (
              <TouchableOpacity
                key={idx}
                style={[styles.groupGridCell, { borderColor: surface.border, backgroundColor: surface.blockRecessed }]}
                onPress={() => subItem.story?._id && router.push(`/story/${subItem.story._id}` as any)}
                activeOpacity={0.85}>
                <View style={{ flex: 1 }}>
                  {subItem.story?.coverImage ? (
                    <Image source={{ uri: api.resolveImageUrl(subItem.story.coverImage) }} style={StyleSheet.absoluteFill} contentFit="cover" />
                  ) : (
                    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                      <IconSymbol name="book.fill" size={18} color={surface.inkDim} />
                    </View>
                  )}
                </View>
                <View style={[styles.groupCellFooter, { backgroundColor: surface.blockElevated, borderTopColor: surface.border }]}>
                  <Text style={[styles.groupCellTitle, { color: surface.ink }]} numberOfLines={1}>
                    {subItem.story?.title}
                  </Text>
                  <Text style={[styles.groupCellCh, { color: cfg.tone.highlight }]}>
                    {subItem.status === 'Completed'
                      ? '✓ Done'
                      : isEpisodic
                      ? `S${subItem.currentSeason || 1} E${subItem.currentChapter}`
                      : `Ch.${subItem.currentChapter}`}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
        {item.itemsCount > 4 && (
          <TouchableOpacity
            style={[styles.moreActivityBtn, { borderTopColor: surface.border, backgroundColor: surface.blockElevated }]}
            onPress={() => toggleGroup(item.id)}>
            <Text style={[styles.moreActivityText, { color: cfg.tone.text }]}>
              {expandedGroups.has(item.id) ? 'Show less' : `+ ${item.itemsCount - 4} more updates`}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  const renderCollectionUpdateItem = (item: any) => {
    const cfg = ACTIVITY_TONES.collection_update;
    return (
      <View
        key={item.id}
        style={[styles.brutalCard, { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab }]}>
        <ActivityHeaderRow item={item} tone={cfg.tone} badgeLabel={item.isNew ? 'NEW COLLECTION' : 'COLLECTION'} />
        <TouchableOpacity
          style={styles.progressStoryRow}
          onPress={() => item.collectionId && router.push(`/collection/${item.collectionId}` as any)}
          activeOpacity={0.85}>
          <View style={[styles.collIconTile, { backgroundColor: cfg.tone.base, borderColor: surface.border }]}>
            <IconSymbol name="folder.fill" size={20} color={cfg.tone.highlight} />
          </View>
          <View style={styles.progressInfo}>
            <Text style={[styles.storyCardTitle, { color: surface.ink }]} numberOfLines={1}>
              {item.name || 'A Collection'}
            </Text>
            <Text style={[styles.actSubline, { color: surface.inkMuted }]}>
              {item.isNew ? 'Just created' : 'Updated'} · Tap to view
            </Text>
          </View>
          <IconSymbol name="chevron.right" size={14} color={surface.inkMuted} />
        </TouchableOpacity>
      </View>
    );
  };

  const renderDevLogItem = (item: any) => (
    <TouchableOpacity
      key={item.id}
      style={[styles.brutalCard, { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab }]}
      onPress={() => router.push('/profile/dev-log')}
      activeOpacity={0.88}>
      <View style={[styles.actHeaderCell, { backgroundColor: MatureTones.plum.base, borderBottomColor: surface.border }]}>
        <Text style={[styles.actTypeLabel, { color: MatureTones.plum.text }]}>PATCH NOTES</Text>
        <Text style={[styles.actTime, { color: surface.inkMuted, marginLeft: 'auto' }]}>{timeAgo(item.timestamp)}</Text>
      </View>
      <View style={{ padding: 14, gap: 6 }}>
        <Text style={[styles.storyCardTitle, { color: surface.ink }]} numberOfLines={2}>
          {item.title}
        </Text>
        <Text style={[styles.actSubline, { color: surface.inkMuted }]} numberOfLines={2}>
          {item.content}
        </Text>
      </View>
    </TouchableOpacity>
  );

  const renderDateSeparator = (timestamp: string) => {
    const d = new Date(timestamp);
    const now = new Date();
    const yesterday = new Date();
    yesterday.setDate(now.getDate() - 1);
    let dateLabel =
      d.toDateString() === now.toDateString()
        ? 'Today'
        : d.toDateString() === yesterday.toDateString()
        ? 'Yesterday'
        : d.toLocaleDateString([], { month: 'long', day: 'numeric' });

    return (
      <View key={`sep-${timestamp}`} style={styles.dateSeparator}>
        <Text style={[styles.dateSeparatorLabel, { color: surface.inkDim }]}>{dateLabel.toUpperCase()}</Text>
        <View style={[styles.dateSeparatorLine, { backgroundColor: surface.border }]} />
      </View>
    );
  };

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.container, { backgroundColor: surface.canvas }]}>
      {/* ──── SOFT-BRUTALIST SOCIAL HEADER BOX ──── */}
      <View style={styles.headerOuterWrapper}>
        <View
          style={[
            styles.brutalHeaderBox,
            { backgroundColor: surface.deckSurface, borderColor: surface.border, shadowColor: surface.cardSlab },
          ]}>
          <View style={[styles.brutalHeaderBand, { borderBottomColor: surface.border }]}>
            <View style={[styles.headerTitleCell, { borderRightColor: surface.border }]}>
              <Text style={[styles.pageTitle, { color: surface.ink }]}>Social</Text>
              <View style={[styles.countTag, { backgroundColor: MatureTones.mineral.base, borderColor: surface.border }]}>
                <Text style={[styles.countTagText, { color: MatureTones.mineral.text }]}>
                  {friends.length} {friends.length === 1 ? 'FRIEND' : 'FRIENDS'}
                </Text>
              </View>
            </View>
            <TouchableOpacity
              style={[styles.inviteCell, { backgroundColor: MatureTones.mineral.highlight }]}
              onPress={() => setIsInviteModalVisible(true)}>
              <IconSymbol name="person.badge.plus" size={16} color="#141218" />
              <Text style={styles.inviteCellText}>Add</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.tabsBand}>
            {tabs.map((tab, idx) => {
              const isActive = activeTab === tab.key;
              const activeTextColor = tab.tone.highlight === '#ffc64d' ? '#141218' : '#fff5ff';
              return (
                <TouchableOpacity
                  key={tab.key}
                  style={[
                    styles.tabCell,
                    idx < 2 && { borderRightWidth: 1.5, borderRightColor: surface.border },
                    isActive ? { backgroundColor: tab.tone.highlight } : { backgroundColor: surface.deckSurface },
                  ]}
                  onPress={() => setActiveTab(tab.key)}
                  activeOpacity={0.85}>
                  <IconSymbol name={tab.icon as any} size={14} color={isActive ? activeTextColor : surface.inkMuted} />
                  <Text style={[styles.tabLabel, { color: isActive ? activeTextColor : surface.inkMuted }]}>
                    {tab.label}
                  </Text>
                  {tab.count !== null && (
                    <View style={[styles.tabCounter, { backgroundColor: isActive ? '#141218' : tab.tone.highlight }]}>
                      <Text style={styles.tabCounterText}>{tab.count}</Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </View>

      {isLoading ? (
        <ActivityIndicator size="large" color={MatureTones.mineral.highlight} style={{ marginTop: 40 }} />
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={MatureTones.mineral.highlight} />}
          contentContainerStyle={styles.content}>

          {/* === ACTIVITY TAB === */}
          {activeTab === 'activity' && (
            feed.length === 0 ? (
              <View style={[styles.brutalCard, { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab, padding: 28, alignItems: 'center', gap: 10 }]}>
                <IconSymbol name="flame.fill" size={32} color={MatureTones.mineral.highlight} />
                <Text style={[styles.emptyTitle, { color: surface.ink }]}>Your feed is quiet</Text>
                <Text style={[styles.emptyText, { color: surface.inkMuted }]}>
                  Add friends to see their reading progress, reviews and recommendations here.
                </Text>
              </View>
            ) : (
              (() => {
                let lastDateString = '';
                return feed.map((item) => {
                  const currentDateString = new Date(item.timestamp).toDateString();
                  const showSeparator = currentDateString !== lastDateString;
                  lastDateString = currentDateString;
                  return (
                    <View key={item.id} style={{ gap: 10 }}>
                      {showSeparator && renderDateSeparator(item.timestamp)}
                      {item.type === 'review' && renderReviewItem(item)}
                      {item.type === 'progress' && renderProgressItem(item)}
                      {item.type === 'recommendation' && renderRecommendationItem(item)}
                      {item.type === 'grouped_progress' && renderGroupedProgressItem(item)}
                      {item.type === 'collection_update' && renderCollectionUpdateItem(item)}
                      {item.type === 'dev_log' && renderDevLogItem(item)}
                    </View>
                  );
                });
              })()
            )
          )}

          {/* === FRIENDS TAB === */}
          {activeTab === 'friends' && (
            friends.length === 0 ? (
              <View style={[styles.brutalCard, { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab, padding: 28, alignItems: 'center', gap: 10 }]}>
                <IconSymbol name="person.2.fill" size={34} color={MatureTones.plum.highlight} />
                <Text style={[styles.emptyTitle, { color: surface.ink }]}>No friends yet</Text>
                <Text style={[styles.emptyText, { color: surface.inkMuted }]}>Search for users to send friend requests.</Text>
                <TouchableOpacity
                  style={[styles.emptyBtn, { backgroundColor: MatureTones.plum.highlight }]}
                  onPress={() => setIsInviteModalVisible(true)}>
                  <Text style={styles.emptyBtnText}>Invite Friends</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={[styles.brutalCard, { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab }]}>
                {friends.map((friend, idx) => {
                  const isNew = !seenFriendIds.has(friend._id);
                  return (
                    <TouchableOpacity
                      key={friend._id}
                      style={[
                        styles.userRowCell,
                        idx < friends.length - 1 && { borderBottomWidth: 1.5, borderBottomColor: surface.border },
                      ]}
                      onPress={() => {
                        markFriendAsSeen(friend._id);
                        router.push(`/user/${friend._id}` as any);
                      }}
                      activeOpacity={0.8}>
                      {friend.avatar ? (
                        <Image source={{ uri: api.resolveImageUrl(friend.avatar) }} style={styles.avatar} contentFit="cover" />
                      ) : (
                        <View style={[styles.avatar, { backgroundColor: MatureTones.plum.base, borderColor: surface.border, borderWidth: 1.5 }]}>
                          <Text style={[styles.avatarText, { color: MatureTones.plum.text }]}>
                            {friend.username?.[0]?.toUpperCase()}
                          </Text>
                        </View>
                      )}
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text style={[styles.userName, { color: surface.ink }]}>{friend.username}</Text>
                          {isNew && (
                            <View style={[styles.meTag, { backgroundColor: MatureTones.plum.highlight }]}>
                              <Text style={[styles.meTagText, { color: '#fff5ff' }]}>NEW</Text>
                            </View>
                          )}
                        </View>
                        <Text style={[styles.userBio, { color: surface.inkMuted }]} numberOfLines={1}>
                          {friend.bio || 'No bio'}
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={[styles.removeMiniBtn, { backgroundColor: surface.blockRecessed, borderColor: surface.border }]}
                        onPress={() => showConfirm('Remove Friend', `Are you sure you want to remove ${friend.username}?`, () => removeFriend(friend._id, friend.username))}>
                        <IconSymbol name="person.badge.minus" size={14} color={surface.inkMuted} />
                      </TouchableOpacity>
                      <IconSymbol name="chevron.right" size={15} color={surface.inkMuted} />
                    </TouchableOpacity>
                  );
                })}
              </View>
            )
          )}

          {/* === REQUESTS TAB === */}
          {activeTab === 'requests' && (
            <>
              <View style={[styles.brutalCard, { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab }]}>
                <View style={styles.segmentedRow}>
                  <TouchableOpacity
                    style={[
                      styles.segmentCell,
                      { borderRightWidth: 1.5, borderRightColor: surface.border },
                      requestsTab === 'received' && { backgroundColor: MatureTones.umber.highlight },
                    ]}
                    onPress={() => setRequestsTab('received')}>
                    <Text style={[styles.segmentText, { color: requestsTab === 'received' ? '#141218' : surface.inkMuted }]}>
                      Received {requests.length > 0 ? `(${requests.length})` : ''}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.segmentCell,
                      requestsTab === 'sent' && { backgroundColor: MatureTones.umber.highlight },
                    ]}
                    onPress={() => setRequestsTab('sent')}>
                    <Text style={[styles.segmentText, { color: requestsTab === 'sent' ? '#141218' : surface.inkMuted }]}>
                      Sent {sentRequests.length > 0 ? `(${sentRequests.length})` : ''}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {requestsTab === 'received' ? (
                requests.length === 0 ? (
                  <View style={[styles.brutalCard, { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab, padding: 26, alignItems: 'center', gap: 8 }]}>
                    <IconSymbol name="envelope.fill" size={30} color={surface.inkDim} />
                    <Text style={[styles.emptyTitle, { color: surface.ink }]}>No pending requests</Text>
                  </View>
                ) : (
                  <View style={[styles.brutalCard, { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab }]}>
                    {requests.map((request, idx) => (
                      <View
                        key={request._id}
                        style={[
                          styles.userRowCell,
                          idx < requests.length - 1 && { borderBottomWidth: 1.5, borderBottomColor: surface.border },
                        ]}>
                        {request.from.avatar ? (
                          <Image source={{ uri: api.resolveImageUrl(request.from.avatar) }} style={styles.avatar} contentFit="cover" />
                        ) : (
                          <View style={[styles.avatar, { backgroundColor: MatureTones.umber.base, borderColor: surface.border, borderWidth: 1.5 }]}>
                            <Text style={[styles.avatarText, { color: MatureTones.umber.text }]}>
                              {request.from.username?.[0]?.toUpperCase()}
                            </Text>
                          </View>
                        )}
                        <View style={{ flex: 1, gap: 6 }}>
                          <Text style={[styles.userName, { color: surface.ink }]}>{request.from.username}</Text>
                          <View style={{ flexDirection: 'row', gap: 8 }}>
                            <TouchableOpacity
                              style={[styles.reqActionBtn, { backgroundColor: MatureTones.mineral.highlight }]}
                              onPress={() => respondToRequest(request._id, 'accept')}>
                              <Text style={styles.reqActionDarkText}>Accept</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={[styles.reqActionBtn, { backgroundColor: surface.blockRecessed, borderColor: surface.border, borderWidth: 1.5 }]}
                              onPress={() => respondToRequest(request._id, 'decline')}>
                              <Text style={[styles.reqActionLightText, { color: surface.inkMuted }]}>Decline</Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      </View>
                    ))}
                  </View>
                )
              ) : sentRequests.length === 0 ? (
                <View style={[styles.brutalCard, { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab, padding: 26, alignItems: 'center', gap: 8 }]}>
                  <IconSymbol name="paperplane.fill" size={30} color={surface.inkDim} />
                  <Text style={[styles.emptyTitle, { color: surface.ink }]}>No sent requests</Text>
                </View>
              ) : (
                <View style={[styles.brutalCard, { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab }]}>
                  {sentRequests.map((request, idx) => (
                    <View
                      key={request._id}
                      style={[
                        styles.userRowCell,
                        idx < sentRequests.length - 1 && { borderBottomWidth: 1.5, borderBottomColor: surface.border },
                      ]}>
                      {request.to.avatar ? (
                        <Image source={{ uri: api.resolveImageUrl(request.to.avatar) }} style={styles.avatar} contentFit="cover" />
                      ) : (
                        <View style={[styles.avatar, { backgroundColor: MatureTones.plum.base, borderColor: surface.border, borderWidth: 1.5 }]}>
                          <Text style={[styles.avatarText, { color: MatureTones.plum.text }]}>
                            {request.to.username?.[0]?.toUpperCase()}
                          </Text>
                        </View>
                      )}
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.userName, { color: surface.ink }]}>{request.to.username}</Text>
                        <Text style={[styles.userBio, { color: surface.inkMuted }]}>Pending Request</Text>
                      </View>
                      <TouchableOpacity
                        style={[styles.reqActionBtn, { backgroundColor: surface.blockRecessed, borderColor: surface.border, borderWidth: 1.5 }]}
                        onPress={() => cancelRequest(request._id)}>
                        <Text style={[styles.reqActionLightText, { color: surface.inkMuted }]}>Cancel</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}
            </>
          )}
        </ScrollView>
      )}

      {/* ──── INVITE / ADD FRIEND MODAL ──── */}
      <Modal
        visible={isInviteModalVisible}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setIsInviteModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.inviteModalCard, { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab }]}>
            <View style={[styles.inviteModalHeader, { borderBottomColor: surface.border, backgroundColor: surface.deckSurface }]}>
              <Text style={[styles.modalTitle, { color: surface.ink }]}>Invite Friends</Text>
              <TouchableOpacity
                onPress={() => {
                  setIsInviteModalVisible(false);
                  setSearchQuery('');
                  setSearchResults([]);
                }}>
                <IconSymbol name="xmark" size={20} color={surface.ink} />
              </TouchableOpacity>
            </View>

            <View style={[styles.inviteSearchWell, { backgroundColor: surface.blockRecessed, borderBottomColor: surface.border }]}>
              <IconSymbol name="magnifyingglass" size={16} color={surface.inkMuted} />
              <TextInput
                style={[styles.inviteSearchInput, { color: surface.ink }]}
                placeholder="Search by username..."
                placeholderTextColor={surface.inkDim}
                value={searchQuery}
                onChangeText={setSearchQuery}
                onSubmitEditing={searchUsers}
                returnKeyType="search"
                autoFocus={true}
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity
                  onPress={() => {
                    setSearchQuery('');
                    setSearchResults([]);
                  }}>
                  <IconSymbol name="xmark" size={14} color={surface.inkMuted} />
                </TouchableOpacity>
              )}
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 14, gap: 10 }}>
              {searchResults.length === 0 && searchQuery.length > 0 && !isLoading && (
                <Text style={[styles.emptyText, { color: surface.inkMuted }]}>No users found.</Text>
              )}
              {searchResults.map((user) => {
                const isFriend = friends.some((f) => f._id === user._id);
                const sentReq = sentRequests.find((r) => r.to._id === user._id);
                const receivedReq = requests.find((r) => r.from._id === user._id);
                return (
                  <View
                    key={user._id}
                    style={[styles.searchResultRow, { backgroundColor: surface.blockElevated, borderColor: surface.border }]}>
                    {user.avatar ? (
                      <Image source={{ uri: api.resolveImageUrl(user.avatar) }} style={styles.avatar} contentFit="cover" />
                    ) : (
                      <View style={[styles.avatar, { backgroundColor: MatureTones.plum.base }]}>
                        <Text style={[styles.avatarText, { color: MatureTones.plum.text }]}>
                          {user.username?.[0]?.toUpperCase()}
                        </Text>
                      </View>
                    )}
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.userName, { color: surface.ink }]}>{user.username}</Text>
                      <Text style={[styles.userBio, { color: surface.inkMuted }]} numberOfLines={1}>
                        {user.bio || 'No bio'}
                      </Text>
                    </View>
                    {isFriend ? (
                      <TouchableOpacity
                        style={[styles.reqActionBtn, { backgroundColor: surface.blockRecessed, borderColor: surface.border, borderWidth: 1.5 }]}
                        onPress={() => showConfirm('Remove Friend', `Remove ${user.username}?`, () => removeFriend(user._id, user.username))}>
                        <IconSymbol name="person.badge.minus" size={14} color={surface.inkMuted} />
                      </TouchableOpacity>
                    ) : sentReq ? (
                      <TouchableOpacity
                        style={[styles.reqActionBtn, { backgroundColor: surface.blockRecessed, borderColor: surface.border, borderWidth: 1.5 }]}
                        onPress={() => cancelRequest(sentReq._id)}>
                        <IconSymbol name="xmark" size={14} color={surface.inkMuted} />
                      </TouchableOpacity>
                    ) : receivedReq ? (
                      <TouchableOpacity
                        style={[styles.reqActionBtn, { backgroundColor: MatureTones.mineral.highlight }]}
                        onPress={() => respondToRequest(receivedReq._id, 'accept')}>
                        <IconSymbol name="checkmark" size={14} color="#141218" />
                      </TouchableOpacity>
                    ) : (
                      <TouchableOpacity
                        style={[styles.reqActionBtn, { backgroundColor: MatureTones.plum.highlight }]}
                        onPress={() => sendRequest(user._id)}>
                        <IconSymbol name="person.badge.plus" size={14} color="#fff5ff" />
                      </TouchableOpacity>
                    )}
                  </View>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <ConfirmModal
        visible={isConfirmVisible}
        title={confirmConfig?.title || ''}
        message={confirmConfig?.message || ''}
        onConfirm={() => {
          setIsConfirmVisible(false);
          confirmConfig?.onConfirm();
        }}
        onCancel={() => setIsConfirmVisible(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  unauthCenter: { flex: 1, justifyContent: 'center', paddingHorizontal: Spacing.lg, maxWidth: 460, width: '100%', alignSelf: 'center' },

  // Header Bento Box
  headerOuterWrapper: {
    maxWidth: 900,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: Spacing.md,
    paddingTop: 8,
    paddingBottom: 6,
  },
  brutalHeaderBox: {
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 3, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 6,
  },
  brutalHeaderBand: { flexDirection: 'row', borderBottomWidth: 1.5, minHeight: 54 },
  headerTitleCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderRightWidth: 1.5,
  },
  pageTitle: { fontSize: 22, fontWeight: '900', letterSpacing: -0.5 },
  countTag: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 7, borderWidth: 1.5 },
  countTagText: { fontSize: 10, fontWeight: '900' },
  inviteCell: { width: 84, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  inviteCellText: { color: '#141218', fontSize: 12, fontWeight: '900' },
  tabsBand: { flexDirection: 'row', height: 42 },
  tabCell: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  tabLabel: { fontSize: 12, fontWeight: '900' },
  tabCounter: { paddingHorizontal: 6, paddingVertical: 1.5, borderRadius: 5 },
  tabCounterText: { color: '#fff5ff', fontSize: 9.5, fontWeight: '900' },

  // Feed Content
  content: {
    maxWidth: 900,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: Spacing.md,
    paddingTop: 8,
    paddingBottom: 100,
    gap: 12,
  },
  brutalCard: {
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 3, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 5,
  },
  actHeaderCell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1.5,
  },
  feedAvatar: {
    width: 36,
    height: 36,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  feedAvatarText: { fontSize: 14, fontWeight: '900' },
  actUsername: { fontSize: 14, fontWeight: '900' },
  meTag: { paddingHorizontal: 6, paddingVertical: 1.5, borderRadius: 4, borderWidth: 1 },
  meTagText: { fontSize: 8.5, fontWeight: '900' },
  actTypeTag: { alignSelf: 'flex-start', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, marginTop: 2 },
  actTypeLabel: { fontSize: 8.5, fontWeight: '900', letterSpacing: 0.5 },
  actSubline: { fontSize: 12, fontWeight: '600' },
  actTime: { fontSize: 11, fontWeight: '700' },

  splitStoryBody: { flexDirection: 'row', minHeight: 112 },
  splitPosterCell: { width: 84, borderRightWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  splitInfoCell: { flex: 1, padding: 12, justifyContent: 'center', gap: 5 },
  miniMetaTag: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, fontSize: 9, fontWeight: '900' },
  storyCardTitle: { fontSize: 15, fontWeight: '900' },
  quoteText: { fontSize: 12, fontStyle: 'italic', lineHeight: 17 },

  progressStoryRow: { flexDirection: 'row', alignItems: 'center', padding: 12, gap: 12 },
  progressCoverBox: { width: 52, height: 72, borderRadius: 8, borderWidth: 1.5, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  collIconTile: { width: 48, height: 48, borderRadius: 10, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  progressInfo: { flex: 1, gap: 4 },
  statusChip: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 5, borderWidth: 1 },
  statusChipText: { fontSize: 9.5, fontWeight: '900' },
  chText: { fontSize: 11.5, fontWeight: '700' },
  progressTrack: { height: 5, borderRadius: 3, overflow: 'hidden', marginTop: 2 },
  progressFill: { height: '100%' },

  // Grouped grid
  groupGrid: { flexDirection: 'row', flexWrap: 'wrap', padding: 10, gap: 8 },
  groupGridCell: { width: '48.5%', height: 150, borderRadius: 10, borderWidth: 1.5, overflow: 'hidden' },
  groupCellFooter: { padding: 7, borderTopWidth: 1.5, gap: 1 },
  groupCellTitle: { fontSize: 11.5, fontWeight: '900' },
  groupCellCh: { fontSize: 10, fontWeight: '800' },
  moreActivityBtn: { paddingVertical: 10, alignItems: 'center', borderTopWidth: 1.5 },
  moreActivityText: { fontSize: 12, fontWeight: '900' },

  dateSeparator: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  dateSeparatorLabel: { fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  dateSeparatorLine: { flex: 1, height: 1.5 },

  // Friends & Requests
  userRowCell: { flexDirection: 'row', alignItems: 'center', padding: 14, gap: 12 },
  avatar: { width: 44, height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 16, fontWeight: '900' },
  userName: { fontSize: 14.5, fontWeight: '900' },
  userBio: { fontSize: 12, fontWeight: '600' },
  removeMiniBtn: { width: 32, height: 32, borderRadius: 8, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },

  segmentedRow: { flexDirection: 'row', height: 42 },
  segmentCell: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  segmentText: { fontSize: 12.5, fontWeight: '900' },
  reqActionBtn: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  reqActionDarkText: { color: '#141218', fontSize: 12, fontWeight: '900' },
  reqActionLightText: { fontSize: 12, fontWeight: '800' },

  emptyTitle: { fontSize: 17, fontWeight: '900' },
  emptyText: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
  emptyBtn: { marginTop: 6, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10 },
  emptyBtnText: { color: '#fff5ff', fontSize: 13, fontWeight: '900' },

  // Invite Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(10, 9, 13, 0.85)', justifyContent: 'center', alignItems: 'center', padding: Spacing.lg },
  inviteModalCard: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '80%',
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 4, height: 5 },
    shadowOpacity: 1,
    shadowRadius: 0,
  },
  inviteModalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, borderBottomWidth: 1.5 },
  modalTitle: { fontSize: 18, fontWeight: '900' },
  inviteSearchWell: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, height: 46, borderBottomWidth: 1.5 },
  inviteSearchInput: { flex: 1, fontSize: 14, fontWeight: '600', height: '100%' },
  searchResultRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 12, borderWidth: 1.5 },
});
