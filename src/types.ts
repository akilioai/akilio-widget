export type AkilioMode = 'hybrid' | 'side-panel' | 'drawer'
export type AkilioLocale = string
export type AkilioMessageRole = 'user' | 'assistant'
export type AkilioFeedbackRating = 'up' | 'down'

export interface AkilioThemeConfig {
  primary?: string
  primaryForeground?: string
  accent?: string
  surface?: string
  text?: string
  muted?: string
  radius?: string
  launcherLabel?: string
  panelWidth?: number
  zIndex?: number
  logoUrl?: string
  brandName?: string
  [key: string]: unknown
}

export interface AkilioPageContext {
  url?: string
  title?: string
  audience?: string
  productArea?: string
  channel?: string
  metadata?: Record<string, unknown>
}

export interface AkilioSource {
  title?: string | null
  url?: string | null
  section_path?: unknown
  score?: number
}

export interface AkilioProjectConfig {
  project_key: string
  name: string
  slug: string
  title: string
  placeholder: string
  starter_questions: string[]
  theme_config: AkilioThemeConfig
  default_language: string
  supported_languages: string[]
}

export interface AkilioChatRequest {
  project_key: string
  conversation_id?: string
  message: string
  locale?: string
  channel?: string
  audience?: string
  product_area?: string
  page?: {
    url?: string
    title?: string
    [key: string]: unknown
  }
  anonymous_id?: string
  external_user_id?: string
}

export interface AkilioChatResponse {
  conversation_id: string
  message_id: string
  answer: string
  confidence?: string | number | null
  sources: AkilioSource[]
  provider?: string
  model?: string
  cost_usd?: string
}

export interface AkilioConversationMessageResponse {
  id: string
  role: AkilioMessageRole
  content: string
  sources?: AkilioSource[]
  confidence?: string | number | null
  metadata?: Record<string, unknown>
  created_at: string
}

export interface AkilioConversationResponse {
  id: string
  locale: string
  page_url?: string | null
  page_title?: string
  metadata?: Record<string, unknown>
  created_at: string
  messages: AkilioConversationMessageResponse[]
}

export interface AkilioChatMessage {
  id: string
  role: AkilioMessageRole
  content: string
  createdAt: string
  backendMessageId?: string
  conversationId?: string
  confidence?: string | number | null
  sources?: AkilioSource[]
  provider?: string
  model?: string
  costUsd?: string
  error?: boolean
  feedback?: AkilioFeedbackRating
}

export interface AkilioCopyOverrides {
  launcher?: string
  title?: string
  description?: string
  placeholder?: string
  helper?: string
  submit?: string
  loading?: string
  emptyState?: string
  sources?: string
  confidence?: string
  clearHistory?: string
  close?: string
  online?: string
  feedbackQuestion?: string
  feedbackThanks?: string
  voteUp?: string
  voteDown?: string
  requestFailed?: string
  configFailed?: string
  newChat?: string
}

export interface AkilioWidgetProps {
  apiBaseUrl: string
  projectKey: string
  locale?: AkilioLocale
  mode?: AkilioMode
  defaultOpen?: boolean
  persistOpenState?: boolean
  enableTour?: boolean
  enableLocalHistory?: boolean
  enableServerHistorySync?: boolean
  anonymousId?: string
  externalUserId?: string
  channel?: string
  audience?: string
  productArea?: string
  pageContext?: AkilioPageContext | (() => AkilioPageContext)
  copy?: AkilioCopyOverrides
  theme?: AkilioThemeConfig
  className?: string
  onOpenChange?: (open: boolean) => void
  onMessage?: (message: AkilioChatMessage) => void
  onError?: (error: Error) => void
}
