import React from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { Bento, MatureTones, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

interface ConfirmModalProps {
  visible: boolean;
  title: string;
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
  confirmText?: string;
  cancelText?: string;
  isDestructive?: boolean;
}

export function ConfirmModal({
  visible,
  title,
  message,
  onConfirm,
  onCancel,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  isDestructive = true,
}: ConfirmModalProps) {
  const colorScheme = useColorScheme();
  const isDark = (colorScheme ?? 'dark') === 'dark';
  const surface = isDark ? Bento.dark : Bento.light;
  const tone = isDestructive ? MatureTones.crimson : MatureTones.plum;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.overlay}>
        <View
          style={[
            styles.card,
            { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab },
          ]}>
          {/* Top Accent Strip */}
          <View style={[styles.headerStrip, { backgroundColor: tone.base, borderBottomColor: surface.border }]}>
            <IconSymbol
              name={isDestructive ? 'exclamationmark.triangle' : 'sparkles'}
              size={14}
              color={tone.highlight}
            />
            <Text style={[styles.headerTag, { color: tone.text }]}>
              {isDestructive ? 'CONFIRM ACTION' : 'CONFIRM'}
            </Text>
          </View>

          {/* Body */}
          <View style={styles.body}>
            <Text style={[styles.title, { color: surface.ink }]}>{title}</Text>
            <Text style={[styles.message, { color: surface.inkMuted }]}>{message}</Text>
          </View>

          {/* Flush 2-Cell Action Bar */}
          <View style={[styles.actionsRow, { borderTopColor: surface.border }]}>
            <TouchableOpacity
              activeOpacity={0.8}
              style={[
                styles.actionCell,
                styles.cancelCell,
                { backgroundColor: surface.blockElevated, borderRightColor: surface.border },
              ]}
              onPress={onCancel}>
              <Text style={[styles.cancelText, { color: surface.ink }]}>{cancelText}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.85}
              style={[styles.actionCell, { backgroundColor: tone.highlight }]}
              onPress={onConfirm}>
              <Text style={styles.confirmText}>{confirmText}</Text>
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
    backgroundColor: 'rgba(13, 9, 16, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.lg,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 3, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 10,
  },
  headerStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 14,
    height: 34,
    borderBottomWidth: 1.5,
  },
  headerTag: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  body: {
    padding: 18,
    gap: 8,
  },
  title: {
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  message: {
    fontSize: 13.5,
    fontWeight: '600',
    lineHeight: 20,
  },
  actionsRow: {
    flexDirection: 'row',
    height: 46,
    borderTopWidth: 1.5,
  },
  actionCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelCell: {
    borderRightWidth: 1.5,
  },
  cancelText: {
    fontSize: 13,
    fontWeight: '800',
  },
  confirmText: {
    color: '#fff5ff',
    fontSize: 13,
    fontWeight: '900',
  },
});
