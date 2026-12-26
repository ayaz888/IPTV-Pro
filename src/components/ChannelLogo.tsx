import { useState } from 'react';
import { Tv } from 'lucide-react';

interface ChannelLogoProps {
  src?: string;
  name: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES = {
  sm: 'h-8 w-10 text-[11px]',
  md: 'h-10 w-14 text-xs',
  lg: 'h-14 w-20 text-sm',
};

function makeMonogram(name: string): string {
  const cleaned = name
    .replace(/\([^)]*\)/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .trim();
  if (!cleaned) return 'TV';
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length === 1) {
    return words[0].slice(0, 3).toUpperCase();
  }
  return (words[0][0] + words[1][0]).toUpperCase();
}

export function ChannelLogo({ src, name, size = 'md', className = '' }: ChannelLogoProps) {
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(src) && !failed;

  return (
    <div
      className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-[#31363F] bg-[#1E2228] text-[#F1F3F5] ${SIZE_CLASSES[size]} ${className}`}
    >
      {showImage ? (
        <img
          src={src}
          alt={name}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-contain p-1"
        />
      ) : (
        <div className="flex flex-col items-center justify-center gap-0.5 px-1 text-center">
          <Tv className={size === 'sm' ? 'h-3 w-3 text-[#64B5F6]' : 'h-3.5 w-3.5 text-[#64B5F6]'} />
          <span className="font-mono-tabular truncate text-[9px] font-semibold leading-none tracking-wide text-[#F1F3F5]">
            {makeMonogram(name)}
          </span>
        </div>
      )}
    </div>
  );
}
