package app.daytwo.mobile.widgets

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import java.util.concurrent.ConcurrentHashMap

object WidgetAssets {
  private val stickerCache = ConcurrentHashMap<String, Bitmap>()

  fun sticker(context: Context, stickerId: String): Bitmap? {
    val cleanId = stickerId.trim().lowercase()
    if (cleanId.isEmpty() || !cleanId.all { it.isLetterOrDigit() || it == '_' || it == '-' }) {
      return null
    }
    stickerCache[cleanId]?.let { if (!it.isRecycled) return it }
    return try {
      context.assets.open("hyday_widgets/stickers/$cleanId.png").use { stream ->
        val raw = BitmapFactory.decodeStream(stream) ?: return null
        val scaled = if (raw.width > 42 || raw.height > 42) {
          Bitmap.createScaledBitmap(raw, 40, 40, true).also { raw.recycle() }
        } else {
          raw
        }
        stickerCache[cleanId] = scaled
        scaled
      }
    } catch (_: Exception) {
      null
    }
  }
}
