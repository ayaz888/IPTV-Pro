import { useEffect, useRef, useState, useImperativeHandle, forwardRef } from 'react';
import Hls from 'hls.js';
import { AlertTriangle, Loader2, RefreshCw, ShieldAlert, Tv } from 'lucide-react';
import type {
  AspectRatioMode,
  Channel,
  PlaybackEngineMode,
  TrackOption,
} from '../types/iptv';
import { isNativePlayerAvailable, nativePlayer } from '../lib/nativePlayer';
import { buildProxyStreamUrl } from '../lib/remoteControl';

export interface VideoPlayerHandle {
  retry: (forceProxy?: boolean) => void;
  togglePlayPause: () => void;
  selectAudioTrack: (trackId: number) => void;
  selectSubtitleTrack: (trackId: number) => void;
}

interface VideoPlayerEngineProps {
  channel: Channel | null;
  engineMode: PlaybackEngineMode;
  aspectRatio: AspectRatioMode;
  autoFallbackToProxy: boolean;
  muted: boolean;
  volume: number;
  fullscreen?: boolean;
  onTracksChange?: (audio: TrackOption[], subtitles: TrackOption[]) => void;
  onStatusChange?: (status: {
    playing: boolean;
    buffering: boolean;
    usingProxy: boolean;
    usingNative: boolean;
    error: string | null;
    resolution?: string | null;
  }) => void;
}

function getAspectClass(mode: AspectRatioMode): string {
  switch (mode) {
    case 'cover':
      return 'h-full w-full object-cover';
    case 'fill':
      return 'h-full w-full object-fill';
    case '16:9':
      return 'aspect-video max-h-full max-w-full object-contain';
    case '4:3':
      return 'aspect-[4/3] max-h-full max-w-full object-contain';
    case 'contain':
    default:
      return 'h-full w-full object-contain';
  }
}

export const VideoPlayerEngine = forwardRef<VideoPlayerHandle, VideoPlayerEngineProps>(
  function VideoPlayerEngine(
    {
      channel,
      engineMode,
      aspectRatio,
      autoFallbackToProxy,
      muted,
      volume,
      fullscreen = false,
      onTracksChange,
      onStatusChange,
    },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const hlsRef = useRef<Hls | null>(null);
    const fallbackTriedRef = useRef(false);

    const [attemptKey, setAttemptKey] = useState(0);
    const [forceProxy, setForceProxy] = useState(false);
    const [buffering, setBuffering] = useState(false);
    const [isPlaying, setIsPlaying] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [usingProxy, setUsingProxy] = useState(false);
    const [usingNative, setUsingNative] = useState(false);
    const [resolution, setResolution] = useState<string | null>(null);

    const onStatusRef = useRef(onStatusChange);
    const onTracksRef = useRef(onTracksChange);
    onStatusRef.current = onStatusChange;
    onTracksRef.current = onTracksChange;

    // Reset per-channel proxy override when switching channels
    useEffect(() => {
      fallbackTriedRef.current = false;
      setForceProxy(false);
      setError(null);
      setResolution(null);
    }, [channel?.id, channel?.url]);

    useImperativeHandle(ref, () => ({
      retry(proxyOverride?: boolean) {
        if (typeof proxyOverride === 'boolean') {
          setForceProxy(proxyOverride);
          fallbackTriedRef.current = proxyOverride;
        }
        setError(null);
        setAttemptKey((k) => k + 1);
      },
      togglePlayPause() {
        if (usingNative) {
          if (isPlaying) {
            nativePlayer.pause();
            setIsPlaying(false);
          } else {
            nativePlayer.resume();
            setIsPlaying(true);
          }
          return;
        }
        const video = videoRef.current;
        if (!video) return;
        if (video.paused) {
          video.play().catch(() => {});
        } else {
          video.pause();
        }
      },
      selectAudioTrack(trackId: number) {
        if (usingNative) {
          nativePlayer.setAudioTrack(trackId);
          return;
        }
        const hls = hlsRef.current;
        if (hls) {
          hls.audioTrack = trackId;
          emitHlsTracks(hls);
        }
      },
      selectSubtitleTrack(trackId: number) {
        if (usingNative) {
          nativePlayer.setSubtitleTrack(trackId);
          return;
        }
        const hls = hlsRef.current;
        if (hls) {
          hls.subtitleTrack = trackId;
          emitHlsTracks(hls);
        }
      },
    }));

    function emitHlsTracks(hls: Hls) {
      const audio: TrackOption[] = hls.audioTracks.map((t, idx) => ({
        id: idx,
        label: t.name || t.lang || `Səs ${idx + 1}`,
        lang: t.lang,
        active: hls.audioTrack === idx,
      }));
      const subtitles: TrackOption[] = hls.subtitleTracks.map((t, idx) => ({
        id: idx,
        label: t.name || t.lang || `Altyazı ${idx + 1}`,
        lang: t.lang,
        active: hls.subtitleTrack === idx,
      }));
      onTracksRef.current?.(audio, subtitles);
    }

    // Report status changes upward cleanly
    useEffect(() => {
      onStatusRef.current?.({
        playing: isPlaying,
        buffering,
        usingProxy,
        usingNative,
        error,
        resolution,
      });
    }, [isPlaying, buffering, usingProxy, usingNative, error, resolution]);

    // Sync volume / mute
    useEffect(() => {
      if (usingNative) {
        nativePlayer.setMuted(muted);
        nativePlayer.setVolume(volume);
        return;
      }
      const video = videoRef.current;
      if (video) {
        video.muted = muted;
        video.volume = Math.max(0, Math.min(1, volume));
      }
    }, [muted, volume, usingNative]);

    // Sync aspect ratio to native player when active
    useEffect(() => {
      if (usingNative) {
        nativePlayer.setAspectRatio(aspectRatio);
      }
    }, [aspectRatio, usingNative]);

    // Sync bounds for native ExoPlayer overlay
    useEffect(() => {
      if (!usingNative || !containerRef.current) return;
      const sync = () => {
        if (!containerRef.current) return;
        const rect = containerRef.current.getBoundingClientRect();
        nativePlayer.setBounds(rect.left, rect.top, rect.width, rect.height, fullscreen);
      };
      sync();
      window.addEventListener('resize', sync);
      return () => window.removeEventListener('resize', sync);
    }, [usingNative, fullscreen]);

    // Primary playback lifecycle
    useEffect(() => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      onTracksRef.current?.([], []);

      const video = videoRef.current;
      if (video) {
        video.pause();
        video.removeAttribute('src');
        video.load();
      }

      if (!channel) {
        setUsingNative(false);
        setUsingProxy(false);
        setBuffering(false);
        setIsPlaying(false);
        setError(null);
        if (isNativePlayerAvailable()) nativePlayer.stop();
        return;
      }

      if (!channel.url) {
        setUsingNative(false);
        setUsingProxy(false);
        setBuffering(false);
        setIsPlaying(false);
        setError(
          channel.availabilityNote ||
            'Bu kanal üçün açıq yayım ünvanı mövcud deyil. Öz M3U pleylistinizi əlavə edin.'
        );
        if (isNativePlayerAvailable()) nativePlayer.stop();
        return;
      }

      const nativeAvailable = isNativePlayerAvailable();
      const shouldUseNative =
        nativeAvailable && (engineMode === 'native' || engineMode === 'auto');

      if (shouldUseNative) {
        setUsingNative(true);
        setUsingProxy(false);
        setBuffering(true);
        setError(null);
        setIsPlaying(false);

        window.__onAuraPlayNativeEvent = (event) => {
          if (event.type === 'buffering') {
            setBuffering(true);
            setError(null);
          } else if (event.type === 'playing' || event.type === 'ready') {
            setBuffering(false);
            setIsPlaying(true);
            setError(null);
          } else if (event.type === 'paused') {
            setIsPlaying(false);
          } else if (event.type === 'error') {
            setBuffering(false);
            setIsPlaying(false);
            setError(
              event.message || 'ExoPlayer axını aça bilmədi. Şəbəkə və ya yayım mənbəyini yoxlayın.'
            );
          } else if (event.type === 'tracks') {
            onTracksRef.current?.(event.audioTracks || [], event.subtitleTracks || []);
          }
        };

        nativePlayer.setAspectRatio(aspectRatio);
        nativePlayer.setMuted(muted);
        nativePlayer.setVolume(volume);
        nativePlayer.play(channel.url, channel.referer, channel.userAgent, channel.name);

        return () => {
          window.__onAuraPlayNativeEvent = undefined;
          nativePlayer.stop();
        };
      }

      // Web / WebView playback via hls.js or native HTML5 video
      setUsingNative(false);
      if (!video) return;

      const isMixedContent =
        typeof window !== 'undefined' &&
        window.location.protocol === 'https:' &&
        channel.url.startsWith('http://');

      const useProxyNow =
        forceProxy ||
        engineMode === 'proxy' ||
        (engineMode === 'auto' && (Boolean(channel.requiresProxy) || isMixedContent));

      const effectiveUrl = useProxyNow
        ? buildProxyStreamUrl(channel.url, channel.referer, channel.userAgent)
        : channel.url;

      setUsingProxy(useProxyNow);
      setBuffering(true);
      setIsPlaying(false);
      setError(null);

      let cancelled = false;

      const tryProxyFallback = (reason: string) => {
        if (
          !useProxyNow &&
          autoFallbackToProxy &&
          engineMode === 'auto' &&
          !fallbackTriedRef.current
        ) {
          fallbackTriedRef.current = true;
          setForceProxy(true);
          return true;
        }
        if (!cancelled) {
          setBuffering(false);
          setIsPlaying(false);
          setError(reason);
        }
        return false;
      };

      const onPlaying = () => {
        if (cancelled) return;
        setBuffering(false);
        setIsPlaying(true);
        setError(null);
        if (video.videoWidth && video.videoHeight) {
          setResolution(`${video.videoWidth}x${video.videoHeight}`);
        }
      };
      const onWaiting = () => {
        if (!cancelled) setBuffering(true);
      };
      const onPause = () => {
        if (!cancelled) setIsPlaying(false);
      };
      const onLoadedMetadata = () => {
        if (!cancelled && video.videoWidth && video.videoHeight) {
          setResolution(`${video.videoWidth}x${video.videoHeight}`);
        }
      };

      video.addEventListener('playing', onPlaying);
      video.addEventListener('waiting', onWaiting);
      video.addEventListener('pause', onPause);
      video.addEventListener('loadedmetadata', onLoadedMetadata);

      if (Hls.isSupported()) {
        const hls = new Hls({
          enableWorker: true,
          lowLatencyMode: false,
          backBufferLength: 30,
          maxBufferLength: 20,
          fragLoadingTimeOut: 12000,
          manifestLoadingTimeOut: 10000,
          levelLoadingTimeOut: 10000,
        });
        hlsRef.current = hls;

        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          if (cancelled) return;
          emitHlsTracks(hls);
          video.play().catch(() => {
            // Autoplay with audio may be blocked in browsers; mute and retry gracefully
            video.muted = true;
            video.play().catch(() => {
              if (!cancelled) {
                setBuffering(false);
                setError('Avtomatik oxutma bloklandı. Pultda OK düyməsini və ya Yenidən cəhd et seçin.');
              }
            });
          });
        });

        hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, () => emitHlsTracks(hls));
        hls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, () => emitHlsTracks(hls));
        hls.on(Hls.Events.LEVEL_SWITCHED, (_e, data) => {
          const level = hls.levels[data.level];
          if (level && level.width && level.height && !cancelled) {
            setResolution(`${level.width}x${level.height}`);
          }
        });

        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (cancelled || !data.fatal) return;

          if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            hls.recoverMediaError();
            return;
          }

          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
            const status = data.response?.code;
            const detail = data.details;
            let msg = 'Yayım axınına qoşulmaq mümkün olmadı.';
            if (status === 403) {
              msg = 'Server girişi rədd etdi (HTTP 403 — geo-blok və ya token tələb olunur).';
            } else if (status === 404) {
              msg = 'Kanal axını tapılmadı (HTTP 404). Yayım ünvanı köhnəlmiş ola bilər.';
            } else if (status && status >= 500) {
              msg = `Yayım serverində nasazlıq var (HTTP ${status}).`;
            } else if (detail === 'manifestLoadError') {
              msg = useProxyNow
                ? 'Proksi vasitəsilə də HLS manifesti yüklənmədi. Mənbə əlçatan olmaya bilər.'
                : 'HLS manifesti yüklənmədi (CORS məhdudiyyəti və ya şəbəkə xətası).';
            } else if (detail === 'manifestLoadTimeOut' || detail === 'fragLoadTimeOut') {
              msg = 'Bağlantı vaxtı bitdi (timeout). Server cavab vermir.';
            }
            if (!tryProxyFallback(msg)) {
              hls.destroy();
              if (hlsRef.current === hls) hlsRef.current = null;
            }
            return;
          }

          tryProxyFallback('Bu yayım formatı və ya kodeki bu brauzer/WebView tərəfindən dəstəklənmir.');
        });

        hls.loadSource(effectiveUrl);
        hls.attachMedia(video);
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = effectiveUrl;
        video.play().catch(() => {
          if (!cancelled) {
            setBuffering(false);
            setError('Video oxudulması başladıla bilmədi.');
          }
        });
        const onNativeError = () => {
          tryProxyFallback('HTML5 video pleyer bu axını aça bilmədi.');
        };
        video.addEventListener('error', onNativeError);
        return () => {
          cancelled = true;
          video.removeEventListener('playing', onPlaying);
          video.removeEventListener('waiting', onWaiting);
          video.removeEventListener('pause', onPause);
          video.removeEventListener('loadedmetadata', onLoadedMetadata);
          video.removeEventListener('error', onNativeError);
        };
      } else {
        setBuffering(false);
        setError('Bu cihazda HLS / MSE video dəstəyi yoxdur. Android TV-də Media3 ExoPlayer APK istifadə edin.');
      }

      return () => {
        cancelled = true;
        video.removeEventListener('playing', onPlaying);
        video.removeEventListener('waiting', onWaiting);
        video.removeEventListener('pause', onPause);
        video.removeEventListener('loadedmetadata', onLoadedMetadata);
        if (hlsRef.current) {
          hlsRef.current.destroy();
          hlsRef.current = null;
        }
      };
    }, [channel?.id, channel?.url, engineMode, forceProxy, attemptKey, autoFallbackToProxy]);

    return (
      <div
        ref={containerRef}
        className={`relative flex h-full w-full items-center justify-center overflow-hidden ${
          usingNative ? 'bg-transparent' : 'bg-[#0B0D10]'
        } text-[#F1F3F5]`}
      >
        {/* HTML5 Video Surface (hidden only when Android ExoPlayer renders behind WebView) */}
        {!usingNative && (
          <video
            ref={videoRef}
            playsInline
            autoPlay
            controls={false}
            className={getAspectClass(aspectRatio)}
          />
        )}

        {/* No Channel Selected */}
        {!channel && (
          <div className="flex flex-col items-center justify-center gap-2 px-6 text-center">
            <Tv className="h-10 w-10 text-[#6E757D]" />
            <p className="text-sm font-medium text-[#F1F3F5]">Kanal seçilməyib</p>
            <p className="max-w-sm text-xs text-[#9AA0A6]">
              Yayımı izləmək üçün siyahıdan bir kanal seçin.
            </p>
          </div>
        )}

        {/* Buffering Overlay */}
        {channel && buffering && !error && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-[#0B0D10]/55">
            <Loader2 className="h-8 w-8 animate-spin text-[#64B5F6]" />
            <span className="text-xs font-medium text-[#F1F3F5]">
              {usingProxy ? 'Proksi vasitəsilə yüklənir...' : 'Yayım açılır...'}
            </span>
          </div>
        )}

        {/* Real Azerbaijani Error Reporting with Retry & Proxy Options */}
        {channel && error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#121417]/95 px-6 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-full border border-[#69363C] bg-[#3A2326] text-[#FFB4B4]">
              {channel.url ? (
                <AlertTriangle className="h-5 w-5" />
              ) : (
                <ShieldAlert className="h-5 w-5" />
              )}
            </div>
            <div className="max-w-md space-y-1">
              <p className="text-sm font-semibold text-[#F1F3F5]">{channel.name}</p>
              <p className="text-xs leading-relaxed text-[#D0D5DC]">{error}</p>
            </div>
            {channel.url && (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setAttemptKey((k) => k + 1);
                  }}
                  className="tv-btn-primary inline-flex h-9 items-center gap-1.5 rounded-md px-3.5 text-xs font-medium"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Yenidən cəhd et
                </button>
                {!usingProxy && !usingNative && (
                  <button
                    type="button"
                    onClick={() => {
                      fallbackTriedRef.current = true;
                      setForceProxy(true);
                      setError(null);
                      setAttemptKey((k) => k + 1);
                    }}
                    className="tv-btn inline-flex h-9 items-center gap-1.5 rounded-md px-3.5 text-xs font-medium"
                  >
                    Proksi ilə sına
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }
);
