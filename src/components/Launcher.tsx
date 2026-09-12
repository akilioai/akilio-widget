import { BrandLogo } from './BrandLogo';

export function Launcher({
  label,
  onClick,
  showBranding = true,
  primaryColor,
  open,
  controlsId,
  experience = 'adaptive',
  expanded = false,
  answerReady = false,
  typing = false,
  accessibleLabel,
}: {
  label: string;
  onClick: () => void;
  showBranding?: boolean;
  primaryColor?: string;
  open?: boolean;
  controlsId?: string;
  experience?: 'adaptive' | 'static';
  expanded?: boolean;
  answerReady?: boolean;
  typing?: boolean;
  accessibleLabel?: string;
}) {
  return (
    <button
      id='akilio-launcher'
      type='button'
      className='akilio-launcher'
      onClick={onClick}
      aria-expanded={Boolean(open)}
      aria-controls={controlsId}
      aria-label={accessibleLabel || label}
      data-experience={experience}
      data-expanded={expanded ? 'true' : 'false'}
      data-answer-ready={answerReady ? 'true' : 'false'}
      data-typing={typing ? 'true' : 'false'}
    >
      <span>
        <BrandLogo
          showAkilio={showBranding}
          variant='mark'
          className='akilio-launcher-logo'
          primaryColor={primaryColor}
        />
      </span>
      <strong className='akilio-launcher-label' aria-hidden='true'>
        {label}
      </strong>
    </button>
  );
}
