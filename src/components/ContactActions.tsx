import { FormEvent, useEffect, useMemo, useState } from 'react';
import EmailIcon from '../assets/EmailIcon';
import FormIcon from '../assets/FormIcon';
import PhoneIcon from '../assets/PhoneIcon';
import type { AkilioResolvedCopy } from '../lib/copy';
import type {
  AkilioChatMessage,
  AkilioContactRequest,
  AkilioContactRequestCapability,
  AkilioContactRequestResponse,
  AkilioCustomerActionType,
  AkilioHumanHandoffStatus,
  AkilioPreferredContactMethod,
  AkilioQuickActionType,
} from '../types';

function safeContactUrl(value: string): string | null {
  return /^(https?:|mailto:|tel:)/i.test(value.trim()) ? value.trim() : null;
}

function QuickActionIcon({ type }: { type: AkilioQuickActionType }) {
  if (type === 'phone') {
    return <PhoneIcon />;
  }
  if (type === 'form') {
    return <EmailIcon />;
  }
  return <FormIcon />;
}

type StoredContactRequestStatus = AkilioHumanHandoffStatus | 'accepted';

function storedHandoffStatus(
  value: string | null
): StoredContactRequestStatus | null {
  return value === 'queued' ||
    value === 'delivering' ||
    value === 'delivered' ||
    value === 'failed' ||
    value === 'cancelled' ||
    value === 'accepted'
    ? value
    : null;
}

export function ContactActions({
  message,
  capability,
  copy,
  onSubmit,
}: {
  message: AkilioChatMessage;
  capability?: AkilioContactRequestCapability;
  copy: AkilioResolvedCopy;
  onSubmit?: (
    request: AkilioContactRequest,
    actionType: AkilioCustomerActionType
  ) => Promise<AkilioContactRequestResponse>;
}) {
  const action = message.actions?.find(
    (candidate) =>
      candidate.type === 'start_contact_request' ||
      candidate.type === 'start_human_handoff'
  );

  const contactRequested =
    message.intentDecision?.intent_id === 'contact_request' ||
    message.intentDecision?.intent_id === 'human_request';

  const fields = useMemo(
    () =>
      new Set([
        ...(capability?.required_fields || []),
        ...(action?.fields || []),
      ]),
    [action?.fields, capability?.required_fields]
  );
  const requiredFields = useMemo(
    () => new Set(capability?.required_fields || []),
    [capability?.required_fields]
  );
  const [expanded, setExpanded] = useState(false);
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);
  const contactRequestStorageKey =
    message.conversationId && message.backendMessageId
      ? `akilio:contact-request:${message.conversationId}:${message.backendMessageId}:v1`
      : null;
  const [handoffStatus, setHandoffStatus] =
    useState<StoredContactRequestStatus | null>(() => {
      if (!contactRequestStorageKey || typeof window === 'undefined')
        return null;
      try {
        return storedHandoffStatus(
          window.localStorage.getItem(contactRequestStorageKey)
        );
      } catch {
        return null;
      }
    });
  const [consent, setConsent] = useState(false);
  const sent = handoffStatus !== null;

  useEffect(() => {
    if (!contactRequestStorageKey || !handoffStatus) return;
    try {
      window.localStorage.setItem(contactRequestStorageKey, handoffStatus);
    } catch {
      // The completed state remains hidden for the current visit.
    }
  }, [contactRequestStorageKey, handoffStatus]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!onSubmit || !message.conversationId || !message.backendMessageId)
      return;
    const data = new FormData(event.currentTarget);
    setSending(true);
    setFailed(false);
    try {
      const response = await onSubmit(
        {
          conversation_id: message.conversationId,
          source_message_id: message.backendMessageId,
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
          consent_given: capability?.consent_required ? consent : true,
        },
        action?.type ||
          (message.intentDecision?.intent_id === 'human_request'
            ? 'start_human_handoff'
            : 'start_contact_request')
      );
      // The documented response includes `handoff`, but a successful contact
      // request is still complete while older backend deployments omit it.
      setHandoffStatus(
        storedHandoffStatus(response.handoff?.status || null) || 'accepted'
      );
      setExpanded(false);
    } catch {
      setFailed(true);
    } finally {
      setSending(false);
    }
  };

  if (
    !capability?.enabled ||
    (!action?.quickActions?.length && !action && !contactRequested)
  )
    return null;

  return (
    <section className='akilio-contact' aria-label={copy.contact}>
      {action?.quickActions?.length ? (
        <div className='akilio-contact-options'>
          {action.quickActions.map((option) => {
            const url = safeContactUrl(option.url);
            if (!url) return null;
            const external = /^https?:/i.test(url);
            return (
              <a
                key={`${option.type}:${url}`}
                href={url}
                target={external ? '_blank' : undefined}
                rel={external ? 'noreferrer' : undefined}
                title={option.label}
              >
                <span className='akilio-contact-option-icon'>
                  <QuickActionIcon type={option.type} />
                </span>
                <span className='akilio-contact-option-copy'>
                  <strong>{option.label}</strong>
                  {option.value && <small>{option.value}</small>}
                </span>
                <svg
                  className='akilio-contact-option-arrow'
                  viewBox='0 0 20 20'
                  fill='none'
                  aria-hidden='true'
                >
                  <path
                    d='m7.5 4.5 5.5 5.5-5.5 5.5'
                    stroke='currentColor'
                    strokeWidth='1.6'
                    strokeLinecap='round'
                    strokeLinejoin='round'
                  />
                </svg>
              </a>
            );
          })}
        </div>
      ) : null}

      {sent && (
        <p className='akilio-contact-success' role='status'>
          {handoffStatus === 'queued'
            ? copy.handoffQueued
            : handoffStatus === 'delivering'
              ? copy.handoffDelivering
              : handoffStatus === 'delivered'
                ? copy.handoffDelivered
                : handoffStatus === 'failed'
                  ? copy.handoffFailed
                  : handoffStatus === 'cancelled'
                    ? copy.handoffCancelled
                    : copy.contactSuccess}
        </p>
      )}
      {!sent &&
        (action || contactRequested) &&
        capability?.enabled &&
        onSubmit && (
          <>
            {!expanded && (
              <button
                type='button'
                className='akilio-contact-start'
                onClick={() => setExpanded(true)}
              >
                {action?.label || copy.contact}
              </button>
            )}
            {expanded && (
              <form className='akilio-contact-form' onSubmit={submit}>
                {fields.has('name') && (
                  <label className='akilio-contact-field akilio-contact-name'>
                    <span>{copy.contactName}</span>
                    <input name='name' required={requiredFields.has('name')} />
                  </label>
                )}
                {fields.has('email') && (
                  <label className='akilio-contact-field akilio-contact-email'>
                    <span>{copy.contactEmail}</span>
                    <input
                      name='email'
                      type='email'
                      required={requiredFields.has('email')}
                    />
                  </label>
                )}
                {fields.has('phone') && (
                  <label className='akilio-contact-field akilio-contact-phone'>
                    <span>{copy.contactPhone}</span>
                    <input
                      name='phone'
                      type='tel'
                      required={requiredFields.has('phone')}
                    />
                  </label>
                )}
                <label className='akilio-contact-field akilio-contact-method'>
                  <span>{copy.contactMethod}</span>
                  <select name='preferred_contact_method' defaultValue='either'>
                    <option value='email'>{copy.contactMethodEmail}</option>
                    <option value='phone'>{copy.contactMethodPhone}</option>
                    <option value='either'>{copy.contactMethodEither}</option>
                  </select>
                </label>
                {fields.has('preferred_contact_time') && (
                  <label className='akilio-contact-field akilio-contact-time'>
                    <span>{copy.contactTime}</span>
                    <input name='preferred_contact_time' />
                  </label>
                )}
                <label className='akilio-contact-field akilio-contact-message'>
                  <span>{copy.contactMessage}</span>
                  <textarea name='message' rows={3} required maxLength={4000} />
                </label>
                {capability.consent_required && (
                  <label className='akilio-contact-consent'>
                    <input
                      type='checkbox'
                      checked={consent}
                      onChange={(event) => setConsent(event.target.checked)}
                      required
                    />
                    <span>
                      {capability.consent_text || copy.contactConsent}
                    </span>
                  </label>
                )}
                {failed && (
                  <p className='akilio-contact-error' role='alert'>
                    {copy.contactFailed}
                  </p>
                )}
                <button
                  type='submit'
                  className='akilio-contact-submit'
                  disabled={
                    sending || (capability.consent_required && !consent)
                  }
                >
                  {sending ? copy.contactSending : copy.contactSubmit}
                </button>
              </form>
            )}
          </>
        )}
    </section>
  );
}
