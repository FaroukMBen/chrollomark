import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useColorScheme,
  View,
} from 'react-native';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { Bento, MatureTones } from '@/constants/theme';
import { api } from '@/services/api';
import { useToast } from '@/store/ToastContext';

export type ReportTargetType = 'story' | 'review' | 'reply' | 'user';

export interface ReportTarget {
  targetType: ReportTargetType;
  targetId: string;
  parentId?: string;
  targetLabel?: string;
}

const REPORT_REASONS: Record<ReportTargetType, Array<{ key: string; label: string }>> = {
  story: [
    { key: 'copyright', label: 'Copyright / DMCA' },
    { key: 'misinformation', label: 'Wrong Info / Broken' },
    { key: 'inappropriate', label: 'Inappropriate / Unflagged 18+' },
    { key: 'spam', label: 'Duplicate / Spam' },
    { key: 'other', label: 'Other' },
  ],
  review: [
    { key: 'spoiler', label: 'Unmarked Spoiler' },
    { key: 'harassment', label: 'Harassment / Abuse' },
    { key: 'spam', label: 'Spam / Self-Promo' },
    { key: 'inappropriate', label: 'Inappropriate Content' },
    { key: 'other', label: 'Other' },
  ],
  reply: [
    { key: 'spoiler', label: 'Unmarked Spoiler' },
    { key: 'harassment', label: 'Harassment / Abuse' },
    { key: 'spam', label: 'Spam / Scam' },
    { key: 'inappropriate', label: 'Inappropriate Content' },
    { key: 'other', label: 'Other' },
  ],
  user: [
    { key: 'harassment', label: 'Harassment / Abuse' },
    { key: 'spam', label: 'Spam / Bot Account' },
    { key: 'inappropriate', label: 'Inappropriate Profile / Avatar' },
    { key: 'other', label: 'Other' },
  ],
};

const TARGET_TITLES: Record<ReportTargetType, string> = {
  story: 'REPORT MEDIA',
  review: 'REPORT REVIEW',
  reply: 'REPORT REPLY',
  user: 'REPORT USER',
};

interface ReportModalProps {
  target: ReportTarget | null;
  onClose: () => void;
}

export function ReportModal({ target, onClose }: ReportModalProps) {
  const colorScheme = useColorScheme();
  const isDark = (colorScheme ?? 'dark') === 'dark';
  const surface = isDark ? Bento.dark : Bento.light;
  const { showToast } = useToast();

  const [reason, setReason] = useState<string>('');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!target) return;
    const defaultReason = REPORT_REASONS[target.targetType]?.[0]?.key || 'other';
    setReason(defaultReason);
    setDetails('');
    setSubmitting(false);
  }, [target]);

  if (!target) return null;

  const reasons = REPORT_REASONS[target.targetType] || REPORT_REASONS.story;

  const handleSubmit = async () => {
    if (submitting || !reason) return;
    setSubmitting(true);
    try {
      const res = await api.submitContentReport({
        targetType: target.targetType,
        targetId: target.targetId,
        parentId: target.parentId,
        targetLabel: target.targetLabel,
        reason,
        details: details.trim() || undefined,
      });
      showToast({ message: res.message || 'Report submitted', type: 'success' });
      onClose();
    } catch (err: any) {
      showToast({ message: err.message || 'Failed to submit report', type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={Boolean(target)} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={onClose} />

        <View
          style={[
            styles.dialog,
            {
              backgroundColor: surface.block,
              borderColor: surface.borderStrong,
              shadowColor: surface.cardSlab,
            },
          ]}>
          {/* Header */}
          <View
            style={[
              styles.headerBand,
              { backgroundColor: MatureTones.crimson.base, borderBottomColor: surface.border },
            ]}>
            <IconSymbol name="exclamationmark.triangle.fill" size={20} color={MatureTones.crimson.highlight} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.eyebrow, { color: MatureTones.crimson.text }]}>
                {TARGET_TITLES[target.targetType]}
              </Text>
              {target.targetLabel ? (
                <Text style={[styles.targetLabel, { color: surface.ink }]} numberOfLines={1}>
                  {target.targetLabel}
                </Text>
              ) : null}
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={8}>
              <IconSymbol name="xmark" size={18} color={MatureTones.crimson.text} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.bodyScroll}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}>
            <Text style={[styles.sectionLabel, { color: surface.inkMuted }]}>REASON</Text>
            <View style={styles.reasonWrap}>
              {reasons.map((r) => {
                const active = reason === r.key;
                return (
                  <TouchableOpacity
                    key={r.key}
                    activeOpacity={0.85}
                    onPress={() => setReason(r.key)}
                    style={[
                      styles.reasonChip,
                      active
                        ? {
                            backgroundColor: MatureTones.crimson.accent,
                            borderColor: MatureTones.crimson.highlight,
                          }
                        : {
                            backgroundColor: surface.blockRecessed,
                            borderColor: surface.border,
                          },
                    ]}>
                    <Text
                      style={[
                        styles.reasonChipText,
                        { color: active ? MatureTones.crimson.text : surface.inkMuted },
                      ]}>
                      {r.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.sectionLabel, { color: surface.inkMuted, marginTop: 6 }]}>
              DETAILS (OPTIONAL)
            </Text>
            <TextInput
              value={details}
              onChangeText={setDetails}
              placeholder="Provide any helpful context for moderators..."
              placeholderTextColor={surface.inkDim}
              multiline
              maxLength={1000}
              style={[
                styles.textArea,
                {
                  backgroundColor: surface.blockRecessed,
                  borderColor: surface.border,
                  color: surface.ink,
                },
              ]}
            />
          </ScrollView>

          {/* Footer */}
          <View style={[styles.footerRow, { borderTopColor: surface.border }]}>
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={onClose}
              style={[
                styles.footerBtn,
                { borderRightWidth: 1.5, borderRightColor: surface.border },
              ]}>
              <Text style={[styles.footerCancelText, { color: surface.inkMuted }]}>CANCEL</Text>
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.85}
              disabled={submitting}
              onPress={handleSubmit}
              style={[
                styles.footerBtn,
                styles.footerSubmitBtn,
                { backgroundColor: MatureTones.crimson.highlight },
              ]}>
              {submitting ? (
                <ActivityIndicator size="small" color="#fff5ff" />
              ) : (
                <Text style={styles.footerSubmitText}>SUBMIT REPORT</Text>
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
    backgroundColor: 'rgba(10, 9, 13, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  dialog: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '85%',
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 4, height: 5 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 10,
  },
  headerBand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    padding: 14,
    borderBottomWidth: 1.5,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
  },
  targetLabel: {
    fontSize: 14.5,
    fontWeight: '900',
    marginTop: 2,
  },
  bodyScroll: {
    flexGrow: 0,
  },
  bodyContent: {
    padding: 14,
    gap: 8,
  },
  sectionLabel: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.9,
  },
  reasonWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  reasonChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1.5,
  },
  reasonChipText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  textArea: {
    minHeight: 78,
    borderRadius: 8,
    borderWidth: 1.5,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 13,
    fontWeight: '600',
    textAlignVertical: 'top',
  },
  footerRow: {
    flexDirection: 'row',
    height: 46,
    borderTopWidth: 1.5,
  },
  footerBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerSubmitBtn: {
    flex: 1.4,
  },
  footerCancelText: {
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  footerSubmitText: {
    color: '#fff5ff',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
});
