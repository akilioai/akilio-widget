import { BrandLogo } from './BrandLogo';
import { SparklesIcon } from './Icons';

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
}) {
  return (
    <button
      id='akilio-launcher'
      type='button'
      className='akilio-launcher'
      onClick={onClick}
      aria-expanded={Boolean(open)}
      aria-controls={controlsId}
      data-experience={experience}
      data-expanded={expanded ? 'true' : 'false'}
      data-answer-ready={answerReady ? 'true' : 'false'}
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
      <strong className='akilio-launcher-label'>{label}</strong>
    </button>
  );
}
