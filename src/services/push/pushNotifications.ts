import {
  PARTNER_PUSH_CHANNEL_ID,
  parsePushRoute,
  type DevicePushToken,
  type PushRoute,
} from './pushTypes';

export { PARTNER_PUSH_CHANNEL_ID, parsePushRoute };
export type { DevicePushToken, PushRoute };

export async function obtainDevicePushToken(): Promise<DevicePushToken | null> {
  return null;
}

export function subscribePushResponses(onRoute: (route: PushRoute) => void): () => void {
  void onRoute;
  return () => {};
}
