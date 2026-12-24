import { useState } from 'react';
import { ScrollView, StyleSheet, Switch, TextInput, View, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BrandTile } from '@/components/brand-tile';
import { ACCENT, Button, Card, Choice, Field, Notice } from '@/components/ui';
import { BottomTabInset, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  type ParsedPayment,
  type ParseWarning,
  localToday,
  parsePayment,
} from '@/lib/backend';
import {
  buildPayment,
  draftFromParsed,
  draftFromPartial,
  type Draft,
  FAIL_REASON_TEXT,
  WARNING_TEXT,
} from '@/lib/draft';
import { describeError } from '@/lib/errors';
import { registerPayment } from '@/lib/data';
import { CATEGORY_LABEL, CYCLE_LABEL } from '@/lib/format';

type Review = {
  mode: 'parsed' | 'manual';
  draft: Draft;
  confidence: 'high' | 'low' | null;
  warnings: ParseWarning[];
  notice: string | null;
  maskedText: string;
  formError: string | null;
};

const CATEGORY_OPTIONS = (Object.keys(CATEGORY_LABEL) as (keyof typeof CATEGORY_LABEL)[]).map((value) => ({
  value,
  label: CATEGORY_LABEL[value],
}));

const CYCLE_OPTIONS = (Object.keys(CYCLE_LABEL) as (keyof typeof CYCLE_LABEL)[]).map((value) => ({
  value,
  label: CYCLE_LABEL[value],
}));

export default function AddPaymentScreen() {
  const theme = useTheme();
  const [text, setText] = useState('');
  const [review, setReview] = useState<Review | null>(null);
  const [inputNotice, setInputNotice] = useState<{ tone: 'info' | 'error' | 'success'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  function analyze() {
    setInputNotice(null);
    const result = parsePayment(text, localToday());

    if (result.ok) {
      setReview(toReview('parsed', result.payment, result.confidence, result.warnings, result.maskedText, null));
      return;
    }

    if (result.reason === 'cancelled') {
      // 돈이 나가지 않은 문자는 수동 입력으로 넘기지 않는다.
      setInputNotice({
        tone: 'info',
        text: '취소·거절·환불 등 돈이 나가지 않은 문자입니다. 저장하지 않았습니다.',
      });
      return;
    }

    if (result.reason === 'empty') {
      setInputNotice({ tone: 'error', text: FAIL_REASON_TEXT.empty });
      return;
    }

    setReview({
      mode: 'manual',
      draft: draftFromPartial(result.partial),
      confidence: null,
      warnings: [],
      notice: FAIL_REASON_TEXT[result.reason] ?? '자동으로 읽지 못했습니다. 직접 입력해 주세요.',
      maskedText: result.maskedText,
      formError: null,
    });
  }

  function startManual() {
    setInputNotice(null);
    setReview({
      mode: 'manual',
      draft: draftFromPartial({}),
      confidence: null,
      warnings: [],
      notice: null,
      maskedText: '',
      formError: null,
    });
  }

  function toReview(
    mode: 'parsed' | 'manual',
    payment: ParsedPayment,
    confidence: 'high' | 'low' | null,
    warnings: ParseWarning[],
    maskedText: string,
    notice: string | null,
  ): Review {
    return {
      mode,
      draft: draftFromParsed(payment),
      confidence,
      warnings,
      notice,
      maskedText,
      formError: null,
    };
  }

  function updateDraft(patch: Partial<Draft>) {
    setReview((r) => (r ? { ...r, draft: { ...r.draft, ...patch }, formError: null } : r));
  }

  async function save() {
    if (!review) return;
    const built = buildPayment(review.draft);
    if (!built.ok) {
      setReview({ ...review, formError: built.error });
      return;
    }

    setSaving(true);
    try {
      const result = await registerPayment(built.payment, {
        subscribe: review.draft.subscribe,
        source: review.mode === 'parsed' ? 'paste' : 'manual',
      });

      let message = '결제 기록을 저장했습니다.';
      if (result.duplicate) message = '이미 등록된 결제입니다.';
      else if (review.draft.subscribe && result.subscriptionId) message = '구독 목록에 추가했습니다.';
      else if (review.draft.subscribe) message = '결제를 저장했습니다. 다만 구독과 연결되지 않았습니다. (통화가 다르거나 해지된 구독)';

      setReview(null);
      setText('');
      setInputNotice({ tone: result.duplicate ? 'info' : 'success', text: message });
    } catch (e) {
      setReview((r) => (r ? { ...r, formError: describeError(e) } : r));
    } finally {
      setSaving(false);
    }
  }

  function backToInput() {
    setReview(null);
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.container} edges={['top']}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <ThemedText type="subtitle">결제 추가</ThemedText>

          {!review && (
            <>
              <ThemedText type="small" themeColor="textSecondary">
                결제 문자나 영수증 내용을 붙여넣으면 금액, 날짜, 서비스명을 찾아 드려요. 카드번호와 승인번호는 저장되지
                않습니다.
              </ThemedText>

              <TextInput
                value={text}
                onChangeText={setText}
                multiline
                textAlignVertical="top"
                placeholder="예) [Netflix] 승인 17,000원 11/25 12:00 ..."
                placeholderTextColor={theme.textSecondary}
                style={[styles.textArea, { color: theme.text, backgroundColor: theme.backgroundElement }]}
              />

              {inputNotice && <Notice tone={inputNotice.tone}>{inputNotice.text}</Notice>}

              <Button title="분석하기" onPress={analyze} disabled={text.trim() === ''} />
              <Pressable accessibilityRole="button" onPress={startManual} style={styles.linkWrap}>
                <ThemedText type="linkPrimary">직접 입력하기</ThemedText>
              </Pressable>
            </>
          )}

          {review && (
            <>
              {review.notice && <Notice tone="warning">{review.notice}</Notice>}
              {review.confidence === 'low' && (
                <Notice tone="warning">일부 값이 불확실합니다. 강조된 항목을 확인해 주세요.</Notice>
              )}
              {review.warnings.map((w) => (
                <Notice key={w} tone="warning">
                  {WARNING_TEXT[w]}
                </Notice>
              ))}

              <Card>
                <View style={styles.previewRow}>
                  <BrandTile
                    serviceKey={review.draft.serviceKey}
                    name={review.draft.name}
                    category={review.draft.category}
                    size={52}
                  />
                  <View style={styles.flex}>
                    <ThemedText type="smallBold">{review.draft.name.trim() || '서비스명을 입력해 주세요'}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {CATEGORY_LABEL[review.draft.category]} · {CYCLE_LABEL[review.draft.cycle]}
                    </ThemedText>
                  </View>
                </View>
              </Card>

              {review.maskedText !== '' && (
                <Card>
                  <ThemedText type="small" themeColor="textSecondary">
                    마스킹된 미리보기 (저장되지 않습니다)
                  </ThemedText>
                  <ThemedText type="small" style={styles.masked}>
                    {review.maskedText}
                  </ThemedText>
                </Card>
              )}

              <Field
                label="서비스명"
                value={review.draft.name}
                onChangeText={(v) => updateDraft({ name: v })}
                placeholder="예) 넷플릭스, iCloud+"
                maxLength={80}
                style={review.warnings.includes('unknown_merchant') || review.warnings.includes('aggregator') ? styles.highlight : undefined}
              />
              <View style={styles.twoCol}>
                <View style={styles.flex}>
                  <Field
                    label="금액"
                    value={review.draft.amount}
                    onChangeText={(v) => updateDraft({ amount: v })}
                    keyboardType="decimal-pad"
                    placeholder="17000"
                    style={review.warnings.includes('multiple_amounts') ? styles.highlight : undefined}
                  />
                </View>
                <View style={styles.currencyCol}>
                  <Field
                    label="통화"
                    value={review.draft.currency}
                    onChangeText={(v) => updateDraft({ currency: v.toUpperCase() })}
                    autoCapitalize="characters"
                    maxLength={3}
                    placeholder="KRW"
                  />
                </View>
              </View>
              <Field
                label="결제일 (YYYY-MM-DD)"
                value={review.draft.paidOn}
                onChangeText={(v) => updateDraft({ paidOn: v })}
                placeholder="2026-12-18"
                style={review.warnings.includes('multiple_dates') ? styles.highlight : undefined}
              />
              <Field
                label="카드 끝 4자리 (선택)"
                value={review.draft.cardLast4}
                onChangeText={(v) => updateDraft({ cardLast4: v.replace(/\D/g, '').slice(0, 4) })}
                keyboardType="number-pad"
                maxLength={4}
                placeholder="1234"
              />

              <View style={styles.field}>
                <ThemedText type="smallBold" themeColor="textSecondary">
                  결제 주기
                </ThemedText>
                <Choice options={CYCLE_OPTIONS} value={review.draft.cycle} onChange={(v) => updateDraft({ cycle: v })} />
              </View>

              <View style={styles.field}>
                <ThemedText type="smallBold" themeColor="textSecondary">
                  카테고리
                </ThemedText>
                <Choice
                  options={CATEGORY_OPTIONS}
                  value={review.draft.category}
                  onChange={(v) => updateDraft({ category: v })}
                />
              </View>

              <View style={[styles.switchRow, { backgroundColor: theme.backgroundElement }]}>
                <View style={styles.flex}>
                  <ThemedText type="smallBold">구독으로 등록</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    끄면 결제 기록만 남깁니다. 같은 서비스가 반복되면 구독 후보로 나타납니다.
                  </ThemedText>
                </View>
                <Switch
                  value={review.draft.subscribe}
                  onValueChange={(v) => updateDraft({ subscribe: v })}
                  trackColor={{ true: ACCENT }}
                />
              </View>

              {review.formError && <Notice tone="error">{review.formError}</Notice>}

              <Button title="저장" onPress={save} loading={saving} disabled={saving} />
              <Button title="다시 입력" variant="secondary" onPress={backToInput} disabled={saving} />
            </>
          )}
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
  textArea: {
    minHeight: 160,
    borderRadius: 12,
    padding: Spacing.three,
    fontSize: 16,
  },
  linkWrap: { alignSelf: 'center', padding: Spacing.two },
  masked: { lineHeight: 20, marginTop: Spacing.one },
  field: { gap: Spacing.one },
  twoCol: { flexDirection: 'row', gap: Spacing.three },
  flex: { flex: 1 },
  currencyCol: { width: 96 },
  highlight: { borderWidth: 1.5, borderColor: '#d98a00' },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: 16,
  },
});
