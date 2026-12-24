import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { AppState, ScrollView, StyleSheet, Switch, TextInput, type TextInputInstance, View, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DateField } from '@/components/date-field';
import { ServiceLogo } from '@/components/service-logo';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button, Choice, Field, Notice } from '@/components/ui';
import { BottomTabInset, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  type ParsedPayment,
  type ParseWarning,
  localToday,
  parsePayment,
  SERVICES,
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
import { CATEGORY_OPTIONS, CYCLE_OPTIONS } from '@/lib/format';
import { logReminderError, refreshPaymentReminders } from '@/lib/notifications';
import { takeSharedText } from '@/lib/shared-text';

type Review = {
  mode: 'parsed' | 'manual';
  source: 'paste' | 'manual' | 'share';
  draft: Draft;
  confidence: 'high' | 'low' | null;
  warnings: ParseWarning[];
  notice: string | null;
  maskedText: string;
  formError: string | null;
};

// 결제 대행(Apple, Google Play)은 실제 서비스가 아니므로 고르는 목록에서 뺀다.
const PICKABLE_SERVICES = SERVICES.filter((s) => !s.aggregator);

export default function AddPaymentScreen() {
  const theme = useTheme();
  const [text, setText] = useState('');
  const [review, setReview] = useState<Review | null>(null);
  const [inputNotice, setInputNotice] = useState<{ tone: 'info' | 'error' | 'success'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [shareCount, setShareCount] = useState(0);
  const amountRef = useRef<TextInputInstance>(null);
  const currencyRef = useRef<TextInputInstance>(null);
  const cardRef = useRef<TextInputInstance>(null);

  // 다른 앱에서 공유한 문자는 붙여넣은 것처럼 바로 읽는다. 앱이 켜져 있을 때 공유하면 다시 앞으로 올 때 받는다.
  const openShared = useEffectEvent(() => {
    const shared = takeSharedText();
    if (!shared) return;
    setShareCount((n) => n + 1);
    setText(shared);
    analyze(shared, 'share');
  });
  // 저장하는 동안 온 문자는 저장이 끝난 뒤에 받는다. 먼저 받으면 저장이 끝나면서 지워진다.
  useEffect(() => {
    if (saving) return;
    openShared();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') openShared();
    });
    return () => subscription.remove();
  }, [saving]);

  function analyze(message: string, source: 'paste' | 'share') {
    setInputNotice(null);
    setReview(null);
    const result = parsePayment(message, localToday());

    if (result.ok) {
      setReview(toReview(source, result.payment, result.confidence, result.warnings, result.maskedText, null));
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
      source: source === 'share' ? 'share' : 'manual',
      draft: draftFromPartial(result.partial),
      confidence: null,
      warnings: [],
      notice: FAIL_REASON_TEXT[result.reason] ?? '자동으로 읽지 못했습니다. 직접 입력해 주세요.',
      maskedText: result.maskedText,
      formError: null,
    });
  }

  /** 서비스를 골랐으면 이름과 카테고리를 채운다. 안 골랐으면 빈 칸으로 시작한다. */
  function startManual(service?: (typeof SERVICES)[number]) {
    setInputNotice(null);
    setReview({
      mode: 'manual',
      source: 'manual',
      draft: service
        ? {
            ...draftFromPartial({
              name: service.name,
              merchant: service.name,
              merchantKey: service.key,
              serviceKey: service.key,
              category: service.category,
            }),
            subscribe: true,
          }
        : draftFromPartial({}),
      confidence: null,
      warnings: [],
      notice: null,
      maskedText: '',
      formError: null,
    });
  }

  function toReview(
    source: 'paste' | 'share',
    payment: ParsedPayment,
    confidence: 'high' | 'low' | null,
    warnings: ParseWarning[],
    maskedText: string,
    notice: string | null,
  ): Review {
    return {
      mode: 'parsed',
      source,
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
        source: review.source,
      });

      let message = '결제 기록을 저장했습니다.';
      if (result.duplicate) message = '이미 등록된 결제입니다.';
      else if (review.draft.subscribe && result.subscriptionId) message = '구독 목록에 추가했습니다.';
      else if (review.draft.subscribe) message = '결제를 저장했습니다. 다만 구독과 연결되지 않았습니다. (통화가 다르거나 해지된 구독)';

      setReview(null);
      setText('');
      setInputNotice({ tone: result.duplicate ? 'info' : 'success', text: message });
      // 구독 탭을 다시 열지 않아도 새 구독의 알림이 예약되게 한다.
      refreshPaymentReminders().catch(logReminderError);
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
        <ScrollView
          // 입력과 확인을 오갈 때 맨 위부터 보여 준다.
          // 공유를 새로 받으면 입력칸도 새로 만든다. 그러지 않으면 안드로이드가 다른 탭에서 돌아올 때 옛 글자를 되살린다.
          key={`${review ? 'review' : 'input'}-${shareCount}`}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets>
          <ThemedText style={styles.title}>{review ? '내용을 확인해 주세요' : '구독 추가'}</ThemedText>

          {!review && (
            <>
              <ThemedText themeColor="textSecondary">
                결제 문자를 붙여넣으면 서비스, 금액, 날짜를 찾아 드려요. 카드번호는 끝 4자리만 저장해요.
              </ThemedText>

              <TextInput
                value={text}
                onChangeText={setText}
                multiline
                textAlignVertical="top"
                placeholder="예) [Netflix] 승인 17,000원 11/25 12:00 ..."
                placeholderTextColor={theme.textSecondary}
                accessibilityLabel="결제 문자"
                style={[styles.textArea, { color: theme.text, backgroundColor: theme.backgroundElement, borderColor: theme.line }]}
              />

              {inputNotice && <Notice tone={inputNotice.tone}>{inputNotice.text}</Notice>}

              <Button title="문자에서 찾기" onPress={() => analyze(text, 'paste')} disabled={text.trim() === ''} />

              <ThemedText style={styles.heading}>서비스를 골라서 추가</ThemedText>
              <View style={styles.grid}>
                {PICKABLE_SERVICES.map((service) => (
                  <Pressable
                    key={service.key}
                    accessibilityRole="button"
                    accessibilityLabel={service.name}
                    onPress={() => startManual(service)}
                    style={({ pressed }) => [styles.pick, pressed && styles.pressed]}>
                    <ServiceLogo serviceKey={service.key} name={service.name} size={60} />
                    <ThemedText style={styles.pickName} numberOfLines={2}>
                      {service.name}
                    </ThemedText>
                  </Pressable>
                ))}
              </View>
              <Button title="목록에 없어요, 직접 입력" variant="secondary" onPress={() => startManual()} />
            </>
          )}

          {review && (
            <>
              <View style={styles.preview}>
                <ServiceLogo serviceKey={review.draft.serviceKey} name={review.draft.name} size={72} />
                <ThemedText style={styles.previewName} numberOfLines={2}>
                  {review.draft.name || '서비스명을 적어 주세요'}
                </ThemedText>
              </View>

              {review.notice && <Notice tone="warning">{review.notice}</Notice>}
              {review.confidence === 'low' && (
                <Notice tone="warning">일부 값이 불확실합니다. 강조된 항목을 확인해 주세요.</Notice>
              )}
              {review.warnings.map((w) => (
                <Notice key={w} tone="warning">
                  {WARNING_TEXT[w]}
                </Notice>
              ))}

              {review.maskedText !== '' && (
                <View>
                  <ThemedText type="smallBold" themeColor="textSecondary">
                    문자 내용 (저장하지 않아요)
                  </ThemedText>
                  <ThemedText type="small" style={styles.masked}>
                    {review.maskedText}
                  </ThemedText>
                </View>
              )}

              <Field
                label="서비스명"
                next={amountRef}
                value={review.draft.name}
                onChangeText={(v) => updateDraft({ name: v })}
                placeholder="예) 넷플릭스, iCloud+"
                maxLength={80}
                style={review.warnings.includes('unknown_merchant') || review.warnings.includes('aggregator') ? { borderColor: theme.due, borderWidth: 2 } : undefined}
              />
              <View style={styles.twoCol}>
                <View style={styles.flex}>
                  <Field
                    ref={amountRef}
                    label="금액"
                    next={currencyRef}
                    value={review.draft.amount}
                    onChangeText={(v) => updateDraft({ amount: v })}
                    keyboardType="decimal-pad"
                    placeholder="17000"
                    style={review.warnings.includes('multiple_amounts') ? { borderColor: theme.due, borderWidth: 2 } : undefined}
                  />
                </View>
                <View style={styles.currencyCol}>
                  <Field
                    ref={currencyRef}
                    label="통화"
                    next={cardRef}
                    value={review.draft.currency}
                    onChangeText={(v) => updateDraft({ currency: v.toUpperCase() })}
                    autoCapitalize="characters"
                    maxLength={3}
                    placeholder="KRW"
                  />
                </View>
              </View>
              <DateField
                label="결제일"
                value={review.draft.paidOn}
                onChange={(v) => updateDraft({ paidOn: v })}
                highlighted={review.warnings.includes('multiple_dates')}
              />
              <Field
                ref={cardRef}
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
                  trackColor={{ true: theme.accent }}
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
    padding: 20,
    gap: Spacing.three,
    paddingBottom: BottomTabInset + Spacing.four,
  },
  textArea: {
    minHeight: 120,
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: Spacing.three,
    fontSize: 17,
  },
  title: { fontSize: 30, lineHeight: 40, fontWeight: 800, letterSpacing: -0.5 },
  heading: { fontSize: 20, lineHeight: 28, fontWeight: 700, marginTop: Spacing.three },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 20 },
  pick: { width: '25%', alignItems: 'center', gap: 6, paddingHorizontal: 2 },
  pickName: { fontSize: 13, lineHeight: 17, textAlign: 'center' },
  pressed: { opacity: 0.6 },
  preview: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  previewName: { flex: 1, fontSize: 22, lineHeight: 30, fontWeight: 700 },
  masked: { lineHeight: 20, marginTop: Spacing.one },
  field: { gap: Spacing.one },
  twoCol: { flexDirection: 'row', gap: Spacing.three },
  flex: { flex: 1 },
  currencyCol: { width: 96 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: 16,
  },
});
