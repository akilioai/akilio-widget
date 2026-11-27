import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';
import { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import Composer from '../components/Composer';
import { MessageBubble } from '../components/MessageBubble';
import {
  NativeHandoverPanel,
  NativeHandoverRequest,
} from '../components/NativeHandoverPanel';
import { AkilioClient, AkilioHttpError } from '../lib/client';
import { resolveCopy } from '../lib/copy';
import type {
  NativeHandoverState,
  NativeSubscriptionOptions,
} from '../lib/native-handover';
import type { AkilioChatMessage } from '../types';
import { mergeNativeMessage, useNativeHandover } from './use-native-handover';

const state: NativeHandoverState = {
  handling_state: 'akilio',
  resolution: 'unresolved',
  episode_id: null,
  revision: 0,
  staff_label: null,
};
const copy = resolveCopy({ locale: 'en' });
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.localStorage.clear();
});
function fixture() {
  const client = new AkilioClient({
    apiBaseUrl: 'http://localhost',
    mode: 'floating',
    locale: 'en',
  });
  const listeners: NativeSubscriptionOptions[] = [];
  const closes: ReturnType<typeof vi.fn>[] = [];
  let reject!: (cause: unknown) => void;
  vi.spyOn(client, 'watchNativeConversation').mockImplementation(
    (_p, _c, options) => {
      listeners.push(options);
      const close = vi.fn();
      closes.push(close);
      return {
        close,
        done: new Promise<void>((_resolve, r) => {
          reject = r;
        }),
      };
    }
  );
  const hook = renderHook(
    ({ conversation }: { conversation: string }) => {
      const [messages, setMessages] = useState<AkilioChatMessage[]>([]);
      return {
        ...useNativeHandover({
          client,
          project: 'widget',
          conversation,
          protocol: true,
          persist: true,
          setMessages,
        }),
        messages,
      };
    },
    { initialProps: { conversation: 'native-one' } }
  );
  return {
    client,
    listeners,
    closes,
    hook,
    reject: (cause: unknown) => reject(cause),
  };
}
it('requests a person without a contact form, then renders waiting and human states', async () => {
  const f = fixture();
  act(() => {
    f.listeners[0].onState?.(state);
  });
  vi.spyOn(f.client, 'requestNativeHandover').mockResolvedValue({
    ...state,
    episode_id: 'episode',
    handling_state: 'waiting_for_human',
    revision: 1,
  });
  await act(() => f.hook.result.current.request());
  const view = render(
    <NativeHandoverPanel control={f.hook.result.current} copy={copy} />
  );
  expect(screen.getByText(copy.nativeWaiting)).toBeTruthy();
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(
    screen.getByRole('button', { name: copy.nativeWithdraw })
  ).toBeTruthy();
  act(() => {
    f.listeners[0].onState?.({
      ...state,
      episode_id: 'episode',
      handling_state: 'human',
      revision: 2,
      staff_label: 'Taylor',
    });
  });
  view.rerender(
    <NativeHandoverPanel control={f.hook.result.current} copy={copy} />
  );
  expect(screen.getByText('Taylor')).toBeTruthy();
  expect(
    screen.queryByRole('button', { name: copy.nativeWithdraw })
  ).toBeNull();
});
it('asks an unnamed visitor for a name before requesting support', async () => {
  const f = fixture();
  act(() => f.listeners[0].onState?.({ ...state, customer_name_known: false }));
  const request = vi
    .spyOn(f.client, 'requestNativeHandover')
    .mockResolvedValue({
      ...state,
      customer_name_known: true,
      episode_id: 'episode',
      handling_state: 'waiting_for_human',
      revision: 1,
    });
  render(
    <NativeHandoverRequest
      control={f.hook.result.current}
      copy={copy}
      canRequest
    />
  );
  fireEvent.click(screen.getByRole('button', { name: copy.nativeRequest }));
  expect(request).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText(copy.contactName), {
    target: { value: 'Marie' },
  });
  fireEvent.click(
    screen.getByRole('button', { name: copy.nativeRequestSupport })
  );
  await waitFor(() =>
    expect(request).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(String),
      expect.any(String),
      { name: 'Marie' }
    )
  );
});
it('retries an uncertain customer send with the original key and deduplicates receipt/replay', async () => {
  const f = fixture();
  act(() => {
    f.listeners[0].onState?.({
      ...state,
      handling_state: 'human',
      revision: 1,
    });
  });
  const send = vi
    .spyOn(f.client, 'sendNativeCustomerMessage')
    .mockRejectedValueOnce(new Error('network'))
    .mockResolvedValue({
      accepted: true,
      conversation_id: 'native-one',
      message_id: 'customer-id',
      context_id: null,
      response_type: 'human_handover',
    });
  const request = { workspace_key: 'widget', message: 'hello' };
  await act(async () => {
    await expect(f.hook.result.current.send('hello', request)).rejects.toThrow(
      'network'
    );
  });
  const result = await act(() => f.hook.result.current.send('hello', request));
  expect(result.accepted).toBe(true);
  expect(send.mock.calls[0][3]).toBe(send.mock.calls[1][3]);
  act(() => {
    f.listeners[0].onMessage({
      id: 'customer-id',
      role: 'user',
      content: 'hello',
      format: 'plain_text',
      author_label: null,
      created_at: new Date().toISOString(),
    });
  });
  expect(f.hook.result.current.messages).toHaveLength(1);
});
it('rejects simultaneous customer sends while preserving the first submission', async () => {
  const f = fixture();
  act(() => {
    f.listeners[0].onState?.({ ...state, handling_state: 'human' });
  });
  let finish!: (value: never) => void;
  vi.spyOn(f.client, 'sendNativeCustomerMessage').mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      })
  );
  let first!: Promise<unknown>;
  act(() => {
    first = f.hook.result.current.send('first', {
      workspace_key: 'widget',
      message: 'first',
    });
  });
  await act(async () => {
    await expect(
      f.hook.result.current.send('second', {
        workspace_key: 'widget',
        message: 'second',
      })
    ).rejects.toThrow();
  });
  await act(async () => {
    finish({
      accepted: true,
      conversation_id: 'native-one',
      message_id: 'one',
      context_id: null,
      response_type: 'human_handover',
    } as never);
    await first;
  });
});
it('does not deliver old-session events after switching conversations', () => {
  const f = fixture();
  act(() => {
    f.listeners[0].onState?.(state);
  });
  f.hook.rerender({ conversation: 'native-two' });
  expect(f.closes[0]).toHaveBeenCalledOnce();
  act(() => {
    f.listeners[0].onMessage({
      id: 'old',
      role: 'agent',
      content: 'old secret',
      format: 'plain_text',
      author_label: 'Old',
      created_at: new Date().toISOString(),
    });
  });
  expect(f.hook.result.current.messages).toHaveLength(0);
  expect(f.hook.result.current.verified).toBe(false);
});
it('fails closed for revoked credentials without starting another visitor identity', async () => {
  const f = fixture();
  const reset = vi.spyOn(f.client, 'forgetAnonymousIdentity');
  await act(async () => {
    f.reject(new AkilioHttpError('revoked', 403, {}));
  });
  expect(f.hook.result.current.status).toBe('access_lost');
  expect(f.hook.result.current.blocked).toBe(true);
  expect(reset).not.toHaveBeenCalled();
});
it('allows the legacy workflow only after a verified unsupported-native response', async () => {
  const f = fixture();
  await act(async () => {
    f.reject(
      new AkilioHttpError('unsupported', 409, {
        code: 'native_handover_unavailable',
      })
    );
  });
  expect(f.hook.result.current.unsupported).toBe(true);
  expect(f.hook.result.current.blocked).toBe(false);
});
it('preserves rich assistant content while upgrading a staff reply to distinct plain text', () => {
  const current: AkilioChatMessage[] = [
    {
      id: 'local',
      backendMessageId: 'assistant',
      role: 'assistant',
      content: 'Rich answer',
      createdAt: '2026-11-05T10:00:00Z',
      suggestions: ['More'],
    },
  ];
  const merged = mergeNativeMessage(
    current,
    {
      id: 'assistant',
      role: 'assistant',
      content: 'Plain recovery',
      format: 'plain_text',
      author_label: null,
      created_at: '2026-11-05T10:00:00Z',
    },
    'conversation'
  );
  expect(merged).toHaveLength(1);
  expect(merged[0].suggestions).toEqual(['More']);
  expect(merged[0].content).toBe('Rich answer');
  const staff = mergeNativeMessage(
    [],
    {
      id: 'human',
      role: 'agent',
      content: '**literal**',
      format: 'plain_text',
      author_label: 'Taylor',
      created_at: '2026-11-05T10:00:00Z',
    },
    'conversation'
  )[0];
  render(
    <MessageBubble
      message={staff}
      copy={copy}
      locale='en'
      showBranding
      primaryColor='#0f766e'
      onFeedback={vi.fn()}
    />
  );
  expect(screen.getByText('Taylor')).toBeTruthy();
  expect(screen.getByText('**literal**')).toBeTruthy();
  expect(screen.queryByRole('button', { name: copy.voteUp })).toBeNull();
});
it('shows why the composer is disabled without a consent action', () => {
  render(
    <Composer
      loading={false}
      disabled
      disabledMessage={copy.widgetUnavailable}
      copy={copy}
      onSubmit={vi.fn()}
    />
  );
  expect((screen.getByRole('textbox') as HTMLTextAreaElement).disabled).toBe(true);
  expect(screen.getByRole('status').textContent).toBe(copy.widgetUnavailable);
  expect(screen.queryByRole('button', { name: copy.privacyReview })).toBeNull();
});
it('keeps failed composer text and restores its scoped draft on remount', async () => {
  const onSubmit = vi.fn().mockRejectedValue(new Error('network'));
  const view = render(
    <Composer
      loading={false}
      disabled={false}
      draftKey='native-test-draft'
      copy={copy}
      onSubmit={onSubmit}
    />
  );
  fireEvent.change(screen.getByRole('textbox'), {
    target: { value: 'Please help' },
  });
  fireEvent.submit(screen.getByRole('textbox').closest('form')!);
  await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
  expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe(
    'Please help'
  );
  view.unmount();
  render(
    <Composer
      loading={false}
      disabled={false}
      draftKey='native-test-draft'
      copy={copy}
      onSubmit={onSubmit}
    />
  );
  await waitFor(() =>
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe(
      'Please help'
    )
  );
});
it('ignores stale ownership revisions and only notifies about new live human replies', () => {
  const f = fixture();
  act(() => {
    f.listeners[0].onState?.({
      ...state,
      handling_state: 'human',
      revision: 5,
    });
    f.listeners[0].onState?.({ ...state, revision: 2 });
  });
  expect(f.hook.result.current.state?.handling_state).toBe('human');
  expect(f.hook.result.current.state?.revision).toBe(5);
});

it('announces return to the assistant even after the episode ID has been cleared', () => {
  const f = fixture();
  act(() => {
    f.listeners[0].onState?.({ ...state, revision: 4, episode_id: null });
  });
  render(
    <NativeHandoverRequest
      control={f.hook.result.current}
      copy={copy}
      canRequest
    />
  );
  expect(screen.getByText(copy.nativeReturned)).toBeTruthy();
});
it('restores an uncertain-send retry key after the widget is remounted', async () => {
  const first = fixture();
  act(() => {
    first.listeners[0].onState?.({
      ...state,
      handling_state: 'human',
      revision: 1,
    });
  });
  const send = vi
    .spyOn(first.client, 'sendNativeCustomerMessage')
    .mockRejectedValue(new Error('network'));
  await act(async () => {
    await expect(
      first.hook.result.current.send('Persistent retry', {
        workspace_key: 'widget',
        message: 'Persistent retry',
      })
    ).rejects.toThrow();
  });
  const key = send.mock.calls[0][3];
  first.hook.unmount();
  const second = fixture();
  act(() => {
    second.listeners[0].onState?.({
      ...state,
      handling_state: 'human',
      revision: 1,
    });
  });
  const again = vi
    .spyOn(second.client, 'sendNativeCustomerMessage')
    .mockResolvedValue({
      accepted: true,
      conversation_id: 'native-one',
      message_id: 'restored',
      context_id: null,
      response_type: 'human_handover',
    });
  await act(() =>
    second.hook.result.current.send('Persistent retry', {
      workspace_key: 'widget',
      message: 'Persistent retry',
    })
  );
  expect(again.mock.calls[0][3]).toBe(key);
});

it('shows lost access immediately when requesting support is denied', async () => {
  const f = fixture();
  act(() => {
    f.listeners[0].onState?.(state);
  });
  vi.spyOn(f.client, 'requestNativeHandover').mockRejectedValue(
    new AkilioHttpError('revoked', 403, {})
  );
  await act(() => f.hook.result.current.request());
  expect(f.hook.result.current.status).toBe('access_lost');
  expect(f.hook.result.current.blocked).toBe(true);
});
