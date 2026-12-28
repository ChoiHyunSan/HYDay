package app.daytwo.mobile.widgets

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import java.util.Calendar

object WidgetMidnightScheduler {
  const val ACTION_MIDNIGHT_REFRESH = "app.daytwo.mobile.widgets.ACTION_MIDNIGHT_REFRESH"
  private const val REQUEST_CODE = 6101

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
}

class WidgetDateChangeReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    DdayWidgetProvider.updateAll(context)
    CalendarWidgetProvider.updateAll(context)
    WidgetMidnightScheduler.scheduleNextMidnight(context)
  }
}
