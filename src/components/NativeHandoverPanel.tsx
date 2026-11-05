import type { useNativeHandover } from '../hooks/use-native-handover';
import type { AkilioResolvedCopy } from '../lib/copy';
export function NativeHandoverPanel({
  control,
  copy,
  canRequest,
  onNew,
}: {
  control: ReturnType<typeof useNativeHandover>;
  copy: AkilioResolvedCopy;
  canRequest: boolean;
  onNew?: () => void;
}) {
  const { state, status } = control;
  const text =
    status === 'access_lost'
      ? copy.nativeLost
      : !control.verified
        ? copy.nativeChecking
        : state?.handling_state === 'akilio'
          ? state.revision > 0
            ? copy.nativeReturned
            : ''
          : state?.resolution === 'resolved'
            ? copy.nativeResolved
            : state?.handling_state === 'human'
              ? copy.nativeHuman
              : state
                ? copy.nativeWaiting
                : '';
  if (control.unsupported && !state) return null;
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
        {canRequest &&
        control.verified &&
        (!state || state.handling_state === 'akilio') &&
        status !== 'access_lost' ? (
          <button
            type='button'
            disabled={control.busy}
            onClick={() => void control.request()}
          >
            {control.busy ? copy.nativeBusy : copy.nativeRequest}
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
