package app.daytwo.mobile.widgets

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import org.json.JSONArray
import org.json.JSONObject
import java.util.Calendar

data class CivilDate(val year: Int, val month: Int, val day: Int) : Comparable<CivilDate> {
  override fun compareTo(other: CivilDate): Int {
    if (year != other.year) return year - other.year
    if (month != other.month) return month - other.month
    return day - other.day
  }

  fun toIso(): String = String.format("%04d-%02d-%02d", year, month, day)
  fun toDotLabel(): String = String.format("%04d.%02d.%02d", year, month, day)
}

data class WidgetScheduleItem(
  val id: String,
  val title: String,
  val date: String,
  val endDate: String,
  val fill: String,
  val ink: String,
)

data class WidgetSnapshotData(
  val coupleName: String = "우리의 디데이",
  val firstDay: String = "",
  val includeFirstDay: Boolean = true,
  val sharedBubble: String = "",
  val schedules: List<WidgetScheduleItem> = emptyList(),
  val stickers: Map<String, String> = emptyMap(),
  val holidays: Map<String, String> = emptyMap(),
)

data class MilestoneBadge(val title: String, val date: CivilDate, val daysUntil: Int)

object WidgetDateMath {
  fun today(): CivilDate {
    val cal = Calendar.getInstance()
    return CivilDate(cal.get(Calendar.YEAR), cal.get(Calendar.MONTH) + 1, cal.get(Calendar.DAY_OF_MONTH))
  }

  fun parse(iso: String?): CivilDate? {
    if (iso == null || iso.length != 10 || iso[4] != '-' || iso[7] != '-') return null
    val y = iso.substring(0, 4).toIntOrNull() ?: return null
    val m = iso.substring(5, 7).toIntOrNull() ?: return null
    val d = iso.substring(8, 10).toIntOrNull() ?: return null
    if (m !in 1..12 || d !in 1..daysInMonth(y, m)) return null
    return CivilDate(y, m, d)
  }

  fun isLeapYear(year: Int): Boolean = (year % 4 == 0 && year % 100 != 0) || (year % 400 == 0)

  fun daysInMonth(year: Int, month: Int): Int = when (month) {
    1, 3, 5, 7, 8, 10, 12 -> 31
    4, 6, 9, 11 -> 30
    2 -> if (isLeapYear(year)) 29 else 28
    else -> 30
  }

  /** Howard Hinnant's civil-to-days algorithm (days since 1970-01-01, timezone/DST-free). */
  fun daysFromCivil(date: CivilDate): Long {
    val y = date.year.toLong() - if (date.month <= 2) 1L else 0L
    val era = (if (y >= 0) y else y - 399) / 400
    val yoe = y - era * 400
    val m = date.month.toLong()
    val doy = (153 * (m + if (m > 2) -3 else 9) + 2) / 5 + date.day - 1
    val doe = yoe * 365 + yoe / 4 - yoe / 100 + doy
    return era * 146097 + doe - 719468
  }

  fun civilFromDays(z: Long): CivilDate {
    val shifted = z + 719468
    val era = (if (shifted >= 0) shifted else shifted - 146096) / 146097
    val doe = shifted - era * 146097
    val yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365
    val y = yoe + era * 400
    val doy = doe - (365 * yoe + yoe / 4 - yoe / 100)
    val mp = (5 * doy + 2) / 153
    val d = (doy - (153 * mp + 2) / 5 + 1).toInt()
    val m = (mp + if (mp < 10) 3 else -9).toInt()
    val year = (y + if (m <= 2) 1 else 0).toInt()
    return CivilDate(year, m, d)
  }

  fun daysBetween(from: CivilDate, to: CivilDate): Int = (daysFromCivil(to) - daysFromCivil(from)).toInt()

  fun plusDays(date: CivilDate, offset: Int): CivilDate = civilFromDays(daysFromCivil(date) + offset)

  /** 0 = Sunday .. 6 = Saturday */
  fun weekdayOf(date: CivilDate): Int {
    val z = daysFromCivil(date)
    return (((z + 4) % 7 + 7) % 7).toInt()
  }

  fun shiftYearMonth(year: Int, month: Int, deltaMonths: Int): Pair<Int, Int> {
    val total = year * 12 + (month - 1) + deltaMonths
    val nextYear = Math.floorDiv(total, 12)
    val nextMonth = Math.floorMod(total, 12) + 1
    return nextYear to nextMonth
  }

  fun anniversaryIn(start: CivilDate, year: Int): CivilDate {
    val maxDay = daysInMonth(year, start.month)
    return CivilDate(year, start.month, minOf(start.day, maxDay))
  }

  fun ddayDisplayText(firstDay: String, today: CivilDate, includeFirstDay: Boolean): String {
    val start = parse(firstDay) ?: return ""
    val diff = daysBetween(start, today)
    return if (diff < 0) {
      "D-${-diff}"
    } else {
      val count = diff + if (includeFirstDay) 1 else 0
      "${count}일째"
    }
  }

  fun nextMilestone(firstDay: String, today: CivilDate, includeFirstDay: Boolean): MilestoneBadge? {
    val start = parse(firstDay) ?: return null
    val offset = if (includeFirstDay) 1 else 0
    val elapsed = maxOf(1, daysBetween(start, today) + offset)
    val candidates = mutableListOf<MilestoneBadge>()

    if (elapsed <= 50) {
      val d50 = plusDays(start, 50 - offset)
      if (d50 >= today) candidates.add(MilestoneBadge("50일", d50, daysBetween(today, d50)))
    }
    val nextHundred = ((elapsed + 99) / 100) * 100
    val dHundred = plusDays(start, nextHundred - offset)
    if (dHundred >= today) {
      candidates.add(MilestoneBadge("${nextHundred}일", dHundred, daysBetween(today, dHundred)))
    }

    var annivYear = maxOf(today.year, start.year + 1)
    if (anniversaryIn(start, annivYear) < today) annivYear += 1
    val dAnniv = anniversaryIn(start, annivYear)
    candidates.add(MilestoneBadge("${annivYear - start.year}주년", dAnniv, daysBetween(today, dAnniv)))

    return candidates.minWithOrNull(compareBy<MilestoneBadge> { it.daysUntil }.thenBy { it.title })
  }

  fun milestonesForRange(
    firstDay: String,
    rangeStart: CivilDate,
    rangeEnd: CivilDate,
    includeFirstDay: Boolean,
  ): Map<String, String> {
    val start = parse(firstDay) ?: return emptyMap()
    if (rangeEnd < rangeStart) return emptyMap()
    val offset = if (includeFirstDay) 1 else 0
    val result = linkedMapOf<String, String>()

    if (start >= rangeStart && start <= rangeEnd) {
      result[start.toIso()] = "처음 만난 날"
    }
    val day50 = plusDays(start, 50 - offset)
    if (day50 >= rangeStart && day50 <= rangeEnd) {
      result.putIfAbsent(day50.toIso(), "50일")
    }
    val minCount = daysBetween(start, rangeStart) + offset
    val maxCount = daysBetween(start, rangeEnd) + offset
    val firstK = maxOf(1, Math.floorDiv(minCount + 99, 100))
    val lastK = Math.floorDiv(maxCount, 100)
    for (k in firstK..lastK) {
      val days = k * 100
      val d = plusDays(start, days - offset)
      if (d >= rangeStart && d <= rangeEnd) {
        result.putIfAbsent(d.toIso(), "${days}일")
      }
    }
    val yStart = maxOf(start.year + 1, rangeStart.year)
    for (y in yStart..rangeEnd.year) {
      val d = anniversaryIn(start, y)
      if (d >= rangeStart && d <= rangeEnd) {
        result.putIfAbsent(d.toIso(), "${y - start.year}주년")
      }
    }
    return result
  }
}

object WidgetSnapshotStore {
  const val PREFS_NAME = "hyday_widget_snapshot"
  const val KEY_SNAPSHOT_JSON = "snapshot_json"
  private const val KEY_MONTH_OFFSET_PREFIX = "calendar_month_offset_"
  private const val KEY_SELECTED_DATE_PREFIX = "calendar_selected_date_"
  @Volatile private var cachedAppScheme: String? = null

  fun saveRaw(context: Context, json: String) {
    context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .edit()
      .putString(KEY_SNAPSHOT_JSON, json)
      .apply()
  }

  fun clear(context: Context) {
    context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .edit()
      .remove(KEY_SNAPSHOT_JSON)
      .apply()
  }

  fun readRaw(context: Context): String? =
    context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .getString(KEY_SNAPSHOT_JSON, null)

  fun load(context: Context): WidgetSnapshotData {
    val raw = readRaw(context) ?: return WidgetSnapshotData()
    return try {
      val root = JSONObject(raw)
      val schedulesList = mutableListOf<WidgetScheduleItem>()
      val schedulesArr = root.optJSONArray("schedules") ?: JSONArray()
      for (i in 0 until schedulesArr.length()) {
        val obj = schedulesArr.optJSONObject(i) ?: continue
        val date = obj.optString("date", "")
        if (date.length != 10) continue
        schedulesList.add(
          WidgetScheduleItem(
            id = obj.optString("id", "$i"),
            title = obj.optString("title", ""),
            date = date,
            endDate = obj.optString("endDate", date).ifEmpty { date },
            fill = obj.optString("fill", "#FFE3EE"),
            ink = obj.optString("ink", "#9E3B63"),
          )
        )
      }
      val stickersMap = linkedMapOf<String, String>()
      val stickersObj = root.optJSONObject("stickers")
      if (stickersObj != null) {
        val keys = stickersObj.keys()
        while (keys.hasNext()) {
          val k = keys.next()
          val v = stickersObj.optString(k, "")
          if (v.isNotEmpty()) stickersMap[k] = v
        }
      }
      val holidaysMap = linkedMapOf<String, String>()
      val holidaysObj = root.optJSONObject("holidays")
      if (holidaysObj != null) {
        val keys = holidaysObj.keys()
        while (keys.hasNext()) {
          val k = keys.next()
          val v = holidaysObj.optString(k, "")
          if (v.isNotEmpty()) holidaysMap[k] = v
        }
      }
      WidgetSnapshotData(
        coupleName = root.optString("coupleName", "우리의 디데이").ifBlank { "우리의 디데이" },
        firstDay = root.optString("firstDay", ""),
        includeFirstDay = root.optBoolean("includeFirstDay", true),
        sharedBubble = root.optString("sharedBubble", ""),
        schedules = schedulesList,
        stickers = stickersMap,
        holidays = holidaysMap,
      )
    } catch (_: Exception) {
      WidgetSnapshotData()
    }
  }

  fun getMonthOffset(context: Context, appWidgetId: Int): Int =
    context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .getInt("$KEY_MONTH_OFFSET_PREFIX$appWidgetId", 0)

  fun setMonthOffset(context: Context, appWidgetId: Int, offset: Int) {
    val clamped = offset.coerceIn(-12, 12)
    context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .edit()
      .putInt("$KEY_MONTH_OFFSET_PREFIX$appWidgetId", clamped)
      .apply()
  }

  fun getSelectedDate(context: Context, appWidgetId: Int): String? =
    context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .getString("$KEY_SELECTED_DATE_PREFIX$appWidgetId", null)

  fun setSelectedDate(context: Context, appWidgetId: Int, iso: String?) {
    val editor = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
    if (iso == null) {
      editor.remove("$KEY_SELECTED_DATE_PREFIX$appWidgetId")
    } else {
      editor.putString("$KEY_SELECTED_DATE_PREFIX$appWidgetId", iso)
    }
    editor.apply()
  }

  fun removeMonthOffset(context: Context, appWidgetId: Int) {
    context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .edit()
      .remove("$KEY_MONTH_OFFSET_PREFIX$appWidgetId")
      .remove("$KEY_SELECTED_DATE_PREFIX$appWidgetId")
      .apply()
  }

  fun resolveAppScheme(context: Context): String {
    cachedAppScheme?.let { return it }
    val resolved = try {
      val info = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        context.packageManager.getApplicationInfo(
          context.packageName,
          PackageManager.ApplicationInfoFlags.of(PackageManager.GET_META_DATA.toLong()),
        )
      } else {
        @Suppress("DEPRECATION")
        context.packageManager.getApplicationInfo(context.packageName, PackageManager.GET_META_DATA)
      }
      info.metaData?.getString("HYDAY_WIDGET_SCHEME")?.takeIf { it.isNotBlank() } ?: "hyday"
    } catch (_: Exception) {
      "hyday"
    }
    cachedAppScheme = resolved
    return resolved
  }

  fun deepLinkPendingIntent(context: Context, route: String, requestCode: Int): PendingIntent {
    val scheme = resolveAppScheme(context)
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse("$scheme://$route")).apply {
      setPackage(context.packageName)
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    }
    val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    return PendingIntent.getActivity(context, requestCode, intent, flags)
  }
}
