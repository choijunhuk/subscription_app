import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button, Card, Notice } from '@/components/ui';
import { BottomTabInset, Spacing } from '@/constants/theme';
import { useSession } from '@/hooks/use-session';
import { isDemoMode } from '@/lib/config';
import { describeError } from '@/lib/errors';
import { signOutUser } from '@/lib/data';
import {
  getReminderPermission,
  type PermissionState,
  requestReminderPermission,
} from '@/lib/notifications';

const PERMISSION_TEXT: Record<PermissionState, string> = {
  granted: '허용됨',
  denied: '거부됨 (기기 설정에서 허용해 주세요)',
  undetermined: '아직 묻지 않음',
  unsupported: '이 환경에서는 지원하지 않습니다',
};

export default function SettingsScreen() {
  const { email } = useSession();
  const [permission, setPermission] = useState<PermissionState>('undetermined');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);

  useEffect(() => {
    getReminderPermission().then(setPermission).catch(() => setPermission('unsupported'));
  }, []);

  async function askPermission() {
    setBusy(true);
    setMessage(null);
    try {
      setPermission(await requestReminderPermission());
    } catch (e) {
      setMessage({ tone: 'error', text: describeError(e) });
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    setMessage(null);
    try {
      await signOutUser();
    } catch (e) {
      setMessage({ tone: 'error', text: describeError(e) });
      setBusy(false);
    }
  }

  const account = isDemoMode ? `데모 계정 (${email ?? '로그인 전'})` : (email ?? '알 수 없음');

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.container} edges={['top']}>
        <ScrollView contentContainerStyle={styles.content}>
          <ThemedText type="subtitle">설정</ThemedText>

          {message && <Notice tone={message.tone}>{message.text}</Notice>}

          <Card>
            <ThemedText type="smallBold">계정</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {account}
            </ThemedText>
          </Card>

          <Card>
            <ThemedText type="smallBold">결제일 알림</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              권한: {PERMISSION_TEXT[permission]}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              구독마다 알림 기간을 구독 탭에서 정할 수 있습니다. 결제 당일 오전 9시에 미리 알려 줍니다.
            </ThemedText>
            {permission !== 'granted' && permission !== 'unsupported' && (
              <View style={styles.gap}>
                <Button title="알림 권한 요청" onPress={askPermission} loading={busy} disabled={busy} />
              </View>
            )}
          </Card>

          <Card>
            <ThemedText type="smallBold">정보</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              결제 문자 원문은 저장하지 않습니다. 카드번호와 승인번호는 분석 전에 지웁니다.
            </ThemedText>
          </Card>

          <Button title="로그아웃" variant="secondary" onPress={signOut} disabled={busy} loading={busy} />
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: {
    padding: Spacing.four,
    gap: Spacing.three,
    paddingBottom: BottomTabInset + Spacing.four,
  },
  gap: { marginTop: Spacing.two },
});
