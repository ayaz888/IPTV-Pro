import { useState } from 'react';
import {
  AlertCircle,
  Check,
  Edit3,
  FolderCog,
  Loader2,
  Plus,
  RefreshCw,
  ToggleLeft,
  ToggleRight,
  Trash2,
  X,
} from 'lucide-react';
import type { Playlist } from '../types/iptv';

interface PlaylistsScreenProps {
  playlists: Playlist[];
  onAddClick: () => void;
  onToggleEnabled: (playlistId: string) => void;
  onRefresh: (playlistId: string) => Promise<void>;
  onRename: (playlistId: string, newName: string) => void;
  onDelete: (playlistId: string) => void;
}

export function PlaylistsScreen({
  playlists,
  onAddClick,
  onToggleEnabled,
  onRefresh,
  onRename,
  onDelete,
}: PlaylistsScreenProps) {
  const [refreshingId, setRefreshingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  const handleRefresh = async (id: string) => {
    setRefreshingId(id);
    try {
      await onRefresh(id);
    } finally {
      setRefreshingId(null);
    }
  };

  const commitRename = (id: string) => {
    const trimmed = editingName.trim();
    if (trimmed) {
      onRename(id, trimmed);
    }
    setEditingId(null);
    setEditingName('');
  };

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#121417] text-[#F1F3F5]">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#31363F] bg-[#16181C] px-5 py-3.5">
        <div>
          <h1 className="text-lg font-semibold text-[#F1F3F5]">Pleylistlər</h1>
          <p className="text-xs text-[#9AA0A6]">
            M3U URL, lokal .m3u/.m3u8 faylı və ya Xtream Codes hesablarını idarə edin.
          </p>
        </div>
        <button
          type="button"
          onClick={onAddClick}
          className="tv-btn-primary inline-flex h-10 items-center gap-2 rounded-md px-4 text-xs font-semibold whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          Yeni pleylist
        </button>
      </header>

      <div className="flex-1 overflow-y-auto p-5">
        {playlists.length === 0 ? (
          <div className="tv-card mx-auto mt-12 flex max-w-md flex-col items-center gap-3 rounded-lg p-8 text-center">
            <FolderCog className="h-9 w-9 text-[#6E757D]" />
            <p className="text-sm font-semibold text-[#F1F3F5]">Pleylist yoxdur</p>
            <p className="text-xs text-[#9AA0A6]">
              Canlı kanalları yükləmək üçün M3U URL, lokal fayl və ya Xtream Codes hesabı əlavə edin.
            </p>
            <button
              type="button"
              onClick={onAddClick}
              className="tv-btn-primary h-9 rounded-md px-4 text-xs font-semibold"
            >
              İlk pleylisti əlavə et
            </button>
          </div>
        ) : (
          <div className="mx-auto max-w-5xl space-y-3">
            {playlists.map((pl) => {
              const isEditing = editingId === pl.id;
              const isRefreshing = refreshingId === pl.id;
              const typeLabel =
                pl.type === 'builtin'
                  ? 'Başlanğıc'
                  : pl.type === 'url'
                    ? 'M3U URL'
                    : pl.type === 'file'
                      ? 'Lokal Fayl'
                      : 'Xtream Codes';

              return (
                <div
                  key={pl.id}
                  className="tv-card rounded-lg border border-[#31363F] bg-[#1A1D21] p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      {isEditing ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitRename(pl.id);
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                            autoFocus
                            className="h-9 w-full max-w-sm rounded-md px-3 text-sm"
                          />
                          <button
                            type="button"
                            onClick={() => commitRename(pl.id)}
                            aria-label="Təsdiqlə"
                            className="tv-btn-primary flex h-9 w-9 items-center justify-center rounded-md"
                          >
                            <Check className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            aria-label="Ləğv et"
                            className="tv-btn flex h-9 w-9 items-center justify-center rounded-md"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      ) : (
                        <h2 className="truncate text-[15px] font-semibold text-[#F1F3F5]">
                          {pl.name}
                        </h2>
                      )}

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#9AA0A6]">
                        <span>{typeLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular text-[#D0D5DC]">
                          {pl.channelCount} kanal
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{pl.enabled ? 'Aktivdir' : 'Deaktivdir'}</span>
                        {pl.lastUpdated && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              Yenilənib: {new Date(pl.lastUpdated).toLocaleString('az-AZ')}
                            </span>
                          </>
                        )}
                      </div>

                      {pl.sourceUrl && (
                        <p className="truncate font-mono-tabular text-[11px] text-[#9AA0A6]">
                          {pl.sourceUrl}
                        </p>
                      )}

                      {pl.lastError && (
                        <div className="mt-1 inline-flex items-center gap-1.5 rounded border border-[#69363C] bg-[#3A2326] px-2.5 py-1 text-[11px] text-[#FFD7D7]">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          {pl.lastError}
                        </div>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onToggleEnabled(pl.id)}
                        className="tv-btn inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-xs font-medium whitespace-nowrap"
                      >
                        {pl.enabled ? (
                          <ToggleRight className="h-4 w-4 text-[#64B5F6]" />
                        ) : (
                          <ToggleLeft className="h-4 w-4 text-[#9AA0A6]" />
                        )}
                        {pl.enabled ? 'Aktiv' : 'Sönülü'}
                      </button>

                      {(pl.type === 'url' || pl.type === 'xtream' || pl.type === 'builtin') && (
                        <button
                          type="button"
                          disabled={isRefreshing}
                          onClick={() => handleRefresh(pl.id)}
                          className="tv-btn inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-xs font-medium whitespace-nowrap"
                        >
                          {isRefreshing ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#64B5F6]" />
                          ) : (
                            <RefreshCw className="h-3.5 w-3.5 text-[#64B5F6]" />
                          )}
                          Yenilə
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(pl.id);
                          setEditingName(pl.name);
                        }}
                        className="tv-btn inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-xs font-medium whitespace-nowrap"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Adını dəyiş
                      </button>

                      <button
                        type="button"
                        onClick={() => onDelete(pl.id)}
                        className="tv-btn-danger inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-xs font-medium whitespace-nowrap"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Sil
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
