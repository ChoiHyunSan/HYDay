import type { WidgetSnapshot } from './widgetTypes';

export async function syncHomeWidgets(_snapshot: WidgetSnapshot): Promise<void> {
  // Home-screen widgets are only available on native mobile builds.
}

export async function clearHomeWidgets(): Promise<void> {
  // No-op on web.
}
