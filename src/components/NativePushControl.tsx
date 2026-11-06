import { useEffect, useId, useRef, useState } from 'react';
import { readLocalValue, writeLocalValue } from '../hooks/storage';
import type { AkilioClient } from '../lib/client';
import type { AkilioResolvedCopy } from '../lib/copy';
import { BellIcon } from './Icons';

export function NativePushControl({
  client,
  project,
  conversation,
  open = false,
  workerPath,
  publicKey,
  copy,
}: {
  client: Pick<
    AkilioClient,
    'saveNativePush' | 'removeNativePush' | 'updateNativePushPresence'
  >;
  project: string;
  conversation: string | null;
  open?: boolean;
  workerPath: string;
  publicKey: string;
  copy: AkilioResolvedCopy;
}) {
  const storageKey = `akilio:${project}:chat-push:${conversation}`;
  const [registration, setRegistration] =
    useState<ServiceWorkerRegistration | null>(null);
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const subscribed = Boolean(endpoint);
  const tabId = useRef('');
  const presenceQueue = useRef(Promise.resolve());
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState('');
  const [denied, setDenied] = useState(false);
  const hintId = useId();

  useEffect(() => {
    if (!('Notification' in window)) return;
    function refreshPermission() {
      setDenied(Notification.permission === 'denied');
    }
    refreshPermission();
    window.addEventListener('focus', refreshPermission);
    return () => window.removeEventListener('focus', refreshPermission);
  }, []);

  useEffect(() => {
    if (
      !conversation ||
      !window.isSecureContext ||
      !('Notification' in window) ||
      !('PushManager' in window) ||
      !('serviceWorker' in navigator)
    )
      return;
    let cancelled = false;
    async function prepare() {
      const url = new URL(workerPath, window.location.origin);
      if (url.origin !== window.location.origin) return;
      const workers = navigator.serviceWorker;
      const existing = await workers.getRegistration();
      const worker =
        existing?.active || existing?.waiting || existing?.installing;
      if (existing && worker?.scriptURL !== url.href) return;
      if (!existing) {
        const script = await fetch(url.href, {
          credentials: 'same-origin',
        });
        if (
          !script.ok ||
          !/javascript|ecmascript/i.test(
            script.headers.get('content-type') || ''
          )
        )
          return;
      }
      const installed = existing || (await workers.register(url.href));
      const ready = installed.active ? installed : await workers.ready;
      if (cancelled || ready.active?.scriptURL !== url.href) return;
      const subscription = await ready.pushManager.getSubscription();
      if (cancelled) return;
      const savedUntil = Number(readLocalValue(storageKey));
      setEndpoint(
        subscription && savedUntil > Date.now() ? subscription.endpoint : null
      );
      setRegistration(ready);
    }
    void prepare().catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [conversation, storageKey, workerPath]);

  useEffect(() => {
    if (!open || !conversation || !endpoint) return;
    const id = tabId.current || (tabId.current = crypto.randomUUID());
    let foreground = false;
    function publish(next: boolean, refresh = false) {
      if (!conversation || !endpoint || (!refresh && foreground === next))
        return;
      foreground = next;
      presenceQueue.current = presenceQueue.current
        .then(() =>
          client.updateNativePushPresence(
            project,
            conversation,
            endpoint,
            id,
            next
          )
        )
        .catch(() => undefined);
    }
    function sync() {
      publish(document.visibilityState === 'visible' && document.hasFocus());
    }
    function clear() {
      publish(false);
    }
    sync();
    const heartbeat = window.setInterval(() => {
      const focused =
        document.visibilityState === 'visible' && document.hasFocus();
      publish(focused, focused);
    }, 15_000);
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('focus', sync);
    window.addEventListener('blur', clear);
    window.addEventListener('pagehide', clear);
    window.addEventListener('pageshow', sync);
    return () => {
      window.clearInterval(heartbeat);
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('focus', sync);
      window.removeEventListener('blur', clear);
      window.removeEventListener('pagehide', clear);
      window.removeEventListener('pageshow', sync);
      clear();
    };
  }, [client, project, conversation, endpoint, open]);

  async function toggle() {
    if (busy) return;
    setHint('');
    if (!conversation) {
      setHint(copy.nativePushStartChat);
      return;
    }
    if (
      !subscribed &&
      'Notification' in window &&
      Notification.permission === 'denied'
    ) {
      setDenied(true);
      setHint(copy.nativePushBlockedHelp);
      return;
    }
    if (!registration) {
      setHint(copy.nativePushUnavailable);
      return;
    }
    setBusy(true);
    try {
      if (!subscribed) {
        const permission = await Notification.requestPermission();
        setDenied(permission === 'denied');
        if (permission !== 'granted') {
          setHint(
            permission === 'denied'
              ? copy.nativePushBlockedHelp
              : copy.nativePushUnavailable
          );
          return;
        }
      }
      let subscription = await registration.pushManager.getSubscription();
      if (subscribed) {
        if (subscription) {
          await client.removeNativePush(
            project,
            conversation,
            subscription.endpoint
          );
        }
        writeLocalValue(storageKey, null);
        setEndpoint(null);
        return;
      }
      const key = Uint8Array.from(
        atob(publicKey.replace(/-/g, '+').replace(/_/g, '/')),
        (character) => character.charCodeAt(0)
      );
      const existingKey = subscription?.options.applicationServerKey;
      if (
        subscription &&
        (!existingKey || new Uint8Array(existingKey).join() !== key.join())
      ) {
        throw new Error(
          'An existing subscription uses a different application key'
        );
      }
      subscription ||= await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: key,
      });
      const { endpoint, keys } = subscription.toJSON();
      if (!endpoint || !keys) throw new Error('Incomplete push subscription');
      await client.saveNativePush(project, conversation, {
        endpoint,
        keys,
        return_path: window.location.pathname,
      });
      writeLocalValue(storageKey, String(Date.now() + 7 * 86_400_000));
      setEndpoint(endpoint);
    } catch {
      setHint(copy.nativePushUnavailable);
    } finally {
      setBusy(false);
    }
  }

  const label = busy
    ? copy.nativeBusy
    : subscribed
      ? copy.nativePushOff
      : denied
        ? copy.nativePushBlocked
        : copy.nativePushOn;

  return (
    <div
      className='akilio-native-push'
      onKeyDown={(event) => {
        if (event.key === 'Escape' && hint) {
          event.stopPropagation();
          setHint('');
        }
      }}
    >
      <button
        type='button'
        disabled={busy}
        title={label}
        aria-label={label}
        aria-pressed={subscribed}
        aria-describedby={hint ? hintId : undefined}
        data-push-state={subscribed ? 'subscribed' : denied ? 'blocked' : 'off'}
        onClick={() => void toggle()}
        onBlur={() => setHint('')}
      >
        <BellIcon blocked={denied && !subscribed} />
      </button>
      {hint && (
        <p id={hintId} role='status'>
          {hint}
        </p>
      )}
    </div>
  );
}
