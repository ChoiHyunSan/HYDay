package app.daytwo.mobile.widgets

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import android.view.View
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

  override fun onDisabled(context: Context) {
    super.onDisabled(context)
    WidgetMidnightScheduler.cancelIfNoWidgets(context)
  }

  override fun onReceive(context: Context, intent: Intent) {
    super.onReceive(context, intent)
    val widgetId = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
    if (widgetId == AppWidgetManager.INVALID_APPWIDGET_ID) return
    val manager = AppWidgetManager.getInstance(context)
    when (intent.action) {
      ACTION_PREV_MONTH -> {
        val nextOffset = WidgetSnapshotStore.getMonthOffset(context, widgetId) - 1
        WidgetSnapshotStore.setMonthOffset(context, widgetId, nextOffset)
        WidgetSnapshotStore.setSelectedDate(context, widgetId, null)
        updateWidget(context, manager, widgetId)
      }
      ACTION_NEXT_MONTH -> {
        val nextOffset = WidgetSnapshotStore.getMonthOffset(context, widgetId) + 1
        WidgetSnapshotStore.setMonthOffset(context, widgetId, nextOffset)
        WidgetSnapshotStore.setSelectedDate(context, widgetId, null)
        updateWidget(context, manager, widgetId)
      }
      ACTION_RESET_MONTH -> {
        WidgetSnapshotStore.setMonthOffset(context, widgetId, 0)
        WidgetSnapshotStore.setSelectedDate(context, widgetId, WidgetDateMath.today().toIso())
        updateWidget(context, manager, widgetId)
      }
      ACTION_SELECT_DATE -> {
        val date = intent.getStringExtra(EXTRA_DATE)
        if (date != null && WidgetDateMath.parse(date) != null) {
          WidgetSnapshotStore.setSelectedDate(context, widgetId, date)
          updateWidget(context, manager, widgetId)
        }
      }
    }
  }

  companion object {
    const val ACTION_PREV_MONTH = "app.daytwo.mobile.widgets.ACTION_PREV_MONTH"
    const val ACTION_NEXT_MONTH = "app.daytwo.mobile.widgets.ACTION_NEXT_MONTH"
    const val ACTION_RESET_MONTH = "app.daytwo.mobile.widgets.ACTION_RESET_MONTH"
    const val ACTION_SELECT_DATE = "app.daytwo.mobile.widgets.ACTION_SELECT_DATE"
    const val EXTRA_DATE = "hyday_date"

    private const val ROSE_INK = 0xFFAD2756.toInt()
    private const val TEXT_DARK = 0xFF2B2227.toInt()
    private const val TEXT_MUTED = 0xFFC0B6BC.toInt()
    private const val SUNDAY_RED = 0xFFD94A4A.toInt()
    private const val SATURDAY_BLUE = 0xFF145FBE.toInt()
    private val weekdayNames = arrayOf("일", "월", "화", "수", "목", "금", "토")

    fun updateAll(context: Context) {
      val manager = AppWidgetManager.getInstance(context)
      val ids = manager.getAppWidgetIds(ComponentName(context, CalendarWidgetProvider::class.java))
      for (id in ids) {
        updateWidget(context, manager, id)
      }
    }

    private fun actionPendingIntent(
      context: Context,
      action: String,
      appWidgetId: Int,
      requestCode: Int,
      date: String? = null,
    ): PendingIntent {
      val intent = Intent(context, CalendarWidgetProvider::class.java).apply {
        this.action = action
        putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId)
        if (date != null) putExtra(EXTRA_DATE, date)
      }
      val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      return PendingIntent.getBroadcast(context, requestCode, intent, flags)
    }

    private fun parseColorSafe(hex: String, fallback: Int): Int {
      return try {
        Color.parseColor(hex)
      } catch (_: Exception) {
        fallback
      }
    }

    private data class CellTag(
      val label: String,
      val fillColor: Int,
      val inkColor: Int,
      val isMilestone: Boolean = false,
    )

    private data class PreparsedSchedule(
      val label: String,
      val date: String,
      val endDate: String,
      val fillColor: Int,
      val inkColor: Int,
    )

    fun updateWidget(context: Context, manager: AppWidgetManager, appWidgetId: Int) {
      val options = manager.getAppWidgetOptions(appWidgetId)
      val heightDp = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 250)

      val snapshot = WidgetSnapshotStore.load(context)
      val today = WidgetDateMath.today()
      val todayIso = today.toIso()
      val offset = WidgetSnapshotStore.getMonthOffset(context, appWidgetId)
      val (year, month) = WidgetDateMath.shiftYearMonth(today.year, today.month, offset)
      val monthPrefix = String.format("%04d-%02d-", year, month)

      val firstOfMonth = CivilDate(year, month, 1)
      val startWeekday = WidgetDateMath.weekdayOf(firstOfMonth)
      val daysInThisMonth = WidgetDateMath.daysInMonth(year, month)
      val weekCount = if (startWeekday + daysInThisMonth <= 35) 5 else 6
      val approxRowH = ((heightDp - 96).coerceAtLeast(120)).toFloat() / weekCount.toFloat()
      val maxTagsPerCell = if (approxRowH >= 40f) 2 else 1
      val gridStart = WidgetDateMath.plusDays(firstOfMonth, -startWeekday)
      val gridEnd = WidgetDateMath.plusDays(gridStart, weekCount * 7 - 1)
      val gridStartIso = gridStart.toIso()
      val gridEndIso = gridEnd.toIso()

      val storedSelected = WidgetSnapshotStore.getSelectedDate(context, appWidgetId)
      val selectedIso = when {
        storedSelected != null && storedSelected >= gridStartIso && storedSelected <= gridEndIso -> storedSelected
        offset == 0 && todayIso >= gridStartIso && todayIso <= gridEndIso -> todayIso
        else -> firstOfMonth.toIso()
      }

      val milestones = WidgetDateMath.milestonesForRange(
        snapshot.firstDay,
        gridStart,
        gridEnd,
        snapshot.includeFirstDay,
      )

      // Pre-filter schedules overlapping the visible 5~6 week grid and parse hex colors once instead of per cell (42x)
      val gridSchedules = snapshot.schedules
        .asSequence()
        .filter { it.endDate >= gridStartIso && it.date <= gridEndIso }
        .map { item ->
          PreparsedSchedule(
            label = item.title.ifBlank { "일정" },
            date = item.date,
            endDate = item.endDate,
            fillColor = parseColorSafe(item.fill, 0xFFFFE3EE.toInt()),
            inkColor = parseColorSafe(item.ink, ROSE_INK),
          )
        }
        .toList()

      val views = RemoteViews(context.packageName, R.layout.widget_calendar)

      // 1. Header: ‹ 2026년 12월 › + ♥ N일째
      val titleLabel = if (offset != 0) "${year}년 ${month}월 ·" else "${year}년 ${month}월"
      views.setTextViewText(R.id.txt_month_title, titleLabel)

      val dday = WidgetDateMath.ddayDisplayText(snapshot.firstDay, today, snapshot.includeFirstDay)
      views.setTextViewText(R.id.txt_dday_pill, if (dday.isNotEmpty()) "♥ $dday" else "♥ 하이데이")

      val prevIntent = actionPendingIntent(context, ACTION_PREV_MONTH, appWidgetId, 5100 + appWidgetId)
      val nextIntent = actionPendingIntent(context, ACTION_NEXT_MONTH, appWidgetId, 5200 + appWidgetId)
      val openCalendarSelected = WidgetSnapshotStore.deepLinkPendingIntent(
        context,
        "calendar?date=$selectedIso",
        5300 + appWidgetId,
      )
      val openHome = WidgetSnapshotStore.deepLinkPendingIntent(context, "home", 5400 + appWidgetId)

      views.setOnClickPendingIntent(R.id.btn_prev_month, prevIntent)
      views.setOnClickPendingIntent(R.id.btn_next_month, nextIntent)
      views.setOnClickPendingIntent(
        R.id.txt_month_title,
        if (offset != 0) actionPendingIntent(context, ACTION_RESET_MONTH, appWidgetId, 5500 + appWidgetId) else openCalendarSelected,
      )
      views.setOnClickPendingIntent(R.id.txt_dday_pill, openHome)

      // 2. Native 5~6 week rows × 7 clickable cells
      views.removeAllViews(R.id.calendar_weeks_container)

      for (week in 0 until weekCount) {
        val weekRv = RemoteViews(context.packageName, R.layout.widget_calendar_week)
        weekRv.setViewVisibility(R.id.week_divider, if (week == 0) View.GONE else View.VISIBLE)

        for (col in 0 until 7) {
          val cellIndex = week * 7 + col
          val cellDate = WidgetDateMath.plusDays(gridStart, cellIndex)
          val iso = cellDate.toIso()
          val inMonth = iso.startsWith(monthPrefix)
          val isToday = iso == todayIso
          val isSelected = iso == selectedIso
          val isHoliday = snapshot.holidays.containsKey(iso)

          val cellRv = RemoteViews(context.packageName, R.layout.widget_calendar_cell)
          cellRv.setTextViewText(R.id.cell_day_num, cellDate.day.toString())

          val numColor = when {
            isSelected -> Color.WHITE
            !inMonth -> TEXT_MUTED
            isToday -> ROSE_INK
            col == 0 || isHoliday -> SUNDAY_RED
            col == 6 -> SATURDAY_BLUE
            else -> TEXT_DARK
          }
          cellRv.setTextColor(R.id.cell_day_num, numColor)
          cellRv.setInt(
            R.id.cell_day_num,
            "setBackgroundResource",
            when {
              isSelected -> R.drawable.hyday_widget_selected_bg
              isToday -> R.drawable.hyday_widget_today_bg
              else -> 0
            },
          )
          cellRv.setInt(
            R.id.cell_root,
            "setBackgroundResource",
            if (isSelected) R.drawable.hyday_widget_cell_selected_bg else 0,
          )

          // Sticker next to day number
          val stickerId = snapshot.stickers[iso]
          val stickerBmp = if (stickerId != null) WidgetAssets.sticker(context, stickerId) else null
          if (stickerBmp != null) {
            cellRv.setImageViewBitmap(R.id.cell_sticker, stickerBmp)
            cellRv.setViewVisibility(R.id.cell_sticker, View.VISIBLE)
          } else {
            cellRv.setViewVisibility(R.id.cell_sticker, View.GONE)
          }

          // Collect milestones + schedules on this date
          val tags = mutableListOf<CellTag>()
          val milestoneTitle = milestones[iso]
          if (milestoneTitle != null) {
            tags.add(CellTag("♥ $milestoneTitle", 0xFFFFE6F0.toInt(), ROSE_INK, isMilestone = true))
          }
          for (item in gridSchedules) {
            if (item.date <= iso && iso <= item.endDate) {
              tags.add(
                CellTag(
                  label = item.label,
                  fillColor = item.fillColor,
                  inkColor = item.inkColor,
                )
              )
            }
          }

          bindEventTag(cellRv, R.id.cell_event_1, tags.getOrNull(0))
          bindEventTag(cellRv, R.id.cell_event_2, if (maxTagsPerCell >= 2) tags.getOrNull(1) else null)

          val hiddenCount = (tags.size - maxTagsPerCell).coerceAtLeast(0)
          if (hiddenCount > 0) {
            cellRv.setTextViewText(R.id.cell_more, "+$hiddenCount")
            cellRv.setViewVisibility(R.id.cell_more, View.VISIBLE)
          } else {
            cellRv.setViewVisibility(R.id.cell_more, View.GONE)
          }

          // First tap selects the date right on the home screen; tapping an already-selected date opens the app on that date!
          val cellIntent = if (isSelected) {
            WidgetSnapshotStore.deepLinkPendingIntent(
              context,
              "calendar?date=$iso",
              60000 + appWidgetId * 64 + cellIndex,
            )
          } else {
            actionPendingIntent(
              context,
              ACTION_SELECT_DATE,
              appWidgetId,
              60000 + appWidgetId * 64 + cellIndex,
              date = iso,
            )
          }
          cellRv.setOnClickPendingIntent(R.id.cell_root, cellIntent)
          weekRv.addView(R.id.week_row_container, cellRv)
        }

        views.addView(R.id.calendar_weeks_container, weekRv)
      }

      // 3. Selected-day interactive agenda bar at bottom
      val selDate = WidgetDateMath.parse(selectedIso) ?: today
      val selWd = weekdayNames[WidgetDateMath.weekdayOf(selDate)]
      views.setTextViewText(R.id.txt_agenda_date, "${selDate.month}.${selDate.day}($selWd)")

      val selItems = mutableListOf<String>()
      snapshot.holidays[selectedIso]?.let { selItems.add(it) }
      milestones[selectedIso]?.let { selItems.add("♥ $it") }
      for (item in gridSchedules) {
        if (item.date <= selectedIso && selectedIso <= item.endDate) {
          selItems.add(item.label)
        }
      }
      val summaryText = when {
        selItems.isEmpty() -> "일정이 없어요 · 눌러서 추가"
        selItems.size <= 2 -> selItems.joinToString(" · ")
        else -> "${selItems[0]} · ${selItems[1]} 외 ${selItems.size - 2}건"
      }
      views.setTextViewText(R.id.txt_agenda_summary, summaryText)
      views.setTextColor(
        R.id.txt_agenda_summary,
        if (selItems.isEmpty()) 0xFF8F7E86.toInt() else TEXT_DARK,
      )
      views.setOnClickPendingIntent(R.id.calendar_agenda_bar, openCalendarSelected)

      manager.updateAppWidget(appWidgetId, views)
    }

    private fun bindEventTag(cellRv: RemoteViews, viewId: Int, tag: CellTag?) {
      if (tag == null) {
        cellRv.setViewVisibility(viewId, View.GONE)
        return
      }
      cellRv.setTextViewText(viewId, tag.label)
      cellRv.setTextColor(viewId, tag.inkColor)
      if (tag.isMilestone) {
        cellRv.setInt(viewId, "setBackgroundResource", R.drawable.hyday_widget_milestone_bg)
      } else {
        cellRv.setInt(viewId, "setBackgroundColor", tag.fillColor)
      }
      cellRv.setViewVisibility(viewId, View.VISIBLE)
    }
  }
}
