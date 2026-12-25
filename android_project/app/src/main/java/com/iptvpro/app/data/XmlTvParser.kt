package com.iptvpro.app.data

import android.util.Xml
import org.xmlpull.v1.XmlPullParser
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone

data class EpgProgram(
    val channelId: String,
    val title: String,
    val description: String,
    val startMillis: Long,
    val endMillis: Long
)

object XmlTvParser {
    fun parse(xml: String): List<EpgProgram> {
        val parser = Xml.newPullParser()
        parser.setInput(xml.reader())
        val result = mutableListOf<EpgProgram>()
        var event = parser.eventType
        var channel = ""
        var title = ""
        var description = ""
        var start = 0L
        var end = 0L
        var inProgramme = false
        while (event != XmlPullParser.END_DOCUMENT) {
            when (event) {
                XmlPullParser.START_TAG -> when (parser.name.lowercase(Locale.ROOT)) {
                    "programme" -> {
                        inProgramme = true
                        channel = parser.getAttributeValue(null, "channel").orEmpty()
                        start = parseXmlTvTime(parser.getAttributeValue(null, "start"))
                        end = parseXmlTvTime(parser.getAttributeValue(null, "stop"))
                        title = ""
                        description = ""
                    }
                    "title" -> if (inProgramme && title.isBlank()) title = parser.nextText().trim()
                    "desc" -> if (inProgramme && description.isBlank()) description = parser.nextText().trim()
                }
                XmlPullParser.END_TAG -> if (parser.name.equals("programme", true)) {
                    if (channel.isNotBlank() && title.isNotBlank() && end > start) {
                        result += EpgProgram(channel, title, description, start, end)
                    }
                    inProgramme = false
                }
            }
            event = parser.next()
        }
        return result.sortedBy { it.startMillis }
    }

    private fun parseXmlTvTime(value: String?): Long {
        if (value.isNullOrBlank()) return 0L
        val formats = listOf("yyyyMMddHHmmss Z", "yyyyMMddHHmmss")
        for (pattern in formats) {
            try {
                val formatter = SimpleDateFormat(pattern, Locale.US).apply {
                    isLenient = false
                    timeZone = TimeZone.getTimeZone("UTC")
                }
                return formatter.parse(value.trim())?.time ?: continue
            } catch (_: Exception) { }
        }
        return 0L
    }
}
