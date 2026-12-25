package com.iptvpro.app.data

/**
 * Small, dependency-free M3U/M3U8 playlist parser.
 * It parses metadata from EXTINF and associates the following non-comment line as the stream URL.
 */
object M3uParser {
    fun parse(content: String): List<TvChannel> {
        val result = mutableListOf<TvChannel>()
        var pending: Metadata? = null

        content.lineSequence().map { it.trim().removePrefix("\uFEFF") }.forEach { line ->
            when {
                line.isEmpty() -> Unit
                line.startsWith("#EXTINF", ignoreCase = true) -> pending = parseExtInf(line)
                line.startsWith("#") -> Unit
                pending != null -> {
                    val meta = pending!!
                    result += TvChannel(
                        id = "${result.size}:${meta.tvgId.orEmpty()}:${meta.name}",
                        name = meta.name.ifBlank { "Kanal ${result.size + 1}" },
                        streamUrl = line,
                        group = meta.group.ifBlank { "Digər kanallar" },
                        logoUrl = meta.logo,
                        tvgId = meta.tvgId,
                        tvgName = meta.tvgName
                    )
                    pending = null
                }
            }
        }
        return result
    }

    private fun parseExtInf(line: String): Metadata {
        val comma = line.lastIndexOf(',')
        val attrs = if (comma >= 0) line.substring(0, comma) else line
        val name = if (comma >= 0) line.substring(comma + 1).trim() else "Adsız kanal"
        return Metadata(
            name = name,
            tvgId = attribute(attrs, "tvg-id"),
            tvgName = attribute(attrs, "tvg-name"),
            logo = attribute(attrs, "tvg-logo"),
            group = attribute(attrs, "group-title") ?: "Digər kanallar"
        )
    }

    private fun attribute(source: String, key: String): String? {
        val regex = Regex("""(?:^|\\s)${Regex.escape(key)}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s,]*))""", RegexOption.IGNORE_CASE)
        val match = regex.find(source) ?: return null
        return (match.groups[2]?.value ?: match.groups[3]?.value ?: match.groups[4]?.value)
            ?.takeIf { it.isNotBlank() }
    }

    private data class Metadata(
        val name: String,
        val tvgId: String?,
        val tvgName: String?,
        val logo: String?,
        val group: String
    )
}
