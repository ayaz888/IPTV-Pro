import React, { useState } from 'react';
import { AlertCircle, ArrowLeft, CheckCircle2, Eye, EyeOff, Loader2, Trash2 } from 'lucide-react';
import { Channel, ScreenId, VodItem, XtreamAccount } from '../types/iptv';
import { connectXtreamAccount, normalizeServerUrl } from '../lib/xtream';

interface XtreamScreenProps {
  accounts: XtreamAccount[];
  onNavigate: (screen: ScreenId) => void;
  onAccountConnected: (account: XtreamAccount, channels: Channel[], vodItems: VodItem[]) => void;
  onDeleteAccount: (id: string) => void;
}

export const XtreamScreen: React.FC<XtreamScreenProps> = ({
  accounts,
  onNavigate,
  onAccountConnected,
  onDeleteAccount,
}) => {
  const [serverUrl, setServerUrl] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!serverUrl.trim() || !username.trim() || !password.trim()) {
      setErrorMsg('Server URL, istifadəçi adı və şifrə tələb olunur.');
      return;
    }

    setBusy(true);
    const accountId = `xt_${Date.now()}`;
    const normalized = normalizeServerUrl(serverUrl);
    try {
      const result = await connectXtreamAccount({
        accountId,
        serverUrl: normalized,
        username: username.trim(),
        password,
      });

      const hostName = (() => {
        try {
          return new URL(normalized).hostname;
        } catch {
          return 'Xtream Server';
        }
      })();

      const newAcc: XtreamAccount = {
        id: accountId,
        name: hostName,
        serverUrl: normalized,
        username: username.trim(),
        password,
        enabled: true,
        status: 'connected',
        liveCount: result.liveCount,
        vodCount: result.vodCount,
        seriesCount: result.seriesCount,
        expirationDate: result.expirationDate,
        lastUpdated: new Date().toLocaleString('az-AZ'),
      };

      onAccountConnected(newAcc, result.channels, result.vodItems);
      setSuccessMsg(
        `Qoşuldu: ${result.liveCount} canlı kanal, ${result.vodCount} film, ${result.seriesCount} serial.`
      );
      setPassword('');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Qoşulma xətası baş verdi.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="h-full w-full bg-[#050505] text-white flex flex-col justify-center px-8 lg:px-14 py-8 overflow-y-auto">
      <div className="w-full max-w-[1180px] mx-auto">
        <div className="flex flex-col lg:flex-row gap-10 items-start">
          {/* Left column: underlined heading + saved accounts matching Image 07 */}
          <div className="w-full lg:w-[290px] shrink-0 space-y-6">
            <div className="flex items-center gap-3 border-b-[3px] border-[#0878F9] pb-2.5 pr-4">
              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => onNavigate('playlists')}
                className="p-1 rounded-[5px] hover:bg-[#171717] text-[#E5E5E5]"
                aria-label="Geri"
              >
                <ArrowLeft className="w-6 h-6" />
              </button>
              <h1 className="text-[28px] font-semibold text-white whitespace-nowrap">Xtream Codes</h1>
            </div>

            {accounts.length > 0 ? (
              <section className="space-y-2.5">
                <h2 className="text-[14px] font-medium text-[#A8A8A8] mb-2">
                  Qoşulmuş hesablar ({accounts.length})
                </h2>
                {accounts.map((acc) => (
                  <div
                    key={acc.id}
                    className="p-4 rounded-[6px] bg-[#0e0e0e] border border-[#292929] flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-[15.5px] font-medium text-white truncate">{acc.name}</div>
                      <div className="text-[13px] text-[#A8A8A8] truncate mt-0.5">{acc.username}</div>
                      <div className="text-[12px] text-[#C8C8C8] mt-1 tabular-nums">
                        {acc.liveCount} canlı · {acc.vodCount} film · {acc.seriesCount} serial
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteAccount(acc.id)}
                      className="p-1.5 rounded hover:bg-[#dc2626] text-[#A8A8A8] hover:text-white"
                      aria-label="Hesabı sil"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </section>
            ) : (
              <div className="hidden lg:block space-y-4 opacity-30 select-none pt-1 text-[19px] text-[#A8A8A8]">
                <div>Server URL</div>
                <div>İstifadəçi adı</div>
                <div>Şifrə</div>
                <div className="text-[14px]">Qoşulmuş hesab yoxdur</div>
              </div>
            )}
          </div>

          {/* Right wide Xtream Codes card matching Image 07 */}
          <form
            onSubmit={handleConnect}
            className="flex-1 w-full max-w-[820px] bg-[#0e0e0e] border border-[#292929] rounded-[10px] p-9 space-y-5"
          >
            <div>
              <label
                htmlFor="xt-server"
                className="block text-[20px] font-medium text-white mb-2"
              >
                Server URL
              </label>
              <input
                id="xt-server"
                type="url"
                value={serverUrl}
                onChange={(e) => setServerUrl(e.target.value)}
                placeholder="http://tv.example.com:8080"
                className="w-full h-[58px] px-5 rounded-[6px] bg-[#171717] border border-[#292929] focus:border-[#0878F9] text-[20px] text-white placeholder-[#777] outline-none font-mono"
              />
            </div>

            <div>
              <label
                htmlFor="xt-user"
                className="block text-[17px] font-medium text-[#C8C8C8] mb-2"
              >
                İstifadəçi adı
              </label>
              <input
                id="xt-user"
                type="text"
                autoComplete="off"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="username"
                className="w-full h-[58px] px-5 rounded-[6px] bg-[#171717] border border-[#292929] focus:border-[#0878F9] text-[20px] text-white placeholder-[#777] outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="xt-pass"
                className="block text-[17px] font-medium text-[#C8C8C8] mb-2"
              >
                Şifrə
              </label>
              <div className="relative">
                <input
                  id="xt-pass"
                  type={showPass ? 'text' : 'password'}
                  autoComplete="off"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-[58px] px-5 pr-12 rounded-[6px] bg-[#171717] border border-[#292929] focus:border-[#0878F9] text-[20px] text-white placeholder-[#777] outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-[#A8A8A8] hover:text-white"
                  aria-label="Şifrəni göstər və ya gizlət"
                >
                  {showPass ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            <p className="text-[13.5px] text-[#8E8E8E]">
              Hesab məlumatları yalnız yerli cihazda saxlanılır və tətbiq jurnallarına yazılmır.
            </p>

            {errorMsg && (
              <div className="flex items-center gap-2 text-[14px] text-[#ef4444]">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div className="flex items-center gap-2 text-[14px] text-[#22c55e]">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            <div className="pt-3 flex items-center justify-end gap-4">
              <button
                type="button"
                data-tv-focusable="true"
                onClick={() => onNavigate('playlists')}
                className="px-6 h-[54px] rounded-[6px] hover:bg-[#171717] text-[#E5E5E5] text-[19px] font-medium"
              >
                Ləğv et
              </button>
              <button
                type="submit"
                data-tv-focusable="true"
                disabled={busy}
                className="inline-flex items-center gap-2 px-9 h-[54px] rounded-[6px] bg-[#0878F9] hover:bg-[#1a84ff] disabled:opacity-50 text-white text-[19px] font-semibold"
              >
                {busy && <Loader2 className="w-5 h-5 animate-spin" />}
                Qoşul
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
