package app.daytwo.mobile.widgets

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class HydayWidgetsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("HydayWidgets")

    AsyncFunction("setSnapshot") { json: String ->
      val context = appContext.reactContext
      if (context != null) {
        WidgetSnapshotStore.saveRaw(context, json)
        DdayWidgetProvider.updateAll(context)
        CalendarWidgetProvider.updateAll(context)
        WidgetMidnightScheduler.scheduleNextMidnight(context)
      }
    }

    AsyncFunction("clearSnapshot") {
      val context = appContext.reactContext
      if (context != null) {
        WidgetSnapshotStore.clear(context)
        DdayWidgetProvider.updateAll(context)
        CalendarWidgetProvider.updateAll(context)
      }
    }

    AsyncFunction("getSnapshot") {
      val context = appContext.reactContext
      if (context == null) null else WidgetSnapshotStore.readRaw(context)
    }
  }
}
