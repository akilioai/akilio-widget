import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AkilioClient } from '../lib/client';
import type { AkilioCart } from '../types';

/** Keep provider checkout state current without overlapping requests or stale identities. */
export function useCurrentCart({
  client,
  projectKey,
  subject,
  enabled,
  open,
}: {
  client: Pick<AkilioClient, 'getCurrentCart'>;
  projectKey: string;
  subject?: string;
  enabled: boolean;
  open: boolean;
}) {
  const [cart, setCart] = useState<AkilioCart | null>(null);
  const [loading, setLoading] = useState(false);
  const identity = useMemo(
    () => ({ client, projectKey, subject, enabled }),
    [client, projectKey, subject, enabled]
  );
  const active = useRef<typeof identity | null>(identity);
  active.current = identity;
  const pending = useRef<{
    identity: typeof identity;
    promise: Promise<void>;
  } | null>(null);

  useEffect(() => {
    active.current = identity;
    setCart(null);
    setLoading(false);
    return () => {
      if (active.current === identity) active.current = null;
    };
  }, [identity]);

  const refresh = useCallback(() => {
    if (!identity.enabled || active.current !== identity)
      return Promise.resolve();
    if (pending.current?.identity === identity) return pending.current.promise;
    setLoading(true);
    const promise = (async () => {
      try {
        const response = await identity.client.getCurrentCart(
          identity.projectKey,
          identity.subject
        );
        if (active.current !== identity) return;
        setCart(response.cart || null);
        try {
          const key = `akilio:${identity.projectKey}:provider-cart:v1`;
          if (response.cart?.provider_cart_id) {
            window.sessionStorage.setItem(key, response.cart.provider_cart_id);
          } else {
            window.sessionStorage.removeItem(key);
          }
        } catch {
          // Storage is optional; the API remains authoritative.
        }
      } catch {
        // Keep the last known cart during a temporary outage; chat remains available.
      } finally {
        if (active.current === identity) setLoading(false);
        if (pending.current?.identity === identity) pending.current = null;
      }
    })();
    pending.current = { identity, promise };
    return promise;
  }, [identity]);

  useEffect(() => {
    if (enabled && open) void refresh();
  }, [enabled, open, refresh]);

  const hasCart = !!cart;
  useEffect(() => {
    if (!enabled || (!open && !hasCart)) return;
    const resume = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    window.addEventListener('focus', resume);
    window.addEventListener('pageshow', resume);
    document.addEventListener('visibilitychange', resume);
    return () => {
      window.removeEventListener('focus', resume);
      window.removeEventListener('pageshow', resume);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [enabled, open, hasCart, refresh]);

  useEffect(() => {
    if (!enabled || !open || !hasCart) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [enabled, open, hasCart, refresh]);

  return { cart, loading, refresh };
}
