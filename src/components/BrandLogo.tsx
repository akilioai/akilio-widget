import React from 'react';
import AkilioMark from '../logos/AkilioMark';
import AkilioWordmark from '../logos/AkilioWordmark';

interface BrandLogoProps {
  variant?: 'mark' | 'wordmark';
  className?: string;
  style?: React.CSSProperties;
  primaryColor?: string;
  secondaryColor?: string;
}

export function BrandLogo({
  variant = 'mark',
  className,
  style,
  primaryColor,
  secondaryColor,
}: BrandLogoProps) {
  const wordmark = variant === 'wordmark';
  return wordmark ? (
    <AkilioWordmark
      className={className}
      style={style}
      primaryColor={primaryColor}
      secondaryColor={secondaryColor}
    />
  ) : (
    <AkilioMark
      className={className}
      style={style}
      primaryColor={primaryColor}
    />
  );
}
