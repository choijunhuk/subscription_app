// 결제일 알림 예약. 기기 안에서만 동작하며 서버를 거치지 않는다.
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import { formatMoney } from '@/lib/format';
import { reminderDate, type SubView } from '@/lib/insights';

/** 알림 시각: 결제 당일 아침 9시. */
const REMIND_HOUR = 9;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export type PermissionState = 'granted' | 'denied' | 'undetermined' | 'unsupported';

export async function getReminderPermission(): Promise<PermissionState> {
  if (Platform.OS === 'web') return 'unsupported';
  const { status } = await Notifications.getPermissionsAsync();
  return status;
}

export async function requestReminderPermission(): Promise<PermissionState> {
  if (Platform.OS === 'web') return 'unsupported';
  const { status } = await Notifications.requestPermissionsAsync();
  return status;
}

/**
 * 활성 구독의 알림을 전부 다시 예약한다. 구독이 바뀔 때마다 호출한다.
 * 권한이 없으면 아무것도 예약하지 않고 false를 돌려준다.
 */
export async function syncPaymentReminders(views: SubView[]): Promise<boolean> {
  if (Platform.OS === 'web') return false;

  const { status } = await Notifications.getPermissionsAsync();
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (status !== 'granted') return false;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('payment-reminders', {
      name: '결제일 알림',
      importance: AndroidImportance.DEFAULT,
    });
  }

  const now = new Date();
  for (const view of views) {
    const on = reminderDate(view);
    if (!on || view.notifyDays === null) continue;

    const [y, m, d] = on.split('-').map(Number);
    const when = new Date(y, m - 1, d, REMIND_HOUR, 0, 0);
    if (when.getTime() <= now.getTime()) continue;

    const days = view.notifyDays === 0 ? '오늘' : `${view.notifyDays}일 뒤`;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: `${view.name} 결제 예정`,
        body: `${days} 결제됩니다. ${formatMoney(view.amount, view.currency)}`,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: when,
      },
    });
  }
  return true;
}
