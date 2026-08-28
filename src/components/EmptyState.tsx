import type { AkilioResolvedCopy } from '../lib/copy';
import type { AkilioChatIntent } from '../types';
import { BrandLogo } from './BrandLogo';
import { SparklesIcon } from './Icons';

function EmptyState({
  copy,
  onSuggestion,
  widgetAvailable,
  showBranding,
  primaryColor,
  intentActions = [],
  onIntentAction,
}: {
  copy: AkilioResolvedCopy;
  onSuggestion: (suggestion: string) => void;
  widgetAvailable: boolean;
  showBranding: boolean;
  primaryColor?: string;
  intentActions?: Array<{ intent: AkilioChatIntent; label: string }>;
  onIntentAction: (intent: AkilioChatIntent, label: string) => void;
}) {
  return (
    <div className='akilio-empty'>
      <div className='akilio-empty-icon'>
        {showBranding ? (
          <BrandLogo variant='mark' primaryColor={primaryColor} />
        ) : (
          <SparklesIcon />
        )}
      </div>
      <h3>{copy.title}</h3>
      <p>{widgetAvailable ? copy.emptyState : copy.widgetUnavailable}</p>
      <div className='akilio-suggestions'>
        {widgetAvailable &&
          copy.suggestions.slice(0, 4).map((suggestion) => (
            <button
              key={suggestion}
              type='button'
              onClick={() => onSuggestion(suggestion)}
            >
              {suggestion}
            </button>
          ))}
        {widgetAvailable &&
          intentActions.map((action) => (
            <button
              key={action.intent}
              type='button'
              data-akilio-intent={action.intent}
              onClick={() => onIntentAction(action.intent, action.label)}
            >
              {action.label}
            </button>
          ))}
      </div>
    </div>
  );
}

export default EmptyState;
