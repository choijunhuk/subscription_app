import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Notice } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { isDemoMode } from '@/lib/config';
import { type Advice, fetchAdvice } from '@/lib/data';
import { describeError } from '@/lib/errors';

/** 버튼을 눌렀을 때만 AI에게 묻는다. 무엇을 보내는지 누르기 전에 알린다. */
export function AiAdvice() {
  const [advice, setAdvice] = useState<Advice | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function ask() {
    setLoading(true);
    setError(null);
    try {
      setAdvice(await fetchAdvice());
    } catch (e) {
      setError(describeError(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={styles.box}>
      <ThemedText style={styles.heading}>AI에게 물어보기</ThemedText>
      {advice && (
        <View style={styles.answer} accessibilityLiveRegion="polite">
          <ThemedText>{advice.summary}</ThemedText>
          {advice.suggestions.map((s) => (
            <View key={s.title}>
              <ThemedText style={styles.title}>{s.title}</ThemedText>
              <ThemedText themeColor="textSecondary">{s.detail}</ThemedText>
            </View>
          ))}
        </View>
      )}
      {error && <Notice tone="error">{error}</Notice>}
      <Button
        title={advice ? '다시 물어보기' : '구독료 줄일 방법 찾기'}
        variant={advice ? 'secondary' : 'primary'}
        loading={loading}
        onPress={() => void ask()}
      />
      <ThemedText type="small" themeColor="textSecondary">
        {isDemoMode
          ? '데모에서는 AI를 부르지 않고 예시 답을 보여 줘요.'
          : '구독 이름, 금액, 통화, 주기, 종류, 함께 내는 사람 수와 계산한 1년 비용만 Claude로 보내요. AI 답은 틀릴 수 있고, 하루에 다섯 번까지 쓸 수 있어요.'}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { marginTop: Spacing.five, gap: Spacing.three },
  heading: { fontSize: 20, lineHeight: 28, fontWeight: 700 },
  answer: { gap: Spacing.three },
  title: { fontSize: 16, lineHeight: 24, fontWeight: 700 },
});
