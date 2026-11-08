import type {
  AkilioAnalyticsConfig,
  AkilioAnalyticsConsent,
  AkilioAnalyticsDiagnostic,
  AkilioAnalyticsEventName,
  AkilioAnalyticsFacts,
} from '../types';
import { analyticsAdapter } from './analytics-adapters';
import { claimAnalyticsEvent, clearAnalyticsClaims } from './analytics-ledger';

const names: AkilioAnalyticsEventName[] = [
  'akilio_chat_opened',
  'akilio_conversation_started',
  'akilio_answer_received',
  'akilio_handoff_requested',
  'akilio_lead_submitted',
];
const uuid = (value: unknown): value is string =>
  typeof value === 'string' &&
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
const object = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const member = (value: unknown, values: readonly string[]) =>
  typeof value === 'string' && values.includes(value);

/** Strip unknown fields at the acknowledgement boundary, including any chat data. */
export function parseAnalyticsFacts(
  value: unknown
): AkilioAnalyticsFacts | undefined {
  if (!object(value) || value.schema_version !== '1.0') return;
  const {
    customer_message_id,
    conversation_started,
    assistant_message_id,
    response_kind,
    handoff_id,
    handoff_mode,
    contact_submission_id,
    lead_source,
  } = value;
  if (
    [
      customer_message_id,
      assistant_message_id,
      handoff_id,
      contact_submission_id,
    ].some((id) => id !== undefined && !uuid(id)) ||
    (conversation_started !== undefined &&
      typeof conversation_started !== 'boolean') ||
    (response_kind !== undefined &&
      !member(response_kind, [
        'answer',
        'clarification',
        'refusal',
        'no_answer',
      ])) ||
    (handoff_mode !== undefined &&
      !member(handoff_mode, ['native', 'external'])) ||
    (lead_source !== undefined &&
      !member(lead_source, [
        'contact_request',
        'native_handoff',
        'external_handoff',
      ]))
  )
    return;
  return {
    schema_version: '1.0',
    ...(uuid(customer_message_id) ? { customer_message_id } : {}),
    ...(typeof conversation_started === 'boolean'
      ? { conversation_started }
      : {}),
    ...(uuid(assistant_message_id) ? { assistant_message_id } : {}),
    ...(response_kind
      ? {
          response_kind: response_kind as AkilioAnalyticsFacts['response_kind'],
        }
      : {}),
    ...(uuid(handoff_id) ? { handoff_id } : {}),
    ...(handoff_mode
      ? { handoff_mode: handoff_mode as AkilioAnalyticsFacts['handoff_mode'] }
      : {}),
    ...(uuid(contact_submission_id) ? { contact_submission_id } : {}),
    ...(lead_source
      ? { lead_source: lead_source as AkilioAnalyticsFacts['lead_source'] }
      : {}),
  };
}

function configuration(value: unknown): AkilioAnalyticsConfig | undefined {
  if (
    !object(value) ||
    value.schema_version !== '1.0' ||
    typeof value.enabled !== 'boolean' ||
    !member(value.mode, ['gtm', 'ga4']) ||
    typeof value.measurement_id !== 'string' ||
    typeof value.data_layer_name !== 'string' ||
    !/^[A-Za-z_$][A-Za-z0-9_$]{0,63}$/.test(value.data_layer_name) ||
    ['__proto__', 'constructor', 'prototype', 'gtag'].includes(
      value.data_layer_name
    ) ||
    !Array.isArray(value.events) ||
    !value.events.every((event) => names.includes(event)) ||
    new Set(value.events).size !== value.events.length ||
    (value.enabled && !value.events.length) ||
    (value.mode === 'ga4' &&
      value.enabled &&
      !/^G-[A-Z0-9]{4,20}$/.test(value.measurement_id))
  )
    return;
  return {
    schema_version: '1.0',
    enabled: value.enabled,
    mode: value.mode as 'gtm' | 'ga4',
    measurement_id: value.measurement_id,
    data_layer_name: value.data_layer_name,
    events: [...value.events] as AkilioAnalyticsEventName[],
  };
}

type Options = {
  config?: unknown;
  widgetId?: string;
  locale: string;
  channel?: string;
  production: boolean;
  persist: boolean;
  onDiagnostic?: (diagnostic: AkilioAnalyticsDiagnostic) => void;
};
type Candidate = {
  name: AkilioAnalyticsEventName;
  identity: string;
  conversation: string;
  extra?: Record<string, string>;
};

export class WebsiteAnalytics {
  private options: Options;
  private config?: AkilioAnalyticsConfig;
  private consent: AkilioAnalyticsConsent = 'unknown';
  private epoch = 0;
  private disposed = false;
  private pending = 0;
  private queue: Promise<void> = Promise.resolve();
  private records: AkilioAnalyticsDiagnostic[] = [];

  constructor(options: Options) {
    this.options = options;
    this.configure(options);
  }

  configure(options: Options) {
    const config = configuration(options.config);
    if (
      JSON.stringify([
        config,
        options.widgetId,
        options.production,
        options.channel,
        options.persist,
      ]) !==
      JSON.stringify([
        this.config,
        this.options.widgetId,
        this.options.production,
        this.options.channel,
        this.options.persist,
      ])
    )
      this.epoch++;
    const changedScope = this.options.widgetId !== options.widgetId;
    this.options = options;
    this.config = config;
    this.disposed = false;
    if (changedScope && this.consent === 'denied') void this.forget();
  }

  setConsent(consent: AkilioAnalyticsConsent) {
    if (!member(consent, ['unknown', 'denied', 'granted'])) return;
    if (consent === this.consent) return;
    const previous = this.consent;
    this.consent = consent;
    this.epoch++;
    if (
      (previous === 'granted' && consent !== 'granted') ||
      consent === 'denied'
    )
      void this.forget();
  }

  diagnostics() {
    return this.records.map((row) => ({
      ...row,
      ...(row.parameters ? { parameters: { ...row.parameters } } : {}),
    }));
  }

  private report(diagnostic: AkilioAnalyticsDiagnostic) {
    this.records = [...this.records.slice(-49), diagnostic];
    try {
      this.options.onDiagnostic?.(this.diagnostics()[this.records.length - 1]);
    } catch {
      /* Host diagnostics cannot interrupt chat. */
    }
  }

  private gate(
    name: AkilioAnalyticsEventName
  ): AkilioAnalyticsDiagnostic['status'] | undefined {
    if (
      this.disposed ||
      !this.options.production ||
      !this.config?.enabled ||
      !uuid(this.options.widgetId) ||
      (this.options.channel &&
        !['website', 'widget'].includes(this.options.channel))
    )
      return 'disabled';
    if (this.consent !== 'granted') return 'consent_required';
    if (!this.config.events.includes(name)) return 'event_disabled';
  }

  opened(
    method: 'launcher' | 'contextual_prompt' | 'proactive_prompt' | 'host_api'
  ) {
    if (
      !member(method, [
        'launcher',
        'contextual_prompt',
        'proactive_prompt',
        'host_api',
      ])
    )
      return;
    try {
      this.capture({
        name: 'akilio_chat_opened',
        conversation: '',
        identity: crypto.randomUUID(),
        extra: { akilio_open_method: method },
      });
    } catch {
      this.report({
        status: 'adapter_unavailable',
        event: 'akilio_chat_opened',
      });
    }
  }

  facts(value: unknown, conversation: string) {
    if (value === undefined) return;
    const facts = parseAnalyticsFacts(value);
    if (!facts || !uuid(conversation)) {
      this.report({ status: 'invalid_payload' });
      return;
    }
    if (facts.conversation_started && facts.customer_message_id)
      this.capture({
        name: 'akilio_conversation_started',
        conversation,
        identity: conversation,
      });
    if (facts.assistant_message_id && facts.response_kind)
      this.capture({
        name: 'akilio_answer_received',
        conversation,
        identity: facts.assistant_message_id,
        extra: { akilio_response_kind: facts.response_kind },
      });
    if (facts.handoff_id && facts.handoff_mode)
      this.capture({
        name: 'akilio_handoff_requested',
        conversation,
        identity: facts.handoff_id,
        extra: { akilio_handoff_mode: facts.handoff_mode },
      });
    if (facts.contact_submission_id && facts.lead_source)
      this.capture({
        name: 'akilio_lead_submitted',
        conversation,
        identity: facts.contact_submission_id,
        extra: { akilio_lead_source: facts.lead_source },
      });
  }

  private capture(candidate: Candidate) {
    const status = this.gate(candidate.name);
    if (status) {
      this.report({ status, event: candidate.name });
      return;
    }
    if (
      !/^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(this.options.locale) ||
      this.options.locale.length > 35
    ) {
      this.report({ status: 'invalid_payload', event: candidate.name });
      return;
    }
    if (this.pending >= 100) {
      this.report({ status: 'adapter_unavailable', event: candidate.name });
      return;
    }
    const epoch = this.epoch;
    const options = this.options;
    const config = this.config!;
    const valid = () => epoch === this.epoch && !this.gate(candidate.name);
    this.pending++;
    this.queue = this.queue
      .then(async () => {
        if (!valid()) return;
        const send = await analyticsAdapter(config);
        if (!valid()) return;
        const key = `${candidate.conversation}:${candidate.name}:${candidate.identity}`;
        const { claimed, storage } = await claimAnalyticsEvent(
          options.widgetId!,
          candidate.conversation,
          key,
          options.persist
        );
        if (!valid()) {
          if (this.consent !== 'granted')
            await clearAnalyticsClaims(options.widgetId!);
          return;
        }
        if (!claimed) {
          this.report({ status: 'duplicate', event: candidate.name, storage });
          return;
        }
        const parameters = {
          akilio_schema_version: '1.0',
          akilio_widget_id: options.widgetId!,
          akilio_event_id: crypto.randomUUID(),
          akilio_channel: 'website',
          akilio_language: options.locale,
          ...candidate.extra,
        };
        // The claim precedes the handoff. An uncertain adapter failure is not retried.
        send(candidate.name, parameters);
        this.report({
          status: 'dispatched',
          event: candidate.name,
          parameters,
          storage,
        });
      })
      .catch(() => {
        this.report({ status: 'adapter_unavailable', event: candidate.name });
      })
      .finally(() => {
        this.pending--;
      });
  }

  async forget(conversation?: string) {
    this.epoch++;
    if (this.options.widgetId)
      await clearAnalyticsClaims(this.options.widgetId, conversation).catch(
        () => undefined
      );
  }

  dispose() {
    this.disposed = true;
    this.epoch++;
  }

  /** Used by integration tests and local diagnostics, never a network receipt. */
  settled() {
    return this.queue;
  }
}
