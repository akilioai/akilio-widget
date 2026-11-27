import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { IdentityVerification } from './components/IdentityVerification';
import { AkilioClient, AkilioHttpError } from './lib/client';
import { resolveCopy } from './lib/copy';

const challenge = () => ({
  verification_id: 'challenge-1',
  status: 'pending',
  masked_identifier: 'a***@example.com',
  expires_at: new Date(Date.now() + 300000).toISOString(),
});
const session = () => ({
  authenticated: true,
  identity_id: 'identity',
  assurance_level: 'verified_email',
  verified_at: new Date().toISOString(),
  expires_at: new Date(Date.now() + 3600000).toISOString(),
});
const flush = async () => {
  await act(async () => {
    await Promise.resolve();
  });
};
function setup(
  requirement: {
    methods: string[];
    purpose?: 'identity' | 'step_up';
  } | null = { methods: ['email'] }
) {
  const client = {
    getIdentitySession: vi.fn().mockResolvedValue({ authenticated: false }),
    requestIdentityVerification: vi
      .fn()
      .mockImplementation(async () => challenge()),
    confirmIdentityVerification: vi.fn().mockResolvedValue({ verified: true }),
    resendIdentityVerification: vi.fn().mockImplementation(async () => ({
      ...challenge(),
      verification_id: 'challenge-2',
    })),
  };
  const onVerified = vi.fn();
  const onCancel = vi.fn();
  const props = {
    client: client as unknown as AkilioClient,
    widgetKey: 'workspace',
    subject: 'visitor',
    conversationId: 'conversation',
    copy: resolveCopy({ locale: 'en' }),
    requirement,
    onVerified,
    onCancel,
  };
  const view = render(<IdentityVerification {...props} />);
  return { client, props, view, onVerified, onCancel };
}
async function sendEmail() {
  fireEvent.change(screen.getByLabelText('Email address'), {
    target: { value: 'alice@example.com' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Send code' }));
  await flush();
}
async function confirm(code = '001234') {
  fireEvent.change(screen.getByLabelText('Verification code'), {
    target: { value: code },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Verify' }));
  await flush();
}
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});
describe('identity verification card', () => {
  it('uses masked email and preserves leading zeros without keeping codes in the DOM', async () => {
    const { client, onVerified } = setup();
    await sendEmail();
    expect(
      screen.getByText('We sent a code to a***@example.com.')
    ).toBeTruthy();
    client.confirmIdentityVerification.mockResolvedValueOnce({
      verified: false,
    });
    await confirm();
    expect(
      client.confirmIdentityVerification.mock.calls[0].slice(0, 5)
    ).toEqual([
      'workspace',
      'visitor',
      'conversation',
      'challenge-1',
      '001234',
    ]);
    expect(
      (screen.getByLabelText('Verification code') as HTMLInputElement).value
    ).toBe('');
    expect(screen.getByRole('alert').textContent).toMatch(/not accepted/);
    expect(onVerified).not.toHaveBeenCalled();
    client.getIdentitySession.mockResolvedValue(session());
    await confirm();
    expect(screen.getByRole('status').textContent).toContain('Email verified');
    expect(onVerified).toHaveBeenCalledTimes(1);
  });
  it('shows six OTP slots and only enables verification for a complete numeric code', async () => {
    const { client, onVerified } = setup();
    await sendEmail();
    const input = screen.getByLabelText('Verification code') as HTMLInputElement;
    const verify = screen.getByRole('button', { name: 'Verify' }) as HTMLButtonElement;
    const slots = input.parentElement?.querySelectorAll('.akilio-identity-otp-slot');
    expect(slots).toHaveLength(6);
    expect(input.autocomplete).toBe('one-time-code');
    fireEvent.change(input, { target: { value: '00x1' } });
    expect(input.value).toBe('001');
    expect(verify.disabled).toBe(true);
    fireEvent.click(verify);
    expect(client.confirmIdentityVerification).not.toHaveBeenCalled();

    client.getIdentitySession.mockResolvedValue(session());
    await confirm('001-234');
    expect(client.confirmIdentityVerification.mock.calls[0][4]).toBe('001234');
    expect(onVerified).toHaveBeenCalledOnce();
  });
  it('rejects a confirmation without a valid authoritative session', async () => {
    const { client, onVerified } = setup();
    await sendEmail();
    client.getIdentitySession.mockResolvedValue({
      ...session(),
      expires_at: 'invalid',
    });
    await confirm();
    expect(onVerified).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toMatch(/unavailable/i);
  });
  it('restores verification and expires the badge', async () => {
    vi.useFakeTimers();
    const { client } = setup(null);
    client.getIdentitySession.mockResolvedValue(session());
    // Remount to request the current server session.
    cleanup();
    render(
      <IdentityVerification
        client={client as unknown as AkilioClient}
        widgetKey='workspace'
        conversationId='conversation'
        copy={resolveCopy({})}
        onVerified={() => {}}
        onCancel={() => {}}
      />
    );
    await flush();
    expect(screen.getByRole('status').textContent).toContain('Email verified');
    await act(async () => {
      vi.advanceTimersByTime(3601000);
    });
    expect(
      screen.getByRole('button', { name: 'Verify your email' })
    ).toBeTruthy();
  });
  it('does not let a late existing session bypass a step-up request', async () => {
    const { client, props, view } = setup(null);
    let release: (v: unknown) => void = () => {};
    client.getIdentitySession.mockImplementation(
      () =>
        new Promise((resolve) => {
          release = resolve;
        })
    );
    view.rerender(<IdentityVerification {...props} conversationId='other' />);
    view.rerender(
      <IdentityVerification
        {...props}
        conversationId='other'
        requirement={{ methods: ['email'], purpose: 'step_up' }}
      />
    );
    await act(async () => release(session()));
    await sendEmail();
    expect(
      client.requestIdentityVerification.mock.calls[
        client.requestIdentityVerification.mock.calls.length - 1
      ]?.[4]
    ).toBe('step_up');
  });
  it('resends after cooldown and confirms against the replacement challenge', async () => {
    vi.useFakeTimers();
    const { client } = setup();
    await sendEmail();
    expect(
      (screen.getByRole('button', { name: /Resend code/ }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
    await act(async () => vi.advanceTimersByTime(61000));
    fireEvent.click(screen.getByRole('button', { name: /Resend code/ }));
    await flush();
    await confirm();
    expect(client.confirmIdentityVerification.mock.calls[0][3]).toBe(
      'challenge-2'
    );
  });
  it('shows provider unavailability without exposing provider payloads', async () => {
    const { client } = setup();
    client.requestIdentityVerification.mockRejectedValue(
      new AkilioHttpError('provider credential secret', 503, {
        detail: 'secret',
      })
    );
    await sendEmail();
    expect(screen.getByRole('alert').textContent).toMatch(/unavailable/i);
    expect(document.body.textContent).not.toContain('secret');
  });
  it('honors retry-after and prevents requesting again during cooldown', async () => {
    vi.useFakeTimers();
    const { client } = setup();
    client.requestIdentityVerification.mockRejectedValueOnce(
      new AkilioHttpError('limited', 429, {}, 120)
    );
    await sendEmail();
    expect(screen.getByRole('alert').textContent).toMatch(/wait/i);
    expect(
      (screen.getByRole('button', { name: 'Send code' }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
    await act(async () => vi.advanceTimersByTime(121000));
    expect(
      (screen.getByRole('button', { name: 'Send code' }) as HTMLButtonElement)
        .disabled
    ).toBe(false);
  });
  it('prevents confirming expired codes', async () => {
    vi.useFakeTimers();
    const { client } = setup();
    await sendEmail();
    await act(async () => vi.advanceTimersByTime(301000));
    expect(
      (
        screen.getByRole('button', {
          name: 'Verify',
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
    expect(client.confirmIdentityVerification).not.toHaveBeenCalled();
  });
  it('cancels pending work and ignores its late response', async () => {
    const { client, onCancel } = setup();
    let release: (v: unknown) => void = () => {};
    client.requestIdentityVerification.mockImplementation(
      () =>
        new Promise((resolve) => {
          release = resolve;
        })
    );
    await sendEmail();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await act(async () => release(challenge()));
    expect(onCancel).toHaveBeenCalledOnce();
    expect(screen.queryByLabelText('Verification code')).toBeNull();
    expect(client.requestIdentityVerification.mock.calls[0][5].aborted).toBe(
      true
    );
  });
  it('provides French copy and host copy overrides', () => {
    const { props, view } = setup();
    view.rerender(
      <IdentityVerification
        {...props}
        copy={resolveCopy({
          locale: 'fr-CA',
          overrides: { identityTitle: 'Mon identité' },
        })}
      />
    );
    expect(screen.getByRole('heading', { name: 'Mon identité' })).toBeTruthy();
    expect(screen.getByLabelText('Adresse e-mail')).toBeTruthy();
  });
});

it('uses dedicated authenticated scoped API requests, never chat, with string codes', async () => {
  const fetchImpl = vi.fn(
    async () =>
      new Response(JSON.stringify({ authenticated: false }), { status: 200 })
  );
  const client = new AkilioClient({
    apiBaseUrl: 'https://identity.test/public/api/v1',
    auth: { accessToken: 'token' },
    mode: 'floating',
    locale: 'en',
    fetchImpl,
  });
  await client.requestIdentityVerification(
    'a/b',
    'visitor',
    'conv?',
    'alice@example.com'
  );
  await client.confirmIdentityVerification(
    'a/b',
    'visitor',
    'conv?',
    'id/1',
    '001234'
  );
  await client.resendIdentityVerification('a/b', 'visitor', 'conv?', 'id/1');
  await client.getIdentitySession('a/b', 'visitor', 'conv?');
  const calls = fetchImpl.mock.calls as unknown as [string, RequestInit][];
  expect(calls.map(([url]) => url)).toEqual([
    'https://identity.test/public/api/v1/customer-identity/verifications/',
    'https://identity.test/public/api/v1/customer-identity/verifications/id%2F1/confirm/',
    'https://identity.test/public/api/v1/customer-identity/verifications/id%2F1/resend/',
    'https://identity.test/public/api/v1/customer-identity/session/?workspace_key=a%2Fb&conversation_id=conv%3F',
  ]);
  expect(JSON.parse(calls[1][1].body as string)).toEqual({
    workspace_key: 'a/b',
    conversation_id: 'conv?',
    code: '001234',
  });
  expect(calls.every(([, options]) => options.cache === 'no-store')).toBe(true);
});

it('offers configured methods, clears email when switching, and verifies a phone on WhatsApp', async () => {
  const { client, onVerified } = setup({ methods: ['email', 'phone'] });
  expect(
    screen.getByRole('heading', { name: 'Verify your identity' })
  ).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Email address'), {
    target: { value: 'private@example.com' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Phone number' }));
  const input = screen.getByLabelText('Phone number') as HTMLInputElement;
  expect(input.value).toBe('');
  expect(input.type).toBe('tel');
  client.requestIdentityVerification.mockResolvedValue({
    ...challenge(),
    masked_identifier: '+•••••••2671',
    identifier_type: 'phone',
  });
  fireEvent.change(input, { target: { value: '+1 (415) 555-2671' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send code' }));
  await flush();
  expect(client.requestIdentityVerification.mock.calls[0][6]).toBe('phone');
  expect(screen.getByRole('heading', { name: 'Check WhatsApp' })).toBeTruthy();
  expect(document.body.textContent).not.toContain('private@example.com');
  client.getIdentitySession.mockResolvedValue({
    ...session(),
    assurance_level: 'verified_phone',
  });
  await confirm();
  expect(screen.getByRole('status').textContent).toContain(
    'Phone number verified'
  );
  expect(onVerified).toHaveBeenCalledOnce();
});

it('accepts a phone-only requirement and hides methods the backend has not offered', async () => {
  setup({ methods: ['phone'] });
  expect(screen.queryByLabelText('Email address')).toBeNull();
  expect(screen.getByLabelText('Phone number')).toBeTruthy();
});

it('uses configured methods for the manual entry and hides disabled verification', () => {
  const { props, view } = setup(null);
  view.rerender(
    <IdentityVerification {...props} availableMethods={['phone']} />
  );
  fireEvent.click(screen.getByRole('button', { name: 'Verify your identity' }));
  expect(screen.getByLabelText('Phone number')).toBeTruthy();
  view.rerender(<IdentityVerification {...props} availableMethods={[]} />);
  expect(screen.queryByRole('button', { name: 'Send code' })).toBeNull();
});
