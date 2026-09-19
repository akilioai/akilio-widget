import { act, cleanup, render, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MessageBubble } from './components/MessageBubble';
import {
  readLocalValue,
  useLocalString,
  writeLocalValue,
} from './hooks/storage';
import { AkilioClient } from './lib/client';
import { resolveCopy } from './lib/copy';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('keeps values and deletions usable when browser storage throws', () => {
  vi.spyOn(window.localStorage, 'getItem').mockImplementation(() => {
    throw new Error('blocked');
  });
  vi.spyOn(window.localStorage, 'setItem').mockImplementation(() => {
    throw new Error('quota');
  });
  vi.spyOn(window.localStorage, 'removeItem').mockImplementation(() => {
    throw new Error('blocked');
  });
  expect(readLocalValue('blocked-session')).toBeNull();
  writeLocalValue('blocked-session', 'conversation');
  expect(readLocalValue('blocked-session')).toBe('conversation');
  writeLocalValue('blocked-session', null);
  expect(readLocalValue('blocked-session')).toBeNull();
});

it('restores sessions without overwriting another project on a key change', () => {
  writeLocalValue('project-a', 'a');
  writeLocalValue('project-b', 'b');
  const hook = renderHook(({ key }) => useLocalString({ enabled: true, key }), {
    initialProps: { key: 'project-a' },
  });
  expect(hook.result.current[0]).toBe('a');
  hook.rerender({ key: 'project-b' });
  expect(hook.result.current[0]).toBe('b');
  expect(readLocalValue('project-a')).toBe('a');
  act(() => hook.result.current[1]('updated'));
  hook.unmount();
  const restored = renderHook(() =>
    useLocalString({ enabled: true, key: 'project-b' })
  );
  expect(restored.result.current[0]).toBe('updated');
});

it('provides French regional copy and neutral white-label defaults with custom translations', () => {
  expect(resolveCopy({ locale: 'fr-CA' }).submit).toBe('Envoyer');
  const neutral = resolveCopy({ locale: 'en', hideBranding: true });
  expect(JSON.stringify(neutral)).not.toContain('Akilio');
  expect(
    resolveCopy({
      locale: 'ar',
      hideBranding: true,
      overrides: { title: 'مساعد', submit: 'إرسال' },
    }).submit
  ).toBe('إرسال');
});

it('bootstraps anonymously and resumes with the rotated continuation credential', async () => {
  const fetchImpl = vi.fn(
    async (_input: RequestInfo | URL, _init?: RequestInit) =>
      new Response(
        JSON.stringify({
          token: 'access',
          expires_in: 300,
          continuation_token: 'resume-me',
        }),
        { status: 200 }
      )
  );
  const options = {
    apiBaseUrl: 'https://session.test',
    mode: 'floating' as const,
    locale: 'en',
    fetchImpl,
  };
  await new AkilioClient(options).prepareWidgetToken('anonymous-core-test');
  expect(JSON.parse(String(fetchImpl.mock.calls[0]?.[1]?.body))).toEqual({
    anonymous: true,
  });
  await new AkilioClient(options).prepareWidgetToken('anonymous-core-test');
  expect(JSON.parse(String(fetchImpl.mock.calls[1]?.[1]?.body))).toEqual({
    continuation_token: 'resume-me',
  });
});

it('uses an explicit integration instead of browser auto-detection', async () => {
  const fetchImpl = vi.fn(
    async (_input: RequestInfo | URL, _init?: RequestInit) =>
      new Response(JSON.stringify({}), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
  );
  await new AkilioClient({
    apiBaseUrl: 'https://api.example.test',
    mode: 'floating',
    locale: 'en',
    integration: 'shopify',
    fetchImpl,
  }).getProjectConfig('public-key');

  expect(JSON.parse(String(fetchImpl.mock.calls[0]?.[1]?.body))).toMatchObject({
    widget: { integration: 'shopify' },
  });
});

it('hides Akilio marks in white-label answers and confirmation cards', () => {
  const view = render(
    <MessageBubble
      showBranding={false}
      locale='en'
      copy={resolveCopy({ hideBranding: true })}
      message={{
        id: 'white-label-answer',
        role: 'assistant',
        content: 'Hello',
        createdAt: new Date().toISOString(),
        agentTool: {
          tool_id: 'request-human',
          action: 'confirm_human_request',
        },
      }}
      onConfirmHumanRequest={async () => {}}
    />
  );
  expect(
    view.container.querySelector('.akilio-human-confirmation')
  ).not.toBeNull();
  expect(view.container.querySelector('[role="img"]')).toBeNull();
  expect(view.container.textContent).not.toContain('Akilio');
});
