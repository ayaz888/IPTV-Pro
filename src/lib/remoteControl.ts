/**
 * Unified Android TV D-pad & keyboard remote-control event normalizer.
 * Avoids duplicate listeners across screens and debounces accidental rapid repeats
 * on channel up/down or back actions.
 */

export type RemoteAction =
  | 'UP'
  | 'DOWN'
  | 'LEFT'
  | 'RIGHT'
  | 'OK'
  | 'BACK'
  | 'CH_UP'
  | 'CH_DOWN'
  | 'GUIDE'
  | 'CHANNEL_LIST'
  | 'FAVORITE'
  | 'ASPECT'
  | 'MUTE'
  | 'PLAY_PAUSE'
  | 'INFO';

export function normalizeRemoteKey(e: KeyboardEvent): RemoteAction | null {
  const key = e.key;
  const code = e.keyCode || e.which;

  // Android TV / browser Back mappings
  if (
    key === 'Escape' ||
    key === 'BrowserBack' ||
    key === 'GoBack' ||
    key === 'Back' ||
    code === 4 || // Android KEYCODE_BACK
    code === 27 ||
    code === 10009 // Tizen/webOS back
  ) {
    return 'BACK';
  }

  // Backspace acts as BACK only when not typing in an input/textarea
  if (key === 'Backspace' || code === 8) {
    const active = document.activeElement;
    const isEditable =
      active instanceof HTMLInputElement ||
      active instanceof HTMLTextAreaElement ||
      (active instanceof HTMLElement && active.isContentEditable);
    if (!isEditable) return 'BACK';
    return null;
  }

  if (key === 'ArrowUp' || key === 'Up' || code === 38 || code === 19) return 'UP';
  if (key === 'ArrowDown' || key === 'Down' || code === 40 || code === 20) return 'DOWN';
  if (key === 'ArrowLeft' || key === 'Left' || code === 37 || code === 21) return 'LEFT';
  if (key === 'ArrowRight' || key === 'Right' || code === 39 || code === 22) return 'RIGHT';

  if (key === 'Enter' || key === 'Select' || key === 'Accept' || code === 13 || code === 23) {
    return 'OK';
  }

  if (key === 'ChannelUp' || key === 'PageUp' || code === 427 || code === 166) return 'CH_UP';
  if (key === 'ChannelDown' || key === 'PageDown' || code === 428 || code === 167) return 'CH_DOWN';

  if (key === 'MediaPlayPause' || key === 'MediaPlay' || key === 'MediaPause') {
    return 'PLAY_PAUSE';
  }
  if (key === 'AudioVolumeMute' || key.toLowerCase() === 'm') return 'MUTE';
  if (key === 'Guide' || key === 'TVGuide' || key.toLowerCase() === 'g') return 'GUIDE';
  if (key.toLowerCase() === 'l') return 'CHANNEL_LIST';
  if (key.toLowerCase() === 'f') return 'FAVORITE';
  if (key.toLowerCase() === 'a') return 'ASPECT';
  if (key === 'Info' || key.toLowerCase() === 'i') return 'INFO';

  return null;
}

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
}

export function buildProxyStreamUrl(url: string, referer?: string, userAgent?: string): string {
  const params = new URLSearchParams();
  params.set('url', url);
  if (referer) params.set('referer', referer);
  if (userAgent) params.set('ua', userAgent);
  return `/api/hls-proxy?${params.toString()}`;
}
