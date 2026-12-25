package com.iptvpro.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.key.*
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

private val ScreenBlack = Color(0xFF050505)
private val PanelBlack = Color(0xFF101010)
private val FocusBlue = Color(0xFF0878F9)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { MaterialTheme { IptvProHome() } }
    }
}

@Composable
private fun IptvProHome() {
    val sections = listOf("Canlı TV", "TV Bələdçisi", "Filmlər", "Playlistlər", "Yazılar", "Ayarlar")
    var selected by remember { mutableIntStateOf(0) }
    var status by remember { mutableStateOf("IPTV Pro hazırdır — playlist əlavə edin") }
    val requester = remember { FocusRequester() }

    Row(Modifier.fillMaxSize().background(ScreenBlack).padding(28.dp)) {
        Column(
            Modifier.width(230.dp).fillMaxHeight().background(PanelBlack).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Text("IPTV PRO", color = Color.White, fontSize = 25.sp)
            Spacer(Modifier.height(14.dp))
            sections.forEachIndexed { index, label ->
                val active = selected == index
                androidx.compose.foundation.clickable
                Box(
                    Modifier.fillMaxWidth().background(if (active) FocusBlue else Color.Transparent)
                        .padding(horizontal = 14.dp, vertical = 13.dp)
                        .onFocusChangedCompat { }
                        .focusable(),
                    contentAlignment = Alignment.CenterStart
                ) {
                    Text(label, color = Color.White, fontSize = 18.sp)
                }
            }
        }
        Column(Modifier.weight(1f).fillMaxHeight().padding(start = 30.dp)) {
            Text(sections[selected], color = Color.White, fontSize = 30.sp)
            Spacer(Modifier.height(20.dp))
            Box(Modifier.fillMaxWidth().weight(1f).background(PanelBlack).padding(24.dp)) {
                Text(status, color = Color.LightGray, fontSize = 20.sp)
            }
            Text("Pult: ox/sağ • OK: seç • BACK: geri", color = Color.Gray, fontSize = 14.sp)
        }
    }
}
