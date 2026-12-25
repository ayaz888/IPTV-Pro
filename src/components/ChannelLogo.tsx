import React, { useState } from 'react';
import { Channel } from '../types/iptv';

interface ChannelLogoProps {
  channel: Pick<Channel, 'name' | 'logo' | 'logoBg' | 'logoText'>;
  size?: 'sm' | 'md' | 'lg';
}

export const ChannelLogo: React.FC<ChannelLogoProps> = ({ channel, size = 'md' }) => {
  const [imgFailed, setImgFailed] = useState(false);

  const dims =
    size === 'sm'
      ? 'w-9 h-9 text-[10px]'
      : size === 'lg'
        ? 'w-14 h-14 text-[13px]'
        : 'w-11 h-11 text-[11px]';

  const bg = channel.logoBg || '#171717';
  const label = (channel.logoText || channel.name.slice(0, 4)).toUpperCase();

  if (channel.logo && !imgFailed) {
    return (
      <div
        className={`${dims} rounded-[4px] bg-[#171717] border border-[#292929] flex items-center justify-center overflow-hidden shrink-0`}
      >
        <img
          src={channel.logo}
          alt={channel.name}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain p-0.5"
        />
      </div>
    );
  }

  return (
    <div
      style={{ backgroundColor: bg }}
      className={`${dims} rounded-[4px] border border-white/10 flex items-center justify-center font-semibold tracking-tight text-white shrink-0 select-none`}
      aria-hidden="true"
    >
      <span className="truncate px-0.5">{label}</span>
    </div>
  );
};
