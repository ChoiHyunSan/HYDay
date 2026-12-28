package app.daytwo.mobile.widgets

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Typeface
import java.io.File
import java.util.concurrent.ConcurrentHashMap

object WidgetAssets {
  @Volatile private var regularFont: Typeface? = null
  @Volatile private var boldFont: Typeface? = null
  private val stickerCache = ConcurrentHashMap<String, Bitmap>()

  private fun loadBundledFont(
    context: Context,
    cacheFileName: String,
    rawNames: List<String>,
    assetFallbackPath: String,
  ): Typeface? {
    // 1. Reuse Metro-bundled TTF in res/raw/ so the APK does not duplicate 15 MB of fonts
    for (rawName in rawNames) {
      val resId = context.resources.getIdentifier(rawName, "raw", context.packageName)
      if (resId != 0) {
        try {
          val dir = File(context.cacheDir, "hyday_widget_fonts").apply { mkdirs() }
          val file = File(dir, cacheFileName)
          if (!file.exists() || file.length() == 0L) {
            context.resources.openRawResource(resId).use { input ->
              file.outputStream().use { output -> input.copyTo(output) }
            }
          }
          return Typeface.createFromFile(file)
        } catch (_: Exception) {
          // Fall through to next source
        }
      }
    }
    // 2. Optional fallback in assets/hyday_widgets/fonts/
    return try {
      Typeface.createFromAsset(context.assets, assetFallbackPath)
    } catch (_: Exception) {
      null
    }
  }

  fun regular(context: Context): Typeface {
    regularFont?.let { return it }
    val loaded = loadBundledFont(
      context,
      "GiyeonLonglong.ttf",
      listOf("assets_fonts_giyeonlonglong"),
      "hyday_widgets/fonts/GiyeonLonglong.ttf",
    ) ?: Typeface.DEFAULT
    regularFont = loaded
    return loaded
  }

  fun bold(context: Context): Typeface {
    boldFont?.let { return it }
    val loaded = loadBundledFont(
      context,
      "GiyeonLonglong-Bold.ttf",
      listOf("assets_fonts_giyeonlonglongbold", "assets_fonts_giyeonlonglong_bold"),
      "hyday_widgets/fonts/GiyeonLonglong-Bold.ttf",
    ) ?: regular(context)
    boldFont = loaded
    return loaded
  }

  fun sticker(context: Context, stickerId: String): Bitmap? {
    val cleanId = stickerId.trim().lowercase()
    if (cleanId.isEmpty() || !cleanId.all { it.isLetterOrDigit() || it == '_' || it == '-' }) {
      return null
    }
    stickerCache[cleanId]?.let { if (!it.isRecycled) return it }
    return try {
      context.assets.open("hyday_widgets/stickers/$cleanId.png").use { stream ->
        BitmapFactory.decodeStream(stream)?.also { bmp ->
          stickerCache[cleanId] = bmp
        }
      }
    } catch (_: Exception) {
      null
    }
  }
}
