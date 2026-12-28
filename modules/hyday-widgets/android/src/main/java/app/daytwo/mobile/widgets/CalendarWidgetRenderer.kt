package app.daytwo.mobile.widgets

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.RectF
import android.text.TextPaint
import android.text.TextUtils

object CalendarWidgetRenderer {
  private const val ROSE_INK = 0xFFAD2756.toInt()
  private const val PINK_BAR = 0xFFFFE5F0.toInt()
  private const val TODAY_RING = 0xFFFFE0EE.toInt()
  private const val GRID_DIVIDER = 0xFFF4E7EE.toInt()
  private const val TEXT_DARK = 0xFF2B2227.toInt()
  private const val TEXT_MUTED = 0xFFC0B6BC.toInt()
  private const val SUNDAY_RED = 0xFFD94A4A.toInt()
  private const val SATURDAY_BLUE = 0xFF3B77C9.toInt()
  private const val MILESTONE_BG = 0xFFFFE6F0.toInt()

  private val weekdays = arrayOf("일", "월", "화", "수", "목", "금", "토")

  fun renderMonthTitle(context: Context, year: Int, month: Int, isShifted: Boolean): Bitmap {
    val density = context.resources.displayMetrics.density.coerceIn(1.5f, 3.0f)
    val text = "${year}년 ${month}월"
    val paint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
      typeface = WidgetAssets.bold(context)
      color = ROSE_INK
      textSize = 18.5f * density
    }
    val dotW = if (isShifted) 8f * density else 0f
    val padX = 4f * density
    val w = (paint.measureText(text) + padX * 2 + dotW).toInt().coerceAtLeast(10)
    val h = (28f * density).toInt()
    val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bmp)
    val baseline = h / 2f - (paint.descent() + paint.ascent()) / 2f
    canvas.drawText(text, padX, baseline, paint)
    if (isShifted) {
      val dotPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFFF17EA5.toInt() }
      canvas.drawCircle(w - 4f * density, h * 0.32f, 2.5f * density, dotPaint)
    }
    return bmp
  }

  fun renderDdayPill(context: Context, snapshot: WidgetSnapshotData, today: CivilDate): Bitmap {
    val density = context.resources.displayMetrics.density.coerceIn(1.5f, 3.0f)
    val dday = WidgetDateMath.ddayDisplayText(snapshot.firstDay, today, snapshot.includeFirstDay)
    val label = if (dday.isNotEmpty()) "♥ $dday" else "♥ 하이데이"
    val paint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
      typeface = WidgetAssets.bold(context)
      color = ROSE_INK
      textSize = 11.5f * density
    }
    val padX = 9f * density
    val w = (paint.measureText(label) + padX * 2).toInt().coerceAtLeast(10)
    val h = (22f * density).toInt()
    val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bmp)
    val bgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = PINK_BAR }
    canvas.drawRoundRect(RectF(0f, 0f, w.toFloat(), h.toFloat()), h / 2f, h / 2f, bgPaint)
    val baseline = h / 2f - (paint.descent() + paint.ascent()) / 2f
    canvas.drawText(label, padX, baseline, paint)
    return bmp
  }

  private data class WeekSegment(
    val title: String,
    val startCol: Int,
    val span: Int,
    val fill: Int,
    val ink: Int,
    val isMilestone: Boolean = false,
  )

  fun renderCalendarGrid(
    context: Context,
    snapshot: WidgetSnapshotData,
    today: CivilDate,
    year: Int,
    month: Int,
    widthDp: Int,
    heightDp: Int,
  ): Bitmap {
    val rawDensity = context.resources.displayMetrics.density.coerceIn(1.5f, 2.5f)
    val safeW = widthDp.coerceIn(220, 440)
    val safeH = heightDp.coerceIn(120, 420)
    // Keep Calendar grid Bitmap strictly under ~400 KB (RGB_565 = 2 bytes/px, max 200k px)
    // so RemoteViews never hits Android's 1 MB Binder IPC limit on 3x/3.5x high-DPI phones.
    val maxPixels = 200_000f
    val idealPixels = safeW * safeH * rawDensity * rawDensity
    val density = if (idealPixels > maxPixels) {
      rawDensity * kotlin.math.sqrt(maxPixels / idealPixels)
    } else {
      rawDensity
    }
    val pxW = (safeW * density).toInt().coerceAtLeast(220)
    val pxH = (safeH * density).toInt().coerceAtLeast(120)
    val scale = pxW.toFloat() / safeW.toFloat()

    val bitmap = Bitmap.createBitmap(pxW, pxH, Bitmap.Config.RGB_565)
    val canvas = Canvas(bitmap)
    canvas.drawColor(Color.WHITE)
    canvas.scale(scale, scale)

    val regular = WidgetAssets.regular(context)
    val bold = WidgetAssets.bold(context)

    val w = safeW.toFloat()
    val h = safeH.toFloat()
    val colW = w / 7f

    // 1. Capsule pink weekday banner
    val compactGrid = h < 155f
    val bannerH = if (compactGrid) 17f else 20f
    val bannerRect = RectF(0f, 0f, w, bannerH)
    val bannerPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = PINK_BAR }
    canvas.drawRoundRect(bannerRect, bannerH / 2f, bannerH / 2f, bannerPaint)

    val weekdayPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
      typeface = bold
      textSize = if (compactGrid) 9.5f else 10.5f
      textAlign = Paint.Align.CENTER
    }
    val wdBaseline = bannerRect.centerY() - (weekdayPaint.descent() + weekdayPaint.ascent()) / 2f
    for (col in 0 until 7) {
      weekdayPaint.color = when (col) {
        0 -> SUNDAY_RED
        6 -> SATURDAY_BLUE
        else -> TEXT_DARK
      }
      canvas.drawText(weekdays[col], col * colW + colW / 2f, wdBaseline, weekdayPaint)
    }

    // 2. Compute month grid weeks (5 or 6 rows)
    val firstOfMonth = CivilDate(year, month, 1)
    val startWeekday = WidgetDateMath.weekdayOf(firstOfMonth)
    val daysInThisMonth = WidgetDateMath.daysInMonth(year, month)
    val totalCells = startWeekday + daysInThisMonth
    val weekCount = if (totalCells <= 35) 5 else 6
    val gridStart = WidgetDateMath.plusDays(firstOfMonth, -startWeekday)
    val gridEnd = WidgetDateMath.plusDays(gridStart, weekCount * 7 - 1)
    val milestones = WidgetDateMath.milestonesForRange(
      snapshot.firstDay,
      gridStart,
      gridEnd,
      snapshot.includeFirstDay,
    )

    val gridTop = bannerH + 3f
    val gridH = (h - gridTop).coerceAtLeast(80f)
    val rowH = gridH / weekCount.toFloat()

    // Scale row header & schedule lanes cleanly to fit any widget size (4x3 ~ 4x4+) without overlap
    val headerRowH = minOf(16.5f, rowH * 0.56f)
    val availForBars = (rowH - headerRowH - 1.5f).coerceAtLeast(4f)
    val barGap = if (rowH >= 34f) 1.5f else 1.0f
    val barH = when {
      rowH >= 52f -> 11.5f
      rowH >= 32f -> 9.5f
      else -> minOf(8.5f, availForBars)
    }
    val maxLanes = ((availForBars / (barH + barGap)).toInt()).coerceIn(1, 3)

    val dividerPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = GRID_DIVIDER
      strokeWidth = 0.7f
    }
    val dayPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
      textSize = when {
        rowH >= 48f -> 10.5f
        rowH >= 28f -> 9.6f
        else -> 8.8f
      }
    }
    val barTextPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
      typeface = regular
      textSize = when {
        barH >= 11f -> 8.4f
        barH >= 9f -> 7.4f
        else -> 6.4f
      }
    }
    val showBarText = barH >= 7.2f
    val overflowPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
      typeface = bold
      color = 0xFF9E7B89.toInt()
      textSize = 7.2f
    }
    val barBgPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    val todayPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = TODAY_RING }
    val bitmapPaint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)

    for (week in 0 until weekCount) {
      val rowTop = gridTop + week * rowH
      if (week > 0) {
        canvas.drawLine(2f, rowTop, w - 2f, rowTop, dividerPaint)
      }
      canvas.save()
      canvas.clipRect(0f, rowTop, w, rowTop + rowH)
      val weekDates = Array(7) { col -> WidgetDateMath.plusDays(gridStart, week * 7 + col) }
      val weekStartIso = weekDates[0].toIso()
      val weekEndIso = weekDates[6].toIso()

      // Draw day numbers + today ring + stickers
      val numCy = rowTop + headerRowH * 0.54f
      val todayRadius = minOf(7.2f, headerRowH * 0.45f)
      val stickerSize = minOf(if (rowH >= 48f) 13f else 11f, headerRowH - 2f).coerceAtLeast(8f)
      for (col in 0 until 7) {
        val cellDate = weekDates[col]
        val iso = cellDate.toIso()
        val inMonth = cellDate.month == month
        val isToday = cellDate == today
        val isHoliday = snapshot.holidays.containsKey(iso)
        val cellLeft = col * colW

        dayPaint.typeface = if (isToday) bold else regular
        dayPaint.color = when {
          !inMonth -> TEXT_MUTED
          isToday -> ROSE_INK
          col == 0 || isHoliday -> SUNDAY_RED
          col == 6 -> SATURDAY_BLUE
          else -> TEXT_DARK
        }

        val numStr = cellDate.day.toString()
        val cx = cellLeft + 10.5f
        if (isToday) {
          canvas.drawCircle(cx, numCy, todayRadius, todayPaint)
        }
        dayPaint.textAlign = Paint.Align.CENTER
        val baseline = numCy - (dayPaint.descent() + dayPaint.ascent()) / 2f
        canvas.drawText(numStr, cx, baseline, dayPaint)

        // Draw sticker next to day number if present
        val stickerId = snapshot.stickers[iso]
        if (stickerId != null) {
          val stickerBmp = WidgetAssets.sticker(context, stickerId)
          if (stickerBmp != null) {
            val stickerTop = (numCy - stickerSize / 2f).coerceAtLeast(rowTop + 1f)
            val dst = RectF(
              cellLeft + colW - stickerSize - 2f,
              stickerTop,
              cellLeft + colW - 2f,
              stickerTop + stickerSize,
            )
            canvas.drawBitmap(stickerBmp, Rect(0, 0, stickerBmp.width, stickerBmp.height), dst, bitmapPaint)
          }
        }
      }

      // Collect milestone segments + schedule segments overlapping this week
      val segments = mutableListOf<WeekSegment>()
      for (col in 0 until 7) {
        val milestoneTitle = milestones[weekDates[col].toIso()]
        if (milestoneTitle != null) {
          segments.add(
            WeekSegment(
              title = "♥ $milestoneTitle",
              startCol = col,
              span = 1,
              fill = MILESTONE_BG,
              ink = ROSE_INK,
              isMilestone = true,
            )
          )
        }
      }
      for (item in snapshot.schedules) {
        if (item.endDate < weekStartIso || item.date > weekEndIso) continue
        val startCol = weekDates.indexOfFirst { it.toIso() >= item.date }.coerceAtLeast(0)
        val endCol = weekDates.indexOfLast { it.toIso() <= item.endDate }.let { if (it < startCol) startCol else it }
        segments.add(
          WeekSegment(
            title = item.title.ifBlank { "일정" },
            startCol = startCol,
            span = endCol - startCol + 1,
            fill = parseColorSafe(item.fill, 0xFFFFE3EE.toInt()),
            ink = parseColorSafe(item.ink, ROSE_INK),
          )
        )
      }

      // Pack segments into horizontal lanes (milestones first, then longer spans first)
      segments.sortWith(compareByDescending<WeekSegment> { it.isMilestone }.thenByDescending { it.span }.thenBy { it.startCol })
      val occupied = Array(maxLanes) { BooleanArray(7) }
      val hiddenCount = IntArray(7)

      for (seg in segments) {
        var placedLane = -1
        for (lane in 0 until maxLanes) {
          var free = true
          for (c in seg.startCol until seg.startCol + seg.span) {
            if (occupied[lane][c]) {
              free = false
              break
            }
          }
          if (free) {
            for (c in seg.startCol until seg.startCol + seg.span) occupied[lane][c] = true
            placedLane = lane
            break
          }
        }
        if (placedLane >= 0) {
          val barTop = rowTop + headerRowH + placedLane * (barH + barGap)
          val left = seg.startCol * colW + 1.2f
          val right = (seg.startCol + seg.span) * colW - 1.2f
          val rect = RectF(left, barTop, right, minOf(barTop + barH, rowTop + rowH - 0.8f))
          barBgPaint.color = seg.fill
          if (seg.isMilestone) {
            canvas.drawRoundRect(rect, rect.height() / 2f, rect.height() / 2f, barBgPaint)
          } else {
            // Rectangular tape matching CAL-02
            canvas.drawRect(rect, barBgPaint)
          }
          if (showBarText && rect.height() >= 6.5f) {
            barTextPaint.color = seg.ink
            barTextPaint.typeface = if (seg.isMilestone) bold else regular
            val availW = (right - left - 4f).coerceAtLeast(4f)
            val ellipsized = TextUtils.ellipsize(seg.title, barTextPaint, availW, TextUtils.TruncateAt.END).toString()
            val textY = rect.centerY() - (barTextPaint.descent() + barTextPaint.ascent()) / 2f
            canvas.drawText(ellipsized, left + 2f, textY, barTextPaint)
          }
        } else {
          for (c in seg.startCol until seg.startCol + seg.span) {
            hiddenCount[c] += 1
          }
        }
      }

      // Draw subtle +N overflow count if any cell has hidden schedules (only when row has vertical room)
      if (rowH >= 32f) {
        for (col in 0 until 7) {
          val extra = hiddenCount[col]
          if (extra > 0) {
            val label = "+$extra"
            val x = col * colW + colW - overflowPaint.measureText(label) - 2f
            val y = rowTop + rowH - 1.5f
            canvas.drawText(label, x, y, overflowPaint)
          }
        }
      }
      canvas.restore()
    }

    return bitmap
  }

  private fun parseColorSafe(hex: String, fallback: Int): Int {
    return try {
      Color.parseColor(hex)
    } catch (_: Exception) {
      fallback
    }
  }
}
