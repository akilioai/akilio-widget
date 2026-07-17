import { FormEvent, KeyboardEvent, useEffect, useRef } from 'react'
import clsx from 'clsx'
import type { AkilioChatMessage, AkilioFeedbackRating } from '../types'
import type { AkilioResolvedCopy } from '../lib/copy'
import { CloseIcon, SendIcon, SparklesIcon, TrashIcon } from './Icons'
import { MessageBubble } from './MessageBubble'

interface ChatPanelProps {
  open: boolean
  isDesktop: boolean
  copy: AkilioResolvedCopy
  messages: AkilioChatMessage[]
  query: string
  loading: boolean
  onClose: () => void
  onClear: () => void
  onQueryChange: (value: string) => void
  onSubmit: (event: FormEvent) => void
  onFeedback: (message: AkilioChatMessage, rating: AkilioFeedbackRating) => void
}

function ThinkingBubble({ copy }: { copy: AkilioResolvedCopy }) {
  return (
    <div className="akilio-message-row akilio-message-row--assistant">
      <div className="akilio-bubble akilio-bubble--thinking">
        <div className="akilio-bubble-meta">
          <SparklesIcon className="akilio-mini-icon" />
          <span>{copy.loading}</span>
        </div>
        <div className="akilio-dots" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      </div>
    </div>
  )
}

function EmptyState({ copy, onSuggestion }: { copy: AkilioResolvedCopy; onSuggestion: (suggestion: string) => void }) {
  return (
    <div className="akilio-empty">
      <div className="akilio-empty-icon">
        <SparklesIcon />
      </div>
      <h3>{copy.title}</h3>
      <p>{copy.emptyState}</p>
      <div className="akilio-suggestions">
        {copy.suggestions.slice(0, 4).map((suggestion) => (
          <button key={suggestion} type="button" onClick={() => onSuggestion(suggestion)}>
            {suggestion}
          </button>
        ))}
      </div>
    </div>
  )
}

export function ChatPanel({
  open,
  isDesktop,
  copy,
  messages,
  query,
  loading,
  onClose,
  onClear,
  onQueryChange,
  onSubmit,
  onFeedback,
}: ChatPanelProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLTextAreaElement | null>(null)

  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => inputRef.current?.focus(), 150)
    return () => window.clearTimeout(timer)
  }, [open])

  useEffect(() => {
    if (!open) return
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, loading, open])

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      onSubmit(event as unknown as FormEvent)
    }
  }

  return (
    <aside className={clsx('akilio-panel', isDesktop && 'akilio-panel--desktop', open && 'akilio-panel--open')} aria-hidden={!open}>
      <div className="akilio-panel-glow" />
      <header className="akilio-panel-header">
        <div className="akilio-logo">
          <SparklesIcon />
        </div>
        <div className="akilio-header-copy">
          <div className="akilio-header-line">
            <h2>{copy.title}</h2>
            <span className="akilio-online"><i />{copy.online}</span>
          </div>
          <p>{copy.description}</p>
        </div>
        <div className="akilio-header-actions">
          <button type="button" onClick={onClear} title={copy.clearHistory} aria-label={copy.clearHistory}>
            <TrashIcon />
          </button>
          <button type="button" onClick={onClose} title={copy.close} aria-label={copy.close}>
            <CloseIcon />
          </button>
        </div>
      </header>

      <div ref={scrollRef} className="akilio-thread">
        {messages.length === 0 && !loading ? (
          <EmptyState copy={copy} onSuggestion={onQueryChange} />
        ) : (
          messages.map((message) => <MessageBubble key={message.id} message={message} copy={copy} onFeedback={onFeedback} />)
        )}
        {loading && <ThinkingBubble copy={copy} />}
      </div>

      <form onSubmit={onSubmit} className="akilio-composer">
        <div className="akilio-composer-box">
          <textarea
            ref={inputRef}
            value={query}
            rows={2}
            onChange={(event) => onQueryChange(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={copy.placeholder}
          />
          <div className="akilio-composer-footer">
            <span>{copy.helper}</span>
            <button type="submit" disabled={loading || !query.trim()}>
              {loading ? copy.loading : copy.submit}
              <SendIcon />
            </button>
          </div>
        </div>
      </form>
    </aside>
  )
}
