import type { AspectRatioMode, TrackOption } from '../types/iptv';

/**
 * TypeScript bridge for the Android Media3 ExoPlayer native host (`AuraPlayNative`).
 * Present when AuraPlay IPTV runs inside the Android TV APK (see android/ directory).
 * Cleanly reports unavailable in standard desktop browsers / plain WebViews.
 */
interface AuraPlayNativeBridge {
  isAvailable?: () => boolean;
  play?: (url: string, referer?: string, userAgent?: string, title?: string) => void;
  stop?: () => void;
  pause?: () => void;
  resume?: () => void;
  setVolume?: (volume: number) => void;
  setMuted?: (muted: boolean) => void;
  setAspectRatio?: (mode: string) => void;
  setBounds?: (x: number, y: number, w: number, h: number, fullscreen: boolean) => void;
  setAudioTrack?: (trackId: number) => void;
  setSubtitleTrack?: (trackId: number) => void;
  getTracks?: () => string;
}

declare global {
  interface Window {
    AuraPlayNative?: AuraPlayNativeBridge;
    __onAuraPlayNativeEvent?: (event: NativePlayerEvent) => void;
  }
}

export interface NativePlayerEvent {
  type: 'ready' | 'buffering' | 'playing' | 'paused' | 'error' | 'tracks';
  message?: string;
  audioTracks?: TrackOption[];
  subtitleTracks?: TrackOption[];
}

export function isNativePlayerAvailable(): boolean {
  try {
    if (typeof window === 'undefined' || !window.AuraPlayNative) return false;
    if (typeof window.AuraPlayNative.isAvailable === 'function') {
      return Boolean(window.AuraPlayNative.isAvailable());
    }
    return typeof window.AuraPlayNative.play === 'function';
  } catch {
    return false;
  }
}

export const nativePlayer = {
  play(url: string, referer?: string, userAgent?: string, title?: string) {
    window.AuraPlayNative?.play?.(url, referer || '', userAgent || '', title || '');
  },
  stop() {
    window.AuraPlayNative?.stop?.();
  },
  pause() {
    window.AuraPlayNative?.pause?.();
  },
  resume() {
    window.AuraPlayNative?.resume?.();
  },
  setVolume(volume: number) {
    window.AuraPlayNative?.setVolume?.(Math.max(0, Math.min(1, volume)));
  },
  setMuted(muted: boolean) {
    window.AuraPlayNative?.setMuted?.(muted);
  },
  setAspectRatio(mode: AspectRatioMode) {
    window.AuraPlayNative?.setAspectRatio?.(mode);
  },
  setBounds(x: number, y: number, w: number, h: number, fullscreen: boolean) {
    window.AuraPlayNative?.setBounds?.(
      Math.round(x),
      Math.round(y),
      Math.round(w),
      Math.round(h),
      fullscreen
    );
  },
  setAudioTrack(id: number) {
    window.AuraPlayNative?.setAudioTrack?.(id);
  },
  setSubtitleTrack(id: number) {
    window.AuraPlayNative?.setSubtitleTrack?.(id);
  },
};
