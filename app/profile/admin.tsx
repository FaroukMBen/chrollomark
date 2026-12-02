import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Image } from 'expo-image';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { Bento, MatureTones, MatureTone, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { api } from '@/services/api';
import { useToast } from '@/store/ToastContext';

type Tab = 'feedback' | 'bugs' | 'reports';

const FEEDBACK_STATUSES = ['pending', 'reviewed', 'implemented', 'closed'];
const BUG_STATUSES = ['pending', 'reproduced', 'fixed', 'closed'];
const CONTENT_REPORT_STATUSES = ['pending', 'reviewed', 'resolved', 'dismissed'];
const FEEDBACK_CATEGORIES = ['All', 'General', 'Feature Request', 'UI/UX', 'Performance', 'Other'];

export default function AdminDashboard() {
  const colorScheme = useColorScheme();
  const surface = Bento[colorScheme ?? 'dark'];
  const router = useRouter();
  const { showToast } = useToast();
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<Tab>('feedback');
  const [feedback, setFeedback] = useState<any[]>([]);
  const [bugs, setBugs] = useState<any[]>([]);
  const [contentReports, setContentReports] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [showFilters, setShowFilters] = useState(false);

  // Management State
  const [managementModalVisible, setManagementModalVisible] = useState(false);
  const [selectedReport, setSelectedReport] = useState<any>(null);
  const [newStatus, setNewStatus] = useState('');
  const [adminNotes, setAdminNotes] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);

  // Confirmation Modal state
  const [confirmModal, setConfirmModal] = useState({
    visible: false,
    id: '',
    title: '',
    message: '',
  });

  const loadData = async () => {
    try {
      const [feedbackData, bugsData, reportsData] = await Promise.all([
        api.getAllFeedback(),
        api.getAllBugReports(),
        api.getAdminContentReports().catch(() => []),
      ]);
      setFeedback(feedbackData);
      setBugs(bugsData);
      setContentReports(reportsData || []);
    } catch (error: any) {
      showToast({ message: 'Failed to load reports: ' + error.message, type: 'error' });
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const stats = useMemo(() => {
    const data = activeTab === 'feedback' ? feedback : activeTab === 'bugs' ? bugs : contentReports;
    const completedStatuses =
      activeTab === 'feedback'
        ? ['implemented', 'closed']
        : activeTab === 'bugs'
          ? ['fixed', 'closed']
          : ['resolved', 'dismissed'];
    return {
      total: data.length,
      pending: data.filter(item => (item.status || 'pending') === 'pending').length,
      completed: data.filter(item => completedStatuses.includes(item.status)).length,
    };
  }, [activeTab, feedback, bugs, contentReports]);

  const filteredData = useMemo(() => {
    const data = activeTab === 'feedback' ? feedback : activeTab === 'bugs' ? bugs : contentReports;
    return data.filter((item) => {
      if (statusFilter !== 'All' && (item.status || 'pending') !== statusFilter.toLowerCase()) return false;
      if (activeTab === 'feedback' && categoryFilter !== 'All' && item.category !== categoryFilter) return false;
      if (!searchQuery) return true;
      const query = searchQuery.toLowerCase();
      const contentMatch =
        activeTab === 'feedback'
          ? item.content?.toLowerCase().includes(query)
          : activeTab === 'bugs'
            ? (item.title?.toLowerCase().includes(query) || item.description?.toLowerCase().includes(query))
            : (item.targetLabel?.toLowerCase().includes(query) || item.reason?.toLowerCase().includes(query) || item.details?.toLowerCase().includes(query));
      const userObj = activeTab === 'reports' ? item.reporter : item.user;
      const userMatch = userObj?.username?.toLowerCase().includes(query) || userObj?.email?.toLowerCase().includes(query);
      return contentMatch || userMatch;
    });
  }, [activeTab, feedback, bugs, contentReports, searchQuery, statusFilter, categoryFilter]);

  const openManagement = (report: any) => {
    setSelectedReport(report);
    setNewStatus(report.status || 'pending');
    setAdminNotes(report.adminNotes || '');
    setManagementModalVisible(true);
  };

  const handleUpdate = async () => {
    if (!selectedReport) return;
    setIsUpdating(true);
    try {
      if (activeTab === 'feedback') {
        await api.updateFeedback(selectedReport._id, { status: newStatus, adminNotes });
      } else if (activeTab === 'bugs') {
        await api.updateBugReport(selectedReport._id, { status: newStatus, adminNotes });
      } else {
        await api.updateAdminContentReport(selectedReport._id, newStatus as any);
      }
      showToast({ message: 'Report updated successfully', type: 'success' });
      setManagementModalVisible(false);
      loadData();
    } catch (error: any) {
      showToast({ message: 'Update failed: ' + error.message, type: 'error' });
    } finally {
      setIsUpdating(false);
    }
  };

  const handleDelete = (id: string) => {
    setConfirmModal({
      visible: true,
      id,
      title: 'Delete Report',
      message: 'Are you sure you want to delete this report?',
    });
  };

  const onConfirmDelete = async () => {
    const id = confirmModal.id;
    setConfirmModal(prev => ({ ...prev, visible: false }));
    try {
      if (activeTab === 'feedback') {
        await api.deleteFeedback(id);
      } else if (activeTab === 'bugs') {
        await api.deleteBugReport(id);
      } else {
        await api.deleteAdminContentReport(id);
      }
      showToast({ message: 'Report deleted', type: 'success' });
      loadData();
    } catch (error: any) {
      showToast({ message: 'Delete failed: ' + error.message, type: 'error' });
    }
  };

  const getStatusTone = (status: string): MatureTone => {
    switch (status) {
      case 'pending': return MatureTones.umber;
      case 'reviewed':
      case 'reproduced': return MatureTones.slate;
      case 'implemented':
      case 'resolved':
      case 'fixed': return MatureTones.mineral;
      case 'dismissed':
      case 'closed': return MatureTones.plum;
      default: return MatureTones.slate;
    }
  };

  const clearFilters = () => {
    setSearchQuery('');
    setStatusFilter('All');
    setCategoryFilter('All');
  };

  const renderFeedbackItem = ({ item }: { item: any }) => {
    const sTone = getStatusTone(item.status || 'pending');
    return (
      <View
        style={[
          styles.reportCard,
          {
            backgroundColor: surface.block,
            borderColor: surface.borderStrong,
            shadowColor: surface.cardSlab,
          },
        ]}>
        <View style={[styles.cardHeader, { borderBottomColor: surface.borderStrong }]}>
          <View style={styles.userRow}>
            {item.user?.avatar ? (
              <Image
                source={{ uri: api.resolveImageUrl(item.user.avatar) }}
                style={[styles.avatarImg, { borderColor: surface.borderStrong }]}
                contentFit="cover"
              />
            ) : (
              <View style={[styles.avatar, { backgroundColor: MatureTones.mineral.base, borderColor: surface.borderStrong }]}>
                <Text style={[styles.avatarText, { color: MatureTones.mineral.text }]}>
                  {item.user?.username?.[0]?.toUpperCase() || '?'}
                </Text>
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={[styles.username, { color: surface.ink }]} numberOfLines={1}>
                {item.user?.username || 'User'}
              </Text>
              <Text style={[styles.date, { color: surface.inkMuted }]}>
                {new Date(item.createdAt).toLocaleDateString()}
              </Text>
            </View>
          </View>
          <TouchableOpacity
            onPress={() => openManagement(item)}
            style={[styles.moreCell, { borderLeftColor: surface.borderStrong, backgroundColor: surface.blockRecessed }]}>
            <IconSymbol name="ellipsis" size={18} color={surface.ink} />
          </TouchableOpacity>
        </View>

        <View style={styles.cardBody}>
          <View style={styles.inlineMetaRow}>
            <View style={[styles.statusDot, { backgroundColor: sTone.highlight }]} />
            <Text style={[styles.inlineStatusText, { color: sTone.highlight }]}>
              {(item.status || 'pending').toUpperCase()}
            </Text>
            <Text style={[styles.inlineCategoryText, { color: surface.inkMuted }]}>
              · {(item.category || 'General').toUpperCase()}
            </Text>
          </View>

          <Text style={[styles.content, { color: surface.ink }]}>{item.content}</Text>

          {item.adminNotes ? (
            <View style={[styles.noteContainer, { backgroundColor: surface.blockRecessed, borderLeftColor: MatureTones.mineral.highlight }]}>
              <Text style={[styles.noteLabel, { color: MatureTones.mineral.highlight }]}>ADMIN NOTE</Text>
              <Text style={[styles.noteText, { color: surface.inkMuted }]}>{item.adminNotes}</Text>
            </View>
          ) : null}
        </View>
      </View>
    );
  };

  const renderBugItem = ({ item }: { item: any }) => {
    const sTone = getStatusTone(item.status || 'pending');
    return (
      <View
        style={[
          styles.reportCard,
          {
            backgroundColor: surface.block,
            borderColor: surface.borderStrong,
            shadowColor: surface.cardSlab,
          },
        ]}>
        <View style={[styles.cardHeader, { borderBottomColor: surface.borderStrong }]}>
          <View style={styles.userRow}>
            {item.user?.avatar ? (
              <Image
                source={{ uri: api.resolveImageUrl(item.user.avatar) }}
                style={[styles.avatarImg, { borderColor: surface.borderStrong }]}
                contentFit="cover"
              />
            ) : (
              <View style={[styles.avatar, { backgroundColor: MatureTones.crimson.base, borderColor: surface.borderStrong }]}>
                <Text style={[styles.avatarText, { color: MatureTones.crimson.text }]}>
                  {item.user?.username?.[0]?.toUpperCase() || '?'}
                </Text>
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={[styles.username, { color: surface.ink }]} numberOfLines={1}>
                {item.user?.username || 'User'}
              </Text>
              <Text style={[styles.date, { color: surface.inkMuted }]}>
                {new Date(item.createdAt).toLocaleDateString()}
              </Text>
            </View>
          </View>
          <TouchableOpacity
            onPress={() => openManagement(item)}
            style={[styles.moreCell, { borderLeftColor: surface.borderStrong, backgroundColor: surface.blockRecessed }]}>
            <IconSymbol name="ellipsis" size={18} color={surface.ink} />
          </TouchableOpacity>
        </View>

        <View style={styles.cardBody}>
          <View style={styles.inlineMetaRow}>
            <View style={[styles.statusDot, { backgroundColor: sTone.highlight }]} />
            <Text style={[styles.inlineStatusText, { color: sTone.highlight }]}>
              {(item.status || 'pending').toUpperCase()}
            </Text>
          </View>

          <Text style={[styles.bugTitle, { color: surface.ink }]}>{item.title}</Text>
          <Text style={[styles.content, { color: surface.inkMuted }]}>{item.description}</Text>

          {Array.isArray(item.images) && item.images.length > 0 && (
            <View style={styles.bugImagesRow}>
              {item.images.map((imgPath: string, idx: number) => {
                const resolved = api.resolveImageUrl(imgPath);
                return (
                  <TouchableOpacity
                    key={`${item._id}-img-${idx}`}
                    activeOpacity={0.9}
                    onPress={() => setPreviewImage(resolved)}
                    style={[styles.bugImageThumbWrap, { borderColor: surface.borderStrong, backgroundColor: surface.blockRecessed }]}>
                    <Image source={{ uri: resolved }} style={StyleSheet.absoluteFill} contentFit="cover" />
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {item.deviceInfo && (
            <View style={styles.deviceInlineRow}>
              <IconSymbol name="desktopcomputer" size={12} color={surface.inkDim} />
              <Text style={[styles.deviceText, { color: surface.inkDim }]} numberOfLines={1}>
                {item.deviceInfo}
              </Text>
            </View>
          )}

          {item.adminNotes ? (
            <View style={[styles.noteContainer, { backgroundColor: surface.blockRecessed, borderLeftColor: MatureTones.mineral.highlight }]}>
              <Text style={[styles.noteLabel, { color: MatureTones.mineral.highlight }]}>ADMIN NOTE</Text>
              <Text style={[styles.noteText, { color: surface.inkMuted }]}>{item.adminNotes}</Text>
            </View>
          ) : null}
        </View>
      </View>
    );
  };

  const renderContentReportItem = ({ item }: { item: any }) => {
    const sTone = getStatusTone(item.status || 'pending');
    const canOpen =
      item.targetType === 'story' ||
      item.targetType === 'user' ||
      (item.targetType === 'review' && item.parentId);

    const openTarget = () => {
      if (item.targetType === 'story') router.push(`/story/${item.targetId}` as any);
      else if (item.targetType === 'user') router.push(`/user/${item.targetId}` as any);
      else if (item.targetType === 'review' && item.parentId) router.push(`/story/${item.parentId}` as any);
    };

    return (
      <View
        style={[
          styles.reportCard,
          {
            backgroundColor: surface.block,
            borderColor: surface.borderStrong,
            shadowColor: surface.cardSlab,
          },
        ]}>
        <View style={[styles.cardHeader, { borderBottomColor: surface.borderStrong }]}>
          <View style={styles.userRow}>
            <View style={[styles.avatar, { backgroundColor: MatureTones.umber.base, borderColor: surface.borderStrong }]}>
              <Text style={[styles.avatarText, { color: MatureTones.umber.text }]}>
                {item.reporter?.username?.[0]?.toUpperCase() || '?'}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.username, { color: surface.ink }]} numberOfLines={1}>
                {item.reporter?.username || 'User'}
              </Text>
              <Text style={[styles.date, { color: surface.inkMuted }]}>
                {new Date(item.createdAt).toLocaleDateString()}
              </Text>
            </View>
          </View>
          <TouchableOpacity
            onPress={() => openManagement(item)}
            style={[styles.moreCell, { borderLeftColor: surface.borderStrong, backgroundColor: surface.blockRecessed }]}>
            <IconSymbol name="ellipsis" size={18} color={surface.ink} />
          </TouchableOpacity>
        </View>

        <View style={styles.cardBody}>
          <View style={styles.inlineMetaRow}>
            <View style={[styles.statusDot, { backgroundColor: sTone.highlight }]} />
            <Text style={[styles.inlineStatusText, { color: sTone.highlight }]}>
              {(item.status || 'pending').toUpperCase()}
            </Text>
            <Text style={{ color: surface.inkDim, fontSize: 10 }}>·</Text>
            <Text style={[styles.inlineStatusText, { color: MatureTones.crimson.highlight }]}>
              {String(item.targetType || '').toUpperCase()}
            </Text>
            <Text style={{ color: surface.inkDim, fontSize: 10 }}>·</Text>
            <Text style={[styles.inlineStatusText, { color: surface.inkMuted }]}>
              {String(item.reason || '').toUpperCase()}
            </Text>
          </View>

          {item.targetLabel ? (
            <Text style={[styles.bugTitle, { color: surface.ink }]}>{item.targetLabel}</Text>
          ) : null}
          {item.details ? (
            <Text style={[styles.content, { color: surface.inkMuted }]}>{item.details}</Text>
          ) : null}

          {canOpen && (
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={openTarget}
              style={{
                alignSelf: 'flex-start',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                marginTop: 4,
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 6,
                borderWidth: 1,
                borderColor: surface.borderStrong,
                backgroundColor: surface.blockRecessed,
              }}>
              <IconSymbol name="arrow.up.right" size={12} color={MatureTones.mineral.highlight} />
              <Text style={{ fontSize: 11, fontWeight: '800', color: surface.ink }}>Open Target</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.container, { backgroundColor: surface.canvas }]}>
      {/* ─── Soft-Brutalist Flush Control Deck ─── */}
      <View style={styles.deckWrap}>
        <View
          style={[
            styles.brutalHeaderBox,
            {
              backgroundColor: surface.deckBlock,
              borderColor: surface.borderStrong,
              shadowColor: surface.cardSlab,
            },
          ]}>
          {/* Band 1: Back | Title | Refresh */}
          <View style={styles.brutalTopBand}>
            <TouchableOpacity
              onPress={() => router.back()}
              style={[styles.topIconCell, { borderRightColor: surface.borderStrong }]}>
              <IconSymbol name="arrow.left" size={18} color={surface.ink} />
            </TouchableOpacity>
            <View style={styles.topTitleCenter}>
              <IconSymbol name="shield.fill" size={16} color={MatureTones.crimson.highlight} />
              <Text style={[styles.headerTitle, { color: surface.ink }]}>Admin Dashboard</Text>
            </View>
            <TouchableOpacity
              onPress={onRefresh}
              style={[styles.topIconCellRight, { borderLeftColor: surface.borderStrong }]}>
              <IconSymbol name="arrow.clockwise" size={17} color={surface.ink} />
            </TouchableOpacity>
          </View>

          {/* Band 2: Flush 3-Tab Switcher */}
          <View style={[styles.tabsBand, { borderTopColor: surface.borderStrong }]}>
            <TouchableOpacity
              activeOpacity={0.85}
              style={[
                styles.tabCell,
                { borderRightWidth: 1.5, borderRightColor: surface.borderStrong },
                activeTab === 'feedback'
                  ? { backgroundColor: MatureTones.mineral.accent }
                  : { backgroundColor: surface.deckBlockRecessed },
              ]}
              onPress={() => { setActiveTab('feedback'); clearFilters(); }}>
              <Text style={[styles.tabText, { color: activeTab === 'feedback' ? MatureTones.mineral.text : surface.inkMuted }]}>
                Feedback ({feedback.length})
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.85}
              style={[
                styles.tabCell,
                { borderRightWidth: 1.5, borderRightColor: surface.borderStrong },
                activeTab === 'bugs'
                  ? { backgroundColor: MatureTones.crimson.accent }
                  : { backgroundColor: surface.deckBlockRecessed },
              ]}
              onPress={() => { setActiveTab('bugs'); clearFilters(); }}>
              <Text style={[styles.tabText, { color: activeTab === 'bugs' ? MatureTones.crimson.text : surface.inkMuted }]}>
                Bugs ({bugs.length})
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.85}
              style={[
                styles.tabCell,
                activeTab === 'reports'
                  ? { backgroundColor: MatureTones.umber.accent }
                  : { backgroundColor: surface.deckBlockRecessed },
              ]}
              onPress={() => { setActiveTab('reports'); clearFilters(); }}>
              <Text style={[styles.tabText, { color: activeTab === 'reports' ? MatureTones.umber.text : surface.inkMuted }]}>
                Reports ({contentReports.length})
              </Text>
            </TouchableOpacity>
          </View>

          {/* Band 3: Flush 3-Cell Stats Strip */}
          <View style={[styles.statsBand, { borderTopColor: surface.borderStrong }]}>
            <View style={[styles.statCell, { borderRightWidth: 1.5, borderRightColor: surface.borderStrong }]}>
              <Text style={[styles.statValue, { color: surface.ink }]}>{stats.total}</Text>
              <Text style={[styles.statLabel, { color: surface.inkMuted }]}>TOTAL</Text>
            </View>
            <View style={[styles.statCell, { borderRightWidth: 1.5, borderRightColor: surface.borderStrong }]}>
              <Text style={[styles.statValue, { color: MatureTones.umber.highlight }]}>{stats.pending}</Text>
              <Text style={[styles.statLabel, { color: surface.inkMuted }]}>PENDING</Text>
            </View>
            <View style={styles.statCell}>
              <Text style={[styles.statValue, { color: MatureTones.mineral.highlight }]}>{stats.completed}</Text>
              <Text style={[styles.statLabel, { color: surface.inkMuted }]}>DONE</Text>
            </View>
          </View>

          {/* Band 4: Flush Search + Filter Toggle */}
          <View style={[styles.searchBand, { borderTopColor: surface.borderStrong }]}>
            <View style={[styles.searchCell, { backgroundColor: surface.deckBlockRecessed }]}>
              <IconSymbol name="magnifyingglass" size={15} color={surface.inkMuted} />
              <TextInput
                style={[styles.searchInput, { color: surface.ink }]}
                placeholder="Search reports..."
                placeholderTextColor={surface.inkDim}
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
              {!!searchQuery && (
                <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={8}>
                  <IconSymbol name="xmark.circle.fill" size={16} color={surface.inkMuted} />
                </TouchableOpacity>
              )}
            </View>
            <TouchableOpacity
              activeOpacity={0.85}
              style={[
                styles.filterToggleCell,
                { borderLeftColor: surface.borderStrong },
                showFilters || statusFilter !== 'All' || categoryFilter !== 'All'
                  ? { backgroundColor: MatureTones.mineral.base }
                  : { backgroundColor: surface.deckBlock },
              ]}
              onPress={() => setShowFilters(!showFilters)}>
              <IconSymbol
                name="line.3.horizontal.decrease"
                size={16}
                color={showFilters || statusFilter !== 'All' || categoryFilter !== 'All' ? MatureTones.mineral.highlight : surface.ink}
              />
            </TouchableOpacity>
          </View>
        </View>

        {/* Collapsible Filter Drawer */}
        {showFilters && (
          <View
            style={[
              styles.brutalFilterBox,
              {
                backgroundColor: surface.block,
                borderColor: surface.borderStrong,
                shadowColor: surface.cardSlab,
              },
            ]}>
            <View style={[styles.filterHeader, { borderBottomColor: surface.borderStrong }]}>
              <Text style={[styles.filterTitle, { color: surface.ink }]}>Filters</Text>
              <TouchableOpacity onPress={clearFilters} hitSlop={6}>
                <Text style={[styles.resetText, { color: MatureTones.crimson.highlight }]}>Reset all</Text>
              </TouchableOpacity>
            </View>

            <View style={[styles.filterSection, activeTab === 'feedback' && { borderBottomWidth: 1.5, borderBottomColor: surface.border }]}>
              <Text style={[styles.filterGroupLabel, { color: surface.inkMuted }]}>STATUS</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filtersScrollContent}>
                <TouchableOpacity
                  onPress={() => setStatusFilter('All')}
                  style={[
                    styles.filterChip,
                    statusFilter === 'All'
                      ? { backgroundColor: MatureTones.mineral.accent, borderColor: MatureTones.mineral.highlight }
                      : { backgroundColor: surface.blockRecessed, borderColor: surface.border },
                  ]}>
                  <Text style={[styles.filterChipText, { color: statusFilter === 'All' ? MatureTones.mineral.text : surface.inkMuted }]}>All</Text>
                </TouchableOpacity>
                {(activeTab === 'feedback' ? FEEDBACK_STATUSES : activeTab === 'bugs' ? BUG_STATUSES : CONTENT_REPORT_STATUSES).map((status) => {
                  const label = status.charAt(0).toUpperCase() + status.slice(1);
                  const isActive = statusFilter === label;
                  const tone = getStatusTone(status);
                  return (
                    <TouchableOpacity
                      key={status}
                      onPress={() => setStatusFilter(label)}
                      style={[
                        styles.filterChip,
                        isActive
                          ? { backgroundColor: tone.accent, borderColor: tone.highlight }
                          : { backgroundColor: surface.blockRecessed, borderColor: surface.border },
                      ]}>
                      <Text style={[styles.filterChipText, { color: isActive ? tone.text : surface.inkMuted }]}>{label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>

            {activeTab === 'feedback' && (
              <View style={styles.filterSection}>
                <Text style={[styles.filterGroupLabel, { color: surface.inkMuted }]}>CATEGORY</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filtersScrollContent}>
                  <TouchableOpacity
                    onPress={() => setCategoryFilter('All')}
                    style={[
                      styles.filterChip,
                      categoryFilter === 'All'
                        ? { backgroundColor: MatureTones.mineral.accent, borderColor: MatureTones.mineral.highlight }
                        : { backgroundColor: surface.blockRecessed, borderColor: surface.border },
                    ]}>
                    <Text style={[styles.filterChipText, { color: categoryFilter === 'All' ? MatureTones.mineral.text : surface.inkMuted }]}>All</Text>
                  </TouchableOpacity>
                  {FEEDBACK_CATEGORIES.filter(c => c !== 'All').map((cat) => {
                    const isActive = categoryFilter === cat;
                    return (
                      <TouchableOpacity
                        key={cat}
                        onPress={() => setCategoryFilter(cat)}
                        style={[
                          styles.filterChip,
                          isActive
                            ? { backgroundColor: MatureTones.mineral.accent, borderColor: MatureTones.mineral.highlight }
                            : { backgroundColor: surface.blockRecessed, borderColor: surface.border },
                        ]}>
                        <Text style={[styles.filterChipText, { color: isActive ? MatureTones.mineral.text : surface.inkMuted }]}>{cat}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            )}
          </View>
        )}
      </View>

      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={MatureTones.mineral.highlight} />
        </View>
      ) : (
        <FlatList
          data={filteredData}
          renderItem={
            activeTab === 'feedback'
              ? renderFeedbackItem
              : activeTab === 'bugs'
                ? renderBugItem
                : renderContentReportItem
          }
          keyExtractor={(item) => item._id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[MatureTones.mineral.highlight]} />
          }
          ListEmptyComponent={
            <View style={[styles.emptyCard, { backgroundColor: surface.block, borderColor: surface.borderStrong }]}>
              <IconSymbol
                name={activeTab === 'feedback' ? 'bubble.left.fill' : 'exclamationmark.shield.fill'}
                size={36}
                color={surface.inkDim}
              />
              <Text style={[styles.emptyText, { color: surface.inkMuted }]}>
                {statusFilter !== 'All' || categoryFilter !== 'All' || !!searchQuery
                  ? 'No matches found for active filters.'
                  : `No ${activeTab === 'feedback' ? 'feedback' : activeTab === 'bugs' ? 'bug reports' : 'content reports'} found.`}
              </Text>
              {!!searchQuery && (
                <TouchableOpacity onPress={clearFilters} style={styles.clearSearchBtn}>
                  <Text style={{ color: MatureTones.mineral.highlight, fontWeight: '800' }}>Clear Search</Text>
                </TouchableOpacity>
              )}
            </View>
          }
        />
      )}

      {/* Manage Report Sheet */}
      <Modal
        visible={managementModalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setManagementModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={[styles.modalContent, { backgroundColor: surface.canvas, borderColor: surface.borderStrong }]}>
            <View style={[styles.modalHeader, { borderBottomColor: surface.borderStrong, backgroundColor: surface.deckBlock }]}>
              <Text style={[styles.modalTitle, { color: surface.ink }]}>Manage Report</Text>
              <TouchableOpacity
                onPress={() => setManagementModalVisible(false)}
                style={[styles.modalCloseCell, { borderLeftColor: surface.borderStrong }]}>
                <IconSymbol name="xmark" size={18} color={surface.ink} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.modalBody}>
              <Text style={[styles.label, { color: surface.inkMuted }]}>STATUS</Text>
              <View style={styles.statusOptions}>
                {(activeTab === 'feedback' ? FEEDBACK_STATUSES : activeTab === 'bugs' ? BUG_STATUSES : CONTENT_REPORT_STATUSES).map((status) => {
                  const tone = getStatusTone(status);
                  const active = newStatus === status;
                  return (
                    <TouchableOpacity
                      key={status}
                      style={[
                        styles.statusOption,
                        active
                          ? { backgroundColor: tone.accent, borderColor: tone.highlight }
                          : { backgroundColor: surface.block, borderColor: surface.borderStrong },
                      ]}
                      onPress={() => setNewStatus(status)}>
                      <Text style={[styles.statusOptionText, { color: active ? tone.text : surface.inkMuted }]}>
                        {status.toUpperCase()}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={[styles.label, { color: surface.inkMuted, marginTop: 18 }]}>ADMIN NOTES</Text>
              <TextInput
                style={[
                  styles.notesInput,
                  { backgroundColor: surface.block, borderColor: surface.borderStrong, color: surface.ink },
                ]}
                value={adminNotes}
                onChangeText={setAdminNotes}
                placeholder="Developer comments..."
                placeholderTextColor={surface.inkDim}
                multiline
                numberOfLines={5}
              />
            </ScrollView>

            <View style={[styles.modalFooterBand, { borderTopColor: surface.borderStrong }]}>
              <TouchableOpacity
                style={[styles.modalFooterBtn, { borderRightWidth: 1.5, borderRightColor: surface.borderStrong, backgroundColor: MatureTones.crimson.base }]}
                onPress={() => { setManagementModalVisible(false); handleDelete(selectedReport._id); }}>
                <IconSymbol name="trash" size={16} color={MatureTones.crimson.highlight} />
                <Text style={[styles.deleteBtnText, { color: MatureTones.crimson.text }]}>Delete</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalFooterBtn, { flex: 1.6, backgroundColor: MatureTones.mineral.accent }]}
                disabled={isUpdating}
                onPress={handleUpdate}>
                {isUpdating ? (
                  <ActivityIndicator size="small" color={MatureTones.mineral.text} />
                ) : (
                  <Text style={[styles.saveBtnText, { color: MatureTones.mineral.text }]}>Update Report</Text>
                )}
              </TouchableOpacity>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>

      {/* Bug Screenshot Lightbox */}
      <Modal visible={!!previewImage} transparent animationType="fade" onRequestClose={() => setPreviewImage(null)}>
        <View style={styles.lightboxOverlay}>
          <TouchableOpacity
            style={[styles.lightboxCloseBtn, { backgroundColor: surface.block, borderColor: surface.borderStrong }]}
            onPress={() => setPreviewImage(null)}>
            <IconSymbol name="xmark" size={18} color={surface.ink} />
          </TouchableOpacity>
          {previewImage && (
            <Image source={{ uri: previewImage }} style={styles.lightboxImage} contentFit="contain" />
          )}
        </View>
      </Modal>

      <ConfirmModal
        visible={confirmModal.visible}
        title={confirmModal.title}
        message={confirmModal.message}
        onConfirm={onConfirmDelete}
        onCancel={() => setConfirmModal(prev => ({ ...prev, visible: false }))}
        isDestructive={true}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  deckWrap: {
    maxWidth: 1100,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: Spacing.md,
    paddingTop: 6,
    paddingBottom: 8,
  },
  brutalHeaderBox: {
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 3, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 4,
  },
  brutalTopBand: {
    flexDirection: 'row',
    alignItems: 'stretch',
    height: 46,
  },
  topIconCell: {
    width: 44,
    borderRightWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitleCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  headerTitle: { fontSize: 15, fontWeight: '900', letterSpacing: -0.2 },
  topIconCellRight: {
    width: 44,
    borderLeftWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabsBand: {
    flexDirection: 'row',
    height: 40,
    borderTopWidth: 1.5,
  },
  tabCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabText: { fontSize: 12, fontWeight: '900' },
  statsBand: {
    flexDirection: 'row',
    borderTopWidth: 1.5,
  },
  statCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    gap: 1,
  },
  statValue: { fontSize: 16, fontWeight: '900' },
  statLabel: { fontSize: 8.5, fontWeight: '900', letterSpacing: 0.7 },
  searchBand: {
    flexDirection: 'row',
    borderTopWidth: 1.5,
    height: 44,
  },
  searchCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 13.5, height: '100%', fontWeight: '600' },
  filterToggleCell: {
    width: 46,
    borderLeftWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },

  brutalFilterBox: {
    marginTop: 8,
    borderRadius: 14,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 2, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
  },
  filterHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1.5,
  },
  filterTitle: { fontSize: 12.5, fontWeight: '900' },
  resetText: { fontSize: 11.5, fontWeight: '800' },
  filterSection: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
  },
  filterGroupLabel: { fontSize: 9.5, fontWeight: '900', letterSpacing: 1 },
  filtersScrollContent: { gap: 6 },
  filterChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  filterChipText: { fontSize: 11, fontWeight: '800' },

  listContent: {
    maxWidth: 1100,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: Spacing.md,
    paddingBottom: 60,
    paddingTop: 4,
    gap: 12,
  },
  reportCard: {
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 3, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderBottomWidth: 1.5,
  },
  userRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarImg: { width: 36, height: 36, borderRadius: 10, borderWidth: 1.5 },
  avatarText: { fontSize: 14, fontWeight: '900' },
  username: { fontSize: 13.5, fontWeight: '800' },
  date: { fontSize: 10.5, fontWeight: '600', marginTop: 1 },
  moreCell: {
    width: 44,
    borderLeftWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardBody: { padding: 14, gap: 8 },
  inlineMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statusDot: { width: 6, height: 6, borderRadius: 2 },
  inlineStatusText: { fontSize: 10, fontWeight: '900', letterSpacing: 0.7 },
  inlineCategoryText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
  bugTitle: { fontSize: 15.5, fontWeight: '900', letterSpacing: -0.2 },
  content: { fontSize: 13.5, lineHeight: 20 },
  bugImagesRow: { flexDirection: 'row', gap: 10, marginTop: 2 },
  bugImageThumbWrap: {
    flex: 1,
    height: 92,
    borderRadius: 10,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  deviceInlineRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  deviceText: { fontSize: 11, fontWeight: '600' },
  noteContainer: {
    marginTop: 4,
    padding: 10,
    borderLeftWidth: 3.5,
    borderRadius: 8,
    gap: 3,
  },
  noteLabel: { fontSize: 9.5, fontWeight: '900', letterSpacing: 0.8 },
  noteText: { fontSize: 12.5, lineHeight: 18 },

  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyCard: {
    marginTop: 24,
    padding: 32,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    gap: 10,
  },
  emptyText: { fontSize: 13.5, fontWeight: '700', textAlign: 'center' },
  clearSearchBtn: { marginTop: 4 },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(10, 8, 14, 0.72)', justifyContent: 'flex-end' },
  modalContent: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1.5,
    borderBottomWidth: 0,
    maxHeight: '88%',
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'stretch',
    height: 48,
    borderBottomWidth: 1.5,
  },
  modalTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '900',
    paddingHorizontal: 16,
    alignSelf: 'center',
  },
  modalCloseCell: {
    width: 48,
    borderLeftWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalBody: { padding: 16 },
  label: { fontSize: 10, fontWeight: '900', marginBottom: 8, letterSpacing: 1 },
  statusOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  statusOption: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, borderWidth: 1.5 },
  statusOptionText: { fontSize: 11, fontWeight: '800' },
  notesInput: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    minHeight: 110,
    textAlignVertical: 'top',
    fontSize: 14,
  },
  modalFooterBand: { flexDirection: 'row', borderTopWidth: 1.5, height: 50 },
  modalFooterBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  deleteBtnText: { fontSize: 13.5, fontWeight: '900' },
  saveBtnText: { fontSize: 14, fontWeight: '900' },

  lightboxOverlay: {
    flex: 1,
    backgroundColor: 'rgba(10, 8, 14, 0.92)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  lightboxCloseBtn: {
    position: 'absolute',
    top: 48,
    right: 20,
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  lightboxImage: { width: '100%', height: '75%' },
});
