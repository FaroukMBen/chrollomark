import { useRouter } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { Bento, MatureTone, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

type AuthGateCardProps = {
  icon: string;
  title: string;
  subtitle: string;
  tone: MatureTone;
  eyebrow?: string;
};

export function AuthGateCard({ icon, title, subtitle, tone, eyebrow }: AuthGateCardProps) {
  const colorScheme = useColorScheme();
  const isDark = (colorScheme ?? 'dark') === 'dark';
  const surface = isDark ? Bento.dark : Bento.light;
  const router = useRouter();
  const primaryTextColor = tone.highlight === '#ffc64d' ? '#141218' : '#fff5ff';

  return (
    <View style={styles.wrapper}>
      <View
        style={[
          styles.card,
          { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab },
        ]}>
        <View style={[styles.topCell, { backgroundColor: tone.base, borderBottomColor: surface.border }]}>
          <IconSymbol name={icon as any} size={34} color={tone.highlight} />
          {eyebrow ? (
            <Text style={[styles.eyebrow, { color: tone.highlight }]}>{eyebrow}</Text>
          ) : null}
          <Text style={[styles.title, { color: '#fff5ff' }]}>{title}</Text>
          <Text style={[styles.subtitle, { color: tone.text }]}>{subtitle}</Text>
        </View>
        <View style={styles.actionsRow}>
          <TouchableOpacity
            activeOpacity={0.85}
            style={[styles.btnLeft, { backgroundColor: tone.highlight, borderRightColor: surface.border }]}
            onPress={() => router.push('/auth/login')}>
            <Text style={[styles.btnPrimaryText, { color: primaryTextColor }]}>Sign In</Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.85}
            style={[styles.btnRight, { backgroundColor: surface.blockElevated }]}
            onPress={() => router.push('/auth/register')}>
            <Text style={[styles.btnSecondaryText, { color: surface.ink }]}>Create Account</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xl,
    maxWidth: 460,
    width: '100%',
    alignSelf: 'center',
  },
  card: {
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 3, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 6,
  },
  topCell: {
    padding: 24,
    alignItems: 'center',
    borderBottomWidth: 1.5,
    gap: 8,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  title: {
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: -0.4,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 19,
    fontWeight: '600',
  },
  actionsRow: {
    flexDirection: 'row',
    height: 46,
  },
  btnLeft: {
    flex: 1,
    borderRightWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnPrimaryText: {
    fontSize: 13.5,
    fontWeight: '900',
  },
  btnRight: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnSecondaryText: {
    fontSize: 13.5,
    fontWeight: '900',
  },
});
