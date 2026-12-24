// 백엔드 모듈을 한 곳에서 다시 내보낸다. 화면 코드는 '@/lib/backend'에서 가져온다.
// 실제 구현은 저장소의 backend/src에 있다 (외부 패키지 없이 동작하는 순수 TypeScript).
export {
  parsePayment,
  toRegisterPaymentArgs,
  merchantKeyOf,
  maskSensitive,
  localToday,
  nextBillingDate,
  dDay,
  makeDate,
  addDays,
  addMonths,
  detectRecurring,
  toSaveSubscriptionArgs,
  buildReport,
  findService,
  paymentCalendar,
  upcomingReminders,
  findOverlaps,
  monthlyTotals,
  myShare,
  priceIncrease,
  yearlyCost,
  SERVICES,
} from '../../../backend/src';

export type {
  ParsedPayment,
  ParseResult,
  ParseWarning,
  ParseFailReason,
  BillingCycle,
  Category,
  DateString,
  SubscriptionCandidate,
  PaymentRow,
  Report,
  Totals,
  SubscriptionRow,
  ReportPaymentRow,
  Overlap,
  PriceIncrease,
} from '../../../backend/src';

export type { Database } from '../../../backend/src/database.types';
