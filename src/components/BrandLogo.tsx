import AkilioMark from '../logos/AkilioMark';
import AkilioWordmark from '../logos/AkilioWordmark';

interface BrandLogoProps {
  variant?: 'mark' | 'wordmark';
  className?: string;
}

export function BrandLogo({ variant = 'mark', className }: BrandLogoProps) {
  const wordmark = variant === 'wordmark';
  return wordmark ? (
    <AkilioWordmark className={className} />
  ) : (
    <AkilioMark className={className} />
  );
}
