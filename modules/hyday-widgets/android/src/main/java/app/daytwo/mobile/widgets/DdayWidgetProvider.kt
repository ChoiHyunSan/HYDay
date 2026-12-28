package app.daytwo.mobile.widgets

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.os.Bundle
import android.widget.RemoteViews

class DdayWidgetProvider : AppWidgetProvider() {
  override fun onEnabled(context: Context) {
    super.onEnabled(context)
    WidgetMidnightScheduler.scheduleNextMidnight(context)
  }

  override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
    WidgetMidnightScheduler.scheduleNextMidnight(context)
    for (id in appWidgetIds) {
      updateWidget(context, appWidgetManager, id)
    }
  }

  override fun onAppWidgetOptionsChanged(
    context: Context,
    appWidgetManager: AppWidgetManager,
    appWidgetId: Int,
    newOptions: Bundle,
  ) {
    updateWidget(context, appWidgetManager, appWidgetId)
  }

  companion object {
    fun updateAll(context: Context) {
      val manager = AppWidgetManager.getInstance(context)
      val ids = manager.getAppWidgetIds(ComponentName(context, DdayWidgetProvider::class.java))
      for (id in ids) {
        updateWidget(context, manager, id)
      }
    }

    fun updateWidget(context: Context, manager: AppWidgetManager, appWidgetId: Int) {
      val options = manager.getAppWidgetOptions(appWidgetId)
      val widthDp = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 150).coerceAtLeast(110)
      val heightDp = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 140).coerceAtLeast(72)
      val snapshot = WidgetSnapshotStore.load(context)
      val today = WidgetDateMath.today()
      val bitmap = DdayWidgetRenderer.render(context, snapshot, today, widthDp, heightDp)

      val views = RemoteViews(context.packageName, R.layout.widget_dday)
      views.setImageViewBitmap(R.id.img_dday_canvas, bitmap)
      val openHome = WidgetSnapshotStore.deepLinkPendingIntent(context, "home", 4100 + appWidgetId)
      views.setOnClickPendingIntent(R.id.widget_dday_root, openHome)
      views.setOnClickPendingIntent(R.id.img_dday_canvas, openHome)
      manager.updateAppWidget(appWidgetId, views)
    }
  }
}
