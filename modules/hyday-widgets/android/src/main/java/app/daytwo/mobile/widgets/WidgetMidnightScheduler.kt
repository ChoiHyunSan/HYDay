package app.daytwo.mobile.widgets

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import java.util.Calendar

object WidgetMidnightScheduler {
  const val ACTION_MIDNIGHT_REFRESH = "app.daytwo.mobile.widgets.ACTION_MIDNIGHT_REFRESH"
  private const val REQUEST_CODE = 6101

  fun hasAnyWidgets(context: Context): Boolean {
    val manager = AppWidgetManager.getInstance(context)
    val ddayIds = manager.getAppWidgetIds(ComponentName(context, DdayWidgetProvider::class.java))
    if (ddayIds.isNotEmpty()) return true
    val calIds = manager.getAppWidgetIds(ComponentName(context, CalendarWidgetProvider::class.java))
    return calIds.isNotEmpty()
  }

  fun scheduleNextMidnight(context: Context) {
    val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
    val nextMidnight = Calendar.getInstance().apply {
      add(Calendar.DAY_OF_YEAR, 1)
      set(Calendar.HOUR_OF_DAY, 0)
      set(Calendar.MINUTE, 1)
      set(Calendar.SECOND, 0)
      set(Calendar.MILLISECOND, 0)
    }.timeInMillis

    val intent = Intent(context, WidgetDateChangeReceiver::class.java).apply {
      action = ACTION_MIDNIGHT_REFRESH
    }
    val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    val pending = PendingIntent.getBroadcast(context, REQUEST_CODE, intent, flags)
    try {
      alarmManager.setWindow(AlarmManager.RTC, nextMidnight, 10 * 60 * 1000L, pending)
    } catch (_: SecurityException) {
      alarmManager.set(AlarmManager.RTC, nextMidnight, pending)
    }
  }

  fun cancelIfNoWidgets(context: Context) {
    if (hasAnyWidgets(context)) return
    val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
    val intent = Intent(context, WidgetDateChangeReceiver::class.java).apply {
      action = ACTION_MIDNIGHT_REFRESH
    }
    val flags = PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE
    val pending = PendingIntent.getBroadcast(context, REQUEST_CODE, intent, flags) ?: return
    alarmManager.cancel(pending)
    pending.cancel()
  }
}

class WidgetDateChangeReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    if (!WidgetMidnightScheduler.hasAnyWidgets(context)) {
      WidgetMidnightScheduler.cancelIfNoWidgets(context)
      return
    }
    DdayWidgetProvider.updateAll(context)
    CalendarWidgetProvider.updateAll(context)
    WidgetMidnightScheduler.scheduleNextMidnight(context)
  }
}
