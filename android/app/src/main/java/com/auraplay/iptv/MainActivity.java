package com.auraplay.iptv;

import android.annotation.SuppressLint;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatActivity;
import androidx.media3.ui.PlayerView;
import androidx.webkit.WebViewAssetLoader;

/**
 * AuraPlay IPTV Android TV host activity.
 * Combines a hardware-accelerated Media3 ExoPlayer surface underneath a transparent
 * WebView served through WebViewAssetLoader (required so ES modules & Vite bundles
 * load cleanly without file:// CORS restrictions on Android 15 WebView).
 */
public class MainActivity extends AppCompatActivity {
    private WebView webView;
    private NativePlayerOverlay nativeOverlay;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Android TV ambient mode must stay disabled while live TV is in the foreground.
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#121417"));
        root.setKeepScreenOn(true);

        PlayerView playerView = new PlayerView(this);
        root.addView(playerView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
        ));

        webView = new WebView(this);
        webView.setKeepScreenOn(true);
        webView.setBackgroundColor(Color.TRANSPARENT);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);

        final WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        nativeOverlay = new NativePlayerOverlay(this, playerView, webView);
        webView.addJavascriptInterface(new AuraPlayJsBridge(nativeOverlay), "AuraPlayNative");
        webView.setWebViewClient(new WebViewClient() {
            @Nullable
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                WebResourceResponse response = assetLoader.shouldInterceptRequest(uri);
                if (response != null) {
                    return response;
                }
                return super.shouldInterceptRequest(view, request);
            }
        });

        root.addView(webView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
        ));

        setContentView(root);

        // Serve Vite bundle over https://appassets.androidplatform.net/assets/public/index.html
        webView.loadUrl("https://appassets.androidplatform.net/assets/public/index.html");
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        if (event.getAction() == KeyEvent.ACTION_DOWN) {
            int code = event.getKeyCode();
            if (code == KeyEvent.KEYCODE_BACK) {
                webView.evaluateJavascript(
                        "window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }));",
                        null
                );
                return true;
            }
        }
        return super.dispatchKeyEvent(event);
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (nativeOverlay != null) {
            nativeOverlay.pause();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (nativeOverlay != null) {
            nativeOverlay.resume();
        }
    }

    @Override
    protected void onDestroy() {
        if (nativeOverlay != null) {
            nativeOverlay.release();
            nativeOverlay = null;
        }
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    private static class AuraPlayJsBridge {
        private final NativePlayerOverlay overlay;

        AuraPlayJsBridge(NativePlayerOverlay overlay) {
            this.overlay = overlay;
        }

        @JavascriptInterface
        public boolean isAvailable() {
            return true;
        }

        @JavascriptInterface
        public void play(String url, String referer, String userAgent, String title) {
            overlay.play(url, referer, userAgent);
        }

        @JavascriptInterface
        public void stop() {
            overlay.stop();
        }

        @JavascriptInterface
        public void pause() {
            overlay.pause();
        }

        @JavascriptInterface
        public void resume() {
            overlay.resume();
        }

        @JavascriptInterface
        public void setVolume(float volume) {
            overlay.setVolume(volume);
        }

        @JavascriptInterface
        public void setMuted(boolean muted) {
            overlay.setMuted(muted);
        }

        @JavascriptInterface
        public void setAspectRatio(String mode) {
            overlay.setAspectRatio(mode);
        }

        @JavascriptInterface
        public void setBounds(int x, int y, int width, int height, boolean fullscreen) {
            overlay.setBounds(x, y, width, height, fullscreen);
        }

        @JavascriptInterface
        public void setAudioTrack(int trackId) {
            overlay.selectAudioTrack(trackId);
        }

        @JavascriptInterface
        public void setSubtitleTrack(int trackId) {
            overlay.selectSubtitleTrack(trackId);
        }
    }
}
