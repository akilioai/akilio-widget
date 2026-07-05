import clsx from 'clsx'
import type { EjibuChatMessage, EjibuFeedbackRating, EjibuSource } from '../types'
import type { EjibuResolvedCopy } from '../lib/copy'
import { MarkdownAnswer } from './MarkdownAnswer'
import { SparklesIcon, ThumbsDownIcon, ThumbsUpIcon } from './Icons'

function normalizeSources(sources?: EjibuSource[]): EjibuSource[] {
  return Array.isArray(sources) ? sources.filter((source) => source?.title || source?.url) : []
}

function confidenceLabel(confidence: EjibuChatMessage['confidence']) {
  if (typeof confidence === 'number') return `${Math.round(confidence * 100)}%`
  if (typeof confidence === 'string' && confidence.trim()) return confidence
  return null
}

interface MessageBubbleProps {
  message: EjibuChatMessage
  copy: EjibuResolvedCopy
  onFeedback?: (message: EjibuChatMessage, rating: EjibuFeedbackRating) => void
}

export function MessageBubble({ message, copy, onFeedback }: MessageBubbleProps) {
  const isUser = message.role === 'user'
  const sources = normalizeSources(message.sources)
  const confidence = confidenceLabel(message.confidence)

  return (
    <div className={clsx('ejibu-message-row', isUser ? 'ejibu-message-row--user' : 'ejibu-message-row--assistant')}>
      <div className={clsx('ejibu-bubble', isUser && 'ejibu-bubble--user', message.error && 'ejibu-bubble--error')}>
        {!isUser && !message.error && (
          <div className="ejibu-bubble-meta">
            <SparklesIcon className="ejibu-mini-icon" />
            <span>{copy.online}</span>
            {confidence && <span className="ejibu-confidence">{confidence}</span>}
          </div>
        )}

        <div className={clsx('ejibu-answer', isUser && 'ejibu-answer--user')}>
          {isUser ? <p>{message.content}</p> : <MarkdownAnswer content={message.content} />}
        </div>

        {!isUser && sources.length > 0 && (
          <details className="ejibu-sources">
            <summary>
              {copy.sources} · {sources.length}
            </summary>
            <div className="ejibu-sources-list">
              {sources.map((source, index) => (
                <div key={`${source.url || source.title}-${index}`} className="ejibu-source-card">
                  <strong>{source.title || 'Untitled source'}</strong>
                  {typeof source.section_path === 'string' && <span>{source.section_path}</span>}
                  {source.url && (
                    <a href={source.url} target="_blank" rel="noreferrer">
                      {source.url}
                    </a>
                  )}
                </div>
              ))}
            </div>
          </details>
        )}

        {!isUser && !message.error && message.backendMessageId && (
          <div className="ejibu-feedback">
            <span>{message.feedback ? copy.feedbackThanks : copy.feedbackQuestion}</span>
            <button
              type="button"
              className={clsx(message.feedback === 'up' && 'ejibu-feedback-active')}
              onClick={() => onFeedback?.(message, 'up')}
              aria-label={copy.voteUp}
            >
              <ThumbsUpIcon />
            </button>
            <button
              type="button"
              className={clsx(message.feedback === 'down' && 'ejibu-feedback-active')}
              onClick={() => onFeedback?.(message, 'down')}
              aria-label={copy.voteDown}
            >
              <ThumbsDownIcon />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
