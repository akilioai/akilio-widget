import type { AkilioResolvedCopy } from '../lib/copy';
import { BrandLogo } from './BrandLogo';
import { SparklesIcon } from './Icons';

function EmptyState({
  copy,
  onSuggestion,
  widgetAvailable,
  showBranding,
  primaryColor,
}: {
  copy: AkilioResolvedCopy;
  onSuggestion: (suggestion: string) => void;
  widgetAvailable: boolean;
  showBranding: boolean;
  primaryColor?: string;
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
      </div>
    </div>
  );
}

export default EmptyState;
