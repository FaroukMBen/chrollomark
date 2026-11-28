import React from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LandingPage } from '@/components/web/LandingPage';
import { Bento } from '@/constants/theme';

export default function WelcomeScreen() {
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: Bento.dark.canvas }}>
      <LandingPage />
    </SafeAreaView>
  );
}
