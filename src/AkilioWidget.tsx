import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import clsx from 'clsx'
import { driver } from 'driver.js'
import 'driver.js/dist/driver.css'
import './styles.css'
import type {
  AkilioChatMessage,
  AkilioChatResponse,
  AkilioFeedbackRating,
  AkilioPageContext,
  AkilioProjectConfig,
  AkilioWidgetProps,
} from './types'
import { AkilioClient } from './lib/client'
import { resolveCopy } from './lib/copy'
import { useIsDesktop } from './hooks/responsive'
import { MAX_AKILIO_HISTORY_MESSAGES, useLocalMessages, useLocalString } from './hooks/storage'
import { ChatPanel } from './components/ChatPanel'
import { Launcher } from './components/Launcher'

function createMessageId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function nowIso(): string {
  return new Date().toISOString()
}

function getCurrentPageContext(input?: AkilioPageContext | (() => AkilioPageContext)): AkilioPageContext {
  const base = typeof input === 'function' ? input() : input || {}
  if (typeof window === 'undefined') return base
  return {
    url: base.url || window.location.href,
    title: base.title || document.title,
    ...base,
  }
}

function resolveTheme(config?: AkilioProjectConfig | null, override?: AkilioWidgetProps['theme']): Record<string, string> {
  const theme = { ...(config?.theme_config || {}), ...(override || {}) }
  const panelWidth = Number(theme.panelWidth || 440)
  const zIndex = Number(theme.zIndex || 2147483000)
  return {
    '--akilio-primary': String(theme.primary || '#0891b2'),
    '--akilio-primary-foreground': String(theme.primaryForeground || '#ffffff'),
    '--akilio-accent': String(theme.accent || '#2563eb'),
    '--akilio-radius': String(theme.radius || '22px'),
    '--akilio-panel-width': `${panelWidth}px`,
    '--akilio-z-index': String(zIndex),
  }
}

function useBodyPush(open: boolean, enabled: boolean) {
  useEffect(() => {
    if (typeof document === 'undefined') return
    const root = document.documentElement
    if (open && enabled) {
      root.classList.add('akilio-panel-open')
      return () => root.classList.remove('akilio-panel-open')
    }
    root.classList.remove('akilio-panel-open')
  }, [open, enabled])
}

function useTour(enabled: boolean, title: string, description: string) {
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return
    const storageKey = 'akilio:tour-seen:v1'

    const startTour = (force = false) => {
      if (!force && window.localStorage.getItem(storageKey) === 'true') return
      const launcher = document.querySelector('#akilio-launcher')
      if (!launcher) return
      const tour = driver({
        showProgress: false,
        allowClose: true,
        overlayClickBehavior: 'close',
        nextBtnText: 'Got it',
        doneBtnText: 'Start asking',
        popoverClass: 'akilio-tour',
        steps: [
          {
            element: '#akilio-launcher',
            popover: {
              title,
              description,
              side: 'left',
              align: 'center',
            },
          },
        ],
        onDestroyed: () => window.localStorage.setItem(storageKey, 'true'),
      })
      tour.drive()
    }

    const timer = window.setTimeout(() => startTour(false), 1400)
    const handler = () => startTour(true)
    window.addEventListener('akilio:start-tour', handler)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('akilio:start-tour', handler)
    }
  }, [enabled, title, description])
}

function mapBackendMessage(response: AkilioChatResponse): AkilioChatMessage {
  return {
    id: createMessageId(),
    role: 'assistant',
    content: response.answer,
    backendMessageId: response.message_id,
    conversationId: response.conversation_id,
    confidence: response.confidence,
    sources: response.sources || [],
    provider: response.provider,
    model: response.model,
    costUsd: response.cost_usd,
    createdAt: nowIso(),
  }
}

export function AkilioWidget({
  apiBaseUrl,
  projectKey,
  locale = 'en',
  mode = 'hybrid',
  defaultOpen = false,
  persistOpenState = true,
  enableTour = true,
  enableLocalHistory = true,
  enableServerHistorySync = true,
  anonymousId,
  externalUserId,
  channel,
  audience,
  productArea,
  pageContext,
  copy: copyOverrides,
  theme,
  className,
  onOpenChange,
  onMessage,
  onError,
}: AkilioWidgetProps) {
  const client = useMemo(() => new AkilioClient({ apiBaseUrl }), [apiBaseUrl])
  const isDesktop = useIsDesktop()
  const [projectConfig, setProjectConfig] = useState<AkilioProjectConfig | null>(null)
  const [configError, setConfigError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [query, setQuery] = useState('')
  const [messages, setMessages] = useLocalMessages({ enabled: enableLocalHistory, projectKey, locale })
  const conversationStorageKey = `akilio:${projectKey}:${locale}:conversation-id:v1`
  const [conversationId, setConversationId] = useLocalString({ enabled: enableLocalHistory, key: conversationStorageKey })
  const openStorageKey = `akilio:${projectKey}:panel-open:v1`
  const [storedOpen, setStoredOpen] = useLocalString({ enabled: persistOpenState, key: openStorageKey, initialValue: defaultOpen ? 'true' : '' })
  const [openState, setOpenState] = useState(defaultOpen)

  const desktopPanel = mode === 'side-panel' || (mode === 'hybrid' && isDesktop)
  const panelOpen = persistOpenState ? storedOpen === 'true' || openState : openState
  const copy = useMemo(() => resolveCopy({ locale, projectConfig, overrides: copyOverrides }), [copyOverrides, locale, projectConfig])
  const styleVars = useMemo(() => resolveTheme(projectConfig, theme), [projectConfig, theme])

  const setOpen = useCallback(
    (value: boolean) => {
      setOpenState(value)
      if (persistOpenState) setStoredOpen(value ? 'true' : '')
      onOpenChange?.(value)
    },
    [onOpenChange, persistOpenState, setStoredOpen]
  )

  useBodyPush(panelOpen, desktopPanel)
  useTour(enableTour, copy.title, copy.description)

  useEffect(() => {
    let cancelled = false
    client
      .getProjectConfig(projectKey)
      .then((config) => {
        if (!cancelled) {
          setProjectConfig(config)
          setConfigError(null)
        }
      })
      .catch((error: Error) => {
        if (!cancelled) {
          setConfigError(error.message)
          onError?.(error)
        }
      })
    return () => {
      cancelled = true
    }
  }, [client, onError, projectKey])

  useEffect(() => {
    if (!enableServerHistorySync || !conversationId || messages.length > 0) return
    let cancelled = false
    client
      .getConversation(projectKey, conversationId)
      .then((conversation) => {
        if (cancelled) return
        const mapped: AkilioChatMessage[] = conversation.messages.map((message) => ({
          id: message.id,
          backendMessageId: message.role === 'assistant' ? message.id : undefined,
          conversationId: conversation.id,
          role: message.role,
          content: message.content,
          sources: message.sources || [],
          confidence: message.confidence,
          createdAt: message.created_at,
        }))
        setMessages(mapped.slice(-MAX_AKILIO_HISTORY_MESSAGES))
      })
      .catch(() => {
        setConversationId('')
      })
    return () => {
      cancelled = true
    }
  }, [client, conversationId, enableServerHistorySync, messages.length, projectKey, setConversationId, setMessages])

  const clearHistory = useCallback(() => {
    setMessages([])
    setConversationId('')
    setQuery('')
  }, [setConversationId, setMessages])

  const submit = useCallback(
    async (event: FormEvent) => {
      event.preventDefault()
      const trimmed = query.trim()
      if (!trimmed || loading) return

      const context = getCurrentPageContext(pageContext)
      const userMessage: AkilioChatMessage = {
        id: createMessageId(),
        role: 'user',
        content: trimmed,
        createdAt: nowIso(),
        conversationId: conversationId || undefined,
      }

      setMessages((current) => [...current, userMessage].slice(-MAX_AKILIO_HISTORY_MESSAGES))
      onMessage?.(userMessage)
      setQuery('')
      setLoading(true)

      try {
        const response = await client.sendMessage({
          project_key: projectKey,
          conversation_id: conversationId || undefined,
          message: trimmed,
          locale,
          channel: channel || context.channel || 'docs',
          audience: audience || context.audience,
          product_area: productArea || context.productArea,
          page: {
            url: context.url,
            title: context.title,
            ...(context.metadata || {}),
          },
          anonymous_id: anonymousId,
          external_user_id: externalUserId,
        })
        setConversationId(response.conversation_id)
        const assistantMessage = mapBackendMessage(response)
        setMessages((current) => [...current, assistantMessage].slice(-MAX_AKILIO_HISTORY_MESSAGES))
        onMessage?.(assistantMessage)
      } catch (error) {
        const err = error instanceof Error ? error : new Error(copy.requestFailed)
        const errorMessage: AkilioChatMessage = {
          id: createMessageId(),
          role: 'assistant',
          content: err.message || copy.requestFailed,
          createdAt: nowIso(),
          error: true,
        }
        setMessages((current) => [...current, errorMessage].slice(-MAX_AKILIO_HISTORY_MESSAGES))
        onError?.(err)
      } finally {
        setLoading(false)
      }
    },
    [
      anonymousId,
      audience,
      channel,
      client,
      conversationId,
      copy.requestFailed,
      externalUserId,
      loading,
      locale,
      onError,
      onMessage,
      pageContext,
      productArea,
      projectKey,
      query,
      setConversationId,
      setMessages,
    ]
  )

  const sendFeedback = useCallback(
    async (message: AkilioChatMessage, rating: AkilioFeedbackRating) => {
      if (!message.backendMessageId) return
      setMessages((current) => current.map((item) => (item.id === message.id ? { ...item, feedback: rating } : item)))
      try {
        await client.sendFeedback({
          projectKey,
          messageId: message.backendMessageId,
          rating,
          metadata: {
            conversation_id: message.conversationId || conversationId,
            locale,
            page: getCurrentPageContext(pageContext),
          },
        })
      } catch (error) {
        const err = error instanceof Error ? error : new Error('Feedback request failed')
        onError?.(err)
      }
    },
    [client, conversationId, locale, onError, pageContext, projectKey, setMessages]
  )

  return (
    <div className={clsx('akilio-root', className)} style={styleVars as CSSProperties} data-akilio-mode={desktopPanel ? 'side-panel' : 'drawer'}>
      <Launcher label={copy.launcher} onClick={() => setOpen(true)} />

      {!desktopPanel && panelOpen && <button type="button" className="akilio-overlay" aria-label={copy.close} onClick={() => setOpen(false)} />}

      <ChatPanel
        open={panelOpen}
        isDesktop={desktopPanel}
        copy={{ ...copy, description: configError ? `${copy.description} ${copy.configFailed}: ${configError}` : copy.description }}
        messages={messages}
        query={query}
        loading={loading}
        onClose={() => setOpen(false)}
        onClear={clearHistory}
        onQueryChange={setQuery}
        onSubmit={submit}
        onFeedback={sendFeedback}
      />
    </div>
  )
}
