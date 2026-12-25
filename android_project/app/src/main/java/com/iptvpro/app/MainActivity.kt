package com.iptvpro.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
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
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.media3.common.util.UnstableApi
import com.iptvpro.app.data.M3uParser
import com.iptvpro.app.data.TvChannel
import com.iptvpro.app.player.NativePlayer
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.net.URL

private val ScreenBlack = Color(0xFF050505)
private val PanelBlack = Color(0xFF111318)
private val FocusBlue = Color(0xFF0878F9)
private val Muted = Color(0xFF9AA3B2)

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
    val scope = rememberCoroutineScope()
    val sections = listOf("Canlı TV", "TV Bələdçisi", "Filmlər", "Playlistlər", "Yazılar", "Ayarlar")
    var selectedSection by remember { mutableIntStateOf(0) }
    var channels by remember { mutableStateOf(emptyList<TvChannel>()) }
    var selectedChannel by remember { mutableStateOf<TvChannel?>(null) }
    var search by remember { mutableStateOf("") }
    var playlistUrl by remember { mutableStateOf("") }
    var status by remember { mutableStateOf("M3U faylı və ya URL əlavə edin") }
    var loading by remember { mutableStateOf(false) }
    var groupFilter by remember { mutableStateOf("Hamısı") }

    fun acceptPlaylist(text: String) {
        context.getSharedPreferences("iptv_pro", android.content.Context.MODE_PRIVATE).edit().putString("last_m3u", text).apply()
        val parsed = M3uParser.parse(text)
        channels = parsed
        selectedChannel = parsed.firstOrNull()
        groupFilter = "Hamısı"
        status = if (parsed.isEmpty()) "Playlist oxunmadı: M3U formatını yoxlayın" else "${parsed.size} kanal yükləndi"
        selectedSection = 0
    }

    val filePicker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) {
            scope.launch {
                loading = true
                try {
                    val text = withContext(Dispatchers.IO) {
                        context.contentResolver.openInputStream(uri)?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }
                            ?: error("Fayl açıla bilmədi")
                    }
                    acceptPlaylist(text)
                } catch (e: Exception) {
                    status = "Fayl xətası: ${e.localizedMessage ?: "oxunmadı"}"
                } finally { loading = false }
            }
        }
    }

    LaunchedEffect(Unit) {
        val saved = context.getSharedPreferences("iptv_pro", android.content.Context.MODE_PRIVATE).getString("last_m3u", null)
        if (!saved.isNullOrBlank()) acceptPlaylist(saved)
    }

    val groups = remember(channels) { listOf("Hamısı") + channels.map { it.group }.distinct().sorted() }
    val visibleChannels = remember(channels, search, groupFilter) {
        channels.filter {
            (groupFilter == "Hamısı" || it.group == groupFilter) &&
                (search.isBlank() || it.name.contains(search, true) || it.group.contains(search, true))
        }
    }

    Row(Modifier.fillMaxSize().background(ScreenBlack).padding(22.dp)) {
        Column(
            Modifier.width(218.dp).fillMaxHeight().background(PanelBlack, RoundedCornerShape(16.dp)).padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(7.dp)
        ) {
            Text("IPTV PRO", color = Color.White, fontSize = 24.sp, fontWeight = FontWeight.Bold)
            Text("ANDROID TV", color = Muted, fontSize = 11.sp)
            Spacer(Modifier.height(14.dp))
            sections.forEachIndexed { index, label ->
                val active = selectedSection == index
                Box(
                    Modifier.fillMaxWidth().background(if (active) FocusBlue else Color.Transparent, RoundedCornerShape(9.dp))
                        .clickable { selectedSection = index }.onFocusChanged { if (it.isFocused) selectedSection = index }
                        .focusable().padding(horizontal = 12.dp, vertical = 13.dp),
                    contentAlignment = Alignment.CenterStart
                ) { Text(label, color = Color.White, fontSize = 17.sp) }
            }
            Spacer(Modifier.weight(1f))
            Text(status, color = Muted, fontSize = 11.sp)
        }

        Column(Modifier.weight(1f).fillMaxHeight().padding(start = 24.dp)) {
            Text(sections[selectedSection], color = Color.White, fontSize = 29.sp, fontWeight = FontWeight.SemiBold)
            Spacer(Modifier.height(14.dp))
            when (selectedSection) {
                0 -> {
                    if (channels.isEmpty()) {
                        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                            Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
                                Text("Hələ playlist əlavə edilməyib", color = Color.White, fontSize = 23.sp)
                                Text("Playlistlər bölməsindən M3U faylı və ya URL seçin.", color = Muted, fontSize = 16.sp)
                                Button(onClick = { selectedSection = 3 }) { Text("Playlist əlavə et") }
                            }
                        }
                    } else {
                        Row(Modifier.fillMaxSize(), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                            Column(Modifier.weight(0.92f).fillMaxHeight()) {
                                TextFieldLine(search, { search = it }, "Kanal axtar...")
                                Spacer(Modifier.height(8.dp))
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    groups.take(5).forEach { group ->
                                        Box(Modifier.background(if (groupFilter == group) FocusBlue else PanelBlack, RoundedCornerShape(7.dp))
                                            .clickable { groupFilter = group }.focusable().padding(8.dp)) {
                                            Text(group, color = Color.White, fontSize = 12.sp)
                                        }
                                    }
                                }
                                Spacer(Modifier.height(8.dp))
                                LazyColumn(verticalArrangement = Arrangement.spacedBy(5.dp)) {
                                    items(visibleChannels, key = { it.id }) { channel ->
                                        val active = selectedChannel?.id == channel.id
                                        Row(
                                            Modifier.fillMaxWidth().background(if (active) FocusBlue.copy(alpha = 0.28f) else PanelBlack, RoundedCornerShape(8.dp))
                                                .clickable { selectedChannel = channel }.onFocusChanged { if (it.isFocused) selectedChannel = channel }
                                                .focusable().padding(12.dp),
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text(channel.name, color = Color.White, fontSize = 15.sp, modifier = Modifier.weight(1f))
                                            Text(channel.group, color = Muted, fontSize = 11.sp)
                                        }
                                    }
                                }
                            }
                            Column(Modifier.weight(1.08f).fillMaxHeight()) {
                                Box(Modifier.fillMaxWidth().weight(0.66f).background(Color.Black, RoundedCornerShape(12.dp))) {
                                    if (selectedChannel != null) NativePlayer(selectedChannel?.streamUrl)
                                    else Text("Kanal seçin", color = Muted, modifier = Modifier.align(Alignment.Center))
                                }
                                Spacer(Modifier.height(10.dp))
                                Text(selectedChannel?.name ?: "Canlı yayım", color = Color.White, fontSize = 20.sp)
                                Text(selectedChannel?.group ?: "Kanal siyahısı boşdur", color = Muted, fontSize = 13.sp)
                                Spacer(Modifier.weight(0.34f))
                            }
                        }
                    }
                }
                3 -> {
                    Column(Modifier.fillMaxWidth().background(PanelBlack, RoundedCornerShape(14.dp)).padding(22.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                        Text("M3U playlist əlavə et", color = Color.White, fontSize = 21.sp)
                        Text("Cihazdan .m3u / .m3u8 faylı seçin və ya açıq playlist URL daxil edin.", color = Muted, fontSize = 14.sp)
                        Button(onClick = { filePicker.launch(arrayOf("*/*")) }, enabled = !loading) { Text("Fayl seç") }
                        Text("və ya URL", color = Muted, fontSize = 14.sp)
                        TextFieldLine(playlistUrl, { playlistUrl = it }, "https://...")
                        Button(onClick = {
                            val target = playlistUrl.trim()
                            if (!target.startsWith("https://") && !target.startsWith("http://")) {
                                status = "Düzgün http/https URL daxil edin"
                            } else {
                                scope.launch {
                                    loading = true
                                    status = "Playlist yüklənir..."
                                    try {
                                        val body = withContext(Dispatchers.IO) {
                                            URL(target).openConnection().apply {
                                                connectTimeout = 15000
                                                readTimeout = 20000
                                                setRequestProperty("User-Agent", "IPTVPro/1.0 AndroidTV")
                                            }.getInputStream().bufferedReader(Charsets.UTF_8).use { it.readText() }
                                        }
                                        acceptPlaylist(body)
                                    } catch (e: Exception) {
                                        status = "URL xətası: ${e.localizedMessage ?: "əlaqə alınmadı"}"
                                    } finally { loading = false }
                                }
                            }
                        }, enabled = !loading) { Text(if (loading) "Yüklənir..." else "URL-dən yüklə") }
                        Text(status, color = Muted, fontSize = 13.sp)
                        Text("${channels.size} kanal yaddaşda", color = Color.White, fontSize = 14.sp)
                    }
                }
                1 -> Placeholder("EPG/XMLTV bələdçisi növbəti modulda qoşulacaq.")
                2 -> Placeholder("Filmlər: provayder mənbələri və kataloq inteqrasiyası növbəti mərhələdə.")
                4 -> Placeholder("Yazılar: real yazma yalnız cihaz və yayım mənbəyi dəstəklədikdə aktiv ediləcək.")
                else -> Placeholder("Tətbiq parametrləri")
            }
            Spacer(Modifier.height(8.dp))
            Text("Pult: ox düymələri • OK: seç • BACK: geri", color = Muted, fontSize = 12.sp)
        }
    }
}

@Composable
private fun TextFieldLine(value: String, onValue: (String) -> Unit, hint: String) {
    Row(Modifier.fillMaxWidth().background(Color(0xFF1A1D24), RoundedCornerShape(8.dp)).padding(12.dp)) {
        Box {
            if (value.isEmpty()) Text(hint, color = Muted, fontSize = 15.sp)
            BasicTextField(value, onValue, singleLine = true, textStyle = TextStyle(color = Color.White, fontSize = 15.sp))
        }
    }
}

@Composable
private fun Placeholder(message: String) {
    Box(Modifier.fillMaxSize().background(PanelBlack, RoundedCornerShape(12.dp)).padding(24.dp), contentAlignment = Alignment.Center) {
        Text(message, color = Muted, fontSize = 18.sp)
    }
}
