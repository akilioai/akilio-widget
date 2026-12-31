'use client';

import clsx from 'clsx';
import type { CSSProperties } from 'react';
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { BrandingContext } from './components/BrandLogo';
import { ChatPanel, type ChatPanelHandle } from './components/ChatPanel';
import { ContextualPrompt } from './components/ContextualPrompt';
import { IdentityVerification } from './components/IdentityVerification';
import { Launcher } from './components/Launcher';
import { LauncherCoachmark } from './components/LauncherCoachmark';
import {
  NativeHandoverPanel,
  NativeHandoverRequest,
} from './components/NativeHandoverPanel';
import { NativePushControl } from './components/NativePushControl';
import { useCurrentCart } from './hooks/current-cart';
import { useNearPageEnd } from './hooks/page-end';
import { useProactiveSummaryScore } from './hooks/proactive-summary';
import { useResponseSound } from './hooks/response-sound';
import { useIsDesktop } from './hooks/responsive';
import {
  MAX_AKILIO_HISTORY_MESSAGES,
  readLocalValue,
  safeJsonParse,
  useLocalMessages,
  useLocalString,
  writeLocalValue,
} from './hooks/storage';
import { useNativeHandover } from './hooks/use-native-handover';
import { CartCapabilitiesContext } from './lib/cart-capabilities';
import {
  AkilioClient,
  AkilioHttpError,
  customerErrorMessage,
  recoverMissingConversation,
} from './lib/client';
import { readableColors } from './lib/colors';
import { resolveCopy } from './lib/copy';
import { publicPageUrl } from './lib/page-url';
import { addToStorefrontCart } from './lib/storefront-cart';
import { resolveLanguagePack } from './locales';
import widgetCss from './styles.css?inline';
import {
  AkilioAgentTool,
  AkilioAnalyticsConsent,
  AkilioCapability,
  AkilioCartAction,
  AkilioCartLine,
  AkilioChatMessage,
  AkilioChatRequest,
  AkilioChatResponse,
  AkilioCommerceCapability,
  AkilioCommercePublicAction,
  AkilioCommercePublicResponse,
  AkilioContactRequest,
  AkilioCustomerAction,
  AkilioDraftOptions,
  AkilioEntryContext,
  AkilioFeedbackRating,
  AkilioPageContext,
  AkilioProduct,
  AkilioProductVariant,
  AkilioProjectConfig,
  AkilioPublicApi,
  AkilioPublicApiError,
  AkilioPublicApiErrorCode,
  AkilioQuickActionOption,
  AkilioTypeDraftOptions,
  AkilioWidgetProps,
  StreamEventType,
} from './types';

import { useWebsiteAnalytics } from './hooks/use-website-analytics';

function dispatchAkilioEvent(
  name: StreamEventType,
  detail?: Record<string, unknown>
) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(`akilio:${name}`, { detail: detail || {} })
  );
}

function publicApiError(code: AkilioPublicApiErrorCode, message: string) {
  return new AkilioPublicApiError(code, message);
}

function createMessageId(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
function nowIso(): string {
  return new Date().toISOString();
}
function getCurrentPageContext(
  input?: AkilioPageContext | (() => AkilioPageContext)
): AkilioPageContext {
  const base = typeof input === 'function' ? input() : input || {};
  if (typeof window === 'undefined') return base;
  return {
    title: base.title || document.title,
    ...base,
    url: publicPageUrl(base.url || window.location.href),
  };
}

function normalizeEntryContext(
  entryContext: AkilioEntryContext | undefined,
  page: AkilioPageContext
): AkilioEntryContext | undefined {
  const source = entryContext || {
    origin: {
      surface: 'widget_launcher' as const,
      trigger: 'manual_open' as const,
    },
  };
  const truncate = (value: string | undefined, limit: number) =>
    value?.trim().slice(0, limit) || undefined;
  const pageUrl = publicPageUrl(source.page?.url || page.url);
  const pageContext = pageUrl
    ? {
        url: pageUrl,
        title: truncate(source.page?.title || page.title, 500),
        section: source.page?.section
          ? {
              id: truncate(source.page.section.id, 255),
              title: truncate(source.page.section.title, 500),
              anchor: truncate(source.page.section.anchor, 255),
            }
          : undefined,
      }
    : undefined;
  const selection = truncate(source.selection?.text, 5000)
    ? {
        text: truncate(source.selection?.text, 5000)!,
        start_offset:
          Number.isInteger(source.selection?.start_offset) &&
          source.selection!.start_offset! >= 0
            ? source.selection!.start_offset
            : undefined,
        end_offset:
          Number.isInteger(source.selection?.end_offset) &&
          source.selection!.end_offset! >= 0
            ? source.selection!.end_offset
            : undefined,
        selector: truncate(source.selection?.selector, 1000),
      }
    : undefined;
  return {
    schema_version: '1.0',
    origin: source.origin,
    page: pageContext,
    subject: source.subject,
    selection,
    state: source.state,
    metadata: source.metadata,
  };
}

function analyticsEntryContext(context: AkilioEntryContext | undefined) {
  if (!context) return undefined;
  return {
    schema_version: context.schema_version,
    origin: context.origin,
    page: context.page
      ? {
          url: publicPageUrl(context.page.url),
          section: context.page.section?.id
            ? { id: context.page.section.id }
            : undefined,
        }
      : undefined,
    subject: context.subject
      ? { type: context.subject.type, id: context.subject.id }
      : undefined,
  };
}
function resolveTheme(
  config?: AkilioProjectConfig | null,
  override?: AkilioWidgetProps['theme'],
  colorMode: 'light' | 'dark' = 'light'
): Record<string, string> {
  const theme = { ...(config?.theme_config || {}), ...(override || {}) };
  const brand = config?.business_profile?.brand;
  const primary = String(
    override?.primary_color || brand?.primary_color || '#0F766E'
  );
  const hover = String(theme.primary_dark_color || '#115E59');
  const foreground = String(theme.primary_foreground_color || '#ffffff');
  const accent = String(
    override?.accent_color || brand?.secondary_color || '#2563eb'
  );
  const readable = readableColors({ primary, hover, foreground, accent });
  return {
    '--akilio-primary': primary,
    '--akilio-primary-hover': readable?.hover || hover,
    '--akilio-primary-foreground': readable?.foreground || foreground,
    '--akilio-primary-text':
      (colorMode === 'dark' ? readable?.textOnDark : readable?.textOnLight) ||
      primary,
    '--akilio-bubble-end': readable?.bubbleEnd || primary,
    '--akilio-accent': accent,
    '--akilio-radius': String(theme.radius || '22px'),
    '--akilio-panel-width': `${Number(theme.panel_width || 440)}px`,
    '--akilio-z-index': String(Number(theme.z_index || 2147483647)),
    '--akilio-surface': String(theme.surface_color || ''),
    '--akilio-text': String(theme.text_color || ''),
    '--akilio-muted': String(theme.muted_color || ''),
  };
}
function useBodyPush(open: boolean, enabled: boolean) {
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.classList.toggle('akilio-panel-open', open && enabled);
    return () => root.classList.remove('akilio-panel-open');
  }, [open, enabled]);
}
function normalizeSuggestions(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 6);
}

function responseAnswer(response: AkilioChatResponse): string {
  const content = response.content;
  if (content.markdown?.trim()) return content.markdown;
  if (content.plain_text?.trim()) return content.plain_text;
  return response.answer?.trim() ? response.answer : '';
}

function parseStructuredContent(
  value?: string
): Record<string, unknown> | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as unknown;
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function mapBackendMessage(
  response: AkilioChatResponse,
  commerceEnabled = true
): AkilioChatMessage {
  const clarification = response.intent_decision?.clarification || null;
  return {
    id: createMessageId(),
    role: 'assistant',
    nativeHandoffOffer: response.response_type === 'native_handoff_offer',
    content: responseAnswer(response),
    backendMessageId: response.message_id,
    conversationId: response.conversation_id,
    confidence: response.confidence,
    sources: response.sources || [],
    commerce: commerceEnabled ? normalizeCommerce(response.commerce) : null,
    // A sensitive action cannot proceed while the server needs more context.
    agentTool: clarification ? null : normalizeAgentTool(response.agent_tool),
    clarification,
    suggestions: normalizeSuggestions(response.suggestions),
    intentDecision:
      response.response_type === 'native_handoff_offer'
        ? undefined
        : response.intent_decision,
    proactiveActions: Array.isArray(response.proactive_actions)
      ? response.proactive_actions
      : [],
    actions: Array.isArray(response.actions)
      ? response.actions.map(
          (
            a: Omit<AkilioCustomerAction, 'quickActions'> & {
              quick_actions?: AkilioQuickActionOption[];
            },
            any
          ) => ({
            ...a,
            quickActions: Array.isArray(a.quick_actions) ? a.quick_actions : [],
          })
        )
      : [],
    createdAt: nowIso(),
  };
}

function normalizeCommerce(
  response: AkilioCommercePublicResponse | null | undefined
): AkilioCommerceCapability | null {
  if (!response || typeof response.capability !== 'string') return null;
  const capability = response.capability.trim();
  if (!capability) return null;
  const normalizeProducts = (items: unknown) =>
    (Array.isArray(items) ? items : []).filter((product) =>
      Boolean(
        product &&
        typeof product === 'object' &&
        typeof product.id === 'string' &&
        typeof product.title === 'string' &&
        Array.isArray(product.variants)
      )
    ) as unknown as AkilioProduct[];
  const products = normalizeProducts(response.products);
  const suggestedProducts = normalizeProducts(response.suggested_products);
  const trustedProductIds = new Set(
    [...products, ...suggestedProducts].map((product) => product.id)
  );
  const actions = (
    Array.isArray(response.actions) ? response.actions : []
  ).filter(
    (action) =>
      action &&
      (action.type === 'view_product' ||
        action.type === 'compare' ||
        action.type === 'add_to_cart') &&
      typeof action.product_id === 'string' &&
      trustedProductIds.has(action.product_id) &&
      (action.type !== 'add_to_cart' ||
        (typeof action.variant_id === 'string' &&
          action.requires_confirmation === true &&
          Boolean(action.confirmation?.capability_id) &&
          Boolean(action.confirmation?.payload)))
  );
  if (!products.length && !suggestedProducts.length && !actions.length)
    return null;
  return { capability, products, suggestedProducts, actions };
}

function normalizeAgentTool(
  value: Record<string, unknown> | null | undefined
): AkilioAgentTool | null {
  return value && typeof value.tool_id === 'string'
    ? (value as unknown as AkilioAgentTool)
    : null;
}

function productFromToolResult(result: unknown): AkilioProduct | null {
  const record =
    result && typeof result === 'object'
      ? (result as Record<string, unknown>)
      : null;
  const candidate =
    record?.product && typeof record.product === 'object'
      ? (record.product as Record<string, unknown>)
      : record;

  if (
    !candidate ||
    typeof candidate.id !== 'string' ||
    typeof candidate.title !== 'string' ||
    !Array.isArray(candidate.variants)
  ) {
    return null;
  }

  return candidate as unknown as AkilioProduct;
}

function capabilityMatches(capability: AkilioCapability, codes: string[]) {
  return codes.includes(capability.code || capability.id);
}

function payloadMatchesSchema(
  schema: Record<string, unknown> | undefined,
  payload: Record<string, unknown>
): boolean {
  if (!schema) return true;
  const required = Array.isArray(schema.required)
    ? schema.required.filter((key): key is string => typeof key === 'string')
    : [];
  if (
    required.some((key) => payload[key] === undefined || payload[key] === '')
  ) {
    return false;
  }
  const properties = schema.properties;
  if (!properties || typeof properties !== 'object') return true;
  return Object.entries(properties as Record<string, unknown>).every(
    ([key, definition]) => {
      if (payload[key] === undefined) return true;
      const type =
        definition && typeof definition === 'object'
          ? (definition as Record<string, unknown>).type
          : undefined;
      return (
        !type ||
        (type === 'string' && typeof payload[key] === 'string') ||
        (type === 'number' && typeof payload[key] === 'number') ||
        (type === 'integer' && Number.isInteger(payload[key])) ||
        (type === 'boolean' && typeof payload[key] === 'boolean') ||
        (type === 'object' && typeof payload[key] === 'object') ||
        (type === 'array' && Array.isArray(payload[key]))
      );
    }
  );
}

function AkilioWidgetContent({
  apiBaseUrl = 'https://api.akilio-ai.com/public/api/v1',
  widgetKey,
  locale: localeOverride,
  mode: modeOverride,
  colorMode,
  allowColorModeToggle: allowColorModeToggleOverride,
  showAkilioBranding = true,
  streaming = true,
  enableResponseSound: enableResponseSoundOverride,
  webPushServiceWorker = '/akilio-support-push.js',
  responseSoundVolume: responseSoundVolumeOverride,
  defaultOpen = false,
  open: controlledOpen,
  launcher = 'default',
  launcherPosition,
  launcherExperience: launcherExperienceOverride,
  contextualPrompt: contextualPromptOverride,
  proactiveSummary = false,
  persistOpenState = true,
  enableTour: enableTourOverride,
  tourDelayMs: tourDelayMsOverride,
  tourVersion = 'v1',
  enableLocalHistory = true,
  enableServerHistorySync = true,
  anonymousId,
  externalUserId,
  channel,
  productArea,
  assistantMode,
  pageContext,
  entryContext,
  auth,
  accessToken,
  privacyNotice,
  privacyNoticeUrl,
  requireConsent,
  consentNoticeVersion = 'v1',
  initialConsent = false,
  onConsentChange,
  analyticsConsent,
  onAnalyticsDiagnostic,
  agentName,
  welcomeMessage,
  starterPrompts,
  copy: copyOverrides,
  translations,
  theme,
  className,
  onOpenChange,
  onMessage,
  onResponse,
  cacheProjectConfig = true,
  fetchImpl,
  onProductClick,
  onError,
  integration,
}: AkilioWidgetProps) {
  if (!widgetKey) throw new Error('Provide widgetKey to AkilioWidget.');
  const chatPanelRef = useRef<ChatPanelHandle | null>(null);
  const panelId = `akilio-chat-panel-${useId().replace(/:/g, '')}`;
  const typingRef = useRef<{
    id: number;
    reject: (error: AkilioPublicApiError) => void;
    timer?: number;
  } | null>(null);
  const typingSequenceRef = useRef(0);
  const feedbackRequestsRef = useRef(new Set<string>());
  const publicStateRef = useRef({
    open: false,
    busy: false,
    conversationId: null as string | null,
  });
  const projectConfigStorageKey = `akilio:${widgetKey}:${localeOverride || 'default'}:config:v2`;
  const [widgetRoot, setWidgetRoot] = useState<HTMLDivElement | null>(null);
  const effectiveAuth = useMemo(
    () => ({ ...(auth || {}), accessToken: auth?.accessToken || accessToken }),
    [accessToken, auth]
  );
  const client = useMemo(
    () =>
      new AkilioClient({
        apiBaseUrl,
        auth: effectiveAuth,
        fetchImpl,
        mode: modeOverride ?? 'floating',
        locale: localeOverride ?? '',
        integration,
      }),
    [
      apiBaseUrl,
      effectiveAuth,
      fetchImpl,
      integration,
      modeOverride,
      localeOverride,
    ]
  );
  const isDesktop = useIsDesktop();
  const [projectConfig, setProjectConfig] =
    useState<AkilioProjectConfig | null>(
      safeJsonParse<AkilioProjectConfig | null>(
        cacheProjectConfig ? readLocalValue(projectConfigStorageKey) : null,
        null
      )
    );
  const locale = localeOverride || projectConfig?.default_language || 'en';
  const publishedTheme = projectConfig?.theme_config;
  const mode = modeOverride ?? publishedTheme?.widget_mode ?? 'floating';
  const allowColorModeToggle =
    allowColorModeToggleOverride ??
    publishedTheme?.allow_color_mode_toggle ??
    true;
  const enableResponseSound =
    enableResponseSoundOverride ??
    publishedTheme?.enable_response_sound ??
    false;
  const responseSoundVolume =
    responseSoundVolumeOverride ??
    publishedTheme?.response_sound_volume ??
    0.22;
  const launcherExperience =
    launcherExperienceOverride ??
    publishedTheme?.launcher_experience ??
    'adaptive';
  const enableTour = enableTourOverride ?? publishedTheme?.enable_tour ?? true;
  const tourDelayMs =
    tourDelayMsOverride ?? publishedTheme?.tour_delay_ms ?? 3000;
  const contextualPrompt = contextualPromptOverride ?? {
    enabled: publishedTheme?.contextual_prompt_enabled ?? false,
    trigger: 'near-page-end' as const,
    threshold: publishedTheme?.contextual_prompt_threshold,
    placeholder: publishedTheme?.contextual_prompt_placeholder,
    dismissible: publishedTheme?.contextual_prompt_dismissible,
  };
  const { prepare: prepareResponseSound, play: playResponseSound } =
    useResponseSound(enableResponseSound, responseSoundVolume);
  const [identityRequirement, setIdentityRequirement] = useState<
    import('./types').AkilioIdentityRequirement | null
  >(null);
  const identitySubmitRef = useRef<
    | ((
        question: string,
        intent?: AkilioChatRequest['intent'],
        confirmationId?: string,
        replay?: boolean,
        clarification?: AkilioChatRequest['clarification_response'],
        entry?: AkilioEntryContext,
        voiceTranscriptionId?: string,
        externalResumeToken?: string
      ) => Promise<AkilioChatResponse>)
    | null
  >(null);
  const identityResumeRef = useRef<(() => Promise<AkilioChatResponse>) | null>(
    null
  );
  useEffect(() => {
    setIdentityRequirement(null);
    identityResumeRef.current = null;
  }, [widgetKey, locale]);
  const [configError, setConfigError] = useState<string | null>(null);
  const [configVerified, setConfigVerified] = useState(false);
  const analytics = useWebsiteAnalytics({
    project: widgetKey,
    config: projectConfig,
    verified: configVerified,
    consent: analyticsConsent,
    locale,
    channel,
    persist: enableLocalHistory,
    onDiagnostic: onAnalyticsDiagnostic,
  });
  const [loading, setLoading] = useState(false);
  const [voicePending, setVoicePending] = useState(false);
  const voicePendingRef = useRef(false);
  const [rateLimitedUntil, setRateLimitedUntil] = useState(0);
  const [streamActivity, setStreamActivity] = useState({
    stage: '',
    message: '',
  });
  const [streamingMessage, setStreamingMessage] =
    useState<AkilioChatMessage | null>(null);
  const [feedbackPending, setFeedbackPending] = useState<
    Record<string, AkilioFeedbackRating | undefined>
  >({});
  const nativeConversationKey = `akilio:${widgetKey}:native-conversation-id:v1`;
  const nativeStorage = useMemo(
    () =>
      projectConfig?.native_handover?.protocol_version === 1 &&
      (projectConfig.native_handover.enabled ||
        (enableLocalHistory && !!readLocalValue(nativeConversationKey))),
    [projectConfig?.native_handover, enableLocalHistory, nativeConversationKey]
  );
  const [messages, setMessages, , historyReady] = useLocalMessages({
    enabled: enableLocalHistory,
    widgetKey,
    locale: nativeStorage ? 'native-v1' : locale,
  });
  const [conversationId, setConversationId] = useLocalString({
    enabled: enableLocalHistory,
    key: nativeStorage
      ? nativeConversationKey
      : `akilio:${widgetKey}:${locale}:conversation-id:v2`,
    initialValue:
      nativeStorage && enableLocalHistory
        ? readLocalValue(`akilio:${widgetKey}:${locale}:conversation-id:v2`) ||
          ''
        : undefined,
  });
  const [identityConversationId, setIdentityConversationId] = useLocalString({
    enabled: enableLocalHistory,
    key: `akilio:${widgetKey}:identity-conversation:v1`,
  });
  const nativeProtocol = projectConfig?.native_handover?.protocol_version === 1;
  const native = useNativeHandover({
    client,
    project: widgetKey,
    conversation: conversationId,
    protocol: nativeProtocol && historyReady,
    persist: enableLocalHistory,
    setMessages,
    onAnalyticsFacts: (facts, conversation) =>
      analytics.facts(facts, conversation),
    onHumanReply: () => {
      playResponseSound();
      if (!publicStateRef.current.open) setAnswerReady(true);
    },
  });
  const identityConversationRef = useRef(conversationId);
  useEffect(() => {
    if (
      identityConversationRef.current &&
      identityConversationRef.current !== conversationId
    ) {
      setIdentityRequirement(null);
      identityResumeRef.current = null;
    }
    identityConversationRef.current = conversationId;
  }, [conversationId]);
  const [contextId, setContextId] = useLocalString({
    enabled: enableLocalHistory,
    key: `akilio:${widgetKey}:${locale}:context-id:v1`,
  });
  const [storedEntryContext, setStoredEntryContext] = useLocalString({
    enabled: enableLocalHistory,
    key: `akilio:${widgetKey}:${locale}:entry-context:v1`,
  });
  const activeEntryContext = safeJsonParse<AkilioEntryContext | null>(
    storedEntryContext,
    null
  );
  const [discoveredCapabilities, setDiscoveredCapabilities] = useState<
    AkilioCapability[]
  >([]);
  const [storedOpen, setStoredOpen] = useLocalString({
    enabled: persistOpenState,
    key: `akilio:${widgetKey}:panel-open:v2`,
    initialValue: defaultOpen ? 'true' : '',
  });
  const [tourSeen, setTourSeen] = useLocalString({
    enabled: true,
    key: `akilio:${widgetKey}:coachmark:${tourVersion || 'v1'}`,
  });
  const [launcherDiscovery, setLauncherDiscovery] = useLocalString({
    enabled: true,
    key: `akilio:${widgetKey}:launcher-discovery:v1`,
  });
  const [coachmarkVisible, setCoachmarkVisible] = useState(false);
  const [launcherExpanded, setLauncherExpanded] = useState(false);
  const [answerReady, setAnswerReady] = useState(false);
  const [launcherTypedLabel, setLauncherTypedLabel] = useState('');
  const [launcherTyping, setLauncherTyping] = useState(false);
  const [storedConsent, setStoredConsent] = useLocalString({
    enabled: true,
    key: `akilio:${widgetKey}:consent:${consentNoticeVersion}`,
    initialValue: initialConsent ? 'true' : '',
  });
  const [openState, setOpenState] = useState(defaultOpen);
  const [storedColorMode, setStoredColorMode] = useLocalString({
    enabled: true,
    key: `akilio:${widgetKey}:color-mode:v1`,
  });
  // Keep the server render and the browser's first hydration render identical.
  // Browser color preferences are applied by the effect below after hydration.
  const [systemColorMode, setSystemColorMode] = useState<'light' | 'dark'>(
    'light'
  );

  const inline = mode === 'inline';
  const contextualPromptOptions =
    typeof contextualPrompt === 'boolean'
      ? { enabled: contextualPrompt }
      : contextualPrompt;
  const contextualPromptEnabled = contextualPromptOptions?.enabled === true;
  const contextualPromptThreshold = Math.min(
    2000,
    Math.max(0, Number(contextualPromptOptions?.threshold ?? 320) || 0)
  );
  const nearPageEnd = useNearPageEnd(
    contextualPromptEnabled && !inline,
    contextualPromptThreshold
  );
  const [contextualPromptDismissed, setContextualPromptDismissed] =
    useState(false);
  const proactiveSummaryOptions =
    typeof proactiveSummary === 'boolean'
      ? { enabled: proactiveSummary }
      : proactiveSummary;
  const summaryCapabilityEnabled = Boolean(
    projectConfig?.capabilities?.chat?.intents.some(
      (intent) =>
        intent.code === 'summarize_page' &&
        intent.enabled &&
        intent.surfaces.includes('widget')
    )
  );
  const proactiveSummaryScore = useProactiveSummaryScore(
    Boolean(
      proactiveSummaryOptions?.enabled && summaryCapabilityEnabled && !inline
    )
  );
  const proactiveSummaryThreshold = Math.max(
    1,
    Number(proactiveSummaryOptions?.threshold ?? 4) || 4
  );
  const proactiveSummaryVersion = proactiveSummaryOptions?.version || 'v1';
  const [proactiveSummarySeen, setProactiveSummarySeen] = useLocalString({
    enabled: true,
    key: `akilio:${widgetKey}:proactive-summary:${encodeURIComponent(
      typeof window === 'undefined' ? '' : window.location.pathname
    )}:${proactiveSummaryVersion}`,
  });
  const effectiveLauncherPosition =
    launcherPosition ??
    theme?.launcher_position ??
    projectConfig?.theme_config?.launcher_position ??
    'bottom-right';
  const edgeDrawer =
    !inline && effectiveLauncherPosition === 'right-middle' && isDesktop;
  // The vertical edge tab has its own established layout; retain it while the
  // adaptive capsule is validated in its horizontal positions.
  const effectiveLauncherExperience =
    effectiveLauncherPosition === 'right-middle'
      ? 'static'
      : launcherExperience;
  const floatingPopup = mode === 'floating' && !edgeDrawer;
  const legacySidePanel = mode === 'hybrid' || mode === 'side-panel';
  const desktopPanel =
    !inline && (mode === 'side-panel' || (mode === 'hybrid' && isDesktop));
  const drawerPanel =
    !inline &&
    !floatingPopup &&
    (edgeDrawer || mode === 'drawer' || (mode === 'hybrid' && !isDesktop));
  const uncontrolledOpen = persistOpenState
    ? storedOpen === 'true' || openState
    : openState;
  const panelOpen = inline || (controlledOpen ?? uncontrolledOpen);
  const configuredColorMode =
    colorMode ??
    theme?.color_mode ??
    projectConfig?.theme_config?.color_mode ??
    'system';
  const selectedColorMode =
    storedColorMode === 'light' ||
    storedColorMode === 'dark' ||
    storedColorMode === 'system'
      ? storedColorMode
      : configuredColorMode;
  const effectiveColorMode: 'light' | 'dark' =
    selectedColorMode === 'system' ? systemColorMode : selectedColorMode;
  const copy = useMemo(
    () =>
      resolveCopy({
        locale,
        translations,
        agentName,
        welcomeMessage,
        starterPrompts,
        brandName: theme?.brand_name,
        projectConfig,
        overrides: copyOverrides,
        hideBranding:
          projectConfig?.widget_policy?.branding === 'white_label' ||
          (projectConfig?.widget_policy?.branding !== 'akilio_required' &&
            !showAkilioBranding),
      }),
    [
      copyOverrides,
      locale,
      translations,
      projectConfig,
      showAkilioBranding,
      agentName,
      welcomeMessage,
      starterPrompts,
      theme?.brand_name,
    ]
  );
  const widgetPolicy = projectConfig?.widget_policy;
  const widgetAvailable = widgetPolicy?.available !== false;
  const commerceEnabled = widgetPolicy?.commerce_enabled !== false;
  const effectiveAssistantMode = widgetPolicy?.assistant_mode || assistantMode;
  const displayAkilioBranding =
    widgetPolicy?.branding === 'akilio_required' ||
    (widgetPolicy?.branding !== 'white_label' && showAkilioBranding);
  const showPoweredBy = widgetPolicy?.branding === 'akilio_required';
  const displayedMessages = useMemo(
    () =>
      messages.map((message) => {
        let next =
          !commerceEnabled && message.commerce
            ? { ...message, commerce: null }
            : message;
        if (
          (projectConfig?.native_handover?.enabled && !native.unsupported) ||
          native.isHuman
        ) {
          next = {
            ...next,
            intentDecision:
              next.intentDecision?.intent_id === 'human_request'
                ? undefined
                : next.intentDecision,
            actions: next.actions?.filter(
              (a) => a.type !== 'start_human_handoff'
            ),
          };
          if (next.agentTool?.action === 'confirm_human_request')
            next = { ...next, agentTool: null };
        }
        return next;
      }),
    [
      commerceEnabled,
      messages,
      projectConfig?.native_handover?.enabled,
      native.isHuman,
      native.unsupported,
    ]
  );
  const styleVars = useMemo(
    () => resolveTheme(projectConfig, theme, effectiveColorMode),
    [projectConfig, theme, effectiveColorMode]
  );
  const effectiveRequireConsent =
    requireConsent ?? projectConfig?.require_consent ?? false;
  const effectivePrivacyNotice =
    privacyNotice ?? projectConfig?.privacy_notice ?? '';
  const effectivePrivacyUrl =
    privacyNoticeUrl ?? projectConfig?.privacy_notice_url;
  const consentDecision: 'pending' | 'accepted' | 'rejected' =
    storedConsent === 'true' || storedConsent === 'accepted'
      ? 'accepted'
      : storedConsent === 'rejected'
        ? 'rejected'
        : 'pending';
  const consentGranted = consentDecision === 'accepted';
  useEffect(() => {
    if (native.status === 'access_lost')
      void analytics.forget(conversationId || undefined);
  }, [analytics, conversationId, native.status]);
  // Anonymous identity belongs to the backend and is resumed with its rotating
  // continuation credential. `subject` remains only for client compatibility.
  const widgetSubject = undefined;

  const controlledAnalytics = useRef<{
    value: boolean;
    method?: 'launcher' | 'contextual_prompt' | 'proactive_prompt' | 'host_api';
  }>({ value: controlledOpen ?? false });
  const setOpen = useCallback(
    (
      value: boolean,
      method:
        | 'launcher'
        | 'contextual_prompt'
        | 'proactive_prompt'
        | 'host_api' = 'host_api'
    ) => {
      if (inline) return;
      const changed = publicStateRef.current.open !== value;
      publicStateRef.current.open = value;
      if (controlledOpen === undefined) {
        setOpenState(value);
        if (persistOpenState) setStoredOpen(value ? 'true' : '');
      }
      onOpenChange?.(value);
      if (changed) {
        dispatchAkilioEvent(value ? 'open' : 'close');
        if (value) {
          if (controlledOpen === undefined) analytics.opened(method);
          else controlledAnalytics.current.method = method;
        }
        const page = getCurrentPageContext(pageContext);
        void client
          .sendWidgetEvent(widgetKey, widgetSubject, {
            event_id: createMessageId(),
            event_type: value ? 'widget_opened' : 'widget_closed',
            entry_context: analyticsEntryContext(
              activeEntryContext || normalizeEntryContext(undefined, page)
            ),
            metadata: {
              // page_url: page.url,
              // surface: activeEntryContext?.origin.surface || 'widget_launcher',
              // trigger: activeEntryContext?.origin.trigger || 'manual_open',
            },
          })
          .catch(() => undefined);
      }
    },
    [
      activeEntryContext?.origin.surface,
      activeEntryContext?.origin.trigger,
      analytics,
      client,
      controlledOpen,
      inline,
      onOpenChange,
      pageContext,
      persistOpenState,
      widgetKey,
      setStoredOpen,
      widgetSubject,
    ]
  );

  useEffect(() => {
    if (
      !webPushServiceWorker ||
      !projectConfig?.native_handover?.web_push_public_key ||
      !enableLocalHistory ||
      !historyReady
    )
      return;
    const url = new URL(window.location.href);
    const requested = url.searchParams.get('akilio_support');
    if (
      url.searchParams.get('akilio_widget') !== widgetKey ||
      !requested ||
      !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(requested)
    )
      return;
    if (requested !== conversationId) {
      setMessages([]);
      setConversationId(requested);
    }
    setOpen(true);
    url.searchParams.delete('akilio_support');
    url.searchParams.delete('akilio_widget');
    window.history.replaceState(window.history.state, '', url);
  }, [
    webPushServiceWorker,
    projectConfig?.native_handover?.web_push_public_key,
    enableLocalHistory,
    historyReady,
    widgetKey,
    conversationId,
    setMessages,
    setConversationId,
    setOpen,
  ]);

  const {
    cart,
    loading: cartLoading,
    refresh: refreshCart,
  } = useCurrentCart({
    client,
    widgetKey,
    subject: widgetSubject,
    enabled: commerceEnabled,
    open: panelOpen,
  });
  useEffect(() => {
    if (controlledOpen === undefined || inline) return;
    const previous = controlledAnalytics.current;
    if (controlledOpen && !previous.value)
      analytics.opened(previous.method || 'host_api');
    controlledAnalytics.current = { value: controlledOpen };
  }, [analytics, controlledOpen, inline]);

  const launcherControls = useMemo(
    () => ({
      open: panelOpen,
      openChat: () => setOpen(true, 'launcher'),
      closeChat: () => setOpen(false),
      toggleChat: () => setOpen(!panelOpen, 'launcher'),
    }),
    [panelOpen, setOpen]
  );
  const dismissCoachmark = useCallback(() => {
    setCoachmarkVisible(false);
    setTourSeen('seen');
  }, [setTourSeen]);
  const openFromCoachmark = useCallback(() => {
    dismissCoachmark();
    setOpen(true, 'launcher');
  }, [dismissCoachmark, setOpen]);
  const setConsentDecision = useCallback(
    (decision: 'pending' | 'accepted' | 'rejected') => {
      setStoredConsent(decision === 'pending' ? '' : decision);
      if (decision !== 'pending') {
        onConsentChange?.(decision === 'accepted');
      }
    },
    [onConsentChange, setStoredConsent]
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const update = () => setSystemColorMode(media.matches ? 'dark' : 'light');
    update();
    media.addEventListener?.('change', update);
    return () => media.removeEventListener?.('change', update);
  }, []);

  const toggleColorMode = useCallback(() => {
    setStoredColorMode(effectiveColorMode === 'dark' ? 'light' : 'dark');
  }, [effectiveColorMode, setStoredColorMode]);

  useBodyPush(panelOpen, desktopPanel && legacySidePanel);

  useEffect(() => {
    const eligible =
      enableTour &&
      effectiveLauncherExperience === 'static' &&
      !inline &&
      launcher === 'default' &&
      widgetAvailable &&
      !panelOpen;

    if (!eligible) {
      setCoachmarkVisible(false);
      if (panelOpen && enableTour) setTourSeen('seen');
      return;
    }

    const showCoachmark = (force = false) => {
      if (force || tourSeen !== 'seen') setCoachmarkVisible(true);
    };
    const timer = window.setTimeout(
      () => showCoachmark(false),
      Math.min(60000, Math.max(0, Number(tourDelayMs) || 0))
    );
    const replay = () => showCoachmark(true);
    window.addEventListener('akilio:start-tour', replay);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('akilio:start-tour', replay);
    };
  }, [
    enableTour,
    inline,
    launcher,
    effectiveLauncherExperience,
    panelOpen,
    setTourSeen,
    tourDelayMs,
    tourSeen,
    widgetAvailable,
  ]);

  useEffect(() => {
    const canUseAdaptiveLauncher =
      effectiveLauncherExperience === 'adaptive' &&
      !inline &&
      launcher === 'default' &&
      widgetAvailable &&
      !panelOpen &&
      !answerReady;
    if (!canUseAdaptiveLauncher) {
      setLauncherExpanded(false);
      return;
    }
    if (launcherDiscovery) return;
    const revealTimer = window.setTimeout(() => {
      setLauncherExpanded(true);
      setLauncherDiscovery('seen');
    }, 1800);
    return () => window.clearTimeout(revealTimer);
  }, [
    answerReady,
    inline,
    launcher,
    launcherDiscovery,
    effectiveLauncherExperience,
    panelOpen,
    setLauncherDiscovery,
    widgetAvailable,
  ]);

  useEffect(() => {
    if (!launcherExpanded) return;
    const collapseTimer = window.setTimeout(
      () => setLauncherExpanded(false),
      10000
    );
    return () => window.clearTimeout(collapseTimer);
  }, [launcherExpanded]);

  useEffect(() => {
    if (!answerReady) return;
    const clearTimer = window.setTimeout(() => setAnswerReady(false), 8000);
    return () => window.clearTimeout(clearTimer);
  }, [answerReady]);

  useEffect(() => {
    if (!coachmarkVisible) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismissCoachmark();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [coachmarkVisible, dismissCoachmark]);

  useEffect(() => {
    let cancelled = false;
    setConfigVerified(false);
    client
      .getProjectConfig(widgetKey)
      .then((config) => {
        if (!cancelled) {
          if (cacheProjectConfig)
            writeLocalValue(projectConfigStorageKey, JSON.stringify(config));
          setProjectConfig(config);
          setConfigVerified(true);
          setConfigError(null);
        }
      })
      .catch((error: Error) => {
        if (!cancelled) {
          setConfigError(error.message);
          onError?.(error);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [
    cacheProjectConfig,
    client,
    onError,
    projectConfigStorageKey,
    widgetKey,
  ]);

  useEffect(() => {
    client
      .prepareWidgetToken(widgetKey)
      .catch((error: Error) => onError?.(error));
  }, [client, onError, widgetKey]);

  useEffect(() => {
    const record = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          eventType: import('./types').AkilioWidgetAnalyticsEventType;
          entryContext: AkilioEntryContext;
        }>
      ).detail;
      if (!detail) return;
      void client
        .sendWidgetEvent(widgetKey, widgetSubject, {
          event_id: createMessageId(),
          event_type: detail.eventType,
          entry_context: analyticsEntryContext(detail.entryContext),
          metadata: {
            // surface: detail.entryContext.origin.surface,
            // trigger: detail.entryContext.origin.trigger,
            // page_url: detail.entryContext.page?.url,
            // section_id: detail.entryContext.page?.section?.id,
            // subject_type: detail.entryContext.subject?.type,
            // subject_id: detail.entryContext.subject?.id
          },
        })
        .catch(() => undefined);
    };
    window.addEventListener('akilio:contextual-entry', record);
    return () => window.removeEventListener('akilio:contextual-entry', record);
  }, [client, widgetKey, widgetSubject]);

  useEffect(() => {
    let cancelled = false;
    client
      .getCapabilities(widgetKey, widgetSubject)
      .then((capabilities) => {
        if (!cancelled) setDiscoveredCapabilities(capabilities);
      })
      .catch(() => {
        // Older backends do not expose this optional endpoint. Existing chat
        // actions remain available through the public project configuration.
        if (!cancelled) setDiscoveredCapabilities([]);
      });
    return () => {
      cancelled = true;
    };
  }, [client, onError, widgetKey, widgetSubject]);
  useEffect(() => {
    if (
      (nativeProtocol && !native.unsupported) ||
      !enableServerHistorySync ||
      !conversationId ||
      messages.length > 0
    )
      return;
    let cancelled = false;
    client
      .getConversation(widgetKey, widgetSubject, conversationId)
      .then((conversation) => {
        if (cancelled) return;
        setMessages(
          conversation.messages
            .map((message) => ({
              id: message.id,
              backendMessageId:
                message.role === 'assistant' ? message.id : undefined,
              conversationId: conversation.id,
              role: message.role,
              content: message.content,
              sources: message.sources || [],
              confidence: message.confidence,
              commerce: (() => {
                const metadata =
                  message.metadata && typeof message.metadata === 'object'
                    ? (message.metadata as Record<string, unknown>)
                    : null;
                const structured = parseStructuredContent(
                  message.structured_content
                );
                if (!commerceEnabled) return null;
                const stored = (metadata?.commerce || structured?.commerce) as
                  | (AkilioCommercePublicResponse & {
                      suggestedProducts?: AkilioProduct[];
                      display?: 'list' | 'detail';
                    })
                  | null;
                if (!stored) return null;
                const normalized = normalizeCommerce({
                  ...stored,
                  suggested_products:
                    stored.suggested_products || stored.suggestedProducts,
                });
                return normalized
                  ? { ...normalized, display: stored.display }
                  : null;
              })(),
              suggestions: (() => {
                const metadata =
                  message.metadata && typeof message.metadata === 'object'
                    ? (message.metadata as Record<string, unknown>)
                    : null;
                const structured = parseStructuredContent(
                  message.structured_content
                );
                return normalizeSuggestions(
                  metadata?.suggestions || structured?.suggestions
                );
              })(),
              actions: (() => {
                const metadata = message.metadata as
                  Record<string, unknown> | undefined;
                const structured = parseStructuredContent(
                  message.structured_content
                );
                const actions = metadata?.actions || structured?.actions;
                return Array.isArray(actions)
                  ? (actions as AkilioCustomerAction[])
                  : [];
              })(),
              createdAt: message.created_at,
            }))
            .slice(-MAX_AKILIO_HISTORY_MESSAGES)
        );
      })
      .catch(() => {
        if (!nativeProtocol) setConversationId('');
      });
    return () => {
      cancelled = true;
    };
  }, [
    client,
    commerceEnabled,
    conversationId,
    enableServerHistorySync,
    nativeProtocol,
    native.unsupported,
    messages.length,
    widgetKey,
    setConversationId,
    setMessages,
    widgetSubject,
  ]);

  const clearHistory = useCallback((forgetIdentity = false) => {
    if (publicStateRef.current.busy) return;
    const previous = publicStateRef.current.conversationId;
    void analytics.forget(previous || undefined);
    if (forgetIdentity) {
      client.forgetAnonymousIdentity(widgetKey);
      setIdentityConversationId('');
    } else if (previous) {
      setIdentityConversationId(previous);
    }
    publicStateRef.current.conversationId = null;
    setIdentityRequirement(null);
    identityResumeRef.current = null;
    setMessages([]);
    setConversationId('');
    setContextId('');
    setStoredEntryContext('');
    setStreamingMessage(null);
    chatPanelRef.current?.clearDraft();
    feedbackRequestsRef.current.clear();
    setFeedbackPending({});
  }, [analytics, client, widgetKey, setIdentityConversationId, setContextId, setConversationId, setStoredEntryContext, setMessages]);
  const submit = useCallback(
    async (
      trimmed: string,
      intent?: AkilioChatRequest['intent'],
      capabilityConfirmationId?: string,
      replay = false,
      clarificationResponse?: AkilioChatRequest['clarification_response'],
      entryContextOverride?: AkilioEntryContext,
      voiceTranscriptionId?: string,
      externalResumeToken?: string
    ): Promise<AkilioChatResponse> => {
      if (!trimmed)
        throw publicApiError('INVALID_QUESTION', 'Question is empty');
      if (!widgetAvailable) {
        throw publicApiError(
          'INVALID_QUESTION',
          'This widget is not currently available'
        );
      }
      if (native.blocked || (nativeProtocol && !historyReady))
        throw publicApiError('BUSY', copy.nativeChecking);
      if (loading || (voicePendingRef.current && !voiceTranscriptionId))
        throw publicApiError('BUSY', 'An answer is already in progress');
      if (Date.now() < rateLimitedUntil) {
        throw publicApiError(
          'BUSY',
          copy.rateLimited.replace(
            '{seconds}',
            String(
              Math.max(1, Math.ceil((rateLimitedUntil - Date.now()) / 1000))
            )
          )
        );
      }
      if (effectiveRequireConsent && !consentGranted) {
        throw publicApiError('INVALID_QUESTION', 'Privacy consent is required');
      }
      if (!replay) {
        setIdentityRequirement(null);
        identityResumeRef.current = null;
      }
      prepareResponseSound();
      const context = getCurrentPageContext(pageContext);
      const normalizedEntryContext = normalizeEntryContext(
        entryContextOverride || activeEntryContext || entryContext,
        context
      );
      if (entryContextOverride && normalizedEntryContext)
        setStoredEntryContext(JSON.stringify(normalizedEntryContext));
      if (entryContextOverride && normalizedEntryContext)
        void client
          .sendWidgetEvent(widgetKey, widgetSubject, {
            event_id: createMessageId(),
            event_type: 'contextual_entry_question_submitted',
            entry_context: analyticsEntryContext(normalizedEntryContext),
            metadata: {
              // surface: normalizedEntryContext.origin.surface,
              // trigger: normalizedEntryContext.origin.trigger,
              // page_url: normalizedEntryContext.page?.url,
              // section_id: normalizedEntryContext.page?.section?.id,
              // subject_type: normalizedEntryContext.subject?.type,
              // subject_id: normalizedEntryContext.subject?.id,
            },
          })
          .catch(() => undefined);
      const userMessage: AkilioChatMessage = {
        id: createMessageId(),
        role: 'user',
        content: trimmed,
        createdAt: nowIso(),
        conversationId: conversationId || undefined,
      };
      if (!replay && !native.isHuman) {
        setMessages((current) =>
          [...current, userMessage].slice(-MAX_AKILIO_HISTORY_MESSAGES)
        );
        onMessage?.(userMessage);
        dispatchAkilioEvent('question', { question: trimmed });
      }
      setLoading(true);
      publicStateRef.current.busy = true;
      dispatchAkilioEvent('answer-start', { question: trimmed });
      setStreamActivity({ stage: '', message: '' });
      setStreamingMessage(null);
      const streamingMessageId = createMessageId();
      try {
        const request: AkilioChatRequest = {
          workspace_key: widgetKey,
          conversation_id: conversationId || undefined,
          identity_conversation_id: !conversationId && identityConversationId ? identityConversationId : undefined,
          context_id: contextId || undefined,
          capability_confirmation_id: capabilityConfirmationId,
          clarification_response: clarificationResponse,
          external_resume_token: externalResumeToken,
          voice_transcription_id: voiceTranscriptionId,
          // Declare client support independently of cached workspace settings.
          native_handover_protocol: 1,
          message: trimmed,
          intent,
          locale,
          channel: channel || context.channel || 'docs',
          product_area: productArea || context.productArea,
          assistant_mode: effectiveAssistantMode || undefined,
          page: {
            ...(context.metadata || {}),
            url: context.url,
            title: context.title,
          },
          entry_context: normalizedEntryContext,
          anonymous_id: anonymousId || undefined,
          external_user_id: externalUserId || undefined,
          consent: {
            granted: consentGranted,
            granted_at: consentGranted ? nowIso() : undefined,
            notice_version: consentNoticeVersion,
          },
        };
        let streamedContent = '';
        const response =
          native.isHuman && conversationId
            ? await native.send(trimmed, request)
            : await recoverMissingConversation(
                request,
                (nextRequest) =>
                  streaming
                    ? client.sendMessageStream(
                        widgetKey,
                        widgetSubject,
                        nextRequest,
                        {
                          onEvent: (event) => {
                            if (
                              event.event === 'conversation' &&
                              typeof event.data.conversation_id === 'string'
                            ) {
                              analytics.facts(
                                event.data.analytics_facts,
                                event.data.conversation_id
                              );
                            }
                          },
                          onStatus: (stage, data) => {
                            const suppliedMessage = data.message || data.label;
                            setStreamActivity({
                              stage,
                              message:
                                typeof suppliedMessage === 'string'
                                  ? suppliedMessage
                                  : '',
                            });
                          },
                          onConversation: (id) => {
                            publicStateRef.current.conversationId = id;
                            setConversationId(id);
                          },
                          onDelta: (delta) => {
                            streamedContent += delta;
                            dispatchAkilioEvent('answer-delta', { delta });
                            setStreamingMessage({
                              id: streamingMessageId,
                              role: 'assistant',
                              content: streamedContent,
                              conversationId: conversationId || undefined,
                              createdAt: nowIso(),
                              streaming: true,
                            });
                          },
                        }
                      )
                    : client.sendMessage(
                        widgetKey,
                        widgetSubject,
                        nextRequest
                      ),
                () => {
                  void analytics.forget(
                    publicStateRef.current.conversationId || undefined
                  );
                  publicStateRef.current.conversationId = '';
                  setConversationId('');
                  setContextId('');
                  setIdentityRequirement(null);
                  identityResumeRef.current = null;
                  setStreamingMessage(null);
                },
                !nativeProtocol
              );
        analytics.facts(response.analytics_facts, response.conversation_id);
        publicStateRef.current.conversationId = response.conversation_id;
        setConversationId(response.conversation_id);
        if (identityConversationId) setIdentityConversationId('');
        setContextId(response.context_id || '');
        if (
          response.identity_verification_required?.methods.some((method) =>
            ['email', 'phone'].includes(method)
          )
        ) {
          setIdentityRequirement(response.identity_verification_required);
          const externalResumeToken =
            response.external_operation_resume?.token ||
            (typeof response.agent_tool?.resume_token === 'string'
              ? response.agent_tool.resume_token
              : undefined);
          const externalQuestion =
            response.external_operation_resume?.question || trimmed;
          identityResumeRef.current = () =>
            identitySubmitRef.current!(
              externalQuestion,
              intent,
              capabilityConfirmationId,
              true,
              externalResumeToken ? undefined : clarificationResponse,
              entryContextOverride,
              undefined,
              externalResumeToken
            );
        }

        if (response.cart_state) void refreshCart();

        if (response.accepted || response.response_type === 'human_handover') {
          setStreamingMessage(null);
          setMessages((current) =>
            current
              .filter((message) => !message.nativeSendFailure)
              .map((message) =>
                message.id === userMessage.id
                  ? {
                      ...message,
                      id: response.message_id,
                      backendMessageId: response.message_id,
                    }
                  : message
              )
          );
          return response;
        }
        const assistantMessage = {
          ...mapBackendMessage(response, commerceEnabled),
          id: streamedContent ? streamingMessageId : createMessageId(),
          streaming: false,
        };
        setStreamingMessage(null);
        setMessages((current) =>
          [...current, assistantMessage].slice(-MAX_AKILIO_HISTORY_MESSAGES)
        );
        onMessage?.(assistantMessage);
        onResponse?.(response);
        dispatchAkilioEvent('answer-complete', { response });
        playResponseSound();
        if (!publicStateRef.current.open) setAnswerReady(true);
        return response;
      } catch (error) {
        if (
          nativeProtocol &&
          conversationId &&
          error instanceof AkilioHttpError &&
          [401, 403, 404].includes(error.status)
        )
          native.loseAccess();
        const retryAfter =
          error instanceof AkilioHttpError && error.status === 429
            ? Math.max(1, error.retryAfterSeconds || 1)
            : null;
        if (retryAfter) setRateLimitedUntil(Date.now() + retryAfter * 1000);
        const err =
          error instanceof Error ? error : new Error(copy.requestFailed);
        const errorMessage: AkilioChatMessage = {
          id: createMessageId(),
          role: 'assistant',
          content: retryAfter
            ? copy.rateLimited.replace('{seconds}', String(retryAfter))
            : native.isHuman
              ? copy.nativeFailed
              : customerErrorMessage(error) || copy.requestFailed,
          createdAt: nowIso(),
          error: true,
          nativeSendFailure: native.isHuman,
        };
        setStreamingMessage(null);
        setMessages((current) =>
          [...current, errorMessage].slice(-MAX_AKILIO_HISTORY_MESSAGES)
        );
        onError?.(err);
        dispatchAkilioEvent('error', {
          code:
            error instanceof AkilioPublicApiError
              ? error.code
              : 'STREAM_FAILED',
          message: err.message || copy.requestFailed,
        });
        throw err;
      } finally {
        setLoading(false);
        publicStateRef.current.busy = false;
        setStreamActivity({ stage: '', message: '' });
      }
    },
    [
      native,
      nativeProtocol,
      historyReady,
      copy.nativeChecking,
      anonymousId,
      channel,
      client,
      commerceEnabled,
      analytics,
      consentGranted,
      consentNoticeVersion,
      conversationId,
      contextId,
      identityConversationId,
      setIdentityConversationId,
      copy.requestFailed,
      copy.rateLimited,
      effectiveRequireConsent,
      effectiveAssistantMode,
      entryContext,
      activeEntryContext,
      externalUserId,
      setStoredEntryContext,
      loading,
      locale,
      onError,
      onMessage,
      onResponse,
      pageContext,
      rateLimitedUntil,
      playResponseSound,
      prepareResponseSound,
      productArea,
      widgetKey,
      refreshCart,
      setConversationId,
      setContextId,
      setMessages,
      streaming,
      widgetSubject,
      widgetAvailable,
    ]
  );

  useEffect(() => {
    identitySubmitRef.current = submit;
  }, [submit]);

  const cancelTyping = useCallback(() => {
    const operation = typingRef.current;
    if (!operation) return;
    typingRef.current = null;
    if (operation.timer) window.clearTimeout(operation.timer);
    operation.reject(
      publicApiError('TYPING_CANCELLED', 'Draft typing was cancelled')
    );
    dispatchAkilioEvent('typing-cancel', {
      draft: chatPanelRef.current?.getDraft() || '',
    });
  }, []);

  const handleDraftChange = useCallback(
    (draft: string, manual: boolean) => {
      if (manual && typingRef.current) cancelTyping();
      dispatchAkilioEvent('draft-change', { draft });
    },
    [cancelTyping]
  );

  publicStateRef.current = {
    open: panelOpen,
    busy: loading || voicePending,
    conversationId: conversationId || null,
  };

  useEffect(() => {
    if (typeof window === 'undefined' || window.AkilioWidget) return;

    const requirePanel = () => {
      if (!chatPanelRef.current)
        throw publicApiError('NOT_READY', 'The widget is not ready');
      return chatPanelRef.current;
    };
    const setDraft = async (
      text: string,
      options: { focus?: boolean; clearExisting?: boolean } = {}
    ) => {
      cancelTyping();
      if (typeof text !== 'string')
        throw publicApiError('INVALID_QUESTION', 'Draft must be a string');
      requirePanel().setDraft(text, {
        focus: options.focus,
        clearExisting: options.clearExisting ?? true,
      });
      await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    };
    const api: AkilioPublicApi = Object.freeze({
      open: async () => {
        setOpen(true);
        await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
      },
      close: async () => {
        setOpen(false);
        await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
      },
      setDraft,
      typeDraft: async (text: string, options: AkilioTypeDraftOptions = {}) => {
        cancelTyping();
        if (typeof text !== 'string' || !text.length) {
          throw publicApiError(
            'INVALID_QUESTION',
            'Question must not be empty'
          );
        }
        const panel = requirePanel();
        const base = options.clearExisting === false ? panel.getDraft() : '';
        const interval = Math.max(0, Number(options.interval ?? 35));
        const id = ++typingSequenceRef.current;
        dispatchAkilioEvent('typing-start', { textLength: text.length });
        return new Promise<void>(async (resolve, reject) => {
          typingRef.current = { id, reject };
          try {
            for (let index = 1; index <= text.length; index += 1) {
              await new Promise<void>((stepResolve) => {
                const timer = window.setTimeout(stepResolve, interval);
                if (typingRef.current?.id === id)
                  typingRef.current.timer = timer;
              });
              if (typingRef.current?.id !== id) return;
              panel.setDraft(`${base}${text.slice(0, index)}`, {
                clearExisting: true,
                focus: options.focus && index === 1,
              });
            }
            if (typingRef.current?.id !== id) return;
            typingRef.current = null;
            dispatchAkilioEvent('typing-complete', { draft: panel.getDraft() });
            resolve();
          } catch (error) {
            typingRef.current = null;
            reject(error);
          }
        });
      },
      clearDraft: async () => {
        cancelTyping();
        requirePanel().clearDraft();
      },
      cancelTyping,
      submit: async () => {
        if (publicStateRef.current.busy)
          throw publicApiError('BUSY', 'An answer is already in progress');
        const panel = requirePanel();
        const draft = panel.getDraft();
        if (!draft.trim())
          throw publicApiError('EMPTY_DRAFT', 'The draft is empty');
        try {
          return await panel.submitDraft();
        } catch (error) {
          if (error instanceof AkilioPublicApiError) throw error;
          if (error instanceof Error && error.message === 'BUSY') {
            throw publicApiError('BUSY', 'An answer is already in progress');
          }
          if (error instanceof Error && error.message === 'EMPTY_DRAFT') {
            throw publicApiError('EMPTY_DRAFT', 'The draft is empty');
          }
          if (error instanceof Error && error.message === 'INVALID_QUESTION') {
            throw publicApiError('INVALID_QUESTION', 'The question is invalid');
          }
          throw publicApiError(
            'STREAM_FAILED',
            error instanceof Error ? error.message : 'Streaming failed'
          );
        }
      },
      ask: async (text: string, options?: AkilioDraftOptions) => {
        await setDraft(text, options);
        return api.submit();
      },
      startConversation: async (
        text: string,
        contextualEntry: AkilioEntryContext
      ) => {
        setOpen(true);
        return submit(
          text,
          undefined,
          undefined,
          false,
          undefined,
          contextualEntry
        );
      },
      reset: async () => {
        try {
          cancelTyping();
          if (publicStateRef.current.busy)
            throw publicApiError('BUSY', 'An answer is already in progress');
          clearHistory();
          dispatchAkilioEvent('reset');
        } catch (error) {
          if (error instanceof AkilioPublicApiError) throw error;
          throw publicApiError(
            'RESET_FAILED',
            'The conversation could not be reset'
          );
        }
      },
      forgetIdentity: async () => {
        if (publicStateRef.current.busy)
          throw publicApiError('BUSY', 'An answer is already in progress');
        cancelTyping();
        clearHistory(true);
        dispatchAkilioEvent('reset');
      },
      setAnalyticsConsent: (consent: AkilioAnalyticsConsent) =>
        analytics.setConsent(consent),
      getAnalyticsDiagnostics: () => analytics.diagnostics(),
      getState: () => ({
        ready: Boolean(chatPanelRef.current),
        open: publicStateRef.current.open,
        busy: publicStateRef.current.busy,
        typing: Boolean(typingRef.current),
        draft: chatPanelRef.current?.getDraft() || '',
        conversationId: publicStateRef.current.conversationId,
      }),
    });
    window.AkilioWidget = api;
    dispatchAkilioEvent('ready');
    return () => {
      cancelTyping();
      if (window.AkilioWidget === api) delete window.AkilioWidget;
    };
  }, [analytics, cancelTyping, clearHistory, setOpen]);

  const handleProductClick = useCallback(
    async (
      message: AkilioChatMessage,
      product: AkilioProduct,
      variant?: AkilioProductVariant
    ): Promise<void> => {
      if (!commerceEnabled) return Promise.resolve();
      onProductClick?.(product, variant);
      const trustedProductMatches = [
        ...(message.commerce?.products || []),
        ...(message.commerce?.suggestedProducts || []),
      ].filter((item) => item.id === product.id);
      const getProductCapability = discoveredCapabilities.find(
        (capability) =>
          capabilityMatches(capability, ['get_product']) &&
          capability.executable !== false &&
          capability.requires_confirmation !== true
      );
      void client
        .sendCommerceEvent(widgetKey, widgetSubject, {
          event_type:
            message.commerce?.capability === 'product_search'
              ? 'search'
              : 'recommendation',
          product_id: product.id,
          variant_id: variant?.id || null,
          conversation_id: message.conversationId || conversationId || null,
          external_user_id: externalUserId || '',
          value: variant?.price || null,
          currency: variant?.currency || '',
          metadata: {
            // source: 'widget_product_card',
            // capability: message.commerce?.capability,
            // product_url: product.url || '',
          },
        })
        .catch((error: Error) => onError?.(error));

      if (
        message.backendMessageId &&
        trustedProductMatches.length === 1 &&
        getProductCapability &&
        payloadMatchesSchema(getProductCapability.input_schema, {
          product_id: product.id,
        })
      ) {
        try {
          const toolResponse = await client.executeCustomerServiceTool(
            widgetKey,
            widgetSubject,
            getProductCapability.code || getProductCapability.id,
            { product_id: product.id }
          );
          const detailedProduct = productFromToolResult(toolResponse.result);
          if (detailedProduct) {
            const detailMessage: AkilioChatMessage = {
              id: createMessageId(),
              role: 'assistant',
              content: '',
              conversationId:
                message.conversationId || conversationId || undefined,
              createdAt: nowIso(),
              commerce: {
                capability: message.commerce?.capability || 'product_search',
                products: [detailedProduct],
                display: 'detail',
              },
            };
            setMessages((current) =>
              [...current, detailMessage].slice(-MAX_AKILIO_HISTORY_MESSAGES)
            );
            return;
          }
        } catch (error) {
          onError?.(
            error instanceof Error ? error : new Error(copy.requestFailed)
          );
        }
      }

      if (product.url) window.location.assign(product.url);
    },
    [
      client,
      commerceEnabled,
      conversationId,
      externalUserId,
      discoveredCapabilities,
      onError,
      onProductClick,
      widgetKey,
      setMessages,
      copy.requestFailed,
      widgetSubject,
    ]
  );

  const handleCommerceAction = useCallback(
    async (
      message: AkilioChatMessage,
      action: AkilioCommercePublicAction
    ): Promise<void> => {
      const products = [
        ...(message.commerce?.products || []),
        ...(message.commerce?.suggestedProducts || []),
      ];
      const product = products.find((item) => item.id === action.product_id);
      if (!product) throw new Error(copy.commerceActionFailed);

      const variant = product.variants.find(
        (item) => item.id === action.variant_id
      );
      if (action.type === 'view_product') {
        await handleProductClick(message, product, variant);
        return;
      }
      if (action.type === 'compare') {
        await submit(`${copy.compareProduct}: ${product.title}`);
        return;
      }

      const contract = action.confirmation;
      if (
        action.type === 'add_to_cart' &&
        action.storefront === 'shopify' &&
        variant
      ) {
        await addToStorefrontCart(product, variant.id);
        void client
          .sendCommerceEvent(widgetKey, widgetSubject, {
            event_type: 'add_to_cart',
            product_id: product.id,
            variant_id: variant.id,
            conversation_id: message.conversationId || conversationId || null,
            value: variant.price || null,
            currency: variant.currency || '',
          })
          .catch(() => undefined);
        return;
      }
      if (
        action.type !== 'add_to_cart' ||
        !variant ||
        !contract?.capability_id ||
        !contract.payload
      ) {
        throw new Error(copy.commerceActionFailed);
      }

      const payload = JSON.parse(JSON.stringify(contract.payload)) as Record<
        string,
        unknown
      >;
      if (contract.idempotency_key_required) {
        payload.idempotency_key = `widget-cart-${createMessageId()}`;
      }

      const cartStorageKey = `akilio:${widgetKey}:provider-cart:v1`;
      let capabilityId = contract.capability_id;
      try {
        const cartId = window.sessionStorage.getItem(cartStorageKey);
        if (cartId) {
          capabilityId = 'commerce.add_to_cart';
          payload.cart_id = cartId;
        }
      } catch {
        // A new provider cart can still be created without browser storage.
      }

      const confirmation = await client.createCapabilityConfirmation(
        widgetKey,
        widgetSubject,
        capabilityId,
        payload,
        activeEntryContext
      );
      await client.confirmCapability(
        widgetKey,
        widgetSubject,
        confirmation.id
      );
      const execution = await client.executeCustomerServiceTool(
        widgetKey,
        widgetSubject,
        capabilityId,
        payload,
        {
          confirmationId: confirmation.id,
          entryContext: activeEntryContext,
        }
      );
      const result =
        execution.result && typeof execution.result === 'object'
          ? (execution.result as Record<string, unknown>)
          : null;
      if (typeof result?.provider_cart_id === 'string') {
        try {
          window.sessionStorage.setItem(
            cartStorageKey,
            result.provider_cart_id
          );
        } catch {
          // The completed action remains valid for the current response.
        }
      }
      void client
        .sendCommerceEvent(widgetKey, widgetSubject, {
          event_type: 'add_to_cart',
          product_id: product.id,
          variant_id: variant.id,
          conversation_id: message.conversationId || conversationId || null,
          external_user_id: externalUserId || '',
          value: variant.price || null,
          currency: variant.currency || '',
        })
        .catch(() => undefined);
      await refreshCart();
    },
    [
      activeEntryContext,
      client,
      conversationId,
      copy.commerceActionFailed,
      copy.compareProduct,
      externalUserId,
      handleProductClick,
      widgetKey,
      refreshCart,
      submit,
      widgetSubject,
    ]
  );

  const handleCartAction = useCallback(
    async (
      line: AkilioCartLine,
      action: AkilioCartAction,
      quantity?: number
    ): Promise<void> => {
      const contract = action.confirmation;
      if (!contract?.capability_id || !contract.payload) {
        throw new Error(copy.commerceActionFailed);
      }

      const payload = JSON.parse(JSON.stringify(contract.payload)) as Record<
        string,
        unknown
      >;
      if (action.type === 'update_quantity') {
        if (
          typeof quantity !== 'number' ||
          !Number.isInteger(quantity) ||
          quantity < 1
        ) {
          throw new Error(copy.commerceActionFailed);
        }
        const configuredLines = Array.isArray(payload.lines)
          ? payload.lines.filter(
              (item): item is Record<string, unknown> =>
                Boolean(item) && typeof item === 'object'
            )
          : [];
        const targetId = line.id;
        let matched = false;
        payload.lines = configuredLines.map((item) => {
          if (item.id === targetId) {
            matched = true;
            return { ...item, quantity };
          }
          return item;
        });
        if (!matched)
          payload.lines = [...configuredLines, { id: targetId, quantity }];
      }
      if (contract.idempotency_key_required) {
        payload.idempotency_key = `widget-cart-${createMessageId()}`;
      }

      let confirmationId: string | undefined;
      if (action.requires_confirmation) {
        const confirmation = await client.createCapabilityConfirmation(
          widgetKey,
          widgetSubject,
          contract.capability_id,
          payload,
          activeEntryContext
        );
        await client.confirmCapability(
          widgetKey,
          widgetSubject,
          confirmation.id
        );
        confirmationId = confirmation.id;
      }
      await client.executeCustomerServiceTool(
        widgetKey,
        widgetSubject,
        contract.capability_id,
        payload,
        { confirmationId, entryContext: activeEntryContext }
      );
      await refreshCart();
    },
    [
      activeEntryContext,
      client,
      copy.commerceActionFailed,
      widgetKey,
      refreshCart,
      widgetSubject,
    ]
  );

  const sendFeedback = useCallback(
    async (message: AkilioChatMessage, rating: AkilioFeedbackRating) => {
      if (!message.backendMessageId) return;
      if (feedbackRequestsRef.current.has(message.id)) return;
      feedbackRequestsRef.current.add(message.id);
      setFeedbackPending((current) => ({ ...current, [message.id]: rating }));
      try {
        await client.sendFeedback({
          widgetKey,
          subject: widgetSubject,
          messageId: message.backendMessageId,
          rating,
          metadata: {
            // conversation_id: message.conversationId || conversationId,
            // locale,
            // page: getCurrentPageContext(pageContext),
            // entry_context: activeEntryContext
            //   ? {
            //       origin: activeEntryContext.origin,
            //       subject: activeEntryContext.subject,
            //       page: activeEntryContext.page?.url,
            //     }
            //   : undefined,
          },
        });
        setMessages((current) =>
          current.map((item) =>
            item.id === message.id ? { ...item, feedback: rating } : item
          )
        );
      } catch (error) {
        onError?.(
          error instanceof Error ? error : new Error('Feedback request failed')
        );
      } finally {
        feedbackRequestsRef.current.delete(message.id);
        setFeedbackPending((current) => {
          const next = { ...current };
          delete next[message.id];
          return next;
        });
      }
    },
    [
      client,
      activeEntryContext,
      conversationId,
      locale,
      onError,
      pageContext,
      widgetKey,
      setMessages,
      widgetSubject,
    ]
  );

  const sendContactRequest = useCallback(
    async (
      request: AkilioContactRequest,
      actionType: AkilioCustomerAction['type']
    ) => {
      if (!projectConfig?.capabilities?.chat?.contact_request?.enabled) {
        throw new Error(copy.contactFailed);
      }
      const response = await (actionType === 'start_human_handoff'
        ? client.sendHumanHandoff(widgetKey, widgetSubject, request)
        : client.sendContactRequest(widgetKey, widgetSubject, request));
      analytics.facts(response.analytics_facts, request.conversation_id);
      return response;
    },
    [
      client,
      copy.contactFailed,
      analytics,
      widgetKey,
      projectConfig?.capabilities?.chat?.contact_request?.enabled,
      widgetSubject,
    ]
  );

  const confirmExternalOperation = useCallback(
    async (
      message: AkilioChatMessage,
      tool: import('./types').AkilioAgentTool
    ) => {
      if (
        !tool.confirmation_id ||
        !tool.question ||
        !message.conversationId ||
        message.conversationId !== conversationId
      )
        throw new Error('This request is no longer available');
      if (tool.expires_at && Date.parse(tool.expires_at) <= Date.now())
        throw new Error('This confirmation has expired');
      await client.confirmCapability(
        widgetKey,
        widgetSubject,
        tool.confirmation_id
      );
      const response = await submit(
        tool.question,
        undefined,
        tool.confirmation_id,
        true,
        undefined,
        tool.entry_context?.origin ? tool.entry_context : undefined
      );
      if (normalizeAgentTool(response.agent_tool)?.error)
        throw new Error('The operation could not complete');
    },
    [client, widgetKey, widgetSubject, conversationId, submit]
  );

  const confirmHumanRequest = useCallback(
    async (
      message: AkilioChatMessage,
      tool: import('./types').AkilioAgentTool,
      request: AkilioContactRequest
    ) => {
      if (tool.action !== 'confirm_human_request' || !tool.payload)
        throw new Error('The human-help request is unavailable');
      const question = tool.payload.question;
      if (typeof question !== 'string' || !question.trim())
        throw new Error('The human-help request is invalid');
      if (!message.conversationId || !message.backendMessageId)
        throw new Error('The human-help request is unavailable');
      await client.sendHumanHandoff(widgetKey, widgetSubject, {
        ...request,
        conversation_id: message.conversationId,
        source_message_id: message.backendMessageId,
        message: request.message.trim() || question.trim(),
      });
    },
    [client, widgetKey, widgetSubject]
  );

  const intentActions = useMemo(() => {
    const context = getCurrentPageContext(pageContext);
    const requirementsSatisfied = (requirements: string[]) =>
      requirements.every((requirement) => {
        if (requirement === 'page.url') return Boolean(context.url);
        return false;
      });
    const intents = projectConfig?.capabilities?.chat?.intents || [];
    return [
      { intent: 'summarize_page' as const, label: copy.summarizePage },
      { intent: 'contact' as const, label: copy.contact },
    ].filter((action) => {
      const capability = intents.find((item) => item.code === action.intent);
      return Boolean(
        capability?.enabled &&
        capability.surfaces.includes('widget') &&
        requirementsSatisfied(capability.requirements)
      );
    });
  }, [
    copy.contact,
    copy.summarizePage,
    pageContext,
    projectConfig?.capabilities,
  ]);

  const launcherLabel = useMemo(() => {
    if (answerReady) return copy.launcherAnswerReady;
    const page = getCurrentPageContext(pageContext);
    const context = `${page.url || ''} ${page.title || ''}`.toLowerCase();
    const hasIntent = (intent: AkilioChatRequest['intent']) =>
      intentActions.some((action) => action.intent === intent);
    const hasDiscoveredTool = (...codes: string[]) =>
      discoveredCapabilities.some((capability) =>
        codes.includes(capability.code || capability.id)
      );
    if (
      hasIntent('contact') &&
      hasDiscoveredTool('create_lead', 'request_human') &&
      /contact|sales|support/.test(context)
    )
      return copy.launcherContact;
    if (
      hasIntent('summarize_page') &&
      /docs?|documentation|guide|article|blog/.test(context)
    )
      return copy.launcherPageHelp;
    if (commerceEnabled && /product|shop|store/.test(context))
      return copy.launcherProductHelp;
    if (/pricing|plans?/.test(context)) return copy.launcherPlanHelp;
    return displayAkilioBranding ? copy.launcher : copy.title;
  }, [
    answerReady,
    commerceEnabled,
    copy.launcher,
    copy.launcherAnswerReady,
    copy.launcherContact,
    copy.launcherPageHelp,
    copy.launcherPlanHelp,
    copy.launcherProductHelp,
    copy.title,
    discoveredCapabilities,
    displayAkilioBranding,
    intentActions,
    pageContext,
  ]);

  useEffect(() => {
    if (!launcherExpanded) {
      setLauncherTypedLabel(launcherLabel);
      setLauncherTyping(false);
      return;
    }
    const reduceMotion = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    if (reduceMotion) {
      setLauncherTypedLabel(launcherLabel);
      setLauncherTyping(false);
      return;
    }
    let index = 0;
    setLauncherTypedLabel('');
    setLauncherTyping(true);
    const timer = window.setInterval(() => {
      index += 1;
      setLauncherTypedLabel(launcherLabel.slice(0, index));
      if (index < launcherLabel.length) return;
      window.clearInterval(timer);
      setLauncherTyping(false);
    }, 28);
    return () => window.clearInterval(timer);
  }, [launcherExpanded, launcherLabel]);

  const submitContextualQuestion = useCallback(
    async (question: string) => {
      setContextualPromptDismissed(true);
      dismissCoachmark();
      setOpen(true, 'contextual_prompt');
      await submit(question);
    },
    [dismissCoachmark, setOpen, submit]
  );

  const submitProactiveSummary = useCallback(async () => {
    setProactiveSummarySeen('selected');
    dismissCoachmark();
    setOpen(true, 'proactive_prompt');
    await submit(copy.summarizePage, 'summarize_page');
  }, [
    copy.summarizePage,
    dismissCoachmark,
    setOpen,
    setProactiveSummarySeen,
    submit,
  ]);

  const showContextualPrompt =
    contextualPromptEnabled &&
    nearPageEnd &&
    !contextualPromptDismissed &&
    !panelOpen &&
    !loading &&
    widgetAvailable &&
    (!effectiveRequireConsent || consentGranted);
  const showProactiveSummary =
    proactiveSummaryScore >= proactiveSummaryThreshold &&
    !proactiveSummarySeen &&
    !panelOpen &&
    !loading &&
    widgetAvailable &&
    (!effectiveRequireConsent || consentGranted);

  return (
    <CartCapabilitiesContext.Provider value={discoveredCapabilities}>
      <BrandingContext.Provider
        value={{
          logoUrl:
            theme?.logo_url ?? projectConfig?.business_profile?.brand?.logo_url,
          name: copy.title,
        }}
      >
        <div
          ref={setWidgetRoot}
          className={clsx('akilio-root', className)}
          lang={locale}
          dir={resolveLanguagePack(locale, translations).direction}
          style={styleVars as CSSProperties}
          data-akilio-mode={
            inline
              ? 'inline'
              : floatingPopup
                ? 'floating'
                : desktopPanel
                  ? 'side-panel'
                  : 'drawer'
          }
          data-akilio-color-mode={effectiveColorMode}
          data-akilio-launcher-position={effectiveLauncherPosition}
          data-akilio-launcher-experience={effectiveLauncherExperience}
          data-akilio-open={panelOpen ? 'true' : 'false'}
        >
          {showProactiveSummary && (
            <LauncherCoachmark
              title={copy.proactiveSummaryTitle}
              message={copy.proactiveSummaryMessage}
              actionLabel={copy.summarizePage}
              dismissLabel={copy.proactiveSummaryDismiss}
              onDismiss={() => setProactiveSummarySeen('dismissed')}
              onOpen={() =>
                void submitProactiveSummary().catch(() => undefined)
              }
              primaryColor={styleVars['--akilio-primary'] || undefined}
              showBranding={displayAkilioBranding}
            />
          )}
          {showContextualPrompt && (
            <ContextualPrompt
              placeholder={
                contextualPromptOptions?.placeholder ||
                copy.contextualPlaceholder
              }
              dismissLabel={copy.contextualDismiss}
              dismissible={contextualPromptOptions?.dismissible !== false}
              onDismiss={() => setContextualPromptDismissed(true)}
              onSubmit={submitContextualQuestion}
            />
          )}
          {!inline && launcher === 'default' && (
            <>
              {coachmarkVisible && (
                <LauncherCoachmark
                  title={copy.tourTitle}
                  message={copy.tourMessage}
                  actionLabel={copy.tourAction}
                  dismissLabel={copy.tourDismiss}
                  onDismiss={dismissCoachmark}
                  onOpen={openFromCoachmark}
                  primaryColor={styleVars['--akilio-primary'] || undefined}
                  showBranding={displayAkilioBranding}
                />
              )}
              <Launcher
                label={launcherExpanded ? launcherTypedLabel : launcherLabel}
                accessibleLabel={launcherLabel}
                onClick={() => {
                  dismissCoachmark();
                  setLauncherExpanded(false);
                  setAnswerReady(false);
                  setLauncherDiscovery('seen');
                  launcherControls.toggleChat();
                }}
                showBranding={displayAkilioBranding}
                primaryColor={styleVars['--akilio-primary'] || undefined}
                open={panelOpen}
                controlsId={panelId}
                experience={effectiveLauncherExperience}
                expanded={launcherExpanded}
                answerReady={answerReady}
                typing={launcherTyping}
              />
            </>
          )}
          {!inline &&
            typeof launcher === 'function' &&
            launcher(launcherControls)}
          {drawerPanel && panelOpen && (
            <button
              type='button'
              className='akilio-overlay'
              tabIndex={-1}
              aria-hidden='true'
              onClick={() => setOpen(false)}
            />
          )}
          <ChatPanel
            ref={chatPanelRef}
            panelId={panelId}
            open={panelOpen}
            isDesktop={desktopPanel}
            inline={inline}
            colorMode={effectiveColorMode}
            allowColorModeToggle={allowColorModeToggle}
            widgetAvailable={widgetAvailable}
            showBranding={displayAkilioBranding}
            businessLogo={
              theme?.logo_url ??
              projectConfig?.business_profile?.brand?.logo_url
            }
            showPoweredBy={showPoweredBy}
            locale={locale}
            copy={{
              ...copy,
              description: configError
                ? `${copy.description} ${copy.configFailed}`
                : copy.description,
            }}
            pushControl={
              webPushServiceWorker &&
              projectConfig?.native_handover?.web_push_public_key &&
              enableLocalHistory &&
              historyReady &&
              widgetAvailable &&
              native.status !== 'access_lost' &&
              (!effectiveRequireConsent || consentGranted) ? (
                <NativePushControl
                  key={`push:${conversationId || widgetKey}`}
                  client={client}
                  project={widgetKey}
                  conversation={conversationId || null}
                  open={panelOpen}
                  workerPath={webPushServiceWorker}
                  publicKey={projectConfig.native_handover.web_push_public_key}
                  copy={copy}
                />
              ) : undefined
            }
            handoverPanel={
              nativeProtocol && conversationId ? (
                <NativeHandoverPanel
                  key={conversationId}
                  control={native}
                  copy={copy}
                  onNew={
                    !effectiveAuth.accessToken && !effectiveAuth.getAccessToken
                      ? () => {
                          clearHistory(true);
                        }
                      : undefined
                  }
                />
              ) : undefined
            }
            renderHandoverRequest={
              nativeProtocol && conversationId ? (contactTarget) => (
                <NativeHandoverRequest
                  key={`handover-request:${conversationId}`}
                  control={native}
                  contactTarget={contactTarget}
                  copy={copy}
                  canRequest={
                    !!projectConfig?.native_handover?.enabled &&
                    widgetAvailable &&
                    (!effectiveRequireConsent || consentGranted)
                  }
                />
              ) : undefined
            }
            humanAgentName={native.state?.staff_label || undefined}
            humanHandling={native.isHuman}
            sessionBlocked={native.blocked || (nativeProtocol && !historyReady)}
            draftKey={
              nativeProtocol && conversationId && native.verified
                ? `akilio:native-draft:${widgetKey}:${conversationId}`
                : undefined
            }
            messages={
              nativeProtocol &&
              conversationId &&
              (!native.verified || native.status === 'access_lost')
                ? []
                : displayedMessages
            }
            feedbackPending={feedbackPending}
            streamingMessage={
              native.isHuman || native.blocked ? null : streamingMessage
            }
            loading={loading || voicePending}
            loadingLabel={
              streamActivity.message ||
              (() => {
                const stage = streamActivity.stage.toLowerCase();
                if (stage.includes('retriev') || stage.includes('search'))
                  return copy.searching;
                if (stage.includes('ground') || stage.includes('source'))
                  return copy.reviewingSources;
                if (
                  stage.includes('valid') ||
                  stage.includes('check') ||
                  stage.includes('safety')
                )
                  return copy.checkingAnswer;
                if (
                  stage.includes('answer') ||
                  stage.includes('generat') ||
                  stage.includes('prepar')
                )
                  return copy.preparingAnswer;
                return copy.loading;
              })()
            }
            consentDecision={consentDecision}
            consentGranted={consentGranted}
            requireConsent={effectiveRequireConsent}
            privacyNotice={effectivePrivacyNotice}
            privacyNoticeUrl={effectivePrivacyUrl}
            onConsentDecision={setConsentDecision}
            onClose={() => setOpen(false)}
            onToggleColorMode={toggleColorMode}
            onClear={() => clearHistory()}
            onForgetIdentity={
              conversationId || identityConversationId ? () => clearHistory(true) : undefined
            }
            onSubmit={submit}
            onVoiceSubmit={
              native.isHuman ||
              native.blocked ||
              widgetPolicy?.audio_enabled === false
                ? undefined
                : async (audio, signal) => {
                    if (voicePendingRef.current)
                      throw publicApiError(
                        'BUSY',
                        'Voice processing is in progress'
                      );
                    voicePendingRef.current = true;
                    publicStateRef.current.busy = true;
                    setVoicePending(true);
                    try {
                      const voice = await client.transcribeVoice(
                        widgetKey,
                        widgetSubject,
                        audio,
                        signal
                      );
                      if (!signal.aborted)
                        await submit(
                          voice.transcript,
                          undefined,
                          undefined,
                          false,
                          undefined,
                          undefined,
                          voice.id
                        );
                    } finally {
                      voicePendingRef.current = false;
                      publicStateRef.current.busy = false;
                      setVoicePending(false);
                    }
                  }
            }
            identityVerification={
              conversationId &&
              widgetAvailable &&
              (!effectiveRequireConsent || consentGranted) &&
              panelOpen ? (
                <IdentityVerification
                  key={`${widgetKey}:${locale}:${widgetSubject}:${conversationId}`}
                  client={client}
                  widgetKey={widgetKey}
                  subject={widgetSubject}
                  conversationId={conversationId}
                  copy={copy}
                  requirement={identityRequirement}
                  availableMethods={
                    projectConfig?.identity_verification_methods
                  }
                  onCancel={() => {
                    setIdentityRequirement(null);
                    identityResumeRef.current = null;
                  }}
                  onVerified={() => {
                    setIdentityRequirement(null);
                    const resume = identityResumeRef.current;
                    identityResumeRef.current = null;
                    if (resume) void resume().catch(() => undefined);
                  }}
                />
              ) : undefined
            }
            onDraftChange={handleDraftChange}
            onFeedback={sendFeedback}
            starterQuestions={copy.suggestions}
            contactRequestCapability={
              projectConfig?.capabilities?.chat?.contact_request
            }
            onContactRequest={sendContactRequest}
            onConfirmExternalOperation={confirmExternalOperation}
            onConfirmHumanRequest={confirmHumanRequest}
            onClarificationSubmit={async (message, values, submission) => {
              if (!message.backendMessageId)
                throw new Error('Missing source message');
              await submit(submission, undefined, undefined, false, {
                source_message_id: message.backendMessageId,
                values,
              });
            }}
            onProductClick={handleProductClick}
            onCommerceAction={handleCommerceAction}
            onSuggestion={(suggestion) => {
              const page = getCurrentPageContext(pageContext);
              void client
                .sendWidgetEvent(widgetKey, widgetSubject, {
                  event_id: createMessageId(),
                  event_type: 'suggestion_clicked',
                  entry_context: analyticsEntryContext(
                    activeEntryContext || normalizeEntryContext(undefined, page)
                  ),
                  metadata: {
                    // suggestion_source: 'assistant_follow_up',
                    // page_url: page.url,
                    // surface: activeEntryContext?.origin.surface || 'widget_launcher',
                    // trigger: activeEntryContext?.origin.trigger || 'manual_open',
                  },
                })
                .catch(() => undefined);
              void submit(suggestion).catch(() => undefined);
            }}
            onProactiveAction={(action) => {
              if (action.type !== 'summarize_conversation') return;
              void submit(
                action.message || copy.summarizeConversation,
                'summarize_conversation'
              ).catch(() => undefined);
            }}
            intentActions={intentActions}
            onIntentAction={(intent, label) =>
              void submit(label, intent).catch(() => undefined)
            }
            primaryColor={styleVars['--akilio-primary'] || undefined}
            slug={projectConfig?.slug}
            cart={cart}
            cartLoading={cartLoading}
            onRefreshCart={() => void refreshCart()}
            onCartAction={handleCartAction}
          />
        </div>
      </BrandingContext.Provider>
    </CartCapabilitiesContext.Provider>
  );
}

/**
 * Public widget boundary. By default the application and its stylesheet are
 * rendered into a ShadowRoot, preventing CSS resets and component rules from
 * crossing in either direction.
 */
export function AkilioWidget(props: AkilioWidgetProps) {
  const isolation = props.styleIsolation ?? 'shadow';
  const overlayMode = (props.mode ?? 'floating') !== 'inline';
  const hostRef = useRef<HTMLDivElement>(null);
  const [shadowMount, setShadowMount] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isolation !== 'shadow' || !hostRef.current) {
      setShadowMount(null);
      return;
    }

    const host = hostRef.current;
    const shadow = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
    if (overlayMode) {
      host.style.position = 'fixed';
      host.style.inset = '0';
      host.style.width = '100vw';
      host.style.height = '100dvh';
      host.style.margin = '0';
      host.style.padding = '0';
      host.style.border = '0';
      host.style.background = 'transparent';
      host.style.pointerEvents = 'none';
      host.style.zIndex = '2147483647';
      host.style.isolation = 'isolate';

      if (typeof host.showPopover === 'function') {
        host.setAttribute('popover', 'manual');
        try {
          host.showPopover();
        } catch {
          // The maximum-z fixed host remains as a fallback.
          host.removeAttribute('popover');
        }
      }
    }
    let style = shadow.querySelector<HTMLStyleElement>(
      'style[data-akilio-styles]'
    );
    if (!style) {
      style = document.createElement('style');
      style.setAttribute('data-akilio-styles', '');
      style.textContent = widgetCss;
      shadow.appendChild(style);
    }
    let mount = shadow.querySelector<HTMLDivElement>(
      '[data-akilio-shadow-mount]'
    );
    if (!mount) {
      mount = document.createElement('div');
      mount.setAttribute('data-akilio-shadow-mount', '');
      shadow.appendChild(mount);
    }
    setShadowMount(mount);
    return () => {
      if (typeof host.hidePopover === 'function') {
        try {
          host.hidePopover();
        } catch {
          // It may already be closed or unsupported by the browser.
        }
      }
      host.removeAttribute('popover');
      host.removeAttribute('style');
    };
  }, [isolation, overlayMode]);

  if (isolation === 'shadow') {
    return (
      <div ref={hostRef} data-akilio-shadow-host='true'>
        {shadowMount &&
          createPortal(<AkilioWidgetContent {...props} />, shadowMount)}
      </div>
    );
  }

  return (
    <>
      {isolation === 'scoped' && <style data-akilio-styles>{widgetCss}</style>}
      <AkilioWidgetContent {...props} />
    </>
  );
}
