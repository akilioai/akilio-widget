import React from 'react';
import AkilioMark from '../logos/AkilioMark';
import AkilioWordmark from '../logos/AkilioWordmark';

interface BrandLogoProps {
  variant?: 'mark' | 'wordmark';
  className?: string;
  style?: React.CSSProperties;
}

export function BrandLogo({
  variant = 'mark',
  className,
  style,
}: BrandLogoProps) {
  const wordmark = variant === 'wordmark';
  return wordmark ? (
    <AkilioWordmark className={className} style={style} />
  ) : (
    <AkilioMark className={className} style={style} />
  );
}
