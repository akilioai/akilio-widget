import markUrl from '../assets/akilio-mark.svg'
import wordmarkUrl from '../assets/akilio-wordmark.svg'

interface BrandLogoProps {
  variant?: 'mark' | 'wordmark'
  className?: string
}

export function BrandLogo({ variant = 'mark', className }: BrandLogoProps) {
  const wordmark = variant === 'wordmark'
  return (
    <img
      className={className}
      src={wordmark ? wordmarkUrl : markUrl}
      alt={wordmark ? 'Akilio' : ''}
      aria-hidden={wordmark ? undefined : true}
      draggable={false}
    />
  )
}
