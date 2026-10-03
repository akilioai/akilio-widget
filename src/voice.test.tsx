import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { VoiceRecorder } from './components/VoiceRecorder';
import { AkilioClient } from './lib/client';
import { resolveCopy } from './lib/copy';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('uploads multipart audio with authentication and returns a completed private transcript', async () => {
  const fetchImpl = vi.fn().mockResolvedValue(
    new Response(
      JSON.stringify({
        id: 'voice-id',
        status: 'completed',
        transcript: 'What are your hours?',
        language: 'en',
        error: '',
      }),
      { status: 202 }
    )
  );
  const client = new AkilioClient({
    apiBaseUrl: 'https://api.test',
    mode: 'floating',
    locale: 'en',
    auth: {
      accessToken: 'widget-token',
      headers: { 'Content-Type': 'application/json' },
    },
    fetchImpl,
  });
  const result = await client.transcribeVoice(
    'workspace',
    'visitor',
    new Blob(['audio'], { type: 'audio/webm' })
  );
  expect(result).toEqual({
    id: 'voice-id',
    transcript: 'What are your hours?',
  });
  const init = fetchImpl.mock.calls[0][1] as RequestInit;
  expect(init.body).toBeInstanceOf(FormData);
  expect((init.headers as Record<string, string>).Authorization).toBe(
    'Bearer widget-token'
  );
  expect(
    (init.headers as Record<string, string>)['Content-Type']
  ).toBeUndefined();
});

it('polls an unfinished transcription and stops when cancelled', async () => {
  vi.useFakeTimers();
  const fetchImpl = vi.fn().mockResolvedValue(
    new Response(
      JSON.stringify({
        id: 'voice-id',
        status: 'pending',
        transcript: '',
        language: '',
        error: '',
      }),
      { status: 202 }
    )
  );
  const client = new AkilioClient({
    apiBaseUrl: 'https://api.test',
    mode: 'floating',
    locale: 'en',
    auth: { accessToken: 'widget-token' },
    fetchImpl,
  });
  const controller = new AbortController();
  const promise = client.transcribeVoice(
    'workspace',
    'visitor',
    new Blob(['audio']),
    controller.signal
  );
  const assertion = expect(promise).rejects.toMatchObject({
    name: 'AbortError',
  });
  await vi.advanceTimersByTimeAsync(0);
  controller.abort();
  await assertion;
  expect(fetchImpl).toHaveBeenCalledTimes(1);
});

it('releases microphone tracks after stopping, and sends only after explicit confirmation', async () => {
  const stop = vi.fn();
  const getUserMedia = vi
    .fn()
    .mockResolvedValue({ getTracks: () => [{ stop }] });
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia },
  });
  let recorder: FakeRecorder;
  class FakeRecorder {
    static isTypeSupported() {
      return true;
    }
    state = 'inactive';
    mimeType = 'audio/webm';
    onstop: (() => void) | null = null;
    onerror: (() => void) | null = null;
    ondataavailable: ((event: { data: Blob }) => void) | null = null;
    constructor() {
      recorder = this;
    }
    start() {
      this.state = 'recording';
    }
    stop() {
      this.state = 'inactive';
      this.ondataavailable?.({ data: new Blob(['audio']) });
      this.onstop?.();
    }
  }
  vi.stubGlobal('MediaRecorder', FakeRecorder);
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    value: vi.fn(() => 'blob:voice'),
  });
  Object.defineProperty(URL, 'revokeObjectURL', {
    configurable: true,
    value: vi.fn(),
  });
  const submit = vi.fn().mockResolvedValue(undefined);
  const copy = resolveCopy({ locale: 'en' });
  const rendered = render(
    <VoiceRecorder disabled={false} copy={copy} onSubmit={submit}>
      <textarea aria-label='Message draft' defaultValue='Keep this draft' />
    </VoiceRecorder>
  );
  fireEvent.click(screen.getByRole('button', { name: copy.recordVoice }));
  await screen.findByRole('button', { name: copy.stopVoice });
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(screen.getByText('0:00')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: copy.stopVoice }));
  expect(stop).toHaveBeenCalled();
  submit.mockClear();
  fireEvent.click(screen.getByRole('button', { name: copy.sendVoice }));
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
  expect(submit.mock.calls[0][0]).toBeInstanceOf(Blob);
  await screen.findByRole('textbox');
  fireEvent.click(screen.getByRole('button', { name: copy.recordVoice }));
  await screen.findByRole('button', { name: copy.stopVoice });
  fireEvent.click(screen.getByRole('button', { name: copy.cancelVoice }));
  expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe(
    'Keep this draft'
  );
  expect(screen.queryByRole('button', { name: copy.sendVoice })).toBeNull();
  rendered.unmount();
  expect(recorder!.state).toBe('inactive');
});

it('stops capture when consent becomes unavailable and rejects a late permission result', async () => {
  const stop = vi.fn();
  let resolvePermission!: (value: unknown) => void;
  const getUserMedia = vi.fn(
    () =>
      new Promise((resolve) => {
        resolvePermission = resolve;
      })
  );
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia },
  });
  vi.stubGlobal(
    'MediaRecorder',
    class {
      static isTypeSupported() {
        return true;
      }
    }
  );
  const copy = resolveCopy({ locale: 'en' });
  const submit = vi.fn();
  const { rerender } = render(
    <VoiceRecorder disabled={false} copy={copy} onSubmit={submit} />
  );
  fireEvent.click(screen.getByRole('button', { name: copy.recordVoice }));
  rerender(<VoiceRecorder disabled copy={copy} onSubmit={submit} />);
  await act(async () => {
    resolvePermission({ getTracks: () => [{ stop }] });
  });
  expect(stop).toHaveBeenCalledOnce();
  expect(submit).not.toHaveBeenCalled();
});

it('reuses the same voice upload ID after a network interruption', async () => {
  vi.stubGlobal('crypto', {
    randomUUID: vi.fn(() => '11111111-1111-4111-8111-111111111111'),
  });
  const fetchImpl = vi
    .fn()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          id: 'voice-id',
          status: 'completed',
          transcript: 'Hello',
          language: 'en',
          error: '',
        }),
        { status: 202 }
      )
    );
  const client = new AkilioClient({
    apiBaseUrl: 'https://api.test',
    mode: 'floating',
    locale: 'en',
    auth: { accessToken: 'widget-token' },
    fetchImpl,
  });
  const audio = new Blob(['audio'], { type: 'audio/webm' });
  await expect(
    client.transcribeVoice('workspace', 'visitor', audio)
  ).rejects.toThrow('offline');
  await client.transcribeVoice('workspace', 'visitor', audio);
  const first = fetchImpl.mock.calls[0][1].body as FormData;
  const second = fetchImpl.mock.calls[1][1].body as FormData;
  expect(first.get('request_id')).toBe('11111111-1111-4111-8111-111111111111');
  expect(second.get('request_id')).toBe(first.get('request_id'));
});
