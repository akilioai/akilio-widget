import React, { createContext, useContext, useState } from 'react';
import AkilioMark from '../logos/AkilioMark';
import AkilioWordmark from '../logos/AkilioWordmark';
import { SparklesIcon } from './Icons';

export const BrandingContext = createContext<{
  logoUrl?: string;
  name?: string;
}>({});

export function safeLogoUrl(value?: string): string | undefined {
  if (!value?.trim()) return undefined;
  try {
    const url = new URL(
      value,
      typeof document === 'undefined'
        ? 'https://widget.invalid/'
        : document.baseURI
    );
    return ['http:', 'https:'].includes(url.protocol) ? url.href : undefined;
  } catch {
    return undefined;
  }
}

interface BrandLogoProps {
  showAkilio?: boolean;
  variant?: 'mark' | 'wordmark';
  className?: string;
  style?: React.CSSProperties;
  primaryColor?: string;
  secondaryColor?: string;
}

export function BrandLogo({
  showAkilio = true,
  variant = 'mark',
  className,
  style,
  primaryColor,
  secondaryColor,
}: BrandLogoProps) {
  const branding = useContext(BrandingContext);
  const logoUrl = safeLogoUrl(branding.logoUrl);
  const [failedUrl, setFailedUrl] = useState<string>();
  if (logoUrl && logoUrl !== failedUrl)
    return (
      <img
        src={logoUrl}
        alt={branding.name || ''}
        className={['akilio-business-logo', className]
          .filter(Boolean)
          .join(' ')}
        style={{ width: 40, height: 40, objectFit: 'contain', ...style }}
        onError={() => setFailedUrl(logoUrl)}
      />
    );

  if (!showAkilio)
    return <SparklesIcon className={className || 'akilio-mini-icon'} style={style} />;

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
