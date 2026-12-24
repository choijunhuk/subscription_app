import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState } from 'react-native';

import { getReminderPermission, type PermissionState, requestReminderPermission } from '@/lib/notifications';

/** 알림 권한 상태. 다른 탭이나 기기 설정에서 바꾸고 돌아와도 최신 값을 보여 준다. */
export function useReminderPermission() {
  const [permission, setPermission] = useState<PermissionState>('unsupported');

  useFocusEffect(
    useCallback(() => {
      const refresh = () => {
        getReminderPermission().then(setPermission).catch(() => undefined);
      };
      refresh();
      const sub = AppState.addEventListener('change', (state) => {
        if (state === 'active') refresh();
      });
      return () => sub.remove();
    }, []),
  );

  const request = useCallback(async () => {
    const next = await requestReminderPermission();
    setPermission(next);
    return next;
  }, []);

  return { permission, request };
}
