import { useEffect } from 'react';
import { Platform } from 'react-native';
import { router } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { registerPushToken } from '@/api/users';
import type { Role } from '@/domain/roles';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

function open(data: Record<string, unknown> | undefined, role: Role) {
  const lead = typeof data?.lead_id === 'string' ? data.lead_id : null;
  if (lead) router.push(role === 'telecaller' ? `/calls/lead/${lead}` : `/admin/leads/${lead}`);
}

/**
 * Asks once for permission, registers this phone for notifications and opens the lead when one is tapped.
 * Does nothing (quietly) if Firebase isn't set up in this build yet.
 */
export function usePush(userId: string | null, role: Role | null) {
  useEffect(() => {
    if (!userId || !role || Platform.OS !== 'android') return;
    let cancelled = false;
    (async () => {
      try {
        await Notifications.setNotificationChannelAsync('leads', {
          name: 'New leads', importance: Notifications.AndroidImportance.MAX, sound: 'default', vibrationPattern: [0, 250, 150, 250], lightColor: '#FFC800',
        });
        await Notifications.setNotificationChannelAsync('jobs', { name: 'Jobs', importance: Notifications.AndroidImportance.HIGH, sound: 'default' });
        let perm = await Notifications.getPermissionsAsync();
        if (!perm.granted && perm.canAskAgain) perm = await Notifications.requestPermissionsAsync();
        if (!perm.granted || cancelled) return;
        const t = await Notifications.getDevicePushTokenAsync();
        if (!cancelled && typeof t.data === 'string') await registerPushToken(t.data, 'android');
      } catch {
        // Firebase not configured in this build, or offline: try again next time the app opens.
      }
    })();
    const sub = Notifications.addNotificationResponseReceivedListener((r) => open(r.notification.request.content.data, role));
    const last = Notifications.getLastNotificationResponse();
    if (last) open(last.notification.request.content.data, role);
    return () => { cancelled = true; sub.remove(); };
  }, [userId, role]);
}
