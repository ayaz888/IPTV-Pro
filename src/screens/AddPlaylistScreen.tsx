import React, { useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPaste,
  FileText,
  Globe,
  Loader2,
  Plus,
  QrCode,
  Server,
} from 'lucide-react';
import { Channel, Playlist, ScreenId } from '../types/iptv';
import { parseM3uPlaylist } from '../lib/parsers';
import { proxyFetch } from '../lib/xtream';

interface AddPlaylistScreenProps {
  existingPlaylists: Playlist[];
  onNavigate: (screen: ScreenId) => void;
  onAddParsedPlaylist: (playlist: Playlist, channels: Channel[], detectedEpgUrl?: string) => void;
  nextChannelNumber: number;
}

type MethodId = 'm3u_url' | 'm3u_file' | 'xtream' | 'qr';

export const AddPlaylistScreen: React.FC<AddPlaylistScreenProps> = ({
  existingPlaylists,
  onNavigate,
  onAddParsedPlaylist,
  nextChannelNumber,
}) => {
  const [selectedMethod, setSelectedMethod] = useState<MethodId>('m3u_url');
  const [step, setStep] = useState<'choose' | 'url_form' | 'qr'>('choose');

  // M3U URL form state
  const [playlistName, setPlaylistName] = useState('');
  const [m3uUrl, setM3uUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [progressText, setProgressText] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const importShareUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/?action=add-playlist` : 'https://auraplay.local/import';

  const handleContinue = () => {
    setErrorMsg(null);
    setStatusMsg(null);
    if (selectedMethod === 'm3u_url') {
      setStep('url_form');
    } else if (selectedMethod === 'm3u_file') {
      fileInputRef.current?.click();
    } else if (selectedMethod === 'xtream') {
      onNavigate('xtream');
    } else if (selectedMethod === 'qr') {
      setStep('qr');
    }
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setM3uUrl(text.trim());
        setErrorMsg(null);
      }
    } catch {
      setErrorMsg('Bu brauzer panodan oxumağa icazə vermir. Ünvanı əl ilə daxil edin.');
    }
  };

  const validateUrl = (raw: string): string | null => {
    const trimmed = raw.trim();
    if (!trimmed) return 'M3U URL ünvanını daxil edin.';
    try {
      const u = new URL(trimmed);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') {
        return 'Yalnız HTTP və ya HTTPS ünvanları dəstəklənir.';
      }
      return null;
    } catch {
      return 'URL formatı yanlışdır (məs: https://example.com/list.m3u8).';
    }
  };

  const handleTestConnection = async () => {
    const err = validateUrl(m3uUrl);
    if (err) {
      setErrorMsg(err);
      return;
    }
    setErrorMsg(null);
    setStatusMsg(null);
    setTesting(true);
    try {
      const res = await proxyFetch(m3uUrl.trim(), 'head');
      if (!res.ok) {
        // Fallback: some IPTV servers disallow HEAD
        const getRes = await proxyFetch(m3uUrl.trim(), 'text');
        if (!getRes.ok) {
          setErrorMsg(getRes.error || 'Serverə qoşulmaq alınmadı.');
        } else {
          setStatusMsg(`Bağlantı uğurludur (HTTP ${getRes.status || 200}). Yükləməyə hazırdır.`);
        }
      } else {
        setStatusMsg(`Bağlantı uğurludur (HTTP ${res.status || 200}).`);
      }
    } catch {
      setErrorMsg('Şəbəkə xətası baş verdi.');
    } finally {
      setTesting(false);
    }
  };

  const handleDownloadAndImport = async () => {
    const err = validateUrl(m3uUrl);
    if (err) {
      setErrorMsg(err);
      return;
    }
    setErrorMsg(null);
    setStatusMsg(null);
    setBusy(true);
    setProgressText('Playlist endirilir...');
    try {
      const res = await proxyFetch(m3uUrl.trim(), 'text');
      if (!res.ok || !res.body) {
        throw new Error(res.error || 'Playlist endirilmədi.');
      }
      setProgressText('Kanallar oxunur və təhlil edilir...');
      const playlistId = `m3u_${Date.now()}`;
      const parsed = parseM3uPlaylist(res.body, playlistId, nextChannelNumber);
      if (parsed.channels.length === 0) {
        throw new Error('Faylda heç bir etibarlı IPTV kanalı tapılmadı.');
      }
      const name =
        playlistName.trim() ||
        (() => {
          try {
            return new URL(m3uUrl.trim()).hostname;
          } catch {
            return 'Yeni M3U Playlist';
          }
        })();

      const newPlaylist: Playlist = {
        id: playlistId,
        name,
        type: 'm3u_url',
        url: m3uUrl.trim(),
        epgUrl: parsed.epgUrl,
        enabled: true,
        channelCount: parsed.channels.length,
        lastUpdated: new Date().toLocaleString('az-AZ'),
        autoRefreshHours: 12,
        lastError: null,
      };
      onAddParsedPlaylist(newPlaylist, parsed.channels, parsed.epgUrl);
      setProgressText(null);
      setStatusMsg(
        `${parsed.channels.length} kanal əlavə edildi${
          parsed.skippedEntries ? ` (${parsed.skippedEntries} səhv sətir ötürüldü)` : ''
        }.`
      );
      setTimeout(() => onNavigate('playlists'), 900);
    } catch (e: unknown) {
      setProgressText(null);
      setErrorMsg(e instanceof Error ? e.message : 'Playlist idxal edilə bilmədi.');
    } finally {
      setBusy(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setBusy(true);
    setProgressText(`${file.name} oxunur...`);
    try {
      const text = await file.text();
      const playlistId = `file_${Date.now()}`;
      const parsed = parseM3uPlaylist(text, playlistId, nextChannelNumber);
      if (parsed.channels.length === 0) {
        setErrorMsg('Seçilmiş faylda etibarlı kanal tapılmadı (.m3u / .m3u8).');
        return;
      }
      const cleanName = file.name.replace(/\.(m3u8?|txt)$/i, '');
      const newPlaylist: Playlist = {
        id: playlistId,
        name: cleanName || 'Lokal Playlist',
        type: 'm3u_file',
        epgUrl: parsed.epgUrl,
        enabled: true,
        channelCount: parsed.channels.length,
        lastUpdated: new Date().toLocaleString('az-AZ'),
        autoRefreshHours: 0,
        lastError: null,
      };
      onAddParsedPlaylist(newPlaylist, parsed.channels, parsed.epgUrl);
      onNavigate('playlists');
    } catch {
      setErrorMsg('Faylı oxumaq mümkün olmadı.');
    } finally {
      setBusy(false);
      setProgressText(null);
      e.target.value = '';
    }
  };

  const methods: {
    id: MethodId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'm3u_url', label: 'M3U URL daxil et', icon: Globe },
    { id: 'm3u_file', label: 'M3U faylı seçin', icon: FileText },
    { id: 'xtream', label: 'Xtream Codes', icon: Server },
    { id: 'qr', label: 'QR kod ilə', icon: QrCode },
  ];

  return (
    <div className="relative h-full w-full bg-[#121417] text-white overflow-hidden flex">
      {/* Hidden local/USB file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".m3u,.m3u8,.txt"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Dimmed background playlist overview matching Image 05 */}
      <div className="hidden md:flex flex-col justify-center w-[420px] px-12 opacity-50 select-none shrink-0">
        <h2 className="text-[30px] font-semibold text-[#C8C8C8] mb-7">Playlistlər</h2>
        <div className="space-y-5">
          {existingPlaylists.map((pl) => (
            <div key={pl.id} className="flex items-center gap-4 text-[20px] text-[#D4D4D4]">
              <FileText className="w-6 h-6 text-[#999]" />
              <span className="truncate">{pl.name}</span>
            </div>
          ))}
        </div>
        <div className="mt-8 flex items-center gap-3 text-[#22c55e] text-[20px] font-medium">
          <span className="w-7 h-7 rounded-full bg-[#22c55e] text-black flex items-center justify-center">
            <Plus className="w-4 h-4 stroke-[3]" />
          </span>
          <span>Playlist əlavə et</span>
        </div>
      </div>

      {/* Centered-right dark modal matching Image 05 */}
      <div className="flex-1 flex items-center justify-center pr-10 pl-4 py-6">
        <div className="w-full max-w-[650px] bg-[#0e0e0e] border border-[#31363F] rounded-[10px] p-8 shadow-2xl">
          <h1 className="text-[26px] font-semibold text-white mb-6">
            {step === 'choose'
              ? 'Yeni Playlist əlavə et'
              : step === 'url_form'
                ? 'M3U URL daxil et'
                : 'QR kod ilə əlavə et'}
          </h1>

          {step === 'choose' && (
            <>
              <div className="space-y-1.5">
                {methods.map((m) => {
                  const Icon = m.icon;
                  const active = selectedMethod === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      data-tv-focusable="true"
                      onClick={() => setSelectedMethod(m.id)}
                      onDoubleClick={handleContinue}
                      className={`w-full h-[66px] flex items-center gap-5 px-5 rounded-[8px] text-[21px] font-medium transition-colors text-left ${
                        active
                          ? 'bg-[#E8EAED] text-[#121417]'
                          : 'bg-transparent text-[#E5E5E5] hover:bg-[#252930]'
                      }`}
                    >
                      <Icon className="w-7 h-7 shrink-0" />
                      <span>{m.label}</span>
                    </button>
                  );
                })}
              </div>

              {errorMsg && (
                <div className="mt-4 flex items-center gap-2 text-[14px] text-[#ef4444]">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="mt-7 flex items-center justify-end gap-4">
                <button
                  type="button"
                  data-tv-focusable="true"
                  onClick={() => onNavigate('playlists')}
                  className="px-6 h-[52px] rounded-[6px] bg-transparent hover:bg-[#252930] text-[#E5E5E5] text-[19px] font-medium"
                >
                  Ləğv et
                </button>
                <button
                  type="button"
                  data-tv-focusable="true"
                  onClick={handleContinue}
                  className="px-8 h-[52px] rounded-[6px] bg-[#E8EAED] hover:bg-[#2D323B] text-white text-[19px] font-semibold"
                >
                  Davam et
                </button>
              </div>
            </>
          )}

          {step === 'url_form' && (
            <div className="space-y-4">
              <div>
                <label className="block text-[12.5px] text-[#9AA0A6] mb-1.5">
                  Playlist adı (ixtiyari)
                </label>
                <input
                  type="text"
                  value={playlistName}
                  onChange={(e) => setPlaylistName(e.target.value)}
                  placeholder="Məs: Ev IPTV"
                  className="w-full px-3.5 py-2.5 rounded-[5px] bg-[#252930] border border-[#31363F] focus:border-[#E8EAED] text-[14px] text-white placeholder-[#666] outline-none"
                />
              </div>

              <div>
                <label className="block text-[12.5px] text-[#9AA0A6] mb-1.5">M3U / M3U8 URL</label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={m3uUrl}
                    onChange={(e) => setM3uUrl(e.target.value)}
                    placeholder="https://example.com/playlist.m3u8"
                    className="flex-1 px-3.5 py-2.5 rounded-[5px] bg-[#252930] border border-[#31363F] focus:border-[#E8EAED] text-[14px] text-white placeholder-[#666] outline-none font-mono"
                  />
                  <button
                    type="button"
                    data-tv-focusable="true"
                    onClick={handlePaste}
                    className="px-3 py-2.5 rounded-[5px] bg-[#252930] border border-[#31363F] hover:border-[#E8EAED] text-[#E5E5E5] text-[13px] inline-flex items-center gap-1.5 shrink-0"
                    title="Panodan yapışdır"
                  >
                    <ClipboardPaste className="w-4 h-4" />
                    Yapışdır
                  </button>
                </div>
              </div>

              {progressText && (
                <div className="flex items-center gap-2 text-[13px] text-[#E8EAED]">
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span>{progressText}</span>
                </div>
              )}

              {statusMsg && (
                <div className="flex items-center gap-2 text-[13px] text-[#22c55e]">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{statusMsg}</span>
                </div>
              )}

              {errorMsg && (
                <div className="flex items-center gap-2 text-[13px] text-[#ef4444]">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  data-tv-focusable="true"
                  onClick={handleTestConnection}
                  disabled={testing || busy}
                  className="px-4 py-2 rounded-[5px] bg-[#252930] border border-[#31363F] hover:border-[#E8EAED] text-[#E5E5E5] text-[13px] font-medium disabled:opacity-50"
                >
                  {testing ? 'Yoxlanılır...' : 'Bağlantını yoxla'}
                </button>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    data-tv-focusable="true"
                    onClick={() => setStep('choose')}
                    className="px-4 py-2 rounded-[5px] hover:bg-[#252930] text-[#E5E5E5] text-[14px] font-medium"
                  >
                    Geri
                  </button>
                  <button
                    type="button"
                    data-tv-focusable="true"
                    onClick={handleDownloadAndImport}
                    disabled={busy}
                    className="px-5 py-2 rounded-[5px] bg-[#E8EAED] hover:bg-[#2D323B] disabled:opacity-50 text-white text-[14px] font-semibold"
                  >
                    {busy ? 'Yüklənir...' : 'Əlavə et'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {step === 'qr' && (
            <div className="flex flex-col items-center text-center space-y-4">
              <div className="p-4 bg-white rounded-[8px]">
                <QRCodeSVG value={importShareUrl} size={172} />
              </div>
              <p className="text-[13.5px] text-[#C8C8C8] max-w-sm">
                Telefonunuzun kamerası ilə kodu skan edərək playlist idxal səhifəsini aça və ya M3U faylını birbaşa buradan seçə bilərsiniz.
              </p>
              <code className="px-3 py-1.5 rounded bg-[#252930] border border-[#31363F] text-[12px] text-[#9AA0A6] font-mono max-w-full truncate">
                {importShareUrl}
              </code>
              <div className="w-full pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  data-tv-focusable="true"
                  onClick={() => setStep('choose')}
                  className="px-4 py-2 rounded-[5px] hover:bg-[#252930] text-[#E5E5E5] text-[14px] font-medium"
                >
                  Geri
                </button>
                <button
                  type="button"
                  data-tv-focusable="true"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-5 py-2 rounded-[5px] bg-[#E8EAED] hover:bg-[#2D323B] text-white text-[14px] font-semibold"
                >
                  Lokal fayl seç
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
