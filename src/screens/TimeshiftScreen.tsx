import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FastForward, Pause, Play, Rewind } from 'lucide-react';
import { Channel, ScreenId } from '../types/iptv';
import { PlaybackCapabilities, VideoPlayerEngine } from '../components/VideoPlayerEngine';

interface TimeshiftScreenProps {
  channel: Channel | null;
  onNavigate: (screen: ScreenId) => void;
  onBack: () => void;
}

function formatOffset(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const hh = String(Math.floor(s / 3600)).padStart(2, '0');
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

/**
 * Image 09 exact layout:
 * - Pure #000000 / #121417 background
 * - Wide video frame filling upper viewport
 * - Top-left overlay: ◀ 00:00:00 | Top-right overlay: Canlı yayım
 * - Below video: centered Rewind / Pause / Forward icons directly above straight #E8EAED bar
 */
export const TimeshiftScreen: React.FC<TimeshiftScreenProps> = ({
  channel,
  onNavigate,
  onBack,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [paused, setPaused] = useState(false);
  const [caps, setCaps] = useState<PlaybackCapabilities>({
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
  const [offsetBehindLive, setOffsetBehindLive] = useState(0);
  const [progressPct, setProgressPct] = useState(100);
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleVideoElement = useCallback((el: HTMLVideoElement | null) => {
    videoRef.current = el;
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      const v = videoRef.current;
      if (!v || !caps.canSeek) {
        setOffsetBehindLive(0);
        setProgressPct(100);
        return;
      }
      const range = caps.seekableEnd - caps.seekableStart;
      if (range > 0) {
        setOffsetBehindLive(Math.max(0, caps.seekableEnd - v.currentTime));
        setProgressPct(
          Math.min(100, Math.max(0, ((v.currentTime - caps.seekableStart) / range) * 100))
        );
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [caps]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Backspace') {
        e.preventDefault();
        onBack();
      } else if (e.key === ' ') {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onBack]);

  const seekBy = (delta: number) => {
    const v = videoRef.current;
    if (!v || !caps.canSeek) {
      setFeedback('Bu canlı yayım geri sarma buferini dəstəkləmir.');
      return;
    }
    v.currentTime = Math.min(
      caps.seekableEnd,
      Math.max(caps.seekableStart, v.currentTime + delta)
    );
    setFeedback(null);
  };

  const jumpToLive = () => {
    const v = videoRef.current;
    if (!v || !caps.canSeek) return;
    v.currentTime = caps.seekableEnd;
    setPaused(false);
    setFeedback(null);
  };

  return (
    <div className="h-full w-full bg-[#121417] text-white flex flex-col justify-center px-3 pt-3 pb-5 gap-5 overflow-hidden">
      {/* Wide video strip (~76% height) matching Image 09 */}
      <div className="relative w-full flex-1 max-h-[76vh] bg-black rounded-[4px] overflow-hidden border border-[#1a1a1a]">
        <VideoPlayerEngine
          streamUrl={channel?.streamUrl}
          title={channel?.name || 'Timeshift'}
          paused={paused}
          onCapabilities={setCaps}
          onVideoElement={handleVideoElement}
          onAddPlaylist={() => onNavigate('add-playlist')}
        />

        <div className="absolute top-6 left-7 font-mono text-[25px] font-medium text-white tabular-nums drop-shadow">
          ◀ {formatOffset(offsetBehindLive)}
        </div>

        <button
          type="button"
          data-tv-focusable="true"
          onClick={jumpToLive}
          className="absolute top-6 right-7 text-[24px] font-medium text-white hover:text-[#E8EAED] drop-shadow"
        >
          Canlı yayım
        </button>

        {channel?.streamUrl && !caps.canSeek && (
          <div className="absolute bottom-4 left-6 bg-black/80 border border-[#31363F] px-3.5 py-2 rounded-[4px] text-[13px] text-[#D4D4D4]">
            Bu yayım catch-up / axtarış buferini dəstəkləmir.
          </div>
        )}
      </div>

      {/* Centered white transport controls + blue straight line matching Image 09 */}
      <div className="flex flex-col items-center gap-4 shrink-0">
        <div className="flex items-center gap-16">
          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => seekBy(-15)}
            disabled={!caps.canSeek}
            className="p-2 text-white hover:text-[#E8EAED] disabled:opacity-45"
            aria-label="Geri sar"
          >
            <Rewind className="w-11 h-11 fill-current" />
          </button>

          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => setPaused((p) => !p)}
            className="p-2 text-white hover:text-[#E8EAED]"
            aria-label={paused ? 'Oynat' : 'Pauza'}
          >
            {paused ? (
              <Play className="w-12 h-12 fill-current" />
            ) : (
              <Pause className="w-12 h-12 fill-current" />
            )}
          </button>

          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => seekBy(15)}
            disabled={!caps.canSeek}
            className="p-2 text-white hover:text-[#E8EAED] disabled:opacity-45"
            aria-label="İrəli sar"
          >
            <FastForward className="w-11 h-11 fill-current" />
          </button>
        </div>

        <div className="w-full max-w-[680px] h-[6px] bg-[#31363F] overflow-hidden">
          <div
            className="h-full bg-[#E8EAED]"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {feedback && <p className="text-[13.5px] text-[#f59e0b]">{feedback}</p>}
      </div>
    </div>
  );
};
