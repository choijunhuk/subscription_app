import { useState } from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button, Notice, Sheet } from '@/components/ui';
import { BottomTabInset, Spacing } from '@/constants/theme';
import { useReminderPermission } from '@/hooks/use-reminder-permission';
import { useSession } from '@/hooks/use-session';
import { isDemoMode } from '@/lib/config';
import { describeError } from '@/lib/errors';
import { fetchSubscriptions, signOutUser } from '@/lib/data';
import { activeSubscriptionViews } from '@/lib/insights';
import {
  type PermissionState,
  sendTestReminder,
  syncPaymentReminders,
} from '@/lib/notifications';

const PERMISSION_TEXT: Record<PermissionState, string> = {
  granted: '결제 전날처럼 구독마다 정한 날 오전 9시에 알려드려요. 시점은 구독 탭에서 서비스를 눌러 바꿀 수 있어요.',
  denied: '알림이 막혀 있어요. 기기 설정에서 허용하면 결제 전에 알려드려요.',
  undetermined: '알림을 켜면 결제 전에 미리 알려드려요.',
  unsupported: '웹에서는 알림을 보낼 수 없어요. 휴대폰 앱에서 켜 주세요.',
};

export default function SettingsScreen() {
  const { email } = useSession();
  const { permission, request } = useReminderPermission();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);

  async function enableReminders() {
    setBusy(true);
    setMessage(null);
    try {
      if (permission === 'denied') {
        await Linking.openSettings();
        return;
      }
      await request();
      await syncPaymentReminders(activeSubscriptionViews(await fetchSubscriptions()));
    } catch (e) {
      setMessage({ tone: 'error', text: describeError(e) });
    } finally {
      setBusy(false);
    }
  }

  async function testReminder() {
    setMessage(null);
    try {
      const [next] = activeSubscriptionViews(await fetchSubscriptions());
      if (!next) {
        setMessage({ tone: 'info', text: '구독을 하나 추가한 뒤에 시험해 보세요.' });
        return;
      }
      await sendTestReminder(next);
      setMessage({ tone: 'info', text: '3초 뒤에 알림이 와요.' });
    } catch (e) {
      setMessage({ tone: 'error', text: describeError(e) });
    }
  }

  async function signOut() {
    setBusy(true);
    setMessage(null);
    try {
      await signOutUser();
      // 로그아웃한 사람의 결제 알림이 이 기기에 남지 않게 한다.
      await syncPaymentReminders([]).catch(() => undefined);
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
          <ThemedText style={styles.title}>설정</ThemedText>
          <Sheet style={styles.sheet}>
            {message && <Notice tone={message.tone}>{message.text}</Notice>}

            <View style={styles.section}>
              <ThemedText style={styles.heading}>결제 알림</ThemedText>
              <ThemedText themeColor="textSecondary">{PERMISSION_TEXT[permission]}</ThemedText>
              {(permission === 'undetermined' || permission === 'denied') && (
                <Button
                  title={permission === 'denied' ? '기기 설정 열기' : '알림 켜기'}
                  onPress={enableReminders}
                  loading={busy}
                />
              )}
              {permission === 'granted' && (
                <Button title="테스트 알림 보내기" variant="secondary" onPress={testReminder} disabled={busy} />
              )}
            </View>

            <View style={styles.section}>
              <ThemedText style={styles.heading}>개인정보</ThemedText>
              <ThemedText themeColor="textSecondary">
                결제 문자 원문은 저장하지 않아요. 카드번호와 승인번호는 읽기 전에 지워요.
              </ThemedText>
            </View>

            <View style={styles.section}>
              <ThemedText style={styles.heading}>계정</ThemedText>
              <ThemedText themeColor="textSecondary">{account}</ThemedText>
              <Button title="로그아웃" variant="secondary" onPress={signOut} disabled={busy} />
            </View>
          </Sheet>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { flexGrow: 1 },
  title: { fontSize: 30, lineHeight: 40, fontWeight: 800, letterSpacing: -0.5, padding: 20 },
  sheet: { gap: Spacing.five, paddingBottom: BottomTabInset + Spacing.five },
  section: { gap: 12 },
  heading: { fontSize: 20, lineHeight: 28, fontWeight: 700 },
});
