import React from 'react';

interface LogoIconProps {
  size?: number;
  className?: string;
}

/**
 * Cute, friendly, minimalist FamSync honey bee mascot icon.
 * Crisp scalable SVG that renders warmly in both light and dark modes.
 */
export const FamSyncLogoIcon: React.FC<LogoIconProps> = ({ size = 30, className = '' }) => {
  const gradId = React.useId();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      {/* Small rounded wings tucked behind */}
      <ellipse
        cx="20.5"
        cy="24"
        rx="10.5"
        ry="7.2"
        transform="rotate(-24 20.5 24)"
        fill="var(--surface)"
        fillOpacity="0.92"
        stroke="var(--accent)"
        strokeWidth="2.1"
      />
      <ellipse
        cx="43.5"
        cy="24"
        rx="10.5"
        ry="7.2"
        transform="rotate(24 43.5 24)"
        fill="var(--surface)"
        fillOpacity="0.92"
        stroke="var(--accent)"
        strokeWidth="2.1"
      />

      {/* Cute rounded antennae */}
      <path
        d="M26.5 17.5C25.2 12.2 22.8 10.6 21.2 11.2"
        stroke="#3D3222"
        strokeWidth="2.2"
        strokeLinecap="round"
        className="dark:stroke-[#B9A785]"
      />
      <circle cx="20.8" cy="11.4" r="2.2" fill="var(--accent)" />
      <path
        d="M37.5 17.5C38.8 12.2 41.2 10.6 42.8 11.2"
        stroke="#3D3222"
        strokeWidth="2.2"
        strokeLinecap="round"
        className="dark:stroke-[#B9A785]"
      />
      <circle cx="43.2" cy="11.4" r="2.2" fill="var(--accent)" />

      {/* Plump rounded honey bee body */}
      <ellipse
        cx="32"
        cy="36.5"
        rx="18.5"
        ry="18"
        fill={`url(#${gradId})`}
        stroke="#3D3222"
        strokeWidth="2.1"
      />

      {/* Soft sunlit crown highlight */}
      <ellipse cx="32" cy="25.5" rx="9.5" ry="4.4" fill="#FFF4C9" opacity="0.55" />

      {/* Friendly dark brown stripes */}
      <path d="M15.2 40.5C21 43 43 43 48.8 40.5" stroke="#3D3222" strokeWidth="4.8" strokeLinecap="round" />
      <path d="M19 47.6C24.2 49.4 39.8 49.4 45 47.6" stroke="#3D3222" strokeWidth="4.3" strokeLinecap="round" />

      {/* Two cute clearly visible eyes with sparkle */}
      <circle cx="25.5" cy="30.5" r="2.8" fill="#29271F" />
      <circle cx="26.5" cy="29.4" r="1" fill="#FFFFFF" />
      <circle cx="38.5" cy="30.5" r="2.8" fill="#29271F" />
      <circle cx="39.5" cy="29.4" r="1" fill="#FFFFFF" />

      {/* Soft warm cheeks */}
      <ellipse cx="20.4" cy="34.2" rx="2.9" ry="1.6" fill="#E38E6B" opacity="0.45" />
      <ellipse cx="43.6" cy="34.2" rx="2.9" ry="1.6" fill="#E38E6B" opacity="0.45" />

      {/* Tiny welcoming smile */}
      <path
        d="M28.6 34.4C30.3 36.6 33.7 36.6 35.4 34.4"
        stroke="#29271F"
        strokeWidth="2.1"
        strokeLinecap="round"
      />

      <defs>
        <radialGradient
          id={gradId}
          cx="0"
          cy="0"
          r="1"
          gradientUnits="userSpaceOnUse"
          gradientTransform="translate(27 24) rotate(65) scale(34)"
        >
          <stop stopColor="#FCE69E" />
          <stop offset="0.52" stopColor="#F0C85E" />
          <stop offset="1" stopColor="#DDAF43" />
        </radialGradient>
      </defs>
    </svg>
  );
};

interface FamSyncLogoProps {
  iconSize?: number;
  tagline?: string;
  compact?: boolean;
  stacked?: boolean;
  className?: string;
}

/**
 * Full FamSync brand mark pairing the cute honey bee mascot with clean,
 * slightly rounded modern typography.
 */
export const FamSyncLogo: React.FC<FamSyncLogoProps> = ({
  iconSize = 32,
  tagline,
  compact = false,
  stacked = false,
  className = '',
}) => (
  <span
    className={`inline-flex ${
      stacked ? 'flex-col items-center text-center gap-2' : 'items-center gap-2.5 text-left'
    } ${className}`}
  >
    <FamSyncLogoIcon size={iconSize} />
    <span className="leading-none">
      <span
        className={`block font-semibold tracking-[-0.02em] text-ink ${
          stacked ? 'text-[26px]' : compact ? 'text-[14.5px]' : 'text-[16px]'
        }`}
      >
        Fam<span className="text-accent">Sync</span>
      </span>
      {tagline && (
        <span
          className={`block font-normal text-muted ${
            stacked ? 'text-[12px] mt-1' : 'text-[10.5px] mt-0.5 tracking-wide'
          }`}
        >
          {tagline}
        </span>
      )}
    </span>
  </span>
);
