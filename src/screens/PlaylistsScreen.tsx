import React, { useRef, useState } from 'react';
import {
  ArchiveRestore,
  Download,
  FileText,
  Folder,
  Menu,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { BackupPayload, Playlist, ScreenId } from '../types/iptv';

interface PlaylistsScreenProps {
  playlists: Playlist[];
  onNavigate: (screen: ScreenId) => void;
  onOpenMenu: () => void;
  onRefreshPlaylist: (id: string) => Promise<void>;
  onRenamePlaylist: (id: string, newName: string) => void;
  onDeletePlaylist: (id: string) => void;
  onTogglePlaylist: (id: string) => void;
  onExportBackup: () => void;
  onImportBackup: (payload: BackupPayload) => void;
  refreshingId: string | null;
}

/**
 * Image 06 exact layout:
 * - Pure #121417 black canvas (no bulky extra top header bar)
 * - Left wide #1A1D21 panel titled "Playlistlər" with compact rows (selected = solid #E8EAED)
 * - Green "+ Playlist əlavə et" directly below left panel
 * - Right compact vertical #1A1D21 panel: Yenilə, Adını dəyiş, Sil, Backup et, Restore et
 */
export const PlaylistsScreen: React.FC<PlaylistsScreenProps> = ({
  playlists,
  onNavigate,
  onOpenMenu,
  onRefreshPlaylist,
  onRenamePlaylist,
  onDeletePlaylist,
  onTogglePlaylist,
  onExportBackup,
  onImportBackup,
  refreshingId,
}) => {
  const [selectedId, setSelectedId] = useState<string>(playlists[0]?.id || '');
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameValue, setRenameValue] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  const selected = playlists.find((p) => p.id === selectedId) || playlists[0] || null;

  const handleRenameConfirm = () => {
    if (!selected || !renameValue.trim()) return;
    onRenamePlaylist(selected.id, renameValue.trim());
    setRenameOpen(false);
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as BackupPayload;
      if (!Array.isArray(parsed.playlists) || !Array.isArray(parsed.channels)) {
        setFeedback('Backup faylının strukturu yanlışdır.');
        return;
      }
      onImportBackup(parsed);
      setFeedback('Backup bərpa edildi.');
    } catch {
      setFeedback('Backup faylı oxuna bilmədi.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="h-full w-full bg-[#121417] text-white flex flex-col justify-center px-8 lg:px-14 py-8 overflow-y-auto">
      <input
        ref={restoreInputRef}
        type="file"
        accept="application/json,.json"
        onChange={handleRestoreFile}
        className="hidden"
      />

      <div className="w-full max-w-[1180px] mx-auto">
        {/* Heading aligned with Image 06 */}
        <div className="flex items-center justify-between mb-5">
          <h1 className="text-[32px] font-semibold text-white tracking-tight">Playlistlər</h1>
          <button
            type="button"
            data-tv-focusable="true"
            onClick={onOpenMenu}
            className="p-2 rounded-[5px] text-[#9AA0A6] hover:text-white hover:bg-[#252930]"
            aria-label="Bütün ekranlar"
            title="Bütün ekranlar (M)"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-col lg:flex-row gap-8 items-start">
          {/* Left wide list container matching Image 06 */}
          <div className="flex-1 w-full">
            <div className="bg-[#0e0e0e] border border-[#31363F] rounded-[10px] overflow-hidden">
              {playlists.length === 0 ? (
                <div className="px-6 py-12 text-center text-[#9AA0A6] text-[17px]">
                  Heç bir playlist əlavə edilməyib.
                </div>
              ) : (
                playlists.map((pl) => {
                  const isSelected = selected?.id === pl.id;
                  return (
                    <div
                      key={pl.id}
                      onClick={() => setSelectedId(pl.id)}
                      onDoubleClick={() => onTogglePlaylist(pl.id)}
                      className={`flex items-center justify-between gap-4 px-6 h-[72px] border-b border-[#222] last:border-b-0 cursor-pointer transition-colors ${
                        isSelected ? 'bg-[#E8EAED] text-[#121417]' : 'hover:bg-[#252930] text-white'
                      }`}
                    >
                      <div className="flex items-center gap-4 min-w-0">
                        {pl.type === 'm3u_file' ? (
                          <FileText className="w-7 h-7 shrink-0" />
                        ) : (
                          <Folder className="w-7 h-7 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="text-[22px] font-medium truncate">
                            {pl.name}
                            {!pl.enabled && (
                              <span className="ml-2 text-[14px] opacity-75">(Deaktiv)</span>
                            )}
                          </div>
                          {pl.lastError && (
                            <div className="text-[12.5px] text-[#fca5a5] truncate">
                              {pl.lastError}
                            </div>
                          )}
                        </div>
                      </div>

                      <span className="text-[21px] font-medium tabular-nums whitespace-nowrap shrink-0">
                        {pl.channelCount} kanalı
                      </span>
                    </div>
                  );
                })
              )}
            </div>

            <button
              type="button"
              data-tv-focusable="true"
              onClick={() => onNavigate('add-playlist')}
              className="mt-6 inline-flex items-center gap-3.5 text-[#22c55e] hover:text-[#4ade80] text-[22px] font-medium"
            >
              <span className="w-7 h-7 rounded-full bg-[#22c55e] text-black flex items-center justify-center">
                <Plus className="w-4 h-4 stroke-[3]" />
              </span>
              <span>Playlist əlavə et</span>
            </button>

            {feedback && <p className="mt-3 text-[14px] text-[#9AA0A6]">{feedback}</p>}
          </div>

          {/* Right vertical action box matching Image 06 */}
          <aside className="w-full lg:w-[320px] bg-[#0e0e0e] border border-[#31363F] rounded-[10px] p-3 shrink-0 space-y-1.5">
            <button
              type="button"
              data-tv-focusable="true"
              disabled={!selected || refreshingId === selected.id}
              onClick={async () => {
                if (!selected) return;
                await onRefreshPlaylist(selected.id);
              }}
              className="w-full flex items-center gap-4 px-5 h-[60px] rounded-[6px] text-[20px] font-medium text-white hover:bg-[#E8EAED] disabled:opacity-40 transition-colors"
            >
              <RefreshCw
                className={`w-6 h-6 shrink-0 ${refreshingId === selected?.id ? 'animate-spin' : ''}`}
              />
              <span>Yenilə</span>
            </button>

            <button
              type="button"
              data-tv-focusable="true"
              disabled={!selected}
              onClick={() => {
                if (!selected) return;
                setRenameValue(selected.name);
                setRenameOpen(true);
              }}
              className="w-full flex items-center gap-4 px-5 h-[60px] rounded-[6px] text-[20px] font-medium text-white hover:bg-[#E8EAED] disabled:opacity-40 transition-colors"
            >
              <Pencil className="w-6 h-6 shrink-0" />
              <span>Adını dəyiş</span>
            </button>

            <button
              type="button"
              data-tv-focusable="true"
              disabled={!selected}
              onClick={() => setConfirmDeleteOpen(true)}
              className="w-full flex items-center gap-4 px-5 h-[60px] rounded-[6px] text-[20px] font-medium text-white hover:bg-[#dc2626] disabled:opacity-40 transition-colors"
            >
              <Trash2 className="w-6 h-6 shrink-0" />
              <span>Sil</span>
            </button>

            <button
              type="button"
              data-tv-focusable="true"
              onClick={() => {
                onExportBackup();
                setFeedback('Backup faylı yükləndi.');
              }}
              className="w-full flex items-center gap-4 px-5 h-[60px] rounded-[6px] text-[20px] font-medium text-white hover:bg-[#E8EAED] transition-colors"
            >
              <Download className="w-6 h-6 shrink-0" />
              <span>Backup et</span>
            </button>

            <button
              type="button"
              data-tv-focusable="true"
              onClick={() => restoreInputRef.current?.click()}
              className="w-full flex items-center gap-4 px-5 h-[60px] rounded-[6px] text-[20px] font-medium text-white hover:bg-[#E8EAED] transition-colors"
            >
              <ArchiveRestore className="w-6 h-6 shrink-0" />
              <span>Restore et</span>
            </button>
          </aside>
        </div>
      </div>

      {renameOpen && selected && (
        <div className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-[420px] bg-[#1A1D21] border border-[#31363F] rounded-[8px] p-6">
            <h3 className="text-[18px] font-semibold text-white mb-4">Adını dəyiş</h3>
            <input
              autoFocus
              type="text"
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-[5px] bg-[#252930] border border-[#31363F] focus:border-[#E8EAED] text-white outline-none"
            />
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setRenameOpen(false)}
                className="px-4 py-2 rounded-[5px] hover:bg-[#252930] text-[#E5E5E5] text-[14px]"
              >
                Ləğv et
              </button>
              <button
                type="button"
                onClick={handleRenameConfirm}
                className="px-5 py-2 rounded-[5px] bg-[#E8EAED] hover:bg-[#2D323B] text-white text-[14px] font-semibold"
              >
                Yadda saxla
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmDeleteOpen && selected && (
        <div className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-[420px] bg-[#1A1D21] border border-[#31363F] rounded-[8px] p-6">
            <h3 className="text-[18px] font-semibold text-white">Playlisti silmək?</h3>
            <p className="text-[13.5px] text-[#9AA0A6] mt-2">
              <strong className="text-white">{selected.name}</strong> ({selected.channelCount} kanal) silinəcək.
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                className="px-4 py-2 rounded-[5px] hover:bg-[#252930] text-[#E5E5E5] text-[14px]"
              >
                Ləğv et
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeletePlaylist(selected.id);
                  setConfirmDeleteOpen(false);
                }}
                className="px-5 py-2 rounded-[5px] bg-[#dc2626] hover:bg-[#ef4444] text-white text-[14px] font-semibold"
              >
                Sil
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
