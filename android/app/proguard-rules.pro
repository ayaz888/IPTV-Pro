# AuraPlay IPTV ProGuard rules
-keepclassmembers class com.auraplay.iptv.MainActivity$AuraPlayJsBridge {
    @android.webkit.JavascriptInterface <methods>;
}
