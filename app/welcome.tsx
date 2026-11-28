import React from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LandingPage } from '@/components/web/LandingPage';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

export default function WelcomeScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'dark'];

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: colors.background }}>
      <LandingPage />
    </SafeAreaView>
  );
}
