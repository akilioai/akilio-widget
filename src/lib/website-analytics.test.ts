import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AkilioAnalyticsConfig } from '../types';
import { claimAnalyticsEvent, clearAnalyticsClaims } from './analytics-ledger';
import { WebsiteAnalytics, parseAnalyticsFacts } from './website-analytics';

const conversation = '00000000-0000-4000-8000-000000000001';
const customer = '00000000-0000-4000-8000-000000000002';
const assistant = '00000000-0000-4000-8000-000000000003';
const episode = '00000000-0000-4000-8000-000000000004';
const contact = '00000000-0000-4000-8000-000000000005';
const facts = {
  schema_version: '1.0',
  customer_message_id: customer,
  conversation_started: true,
  assistant_message_id: assistant,
  response_kind: 'answer',
};
let scope: string;
let layer: string;
let rows: unknown[];
let instances: WebsiteAnalytics[];
function config(
  overrides: Partial<AkilioAnalyticsConfig> = {}
): AkilioAnalyticsConfig {
  return {
    schema_version: '1.0',
    enabled: true,
    mode: 'gtm',
    measurement_id: '',
    data_layer_name: layer,
    events: [
      'akilio_chat_opened',
      'akilio_conversation_started',
      'akilio_answer_received',
      'akilio_handoff_requested',
      'akilio_lead_submitted',
    ],
    ...overrides,
  };
}
function instance(settings = config(), production = true, persist = true) {
  const analytics = new WebsiteAnalytics({
    config: settings,
    widgetId: scope,
    locale: 'fr',
    production,
    persist,
  });
  instances.push(analytics);
  return analytics;
}
beforeEach(() => {
  scope = crypto.randomUUID();
  layer = `tracking_${scope.replace(/-/g, '')}`;
  rows = [];
  instances = [];
  vi.stubGlobal(layer, rows);
});
afterEach(async () => {
  for (const analytics of instances) {
    analytics.dispose();
    await analytics.settled();
  }
  await clearAnalyticsClaims(scope);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.head
    .querySelectorAll('script[src*="googletagmanager"]')
    .forEach((script) => script.remove());
});

describe('website tracking', () => {
  it('drops events without consent and never backfills them after consent', async () => {
    const open = vi.spyOn(indexedDB, 'open');
    const analytics = instance();
    analytics.facts(facts, conversation);
    await analytics.settled();
    expect(rows).toEqual([]);
    expect(open).not.toHaveBeenCalled();
    analytics.setConsent('granted');
    await analytics.settled();
    expect(rows).toEqual([]);
    analytics.facts(
      {
        schema_version: '1.0',
        assistant_message_id: assistant,
        response_kind: 'answer',
      },
      conversation
    );
    await analytics.settled();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      event: 'akilio_answer_received',
      akilio_language: 'fr',
    });
  });

  it('deduplicates final responses, live delivery and separate instances using canonical IDs', async () => {
    const first = instance();
    const second = instance();
    first.setConsent('granted');
    second.setConsent('granted');
    first.facts(facts, conversation);
    second.facts(facts, conversation);
    first.facts(facts, conversation);
    await Promise.all([first.settled(), second.settled()]);
    expect(rows).toHaveLength(2);
    expect(
      rows.map((row) => (row as Record<string, unknown>).event).sort()
    ).toEqual(['akilio_answer_received', 'akilio_conversation_started']);
    expect(first.diagnostics().some((row) => row.status === 'duplicate')).toBe(
      true
    );
    expect(first.diagnostics().some((row) => row.storage === 'indexeddb')).toBe(
      true
    );
  });

  it('allows only the defined metadata and counts two milestones for a contact-bearing handoff', async () => {
    const analytics = instance();
    analytics.setConsent('granted');
    analytics.facts(
      {
        schema_version: '1.0',
        handoff_id: episode,
        handoff_mode: 'native',
        contact_submission_id: contact,
        lead_source: 'native_handoff',
        email: 'secret@example.com',
        content: 'Private chat text',
      },
      conversation
    );
    await analytics.settled();
    expect(rows).toHaveLength(2);
    const serialized = JSON.stringify(rows);
    for (const value of [
      episode,
      contact,
      conversation,
      'secret@example.com',
      'Private chat text',
    ])
      expect(serialized).not.toContain(value);
    expect(Object.keys(rows[0] as object).sort()).toEqual(
      [
        'event',
        'akilio_schema_version',
        'akilio_widget_id',
        'akilio_event_id',
        'akilio_channel',
        'akilio_language',
        'akilio_handoff_mode',
      ].sort()
    );
  });

  it('does not dispatch in demos, development, disabled settings or for unselected events', async () => {
    const development = instance(config(), false);
    development.setConsent('granted');
    development.facts(facts, conversation);
    const disabled = instance(config({ enabled: false }));
    disabled.setConsent('granted');
    disabled.opened('launcher');
    const selective = instance(config({ events: ['akilio_lead_submitted'] }));
    selective.setConsent('granted');
    selective.facts(facts, conversation);
    const demo = instance();
    demo.configure({
      config: config(),
      widgetId: scope,
      locale: 'fr',
      production: true,
      persist: true,
      channel: 'demo',
    });
    demo.setConsent('granted');
    demo.opened('launcher');
    await Promise.all(instances.map((item) => item.settled()));
    expect(rows).toEqual([]);
  });

  it('revocation cancels queued events and removes persistent claims', async () => {
    const analytics = instance();
    analytics.setConsent('granted');
    analytics.facts(facts, conversation);
    await analytics.settled();
    expect(rows).toHaveLength(2);
    analytics.facts(
      {
        schema_version: '1.0',
        assistant_message_id: crypto.randomUUID(),
        response_kind: 'answer',
      },
      conversation
    );
    analytics.setConsent('denied');
    await analytics.settled();
    expect(rows).toHaveLength(2);
    await analytics.forget();
    const claim = await claimAnalyticsEvent(
      scope,
      conversation,
      `${conversation}:akilio_conversation_started:${conversation}`,
      true
    );
    expect(claim.claimed).toBe(true);
  });

  it.each([true, false])(
    'clears only the forgotten conversation and retains other claims (persistent=%s)',
    async (persist) => {
      const analytics = instance(config(), true, persist);
      analytics.setConsent('granted');
      analytics.facts(facts, conversation);
      const other = crypto.randomUUID();
      analytics.facts(
        {
          schema_version: '1.0',
          customer_message_id: crypto.randomUUID(),
          conversation_started: true,
        },
        other
      );
      await analytics.settled();
      expect(rows).toHaveLength(3);
      await analytics.forget(conversation);
      analytics.facts(facts, conversation);
      analytics.facts(
        {
          schema_version: '1.0',
          customer_message_id: crypto.randomUUID(),
          conversation_started: true,
        },
        other
      );
      await analytics.settled();
      expect(rows).toHaveLength(5);
    }
  );

  it('provides memory fallback diagnostics when persistence is disabled', async () => {
    const analytics = instance(config(), true, false);
    analytics.setConsent('granted');
    analytics.facts(facts, conversation);
    analytics.facts(facts, conversation);
    await analytics.settled();
    expect(rows).toHaveLength(2);
    expect(
      analytics.diagnostics().every((row) => row.storage === 'memory')
    ).toBe(true);
  });

  it('rejects malformed facts and unsupported schemas without interrupting chat', async () => {
    const analytics = instance();
    analytics.setConsent('granted');
    for (const value of [
      null,
      { schema_version: '2.0' },
      { ...facts, response_kind: 'secret' },
      { ...facts, assistant_message_id: 'invalid' },
    ])
      analytics.facts(value, conversation);
    await analytics.settled();
    expect(rows).toEqual([]);
    expect(
      parseAnalyticsFacts({ ...facts, email: 'private' })
    ).not.toHaveProperty('email');
  });

  it('keeps adapter failures isolated and does not retry an uncertain push', async () => {
    const analytics = instance();
    analytics.setConsent('granted');
    const push = vi.spyOn(rows, 'push').mockImplementation(() => {
      throw new Error('Host tag failure');
    });
    analytics.facts(
      {
        schema_version: '1.0',
        assistant_message_id: assistant,
        response_kind: 'answer',
      },
      conversation
    );
    await analytics.settled();
    analytics.facts(
      {
        schema_version: '1.0',
        assistant_message_id: assistant,
        response_kind: 'answer',
      },
      conversation
    );
    await analytics.settled();
    expect(push).toHaveBeenCalledOnce();
    expect(analytics.diagnostics().map((row) => row.status)).toEqual([
      'adapter_unavailable',
      'duplicate',
    ]);
  });

  it('bounds diagnostics and preserves distinct deliberate openings', async () => {
    const analytics = instance();
    analytics.setConsent('granted');
    analytics.opened('launcher');
    analytics.opened('host_api');
    await analytics.settled();
    expect(rows).toHaveLength(2);
    for (let index = 0; index < 80; index++)
      analytics.facts(null, conversation);
    expect(analytics.diagnostics()).toHaveLength(50);
  });
});

describe('direct GA4', () => {
  it('loads one Google tag per layer, configures the destination once and routes event commands', async () => {
    const settings = config({ mode: 'ga4', measurement_id: 'G-TEST123456' });
    const analytics = instance(settings);
    analytics.setConsent('granted');
    analytics.facts(facts, conversation);
    await vi.waitFor(() =>
      expect(
        document.querySelector('script[src*="googletagmanager"]')
      ).not.toBeNull()
    );
    document
      .querySelector('script[src*="googletagmanager"]')!
      .dispatchEvent(new Event('load'));
    await analytics.settled();
    const commands = () =>
      rows.map((row) => Array.from(row as ArrayLike<unknown>));
    expect(commands().map((row) => row[0])).toEqual([
      'js',
      'config',
      'event',
      'event',
    ]);
    expect(commands()[1]).toEqual([
      'config',
      'G-TEST123456',
      { send_page_view: false },
    ]);
    const second = instance(settings);
    second.setConsent('granted');
    second.opened('host_api');
    await second.settled();
    expect(
      document.querySelectorAll('script[src*="googletagmanager"]')
    ).toHaveLength(1);
    expect(commands().filter((row) => row[0] === 'config')).toHaveLength(1);
    expect(
      commands()
        .filter((row) => row[0] === 'event')
        .every(
          (row) =>
            (row[2] as Record<string, unknown>).send_to === 'G-TEST123456'
        )
    ).toBe(true);
  });

  it('reuses the host Google tag and targets one property without an automatic page view', async () => {
    const gtag = vi.fn();
    vi.stubGlobal('gtag', gtag);
    const measurement = 'G-' + scope.slice(0, 8).toUpperCase();
    const analytics = instance(
      config({
        mode: 'ga4',
        measurement_id: measurement,
        data_layer_name: 'dataLayer',
      })
    );
    analytics.setConsent('granted');
    analytics.facts(facts, conversation);
    await analytics.settled();
    expect(
      document.querySelector('script[src*="googletagmanager"]')
    ).toBeNull();
    expect(gtag).toHaveBeenCalledWith('config', measurement, {
      send_page_view: false,
    });
    expect(gtag.mock.calls.filter((row) => row[0] === 'event')).toHaveLength(2);
    expect(
      gtag.mock.calls
        .filter((row) => row[0] === 'event')
        .every((row) => row[2].send_to === measurement)
    ).toBe(true);
    expect(gtag.mock.calls.some((row) => row[0] === 'consent')).toBe(false);
  });

  it('loads a single scoped Google tag and cancels dispatch when consent is revoked while loading', async () => {
    const analytics = instance(
      config({ mode: 'ga4', measurement_id: 'G-TEST123456' })
    );
    analytics.setConsent('granted');
    analytics.facts(facts, conversation);
    await vi.waitFor(() =>
      expect(
        document.querySelector('script[src*="googletagmanager"]')
      ).not.toBeNull()
    );
    const script = document.querySelector<HTMLScriptElement>(
      'script[src*="googletagmanager"]'
    )!;
    expect(new URL(script.src).searchParams.get('l')).toBe(layer);
    analytics.setConsent('denied');
    script.dispatchEvent(new Event('load'));
    await analytics.settled();
    expect(rows).toHaveLength(0);
  });

  it('reports a blocked tag without affecting chat or claiming delivery', async () => {
    const analytics = instance(
      config({ mode: 'ga4', measurement_id: 'G-TEST123456' })
    );
    analytics.setConsent('granted');
    analytics.opened('launcher');
    await vi.waitFor(() =>
      expect(
        document.querySelector('script[src*="googletagmanager"]')
      ).not.toBeNull()
    );
    document
      .querySelector('script[src*="googletagmanager"]')!
      .dispatchEvent(new Event('error'));
    await analytics.settled();
    expect(analytics.diagnostics()).toEqual([
      { status: 'adapter_unavailable', event: 'akilio_chat_opened' },
    ]);
    expect(rows).toHaveLength(0);
  });
});
