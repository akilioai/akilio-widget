import { describe, expect, it, vi } from 'vitest';
import { AkilioClient } from './client';
import {
  NativeProtocolError,
  subscribeNativeConversation,
  type NativeHandoverState,
  type NativeHistoryPage,
} from './native-handover';

const state: NativeHandoverState = {
  handling_state: 'human',
  resolution: 'unresolved',
  episode_id: 'episode',
  revision: 2,
  staff_label: 'Support',
};
const message = (id: string) => ({
  id,
  role: 'agent' as const,
  content: `Reply ${id}`,
  format: 'plain_text' as const,
  author_label: 'Support',
  created_at: '2026-11-05T12:00:00Z',
});
const page = (): NativeHistoryPage => ({
  messages: [message('one')],
  state,
  has_more: true,
  next_cursor: 'older',
  replay_cursor: 'resume',
});
function response(text: string, chunkSize = 4096) {
  const bytes = new TextEncoder().encode(text);
  let offset = 0;
  return new Response(
    new ReadableStream({
      pull(controller) {
        if (offset >= bytes.length) {
          controller.close();
          return;
        }
        controller.enqueue(bytes.slice(offset, (offset += chunkSize)));
      },
    }),
    { headers: { 'Content-Type': 'text/event-stream' } }
  );
}
function frame(event: string, data: unknown, id?: string) {
  return `${id ? `id: ${id}\r\n` : ''}event: ${event}\r\ndata: ${JSON.stringify(data)}\r\n\r\n`;
}

describe('native conversation transport', () => {
  it('loads one bounded window then subscribes, and parses arbitrarily split frames', async () => {
    const controller = new AbortController();
    const history = vi.fn().mockResolvedValue(page());
    const events = vi
      .fn()
      .mockResolvedValue(
        response(
          frame('message', { message: message('two'), state }, 'event-two') +
            frame('checkpoint', {}, 'checkpoint'),
          1
        )
      );
    const received: string[] = [];
    const cursors: string[] = [];
    const info = vi.fn();
    const subscription = subscribeNativeConversation(
      { history, events, wait: async () => controller.abort() },
      {
        signal: controller.signal,
        onMessage: (m) => {
          received.push(m.id);
        },
        onHistoryInfo: info,
        onCursor: (c) => {
          cursors.push(c);
        },
      }
    );
    await subscription.done;
    expect(history).toHaveBeenCalledTimes(1);
    expect(events).toHaveBeenCalledWith('resume', expect.any(AbortSignal));
    expect(received).toEqual(['one', 'two']);
    expect(cursors).toEqual(['resume', 'event-two', 'checkpoint']);
    expect(info).toHaveBeenCalledWith({ olderCursor: 'older', hasMore: true });
  });

  it('deduplicates replayed messages and resumes the last processed frame', async () => {
    const controller = new AbortController();
    let waits = 0;
    const events = vi
      .fn()
      .mockResolvedValueOnce(
        response(frame('message', { message: message('two') }, 'event-two'))
      )
      .mockResolvedValueOnce(
        response(
          frame('message', { message: message('two') }, 'event-two') +
            frame('message', { message: message('three') }, 'event-three')
        )
      );
    const received: string[] = [];
    const subscription = subscribeNativeConversation(
      {
        history: vi.fn().mockResolvedValue(page()),
        events,
        wait: async () => {
          if (++waits >= 2) controller.abort();
        },
      },
      {
        signal: controller.signal,
        onMessage: (m) => {
          received.push(m.id);
        },
      }
    );
    await subscription.done;
    expect(received).toEqual(['one', 'two', 'three']);
    expect(events.mock.calls[1][0]).toBe('event-two');
  });

  it('does not advance a cursor when a handler fails', async () => {
    const onCursor = vi.fn();
    const sub = subscribeNativeConversation(
      {
        history: vi.fn(),
        events: vi
          .fn()
          .mockResolvedValue(
            response(frame('message', { message: message('two') }, 'next'))
          ),
      },
      {
        cursor: 'before',
        onMessage: () => {
          throw new Error('Local persistence failed');
        },
        onCursor,
      }
    );
    await expect(sub.done).rejects.toThrow('Local persistence failed');
    expect(onCursor).not.toHaveBeenCalled();
  });

  it('discards a truncated frame and never acknowledges it', async () => {
    const controller = new AbortController();
    const onCursor = vi.fn();
    const onMessage = vi.fn();
    const sub = subscribeNativeConversation(
      {
        history: vi.fn(),
        events: vi
          .fn()
          .mockResolvedValue(
            response(
              frame('message', { message: message('two') }, 'truncated').slice(
                0,
                -4
              )
            )
          ),
        wait: async () => controller.abort(),
      },
      {
        cursor: 'before',
        signal: controller.signal,
        onMessage,
        onCursor,
      }
    );
    await sub.done;
    expect(onCursor).not.toHaveBeenCalled();
    expect(onMessage).not.toHaveBeenCalled();
  });

  it('recovers expired replay via bounded snapshot and deduplicates its overlap', async () => {
    const controller = new AbortController();
    let waits = 0;
    const history = vi.fn().mockResolvedValue(page());
    const events = vi
      .fn()
      .mockResolvedValueOnce(
        response(frame('reset', { history_cursor: 'recovery' }))
      )
      .mockResolvedValueOnce(
        response(frame('message', { message: message('one') }, 'after-reset'))
      );
    const onMessage = vi.fn();
    const sub = subscribeNativeConversation(
      {
        history,
        events,
        wait: async () => {
          if (++waits >= 2) controller.abort();
        },
      },
      { cursor: 'expired', signal: controller.signal, onMessage }
    );
    await sub.done;
    expect(history).toHaveBeenCalledWith('recovery', expect.any(AbortSignal));
    expect(onMessage).toHaveBeenCalledTimes(1);
    expect(events.mock.calls[1][0]).toBe('resume');
  });

  it('stops on revoked credentials instead of selecting another identity', async () => {
    const events = vi
      .fn()
      .mockRejectedValue(Object.assign(new Error('Revoked'), { status: 401 }));
    const history = vi.fn();
    const status = vi.fn();
    const sub = subscribeNativeConversation(
      { history, events },
      { cursor: 'before', onMessage: vi.fn(), onStatus: status }
    );
    await expect(sub.done).rejects.toThrow('Revoked');
    expect(history).not.toHaveBeenCalled();
    expect(events).toHaveBeenCalledTimes(1);
    expect(status).toHaveBeenCalledWith('access_lost');
  });

  it('handles bearer expiry by reconnecting with the existing cursor', async () => {
    const controller = new AbortController();
    let waits = 0;
    const events = vi
      .fn()
      .mockResolvedValueOnce(
        response(
          frame('access_revoked', { code: 'session_expired_or_revoked' })
        )
      )
      .mockResolvedValueOnce(
        response(frame('message', { message: message('two') }, 'new'))
      );
    const onMessage = vi.fn();
    const sub = subscribeNativeConversation(
      {
        history: vi.fn(),
        events,
        wait: async () => {
          if (++waits === 2) controller.abort();
        },
      },
      { cursor: 'before', signal: controller.signal, onMessage }
    );
    await sub.done;
    expect(events.mock.calls[1][0]).toBe('before');
    expect(onMessage).toHaveBeenCalledTimes(1);
  });

  it('does not downgrade ownership state when replay is older than the snapshot', async () => {
    const controller = new AbortController();
    const states: number[] = [];
    const sub = subscribeNativeConversation(
      {
        history: vi
          .fn()
          .mockResolvedValue({ ...page(), state: { ...state, revision: 5 } }),
        events: vi
          .fn()
          .mockResolvedValue(
            response(
              frame('handover', { state: { ...state, revision: 2 } }, 'old')
            )
          ),
        wait: async () => controller.abort(),
      },
      {
        signal: controller.signal,
        onMessage: vi.fn(),
        onState: (s) => {
          states.push(s.revision);
        },
      }
    );
    await sub.done;
    expect(states).toEqual([5]);
  });

  it('retries transient startup snapshot failures with backoff', async () => {
    const controller = new AbortController();
    const history = vi
      .fn()
      .mockRejectedValueOnce(Object.assign(new Error('Down'), { status: 503 }))
      .mockResolvedValue(page());
    const wait = vi.fn(async () => {
      if (history.mock.calls.length > 1) controller.abort();
    });
    const sub = subscribeNativeConversation(
      {
        history,
        events: vi.fn().mockResolvedValue(response(frame('reconnect', {}))),
        wait,
      },
      { signal: controller.signal, onMessage: vi.fn() }
    );
    await sub.done;
    expect(history).toHaveBeenCalledTimes(2);
    expect(wait).toHaveBeenCalled();
  });

  it('cancels an idle reader and cleans up on close', async () => {
    const cancel = vi.fn();
    const res = new Response(new ReadableStream({ cancel }), {
      headers: { 'Content-Type': 'text/event-stream' },
    });
    const events = vi.fn().mockResolvedValue(res);
    const sub = subscribeNativeConversation(
      { history: vi.fn(), events },
      { cursor: 'before', onMessage: vi.fn() }
    );
    await vi.waitFor(() => expect(res.body?.locked).toBe(true));
    sub.close();
    await sub.done;
    expect(cancel).toHaveBeenCalled();
    expect(res.body?.locked).toBe(false);
  });

  it('rejects malformed or oversized events without retrying indefinitely', async () => {
    const events = vi
      .fn()
      .mockResolvedValue(
        response('event: message\ndata: ' + 'x'.repeat(131073))
      );
    const sub = subscribeNativeConversation(
      { history: vi.fn(), events },
      { cursor: 'before', onMessage: vi.fn() }
    );
    await expect(sub.done).rejects.toBeInstanceOf(NativeProtocolError);
    expect(events).toHaveBeenCalledTimes(1);
  });

  it('does not reject a large chunk containing individually bounded frames', async () => {
    const controller = new AbortController();
    const frames = Array.from({ length: 80 }, (_, i) =>
      frame(
        'message',
        { message: { ...message(String(i)), content: 'x'.repeat(2000) } },
        `cursor-${i}`
      )
    ).join('');
    const onMessage = vi.fn();
    const sub = subscribeNativeConversation(
      {
        history: vi.fn(),
        events: vi.fn().mockResolvedValue(response(frames, 1000000)),
        wait: async () => controller.abort(),
      },
      { cursor: 'before', signal: controller.signal, onMessage }
    );
    await sub.done;
    expect(onMessage).toHaveBeenCalledTimes(80);
  });

  it('uses authenticated SDK methods with credentials in headers, never URLs', async () => {
    const token = {
      token: 'BEARER_SECRET',
      token_type: 'Bearer',
      expires_in: 900,
      continuation_token: 'CONTINUATION_SECRET',
    };
    const controller = new AbortController();
    const fetch = vi.fn(async (url: RequestInfo | URL) => {
      if (String(url).includes('widget-token'))
        return new Response(JSON.stringify(token), { status: 200 });
      if (String(url).includes('/messages/'))
        return new Response(JSON.stringify(page()), { status: 200 });
      if (String(url).includes('/events/'))
        return new Response(new ReadableStream({ cancel() {} }), {
          headers: { 'Content-Type': 'text/event-stream' },
        });
      return new Response(JSON.stringify(state), { status: 200 });
    });
    const client = new AkilioClient({
      apiBaseUrl: 'https://api.example.com/public/api/v1',
      mode: 'drawer',
      locale: 'en',
      fetchImpl: fetch as typeof globalThis.fetch,
    });
    await client.requestNativeHandover('widget', 'conversation', 'request-key');
    const sub = client.watchNativeConversation('widget', 'conversation', {
      signal: controller.signal,
      onMessage: vi.fn(),
    });
    await vi.waitFor(() =>
      expect(
        fetch.mock.calls.some((call) => String(call[0]).includes('/events/'))
      ).toBe(true)
    );
    sub.close();
    await sub.done;
    for (const call of fetch.mock.calls)
      expect(String(call[0])).not.toMatch(
        /BEARER_SECRET|CONTINUATION_SECRET|resume/
      );
    const eventCall = fetch.mock.calls.find((call) =>
      String(call[0]).includes('/events/')
    )!;
    const init = (eventCall as unknown as [unknown, RequestInit])[1];
    expect((init.headers as Record<string, string>).Authorization).toBe(
      'Bearer BEARER_SECRET'
    );
    expect((init.headers as Record<string, string>)['Last-Event-ID']).toBe(
      'resume'
    );
  });
});

it('does not retry an invalid replay cursor forever', async () => {
  const events = vi.fn().mockResolvedValue(
    new Response('{}', {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    })
  );
  const sub = subscribeNativeConversation(
    { history: vi.fn(), events },
    { cursor: 'wrong-scope', onMessage: vi.fn() }
  );
  await expect(sub.done).rejects.toMatchObject({ status: 400 });
  expect(events).toHaveBeenCalledTimes(1);
});

it('exposes analytics only for new live messages, excluding history and replay', async () => {
  const controller = new AbortController();
  const facts = {
    schema_version: '1.0' as const,
    assistant_message_id: '00000000-0000-4000-8000-000000000002',
    response_kind: 'answer' as const,
  };
  const old = {
    ...message('old'),
    role: 'assistant' as const,
    analytics_facts: facts,
  };
  const fresh = { ...old, id: 'fresh' };
  const live = vi.fn();
  const subscription = subscribeNativeConversation(
    {
      history: async () => ({ ...page(), messages: [old] }),
      events: async () =>
        response(
          frame('message', { message: old }, 'old-cursor') +
            frame('message', { message: fresh }, 'fresh-cursor') +
            frame('message', { message: fresh }, 'replayed-cursor')
        ),
      wait: async () => {
        controller.abort();
      },
    },
    { signal: controller.signal, onMessage: vi.fn(), onLiveMessage: live }
  );
  await subscription.done;
  expect(live).toHaveBeenCalledOnce();
  expect(live).toHaveBeenCalledWith(fresh);
});
