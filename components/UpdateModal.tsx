import React from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { Bento, MatureTones, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useUpdate } from '@/store/UpdateContext';

export function UpdateModal() {
  const colorScheme = useColorScheme();
  const surface = Bento[colorScheme ?? 'dark'];
  const {
    updateInfo,
    isModalVisible,
    dismissUpdateModal,
    applyingUpdate,
    downloadProgress,
    applyUpdate,
    APP_VERSION,
  } = useUpdate();

  if (Platform.OS === 'web' || !updateInfo || !isModalVisible) {
    return null;
  }

  const accentTone = updateInfo.mandatory ? MatureTones.crimson : MatureTones.terracotta;
  const pct = Math.round(downloadProgress * 100);

  return (
    <Modal
      visible={isModalVisible}
      transparent
      animationType="fade"
      onRequestClose={dismissUpdateModal}>
      <View style={styles.overlay}>
        <View
          style={[
            styles.card,
            {
              backgroundColor: surface.block,
              borderColor: accentTone.highlight,
              shadowColor: surface.cardSlab,
            },
          ]}>
          {/* Top Header Band */}
          <View
            style={[
              styles.headerBand,
              {
                backgroundColor: accentTone.base,
                borderBottomColor: surface.border,
              },
            ]}>
            <View style={styles.headerLeft}>
              <IconSymbol
                name={updateInfo.mandatory ? 'exclamationmark.triangle.fill' : 'sparkles'}
                size={18}
                color="#fff5ff"
              />
              <Text style={styles.headerTitle}>
                {updateInfo.mandatory ? 'MANDATORY UPDATE' : 'UPDATE AVAILABLE'}
              </Text>
            </View>
            <View style={[styles.versionPill, { borderColor: '#fff5ff' }]}>
              <Text style={styles.versionText}>
                v{updateInfo.version} · {updateInfo.isOTA ? 'OTA' : 'APK'}
              </Text>
            </View>
          </View>

          {/* Sub-strip: current -> target */}
          <View
            style={[
              styles.metaStrip,
              {
                backgroundColor: surface.blockElevated,
                borderBottomColor: surface.border,
              },
            ]}>
            <Text style={[styles.metaText, { color: surface.inkMuted }]}>
              Installed: <Text style={{ color: surface.ink, fontWeight: '800' }}>v{APP_VERSION}</Text>
            </Text>
            <Text style={[styles.metaText, { color: accentTone.highlight, fontWeight: '900' }]}>
              {updateInfo.isOTA ? 'Instant JS Patch' : 'Full Android Build'}
            </Text>
          </View>

          {/* Changelog Body */}
          <ScrollView style={styles.bodyScroll} contentContainerStyle={styles.bodyContent}>
            <Text style={[styles.sectionLabel, { color: surface.inkMuted }]}>WHAT&apos;S NEW</Text>
            {(updateInfo.changelog || []).map((line, idx) => (
              <View key={idx} style={styles.changelogRow}>
                <View style={[styles.bullet, { backgroundColor: accentTone.highlight }]} />
                <Text style={[styles.changelogText, { color: surface.ink }]}>{line}</Text>
              </View>
            ))}
          </ScrollView>

          {/* Progress Band (when downloading / applying) */}
          {applyingUpdate && (
            <View
              style={[
                styles.progressBand,
                {
                  backgroundColor: surface.blockElevated,
                  borderTopColor: surface.border,
                },
              ]}>
              <View style={styles.progressHeader}>
                <Text style={[styles.progressLabel, { color: surface.ink }]}>
                  {updateInfo.isOTA ? 'Downloading OTA bundle...' : 'Downloading APK...'}
                </Text>
                <Text style={[styles.progressPct, { color: accentTone.highlight }]}>
                  {pct > 0 ? `${pct}%` : '...'}
                </Text>
              </View>
              <View style={[styles.progressTrack, { borderColor: surface.border }]}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      backgroundColor: accentTone.highlight,
                      width: `${Math.max(4, pct)}%`,
                    },
                  ]}
                />
              </View>
            </View>
          )}

          {/* Flush Footer Actions */}
          <View style={[styles.footerBand, { borderTopColor: surface.border }]}>
            {!updateInfo.mandatory && !applyingUpdate && (
              <TouchableOpacity
                style={[
                  styles.footerBtn,
                  {
                    backgroundColor: surface.blockElevated,
                    borderRightWidth: 1.5,
                    borderRightColor: surface.border,
                  },
                ]}
                onPress={dismissUpdateModal}
                activeOpacity={0.85}>
                <Text style={[styles.laterText, { color: surface.inkMuted }]}>Later</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[
                styles.footerBtn,
                {
                  backgroundColor: accentTone.highlight,
                  opacity: applyingUpdate ? 0.8 : 1,
                },
              ]}
              onPress={() => applyUpdate()}
              disabled={applyingUpdate}
              activeOpacity={0.85}>
              {applyingUpdate ? (
                <ActivityIndicator size="small" color="#fff5ff" />
              ) : (
                <>
                  <IconSymbol
                    name={updateInfo.isOTA ? 'arrow.clockwise' : 'arrow.down.circle.fill'}
                    size={16}
                    color="#fff5ff"
                  />
                  <Text style={styles.updateBtnText}>
                    {updateInfo.isOTA ? 'Restart & Apply' : 'Download & Install'}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(11, 11, 20, 0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.lg,
  },
  card: {
    width: '100%',
    maxWidth: 440,
    borderWidth: 2,
    borderRadius: 14,
    overflow: 'hidden',
    shadowOffset: { width: 5, height: 5 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 8,
  },
  headerBand: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: 14,
    borderBottomWidth: 1.5,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    color: '#fff5ff',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  versionPill: {
    borderWidth: 1.5,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  versionText: {
    color: '#fff5ff',
    fontSize: 11,
    fontWeight: '900',
  },
  metaStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: 9,
    borderBottomWidth: 1.5,
  },
  metaText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  bodyScroll: {
    maxHeight: 240,
  },
  bodyContent: {
    padding: Spacing.md,
    gap: 8,
  },
  sectionLabel: {
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 1,
    marginBottom: 2,
  },
  changelogRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  bullet: {
    width: 6,
    height: 6,
    borderRadius: 1,
    marginTop: 6,
  },
  changelogText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '600',
  },
  progressBand: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 12,
    borderTopWidth: 1.5,
    gap: 8,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  progressLabel: {
    fontSize: 12,
    fontWeight: '800',
  },
  progressPct: {
    fontSize: 12,
    fontWeight: '900',
  },
  progressTrack: {
    height: 10,
    borderWidth: 1.5,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
  },
  footerBand: {
    flexDirection: 'row',
    borderTopWidth: 1.5,
  },
  footerBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
  },
  laterText: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  updateBtnText: {
    color: '#fff5ff',
    fontSize: 13.5,
    fontWeight: '900',
  },
});
