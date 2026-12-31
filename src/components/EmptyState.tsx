import type { AkilioResolvedCopy } from '../lib/copy';
import { BrandLogo } from './BrandLogo';

function EmptyState({
  copy,
  onSuggestion,
  widgetAvailable,
  showBranding,
  primaryColor,
  starterQuestions,
}: {
  copy: AkilioResolvedCopy;
  onSuggestion: (suggestion: string) => void;
  widgetAvailable: boolean;
  showBranding: boolean;
  primaryColor?: string;
  /** Resolved prompts from host configuration, public configuration, or locale defaults. */
  starterQuestions?: string[];
}) {
  const suggestions = Array.isArray(starterQuestions)
    ? starterQuestions
    : copy.suggestions;

  return (
    <div className='akilio-empty'>
      <div className='akilio-empty-icon'>
        <BrandLogo
          showAkilio={showBranding}
          variant='mark'
          primaryColor={primaryColor}
        />
      </div>
      <h3>{copy.title}</h3>
      <p>{widgetAvailable ? copy.emptyState : copy.widgetUnavailable}</p>
      <div
        className='akilio-suggestions'
        role='group'
        aria-label={copy.suggestedQuestions}
      >
        {widgetAvailable &&
          suggestions.slice(0, 4).map((suggestion) => (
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
