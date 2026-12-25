import { useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Loader2,
  RotateCcw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import type {
  AppSettings,
  AspectRatioMode,
  Channel,
  PlaybackEngineMode,
  ScreenId,
  StreamProbeResult,
} from '../types/iptv';
import { isNativePlayerAvailable } from '../lib/nativePlayer';\nimport { normalizeGroupName } from '../lib/parsers';

interface SettingsScreenProps {
  settings: AppSettings;
  channels: Channel[];
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onProbeChannel: (channel: Channel) => Promise<StreamProbeResult>;
  onResetDefaults: () => void;
}

export function SettingsScreen({
  settings,
  channels,
  onUpdateSettings,
  onProbeChannel,
  onResetDefaults,
}: SettingsScreenProps) {
  const nativeAvailable = isNativePlayerAvailable();
  const [probingAll, setProbingAll] = useState(false);
  const [results, setResults] = useState<Record<string, StreamProbeResult>>({});
  const [confirmReset, setConfirmReset] = useState(false);

  const azChannels = channels.filter((c) => normalizeGroupName(c.group) === 'Azərbaycan' && c.url);

  const handleRunDiagnostics = async () => {
    setProbingAll(true);
    try {
      for (const ch of azChannels) {
        const res = await onProbeChannel(ch);
        setResults((prev) => ({ ...prev, [ch.id]: res }));
      }
    } finally {
      setProbingAll(false);
    }
  };

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#121417] text-[#F1F3F5]">
      <header className="border-b border-[#31363F] bg-[#16181C] px-5 py-3.5">
        <h1 className="text-lg font-semibold text-[#F1F3F5]">Parametrlər</h1>
        <p className="text-xs text-[#9AA0A6]">
          Yayım mühərriki, ekran nisbəti, proksi davranışı və real axın diaqnostikası.
        </p>
      </header>

      <div className="flex-1 overflow-y-auto p-5">
        <div className="mx-auto max-w-4xl space-y-5">
          {/* Playback Engine Card */}
          <section className="tv-card space-y-4 rounded-lg border border-[#31363F] bg-[#1A1D21] p-5">
            <h2 className="text-sm font-semibold text-[#F1F3F5]">Yayım mühərriki</h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-1.5">
                <span className="block text-xs font-medium text-[#D0D5DC]">
                  Oxutma rejimi
                </span>
                <select
                  value={settings.playbackEngine}
                  onChange={(e) =>
                    onUpdateSettings({
                      playbackEngine: e.target.value as PlaybackEngineMode,
                    })
                  }
                  className="h-10 w-full rounded-md px-3 text-sm"
                >
                  <option value="auto">
                    Avtomatik (ExoPlayer varsa Native, yoxsa HLS + Proksi)
                  </option>
                  <option value="direct">Birbaşa HLS (hls.js)</option>
                  <option value="proxy">Server proksi vasitəsilə HLS</option>
                  <option value="native" disabled={!nativeAvailable}>
                    Android Media3 ExoPlayer ({nativeAvailable ? 'mövcuddur' : 'brauzerdə aktiv deyil'})
                  </option>
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="block text-xs font-medium text-[#D0D5DC]">
                  Susmaya görə ekran nisbəti
                </span>
                <select
                  value={settings.aspectRatio}
                  onChange={(e) =>
                    onUpdateSettings({
                      aspectRatio: e.target.value as AspectRatioMode,
                    })
                  }
                  className="h-10 w-full rounded-md px-3 text-sm"
                >
                  <option value="contain">Uyğunlaşdır (Contain)</option>
                  <option value="cover">Doldur / Kəs (Cover)</option>
                  <option value="fill">Dart (Fill)</option>
                  <option value="16:9">16:9</option>
                  <option value="4:3">4:3</option>
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="block text-xs font-medium text-[#D0D5DC]">
                  Açılış ekranı
                </span>
                <select
                  value={settings.startupScreen}
                  onChange={(e) =>
                    onUpdateSettings({
                      startupScreen: e.target.value as Exclude<ScreenId, 'player'>,
                    })
                  }
                  className="h-10 w-full rounded-md px-3 text-sm"
                >
                  <option value="home">Canlı TV</option>
                  <option value="channels">Kanal Siyahısı</option>
                  <option value="epg">TV Proqramı (EPG)</option>
                  <option value="favorites">Sevimlilər</option>
                </select>
              </label>

              <div className="flex items-end">
                <label className="flex h-10 w-full cursor-pointer items-center justify-between rounded-md border border-[#31363F] bg-[#1E2228] px-3 text-xs font-medium text-[#F1F3F5]">
                  <span>CORS xətasında avtomatik proksi</span>
                  <input
                    type="checkbox"
                    checked={settings.autoFallbackToProxy}
                    onChange={(e) =>
                      onUpdateSettings({ autoFallbackToProxy: e.target.checked })
                    }
                    className="h-4 w-4 accent-[#64B5F6]"
                  />
                </label>
              </div>
            </div>

            <div className="border-t border-[#31363F] pt-3 text-xs text-[#9AA0A6]">
              Cari mühit:{' '}
              <span className="font-medium text-[#F1F3F5]">
                {nativeAvailable
                  ? 'Android TV Native ExoPlayer körpüsü aktivdir'
                  : 'Brauzer / WebView mühiti (hls.js + /api/hls-proxy aktivdir)'}
              </span>
            </div>
          </section>

          {/* Live Diagnostics Card */}
          <section className="tv-card space-y-4 rounded-lg border border-[#31363F] bg-[#1A1D21] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[#F1F3F5]">
                  Azərbaycan axınlarının real diaqnostikası
                </h2>
                <p className="text-xs text-[#9AA0A6]">
                  HTTP cavabı, CORS başlığı, #EXTM3U manifesti və ilk seqment yoxlanılır.
                </p>
              </div>
              <button
                type="button"
                disabled={probingAll || azChannels.length === 0}
                onClick={handleRunDiagnostics}
                className="tv-btn-primary inline-flex h-9 items-center gap-2 rounded-md px-3.5 text-xs font-semibold whitespace-nowrap"
              >
                {probingAll ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Activity className="h-3.5 w-3.5" />
                )}
                Bütününü yoxla ({azChannels.length})
              </button>
            </div>

            <div className="divide-y divide-[#252930] overflow-hidden rounded-md border border-[#31363F] bg-[#16181C]">
              {azChannels.length === 0 ? (
                <p className="px-4 py-6 text-center text-xs text-[#9AA0A6]">
                  Yoxlanılacaq URL-li Azərbaycan kanalı tapılmadı.
                </p>
              ) : (
                azChannels.map((ch) => {
                  const res = results[ch.id];
                  return (
                    <div
                      key={ch.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-[#F1F3F5]">{ch.name}</p>
                        <p className="truncate font-mono-tabular text-[11px] text-[#9AA0A6]">
                          {res ? res.reason : ch.availabilityNote || ch.url}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2 font-mono-tabular">
                        {res ? (
                          res.ok ? (
                            <span
                              className={`inline-flex items-center gap-1 ${
                                res.needsProxy ? 'text-[#FFD54F]' : 'text-[#81C784]'
                              }`}
                            >
                              {res.needsProxy ? (
                                <ShieldAlert className="h-3.5 w-3.5" />
                              ) : (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              )}
                              HTTP {res.status} · {res.latencyMs}ms
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[#EF9A9A]">
                              <XCircle className="h-3.5 w-3.5" />
                              HTTP {res.status || 'ERR'}
                            </span>
                          )
                        ) : (
                          <span className="text-[#9AA0A6]">Gözlənilir</span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* Reset Card */}
          <section className="tv-card flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[#31363F] bg-[#1A1D21] p-5">
            <div>
              <h2 className="text-sm font-semibold text-[#F1F3F5]">
                Başlanğıc vəziyyətinə qaytar
              </h2>
              <p className="text-xs text-[#9AA0A6]">
                Yoxlanılmış ilkin Azərbaycan, Türkiyə və Rusiya kanal paketini bərpa edir.
              </p>
            </div>
            {confirmReset ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="tv-btn h-9 rounded-md px-3 text-xs font-medium"
                >
                  Ləğv et
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmReset(false);
                    onResetDefaults();
                  }}
                  className="tv-btn-danger inline-flex h-9 items-center gap-1.5 rounded-md px-3.5 text-xs font-semibold"
                >
                  Təsdiqlə və sıfırla
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="tv-btn inline-flex h-9 items-center gap-1.5 rounded-md px-3.5 text-xs font-medium"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                İlkin paketi bərpa et
              </button>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
