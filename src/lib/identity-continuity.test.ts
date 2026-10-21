import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readLocalValue, writeLocalValue } from '../hooks/storage';
import { AkilioClient } from './client';

vi.mock('../hooks/storage', () => ({
  readLocalValue: vi.fn(),
  writeLocalValue: vi.fn(),
}));

describe('anonymous identity continuity during access-token renewal', () => {
  let stored: string | null;
  beforeEach(() => {
    stored = null;
    vi.mocked(readLocalValue).mockImplementation(() => stored);
    vi.mocked(writeLocalValue).mockImplementation((_key, value) => {
      stored = value;
    });
    vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
  });
  afterEach(() => vi.restoreAllMocks());

  function fixture() {
    const fetchImpl = vi.fn().mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            token: 'access',
            expires_in: 3600,
            continuation_token: 'identity-a',
          }),
          { status: 200 }
        )
    );
    const client = new AkilioClient({
      apiBaseUrl: '/runtime',
      mode: 'floating',
      locale: 'en',
      fetchImpl,
    });
    return { client, fetchImpl };
  }

  it('keeps the active identity when another tab changes shared storage', async () => {
    const { client, fetchImpl } = fixture();
    await client.prepareWidgetToken('workspace');
    stored = 'identity-b';
    vi.mocked(Date.now).mockReturnValue(1_000_000 + 3601_000);
    await client.prepareWidgetToken('workspace');
    expect(JSON.parse(fetchImpl.mock.calls[1][1].body)).toEqual({
      continuation_token: 'identity-a',
    });
    expect(stored).toBe('identity-b');
  });

  it('keeps the active identity even when shared storage is cleared', async () => {
    const { client, fetchImpl } = fixture();
    await client.prepareWidgetToken('workspace');
    stored = null;
    vi.mocked(Date.now).mockReturnValue(1_000_000 + 3601_000);
    await client.prepareWidgetToken('workspace');
    expect(JSON.parse(fetchImpl.mock.calls[1][1].body)).toEqual({
      continuation_token: 'identity-a',
    });
  });

  it('uses the latest rotated credential on subsequent renewals', async () => {
    const { client, fetchImpl } = fixture();
    await client.prepareWidgetToken('workspace');
    fetchImpl.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          token: 'renewed',
          expires_in: 3600,
          continuation_token: 'identity-a-rotated',
        })
      )
    );
    vi.mocked(Date.now).mockReturnValue(1_000_000 + 3601_000);
    await client.prepareWidgetToken('workspace');
    vi.mocked(Date.now).mockReturnValue(1_000_000 + 7202_000);
    await client.prepareWidgetToken('workspace');
    expect(JSON.parse(fetchImpl.mock.calls[2][1].body)).toEqual({
      continuation_token: 'identity-a-rotated',
    });
  });

  it('explicit forget clears the pinned credential', async () => {
    const { client, fetchImpl } = fixture();
    await client.prepareWidgetToken('workspace');
    client.forgetAnonymousIdentity('workspace');
    await client.prepareWidgetToken('workspace');
    expect(JSON.parse(fetchImpl.mock.calls[1][1].body)).toEqual({
      anonymous: true,
    });
  });
});
