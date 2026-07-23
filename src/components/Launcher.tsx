import { BrandLogo } from './BrandLogo';
import { SparklesIcon } from './Icons';

export function Launcher({
  label,
  onClick,
  showBranding = true,
}: {
  label: string;
  onClick: () => void;
  showBranding?: boolean;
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
          <BrandLogo variant='mark' className='akilio-launcher-logo' />
        ) : (
          <SparklesIcon className='akilio-launcher-logo' />
        )}
      </span>
      <strong>{label}</strong>
    </button>
  );
}
