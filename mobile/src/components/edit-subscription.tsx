import { useRef, useState } from 'react';
import { Modal, ScrollView, StyleSheet, type TextInputInstance, View } from 'react-native';

import { DateField } from '@/components/date-field';
import { ServiceLogo } from '@/components/service-logo';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Button, Choice, Field, Notice } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { Category } from '@/lib/backend';
import { type SubscriptionPatch, updateSubscription } from '@/lib/data';
import { checkNameAndAmount, DATE_ERROR, isValidDate } from '@/lib/draft';
import { describeError } from '@/lib/errors';
import { CATEGORY_OPTIONS, CYCLE_OPTIONS, formatMoney } from '@/lib/format';
import type { SubView } from '@/lib/insights';

const SPLIT_OPTIONS = ['1', '2', '3', '4', '5', '6'].map((value) => ({
  value,
  label: value === '1' ? '혼자' : `${value}명`,
}));

/** 구독 내용을 고치는 창. 열 때마다 새로 만들어 이전 입력이 남지 않게 한다. */
export function EditSubscription({ view, onClose, onSaved }: { view: SubView; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(view.name);
  const [amount, setAmount] = useState(String(view.amount));
  const [paidOn, setPaidOn] = useState(view.anchor);
  const [cycle, setCycle] = useState(view.cycle);
  const [category, setCategory] = useState(view.category as Category);
  const [split, setSplit] = useState(String(view.splitCount));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const amountRef = useRef<TextInputInstance>(null);

  const people = Number(split);
  const amountNumber = Number(amount.replace(/,/g, ''));

  async function save() {
    const checked = checkNameAndAmount(name, amount);
    if (!checked.ok) {
      setError(checked.error);
      return;
    }
    if (!isValidDate(paidOn)) {
      setError(DATE_ERROR);
      return;
    }
    const patch: SubscriptionPatch = {
      name: checked.name,
      amount: checked.amount,
      billing_cycle: cycle,
      category,
      anchor_date: paidOn,
      // 첫 결제일은 최근 결제일보다 늦을 수 없다.
      started_on: paidOn < view.startedOn ? paidOn : view.startedOn,
    };
    // 나눠 내기 열이 아직 없는 DB에서도 나머지 값은 고칠 수 있게, 바꿨을 때만 보낸다.
    if (people !== view.splitCount) patch.split_count = people;

    setSaving(true);
    setError(null);
    try {
      await updateSubscription(view.id, patch);
      onSaved();
    } catch (e) {
      setError(describeError(e));
      setSaving(false);
    }
  }

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <ThemedView style={styles.flex}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
          <View style={styles.header}>
            <ServiceLogo serviceKey={view.serviceKey} name={name || view.name} size={60} />
            <ThemedText style={styles.title}>구독 수정</ThemedText>
          </View>

          <Field label="서비스명" next={amountRef} value={name} onChangeText={setName} maxLength={80} />
          <Field ref={amountRef} label={`금액 (${view.currency})`} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
          <DateField label="최근 결제일" value={paidOn} onChange={setPaidOn} />

          <View style={styles.field}>
            <ThemedText type="smallBold" themeColor="textSecondary">
              결제 주기
            </ThemedText>
            <Choice options={CYCLE_OPTIONS} value={cycle} onChange={setCycle} />
          </View>
          <View style={styles.field}>
            <ThemedText type="smallBold" themeColor="textSecondary">
              함께 내는 사람
            </ThemedText>
            <Choice options={SPLIT_OPTIONS} value={split} onChange={setSplit} />
            {people > 1 && amountNumber > 0 && (
              <ThemedText type="small" themeColor="textSecondary">
                나까지 {people}명이 나눠서 내 몫은 {formatMoney(amountNumber / people, view.currency)}이에요.
              </ThemedText>
            )}
          </View>
          <View style={styles.field}>
            <ThemedText type="smallBold" themeColor="textSecondary">
              카테고리
            </ThemedText>
            <Choice options={CATEGORY_OPTIONS} value={category} onChange={setCategory} />
          </View>

          {error && <Notice tone="error">{error}</Notice>}
          <Button title="저장" onPress={save} loading={saving} />
          <Button title="취소" variant="secondary" onPress={onClose} disabled={saving} />
        </ScrollView>
      </ThemedView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: 20, paddingTop: 28, gap: Spacing.three, paddingBottom: Spacing.six },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  title: { fontSize: 26, lineHeight: 36, fontWeight: 800 },
  field: { gap: Spacing.two },
});
