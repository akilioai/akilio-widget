import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { resolveCopy } from '../lib/copy';
import { NativePushControl } from './NativePushControl';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.localStorage?.clear();
});

it('subscribes only after opt-in and can turn off the conversation alerts', async () => {
  const focus = vi.spyOn(document, 'hasFocus').mockReturnValue(true);
  const copy = resolveCopy({ locale: 'en' });
  const requestPermission = vi.fn().mockResolvedValue('granted');
  const endpoint = 'https://fcm.googleapis.com/fcm/send/test';
  const subscription = {
    endpoint,
    toJSON: () => ({ endpoint, keys: { auth: 'key' } }),
  };
  const getSubscription = vi.fn().mockResolvedValue(null);
  const subscribe = vi.fn().mockImplementation(async () => {
    getSubscription.mockResolvedValue(subscription);
    return subscription;
  });
  const workerPath = '/akilio-support-push.js';
  const registration = {
    active: { scriptURL: new URL(workerPath, window.location.origin).href },
    pushManager: { getSubscription, subscribe },
  };
  vi.stubGlobal('isSecureContext', true);
  vi.stubGlobal('Notification', { permission: 'default', requestPermission });
  vi.stubGlobal('PushManager', {});
  vi.stubGlobal('navigator', {
    serviceWorker: { getRegistration: vi.fn().mockResolvedValue(registration) },
  });
  const client = {
    saveNativePush: vi.fn(),
    removeNativePush: vi.fn(),
    updateNativePushPresence: vi.fn().mockResolvedValue(undefined),
  };

  render(
    <NativePushControl
      client={client}
      project='widget'
      conversation='conversation'
      open
      workerPath={workerPath}
      publicKey='AQID'
      copy={copy}
    />
  );

  const enable = await screen.findByRole('button', { name: copy.nativePushOn });
  await waitFor(() => expect(getSubscription).toHaveBeenCalled());
  expect(requestPermission).not.toHaveBeenCalled();
  fireEvent.click(enable);
  const disable = await screen.findByRole('button', {
    name: copy.nativePushOff,
  });
  expect(requestPermission).toHaveBeenCalledOnce();
  expect(client.saveNativePush).toHaveBeenCalledWith('widget', 'conversation', {
    endpoint,
    keys: { auth: 'key' },
    return_path: window.location.pathname,
  });
  const presence = client.updateNativePushPresence;
  await waitFor(() =>
    expect(presence).toHaveBeenLastCalledWith(
      'widget',
      'conversation',
      endpoint,
      expect.any(String),
      true
    )
  );
  focus.mockReturnValue(false);
  fireEvent(window, new Event('blur'));
  await waitFor(() =>
    expect(presence).toHaveBeenLastCalledWith(
      'widget',
      'conversation',
      endpoint,
      expect.any(String),
      false
    )
  );
  fireEvent.click(disable);
  await waitFor(() =>
    expect(client.removeNativePush).toHaveBeenCalledWith(
      'widget',
      'conversation',
      endpoint
    )
  );
});

it('keeps the bell visible after permission is denied and explains how to unblock it', async () => {
  const copy = resolveCopy({ locale: 'en' });
  const requestPermission = vi.fn().mockResolvedValue('denied');
  const permission = { permission: 'default', requestPermission };
  const workerPath = '/akilio-support-push.js';
  const getSubscription = vi.fn().mockResolvedValue(null);
  vi.stubGlobal('isSecureContext', true);
  vi.stubGlobal('Notification', permission);
  vi.stubGlobal('PushManager', {});
  vi.stubGlobal('navigator', {
    serviceWorker: {
      getRegistration: vi.fn().mockResolvedValue({
        active: { scriptURL: new URL(workerPath, window.location.origin).href },
        pushManager: { getSubscription },
      }),
    },
  });
  render(
    <NativePushControl
      client={{
        saveNativePush: vi.fn(),
        removeNativePush: vi.fn(),
        updateNativePushPresence: vi.fn(),
      }}
      project='widget'
      conversation='conversation'
      workerPath={workerPath}
      publicKey='AQID'
      copy={copy}
    />
  );
  await waitFor(() => expect(getSubscription).toHaveBeenCalled());
  fireEvent.click(screen.getByRole('button', { name: copy.nativePushOn }));
  const bell = await screen.findByRole('button', {
    name: copy.nativePushBlocked,
  });
  expect(screen.getByRole('status').textContent).toBe(
    copy.nativePushBlockedHelp
  );
  permission.permission = 'denied';
  fireEvent.click(bell);
  expect(requestPermission).toHaveBeenCalledOnce();
});
