import React, { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import { AlertCircle, Plus, RefreshCw, Tv } from 'lucide-react';
import { AspectRatioMode } from '../types/iptv';

export interface TrackOption {
  id: number;
  label: string;
  lang?: string;
}

export interface PlaybackCapabilities {
  canSeek: boolean;
  seekableStart: number;
  seekableEnd: number;
  duration: number;
  audioTracks: TrackOption[];
  subtitleTracks: TrackOption[];
  activeAudioTrack: number;
  activeSubtitleTrack: number;
  engine: 'hls.js' | 'native' | 'none';
}

interface VideoPlayerEngineProps {
  streamUrl?: string;
  title?: string;
  muted?: boolean;
  autoPlay?: boolean;
  aspectRatio?: AspectRatioMode;
  compact?: boolean;
  onAddPlaylist?: () => void;
  onCapabilities?: (caps: PlaybackCapabilities) => void;
  onVideoElement?: (el: HTMLVideoElement | null) => void;
  onHlsInstance?: (hls: Hls | null) => void;
  onError?: (msg: string | null) => void;
  paused?: boolean;
  volume?: number;
}

export const VideoPlayerEngine: React.FC<VideoPlayerEngineProps> = ({
  streamUrl,
  title,
  muted = false,
  autoPlay = true,
  aspectRatio = 'fit',
  compact = false,
  onAddPlaylist,
  onCapabilities,
  onVideoElement,
  onHlsInstance,
  onError,
  paused = false,
  volume = 1,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  const objectFitClass =
    aspectRatio === 'fill'
      ? 'object-cover'
      : aspectRatio === '16:9'
        ? 'aspect-video object-contain'
        : aspectRatio === '4:3'
          ? 'aspect-[4/3] object-contain'
          : 'object-contain';

  useEffect(() => {
    onVideoElement?.(videoRef.current);
    return () => {
      onVideoElement?.(null);
    };
  }, [onVideoElement]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = muted;
    video.volume = Math.max(0, Math.min(1, volume));
  }, [muted, volume]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !streamUrl) return;
    if (paused) {
      video.pause();
    } else {
      video.play().catch(() => {
        // Autoplay policy may block unmuted playback
      });
    }
  }, [paused, streamUrl]);

  useEffect(() => {
    const video = videoRef.current;
    setErrorMsg(null);
    onError?.(null);

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
      onHlsInstance?.(null);
    }

    if (!video || !streamUrl) {
      setLoading(false);
      onCapabilities?.({
        canSeek: false,
        seekableStart: 0,
        seekableEnd: 0,
        duration: 0,
        audioTracks: [],
        subtitleTracks: [],
        activeAudioTrack: -1,
        activeSubtitleTrack: -1,
        engine: 'none',
      });
      return;
    }

    setLoading(true);
    const isHls = /\.m3u8(\?|$)/i.test(streamUrl) || /\/live\//i.test(streamUrl);

    const reportCaps = (hls: Hls | null, engine: 'hls.js' | 'native') => {
      const seekable = video.seekable;
      const start = seekable && seekable.length > 0 ? seekable.start(0) : 0;
      const end = seekable && seekable.length > 0 ? seekable.end(seekable.length - 1) : 0;
      const canSeek = end - start > 5;
      onCapabilities?.({
        canSeek,
        seekableStart: start,
        seekableEnd: end,
        duration: Number.isFinite(video.duration) ? video.duration : 0,
        audioTracks: hls
          ? hls.audioTracks.map((t, i) => ({
              id: i,
              label: t.name || t.lang || `Audio ${i + 1}`,
              lang: t.lang,
            }))
          : [],
        subtitleTracks: hls
          ? hls.subtitleTracks.map((t, i) => ({
              id: i,
              label: t.name || t.lang || `Altyazı ${i + 1}`,
              lang: t.lang,
            }))
          : [],
        activeAudioTrack: hls ? hls.audioTrack : -1,
        activeSubtitleTrack: hls ? hls.subtitleTrack : -1,
        engine,
      });
    };

    const handlePlaying = () => {
      setLoading(false);
      reportCaps(hlsRef.current, hlsRef.current ? 'hls.js' : 'native');
    };
    const handleNativeError = () => {
      setLoading(false);
      const msg = 'Yayım açılmadı. URL, CORS icazəsi və ya provayder statusunu yoxlayın.';
      setErrorMsg(msg);
      onError?.(msg);
    };

    const handleTimeUpdate = () => {
      if (hlsRef.current) reportCaps(hlsRef.current, 'hls.js');
      else reportCaps(null, 'native');
    };

    video.addEventListener('playing', handlePlaying);
    video.addEventListener('timeupdate', handleTimeUpdate);
    video.addEventListener('error', handleNativeError);

    if (isHls && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        backBufferLength: 60,
        maxBufferLength: 30,
      });
      hlsRef.current = hls;
      onHlsInstance?.(hls);
      hls.loadSource(streamUrl);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        setLoading(false);
        reportCaps(hls, 'hls.js');
        if (autoPlay && !paused) {
          video.play().catch(() => {});
        }
      });
      hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, () => reportCaps(hls, 'hls.js'));
      hls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, () => reportCaps(hls, 'hls.js'));
      hls.on(Hls.Events.ERROR, (_e, data) => {
        if (data.fatal) {
          setLoading(false);
          const msg =
            data.type === Hls.ErrorTypes.NETWORK_ERROR
              ? 'Şəbəkə xətası: yayım serverinə qoşulmaq alınmadı.'
              : data.type === Hls.ErrorTypes.MEDIA_ERROR
                ? 'Media dekoder xətası: yayım formatı dəstəklənmir.'
                : 'Yayım açıla bilmədi.';
          setErrorMsg(msg);
          onError?.(msg);
          hls.destroy();
          hlsRef.current = null;
          onHlsInstance?.(null);
        }
      });
    } else {
      video.src = streamUrl;
      if (autoPlay && !paused) {
        video.play().catch(() => {});
      }
    }

    return () => {
      video.removeEventListener('playing', handlePlaying);
      video.removeEventListener('timeupdate', handleTimeUpdate);
      video.removeEventListener('error', handleNativeError);
      video.pause();
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
        onHlsInstance?.(null);
      }
      video.removeAttribute('src');
      video.load();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [streamUrl, retryToken]);

  if (!streamUrl) {
    return (
      <div
        className={`w-full h-full bg-[#0a0a0a] flex flex-col items-center justify-center text-center px-6 select-none ${
          compact ? 'pt-4 pb-20' : 'py-4'
        }`}
      >
        <div
          className={`${
            compact ? 'w-10 h-10 mb-2' : 'w-12 h-12 mb-3'
          } rounded-[6px] bg-[#252930] border border-[#31363F] flex items-center justify-center`}
        >
          <Tv className={`${compact ? 'w-5 h-5' : 'w-6 h-6'} text-[#9AA0A6]`} />
        </div>
        <p className={`${compact ? 'text-[14px]' : 'text-[16px]'} font-semibold text-white`}>
          {title || 'Canlı yayım seçilməyib'}
        </p>
        <p className="text-[12.5px] text-[#9AA0A6] mt-1 max-w-sm">
          Bu kanal üçün yayım ünvanı əlavə edilməyib. Real M3U playlist və ya Xtream Codes hesabı qoşun.
        </p>
        {onAddPlaylist && (
          <button
            type="button"
            data-tv-focusable="true"
            onClick={(e) => {
              e.stopPropagation();
              onAddPlaylist();
            }}
            className={`${
              compact ? 'mt-3' : 'mt-4'
            } inline-flex items-center gap-2 px-4 py-1.5 rounded-[5px] bg-[#E8EAED] hover:bg-[#2D323B] text-white text-[13px] font-medium transition-colors whitespace-nowrap`}
          >
            <Plus className="w-4 h-4" />
            Playlist əlavə et
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="relative w-full h-full bg-black flex items-center justify-center overflow-hidden">
      <video
        ref={videoRef}
        playsInline
        muted={muted}
        className={`w-full h-full ${objectFitClass}`}
      />
      {loading && !errorMsg && (
        <div className="absolute inset-0 bg-black/55 flex items-center justify-center">
          <div className="flex items-center gap-2.5 text-[13px] text-white">
            <RefreshCw className="w-4 h-4 animate-spin text-[#E8EAED]" />
            <span>Yayım yüklənir...</span>
          </div>
        </div>
      )}
      {errorMsg && (
        <div className="absolute inset-0 bg-black/85 flex flex-col items-center justify-center text-center px-6">
          <AlertCircle className="w-8 h-8 text-[#ef4444] mb-2" />
          <p className="text-[13.5px] font-medium text-white max-w-md">{errorMsg}</p>
          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => setRetryToken((t) => t + 1)}
            className="mt-3 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-[5px] bg-[#E8EAED] text-[#121417] text-[12.5px] font-medium hover:bg-[#2D323B] transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Yenidən cəhd et
          </button>
        </div>
      )}
    </div>
  );
};
