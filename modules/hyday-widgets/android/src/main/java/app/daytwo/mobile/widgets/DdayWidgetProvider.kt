package app.daytwo.mobile.widgets

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.os.Bundle
import android.view.View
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

  override fun onDisabled(context: Context) {
    super.onDisabled(context)
    WidgetMidnightScheduler.cancelIfNoWidgets(context)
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
      val snapshot = WidgetSnapshotStore.load(context)
      val today = WidgetDateMath.today()
      val ddayText = WidgetDateMath.ddayDisplayText(snapshot.firstDay, today, snapshot.includeFirstDay)
      val startDate = WidgetDateMath.parse(snapshot.firstDay)
      val nextBadge = WidgetDateMath.nextMilestone(snapshot.firstDay, today, snapshot.includeFirstDay)

      val views = RemoteViews(context.packageName, R.layout.widget_dday)
      views.setTextViewText(R.id.txt_dday_couple_name, snapshot.coupleName)
      views.setTextViewText(R.id.txt_dday_hero, ddayText.ifEmpty { "디데이 설정" })
      views.setTextViewText(
        R.id.txt_dday_start_date,
        startDate?.let { String.format("%02d.%02d.%02d~", it.year % 100, it.month, it.day) } ?: "날짜 설정",
      )

      if (nextBadge != null) {
        val pillText = if (nextBadge.daysUntil == 0) {
          "오늘 ${nextBadge.title}"
        } else {
          "${nextBadge.title} D-${nextBadge.daysUntil}"
        }
        views.setTextViewText(R.id.txt_dday_milestone, pillText)
        views.setViewVisibility(R.id.txt_dday_milestone, View.VISIBLE)
      } else {
        views.setViewVisibility(R.id.txt_dday_milestone, View.GONE)
      }

      val openHome = WidgetSnapshotStore.deepLinkPendingIntent(context, "home", 4100 + appWidgetId)
      views.setOnClickPendingIntent(R.id.widget_dday_root, openHome)
      manager.updateAppWidget(appWidgetId, views)
    }
  }
}
