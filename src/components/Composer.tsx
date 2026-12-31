import {
  FormEvent,
  forwardRef,
  KeyboardEvent,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { useLocalString } from '../hooks/storage';
import type { AkilioResolvedCopy } from '../lib/copy';
import type { AkilioChatIntent, AkilioChatResponse } from '../types';
import { SendIcon, SparklesIcon } from './Icons';
import { VoiceRecorder } from './VoiceRecorder';

export interface ComposerHandle {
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
  draftKey?: string;
  loading: boolean;
  disabled: boolean;
  copy: AkilioResolvedCopy;
  onSubmit: (query: string) => Promise<AkilioChatResponse>;
  onVoiceSubmit?: (audio: Blob, signal: AbortSignal) => Promise<void>;
  onReviewConsent?: () => void;
  onDraftChange?: (draft: string, manual: boolean) => void;
  disabledMessage?: string;
  showPoweredBy?: boolean;
  slug?: string;
  intentActions?: Array<{ intent: AkilioChatIntent; label: string }>;
  onIntentAction?: (intent: AkilioChatIntent, label: string) => void;
}

const Composer = forwardRef<ComposerHandle, ComposerProps>(function Composer(
  {
    draftKey,
    loading,
    disabled,
    copy,
    onSubmit,
    onVoiceSubmit,
    onReviewConsent,
    onDraftChange,
    disabledMessage,
    showPoweredBy,
    slug,
    intentActions = [],
    onIntentAction,
  },
  ref
) {
  const [query, setQuery] = useLocalString({
    enabled: !!draftKey,
    key: draftKey || 'akilio:ephemeral-draft',
  });
  const [voiceBusy, setVoiceBusy] = useState(false);
  const queryRef = useRef('');
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useLayoutEffect(() => {
    queryRef.current = query;
  }, [query]);
  useLayoutEffect(() => {
    const textarea = inputRef.current;
    if (!textarea) return;
    textarea.style.height = 'auto';
    const height = Math.max(48, Math.min(textarea.scrollHeight, 148));
    textarea.style.height = `${height}px`;
    textarea.style.overflowY = textarea.scrollHeight > 148 ? 'auto' : 'hidden';
  }, [query]);

  const submitDraft = async (): Promise<AkilioChatResponse> => {
    const draft = queryRef.current;
    const trimmed = draft.trim();
    if (!trimmed) throw new Error('EMPTY_DRAFT');
    if (loading || voiceBusy) throw new Error('BUSY');
    if (disabled) throw new Error('INVALID_QUESTION');

    queryRef.current = '';
    setQuery('');
    onDraftChange?.('', false);
    try {
      return await onSubmit(trimmed);
    } catch (error) {
      if (!queryRef.current) {
        queryRef.current = draft;
        setQuery(draft);
        onDraftChange?.(draft, false);
      }
      throw error;
    }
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
    [onDraftChange, onSubmit, query, loading, disabled, voiceBusy]
  );

  const textComposer = (
    <>
      <textarea
        ref={inputRef}
        value={query}
        rows={1}
        onChange={(event) => {
          queryRef.current = event.target.value;
          setQuery(event.target.value);
          onDraftChange?.(event.target.value, true);
        }}
        onKeyDown={onKeyDown}
        placeholder={copy.placeholder}
        aria-label={copy.placeholder}
        disabled={disabled}
        title={disabled ? disabledMessage || copy.privacyRequired : copy.helper}
      />
      <button
        type='submit'
        aria-label={copy.submit}
        disabled={loading || voiceBusy || disabled || !query.trim()}
        className='akilio-composer-submit'
        title={loading ? copy.loading : copy.submit}
      >
        <SendIcon />
      </button>
    </>
  );

  return (
    <form onSubmit={submit} className='akilio-composer'>
      {intentActions.length > 0 && (
        <div
          className='akilio-intent-actions'
          role='group'
          aria-label={copy.suggestedActions}
        >
          {intentActions.map((action) => (
            <button
              key={action.intent}
              type='button'
              className='akilio-intent-action'
              data-akilio-intent={action.intent}
              disabled={loading || disabled}
              onClick={() => onIntentAction?.(action.intent, action.label)}
            >
              <SparklesIcon />
              <span>{action.label}</span>
            </button>
          ))}
        </div>
      )}
      {onVoiceSubmit ? (
        <VoiceRecorder
          disabled={disabled || (loading && !voiceBusy)}
          copy={copy}
          onBusyChange={setVoiceBusy}
          onSubmit={async (audio, signal) => {
            if (loading) throw new Error('BUSY');
            await onVoiceSubmit(audio, signal);
          }}
        >
          {textComposer}
        </VoiceRecorder>
      ) : (
        <div className='akilio-composer-box'>{textComposer}</div>
      )}
      {disabled && (disabledMessage || onReviewConsent) && (
        <div className='akilio-composer-help' role='status'>
          {disabledMessage || copy.privacyRequired}
          {onReviewConsent && (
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
        </div>
      )}
      {showPoweredBy && (
        <div className={'akilio-powered-by'}>
          {copy.poweredBy}{' '}
          <a
            href={`https://akilio-ai.com?utm_medium=akilio_widget&utm_source=${slug}`}
            target='_blank'
            rel='noopener'
          >
            Akilio
          </a>
          . {copy.aiContentWarning}
        </div>
      )}
    </form>
  );
});

export default Composer;
