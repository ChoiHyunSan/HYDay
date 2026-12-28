package app.daytwo.mobile.widgets

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.widget.RemoteViews

class CalendarWidgetProvider : AppWidgetProvider() {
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

  override fun onDeleted(context: Context, appWidgetIds: IntArray) {
    super.onDeleted(context, appWidgetIds)
    for (id in appWidgetIds) {
      WidgetSnapshotStore.removeMonthOffset(context, id)
    }
  }

  override fun onReceive(context: Context, intent: Intent) {
    super.onReceive(context, intent)
    val widgetId = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
    if (widgetId == AppWidgetManager.INVALID_APPWIDGET_ID) return
    val manager = AppWidgetManager.getInstance(context)
    when (intent.action) {
      ACTION_PREV_MONTH -> {
        val current = WidgetSnapshotStore.getMonthOffset(context, widgetId)
        WidgetSnapshotStore.setMonthOffset(context, widgetId, current - 1)
        updateWidget(context, manager, widgetId)
      }
      ACTION_NEXT_MONTH -> {
        val current = WidgetSnapshotStore.getMonthOffset(context, widgetId)
        WidgetSnapshotStore.setMonthOffset(context, widgetId, current + 1)
        updateWidget(context, manager, widgetId)
      }
      ACTION_RESET_MONTH -> {
        WidgetSnapshotStore.setMonthOffset(context, widgetId, 0)
        updateWidget(context, manager, widgetId)
      }
    }
  }

  companion object {
    const val ACTION_PREV_MONTH = "app.daytwo.mobile.widgets.ACTION_PREV_MONTH"
    const val ACTION_NEXT_MONTH = "app.daytwo.mobile.widgets.ACTION_NEXT_MONTH"
    const val ACTION_RESET_MONTH = "app.daytwo.mobile.widgets.ACTION_RESET_MONTH"

    fun updateAll(context: Context) {
      val manager = AppWidgetManager.getInstance(context)
      val ids = manager.getAppWidgetIds(ComponentName(context, CalendarWidgetProvider::class.java))
      for (id in ids) {
        updateWidget(context, manager, id)
      }
    }

    private fun actionPendingIntent(context: Context, action: String, appWidgetId: Int, requestCode: Int): PendingIntent {
      val intent = Intent(context, CalendarWidgetProvider::class.java).apply {
        this.action = action
        putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId)
      }
      val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      return PendingIntent.getBroadcast(context, requestCode, intent, flags)
    }

    fun updateWidget(context: Context, manager: AppWidgetManager, appWidgetId: Int) {
      val options = manager.getAppWidgetOptions(appWidgetId)
      val widthDp = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 310).coerceAtLeast(220)
      val heightDp = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 240).coerceAtLeast(160)
      val gridWidthDp = (widthDp - 16).coerceAtLeast(200)
      val gridHeightDp = (heightDp - 54).coerceAtLeast(120)

      val snapshot = WidgetSnapshotStore.load(context)
      val today = WidgetDateMath.today()
      val offset = WidgetSnapshotStore.getMonthOffset(context, appWidgetId)
      val (year, month) = WidgetDateMath.shiftYearMonth(today.year, today.month, offset)

      val titleBmp = CalendarWidgetRenderer.renderMonthTitle(context, year, month, offset != 0)
      val pillBmp = CalendarWidgetRenderer.renderDdayPill(context, snapshot, today)
      val gridBmp = CalendarWidgetRenderer.renderCalendarGrid(
        context,
        snapshot,
        today,
        year,
        month,
        gridWidthDp,
        gridHeightDp,
      )

      val views = RemoteViews(context.packageName, R.layout.widget_calendar)
      views.setImageViewBitmap(R.id.img_month_title, titleBmp)
      views.setImageViewBitmap(R.id.img_dday_pill, pillBmp)
      views.setImageViewBitmap(R.id.img_calendar_grid, gridBmp)

      val prevIntent = actionPendingIntent(context, ACTION_PREV_MONTH, appWidgetId, 5100 + appWidgetId)
      val nextIntent = actionPendingIntent(context, ACTION_NEXT_MONTH, appWidgetId, 5200 + appWidgetId)
      val openCalendar = WidgetSnapshotStore.deepLinkPendingIntent(context, "calendar", 5300 + appWidgetId)
      val openHome = WidgetSnapshotStore.deepLinkPendingIntent(context, "home", 5400 + appWidgetId)

      views.setOnClickPendingIntent(R.id.btn_prev_month, prevIntent)
      views.setOnClickPendingIntent(R.id.btn_next_month, nextIntent)
      views.setOnClickPendingIntent(
        R.id.img_month_title,
        if (offset != 0) actionPendingIntent(context, ACTION_RESET_MONTH, appWidgetId, 5500 + appWidgetId) else openCalendar,
      )
      views.setOnClickPendingIntent(R.id.img_dday_pill, openHome)
      views.setOnClickPendingIntent(R.id.img_calendar_grid, openCalendar)

      manager.updateAppWidget(appWidgetId, views)
    }
  }
}
