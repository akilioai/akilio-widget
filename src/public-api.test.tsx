// @vitest-environment jsdom

import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AkilioWidget } from './AkilioWidget';
import type {
  AkilioProjectConfig,
  AkilioPublicApiError,
  AkilioWidgetPolicy,
  AkilioWidgetProps,
} from './types';

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function streamResponse(
  answer = 'Streamed answer',
  finalOverrides: Record<string, unknown> = {}
) {
  const body = [
    'event: status\ndata: {"stage":"retrieval_started"}\n\n',
    `event: answer.delta\ndata: ${JSON.stringify({ delta: answer })}\n\n`,
    `event: final\ndata: ${JSON.stringify({ conversation_id: 'conversation-1', context_id: 'context-1', context_relation: 'initial', context_changed: false, message_id: 'message-1', response_type: 'answer', content: { markdown: answer }, sources: [], ...finalOverrides })}\n\n`,
    'event: done\ndata: {"ok":true}\n\n',
  ].join('');
  return new Response(body, {
    status: 200,
    headers: { 'content-type': 'text/event-stream' },
  });
}

function installFetch(
  options: {
    identityRequired?: boolean;
    identityMethods?: ('email' | 'phone')[];
    delayed?: boolean;
    delayedFeedback?: boolean;
    streamStatus?: number;
    widgetPolicy?: AkilioWidgetPolicy;
    capabilities?: AkilioProjectConfig['capabilities'];
    starterQuestions?: string[];
    welcomeMessage?: string;
    theme?: AkilioProjectConfig['theme_config'];
    defaultLanguage?: string;
    finalOverrides?: Record<string, unknown>;
    analytics?: AkilioProjectConfig['analytics'];
    widgetId?: string;
  } = {}
) {
  let identityConfirmed = false;
  let identityQuestions = 0;
  let release: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let releaseFeedback: (() => void) | undefined;
  const feedbackGate = new Promise<void>((resolve) => {
    releaseFeedback = resolve;
  });
  const fetchMock = vi.fn(
    async (input: RequestInfo | URL, _init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/customer-identity/session/'))
        return json({
          authenticated: identityConfirmed,
          identity_id: identityConfirmed ? 'identity' : null,
          assurance_level: identityConfirmed
            ? options.identityMethods?.[0] === 'phone'
              ? 'verified_phone'
              : 'verified_email'
            : null,
          verified_at: null,
          expires_at: identityConfirmed
            ? new Date(Date.now() + 3600000).toISOString()
            : null,
        });
      if (url.includes('/customer-identity/verifications/')) {
        if (url.endsWith('/confirm/')) {
          identityConfirmed = true;
          return json({ verified: true });
        }
        return json({
          verification_id: 'challenge',
          status: 'pending',
          masked_identifier:
            options.identityMethods?.[0] === 'phone'
              ? '+•••••••2671'
              : 'a***@example.com',
          expires_at: new Date(Date.now() + 300000).toISOString(),
        });
      }
      if (url.includes('/config/')) {
        return json({
          workspace_key: 'public-key',
          widget_id: options.widgetId,
          analytics: options.analytics,
          name: 'Akilio',
          slug: 'akilio',
          title: 'Ask Akilio',
          placeholder: 'Ask a question',
          starter_questions: options.starterQuestions || [],
          welcome_message: options.welcomeMessage,
          theme_config: options.theme || {},
          default_language: options.defaultLanguage || 'en',
          supported_languages: ['en'],
          widget_policy: options.widgetPolicy,
          capabilities: options.capabilities,
        });
      }
      if (url.endsWith('/capabilities/'))
        return json([
          {
            id: 'contact',
            code: 'start_contact_request',
            executable: true,
            requires_confirmation: false,
            input_schema: {},
          },
        ]);
      if (url.includes('/widget-token/'))
        return json({
          token: 'secret-token',
          expires_in: 300,
          continuation_token: 'test-continuation',
        });
      if (url.includes('/chat/stream/')) {
        if (options.streamStatus)
          return json({ detail: 'Unavailable' }, options.streamStatus);
        if (options.delayed) await gate;
        identityQuestions++;
        return streamResponse('Streamed answer', {
          ...options.finalOverrides,
          ...(options.identityRequired && identityQuestions === 1
            ? {
                identity_verification_required: {
                  methods: options.identityMethods || ['email'],
                  purpose: 'identity',
                },
              }
            : {}),
        });
      }
      if (url.endsWith('/chat/')) {
        return json({
          conversation_id: 'sync-1',
          context_id: 'context-1',
          context_relation: 'initial',
          context_changed: false,
          message_id: 'sync-message',
          response_type: 'answer',
          content: { markdown: 'Fallback answer' },
          sources: [],
        });
      }
      if (url.includes('/feedback/')) {
        if (options.delayedFeedback) await feedbackGate;
        return json({ ok: true, feedback_id: 'feedback-1' });
      }
      if (url.includes('/chat/contact-requests/')) {
        return json(
          {
            id: 'contact-request-1',
            status: 'open',
            created_at: new Date().toISOString(),
            handoff: {
              id: 'handoff-1',
              status: 'queued',
              created_at: new Date().toISOString(),
            },
          },
          201
        );
      }
      if (url.includes('/chat/handoffs/')) {
        return json(
          {
            id: 'contact-request-2',
            status: 'open',
            created_at: new Date().toISOString(),
            handoff: {
              id: 'handoff-2',
              status: 'queued',
              created_at: new Date().toISOString(),
            },
          },
          201
        );
      }
      throw new Error(`Unexpected request: ${url}`);
    }
  );
  vi.stubGlobal('fetch', fetchMock);
  return {
    fetchMock,
    release: () => release?.(),
    releaseFeedback: () => releaseFeedback?.(),
  };
}

async function mountWidget(options: Partial<AkilioWidgetProps> = {}) {
  const view = render(
    <AkilioWidget
      apiBaseUrl='https://api.example.test'
      widgetKey='public-key'
      styleIsolation='scoped'
      enableTour={false}
      enableLocalHistory={false}
      enableServerHistorySync={false}
      {...options}
    />
  );
  await waitFor(() => expect(window.AkilioWidget?.getState().ready).toBe(true));
  return view;
}

beforeEach(() => {
  window.localStorage.clear();
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: vi.fn(() => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
  Element.prototype.scrollTo = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('Akilio public API', () => {
  it('moves focus into chat and returns it to the launcher on Escape', async () => {
    installFetch();
    const view = await mountWidget();
    const launcher = view.container.querySelector<HTMLButtonElement>('.akilio-launcher')!;
    const panel = view.container.querySelector<HTMLElement>('.akilio-panel')!;
    expect(panel.hasAttribute('inert')).toBe(true);

    launcher.focus();
    fireEvent.click(launcher);
    expect(view.getByRole('dialog')).toBe(panel);
    expect(panel.hasAttribute('inert')).toBe(false);
    expect(document.activeElement).toBe(panel);

    fireEvent.keyDown(panel, { key: 'Escape' });
    expect(view.queryByRole('dialog')).toBeNull();
    expect(panel.hasAttribute('inert')).toBe(true);
    expect(document.activeElement).toBe(launcher);
  });

  it.each([false, true])(
    'uses the server audio entitlement (%s) to show voice input',
    async (audioEnabled) => {
      vi.stubGlobal('MediaRecorder', class {});
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: { getUserMedia: vi.fn() },
      });
      installFetch({
        widgetPolicy: {
          available: true,
          assistant_mode: 'knowledge',
          commerce_enabled: false,
          audio_enabled: audioEnabled,
          branding: 'white_label',
        },
      });
      const view = render(
        <AkilioWidget
          apiBaseUrl='https://api.example.test'
          widgetKey='public-key'
          styleIsolation='scoped'
          enableTour={false}
        />
      );
      fireEvent.click(
        view.container.querySelector<HTMLButtonElement>('.akilio-launcher')!
      );
      await waitFor(() =>
        expect(view.container.querySelector('textarea')).toBeTruthy()
      );
      await waitFor(() =>
        expect(
          !!view.container.querySelector(
            'button[aria-label="Record a voice message"]'
          )
        ).toBe(audioEnabled)
      );
    }
  );

  it('isolates cached customer copy by widget language', async () => {
    const base = {
      workspace_key: 'localized-key',
      name: 'Help',
      slug: 'help',
      title: 'Help',
      placeholder: 'Ask',
      starter_questions: [],
      theme_config: {},
      default_language: 'en',
      supported_languages: ['en', 'fr'],
    };
    window.localStorage.setItem(
      'akilio:localized-key:en:config:v2',
      JSON.stringify({ ...base, welcome_message: 'English welcome' })
    );
    window.localStorage.setItem(
      'akilio:localized-key:fr:config:v2',
      JSON.stringify({ ...base, welcome_message: 'Bienvenue en français' })
    );
    const fetchImpl = vi.fn(() => new Promise<Response>(() => {}));
    const french = render(
      <AkilioWidget
        widgetKey='localized-key'
        locale='fr'
        styleIsolation='scoped'
        enableTour={false}
        fetchImpl={fetchImpl}
      />
    );
    expect(french.container.querySelector('.akilio-empty p')?.textContent).toBe(
      'Bienvenue en français'
    );
    expect(french.container.textContent).not.toContain('English welcome');
    french.unmount();
    const english = render(
      <AkilioWidget
        widgetKey='localized-key'
        locale='en'
        styleIsolation='scoped'
        enableTour={false}
        fetchImpl={fetchImpl}
      />
    );
    expect(
      english.container.querySelector('.akilio-empty p')?.textContent
    ).toBe('English welcome');
    expect(english.container.textContent).not.toContain(
      'Bienvenue en français'
    );
  });

  it('renders the welcome message returned by the public configuration', async () => {
    installFetch({ welcomeMessage: 'Welcome from the workspace.' });
    const view = render(
      <AkilioWidget
        apiBaseUrl='https://api.example.test'
        widgetKey='public-key'
        styleIsolation='scoped'
        enableTour={false}
      />
    );

    await waitFor(() =>
      expect(view.container.querySelector('.akilio-empty p')?.textContent).toBe(
        'Welcome from the workspace.'
      )
    );
  });

  it('forwards explicit identity and page context with chat requests', async () => {
    const { fetchMock } = installFetch();
    const view = render(
      <AkilioWidget
        apiBaseUrl='https://api.example.test'
        widgetKey='public-key'
        styleIsolation='scoped'
        enableTour={false}
        enableLocalHistory={false}
        enableServerHistorySync={false}
        streaming={false}
        anonymousId='anonymous-visitor'
        externalUserId='customer-42'
        pageContext={{
          url: 'https://shop.example.test/products/tea',
          title: 'Tea',
          metadata: { page_type: 'product' },
        }}
      />
    );
    await waitFor(() =>
      expect(window.AkilioWidget?.getState().ready).toBe(true)
    );
    await act(() => window.AkilioWidget!.ask('Tell me about this tea'));

    const chatCall = fetchMock.mock.calls.find(([input]) =>
      String(input).endsWith('/chat/')
    );
    expect(JSON.parse(String(chatCall?.[1]?.body))).toMatchObject({
      anonymous_id: 'anonymous-visitor',
      external_user_id: 'customer-42',
      page: {
        url: 'https://shop.example.test/products/tea',
        title: 'Tea',
        page_type: 'product',
      },
    });
    expect(
      view.container.querySelector('.akilio-thread')?.textContent
    ).toContain('Fallback answer');
  });

  it('renders business branding with required attribution and a custom launcher', async () => {
    installFetch({
      starterQuestions: ['Question from configuration'],
      widgetPolicy: {
        available: true,
        assistant_mode: 'knowledge',
        commerce_enabled: false,
        branding: 'akilio_required',
      },
    });
    const props = {
      apiBaseUrl: 'https://api.example.test',
      widgetKey: 'public-key',
      styleIsolation: 'scoped' as const,
      enableTour: false,
      agentName: 'Alex',
      welcomeMessage: 'Welcome to Acme',
      starterPrompts: ['Help me choose'],
      theme: {
        logo_url: 'https://example.test/acme.png',
        brand_name: 'Acme',
        primary_color: '#123456',
      },
    };
    const view = render(
      <AkilioWidget
        {...props}
        launcher={({ openChat }) => (
          <button onClick={openChat}>Open Acme</button>
        )}
      />
    );
    await waitFor(() =>
      expect(window.AkilioWidget?.getState().ready).toBe(true)
    );
    expect(view.container.querySelector('.akilio-launcher')).toBeNull();
    fireEvent.click(view.getByText('Open Acme'));
    expect(window.AkilioWidget?.getState().open).toBe(true);
    expect(
      view.container.querySelector('.akilio-header-title')?.textContent
    ).toBe('Alex');
    expect(view.container.querySelector('.akilio-empty p')?.textContent).toBe(
      'Welcome to Acme'
    );
    expect(
      view.container.querySelector('.akilio-logo img')?.getAttribute('src')
    ).toBe('https://example.test/acme.png');
    expect(
      view.container.querySelector('.akilio-powered-by')?.textContent
    ).toContain('Powered by Akilio');
    expect(
      view.container
        .querySelector<HTMLElement>('.akilio-root')
        ?.style.getPropertyValue('--akilio-primary')
    ).toBe('#123456');
    expect(view.getByText('Help me choose')).toBeTruthy();
    await act(() => window.AkilioWidget!.ask('Hello'));
    expect(
      view.container.querySelector('.akilio-bubble-meta img')
    ).not.toBeNull();
  });

  it('updates custom language copy and direction when locale changes', async () => {
    installFetch();
    const translations = {
      zz: { direction: 'rtl' as const, messages: { submit: 'Custom send' } },
    };
    const props = {
      widgetKey: 'public-key',
      apiBaseUrl: 'https://api.example.test',
      styleIsolation: 'scoped' as const,
      enableTour: false,
      translations,
    };
    const view = render(<AkilioWidget {...props} locale='zz' />);
    await waitFor(() =>
      expect(window.AkilioWidget?.getState().ready).toBe(true)
    );
    expect(
      view.container.querySelector('.akilio-root')?.getAttribute('dir')
    ).toBe('rtl');
    expect(
      view.container
        .querySelector('.akilio-composer-submit')
        ?.getAttribute('title')
    ).toBe('Custom send');
    view.rerender(<AkilioWidget {...props} locale='fr-CA' />);
    await waitFor(() =>
      expect(
        view.container
          .querySelector('.akilio-composer-submit')
          ?.getAttribute('title')
      ).toBe('Envoyer')
    );
    expect(
      view.container.querySelector('.akilio-root')?.getAttribute('dir')
    ).toBe('ltr');
  });

  it('types visibly without submitting and manual edits cancel typing', async () => {
    installFetch();
    const view = await mountWidget();
    const api = window.AkilioWidget!;
    await act(() => api.open());
    await act(() => api.typeDraft('Hello', { interval: 0, focus: true }));
    expect(
      (view.container.querySelector('textarea') as HTMLTextAreaElement).value
    ).toBe('Hello');
    expect(api.getState()).toMatchObject({
      open: true,
      typing: false,
      draft: 'Hello',
    });

    let rejected: AkilioPublicApiError | undefined;
    const typing = api
      .typeDraft('Long question', { interval: 20 })
      .catch((error) => {
        rejected = error;
      });
    await new Promise((resolve) => setTimeout(resolve, 25));
    fireEvent.change(view.container.querySelector('textarea')!, {
      target: { value: 'Manual edit' },
    });
    await typing;
    expect(rejected?.code).toBe('TYPING_CANCELLED');
    expect(api.getState().draft).toBe('Manual edit');

    const textarea = view.container.querySelector(
      'textarea'
    ) as HTMLTextAreaElement;
    Object.defineProperty(textarea, 'scrollHeight', {
      configurable: true,
      value: 120,
    });
    fireEvent.change(textarea, { target: { value: 'A\nmultiline\ndraft' } });
    await waitFor(() => expect(textarea.style.height).toBe('120px'));
  });

  it('clears the composer on Send and keeps a new draft while the reply streams', async () => {
    const network = installFetch({ delayed: true });
    const view = await mountWidget();
    const api = window.AkilioWidget!;
    const textarea = view.container.querySelector('textarea')!;
    const sendButton = view.container.querySelector('.akilio-composer-submit')!;

    fireEvent.change(textarea, { target: { value: 'What do you offer?' } });
    fireEvent.click(sendButton);
    expect(api.getState().busy).toBe(true);
    expect(textarea.value).toBe('');
    expect(api.getState().draft).toBe('');

    fireEvent.change(textarea, { target: { value: 'My next question' } });
    network.release();
    await waitFor(() => expect(api.getState().busy).toBe(false));
    expect(textarea.value).toBe('My next question');
  });

  it('submits through SSE, returns the final payload, rejects BUSY, and resets', async () => {
    const network = installFetch({ delayed: true });
    await mountWidget();
    const api = window.AkilioWidget!;
    const lifecycle: string[] = [];
    const names = [
      'question',
      'answer-start',
      'answer-delta',
      'answer-complete',
      'reset',
    ];
    for (const name of names) {
      window.addEventListener(`akilio:${name}`, () => lifecycle.push(name), {
        once: true,
      });
    }
    await act(() => api.setDraft('What do you offer?'));
    let responsePromise!: Promise<unknown>;
    await act(async () => {
      responsePromise = api.submit();
      await Promise.resolve();
    });
    expect(api.getState().busy).toBe(true);
    await expect(api.submit()).rejects.toMatchObject({ code: 'BUSY' });
    network.release();
    await expect(responsePromise).resolves.toMatchObject({
      conversation_id: 'conversation-1',
      content: { markdown: 'Streamed answer' },
    });
    const chatCall = network.fetchMock.mock.calls.find(([input]) =>
      String(input).endsWith('/chat/stream/')
    );
    expect(JSON.parse(String(chatCall?.[1]?.body))).toMatchObject({
      native_handover_protocol: 1,
    });
    expect(api.getState().conversationId).toBe('conversation-1');
    await act(() => api.reset());
    expect(api.getState()).toMatchObject({
      draft: '',
      conversationId: null,
      busy: false,
    });
    expect(lifecycle).toEqual(names);
  });

  it('preserves identity across chat reset and clears it on an explicit forget', async () => {
    const { fetchMock } = installFetch();
    await mountWidget({ streaming: false });
    const api = window.AkilioWidget!;
    await act(() => api.ask('First chat'));
    await act(() => api.reset());
    await act(() => api.ask('Second chat'));
    await act(() => api.forgetIdentity());
    await act(() => api.ask('Third chat'));

    const requests = fetchMock.mock.calls
      .filter(([url]) => String(url).endsWith('/chat/'))
      .map(([, options]) => JSON.parse(String(options?.body)));
    expect(requests[1].conversation_id).toBeUndefined();
    expect(requests[1].identity_conversation_id).toBe('sync-1');
    expect(requests[2].conversation_id).toBeUndefined();
    expect(requests[2].identity_conversation_id).toBeUndefined();
  });

  it('plays the opt-in notification chime after the final response', async () => {
    const oscillatorStart = vi.fn();
    class MockAudioContext {
      state = 'running';
      currentTime = 1;
      destination = {};
      resume = vi.fn(async () => {});
      close = vi.fn(async () => {});
      createGain = () => ({
        gain: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
      });
      createOscillator = () => ({
        type: 'sine',
        frequency: { setValueAtTime: vi.fn() },
        connect: vi.fn(),
        start: oscillatorStart,
        stop: vi.fn(),
      });
    }
    vi.stubGlobal('AudioContext', MockAudioContext);
    installFetch();
    render(
      <AkilioWidget
        apiBaseUrl='https://api.example.test'
        widgetKey='public-key'
        styleIsolation='scoped'
        enableTour={false}
        enableResponseSound
        enableLocalHistory={false}
        enableServerHistorySync={false}
      />
    );
    await waitFor(() =>
      expect(window.AkilioWidget?.getState().ready).toBe(true)
    );

    await act(() => window.AkilioWidget!.ask('Notify me'));

    expect(oscillatorStart).toHaveBeenCalledTimes(2);
  });

  it('shows feedback progress and prevents duplicate votes', async () => {
    const network = installFetch({ delayedFeedback: true });
    const view = await mountWidget();
    await act(() => window.AkilioWidget!.ask('Can you help?'));
    const useful = view.container.querySelector<HTMLButtonElement>(
      'button[aria-label="Useful"]'
    )!;
    const notUseful = view.container.querySelector<HTMLButtonElement>(
      'button[aria-label="Not useful"]'
    )!;

    fireEvent.click(useful);

    await waitFor(() => {
      expect(useful.disabled).toBe(true);
      expect(notUseful.disabled).toBe(true);
      expect(useful.querySelector('.akilio-feedback-spinner')).not.toBeNull();
      expect(view.container.textContent).toContain('Sending feedback...');
    });
    fireEvent.click(notUseful);
    expect(
      network.fetchMock.mock.calls.filter(([input]) =>
        String(input).includes('/feedback/')
      )
    ).toHaveLength(1);

    network.releaseFeedback();

    await waitFor(() => {
      expect(view.container.textContent).toContain('Thanks for your feedback.');
      expect(useful.disabled).toBe(false);
      expect(useful.getAttribute('aria-pressed')).toBe('true');
    });
  });

  it('ask fills and submits, empty submit is stable, and unavailable SSE falls back', async () => {
    const { fetchMock } = installFetch({ streamStatus: 404 });
    await mountWidget();
    const api = window.AkilioWidget!;
    await expect(api.submit()).rejects.toMatchObject({ code: 'EMPTY_DRAFT' });
    await expect(api.ask('Use fallback')).resolves.toMatchObject({
      conversation_id: 'sync-1',
      content: { markdown: 'Fallback answer' },
    });
    expect(
      fetchMock.mock.calls.some(([url]) => String(url).endsWith('/chat/'))
    ).toBe(true);
  });

  it('enforces widget availability, assistant mode, commerce, and branding policy', async () => {
    const unavailablePolicy: AkilioWidgetPolicy = {
      available: false,
      assistant_mode: 'knowledge',
      commerce_enabled: false,
      branding: 'white_label',
    };
    installFetch({ widgetPolicy: unavailablePolicy });
    const unavailableView = await mountWidget();
    await waitFor(() =>
      expect(
        (
          unavailableView.container.querySelector(
            'textarea'
          ) as HTMLTextAreaElement
        ).disabled
      ).toBe(true)
    );
    expect(unavailableView.container.querySelector('.akilio-logo')).toBeNull();
    await window.AkilioWidget!.setDraft('Blocked question');
    await expect(window.AkilioWidget!.submit()).rejects.toMatchObject({
      code: 'INVALID_QUESTION',
    });
    cleanup();

    const activePolicy: AkilioWidgetPolicy = {
      available: true,
      assistant_mode: 'hybrid',
      commerce_enabled: false,
      branding: 'white_label',
    };
    const commerce = {
      capability: 'product_search',
      products: [
        {
          id: 'product-1',
          external_id: 'external-1',
          title: 'Hidden product',
          available: 'available',
          variants: [],
        },
      ],
    };
    const { fetchMock } = installFetch({
      widgetPolicy: activePolicy,
      finalOverrides: { commerce },
    });
    const activeView = await mountWidget();
    await act(() => window.AkilioWidget!.ask('Find a product'));
    const streamCall = fetchMock.mock.calls.find(([url]) =>
      String(url).includes('/chat/stream/')
    );
    const requestBody = JSON.parse(
      String((streamCall?.[1] as RequestInit | undefined)?.body)
    );
    expect(requestBody.assistant_mode).toBe('hybrid');
    expect(activeView.container.querySelector('.akilio-products')).toBeNull();
    expect(activeView.container.querySelector('.akilio-logo')).toBeNull();
    expect(activeView.container.querySelector('.akilio-powered-by')).toBeNull();
  });

  it('uses the Akilio primary palette and shows required powered branding', async () => {
    installFetch({
      widgetPolicy: {
        available: true,
        assistant_mode: 'auto',
        commerce_enabled: true,
        branding: 'akilio_required',
      },
    });
    const view = await mountWidget();
    const root = view.container.querySelector('.akilio-root') as HTMLElement;
    expect(root.style.getPropertyValue('--akilio-primary')).toBe('#0F766E');
    expect(root.style.getPropertyValue('--akilio-primary-hover')).toBe(
      '#115E59'
    );
    await waitFor(() => {
      const branding =
        view.container.querySelector('.akilio-powered-by')?.textContent;
      expect(branding).toContain('Powered by Akilio');
      expect(branding).toContain('AI content may be inaccurate or incomplete.');
    });
  });

  it('exposes supported widget intents and sends the selected intent', async () => {
    const { fetchMock } = installFetch({
      capabilities: {
        chat: {
          intents_schema_version: '1',
          default_intent: 'answer',
          intents: [
            {
              code: 'answer',
              enabled: true,
              requirements: [],
              surfaces: ['widget', 'public_api'],
            },
            {
              code: 'summarize_page',
              enabled: true,
              requirements: ['page.url'],
              surfaces: ['widget'],
            },
          ],
        },
      },
    });
    const view = await mountWidget();
    const action = await waitFor(() => {
      const element = view.container.querySelector<HTMLButtonElement>(
        '[data-akilio-intent="summarize_page"]'
      );
      expect(element).not.toBeNull();
      return element!;
    });

    expect(action.closest('.akilio-composer')).not.toBeNull();
    expect(
      view.container.querySelector('.akilio-empty [data-akilio-intent]')
    ).toBeNull();

    fireEvent.click(action);

    await waitFor(() => {
      const streamCall = fetchMock.mock.calls.find(([input]) =>
        String(input).includes('/chat/stream/')
      );
      expect(streamCall).toBeDefined();
      const body = JSON.parse(
        String((streamCall?.[1] as RequestInit | undefined)?.body)
      );
      expect(body.intent).toBe('summarize_page');
      expect(body.entry_context.page.url).toBeTruthy();
    });
    expect(
      view.container.querySelector('[data-akilio-intent="summarize_page"]')
    ).toBeNull();
  });

  it('only displays quick actions while the chat is empty', async () => {
    installFetch({
      capabilities: {
        chat: {
          intents_schema_version: '1',
          default_intent: 'answer',
          intents: [
            {
              code: 'summarize_page',
              enabled: true,
              requirements: ['page.url'],
              surfaces: ['widget'],
            },
          ],
        },
      },
    });
    const view = await mountWidget();
    await waitFor(() =>
      expect(
        view.container.querySelector('[data-akilio-intent="summarize_page"]')
      ).not.toBeNull()
    );
    await act(() => window.AkilioWidget!.ask('A regular question'));
    expect(
      view.container.querySelector('[data-akilio-intent="summarize_page"]')
    ).toBeNull();
  });

  it('uses starter questions returned by the public configuration in the empty state', async () => {
    installFetch({
      starterQuestions: ['Compare plans', 'Talk to sales'],
    });
    const view = await mountWidget();
    await waitFor(() => {
      const suggestions = [
        ...view.container.querySelectorAll(
          '.akilio-empty .akilio-suggestions button'
        ),
      ].map((button) => button.textContent);
      expect(suggestions).toEqual(['Compare plans', 'Talk to sales']);
    });
  });

  it('lets explicit host starter prompts override public configuration prompts', async () => {
    installFetch({
      starterQuestions: ['Question from configuration'],
    });
    const view = render(
      <AkilioWidget
        apiBaseUrl='https://api.example.test'
        widgetKey='public-key'
        styleIsolation='scoped'
        enableTour={false}
        enableLocalHistory={false}
        enableServerHistorySync={false}
        starterPrompts={['Prompt from host']}
      />
    );
    await waitFor(() => {
      const suggestions = [
        ...view.container.querySelectorAll(
          '.akilio-empty .akilio-suggestions button'
        ),
      ].map((button) => button.textContent);
      expect(suggestions).toEqual(['Prompt from host']);
    });
  });

  it('handles the contact intent, contact options, and consented request', async () => {
    const { fetchMock } = installFetch({
      capabilities: {
        chat: {
          intents_schema_version: '2',
          default_intent: 'answer',
          intents: [
            {
              code: 'contact',
              enabled: true,
              requirements: [],
              surfaces: ['widget'],
            },
          ],
          contact_request: {
            enabled: true,
            endpoint: '/contact-requests/',
            method: 'POST',
            consent_required: true,
            consent_text: 'I agree to be contacted.',
            required_fields: ['name', 'email', 'message'],
          },
        },
      },
      finalOverrides: {
        intent: 'contact',
        actions: [
          {
            type: 'start_contact_request',
            label: 'Leave a message',
            prompt: 'Tell us how we can help.',
            endpoint: '/contact-requests/',
            method: 'POST',
            requires_confirmation: true,
            fields: [
              'name',
              'email',
              'phone',
              'preferred_contact_method',
              'preferred_contact_time',
              'message',
            ],
            quick_actions: [
              {
                type: 'email',
                label: 'Email support',
                value: 'support@example.test',
                url: 'mailto:support@example.test',
              },
            ],
          },
        ],
      },
    });
    const view = await mountWidget();
    const contactIntent = await waitFor(() => {
      const button = view.container.querySelector<HTMLButtonElement>(
        '[data-akilio-intent="contact"]'
      );
      expect(button).not.toBeNull();
      return button!;
    });
    fireEvent.click(contactIntent);

    const start = await waitFor(() => {
      const link = view.container.querySelector<HTMLAnchorElement>(
        'a[href="mailto:support@example.test"]'
      );
      expect(link?.textContent).toContain('Email support');
      const button = view.container.querySelector<HTMLButtonElement>(
        '.akilio-contact-start'
      );
      expect(button).not.toBeNull();
      return button!;
    });
    fireEvent.click(start);
    expect(view.container.querySelector('.akilio-contact-name')).not.toBeNull();
    expect(
      view.container.querySelector('.akilio-contact-email')?.nextElementSibling
        ?.classList
    ).toContain('akilio-contact-phone');
    expect(
      view.container.querySelector('.akilio-contact-method')?.nextElementSibling
        ?.classList
    ).toContain('akilio-contact-time');
    expect(
      view.container.querySelector('.akilio-contact-message')
    ).not.toBeNull();
    fireEvent.change(view.container.querySelector('input[name="name"]')!, {
      target: { value: 'Jane Doe' },
    });
    fireEvent.change(view.container.querySelector('input[name="email"]')!, {
      target: { value: 'jane@example.test' },
    });
    fireEvent.change(
      view.container.querySelector('textarea[name="message"]')!,
      {
        target: { value: 'Please contact me.' },
      }
    );
    fireEvent.click(
      view.container.querySelector<HTMLInputElement>(
        '.akilio-contact-consent input'
      )!
    );
    fireEvent.click(
      view.container.querySelector<HTMLButtonElement>('.akilio-contact-submit')!
    );

    await waitFor(() => {
      expect(view.container.textContent).toContain(
        'Your request has been queued for the team.'
      );
      const contactCall = fetchMock.mock.calls.find(([request]) =>
        String(request).includes('/chat/contact-requests/')
      );
      const body = JSON.parse(
        String((contactCall?.[1] as RequestInit | undefined)?.body)
      );
      expect(body).toMatchObject({
        workspace_key: 'public-key',
        conversation_id: 'conversation-1',
        source_message_id: 'message-1',
        name: 'Jane Doe',
        email: 'jane@example.test',
        message: 'Please contact me.',
        consent_given: true,
      });
      expect(
        window.localStorage.getItem(
          'akilio:contact-request:conversation-1:message-1:v1'
        )
      ).toBe('queued');
    });
  });

  it('opens and submits the handoff form when chat resolves human_request', async () => {
    const { fetchMock } = installFetch({
      capabilities: {
        chat: {
          intents_schema_version: '2',
          default_intent: 'answer',
          intents: [],
          contact_request: {
            enabled: true,
            endpoint: '/chat/contact-requests/',
            method: 'POST',
            consent_required: false,
            consent_text: '',
            required_fields: ['message'],
          },
        },
      },
      finalOverrides: {
        intent_decision: {
          schema_version: '1.0',
          intent_id: 'human_request',
          confidence: 1,
          source: 'rule',
        },
        actions: [
          {
            type: 'start_human_handoff',
            label: 'Speak with the team',
            prompt: 'Leave your contact details.',
            endpoint: 'handoffs/',
            method: 'POST',
            requires_confirmation: true,
            confirmation_mode: 'form_consent',
            fields: ['message'],
            quick_actions: [
              {
                type: 'form',
                label: 'Open contact form',
                value: '',
                url: 'https://example.test/contact',
              },
            ],
          },
        ],
      },
    });
    const view = await mountWidget();

    await act(() => window.AkilioWidget!.ask('I need human help'));

    const start = await waitFor(() => {
      const button = view.container.querySelector<HTMLButtonElement>(
        '.akilio-contact-start'
      );
      expect(button?.textContent).toContain('Speak with the team');
      return button!;
    });
    fireEvent.click(start);
    const form = view.container.querySelector<HTMLFormElement>(
      '.akilio-contact-form'
    );
    expect(form).not.toBeNull();
    fireEvent.change(form!.querySelector('textarea[name="message"]')!, {
      target: { value: 'Please call me.' },
    });
    fireEvent.submit(form!);
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([request]) =>
          String(request).includes('/chat/handoffs/')
        )
      ).toBe(true)
    );
  });

  it('submits a confirmed human request directly to the handoff endpoint', async () => {
    const { fetchMock } = installFetch({
      finalOverrides: {
        agent_tool: {
          tool_id: 'request-human',
          action: 'confirm_human_request',
          payload: { question: 'I would like to speak with someone.' },
        },
      },
    });
    const view = await mountWidget();

    await act(() => window.AkilioWidget!.ask('Please connect me to a person'));
    fireEvent.click(
      await waitFor(() => {
        const button = view.container.querySelector<HTMLButtonElement>(
          '.akilio-human-confirmation-confirm'
        );
        expect(button).not.toBeNull();
        return button!;
      })
    );
    await waitFor(() =>
      expect(
        view.container.querySelector('.akilio-human-handoff-form')
      ).not.toBeNull()
    );
    fireEvent.change(
      view.container.querySelector(
        '.akilio-human-handoff-form input[name="name"]'
      )!,
      { target: { value: 'Jane Doe' } }
    );
    fireEvent.change(
      view.container.querySelector(
        '.akilio-human-handoff-form input[name="email"]'
      )!,
      { target: { value: 'jane@example.test' } }
    );
    fireEvent.click(
      view.container.querySelector<HTMLInputElement>(
        '.akilio-human-handoff-form .akilio-contact-consent input'
      )!
    );
    fireEvent.click(
      view.container.querySelector<HTMLButtonElement>(
        '.akilio-human-handoff-form .akilio-contact-submit'
      )!
    );

    await waitFor(() => {
      const handoffCall = fetchMock.mock.calls.find(([request]) =>
        String(request).includes('/chat/handoffs/')
      );
      expect(handoffCall).toBeDefined();
      expect(
        fetchMock.mock.calls.some(([request]) =>
          String(request).includes('/capabilities/confirmations/')
        )
      ).toBe(false);
      expect(
        JSON.parse(String((handoffCall?.[1] as RequestInit).body))
      ).toMatchObject({
        workspace_key: 'public-key',
        conversation_id: 'conversation-1',
        source_message_id: 'message-1',
        name: 'Jane Doe',
        email: 'jane@example.test',
        preferred_contact_method: 'either',
        message: 'I would like to speak with someone.',
        consent_given: true,
      });
    });
  });

  it('places shadow overlay modes in a maximum-z viewport host', async () => {
    installFetch();
    const view = render(
      <AkilioWidget
        apiBaseUrl='https://api.example.test'
        widgetKey='public-key'
        styleIsolation='shadow'
        mode='floating'
        enableTour={false}
        enableLocalHistory={false}
        enableServerHistorySync={false}
      />
    );
    const host = view.container.querySelector(
      '[data-akilio-shadow-host]'
    ) as HTMLElement;
    await waitFor(() => expect(host.shadowRoot).not.toBeNull());
    expect(host.style.position).toBe('fixed');
    expect(host.style.zIndex).toBe('2147483647');
    expect(host.style.pointerEvents).toBe('none');
    expect(host.shadowRoot?.querySelector('.akilio-root')).not.toBeNull();
  });

  it('uses the vertical right-middle launcher to open a desktop drawer', async () => {
    installFetch();
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn(() => ({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });
    const view = render(
      <AkilioWidget
        apiBaseUrl='https://api.example.test'
        widgetKey='public-key'
        styleIsolation='scoped'
        mode='floating'
        launcherPosition='right-middle'
        enableTour={false}
        enableLocalHistory={false}
        enableServerHistorySync={false}
      />
    );

    const root = await waitFor(() => {
      const element = view.container.querySelector('.akilio-root');
      expect(element?.getAttribute('data-akilio-mode')).toBe('drawer');
      return element!;
    });
    expect(root.getAttribute('data-akilio-launcher-position')).toBe(
      'right-middle'
    );

    fireEvent.click(view.container.querySelector('.akilio-launcher')!);

    await waitFor(() => {
      expect(root.getAttribute('data-akilio-open')).toBe('true');
      expect(view.container.querySelector('.akilio-overlay')).not.toBeNull();
      expect(
        view.container.querySelector('.akilio-panel--open')
      ).not.toBeNull();
    });
  });

  it('anchors a floating panel above the bottom-left launcher', async () => {
    installFetch();
    const view = render(
      <AkilioWidget
        apiBaseUrl='https://api.example.test'
        widgetKey='public-key'
        styleIsolation='scoped'
        mode='floating'
        launcherPosition='bottom-left'
        enableTour={false}
        enableLocalHistory={false}
        enableServerHistorySync={false}
      />
    );

    const root = view.container.querySelector('.akilio-root')!;
    expect(root.getAttribute('data-akilio-mode')).toBe('floating');
    expect(root.getAttribute('data-akilio-launcher-position')).toBe(
      'bottom-left'
    );
    expect(view.container.querySelector('.akilio-panel')).not.toBeNull();
  });

  it('reveals the page-end prompt and continues the question in chat', async () => {
    let intersectionCallback:
      ((entries: IntersectionObserverEntry[]) => void) | undefined;
    class MockIntersectionObserver {
      constructor(callback: (entries: IntersectionObserverEntry[]) => void) {
        intersectionCallback = callback;
      }
      observe = vi.fn();
      disconnect = vi.fn();
    }
    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);
    const { fetchMock } = installFetch();
    const view = render(
      <AkilioWidget
        apiBaseUrl='https://api.example.test'
        widgetKey='public-key'
        styleIsolation='scoped'
        contextualPrompt={{ enabled: true, threshold: 320 }}
        enableTour={false}
        enableLocalHistory={false}
        enableServerHistorySync={false}
      />
    );
    await waitFor(() => expect(intersectionCallback).toBeDefined());

    act(() =>
      intersectionCallback?.([
        { isIntersecting: true } as IntersectionObserverEntry,
      ])
    );

    const input = await waitFor(() => {
      const element = view.container.querySelector<HTMLInputElement>(
        '.akilio-contextual-prompt input'
      );
      expect(element).not.toBeNull();
      return element!;
    });
    fireEvent.change(input, { target: { value: 'Explain this section' } });
    fireEvent.click(view.container.querySelector('.akilio-contextual-submit')!);

    await waitFor(() => {
      expect(
        view.container.querySelector('.akilio-panel--open')
      ).not.toBeNull();
      expect(
        view.container.querySelector('.akilio-contextual-prompt')
      ).toBeNull();
      const streamCall = fetchMock.mock.calls.find(([request]) =>
        String(request).includes('/chat/stream/')
      );
      const body = JSON.parse(
        String((streamCall?.[1] as RequestInit | undefined)?.body)
      );
      expect(body.message).toBe('Explain this section');
      expect(body.entry_context.page.url).toBeTruthy();
    });
  });

  it('offers a page summary only after meaningful reading signals', async () => {
    const article = document.createElement('article');
    article.textContent = Array.from({ length: 950 }, () => 'summary').join(
      ' '
    );
    for (let index = 0; index < 4; index += 1) {
      article.append(document.createElement('h2'));
    }
    document.body.append(article);
    Object.defineProperty(window, 'innerHeight', {
      configurable: true,
      value: 800,
    });
    Object.defineProperty(window, 'scrollY', {
      configurable: true,
      value: 900,
    });
    Object.defineProperty(document.documentElement, 'scrollHeight', {
      configurable: true,
      value: 1600,
    });
    const { fetchMock } = installFetch({
      capabilities: {
        chat: {
          intents_schema_version: '1',
          default_intent: 'answer',
          intents: [
            {
              code: 'summarize_page',
              enabled: true,
              requirements: ['page.url'],
              surfaces: ['widget'],
            },
          ],
        },
      },
    });
    const view = render(
      <AkilioWidget
        apiBaseUrl='https://api.example.test'
        widgetKey='public-key'
        styleIsolation='scoped'
        proactiveSummary
        enableTour={false}
        enableLocalHistory={false}
        enableServerHistorySync={false}
      />
    );
    fireEvent.scroll(window);
    const action = await waitFor(() => {
      const button = view.container.querySelector<HTMLButtonElement>(
        '.akilio-coachmark-action'
      );
      expect(button?.textContent).toContain('Summarize this page');
      return button!;
    });
    fireEvent.click(action);
    await waitFor(() => {
      const request = fetchMock.mock.calls.find(([url]) =>
        String(url).includes('/chat/stream/')
      );
      expect(
        JSON.parse(String((request?.[1] as RequestInit).body)).intent
      ).toBe('summarize_page');
    });
    article.remove();
  });

  it('shows, persists, and manually replays a white-label coachmark without Akilio marks', async () => {
    installFetch({
      widgetPolicy: {
        available: true,
        assistant_mode: 'knowledge',
        commerce_enabled: false,
        branding: 'white_label',
      },
    });
    const renderCoachmark = () =>
      render(
        <AkilioWidget
          apiBaseUrl='https://api.example.test'
          widgetKey='public-key'
          styleIsolation='scoped'
          enableTour
          launcherExperience='static'
          tourDelayMs={0}
          tourVersion='test-v1'
          enableLocalHistory={false}
          enableServerHistorySync={false}
        />
      );

    const firstView = renderCoachmark();
    await waitFor(() =>
      expect(
        firstView.container.querySelector('.akilio-coachmark')
      ).not.toBeNull()
    );
    expect(
      firstView.container.querySelector('.akilio-coachmark [role="img"]')
    ).toBeNull();
    fireEvent.click(
      firstView.container.querySelector('.akilio-coachmark-close')!
    );
    await waitFor(() =>
      expect(
        window.localStorage.getItem('akilio:public-key:coachmark:test-v1')
      ).toBe('seen')
    );
    cleanup();

    const secondView = renderCoachmark();
    await new Promise((resolve) => window.setTimeout(resolve, 10));
    expect(secondView.container.querySelector('.akilio-coachmark')).toBeNull();

    act(() => {
      window.dispatchEvent(new Event('akilio:start-tour'));
    });
    await waitFor(() =>
      expect(
        secondView.container.querySelector('.akilio-coachmark')
      ).not.toBeNull()
    );
    fireEvent.click(
      secondView.container.querySelector('.akilio-coachmark-action')!
    );
    await waitFor(() =>
      expect(window.AkilioWidget?.getState().open).toBe(true)
    );
    expect(secondView.container.querySelector('.akilio-coachmark')).toBeNull();
  });
});

it('resumes the identity-gated question once in the same conversation and keeps codes outside chat', async () => {
  const { fetchMock } = installFetch({ identityRequired: true });
  const view = await mountWidget();
  await act(() => window.AkilioWidget!.open());
  await act(() => window.AkilioWidget!.ask('Show my account'));
  fireEvent.change(view.getByLabelText('Email address'), {
    target: { value: 'alice@example.com' },
  });
  fireEvent.click(view.getByRole('button', { name: 'Send code' }));
  await waitFor(() =>
    expect(view.getByLabelText('Verification code')).toBeTruthy()
  );
  fireEvent.change(view.getByLabelText('Verification code'), {
    target: { value: '001234' },
  });
  fireEvent.click(view.getByRole('button', { name: 'Verify' }));
  await waitFor(() =>
    expect(
      fetchMock.mock.calls.filter(([url]) =>
        String(url).includes('/chat/stream/')
      )
    ).toHaveLength(2)
  );
  const chatCalls = fetchMock.mock.calls.filter(([url]) =>
    String(url).includes('/chat/stream/')
  );
  expect(JSON.parse(chatCalls[1][1]?.body as string).conversation_id).toBe(
    'conversation-1'
  );
  expect(JSON.stringify(chatCalls)).not.toContain('001234');
  expect(view.container.textContent).not.toContain('001234');
  expect(
    view.container.querySelectorAll('.akilio-message-row--user')
  ).toHaveLength(1);
  expect(view.getByText(/Email verified/)).toBeTruthy();
});

it('opens a phone-only identity requirement and resumes after WhatsApp verification', async () => {
  const { fetchMock } = installFetch({
    identityRequired: true,
    identityMethods: ['phone'],
  });
  const view = await mountWidget();
  await act(() => window.AkilioWidget!.open());
  await act(() => window.AkilioWidget!.ask('Show my account'));
  expect(view.queryByLabelText('Email address')).toBeNull();
  fireEvent.change(view.getByLabelText('Phone number'), {
    target: { value: '+14155552671' },
  });
  fireEvent.click(view.getByRole('button', { name: 'Send code' }));
  await waitFor(() =>
    expect(view.getByLabelText('Verification code')).toBeTruthy()
  );
  const request = fetchMock.mock.calls.find(([url]) =>
    String(url).endsWith('/customer-identity/verifications/')
  );
  expect(JSON.parse(request![1]?.body as string)).toMatchObject({
    type: 'phone',
    value: '+14155552671',
  });
  expect(view.getByText('Check WhatsApp')).toBeTruthy();
  fireEvent.change(view.getByLabelText('Verification code'), {
    target: { value: '001234' },
  });
  fireEvent.click(view.getByRole('button', { name: 'Verify' }));
  await waitFor(() =>
    expect(view.getByText(/Phone number verified/)).toBeTruthy()
  );
  const chatCalls = fetchMock.mock.calls.filter(([url]) =>
    String(url).includes('/chat/stream/')
  );
  expect(chatCalls).toHaveLength(2);
  expect(JSON.parse(chatCalls[1][1]?.body as string).conversation_id).toBe(
    'conversation-1'
  );
  expect(JSON.stringify(chatCalls)).not.toContain('001234');
});

it('uses the public operation resume field to send the original question after verification', async () => {
  const original = 'Quel est le status de mon application?';
  const { fetchMock } = installFetch({
    identityRequired: true,
    finalOverrides: {
      external_operation_resume: {
        token: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        question: original,
      },
    },
  });
  const view = await mountWidget();
  await act(() => window.AkilioWidget!.open());
  await act(() => window.AkilioWidget!.ask('clé: PRIVATE-APPLICATION-KEY'));
  fireEvent.change(view.getByLabelText('Email address'), {
    target: { value: 'alice@example.com' },
  });
  fireEvent.click(view.getByRole('button', { name: 'Send code' }));
  await waitFor(() =>
    expect(view.getByLabelText('Verification code')).toBeTruthy()
  );
  fireEvent.change(view.getByLabelText('Verification code'), {
    target: { value: '001234' },
  });
  fireEvent.click(view.getByRole('button', { name: 'Verify' }));
  await waitFor(() =>
    expect(
      fetchMock.mock.calls.filter(([url]) =>
        String(url).includes('/chat/stream/')
      )
    ).toHaveLength(2)
  );
  const chats = fetchMock.mock.calls.filter(([url]) =>
    String(url).includes('/chat/stream/')
  );
  const replay = JSON.parse(chats[1][1]?.body as string);
  expect(replay.message).toBe(original);
  expect(replay.external_resume_token).toBe(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  );
  expect(replay.clarification_response).toBeUndefined();
  expect(JSON.stringify(replay)).not.toContain('PRIVATE-APPLICATION-KEY');
  expect(JSON.stringify(replay)).not.toContain('001234');
});

it('shows the completed external operation answer without tool metadata on the follow-up', async () => {
  const { fetchMock } = installFetch();
  const original = fetchMock.getMockImplementation()!;
  let chatCount = 0;
  fetchMock.mockImplementation(async (input, init) => {
    const url = String(input);
    if (url.includes('/capabilities/confirmations/approval-id/confirm/'))
      return json({
        id: 'approval-id',
        capability_id: 'openapi.operation.order',
      });
    if (url.includes('/chat/stream/')) {
      chatCount++;
      if (chatCount === 1)
        return streamResponse('Please confirm cancellation', {
          agent_tool: {
            tool_id: 'openapi.operation.order',
            requires_confirmation: true,
            confirmation_id: 'approval-id',
            question: 'Cancel my order',
            expires_at: new Date(Date.now() + 60000).toISOString(),
          },
        });
      expect(JSON.parse(String(init?.body))).toMatchObject({
        message: 'Cancel my order',
        capability_confirmation_id: 'approval-id',
        conversation_id: 'conversation-1',
      });
      return streamResponse('Your order was cancelled');
    }
    return original(input, init);
  });
  const view = await mountWidget();
  await act(() => window.AkilioWidget!.ask('Cancel my order'));
  const button = Array.from(view.container.querySelectorAll('button')).find(
    (b) => b.textContent === 'Confirm'
  )!;
  expect(button).toBeTruthy();
  fireEvent.click(button);
  await waitFor(() =>
    expect(view.container.textContent).toContain('Your order was cancelled')
  );
  await waitFor(() =>
    expect(view.container.textContent).toContain('Confirmation sent.')
  );
  expect(chatCount).toBe(2);
  expect(
    fetchMock.mock.calls.filter(([url]) =>
      String(url).includes('/capabilities/confirmations/approval-id/confirm/')
    )
  ).toHaveLength(1);
  expect(view.container.textContent).not.toContain(
    'The human-help request was not completed'
  );
});

it('uses the installation key for bootstrap when widgetKey is supplied', async () => {
  const { fetchMock } = installFetch();
  render(
    <AkilioWidget
      widgetKey='installation-key'
      apiBaseUrl='https://api.example.test'
      styleIsolation='scoped'
      enableTour={false}
      enableLocalHistory={false}
      enableServerHistorySync={false}
    />
  );
  await waitFor(() => expect(window.AkilioWidget?.getState().ready).toBe(true));
  const urls = fetchMock.mock.calls.map(([input]) => String(input));
  expect(urls.some((url) => url.includes('/installation-key/config/'))).toBe(
    true
  );
});

it('loads managed presentation from public configuration without host overrides', async () => {
  installFetch({
    theme: {
      widget_mode: 'inline',
      color_mode: 'dark',
      launcher_experience: 'static',
      allow_color_mode_toggle: false,
      enable_tour: false,
      radius: '31px',
    },
    welcomeMessage: 'Published greeting',
  });
  const view = render(
    <AkilioWidget
      widgetKey='managed-settings'
      styleIsolation='scoped'
      cacheProjectConfig={false}
      enableLocalHistory={false}
      enableServerHistorySync={false}
    />
  );
  await waitFor(() =>
    expect(
      view.container
        .querySelector('[data-akilio-mode]')
        ?.getAttribute('data-akilio-mode')
    ).toBe('inline')
  );
  const root = view.container.querySelector('[data-akilio-mode]')!;
  expect(root.getAttribute('data-akilio-color-mode')).toBe('dark');
  expect(root.getAttribute('data-akilio-launcher-experience')).toBe('static');
  expect((root as HTMLElement).style.getPropertyValue('--akilio-radius')).toBe(
    '31px'
  );
  expect(view.queryByRole('button', { name: /switch to.*mode/i })).toBeNull();
  expect(view.getByText('Published greeting')).toBeTruthy();
});

it('preserves explicit host presentation overrides over published settings', async () => {
  installFetch({
    theme: {
      widget_mode: 'inline',
      color_mode: 'dark',
      launcher_experience: 'static',
      allow_color_mode_toggle: false,
      enable_tour: true,
    },
  });
  const view = render(
    <AkilioWidget
      widgetKey='overridden-settings'
      styleIsolation='scoped'
      mode='floating'
      colorMode='light'
      launcherExperience='adaptive'
      allowColorModeToggle={true}
      enableTour={false}
      defaultOpen
      cacheProjectConfig={false}
      enableLocalHistory={false}
      enableServerHistorySync={false}
    />
  );
  await waitFor(() =>
    expect(
      view.getByRole('heading', { name: 'Ask Akilio', level: 2 })
    ).toBeTruthy()
  );
  const root = view.container.querySelector('[data-akilio-mode]')!;
  expect(root.getAttribute('data-akilio-mode')).toBe('floating');
  expect(root.getAttribute('data-akilio-color-mode')).toBe('light');
  expect(root.getAttribute('data-akilio-launcher-experience')).toBe('adaptive');
  expect(view.getByRole('button', { name: /switch to.*mode/i })).toBeTruthy();
});

it('uses the published Agent default language when an embed omits locale', async () => {
  const { fetchMock } = installFetch({
    defaultLanguage: 'fr',
    theme: { widget_mode: 'inline' },
  });
  const view = render(
    <AkilioWidget
      widgetKey='managed-language'
      styleIsolation='scoped'
      cacheProjectConfig={false}
      enableLocalHistory={false}
      enableServerHistorySync={false}
    />
  );
  await waitFor(() =>
    expect(
      view.getByRole('button', { name: 'Passer au thème sombre' })
    ).toBeTruthy()
  );
  const configCall = fetchMock.mock.calls.find(([url]) =>
    String(url).includes('/config/')
  );
  expect(JSON.parse(String(configCall?.[1]?.body)).widget.locale).toBe('');
});

it('keeps Google analytics consent separate from chat consent and does not backfill old chat actions', async () => {
  vi.stubEnv('DEV', false);
  const rows: Record<string, unknown>[] = [];
  vi.stubGlobal('dataLayer', rows);
  const conversation = '00000000-0000-4000-8000-000000000001';
  const finalOverrides: Record<string, unknown> = {
    conversation_id: conversation,
    message_id: '00000000-0000-4000-8000-000000000002',
    analytics_facts: {
      schema_version: '1.0',
      customer_message_id: '00000000-0000-4000-8000-000000000003',
      conversation_started: true,
      assistant_message_id: '00000000-0000-4000-8000-000000000002',
      response_kind: 'answer',
    },
  };
  installFetch({
    widgetId: crypto.randomUUID(),
    analytics: {
      schema_version: '1.0',
      enabled: true,
      mode: 'gtm',
      measurement_id: '',
      data_layer_name: 'dataLayer',
      events: [
        'akilio_chat_opened',
        'akilio_conversation_started',
        'akilio_answer_received',
      ],
    },
    starterQuestions: ['Tracking fixture ready'],
    finalOverrides,
  });
  const view = await mountWidget({ defaultOpen: true, initialConsent: true });
  await waitFor(() =>
    expect(
      view.getByRole('button', { name: 'Tracking fixture ready' })
    ).toBeTruthy()
  );
  await act(async () => {
    await window.AkilioWidget!.ask('Hello');
  });
  expect(rows).toEqual([]);
  act(() => window.AkilioWidget!.setAnalyticsConsent('granted'));
  expect(rows).toEqual([]);
  finalOverrides.analytics_facts = {
    schema_version: '1.0',
    assistant_message_id: '00000000-0000-4000-8000-000000000004',
    response_kind: 'answer',
  };
  await act(async () => {
    await window.AkilioWidget!.ask('Another question');
  });
  await waitFor(() => expect(rows).toHaveLength(1));
  expect(rows[0].event).toBe('akilio_answer_received');
  expect(
    window
      .AkilioWidget!.getAnalyticsDiagnostics()
      .some((row) => row.status === 'consent_required')
  ).toBe(true);
});

it('applies standalone consent updates and counts controlled openings once', async () => {
  vi.stubEnv('DEV', false);
  const rows: Record<string, unknown>[] = [];
  vi.stubGlobal('dataLayer', rows);
  installFetch({
    widgetId: crypto.randomUUID(),
    analytics: {
      schema_version: '1.0',
      enabled: true,
      mode: 'gtm',
      measurement_id: '',
      data_layer_name: 'dataLayer',
      events: ['akilio_chat_opened'],
    },
    starterQuestions: ['Standalone tracking ready'],
  });
  const { mount } = await import('./vanilla');
  let instance!: ReturnType<typeof mount>;
  await act(async () => {
    instance = mount({
      widgetKey: 'public-key',
      apiBaseUrl: 'https://api.example.test',
      defaultOpen: true,
      styleIsolation: 'scoped',
      enableLocalHistory: false,
      enableServerHistorySync: false,
      enableTour: false,
    });
  });
  try {
    await waitFor(() =>
      expect(document.body.textContent).toContain('Standalone tracking ready')
    );
    expect(rows).toEqual([]);
    await act(async () => {
      instance.setAnalyticsConsent('granted');
      instance.close();
    });
    await act(async () => {
      instance.open();
    });
    await waitFor(() => expect(rows).toHaveLength(1));
    await act(async () => {
      instance.open();
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      event: 'akilio_chat_opened',
      akilio_open_method: 'host_api',
    });
    expect(
      instance
        .getAnalyticsDiagnostics()
        .some((row) => row.status === 'dispatched')
    ).toBe(true);
  } finally {
    await act(async () => instance.destroy());
  }
});
