import clsx from 'clsx';
import { memo } from 'react';
import type { AkilioResolvedCopy } from '../lib/copy';
import type {
  AkilioChatMessage,
  AkilioFeedbackRating,
  AkilioProduct,
  AkilioProductVariant,
  AkilioSource,
} from '../types';
import { SparklesIcon, ThumbsDownIcon, ThumbsUpIcon } from './Icons';
import { MarkdownAnswer } from './MarkdownAnswer';
import { ProductCards } from './ProductCards';
import AkilioMark from "../logos/AkilioMark";

function normalizeSources(sources?: AkilioSource[]): AkilioSource[] {
  return Array.isArray(sources)
    ? sources.filter((source) => source?.title || source?.url)
    : [];
}

function confidenceLabel(confidence: AkilioChatMessage['confidence']) {
  if (typeof confidence === 'number') return `${Math.round(confidence * 100)}%`;
  if (typeof confidence === 'string' && confidence.trim()) return confidence;
  return null;
}

interface MessageBubbleProps {
  message: AkilioChatMessage;
  copy: AkilioResolvedCopy;
  locale: string;
  onFeedback?: (
    message: AkilioChatMessage,
    rating: AkilioFeedbackRating
  ) => void;
  onSuggestion?: (suggestion: string) => void;
  onProductClick?: (
    message: AkilioChatMessage,
    product: AkilioProduct,
    variant?: AkilioProductVariant
  ) => void;
}

export const MessageBubble = memo(function MessageBubble({
  message,
  copy,
  locale,
  onFeedback,
  onProductClick,
  onSuggestion,
}: MessageBubbleProps) {
  const isUser = message.role === 'user';
  const sources = normalizeSources(message.sources);
  const confidence = confidenceLabel(message.confidence);

  return (
    <div
      className={clsx(
        'akilio-message-row',
        isUser ? 'akilio-message-row--user' : 'akilio-message-row--assistant'
      )}
    >
      <div
        className={clsx(
          'akilio-bubble',
          isUser && 'akilio-bubble--user',
          message.error && 'akilio-bubble--error'
        )}
      >
        {!isUser && !message.error && (
          <div className='akilio-bubble-meta'>
            <AkilioMark style={{ width: '20px', height: '20px' }} />
            {/*<SparklesIcon className='akilio-mini-icon' />*/}
            <span>{copy.title}</span>
            {/*{confidence && (*/}
            {/*  <span className='akilio-confidence'>{confidence}</span>*/}
            {/*)}*/}
          </div>
        )}

        <div className={clsx('akilio-answer', isUser && 'akilio-answer--user')}>
          {isUser ? (
            <p>{message.content}</p>
          ) : (
            <MarkdownAnswer content={message.content} />
          )}
        </div>

        {!isUser && message.commerce?.products?.length ? (
          <ProductCards
            commerce={message.commerce}
            copy={copy}
            locale={locale}
            onProductClick={(product, variant) =>
              onProductClick?.(message, product, variant)
            }
          />
        ) : null}

        {!isUser && !message.error && message.suggestions?.length ? (
          <div
            className='akilio-response-suggestions'
            aria-label='Suggested follow-up questions'
          >
            {message.suggestions.map((suggestion) => (
              <button
                key={suggestion}
                type='button'
                onClick={() => onSuggestion?.(suggestion)}
              >
                {suggestion}
              </button>
            ))}
          </div>
        ) : null}

        {!isUser && sources.length > 0 && (
          <details className='akilio-sources'>
            <summary>
              {copy.sources} · {sources.length}
            </summary>
            <div className='akilio-sources-list'>
              {sources.map((source, index) => (
                <div
                  key={`${source.url || source.title}-${index}`}
                  className='akilio-source-card'
                >
                  <strong>{source.title || 'Untitled source'}</strong>
                  {typeof source.section_path === 'string' && (
                    <span>{source.section_path}</span>
                  )}
                  {source.url && (
                    <a href={source.url} target='_blank' rel='noreferrer'>
                      {source.url}
                    </a>
                  )}
                </div>
              ))}
            </div>
          </details>
        )}

        {!isUser && !message.error && message.backendMessageId && (
          <div className='akilio-feedback'>
            <span>
              {message.feedback ? copy.feedbackThanks : copy.feedbackQuestion}
            </span>
            <button
              type='button'
              className={clsx(
                message.feedback === 'up' && 'akilio-feedback-active'
              )}
              onClick={() => onFeedback?.(message, 'up')}
              aria-label={copy.voteUp}
            >
              <ThumbsUpIcon />
            </button>
            <button
              type='button'
              className={clsx(
                message.feedback === 'down' && 'akilio-feedback-active'
              )}
              onClick={() => onFeedback?.(message, 'down')}
              aria-label={copy.voteDown}
            >
              <ThumbsDownIcon />
            </button>
          </div>
        )}
      </div>
    </div>
  );
});
