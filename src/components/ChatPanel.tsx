import clsx from 'clsx';
import {
  FormEvent,
  forwardRef,
  KeyboardEvent,
  memo,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import type { AkilioResolvedCopy } from '../lib/copy';
import AkilioMark from '../logos/AkilioMark';
import type {
  AkilioChatMessage,
  AkilioChatResponse,
  AkilioFeedbackRating,
  AkilioProduct,
  AkilioProductVariant,
} from '../types';
import { BrandLogo } from './BrandLogo';
import {
  CloseIcon,
  MoonIcon,
  SendIcon,
  SparklesIcon,
  SunIcon,
  TrashIcon,
} from './Icons';
import { MessageBubble } from './MessageBubble';

interface ChatPanelProps {
  open: boolean;
  isDesktop: boolean;
  inline: boolean;
  colorMode: 'light' | 'dark';
  allowColorModeToggle: boolean;
  widgetAvailable: boolean;
  showBranding: boolean;
  showPoweredBy: boolean;
  copy: AkilioResolvedCopy;
  locale: string;
  messages: AkilioChatMessage[];
  streamingMessage?: AkilioChatMessage | null;
  loading: boolean;
  loadingLabel?: string;
  consentDecision: 'pending' | 'accepted' | 'rejected';
  consentGranted: boolean;
  requireConsent: boolean;
  privacyNotice: string;
  privacyNoticeUrl?: string;
  onConsentDecision: (decision: 'pending' | 'accepted' | 'rejected') => void;
  onClose: () => void;
  onToggleColorMode: () => void;
  onClear: () => void;
  onSubmit: (query: string) => Promise<AkilioChatResponse>;
  onDraftChange?: (draft: string, manual: boolean) => void;
  onFeedback: (
    message: AkilioChatMessage,
    rating: AkilioFeedbackRating
  ) => void;
  onSuggestion: (suggestion: string) => void;
  onProductClick: (
    message: AkilioChatMessage,
    product: AkilioProduct,
    variant?: AkilioProductVariant
  ) => void;
}

export interface ChatPanelHandle {
  getDraft(): string;
  setDraft(
    text: string,
    options?: { focus?: boolean; clearExisting?: boolean }
  ): void;
  clearDraft(): void;
  focusDraft(): void;
  submitDraft(): Promise<AkilioChatResponse>;
}

interface ComposerHandle {
  getDraft(): string;
  setDraft(
    text: string,
    options?: { focus?: boolean; clearExisting?: boolean }
  ): void;
  clearDraft(): void;
  focus(): void;
  submit(): Promise<AkilioChatResponse>;
}

interface ComposerProps {
  loading: boolean;
  disabled: boolean;
  copy: AkilioResolvedCopy;
  onSubmit: (query: string) => Promise<AkilioChatResponse>;
  onReviewConsent?: () => void;
  onDraftChange?: (draft: string, manual: boolean) => void;
  disabledMessage?: string;
  showPoweredBy?: boolean;
}

const MessageList = memo(function MessageList({
  messages,
  copy,
  locale,
  onFeedback,
  onProductClick,
  onSuggestion,
}: Pick<
  ChatPanelProps,
  | 'messages'
  | 'copy'
  | 'locale'
  | 'onFeedback'
  | 'onProductClick'
  | 'onSuggestion'
>) {
  return (
    <>
      {messages.map((message) => (
        <MessageBubble
          key={message.id}
          message={message}
          copy={copy}
          locale={locale}
          onFeedback={onFeedback}
          onProductClick={onProductClick}
          onSuggestion={onSuggestion}
        />
      ))}
    </>
  );
});

const Composer = forwardRef<ComposerHandle, ComposerProps>(function Composer(
  {
    loading,
    disabled,
    copy,
    onSubmit,
    onReviewConsent,
    onDraftChange,
    disabledMessage,
    showPoweredBy,
  },
  ref
) {
  const [query, setQuery] = useState('');
  const queryRef = useRef('');
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useLayoutEffect(() => {
    const textarea = inputRef.current;
    if (!textarea) return;
    textarea.style.height = 'auto';
    const height = Math.max(48, Math.min(textarea.scrollHeight, 148));
    textarea.style.height = `${height}px`;
    textarea.style.overflowY = textarea.scrollHeight > 148 ? 'auto' : 'hidden';
  }, [query]);

  const submitDraft = async (): Promise<AkilioChatResponse> => {
    const trimmed = queryRef.current.trim();
    if (!trimmed) throw new Error('EMPTY_DRAFT');
    if (loading) throw new Error('BUSY');
    if (disabled) throw new Error('INVALID_QUESTION');
    setQuery('');
    queryRef.current = '';
    onDraftChange?.('', false);
    return onSubmit(trimmed);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void submitDraft().catch(() => undefined);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      submit(event as unknown as FormEvent);
    }
  };

  useImperativeHandle(
    ref,
    () => ({
      getDraft: () => queryRef.current,
      setDraft: (text, options) => {
        const next =
          options?.clearExisting === false
            ? `${queryRef.current}${text}`
            : text;
        queryRef.current = next;
        setQuery(next);
        onDraftChange?.(next, false);
        if (options?.focus)
          window.setTimeout(() => inputRef.current?.focus(), 0);
      },
      clearDraft: () => {
        queryRef.current = '';
        setQuery('');
        onDraftChange?.('', false);
      },
      focus: () => inputRef.current?.focus(),
      submit: submitDraft,
    }),
    [onDraftChange, onSubmit, query, loading, disabled]
  );

  return (
    <form onSubmit={submit} className='akilio-composer'>
      <div className='akilio-composer-box'>
        <textarea
          ref={inputRef}
          value={query}
          rows={2}
          onChange={(event) => {
            queryRef.current = event.target.value;
            setQuery(event.target.value);
            onDraftChange?.(event.target.value, true);
          }}
          onKeyDown={onKeyDown}
          placeholder={copy.placeholder}
          aria-label={copy.placeholder}
          disabled={disabled}
        />
        <div className='akilio-composer-footer'>
          <span>
            {disabled ? disabledMessage || copy.privacyRequired : copy.helper}
            {disabled && onReviewConsent && (
              <>
                {' '}
                <button
                  type='button'
                  className='akilio-privacy-review'
                  onClick={onReviewConsent}
                >
                  {copy.privacyReview}
                </button>
              </>
            )}
          </span>
          <button type='submit' disabled={loading || disabled || !query.trim()}>
            {loading ? copy.loading : copy.submit}
            <SendIcon />
          </button>
        </div>
      </div>
      {showPoweredBy && (
        <div className={'akilio-powered-by'}>
          {copy.poweredBy}{' '}
          <a href={'https://akilio-ai.com'}>
            Akilio
          </a>. {copy.aiContentWarning}
        </div>
      )}
    </form>
  );
});

function StreamActivity({
  copy,
  label,
}: {
  copy: AkilioResolvedCopy;
  label?: string;
}) {
  return (
    <div
      className='akilio-message-row akilio-message-row--assistant akilio-stream-activity'
      role='status'
      aria-live='polite'
      aria-atomic='true'
    >
      <span className='akilio-stream-activity-icon' aria-hidden='true'>
        <AkilioMark style={{ width: '20px', height: '20px' }} />
      </span>
      <div className='akilio-stream-activity-content'>
        <span key={label} className='akilio-stream-activity-label'>
          {label || copy.loading}
        </span>
        <span className='akilio-stream-activity-pulse' aria-hidden='true' />
      </div>
    </div>
  );
}

function EmptyState({
  copy,
  onSuggestion,
  widgetAvailable,
  showBranding,
}: {
  copy: AkilioResolvedCopy;
  onSuggestion: (suggestion: string) => void;
  widgetAvailable: boolean;
  showBranding: boolean;
}) {
  return (
    <div className='akilio-empty'>
      <div className='akilio-empty-icon'>
        {showBranding ? <BrandLogo variant='mark' /> : <SparklesIcon />}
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

export const ChatPanel = forwardRef<ChatPanelHandle, ChatPanelProps>(
  function ChatPanel(props, ref) {
    const {
      open,
      isDesktop,
      inline,
      colorMode,
      allowColorModeToggle,
      widgetAvailable,
      showBranding,
      showPoweredBy,
      copy,
      locale,
      messages,
      streamingMessage,
      loading,
      loadingLabel,
      consentDecision,
      consentGranted,
      requireConsent,
      privacyNotice,
      privacyNoticeUrl,
      onConsentDecision,
      onClose,
      onToggleColorMode,
      onClear,
      onSubmit,
      onDraftChange,
      onFeedback,
      onProductClick,
      onSuggestion,
    } = props;
    const scrollRef = useRef<HTMLDivElement | null>(null);
    const composerRef = useRef<ComposerHandle | null>(null);

    useImperativeHandle(
      ref,
      () => ({
        getDraft: () => composerRef.current?.getDraft() || '',
        setDraft: (text, options) =>
          composerRef.current?.setDraft(text, options),
        clearDraft: () => composerRef.current?.clearDraft(),
        focusDraft: () => composerRef.current?.focus(),
        submitDraft: () => {
          if (!composerRef.current)
            return Promise.reject(new Error('NOT_READY'));
          return composerRef.current.submit();
        },
      }),
      []
    );

    useEffect(() => {
      if (!open) return;
      scrollRef.current?.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: messages.length > 1 ? 'auto' : 'smooth',
      });
    }, [messages.length, streamingMessage?.content, loading, open]);

    return (
      <aside
        className={clsx(
          'akilio-panel',
          isDesktop && 'akilio-panel--desktop',
          inline && 'akilio-panel--inline',
          open && 'akilio-panel--open'
        )}
        aria-hidden={!open}
        aria-label={copy.title}
      >
        <div className='akilio-panel-glow' />
        <header className='akilio-panel-header'>
          {showBranding && (
            <div className='akilio-logo'>
              <BrandLogo variant={'mark'} style={{ width: 40, height: 40 }} />
            </div>
          )}
          <div className='akilio-header-content'>
            <div className='akilio-header-topline'>
              <div className='akilio-header-title'>
                <h2>{copy.title}</h2>
                {/*<span*/}
                {/*  className={clsx(*/}
                {/*    'akilio-online',*/}
                {/*    !widgetAvailable && 'akilio-online--unavailable'*/}
                {/*  )}*/}
                {/*>*/}
                {/*  <i />*/}
                {/*  {widgetAvailable ? copy.online : copy.widgetUnavailable}*/}
                {/*</span>*/}
              </div>
              <div className='akilio-header-actions'>
                {allowColorModeToggle && (
                  <button
                    type='button'
                    onClick={onToggleColorMode}
                    title={
                      colorMode === 'dark'
                        ? copy.switchToLightMode
                        : copy.switchToDarkMode
                    }
                    aria-label={
                      colorMode === 'dark'
                        ? copy.switchToLightMode
                        : copy.switchToDarkMode
                    }
                  >
                    {colorMode === 'dark' ? <SunIcon /> : <MoonIcon />}
                  </button>
                )}
                <button
                  type='button'
                  onClick={onClear}
                  title={copy.clearHistory}
                  aria-label={copy.clearHistory}
                >
                  <TrashIcon />
                </button>
                {!inline && (
                  <button
                    type='button'
                    onClick={onClose}
                    title={copy.close}
                    aria-label={copy.close}
                  >
                    <CloseIcon />
                  </button>
                )}
              </div>
            </div>
            <p className='akilio-header-description'>{copy.description}</p>
          </div>
        </header>

        <div
          ref={scrollRef}
          className='akilio-thread'
          aria-live='polite'
          aria-relevant='additions'
        >
          {messages.length === 0 && !loading ? (
            <EmptyState
              copy={copy}
              onSuggestion={onSubmit}
              widgetAvailable={widgetAvailable}
              showBranding={showBranding}
            />
          ) : (
            <MessageList
              messages={messages}
              copy={copy}
              locale={locale}
              onFeedback={onFeedback}
              onProductClick={onProductClick}
              onSuggestion={onSuggestion}
            />
          )}
          {streamingMessage && (
            <MessageBubble
              message={streamingMessage}
              copy={copy}
              locale={locale}
              onFeedback={onFeedback}
              onProductClick={onProductClick}
              onSuggestion={onSuggestion}
            />
          )}
          {loading && !streamingMessage && (
            <StreamActivity copy={copy} label={loadingLabel} />
          )}
        </div>

        {(privacyNotice || requireConsent) && consentDecision === 'pending' && (
          <section className='akilio-privacy' aria-label={copy.privacyTitle}>
            <div>
              <strong>{copy.privacyTitle}</strong>
              <p>
                {privacyNotice || copy.privacyDefaultNotice}{' '}
                {privacyNoticeUrl && (
                  <a href={privacyNoticeUrl} target='_blank' rel='noreferrer'>
                    {copy.privacyTitle}
                  </a>
                )}
              </p>
              {requireConsent && (
                <p className='akilio-privacy-consent-copy'>
                  {copy.privacyAccept}
                </p>
              )}
            </div>
            <div className='akilio-privacy-actions'>
              <button
                type='button'
                className='akilio-privacy-decline'
                onClick={() => onConsentDecision('rejected')}
              >
                {copy.privacyDecline}
              </button>
              <button
                type='button'
                className='akilio-privacy-accept'
                onClick={() => onConsentDecision('accepted')}
              >
                {copy.privacyAcceptAction}
              </button>
            </div>
          </section>
        )}
        <Composer
          ref={composerRef}
          loading={loading}
          disabled={!widgetAvailable || (requireConsent && !consentGranted)}
          disabledMessage={
            !widgetAvailable ? copy.widgetUnavailable : copy.privacyRequired
          }
          showPoweredBy={showPoweredBy}
          copy={copy}
          onSubmit={onSubmit}
          onDraftChange={onDraftChange}
          onReviewConsent={
            requireConsent && consentDecision === 'rejected'
              ? () => onConsentDecision('pending')
              : undefined
          }
        />
      </aside>
    );
  }
);
