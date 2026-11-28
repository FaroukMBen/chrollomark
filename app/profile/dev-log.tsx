import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Modal,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { Bento, MatureTones, MatureTone, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { api } from '@/services/api';

interface DevLog {
  _id: string;
  title: string;
  content: string;
  category: string;
  date: string;
}

const FILTER_TABS = [
  { key: 'all', label: 'All' },
  { key: 'news', label: 'News' },
  { key: 'regular update', label: 'Updates' },
  { key: 'planning for next update', label: 'Roadmap' },
  { key: 'patch notes', label: 'Patches' },
] as const;

export default function DevLogScreen() {
  const colorScheme = useColorScheme();
  const surface = Bento[colorScheme ?? 'dark'];
  const router = useRouter();
  const [logs, setLogs] = useState<DevLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedLog, setSelectedLog] = useState<DevLog | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  useEffect(() => {
    fetchLogs();
  }, []);

  const fetchLogs = async () => {
    try {
      const data = await api.getDevLogs();
      setLogs(data);
    } catch (error) {
      console.error('Fetch logs error:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const filteredLogs = useMemo(() => {
    if (categoryFilter === 'all') return logs;
    return logs.filter((l) => l.category?.toLowerCase() === categoryFilter);
  }, [logs, categoryFilter]);

  const groupedLogs = useMemo(() => {
    const groups: { [date: string]: DevLog[] } = {};
    filteredLogs.forEach(log => {
      const dateKey = new Date(log.date).toLocaleDateString();
      if (!groups[dateKey]) groups[dateKey] = [];
      groups[dateKey].push(log);
    });
    return Object.keys(groups).sort((a, b) => new Date(b).getTime() - new Date(a).getTime()).map(date => ({
      date,
      items: groups[date]
    }));
  }, [filteredLogs]);

  const getCategoryTone = (category: string): MatureTone => {
    switch (category?.toLowerCase()) {
      case 'patch notes': return MatureTones.slate;
      case 'news': return MatureTones.mineral;
      case 'regular update': return MatureTones.plum;
      case 'planning for next update': return MatureTones.umber;
      default: return MatureTones.mineral;
    }
  };

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  };

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.container, { backgroundColor: surface.canvas }]}>
      {/* ─── Flush Soft-Brutalist Top Header ─── */}
      <View style={styles.topHeaderWrap}>
        <View
          style={[
            styles.brutalTopBar,
            {
              backgroundColor: surface.deckBlock,
              borderColor: surface.borderStrong,
              shadowColor: surface.cardSlab,
            },
          ]}>
          <TouchableOpacity
            style={[styles.topBarIconCell, { borderRightColor: surface.borderStrong }]}
            onPress={() => router.back()}>
            <IconSymbol name="arrow.left" size={18} color={surface.ink} />
          </TouchableOpacity>

          <View style={styles.topBarCenter}>
            <Text style={[styles.headerTitle, { color: surface.ink }]}>Dev Log & Roadmaps</Text>
          </View>

          <View
            style={[
              styles.topBarIconCellRight,
              { borderLeftColor: surface.borderStrong, backgroundColor: MatureTones.slate.base },
            ]}>
            <IconSymbol name="terminal.fill" size={17} color={MatureTones.slate.highlight} />
          </View>
        </View>
      </View>

      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={MatureTones.mineral.highlight} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {logs.length > 0 && (
            <View
              style={[
                styles.filterStrip,
                {
                  backgroundColor: surface.block,
                  borderColor: surface.borderStrong,
                  shadowColor: surface.cardSlab,
                },
              ]}>
              {FILTER_TABS.map((tab, idx) => {
                const active = categoryFilter === tab.key;
                return (
                  <TouchableOpacity
                    key={tab.key}
                    activeOpacity={0.85}
                    style={[
                      styles.filterCell,
                      idx < FILTER_TABS.length - 1 && { borderRightWidth: 1.5, borderRightColor: surface.borderStrong },
                      active ? { backgroundColor: MatureTones.slate.accent } : { backgroundColor: surface.blockRecessed },
                    ]}
                    onPress={() => setCategoryFilter(tab.key)}>
                    <Text style={[styles.filterCellText, { color: active ? MatureTones.slate.text : surface.inkMuted }]}>
                      {tab.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {groupedLogs.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: surface.block, borderColor: surface.borderStrong }]}>
              <IconSymbol name="terminal.fill" size={36} color={surface.inkDim} />
              <Text style={[styles.emptyText, { color: surface.inkMuted }]}>
                {categoryFilter === 'all' ? 'No updates posted yet.' : 'No updates in this category.'}
              </Text>
            </View>
          ) : (
            groupedLogs.map((group) => (
              <View key={group.date} style={styles.dateGroup}>
                <Text style={[styles.articleDate, { color: surface.inkMuted }]}>
                  {formatDate(group.items[0].date)}
                </Text>
                
                <View style={styles.timelineSection}>
                  <View style={[styles.timelineLine, { backgroundColor: surface.borderStrong }]} />
                  
                  <View style={styles.cardsContainer}>
                    {group.items.map((log) => {
                      const tone = getCategoryTone(log.category);
                      return (
                        <View key={log._id} style={styles.timelineItem}>
                          <View style={[styles.timelineDot, { backgroundColor: tone.highlight, borderColor: surface.canvas }]} />
                          
                          <TouchableOpacity
                            activeOpacity={0.85}
                            onPress={() => setSelectedLog(log)}
                            style={[
                              styles.articleCard,
                              {
                                backgroundColor: surface.block,
                                borderColor: surface.borderStrong,
                                shadowColor: surface.cardSlab,
                              },
                            ]}>
                            <View style={styles.articleBody}>
                              <View style={styles.categoryInlineRow}>
                                <View style={[styles.categoryDot, { backgroundColor: tone.highlight }]} />
                                <Text style={[styles.categoryInlineText, { color: tone.highlight }]}>
                                  {log.category.toUpperCase()}
                                </Text>
                              </View>
                              <Text style={[styles.articleTitle, { color: surface.ink }]}>{log.title}</Text>
                              {!!log.content && (
                                <Text style={[styles.articlePreview, { color: surface.inkMuted }]} numberOfLines={2}>
                                  {log.content}
                                </Text>
                              )}
                            </View>
                            <View style={[styles.cardFooterBand, { borderTopColor: surface.borderStrong, backgroundColor: surface.blockRecessed }]}>
                              <Text style={[styles.clickPromptText, { color: MatureTones.mineral.highlight }]}>Read update</Text>
                              <IconSymbol name="chevron.right" size={12} color={MatureTones.mineral.highlight} />
                            </View>
                          </TouchableOpacity>
                        </View>
                      );
                    })}
                  </View>
                </View>
              </View>
            ))
          )}
        </ScrollView>
      )}

      {/* Article Detail Modal */}
      <Modal
        visible={!!selectedLog}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setSelectedLog(null)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: surface.canvas, borderColor: surface.borderStrong }]}>
            <View style={[styles.modalHeader, { borderBottomColor: surface.borderStrong, backgroundColor: surface.deckBlock }]}>
              <View style={{ flex: 1, paddingHorizontal: 16 }}>
                <Text style={[styles.modalHeaderText, { color: surface.inkMuted }]}>
                  {selectedLog ? formatDate(selectedLog.date) : ''}
                </Text>
              </View>
              <TouchableOpacity
                style={[styles.closeModalCell, { borderLeftColor: surface.borderStrong, backgroundColor: surface.blockRecessed }]}
                onPress={() => setSelectedLog(null)}>
                <IconSymbol name="xmark" size={18} color={surface.ink} />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.modalScroll}>
              {selectedLog && (() => {
                const tone = getCategoryTone(selectedLog.category);
                return (
                  <>
                    <View style={[styles.categoryInlineRow, { marginBottom: 10 }]}>
                      <View style={[styles.categoryDot, { backgroundColor: tone.highlight }]} />
                      <Text style={[styles.categoryInlineText, { color: tone.highlight }]}>
                        {selectedLog.category.toUpperCase()}
                      </Text>
                    </View>
                    <Text style={[styles.modalTitle, { color: surface.ink }]}>{selectedLog.title}</Text>
                    <View style={[styles.modalDivider, { backgroundColor: surface.borderStrong }]} />
                    <Text style={[styles.modalText, { color: surface.ink }]}>{selectedLog.content}</Text>
                  </>
                );
              })()}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topHeaderWrap: {
    maxWidth: 880,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: Spacing.md,
    paddingTop: 6,
    paddingBottom: 10,
  },
  brutalTopBar: {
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
  topBarIconCell: {
    width: 44,
    borderRightWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBarCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  topBarIconCellRight: {
    width: 44,
    borderLeftWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 15, fontWeight: '900', letterSpacing: -0.2 },
  filterStrip: {
    flexDirection: 'row',
    height: 38,
    borderRadius: 12,
    borderWidth: 1.5,
    overflow: 'hidden',
    marginBottom: 18,
    shadowOffset: { width: 2, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
  },
  filterCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterCellText: { fontSize: 10.5, fontWeight: '900' },
  scrollContent: {
    maxWidth: 880,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: Spacing.md,
    paddingBottom: 40,
  },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyCard: {
    padding: 32,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginTop: 24,
  },
  emptyText: { fontSize: 13.5, fontWeight: '700' },

  dateGroup: { marginBottom: 20 },
  articleDate: {
    fontSize: 10.5,
    fontWeight: '900',
    marginBottom: 12,
    marginLeft: 2,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },

  timelineSection: { flexDirection: 'row', position: 'relative' },
  timelineLine: {
    position: 'absolute',
    left: 6,
    top: 0,
    bottom: 14,
    width: 2,
  },
  cardsContainer: { flex: 1, paddingLeft: 22 },
  timelineItem: { position: 'relative', marginBottom: 12 },
  timelineDot: {
    position: 'absolute',
    left: -21,
    top: 20,
    width: 10,
    height: 10,
    borderRadius: 3,
    borderWidth: 1.5,
    zIndex: 2,
  },

  articleCard: {
    borderRadius: 14,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 2, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
  },
  articleBody: { padding: 14, gap: 6 },
  categoryInlineRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  categoryDot: { width: 6, height: 6, borderRadius: 2 },
  categoryInlineText: { fontSize: 9.5, fontWeight: '900', letterSpacing: 0.8 },
  articleTitle: { fontSize: 16.5, fontWeight: '900', letterSpacing: -0.3 },
  articlePreview: { fontSize: 12.5, lineHeight: 18 },
  cardFooterBand: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    height: 36,
    borderTopWidth: 1.5,
  },
  clickPromptText: { fontSize: 11.5, fontWeight: '800' },

  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(10, 8, 14, 0.72)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    height: '84%',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1.5,
    borderBottomWidth: 0,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'stretch',
    height: 48,
    borderBottomWidth: 1.5,
  },
  modalHeaderText: { fontSize: 12, fontWeight: '800', letterSpacing: 0.5, alignSelf: 'flex-start', paddingTop: 15 },
  closeModalCell: {
    width: 48,
    borderLeftWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalScroll: { padding: Spacing.lg, paddingBottom: 40 },
  modalTitle: { fontSize: 24, fontWeight: '900', letterSpacing: -0.6, marginBottom: 14 },
  modalDivider: { height: 2, width: 40, marginBottom: 16 },
  modalText: { fontSize: 15, lineHeight: 24, fontWeight: '500' },
});
