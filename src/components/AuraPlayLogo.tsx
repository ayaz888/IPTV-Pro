import React from 'react';

interface AuraPlayLogoProps {
  size?: number;
  showWordmark?: boolean;
  textClassName?: string;
}

export const AuraPlayLogo: React.FC<AuraPlayLogoProps> = ({
  size = 28,
  showWordmark = true,
  textClassName = 'text-[17px]',
}) => {
  return (
    <div className="flex items-center gap-3 select-none shrink-0">
      <svg
        width={size}
        height={size}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="auraBlue" x1="4" y1="4" x2="32" y2="32" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#26B2FF" />
            <stop offset="100%" stopColor="#0878F9" />
          </linearGradient>
          <linearGradient id="auraDepth" x1="6" y1="18" x2="28" y2="30" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0558BF" />
            <stop offset="100%" stopColor="#0878F9" />
          </linearGradient>
        </defs>
        <path
          d="M7 5.6C7 4.08 8.63 3.12 9.96 3.86L31.4 15.86C32.76 16.62 32.76 18.58 31.4 19.34L9.96 31.34C8.63 32.08 7 31.12 7 29.6V5.6Z"
          fill="url(#auraBlue)"
        />
        <path
          d="M7 18.8L22.5 17.6L9.96 31.34C8.63 32.08 7 31.12 7 29.6V18.8Z"
          fill="url(#auraDepth)"
          opacity="0.7"
        />
        <path d="M13 12.2L24.5 17.6L13 23V12.2Z" fill="#FFFFFF" opacity="0.95" />
      </svg>
      {showWordmark && (
        <span className={`${textClassName} font-semibold tracking-tight text-white whitespace-nowrap`}>
          AuraPlay IPTV
        </span>
      )}
    </div>
  );
};
