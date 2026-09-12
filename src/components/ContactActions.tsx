import { FormEvent, useMemo, useState } from 'react';
import type { AkilioResolvedCopy } from '../lib/copy';
import type {
  AkilioChatMessage,
  AkilioContactRequest,
  AkilioContactRequestCapability,
  AkilioContactRequestResponse,
  AkilioPreferredContactMethod,
} from '../types';

function safeContactUrl(value: string): string | null {
  return /^(https?:|mailto:|tel:)/i.test(value.trim()) ? value.trim() : null;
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
    request: AkilioContactRequest
  ) => Promise<AkilioContactRequestResponse>;
}) {
  const action = message.actions?.find(
    (candidate) => candidate.type === 'start_contact_request'
  );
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
  const [sent, setSent] = useState(false);
  const [failed, setFailed] = useState(false);
  const [consent, setConsent] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!onSubmit || !message.conversationId || !message.backendMessageId)
      return;
    const data = new FormData(event.currentTarget);
    setSending(true);
    setFailed(false);
    try {
      await onSubmit({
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
      });
      setSent(true);
      setExpanded(false);
    } catch {
      setFailed(true);
    } finally {
      setSending(false);
    }
  };

  if (!capability?.enabled || (!message.contactOptions?.length && !action))
    return null;

  return (
    <section className='akilio-contact' aria-label={copy.contact}>
      {message.contactOptions?.length ? (
        <div className='akilio-contact-options'>
          {message.contactOptions.map((option) => {
            const url = safeContactUrl(option.url);
            if (!url) return null;
            const external = /^https?:/i.test(url);
            return (
              <a
                key={`${option.type}:${url}`}
                href={url}
                target={external ? '_blank' : undefined}
                rel={external ? 'noreferrer' : undefined}
              >
                <strong>{option.label}</strong>
                {option.value && <span>{option.value}</span>}
              </a>
            );
          })}
        </div>
      ) : null}

      {sent && <p className='akilio-contact-success'>{copy.contactSuccess}</p>}
      {!sent && action && capability?.enabled && onSubmit && (
        <>
          {!expanded && (
            <button
              type='button'
              className='akilio-contact-start'
              onClick={() => setExpanded(true)}
            >
              {action.label || copy.contact}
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
                  <span>{capability.consent_text || copy.contactConsent}</span>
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
                disabled={sending || (capability.consent_required && !consent)}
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
