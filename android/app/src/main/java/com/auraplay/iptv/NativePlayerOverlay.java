package com.auraplay.iptv;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.webkit.WebView;
import android.widget.FrameLayout;

import androidx.annotation.NonNull;
import androidx.annotation.OptIn;
import androidx.media3.common.C;
import androidx.media3.common.Format;
import androidx.media3.common.MediaItem;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.common.TrackGroup;
import androidx.media3.common.TrackSelectionOverride;
import androidx.media3.common.Tracks;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.datasource.DefaultHttpDataSource;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.hls.HlsMediaSource;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.exoplayer.trackselection.DefaultTrackSelector;
import androidx.media3.ui.AspectRatioFrameLayout;
import androidx.media3.ui.PlayerView;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Native Media3 ExoPlayer overlay controller for AuraPlay IPTV on Android TV.
 * Renders directly inside a FrameLayout behind the transparent WebView OSD so
 * hardware-decoded HLS, MPEG-TS, fMP4, and non-CORS streams play reliably.
 */
@OptIn(markerClass = UnstableApi.class)
public class NativePlayerOverlay {
    private static final String DEFAULT_UA =
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

    private final Context context;
    private final WebView webView;
    private final PlayerView playerView;
    private final DefaultTrackSelector trackSelector;
    private final ExoPlayer player;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    private final List<TrackRef> audioTrackRefs = new ArrayList<>();
    private final List<TrackRef> subtitleTrackRefs = new ArrayList<>();
    private boolean muted = false;
    private float volume = 1.0f;

    private static class TrackRef {
        final TrackGroup group;
        final int trackIndex;
        final String label;
        final String lang;
        final boolean selected;

        TrackRef(TrackGroup group, int trackIndex, String label, String lang, boolean selected) {
            this.group = group;
            this.trackIndex = trackIndex;
            this.label = label;
            this.lang = lang;
            this.selected = selected;
        }
    }

    public NativePlayerOverlay(@NonNull Context context, @NonNull PlayerView playerView, @NonNull WebView webView) {
        this.context = context;
        this.playerView = playerView;
        this.webView = webView;
        this.trackSelector = new DefaultTrackSelector(context);
        this.player = new ExoPlayer.Builder(context)
                .setTrackSelector(trackSelector)
                .build();

        this.playerView.setUseController(false);
        // Keep the display awake while the native video surface is visible.
        this.playerView.setKeepScreenOn(true);
        this.playerView.setPlayer(player);
        this.playerView.setVisibility(View.GONE);

        this.player.addListener(new Player.Listener() {
            @Override
            public void onPlaybackStateChanged(int playbackState) {
                if (playbackState == Player.STATE_BUFFERING) {
                    emitEvent("buffering", null, null, null);
                } else if (playbackState == Player.STATE_READY) {
                    emitEvent(player.isPlaying() ? "playing" : "ready", null, null, null);
                }
            }

            @Override
            public void onIsPlayingChanged(boolean isPlaying) {
                emitEvent(isPlaying ? "playing" : "paused", null, null, null);
            }

            @Override
            public void onTracksChanged(@NonNull Tracks tracks) {
                rebuildTracks(tracks);
            }

            @Override
            public void onPlayerError(@NonNull PlaybackException error) {
                String msg = "ExoPlayer xətası (" + error.getErrorCodeName() + "): " +
                        (error.getMessage() != null ? error.getMessage() : "Yayım açıla bilmədi.");
                emitEvent("error", msg, null, null);
            }
        });
    }

    public void play(String url, String referer, String userAgent) {
        mainHandler.post(() -> {
            if (url == null || url.trim().isEmpty()) {
                emitEvent("error", "Kanal üçün yayım URL-i mövcud deyil.", null, null);
                return;
            }
            Map<String, String> headers = new HashMap<>();
            if (referer != null && !referer.trim().isEmpty()) {
                headers.put("Referer", referer.trim());
            }
            DefaultHttpDataSource.Factory httpFactory = new DefaultHttpDataSource.Factory()
                    .setAllowCrossProtocolRedirects(true)
                    .setConnectTimeoutMs(12000)
                    .setReadTimeoutMs(15000)
                    .setUserAgent(userAgent != null && !userAgent.trim().isEmpty() ? userAgent.trim() : DEFAULT_UA);
            if (!headers.isEmpty()) {
                httpFactory.setDefaultRequestProperties(headers);
            }

            MediaItem mediaItem = MediaItem.fromUri(url.trim());
            if (url.toLowerCase().contains(".m3u8")) {
                HlsMediaSource hlsSource = new HlsMediaSource.Factory(httpFactory)
                        .setAllowChunklessPreparation(true)
                        .createMediaSource(mediaItem);
                player.setMediaSource(hlsSource);
            } else {
                player.setMediaSource(new DefaultMediaSourceFactory(httpFactory).createMediaSource(mediaItem));
            }

            playerView.setVisibility(View.VISIBLE);
            player.setVolume(muted ? 0f : volume);
            player.setPlayWhenReady(true);
            player.prepare();
        });
    }

    public void stop() {
        mainHandler.post(() -> {
            player.stop();
            player.clearMediaItems();
            playerView.setVisibility(View.GONE);
        });
    }

    public void pause() {
        mainHandler.post(player::pause);
    }

    public void resume() {
        mainHandler.post(player::play);
    }

    public void setVolume(float vol) {
        this.volume = Math.max(0f, Math.min(1f, vol));
        mainHandler.post(() -> player.setVolume(muted ? 0f : this.volume));
    }

    public void setMuted(boolean isMuted) {
        this.muted = isMuted;
        mainHandler.post(() -> player.setVolume(muted ? 0f : this.volume));
    }

    public void setAspectRatio(String mode) {
        mainHandler.post(() -> {
            if ("cover".equals(mode)) {
                playerView.setResizeMode(AspectRatioFrameLayout.RESIZE_MODE_ZOOM);
            } else if ("fill".equals(mode)) {
                playerView.setResizeMode(AspectRatioFrameLayout.RESIZE_MODE_FILL);
            } else {
                playerView.setResizeMode(AspectRatioFrameLayout.RESIZE_MODE_FIT);
            }
        });
    }

    public void setBounds(int x, int y, int width, int height, boolean fullscreen) {
        mainHandler.post(() -> {
            FrameLayout.LayoutParams lp;
            if (fullscreen || width <= 0 || height <= 0) {
                lp = new FrameLayout.LayoutParams(
                        FrameLayout.LayoutParams.MATCH_PARENT,
                        FrameLayout.LayoutParams.MATCH_PARENT
                );
                lp.leftMargin = 0;
                lp.topMargin = 0;
                playerView.setLayoutParams(lp);
                playerView.setVisibility(View.VISIBLE);
                // Keep transparent WebView OSD & Channel List overlay on top of fullscreen video
                webView.bringToFront();
            } else {
                float density = context.getResources().getDisplayMetrics().density;
                lp = new FrameLayout.LayoutParams(
                        Math.round(width * density),
                        Math.round(height * density)
                );
                lp.gravity = Gravity.TOP | Gravity.START;
                lp.leftMargin = Math.round(x * density);
                lp.topMargin = Math.round(y * density);
                playerView.setLayoutParams(lp);
                playerView.setVisibility(View.VISIBLE);
                // In HomeScreen preview mode, display video surface cleanly over the preview slot
                playerView.bringToFront();
            }
        });
    }

    public void selectAudioTrack(int index) {
        mainHandler.post(() -> {
            if (index < 0 || index >= audioTrackRefs.size()) return;
            TrackRef ref = audioTrackRefs.get(index);
            trackSelector.setParameters(
                    trackSelector.buildUponParameters()
                            .setOverrideForType(new TrackSelectionOverride(ref.group, ref.trackIndex))
            );
        });
    }

    public void selectSubtitleTrack(int index) {
        mainHandler.post(() -> {
            if (index < 0) {
                trackSelector.setParameters(
                        trackSelector.buildUponParameters()
                                .setTrackTypeDisabled(C.TRACK_TYPE_TEXT, true)
                );
                return;
            }
            if (index >= subtitleTrackRefs.size()) return;
            TrackRef ref = subtitleTrackRefs.get(index);
            trackSelector.setParameters(
                    trackSelector.buildUponParameters()
                            .setTrackTypeDisabled(C.TRACK_TYPE_TEXT, false)
                            .setOverrideForType(new TrackSelectionOverride(ref.group, ref.trackIndex))
            );
        });
    }

    public void release() {
        mainHandler.post(player::release);
    }

    private void rebuildTracks(Tracks tracks) {
        audioTrackRefs.clear();
        subtitleTrackRefs.clear();

        for (Tracks.Group group : tracks.getGroups()) {
            int type = group.getType();
            if (type != C.TRACK_TYPE_AUDIO && type != C.TRACK_TYPE_TEXT) continue;
            TrackGroup mediaGroup = group.getMediaTrackGroup();
            for (int i = 0; i < group.length; i++) {
                Format f = group.getTrackFormat(i);
                String lang = f.language != null ? f.language : "";
                String label = f.label != null ? f.label : (!lang.isEmpty() ? lang.toUpperCase() : "Trek " + (i + 1));
                TrackRef ref = new TrackRef(mediaGroup, i, label, lang, group.isTrackSelected(i));
                if (type == C.TRACK_TYPE_AUDIO) audioTrackRefs.add(ref);
                else subtitleTrackRefs.add(ref);
            }
        }

        emitEvent("tracks", null, toJsonArray(audioTrackRefs), toJsonArray(subtitleTrackRefs));
    }

    private JSONArray toJsonArray(List<TrackRef> refs) {
        JSONArray arr = new JSONArray();
        for (int i = 0; i < refs.size(); i++) {
            TrackRef r = refs.get(i);
            JSONObject obj = new JSONObject();
            try {
                obj.put("id", i);
                obj.put("label", r.label);
                obj.put("lang", r.lang);
                obj.put("active", r.selected);
                arr.put(obj);
            } catch (JSONException ignored) {
            }
        }
        return arr;
    }

    private void emitEvent(String type, String message, JSONArray audio, JSONArray subs) {
        JSONObject payload = new JSONObject();
        try {
            payload.put("type", type);
            if (message != null) payload.put("message", message);
            if (audio != null) payload.put("audioTracks", audio);
            if (subs != null) payload.put("subtitleTracks", subs);
        } catch (JSONException ignored) {
            return;
        }
        String js = "window.__onAuraPlayNativeEvent && window.__onAuraPlayNativeEvent(" + payload + ");";
        mainHandler.post(() -> webView.evaluateJavascript(js, null));
    }
}
