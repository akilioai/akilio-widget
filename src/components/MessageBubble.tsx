import clsx from 'clsx';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import type { AkilioResolvedCopy } from '../lib/copy';
import type {
  AkilioAgentTool,
  AkilioCart,
  AkilioChatMessage,
  AkilioCommercePublicAction,
  AkilioContactRequest,
  AkilioContactRequestCapability,
  AkilioContactRequestResponse,
  AkilioFeedbackRating,
  AkilioPreferredContactMethod,
  AkilioProactiveAction,
  AkilioProduct,
  AkilioProductVariant,
  AkilioSource,
} from '../types';
import { BrandLogo } from './BrandLogo';
import { ContactActions } from './ContactActions';
import { RecapIcon, ThumbsDownIcon, ThumbsUpIcon, UserIcon } from './Icons';
import { type AnswerCitations, MarkdownAnswer } from './MarkdownAnswer';
import { ProductCards } from './ProductCards';

function normalizeSources(sources?: AkilioSource[]): AkilioSource[] {
  return Array.isArray(sources)
    ? sources
        // Only cited sources are sent, so the position is not the number.
        .map((source, position) => ({
          ...source,
          index: source?.index ?? position + 1,
        }))
        .filter((source) => source.title || source.url)
    : [];
}

interface MessageBubbleProps {
  message: AkilioChatMessage;
  embedded?: boolean;
  groupedWithPrevious?: boolean;
  timestamp?: string;
  timestampTitle?: string;
  copy: AkilioResolvedCopy;
  locale: string;
  onFeedback?: (
    message: AkilioChatMessage,
    rating: AkilioFeedbackRating
  ) => void;
  onSuggestion?: (suggestion: string) => void;
  onProactiveAction?: (action: AkilioProactiveAction) => void;
  onProductClick?: (
    message: AkilioChatMessage,
    product: AkilioProduct,
    variant?: AkilioProductVariant
  ) => void;
  onCommerceAction?: (
    message: AkilioChatMessage,
    action: AkilioCommercePublicAction
  ) => Promise<void>;
  cart?: AkilioCart | null;
  showBranding?: boolean;
  primaryColor?: string;
  feedbackPending?: AkilioFeedbackRating;
  contactRequestCapability?: AkilioContactRequestCapability;
  onContactRequest?: (
    request: AkilioContactRequest,
    actionType: import('../types').AkilioCustomerActionType
  ) => Promise<AkilioContactRequestResponse>;
  onConfirmExternalOperation?: (
    message: AkilioChatMessage,
    tool: AkilioAgentTool
  ) => Promise<void>;
  onConfirmHumanRequest?: (
    message: AkilioChatMessage,
    tool: AkilioAgentTool,
    request: AkilioContactRequest
  ) => Promise<void>;
  onClarificationSubmit?: (
    message: AkilioChatMessage,
    values: Record<string, string>,
    submission: string
  ) => Promise<void>;
}

export const MessageBubble = memo(function MessageBubble({
  message,
  embedded,
  groupedWithPrevious,
  timestamp,
  timestampTitle,
  copy,
  locale,
  onFeedback,
  onProductClick,
  onCommerceAction,
  cart,
  onSuggestion,
  onProactiveAction,
  showBranding = true,
  primaryColor,
  feedbackPending,
  contactRequestCapability,
  onContactRequest,
  onConfirmExternalOperation,
  onConfirmHumanRequest,
  onClarificationSubmit,
}: MessageBubbleProps) {
  const isUser = message.role === 'user';
  const recap = message.proactiveActions?.find(
    (action) => action.type === 'summarize_conversation'
  );
  const externalTool =
    message.agentTool?.tool_id.startsWith('openapi.operation.') &&
    message.agentTool.requires_confirmation &&
    message.agentTool.confirmation_id
      ? message.agentTool
      : null;
  const [externalState, setExternalState] = useState<
    'pending' | 'sending' | 'done' | 'dismissed'
  >('pending');
  const [externalError, setExternalError] = useState(false);
  const sources = useMemo(
    () => normalizeSources(message.sources),
    [message.sources]
  );
  const citations = useMemo<AnswerCitations>(
    () =>
      new Map(
        sources.map((source, position) => [
          source.index as number,
          {
            position: position + 1,
            label: `${copy.sources} ${position + 1}: ${source.title || copy.untitledSource}`,
          },
        ])
      ),
    [copy, sources]
  );
  const sourcesRef = useRef<HTMLDetailsElement | null>(null);
  const showSource = (target: EventTarget) => {
    const position = (target as HTMLElement).closest<HTMLElement>(
      'button[data-source]'
    )?.dataset.source;
    const details = sourcesRef.current;
    if (!position || !details) return;
    details.open = true;
    const card = details.querySelectorAll<HTMLElement>('.akilio-source-card')[
      Number(position) - 1
    ];
    card?.focus({ preventScroll: true });
    card?.scrollIntoView?.({ block: 'nearest' });
  };
  const [confirmingHumanRequest, setConfirmingHumanRequest] = useState(false);
  const [humanRequestError, setHumanRequestError] = useState<string | null>(
    null
  );
  const [humanHandoffFormOpen, setHumanHandoffFormOpen] = useState(false);
  const [humanHandoffConsent, setHumanHandoffConsent] = useState(false);
  const humanRequestStorageKey = message.backendMessageId
    ? `akilio:human-request:${message.backendMessageId}:v1`
    : null;
  const [humanRequestState, setHumanRequestState] = useState<
    'pending' | 'dismissed' | 'confirmed'
  >(() => {
    if (!humanRequestStorageKey || typeof window === 'undefined')
      return 'pending';
    try {
      const stored = window.localStorage.getItem(humanRequestStorageKey);
      return stored === 'dismissed' || stored === 'confirmed'
        ? stored
        : 'pending';
    } catch {
      return 'pending';
    }
  });
  const humanRequestDismissed = humanRequestState === 'dismissed';
  const humanRequestConfirmed = humanRequestState === 'confirmed';

  useEffect(() => {
    if (!humanRequestStorageKey || humanRequestState === 'pending') return;
    try {
      window.localStorage.setItem(humanRequestStorageKey, humanRequestState);
    } catch {
      // The in-memory status still prevents duplicate actions for this visit.
    }
  }, [humanRequestState, humanRequestStorageKey]);
  const humanRequest =
    message.agentTool?.action === 'confirm_human_request'
      ? message.agentTool
      : null;
  const [clarificationValues, setClarificationValues] = useState<
    Record<string, string>
  >({});
  const clarificationStorageKey = message.backendMessageId
    ? `akilio:clarification:${message.backendMessageId}:v1`
    : null;
  const [clarificationSubmitted, setClarificationSubmitted] = useState(() => {
    if (!clarificationStorageKey || typeof window === 'undefined') return false;
    try {
      return (
        window.localStorage.getItem(clarificationStorageKey) === 'submitted'
      );
    } catch {
      return false;
    }
  });
  const [submittingClarification, setSubmittingClarification] = useState(false);
  const clarification = message.clarification;

  useEffect(() => {
    if (!clarificationStorageKey || !clarificationSubmitted) return;
    try {
      window.localStorage.setItem(clarificationStorageKey, 'submitted');
    } catch {
      // The completed state still applies for the current visit.
    }
  }, [clarificationStorageKey, clarificationSubmitted]);
  const formatClarificationSubmission = (values: Record<string, string>) => {
    if (!clarification) return '';
    if (!clarification.submission_template?.trim()) {
      return Object.entries(values)
        .map(([key, value]) => {
          const label =
            clarification.fields?.find((field) => field.key === key)?.label ||
            key;
          return `${label}: ${value}`;
        })
        .join('\n');
    }
    return Object.entries(values).reduce(
      (template, [key, value]) =>
        template.split(`{{${key}}}`).join(value).split(`{${key}}`).join(value),
      clarification.submission_template
    );
  };
  const submitClarification = async (values?: Record<string, string>) => {
    try {
      if (!clarification || !onClarificationSubmit) return;
      const submittedValues =
        values ||
        Object.fromEntries(
          (clarification.fields || [])
            .filter((field) => clarificationValues[field.key])
            .map((field) => [field.key, clarificationValues[field.key]])
        );
      if (!Object.keys(submittedValues).length) return;
      await onClarificationSubmit(
        message,
        submittedValues,
        formatClarificationSubmission(submittedValues)
      );
      setClarificationSubmitted(true);
    } catch {
      // Keep the entered values available so the customer can retry.
    } finally {
      setSubmittingClarification(false);
    }
  };

  return (
    <div
      data-akilio-message-id={message.id}
      className={clsx(
        'akilio-message-row',
        groupedWithPrevious && 'akilio-message-row--continuation',
        isUser ? 'akilio-message-row--user' : 'akilio-message-row--assistant'
      )}
    >
      <div
        className={clsx(
          embedded ? 'akilio-message-part' : 'akilio-bubble',
          !embedded && isUser && 'akilio-bubble--user',
          message.error && 'akilio-bubble--error'
        )}
      >
        {(isUser || message.error) && !groupedWithPrevious && (
          <span className='akilio-sr-only'>
            {isUser ? copy.you : copy.title}:{' '}
          </span>
        )}
        {!isUser && !message.error && !groupedWithPrevious && (
          <div className='akilio-bubble-meta'>
            {message.authorKind !== 'human' ? (
              <BrandLogo
                showAkilio={showBranding}
                style={{ width: '20px', height: '20px' }}
                primaryColor={primaryColor}
              />
            ) : (
              <UserIcon style={{ width: 20, height: 20 }} />
            )}
            <span>
              {message.authorKind === 'human'
                ? message.authorLabel || copy.nativeTeam
                : copy.title}
            </span>
            {/*{confidence && (*/}
            {/*  <span className='akilio-confidence'>{confidence}</span>*/}
            {/*)}*/}
          </div>
        )}

        {externalTool &&
          onConfirmExternalOperation &&
          externalState !== 'dismissed' && (
            <div
              className='akilio-human-confirmation'
              role='group'
              aria-label={copy.commerceActionConfirm}
            >
              <div className='akilio-human-confirmation-content' aria-live='polite'>
                {externalTool.question && <p>{externalTool.question}</p>}
                <p>
                  {locale.startsWith('fr')
                    ? 'Cette action nécessite votre accord.'
                    : 'This action requires your approval.'}
                </p>
                {externalState === 'done' ? (
                  <p>
                    {locale.startsWith('fr')
                      ? 'Confirmation envoyée.'
                      : 'Confirmation sent.'}
                  </p>
                ) : (
                  <>
                    {externalError && (
                      <p className='akilio-human-confirmation-error' role='alert'>
                        {locale.startsWith('fr')
                          ? 'Impossible de poursuivre. Réessayez.'
                          : 'Unable to continue. Please try again.'}
                      </p>
                    )}
                    <div className='akilio-human-confirmation-actions'>
                      <button
                        className='akilio-human-confirmation-confirm'
                        type='button'
                        disabled={
                          externalState === 'sending' ||
                          Boolean(
                            externalTool.expires_at &&
                            Date.parse(externalTool.expires_at) <= Date.now()
                          )
                        }
                        onClick={async () => {
                          setExternalState('sending');
                          setExternalError(false);
                          try {
                            await onConfirmExternalOperation(message, externalTool);
                            setExternalState('done');
                          } catch {
                            setExternalError(true);
                            setExternalState('pending');
                          }
                        }}
                      >
                        {copy.commerceActionConfirm}
                      </button>
                      <button
                        type='button'
                        disabled={externalState === 'sending'}
                        className='akilio-human-confirmation-cancel'
                        onClick={() => setExternalState('dismissed')}
                      >
                        {copy.commerceActionCancel}
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        {humanRequest && onConfirmHumanRequest && !humanRequestDismissed && (
          <section className='akilio-human-confirmation' aria-live='polite'>
            <div className='akilio-human-confirmation-content'>
              <strong>
                {humanRequestConfirmed
                  ? copy.humanRequestConfirm
                  : copy.humanRequestTitle}
              </strong>
              <p>
                {humanRequestConfirmed
                  ? copy.humanRequestSuccess
                  : copy.humanRequestDescription}
              </p>
              {!humanRequestConfirmed && (
                <p className='akilio-human-confirmation-consequences'>
                  {copy.humanRequestConsequences}
                </p>
              )}
              {humanRequestError && (
                <p className='akilio-human-confirmation-error' role='alert'>
                  {humanRequestError}
                </p>
              )}
              {!humanRequestConfirmed && !humanHandoffFormOpen && (
                <div className='akilio-human-confirmation-actions'>
                  <button
                    type='button'
                    className='akilio-human-confirmation-confirm'
                    disabled={confirmingHumanRequest}
                    onClick={() => {
                      setHumanRequestError(null);
                      setHumanHandoffFormOpen(true);
                    }}
                  >
                    {confirmingHumanRequest
                      ? copy.humanRequestSending
                      : copy.humanRequestConfirm}
                  </button>
                  <button
                    type='button'
                    className='akilio-human-confirmation-cancel'
                    disabled={confirmingHumanRequest}
                    onClick={() => setHumanRequestState('dismissed')}
                  >
                    {copy.humanRequestCancel}
                  </button>
                </div>
              )}
              {!humanRequestConfirmed && humanHandoffFormOpen && (
                <form
                  className='akilio-contact-form akilio-human-handoff-form'
                  onSubmit={(event) => {
                    event.preventDefault();
                    const data = new FormData(event.currentTarget);
                    setConfirmingHumanRequest(true);
                    setHumanRequestError(null);
                    onConfirmHumanRequest(message, humanRequest, {
                      conversation_id: message.conversationId || '',
                      source_message_id: message.backendMessageId || '',
                      name: String(data.get('name') || ''),
                      email: String(data.get('email') || ''),
                      phone: String(data.get('phone') || ''),
                      preferred_contact_method: String(
                        data.get('preferred_contact_method') || 'either'
                      ) as AkilioPreferredContactMethod,
                      preferred_contact_time: String(
                        data.get('preferred_contact_time') || ''
                      ),
                      message: String(data.get('message') || ''),
                      consent_given: humanHandoffConsent,
                      website: String(data.get('website') || ''),
                    })
                      .then(() => setHumanRequestState('confirmed'))
                      .catch(() =>
                        setHumanRequestError(copy.humanRequestFailed)
                      )
                      .finally(() => setConfirmingHumanRequest(false));
                  }}
                >
                  <label className='akilio-contact-field akilio-contact-name'>
                    <span>{copy.contactName}</span>
                    <input name='name' autoComplete='name' />
                  </label>
                  <label className='akilio-contact-field akilio-contact-email'>
                    <span>{copy.contactEmail}</span>
                    <input name='email' type='email' autoComplete='email' />
                  </label>
                  <label className='akilio-contact-field akilio-contact-phone'>
                    <span>{copy.contactPhone}</span>
                    <input name='phone' type='tel' autoComplete='tel' />
                  </label>
                  <label className='akilio-contact-field akilio-contact-method'>
                    <span>{copy.contactMethod}</span>
                    <select
                      name='preferred_contact_method'
                      defaultValue='either'
                    >
                      <option value='email'>{copy.contactMethodEmail}</option>
                      <option value='phone'>{copy.contactMethodPhone}</option>
                      <option value='either'>{copy.contactMethodEither}</option>
                    </select>
                  </label>
                  <label className='akilio-contact-field akilio-contact-time'>
                    <span>{copy.contactTime}</span>
                    <input name='preferred_contact_time' />
                  </label>
                  <label className='akilio-contact-field akilio-contact-message'>
                    <span>{copy.contactMessage}</span>
                    <textarea
                      name='message'
                      rows={3}
                      required
                      maxLength={4000}
                      defaultValue={
                        typeof humanRequest.payload?.question === 'string'
                          ? humanRequest.payload.question
                          : ''
                      }
                    />
                  </label>
                  <input
                    className='akilio-honeypot'
                    name='website'
                    tabIndex={-1}
                    autoComplete='off'
                    aria-hidden='true'
                  />
                  <label className='akilio-contact-consent'>
                    <input
                      type='checkbox'
                      checked={humanHandoffConsent}
                      onChange={(event) =>
                        setHumanHandoffConsent(event.target.checked)
                      }
                      required
                    />
                    <span>{copy.contactConsent}</span>
                  </label>
                  <button
                    type='submit'
                    className='akilio-contact-submit'
                    disabled={confirmingHumanRequest || !humanHandoffConsent}
                  >
                    {confirmingHumanRequest
                      ? copy.humanRequestSending
                      : copy.humanRequestConfirm}
                  </button>
                </form>
              )}
            </div>
          </section>
        )}

        <div
          className={clsx('akilio-answer', isUser && 'akilio-answer--user')}
          onClick={(event) => showSource(event.target)}
        >
          {isUser || message.authorKind === 'human' ? (
            <p style={{ whiteSpace: 'pre-wrap' }}>{message.content}</p>
          ) : (
            <MarkdownAnswer content={message.content} citations={citations} />
          )}
        </div>

        {!isUser &&
          !message.error &&
          clarification &&
          !clarificationSubmitted && (
            <section className='akilio-clarification-card'>
              <span className='akilio-clarification-badge'>
                {copy.clarificationNeeded}
              </span>
              {clarification.question && (
                <strong>{clarification.question}</strong>
              )}
              {clarification.fields?.map((field) => (
                <label key={field.key}>
                  <span>{field.label}</span>
                  {field.options?.length ? (
                    <select
                      required={field.required}
                      value={clarificationValues[field.key] || ''}
                      onChange={(event) =>
                        setClarificationValues((current) => ({
                          ...current,
                          [field.key]: event.target.value,
                        }))
                      }
                    >
                      <option value='' />
                      {field.options.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type={
                        field.type === 'tel' ||
                        field.type === 'email' ||
                        field.type === 'number'
                          ? field.type
                          : 'text'
                      }
                      required={field.required}
                      value={clarificationValues[field.key] || ''}
                      onChange={(event) =>
                        setClarificationValues((current) => ({
                          ...current,
                          [field.key]: event.target.value,
                        }))
                      }
                    />
                  )}
                </label>
              ))}
              {clarification.options?.length ? (
                <div className='akilio-clarification-options'>
                  {clarification.options.map((option) => (
                    <button
                      key={option.value}
                      type='button'
                      onClick={() => {
                        const key = clarification.missing_entities?.[0];
                        if (!key) return;
                        setSubmittingClarification(true);
                        void submitClarification({ [key]: option.value });
                      }}
                      disabled={
                        submittingClarification ||
                        !clarification.missing_entities?.[0]
                      }
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              ) : clarification.fields?.length ? (
                <button
                  type='button'
                  onClick={() => {
                    setSubmittingClarification(true);
                    void submitClarification();
                  }}
                  disabled={
                    (clarification.fields || []).some(
                      (field) =>
                        field.required && !clarificationValues[field.key]
                    ) || submittingClarification
                  }
                >
                  {copy.clarificationSubmit}
                </button>
              ) : null}
            </section>
          )}

        {!isUser && !message.error && (
          <ContactActions
            message={message}
            capability={contactRequestCapability}
            copy={copy}
            onSubmit={onContactRequest}
          />
        )}

        {!isUser && message.commerce ? (
          <>
            {message.commerce.products.length ||
            message.commerce.suggestedProducts?.length ||
            message.commerce.actions?.length ? (
              <ProductCards
                commerce={message.commerce}
                suggestedProducts={message.commerce.suggestedProducts}
                copy={copy}
                locale={locale}
                onProductClick={(product, variant) =>
                  onProductClick?.(message, product, variant)
                }
                onCommerceAction={(action) =>
                  onCommerceAction
                    ? onCommerceAction(message, action)
                    : Promise.resolve()
                }
                cart={cart}
              />
            ) : null}
          </>
        ) : null}

        {!isUser && !message.error && message.suggestions?.length ? (
          <div
            className='akilio-response-suggestions'
            role='group'
            aria-label={copy.suggestedQuestions}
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
          <details ref={sourcesRef} className='akilio-sources'>
            <summary>
              {copy.sources} · {sources.length}
            </summary>
            <div className='akilio-sources-list'>
              {sources.map((source, index) => (
                <div
                  key={`${source.url || source.title}-${index}`}
                  className='akilio-source-card'
                  tabIndex={-1}
                >
                  <strong>
                    {index + 1}. {source.title || copy.untitledSource}
                  </strong>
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

        {!isUser && !message.error && recap && onProactiveAction && (
          <button
            type='button'
            className='akilio-conversation-recap'
            onClick={() => onProactiveAction(recap)}
          >
            <RecapIcon />
            <span>{recap.label || copy.summarizeConversation}</span>
          </button>
        )}

        {!isUser &&
          message.authorKind !== 'human' &&
          !message.error &&
          message.backendMessageId && (
            <div
              className='akilio-feedback'
              aria-busy={feedbackPending ? 'true' : undefined}
            >
              <span>
                {feedbackPending
                  ? copy.feedbackSending
                  : message.feedback
                    ? copy.feedbackThanks
                    : copy.feedbackQuestion}
              </span>
              <button
                type='button'
                className={clsx(
                  message.feedback === 'up' && 'akilio-feedback-active',
                  feedbackPending === 'up' && 'akilio-feedback-pending'
                )}
                onClick={() => onFeedback?.(message, 'up')}
                aria-label={copy.voteUp}
                aria-pressed={message.feedback === 'up'}
                disabled={Boolean(feedbackPending)}
              >
                {feedbackPending === 'up' ? (
                  <i className='akilio-feedback-spinner' aria-hidden='true' />
                ) : (
                  <ThumbsUpIcon />
                )}
              </button>
              <button
                type='button'
                className={clsx(
                  message.feedback === 'down' && 'akilio-feedback-active',
                  feedbackPending === 'down' && 'akilio-feedback-pending'
                )}
                onClick={() => onFeedback?.(message, 'down')}
                aria-label={copy.voteDown}
                aria-pressed={message.feedback === 'down'}
                disabled={Boolean(feedbackPending)}
              >
                {feedbackPending === 'down' ? (
                  <i className='akilio-feedback-spinner' aria-hidden='true' />
                ) : (
                  <ThumbsDownIcon />
                )}
              </button>
            </div>
          )}
      </div>
      {timestamp && (
        <time
          className='akilio-message-time'
          dateTime={message.createdAt}
          title={timestampTitle}
        >
          {timestamp}
        </time>
      )}
    </div>
  );
});
