// 결제일 알림 예약. 기기 안에서만 동작하며 서버를 거치지 않는다.
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import { localToday, upcomingReminders } from '@/lib/backend';
import { formatDayKo, formatMoney } from '@/lib/format';
import type { SubView } from '@/lib/insights';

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
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: '결제일 알림',
    importance: AndroidImportance.DEFAULT,
  });
}

export async function getReminderPermission(): Promise<PermissionState> {
  if (Platform.OS === 'web') return 'unsupported';
  const { status } = await Notifications.getPermissionsAsync();
  return status;
}

export async function requestReminderPermission(): Promise<PermissionState> {
  if (Platform.OS === 'web') return 'unsupported';
  await ensureChannel();
  const { status } = await Notifications.requestPermissionsAsync();
  return status;
}

function reminderContent(view: SubView, billingOn: string, daysBefore: number) {
  const when = daysBefore === 0 ? '오늘' : daysBefore === 1 ? '내일' : `${daysBefore}일 뒤 (${formatDayKo(billingOn)})`;
  return {
    title: `${view.name} 결제 예정`,
    body: `${when} ${formatMoney(view.amount, view.currency)} 결제돼요.`,
  };
}

async function reschedule(views: SubView[]): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();
  if ((await getReminderPermission()) !== 'granted') return;
  await ensureChannel();

  const now = Date.now();
  for (const { item, billingOn, remindOn } of upcomingReminders(views, localToday())) {
    const [y, m, d] = remindOn.split('-').map(Number);
    const when = new Date(y, m - 1, d, REMIND_HOUR, 0, 0);
    if (when.getTime() <= now) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: `${item.id}:${billingOn}`,
      content: reminderContent(item, billingOn, item.notifyDays ?? 0),
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: when, channelId: CHANNEL_ID },
    });
  }
}

// 화면이 연달아 새로고침해도 예약이 섞이지 않도록 한 번에 하나씩 처리한다.
let queue: Promise<void> = Promise.resolve();

/** 알림을 전부 다시 예약한다. 구독이 바뀔 때마다 호출한다. 빈 목록을 넘기면 예약을 모두 지운다. */
export function syncPaymentReminders(views: SubView[]): Promise<void> {
  if (Platform.OS === 'web') return Promise.resolve();
  queue = queue.catch(() => undefined).then(() => reschedule(views));
  return queue;
}

/** 실제 알림이 어떻게 보이는지 3초 뒤에 한 번 보낸다. */
export async function sendTestReminder(view: SubView): Promise<void> {
  await ensureChannel();
  await Notifications.scheduleNotificationAsync({
    content: reminderContent(view, view.nextBillingOn, view.dDay),
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 3, channelId: CHANNEL_ID },
  });
}
