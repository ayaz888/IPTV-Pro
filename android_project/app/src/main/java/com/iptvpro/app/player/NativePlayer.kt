package com.iptvpro.app.player

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.viewinterop.AndroidView
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.PlayerView
import androidx.compose.ui.platform.LocalContext

/**
 * Native Media3 playback surface. Caller must pass a real, authorized stream URL.
 * DRM and provider authentication are intentionally not bypassed here.
 */
@Composable
fun NativePlayer(streamUrl: String?, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val player = remember(streamUrl) {
        ExoPlayer.Builder(context).build().apply {
            playWhenReady = true
            if (!streamUrl.isNullOrBlank()) {
                setMediaItem(MediaItem.fromUri(streamUrl))
                prepare()
            }
        }
    }

    DisposableEffect(player) {
        onDispose { player.release() }
    }

    if (streamUrl.isNullOrBlank()) {
        Box(modifier.fillMaxSize().background(Color.Black), contentAlignment = Alignment.Center) {
            Text("Yayım ünvanı əlavə edilməyib", color = Color.White)
        }
    } else {
        AndroidView(
            modifier = modifier.fillMaxSize().background(Color.Black),
            factory = { viewContext ->
                PlayerView(viewContext).apply {
                    this.player = player
                    useController = true
                    controllerAutoShow = true
                }
            },
            update = { it.player = player }
        )
    }
}
