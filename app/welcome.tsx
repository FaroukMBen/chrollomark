import Head from 'expo-router/head';
import React from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LandingPage } from '@/components/web/LandingPage';
import { Bento } from '@/constants/theme';

export default function WelcomeScreen() {
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: Bento.dark.canvas }}>
      <Head>
        <title>ChrolloMark — Free Manga, Anime, Movie &amp; TV Series Tracker</title>
        <meta
          name="description"
          content="100% free and ad-free tracker for Manga, Webtoons, Manhwa, Anime, Movies, and TV Series. Download the Android APK or start free on Web."
        />
      </Head>
      <LandingPage />
    </SafeAreaView>
  );
}
