import * as notifications from 'expo-notifications';
import { Platform } from 'react-native';
import {
  PARTNER_PUSH_CHANNEL_ID,
  parsePushRoute,
  type DevicePushToken,
  type PushRoute,
} from './pushTypes';

export { PARTNER_PUSH_CHANNEL_ID, parsePushRoute };
export type { DevicePushToken, PushRoute };

async function ensurePartnerChannel() {
  if (Platform.OS === 'android') {
    await notifications.setNotificationChannelAsync(PARTNER_PUSH_CHANNEL_ID, {
      name: '파트너 활동 알림',
      importance: notifications.AndroidImportance.HIGH,
      sound: 'default',
    });
  }
}

export async function obtainDevicePushToken(): Promise<DevicePushToken | null> {
  try {
    await ensurePartnerChannel();
    const before = await notifications.getPermissionsAsync();
    const after = before.granted ? before : await notifications.requestPermissionsAsync();
    if (!after.granted) return null;

    const result = await notifications.getDevicePushTokenAsync();
    const token = typeof result?.data === 'string' ? result.data.trim() : '';
    if (!token) return null;

    return {
      token,
      platform: Platform.OS === 'ios' ? 'ios' : 'android',
    };
  } catch {
    return null;
  }
}

export function subscribePushResponses(onRoute: (route: PushRoute) => void): () => void {
  let active = true;
  const handledIds = new Set<string>();
  const dispatch = (response: notifications.NotificationResponse | null | undefined) => {
    if (!active) return;
    const id = response?.notification?.request?.identifier;
    if (id && handledIds.has(id)) return;
    const raw = response?.notification?.request?.content?.data as Record<string, unknown> | undefined;
    const route = parsePushRoute(raw);
    if (!route) return;
    if (id) handledIds.add(id);
    onRoute(route);
  };

  void notifications
    .getLastNotificationResponseAsync()
    .then(dispatch)
    .catch(() => {});

  const sub = notifications.addNotificationResponseReceivedListener(dispatch);
  return () => {
    active = false;
    sub.remove();
  };
}
