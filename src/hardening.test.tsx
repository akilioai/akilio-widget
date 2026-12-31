import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AkilioWidget } from './AkilioWidget';
import { MarkdownAnswer } from './components/MarkdownAnswer';
import { customerErrorMessage } from './lib/client';
import { contrastRatio, readableColors } from './lib/colors';
import { publicPageUrl } from './lib/page-url';
import type { AkilioWidgetProps } from './types';
import { parseScriptOptions } from './vanilla';

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
  window.localStorage.clear();
});

const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status });

function setup(
  chat: () => Response,
  props: Partial<AkilioWidgetProps> = {},
  config: Record<string, unknown> = {}
) {
  const fetchImpl = vi.fn(
    async (input: RequestInfo | URL, _init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/config/')) return json({ name: 'Shop', ...config });
      if (url.includes('/widget-token/'))
        return json({ token: 't', expires_in: 900, continuation_token: 'c' });
      if (url.includes('/chat/')) return chat();
      if (url.includes('/capabilities/')) return json([]);
      return json({});
    }
  );
  const view = render(
    <AkilioWidget
      apiBaseUrl='https://api.test'
      widgetKey='hardening'
      locale='en'
      styleIsolation='none'
      defaultOpen
      streaming={false}
      enableLocalHistory={false}
      fetchImpl={fetchImpl as typeof fetch}
      {...props}
    />
  );
  return { fetchImpl, view };
}

const answer = () =>
  json({
    answer: 'Hi',
    content: { markdown: 'Hi' },
    message_id: 'm',
    conversation_id: 'c',
  });

describe('page addresses', () => {
  it.each([
    ['https://a.test/x?reset_token=S&email=a@b.co', 'https://a.test/x'],
    ['https://a.test/x#access_token=S', 'https://a.test/x'],
    ['https://user:pw@a.test/x', 'https://a.test/x'],
    ['https://a.test/?p=12&code=99', 'https://a.test/?p=12'],
    ['https://a.test/?p=a@b.co', 'https://a.test/'],
    ['https://a.test/x?variant=42', 'https://a.test/x?variant=42'],
    ['https://a.test/#/pricing', 'https://a.test/#/pricing'],
    ['https://a.test', 'https://a.test'],
    ['/relative?token=S', '/relative'],
  ])('reduces %s to %s', (input, expected) => {
    expect(publicPageUrl(input)).toBe(expected);
  });

  it('never sends private parameters to the service', async () => {
    window.history.replaceState(null, '', '/shop?reset_token=SECRET&p=7');
    const { fetchImpl } = setup(answer, {
      pageContext: () => ({ url: window.location.href, title: 'Shop' }),
    });
    await waitFor(() =>
      expect(window.AkilioWidget?.getState().ready).toBe(true)
    );
    await act(() => window.AkilioWidget!.ask('hello'));
    await act(() => window.AkilioWidget!.close());
    const bodies = fetchImpl.mock.calls.map(([, init]) =>
      String(init?.body || '')
    );
    expect(bodies.join()).not.toContain('SECRET');
    const chat = JSON.parse(bodies.find((body) => body.includes('"message"'))!);
    expect(chat.page.url).toBe(`${window.location.origin}/shop?p=7`);
    // The API rejects requests whose two page addresses differ.
    expect(chat.entry_context.page.url).toBe(chat.page.url);
  });
});

describe('answers', () => {
  it('links to images instead of loading them', () => {
    const { container } = render(
      <MarkdownAnswer
        content={
          '![a chart](https://evil.test/p.png?d=1) [![logo](https://evil.test/l.png)](https://ok.test) ![x](/local.png)'
        }
      />
    );
    expect(container.querySelector('img')).toBeNull();
    expect(
      [...container.querySelectorAll('a')].map((a) => [
        a.getAttribute('href'),
        a.textContent,
      ])
    ).toEqual([
      ['https://evil.test/p.png?d=1', 'a chart'],
      ['https://ok.test', 'logo'],
    ]);
  });

  it('keeps addresses in code unchanged and links plain ones', () => {
    const command = "curl https://api.test/v1/items -H 'x: 1'";
    const { container } = render(
      <MarkdownAnswer
        content={`Use \`https://api.test/v1\` or https://ok.test/help.\n\n\`\`\`bash\n${command}\n\`\`\``}
      />
    );
    expect(container.querySelector('p code')?.textContent).toBe(
      'https://api.test/v1'
    );
    expect(container.querySelector('pre')?.textContent?.trim()).toBe(command);
    const links = container.querySelectorAll('a');
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute('href')).toBe('https://ok.test/help');
  });
});

describe('errors', () => {
  it.each([
    [
      'an HTML error page',
      () => new Response('<html><h1>502</h1></html>', { status: 502 }),
      'Unable to get an answer right now.',
    ],
    [
      'a network failure',
      () => {
        throw new TypeError('Failed to fetch');
      },
      'Unable to get an answer right now.',
    ],
    [
      'an explanation from the API',
      () => json({ detail: 'Monthly limit reached.' }, 403),
      'Monthly limit reached.',
    ],
  ])('shows suitable text for %s', async (_name, chat, expected) => {
    const { view } = setup(chat);
    await waitFor(() =>
      expect(window.AkilioWidget?.getState().ready).toBe(true)
    );
    await act(() => window.AkilioWidget!.ask('hello').catch(() => undefined));
    expect(
      view.container.querySelector('.akilio-bubble--error')?.textContent
    ).toContain(expected);
    expect(view.container.textContent).not.toMatch(/<html>|Failed to fetch/);
  });

  it('ignores errors that did not come from the API', () => {
    expect(customerErrorMessage(new Error('internal'))).toBeUndefined();
  });
});

describe('consent', () => {
  const options = (attributes: Record<string, string> = {}) => {
    const script = document.createElement('script');
    Object.assign(script.dataset, { widgetKey: 'hardening', ...attributes });
    return parseScriptOptions(script);
  };

  it('leaves the workspace setting in charge unless the site sets it', () => {
    expect(options().requireConsent).toBeUndefined();
    expect(options({ requireConsent: 'true' }).requireConsent).toBe(true);
    expect(options({ requireConsent: 'false' }).requireConsent).toBe(false);
  });

  it('asks for consent when only the workspace requires it', async () => {
    const { view } = setup(
      answer,
      { requireConsent: options().requireConsent },
      { require_consent: true }
    );
    const accept = await waitFor(() => {
      const button = view.container.querySelector('.akilio-privacy-accept');
      expect(button).not.toBeNull();
      return button!;
    });
    const input = view.container.querySelector('textarea')!;
    expect(input.disabled).toBe(true);
    fireEvent.click(accept);
    await waitFor(() => expect(input.disabled).toBe(false));
  });
});

describe('colors', () => {
  it.each(['#0f766e', '#facc15', '#fff', '#000', '#3b82f6', '#f97316', '#777'])(
    'keeps text readable with brand color %s',
    (primary) => {
      const colors = readableColors({
        primary,
        foreground: '#ffffff',
        hover: '#115e59',
        accent: '#2563eb',
      })!;
      for (const background of [primary, colors.hover, colors.bubbleEnd])
        expect(
          contrastRatio(colors.foreground, background)
        ).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(colors.textOnLight, '#fff')).toBeGreaterThan(4.5);
      expect(contrastRatio(colors.textOnDark, '#18181b')).toBeGreaterThan(4.5);
    }
  );

  it('keeps the default palette and ignores formats it cannot measure', () => {
    expect(
      readableColors({ primary: '#0f766e', hover: '#115e59' })
    ).toMatchObject({ foreground: '#ffffff', hover: '#115e59' });
    expect(readableColors({ primary: 'var(--brand)' })).toBeNull();
  });
});
