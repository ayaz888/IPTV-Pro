import React, { useState } from 'react';
import { Columns2, LayoutGrid, Maximize2, Volume2 } from 'lucide-react';
import { Channel, MultiviewLayout, ScreenId } from '../types/iptv';
import { VideoPlayerEngine } from '../components/VideoPlayerEngine';
import { ChannelLogo } from '../components/ChannelLogo';

interface MultiviewScreenProps {
  channels: Channel[];
  onNavigate: (screen: ScreenId) => void;
  onExpandChannel: (ch: Channel) => void;
}

/**
 * Image 10 exact layout:
 * - Pure #121417 black background (no bulky header bar taking height)
 * - Upper ~80%: split video panes (1+1 / 2+1 / 1+2)
 * - Lower ~16%: exact 4 wide buttons — 1+1 (solid #E8EAED when active), 2+1, 1+2, Səs
 */
export const MultiviewScreen: React.FC<MultiviewScreenProps> = ({
  channels,
  onNavigate,
  onExpandChannel,
}) => {
  const [layout, setLayout] = useState<MultiviewLayout>('1+1');
  const [paneIds, setPaneIds] = useState<string[]>([
    channels[0]?.id || '',
    channels[1]?.id || channels[0]?.id || '',
    channels[2]?.id || channels[0]?.id || '',
  ]);
  const [audioPaneIndex, setAudioPaneIndex] = useState(0);
  const [pickerPane, setPickerPane] = useState<number | null>(null);
  const [decoderWarning, setDecoderWarning] = useState<string | null>(null);

  const visibleCount = layout === '1+1' ? 2 : 3;

  const handleSetLayout = (next: MultiviewLayout) => {
    setLayout(next);
    if (next !== '1+1') {
      setDecoderWarning(
        '3 eyni vaxtlı yayım bəzi Android TV cihazlarında dekoder limitini aşa bilər.'
      );
    } else {
      setDecoderWarning(null);
      if (audioPaneIndex > 1) setAudioPaneIndex(0);
    }
  };

  const getChannel = (idx: number): Channel | null =>
    channels.find((c) => c.id === paneIds[idx]) || channels[idx] || null;

  const renderPane = (idx: number, extraClass = '') => {
    const ch = getChannel(idx);
    const hasAudio = audioPaneIndex === idx;

    return (
      <div
        key={`pane-${idx}`}
        className={`relative rounded-[8px] overflow-hidden bg-[#1A1D21] border ${
          hasAudio ? 'border-[#E8EAED]' : 'border-[#31363F]'
        } ${extraClass}`}
      >
        <VideoPlayerEngine
          streamUrl={ch?.streamUrl}
          title={ch ? ch.name : `Ekran ${idx + 1}`}
          muted={!hasAudio}
          compact
          onAddPlaylist={() => onNavigate('add-playlist')}
        />

        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setPickerPane(idx)}
            className="inline-flex items-center gap-2 px-2.5 py-1 rounded-[4px] bg-black/75 border border-[#31363F] hover:border-[#E8EAED] text-[12.5px] font-medium text-white truncate max-w-[70%]"
          >
            {ch && <ChannelLogo channel={ch} size="sm" />}
            <span className="truncate">{ch ? ch.name : 'Kanal seç'}</span>
          </button>

          {ch && (
            <button
              type="button"
              onClick={() => onExpandChannel(ch)}
              className="p-1.5 rounded-[4px] bg-black/75 border border-[#31363F] hover:border-[#E8EAED] text-white"
              aria-label="Tam ekran"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="h-full w-full bg-[#121417] text-white flex flex-col justify-between p-4 gap-4 overflow-hidden">
      <div className="flex-1 min-h-0">
        {layout === '1+1' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 h-full">
            {renderPane(0)}
            {renderPane(1)}
          </div>
        )}
        {layout === '2+1' && (
          <div className="grid grid-cols-1 md:grid-cols-3 grid-rows-2 gap-3.5 h-full">
            {renderPane(0, 'md:col-span-2 md:row-span-2')}
            {renderPane(1)}
            {renderPane(2)}
          </div>
        )}
        {layout === '1+2' && (
          <div className="grid grid-cols-1 md:grid-cols-3 grid-rows-2 gap-3.5 h-full">
            {renderPane(0)}
            {renderPane(1, 'md:col-span-2 md:row-span-2')}
            {renderPane(2)}
          </div>
        )}
      </div>

      {decoderWarning && (
        <p className="text-center text-[12.5px] text-[#f59e0b] -my-2">{decoderWarning}</p>
      )}

      {/* Exact 4 large layout buttons matching Image 10 */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 max-w-[1160px] w-full mx-auto shrink-0">
        <button
          type="button"
          data-tv-focusable="true"
          onClick={() => handleSetLayout('1+1')}
          className={`h-[84px] rounded-[10px] flex items-center justify-center gap-3.5 text-[24px] font-semibold border-2 transition-colors ${
            layout === '1+1'
              ? 'bg-[#E8EAED] border-[#4ca0ff] text-white'
              : 'bg-[#0a0a0a] border-[#31363F] text-white hover:bg-[#252930]'
          }`}
        >
          <Columns2 className="w-7 h-7" />
          <span>1+1</span>
        </button>

        <button
          type="button"
          data-tv-focusable="true"
          onClick={() => handleSetLayout('2+1')}
          className={`h-[84px] rounded-[10px] flex items-center justify-center gap-3.5 text-[24px] font-semibold border-2 transition-colors ${
            layout === '2+1'
              ? 'bg-[#E8EAED] border-[#4ca0ff] text-white'
              : 'bg-[#0a0a0a] border-[#31363F] text-white hover:bg-[#252930]'
          }`}
        >
          <LayoutGrid className="w-7 h-7" />
          <span>2+1</span>
        </button>

        <button
          type="button"
          data-tv-focusable="true"
          onClick={() => handleSetLayout('1+2')}
          className={`h-[84px] rounded-[10px] flex items-center justify-center gap-3.5 text-[24px] font-semibold border-2 transition-colors ${
            layout === '1+2'
              ? 'bg-[#E8EAED] border-[#4ca0ff] text-white'
              : 'bg-[#0a0a0a] border-[#31363F] text-white hover:bg-[#252930]'
          }`}
        >
          <LayoutGrid className="w-7 h-7" />
          <span>1+2</span>
        </button>

        <button
          type="button"
          data-tv-focusable="true"
          onClick={() => setAudioPaneIndex((prev) => (prev + 1) % visibleCount)}
          className="h-[84px] rounded-[10px] flex items-center justify-center gap-3.5 text-[24px] font-semibold bg-[#0a0a0a] border-2 border-[#31363F] text-white hover:border-[#E8EAED] transition-colors"
        >
          <Volume2 className="w-7 h-7" />
          <span>Səs</span>
        </button>
      </div>

      {pickerPane !== null && (
        <div className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-[460px] max-h-[75vh] bg-[#1A1D21] border border-[#31363F] rounded-[8px] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#31363F] flex items-center justify-between">
              <h3 className="text-[16px] font-semibold">Ekran {pickerPane + 1} üçün kanal seç</h3>
              <button
                type="button"
                onClick={() => setPickerPane(null)}
                className="text-[13px] text-[#9AA0A6] hover:text-white"
              >
                Bağla
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
              {channels.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => {
                    setPaneIds((prev) => {
                      const next = [...prev];
                      next[pickerPane] = ch.id;
                      return next;
                    });
                    setPickerPane(null);
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-[5px] hover:bg-[#E8EAED] text-left"
                >
                  <span className="font-mono text-[12px] text-[#9AA0A6] w-8 tabular-nums">
                    {String(ch.number).padStart(3, '0')}
                  </span>
                  <ChannelLogo channel={ch} size="sm" />
                  <span className="text-[13.5px] font-medium text-white truncate">{ch.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
