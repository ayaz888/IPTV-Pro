import React, { useState } from 'react';
import {
  CalendarDays,
  ChevronRight,
  HardDrive,
  Info,
  ListVideo,
  Menu,
  Palette,
  PlayCircle,
  Search,
} from 'lucide-react';
import { AppSettings, AspectRatioMode, ScreenId } from '../types/iptv';
import { formatBytes, getApproxStorageBytes } from '../lib/storage';

interface SettingsScreenProps {
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onNavigate: (screen: ScreenId) => void;
  onOpenMenu: () => void;
  onExportBackup: () => void;
  onClearAllData: () => void;
  onRefreshEpg: (url?: string) => void;
  clockText: string;
}

type SettingsTab = 'playlists' | 'player' | 'appearance' | 'epg' | 'storage' | 'about';

// Strictly matching Image 12 menu. NO PIN codes, NO parental controls, NO Stalker Portal.
const SETTINGS_MENU: {
  id: SettingsTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'playlists', label: 'Playlistlər', icon: ListVideo },
  { id: 'player', label: 'Pleyer', icon: PlayCircle },
  { id: 'appearance', label: 'Görünüş', icon: Palette },
  { id: 'epg', label: 'EPG URL', icon: CalendarDays },
  { id: 'storage', label: 'Yaddaş', icon: HardDrive },
  { id: 'about', label: 'Haqqında', icon: Info },
];

/**
 * Image 12 exact layout:
 * - Left #080808 sidebar: "Parametrlər" heading + vertical items (active = solid #0878F9)
 * - Right #050505 content: "Parametrlər" left + Clock right
 * - Single flat #0e0e0e bordered list box with hairline rows, chevrons, and blue toggle switch
 */
export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  settings,
  onUpdateSettings,
  onNavigate,
  onOpenMenu,
  onExportBackup,
  onClearAllData,
  onRefreshEpg,
  clockText,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>('player');
  const [epgDraft, setEpgDraft] = useState(settings.epgUrl);
  const [confirmClear, setConfirmClear] = useState(false);

  const Toggle = ({
    checked,
    onChange,
    label,
  }: {
    checked: boolean;
    onChange: (next: boolean) => void;
    label: string;
  }) => (
    <button
      type="button"
      data-tv-focusable="true"
      onClick={() => onChange(!checked)}
      aria-label={label}
      aria-pressed={checked}
      className={`relative w-[62px] h-[34px] rounded-full transition-colors shrink-0 ${
        checked ? 'bg-[#0878F9]' : 'bg-[#292929]'
      }`}
    >
      <span
        className={`block w-[26px] h-[26px] rounded-full bg-white transition-transform absolute top-[4px] ${
          checked ? 'left-[32px]' : 'left-[4px]'
        }`}
      />
    </button>
  );

  return (
    <div className="flex h-full w-full bg-[#050505] text-white overflow-hidden">
      {/* Left Settings Sidebar matching Image 12 */}
      <aside className="w-[260px] lg:w-[330px] shrink-0 bg-[#080808] border-r border-[#1a1a1a] flex flex-col px-4 pt-7 pb-5">
        <div className="px-3.5 mb-6 flex items-center justify-between">
          <span className="text-[28px] font-semibold text-white">Parametrlər</span>
          <button
            type="button"
            data-tv-focusable="true"
            onClick={onOpenMenu}
            className="p-1.5 rounded-[5px] text-[#A8A8A8] hover:text-white hover:bg-[#171717]"
            aria-label="Bütün ekranlar"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1.5">
          {SETTINGS_MENU.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-tv-focusable="true"
                onClick={() => setActiveTab(item.id)}
                className={`w-full h-[54px] flex items-center gap-4 px-4 rounded-[8px] text-[19px] font-medium transition-colors whitespace-nowrap ${
                  active ? 'bg-[#0878F9] text-white' : 'text-[#E5E5E5] hover:bg-[#171717]'
                }`}
              >
                <Icon className="w-[22px] h-[22px] shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            data-tv-focusable="true"
            onClick={() => onNavigate('channels')}
            className="w-full h-[54px] flex items-center gap-4 px-4 rounded-[8px] text-[19px] font-medium text-[#E5E5E5] hover:bg-[#171717] whitespace-nowrap"
          >
            <Search className="w-[22px] h-[22px] shrink-0" />
            <span>Axtarış</span>
          </button>
        </nav>
      </aside>

      {/* Right panel matching Image 12 */}
      <main className="flex-1 flex flex-col min-w-0 h-full bg-[#050505] overflow-y-auto px-12 py-10">
        <div className="flex items-center justify-between mb-6 max-w-[820px]">
          <h1 className="text-[28px] font-semibold text-white">Parametrlər</h1>
          <span className="text-[28px] font-medium text-white tabular-nums">{clockText}</span>
        </div>

        <div className="max-w-[820px] bg-[#0e0e0e] border border-[#292929] rounded-[10px] divide-y divide-[#222] overflow-hidden">
          {activeTab === 'player' && (
            <>
              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => onNavigate('add-playlist')}
                className="w-full px-7 h-[68px] flex items-center justify-between hover:bg-[#171717] text-left"
              >
                <span className="text-[21px] font-medium text-white">Playlist əlavə et</span>
              </button>

              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => onNavigate('playlists')}
                className="w-full px-7 h-[68px] flex items-center justify-between hover:bg-[#171717] text-left"
              >
                <span className="text-[21px] font-medium text-white">Playlist-lər</span>
                <ChevronRight className="w-7 h-7 text-[#A8A8A8]" />
              </button>

              <div className="px-7 h-[68px] flex items-center justify-between gap-4">
                <span className="text-[21px] font-medium text-white">Avtomatik yeniləmə</span>
                <Toggle
                  label="Avtomatik yeniləmə"
                  checked={settings.autoRefreshEnabled}
                  onChange={(v) => onUpdateSettings({ autoRefreshEnabled: v })}
                />
              </div>

              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => setActiveTab('epg')}
                className="w-full px-7 h-[68px] flex items-center justify-between hover:bg-[#171717] text-left"
              >
                <span className="text-[21px] font-medium text-white">EPG URL</span>
                <ChevronRight className="w-7 h-7 text-[#A8A8A8]" />
              </button>

              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => setActiveTab('storage')}
                className="w-full px-7 h-[68px] flex items-center justify-between hover:bg-[#171717] text-left"
              >
                <span className="text-[21px] font-medium text-white">Yaddaşın idarə edilməsi</span>
                <ChevronRight className="w-7 h-7 text-[#A8A8A8]" />
              </button>
            </>
          )}

          {activeTab === 'playlists' && (
            <>
              <button
                type="button"
                onClick={() => onNavigate('add-playlist')}
                className="w-full px-6 h-[60px] flex items-center justify-between hover:bg-[#171717] text-left"
              >
                <span className="text-[17px] font-medium text-white">Playlist əlavə et</span>
                <ChevronRight className="w-5 h-5 text-[#A8A8A8]" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('playlists')}
                className="w-full px-6 h-[60px] flex items-center justify-between hover:bg-[#171717] text-left"
              >
                <span className="text-[17px] font-medium text-white">Playlist-ləri idarə et</span>
                <ChevronRight className="w-5 h-5 text-[#A8A8A8]" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('xtream')}
                className="w-full px-6 h-[60px] flex items-center justify-between hover:bg-[#171717] text-left"
              >
                <span className="text-[17px] font-medium text-white">Xtream Codes</span>
                <ChevronRight className="w-5 h-5 text-[#A8A8A8]" />
              </button>
              <div className="p-6 space-y-3">
                <h3 className="text-[15px] font-semibold text-white">Film və serial kataloqu</h3>
                <p className="text-[12.5px] text-[#A8A8A8]">Türk və rus afişalarını, adları və təsvirləri avtomatik almaq üçün TMDB API açarını daxil edin. Video faylları bu xidmətdən gəlmir.</p>
                <label className="block text-[12.5px] text-[#A8A8A8]">TMDB API açarı</label>
                <input
                  type="password"
                  value={settings.tmdbApiKey || ''}
                  onChange={(e) => onUpdateSettings({ tmdbApiKey: e.target.value.trim() })}
                  placeholder="TMDB API key"
                  className="w-full px-3.5 py-2.5 rounded-[5px] bg-[#171717] border border-[#292929] focus:border-[#0878F9] text-[14px] text-white outline-none font-mono"
                />
                <p className="text-[12px] text-[#777]">Açarı themoviedb.org saytında pulsuz API müraciəti ilə əldə etmək olar.</p>
                <h3 className="text-[15px] font-semibold text-white pt-3">Rəsmi türk yayımçıları</h3>
                <div className="flex flex-wrap gap-3 text-[13px]">
                  <a href="https://www.trt1.com.tr/" target="_blank" rel="noreferrer" className="text-[#60a5fa] underline">TRT 1</a>
                  <a href="https://www.kanald.com.tr/" target="_blank" rel="noreferrer" className="text-[#60a5fa] underline">Kanal D</a>
                  <a href="https://www.showtv.com.tr/" target="_blank" rel="noreferrer" className="text-[#60a5fa] underline">Show TV</a>
                  <a href="https://www.atv.com.tr/" target="_blank" rel="noreferrer" className="text-[#60a5fa] underline">ATV</a>
                </div>
                {settings.vodSources.map((src, idx) => (
                  <div key={src.id} className="space-y-1">
                    <label className="block text-[12.5px] text-[#A8A8A8]">{src.name}</label>
                    <input
                      type="url"
                      value={src.url}
                      onChange={(e) => {
                        const val = e.target.value;
                        const next = [...settings.vodSources];
                        next[idx] = { ...src, url: val, configured: Boolean(val.trim()) };
                        onUpdateSettings({ vodSources: next });
                      }}
                      placeholder="Ünvan təyin edilməyib"
                      className="w-full px-3.5 py-2.5 rounded-[5px] bg-[#171717] border border-[#292929] focus:border-[#0878F9] text-[14px] text-white outline-none font-mono"
                    />
                  </div>
                ))}
              </div>
            </>
          )}

          {activeTab === 'appearance' && (
            <>
              <div className="px-6 h-[60px] flex items-center justify-between">
                <span className="text-[17px] font-medium text-white">Saatı göstər</span>
                <Toggle
                  label="Saatı göstər"
                  checked={settings.showClock}
                  onChange={(v) => onUpdateSettings({ showClock: v })}
                />
              </div>
              <div className="px-6 h-[60px] flex items-center justify-between">
                <span className="text-[17px] font-medium text-white">Kanal nömrələri</span>
                <Toggle
                  label="Kanal nömrələri"
                  checked={settings.showChannelNumbers}
                  onChange={(v) => onUpdateSettings({ showChannelNumbers: v })}
                />
              </div>
              <div className="px-6 h-[60px] flex items-center justify-between">
                <span className="text-[17px] font-medium text-white">Ekran nisbəti</span>
                <select
                  value={settings.defaultAspectRatio}
                  onChange={(e) =>
                    onUpdateSettings({ defaultAspectRatio: e.target.value as AspectRatioMode })
                  }
                  className="px-3 py-1.5 rounded-[5px] bg-[#171717] border border-[#292929] text-[14px] text-white outline-none"
                >
                  <option value="fit">Avto (Fit)</option>
                  <option value="fill">Doldur</option>
                  <option value="16:9">16:9</option>
                  <option value="4:3">4:3</option>
                </select>
              </div>
              <div className="px-6 h-[60px] flex items-center justify-between">
                <span className="text-[17px] font-medium text-white">Şrift ölçüsü</span>
                <select
                  value={settings.fontScale}
                  onChange={(e) =>
                    onUpdateSettings({ fontScale: e.target.value as 'normal' | 'large' })
                  }
                  className="px-3 py-1.5 rounded-[5px] bg-[#171717] border border-[#292929] text-[14px] text-white outline-none"
                >
                  <option value="normal">Normal</option>
                  <option value="large">Böyük (TV)</option>
                </select>
              </div>
            </>
          )}

          {activeTab === 'epg' && (
            <div className="p-6 space-y-4">
              <label className="block text-[15px] font-medium text-white">XMLTV EPG URL</label>
              <div className="flex gap-2.5">
                <input
                  type="url"
                  value={epgDraft}
                  onChange={(e) => setEpgDraft(e.target.value)}
                  placeholder="https://example.com/epg.xml"
                  className="flex-1 px-3.5 py-2.5 rounded-[5px] bg-[#171717] border border-[#292929] focus:border-[#0878F9] text-[14px] text-white outline-none font-mono"
                />
                <button
                  type="button"
                  onClick={() => {
                    onUpdateSettings({ epgUrl: epgDraft.trim() });
                    onRefreshEpg(epgDraft.trim());
                  }}
                  className="px-5 py-2.5 rounded-[5px] bg-[#0878F9] hover:bg-[#1a84ff] text-white text-[14px] font-semibold"
                >
                  Yüklə
                </button>
              </div>
              <p className="text-[12.5px] text-[#A8A8A8]">
                Son yeniləmə: {settings.epgLastUpdated || 'Yüklənməyib'}
              </p>
            </div>
          )}

          {activeTab === 'storage' && (
            <>
              <div className="px-6 h-[60px] flex items-center justify-between">
                <span className="text-[17px] font-medium text-white">İstifadə olunan yaddaş</span>
                <span className="font-mono text-[15px] text-[#E5E5E5] tabular-nums">
                  {formatBytes(getApproxStorageBytes())}
                </span>
              </div>
              <button
                type="button"
                onClick={onExportBackup}
                className="w-full px-6 h-[60px] flex items-center justify-between hover:bg-[#171717] text-left"
              >
                <span className="text-[17px] font-medium text-white">Backup ixrac et</span>
                <ChevronRight className="w-5 h-5 text-[#A8A8A8]" />
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="w-full px-6 h-[60px] flex items-center justify-between hover:bg-[#dc2626]/20 text-left"
              >
                <span className="text-[17px] font-medium text-[#ef4444]">Yaddaşı sıfırla</span>
                <ChevronRight className="w-5 h-5 text-[#ef4444]" />
              </button>
            </>
          )}

          {activeTab === 'about' && (
            <div className="p-6 space-y-2.5 text-[14.5px]">
              <div className="text-[19px] font-semibold text-white">AuraPlay IPTV</div>
              <p className="text-[#A8A8A8]">
                Android TV (Taube Android TV, Android 15) üçün qara fonlu (#050505) və mavi fokuslu (#0878F9) IPTV interfeysi.
              </p>
            </div>
          )}
        </div>
      </main>

      {confirmClear && (
        <div className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-[420px] bg-[#111111] border border-[#292929] rounded-[8px] p-6">
            <h3 className="text-[18px] font-semibold text-white">Bütün məlumatları silmək?</h3>
            <p className="text-[13.5px] text-[#A8A8A8] mt-2">
              Yerli yaddaşdakı playlistlər və parametrlər ilkin vəziyyətə qaytarılacaq.
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-4 py-2 rounded-[5px] hover:bg-[#171717] text-[#E5E5E5] text-[14px]"
              >
                Ləğv et
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearAllData();
                  setConfirmClear(false);
                }}
                className="px-5 py-2 rounded-[5px] bg-[#dc2626] hover:bg-[#ef4444] text-white text-[14px] font-semibold"
              >
                Sıfırla
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
