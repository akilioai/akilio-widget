import { FormEvent, KeyboardEvent, useEffect, useRef } from 'react'
import clsx from 'clsx'
import type { EjibuChatMessage, EjibuFeedbackRating } from '../types'
import type { EjibuResolvedCopy } from '../lib/copy'
import { CloseIcon, SendIcon, SparklesIcon, TrashIcon } from './Icons'
import { MessageBubble } from './MessageBubble'

interface ChatPanelProps {
  open: boolean
  isDesktop: boolean
  copy: EjibuResolvedCopy
  messages: EjibuChatMessage[]
  query: string
  loading: boolean
  onClose: () => void
  onClear: () => void
  onQueryChange: (value: string) => void
  onSubmit: (event: FormEvent) => void
  onFeedback: (message: EjibuChatMessage, rating: EjibuFeedbackRating) => void
}

function ThinkingBubble({ copy }: { copy: EjibuResolvedCopy }) {
  return (
    <div className="ejibu-message-row ejibu-message-row--assistant">
      <div className="ejibu-bubble ejibu-bubble--thinking">
        <div className="ejibu-bubble-meta">
          <SparklesIcon className="ejibu-mini-icon" />
          <span>{copy.loading}</span>
        </div>
        <div className="ejibu-dots" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      </div>
    </div>
  )
}

function EmptyState({ copy, onSuggestion }: { copy: EjibuResolvedCopy; onSuggestion: (suggestion: string) => void }) {
  return (
    <div className="ejibu-empty">
      <div className="ejibu-empty-icon">
        <SparklesIcon />
      </div>
      <h3>{copy.title}</h3>
      <p>{copy.emptyState}</p>
      <div className="ejibu-suggestions">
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
    <aside className={clsx('ejibu-panel', isDesktop && 'ejibu-panel--desktop', open && 'ejibu-panel--open')} aria-hidden={!open}>
      <div className="ejibu-panel-glow" />
      <header className="ejibu-panel-header">
        <div className="ejibu-logo">
          <SparklesIcon />
        </div>
        <div className="ejibu-header-copy">
          <div className="ejibu-header-line">
            <h2>{copy.title}</h2>
            <span className="ejibu-online"><i />{copy.online}</span>
          </div>
          <p>{copy.description}</p>
        </div>
        <div className="ejibu-header-actions">
          <button type="button" onClick={onClear} title={copy.clearHistory} aria-label={copy.clearHistory}>
            <TrashIcon />
          </button>
          <button type="button" onClick={onClose} title={copy.close} aria-label={copy.close}>
            <CloseIcon />
          </button>
        </div>
      </header>

      <div ref={scrollRef} className="ejibu-thread">
        {messages.length === 0 && !loading ? (
          <EmptyState copy={copy} onSuggestion={onQueryChange} />
        ) : (
          messages.map((message) => <MessageBubble key={message.id} message={message} copy={copy} onFeedback={onFeedback} />)
        )}
        {loading && <ThinkingBubble copy={copy} />}
      </div>

      <form onSubmit={onSubmit} className="ejibu-composer">
        <div className="ejibu-composer-box">
          <textarea
            ref={inputRef}
            value={query}
            rows={2}
            onChange={(event) => onQueryChange(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={copy.placeholder}
          />
          <div className="ejibu-composer-footer">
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
