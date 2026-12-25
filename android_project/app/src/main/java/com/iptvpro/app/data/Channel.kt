package com.iptvpro.app.data

data class TvChannel(
    val id: String,
    val name: String,
    val streamUrl: String,
    val group: String = "Digər kanallar",
    val logoUrl: String? = null,
    val tvgId: String? = null,
    val tvgName: String? = null
)
