import React from 'react';

export interface AkilioMarkProps {
  className?: string;
  primaryColor?: string;
  style?: React.CSSProperties;
}

function AkilioMark({
  className,
  primaryColor = '#0F766E',
  style,
}: AkilioMarkProps) {
  return (
    <svg
      className={className}
      style={style}
      xmlns='http://www.w3.org/2000/svg'
      viewBox='0 0 320 320'
      role='img'
      aria-labelledby='title desc'
    >
      <g
        fill='none'
        stroke={primaryColor}
        strokeWidth='34'
        strokeLinecap='round'
        strokeLinejoin='round'
      >
        <path d='M60 244 L132 88 Q142 66 160 66 Q178 66 188 88 L260 244' />
        <path d='M60 244 H108' />
      </g>
      <circle cx='160' cy='226' r='18' fill={primaryColor} />
    </svg>
  );
}

export default AkilioMark;
