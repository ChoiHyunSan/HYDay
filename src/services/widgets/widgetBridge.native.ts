import { requireOptionalNativeModule } from 'expo';
import type { WidgetSnapshot } from './widgetTypes';

type HydayWidgetsNativeModule = {
  setSnapshot(json: string): Promise<void>;
  clearSnapshot(): Promise<void>;
};

let lastSentJson: string | null = null;

function getNativeModule(): HydayWidgetsNativeModule | null {
  try {
    return requireOptionalNativeModule<HydayWidgetsNativeModule>('HydayWidgets');
  } catch {
    return null;
  }
}

export function resetWidgetBridgeCache() {
  lastSentJson = null;
}

export async function syncHomeWidgets(snapshot: WidgetSnapshot): Promise<void> {
  const mod = getNativeModule();
  if (!mod) return;
  const serialized = JSON.stringify(snapshot);
  if (serialized === lastSentJson) return;
  try {
    await mod.setSnapshot(serialized);
    lastSentJson = serialized;
  } catch {
    // Non-fatal: widget updates must never interrupt foreground app state.
  }
}

export async function clearHomeWidgets(): Promise<void> {
  lastSentJson = null;
  const mod = getNativeModule();
  if (!mod) return;
  try {
    await mod.clearSnapshot();
  } catch {
    // Non-fatal on logout cleanup.
  }
}
