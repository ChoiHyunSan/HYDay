export type PushRoute =
  | { type: 'daylog'; daylogId: string; date?: string }
  | { type: 'comment'; daylogId: string; commentId?: string }
  | { type: 'schedule'; scheduleId?: string; date?: string }
  | { type: 'memo'; memoId?: string };

export type DevicePushToken = {
  token: string;
  platform: 'android' | 'ios';
};

export const PARTNER_PUSH_CHANNEL_ID = 'hyday-partner-activity';

function str(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

export function parsePushRoute(data: Record<string, unknown> | null | undefined): PushRoute | null {
  if (!data || typeof data !== 'object') return null;
  const type = str(data.type);
  if (type === 'daylog') {
    const daylogId = str(data.daylogId);
    return daylogId ? { type: 'daylog', daylogId, date: str(data.date) } : null;
  }
  if (type === 'comment') {
    const daylogId = str(data.daylogId);
    return daylogId ? { type: 'comment', daylogId, commentId: str(data.commentId) } : null;
  }
  if (type === 'schedule') {
    return { type: 'schedule', scheduleId: str(data.scheduleId), date: str(data.date) };
  }
  if (type === 'memo') {
    return { type: 'memo', memoId: str(data.memoId) };
  }
  return null;
}

export async function obtainDevicePushToken(): Promise<DevicePushToken | null> {
  return null;
}

export function subscribePushResponses(onRoute: (route: PushRoute) => void): () => void {
  void onRoute;
  return () => {};
}
