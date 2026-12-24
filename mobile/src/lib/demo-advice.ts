import { findOverlaps, yearlyCost } from '@/lib/backend';
import type { Advice } from '@/lib/data';
import { CATEGORY_LABEL, formatMoney, formatTotals } from '@/lib/format';
import type { SubView } from '@/lib/insights';

/** 데모에서는 AI를 부르지 않고, 샘플 구독으로 만든 예시 답을 보여 준다. */
export function demoAdvice(views: SubView[]): Advice {
  if (views.length === 0) return { summary: '아직 구독이 없어요. 구독을 추가하면 줄일 방법을 찾아 드려요.', suggestions: [] };

  const suggestions: Advice['suggestions'] = findOverlaps(views).map((o) => ({
    title: `${CATEGORY_LABEL[o.category as keyof typeof CATEGORY_LABEL] ?? o.category} 하나만 남기기`,
    detail: `${o.items.map((v) => v.name).join(', ')}에 매달 ${formatTotals(o.totals)}을 써요. 덜 보는 것부터 한 달 쉬어 보세요.`,
  }));
  const krw = views.filter((v) => v.currency === 'KRW' && v.splitCount === 1).sort((a, b) => yearlyCost(b) - yearlyCost(a))[0];
  if (krw) {
    suggestions.push({
      title: `${krw.name} 나눠 내기`,
      detail: `혼자 내면 1년에 ${formatMoney(yearlyCost(krw), krw.currency)}이에요. 함께 쓸 수 있는 요금제가 있는지 확인해 보세요.`,
    });
  }
  return { summary: `구독 ${views.length}개를 살펴봤어요.`, suggestions };
}
