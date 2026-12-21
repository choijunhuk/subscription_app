import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import React from 'react';
import { ActivityIndicator, StyleSheet, useColorScheme, View } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';
import { LoginScreen } from '@/components/login-screen';
import { SetupNotice } from '@/components/setup-notice';
import { useSession } from '@/hooks/use-session';
import { isDemoMode } from '@/lib/config';
import { isSupabaseConfigured } from '@/lib/supabase';

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const { loading, signedIn } = useSession();

  let content: React.ReactNode;
  if (isDemoMode) {
    // 데모 모드: 가상 계정(you@example.com / 123456)으로 로그인해야 화면이 열린다.
    content = signedIn ? <AppTabs /> : <LoginScreen />;
  } else if (!isSupabaseConfigured) {
    content = <SetupNotice />;
  } else if (loading) {
    content = (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    );
  } else if (!signedIn) {
    content = <LoginScreen />;
  } else {
    content = <AppTabs />;
  }

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AnimatedSplashOverlay />
      {content}
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
