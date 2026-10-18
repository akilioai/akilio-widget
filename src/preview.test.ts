import { describe, expect, it, vi } from 'vitest';
import { AkilioClient } from './lib/client';

describe('host-managed widget configuration', () => {
  it('authenticates configuration and uses a fresh host token on subsequent calls', async () => {
    const fetchImpl = vi
      .fn()
      .mockImplementation(async () => new Response('{}', { status: 200 }));
    const getAccessToken = vi
      .fn()
      .mockResolvedValueOnce('draft-token')
      .mockResolvedValueOnce('renewed-token');
    const client = new AkilioClient({
      apiBaseUrl: '/runtime',
      mode: 'inline',
      locale: 'en',
      auth: { getAccessToken },
      fetchImpl,
    });
    await client.getProjectConfig('workspace');
    await client.getProjectConfig('workspace');
    expect(fetchImpl.mock.calls[0][1].headers.Authorization).toBe(
      'Bearer draft-token'
    );
    expect(fetchImpl.mock.calls[1][1].headers.Authorization).toBe(
      'Bearer renewed-token'
    );
    expect(fetchImpl.mock.calls[0][0]).toBe(
      '/runtime/workspaces/workspace/config/'
    );
  });
  it('keeps ordinary configuration bootstrap anonymous', async () => {
    const fetchImpl = vi
      .fn()
      .mockImplementation(async () => new Response('{}', { status: 200 }));
    const client = new AkilioClient({
      apiBaseUrl: '/runtime',
      mode: 'inline',
      locale: 'en',
      fetchImpl,
    });
    await client.getProjectConfig('workspace');
    expect(fetchImpl.mock.calls[0][1].headers.Authorization).toBeUndefined();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
