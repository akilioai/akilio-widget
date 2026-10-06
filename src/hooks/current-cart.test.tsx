import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AkilioCart } from '../types';
import { useCurrentCart } from './current-cart';

const cart: AkilioCart = {
  id: 'cart',
  provider: 'woocommerce',
  provider_cart_id: 'provider-cart',
  status: 'checkout_started',
  checkout_url: 'https://shop.test/checkout',
  checkout: { mode: 'provider', status: 'ready' },
  lines: [],
};
const defaults = { projectKey: 'one', enabled: true, open: true };
const visible = (state: string) =>
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    value: state,
  });
const tick = async () => {
  await act(async () => {
    await Promise.resolve();
  });
};

describe('provider cart lifecycle', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    visible('visible');
    sessionStorage.clear();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('removes the paid cart and stored ID when checkout return receives no active cart', async () => {
    const client = {
      getCurrentCart: vi
        .fn()
        .mockResolvedValueOnce({ cart })
        .mockResolvedValue({ cart: null }),
    };
    const { result } = renderHook(() =>
      useCurrentCart({ client, ...defaults })
    );
    await tick();
    expect(result.current.cart?.id).toBe('cart');
    expect(sessionStorage.getItem('akilio:one:provider-cart:v1')).toBe(
      'provider-cart'
    );
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(client.getCurrentCart).toHaveBeenCalledTimes(2);
    expect(result.current.cart).toBeNull();
    expect(sessionStorage.getItem('akilio:one:provider-cart:v1')).toBeNull();
  });

  it('polls only while visible and stops after the paid cart disappears', async () => {
    const client = { getCurrentCart: vi.fn().mockResolvedValue({ cart }) };
    const { result } = renderHook(() =>
      useCurrentCart({ client, ...defaults })
    );
    await tick();
    visible('hidden');
    await act(async () => {
      vi.advanceTimersByTime(30000);
    });
    expect(client.getCurrentCart).toHaveBeenCalledTimes(1);
    visible('visible');
    client.getCurrentCart.mockResolvedValue({ cart: null });
    await act(async () => {
      vi.advanceTimersByTime(15000);
    });
    expect(result.current.cart).toBeNull();
    await act(async () => {
      vi.advanceTimersByTime(30000);
    });
    expect(client.getCurrentCart).toHaveBeenCalledTimes(2);
  });

  it('does not apply a previous workspace response after switching identity', async () => {
    let finish!: (value: { cart: AkilioCart }) => void;
    const client = {
      getCurrentCart: vi
        .fn()
        .mockImplementationOnce(
          () =>
            new Promise((resolve) => {
              finish = resolve;
            })
        )
        .mockResolvedValue({ cart: null }),
    };
    const { result, rerender } = renderHook(
      ({ projectKey }) => useCurrentCart({ client, ...defaults, projectKey }),
      { initialProps: { projectKey: 'one' } }
    );
    rerender({ projectKey: 'two' });
    await tick();
    await act(async () => {
      finish({ cart });
    });
    expect(result.current.cart).toBeNull();
    expect(sessionStorage.getItem('akilio:one:provider-cart:v1')).toBeNull();
    expect(client.getCurrentCart).toHaveBeenLastCalledWith('two', undefined);
  });

  it('retains the last cart during outages and deduplicates overlapping refreshes', async () => {
    let reject!: (reason: Error) => void;
    const client = {
      getCurrentCart: vi
        .fn()
        .mockResolvedValueOnce({ cart })
        .mockImplementation(
          () =>
            new Promise((_resolve, fail) => {
              reject = fail;
            })
        ),
    };
    const { result } = renderHook(() =>
      useCurrentCart({ client, ...defaults })
    );
    await tick();
    let request!: Promise<void>;
    act(() => {
      request = result.current.refresh();
      expect(result.current.refresh()).toBe(request);
    });
    await act(async () => {
      reject(new Error('offline'));
      await request;
    });
    expect(result.current.cart?.id).toBe('cart');
    expect(result.current.loading).toBe(false);
    expect(client.getCurrentCart).toHaveBeenCalledTimes(2);
  });

  it('does not fetch when commerce is disabled and handles a restored page', async () => {
    const client = {
      getCurrentCart: vi.fn().mockResolvedValue({ cart: null }),
    };
    const { rerender } = renderHook(
      ({ enabled }) => useCurrentCart({ client, ...defaults, enabled }),
      { initialProps: { enabled: false } }
    );
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
      vi.advanceTimersByTime(30000);
    });
    expect(client.getCurrentCart).not.toHaveBeenCalled();
    rerender({ enabled: true });
    await tick();
    await act(async () => {
      window.dispatchEvent(new Event('pageshow'));
    });
    expect(client.getCurrentCart).toHaveBeenCalledTimes(2);
  });
});
