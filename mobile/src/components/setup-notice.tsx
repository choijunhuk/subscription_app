import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Notice } from '@/components/ui';
import { Spacing } from '@/constants/theme';

/** Supabase 환경 변수가 없을 때 보여 주는 안내 화면. */
export function SetupNotice() {
  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.container}>
        <ScrollView contentContainerStyle={styles.content}>
          <ThemedText type="subtitle">설정이 필요합니다</ThemedText>
          <Notice tone="warning">
            mobile/.env.local 파일이 없거나 값이 비어 있습니다. .env.example을 복사해 .env.local로 만들고, Supabase
            프로젝트의 URL과 anon key를 넣은 뒤 Expo 서버를 다시 시작해 주세요.
          </Notice>
          <ThemedText type="small" themeColor="textSecondary">
            EXPO_PUBLIC_SUPABASE_URL{'\n'}EXPO_PUBLIC_SUPABASE_ANON_KEY
          </ThemedText>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.four, gap: Spacing.three },
});
