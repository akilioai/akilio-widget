import { describe, expect, it, vi } from 'vitest';
import type { AkilioChatRequest } from '../types';
import {
  AkilioClient,
  AkilioHttpError,
  AkilioStreamError,
  recoverMissingConversation,
} from './client';

const request = {
  message: 'Hello',
  conversation_id: 'old',
  context_id: 'old-context',
} as AkilioChatRequest;

describe('missing conversation recovery', () => {
  it('preserves the reason from an actual French SSE response', async () => {
    const client = new AkilioClient({
      apiBaseUrl: '/runtime',
      mode: 'inline',
      locale: 'fr',
      auth: { getAccessToken: async () => 'token' },
      fetchImpl: vi
        .fn()
        .mockResolvedValue(
          new Response(
            'event: error\ndata: {"code":"stream_failed","error_code":"conversation_not_found","detail":"Conversation introuvable","retryable":false}\n\n',
            { headers: { 'Content-Type': 'text/event-stream' } }
          )
        ),
    });
    await expect(
      client.sendMessageStream('workspace', undefined, request)
    ).rejects.toMatchObject({
      code: 'stream_failed',
      errorCode: 'conversation_not_found',
      message: 'Conversation introuvable',
    });
  });

  it.each([
    new AkilioStreamError(
      'stream_failed',
      'Conversation not found',
      'conversation_not_found'
    ),
    new AkilioStreamError(
      'stream_failed',
      'Conversation introuvable',
      'conversation_not_found'
    ),
    new AkilioHttpError('Conversation introuvable', 404, {
      error_code: 'conversation_not_found',
    }),
  ])(
    'retries a rejected conversation once without stale IDs',
    async (error) => {
      const send = vi
        .fn()
        .mockRejectedValueOnce(error)
        .mockResolvedValueOnce('answer');
      const reset = vi.fn();
      expect(await recoverMissingConversation(request, send, reset)).toBe(
        'answer'
      );
      expect(reset).toHaveBeenCalledOnce();
      expect(send.mock.calls[1][0]).toEqual({ message: 'Hello' });
      expect(request.conversation_id).toBe('old');
    }
  );

  it('does not loop when retry fails', async () => {
    const error = new AkilioStreamError(
      'stream_failed',
      'Conversation introuvable',
      'conversation_not_found'
    );
    const send = vi.fn().mockRejectedValue(error);
    await expect(
      recoverMissingConversation(request, send, vi.fn())
    ).rejects.toBe(error);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it.each([
    new Error('Network unavailable'),
    new AkilioStreamError('stream_failed', 'Conversation not found'),
    new AkilioStreamError('conversation_not_found', 'Conversation not found'),
    new AkilioHttpError('Conversation not found', 404, {}),
    new AkilioStreamError('stream_failed', 'Provider failed'),
    new AkilioHttpError('Not found', 404, {}),
    new AkilioHttpError('Conversation not found', 403, {}),
  ])('does not retry unrelated errors', async (error) => {
    const send = vi.fn().mockRejectedValue(error);
    const reset = vi.fn();
    await expect(recoverMissingConversation(request, send, reset)).rejects.toBe(
      error
    );
    expect(send).toHaveBeenCalledOnce();
    expect(reset).not.toHaveBeenCalled();
  });

  it('clears a stale session but never replays a confirmation', async () => {
    const error = new AkilioStreamError(
      'stream_failed',
      'Conversation introuvable',
      'conversation_not_found'
    );
    const send = vi.fn().mockRejectedValue(error);
    const reset = vi.fn();
    await expect(
      recoverMissingConversation(
        { ...request, capability_confirmation_id: 'confirm' },
        send,
        reset
      )
    ).rejects.toBe(error);
    expect(send).toHaveBeenCalledOnce();
    expect(reset).toHaveBeenCalledOnce();
  });
});

it('does not silently reset a negotiated native conversation', async () => {
  const send = vi
    .fn()
    .mockRejectedValue(
      new AkilioHttpError('missing', 404, { code: 'conversation_not_found' })
    );
  const reset = vi.fn();
  await expect(
    recoverMissingConversation(
      { workspace_key: 'widget', conversation_id: 'native', message: 'Hello' },
      send,
      reset,
      false
    )
  ).rejects.toThrow('missing');
  expect(reset).not.toHaveBeenCalled();
  expect(send).toHaveBeenCalledTimes(1);
});
