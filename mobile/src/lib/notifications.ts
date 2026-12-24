// 결제일 알림 예약. 기기 안에서만 동작하며 서버를 거치지 않는다.
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import { localToday, myShare, upcomingReminders } from '@/lib/backend';
import { fetchSubscriptions } from '@/lib/data';
import { formatDayKo, formatMoney } from '@/lib/format';
import { activeSubscriptionViews, type SubView } from '@/lib/insights';

/** 알림 시각: 알림 날짜의 아침 9시. */
const REMIND_HOUR = 9;
const CHANNEL_ID = 'payment-reminders';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export type PermissionState = 'granted' | 'denied' | 'undetermined' | 'unsupported';

/** Android 13부터는 채널이 하나라도 있어야 권한 창이 뜬다. 그래서 권한을 묻기 전에 만든다. */
async function ensureChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: '결제일 알림',
      importance: AndroidImportance.DEFAULT,
    });
  } catch (e) {
    // Android용 Expo Go에서는 채널 함수가 실패한다(expo/expo#53907). 이때는 기본 채널로 알림이 온다.
    console.warn('알림 채널을 만들지 못했습니다.', e);
  }
}

/** Android 13부터는 한 번도 묻지 않은 상태도 'denied'로 온다. 다시 물을 수 있으면 아직 안 물은 것으로 본다. */
function toPermissionState({ status, granted, canAskAgain }: Notifications.NotificationPermissionsStatus): PermissionState {
  return status === 'denied' && !granted && canAskAgain ? 'undetermined' : status;
}

export async function getReminderPermission(): Promise<PermissionState> {
  if (Platform.OS === 'web') return 'unsupported';
  return toPermissionState(await Notifications.getPermissionsAsync());
}

export async function requestReminderPermission(): Promise<PermissionState> {
  if (Platform.OS === 'web') return 'unsupported';
  await ensureChannel();
  return toPermissionState(await Notifications.requestPermissionsAsync());
}

function reminderContent(view: SubView, billingOn: string, daysBefore: number) {
  const when = daysBefore === 0 ? '오늘' : daysBefore === 1 ? '내일' : `${daysBefore}일 뒤 (${formatDayKo(billingOn)})`;
  const share = view.splitCount > 1 ? ` 내 몫은 ${formatMoney(myShare(view), view.currency)}이에요.` : '';
  return {
    title: `${view.name} 결제 예정`,
    body: `${when} ${formatMoney(view.amount, view.currency)} 결제돼요.${share}`,
  };
}

async function reschedule(views: SubView[]): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();
  if ((await getReminderPermission()) !== 'granted') return;
  await ensureChannel();

  const skipToday = new Date().getHours() >= REMIND_HOUR;
  for (const { item, billingOn, remindOn } of upcomingReminders(views, localToday(), { skipToday })) {
    const [y, m, d] = remindOn.split('-').map(Number);
    const when = new Date(y, m - 1, d, REMIND_HOUR, 0, 0);
    await Notifications.scheduleNotificationAsync({
      identifier: `${item.id}:${billingOn}`,
      content: reminderContent(item, billingOn, item.notifyDays ?? 0),
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: when, channelId: CHANNEL_ID },
    });
  }
}

// 화면이 연달아 새로고침해도 예약이 섞이지 않도록 한 번에 하나씩 처리한다.
let queue: Promise<void> = Promise.resolve();

function enqueue(job: () => Promise<void>): Promise<void> {
  if (Platform.OS === 'web') return Promise.resolve();
  queue = queue.catch(() => undefined).then(job);
  return queue;
}

/** 알림을 전부 다시 예약한다. 구독이 바뀔 때마다 호출한다. 빈 목록을 넘기면 예약을 모두 지운다. */
export function syncPaymentReminders(views: SubView[]): Promise<void> {
  return enqueue(() => reschedule(views));
}

/**
 * 저장된 구독을 다시 읽어 알림을 예약한다.
 * 읽기까지 순서대로 처리해야, 읽는 사이에 로그아웃해도 지운 알림이 되살아나지 않는다.
 */
export function refreshPaymentReminders(): Promise<void> {
  return enqueue(async () => reschedule(activeSubscriptionViews(await fetchSubscriptions())));
}

/** 예약 실패는 화면을 막지 않되 기록은 남긴다. */
export function logReminderError(e: unknown): void {
  console.warn('결제 알림을 예약하지 못했습니다.', e);
}

/** 실제 알림이 어떻게 보이는지 3초 뒤에 한 번 보낸다. */
export async function sendTestReminder(view: SubView): Promise<void> {
  await ensureChannel();
  await Notifications.scheduleNotificationAsync({
    content: reminderContent(view, view.nextBillingOn, view.dDay),
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 3, channelId: CHANNEL_ID },
  });
}
