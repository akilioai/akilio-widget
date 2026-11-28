import { useId, useLayoutEffect, useRef, useState } from 'react';
import type { useNativeHandover } from '../hooks/use-native-handover';
import type { AkilioResolvedCopy } from '../lib/copy';
import { createPortal } from 'react-dom';
import { HeadsetIcon, SendIcon, UserIcon } from './Icons';
export function NativeHandoverPanel({
  control,
  copy,
  onNew,
}: {
  control: ReturnType<typeof useNativeHandover>;
  copy: AkilioResolvedCopy;
  onNew?: () => void;
}) {
  const { state, status } = control;
  const text =
    status === 'access_lost'
      ? copy.nativeLost
      : !control.verified
        ? copy.nativeChecking
        : state?.handling_state === 'akilio'
          ? ''
          : state?.resolution === 'resolved'
            ? copy.nativeResolved
            : state?.handling_state === 'human'
              ? copy.nativeHuman
              : state
                ? copy.nativeWaiting
                : '';
  if (control.unsupported && !state) return null;
  if (!text && status !== 'reconnecting' && !control.failed && !control.older)
    return null;
  return (
    <section className='akilio-native-support' aria-label={copy.nativeTitle}>
      {text ? (
        <p role='status' aria-live='polite'>
          {text}
          {state?.handling_state === 'human' && state.staff_label ? (
            <strong> {state.staff_label}</strong>
          ) : null}
        </p>
      ) : null}
      {['reconnecting'].includes(status) ? (
        <p role='status'>{copy.nativeOffline}</p>
      ) : null}
      {control.failed && status !== 'access_lost' ? (
        <p role='alert'>{copy.nativeFailed}</p>
      ) : null}
      <div className='akilio-native-support-actions'>
        {control.failed && !control.unsupported && status !== 'access_lost' ? (
          <button type='button' onClick={control.reconnect}>
            {copy.nativeReconnect}
          </button>
        ) : null}
        {state?.handling_state === 'waiting_for_human' &&
        status !== 'access_lost' ? (
          <button
            type='button'
            disabled={control.busy}
            onClick={() => void control.withdraw()}
          >
            {control.busy ? copy.nativeBusy : copy.nativeWithdraw}
          </button>
        ) : null}
        {status === 'access_lost' && onNew ? (
          <button type='button' onClick={onNew}>
            {copy.nativeNew}
          </button>
        ) : null}
        {control.older ? (
          <button
            type='button'
            disabled={control.loadingOlder}
            onClick={() => void control.loadOlder()}
          >
            {copy.nativeOlder}
          </button>
        ) : null}
      </div>
    </section>
  );
}

export function NativeHandoverRequest({
  control,
  copy,
  canRequest,
  contactTarget,
}: {
  control: ReturnType<typeof useNativeHandover>;
  copy: AkilioResolvedCopy;
  canRequest: boolean;
  contactTarget?: HTMLDivElement | null;
}) {
  const { state, status } = control;
  const [collectingContact, setCollectingContact] = useState(false);
  const canStart =
    canRequest &&
    control.verified &&
    (!state || state.handling_state === 'akilio') &&
    status !== 'access_lost';
  const showForm =
    canStart && collectingContact && state?.customer_name_known === false;

  const formRef = useRef<HTMLFormElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const inHeader = contactTarget !== undefined;
  const formTitleId = useId();
  const emailHelpId = useId();
  useLayoutEffect(() => {
    if (showForm) {
      formRef.current?.scrollIntoView?.({ block: 'nearest' });
      formRef.current?.querySelector('input')?.focus({ preventScroll: true });
    }
  }, [showForm]);

  if (!canStart || control.unsupported) return null;
  const form = showForm ? (
    <form
      ref={formRef}
      className='akilio-contact-form akilio-native-contact-form'
      aria-labelledby={formTitleId}
      onSubmit={(event) => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        const name = String(fields.get('name') || '').trim();
        const email = String(fields.get('email') || '').trim();
        if (name)
          void control.request({ name, ...(email ? { email } : {}) });
      }}
    >
      <div className='akilio-native-contact-heading'>
        <span className='akilio-native-contact-icon' aria-hidden='true'>
          <UserIcon />
        </span>
        <strong id={formTitleId}>{copy.nativeContactTitle}</strong>
      </div>
      <label>
        <span>{copy.contactName}</span>
        <input
          name='name'
          autoComplete='name'
          required
          maxLength={160}
          disabled={control.busy}
        />
      </label>
      <label>
        <span>{copy.nativeFollowUpEmail}</span>
        <input
          name='email'
          type='email'
          autoComplete='email'
          aria-describedby={emailHelpId}
          maxLength={254}
          disabled={control.busy}
        />
      </label>
      <p id={emailHelpId} className='akilio-native-contact-help'>
        {copy.nativeFollowUpHelp}
      </p>
      <div className='akilio-native-contact-actions'>
        <button
          type='button'
          disabled={control.busy}
          onClick={() => {
            setCollectingContact(false);
            triggerRef.current?.focus();
          }}
        >
          {copy.nativeCancelContact}
        </button>
        <button
          className='akilio-native-contact-submit'
          type='submit'
          disabled={control.busy}
        >
          <SendIcon aria-hidden='true' />
          {control.busy ? copy.nativeBusy : copy.nativeRequestSupport}
        </button>
      </div>
    </form>
  ) : null;
  const requestSupport = () => {
    if (state?.customer_name_known === false) {
      setCollectingContact(true);
    } else {
      void control.request();
    }
  };

  if (inHeader) {
    return (
      <>
        <button
          ref={triggerRef}
          type='button'
          disabled={control.busy || !contactTarget}
          onClick={() => {
            if (showForm) setCollectingContact(false);
            else requestSupport();
          }}
          title={copy.nativeRequest}
          aria-label={copy.nativeRequest}
          aria-expanded={
            state?.customer_name_known === false ? showForm : undefined
          }
        >
          <HeadsetIcon />
        </button>
        {form &&
          contactTarget &&
          createPortal(
            <div className='akilio-native-request akilio-native-request--collecting'>
              {form}
            </div>,
            contactTarget
          )}
      </>
    );
  }

  return (
    <div
      className={
        showForm
          ? 'akilio-native-request akilio-native-request--collecting'
          : 'akilio-native-request'
      }
      aria-label={copy.nativeTitle}
    >
      {state?.handling_state === 'akilio' && state.revision > 0 ? (
        <p role='status'>{copy.nativeReturned}</p>
      ) : null}
      {showForm ? form : (
        <button type='button' disabled={control.busy} onClick={requestSupport}>
          {control.busy ? copy.nativeBusy : copy.nativeRequest}
        </button>
      )}
    </div>
  );
}
