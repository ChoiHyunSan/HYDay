package app.daytwo.mobile.widgets

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.text.TextPaint
import android.text.TextUtils

object DdayWidgetRenderer {
  private const val ROSE_INK = 0xFFAD2756.toInt()
  private const val TEXT_DARK = 0xFF2B2227.toInt()
  private const val TEXT_MUTED = 0xFF7D6B73.toInt()
  private const val PILL_BG = 0xFFFFE5F0.toInt()
  private const val BUBBLE_BG = 0xFFFFFFFF.toInt()
  private const val BUBBLE_BORDER = 0xFFF2D6E2.toInt()
  private const val HEART_PINK = 0xFFF17EA5.toInt()

  fun render(
    context: Context,
    snapshot: WidgetSnapshotData,
    today: CivilDate,
    widthDp: Int,
    heightDp: Int,
  ): Bitmap {
    val rawDensity = context.resources.displayMetrics.density.coerceIn(1.5f, 2.5f)
    val safeW = widthDp.coerceIn(110, 420)
    val safeH = heightDp.coerceIn(72, 280)
    // Cap ARGB_8888 pixel count to <= 100k px (~400 KB) to stay well below Android's 1 MB Binder limit.
    val maxPixels = 100_000f
    val idealPixels = safeW * safeH * rawDensity * rawDensity
    val density = if (idealPixels > maxPixels) {
      rawDensity * kotlin.math.sqrt(maxPixels / idealPixels)
    } else {
      rawDensity
    }
    val pxW = (safeW * density).toInt().coerceAtLeast(110)
    val pxH = (safeH * density).toInt().coerceAtLeast(72)
    val scale = pxW.toFloat() / safeW.toFloat()

    val bitmap = Bitmap.createBitmap(pxW, pxH, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bitmap)
    canvas.scale(scale, scale)

    val regular = WidgetAssets.regular(context)
    val bold = WidgetAssets.bold(context)

    val w = safeW.toFloat()
    val h = safeH.toFloat()
    val wide = w >= 220f && h >= 88f
    val compactShort = h < 105f

    val ddayText = WidgetDateMath.ddayDisplayText(snapshot.firstDay, today, snapshot.includeFirstDay)
    val startDate = WidgetDateMath.parse(snapshot.firstDay)
    val nextBadge = WidgetDateMath.nextMilestone(snapshot.firstDay, today, snapshot.includeFirstDay)

    if (wide) {
      drawWideLayout(canvas, w, h, snapshot, ddayText, startDate, nextBadge, regular, bold)
    } else {
      drawSquareLayout(canvas, w, h, compactShort, snapshot, ddayText, startDate, nextBadge, regular, bold)
    }
    return bitmap
  }

  private fun drawSquareLayout(
    canvas: Canvas,
    w: Float,
    h: Float,
    compactShort: Boolean,
    snapshot: WidgetSnapshotData,
    ddayText: String,
    startDate: CivilDate?,
    nextBadge: MilestoneBadge?,
    regular: android.graphics.Typeface,
    bold: android.graphics.Typeface,
  ) {
    val pad = 12f
    val contentW = w - pad * 2

    // Soft decorative heart circle at top-right
    val decoPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0x55FFD6E8 }
    canvas.drawCircle(w - 18f, 18f, 24f, decoPaint)

    // Couple name row
    val namePaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
      typeface = regular
      color = TEXT_DARK
      textSize = if (compactShort) 12.5f else 13.5f
    }
    drawMiniHeart(canvas, pad + 6f, pad + 8.5f, 5.2f, HEART_PINK)
    val nameEllipsized = TextUtils.ellipsize(snapshot.coupleName, namePaint, contentW - 18f, TextUtils.TruncateAt.END).toString()
    canvas.drawText(nameEllipsized, pad + 15f, pad + 13f, namePaint)

    // Hero D-day text
    val heroText = ddayText.ifEmpty { "디데이 설정" }
    val heroPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
      typeface = bold
      color = ROSE_INK
      textSize = when {
        ddayText.isEmpty() -> 18f
        compactShort -> 25f
        w >= 165f -> 34f
        else -> 29f
      }
    }
    while (heroPaint.measureText(heroText) > contentW && heroPaint.textSize > 16f) {
      heroPaint.textSize -= 1.5f
    }
    val heroBaseline = if (compactShort) h * 0.62f else h * 0.50f
    canvas.drawText(heroText, pad, heroBaseline, heroPaint)

    // Start date
    val subPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
      typeface = regular
      color = TEXT_MUTED
      textSize = if (compactShort) 10.5f else 11.5f
    }
    val subLabel = startDate?.let { "${it.toDotLabel()} ~" } ?: "앱에서 처음 만난 날을 입력해요"
    val subEllipsized = TextUtils.ellipsize(subLabel, subPaint, contentW, TextUtils.TruncateAt.END).toString()
    val subY = if (compactShort) h - 10f else heroBaseline + 16f
    canvas.drawText(subEllipsized, pad, subY, subPaint)

    // Next milestone pill at bottom (when enough vertical room)
    if (!compactShort && nextBadge != null) {
      val pillText = if (nextBadge.daysUntil == 0) {
        "♥ 오늘 ${nextBadge.title}!"
      } else {
        "♥ ${nextBadge.title} · D-${nextBadge.daysUntil}"
      }
      drawMilestonePill(canvas, pad, h - 30f, contentW, 20f, pillText, bold)
    }
  }

  private fun drawWideLayout(
    canvas: Canvas,
    w: Float,
    h: Float,
    snapshot: WidgetSnapshotData,
    ddayText: String,
    startDate: CivilDate?,
    nextBadge: MilestoneBadge?,
    regular: android.graphics.Typeface,
    bold: android.graphics.Typeface,
  ) {
    val pad = 14f
    val leftW = (w - pad * 2) * 0.48f
    val rightX = pad + leftW + 10f
    val rightW = w - rightX - pad

    // Left: Heart + Couple name + Hero D-day + Start date
    drawMiniHeart(canvas, pad + 6f, pad + 8.5f, 5.2f, HEART_PINK)
    val namePaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
      typeface = regular
      color = TEXT_DARK
      textSize = 13.5f
    }
    val nameStr = TextUtils.ellipsize(snapshot.coupleName, namePaint, leftW - 18f, TextUtils.TruncateAt.END).toString()
    canvas.drawText(nameStr, pad + 15f, pad + 13f, namePaint)

    val heroText = ddayText.ifEmpty { "디데이 설정" }
    val heroPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
      typeface = bold
      color = ROSE_INK
      textSize = if (h >= 120f) 34f else 28f
    }
    while (heroPaint.measureText(heroText) > leftW && heroPaint.textSize > 16f) {
      heroPaint.textSize -= 1.5f
    }
    val heroY = h * 0.56f
    canvas.drawText(heroText, pad, heroY, heroPaint)

    val datePaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
      typeface = regular
      color = TEXT_MUTED
      textSize = 11.5f
    }
    val dateStr = startDate?.let { "${it.toDotLabel()} ~" } ?: "처음 만난 날 설정"
    canvas.drawText(
      TextUtils.ellipsize(dateStr, datePaint, leftW, TextUtils.TruncateAt.END).toString(),
      pad,
      h - pad - 2f,
      datePaint,
    )

    // Right: Next milestone pill + optional shared bubble quote card
    var rightCursorY = pad + 2f
    if (nextBadge != null) {
      val pillText = if (nextBadge.daysUntil == 0) {
        "♥ 오늘 ${nextBadge.title}!"
      } else {
        "♥ ${nextBadge.title} · D-${nextBadge.daysUntil}"
      }
      drawMilestonePill(canvas, rightX, rightCursorY, rightW, 22f, pillText, bold)
      rightCursorY += 29f
    }

    val bubble = snapshot.sharedBubble.ifBlank { "오늘도 하이데이와 함께!" }
    val cardH = (h - rightCursorY - pad).coerceAtLeast(28f)
    val cardRect = RectF(rightX, rightCursorY, rightX + rightW, rightCursorY + cardH)
    val bgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = BUBBLE_BG }
    val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      style = Paint.Style.STROKE
      strokeWidth = 1f
      color = BUBBLE_BORDER
    }
    canvas.drawRoundRect(cardRect, 12f, 12f, bgPaint)
    canvas.drawRoundRect(cardRect, 12f, 12f, strokePaint)

    val bubblePaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
      typeface = regular
      color = TEXT_DARK
      textSize = 12f
    }
    val bubbleStr = TextUtils.ellipsize(bubble, bubblePaint, rightW - 16f, TextUtils.TruncateAt.END).toString()
    val textY = cardRect.centerY() - (bubblePaint.descent() + bubblePaint.ascent()) / 2f
    canvas.drawText(bubbleStr, cardRect.left + 8f, textY, bubblePaint)
  }

  private fun drawMilestonePill(
    canvas: Canvas,
    x: Float,
    y: Float,
    maxW: Float,
    height: Float,
    text: String,
    bold: android.graphics.Typeface,
  ) {
    val paint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
      typeface = bold
      color = ROSE_INK
      textSize = 11f
    }
    val label = TextUtils.ellipsize(text, paint, maxW - 14f, TextUtils.TruncateAt.END).toString()
    val pillW = (paint.measureText(label) + 14f).coerceAtMost(maxW)
    val rect = RectF(x, y, x + pillW, y + height)
    val bgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = PILL_BG }
    canvas.drawRoundRect(rect, height / 2f, height / 2f, bgPaint)
    val baseline = rect.centerY() - (paint.descent() + paint.ascent()) / 2f
    canvas.drawText(label, rect.left + 7f, baseline, paint)
  }

  private fun drawMiniHeart(canvas: Canvas, cx: Float, cy: Float, r: Float, color: Int) {
    val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { this.color = color }
    val path = Path().apply {
      moveTo(cx, cy + r * 0.9f)
      cubicTo(cx - r * 1.4f, cy + r * 0.1f, cx - r * 1.2f, cy - r * 1.0f, cx, cy - r * 0.35f)
      cubicTo(cx + r * 1.2f, cy - r * 1.0f, cx + r * 1.4f, cy + r * 0.1f, cx, cy + r * 0.9f)
      close()
    }
    canvas.drawPath(path, paint)
  }
}
