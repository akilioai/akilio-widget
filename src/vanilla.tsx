'use client';

import { createRoot, type Root } from 'react-dom/client';
import { AkilioWidget } from './AkilioWidget';
import type {
  AkilioAnalyticsConsent,
  AkilioAnalyticsDiagnostic,
  AkilioAssistantMode,
  AkilioColorMode,
  AkilioMode,
  AkilioThemeConfig,
  AkilioWidgetProps,
  IntegrationType,
} from './types';

type Nullable<T> = T | null | undefined;

export interface AkilioVanillaOptions extends Omit<
  AkilioWidgetProps,
  'pageContext'
> {
  target?: string | HTMLElement;
  pageContext?: AkilioWidgetProps['pageContext'];
}

export interface AkilioVanillaInstance {
  id: string;
  element: HTMLElement;
  root: Root;
  open: () => void;
  close: () => void;
  toggle: () => void;
  destroy: () => void;
  setAnalyticsConsent: (consent: AkilioAnalyticsConsent) => void;
  getAnalyticsDiagnostics: () => AkilioAnalyticsDiagnostic[];
}

export interface AkilioVanillaApi {
  mount: (options: AkilioVanillaOptions) => AkilioVanillaInstance;
  init: (options: AkilioVanillaOptions) => AkilioVanillaInstance;
  destroy: (id: string) => void;
  destroyAll: () => void;
  setAnalyticsConsent: (consent: AkilioAnalyticsConsent, id?: string) => void;
}

declare global {
  interface Window {
    Akilio?: AkilioVanillaApi;
    __AKILIO_WIDGET_AUTO_MOUNTED__?: boolean;
  }
}

const instances = new Map<string, AkilioVanillaInstance>();
let hostAnalyticsConsent: AkilioAnalyticsConsent = 'unknown';
function validAnalyticsConsent(
  value: unknown
): value is AkilioAnalyticsConsent {
  return value === 'unknown' || value === 'denied' || value === 'granted';
}

function createId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID)
    return crypto.randomUUID();
  return `akilio-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function resolveTarget(target?: string | HTMLElement): HTMLElement {
  if (target instanceof HTMLElement) return target;

  if (typeof target === 'string') {
    const existing = document.querySelector<HTMLElement>(target);
    if (!existing) throw new Error(`Akilio target not found: ${target}`);
    return existing;
  }

  const element = document.createElement('div');
  element.setAttribute('data-akilio-root', 'true');
  document.body.appendChild(element);
  return element;
}

function parseBoolean(value: Nullable<string>, defaultValue = false): boolean {
  if (value == null || value === '') return defaultValue;
  return ['1', 'true', 'yes', 'on'].includes(value.toLowerCase());
}

function parseTheme(value: Nullable<string>): AkilioThemeConfig | undefined {
  if (!value) return undefined;

  try {
    return JSON.parse(value) as AkilioThemeConfig;
  } catch {
    return undefined;
  }
}

function parseStarterPrompts(value: string | undefined): string[] | undefined {
  if (value === undefined) return undefined;
  try {
    const parsed: unknown = JSON.parse(value);
    if (
      Array.isArray(parsed) &&
      parsed.every((item) => typeof item === 'string')
    )
      return parsed;
  } catch {
    /* Invalid attributes use configured defaults. */
  }
  return undefined;
}

export function parseScriptOptions(
  script: HTMLScriptElement
): AkilioVanillaOptions {
  const dataset = script.dataset;
  const apiBaseUrl =
    dataset.apiBaseUrl || dataset.apiUrl || 'https://api.akilio-ai.com';
  const widgetKey = dataset.widgetKey;

  if (!apiBaseUrl) {
    throw new Error('Missing data-api-base-url on Akilio script tag');
  }

  if (!widgetKey) {
    throw new Error('Missing data-widget-key on Akilio script tag');
  }

  return {
    apiBaseUrl,
    widgetKey,
    locale: dataset.locale || document.documentElement.lang || undefined,
    mode: dataset.mode as AkilioMode | undefined,
    colorMode: dataset.colorMode as AkilioColorMode | undefined,
    allowColorModeToggle:
      dataset.allowColorModeToggle === undefined
        ? undefined
        : parseBoolean(dataset.allowColorModeToggle, true),
    showAkilioBranding: parseBoolean(dataset.showAkilioBranding, true),
    streaming: parseBoolean(dataset.streaming, true),
    webPushServiceWorker: dataset.webPushServiceWorker || undefined,
    enableResponseSound:
      dataset.enableResponseSound === undefined
        ? undefined
        : parseBoolean(dataset.enableResponseSound, false),
    responseSoundVolume: dataset.responseSoundVolume
      ? Math.min(1, Math.max(0, Number(dataset.responseSoundVolume) || 0))
      : undefined,
    styleIsolation:
      (dataset.styleIsolation as AkilioWidgetProps['styleIsolation']) ||
      'shadow',
    defaultOpen: parseBoolean(dataset.defaultOpen),
    launcher: dataset.launcher === 'hidden' ? 'hidden' : 'default',
    launcherPosition:
      dataset.launcherPosition as AkilioWidgetProps['launcherPosition'],
    launcherExperience:
      dataset.launcherExperience === undefined
        ? undefined
        : dataset.launcherExperience === 'static'
          ? 'static'
          : 'adaptive',
    contextualPrompt:
      dataset.contextualPrompt !== undefined
        ? {
            enabled: parseBoolean(dataset.contextualPrompt),
            trigger: 'near-page-end',
            threshold: dataset.contextualPromptThreshold
              ? Math.min(
                  2000,
                  Math.max(0, Number(dataset.contextualPromptThreshold) || 0)
                )
              : undefined,
            placeholder: dataset.contextualPromptPlaceholder || undefined,
            dismissible: parseBoolean(
              dataset.contextualPromptDismissible,
              true
            ),
          }
        : undefined,
    persistOpenState: parseBoolean(dataset.persistOpenState, true),
    enableTour:
      dataset.enableTour === undefined
        ? undefined
        : parseBoolean(dataset.enableTour, true),
    tourDelayMs: dataset.tourDelayMs
      ? Math.max(0, Number(dataset.tourDelayMs) || 0)
      : undefined,
    tourVersion: dataset.tourVersion || undefined,
    enableLocalHistory: parseBoolean(dataset.enableLocalHistory, true),
    enableServerHistorySync: parseBoolean(
      dataset.enableServerHistorySync,
      true
    ),
    anonymousId: dataset.anonymousId,
    externalUserId: dataset.externalUserId,
    accessToken: dataset.accessToken || dataset.widgetToken,
    auth: dataset.apiKey
      ? { apiKey: dataset.apiKey, apiKeyHeader: dataset.apiKeyHeader }
      : undefined,
    privacyNotice: dataset.privacyNotice,
    privacyNoticeUrl: dataset.privacyNoticeUrl,
    // Leave this unset so the workspace's own consent setting applies.
    requireConsent:
      dataset.requireConsent === undefined
        ? undefined
        : parseBoolean(dataset.requireConsent),
    consentNoticeVersion: dataset.consentNoticeVersion || 'v1',
    analyticsConsent: validAnalyticsConsent(dataset.analyticsConsent)
      ? dataset.analyticsConsent
      : undefined,
    channel: dataset.channel || 'website',
    productArea: dataset.productArea,
    assistantMode: dataset.assistantMode as AkilioAssistantMode | undefined,
    agentName: dataset.agentName,
    welcomeMessage: dataset.welcomeMessage,
    starterPrompts: parseStarterPrompts(dataset.starterPrompts),
    theme: {
      ...parseTheme(dataset.theme),
      ...(dataset.logoUrl !== undefined ? { logo_url: dataset.logoUrl } : {}),
      ...(dataset.brandName !== undefined
        ? { brand_name: dataset.brandName }
        : {}),
    },
    pageContext: () => ({
      url: window.location.href,
      title: document.title,
      channel: dataset.channel || 'website',
      productArea: dataset.productArea,
      assistantMode: dataset.assistantMode as AkilioAssistantMode | undefined,
    }),
    integration: dataset.integration as IntegrationType | undefined,
  };
}

function mount(options: AkilioVanillaOptions): AkilioVanillaInstance {
  if (typeof document === 'undefined') {
    throw new Error('Akilio can only be mounted in a browser environment');
  }

  const element = resolveTarget(options.target);
  const id = element.id || createId();
  if (!element.id) element.id = id;

  const root = createRoot(element);
  const { target: _target, ...props } = options;
  let controlledOpen = options.open;
  let analyticsConsent = options.analyticsConsent ?? hostAnalyticsConsent;
  const analyticsDiagnostics: AkilioAnalyticsDiagnostic[] = [];
  let observedOpen = options.open ?? options.defaultOpen ?? false;

  const render = () => {
    root.render(
      <AkilioWidget
        {...props}
        open={controlledOpen}
        analyticsConsent={analyticsConsent}
        onAnalyticsDiagnostic={(diagnostic) => {
          analyticsDiagnostics.push(diagnostic);
          if (analyticsDiagnostics.length > 50) analyticsDiagnostics.shift();
          options.onAnalyticsDiagnostic?.(diagnostic);
        }}
        onOpenChange={(open) => {
          observedOpen = open;
          options.onOpenChange?.(open);
          if (controlledOpen !== undefined) {
            controlledOpen = open;
            render();
          }
        }}
      />
    );
  };
  const setOpen = (open: boolean) => {
    controlledOpen = open;
    observedOpen = open;
    render();
    options.onOpenChange?.(open);
  };

  render();

  const instance: AkilioVanillaInstance = {
    id,
    element,
    root,
    open: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen(!observedOpen),
    setAnalyticsConsent: (consent) => {
      if (!validAnalyticsConsent(consent)) return;
      analyticsConsent = consent;
      render();
    },
    getAnalyticsDiagnostics: () =>
      analyticsDiagnostics.map((row) => ({
        ...row,
        ...(row.parameters ? { parameters: { ...row.parameters } } : {}),
      })),
    destroy: () => {
      root.unmount();
      instances.delete(id);
      if (element.getAttribute('data-akilio-root') === 'true') {
        element.remove();
      }
    },
  };

  instances.set(id, instance);
  return instance;
}

function destroy(id: string) {
  instances.get(id)?.destroy();
}

function destroyAll() {
  for (const instance of Array.from(instances.values())) {
    instance.destroy();
  }
}

const api: AkilioVanillaApi = {
  mount,
  init: mount,
  destroy,
  destroyAll,
  setAnalyticsConsent: (consent, id) => {
    if (!validAnalyticsConsent(consent)) return;
    if (id) {
      instances.get(id)?.setAnalyticsConsent(consent);
      return;
    }
    hostAnalyticsConsent = consent;
    for (const instance of instances.values())
      instance.setAnalyticsConsent(consent);
  },
};

if (typeof window !== 'undefined') {
  window.Akilio = api;

  const autoMount = () => {
    if (window.__AKILIO_WIDGET_AUTO_MOUNTED__) return;
    const script = document.currentScript as HTMLScriptElement | null;
    const candidate =
      script ||
      document.querySelector<HTMLScriptElement>('script[data-akilio-widget]');
    if (!candidate) return;
    if (candidate.dataset.autoInit === 'false') return;
    if (candidate.dataset.akilioMounted === 'true') return;
    candidate.dataset.akilioMounted = 'true';
    window.__AKILIO_WIDGET_AUTO_MOUNTED__ = true;

    try {
      mount(parseScriptOptions(candidate));
    } catch (error) {
      delete candidate.dataset.akilioMounted;
      delete window.__AKILIO_WIDGET_AUTO_MOUNTED__;
      console.error('[Akilio] Widget initialization failed:', error);
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', autoMount, { once: true });
  } else {
    autoMount();
  }
}

export { destroy, destroyAll, mount };
