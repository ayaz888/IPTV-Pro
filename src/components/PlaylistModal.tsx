import { useState, useRef } from 'react';
import { FileUp, Globe, Loader2, Server, X } from 'lucide-react';
import { SUGGESTED_PLAYLIST_PRESETS } from '../lib/defaultData';
import type { PlaylistSourceType } from '../types/iptv';

interface PlaylistModalProps {
  onClose: () => void;
  onImportUrl: (name: string, url: string, defaultGroup?: string) => Promise<void>;
  onImportFile: (name: string, content: string, defaultGroup?: string) => Promise<void>;
  onImportXtream: (
    name: string,
    host: string,
    username: string,
    password: string
  ) => Promise<void>;
}

export function PlaylistModal({
  onClose,
  onImportUrl,
  onImportFile,
  onImportXtream,
}: PlaylistModalProps) {
  const [tab, setTab] = useState<Exclude<PlaylistSourceType, 'builtin'>>('url');
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [defaultGroup, setDefaultGroup] = useState('');
  const [host, setHost] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [fileName, setFileName] = useState('');
  const [fileContent, setFileContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    if (!name.trim()) {
      setName(file.name.replace(/\.(m3u8?|txt)$/i, ''));
    }
    const reader = new FileReader();
    reader.onload = () => {
      setFileContent(typeof reader.result === 'string' ? reader.result : '');
      setError(null);
    };
    reader.onerror = () => {
      setError('Faylı oxumaq mümkün olmadı.');
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (tab === 'url') {
        if (!url.trim()) {
          throw new Error('M3U pleylist URL ünvanını daxil edin.');
        }
        await onImportUrl(
          name.trim() || 'M3U Pleylist',
          url.trim(),
          defaultGroup.trim() || undefined
        );
      } else if (tab === 'file') {
        if (!fileContent.trim()) {
          throw new Error('Zəhmət olmasa lokal .m3u və ya .m3u8 faylı seçin.');
        }
        await onImportFile(
          name.trim() || fileName || 'Lokal Pleylist',
          fileContent,
          defaultGroup.trim() || undefined
        );
      } else {
        if (!host.trim() || !username.trim() || !password.trim()) {
          throw new Error('Server ünvanı, istifadəçi adı və şifrəni doldurun.');
        }
        await onImportXtream(
          name.trim() || 'Xtream Pleylist',
          host.trim(),
          username.trim(),
          password.trim()
        );
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Pleylist əlavə edilə bilmədi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Pleylist əlavə et"
    >
      <div className="tv-card flex w-full max-w-xl flex-col overflow-hidden rounded-lg border border-[#31363F] bg-[#1A1D21] text-[#F1F3F5] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#31363F] px-5 py-3.5">
          <h2 className="text-base font-semibold text-[#F1F3F5]">Yeni pleylist əlavə et</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Bağla"
            className="tv-btn flex h-8 w-8 items-center justify-center rounded-md"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Source Type Tabs */}
        <div className="flex gap-1 border-b border-[#31363F] bg-[#16181C] px-4 py-2">
          <button
            type="button"
            onClick={() => {
              setTab('url');
              setError(null);
            }}
            className={`tv-row flex h-9 items-center gap-2 rounded-md px-3 text-xs font-medium whitespace-nowrap ${
              tab === 'url'
                ? 'bg-[#2D323B] text-[#FFFFFF] border border-[#64B5F6]/60'
                : 'text-[#9AA0A6]'
            }`}
          >
            <Globe className="h-3.5 w-3.5 text-[#64B5F6]" />
            M3U URL
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('file');
              setError(null);
            }}
            className={`tv-row flex h-9 items-center gap-2 rounded-md px-3 text-xs font-medium whitespace-nowrap ${
              tab === 'file'
                ? 'bg-[#2D323B] text-[#FFFFFF] border border-[#64B5F6]/60'
                : 'text-[#9AA0A6]'
            }`}
          >
            <FileUp className="h-3.5 w-3.5 text-[#64B5F6]" />
            Lokal Fayl
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('xtream');
              setError(null);
            }}
            className={`tv-row flex h-9 items-center gap-2 rounded-md px-3 text-xs font-medium whitespace-nowrap ${
              tab === 'xtream'
                ? 'bg-[#2D323B] text-[#FFFFFF] border border-[#64B5F6]/60'
                : 'text-[#9AA0A6]'
            }`}
          >
            <Server className="h-3.5 w-3.5 text-[#64B5F6]" />
            Xtream Codes
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#D0D5DC]">
              Pleylist adı
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Məs: Azərbaycan Kanalları"
              className="h-10 w-full rounded-md px-3 text-sm"
            />
          </div>

          {tab === 'url' && (
            <>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#D0D5DC]">
                  M3U / M3U8 URL
                </label>
                <input
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://example.com/playlist.m3u"
                  className="h-10 w-full rounded-md px-3 text-sm"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#D0D5DC]">
                  Susmaya görə qrup adı (istəyə bağlı)
                </label>
                <input
                  type="text"
                  value={defaultGroup}
                  onChange={(e) => setDefaultGroup(e.target.value)}
                  placeholder="Məs: Azərbaycan"
                  className="h-10 w-full rounded-md px-3 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-[#9AA0A6]">
                  Hazır açıq pleylistlər (iptv-org):
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {SUGGESTED_PLAYLIST_PRESETS.map((preset) => (
                    <button
                      key={preset.url}
                      type="button"
                      onClick={() => {
                        setName(preset.label);
                        setUrl(preset.url);
                        setDefaultGroup(preset.group);
                      }}
                      className="tv-btn rounded-md px-2.5 py-1.5 text-[11px] font-medium"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'file' && (
            <>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#D0D5DC]">
                  Lokal .m3u / .m3u8 faylı
                </label>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".m3u,.m3u8,.txt,audio/x-mpegurl"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="tv-btn inline-flex h-10 items-center gap-2 rounded-md px-4 text-xs font-medium"
                  >
                    <FileUp className="h-4 w-4 text-[#64B5F6]" />
                    Fayl seç
                  </button>
                  <span className="truncate text-xs text-[#9AA0A6]">
                    {fileName || 'Fayl seçilməyib'}
                  </span>
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#D0D5DC]">
                  Susmaya görə qrup adı (istəyə bağlı)
                </label>
                <input
                  type="text"
                  value={defaultGroup}
                  onChange={(e) => setDefaultGroup(e.target.value)}
                  placeholder="Məs: Azərbaycan"
                  className="h-10 w-full rounded-md px-3 text-sm"
                />
              </div>
            </>
          )}

          {tab === 'xtream' && (
            <div className="grid gap-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#D0D5DC]">
                  Server ünvanı
                </label>
                <input
                  type="text"
                  value={host}
                  onChange={(e) => setHost(e.target.value)}
                  placeholder="http://server.example:8080"
                  className="h-10 w-full rounded-md px-3 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#D0D5DC]">
                    İstifadəçi adı
                  </label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="username"
                    className="h-10 w-full rounded-md px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#D0D5DC]">
                    Şifrə
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="h-10 w-full rounded-md px-3 text-sm"
                  />
                </div>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-md border border-[#69363C] bg-[#3A2326] px-3 py-2 text-xs text-[#FFD7D7]">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="tv-btn h-10 rounded-md px-4 text-xs font-medium"
            >
              Ləğv et
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="tv-btn-primary inline-flex h-10 items-center gap-2 rounded-md px-4 text-xs font-semibold"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Pleylisti əlavə et
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
