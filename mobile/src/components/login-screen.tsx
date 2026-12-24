import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, type TextInputInstance, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Field, Notice } from '@/components/ui';
import { ServiceLogo } from '@/components/service-logo';
import { SocialButtons } from '@/components/social-buttons';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { DEMO_EMAIL, demoAuth } from '@/lib/demo-auth';
import { isDemoMode } from '@/lib/config';
import { describeError } from '@/lib/errors';
import { type Social, signInWithSocial } from '@/lib/social-login';
import { getSupabase } from '@/lib/supabase';

const SHOWCASE = ['netflix', 'youtube_premium', 'spotify', 'tving', 'coupang_wow'];

/**
 * 이메일+비밀번호 로그인·가입 화면.
 * 데모 모드에서는 가상 계정만 통과한다. 로그인되면 상위 레이아웃이 탭 화면으로 바꾼다.
 */
export function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const passwordRef = useRef<TextInputInstance>(null);
  const [busy, setBusy] = useState<'in' | 'up' | Social | null>(null);
  const [message, setMessage] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);

  const canSubmit = email.trim() !== '' && password !== '' && busy === null;

  async function signIn() {
    setBusy('in');
    setMessage(null);
    try {
      if (isDemoMode) {
        if (!demoAuth.signIn(email, password)) {
          setMessage({ tone: 'error', text: `데모 계정으로만 로그인할 수 있습니다. (${DEMO_EMAIL} / 123456)` });
        }
        return;
      }
      const { error } = await getSupabase().auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw error;
    } catch (e) {
      setMessage({ tone: 'error', text: describeError(e) });
    } finally {
      setBusy(null);
    }
  }

  async function signInSocial(social: Social) {
    setBusy(social);
    setMessage(null);
    try {
      if (isDemoMode) demoAuth.signInAsSample();
      else await signInWithSocial(social);
    } catch (e) {
      setMessage({ tone: 'error', text: describeError(e) });
    } finally {
      setBusy(null);
    }
  }

  async function signUp() {
    setBusy('up');
    setMessage(null);
    try {
      if (isDemoMode) {
        setMessage({ tone: 'info', text: `데모 모드에서는 회원가입이 없습니다. ${DEMO_EMAIL} / 123456으로 로그인해 주세요.` });
        return;
      }
      const { data, error } = await getSupabase().auth.signUp({
        email: email.trim(),
        password,
      });
      if (error) throw error;
      // 이메일 확인이 켜져 있으면 세션이 바로 생기지 않는다.
      if (!data.session) {
        setMessage({ tone: 'info', text: '가입 확인 메일을 보냈습니다. 메일의 링크를 누른 뒤 로그인해 주세요.' });
      }
    } catch (e) {
      setMessage({ tone: 'error', text: describeError(e) });
    } finally {
      setBusy(null);
    }
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safe}>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets>
          <View style={styles.logos} accessible={false}>
            {SHOWCASE.map((key) => (
              <ServiceLogo key={key} serviceKey={key} name={key} size={56} />
            ))}
          </View>
          <ThemedText style={styles.title}>{'내 구독료,\n언제 얼마나 나갈까요?'}</ThemedText>
          <ThemedText themeColor="textSecondary">결제 문자를 붙여넣으면 정리하고, 결제 전에 알려드려요.</ThemedText>

          {isDemoMode && (
            <Notice tone="info">
              테스트 버전이에요. 카카오·Google·네이버 버튼을 누르면 샘플 계정으로 들어가요. 이메일은 {DEMO_EMAIL}, 비밀번호는 123456이에요.
            </Notice>
          )}

          {message && <Notice tone={message.tone}>{message.text}</Notice>}

          <SocialButtons busy={busy} onPress={signInSocial} />

          <Field
            label="이메일"
            next={passwordRef}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            textContentType="emailAddress"
            placeholder="you@example.com"
          />
          <Field
            ref={passwordRef}
            label="비밀번호"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            textContentType="password"
            placeholder="6자 이상"
            returnKeyType="go"
            onSubmitEditing={() => canSubmit && void signIn()}
          />

          <Button title="로그인" onPress={signIn} disabled={!canSubmit} loading={busy === 'in'} />
          <Button
            title="회원가입"
            variant="secondary"
            onPress={signUp}
            disabled={!canSubmit}
            loading={busy === 'up'}
          />
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safe: { flex: 1 },
  logos: { flexDirection: 'row', gap: 12 },
  title: { fontSize: 30, lineHeight: 40, fontWeight: 800, letterSpacing: -0.5 },
  content: {
    padding: 20,
    gap: Spacing.three,
    justifyContent: 'center',
    flexGrow: 1,
  },
});
