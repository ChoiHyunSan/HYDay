export const WIDGET_SCHEMA_VERSION = 1 as const;
export const WIDGET_APP_GROUP = 'group.app.daytwo.mobile.widgets';
export const WIDGET_PREFS_NAME = 'hyday_widget_snapshot';
export const WIDGET_SNAPSHOT_KEY = 'snapshot_json';

export type WidgetRoute = {
  tab: 'home' | 'calendar';
  date?: string;
};

export type WidgetScheduleItem = {
  id: string;
  title: string;
  date: string;
  endDate: string;
  fill: string;
  ink: string;
};

export type WidgetSnapshot = {
  schemaVersion: typeof WIDGET_SCHEMA_VERSION;
  coupleName: string;
  firstDay: string;
  includeFirstDay: boolean;
  sharedBubble: string;
  schedules: WidgetScheduleItem[];
  stickers: Record<string, string>;
  holidays: Record<string, string>;
};
