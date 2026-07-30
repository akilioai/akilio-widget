import { SparklesIcon } from './Icons';
import {BrandLogo} from "./BrandLogo";

interface LauncherCoachmarkProps {
  title: string;
  message: string;
  actionLabel: string;
  dismissLabel: string;
  onDismiss: () => void;
  onOpen: () => void;
  primaryColor?: string;
  showBranding?: boolean;
}

export function LauncherCoachmark({
  title,
  message,
  actionLabel,
  dismissLabel,
  onDismiss,
  onOpen,
  primaryColor,
  showBranding,
}: LauncherCoachmarkProps) {
  return (
    <section
      className='akilio-coachmark'
      role='status'
      aria-live='polite'
      aria-label={title}
    >
      <button
        type='button'
        className='akilio-coachmark-close'
        onClick={onDismiss}
        aria-label={dismissLabel}
      >
        <span aria-hidden='true'>×</span>
      </button>
      <div className='akilio-coachmark-icon' aria-hidden='true'>
        {showBranding ? (
          <BrandLogo
            variant='mark'
            primaryColor={primaryColor}
          />
        ) : (
          <SparklesIcon />
        )}
      </div>
      <div className='akilio-coachmark-content'>
        <strong>{title}</strong>
        <p>{message}</p>
        <button
          type='button'
          className='akilio-coachmark-action'
          onClick={onOpen}
        >
          {actionLabel}
        </button>
      </div>
    </section>
  );
}
