package com.iptvpro.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.runtime.SideEffect
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.media3.common.util.UnstableApi
import com.iptvpro.app.data.M3uParser
import com.iptvpro.app.data.EpgProgram
import com.iptvpro.app.data.XmlTvParser
import com.iptvpro.app.data.TvChannel
import com.iptvpro.app.player.NativePlayer
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.net.URL

private val ScreenBlack = Color(0xFF0B111B)
private val PanelBlack = Color(0xFF151F2C)
private val FocusWhite = Color(0xFFF7F8FA)
private val FocusBlue = Color(0xFF0878F9)
private val Muted = Color(0xFF9AA3B2)
private val DividerDark = Color(0xFF2B3A4D)

class MainActivity : ComponentActivity() {
    @OptIn(UnstableApi::class)
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { MaterialTheme { IptvProHome() } }
    }
}

@OptIn(UnstableApi::class)
@Composable
private fun IptvProHome() {
    val context = LocalContext.current
    val hostView = LocalView.current
    val scope = rememberCoroutineScope()
    val sections = listOf("Bütün kanallar", "Seçilmişlər", "Kino", "Xəbərlər", "İdman", "Musiqi", "Cizgi filmləri", "Əyləncə", "Digər kanallar", "TV Bələdçisi", "Playlistlər", "Xtream Codes", "Yazılar", "Multiview", "Parametrlər")
    var selectedSection by remember { mutableIntStateOf(0) }
    var channels by remember { mutableStateOf(emptyList<TvChannel>()) }
    var selectedChannel by remember { mutableStateOf<TvChannel?>(null) }
    var browsingChannel by remember { mutableStateOf<TvChannel?>(null) }
    var favoriteIds by remember { mutableStateOf(emptySet<String>()) }
    var search by remember { mutableStateOf("") }
    var playlistUrl by remember { mutableStateOf("") }
    var playlistName by remember { mutableStateOf("Mənim playlistim") }
    var status by remember { mutableStateOf("M3U playlist əlavə edin") }
    var loading by remember { mutableStateOf(false) }
    var groupFilter by remember { mutableStateOf("Hamısı") }
    var playerExpanded by remember { mutableStateOf(false) }
    var addStep by remember { mutableIntStateOf(0) }
    var pendingPlaylist by remember { mutableStateOf<String?>(null) }
    var sourceMode by remember { mutableStateOf("URL") }
    var savedPlaylistNames by remember { mutableStateOf(emptyList<String>()) }
    var selectedSavedPlaylistName by remember { mutableStateOf<String?>(null) }
    var renamePlaylistName by remember { mutableStateOf("") }
    var epgUrl by remember { mutableStateOf("") }
    var epgPrograms by remember { mutableStateOf(emptyList<EpgProgram>()) }
    var epgLoading by remember { mutableStateOf(false) }
    var epgStatus by remember { mutableStateOf("XMLTV ünvanı əlavə edilməyib") }

    // Keep Android TV awake while a channel is selected for live playback.
    SideEffect { hostView.keepScreenOn = selectedChannel != null }

    val prefs = remember { context.getSharedPreferences("iptv_pro", android.content.Context.MODE_PRIVATE) }

    fun acceptPlaylist(text: String, name: String = playlistName) {
        val parsed = M3uParser.parse(text)
        if (parsed.isEmpty()) {
            status = "Playlist oxunmadı. M3U faylının formatını və linki yoxlayın."
            return
        }
        val safeName = name.ifBlank { "Playlist ${savedPlaylistNames.size + 1}" }
        val key = "playlist_${System.currentTimeMillis()}"
        prefs.edit().putString(key, text).putString("${key}_name", safeName)
            .putString("last_m3u", text).putString("last_playlist_name", safeName).apply()
        savedPlaylistNames = prefs.all.keys.filter { it.startsWith("playlist_") && !it.endsWith("_name") }
            .mapNotNull { prefs.getString("${it}_name", null) }
        channels = parsed
        selectedChannel = parsed.firstOrNull()
        browsingChannel = selectedChannel
        groupFilter = "Hamısı"
        search = ""
        status = "${parsed.size} kanal uğurla əlavə edildi"
        selectedSection = 0
        addStep = 0
    }

    fun addAzerbaijanChannels() {
        scope.launch {
            loading = true
            status = "Azərbaycan kanalları yüklənir..."
            try {
                val source = "https://iptv-org.github.io/iptv/countries/az.m3u"
                val body = withContext(Dispatchers.IO) {
                    URL(source).openConnection().apply {
                        connectTimeout = 15000
                        readTimeout = 30000
                        setRequestProperty("User-Agent", "IPTVPro/1.0 AndroidTV")
                    }.getInputStream().bufferedReader(Charsets.UTF_8).use { it.readText() }
                }
                val tagged = body.lineSequence().joinToString("\\n") { line ->
                    if (line.trimStart().startsWith("#EXTINF", true) &&
                        !line.contains("group-title=", true)
                    ) line.replaceFirst("#EXTINF:", "#EXTINF:-1 group-title=\\\"Azərbaycan\\\" ")
                    else line
                }
                val parsed = M3uParser.parse(tagged)
                if (parsed.isEmpty()) {
                    status = "Azərbaycan playlistindən kanal tapılmadı"
                } else {
                    acceptPlaylist(tagged, "Azərbaycan kanalları")
                    status = "${parsed.size} Azərbaycan kanalı əlavə edildi"
                }
            } catch (e: Exception) {
                status = "Azərbaycan kanalları yüklənmədi: ${e.localizedMessage ?: "internet bağlantısını yoxlayın"}"
            } finally {
                loading = false
            }
        }
    }

    val filePicker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) {
            scope.launch {
                loading = true
                status = "Fayl oxunur..."
                try {
                    val text = withContext(Dispatchers.IO) {
                        context.contentResolver.openInputStream(uri)?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }
                            ?: error("Fayl açıla bilmədi")
                    }
                    val parsed = M3uParser.parse(text)
                    if (parsed.isEmpty()) {
                        status = "Bu faylda kanal tapılmadı. M3U formatını yoxlayın."
                    } else {
                        pendingPlaylist = text
                        playlistName = uri.lastPathSegment?.substringAfterLast('/')?.substringBeforeLast('.') ?: playlistName
                        addStep = 1
                        status = "${parsed.size} kanal tapıldı. Playlist adını təsdiqləyin."
                    }
                } catch (e: Exception) {
                    status = "Fayl xətası: ${e.localizedMessage ?: "oxunmadı"}"
                } finally { loading = false }
            }
        }
    }

    LaunchedEffect(Unit) {
        epgUrl = prefs.getString("epg_url", "") ?: ""
        favoriteIds = prefs.getStringSet("favorite_channel_ids", emptySet())?.toSet() ?: emptySet()
        val saved = prefs.getString("last_m3u", null)
        val lastName = prefs.getString("last_playlist_name", "Mənim playlistim") ?: "Mənim playlistim"
        if (!saved.isNullOrBlank()) {
            val parsed = M3uParser.parse(saved)
            channels = parsed
            selectedChannel = parsed.firstOrNull()
            playlistName = lastName
        }
        savedPlaylistNames = prefs.all.keys.filter { it.startsWith("playlist_") && !it.endsWith("_name") }
            .mapNotNull { prefs.getString("${it}_name", null) }
    }

    val groups = remember(channels) { listOf("Hamısı") + channels.map { it.group }.filter { it.isNotBlank() }.distinct().sorted() }
    val categoryTerms = listOf("all", "kino|film|movie|cinema", "xəbər|xeber|news", "idman|sport", "musiqi|music", "cizgi|cartoon|animation", "əyləncə|eylence|entertainment", "digər|other")
    val visibleChannels = remember(channels, search, groupFilter, selectedSection, favoriteIds) {
        channels.filter { channel ->
            val categoryMatch = when (selectedSection) {
                1 -> channel.id in favoriteIds
                0, in 9..14 -> true
                else -> {
                    val terms = categoryTerms.getOrNull(selectedSection - 1)?.split("|") ?: emptyList()
                    terms.any { term -> channel.group.contains(term, true) || channel.name.contains(term, true) }
                }
            }
            categoryMatch && (groupFilter == "Hamısı" || channel.group == groupFilter) &&
                (search.isBlank() || channel.name.contains(search, true) || channel.group.contains(search, true))
        }
    }

    if (playerExpanded) {
        Box(Modifier.fillMaxSize().background(Color(0xFF080D14))) {
            NativePlayer(selectedChannel?.streamUrl)
            Column(Modifier.align(Alignment.TopStart).padding(24.dp)) {
                FocusAction("← Geri", onClick = { playerExpanded = false })
                Spacer(Modifier.height(8.dp))
                Text(selectedChannel?.name ?: "Canlı yayım", color = Color.White, fontSize = 20.sp, fontWeight = FontWeight.Bold)
            }
        }
        return
    }

    Row(Modifier.fillMaxSize().background(ScreenBlack).padding(20.dp), horizontalArrangement = Arrangement.spacedBy(18.dp)) {
        Column(
            Modifier.width(205.dp).fillMaxHeight().background(PanelBlack, RoundedCornerShape(16.dp)).padding(13.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Text("IPTV PRO", color = Color.White, fontSize = 23.sp, fontWeight = FontWeight.Bold)
            Text("LIVE TELEVISION", color = Muted, fontSize = 10.sp, letterSpacing = 1.4.sp)
            Spacer(Modifier.height(12.dp))
            sections.forEachIndexed { index, label ->
                val active = selectedSection == index
                FocusMenuItem(label, active) { selectedSection = index }
            }
            Spacer(Modifier.weight(1f))
            Text(if (channels.isEmpty()) "Playlist yoxdur" else "${channels.size} kanal • ${playlistName}", color = Muted, fontSize = 10.sp, maxLines = 2)
        }

        Column(Modifier.weight(1f).fillMaxHeight()) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text(sections[selectedSection], color = Color.White, fontSize = 27.sp, fontWeight = FontWeight.SemiBold)
                Spacer(Modifier.weight(1f))
                Text(status, color = Muted, fontSize = 12.sp, maxLines = 1)
            }
            Spacer(Modifier.height(13.dp))
            when (selectedSection) {
                in 0..8 -> {
                    if (channels.isEmpty()) {
                        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                            Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(13.dp)) {
                                Text("Hələ playlist əlavə edilməyib", color = Color.White, fontSize = 23.sp)
                                Text("M3U linki və ya faylı əlavə edərək başlayın.", color = Muted, fontSize = 16.sp)
                                FocusAction("＋ Playlist əlavə et", onClick = { selectedSection = 10; addStep = 0 })
                            }
                        }
                    } else {
                        Row(Modifier.fillMaxSize(), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                            Column(Modifier.weight(1.02f).fillMaxHeight()) {
                                TextFieldLine(search, { search = it }, "⌕  Kanal axtar...")
                                Spacer(Modifier.height(9.dp))
                                LazyRow(horizontalArrangement = Arrangement.spacedBy(7.dp), contentPadding = PaddingValues(vertical = 2.dp)) {
                                    items(groups) { group ->
                                        FocusChip(group, groupFilter == group) { groupFilter = group }
                                    }
                                }
                                Spacer(Modifier.height(8.dp))
                                Row(Modifier.fillMaxWidth().padding(horizontal = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                                    Text("KANALLAR", color = Muted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                    Spacer(Modifier.weight(1f))
                                    Text("${visibleChannels.size}", color = Muted, fontSize = 11.sp)
                                }
                                Spacer(Modifier.height(5.dp))
                                LazyColumn(verticalArrangement = Arrangement.spacedBy(4.dp), modifier = Modifier.weight(1f)) {
                                    items(visibleChannels, key = { it.id }) { channel ->
                                        val active = selectedChannel?.id == channel.id
                                        FocusChannelItem(
                                            channel.name,
                                            channel.group,
                                            active,
                                            onFocus = { browsingChannel = channel },
                                            onClick = {
                                                selectedChannel = channel
                                                browsingChannel = channel
                                            }
                                        )
                                    }
                                }
                            }
                            Column(Modifier.weight(1.12f).fillMaxHeight()) {
                                Box(Modifier.fillMaxWidth().weight(1f).background(Color(0xFF080D14), RoundedCornerShape(12.dp)).border(1.dp, DividerDark, RoundedCornerShape(12.dp))) {
                                    if (selectedChannel != null) NativePlayer(selectedChannel?.streamUrl)
                                    else Text("Kanal seçin", color = Muted, modifier = Modifier.align(Alignment.Center))
                                }
                                Spacer(Modifier.height(9.dp))
                                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                                    Column(Modifier.weight(1f)) {
                                        Text(selectedChannel?.name ?: "Canlı yayım", color = Color.White, fontSize = 18.sp, fontWeight = FontWeight.SemiBold, maxLines = 1)
                                        Text(selectedChannel?.group ?: "Kanal qrupu", color = Muted, fontSize = 12.sp)
                                    }
                                    Row(horizontalArrangement = Arrangement.spacedBy(7.dp), verticalAlignment = Alignment.CenterVertically) {
                                        FocusAction(
                                            if (selectedChannel?.id?.let { it in favoriteIds } == true) "★ Seçilmişlərdə" else "☆ Seçilmişlərə əlavə et",
                                            onClick = {
                                                selectedChannel?.let { channel ->
                                                    favoriteIds = if (channel.id in favoriteIds) favoriteIds - channel.id else favoriteIds + channel.id
                                                    prefs.edit().putStringSet("favorite_channel_ids", favoriteIds).apply()
                                                }
                                            }
                                        )
                                        FocusAction("⛶ Tam ekran", onClick = { playerExpanded = true })
                                    }
                                }
                                Spacer(Modifier.height(5.dp))
                                Text("OK: kanal seç • ⛶: tam ekran", color = Muted, fontSize = 11.sp)
                            }
                        }
                    }
                }
                10 -> {
                    Column(Modifier.fillMaxWidth().background(PanelBlack, RoundedCornerShape(14.dp)).padding(22.dp), verticalArrangement = Arrangement.spacedBy(13.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                            Text(if (addStep == 0) "Playlist əlavə et" else "Playlist məlumatları", color = Color.White, fontSize = 22.sp, fontWeight = FontWeight.Bold)
                            Spacer(Modifier.weight(1f))
                            Text("ADDIM ${addStep + 1}/2", color = Muted, fontSize = 11.sp)
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            FocusChip("M3U URL", sourceMode == "URL") { sourceMode = "URL" }
                            FocusChip("Fayl", sourceMode == "Fayl") { sourceMode = "Fayl" }
                        }
                        if (addStep == 0) {
                            Text("M3U playlist ünvanını daxil edin və ya cihazdan fayl seçin.", color = Muted, fontSize = 14.sp)
                            FocusAction(
                                if (loading) "Azərbaycan kanalları yüklənir..." else "🇦🇿 Azərbaycan kanallarını əlavə et",
                                enabled = !loading,
                                onClick = { addAzerbaijanChannels() }
                            )
                            Text("Açıq yayımlar iptv-org siyahısından alınır; bəzi kanallar region məhdudiyyətinə görə açılmaya bilər.", color = Muted, fontSize = 11.sp)
                            if (sourceMode == "URL") {
                                Text("Playlist URL", color = Color.White, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                                TextFieldLine(playlistUrl, { playlistUrl = it }, "http:// və ya https://")
                                Text("Nümunə: https://example.com/playlist.m3u", color = Muted, fontSize = 11.sp)
                                FocusAction(if (loading) "Yüklənir..." else "Davam et", enabled = !loading) {
                                    val target = playlistUrl.trim()
                                    if (!target.startsWith("https://") && !target.startsWith("http://")) {
                                        status = "Düzgün http/https ünvanı daxil edin"
                                    } else {
                                        scope.launch {
                                            loading = true
                                            status = "Playlist yoxlanılır..."
                                            try {
                                                val body = withContext(Dispatchers.IO) {
                                                    URL(target).openConnection().apply {
                                                        connectTimeout = 15000
                                                        readTimeout = 25000
                                                        setRequestProperty("User-Agent", "IPTVPro/1.0 AndroidTV")
                                                    }.getInputStream().bufferedReader(Charsets.UTF_8).use { it.readText() }
                                                }
                                                val parsed = M3uParser.parse(body)
                                                if (parsed.isEmpty()) status = "Bu URL-dən kanal tapılmadı"
                                                else {
                                                    pendingPlaylist = body
                                                    playlistName = target.substringAfterLast('/').substringBefore('?').ifBlank { "M3U playlist" }
                                                    addStep = 1
                                                    status = "${parsed.size} kanal tapıldı. Playlist adını təsdiqləyin."
                                                }
                                            } catch (e: Exception) {
                                                status = "URL açıla bilmədi: ${e.localizedMessage ?: "əlaqəni yoxlayın"}"
                                            } finally { loading = false }
                                        }
                                    }
                                }
                            } else {
                                Text("Cihazdan M3U faylı seçin", color = Color.White, fontSize = 14.sp)
                                FocusAction("Fayl seç (.m3u / .m3u8)", enabled = !loading) { filePicker.launch(arrayOf("*/*")) }
                            }
                        } else {
                            Text("Playlist adı", color = Color.White, fontSize = 14.sp)
                            TextFieldLine(playlistName, { playlistName = it }, "Mənim playlistim")
                            FocusAction("Yadda saxla və kanalları aç", enabled = pendingPlaylist != null) {
                                pendingPlaylist?.let { acceptPlaylist(it, playlistName) }
                            }
                            FocusAction("Geri", onClick = { addStep = 0; pendingPlaylist = null })
                        }
                        Text(status, color = Muted, fontSize = 12.sp)
                        Text("M3U və M3U8 formatları dəstəklənir. Yayım linkləri provayder tərəfindən açıq olmalıdır.", color = Muted, fontSize = 11.sp)
                    }
                    Spacer(Modifier.height(12.dp))
                    Text("Əlavə edilmiş playlistlər", color = Color.White, fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
                    if (savedPlaylistNames.isEmpty()) {
                        Text("Hələ yadda saxlanmış playlist yoxdur.", color = Muted, fontSize = 13.sp)
                    } else {
                        LaunchedEffect(savedPlaylistNames) {
                            if (selectedSavedPlaylistName !in savedPlaylistNames) {
                                selectedSavedPlaylistName = savedPlaylistNames.firstOrNull()
                            }
                        }
                        LaunchedEffect(selectedSavedPlaylistName) {
                            renamePlaylistName = selectedSavedPlaylistName ?: ""
                        }
                        Row(Modifier.fillMaxWidth().heightIn(min = 230.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            Column(
                                Modifier.weight(1.15f).background(PanelBlack, RoundedCornerShape(10.dp)).padding(10.dp),
                                verticalArrangement = Arrangement.spacedBy(7.dp)
                            ) {
                                Text("PLAYLIST SİYAHISI", color = Muted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                savedPlaylistNames.forEach { savedName ->
                                    FocusChannelItem(
                                        savedName,
                                        "M3U playlist",
                                        selectedSavedPlaylistName == savedName
                                    ) { selectedSavedPlaylistName = savedName }
                                }
                            }
                            Column(
                                Modifier.weight(0.9f).background(PanelBlack, RoundedCornerShape(10.dp)).padding(13.dp),
                                verticalArrangement = Arrangement.spacedBy(9.dp)
                            ) {
                                Text("Playlist əməliyyatları", color = Color.White, fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
                                Text(selectedSavedPlaylistName ?: "Playlist seçin", color = Muted, fontSize = 12.sp, maxLines = 1)
                                TextFieldLine(renamePlaylistName, { renamePlaylistName = it }, "Yeni playlist adı")
                                FocusAction("Yenilə", enabled = selectedSavedPlaylistName != null) {
                                    val savedName = selectedSavedPlaylistName
                                    val key = prefs.all.keys.firstOrNull { it.startsWith("playlist_") && !it.endsWith("_name") && prefs.getString("${it}_name", null) == savedName }
                                    val savedText = key?.let { prefs.getString(it, null) }
                                    if (!savedText.isNullOrBlank()) {
                                        val parsed = M3uParser.parse(savedText)
                                        if (parsed.isNotEmpty()) {
                                            channels = parsed
                                            selectedChannel = parsed.firstOrNull()
                                            playlistName = savedName ?: playlistName
                                            selectedSection = 0
                                            status = "${parsed.size} kanal yenidən yükləndi"
                                        } else status = "Yadda saxlanmış playlist oxunmadı"
                                    }
                                }
                                FocusAction("Adını dəyiş", enabled = selectedSavedPlaylistName != null) {
                                    val oldName = selectedSavedPlaylistName
                                    val key = prefs.all.keys.firstOrNull { it.startsWith("playlist_") && !it.endsWith("_name") && prefs.getString("${it}_name", null) == oldName }
                                    if (key != null && renamePlaylistName.isNotBlank()) {
                                        prefs.edit().putString("${key}_name", renamePlaylistName.trim()).apply()
                                        savedPlaylistNames = prefs.all.keys.filter { it.startsWith("playlist_") && !it.endsWith("_name") }
                                            .mapNotNull { prefs.getString("${it}_name", null) }
                                        selectedSavedPlaylistName = renamePlaylistName.trim()
                                        status = "Playlist adı dəyişdirildi"
                                    } else {
                                        status = "Yeni playlist adını sağdakı sahəyə yazın"
                                    }
                                }
                                FocusAction("Sil", enabled = selectedSavedPlaylistName != null) {
                                    val oldName = selectedSavedPlaylistName
                                    val key = prefs.all.keys.firstOrNull { it.startsWith("playlist_") && !it.endsWith("_name") && prefs.getString("${it}_name", null) == oldName }
                                    if (key != null) prefs.edit().remove(key).remove("${key}_name").apply()
                                    savedPlaylistNames = prefs.all.keys.filter { it.startsWith("playlist_") && !it.endsWith("_name") }
                                        .mapNotNull { prefs.getString("${it}_name", null) }
                                    selectedSavedPlaylistName = savedPlaylistNames.firstOrNull()
                                    status = "Playlist silindi"
                                }
                                FocusAction("Backup et", enabled = false) { }
                                FocusAction("Restore et", enabled = false) { }
                                Text("Backup/Restore fayl seçimi inteqrasiya olunmayıb.", color = Muted, fontSize = 10.sp)
                            }
                        }
                    }
                }
                9 -> {
                    val channel = selectedChannel
                    val now = System.currentTimeMillis()
                    val channelPrograms = epgPrograms.filter { program ->
                        (channel?.tvgId?.equals(program.channelId, true) == true ||
                            channel?.tvgName?.equals(program.channelId, true) == true) &&
                            program.endMillis > now
                    }
                    Column(Modifier.fillMaxSize().background(PanelBlack, RoundedCornerShape(12.dp)).padding(18.dp)) {
                        Text("TV Bələdçisi", color = Color.White, fontSize = 22.sp, fontWeight = FontWeight.Bold)
                        Spacer(Modifier.height(8.dp))
                        Text(if (channel == null) "Əvvəlcə kanal seçin." else "Kanal: ${channel.name}", color = Muted, fontSize = 14.sp)
                        Spacer(Modifier.height(12.dp))
                        if (channelPrograms.isEmpty()) {
                            Text(if (epgPrograms.isEmpty()) "EPG məlumatı yoxdur. Parametrlər bölməsində XMLTV linkini əlavə edib yükləyin." else "Bu kanal üçün uyğun EPG proqramı tapılmadı. M3U tvg-id və XMLTV channel ID eyni olmalıdır.", color = Muted, fontSize = 14.sp)
                        } else {
                            LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                items(channelPrograms) { program ->
                                    Column(Modifier.fillMaxWidth().background(Color(0xFF1C2938), RoundedCornerShape(8.dp)).padding(12.dp)) {
                                        val timeFormat = remember { java.text.SimpleDateFormat("HH:mm", java.util.Locale.getDefault()) }
                                        Text("${timeFormat.format(java.util.Date(program.startMillis))} – ${timeFormat.format(java.util.Date(program.endMillis))}", color = FocusBlue, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                                        Text(program.title, color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
                                        if (program.description.isNotBlank()) Text(program.description, color = Muted, fontSize = 12.sp, maxLines = 3)
                                    }
                                }
                            }
                        }
                    }
                }
                11 -> Placeholder("Xtream Codes\nServer URL, istifadəçi adı və şifrə ilə giriş modulu növbəti inteqrasiya mərhələsində aktiv ediləcək.")
                12 -> Placeholder("Yazılar\nYalnız yayım və cihaz real qeydiyyatı dəstəklədikdə yazı yaratmaq mümkün olacaq.")
                13 -> Placeholder("Multiview\nBir neçə yayımın eyni vaxtda göstərilməsi cihazın dekoder imkanları yoxlanıldıqdan sonra aktiv ediləcək.")
                14 -> {
                    Column(Modifier.fillMaxWidth().background(PanelBlack, RoundedCornerShape(14.dp)).padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Text("Parametrlər", color = Color.White, fontSize = 22.sp, fontWeight = FontWeight.Bold)
                        Text("EPG / XMLTV", color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
                        Text("XMLTV proqram cədvəli ünvanı", color = Muted, fontSize = 13.sp)
                        TextFieldLine(epgUrl, { epgUrl = it }, "https://example.com/epg.xml")
                        FocusAction(if (epgLoading) "EPG yüklənir..." else "EPG-ni yüklə", enabled = !epgLoading) {
                            val target = epgUrl.trim()
                            if (!target.startsWith("https://") && !target.startsWith("http://")) {
                                epgStatus = "Düzgün http/https XMLTV ünvanı daxil edin"
                            } else {
                                scope.launch {
                                    epgLoading = true
                                    epgStatus = "XMLTV faylı yüklənir..."
                                    try {
                                        val xml = withContext(Dispatchers.IO) {
                                            URL(target).openConnection().apply {
                                                connectTimeout = 15000
                                                readTimeout = 30000
                                                setRequestProperty("User-Agent", "IPTVPro/1.0 AndroidTV")
                                            }.getInputStream().bufferedReader(Charsets.UTF_8).use { it.readText() }
                                        }
                                        val parsed = withContext(Dispatchers.Default) { XmlTvParser.parse(xml) }
                                        epgPrograms = parsed
                                        prefs.edit().putString("epg_url", target).apply()
                                        epgStatus = if (parsed.isEmpty()) "XMLTV oxundu, amma proqram tapılmadı" else "${parsed.size} proqram yükləndi"
                                    } catch (e: Exception) {
                                        epgStatus = "EPG xətası: ${e.localizedMessage ?: "linki yoxlayın"}"
                                    } finally { epgLoading = false }
                                }
                            }
                        }
                        Text(epgStatus, color = Muted, fontSize = 12.sp)
                        FocusAction("TV Bələdçisinə keç", onClick = { selectedSection = 9 })
                        DividerDark.let { Spacer(Modifier.fillMaxWidth().height(1.dp).background(it)) }
                        Text("Görünüş: tünd navy fon • mavi seçim • Android TV pultu üçün fokus", color = Muted, fontSize = 12.sp)
                    }
                }
                else -> Placeholder("Bu modul növbəti mərhələdə aktivləşdiriləcək.")
            }
            Spacer(Modifier.height(6.dp))
            Text("Pult: ox düymələri ilə hərəkət • OK: seç • BACK: geri", color = Muted, fontSize = 11.sp)
        }
    }
}

@Composable
private fun FocusMenuItem(label: String, selected: Boolean, onClick: () -> Unit) {
    var focused by remember { mutableStateOf(false) }
    val highlighted = focused
    Row(
        Modifier.fillMaxWidth()
            .background(if (highlighted) FocusWhite else if (selected) FocusBlue.copy(alpha = 0.24f) else Color.Transparent, RoundedCornerShape(9.dp))
            .border(if (highlighted) 1.dp else 0.dp, if (highlighted) FocusWhite else Color.Transparent, RoundedCornerShape(9.dp))
            .clickable { onClick() }.onFocusChanged { focused = it.isFocused }.focusable()
            .padding(horizontal = 12.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(label, color = if (highlighted) Color.Black else Color.White, fontSize = 16.sp, fontWeight = if (selected || highlighted) FontWeight.SemiBold else FontWeight.Normal)
    }
}

@Composable
private fun FocusChannelItem(
    name: String,
    group: String,
    selected: Boolean,
    onFocus: () -> Unit = {},
    onClick: () -> Unit
) {
    var focused by remember { mutableStateOf(false) }
    Row(
        Modifier.fillMaxWidth()
            .background(if (focused) FocusWhite else if (selected) FocusBlue.copy(alpha = 0.28f) else Color(0xFF1A2635), RoundedCornerShape(8.dp))
            .border(if (focused) 1.dp else 0.dp, if (focused) FocusWhite else Color.Transparent, RoundedCornerShape(8.dp))
            .clickable { onClick() }.onFocusChanged {
                val gained = it.isFocused && !focused
                focused = it.isFocused
                if (gained) onFocus()
            }.focusable()
            .padding(horizontal = 11.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(name, color = if (focused) Color.Black else Color.White, fontSize = 14.sp, modifier = Modifier.weight(1f), maxLines = 1)
        if (group.isNotBlank()) Text(group, color = if (focused) Color.DarkGray else Muted, fontSize = 10.sp, maxLines = 1)
    }
}

@Composable
private fun FocusChip(label: String, selected: Boolean, onClick: () -> Unit) {
    var focused by remember { mutableStateOf(false) }
    Box(
        Modifier.background(if (focused) FocusWhite else if (selected) FocusBlue else PanelBlack, RoundedCornerShape(8.dp))
            .border(if (focused) 1.dp else 0.dp, if (focused) FocusWhite else Color.Transparent, RoundedCornerShape(8.dp))
            .clickable { onClick() }.onFocusChanged { focused = it.isFocused }.focusable()
            .padding(horizontal = 11.dp, vertical = 8.dp)
    ) {
        Text(label, color = if (focused) Color.Black else Color.White, fontSize = 12.sp, fontWeight = if (selected || focused) FontWeight.Bold else FontWeight.Normal, maxLines = 1)
    }
}

@Composable
private fun FocusAction(label: String, enabled: Boolean = true, onClick: () -> Unit) {
    var focused by remember { mutableStateOf(false) }
    Box(
        Modifier.background(if (focused) FocusWhite else FocusBlue, RoundedCornerShape(9.dp))
            .border(if (focused) 2.dp else 0.dp, if (focused) FocusWhite else Color.Transparent, RoundedCornerShape(9.dp))
            .clickable(enabled = enabled) { onClick() }.onFocusChanged { focused = it.isFocused }.focusable(enabled)
            .padding(horizontal = 17.dp, vertical = 11.dp)
    ) {
        Text(label, color = if (focused) Color.Black else Color.White, fontSize = 14.sp, fontWeight = FontWeight.Bold)
    }
}

@Composable
private fun TextFieldLine(value: String, onValue: (String) -> Unit, hint: String) {
    Row(Modifier.fillMaxWidth().background(Color(0xFF1C2938), RoundedCornerShape(8.dp)).border(1.dp, DividerDark, RoundedCornerShape(8.dp)).padding(13.dp)) {
        Box(Modifier.fillMaxWidth()) {
            if (value.isEmpty()) Text(hint, color = Muted, fontSize = 15.sp)
            BasicTextField(value, onValue, singleLine = true, modifier = Modifier.fillMaxWidth(), textStyle = TextStyle(color = Color.White, fontSize = 15.sp))
        }
    }
}

@Composable
private fun Placeholder(message: String) {
    Box(Modifier.fillMaxSize().background(PanelBlack, RoundedCornerShape(12.dp)).padding(24.dp), contentAlignment = Alignment.Center) {
        Text(message, color = Muted, fontSize = 18.sp)
    }
}
