import { BrandLogo } from './BrandLogo';

export function Launcher({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      id='akilio-launcher'
      type='button'
      className='akilio-launcher'
      onClick={onClick}
    >
      <span>
        <BrandLogo variant='mark' className='akilio-launcher-logo' />
      </span>
      <strong>{label}</strong>
    </button>
  );
}
