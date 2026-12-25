import React, { useState } from 'react';
import {
  CalendarPlus,
  Disc,
  FileVideo,
  Menu,
  Play,
  Square,
  Trash2,
} from 'lucide-react';
import { Channel, RecordingEntry, ScreenId } from '../types/iptv';

interface RecordingsScreenProps {
  recordings: RecordingEntry[];
  channels: Channel[];
  onNavigate: (screen: ScreenId) => void;
  onOpenMenu: () => void;
  onStopRecording: (id: string) => void;
  onDeleteRecording: (id: string) => void;
  onScheduleRecording: (entry: RecordingEntry) => void;
}

/**
 * Image 08 exact layout:
 * - Pure #050505 black background
 * - Centered two-panel arrangement:
 *   - Wide left #0e0e0e panel titled "Yazılar" with progress rows
 *   - Compact right #0e0e0e panel: Durdur, İzləmək, Sil
 */
export const RecordingsScreen: React.FC<RecordingsScreenProps> = ({
  recordings,
  channels,
  onOpenMenu,
  onStopRecording,
  onDeleteRecording,
  onScheduleRecording,
}) => {
  const [selectedId, setSelectedId] = useState<string>(recordings[0]?.id || '');
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [schedChannelId, setSchedChannelId] = useState(channels[0]?.id || '');
  const [schedTitle, setSchedTitle] = useState('');
  const [schedDate, setSchedDate] = useState(() => new Date().toISOString().slice(0, 16));
  const [playingEntry, setPlayingEntry] = useState<RecordingEntry | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const selected = recordings.find((r) => r.id === selectedId) || recordings[0] || null;

  const handleScheduleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const ch = channels.find((c) => c.id === schedChannelId);
    if (!ch || !schedTitle.trim()) return;
    const startMs = new Date(schedDate).getTime();
    if (!Number.isFinite(startMs)) return;

    const entry: RecordingEntry = {
      id: `rec_${Date.now()}`,
      channelId: ch.id,
      channelName: ch.name,
      title: schedTitle.trim(),
      status: 'scheduled',
      startTime: startMs,
      endTime: startMs + 60 * 60 * 1000,
      progressPercent: 0,
    };
    onScheduleRecording(entry);
    setSelectedId(entry.id);
    setScheduleOpen(false);
    setSchedTitle('');
    setNotice('Yazı planlaşdırıldı. Qeyd: Brauzerdə birbaşa qeyd yalnız CORS icazəli yayımlarda işləyir.');
  };

  return (
    <div className="h-full w-full bg-[#050505] text-white flex flex-col justify-center px-8 lg:px-14 py-8 overflow-y-auto">
      <div className="w-full max-w-[1140px] mx-auto">
        <div className="flex items-center justify-end gap-2.5 mb-4">
          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => setScheduleOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-[6px] bg-[#111111] border border-[#292929] hover:border-[#0878F9] text-[15px] font-medium"
          >
            <CalendarPlus className="w-4 h-4 text-[#0878F9]" />
            Planlaşdır
          </button>
          <button
            type="button"
            data-tv-focusable="true"
            onClick={onOpenMenu}
            className="p-2 rounded-[5px] text-[#A8A8A8] hover:text-white hover:bg-[#171717]"
            aria-label="Bütün ekranlar"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-col lg:flex-row gap-7 items-start">
          {/* Main Left Panel: Yazılar matching Image 08 */}
          <section className="flex-1 w-full bg-[#0e0e0e] border border-[#292929] rounded-[12px] p-8">
            <h1 className="text-[30px] font-semibold text-white mb-6">Yazılar</h1>

            {recordings.length === 0 ? (
              <div className="py-12 text-center border-t border-[#222] space-y-2.5">
                <Disc className="w-9 h-9 text-[#A8A8A8] mx-auto" />
                <p className="text-[19px] font-medium text-white">Heç bir yazı mövcud deyil</p>
                <p className="text-[14.5px] text-[#B8B8B8] max-w-md mx-auto">
                  Yazı funksiyası yalnız yayım və yaddaş icazəsi imkan verdikdə işləyir. Saxta faiz göstərilmir.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#222]">
                {recordings.map((rec) => {
                  const isSelected = selected?.id === rec.id;
                  const startText = new Date(rec.startTime).toLocaleString('az-AZ', {
                    day: '2-digit',
                    month: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit',
                  });
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      data-tv-focusable="true"
                      onClick={() => setSelectedId(rec.id)}
                      className={`w-full flex items-center gap-4 py-5 px-3 rounded-[6px] text-left transition-colors ${
                        isSelected ? 'bg-[#171717]' : 'hover:bg-[#141414]'
                      }`}
                    >
                      <div className="shrink-0 w-7 flex justify-center">
                        {rec.status === 'recording' ? (
                          <span className="block w-6 h-6 rounded-full bg-[#ef4444]" />
                        ) : (
                          <FileVideo className="w-6 h-6 text-[#E5E5E5]" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[21px] font-medium text-white truncate">
                          {rec.title}
                        </div>
                        <div className="text-[15px] text-[#A8A8A8] mt-0.5 truncate">
                          {rec.channelName} · {startText}
                        </div>
                      </div>
                      <div className="w-[190px] shrink-0 flex items-center gap-3">
                        <div className="flex-1 h-[5px] bg-[#292929] overflow-hidden">
                          <div
                            className="h-full bg-[#0878F9]"
                            style={{ width: `${Math.min(100, rec.progressPercent)}%` }}
                          />
                        </div>
                        <span className="text-[16px] text-[#E5E5E5] tabular-nums w-10 text-right">
                          {Math.round(rec.progressPercent)}%
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {notice && <p className="mt-4 text-[13.5px] text-[#A8A8A8]">{notice}</p>}
          </section>

          {/* Compact Right Panel: Durdur / İzləmək / Sil matching Image 08 */}
          <aside className="w-full lg:w-[290px] bg-[#0e0e0e] border border-[#292929] rounded-[12px] p-3.5 shrink-0 space-y-1.5">
            <button
              type="button"
              data-tv-focusable="true"
              disabled={!selected || selected.status !== 'recording'}
              onClick={() => selected && onStopRecording(selected.id)}
              className="w-full flex items-center gap-4 px-5 h-[62px] rounded-[6px] text-[21px] font-medium hover:bg-[#0878F9] disabled:opacity-55"
            >
              <Square className="w-6 h-6" />
              <span>Durdur</span>
            </button>

            <button
              type="button"
              data-tv-focusable="true"
              disabled={!selected}
              onClick={() => {
                if (!selected) return;
                if (selected.blobUrl) setPlayingEntry(selected);
                else setNotice('Bu yazı üçün oxuna bilən media faylı mövcud deyil.');
              }}
              className="w-full flex items-center gap-4 px-5 h-[62px] rounded-[6px] text-[21px] font-medium hover:bg-[#0878F9] disabled:opacity-55"
            >
              <Play className="w-6 h-6 fill-current" />
              <span>İzləmək</span>
            </button>

            <button
              type="button"
              data-tv-focusable="true"
              disabled={!selected}
              onClick={() => selected && onDeleteRecording(selected.id)}
              className="w-full flex items-center gap-4 px-5 h-[62px] rounded-[6px] text-[21px] font-medium hover:bg-[#dc2626] disabled:opacity-55"
            >
              <Trash2 className="w-6 h-6" />
              <span>Sil</span>
            </button>
          </aside>
        </div>
      </div>

      {scheduleOpen && (
        <div className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handleScheduleSubmit}
            className="w-full max-w-[440px] bg-[#111111] border border-[#292929] rounded-[8px] p-6 space-y-4"
          >
            <h3 className="text-[18px] font-semibold text-white">Yazı planlaşdır</h3>
            <div>
              <label className="block text-[12.5px] text-[#A8A8A8] mb-1">Kanal</label>
              <select
                value={schedChannelId}
                onChange={(e) => setSchedChannelId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-[5px] bg-[#171717] border border-[#292929] text-white outline-none"
              >
                {channels.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {String(ch.number).padStart(3, '0')} — {ch.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[12.5px] text-[#A8A8A8] mb-1">Proqram adı</label>
              <input
                type="text"
                value={schedTitle}
                onChange={(e) => setSchedTitle(e.target.value)}
                placeholder="Məs: Axşam xəbərləri"
                className="w-full px-3 py-2.5 rounded-[5px] bg-[#171717] border border-[#292929] text-white outline-none focus:border-[#0878F9]"
              />
            </div>
            <div>
              <label className="block text-[12.5px] text-[#A8A8A8] mb-1">Başlama vaxtı</label>
              <input
                type="datetime-local"
                value={schedDate}
                onChange={(e) => setSchedDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-[5px] bg-[#171717] border border-[#292929] text-white outline-none focus:border-[#0878F9]"
              />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setScheduleOpen(false)}
                className="px-4 py-2 rounded-[5px] hover:bg-[#171717] text-[#E5E5E5] text-[14px]"
              >
                Ləğv et
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-[5px] bg-[#0878F9] hover:bg-[#1a84ff] text-white text-[14px] font-semibold"
              >
                Planlaşdır
              </button>
            </div>
          </form>
        </div>
      )}

      {playingEntry?.blobUrl && (
        <div className="fixed inset-0 bg-black/90 flex flex-col items-center justify-center p-6 z-50">
          <div className="w-full max-w-4xl">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[16px] font-semibold text-white">{playingEntry.title}</span>
              <button
                type="button"
                onClick={() => setPlayingEntry(null)}
                className="px-4 py-1.5 rounded-[5px] bg-[#171717] border border-[#292929] text-white text-[13px]"
              >
                Bağla
              </button>
            </div>
            <video src={playingEntry.blobUrl} controls autoPlay className="w-full rounded-[6px] bg-black" />
          </div>
        </div>
      )}
    </div>
  );
};
