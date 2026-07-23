'use client';

import clsx from 'clsx';
import driverCss from 'driver.js/dist/driver.css?inline';
import type { CSSProperties } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChatPanel, type ChatPanelHandle } from './components/ChatPanel';
import { Launcher } from './components/Launcher';
import { useIsDesktop } from './hooks/responsive';
import {
  MAX_AKILIO_HISTORY_MESSAGES,
  useLocalMessages,
  useLocalString,
} from './hooks/storage';
import { AkilioClient } from './lib/client';
import { resolveCopy } from './lib/copy';
import widgetCss from './styles.css?inline';
import { AkilioPublicApiError } from './types';
import type {
  AkilioChatMessage,
  AkilioChatResponse,
  AkilioCommerceCapability,
  AkilioFeedbackRating,
  AkilioPageContext,
  AkilioProduct,
  AkilioProductVariant,
  AkilioProjectConfig,
  AkilioDraftOptions,
  AkilioPublicApi,
  AkilioPublicApiErrorCode,
  AkilioTypeDraftOptions,
  AkilioWidgetProps,
} from './types';

function dispatchAkilioEvent(name: string, detail?: Record<string, unknown>) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(`akilio:${name}`, { detail: detail || {} }));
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
    url: base.url || window.location.href,
    title: base.title || document.title,
    ...base,
  };
}
function resolveTheme(
  config?: AkilioProjectConfig | null,
  override?: AkilioWidgetProps['theme']
): Record<string, string> {
  const theme = { ...(config?.theme_config || {}), ...(override || {}) };
  return {
    '--akilio-primary': String(theme.primary || '#0F766E'),
    '--akilio-primary-hover': String(theme.primaryDark || '#115E59'),
    '--akilio-primary-foreground': String(theme.primaryForeground || '#ffffff'),
    '--akilio-accent': String(theme.accent || '#2563eb'),
    '--akilio-radius': String(theme.radius || '22px'),
    '--akilio-panel-width': `${Number(theme.panelWidth || 440)}px`,
    '--akilio-z-index': String(Number(theme.zIndex || 2147483647)),
    '--akilio-surface': String(theme.surface || ''),
    '--akilio-text': String(theme.text || ''),
    '--akilio-muted': String(theme.muted || ''),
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
function useTour(
  enabled: boolean,
  title: string,
  description: string,
  available: boolean,
  rootElement: HTMLElement | null
) {
  useEffect(() => {
    if (!enabled || !available || typeof window === 'undefined') return;
    const storageKey = 'akilio:tour-seen:v2';
    const startTour = (force = false) => {
      if (!force && window.localStorage.getItem(storageKey) === 'true') return;
      const launcher = rootElement?.querySelector<HTMLElement>('#akilio-launcher');
      if (!launcher) return;
      if (!document.getElementById('akilio-driver-styles')) {
        const style = document.createElement('style');
        style.id = 'akilio-driver-styles';
        style.textContent = driverCss;
        document.head.appendChild(style);
      }
      void import('driver.js')
        .then(({ driver }) => {
          if (
            typeof document === 'undefined' ||
            !launcher.isConnected
          )
            return;
          driver({
            showProgress: false,
            allowClose: true,
            overlayClickBehavior: 'close',
            nextBtnText: 'Got it',
            doneBtnText: 'Start asking',
            popoverClass: 'akilio-tour',
            steps: [
              {
                element: launcher,
                popover: { title, description, side: 'left', align: 'center' },
              },
            ],
            onDestroyed: () => window.localStorage.setItem(storageKey, 'true'),
          }).drive();
        })
        .catch(() => undefined);
    };
    const timer = window.setTimeout(() => startTour(false), 1400);
    const handler = () => startTour(true);
    window.addEventListener('akilio:start-tour', handler);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('akilio:start-tour', handler);
    };
  }, [enabled, title, description, available, rootElement]);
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
  if (typeof response.answer === 'string' && response.answer.trim()) {
    return response.answer;
  }
  const content = response.content;
  if (content && typeof content === 'object') {
    for (const key of ['answer', 'text', 'message']) {
      const value = content[key];
      if (typeof value === 'string' && value.trim()) return value;
    }
  }
  return '';
}

function parseStructuredContent(value?: string): Record<string, unknown> | null {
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
  return {
    id: createMessageId(),
    role: 'assistant',
    content: responseAnswer(response),
    backendMessageId: response.message_id,
    conversationId: response.conversation_id,
    confidence: response.confidence,
    sources: response.sources || [],
    provider: response.provider,
    model: response.model,
    costUsd: response.cost_usd,
    commerce: commerceEnabled ? response.commerce || null : null,
    suggestions: normalizeSuggestions(response.suggestions),
    createdAt: nowIso(),
  };
}

function AkilioWidgetContent({
  apiBaseUrl = 'https://api.akilio-ai.com',
  projectKey,
  locale = 'en',
  mode = 'floating',
  colorMode = 'system',
  allowColorModeToggle = true,
  showAkilioBranding = true,
  streaming = true,
  defaultOpen = false,
  open: controlledOpen,
  launcher = 'default',
  persistOpenState = true,
  enableTour = true,
  enableLocalHistory = true,
  enableServerHistorySync = true,
  anonymousId,
  externalUserId,
  channel,
  audience,
  productArea,
  assistantMode,
  pageContext,
  auth,
  accessToken,
  privacyNotice,
  privacyNoticeUrl,
  requireConsent,
  consentNoticeVersion = 'v1',
  initialConsent = false,
  onConsentChange,
  copy: copyOverrides,
  theme,
  className,
  onOpenChange,
  onMessage,
  onProductClick,
  onError,
}: AkilioWidgetProps) {
  const chatPanelRef = useRef<ChatPanelHandle | null>(null);
  const typingRef = useRef<{
    id: number;
    reject: (error: AkilioPublicApiError) => void;
    timer?: number;
  } | null>(null);
  const typingSequenceRef = useRef(0);
  const publicStateRef = useRef({
    open: false,
    busy: false,
    conversationId: null as string | null,
  });
  const [widgetRoot, setWidgetRoot] = useState<HTMLDivElement | null>(null);
  const effectiveAuth = useMemo(
    () => ({ ...(auth || {}), accessToken: auth?.accessToken || accessToken }),
    [accessToken, auth]
  );
  const client = useMemo(
    () => new AkilioClient({ apiBaseUrl, auth: effectiveAuth }),
    [apiBaseUrl, effectiveAuth]
  );
  const isDesktop = useIsDesktop();
  const [projectConfig, setProjectConfig] =
    useState<AkilioProjectConfig | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [streamActivity, setStreamActivity] = useState({ stage: '', message: '' });
  const [streamingMessage, setStreamingMessage] = useState<AkilioChatMessage | null>(null);
  const [messages, setMessages] = useLocalMessages({
    enabled: enableLocalHistory,
    projectKey,
    locale,
  });
  const [conversationId, setConversationId] = useLocalString({
    enabled: enableLocalHistory,
    key: `akilio:${projectKey}:${locale}:conversation-id:v2`,
  });
  const defaultWidgetSubject = useMemo(() => createMessageId(), [projectKey]);
  const [generatedSubject] = useLocalString({
    enabled: true,
    key: `akilio:${projectKey}:widget-subject:v1`,
    initialValue: defaultWidgetSubject,
  });
  const [storedOpen, setStoredOpen] = useLocalString({
    enabled: persistOpenState,
    key: `akilio:${projectKey}:panel-open:v2`,
    initialValue: defaultOpen ? 'true' : '',
  });
  const [storedConsent, setStoredConsent] = useLocalString({
    enabled: true,
    key: `akilio:${projectKey}:consent:${consentNoticeVersion}`,
    initialValue: initialConsent ? 'true' : '',
  });
  const [openState, setOpenState] = useState(defaultOpen);
  const [storedColorMode, setStoredColorMode] = useLocalString({
    enabled: true,
    key: `akilio:${projectKey}:color-mode:v1`,
  });
  // Keep the server render and the browser's first hydration render identical.
  // Browser color preferences are applied by the effect below after hydration.
  const [systemColorMode, setSystemColorMode] = useState<'light' | 'dark'>(
    'light'
  );

  const inline = mode === 'inline';
  const floatingPopup = mode === 'floating';
  const legacySidePanel = mode === 'hybrid' || mode === 'side-panel';
  const desktopPanel =
    !inline && (mode === 'side-panel' || (mode === 'hybrid' && isDesktop));
  const drawerPanel =
    !inline &&
    !floatingPopup &&
    (mode === 'drawer' || (mode === 'hybrid' && !isDesktop));
  const uncontrolledOpen = persistOpenState
    ? storedOpen === 'true' || openState
    : openState;
  const panelOpen = inline || (controlledOpen ?? uncontrolledOpen);
  const configuredColorMode =
    colorMode ||
    theme?.colorMode ||
    projectConfig?.theme_config?.colorMode ||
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
    () => resolveCopy({ locale, projectConfig, overrides: copyOverrides }),
    [copyOverrides, locale, projectConfig]
  );
  const widgetPolicy = projectConfig?.widget_policy;
  const widgetAvailable = widgetPolicy?.available !== false;
  const commerceEnabled = widgetPolicy?.commerce_enabled !== false;
  const effectiveAssistantMode =
    widgetPolicy?.assistant_mode || assistantMode;
  const displayAkilioBranding =
    widgetPolicy?.branding === 'akilio_required' ||
    (widgetPolicy?.branding !== 'white_label' && showAkilioBranding);
  const showPoweredBy = widgetPolicy?.branding === 'akilio_required';
  const displayedMessages = useMemo(
    () =>
      commerceEnabled
        ? messages
        : messages.map((message) =>
            message.commerce ? { ...message, commerce: null } : message
          ),
    [commerceEnabled, messages]
  );
  const styleVars = useMemo(
    () => resolveTheme(projectConfig, theme),
    [projectConfig, theme]
  );
  const effectiveRequireConsent =
    requireConsent ?? projectConfig?.require_consent ?? false;
  const effectivePrivacyNotice =
    privacyNotice || projectConfig?.privacy_notice || '';
  const effectivePrivacyUrl =
    privacyNoticeUrl || projectConfig?.privacy_notice_url;
  const consentDecision: 'pending' | 'accepted' | 'rejected' =
    storedConsent === 'true' || storedConsent === 'accepted'
      ? 'accepted'
      : storedConsent === 'rejected'
        ? 'rejected'
        : 'pending';
  const consentGranted = consentDecision === 'accepted';
  const widgetSubject =
    externalUserId || anonymousId || generatedSubject || undefined;

  const setOpen = useCallback(
    (value: boolean) => {
      if (inline) return;
      const changed = publicStateRef.current.open !== value;
      publicStateRef.current.open = value;
      if (controlledOpen === undefined) {
        setOpenState(value);
        if (persistOpenState) setStoredOpen(value ? 'true' : '');
      }
      onOpenChange?.(value);
      if (changed) dispatchAkilioEvent(value ? 'open' : 'close');
    },
    [controlledOpen, inline, onOpenChange, persistOpenState, setStoredOpen]
  );
  const launcherControls = useMemo(
    () => ({
      open: panelOpen,
      openChat: () => setOpen(true),
      closeChat: () => setOpen(false),
      toggleChat: () => setOpen(!panelOpen),
    }),
    [panelOpen, setOpen]
  );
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
  useTour(enableTour, copy.title, copy.description, !inline, widgetRoot);

  useEffect(() => {
    let cancelled = false;
    client
      .getProjectConfig(projectKey)
      .then((config) => {
        if (!cancelled) {
          setProjectConfig(config);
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
  }, [client, onError, projectKey]);

  useEffect(() => {
    if (!widgetSubject) return;
    client
      .prepareWidgetToken(projectKey, widgetSubject)
      .catch((error: Error) => onError?.(error));
  }, [client, onError, projectKey, widgetSubject]);
  useEffect(() => {
    if (
      !enableServerHistorySync ||
      !widgetSubject ||
      !conversationId ||
      messages.length > 0
    )
      return;
    let cancelled = false;
    client
      .getConversation(projectKey, widgetSubject, conversationId)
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
                const structured = parseStructuredContent(message.structured_content);
                return commerceEnabled
                  ? ((metadata?.commerce || structured?.commerce) as AkilioCommerceCapability | null) || null
                  : null;
              })(),
              suggestions: (() => {
                const metadata =
                  message.metadata && typeof message.metadata === 'object'
                    ? (message.metadata as Record<string, unknown>)
                    : null;
                const structured = parseStructuredContent(message.structured_content);
                return normalizeSuggestions(metadata?.suggestions || structured?.suggestions);
              })(),
              createdAt: message.created_at,
            }))
            .slice(-MAX_AKILIO_HISTORY_MESSAGES)
        );
      })
      .catch(() => setConversationId(''));
    return () => {
      cancelled = true;
    };
  }, [
    client,
    commerceEnabled,
    conversationId,
    enableServerHistorySync,
    messages.length,
    projectKey,
    setConversationId,
    setMessages,
    widgetSubject,
  ]);

  const clearHistory = useCallback(() => {
    setMessages([]);
    setConversationId('');
  }, [setConversationId, setMessages]);
  const submit = useCallback(
    async (trimmed: string): Promise<AkilioChatResponse> => {
      if (!trimmed) throw publicApiError('INVALID_QUESTION', 'Question is empty');
      if (!widgetAvailable) {
        throw publicApiError(
          'INVALID_QUESTION',
          'This widget is not currently available'
        );
      }
      if (loading) throw publicApiError('BUSY', 'An answer is already in progress');
      if (effectiveRequireConsent && !consentGranted) {
        throw publicApiError('INVALID_QUESTION', 'Privacy consent is required');
      }
      const context = getCurrentPageContext(pageContext);
      const userMessage: AkilioChatMessage = {
        id: createMessageId(),
        role: 'user',
        content: trimmed,
        createdAt: nowIso(),
        conversationId: conversationId || undefined,
      };
      setMessages((current) =>
        [...current, userMessage].slice(-MAX_AKILIO_HISTORY_MESSAGES)
      );
      onMessage?.(userMessage);
      dispatchAkilioEvent('question', { question: trimmed });
      setLoading(true);
      publicStateRef.current.busy = true;
      dispatchAkilioEvent('answer-start', { question: trimmed });
      setStreamActivity({ stage: '', message: '' });
      setStreamingMessage(null);
      const streamingMessageId = createMessageId();
      try {
        const request = {
          project_key: projectKey,
          conversation_id: conversationId || undefined,
          message: trimmed,
          locale,
          channel: channel || context.channel || 'docs',
          audience: audience || context.audience,
          product_area: productArea || context.productArea,
          assistant_mode: effectiveAssistantMode || undefined,
          page: {
            url: context.url,
            title: context.title,
            ...(context.metadata || {}),
          },
          anonymous_id: anonymousId,
          external_user_id: externalUserId,
          consent: {
            granted: consentGranted,
            granted_at: consentGranted ? nowIso() : undefined,
            notice_version: consentNoticeVersion,
          },
        };
        let streamedContent = '';
        const response = streaming
          ? await client.sendMessageStream(projectKey, widgetSubject, request, {
              onStatus: (stage, data) => {
                const suppliedMessage = data.message || data.label;
                setStreamActivity({
                  stage,
                  message: typeof suppliedMessage === 'string' ? suppliedMessage : '',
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
            })
          : await client.sendMessage(projectKey, widgetSubject, request);
        publicStateRef.current.conversationId = response.conversation_id;
        setConversationId(response.conversation_id);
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
        dispatchAkilioEvent('answer-complete', { response });
        return response;
      } catch (error) {
        const err =
          error instanceof Error ? error : new Error(copy.requestFailed);
        const errorMessage: AkilioChatMessage = {
          id: createMessageId(),
          role: 'assistant',
          content: err.message || copy.requestFailed,
          createdAt: nowIso(),
          error: true,
        };
        setStreamingMessage(null);
        setMessages((current) =>
          [...current, errorMessage].slice(-MAX_AKILIO_HISTORY_MESSAGES)
        );
        onError?.(err);
        dispatchAkilioEvent('error', {
          code: error instanceof AkilioPublicApiError ? error.code : 'STREAM_FAILED',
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
      anonymousId,
      audience,
      channel,
      client,
      commerceEnabled,
      consentGranted,
      consentNoticeVersion,
      conversationId,
      copy.requestFailed,
      effectiveRequireConsent,
      effectiveAssistantMode,
      externalUserId,
      loading,
      locale,
      onError,
      onMessage,
      pageContext,
      productArea,
      projectKey,
      setConversationId,
      setMessages,
      streaming,
      widgetSubject,
      widgetAvailable,
    ]
  );

  const cancelTyping = useCallback(() => {
    const operation = typingRef.current;
    if (!operation) return;
    typingRef.current = null;
    if (operation.timer) window.clearTimeout(operation.timer);
    operation.reject(publicApiError('TYPING_CANCELLED', 'Draft typing was cancelled'));
    dispatchAkilioEvent('typing-cancel', { draft: chatPanelRef.current?.getDraft() || '' });
  }, []);

  const handleDraftChange = useCallback((draft: string, manual: boolean) => {
    if (manual && typingRef.current) cancelTyping();
    dispatchAkilioEvent('draft-change', { draft });
  }, [cancelTyping]);

  publicStateRef.current = {
    open: panelOpen,
    busy: loading,
    conversationId: conversationId || null,
  };

  useEffect(() => {
    if (typeof window === 'undefined' || window.AkilioWidget) return;

    const requirePanel = () => {
      if (!chatPanelRef.current) throw publicApiError('NOT_READY', 'The widget is not ready');
      return chatPanelRef.current;
    };
    const setDraft = async (text: string, options: { focus?: boolean; clearExisting?: boolean } = {}) => {
      cancelTyping();
      if (typeof text !== 'string') throw publicApiError('INVALID_QUESTION', 'Draft must be a string');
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
          throw publicApiError('INVALID_QUESTION', 'Question must not be empty');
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
                if (typingRef.current?.id === id) typingRef.current.timer = timer;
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
        if (publicStateRef.current.busy) throw publicApiError('BUSY', 'An answer is already in progress');
        const panel = requirePanel();
        const draft = panel.getDraft();
        if (!draft.trim()) throw publicApiError('EMPTY_DRAFT', 'The draft is empty');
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
          throw publicApiError('STREAM_FAILED', error instanceof Error ? error.message : 'Streaming failed');
        }
      },
      ask: async (text: string, options?: AkilioDraftOptions) => {
        await setDraft(text, options);
        return api.submit();
      },
      reset: async () => {
        try {
          cancelTyping();
          if (publicStateRef.current.busy) throw publicApiError('BUSY', 'An answer is already in progress');
          clearHistory();
          publicStateRef.current.conversationId = null;
          requirePanel().clearDraft();
          setStreamingMessage(null);
          dispatchAkilioEvent('reset');
        } catch (error) {
          if (error instanceof AkilioPublicApiError) throw error;
          throw publicApiError('RESET_FAILED', 'The conversation could not be reset');
        }
      },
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
  }, [cancelTyping, clearHistory, setOpen]);

  const handleProductClick = useCallback(
    (
      message: AkilioChatMessage,
      product: AkilioProduct,
      variant?: AkilioProductVariant
    ) => {
      if (!commerceEnabled) return;
      onProductClick?.(product, variant);
      void client
        .sendCommerceEvent(projectKey, widgetSubject, {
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
            source: 'widget_product_card',
            capability: message.commerce?.capability,
            product_url: product.url || '',
          },
        })
        .catch((error: Error) => onError?.(error));
    },
    [
      client,
      commerceEnabled,
      conversationId,
      externalUserId,
      onError,
      onProductClick,
      projectKey,
      widgetSubject,
    ]
  );

  const sendFeedback = useCallback(
    async (message: AkilioChatMessage, rating: AkilioFeedbackRating) => {
      if (!message.backendMessageId) return;
      setMessages((current) =>
        current.map((item) =>
          item.id === message.id ? { ...item, feedback: rating } : item
        )
      );
      try {
        await client.sendFeedback({
          projectKey,
          subject: widgetSubject,
          messageId: message.backendMessageId,
          rating,
          metadata: {
            conversation_id: message.conversationId || conversationId,
            locale,
            page: getCurrentPageContext(pageContext),
          },
        });
      } catch (error) {
        onError?.(
          error instanceof Error ? error : new Error('Feedback request failed')
        );
      }
    },
    [
      client,
      conversationId,
      locale,
      onError,
      pageContext,
      projectKey,
      setMessages,
      widgetSubject,
    ]
  );

  return (
    <div
      ref={setWidgetRoot}
      className={clsx('akilio-root', className)}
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
    >
      {!inline && launcher === 'default' && (
        <Launcher
          label={displayAkilioBranding ? copy.launcher : copy.title}
          onClick={launcherControls.toggleChat}
          showBranding={displayAkilioBranding}
        />
      )}
      {!inline && typeof launcher === 'function' && launcher(launcherControls)}
      {drawerPanel && panelOpen && (
        <button
          type='button'
          className='akilio-overlay'
          aria-label={copy.close}
          onClick={() => setOpen(false)}
        />
      )}
      <ChatPanel
        ref={chatPanelRef}
        open={panelOpen}
        isDesktop={desktopPanel}
        inline={inline}
        colorMode={effectiveColorMode}
        allowColorModeToggle={allowColorModeToggle}
        widgetAvailable={widgetAvailable}
        showBranding={displayAkilioBranding}
        showPoweredBy={showPoweredBy}
        locale={locale}
        copy={{
          ...copy,
          description: configError
            ? `${copy.description} ${copy.configFailed}: ${configError}`
            : copy.description,
        }}
        messages={displayedMessages}
        streamingMessage={streamingMessage}
        loading={loading}
        loadingLabel={
          streamActivity.message || (() => {
            const stage = streamActivity.stage.toLowerCase();
            if (stage.includes('retriev') || stage.includes('search')) return copy.searching;
            if (stage.includes('ground') || stage.includes('source')) return copy.reviewingSources;
            if (stage.includes('valid') || stage.includes('check') || stage.includes('safety')) return copy.checkingAnswer;
            if (stage.includes('answer') || stage.includes('generat') || stage.includes('prepar')) return copy.preparingAnswer;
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
        onClear={clearHistory}
        onSubmit={submit}
        onDraftChange={handleDraftChange}
        onFeedback={sendFeedback}
        onProductClick={handleProductClick}
        onSuggestion={(suggestion) => void submit(suggestion).catch(() => undefined)}
      />
    </div>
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
    let style = shadow.querySelector<HTMLStyleElement>('style[data-akilio-styles]');
    if (!style) {
      style = document.createElement('style');
      style.setAttribute('data-akilio-styles', '');
      style.textContent = widgetCss;
      shadow.appendChild(style);
    }
    let mount = shadow.querySelector<HTMLDivElement>('[data-akilio-shadow-mount]');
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
        {shadowMount && createPortal(<AkilioWidgetContent {...props} />, shadowMount)}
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
