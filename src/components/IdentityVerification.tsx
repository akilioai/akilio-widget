import { useEffect, useId, useRef, useState } from 'react';
import { AkilioClient, AkilioHttpError } from '../lib/client';
import type { AkilioResolvedCopy } from '../lib/copy';
import type {
  AkilioIdentityRequirement,
  AkilioIdentityVerification,
} from '../types';

function IdentityIcon({ checked = false }: { checked?: boolean }) {
  return (
    <svg
      viewBox='0 0 24 24'
      width='20'
      height='20'
      fill='none'
      stroke='currentColor'
      strokeWidth='1.7'
      strokeLinecap='round'
      strokeLinejoin='round'
      aria-hidden='true'
    >
      {checked ? (
        <>
          <circle cx='12' cy='12' r='9' />
          <path d='m8 12 2.5 2.5L16 9' />
        </>
      ) : (
        <>
          <rect x='3' y='5' width='18' height='14' rx='3' />
          <path d='m4 7 8 6 8-6' />
        </>
      )}
    </svg>
  );
}

const CODE_LENGTH = 6;

export function IdentityVerification({
  client,
  widgetKey,
  subject,
  conversationId,
  copy,
  requirement,
  availableMethods,
  onVerified,
  onCancel,
}: {
  client: AkilioClient;
  widgetKey: string;
  subject?: string;
  conversationId: string;
  copy: AkilioResolvedCopy;
  requirement?: AkilioIdentityRequirement | null;
  availableMethods?: string[];
  onVerified: () => void;
  onCancel: () => void;
}) {
  const id = useId();
  const methods = (
    requirement?.methods ||
    availableMethods || ['email']
  ).filter((method) => ['email', 'phone'].includes(method));
  const [selectedMethod, setSelectedMethod] = useState(methods[0] || 'email');
  const method = methods.includes(selectedMethod) ? selectedMethod : methods[0];
  const phone = method === 'phone';
  const [verifiedAssurance, setVerifiedAssurance] = useState('verified_email');
  const [open, setOpen] = useState(Boolean(requirement));
  const [verified, setVerified] = useState(false);
  const [challenge, setChallenge] = useState<AkilioIdentityVerification | null>(
    null
  );
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState(copy.identityBusy);
  const [error, setError] = useState('');
  const [retryAt, setRetryAt] = useState(0);
  const [verifiedExpiresAt, setVerifiedExpiresAt] = useState(0);
  const interacted = useRef(false);
  const requirementRef = useRef(requirement);
  requirementRef.current = requirement;
  const [now, setNow] = useState(Date.now());
  const emailRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const controller = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  const generation = useRef(0);
  const pending = useRef(false);

  useEffect(() => {
    mounted.current = true;
    const abort = new AbortController();
    void client
      .getIdentitySession(widgetKey, subject, conversationId, abort.signal)
      .then((session) => {
        if (
          !abort.signal.aborted &&
          !interacted.current &&
          !requirementRef.current?.methods.some((method) =>
            ['email', 'phone'].includes(method)
          ) &&
          session.authenticated === true &&
          ['verified_email', 'verified_phone'].includes(
            session.assurance_level || ''
          ) &&
          session.expires_at &&
          Date.parse(session.expires_at) > Date.now()
        ) {
          setVerifiedAssurance(session.assurance_level || 'verified_email');
          setVerified(true);
          setVerifiedExpiresAt(Date.parse(session.expires_at));
        }
      })
      .catch(() => undefined);
    return () => {
      mounted.current = false;
      generation.current++;
      abort.abort();
      controller.current?.abort();
    };
  }, [client, widgetKey, subject, conversationId]);
  useEffect(() => {
    setCode('');
  }, [client, widgetKey, subject, conversationId]);
  useEffect(() => {
    if (
      requirement?.methods.some((method) => ['email', 'phone'].includes(method))
    ) {
      generation.current++;
      controller.current?.abort();
      pending.current = false;
      setBusy(false);
      setChallenge(null);
      setError('');
      setCode('');
      if (emailRef.current) emailRef.current.value = '';
      interacted.current = true;
      setOpen(true);
      setVerified(false);
      setRetryAt(0);
    }
  }, [requirement]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (open) (challenge ? codeRef : emailRef).current?.focus();
  }, [open, challenge]);
  useEffect(() => {
    if (verified && verifiedExpiresAt && now >= verifiedExpiresAt)
      setVerified(false);
  }, [verified, now, verifiedExpiresAt]);

  const cancel = () => {
    interacted.current = true;
    generation.current++;
    controller.current?.abort();
    pending.current = false;
    setBusy(false);
    setOpen(false);
    setChallenge(null);
    setError('');
    setCode('');
    if (emailRef.current) emailRef.current.value = '';
    onCancel();
  };
  const expired = Boolean(challenge && Date.parse(challenge.expires_at) <= now);
  useEffect(() => {
    if (expired) setCode('');
  }, [expired]);
  const run = async (
    operation: (signal: AbortSignal) => Promise<void>,
    label = copy.identityBusy
  ) => {
    if (pending.current) return;
    pending.current = true;
    const token = generation.current;
    const abort = new AbortController();
    controller.current?.abort();
    controller.current = abort;
    setBusyLabel(label);
    setBusy(true);
    setError('');
    try {
      await operation(abort.signal);
    } catch (failure) {
      if (
        mounted.current &&
        token === generation.current &&
        !abort.signal.aborted
      ) {
        const status = failure instanceof AkilioHttpError ? failure.status : 0;
        setError(
          status === 429
            ? copy.identityLimited
            : [409, 410].includes(status)
              ? copy.identityExpired
              : copy.identityUnavailable
        );
        if ([409, 410].includes(status)) setChallenge(null);
        if (status === 429)
          setRetryAt(
            Date.now() +
              Math.max(
                60,
                (failure as AkilioHttpError).retryAfterSeconds || 60
              ) *
                1000
          );
      }
    } finally {
      if (mounted.current && token === generation.current) {
        pending.current = false;
        setBusy(false);
      }
    }
  };
  const acceptChallenge = (
    value: AkilioIdentityVerification,
    signal: AbortSignal
  ) => {
    if (signal.aborted || !mounted.current) return;
    if (
      value.status !== 'pending' ||
      !value.verification_id ||
      !value.masked_identifier ||
      !Number.isFinite(Date.parse(value.expires_at)) ||
      Date.parse(value.expires_at) <= Date.now()
    )
      throw new Error('Invalid challenge');
    setCode('');
    setChallenge(value);
    setRetryAt(Date.now() + 60000);
    if (emailRef.current) emailRef.current.value = '';
  };
  if (!methods.length) return null;
  if (verified)
    return (
      <div className='akilio-identity-status' role='status'>
        <IdentityIcon checked />{' '}
        <span>
          {verifiedAssurance === 'verified_phone'
            ? copy.identityPhoneVerified
            : copy.identityVerified}
        </span>
      </div>
    );
  if (!open)
    return (
      <div className='akilio-identity-entry'>
        <button
          type='button'
          onClick={() => {
            interacted.current = true;
            setOpen(true);
          }}
        >
          <IdentityIcon />{' '}
          <span>
            {methods.length > 1 || phone
              ? copy.identityGenericTitle
              : copy.identityTitle}
          </span>
          <span aria-hidden='true' className='akilio-identity-chevron'>
            ›
          </span>
        </button>
      </div>
    );
  return (
    <section
      className='akilio-identity-card'
      aria-labelledby={`${id}-title`}
      aria-busy={busy}
    >
      <div className='akilio-identity-heading'>
        <span className='akilio-identity-icon'>
          <IdentityIcon />
        </span>
        <div>
          <h3 id={`${id}-title`}>
            {challenge
              ? phone
                ? copy.identityPhoneCodeTitle
                : copy.identityCodeTitle
              : methods.length > 1 || phone
                ? copy.identityGenericTitle
                : copy.identityTitle}
          </h3>
          <p id={`${id}-intro`} className='akilio-identity-description'>
            {challenge
              ? (phone ? copy.identityPhoneSent : copy.identitySent).replace(
                  phone ? '{phone}' : '{email}',
                  challenge.masked_identifier
                )
              : copy.identityDescription}
          </p>
        </div>
      </div>
      {!challenge && methods.length > 1 && (
        <div
          className='akilio-identity-methods'
          role='group'
          aria-label={copy.identityGenericTitle}
        >
          {methods.map((option) => (
            <button
              key={option}
              type='button'
              aria-pressed={method === option}
              disabled={busy}
              onClick={() => {
                setSelectedMethod(option);
                setError('');
                if (emailRef.current) emailRef.current.value = '';
              }}
            >
              {option === 'phone' ? copy.identityPhone : copy.identityEmail}
            </button>
          ))}
        </div>
      )}
      {error && (
        <p className='akilio-identity-notice' id={`${id}-error`} role='alert'>
          {error}
        </p>
      )}
      {expired && (
        <p className='akilio-identity-notice' role='status'>
          {copy.identityExpired}
        </p>
      )}
      {challenge ? (
        <>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (code.length !== CODE_LENGTH || expired || busy) return;
              setCode('');
              void run(async (signal) => {
                const result = await client.confirmIdentityVerification(
                  widgetKey,
                  subject,
                  conversationId,
                  challenge.verification_id,
                  code,
                  signal
                );
                if (signal.aborted || !mounted.current) return;
                if (result.verified !== true) {
                  setError(copy.identityInvalid);
                  codeRef.current?.focus();
                  return;
                }
                const session = await client.getIdentitySession(
                  widgetKey,
                  subject,
                  conversationId,
                  signal
                );
                if (signal.aborted || !mounted.current) return;
                if (
                  session.authenticated !== true ||
                  !['verified_email', 'verified_phone'].includes(
                    session.assurance_level || ''
                  ) ||
                  !session.expires_at ||
                  !Number.isFinite(Date.parse(session.expires_at)) ||
                  Date.parse(session.expires_at) <= Date.now()
                )
                  throw new Error('Unavailable session');
                setVerifiedAssurance(
                  session.assurance_level || 'verified_email'
                );
                setVerified(true);
                setChallenge(null);
                setVerifiedExpiresAt(Date.parse(session.expires_at));
                onVerified();
              });
            }}
          >
            <label htmlFor={`${id}-code`}>{copy.identityCode}</label>
            <div className='akilio-identity-otp' dir='ltr'>
              <div className='akilio-identity-otp-slots' aria-hidden='true'>
                {Array.from({ length: CODE_LENGTH }, (_, index) => (
                  <span
                    key={index}
                    className='akilio-identity-otp-slot'
                    data-cursor={index === Math.min(code.length, CODE_LENGTH - 1)}
                  >
                    {code[index]}
                  </span>
                ))}
              </div>
              <input
                ref={codeRef}
                id={`${id}-code`}
                name='verification-code'
                className='akilio-identity-code'
                aria-describedby={`${id}-code-hint${error ? ` ${id}-error` : ''}`}
                aria-invalid={Boolean(error)}
                autoCapitalize='none'
                spellCheck={false}
                type='text'
                inputMode='numeric'
                autoComplete='one-time-code'
                value={code}
                onChange={(event) =>
                  setCode(
                    event.currentTarget.value.replace(/[^0-9]/g, '').slice(0, CODE_LENGTH)
                  )
                }
                pattern={`[0-9]{${CODE_LENGTH}}`}
                required
                disabled={busy || expired}
              />
            </div>
            <p id={`${id}-code-hint`} className='akilio-identity-hint'>
              {phone ? copy.identityPhoneCodeHint : copy.identityCodeHint}
            </p>
            <button
              className='akilio-identity-primary'
              type='submit'
              disabled={busy || expired || code.length !== CODE_LENGTH}
            >
              {busy && (
                <span className='akilio-identity-spinner' aria-hidden='true' />
              )}
              {busy ? busyLabel : copy.identityConfirm}
            </button>
          </form>
          <div className='akilio-identity-actions'>
            <button
              className='akilio-identity-link'
              type='button'
              disabled={busy || expired || now < retryAt}
              onClick={() =>
                void run(
                  async (signal) =>
                    acceptChallenge(
                      await client.resendIdentityVerification(
                        widgetKey,
                        subject,
                        conversationId,
                        challenge.verification_id,
                        signal
                      ),
                      signal
                    ),
                  copy.identitySending
                )
              }
            >
              {copy.identityResend}
              {now < retryAt ? ` (${Math.ceil((retryAt - now) / 1000)})` : ''}
            </button>
            <button
              className='akilio-identity-link'
              type='button'
              disabled={busy}
              onClick={() => {
                setChallenge(null);
                setCode('');
                setError('');
              }}
            >
              {phone ? copy.identityChangePhone : copy.identityChangeEmail}
            </button>
          </div>
        </>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            interacted.current = true;
            const email = emailRef.current?.value || '';
            void run(
              async (signal) =>
                acceptChallenge(
                  await client.requestIdentityVerification(
                    widgetKey,
                    subject,
                    conversationId,
                    email,
                    requirement?.purpose || 'identity',
                    signal,
                    method as 'email' | 'phone'
                  ),
                  signal
                ),
              copy.identitySending
            );
          }}
        >
          <label htmlFor={`${id}-email`}>
            {phone ? copy.identityPhone : copy.identityEmail}
          </label>
          <input
            ref={emailRef}
            id={`${id}-email`}
            name={phone ? 'verification-phone' : 'verification-email'}
            aria-describedby={`${id}-intro${error ? ` ${id}-error` : ''}`}
            aria-invalid={Boolean(error)}
            placeholder={phone ? '+14155552671' : 'you@example.com'}
            type={phone ? 'tel' : 'email'}
            autoComplete={phone ? 'tel' : 'email'}
            maxLength={254}
            required
            disabled={busy}
          />
          {phone && (
            <p className='akilio-identity-hint'>{copy.identityPhoneHint}</p>
          )}
          <button
            className='akilio-identity-primary'
            type='submit'
            disabled={busy || now < retryAt}
          >
            {busy && (
              <span className='akilio-identity-spinner' aria-hidden='true' />
            )}
            {busy ? busyLabel : copy.identitySend}
          </button>
        </form>
      )}
      <button
        className='akilio-identity-dismiss'
        type='button'
        onClick={cancel}
      >
        {copy.identityCancel}
      </button>
    </section>
  );
}
