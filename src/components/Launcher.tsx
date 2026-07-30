import { BrandLogo } from './BrandLogo';
import { SparklesIcon } from './Icons';

export function Launcher({
  label,
  onClick,
  showBranding = true,
  primaryColor,
}: {
  label: string;
  onClick: () => void;
  showBranding?: boolean;
  primaryColor?: string;
}) {
  return (
    <button
      id='akilio-launcher'
      type='button'
      className='akilio-launcher'
      onClick={onClick}
    >
      <span>
        {showBranding ? (
          <BrandLogo
            variant='mark'
            className='akilio-launcher-logo'
            primaryColor={primaryColor}
          />
        ) : (
          <SparklesIcon className='akilio-launcher-logo' />
        )}
      </span>
      <strong>{label}</strong>
    </button>
  );
}
